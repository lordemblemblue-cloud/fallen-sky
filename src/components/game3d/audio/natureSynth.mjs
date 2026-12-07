// The atlas's nature sounds, synthesised (owner, 2026-12-06 21:19 EST: footsteps on the ground, grass and sand; a
// sound when walking through plants; the trees when the wind blows). Pure functions that write samples into a
// Float32Array: no Web Audio here, so the same code runs in the game (natureSoundscape.mjs turns them into buffers)
// and in the tests. No recordings are used, so nothing needs a licence and nothing has to be downloaded.
//
// A footstep is modelled the way it sounds: the heel, then the toe a little later (closer together when running),
// each a contact made of
//   - the body's weight on the ground: a short, low thud (deep and dull on earth, almost none on sand or snow,
//     hollow and ringing on boards);
//   - the surface itself: filtered noise for the rustle or the hiss, and "grains", many tiny clicks in a band, for
//     what breaks or shifts underfoot (blades of grass, dry leaves, gravel, crusted snow).
// Each call takes a seed, so every step is a little different (pitch, timing, loudness, which grains), never the
// same sample twice in a row.

const TAU = Math.PI * 2;

/** A small, fast, seedable random source (mulberry32). */
export function seededRandom(seed = 1) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An RBJ biquad, run over a buffer in place. type: 'lowpass' | 'highpass' | 'bandpass' | 'peak'. */
export function biquad(buf, sampleRate, type, freq, q = 0.707, gainDb = 0) {
  const w = TAU * Math.min(freq, sampleRate * 0.45) / sampleRate, cs = Math.cos(w), sn = Math.sin(w), alpha = sn / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
  else if (type === 'highpass') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
  else if (type === 'bandpass') { b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
  else { const A = Math.pow(10, gainDb / 40); b0 = 1 + alpha * A; b1 = -2 * cs; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cs; a2 = 1 - alpha / A; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; buf[i] = y;
  }
  return buf;
}

/** A raised-cosine fade over the last `frac` of a buffer, so no part ever ends with a click. */
function fadeTail(buf, frac = 0.3) {
  const n = Math.max(1, Math.round(buf.length * frac)), start = buf.length - n;
  for (let i = 0; i < n; i++) buf[start + i] *= 0.5 + 0.5 * Math.cos(Math.PI * (i / n));
  return buf;
}
function peakOf(buf) { let p = 0; for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > p) p = v; } return p; }
function normalise(buf, peak) { const p = peakOf(buf); if (p > 1e-9) for (let i = 0; i < buf.length; i++) buf[i] *= peak / p; return buf; }
function mixInto(out, src, at, gain = 1) {
  for (let i = 0, j = at; i < src.length && j < out.length; i++, j++) if (j >= 0) out[j] += src[i] * gain;
}

