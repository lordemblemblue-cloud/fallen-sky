// Procedural textures for the weather (no image files, no canvas): DataTextures built from maths, the same on the
// WebGPU renderer and the classic WebGL one.

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
function hash(i, j, s) { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s, wrap) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const w = (a) => ((a % wrap) + wrap) % wrap;
  const a = hash(w(ix), w(iy), s), b = hash(w(ix + 1), w(iy), s), c = hash(w(ix), w(iy + 1), s), d = hash(w(ix + 1), w(iy + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function texture(THREE, data, w, h, { repeat = false, linear = true } = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = linear ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = linear; t.needsUpdate = true;
  return t;
}

/** A raindrop's motion-blurred streak: bright head at the bottom (v = 0), tail fading up, soft sides. */
export function createStreakTexture(THREE) {
  const w = 8, h = 64, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = y / (h - 1), u = (x + 0.5) / w, side = Math.exp(-Math.pow((u - 0.5) / 0.28, 2));
    const along = clamp(v / 0.08) * Math.pow(1 - v, 1.3) + 0.25 * Math.exp(-Math.pow(v / 0.06, 2));
    const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(255 * clamp(along * side * 1.25));
  }
  return texture(THREE, d, w, h);
}
/** A snowflake: a soft bright disc with a faint six-armed crystal in it. */
export function createFlakeTexture(THREE) {
  const s = 32, d = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x + 0.5) / s * 2 - 1, dy = (y + 0.5) / s * 2 - 1, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const disc = Math.pow(clamp(1 - r), 1.6), arms = Math.pow(Math.abs(Math.cos(a * 3)), 12) * clamp(1 - r * 1.1) * 0.5;
    const i = (y * s + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(255 * clamp(disc * 0.85 + arms));
  }
  return texture(THREE, d, s, s);
}
/** A splash crown seen from above: a thin ring with a few flung droplets. */
export function createSplashTexture(THREE) {
  const s = 32, d = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x + 0.5) / s * 2 - 1, dy = (y + 0.5) / s * 2 - 1, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const ring = Math.exp(-Math.pow((r - 0.62) / 0.09, 2)) * (0.7 + 0.3 * Math.cos(a * 7));
    const drops = Math.exp(-Math.pow((r - 0.86) / 0.05, 2)) * Math.pow(Math.max(0, Math.cos(a * 5 + 0.7)), 18);
    const i = (y * s + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(255 * clamp(ring + drops));
  }
  return texture(THREE, d, s, s);
}
/** Falling rain seen as a sheet at a distance: many thin vertical streaks, tiling. */
export function createCurtainTexture(THREE, { snow = false } = {}) {
  const w = 128, h = 256, d = new Uint8Array(w * h * 4), field = new Float32Array(w * h);
  const strokes = snow ? 900 : 520;
  for (let k = 0; k < strokes; k++) {
    const x0 = Math.floor(hash(k, 1, 77) * w), y0 = Math.floor(hash(k, 2, 77) * h), len = snow ? 2 + Math.floor(hash(k, 3, 77) * 3) : 10 + Math.floor(hash(k, 3, 77) * 40);
    const b = 0.25 + hash(k, 4, 77) * 0.75;
    for (let j = 0; j < len; j++) {
      const y = (y0 + j) % h, t = j / len, a = b * (snow ? 1 : Math.sin(t * Math.PI));
      field[y * w + x0] = Math.max(field[y * w + x0], a);
      if (snow) field[y * w + (x0 + 1) % w] = Math.max(field[y * w + (x0 + 1) % w], a * 0.6);
    }
  }
  for (let i = 0; i < w * h; i++) { const j = i * 4; d[j] = d[j + 1] = d[j + 2] = 255; d[j + 3] = Math.round(255 * clamp(field[i])); }
  return texture(THREE, d, w, h, { repeat: true });
}
/** A soft round puff of dust or cloud, with a little lumpy noise. */
export function createPuffTexture(THREE) {
  const s = 64, d = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x + 0.5) / s * 2 - 1, dy = (y + 0.5) / s * 2 - 1, r = Math.hypot(dx, dy);
    const n = vnoise(x / 8, y / 8, 31, 8) * 0.6 + vnoise(x / 3, y / 3, 37, 22) * 0.4;
    const a = Math.pow(clamp(1 - r), 1.5) * (0.55 + 0.6 * n);
    const i = (y * s + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(255 * clamp(a));
  }
  return texture(THREE, d, s, s);
}
/** The tornado's condensation funnel: churning, streaked cloud that wraps round (tiles in u). */
export function createFunnelTexture(THREE) {
  const w = 128, h = 128, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w * 16, v = y / h * 16, swirl = u + v * 0.6;
    const n = vnoise(swirl, v * 0.5, 41, 16) * 0.55 + vnoise(swirl * 2.2, v * 1.4, 43, 35) * 0.3 + vnoise(swirl * 5, v * 3, 47, 80) * 0.15;
    const c = 0.55 + n * 0.45, a = clamp(0.55 + n * 0.6);
    const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.round(255 * c); d[i + 3] = Math.round(255 * a);
  }
  return texture(THREE, d, w, h, { repeat: true });
}
