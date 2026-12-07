// The atlas's nature sounds in the browser (Web Audio): footsteps by surface, landings, leaves brushed aside, and four
// beds: plants rustling as the player pushes through, the trees' leaves in the wind (with the deep sound of boughs in
// a strong wind) and the air rushing past when flying or falling fast. The samples are synthesised by natureSynth.mjs
// (a handful of variants per surface, made a few at a time in idle moments so a frame never waits); what to play and
// how loud comes from atlasNatureSounds.mjs's director. The audio context starts on the player's first key or click.
//
// createNatureSoundscape({ volume }) -> { footstep(surface, opts), landing(surface, opts), leafBrush(opts),
//   setBeds(beds, dt), setMuted(muted), warm(surfaces), dispose(), available, running }
/* global setTimeout */
import { synthFootstep, synthLeafBrush, synthNoise, SURFACES } from './natureSynth.mjs';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const NATURE_SOUND_VARIANTS = 6; // per surface and pace: each step picks one, never the same twice running
export const NATURE_SOUND_VOLUME = 0.7;
// The beds' loudness at full: plants rustling, the canopy, the boughs, the rush of air.
export const NATURE_BED_GAIN = Object.freeze({ rustle: 0.34, leaves: 0.34, boughs: 0.22, rush: 0.42 });

