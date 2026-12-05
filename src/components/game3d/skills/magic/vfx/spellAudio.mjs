/* global window */ // browser global (eslint.config.js gives browser globals to .js/.jsx only)
// Spell sounds for the Skill Book viewer: real recordings only (owner, 2026-12-04: no 8-bit, 32-bit or 64-bit
// sound). Nothing here is synthesized: no oscillators, no generated noise, no bit-crushing, no stepped pitch.
// Every spell sound is a mix of recordings already in the repo, layered, re-pitched, filtered and given a little
// room reverb:
//   g:  public/game3d/audio        the owner's own recordings (sword swings, blade and heavy impacts, armor break ...)
//   d:  public/audio/duelist/sfx   the Duelist ability effects made with ElevenLabs (fire, slams, chimes, roars ...)
//   m:  public/audio/magic/sfx     spell-specific recordings, made by tools/game3d-magic/record-spell-sounds.mjs and
//                                  listed in its sfx.json. A recording named for a sound (or `<sound>_<element>`)
//                                  replaces that sound's mix. The list ships empty until the owner records them.
// A missing or undecodable file is skipped: the spell plays quieter or silent, never a stand-in tone.
// Off until the player turns sound on (browsers also want that click). Viewer only; the world keeps its own audio.

const FOLDERS = { g: '/game3d/audio/', d: '/audio/duelist/sfx/', m: '/audio/magic/sfx/' };
const MAGIC_LIST = '/audio/magic/sfx/sfx.json';

/** Named groups of interchangeable recordings; one is picked at random on each play. */
export const SPELL_SOUND_LIBRARY = {
  // the owner's recordings
  swordSwing: ['g:swing-sword-01', 'g:swing-sword-02'],
  whooshHigh: ['g:swing-whoosh-01', 'g:swing-whoosh-02', 'g:swing-whoosh-03'],
  whooshMid: ['g:swing-whoosh-04', 'g:swing-whoosh-05'],
  impactBlade: ['g:impact-blade-01', 'g:impact-blade-02'],
  impactSlash: ['g:impact-slash-01', 'g:impact-slash-02'],
  impactHeavy: ['g:impact-heavy-01'],
  finisher: ['g:combo-finisher-01'],
  crunch: ['g:monster-death-02'],
  armorBreak: ['g:armor-break-01'],
  // the Duelist effects
  energySwing: ['d:swing', 'd:swing-2', 'd:swing-3'],
  energySwingHeavy: ['d:swingHeavy', 'd:swingHeavy-2'],
  hitBody: ['d:hitBody', 'd:hitBody-2', 'd:hitBody-3'],
  hitGlass: ['d:hitVeil', 'd:hitVeil-2'],
  hitChime: ['d:hitShield', 'd:hitShield-2'],
  crackle: ['d:block', 'd:block-2', 'd:block-3'],
  ring: ['d:parry', 'd:parry-2'],
  forceBlast: ['d:push', 'd:push-2'],
  suction: ['d:pull'],
  heave: ['d:throw'],
  shove: ['d:shove'],
  dash: ['d:dash'],
  airDash: ['d:airDash'],
  quickstep: ['d:quickstep'],
  leap: ['d:leapWhoosh'],
  spinThrow: ['d:bladeThrow'],
  blink: ['d:blink'],
  vanish: ['d:cloak'],
  shatter: ['d:collapse'],
  mindPulse: ['d:dominate'],
  glassCrack: ['d:dominanceBreak'],
  powerUp: ['d:empower'],
  grip: ['d:executionPull'],
  stab: ['d:executionStab'],
  ignite: ['d:fireIgnite'],
  fireLoop: ['d:fireLoop'],
  groundSlam: ['d:groundSlam'],
  shockwave: ['d:repulseSlam'],
  lift: ['d:levitate'],
  mend: ['d:mend'],
  sanctuary: ['d:sanctuary'],
  roarM: ['d:rageRoar_m'],
  roarF: ['d:rageRoar_f'],
  riposte: ['d:counter'],
};

// layer: [library group, { gain, rate, absRate, delay, hp, lp, rev (reversed), dur, loop, offset, pan, send, fadeIn }];
// opts.pitch scales every layer's rate unless absRate is set.
const byElement = (o, table, fallback) => table[o.element] || table[fallback] || [];

