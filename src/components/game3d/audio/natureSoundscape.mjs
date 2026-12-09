// The atlas's nature sounds in the browser (Web Audio): footsteps by surface, landings, leaves brushed aside, and the
// beds: plants rustling as the player pushes through, the trees' leaves in the wind (with the heavier sound of the
// boughs in a strong wind), a stream near the river and the falls, and the air rushing past when flying or falling.
//
// The owner's recordings (Epidemic Sound, 2026-12-06; cut and mixed by tools/game3d/nature-sounds/build_nature_sounds.py):
//   footsteps.mp3 + footsteps.json   one mono file of short clips: "<surface>:walk|run|land" (a shoe's heel with the
//                                    ground's own sound: sand, dirt, grass, leaf litter, gravel, snow, rock, stone,
//                                    wood) and "brush:leaves"; each play picks a clip, never the one played just before
//   *-bed.mp3, stream-*.mp3          stereo stretches of leaves, boughs, rustle and stream, crossfaded end to start so
//                                    a loop never clicks or repeats audibly (beds.json: their loudness, to level them)
// The owner was happy with the synthesised wading steps and the wind, so those stay synthesised (natureSynth.mjs).
// What to play and how loud comes from atlasNatureSounds.mjs's director; a step's loudness follows the player's speed
// (a slow walk is quiet, a full run is 100%). The audio context starts on the player's first key or click.
//
// createNatureSoundscape({ volume, base }) -> { footstep(surface, opts), landing(surface, opts), leafBrush(opts),
//   setBeds(beds, dt), setMuted(muted), ready, dispose(), available, running }
/* global setTimeout, fetch, TextDecoder */
import { synthFootstep, synthNoise } from './natureSynth.mjs';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const NATURE_SOUND_BASE = '/audio/fallen-sky/nature/';
export const NATURE_SOUND_VOLUME = 0.7;
/** Surfaces played from the recordings; 'water' (wading) stays synthesised. */
export const RECORDED_SURFACES = Object.freeze(['grass', 'forest', 'dirt', 'gravel', 'sand', 'snow', 'rock', 'stone', 'wood']);
/** The looped beds and their files. */
export const NATURE_BEDS = Object.freeze({
  leaves: 'leaves-bed.mp3', boughs: 'boughs-bed.mp3', rustle: 'rustle-bed.mp3', streamNear: 'stream-near.mp3', streamFar: 'stream-far.mp3',
});
/**
 * A footstep's gain at full speed (the clips themselves carry each surface's level: dirt soft, stone firm). Owner,
 * 2026-12-07: "when you're walking or running, it's a little too loud ... reduced by at least 30%": 1.8 -> 1.08 (-40%).
 */
export const NATURE_STEP_GAIN = 1.08;
/** The wading steps, down by the same 40% (2026-12-07). */
export const NATURE_WADE_GAIN = 0.6;
/** The beds' loudness at full, for a bed recorded at -30 dBFS RMS (beds.json levels each file to that). */
export const NATURE_BED_GAIN = Object.freeze({ rustle: 0.5, leaves: 0.85, boughs: 0.7, rush: 0.42, streamNear: 0.35, streamFar: 0.20, shoreWaves: 0.35 });
export const SHORE_WAVE_FILE = 'shore-waves.mp3';
/** A single proximity bed, strongest at the shoreline, with no additive doubling. */
export function shoreWaveLevel(near = 0, far = 0) {
  return Math.max(clamp(near), 0.55 * clamp(far));
}
const WADING_VARIANTS = 6;

const curve = (out) => Float32Array.from({ length: 48 }, (_, i) => { const t = i / 47; return out ? Math.cos(t * Math.PI / 2) : Math.sin(t * Math.PI / 2); });
const FADE_IN = curve(false), FADE_OUT = curve(true);

