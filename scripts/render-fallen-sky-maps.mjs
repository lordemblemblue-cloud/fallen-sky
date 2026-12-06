#!/usr/bin/env node
/* global process, console, URL, performance */
// Renders the in-game map pictures of every Fallen Sky place from the game's own scenes, and writes the manifest the
// HUD reads (owner, 2026-12-05 21:03: "There should be a map layout for each particular dungeon. Also, a map layout for
// the Fallen Sky Open Explore area, and even a map layout for when you go in the sky and you land on the Skyland
// territory."):
//   public/game3d/maps/fallen-sky-<id>-v<revision>.png      the picture under the minimap and the world map
//   src/components/game3d/hud/fallenSkyMapManifest.mjs      bounds, labels, zones and heights of every map (generated)
//
// Each place is built in Node exactly as the game builds it (the same modules, three r171, a canvas that draws
// nothing) and looked at from straight above, north up (+z), one pixel per `metres` metres:
//  - the atlas: the terrain, roads, water, towns and buildings the runtime makes (trees, grass, clouds, the sky lands
//    and the vortex columns are left out); the highest surface at each point;
//  - a sky land: its own walkable floors and what stands on them (the floor at each point from the land's own floor
//    sampler, and the surfaces within a step of it);
//  - a dungeon, a raid or the cave: its floor, from its own ground sampler, and what lies on the floor; rock and walls
//    dark, so the rooms and passages read as a plan.
// Zone names are sampled from each place's own zoneName / district list.
//
// Usage: node scripts/render-fallen-sky-maps.mjs [--only atlas,skyland-grass,...]   (about two minutes for all)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('--only')?.split(',') ?? null;
const REVISION = 1;
const OUT_DIR = path.join(root, 'public/game3d/maps');
const MANIFEST = path.join(root, 'src/components/game3d/hud/fallenSkyMapManifest.mjs');

