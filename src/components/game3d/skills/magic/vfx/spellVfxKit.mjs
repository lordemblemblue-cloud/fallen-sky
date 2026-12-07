/* global document */ // canvas textures need the browser (eslint.config.js gives browser globals to .js/.jsx only)
// Building blocks for the Arcana spell effects (skills/magic/vfx/spellVfxRecipes*.mjs), in the style of the
// owner's AetherForge previews: sumi-e ink, electric light and bloom. Built only from three.js's own materials
// (MeshBasicMaterial / MeshStandardMaterial, additive blending, canvas textures, instanced billboards, camera-
// facing ribbons), never custom GLSL, so one effect renders the same in the Skill Book's WebGL viewer and in the
// world under either WebGLRenderer or WebGPURenderer. Nothing here touches gameplay.
import * as THREE from 'three';

// ─── Palettes ─────────────────────────────────────────────────────────────
export const ELEMENTS = Object.freeze({
  fire: { core: 0xfff1cf, mid: 0xff8a2a, edge: 0xff3d00, dark: 0x220803, smoke: 0x2b1a14 },
  frost: { core: 0xffffff, mid: 0xa6ecff, edge: 0x3aa8ff, dark: 0x061826, smoke: 0xcfefff },
  shock: { core: 0xffffff, mid: 0xbfd0ff, edge: 0x6a5cff, dark: 0x0a0a26, smoke: 0x2a2f55 },
  holy: { core: 0xfffbea, mid: 0xffe08a, edge: 0xffb547, dark: 0x2a1e06, smoke: 0xfff2c9 },
  nature: { core: 0xf2fff0, mid: 0x8ef0a0, edge: 0x2fbf71, dark: 0x06210f, smoke: 0xbff5cc },
  earth: { core: 0xfff1d6, mid: 0xe0aa6a, edge: 0x9a6430, dark: 0x1d130a, smoke: 0x6b5644 },
  arcane: { core: 0xffffff, mid: 0xcfaeff, edge: 0x8a5cff, dark: 0x120a26, smoke: 0x3a2a66 },
  soul: { core: 0xf4f0ff, mid: 0xa596ff, edge: 0x5a3dff, dark: 0x0b0820, smoke: 0x2c2560 },
  illusion: { core: 0xffffff, mid: 0xff9be6, edge: 0xb35cff, dark: 0x1d0b22, smoke: 0x6a3a72 },
  blood: { core: 0xffd6dc, mid: 0xff3355, edge: 0x9e0a24, dark: 0x1a0207, smoke: 0x4a0612 },
  physical: { core: 0xfff6e6, mid: 0xffc061, edge: 0xff8a1a, dark: 0x1c1206, smoke: 0x7a6650 },
  shadow: { core: 0xe9fff9, mid: 0x5ff2cf, edge: 0x1a9e84, dark: 0x020a09, smoke: 0x0b2a26 },
  time: { core: 0xffffff, mid: 0xbfe9ff, edge: 0x6ad1ff, dark: 0x08121c, smoke: 0x9ccbe0 },
  ink: { core: 0xffffff, mid: 0x00d4ff, edge: 0x1d4ed8, dark: 0x020409, smoke: 0x0b1424 },
  crimson: { core: 0xffe4e6, mid: 0xf43f5e, edge: 0xe11d48, dark: 0x090408, smoke: 0x1a0508 },
});
export function palette(element) { return ELEMENTS[element] || ELEMENTS.arcane; }
/**
 * The spells' detail (owner, 2026-12-07: "the spells are good, but it's just too simple ... they don't have enough
 * [texture] details. I believe the poly count for the spells need to be at least 3 times the detail"): curved shapes
 * with three times their segments, faceted ones one subdivision finer (four times the faces), lightning with finer
 * forks between its jags, slash arcs three times as smooth, and every procedural texture drawn at twice the
 * resolution with finer detail (runes, filigree, grain).
 */
export const SPELL_DETAIL = Object.freeze({ geometry: 3, lightning: 3, texture: 2, particles: 3 });
export const color = hex => new THREE.Color(hex);