/** Noise shaped by a band and an envelope (attack, then an exponential decay). */
function noiseBurst(sr, rnd, { seconds, attack, decay, band = null, low = null, high = null, q = 0.7 }) {
  const n = Math.max(1, Math.round(seconds * sr)), b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = rnd() * 2 - 1;
  if (band) biquad(b, sr, 'bandpass', band, q);
  if (high) biquad(b, sr, 'highpass', high, 0.707);
  if (low) biquad(b, sr, 'lowpass', low, 0.707);
  const a = Math.max(1, Math.round(attack * sr));
  for (let i = 0; i < n; i++) b[i] *= (i < a ? i / a : 1) * Math.exp(-(i - Math.min(i, a)) / (decay * sr));
  return fadeTail(b);
}
/** The weight landing: a short low sine with a little downward glide, and a dull noise knock. */
function thud(sr, rnd, { f0, decay, seconds = 0.16 }) {
  const n = Math.round(seconds * sr), b = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, f = f0 * (1 + 0.35 * Math.exp(-t / 0.012));
    phase += TAU * f / sr;
    b[i] = Math.sin(phase) * Math.exp(-t / decay) * Math.min(1, i / (0.0015 * sr));
  }
  const knock = noiseBurst(sr, rnd, { seconds: Math.min(seconds, 0.05), attack: 0.0008, decay: 0.008, low: 500 });
  mixInto(b, knock, 0, 0.5);
  return fadeTail(b);
}
/** Grains: tiny clicks at random times (a Poisson process), rung through a band: what breaks or shifts underfoot. */
function grains(sr, rnd, { seconds, rate, lowHz, highHz, decay = 0.0025, spread = 0.6, q = 2.5 }) {
  const n = Math.round(seconds * sr), b = new Float32Array(n);
  // a bank of a dozen clicks across the band, each grain one of them (fast: no filter per grain)
  const len = Math.max(4, Math.round(decay * 6 * sr)), bank = [];
  for (let k = 0; k < 12; k++) {
    const click = new Float32Array(len);
    for (let i = 0; i < len; i++) click[i] = (rnd() * 2 - 1) * Math.exp(-i / (decay * sr));
    bank.push(fadeTail(biquad(click, sr, 'bandpass', lowHz + (highHz - lowHz) * (k + rnd()) / 12, q), 0.4));
  }
  let t = -Math.log(1 - rnd()) / rate;
  while (t < seconds) {
    const amp = (0.35 + 0.65 * rnd()) * Math.exp(-t / (seconds * spread)) * (rnd() < 0.5 ? -1 : 1);
    mixInto(b, bank[Math.floor(rnd() * bank.length)], Math.round(t * sr), amp);
    t += -Math.log(1 - rnd()) / rate;
  }
  return b;
}
/** A decaying resonance (boards, stone ring, water bubbles). */
function mode(sr, { freq, decay, seconds, glide = 0, phase = 0 }) {
  const n = Math.round(seconds * sr), b = new Float32Array(n);
  let p = phase;
  for (let i = 0; i < n; i++) { const t = i / sr; p += TAU * freq * (1 + glide * Math.min(1, t / 0.03)) / sr; b[i] = Math.sin(p) * Math.exp(-t / decay) * Math.min(1, i / (0.0008 * sr)); }
  return fadeTail(b);
}

// What each surface is made of. thud: [Hz, decay s, level]; noise: the rustle or hiss; grains: what breaks; extra:
// boards ringing, stone clicking, water splashing. level: the surface's own loudness after normalising.
export const FOOTSTEP_SURFACES = Object.freeze({
  grass: { level: 0.5, thud: [72, 0.035, 0.28], noise: { band: 2800, q: 0.7, attack: 0.006, decay: 0.065, gain: 0.55, low: 7000 },
    grains: { rate: 850, lowHz: 1800, highHz: 6000, seconds: 0.07, gain: 0.24 }, swish: { band: 800, decay: 0.09, gain: 0.14 } },
  forest: { level: 0.55, thud: [66, 0.05, 0.45], noise: { band: 2100, q: 0.9, attack: 0.004, decay: 0.07, gain: 0.22 },
    grains: { rate: 520, lowHz: 1600, highHz: 5600, seconds: 0.1, gain: 0.55, decay: 0.003 }, twig: 0.12 },
  dirt: { level: 0.55, thud: [82, 0.045, 0.6], noise: { band: 950, q: 0.8, attack: 0.003, decay: 0.045, gain: 0.35 },
    grains: { rate: 260, lowHz: 1500, highHz: 4200, seconds: 0.06, gain: 0.18 } },
  gravel: { level: 0.6, thud: [86, 0.035, 0.42], noise: { band: 3000, q: 0.8, attack: 0.003, decay: 0.06, gain: 0.18 },
    grains: { rate: 1500, lowHz: 1800, highHz: 6400, seconds: 0.12, gain: 0.6, decay: 0.0018 } },
  sand: { level: 0.42, thud: [58, 0.06, 0.18], noise: { band: 1100, q: 0.5, attack: 0.018, decay: 0.11, gain: 0.6, low: 2600 },
    grains: { rate: 3200, lowHz: 2000, highHz: 6000, seconds: 0.13, gain: 0.1, decay: 0.0012 } },
  snow: { level: 0.55, thud: [70, 0.04, 0.22], crunch: { band: 1700, q: 0.9, bursts: [4, 7], gap: [0.014, 0.03], decay: 0.016, gain: 0.65 },
    squeak: 0.06 },
  rock: { level: 0.58, thud: [96, 0.028, 0.45], click: { high: 2200, gain: 0.7 }, ring: { freq: 2300, decay: 0.01, gain: 0.05 },
    noise: { band: 4200, q: 0.9, attack: 0.002, decay: 0.05, gain: 0.12 } },
  stone: { level: 0.58, thud: [104, 0.026, 0.5], click: { high: 2600, gain: 0.6 }, ring: { freq: 1900, decay: 0.01, gain: 0.05 },
    noise: { band: 5000, q: 0.9, attack: 0.002, decay: 0.04, gain: 0.1 } },
  wood: { level: 0.62, thud: [112, 0.06, 0.6], modes: [[182, 0.09, 0.35], [415, 0.06, 0.25], [965, 0.035, 0.12]],
    click: { high: 1500, gain: 0.28 } },
  water: { level: 0.55, thud: [60, 0.04, 0.15], noise: { band: 1150, q: 0.6, attack: 0.004, decay: 0.12, gain: 0.55, low: 5000 },
    bubbles: [3, 6] },
});
export const SURFACES = Object.freeze(Object.keys(FOOTSTEP_SURFACES));