// ------------------------------------------------------------------------------------------------ a canvas that only keeps its average colour
// The pages paint their textures on canvases. Nothing is drawn here, but each canvas remembers the average colour of
// what was painted on it (fill colours by area, pixel data as written), which tints the map where the texture shows.
const parseColor = (v) => {
  if (typeof v !== 'string') return null;
  try { const c = new THREE.Color(); c.setStyle(v.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, 'rgb($1,$2,$3)')); return [c.r, c.g, c.b]; } catch { return null; }
};
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
function createCanvas(w, h) {
  const canvas = { width: Number(w) || 0, height: Number(h) || 0, style: {}, mapColor: null, toDataURL: () => '', addEventListener() {} };
  const sum = [0, 0, 0];
  let weight = 0;
  const add = (rgb, area) => {
    if (!rgb || !(area > 0)) return;
    for (let q = 0; q < 3; q++) sum[q] += rgb[q] * area;
    weight += area;
    canvas.mapColor = sum.map((v) => v / weight);
  };
  const state = { fillStyle: '#000000' };
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === 'canvas') return canvas;
      if (k === 'fillRect') return (x, y, w, h) => {
        const W = canvas.width || 1, H = canvas.height || 1;
        const cw = Math.max(0, Math.min(W, x + w) - Math.max(0, x)), ch = Math.max(0, Math.min(H, y + h) - Math.max(0, y));
        add(parseColor(t.fillStyle), cw * ch);
      };
      if (k === 'putImageData') return (img) => {
        const d = img?.data;
        if (!d?.length) return;
        const avg = [0, 0, 0];
        const n = d.length / 4, stride = Math.max(1, Math.floor(n / 4096));
        let m = 0;
        for (let p = 0; p < n; p += stride) { avg[0] += d[p * 4]; avg[1] += d[p * 4 + 1]; avg[2] += d[p * 4 + 2]; m++; }
        add(avg.map((v) => toLinear(v / m / 255)), (img.width || 1) * (img.height || 1));
      };
      if (k in t) return t[k];
      if (k === 'createImageData' || k === 'getImageData') {
        return (w, h) => ({ width: w?.width ?? w, height: h ?? w?.height ?? 1, data: new Uint8ClampedArray(Math.max(4, (w?.width ?? w) * (h ?? w?.height ?? 1) * 4)) });
      }
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop() {} });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => {};
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  canvas.getContext = () => ctx;
  return canvas;
}
const stubDocument = { createElement: createCanvas, body: { appendChild() {} } };
globalThis.document ??= stubDocument;
globalThis.window ??= { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
const warn = console.warn;
console.warn = (...a) => { if (!/toNonIndexed|Multiple instances/.test(String(a[0]))) warn(...a); };

// ------------------------------------------------------------------------------------------------ png
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePNG(width, height, rgb) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 1; // Sub filter: neighbouring pixels of a map are alike
    for (let x = 0; x < width * 3; x++) {
      const v = rgb[y * width * 3 + x], left = x >= 3 ? rgb[y * width * 3 + x - 3] : 0;
      raw[y * (width * 3 + 1) + 1 + x] = (v - left) & 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ------------------------------------------------------------------------------------------------ looking from above
const LIGHT = new THREE.Vector3(-0.5, 0.78, 0.38).normalize(); // sun from the north-west, map convention
const tmpColor = new THREE.Color();

/** A raster of { width, height, metres, bounds } with top height, colour and light per pixel. */
function makeRaster(bounds, metres) {
  const width = Math.max(8, Math.round((bounds.maxX - bounds.minX) / metres));
  const height = Math.max(8, Math.round((bounds.maxZ - bounds.minZ) / metres));
  return {
    bounds, metres, width, height,
    top: new Float32Array(width * height).fill(-Infinity),
    rgb: new Float32Array(width * height * 3),
    light: new Float32Array(width * height),
    hit: new Uint8Array(width * height),
  };
}
const px = (r, x) => (x - r.bounds.minX) / r.metres;
const pz = (r, z) => (r.bounds.maxZ - z) / r.metres; // north (+z) up
const worldX = (r, i) => r.bounds.minX + (i + 0.5) * r.metres;
const worldZ = (r, j) => r.bounds.maxZ - (j + 0.5) * r.metres;

function materialColor(material) {
  if (!material) return [0.5, 0.5, 0.5];
  const c = material.color ?? material.emissive ?? null;
  const base = c ? [c.r, c.g, c.b] : [0.5, 0.5, 0.5];
  const painted = material.map?.image?.mapColor;
  return painted ? base.map((v, q) => v * painted[q]) : base;
}

/**
 * Draw the meshes under `object` (those `include` accepts) into the raster. `accept(h, k, ny)` says whether a surface
 * at height h over pixel k may be drawn (the highest accepted wins).
 */
function drawMeshes(r, object, { include = () => true, accept = () => true, minNormalY = -1 } = {}) {
  object.updateMatrixWorld(true);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  let triangles = 0;
  const visibleChain = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; };
  object.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position || !visibleChain(mesh) || !include(mesh)) return;
    const geo = mesh.geometry, pos = geo.attributes.position, index = geo.index;
    const colors = geo.attributes.color;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const instances = mesh.isInstancedMesh ? mesh.count : 1;
    const groups = geo.groups?.length ? geo.groups : [{ start: 0, count: index ? index.count : pos.count, materialIndex: 0 }];
    const m = new THREE.Matrix4(), im = new THREE.Matrix4();
    for (let inst = 0; inst < instances; inst++) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(inst, im); m.multiplyMatrices(mesh.matrixWorld, im); } else m.copy(mesh.matrixWorld);
      for (const g of groups) {
        const material = materials[g.materialIndex ?? 0] ?? materials[0];
        if (!material || material.visible === false || (material.transparent && material.opacity < 0.25)) continue;
        const useVertex = colors && material.vertexColors;
        const base = materialColor(material);
        const end = Math.min(g.start + g.count, index ? index.count : pos.count);
        for (let t = g.start; t + 2 < end; t += 3) {
          const ia = index ? index.getX(t) : t, ib = index ? index.getX(t + 1) : t + 1, ic = index ? index.getX(t + 2) : t + 2;
          a.fromBufferAttribute(pos, ia).applyMatrix4(m);
          b.fromBufferAttribute(pos, ib).applyMatrix4(m);
          c.fromBufferAttribute(pos, ic).applyMatrix4(m);
          n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
          const len = n.length();
          if (!(len > 1e-9)) continue;
          n.divideScalar(len);
          if (n.y < 0) n.negate(); // double-sided pages: the face seen from above
          if (n.y < minNormalY) continue;
          let col = base;
          if (useVertex) {
            col = [0, 0, 0];
            for (const v of [ia, ib, ic]) { col[0] += colors.getX(v) / 3; col[1] += colors.getY(v) / 3; col[2] += colors.getZ(v) / 3; }
            if (material.color) { col[0] *= material.color.r; col[1] *= material.color.g; col[2] *= material.color.b; }
          }
          const shade = 0.45 + 0.75 * Math.max(0, n.dot(LIGHT));
          fillTriangle(r, a, b, c, col, shade, n.y, accept);
          triangles++;
        }
      }
    }
  });
  return triangles;
}

function fillTriangle(r, a, b, c, col, shade, ny, accept) {
  const ax = px(r, a.x), ay = pz(r, a.z), bx = px(r, b.x), by = pz(r, b.z), cx = px(r, c.x), cy = pz(r, c.z);
  const minI = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxI = Math.min(r.width - 1, Math.ceil(Math.max(ax, bx, cx)));
  const minJ = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxJ = Math.min(r.height - 1, Math.ceil(Math.max(ay, by, cy)));
  if (minI > maxI || minJ > maxJ) return;
  const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(det) < 1e-12) return;
  for (let j = minJ; j <= maxJ; j++) {
    const y = j + 0.5;
    for (let i = minI; i <= maxI; i++) {
      const x = i + 0.5;
      const w1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
      const w2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
      const w3 = 1 - w1 - w2;
      if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue;
      const h = w1 * a.y + w2 * b.y + w3 * c.y;
      const k = j * r.width + i;
      if (h <= r.top[k] || !accept(h, k, ny)) continue;
      r.top[k] = h; r.hit[k] = 1; r.light[k] = shade;
      r.rgb[k * 3] = col[0]; r.rgb[k * 3 + 1] = col[1]; r.rgb[k * 3 + 2] = col[2];
    }
  }
}