// ─── Small math helpers ──────────────────────────────────────────────────
export const clamp01 = t => Math.max(0, Math.min(1, t));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = t => 1 - (1 - clamp01(t)) ** 3;
export const easeIn = t => clamp01(t) ** 3;
export const easeInOut = t => { const x = clamp01(t); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
/** 0 → 1 → 0 bell over [0,1] with soft edges, for fade-in-fade-out. */
export const bell = (t, inFrac = 0.15, outFrac = 0.35) => {
  const x = clamp01(t);
  return x < inFrac ? x / inFrac : x > 1 - outFrac ? (1 - x) / outFrac : 1;
};
export function seededRandom(seed = 1) {
  let s = (Math.floor(seed) % 2147483647) || 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

// ─── Canvas textures (cached; browser only) ──────────────────────────────
const textureCache = new Map();
function canvasTexture(key, w, h, draw, opts = {}) {
  if (textureCache.has(key)) return textureCache.get(key);
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const k = SPELL_DETAIL.texture; // drawn at k times the resolution, in the same coordinates
  canvas.width = w * k; canvas.height = h * k;
  const g = canvas.getContext('2d');
  g.scale(k, k);
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; }
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}
export function glowTexture() {
  return canvasTexture('glow', 64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.62, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  });
}
export function sparkTexture() {
  return canvasTexture('spark', 64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  });
}
export function smokeTexture() {
  return canvasTexture('smoke', 128, 128, (g) => {
    const rnd = seededRandom(77);
    for (let i = 0; i < 26 * SPELL_DETAIL.geometry; i++) {
      const x = 64 + (rnd() - 0.5) * 50, y = 64 + (rnd() - 0.5) * 50, r = (18 + rnd() * 34) * (i < 26 ? 1 : 0.55);
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.22)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // fine grain inside the cloud
    for (let i = 0; i < 900; i++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 46;
      g.fillStyle = `rgba(255,255,255,${0.04 + rnd() * 0.08})`;
      g.fillRect(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 0.5 + rnd(), 0.5 + rnd());
    }
  });
}
/** Sumi-e dry-brush stroke along U (after the Judgment Cut preview): bristle filaments, ragged edges, droplets. */
export function brushTexture() {
  return canvasTexture('brush', 512, 128, (g, w, h) => {
    const rnd = seededRandom(4219);
    for (let i = 0; i < 170 * SPELL_DETAIL.texture; i++) {
      const ny = (rnd() - 0.5) * 2;
      const off = Math.sign(ny) * Math.abs(ny) ** 1.6 * h * 0.34;
      const x0 = rnd() * w * 0.12, x1 = w - rnd() * w * 0.12;
      g.beginPath();
      g.strokeStyle = `rgba(255,255,255,${(1 - Math.abs(ny) * 0.6) * (0.35 + rnd() * 0.6)})`;
      g.lineWidth = (0.6 + rnd() * 1.8) / (i < 170 ? 1 : 2.4);
      for (let s = 0; s <= 24; s++) {
        const t = s / 24;
        const taper = Math.sin(t * Math.PI) ** 1.1;
        const y = h / 2 + off * taper + (rnd() - 0.5) * 1.2 * taper;
        const x = x0 + (x1 - x0) * t;
        if (Math.abs(ny) > 0.5 && Math.sin(t * 26 + i) > 0.4) { g.moveTo(x, y); continue; }
        if (s === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 140 * SPELL_DETAIL.texture; i++) {
      const t = 0.06 + rnd() * 0.88;
      const taper = Math.sin(t * Math.PI);
      const side = rnd() > 0.5 ? 1 : -1;
      const r = (0.5 + rnd() ** 3 * 3) * (0.4 + 0.6 * taper);
      g.fillStyle = `rgba(255,255,255,${0.4 + rnd() * 0.5})`;
      g.beginPath();
      g.ellipse(t * w, h / 2 + side * (0.15 + rnd() ** 1.8 * 0.8) * h * 0.44 * taper, r * 2, r * 0.7, 0, 0, Math.PI * 2);
      g.fill();
    }
  });
}
/** Swirling brush bands for funnels and vortices; tiles along U. */
export function swirlTexture() {
  return canvasTexture('swirl', 256, 256, (g, w, h) => {
    const rnd = seededRandom(913);
    for (let i = 0; i < 90 * SPELL_DETAIL.texture; i++) {
      const y0 = rnd() * h, slope = 0.35 + rnd() * 0.5, width = i < 90 ? 2 + rnd() * 7 : 0.5 + rnd() * 1.4;
      g.strokeStyle = `rgba(255,255,255,${0.15 + rnd() * 0.55})`;
      g.lineWidth = width;
      g.beginPath();
      for (let x = -20; x <= w + 20; x += 8) {
        const y = y0 + x * slope + Math.sin(x * 0.05 + i) * 4;
        const yy = ((y % h) + h) % h;
        if (x === -20 || yy < 6) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
    }
  }, { repeat: true });
}
/** Vertical fade (bright at the bottom) for pillars, beams and columns. */
export function columnTexture() {
  return canvasTexture('column', 32, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const rnd = seededRandom(5);
    for (let i = 0; i < 12 * SPELL_DETAIL.geometry; i++) {
      g.fillStyle = `rgba(255,255,255,${0.1 + rnd() * 0.25})`;
      g.fillRect(rnd() * w, 0, i < 12 ? 1 + rnd() * 2 : 0.35 + rnd() * 0.6, h);
    }
  }, { repeat: true });
}
/** Ground sigils: concentric brush rings, rune ticks and a school-specific inner figure. */
export function sigilTexture(style = 'circle') {
  return canvasTexture('sigil:' + style, 512, 512, (g) => {
    g.translate(256, 256);
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 228, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.setLineDash([26, 14]); g.beginPath(); g.arc(0, 0, 196, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 150, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 24; i++) {
      g.save(); g.rotate((i / 24) * Math.PI * 2);
      g.lineWidth = i % 2 ? 2 : 4;
      g.beginPath(); g.moveTo(160, 0); g.lineTo(i % 3 ? 184 : 192, 0);
      if (i % 2 === 0) { g.moveTo(170, -7); g.lineTo(180, 7); }
      g.stroke(); g.restore();
    }
    g.lineWidth = 5;
    const n = style === 'star' ? 6 : style === 'clock' ? 12 : style === 'tri' ? 3 : style === 'square' ? 4 : 8;
    if (style === 'clock') {
      for (let i = 0; i < 12; i++) {
        g.save(); g.rotate((i / 12) * Math.PI * 2);
        g.lineWidth = i % 3 ? 3 : 7; g.beginPath(); g.moveTo(0, -104); g.lineTo(0, -138); g.stroke(); g.restore();
      }
    } else if (style === 'swirl') {
      for (let i = 0; i < 8; i++) {
        g.save(); g.rotate((i / 8) * Math.PI * 2); g.lineWidth = 5;
        g.beginPath(); g.arc(64, 0, 96, -0.4, 1.2); g.stroke(); g.restore();
      }
    } else {
      for (let tri = 0; tri < (style === 'star' ? 2 : 1); tri++) {
        g.beginPath();
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2 + (tri * Math.PI) / n;
          const x = Math.cos(a) * 140, y = Math.sin(a) * 140;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 62, 0, Math.PI * 2); g.stroke();
    }
    sigilDetail(g, style);
  });
}
/** The sigils' finer detail: a band of runes between the outer rings, filigree arcs, a fine outer band and dots. */
function sigilDetail(g, style) {
  const rnd = seededRandom(style.length * 131 + 7);
  g.lineCap = 'round';
  // fine double band at the rim
  g.lineWidth = 1.1; g.beginPath(); g.arc(0, 0, 240, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 0.8; g.beginPath(); g.arc(0, 0, 216, 0, Math.PI * 2); g.stroke();
  // 48 runes in the band between 200 and 222: each two or three short strokes of its own
  for (let i = 0; i < 48; i++) {
    g.save(); g.rotate((i / 48) * Math.PI * 2 + 0.03); g.translate(211, 0);
    g.lineWidth = 1.3;
    g.beginPath();
    const strokes = 2 + Math.floor(rnd() * 2);
    for (let k = 0; k < strokes; k++) {
      const x0 = (rnd() - 0.5) * 10, y0 = (rnd() - 0.5) * 10, x1 = (rnd() - 0.5) * 10, y1 = (rnd() - 0.5) * 10;
      g.moveTo(x0, y0); g.lineTo(x1, y1);
    }
    if (rnd() > 0.6) { g.moveTo(4, 0); g.arc(0, 0, 4, 0, Math.PI * (0.8 + rnd())); }
    g.stroke(); g.restore();
  }
  // filigree: small arcs hung inside the middle ring
  g.lineWidth = 1.2;
  for (let i = 0; i < 16; i++) {
    g.save(); g.rotate((i / 16) * Math.PI * 2);
    g.beginPath(); g.arc(0, -126, 18, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
    g.beginPath(); g.arc(0, -126, 3, 0, Math.PI * 2); g.stroke();
    g.restore();
  }
  // a ring of dots just inside the dashed ring
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    g.beginPath(); g.arc(Math.cos(a) * 186, Math.sin(a) * 186, i % 6 ? 1.1 : 2.2, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill();
  }
}
/** The AetherForge arcane portal: radial glow, concentric rings, hexagram, gold rune ticks. */
export function portalTexture() {
  return canvasTexture('portal', 256, 256, (g) => {
    g.translate(128, 128);
    const grad = g.createRadialGradient(0, 0, 18, 0, 0, 120);
    grad.addColorStop(0, 'rgba(224,242,254,0.85)');
    grad.addColorStop(0.35, 'rgba(56,189,248,0.55)');
    grad.addColorStop(0.75, 'rgba(14,165,233,0.2)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 120, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#7dd3fc';
    [112, 103, 76, 46].forEach((r, i) => { g.lineWidth = i % 2 ? 1.4 : 2.6; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); });
    g.strokeStyle = '#e0f2fe'; g.lineWidth = 2;
    for (let tri = 0; tri < 2; tri++) {
      g.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = (i * Math.PI * 2) / 3 + (tri * Math.PI) / 3;
        if (i === 0) g.moveTo(Math.cos(a) * 75, Math.sin(a) * 75); else g.lineTo(Math.cos(a) * 75, Math.sin(a) * 75);
      }
      g.stroke();
    }
    g.strokeStyle = '#fbbf24'; g.lineWidth = 1.6;
    for (let i = 0; i < 24; i++) {
      g.save(); g.rotate((i / 24) * Math.PI * 2);
      g.beginPath(); g.moveTo(82, 0); g.lineTo(98, 0); g.stroke(); g.restore();
    }
    // finer detail: hair-line rings, 72 small gold ticks and a ring of glyph dots
    g.strokeStyle = '#bae6fd'; g.lineWidth = 0.5;
    [116, 108, 88, 60, 32].forEach((r) => { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); });
    g.strokeStyle = '#fde68a'; g.lineWidth = 0.6;
    for (let i = 0; i < 72; i++) { g.save(); g.rotate((i / 72) * Math.PI * 2 + 0.02); g.beginPath(); g.moveTo(104, 0); g.lineTo(i % 3 ? 107 : 110, 0); g.stroke(); g.restore(); }
    g.fillStyle = '#e0f2fe';
    for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 66, Math.sin(a) * 66, i % 3 ? 0.7 : 1.4, 0, Math.PI * 2); g.fill(); }
  });
}