/** One contact (the heel or the toe) on a surface. */
function contact(sr, rnd, spec, { scale, length }) {
  const out = new Float32Array(Math.round(length * sr));
  const p = 0.92 + rnd() * 0.16; // pitch
  if (spec.thud) mixInto(out, thud(sr, rnd, { f0: spec.thud[0] * p, decay: spec.thud[1] * scale }), 0, spec.thud[2]);
  if (spec.noise) {
    const nz = spec.noise;
    mixInto(out, noiseBurst(sr, rnd, { seconds: length, attack: nz.attack, decay: nz.decay * scale, band: nz.band * p, q: nz.q, low: nz.low }), 0, nz.gain);
  }
  if (spec.grains) {
    const g = spec.grains;
    mixInto(out, grains(sr, rnd, { seconds: g.seconds * scale, rate: g.rate, lowHz: g.lowHz * p, highHz: g.highHz * p, decay: g.decay }), Math.round(0.002 * sr), g.gain);
  }
  if (spec.swish) mixInto(out, noiseBurst(sr, rnd, { seconds: length, attack: 0.02, decay: spec.swish.decay * scale, band: spec.swish.band * p, q: 0.5 }), 0, spec.swish.gain);
  if (spec.twig && rnd() < spec.twig) {
    const snap = noiseBurst(sr, rnd, { seconds: 0.06, attack: 0.0005, decay: 0.012, band: 1400 + rnd() * 1600, q: 6 });
    mixInto(out, snap, Math.round((0.01 + rnd() * 0.04) * sr), 0.9);
  }
  if (spec.crunch) {
    const c = spec.crunch, bursts = c.bursts[0] + Math.floor(rnd() * (c.bursts[1] - c.bursts[0] + 1));
    let at = 0;
    for (let k = 0; k < bursts; k++) {
      const b = noiseBurst(sr, rnd, { seconds: 0.05, attack: 0.0015, decay: c.decay * scale, band: c.band * p * (0.85 + rnd() * 0.3), q: c.q });
      mixInto(out, b, Math.round(at * sr), c.gain * (1 - k / (bursts + 1)) * (0.6 + 0.4 * rnd()));
      at += c.gap[0] + rnd() * (c.gap[1] - c.gap[0]);
    }
    if (rnd() < spec.squeak) mixInto(out, noiseBurst(sr, rnd, { seconds: 0.06, attack: 0.008, decay: 0.02, band: 2500 * p, q: 14 }), Math.round(0.02 * sr), 0.5);
  }
  if (spec.click) mixInto(out, noiseBurst(sr, rnd, { seconds: 0.01, attack: 0.0002, decay: 0.0012, high: spec.click.high }), 0, spec.click.gain);
  if (spec.ring) mixInto(out, mode(sr, { freq: spec.ring.freq * p, decay: spec.ring.decay, seconds: 0.08, phase: rnd() * TAU }), 0, spec.ring.gain);
  if (spec.modes) for (const [f, d, g] of spec.modes) mixInto(out, mode(sr, { freq: f * p * (0.94 + rnd() * 0.12), decay: d * scale, seconds: 0.2, phase: rnd() * TAU }), 0, g);
  if (spec.bubbles) {
    const count = spec.bubbles[0] + Math.floor(rnd() * (spec.bubbles[1] - spec.bubbles[0] + 1));
    for (let k = 0; k < count; k++) {
      const bub = mode(sr, { freq: 600 + rnd() * 1000, decay: 0.012 + rnd() * 0.02, seconds: 0.06, glide: 0.3 + rnd() * 0.3 });
      mixInto(out, bub, Math.round((0.01 + rnd() * 0.12) * sr), 0.12 + rnd() * 0.08);
    }
  }
  return out;
}