/** The floor height under every pixel, from a place's own sampler (null: no floor here). */
function sampleFloors(r, floorAt) {
  const floor = new Float32Array(r.width * r.height).fill(NaN);
  for (let j = 0; j < r.height; j++) for (let i = 0; i < r.width; i++) {
    const h = floorAt(worldX(r, i), worldZ(r, j));
    if (Number.isFinite(h)) floor[j * r.width + i] = h;
  }
  return floor;
}

/**
 * Keep only the floor a walker reaches from `seeds` ({x, z}): neighbouring pixels join when the floor between them
 * rises or falls no more than a step (`step` m, or `slope` (rise over run) over one pixel). Everything else is rock.
 */
function reachable(r, floor, seeds, { step = 0.6, slope = 1.2 } = {}) {
  const W = r.width, H = r.height;
  const reach = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  const limit = Math.max(step, r.metres * slope);
  for (const s of seeds) {
    const i = Math.floor(px(r, s.x)), j = Math.floor(pz(r, s.z));
    // the seed's pixel, or the nearest floor pixel within 3 m
    let best = -1, bestD = Infinity;
    const R = Math.ceil(3 / r.metres);
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= W || jj >= H || !Number.isFinite(floor[jj * W + ii])) continue;
      const d = di * di + dj * dj;
      if (d < bestD) { bestD = d; best = jj * W + ii; }
    }
    if (best >= 0 && !reach[best]) { reach[best] = 1; queue[tail++] = best; }
  }
  while (head < tail) {
    const k = queue[head++], i = k % W, j = (k - i) / W, f = floor[k];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
      const q = jj * W + ii;
      if (reach[q] || !Number.isFinite(floor[q]) || Math.abs(floor[q] - f) > limit) continue;
      reach[q] = 1; queue[tail++] = q;
    }
  }
  const kept = floor.slice();
  for (let k = 0; k < kept.length; k++) if (!reach[k]) kept[k] = NaN;
  return { floor: kept, count: tail };
}

const srgb = (v) => { const c = Math.max(0, Math.min(1, v)); return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };

/**
 * Turn a raster into 8-bit RGB. `floor` (optional): pixels without a floor are rock (`rock` colour) with a light rim
 * where they meet a floor; floors nobody drew a surface for get `floorColor`, lit from the floor's own slope.
 */
function finish(r, { floor = null, rock = [0.035, 0.04, 0.05], floorColor = [0.42, 0.38, 0.32], rim = [0.85, 0.78, 0.6],
  linear = true, contour = 0, background = rock } = {}) {
  const { width: W, height: H } = r;
  const out = new Uint8Array(W * H * 3);
  const has = (i, j) => i >= 0 && j >= 0 && i < W && j < H && (floor ? Number.isFinite(floor[j * W + i]) : r.hit[j * W + i]);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    let col;
    if (!has(i, j)) {
      const edge = has(i + 1, j) || has(i - 1, j) || has(i, j + 1) || has(i, j - 1);
      col = edge ? rim.map((v) => v * 0.55) : background;
    } else if (r.hit[k]) {
      col = [r.rgb[k * 3] * r.light[k], r.rgb[k * 3 + 1] * r.light[k], r.rgb[k * 3 + 2] * r.light[k]];
    } else {
      // a floor no surface was drawn for: its colour, lit by its slope
      const f = (ii, jj) => (has(ii, jj) ? floor[jj * W + ii] : floor[k]);
      const dx = (f(i + 1, j) - f(i - 1, j)) / (2 * r.metres), dz = (f(i, j - 1) - f(i, j + 1)) / (2 * r.metres);
      const nn = new THREE.Vector3(-dx, 1, -dz).normalize();
      const s = 0.45 + 0.75 * Math.max(0, nn.dot(LIGHT));
      col = floorColor.map((v) => v * s);
    }
    if (floor && has(i, j)) {
      // steps up or down (walls, ledges) read as darker lines
      const fk = floor[k];
      let step = 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (has(i + di, j + dj)) step = Math.max(step, Math.abs(floor[(j + dj) * W + i + di] - fk));
      const dark = Math.min(0.6, Math.max(0, (step / r.metres - 1.2) * 0.25));
      col = col.map((v) => v * (1 - dark));
    }
    if (contour && Number.isFinite(r.top[k])) {
      const h = r.top[k];
      if (Math.abs(((h % contour) + contour) % contour - contour / 2) > contour / 2 - r.metres * 0.35) col = col.map((v) => v * 0.86);
    }
    for (let q = 0; q < 3; q++) out[k * 3 + q] = Math.round((linear ? srgb(col[q]) : Math.max(0, Math.min(1, col[q]))) * 255);
  }
  return out;
}

/** Zone names over the raster, every `cell` pixels: { names: [..], grid: 'base36 per cell', cols, rows }. */
function sampleZones(r, zoneAt, cell = 8) {
  const names = [], ids = new Map();
  const cols = Math.ceil(r.width / cell), rows = Math.ceil(r.height / cell);
  let grid = '';
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = worldX(r, Math.min(r.width - 1, i * cell + cell / 2)), z = worldZ(r, Math.min(r.height - 1, j * cell + cell / 2));
    let name = null;
    try { name = zoneAt(x, z); } catch { name = null; }
    name = typeof name === 'string' && name.trim() ? name.trim().slice(0, 60) : null;
    if (!name) { grid += '.'; continue; }
    if (!ids.has(name)) { ids.set(name, names.length); names.push(name); }
    grid += ids.get(name).toString(36);
  }
  if (names.length > 36) throw new Error('more than 36 zones on one map');
  return { names, grid, cols, rows, cell: cell * r.metres };
}