// ─── Materials ───────────────────────────────────────────────────────────
export function glowMaterial(hex, opacity = 1, extra = {}) {
  return new THREE.MeshBasicMaterial({
    color: hex, transparent: true, opacity, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, ...extra,
  });
}
export function inkMaterial(hex = 0x03060c, opacity = 0.92, extra = {}) {
  return new THREE.MeshBasicMaterial({
    color: hex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, ...extra,
  });
}
/** A solid low-poly body that glows: flat shaded with an emissive tint. */
export function bodyMaterial(hex, emissive, intensity = 0.6, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color: hex, emissive, emissiveIntensity: intensity, roughness: 0.35, metalness: 0.3, flatShading: true, ...extra,
  });
}

// ─── Disposal ────────────────────────────────────────────────────────────
const sharedTextures = () => new Set(textureCache.values());
/** Removes an object and frees its geometries and materials (never the shared canvas textures). */
export function disposeObject(root) {
  if (!root) return;
  root.parent?.remove(root);
  const keep = sharedTextures();
  root.traverse((node) => {
    node.geometry?.dispose?.();
    const mats = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
    for (const mat of mats) {
      if (mat.map && !keep.has(mat.map)) mat.map.dispose?.();
      mat.dispose?.();
    }
    if (node.isInstancedMesh) node.dispose?.();
  });
}