/**
 * One footstep on `surface`: heel then toe. running: quicker, firmer, the two contacts closer; intensity 0-1.5
 * (a landing from a fall is up to 1.5). Returns a Float32Array at `sampleRate`, peak-normalised to the surface's
 * level times the intensity.
 */
export function synthFootstep(surface, { sampleRate = 44100, seed = 1, running = false, intensity = 1, landing = false } = {}) {
  const spec = FOOTSTEP_SURFACES[surface] || FOOTSTEP_SURFACES.dirt, rnd = seededRandom(seed), sr = sampleRate;
  const length = landing ? 0.5 : 0.32, out = new Float32Array(Math.round(length * sr));
  const scale = running ? 0.85 : 1;
  const heel = contact(sr, rnd, spec, { scale, length });
  const toe = contact(sr, rnd, spec, { scale: scale * 0.8, length: length * 0.8 });
  const gap = landing ? 0.012 + rnd() * 0.01 : running ? 0.012 + rnd() * 0.012 : 0.028 + rnd() * 0.022;
  mixInto(out, heel, 0, 1);
  mixInto(out, toe, Math.round(gap * sr), landing ? 0.9 : 0.55 + rnd() * 0.15);
  if (landing) {
    const body = thud(sr, rnd, { f0: 52 + rnd() * 8, decay: 0.09, seconds: 0.3 });
    mixInto(out, body, 0, 1.1);
  }
  fadeTail(out, 0.25); // nothing ends with a click
  const loud = Math.max(0.05, Math.min(1.5, intensity)) * (running ? 1.15 : 1);
  return normalise(out, Math.min(0.98, spec.level * loud));
}

/** A burst of leaves brushed aside (walking through a bush or flowers): a swish with leaf crackle. */
export function synthLeafBrush({ sampleRate = 44100, seed = 1, intensity = 1 } = {}) {
  const sr = sampleRate, rnd = seededRandom(seed), length = 0.42, out = new Float32Array(Math.round(length * sr));
  const swish = noiseBurst(sr, rnd, { seconds: length, attack: 0.05 + rnd() * 0.04, decay: 0.12, band: 2600 + rnd() * 900, q: 0.6 });
  mixInto(out, swish, 0, 0.6);
  mixInto(out, grains(sr, rnd, { seconds: 0.25, rate: 420, lowHz: 2000, highHz: 7000, decay: 0.0022, spread: 0.9 }), Math.round(0.03 * sr), 0.5);
  fadeTail(out, 0.3);
  return normalise(out, Math.min(0.95, 0.5 * Math.max(0.1, intensity)));
}

/** Seconds of looping noise for the beds: 'white', 'pink' (leaves, rustle) or 'brown' (wind, air rushing past). */
export function synthNoise(kind = 'pink', { sampleRate = 44100, seconds = 4, seed = 7 } = {}) {
  const n = Math.round(seconds * sampleRate), b = new Float32Array(n), rnd = seededRandom(seed);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = rnd() * 2 - 1;
    if (kind === 'white') b[i] = w;
    else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; b[i] = last * 3.5; }
    else { // Paul Kellet's pink filter
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      b[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
  }
  // a seamless loop: crossfade the last 50 ms into the start
  const x = Math.round(0.05 * sampleRate);
  for (let i = 0; i < x; i++) { const t = i / x; b[i] = b[i] * t + b[n - x + i] * (1 - t); }
  return normalise(b.subarray(0, n - x).slice(), 0.9);
}

/** The spectral centroid (Hz) of a buffer: how bright it sounds (tests compare surfaces by it). */
export function spectralCentroid(buf, sampleRate = 44100) {
  const N = 2048, re = new Float64Array(N), im = new Float64Array(N);
  let num = 0, den = 0;
  for (let start = 0; start + N <= Math.max(N, buf.length); start += N / 2) {
    for (let i = 0; i < N; i++) { re[i] = (buf[start + i] || 0) * (0.5 - 0.5 * Math.cos(TAU * i / N)); im[i] = 0; }
    for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
    for (let len = 2; len <= N; len <<= 1) {
      const a = -TAU / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < N; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
          re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
    for (let k = 1; k < N / 2; k++) { const mag = Math.hypot(re[k], im[k]), f = k * sampleRate / N; num += f * mag; den += mag; }
  }
  return den > 0 ? num / den : 0;
}