const SOUNDS = {
  charge: (o) => byElement(o, {
    fire: [['ignite', { gain: 0.38, rate: 1.12, dur: o.seconds || 0.9, fadeIn: 0.12 }], ['powerUp', { gain: 0.28 }]],
    frost: [['lift', { gain: 0.9, rate: 1.25, hp: 350, dur: o.seconds || 1.1, fadeIn: 0.15 }], ['hitChime', { gain: 0.25, rate: 1.4, delay: 0.22 }]],
    shock: [['powerUp', { gain: 0.38, rate: 1.1 }], ['crackle', { gain: 0.2, rate: 1.3, hp: 1400, delay: 0.12 }], ['crackle', { gain: 0.16, rate: 1.45, hp: 1400, delay: 0.42 }]],
    blood: [['mindPulse', { gain: 0.75, rate: 1.1, dur: o.seconds || 1.2 }]],
    crimson: [['mindPulse', { gain: 0.75, rate: 1.1, dur: o.seconds || 1.2 }]],
    soul: [['mindPulse', { gain: 0.6, rate: 1.2, dur: o.seconds || 1.2 }], ['vanish', { gain: 0.3 }]],
    holy: [['mend', { gain: 0.42, dur: o.seconds || 1.3 }]],
    nature: [['mend', { gain: 0.36, rate: 0.92, dur: o.seconds || 1.3 }], ['lift', { gain: 0.2, rate: 1.1, dur: 1 }]],
    default: [['powerUp', { gain: 0.48, dur: o.seconds || undefined }]],
  }, 'default'),
  inhale: () => [['suction', { gain: 0.55, rate: 1.1 }]],
  whoosh: (o) => ((o.pitch ?? 1) < 0.8
    ? [['energySwingHeavy', { gain: o.quiet ? 0.16 : 0.5, rate: 0.7 + 0.3 * (o.pitch ?? 1), absRate: true }]] // a deep, big swing
    : [['whooshMid', { gain: o.quiet ? 0.18 : 0.7 }], ['whooshHigh', { gain: o.quiet ? 0.08 : 0.28, delay: 0.02 }]]),
  impact: (o) => [
    ...byElement(o, {
      fire: [['hitBody', { gain: 0.5 }], ['ignite', { gain: 0.32, offset: 0.05, dur: 0.6 }]],
      frost: [['hitGlass', { gain: 0.55 }], ['hitBody', { gain: 0.28 }]],
      shock: [['crackle', { gain: 0.5 }], ['hitBody', { gain: 0.25 }]],
      earth: [['shockwave', { gain: 0.45, dur: 0.8 }], ['hitBody', { gain: 0.38 }]],
      arcane: [['hitChime', { gain: 0.32 }], ['hitBody', { gain: 0.4 }]],
      crimson: [['stab', { gain: 0.5 }]],
      blood: [['stab', { gain: 0.5 }]],
      default: [['hitBody', { gain: 0.55 }], ['impactHeavy', { gain: 0.25, lp: 2400 }]],
    }, 'default'),
    ...(o.big ? [['impactHeavy', { gain: 0.45 }]] : []),
  ],
  explosion: (o) => [
    ...byElement(o, {
      fire: [['ignite', { gain: 0.7 }], ['groundSlam', { gain: 0.62 }]],
      frost: [['shatter', { gain: 0.6 }], ['shockwave', { gain: 0.55 }]],
      shock: [['crackle', { gain: 0.45 }], ['ring', { gain: 0.3, rate: 0.9 }], ['groundSlam', { gain: 0.55 }]],
      default: [['groundSlam', { gain: 0.65 }], ['forceBlast', { gain: 0.45 }]],
    }, 'default'),
    ...(o.big ? [['shockwave', { gain: 0.55, rate: 0.85, delay: 0.05, lp: 2000, send: 0.45 }]] : []),
  ],
  stream: (o) => {
    const seconds = o.seconds || 1.3;
    if (o.element === 'frost') return [['lift', { gain: 0.85, rate: 1.3, hp: 400, loop: true, dur: seconds, fadeIn: 0.12 }], ['forceBlast', { gain: 0.4, rate: 1.5, hp: 900 }], ['hitGlass', { gain: 0.3, rate: 1.3, hp: 600, delay: seconds * 0.4 }]];
    if (o.element === 'shock') {
      const out = [['powerUp', { gain: 0.24, rate: 1.3, dur: seconds }]];
      for (let t = 0; t < seconds; t += 0.17 + Math.random() * 0.08) out.push(['crackle', { gain: 0.12 + Math.random() * 0.1, rate: 1.1 + Math.random() * 0.5, hp: 1200, delay: t, dur: 0.3 }]);
      return out;
    }
    return [['ignite', { gain: 0.4, dur: 0.8 }], ['fireLoop', { gain: 0.6, loop: true, dur: seconds, fadeIn: 0.1, offset: Math.random() * 2 }]];
  },
  zap: () => [['crackle', { gain: 0.55, rate: 1.25, hp: 1000 }]],
  thunder: () => [
    ['ring', { gain: 0.5, rate: 0.8, hp: 600 }], ['crackle', { gain: 0.38, rate: 0.9 }],
    ['groundSlam', { gain: 0.72, rate: 0.6, lp: 900, delay: 0.04, send: 0.5 }],
    ['shockwave', { gain: 0.55, rate: 0.5, lp: 600, delay: 0.16, send: 0.55 }],
  ],
  nova: (o) => byElement(o, {
    frost: [['shatter', { gain: 0.55 }], ['forceBlast', { gain: 0.55 }]],
    fire: [['ignite', { gain: 0.55 }], ['forceBlast', { gain: 0.55 }]],
    shock: [['crackle', { gain: 0.45 }], ['forceBlast', { gain: 0.55 }]],
    default: [['forceBlast', { gain: 0.7 }], ['shockwave', { gain: 0.35, rate: 1.2 }]],
  }, 'default'),
  rune: () => [['sanctuary', { gain: 0.38, dur: 1.4 }], ['powerUp', { gain: 0.26, rate: 0.8 }]],
  wind: (o) => [
    ['lift', { gain: 0.46, rate: 0.7, lp: 1800, loop: true, dur: o.seconds || 2, fadeIn: 0.4 }],
    ['forceBlast', { gain: 0.36, rate: 0.6, lp: 1200 }],
  ],
  ice: () => [['hitGlass', { gain: 0.9, rate: 1.2, hp: 600 }]],
  chime: (o) => (o.short ? [['hitChime', { gain: 0.5 }]] : [['mend', { gain: 0.5, dur: o.seconds || undefined }]]),
  heal: (o) => [['mend', { gain: 0.58 }], ...(o.grand ? [['sanctuary', { gain: 0.5 }]] : [])],
  pulse: () => [['forceBlast', { gain: 0.48, rate: 1.1 }], ['mend', { gain: 0.26, rate: 0.8 }]],
  rumble: (o) => [['shockwave', { gain: 0.58, rate: 0.55, lp: 700, dur: (o.seconds || 1) + 0.4 }]],
  chains: () => [['grip', { gain: 0.45 }], ['impactSlash', { gain: 0.3, rate: 0.8, delay: 0.1 }], ['ring', { gain: 0.22, rate: 0.75, delay: 0.22 }]],
  flash: () => [['blink', { gain: 0.45, rate: 1.2 }], ['hitChime', { gain: 0.28, rate: 1.2 }]],
  dread: () => [['mindPulse', { gain: 0.75, rate: 0.75 }]],
  soul: () => [['mindPulse', { gain: 0.6, rate: 1.05 }], ['vanish', { gain: 0.38 }]],
  mirror: () => [['vanish', { gain: 0.6 }], ['hitChime', { gain: 0.3, rate: 1.3 }]],
  glass: () => [['glassCrack', { gain: 0.52 }]],
  veil: () => [['vanish', { gain: 0.58 }]],
  drain: (o) => [
    ['grip', { gain: 0.42 }], ['suction', { gain: 0.42, rate: 0.85 }],
    ['mindPulse', { gain: 0.24, rate: 0.6, lp: 1500, dur: o.seconds || 1.4 }],
  ],
  swarm: (o) => {
    const seconds = o.seconds || 2;
    const out = [['vanish', { gain: 0.4, rate: 0.8 }]];
    // wing flutters: the owner's high whooshes, pitched up and scattered across the cast
    for (let t = 0; t < seconds; t += 0.07 + Math.random() * 0.09) out.push(['whooshHigh', { gain: 0.08 + Math.random() * 0.08, rate: 1.6 + Math.random() * 0.6, delay: t, pan: Math.random() * 1.4 - 0.7, send: 0.15 }]);
    return out;
  },
  slam: () => [['groundSlam', { gain: 0.82 }], ['impactHeavy', { gain: 0.32, lp: 1500 }]],
  shout: (o) => [[o.voice === 'f' ? 'roarF' : 'roarM', { gain: 0.72, dur: 1.6 }], ['forceBlast', { gain: 0.38, rate: 0.8, delay: 0.1 }]],
  dash: () => [['dash', { gain: 0.58 }], ['airDash', { gain: 0.26, rate: 1.1 }]],
  slash: () => [['swordSwing', { gain: 0.85 }], ['energySwing', { gain: 0.3 }]],
  razor: (o) => [['whooshHigh', { gain: o.quiet ? 0.16 : 0.5, rate: 1.1 }], ...(o.quiet ? [] : [['impactSlash', { gain: 0.32 }]])],
  bow: () => [['whooshMid', { gain: 0.34, rate: 1.3 }], ['spinThrow', { gain: 0.22, rate: 1.5, dur: 0.4 }]],
  lockon: () => [['powerUp', { gain: 0.32, rate: 1.25 }], ['hitChime', { gain: 0.14, rate: 1.5 }]],
  portal: () => [['blink', { gain: 0.28, dur: 0.6 }]],
  launch: () => [['spinThrow', { gain: 0.42, dur: 0.7 }], ['whooshMid', { gain: 0.28 }]],
  steel: () => [['impactSlash', { gain: 0.48 }], ['ring', { gain: 0.22, rate: 1.1 }]],
  crystal: () => [['shatter', { gain: 0.6, dur: 0.8 }], ['hitGlass', { gain: 0.5 }]],
  // until a wolf howl is recorded (record-spell-sounds.mjs makes one): a lowered psychic pulse with a rising rush
  howl: () => [['mindPulse', { gain: 0.7, rate: 0.6, lp: 2600, send: 0.5 }], ['lift', { gain: 0.3, rate: 0.8, dur: 1.2 }]],
  roar: () => [['roarM', { gain: 0.66, rate: 0.62, lp: 3000, send: 0.45 }], ['groundSlam', { gain: 0.38, rate: 0.5, lp: 500 }]],
  weave: (o) => [['lift', { gain: 0.6, rate: 0.8, loop: true, dur: o.seconds || 2.6, fadeIn: 0.5 }], ['mindPulse', { gain: 0.35, rate: 0.9 }]],
  vortex: (o) => [
    ['suction', { gain: 0.48, rate: 0.6 }],
    ['lift', { gain: 0.42, rate: 0.55, lp: 1500, loop: true, dur: o.seconds || 3.2, fadeIn: 0.4 }],
    ['grip', { gain: 0.28, rate: 0.7, delay: (o.seconds || 3.2) * 0.5 }],
  ],
  vacuum: () => [['groundSlam', { gain: 0.55, rev: true }], ['suction', { gain: 0.36 }]],
  xslash: () => [
    ['energySwingHeavy', { gain: 0.58, pan: -0.45 }], ['energySwingHeavy', { gain: 0.58, pan: 0.45, delay: 0.09 }],
    ['finisher', { gain: 0.58, delay: 0.15 }],
  ],
  ignite: () => [['ignite', { gain: 0.68 }]],
  time: () => [['lift', { gain: 0.55, rate: 0.7, rev: true }], ['mindPulse', { gain: 0.45, rate: 0.5, lp: 1200 }]],
  summon: (o) => [
    ['sanctuary', { gain: 0.32, rate: 0.8, dur: 1.6 }], ['powerUp', { gain: 0.32, rate: 0.7 }],
    ...byElement(o, {
      fire: [['ignite', { gain: 0.28, delay: 0.3 }]],
      frost: [['shatter', { gain: 0.18, rate: 1.2, delay: 0.3 }]],
      shock: [['crackle', { gain: 0.22, delay: 0.3 }]],
    }, 'none'),
  ],
  bite: () => [['hitBody', { gain: 0.5 }], ['crunch', { gain: 0.22, dur: 0.4 }]],
  beam: () => [['lift', { gain: 0.55, rate: 1.4, dur: 0.9 }], ['powerUp', { gain: 0.3, rate: 1.6 }]],
};