// ─── Instanced billboard particles ───────────────────────────────────────
// Additive particles fade by darkening their instance colour (black adds nothing), so one material serves
// every particle. Billboards face the camera through its world quaternion.
export class ParticleField {
  constructor({ capacity = 160, texture = glowTexture(), blending = THREE.AdditiveBlending, opacity = 1, detail = SPELL_DETAIL.particles } = {}) {
    // each particle sheds `detail - 1` finer companions (SPELL_DETAIL): room for all of them
    this.detail = Math.max(1, Math.round(detail));
    capacity *= this.detail;
    this.capacity = capacity;
    this.geometry = new THREE.PlaneGeometry(1, 1);
    this.material = new THREE.MeshBasicMaterial({
      map: texture, transparent: true, opacity, depthWrite: false, blending, toneMapped: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    for (let i = 0; i < capacity; i++) this.mesh.setColorAt(i, _c.setRGB(0, 0, 0));
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.p = new Float32Array(capacity * 3);
    this.v = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.max = new Float32Array(capacity);
    this.size0 = new Float32Array(capacity);
    this.size1 = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.next = 0;
    this.alive = 0;
  }
  /**
   * opts: x,y,z, vx,vy,vz, life, size, sizeEnd, color (hex or THREE.Color), gravity, drag. With detail > 1 the
   * particle sheds finer companions: smaller, a little off its path, a little shorter-lived (sparks, embers, motes).
   */
  emit(o) {
    this.emitOne(o);
    for (let c = 1; c < this.detail; c++) {
      const size = (o.size ?? 0.3) * (0.3 + Math.random() * 0.16), j = size * 1.4;
      const spread = 0.82 + Math.random() * 0.36;
      this.emitOne({ ...o,
        x: o.x + (Math.random() - 0.5) * j, y: o.y + (Math.random() - 0.5) * j, z: o.z + (Math.random() - 0.5) * j,
        vx: (o.vx || 0) * spread + (Math.random() - 0.5) * 0.6, vy: (o.vy || 0) * spread + (Math.random() - 0.5) * 0.6,
        vz: (o.vz || 0) * spread + (Math.random() - 0.5) * 0.6,
        life: (o.life ?? 1) * (0.55 + Math.random() * 0.35), size, sizeEnd: (o.sizeEnd ?? (o.size ?? 0.3) * 0.4) * 0.4 });
    }
  }
  emitOne(o) {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    const k = i * 3;
    this.p[k] = o.x; this.p[k + 1] = o.y; this.p[k + 2] = o.z;
    this.v[k] = o.vx || 0; this.v[k + 1] = o.vy || 0; this.v[k + 2] = o.vz || 0;
    const c = o.color?.isColor ? o.color : _c.set(o.color ?? 0xffffff);
    this.col[k] = c.r; this.col[k + 1] = c.g; this.col[k + 2] = c.b;
    this.max[i] = Math.max(0.05, o.life ?? 1);
    this.life[i] = this.max[i];
    this.size0[i] = o.size ?? 0.3;
    this.size1[i] = o.sizeEnd ?? this.size0[i] * 0.4;
    this.grav[i] = o.gravity ?? 0;
    this.drag[i] = o.drag ?? 0;
    this.mesh.count = this.capacity;
  }
  update(dt, camera) {
    if (camera) camera.getWorldQuaternion(_q); else _q.identity();
    let any = 0;
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      if (this.life[i] <= 0) {
        _m.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(i, _m);
        this.mesh.setColorAt(i, _c.setRGB(0, 0, 0));
        continue;
      }
      any++;
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.v[k] *= d; this.v[k + 1] = this.v[k + 1] * d - this.grav[i] * dt; this.v[k + 2] *= d;
      this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt;
      const t = 1 - this.life[i] / this.max[i];
      const fade = t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88;
      const size = lerp(this.size0[i], this.size1[i], t);
      _s.set(size, size, size);
      _v1.set(this.p[k], this.p[k + 1], this.p[k + 2]);
      _m.compose(_v1, _q, _s);
      this.mesh.setMatrixAt(i, _m);
      this.mesh.setColorAt(i, _c.setRGB(this.col[k] * fade, this.col[k + 1] * fade, this.col[k + 2] * fade));
    }
    this.alive = any;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    if (!any) this.mesh.count = 0;
  }
  dispose() { this.mesh.parent?.remove(this.mesh); this.geometry.dispose(); this.material.dispose(); this.mesh.dispose?.(); }
}

// ─── Camera-facing ribbons (trails, beams, lightning) ────────────────────
export class Ribbon {
  /**
   * `subdivide`: drawn points between two of the ribbon's own (a smooth Catmull-Rom curve through them, SPELL_DETAIL);
   * 1 draws straight segments (lightning keeps its sharp jags).
   */
  constructor({ points = 24, width = 0.3, hex = 0xffffff, opacity = 1, map = null, taper = true, blending = THREE.AdditiveBlending, subdivide = SPELL_DETAIL.geometry } = {}) {
    this.n = Math.max(2, points);
    this.width = width;
    this.taper = taper;
    this.pts = Array.from({ length: this.n }, () => new THREE.Vector3());
    this.count = 0;
    this.sub = Math.max(1, Math.round(subdivide));
    this.rn = (this.n - 1) * this.sub + 1; // drawn points
    this.rpts = Array.from({ length: this.rn }, () => new THREE.Vector3());
    const pos = new Float32Array(this.rn * 2 * 3);
    const uv = new Float32Array(this.rn * 2 * 2);
    const col = new Float32Array(this.rn * 2 * 3);
    const idx = [];
    for (let i = 0; i < this.rn - 1; i++) {
      const a = i * 2, b = a + 1, c2 = a + 2, d = a + 3;
      idx.push(a, b, c2, b, d, c2);
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setIndex(idx);
    this.material = new THREE.MeshBasicMaterial({
      color: hex, map, vertexColors: true, transparent: true, opacity, depthWrite: false,
      blending, side: THREE.DoubleSide, toneMapped: false,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.brightness = 1;
  }
  /** Replace the whole polyline (beams, lightning). */
  setPoints(list) {
    const n = Math.min(this.n, list.length);
    for (let i = 0; i < n; i++) this.pts[i].copy(list[i]);
    this.count = n;
  }
  /** Push a new head point (trails): newest first. */
  push(p) {
    for (let i = Math.min(this.count, this.n - 1); i > 0; i--) this.pts[i].copy(this.pts[i - 1]);
    this.pts[0].copy(p);
    this.count = Math.min(this.n, this.count + 1);
  }
  update(camera) {
    const pos = this.geometry.attributes.position.array;
    const col = this.geometry.attributes.color.array;
    const uv = this.geometry.attributes.uv.array;
    const n = this.count;
    this.mesh.visible = n >= 2 && this.brightness > 0.001;
    if (n < 2) return; // nothing to draw until a trail has two points
    // the camera in the ribbon's own space: effects play in a scaled local frame (createSpellSpace)
    const camPos = camera ? camera.getWorldPosition(_v3) : _v3.set(0, 10, 10);
    if (this.mesh.parent) { this.mesh.updateWorldMatrix(true, false); this.mesh.worldToLocal(camPos); }
    // the drawn points: the ribbon's own, and `sub - 1` more between each two on a Catmull-Rom curve through them
    const S = this.sub, last = n - 1, P = this.pts;
    for (let r = 0; r < this.rn; r++) {
      const sPos = Math.min(r / S, last), j = Math.min(Math.floor(sPos), last), f = sPos - j;
      const out = this.rpts[r];
      if (f < 1e-6 || S === 1 || j >= last) { out.copy(P[j]); continue; }
      const p0 = P[Math.max(0, j - 1)], p1 = P[j], p2 = P[j + 1], p3 = P[Math.min(last, j + 2)];
      const f2 = f * f, f3 = f2 * f;
      const a0 = -0.5 * f3 + f2 - 0.5 * f, a1 = 1.5 * f3 - 2.5 * f2 + 1, a2 = -1.5 * f3 + 2 * f2 + 0.5 * f, a3 = 0.5 * f3 - 0.5 * f2;
      out.set(p0.x * a0 + p1.x * a1 + p2.x * a2 + p3.x * a3, p0.y * a0 + p1.y * a1 + p2.y * a2 + p3.y * a3, p0.z * a0 + p1.z * a1 + p2.z * a2 + p3.z * a3);
    }
    const drawn = last * S + 1; // the drawn points that lie on the ribbon so far
    for (let i = 0; i < this.rn; i++) {
      const j = Math.min(i, drawn - 1);
      const p = this.rpts[j];
      const prev = this.rpts[Math.max(0, j - 1)], nextP = this.rpts[Math.min(drawn - 1, j + 1)];
      _v1.subVectors(nextP, prev);
      if (_v1.lengthSq() < 1e-8) _v1.set(1, 0, 0);
      _v2.subVectors(camPos, p);
      _v1.cross(_v2).normalize();
      const t = drawn > 1 ? j / (drawn - 1) : 0;
      const w = this.width * (this.taper ? (1 - t) ** 0.75 : 1);
      const k = i * 6;
      pos[k] = p.x + _v1.x * w; pos[k + 1] = p.y + _v1.y * w; pos[k + 2] = p.z + _v1.z * w;
      pos[k + 3] = p.x - _v1.x * w; pos[k + 4] = p.y - _v1.y * w; pos[k + 5] = p.z - _v1.z * w;
      const fade = i < drawn ? (this.taper ? 1 - t : 1) * this.brightness : 0;
      col[k] = col[k + 1] = col[k + 2] = fade;
      col[k + 3] = col[k + 4] = col[k + 5] = fade;
      const u = i / (this.rn - 1);
      uv[i * 4] = u; uv[i * 4 + 1] = 1; uv[i * 4 + 2] = u; uv[i * 4 + 3] = 0;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.attributes.uv.needsUpdate = true;
  }
  dispose() { this.mesh.parent?.remove(this.mesh); this.geometry.dispose(); this.material.dispose(); }
}

/** A jagged lightning polyline from a to b, with optional mid-path forks returned separately. */
export function lightningPath(a, b, { segments = 12, jitter = 0.9, rnd = Math.random } = {}) {
  const pts = [];
  const dir = _v1.subVectors(b, a);
  const len = dir.length();
  const up = Math.abs(dir.y / (len || 1)) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const side1 = new THREE.Vector3().crossVectors(dir, up).normalize();
  const side2 = new THREE.Vector3().crossVectors(dir, side1).normalize();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    if (i > 0 && i < segments) {
      const amp = jitter * Math.sin(Math.PI * t) * Math.min(1, len / 6);
      p.addScaledVector(side1, (rnd() - 0.5) * 2 * amp).addScaledVector(side2, (rnd() - 0.5) * 2 * amp);
    }
    pts.push(p);
  }
  return pts;
}

/**
 * Finer lightning: each of a bolt's segments split into `k`, the new points nudged off the line by a fraction of the
 * bolt's own jitter (the big jags stay where they were; fine crackle between them).
 */
export function refineLightning(pts, k = SPELL_DETAIL.lightning, jitter = 0.9, rnd = Math.random) {
  if (k <= 1 || pts.length < 2) return pts;
  const out = [pts[0]];
  const len = pts[0].distanceTo(pts[pts.length - 1]);
  const amp = jitter * 0.22 * Math.min(1, len / 6);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    for (let s = 1; s < k; s++) {
      const p = new THREE.Vector3().lerpVectors(a, b, s / k);
      p.x += (rnd() - 0.5) * 2 * amp; p.y += (rnd() - 0.5) * 2 * amp; p.z += (rnd() - 0.5) * 2 * amp;
      out.push(p);
    }
    out.push(b);
  }
  return out;
}
/** A flickering two-layer bolt (wide coloured glow + thin white core). */
export class LightningBolt {
  constructor(parent, { hex = 0xbfd0ff, width = 0.28, segments = 12 } = {}) {
    this.glow = new Ribbon({ points: segments * SPELL_DETAIL.lightning + 1, width, hex, taper: false, opacity: 0.85, subdivide: 1 });
    this.core = new Ribbon({ points: segments * SPELL_DETAIL.lightning + 1, width: width * 0.28, hex: 0xffffff, taper: false, subdivide: 1 });
    this.segments = segments;
    this.group = new THREE.Group();
    this.group.add(this.glow.mesh, this.core.mesh);
    parent.add(this.group);
    this.timer = 0;
    this.visible = true;
  }
  aim(a, b, jitter = 0.9) {
    const pts = refineLightning(lightningPath(a, b, { segments: this.segments, jitter }), SPELL_DETAIL.lightning, jitter);
    this.glow.setPoints(pts); this.core.setPoints(pts);
  }
  update(camera, brightness = 1) {
    this.glow.brightness = brightness; this.core.brightness = brightness;
    this.glow.update(camera); this.core.update(camera);
    this.group.visible = this.visible && brightness > 0.01;
  }
  dispose() { this.glow.dispose(); this.core.dispose(); this.group.parent?.remove(this.group); }
}

// ─── Shapes ──────────────────────────────────────────────────────────────
export function groundRing(hex, inner = 0.82, outer = 1, opacity = 0.9) {
  const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 216, 3), glowMaterial(hex, opacity));
  m.rotation.x = -Math.PI / 2;
  return m;
}
export function sigilDecal(hex, size, style = 'circle', opacity = 0.9) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), glowMaterial(hex, opacity, { map: sigilTexture(style) }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
export function glowSprite(hex, size, opacity = 1, texture = glowTexture()) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, color: hex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  s.scale.setScalar(size);
  return s;
}
/** An energy dome or sphere: an additive shell plus a faint lattice. */
export function energyDome(hex, { hemisphere = true, lattice = true, opacity = 0.35 } = {}) {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 96, 48, 0, Math.PI * 2, 0, hemisphere ? Math.PI / 2 : Math.PI);
  const shell = new THREE.Mesh(geo, glowMaterial(hex, opacity));
  g.add(shell);
  if (lattice) {
    const latticeGeo = new THREE.IcosahedronGeometry(1.01, 3);
    const wire = new THREE.Mesh(latticeGeo, glowMaterial(hex, opacity * 0.9, { wireframe: true }));
    if (hemisphere) wire.scale.y = 1;
    g.add(wire);
    g.userData.wire = wire;
  }
  g.userData.shell = shell;
  return g;
}
/** A vertical column of light (heals, runes, pillars). */
export function lightColumn(hex, radius, height, opacity = 0.8) {
  const geo = new THREE.CylinderGeometry(radius, radius * 1.15, height, 96, 3, true);
  geo.translate(0, height / 2, 0);
  return new THREE.Mesh(geo, glowMaterial(hex, opacity, { map: columnTexture() }));
}
/** A crescent slash: a curved, tapered ribbon of brush texture (ink core) with a glowing edge. */
export function crescentSlash(pal, { radius = 1.8, arc = Math.PI * 0.9, width = 0.5, ink = true } = {}) {
  const g = new THREE.Group();
  const makeArc = (r, w, mat) => {
    const segs = 40 * SPELL_DETAIL.geometry;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = -arc / 2 + arc * t;
      const taper = Math.sin(Math.PI * t) ** 0.8;
      const r0 = r - (w * taper) / 2, r1 = r + (w * taper) / 2;
      pos.push(Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * r1, Math.sin(a) * r1, 0);
      uv.push(t, 0, t, 1);
      if (i < segs) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return new THREE.Mesh(geo, mat);
  };
  g.add(makeArc(radius, width * 1.5, glowMaterial(pal.mid, 0.9, { map: brushTexture() })));
  if (ink) g.add(makeArc(radius, width * 0.7, inkMaterial(pal.dark, 0.95, { map: brushTexture() })));
  g.add(makeArc(radius + width * 0.45, width * 0.18, glowMaterial(pal.core, 0.95)));
  return g;
}
/** A straight brush-stroked bar (X slashes, judgment cuts): glow layer, ink spine, white-hot core. */
export function brushBar(pal, length, width, { ink = true, core = true } = {}) {
  const g = new THREE.Group();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(length, width * 1.5, 12 * SPELL_DETAIL.geometry, 3), glowMaterial(pal.mid, 0.95, { map: brushTexture() }));
  g.add(glow);
  if (ink) {
    const spine = new THREE.Mesh(new THREE.PlaneGeometry(length * 0.94, width * 0.62, 12 * SPELL_DETAIL.geometry, 3), inkMaterial(pal.dark, 0.95, { map: brushTexture() }));
    spine.position.z = 0.01; g.add(spine);
  }
  if (core) {
    const hot = new THREE.Mesh(new THREE.PlaneGeometry(length * 1.02, width * 0.16, 12 * SPELL_DETAIL.geometry, 1), glowMaterial(pal.core, 1, { map: brushTexture() }));
    hot.position.z = 0.02; g.add(hot);
  }
  return g;
}

