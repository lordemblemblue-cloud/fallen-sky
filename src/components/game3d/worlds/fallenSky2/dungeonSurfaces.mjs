/* global document */
// Surfaces for the owner's low-poly dungeon pages (Whirlpool Grotto, Sand-Fall Cavern) in the game's renderer.
//
// The pages draw every batch with one WebGL1 shader that textures each triangle by a material channel (rock strata,
// brick courses and mortar, flagstone joints, sand grain) and lights glowing channels (crystals, lanterns, gold,
// daylight) at full colour. The game runs WebGPU or WebGL with three's standard materials, so the same look is made
// with standard parts only:
// - each batch is split by the page's channel; a glowing channel becomes an unlit MeshBasicMaterial with the page's
//   vertex colours, the others a MeshStandardMaterial whose map is a grey detail texture drawn on a canvas from the
//   page's own pattern (brick 2.4 courses a metre and 0.92 bricks a metre, flagstones 0.95 a metre, strata bands);
// - the page's vertex colours carry the hue, the detail texture multiplies them (vertexColors × map);
// - texture coordinates are projected from world space along the face's main axis, as the page's shader does.

const TAU = Math.PI * 2;

function hash(ix, iy, seed = 1) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * The detail patterns, each with the metres one texture tile covers (u along the surface, v up or across).
 * brick: the page's running bond (rows 1/2.4 m, bricks 1/0.92 m, half-brick offset, dark mortar).
 * flagstone: staggered 1/0.95 m stones with joints. strata: horizontal bands with fractures.
 * grit: wet bedrock / sand grain with a few cracks. ashlar: the sand cavern's coursed sandstone (1/1.15 m courses).
 */
export const DUNGEON_PATTERNS = Object.freeze({
  brick: { u: 2 / 0.92, v: 2 / 2.4 },
  flagstone: { u: 2 / 0.95, v: 2 / 0.95 },
  strata: { u: 4, v: 4 },
  grit: { u: 3, v: 3 },
  ashlar: { u: 2 / 0.48, v: 2 / 1.15 },
});