export const SPELL_SOUND_NAMES = Object.freeze(Object.keys(SOUNDS));

/** The layers a sound would play (variants are chosen at play time). For tests and tools. */
export function spellSoundLayers(name, opts = {}) {
  const make = SOUNDS[name];
  return make ? make(opts) : [];
}

/** Every recording the mixes use, as paths under public/. */
export function spellSoundFiles() {
  const files = new Set();
  for (const list of Object.values(SPELL_SOUND_LIBRARY)) for (const ref of list) files.add(fileOf(ref));
  return [...files].sort();
}

function fileOf(ref) {
  const [folder, name] = ref.split(':');
  return `${FOLDERS[folder].replace(/^\//, '')}${name}${name.endsWith('.mp3') ? '' : '.mp3'}`;
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clampPan = (v) => Math.max(-1, Math.min(1, Number(v) || 0));

/**
 * Schedule one sound's layers on any BaseAudioContext (the live one, or an OfflineAudioContext in tests).
 * `buffers` maps a library ref ('d:groundSlam') to a decoded AudioBuffer; `reverse` returns a reversed copy.
 */
export function scheduleSpellSound(ctx, { dry, wet, buffers, reverse, overrides }, name, opts = {}) {
  const override = overrides?.get(`${name}_${opts.element}`) || overrides?.get(name);
  const layers = override
    ? [[null, { refs: override.files, gain: override.gain ?? 0.8, loop: override.loop, dur: override.loop ? (opts.seconds || 2) : undefined, fadeIn: override.loop ? 0.1 : 0 }]]
    : spellSoundLayers(name, opts);
  const t0 = ctx.currentTime + 0.01;
  let scheduled = 0;
  for (const [group, L = {}] of layers) {
    const ref = pick(L.refs || SPELL_SOUND_LIBRARY[group] || []);
    let buffer = ref && buffers.get(ref);
    if (!buffer) continue;
    if (L.rev) buffer = reverse(buffer);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = !!L.loop;
    const rate = (L.rate ?? 1) * (L.absRate ? 1 : (opts.pitch ?? 1)) * (1 + (Math.random() * 2 - 1) * 0.03);
    src.playbackRate.value = rate;
    let node = src;
    if (L.hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = L.hp; f.Q.value = 0.7; node.connect(f); node = f; }
    if (L.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = L.lp; f.Q.value = 0.7; node.connect(f); node = f; }
    const level = (L.gain ?? 0.6) * (override && opts.quiet ? 0.35 : 1); // the mixes already read opts.quiet
    const start = t0 + (L.delay ?? 0);
    const offset = Math.min(L.offset ?? 0, Math.max(0, buffer.duration - 0.05));
    const natural = (buffer.duration - offset) / rate;
    const length = L.loop ? (L.dur ?? natural) : Math.min(natural, L.dur ?? natural);
    const g = ctx.createGain();
    if (L.fadeIn) { g.gain.setValueAtTime(0.0001, start); g.gain.linearRampToValueAtTime(level, start + L.fadeIn); } else g.gain.setValueAtTime(level, start);
    if (L.loop || length < natural - 0.01) {
      const fade = Math.min(0.25, length * 0.3);
      g.gain.setValueAtTime(level, Math.max(start + (L.fadeIn || 0), start + length - fade));
      g.gain.linearRampToValueAtTime(0.0001, start + length);
    }
    const pan = ctx.createStereoPanner();
    pan.pan.value = clampPan(L.pan ?? opts.pan ?? 0);
    node.connect(g).connect(pan).connect(dry);
    if (wet) { const send = ctx.createGain(); send.gain.value = L.send ?? 0.22; pan.connect(send).connect(wet); }
    src.start(start, offset);
    src.stop(start + length + 0.03);
    scheduled++;
  }
  return scheduled;
}

/** Fetch and decode every recording the mixes use, plus any spell recordings listed in the magic sfx.json. */
export async function loadSpellSoundBank(ctx, { base = '', fetchImpl = globalThis.fetch?.bind(globalThis) } = {}) {
  const buffers = new Map();
  const overrides = new Map();
  if (!fetchImpl) return { buffers, overrides };
  const decode = (url) => fetchImpl(url).then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => (b ? ctx.decodeAudioData(b) : null)).catch(() => null);
  const refs = [...new Set(Object.values(SPELL_SOUND_LIBRARY).flat())];
  await Promise.all(refs.map(async (ref) => { const buf = await decode(base + '/' + fileOf(ref)); if (buf) buffers.set(ref, buf); }));
  try {
    const list = await fetchImpl(base + MAGIC_LIST).then((r) => (r.ok ? r.json() : { sounds: {} }));
    for (const [name, spec] of Object.entries(list?.sounds || {})) {
      const files = [];
      for (const file of spec.files || []) {
        const ref = `m:${file}`;
        const buf = await decode(base + FOLDERS.m + file);
        if (buf) { buffers.set(ref, buf); files.push(ref); }
      }
      if (files.length) overrides.set(name, { files, gain: spec.gain, loop: !!spec.loop });
    }
  } catch { /* no spell recordings yet */ }
  return { buffers, overrides };
}

