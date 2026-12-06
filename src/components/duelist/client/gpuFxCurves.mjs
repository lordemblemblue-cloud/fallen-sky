// The GPU effects' animation, as plain maths (client/gpuFx.mjs computes exactly this in its WebGPU shaders, per
// vertex and per pixel, from a time uniform). Here so the motion can be checked in Node, and as the reference the
// shaders are written from. No three.js.
//
// Owner, 2026-12-05: every skill effect animated on the GPU (WebGPU; DirectX 12 on Windows). The CPU writes a
// particle, sprite or decal once when it is spawned; nothing is moved by the CPU frame by frame.

// ---- sparks (the duel's shared particle pool): what the old CPU loop integrated step by step, in closed form.
// v' = -damping·v - (0, fall, 0): position after `age` seconds, the floor at y = 0.02.
export function sparkPosition({ x, y, z, vx, vy, vz, damping = 2, fall = 0 }, age) {
  const t = Math.max(0, age);
  let travel; // ∫ e^{-d s} ds
  let drop; // the fall's own share of the height
  if (damping > 1e-4) {
    const e = Math.exp(-damping * t);
    travel = (1 - e) / damping;
    drop = fall / damping * (t - travel);
  } else {
    travel = t;
    drop = 0.5 * fall * t * t;
  }
  return { x: x + vx * travel, y: Math.max(0.02, y + vy * travel - drop), z: z + vz * travel };
}
export const sparkAlpha = (age, ttl) => (age < 0 || age >= ttl ? 0 : 1 - age / ttl);

// ---- billboard sprites (flame tongues, glows, mist puffs, smoke, the dominating eye): the old sprite pool's curves
export function spriteState({ s0, s1, opacity = 1, fadeIn = 0.1, ttl, spin = 0, rotation = 0, vx = 0, vy = 0, vz = 0 }, age) {
  if (age < 0 || age >= ttl) return null;
  const k = age / ttl;
  return {
    size: s0 + (s1 - s0) * k,
    alpha: opacity * Math.min(1, age / Math.max(1e-3, fadeIn)) * (1 - k) * (1 - k * 0.3),
    rotation: rotation + spin * age,
    offset: { x: vx * age, y: vy * age, z: vz * age },
  };
}

// ---- floor decals (shock rings, cracks, glyphs, the healing mist's floor): the old decal pool's curves
export function decalState({ from, to, ttl, hold = 0, opacity = 1, spin = 0, rotation = 0 }, age) {
  if (age < 0 || age >= ttl) return null;
  const k = age / ttl;
  const grow = 1 - Math.pow(1 - Math.min(1, age / Math.max(1e-3, ttl - hold)), 3);
  const fade = age < hold ? 1 : 1 - (age - hold) / Math.max(1e-3, ttl - hold);
  return {
    radius: from + (to - from) * grow,
    alpha: opacity * Math.min(1, age / 0.06) * Math.max(0, fade) * (1 - 0.2 * k),
    rotation: rotation + spin * age,
  };
}

// ---- the procedural shapes' noise (the shaders' hash and value noise, the same numbers in JS)
const fract = (x) => x - Math.floor(x);
export const hash21 = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
export function valueNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy), b = hash21(ix + 1, iy), c = hash21(ix, iy + 1), d = hash21(ix + 1, iy + 1);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}