/** Where to write each zone's name: the middle of its largest stretch of cells. */
function zoneLabels(r, zones) {
  const labels = [];
  zones.names.forEach((name, id) => {
    const ch = id.toString(36);
    let sx = 0, sz = 0, n = 0;
    for (let q = 0; q < zones.grid.length; q++) if (zones.grid[q] === ch) {
      const i = q % zones.cols, j = Math.floor(q / zones.cols);
      sx += r.bounds.minX + (i + 0.5) * zones.cell; sz += r.bounds.maxZ - (j + 0.5) * zones.cell; n++;
    }
    if (n) labels.push({ name, x: round1(sx / n), z: round1(sz / n), kind: 'zone' });
  });
  return labels;
}
const round1 = (v) => Math.round(v * 10) / 10;

let sharp;
async function save(id, r, rgb) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  if (sharp === undefined) sharp = await import('sharp').then((m) => m.default).catch(() => null);
  // WebP when sharp is installed (a dev dependency of the repository): about an eighth of the PNG
  const file = `fallen-sky-${id}-v${REVISION}.${sharp ? 'webp' : 'png'}`;
  const bytes = sharp
    ? await sharp(Buffer.from(rgb), { raw: { width: r.width, height: r.height, channels: 3 } }).webp({ quality: 82, effort: 6 }).toBuffer()
    : encodePNG(r.width, r.height, rgb);
  for (const old of fs.readdirSync(OUT_DIR)) if (old.startsWith(`fallen-sky-${id}-v`) && old !== file) fs.unlinkSync(path.join(OUT_DIR, old));
  fs.writeFileSync(path.join(OUT_DIR, file), bytes);
  console.log(`  ${file}: ${r.width}x${r.height}, ${(bytes.length / 1024).toFixed(0)} KB`);
  return { url: `/game3d/maps/${file}`, pixels: [r.width, r.height], metresPerPixel: r.metres };
}
const boundsOf = (r) => ({ minX: round1(r.bounds.minX), maxX: round1(r.bounds.maxX), minZ: round1(r.bounds.minZ), maxZ: round1(r.bounds.maxZ) });
const padBounds = (b, pad) => ({ minX: b.minX - pad, maxX: b.maxX + pad, minZ: b.minZ - pad, maxZ: b.maxZ + pad });
const squareBounds = (b) => {
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, h = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2;
  return { minX: cx - h, maxX: cx + h, minZ: cz - h, maxZ: cz + h };
};

export { makeRaster, drawMeshes, sampleFloors, finish, sampleZones, zoneLabels, save, boundsOf, padBounds, squareBounds,
  encodePNG, createCanvas, stubDocument, REVISION, root, ONLY, MANIFEST, round1, worldX, worldZ };

// ------------------------------------------------------------------------------------------------ the places

const floorBand = (floor, below = 1.2, above = 2.0) => (h, k, ny) => {
  const f = floor[k];
  return Number.isFinite(f) && ny > 0.3 && h >= f - below && h <= f + above;
};
const notNamed = (...words) => (mesh) => {
  for (let o = mesh; o && !o.isScene; o = o.parent) if (words.some((w) => String(o.name || '').toLowerCase().includes(w))) return false;
  return true;
};