export function createNatureSoundscape({ volume = NATURE_SOUND_VOLUME, target = globalThis, schedule = (fn) => setTimeout(fn, 0) } = {}) {
  const AC = target.AudioContext || target.webkitAudioContext;
  const off = { footstep() {}, landing() {}, leafBrush() {}, setBeds() {}, setMuted() {}, warm() {}, dispose() {}, available: false, running: false };
  if (!AC) return off;
  let ctx = null, master = null, muted = false, disposed = false;
  const pools = new Map(), last = new Map(), queue = [], beds = {};
  let seed = 1;

  const make = (key) => {
    const [kind, surface, pace] = key.split(':');
    const sr = ctx.sampleRate, s = seed++;
    const data = kind === 'brush' ? synthLeafBrush({ sampleRate: sr, seed: s })
      : synthFootstep(surface, { sampleRate: sr, seed: s, running: pace === 'run', landing: kind === 'land', intensity: 1 });
    const buf = ctx.createBuffer(1, data.length, sr);
    buf.copyToChannel(data, 0);
    let pool = pools.get(key);
    if (!pool) { pool = []; pools.set(key, pool); }
    pool.push(buf);
    return buf;
  };
  let pumping = false;
  const pump = () => {
    if (disposed || !ctx) { pumping = false; return; }
    const key = queue.shift();
    if (!key) { pumping = false; return; }
    if ((pools.get(key)?.length || 0) < (key.startsWith('land') ? 3 : NATURE_SOUND_VARIANTS)) make(key);
    schedule(pump);
  };
  const want = (key, count) => {
    for (let i = (pools.get(key)?.length || 0) + queue.filter((k) => k === key).length; i < count; i++) queue.push(key);
    if (!pumping && queue.length) { pumping = true; schedule(pump); }
  };
  /** A buffer for `key` (made now if there is none yet), never the one played just before. */
  const pick = (key, count = NATURE_SOUND_VARIANTS) => {
    let pool = pools.get(key);
    if (!pool?.length) make(key), pool = pools.get(key);
    want(key, count);
    const fresh = pool.length > 1 ? pool.filter((b) => b !== last.get(key)) : pool;
    const buf = fresh[Math.floor(Math.random() * fresh.length)];
    last.set(key, buf);
    return buf;
  };
  const shot = (buf, gain, pan = 0, rate = 1) => {
    if (!ctx || ctx.state !== 'running' || muted) return;
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain;
    let node = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); node = p; }
    src.connect(g); node.connect(master);
    src.start();
  };
  const loop = (name, kind, filters, gain = 0) => {
    const src = ctx.createBufferSource();
    const data = synthNoise(kind, { sampleRate: ctx.sampleRate, seconds: 5, seed: name.length * 97 });
    const buf = ctx.createBuffer(1, data.length, ctx.sampleRate); buf.copyToChannel(data, 0);
    src.buffer = buf; src.loop = true;
    let node = src;
    const nodes = filters.map((f) => { const b = ctx.createBiquadFilter(); b.type = f.type; b.frequency.value = f.freq; b.Q.value = f.q ?? 0.7; if (f.gain) b.gain.value = f.gain; node.connect(b); node = b; return b; });
    const g = ctx.createGain(); g.gain.value = gain;
    let pan = null;
    if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); node.connect(pan); pan.connect(g); } else node.connect(g);
    g.connect(master);
    src.start(ctx.currentTime + Math.random() * 0.1);
    beds[name] = { src, gain: g, filters: nodes, pan, wander: Math.random() * 10 };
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
    loop('rustle', 'pink', [{ type: 'bandpass', freq: 3000, q: 0.7 }, { type: 'highshelf', freq: 6000, gain: -6 }]);
    loop('leaves', 'pink', [{ type: 'bandpass', freq: 1900, q: 0.5 }, { type: 'peaking', freq: 4500, q: 0.8, gain: 3 }]);
    loop('boughs', 'brown', [{ type: 'lowpass', freq: 260, q: 0.6 }]);
    loop('rush', 'brown', [{ type: 'lowpass', freq: 400, q: 0.5 }]);
    for (const s of ['grass', 'forest', 'dirt', 'gravel', 'sand']) { want(`step:${s}:walk`, 3); want(`step:${s}:run`, 2); }
  }
  const gesture = () => start();
  target.addEventListener?.('pointerdown', gesture, { passive: true });
  target.addEventListener?.('keydown', gesture, { passive: true });

  const set = (name, value, ramp = 0.25) => { const b = beds[name]; if (b && ctx) b.gain.gain.setTargetAtTime(value, ctx.currentTime, ramp); };
  let time = 0;
  return {
    available: true,
    get running() { return ctx?.state === 'running'; },
    /** A footstep: running quicker and firmer; intensity 0-1.5; pan -1 (left) to 1. */
    footstep(surface, { running = false, intensity = 1, pan = 0 } = {}) {
      if (!ctx || !SURFACES.includes(surface)) return;
      shot(pick(`step:${surface}:${running ? 'run' : 'walk'}`), clamp(intensity, 0, 1.5) * (0.92 + Math.random() * 0.16), pan, 0.97 + Math.random() * 0.06);
    },
    /** Landing from a jump or a fall: both feet and the body. */
    landing(surface, { intensity = 1 } = {}) {
      if (!ctx || !SURFACES.includes(surface)) return;
      shot(pick(`land:${surface}:walk`, 3), clamp(intensity, 0.3, 1.5), 0, 0.96 + Math.random() * 0.06);
    },
    /** Leaves pushed aside. */
    leafBrush({ intensity = 1 } = {}) {
      if (!ctx) return;
      shot(pick('brush:leaves:walk'), clamp(intensity, 0, 1.2), (Math.random() - 0.5) * 0.5, 0.92 + Math.random() * 0.16);
    },
    /** The beds' levels (0-1 each) from the director; the leaves swell with the gusts and wander a little in pan. */
    setBeds({ rustle = 0, leaves = 0, boughs = 0, rush = 0, rushSpeed = 0, gust = 0 } = {}, dt = 1 / 60) {
      if (!ctx || ctx.state !== 'running') return;
      time += dt;
      const swell = 0.75 + 0.25 * Math.sin(time * 0.37 + Math.sin(time * 0.11) * 2) + 0.2 * gust;
      set('rustle', clamp(rustle) * NATURE_BED_GAIN.rustle, 0.08);
      set('leaves', clamp(leaves) * swell * NATURE_BED_GAIN.leaves, 0.6);
      set('boughs', clamp(boughs) * swell * NATURE_BED_GAIN.boughs, 0.8);
      set('rush', clamp(rush) * NATURE_BED_GAIN.rush, 0.2);
      beds.rush?.filters[0].frequency.setTargetAtTime(300 + clamp(rushSpeed, 0, 80) * 40, ctx.currentTime, 0.3);
      for (const name of ['leaves', 'boughs']) {
        const b = beds[name];
        if (b?.pan) b.pan.pan.setTargetAtTime(0.35 * Math.sin(time * 0.13 + b.wander), ctx.currentTime, 1);
      }
    },
    /** The login and character screens: silent at once. */
    setMuted(value) {
      if (!!value === muted) return;
      muted = !!value;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, muted ? 0.01 : 0.4);
    },
    warm(surfaces = SURFACES) { if (ctx) for (const s of surfaces) want(`step:${s}:walk`, NATURE_SOUND_VARIANTS); },
    dispose() {
      disposed = true;
      target.removeEventListener?.('pointerdown', gesture); target.removeEventListener?.('keydown', gesture);
      try { for (const b of Object.values(beds)) b.src.stop(); ctx?.close?.(); } catch { /* already closed */ }
      ctx = null;
    },
  };
}