function makeReverser(ctx) {
  const cache = new WeakMap();
  return (buffer) => {
    if (cache.has(buffer)) return cache.get(buffer);
    const out = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) out.getChannelData(ch).set(buffer.getChannelData(ch).slice().reverse());
    cache.set(buffer, out);
    return out;
  };
}

/** A small stone-room reverb: the impulse response is a decaying, darkening tail (it only colours the recordings). */
function roomImpulse(ctx, seconds = 1.6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let smooth = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const k = 0.15 + 0.8 * t; // later reflections lose their highs
      smooth = smooth * k + (Math.random() * 2 - 1) * (1 - k);
      d[i] = smooth * (1 - t) ** 2.2 * 0.9;
    }
  }
  return ir;
}

/** Build the output chain (dry + room send -> compressor -> master) on a context. */
export function createSpellSoundOutput(ctx, destination = ctx.destination, volume = 0.7) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
  const master = ctx.createGain(); master.gain.value = volume;
  const dry = ctx.createGain();
  const reverb = ctx.createConvolver(); reverb.buffer = roomImpulse(ctx);
  const wet = ctx.createGain(); wet.gain.value = 0.55;
  dry.connect(comp); reverb.connect(wet).connect(comp); comp.connect(master).connect(destination);
  return { dry, wet: reverb, master };
}