function drawPattern(ctx, kind, size, seed) {
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const put = (x, y, v) => { const i = (y * size + x) * 4; const c = Math.max(0, Math.min(255, Math.round(v * 255))); d[i] = c; d[i + 1] = c; d[i + 2] = c; d[i + 3] = 255; };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const grain = (hash(x, y, seed) - 0.5) * 0.12;
      let value;
      if (kind === 'brick') {
        // two courses and two bricks per tile; the upper course shifted half a brick
        const row = Math.floor(v * 2), by = (v * 2) % 1;
        const bx = (u * 2 + (row % 2) * 0.5) % 1;
        const mortar = Math.min(1, (bx < 0.05 || bx > 0.95 ? 1 : 0) + (by < 0.08 || by > 0.92 ? 1 : 0));
        const chip = (hash(Math.floor(u * 2 + (row % 2) * 0.5), row, seed + 5) - 0.5) * 0.16;
        value = mortar ? 0.42 + grain * 0.5 : 0.9 + chip + grain;
      } else if (kind === 'flagstone') {
        const row = Math.floor(v * 2), cz = (v * 2) % 1;
        const cx = (u * 2 + (row % 2) * 0.5) % 1;
        const joint = (cx < 0.035 || cx > 0.965 || cz < 0.035 || cz > 0.965) ? 1 : 0;
        const tone = (hash(Math.floor(u * 2 + (row % 2) * 0.5), row, seed + 9) - 0.5) * 0.12;
        value = joint ? 0.5 : 0.93 + tone + grain * 0.6;
      } else if (kind === 'ashlar') {
        const row = Math.floor(v * 2), cy = (v * 2) % 1;
        const cx = (u * 2 + (row % 2) * 0.5) % 1;
        const seam = (cx < 0.03 || cx > 0.97 || cy < 0.05 || cy > 0.95) ? 1 : 0;
        const band = Math.sin(v * TAU * 5.5) > 0.68 ? Math.sin(u * TAU * 7) * Math.sin(v * TAU * 9) * 0.1 : 0;
        value = seam ? 0.7 : 0.95 - Math.max(0, band) + grain * 0.7;
      } else if (kind === 'strata') {
        const strata = Math.sin(v * TAU * 3 + Math.sin(u * TAU) * 1.4);
        const frac = Math.sin(u * TAU * 2.5 - v * TAU * 1.7) * Math.cos(u * TAU * 1.5 + v * TAU * 2.2);
        value = 0.9 + strata * 0.08 + frac * 0.05 + grain;
      } else {
        const crack = Math.abs(Math.sin(u * TAU * 2.2 + v * TAU * 1.9 + Math.sin(v * TAU) * 0.6)) > 0.985 ? 1 : 0;
        value = 0.93 + grain * 1.2 - crack * 0.22;
      }
      put(x, y, value);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** One grey, tiling detail texture per pattern, drawn on a canvas (`createCanvas(w, h)`, default document). */
export function createDetailTextures(THREE, { createCanvas, size = 128 } = {}) {
  const make = createCanvas || ((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
  const textures = {};
  let seed = 11;
  for (const kind of Object.keys(DUNGEON_PATTERNS)) {
    const canvas = make(size, size);
    drawPattern(canvas.getContext('2d'), kind, size, seed++);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    textures[kind] = texture;
  }
  return textures;
}

/**
 * World-projected texture coordinates for a triangle soup: each triangle is projected on the plane of its face's
 * main axis (top faces on x/z, walls along their run and up), divided by the pattern's tile size.
 */
export function projectUVs(positions, pattern) {
  const uvs = new Float32Array((positions.length / 3) * 2);
  const su = pattern?.u || 2, sv = pattern?.v || 2;
  for (let t = 0; t < positions.length; t += 9) {
    const ax = positions[t], ay = positions[t + 1], az = positions[t + 2];
    const ux = positions[t + 3] - ax, uy = positions[t + 4] - ay, uz = positions[t + 5] - az;
    const vx = positions[t + 6] - ax, vy = positions[t + 7] - ay, vz = positions[t + 8] - az;
    const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx);
    for (let k = 0; k < 3; k++) {
      const x = positions[t + k * 3], y = positions[t + k * 3 + 1], z = positions[t + k * 3 + 2];
      let u, v;
      if (ny >= nx && ny >= nz) { u = x; v = z; } else if (nx >= nz) { u = z; v = y; } else { u = x; v = y; }
      const o = ((t / 3) + k) * 2;
      uvs[o] = u / su; uvs[o + 1] = v / sv;
    }
  }
  return uvs;
}

/**
 * Split a page MeshBuilder ({positions, normals, colors, mats}) by material channel.
 * Returns Map(channel -> {positions, normals, colors}) as Float32Arrays.
 */
export function splitByChannel(builder) {
  const { positions, normals, colors, mats } = builder;
  const counts = new Map();
  const triangles = positions.length / 9;
  for (let t = 0; t < triangles; t++) { const m = mats?.[t * 3] ?? 0; counts.set(m, (counts.get(m) || 0) + 1); }
  const out = new Map();
  for (const [m, n] of counts) out.set(m, { positions: new Float32Array(n * 9), normals: new Float32Array(n * 9), colors: new Float32Array(n * 9), filled: 0 });
  for (let t = 0; t < triangles; t++) {
    const m = mats?.[t * 3] ?? 0, part = out.get(m), o = part.filled * 9, s = t * 9;
    for (let k = 0; k < 9; k++) { part.positions[o + k] = positions[s + k]; part.normals[o + k] = normals[s + k]; part.colors[o + k] = colors[s + k]; }
    part.filled++;
  }
  for (const part of out.values()) delete part.filled;
  return out;
}
