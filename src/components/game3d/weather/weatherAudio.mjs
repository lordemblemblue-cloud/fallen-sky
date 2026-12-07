// Weather sound, synthesised with the Web Audio API (no sound files): rain on the ground, wind that rises and falls
// with the gusts and whistles in a gale, thunder that arrives after the flash (a crack for a near strike, a long
// rolling rumble for a far one), a tornado's roar and an earthquake's low rumble.
// The audio context starts on the player's first key or click (browsers allow sound only after a gesture).

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export function createWeatherAudio({ volume = 0.55, target = globalThis } = {}) {
  const AC = target.AudioContext || target.webkitAudioContext;
  if (!AC) return { update() {}, thunder() {}, dispose() {}, available: false };
  let ctx = null, master = null, noise = null, brown = null;
  const beds = {};
  function noiseBuffer(kind) {
    const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    return buf;
  }
  function bed(name, buffer, filters) {
    const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    let node = src;
    for (const f of filters) { const b = ctx.createBiquadFilter(); b.type = f.type; b.frequency.value = f.freq; b.Q.value = f.q ?? 0.7; node.connect(b); node = b; f.node = b; }
    const gain = ctx.createGain(); gain.gain.value = 0; node.connect(gain); gain.connect(master);
    src.start();
    beds[name] = { src, gain, filters };
  }
  function start() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume?.().catch?.(() => {}); return; }
    try { ctx = new AC(); } catch { return; }
    master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
    noise = noiseBuffer("white"); brown = noiseBuffer("brown");
    bed("rain", noise, [{ type: "highpass", freq: 500 }, { type: "lowpass", freq: 7000 }]);
    bed("wind", brown, [{ type: "bandpass", freq: 400, q: 0.6 }]);
    bed("whistle", noise, [{ type: "bandpass", freq: 900, q: 9 }]);
    bed("roar", brown, [{ type: "lowpass", freq: 260 }]);
    bed("rumble", brown, [{ type: "lowpass", freq: 80 }]);
  }
  const gesture = () => start();
  target.addEventListener?.("pointerdown", gesture, { passive: true });
  target.addEventListener?.("keydown", gesture, { passive: true });

  const set = (name, value, ramp = 0.25) => { const b = beds[name]; if (b) b.gain.gain.setTargetAtTime(value, ctx.currentTime, ramp); };
  /**
   * Each frame: precip { kind, intensity }, wind { mph, gust }, tornado proximity 0-1, quake shake 0-1.
   * exposure: how loud the open wind is where the player is (audio/atlasNatureSounds.mjs altitudeHearing, owner
   * 2026-12-06: louder high up in the air, nothing above the clouds); precipHeard 0-1: no rain above the clouds.
   */
  function update({ precip = null, intensity = 0, mph = 0, gust = 0, tornado = 0, shake = 0, sheltered = 0, exposure = 1, precipHeard = 1 } = {}) {
    if (!ctx || ctx.state !== "running") return;
    const open = 1 - clamp(sheltered), heard = clamp(exposure, 0, 3.5);
    set("rain", (precip === "rain" ? 0.08 + intensity * 0.32 : precip === "hail" ? 0.25 * intensity : 0) * open * clamp(precipHeard), 0.6);
    const w = clamp((mph - 4) / 70);
    set("wind", (0.04 + Math.pow(w, 1.3) * 0.55) * (0.6 + 0.4 * gust) * open * heard, 0.6);
    beds.wind?.filters[0].node.frequency.setTargetAtTime(220 + mph * 9 + gust * 160, ctx.currentTime, 0.5);
    set("whistle", clamp((mph - 32) / 50) * 0.07 * (0.4 + 0.6 * gust) * open * Math.min(1.5, heard), 0.4);
    beds.whistle?.filters[0].node.frequency.setTargetAtTime(700 + mph * 6 + gust * 300, ctx.currentTime, 0.3);
    set("roar", clamp(tornado) * 0.9, 0.5);
    set("rumble", clamp(shake) * 1.1, 0.15);
  }
  /** A thunderclap now (call it when the sound arrives): loudness 0-1, distance in metres. */
  function thunder(loudness = 0.6, distance = 500) {
    if (!ctx || ctx.state !== "running") return;
    const t = ctx.currentTime, near = clamp(1 - distance / 400);
    // the crack: only close strikes have one
    if (near > 0.05) {
      const s = ctx.createBufferSource(); s.buffer = noise;
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 900;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loudness * near * 1.2, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      s.connect(hp); hp.connect(g); g.connect(master); s.start(t, Math.random() * 2); s.stop(t + 0.4);
    }
    // the rumble: longer and duller the further away
    const r = ctx.createBufferSource(); r.buffer = brown;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 120 + 500 * near;
    const g = ctx.createGain(), dur = 2.5 + (1 - near) * 4 + Math.random() * 2;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loudness * (0.7 + near * 0.6), t + 0.05 + (1 - near) * 0.5);
    for (let k = 1; k < 6; k++) g.gain.linearRampToValueAtTime(loudness * (0.3 + Math.random() * 0.6) * (1 - k / 7), t + dur * k / 6); // rolls
    g.gain.linearRampToValueAtTime(0, t + dur);
    r.connect(lp); lp.connect(g); g.connect(master); r.start(t, Math.random() * 2); r.stop(t + dur + 0.1);
  }
  function dispose() {
    target.removeEventListener?.("pointerdown", gesture); target.removeEventListener?.("keydown", gesture);
    try { for (const b of Object.values(beds)) b.src.stop(); ctx?.close?.(); } catch { /* already closed */ }
    ctx = null;
  }
  return { update, thunder, dispose, available: true, get running() { return ctx?.state === "running"; } };
}