export function createSpellAudio({ base = '' } = {}) {
  let ctx = null, out = null, bank = null, loading = null, reverse = null;
  let enabled = false;
  let volume = 0.7;

  function init() {
    if (ctx || typeof window === 'undefined') return !!ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    out = createSpellSoundOutput(ctx, ctx.destination, enabled ? volume : 0);
    reverse = makeReverser(ctx);
    return true;
  }
  function preload() {
    if (!init()) return Promise.resolve(null);
    loading ||= loadSpellSoundBank(ctx, { base }).then((b) => { bank = b; return b; }).catch(() => null);
    return loading;
  }

  return {
    get enabled() { return enabled; },
    /** Resolves once the recordings are decoded (the viewer can show "loading sounds"). */
    preload,
    setEnabled(on) {
      enabled = !!on;
      if (enabled && init()) { if (ctx.state === 'suspended') ctx.resume(); preload(); }
      if (out) out.master.gain.setTargetAtTime(enabled ? volume : 0, ctx.currentTime, 0.04);
    },
    setVolume(v) { volume = Math.max(0, Math.min(1, Number(v) || 0)); if (out && enabled) out.master.gain.setTargetAtTime(volume, ctx.currentTime, 0.04); },
    play(name, opts = {}) {
      if (enabled && ctx && ctx.state === 'suspended') ctx.resume().catch?.(() => {}); // after the player's first click or key
      if (!enabled || !ctx || !bank || ctx.state !== 'running') return 0;
      try { return scheduleSpellSound(ctx, { dry: out.dry, wet: out.wet, buffers: bank.buffers, reverse, overrides: bank.overrides }, name, opts); } catch { return 0; /* a sound must never break the viewer */ }
    },
    dispose() { try { ctx?.close(); } catch { /* already closed */ } ctx = null; bank = null; loading = null; },
  };
}