// ─── Creatures and weapons (procedural, low poly, spirit-lit) ────────────
// A "spirit" mesh: dark faceted body plus a slightly larger additive back-face shell that reads as a rim glow.
export function spiritMesh(geometry, pal, { inner = 0.7, rim = 0.85, rimScale = 1.08 } = {}) {
  const g = new THREE.Group();
  // a lifted body colour so spirit beasts read against a dark arena; the back-face shell gives the glowing rim
  const body = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.dark).lerp(new THREE.Color(pal.mid), 0.35), transparent: true, opacity: inner }));
  const shell = new THREE.Mesh(geometry, glowMaterial(pal.mid, rim, { side: THREE.BackSide }));
  shell.scale.setScalar(rimScale);
  g.add(body, shell);
  g.userData.materials = [body.material, shell.material];
  return g;
}
export function setGroupOpacity(group, factor) {
  group.traverse((n) => {
    if (!n.material) return;
    for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
      if (m.userData.baseOpacity === undefined) m.userData.baseOpacity = m.opacity;
      m.opacity = m.userData.baseOpacity * factor;
      m.transparent = true;
    }
  });
}
export function buildDagger(pal, scale = 1) {
  const g = new THREE.Group();
  const bladeGeo = new THREE.ConeGeometry(0.14, 1.65, 4, 3); bladeGeo.scale(1, 1, 0.32);
  const blade = new THREE.Mesh(bladeGeo, bodyMaterial(0x070b14, pal.edge, 0.65));
  blade.position.y = 0.9;
  const edgeGeo = new THREE.ConeGeometry(0.17, 1.72, 4, 3); edgeGeo.scale(1, 1, 0.14);
  const edge = new THREE.Mesh(edgeGeo, glowMaterial(pal.mid, 0.85));
  edge.position.y = 0.9;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.14), bodyMaterial(0x1e293b, 0x000000, 0));
  guard.position.y = 0.06;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 6, 3), bodyMaterial(0x0f172a, 0x000000, 0));
  grip.position.y = -0.18;
  g.add(blade, edge, guard, grip);
  g.scale.setScalar(scale);
  return g;
}
/** The Magical Swords blade, pointing along +Z. */
export function buildSword(pal, scale = 1) {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 2.6, 4, 3), bodyMaterial(0xe2e8f0, 0x334155, 0.35, { metalness: 0.9, roughness: 0.15 }));
  blade.rotation.x = Math.PI / 2; blade.position.z = 1.45;
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 2.0), glowMaterial(pal.mid, 1));
  fuller.position.z = 1.1;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.18), bodyMaterial(0xfbbf24, 0x5a3a00, 0.4, { metalness: 0.85 }));
  guard.position.z = 0.12;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.65, 6, 3), bodyMaterial(0x1e293b, 0x000000, 0));
  grip.rotation.x = Math.PI / 2; grip.position.z = -0.25;
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), glowMaterial(pal.mid, 1));
  pommel.position.z = -0.62;
  g.add(blade, fuller, guard, grip, pommel);
  g.scale.setScalar(scale);
  return g;
}
export function buildArrow(pal, scale = 1) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 5, 3), glowMaterial(pal.core, 1));
  shaft.rotation.x = Math.PI / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 4, 3), glowMaterial(pal.mid, 1));
  tip.rotation.x = Math.PI / 2; tip.position.z = 1.1;
  g.add(shaft, tip);
  g.scale.setScalar(scale);
  return g;
}
/** A four-legged spirit beast (wolf or fox), facing +Z. Returns the rig parts for simple animation. */
export function buildBeast(pal, { kind = 'wolf', scale = 1 } = {}) {
  const root = new THREE.Group();
  const s = kind === 'fox' ? 0.7 : 1;
  const torso = spiritMesh(new THREE.OctahedronGeometry(0.6, 1), pal);
  torso.scale.set(0.75 * s, 0.7 * s, 1.5 * s);
  torso.position.y = 1.05 * s;
  const chest = spiritMesh(new THREE.OctahedronGeometry(0.55, 1), pal);
  chest.scale.set(0.95 * s, 1.0 * s, 1.0 * s); chest.position.set(0, 1.18 * s, 0.62 * s);
  const head = new THREE.Group(); head.position.set(0, 1.55 * s, 1.15 * s);
  const cranium = spiritMesh(new THREE.OctahedronGeometry(0.34, 1), pal);
  cranium.scale.set(0.95, 0.85, 1.15);
  const snout = spiritMesh(new THREE.ConeGeometry(0.2, 0.7, 5, 3), pal);
  snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.04, 0.48);
  const earGeo = new THREE.ConeGeometry(0.11, kind === 'fox' ? 0.52 : 0.42, 4, 3);
  const earL = spiritMesh(earGeo, pal); earL.position.set(-0.19, 0.36, -0.02); earL.rotation.z = 0.25;
  const earR = spiritMesh(earGeo, pal); earR.position.set(0.19, 0.36, -0.02); earR.rotation.z = -0.25;
  const eyeMat = glowMaterial(pal.core, 1);
  const eyeL = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 1), eyeMat); eyeL.position.set(-0.15, 0.08, 0.26);
  const eyeR = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 1), eyeMat); eyeR.position.set(0.15, 0.08, 0.26);
  head.add(cranium, snout, earL, earR, eyeL, eyeR);
  head.scale.setScalar(s);
  const legs = [];
  for (const [x, z, ph] of [[-0.34, 0.6, 0], [0.34, 0.6, Math.PI], [-0.3, -0.55, Math.PI], [0.3, -0.55, 0]]) {
    const hip = new THREE.Group(); hip.position.set(x * s, 0.95 * s, z * s);
    const leg = spiritMesh(new THREE.CylinderGeometry(0.1, 0.06, 0.95, 5, 3), pal);
    leg.position.y = -0.47; hip.add(leg); hip.scale.setScalar(s);
    legs.push({ hip, phase: ph });
    root.add(hip);
  }
  const tail = spiritMesh(new THREE.ConeGeometry(kind === 'fox' ? 0.3 : 0.18, kind === 'fox' ? 1.2 : 0.9, 5, 3), pal);
  tail.rotation.x = -Math.PI / 2 - 0.5; tail.position.set(0, 1.25 * s, -1.15 * s);
  // mane shards
  const mane = [];
  for (let i = 0; i < (kind === 'fox' ? 6 : 10); i++) {
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 3, 3), glowMaterial(pal.mid, 0.75));
    const a = (i / 10) * Math.PI - Math.PI / 2;
    shard.position.set(Math.sin(a) * 0.35 * s, (1.45 + Math.cos(a) * 0.2) * s, (0.75 - i * 0.05) * s);
    shard.rotation.x = -0.9;
    mane.push(shard); root.add(shard);
  }
  root.add(torso, chest, head, tail);
  root.scale.setScalar(scale);
  return { root, head, legs, tail, mane };
}
export function animateBeast(rig, t, speed = 0) {
  const stride = Math.min(1, speed / 6);
  for (const leg of rig.legs) leg.hip.rotation.x = Math.sin(t * 9 + leg.phase) * 0.55 * stride;
  rig.tail.rotation.y = Math.sin(t * 4) * 0.35;
  rig.head.rotation.y = Math.sin(t * 1.3) * 0.15;
  rig.mane.forEach((m, i) => { m.position.y += Math.sin(t * 8 + i) * 0.0025; });
}
/** A low-poly caster-sized humanoid silhouette (afterimages, mirror copies, golems use their own). */
export function buildSilhouette(pal, { opacity = 0.6, crouched = false } = {}) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: pal.dark, transparent: true, opacity: opacity * 0.9, depthWrite: false });
  const rim = glowMaterial(pal.mid, opacity * 0.7, { side: THREE.BackSide });
  const parts = [
    [new THREE.ConeGeometry(0.85, crouched ? 1.15 : 1.65, 6 * SPELL_DETAIL.geometry, 3), 0, crouched ? 0.58 : 0.82, 0, crouched ? 0 : 0],
    [new THREE.CylinderGeometry(0.44, 0.62, 1.1, 6 * SPELL_DETAIL.geometry, 3), 0, crouched ? 1.32 : 1.9, crouched ? -0.25 : 0, crouched ? 0.45 : 0],
    [new THREE.IcosahedronGeometry(0.35, 2), 0, crouched ? 2.02 : 2.75, crouched ? -0.52 : 0, 0],
  ];
  for (const [geo, x, y, z, rx] of parts) {
    const a = new THREE.Mesh(geo, mat); a.position.set(x, y, z); a.rotation.x = rx;
    const b = new THREE.Mesh(geo, rim); b.position.copy(a.position); b.rotation.x = rx; b.scale.setScalar(1.07);
    g.add(a, b);
  }
  return g;
}