/** A vortex dungeon (the Sand-Fall Cavern, the Whirlpool Grotto) or a raid: anything with groundAt/zoneName/root. */
async function renderDungeon(id, { title, kind, region, build, metres = 0.4, floorColor, rock, seedsOf = null, step = 0.6, slope = 1.2, multiLevel = false, exclude = ['roof', 'ceiling', 'skydome', 'sky-dome', 'mote', 'grain', 'spray', 'shaft', 'fog', 'cloud', 'floor-shell', 'wall-shell', 'shell:'] }) {
  const scene = new THREE.Scene();
  const t0 = performance.now();
  const place = await build(scene);
  scene.updateMatrixWorld(true);
  const groundRoot = place.ground ?? place.root;
  const box = place.box ?? new THREE.Box3().setFromObject(groundRoot);
  // some places answer by the feet's height (a raid's floors are zones at 0 m and 3.6 m): ask at several, take the highest
  const feet = [box.max.y + 50, ...Array.from({ length: 24 }, (_, i) => box.min.y - 1 + (i * (box.max.y - box.min.y + 4)) / 23)];
  const floorAtOf = multiLevel ? (x, z) => {
    let best = -Infinity;
    for (const y of feet) { const h = place.groundAt(x, z, y); if (Number.isFinite(h) && h <= y + 1.2 && h > best) best = h; }
    return best === -Infinity ? null : best;
  } : (x, z) => place.groundAt(x, z, feet[0]);
  const seedList = () => [place.entry, place.exit, ...(place.seeds ?? []), ...(seedsOf?.(place) ?? [])]
    .filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.z));
  // a coarse look first, to frame the map on the floor that can be walked (not the whole drawn scene)
  const wide = padBounds({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z }, 4);
  const coarse = makeRaster(wide, Math.max(metres * 4, 1.5));
  const coarseFloor = reachable(coarse, sampleFloors(coarse, (x, z) => floorAtOf(x, z)), seedList(), { step: step * 2, slope }).floor;
  let ext = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (let k = 0; k < coarseFloor.length; k++) if (Number.isFinite(coarseFloor[k])) {
    const i = k % coarse.width, j = (k - i) / coarse.width;
    ext = { minX: Math.min(ext.minX, worldX(coarse, i)), maxX: Math.max(ext.maxX, worldX(coarse, i)),
      minZ: Math.min(ext.minZ, worldZ(coarse, j)), maxZ: Math.max(ext.maxZ, worldZ(coarse, j)) };
  }
  const bounds = Number.isFinite(ext.minX) ? padBounds(ext, coarse.metres + 6) : wide;
  const r = makeRaster(bounds, metres);
  const floorAt = floorAtOf;
  const seeds = seedList();
  const t1 = performance.now();
  const walk = reachable(r, sampleFloors(r, floorAt), seeds, { step, slope });
  const t2 = performance.now();
  const floor = walk.floor;
  // only the floor a walker reaches from the entrance and the exit is drawn; the rest is rock
  const tris = drawMeshes(r, place.root, { include: notNamed(...exclude), accept: floorBand(floor), minNormalY: 0.3 });
  const rgb = finish(r, { floor, floorColor, rock });
  const zones = place.zoneName ? sampleZones(r, (x, z) => {
    const f = floorAt(x, z);
    return Number.isFinite(f) ? place.zoneName(x, z, f + 0.1) : null;
  }) : null;
  const image = await save(id, r, rgb);
  let low = Infinity, high = -Infinity;
  for (const h of floor) if (Number.isFinite(h)) { low = Math.min(low, h); high = Math.max(high, h); }
  const entry = place.entry ? { x: round1(place.entry.x), z: round1(place.entry.z) } : null;
  const exit = place.exit ? { x: round1(place.exit.x), z: round1(place.exit.z) } : null;
  place.dispose?.();
  console.log(`  ${title}: built ${((t1 - t0) / 1000).toFixed(1)} s, floors ${((t2 - t1) / 1000).toFixed(1)} s, ${tris} triangles, all ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  return {
    id, kind, region, title, ...image, bounds: boundsOf(r),
    floorLow: round1(low), floorHigh: round1(high),
    zones, labels: zones ? zoneLabels(r, zones) : [],
    points: [entry && { ...entry, kind: 'entry', name: 'Entrance' }, exit && { ...exit, kind: 'exit', name: 'Way out' },
      ...(place.extraPoints || []).map((p) => ({ ...p, x: round1(p.x), z: round1(p.z) }))].filter(Boolean),
  };
}

/** Trees and bushes as their crowns seen from above: one disc per instance, in the crown's colour. */
function drawCrowns(r, object, include) {
  const m = new THREE.Matrix4(), im = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  let crowns = 0;
  object.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !include(mesh)) return;
    for (let o = mesh; o; o = o.parent) if (o.visible === false) return;
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const radius = Math.max(geo.boundingBox.max.x - geo.boundingBox.min.x, geo.boundingBox.max.z - geo.boundingBox.min.z) / 2;
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    let col = materialColor(material);
    const vc = geo.attributes.color;
    if (vc && material?.vertexColors) {
      // the crown's own colours: the average of its upper half
      const pos = geo.attributes.position, mid = (geo.boundingBox.min.y + geo.boundingBox.max.y) / 2, avg = [0, 0, 0];
      let n = 0;
      for (let v = 0; v < pos.count; v += Math.max(1, Math.floor(pos.count / 400))) {
        if (pos.getY(v) < mid) continue;
        avg[0] += vc.getX(v); avg[1] += vc.getY(v); avg[2] += vc.getZ(v); n++;
      }
      if (n) col = avg.map((v, q) => (v / n) * col[q]);
    }
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, im); m.multiplyMatrices(mesh.matrixWorld, im); m.decompose(p, q, sc);
      const rr = radius * Math.max(sc.x, sc.z), top = p.y + (geo.boundingBox.max.y) * sc.y;
      const ci = px(r, p.x), cj = pz(r, p.z), R = rr / r.metres;
      if (!(R > 0)) continue;
      for (let j = Math.max(0, Math.floor(cj - R)); j <= Math.min(r.height - 1, Math.ceil(cj + R)); j++) {
        for (let ii = Math.max(0, Math.floor(ci - R)); ii <= Math.min(r.width - 1, Math.ceil(ci + R)); ii++) {
          const dx = (ii + 0.5 - ci) / R, dz = (j + 0.5 - cj) / R, d2 = dx * dx + dz * dz;
          if (d2 > 1) continue;
          const k = j * r.width + ii;
          const h = top - d2 * rr * 0.5;
          if (h <= r.top[k]) continue;
          // a rounded crown, lit from the north-west
          const shade = 0.55 + 0.55 * Math.max(0, -dx * 0.55 + dz * 0.4 + 0.7 * Math.sqrt(1 - d2));
          r.top[k] = h; r.hit[k] = 1; r.light[k] = shade;
          r.rgb[k * 3] = col[0]; r.rgb[k * 3 + 1] = col[1]; r.rgb[k * 3 + 2] = col[2];
        }
      }
      crowns++;
    }
  });
  return crowns;
}

async function renderAtlas() {
  const t0 = performance.now();
  const { createOwnerAtlasRuntime } = await import(G3 + 'worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs');
  const scene = new THREE.Scene();
  const runtime = createOwnerAtlasRuntime(THREE, scene, { document: stubDocument });
  const world = runtime.world;
  scene.updateMatrixWorld(true);
  const half = world.WORLD_SIZE / 2;
  const r = makeRaster({ minX: -half, maxX: half, minZ: -half, maxZ: half }, 2);
  const ground = (x, z) => world.getTerrainHeight(x, z);
  const skip = notNamed('grass', 'flower', 'pebble', 'cloud', 'vortex', 'storm', 'skydome', 'sky-dome', 'mote', 'fog', 'raindrop', 'rainfall', 'grid', 'portal',
    'npc', 'ink-wire', 'inkwire', 'collision', 'proxies', 'trunk');
  const notSkyland = (mesh) => { for (let o = mesh; o; o = o.parent) if (o.userData?.role === 'atlas-skyland') return false; return true; };
  // the ground, roads, water, bridges, towns and buildings: the highest surface, never far above the terrain
  const tris = drawMeshes(r, world.root, {
    include: (m) => !m.isInstancedMesh && skip(m) && notSkyland(m),
    accept: (h, k) => { const i = k % r.width, j = (k - i) / r.width; return h <= ground(worldX(r, i), worldZ(r, j)) + 28; },
  });
  // forests and bushes as crowns
  const crowns = drawCrowns(r, world.root, (m) => /forest|tree|bamboo|bush/i.test(m.name + ' ' + (m.parent?.name || '') + ' ' + (m.parent?.parent?.name || '')) &&
    !/trunk|proxies|grass|flower/i.test(m.name));
  const rgb = finish(r, { background: [0.05, 0.12, 0.2], contour: 0 });
  const image = await save('atlas', r, rgb);
  const labels = world.MAPS_DATA.filter((m) => !['MAP01', 'MAP45'].includes(m.code)).map((m) => ({
    code: m.code, name: m.name.replace(/\s*\(.*?\)\s*$/, ''), x: m.x, z: m.z, w: m.w, d: m.d, kind: m.cat === 'aerial' ? 'aerial' : m.cat === 'main' ? 'main' : 'side',
  }));
  const vortices = (world.activeVortices || []).map((v, i) => {
    const p = new THREE.Vector3(); (v.group || v.root || v.mesh || v.baseRing)?.getWorldPosition?.(p);
    return { index: i, x: round1(p.x), z: round1(p.z) };
  });
  // where the atlas leads elsewhere: the four wind vortices up to the sky lands, the dungeon ways in and out
  const { SKYLAND_PLACES } = await import(G3 + 'worlds/fallenSkyAtlas/skylands/atlasSkylands.mjs');
  const { ATLAS_SAND_PIT, ATLAS_SAND_EXIT, ATLAS_SEA_RETURN } = await import(G3 + 'worlds/fallenSkyAtlas/vortex/atlasDungeonExits.mjs');
  const { ATLAS_WHIRLPOOL } = await import(G3 + 'worlds/fallenSkyAtlas/vortex/atlasVortexTravel.mjs');
  const { MOSSBURN_CAVE } = await import(G3 + 'worlds/caves/mossburnCave.mjs');
  const known = { grass: [-145, 195], snow: [-514, 705], sand: [600, -265], ocean: [915, 165] };
  const sites = [
    ...vortices.map((v) => {
      const key = Object.keys(known).sort((a, b) => Math.hypot(v.x - known[a][0], v.z - known[a][1]) - Math.hypot(v.x - known[b][0], v.z - known[b][1]))[0];
      return { kind: 'vortex', name: 'Wind vortex', leadsTo: 'skyland-' + key, leadsToName: SKYLAND_PLACES[key].name, x: v.x, z: v.z };
    }),
    { kind: 'dungeon', name: 'Desert sand pit', leadsTo: 'sand-fall-cavern', leadsToName: 'Sand-Fall Cavern', x: round1(ATLAS_SAND_PIT.x), z: round1(ATLAS_SAND_PIT.z) },
    { kind: 'exit', name: 'Sand-Fall Cavern way out', leadsTo: null, x: round1(ATLAS_SAND_EXIT.x), z: round1(ATLAS_SAND_EXIT.z) },
    { kind: 'dungeon', name: 'Sea whirlpool', leadsTo: 'whirlpool-grotto', leadsToName: 'Whirlpool Grotto', x: ATLAS_WHIRLPOOL.x, z: ATLAS_WHIRLPOOL.z },
    { kind: 'exit', name: 'Whirlpool Grotto way out (under water)', leadsTo: null, x: ATLAS_SEA_RETURN.x, z: ATLAS_SEA_RETURN.z },
    { kind: 'dungeon', name: 'Mossburn cave mouth', leadsTo: 'mossburn-cave', leadsToName: MOSSBURN_CAVE.name, x: MOSSBURN_CAVE.mouth.x, z: MOSSBURN_CAVE.mouth.z },
    { kind: 'boss', name: 'Sand Dragon arena', leadsTo: null, x: 640, z: -300 },
    { kind: 'start', name: 'Wolfveil Town gate (start)', leadsTo: null, x: 0, z: -14 },
  ];
  console.log(`  atlas: built ${((performance.now() - t0) / 1000).toFixed(1)} s, ${tris} triangles, ${crowns} crowns`);
  runtime.dispose?.();
  console.log(`  atlas names checked: ${skip({ name: 'x', parent: world.root }) ? 'root kept' : 'root skipped!'}`);
  return { id: 'atlas', kind: 'atlas', region: 'fallen-sky-world', title: 'Fallen Sky', ...image, bounds: boundsOf(r), labels, sites };
}

// ------------------------------------------------------------------------------------------------ every place
const G3 = '../src/components/game3d/';
const PLACES = [
  { id: 'atlas', run: renderAtlas },
  {
    id: 'sand-fall-cavern', run: async () => {
      const { createFS2NativeDungeon } = await import(G3 + 'worlds/fallenSky2/nativeDungeon.mjs');
      const { FS2_SAND } = await import(G3 + 'worlds/fallenSky2/vortexTravel.mjs');
      return renderDungeon('sand-fall-cavern', { title: 'Sand-Fall Cavern', kind: 'dungeon', region: FS2_SAND, metres: 0.3,
        floorColor: [0.62, 0.48, 0.3], rock: [0.07, 0.05, 0.035], step: 0.25, slope: 0.9,
        build: (scene) => {
          const d = createFS2NativeDungeon(THREE, scene, FS2_SAND, { createCanvas });
          // the cavern page names its places only in its comments (sandCavernData.mjs lines 6-10, the chests): those names
          const named = [
            ['Sinkhole Sand-Fall', 0, 56, 22], ['Ancient Subterranean Ruins', -34, 14, 24], ['Sunken Sun-Disc Pantheon Court', 0, -44, 26],
            ['Watch-Pavilion Overlook', 22.5, 36, 12], ['Cliffside Staircase', 34, 0, 22], ['Sunlit Surface Exit', 37, -53.5, 10],
          ];
          return { ...d, zoneName: (x, z) => {
            let best = 'Sand River Canyon', bestD = Infinity;
            for (const [name, nx, nz, r] of named) { const dd = Math.hypot(x - nx, z - nz) / r; if (dd < 1 && dd < bestD) { bestD = dd; best = name; } }
            return best;
          } };
        } });
    },
  },
  {
    id: 'whirlpool-grotto', run: async () => {
      const { createFS2NativeDungeon } = await import(G3 + 'worlds/fallenSky2/nativeDungeon.mjs');
      const { FS2_WATER } = await import(G3 + 'worlds/fallenSky2/vortexTravel.mjs');
      return renderDungeon('whirlpool-grotto', { title: 'Whirlpool Grotto', kind: 'dungeon', region: FS2_WATER, metres: 0.45,
        floorColor: [0.36, 0.42, 0.44], rock: [0.03, 0.05, 0.07], step: 0.45, slope: 0.9,
        build: (scene) => createFS2NativeDungeon(THREE, scene, FS2_WATER, { createCanvas }) });
    },
  },
  ...['grass', 'snow', 'sand', 'ocean'].map((vortex) => ({
    id: 'skyland-' + vortex, run: async () => {
      const { createSkyland, SKYLAND_PLACES, skylandToMap } = await import(G3 + 'worlds/fallenSkyAtlas/skylands/atlasSkylands.mjs');
      const place = SKYLAND_PLACES[vortex];
      return renderDungeon('skyland-' + vortex, { title: place.name, kind: 'skyland', region: 'fallen-sky-world',
        metres: vortex === 'ocean' ? 1.6 : 0.8, floorColor: [0.5, 0.56, 0.44], rock: [0.07, 0.11, 0.17],
        step: 1.1, slope: 1.6, exclude: ['cloudborne-clouds', 'cloud-bank', 'clouds', 'mote', 'fog', 'raindrop', 'rainfall', 'snowfall', 'sky-dome', 'skydome', 'particles'],
        build: (scene) => {
          const land = createSkyland(THREE, vortex, { document: stubDocument, createCanvas });
          scene.add(land.group); land.group.updateMatrixWorld(true);
          const districts = (land.districts || []).map((d) => {
            const at = skylandToMap(place, d.cx ?? d.x ?? 0, d.cz ?? d.z ?? 0);
            return { name: d.name, x: at.x, z: at.z };
          }).filter((d) => d.name && Number.isFinite(d.x));
          return {
            root: land.group, ground: land.group, entry: land.landing, exit: null, skyland: land, districts,
            extraPoints: [{ x: land.landing.x, z: land.landing.z, kind: 'landing', name: 'Vortex landing' }],
            seeds: districts,
            groundAt: (x, z) => land.sample(x, 1e5, z),
            zoneName: (x, z) => {
              let best = null, bestD = Infinity;
              for (const d of districts) { const dd = Math.hypot(x - d.x, z - d.z); if (dd < bestD) { bestD = dd; best = d.name; } }
              return best;
            },
            dispose: () => land.dispose(),
          };
        } });
    },
  })),
  {
    id: 'mossburn-cave', run: async () => {
      const { createOwnerMossburnCave } = await import(G3 + 'worlds/caves/owner/ownerMossburnCave.mjs');
      const { MOSSBURN_CAVE: cfg } = await import(G3 + 'worlds/caves/mossburnCave.mjs');
      // drawn where the game draws it: over its mouth, `altitude` up, page units scaled to metres
      const s = cfg.scale, origin = { x: cfg.mouth.x, y: cfg.altitude, z: cfg.mouth.z };
      const toPage = (x, z) => ({ x: (x - origin.x) / s, z: (z - origin.z) / s });
      const toWorld = (p) => ({ x: origin.x + p.x * s, z: origin.z + p.z * s });
      return renderDungeon('mossburn-cave', { title: cfg.name, kind: 'cave', region: 'fallen-sky-world', metres: 0.3,
        floorColor: [0.33, 0.37, 0.3], rock: [0.03, 0.04, 0.035], step: 0.6, slope: 1.4,
        build: (scene) => {
          const group = new THREE.Group();
          const cave = createOwnerMossburnCave(THREE, { scene: group, createCanvas, hooks: {} });
          group.position.set(origin.x, origin.y, origin.z); group.scale.setScalar(s);
          scene.add(group); group.updateMatrixWorld(true);
          const walkable = (p) => cave.evaluateCaveField(p.x, p.z).sdf < -0.6 / s;
          return {
            root: group, ground: group,
            entry: { ...toWorld(cfg.startPage) }, exit: { ...toWorld(cfg.exitPage) },
            extraPoints: [{ ...toWorld(cfg.bossPage), kind: 'boss', name: "Sovereign's Maw" }],
            groundAt: (x, z) => { const p = toPage(x, z); return walkable(p) ? origin.y + cave.getPlayerGroundY(p.x, p.z) * s : null; },
            zoneName: (x, z) => { const p = toPage(x, z); return cave.getZoneDescription(p.x, 0, p.z)[0]; },
          };
        } });
    },
  },
  {
    id: 'golden-dragon-sanctum', run: async () => {
      const { createRaidDungeon } = await import(G3 + 'worlds/raids/raidDungeons.mjs');
      const { RAID_GOLDEN_DRAGON } = await import(G3 + 'worlds/raids/raidRegions.mjs');
      return renderDungeon('golden-dragon-sanctum', { title: 'The Golden Dragon Sanctum', kind: 'raid', region: RAID_GOLDEN_DRAGON,
        metres: 0.4, floorColor: [0.5, 0.44, 0.34], rock: [0.05, 0.04, 0.03], step: 0.6, slope: 1.2, multiLevel: true,
        build: (scene) => createRaidDungeon(THREE, scene, RAID_GOLDEN_DRAGON) });
    },
  },
  {
    id: 'abyssal-dungeon', run: async () => {
      const { createRaidDungeon } = await import(G3 + 'worlds/raids/raidDungeons.mjs');
      const { RAID_ABYSSAL } = await import(G3 + 'worlds/raids/raidRegions.mjs');
      return renderDungeon('abyssal-dungeon', { title: 'The Abyssal Dungeon', kind: 'raid', region: RAID_ABYSSAL,
        metres: 0.5, floorColor: [0.4, 0.4, 0.42], rock: [0.03, 0.03, 0.045], step: 0.6, slope: 1.2, multiLevel: true,
        build: (scene) => createRaidDungeon(THREE, scene, RAID_ABYSSAL) });
    },
  },
];

function writeManifest(maps) {
  const header = `// GENERATED by scripts/render-fallen-sky-maps.mjs from the game's own scenes. Do not edit by hand: re-run the script
// (node scripts/render-fallen-sky-maps.mjs). One entry per Fallen Sky map picture: where it lies in the world (bounds,
// north up, +z), the picture's url and size, the place's floor heights, its zone names (a grid of zone indices, one
// base-36 character per cell, '.' for no floor, rows from the north edge) and its labels and points.
/* eslint-disable */
`;
  const freeze = 'const f = (o) => { if (o && typeof o === "object") { Object.values(o).forEach(f); Object.freeze(o); } return o; };\n';
  const body = `export const FALLEN_SKY_MAP_REVISION = ${REVISION};\nexport const FALLEN_SKY_MAP_PICTURES = f(${JSON.stringify(maps, null, 1)});\n`;
  fs.writeFileSync(MANIFEST, header + freeze + body);
}

async function main() {
  const t0 = performance.now();
  const existing = ONLY && fs.existsSync(MANIFEST) ? (await import(new URL(`file://${MANIFEST}`).href)).FALLEN_SKY_MAP_PICTURES : {};
  const maps = { ...JSON.parse(JSON.stringify(existing)) };
  for (const place of PLACES) {
    if (ONLY && !ONLY.includes(place.id)) continue;
    console.log(place.id);
    const m = await place.run();
    maps[m.id] = m;
  }
  const ordered = Object.fromEntries(PLACES.map((p) => p.id).filter((id) => maps[id]).map((id) => [id, maps[id]]));
  writeManifest(ordered);
  console.log(`${Object.keys(ordered).length} maps in the manifest, done in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
if (import.meta.url === new URL(`file://${process.argv[1]}`).href) main().catch((e) => { console.error(e); process.exit(1); });