export function createNatureSoundscape({ volume = NATURE_SOUND_VOLUME, target = globalThis, base = NATURE_SOUND_BASE,
  load = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); }),
  schedule = (fn) => setTimeout(fn, 0) } = {}) {
  const AC = target.AudioContext || target.webkitAudioContext;
  const off = { footstep() {}, landing() {}, leafBrush() {}, setBeds() {}, setMuted() {}, dispose() {}, ready: Promise.resolve(false), available: false, running: false };
  if (!AC) return off;
  let ctx = null, master = null, muted = false, disposed = false, sprite = null, clips = {}, bedLevels = {};
  const lastClip = new Map(), wading = new Map(), lastWade = new Map(), beds = {}, loopers = {};
  let seed = 1, resolveReady = () => {};
  const ready = new Promise((ok) => { resolveReady = ok; });

  const decode = (bytes) => new Promise((ok, fail) => { const p = ctx.decodeAudioData(bytes, ok, fail); if (p?.then) p.then(ok, fail); });
  const json = (bytes) => JSON.parse(new TextDecoder().decode(bytes));
  async function loadRecordings() {
    const [index, bytes, levels] = await Promise.all([load(base + 'footsteps.json'), load(base + 'footsteps.mp3'), load(base + 'beds.json').catch(() => null)]);
    if (disposed || !ctx) return false;
    clips = json(index).clips || {};
    bedLevels = levels ? json(levels).beds || {} : {};
    sprite = await decode(bytes);
    // Owner 2026-12-09: small waves are heard near water even while standing still.
    // Prefer one recording, retaining the old beds only if the new asset is unavailable.
    try {
      const buf = await decode(await load(base + SHORE_WAVE_FILE));
      if (!disposed && ctx) startLooper('shoreWaves', buf, bedLevels['shore-waves']?.rmsDb);
    } catch { /* retain the quieter legacy proximity beds */ }
    await Promise.all(Object.entries(NATURE_BEDS).filter(([name]) => !loopers.shoreWaves || !name.startsWith('stream')).map(async ([name, file]) => {
      try { const buf = await decode(await load(base + file)); if (!disposed && ctx) startLooper(name, buf, bedLevels[file.replace('.mp3', '')]?.rmsDb); }
      catch { /* that bed stays silent */ }
    }));
    return true;
  }

  // ---------------------------------------------------------------------------------------------------- one-shots
  const out = (gain, pan) => {
    const g = ctx.createGain(); g.gain.value = gain;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(master); }
    else g.connect(master);
    return g;
  };
  /** A clip from the recordings: never the same one twice running. False when there is none (not loaded yet). */
  const playClip = (key, gain, pan = 0, rate = 1) => {
    const list = clips[key];
    if (!sprite || !list?.length || !ctx || ctx.state !== 'running' || muted) return false;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === lastClip.get(key)) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    lastClip.set(key, i);
    const [at, length] = list[i];
    const src = ctx.createBufferSource(); src.buffer = sprite; src.playbackRate.value = rate;
    src.connect(out(gain, pan));
    src.start(ctx.currentTime, at, length + 0.03);
    return true;
  };
  // wading: the synthesised splashes the owner liked
  const wade = (key, landing) => {
    let pool = wading.get(key);
    if (!pool) { pool = []; wading.set(key, pool); }
    const make = () => {
      const data = synthFootstep('water', { sampleRate: ctx.sampleRate, seed: seed++, running: key.endsWith('run'), landing, intensity: 1 });
      const buf = ctx.createBuffer(1, data.length, ctx.sampleRate); buf.copyToChannel(data, 0); pool.push(buf);
    };
    if (!pool.length) make();
    if (pool.length < (landing ? 3 : WADING_VARIANTS)) schedule(() => { if (ctx && !disposed) make(); });
    const fresh = pool.length > 1 ? pool.filter((b) => b !== lastWade.get(key)) : pool;
    const buf = fresh[Math.floor(Math.random() * fresh.length)]; lastWade.set(key, buf);
    return buf;
  };
  const playBuffer = (buf, gain, pan = 0, rate = 1) => {
    if (!ctx || ctx.state !== 'running' || muted) return;
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    src.connect(out(gain, pan)); src.start();
  };

  // ------------------------------------------------------------------------------------------------------- beds
  /** A recording played end to start with an equal-power crossfade, so it never clicks or gaps. */
  function startLooper(name, buffer, rmsDb) {
    const level = Number.isFinite(rmsDb) ? Math.pow(10, (-30 - rmsDb) / 20) : 1;
    const gain = ctx.createGain(); gain.gain.value = 0;
    let pan = null;
    if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); gain.connect(pan); pan.connect(master); } else gain.connect(master);
    const xfade = Math.min(2.5, buffer.duration / 4);
    const looper = { gain, pan, level, wander: Math.random() * 10, target: 0, quietFor: 0, next: 0, playing: [], active: false };
    looper.tick = () => {
      const now = ctx.currentTime;
      if (!looper.active) return;
      if (looper.next < now) looper.next = now + 0.02;
      while (looper.next < now + 1.5) {
        const first = !looper.playing.length;
        const offset = first ? Math.random() * Math.max(0, buffer.duration - 3 * xfade) : 0;
        const length = buffer.duration - offset, at = looper.next;
        const src = ctx.createBufferSource(), env = ctx.createGain();
        src.buffer = buffer; env.gain.value = 0;
        env.gain.setValueCurveAtTime(FADE_IN, at, xfade);
        env.gain.setValueCurveAtTime(FADE_OUT, at + length - xfade, xfade);
        src.connect(env); env.connect(gain);
        src.start(at, offset); src.stop(at + length + 0.05);
        const item = { src, end: at + length + 0.05 };
        looper.playing.push(item);
        src.onended = () => { const k = looper.playing.indexOf(item); if (k >= 0) looper.playing.splice(k, 1); };
        looper.next = at + length - xfade;
      }
    };
    loopers[name] = looper;
  }
  const setBed = (name, value, ramp, dt) => {
    const l = loopers[name];
    if (!l) return;
    const v = clamp(value, 0, 2);
    l.quietFor = v > 0.002 ? 0 : l.quietFor + dt;
    if (v > 0.002 && !l.active) { l.active = true; l.playing.length = 0; }
    if (l.active && l.quietFor > 4) { l.active = false; for (const p of l.playing) { try { p.src.stop(ctx.currentTime + ramp * 3); } catch { /* ended */ } } }
    l.gain.gain.setTargetAtTime(v * l.level * (NATURE_BED_GAIN[name] ?? 0.3), ctx.currentTime, ramp);
    l.tick();
  };
  const noiseBed = (name, kind, filters) => {
    const data = synthNoise(kind, { sampleRate: ctx.sampleRate, seconds: 5, seed: name.length * 97 });
    const buf = ctx.createBuffer(1, data.length, ctx.sampleRate); buf.copyToChannel(data, 0);
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    let node = src;
    const nodes = filters.map((f) => { const b = ctx.createBiquadFilter(); b.type = f.type; b.frequency.value = f.freq; b.Q.value = f.q ?? 0.7; node.connect(b); node = b; return b; });
    const g = ctx.createGain(); g.gain.value = 0; node.connect(g); g.connect(master);
    src.start(ctx.currentTime + Math.random() * 0.1);
    beds[name] = { src, gain: g, filters: nodes };
  };

  function start() {
    if (disposed) return;
    if (ctx) { if (ctx.state === 'suspended') ctx.resume?.().catch?.(() => {}); return; }
    try { ctx = new AC(); } catch { return; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : volume;
    // a gentle limiter: many steps and beds together never clip
    if (ctx.createDynamicsCompressor) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      master.connect(comp); comp.connect(ctx.destination);
    } else master.connect(ctx.destination);
    noiseBed('rush', 'brown', [{ type: 'lowpass', freq: 400, q: 0.5 }]);
    loadRecordings().then(resolveReady, () => resolveReady(false));
  }
  const gesture = () => start();
  target.addEventListener?.('pointerdown', gesture, { passive: true });
  target.addEventListener?.('keydown', gesture, { passive: true });

  let time = 0;
  const jitter = () => 0.89 + Math.random() * 0.22; // about +-1 dB, step to step
  return {
    available: true,
    ready,
    get running() { return ctx?.state === 'running'; },
    get loaded() { return !!sprite; },
    /** A footstep. intensity 0-1 is the player's speed share (a slow walk is quiet, a full run is 1); pan -1 to 1. */
    footstep(surface, { running = false, intensity = 1, pan = 0 } = {}) {
      if (!ctx) return;
      const gain = clamp(intensity, 0, 1.2) * jitter();
      if (surface === 'water') { playBuffer(wade(`water:${running ? 'run' : 'walk'}`, false), gain * NATURE_WADE_GAIN, pan, 0.97 + Math.random() * 0.06); return; }
      playClip(`${surface}:${running ? 'run' : 'walk'}`, gain * NATURE_STEP_GAIN, pan, 0.97 + Math.random() * 0.06);
    },
    /** Landing from a jump or a fall: both feet and the body. */
    landing(surface, { intensity = 1 } = {}) {
      if (!ctx) return;
      const gain = clamp(intensity, 0.3, 1.2) * 0.8;
      if (surface === 'water') { playBuffer(wade('water:land', true), gain, 0, 0.96 + Math.random() * 0.06); return; }
      playClip(`${surface}:land`, gain * NATURE_STEP_GAIN, 0, 0.96 + Math.random() * 0.06);
    },
    /** Leaves pushed aside. */
    leafBrush({ intensity = 1 } = {}) {
      if (!ctx) return;
      playClip('brush:leaves', clamp(intensity, 0, 1.2) * 0.7 * jitter(), (Math.random() - 0.5) * 0.5, 0.94 + Math.random() * 0.12);
    },
    /** The beds' levels (0-1 each) from the director; the trees swell with the gusts and wander a little in pan. */
    setBeds({ rustle = 0, leaves = 0, boughs = 0, rush = 0, rushSpeed = 0, gust = 0, streamNear = 0, streamFar = 0 } = {}, dt = 1 / 60) {
      if (!ctx || ctx.state !== 'running') return;
      time += dt;
      const swell = 0.8 + 0.2 * Math.sin(time * 0.37 + Math.sin(time * 0.11) * 2) + 0.25 * gust;
      setBed('rustle', rustle, 0.12, dt);
      setBed('leaves', leaves * swell, 0.8, dt);
      setBed('boughs', boughs * swell, 1, dt);
      if (loopers.shoreWaves) {
        setBed('shoreWaves', shoreWaveLevel(streamNear, streamFar), 0.8, dt);
      } else {
        setBed('streamNear', clamp(streamNear), 0.6, dt);
        setBed('streamFar', clamp(streamFar) * (1 - clamp(streamNear)), 0.8, dt);
      }
      const r = beds.rush;
      if (r) {
        r.gain.gain.setTargetAtTime(clamp(rush) * NATURE_BED_GAIN.rush, ctx.currentTime, 0.2);
        r.filters[0].frequency.setTargetAtTime(300 + clamp(rushSpeed, 0, 80) * 40, ctx.currentTime, 0.3);
      }
      for (const name of ['leaves', 'boughs']) {
        const l = loopers[name];
        if (l?.pan) l.pan.pan.setTargetAtTime(0.3 * Math.sin(time * 0.13 + l.wander), ctx.currentTime, 1);
      }
    },
    /** The login and character screens: silent at once. */
    setMuted(value) {
      if (!!value === muted) return;
      muted = !!value;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, muted ? 0.01 : 0.4);
    },
    dispose() {
      disposed = true;
      target.removeEventListener?.('pointerdown', gesture); target.removeEventListener?.('keydown', gesture);
      try {
        for (const b of Object.values(beds)) b.src.stop();
        for (const l of Object.values(loopers)) for (const p of l.playing) p.src.stop();
        ctx?.close?.();
      } catch { /* already closed */ }
      ctx = null;
      resolveReady(false);
    },
  };
}
