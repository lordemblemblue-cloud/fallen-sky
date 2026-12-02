/* global console, process, URL, Buffer */ // node globals (eslint.config.js gives them to .js/.jsx only)
// Bake the shared biome atlas PNGs from the slot table (src/components/game3d/worldAtlas/biomeAtlas.mjs):
//   public/game3d/world-atlas/biome-atlas-1024.png  (default)
//   public/game3d/world-atlas/biome-atlas-512.png   (mobile / low)
// Deterministic (seeded per slot), dependency-free (node:zlib). Each 128 px slot holds its base colour with
// texture-only detail (noise, grain, strata, block joints, cobbles, tiles, weave); the 8 px gutter repeats the slot's
// own edge pixels, so mipmaps never bleed a neighbour's colour (book p.3 materials; Lunar Vault appendix: atlas padding
// >= 8 px at 1024, mip-safe dilation).
// usage: node tools/world-atlas/bakeBiomeAtlas.mjs [--check]   (--check: verify the committed PNGs match, write nothing)
import { deflateSync } from 'node:zlib';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BIOME_ATLAS, BIOME_SLOTS, hexToRgb } from '../../src/components/game3d/worldAtlas/biomeAtlas.mjs';

const OUT_DIR = fileURLToPath(new URL('../../public/game3d/world-atlas/', import.meta.url));

// --- deterministic noise -------------------------------------------------------------------------------------------
function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function valueNoise(x, y, cell, seed) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
  const fx = x / cell - gx, fy = y / cell - gy;
  const s = (t) => t * t * (3 - 2 * t);
  const a = hash2(gx, gy, seed), b = hash2(gx + 1, gy, seed), c = hash2(gx, gy + 1, seed), d = hash2(gx + 1, gy + 1, seed);
  const u = s(fx), v = s(fy);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v; // 0..1
}
const fbm = (x, y, seed) => 0.6 * valueNoise(x, y, 16, seed) + 0.3 * valueNoise(x, y, 6, seed + 7) + 0.1 * valueNoise(x, y, 2, seed + 13);

// brightness multiplier (around 1) for pixel (x, y) of a 112 px slot interior
function patternAt(pattern, x, y, seed) {
  const n = fbm(x, y, seed) - 0.5; // -0.5..0.5
  switch (pattern) {
    case 'flat': return 1;
    case 'noise': return 1 + n * 0.12;
    case 'streaks': {
      const blade = valueNoise(x, 0, 3, seed) - 0.5;
      return 1 + blade * 0.16 + n * 0.06;
    }
    case 'strata': {
      const band = Math.sin((y + valueNoise(x, y, 24, seed) * 10) * 0.35) * 0.06;
      return 1 + band + n * 0.07;
    }
    case 'grain': {
      const line = Math.sin((y + valueNoise(x, y, 20, seed) * 8) * 0.9) * 0.05;
      const knot = valueNoise(x, y, 28, seed + 3) > 0.92 ? -0.12 : 0;
      return 1 + line + knot + n * 0.04;
    }
    case 'blocks': {
      const row = Math.floor(y / 28);
      const offset = row % 2 ? 20 : 0;
      const joint = (y % 28 < 2) || ((x + offset) % 40 < 2);
      return joint ? 0.78 : 1 + n * 0.08;
    }
    case 'cobble': {
      const gx = Math.floor(x / 14), gy = Math.floor(y / 14);
      let best = 1e9;
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) {
        const cx = (gx + i + 0.5 + (hash2(gx + i, gy + j, seed) - 0.5) * 0.6) * 14;
        const cy = (gy + j + 0.5 + (hash2(gx + i, gy + j, seed + 1) - 0.5) * 0.6) * 14;
        best = Math.min(best, Math.hypot(x - cx, y - cy));
      }
      return best > 6.2 ? 0.74 : 1 - best * 0.012 + n * 0.06;
    }
    case 'tiles': {
      const row = Math.floor(y / 16);
      const offset = row % 2 ? 9 : 0;
      const edge = (y % 16) > 13 || ((x + offset) % 18 < 1);
      return edge ? 0.8 : 1 + n * 0.06;
    }
    case 'weave': return 1 + (((x >> 1) + (y >> 1)) % 2 ? 0.025 : -0.025) + n * 0.04;
    default: throw new Error(`unknown pattern ${pattern}`);
  }
}

// --- the atlas image -------------------------------------------------------------------------------------------------
function bakeRgb(size) {
  const { columns, slotPixels, gutterPixels } = BIOME_ATLAS;
  if (size !== BIOME_ATLAS.size) throw new Error('bake at full size, then downsample');
  const data = new Uint8Array(size * size * 3);
  const inner = slotPixels - 2 * gutterPixels;
  for (const slot of BIOME_SLOTS) {
    const [r, g, b] = hexToRgb(slot.hex);
    const x0 = slot.column * slotPixels, y0 = slot.row * slotPixels;
    for (let py = 0; py < slotPixels; py += 1) {
      for (let px = 0; px < slotPixels; px += 1) {
        // the gutter repeats the nearest interior pixel (dilation)
        const ix = Math.min(inner - 1, Math.max(0, px - gutterPixels));
        const iy = Math.min(inner - 1, Math.max(0, py - gutterPixels));
        const k = slot.id === 'debug_missing' ? 1 : patternAt(slot.pattern, ix, iy, slot.index * 31 + 5);
        const o = ((y0 + py) * size + (x0 + px)) * 3;
        data[o] = Math.max(0, Math.min(255, Math.round(r * 255 * k)));
        data[o + 1] = Math.max(0, Math.min(255, Math.round(g * 255 * k)));
        data[o + 2] = Math.max(0, Math.min(255, Math.round(b * 255 * k)));
      }
    }
  }
  if (columns * slotPixels !== size) throw new Error('slot grid does not fill the atlas');
  return data;
}

function downsample2(rgb, size) {
  const half = size / 2;
  const out = new Uint8Array(half * half * 3);
  for (let y = 0; y < half; y += 1) for (let x = 0; x < half; x += 1) {
    for (let c = 0; c < 3; c += 1) {
      const at = (yy, xx) => rgb[(yy * size + xx) * 3 + c];
      out[(y * half + x) * 3 + c] = Math.round((at(2 * y, 2 * x) + at(2 * y, 2 * x + 1) + at(2 * y + 1, 2 * x) + at(2 * y + 1, 2 * x + 1)) / 4);
    }
  }
  return out;
}

// --- PNG (RGB, 8 bit, filter 0) --------------------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, body) {
  const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
  const tb = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([tb, body])));
  return Buffer.concat([len, tb, body, crc]);
}
export function encodePng(rgb, width, height) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, rgb.byteOffset + y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function bakeAtlasFiles() {
  const full = bakeRgb(BIOME_ATLAS.size);
  const half = downsample2(full, BIOME_ATLAS.size);
  return {
    'biome-atlas-1024.png': encodePng(full, BIOME_ATLAS.size, BIOME_ATLAS.size),
    'biome-atlas-512.png': encodePng(half, BIOME_ATLAS.mobileSize, BIOME_ATLAS.mobileSize),
  };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const check = process.argv.includes('--check');
  const files = bakeAtlasFiles();
  let mismatch = 0;
  if (!check) mkdirSync(OUT_DIR, { recursive: true });
  for (const [name, bytes] of Object.entries(files)) {
    const path = OUT_DIR + name;
    if (check) {
      const same = existsSync(path) && Buffer.compare(readFileSync(path), bytes) === 0;
      if (!same) mismatch += 1;
      console.log(`${same ? 'same' : 'DIFFERENT'} ${name} (${bytes.length} bytes)`);
    } else {
      writeFileSync(path, bytes);
      console.log(`wrote ${name} (${bytes.length} bytes)`);
    }
  }
  if (mismatch) process.exitCode = 1;
}
