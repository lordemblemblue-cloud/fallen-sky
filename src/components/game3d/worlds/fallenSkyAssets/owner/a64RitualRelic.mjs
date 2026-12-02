// A64 Ritual Relic & Environmental Clue Props — the owner's module, ported from
// a64_ritual_relic_and_environmental_clue_props.html (sections 1, 2, 4-10, 12
// and the checks of 14). The build code is copied as written. Changes, all
// needed to run it in the game:
//   - state and materials are per instance (the page had one global `state`
//     and shared materials), so one module makes many relics;
//   - textures: the inscription mask is drawn by the owner's canvas code on a
//     real canvas in the browser and read back, then the owner's per-pixel
//     stone / moss / groove / glow code fills DataTextures (rows bottom-up like
//     the flipped canvas), cached per look. Without a canvas (Node tests) the
//     mask is blank unless a canvas is passed in;
//   - collision: the page's tight box hull (the measured bounds, centred over
//     the base) is the solid. The navmesh ring, interaction gizmo (sphere,
//     floor ring, approach arrow), pedestal proxy, CAD grid and human
//     reference are inspection-only; the interaction socket and the source
//     quest anchor become sockets. The page's rune glow point light is scene
//     lighting and is left out;
//   - kept as written, noted for the owner: the trim colour reads
//     `material.trimStyle`, but the style is in `params`, so bronze and root
//     trims are tinted like chiselled stone.

const lerp = (x, y, t) => (1 - t) * x + t * y; // THREE.MathUtils.lerp
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (x, min, max) => { // THREE.MathUtils.smoothstep
  if (x <= min) return 0;
  if (x >= max) return 1;
  x = (x - min) / (max - min);
  return x * x * (3 - 2 * x);
};
const degToRad = (degrees) => degrees * (Math.PI / 180);

// =========================================================================
// 1. DETERMINISTIC PRNG & PROCEDURAL FRACTAL NOISE
// =========================================================================
function createRng(seed) {
  let s = seed >>> 0;
  return function () {
    s |= 0;
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function hash2D(ix, iz, seed) {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 0.023) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function fbm2D(x, y, seed, octaves = 3) {
  let val = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, y * freq, seed + i * 79) * amp;
    freq *= 2.05;
    amp *= 0.5;
  }
  return val;
}

// =========================================================================
// 2. SOURCE-LOCKED STORY ANCHORS, CONTRACT STATE & VARIANTS
// =========================================================================
export const A64_SOURCE_QUEST_ANCHOR = Object.freeze({
  anchorId: 'ANCHOR_A64_CLUE_SOCKET_LOCKED',
  flagPolicy: 'NO_INVENTED_REWARD_OR_FLAG',
  inventedRewardId: null,
  inventedQuestFlag: null,
  minSocketRadius: 0.40,
  maxSocketRadius: 2.50,
  maxPedestalBaseSpan: 1.35,
});

const DEFAULT_STATE = {
  moduleId: 'A64',
  assetId: 'A64_RITUAL_RELIC_CLUE_01',
  seed: 64209,
  lod: 0,
  anchorGuard: true,
  params: {
    shape: 'tablet',            // 'tablet' | 'runestone' | 'sigil_disc' | 'carved_root' | 'sword_socket'
    width: 0.54,                // 0.20 - 1.20 m
    height: 0.78,               // 0.20 - 1.30 m
    depth: 0.18,                // 0.08 - 0.60 m
    trimStyle: 'chiseled',      // 'chiseled' | 'bronze' | 'root' | 'none'
    trimRelief: 0.02,           // 0.00 - 0.05 m
    socketRadius: 1.10,         // 0.40 - 2.50 m
    socketOffsetY: 0.42,        // 0.00 - 1.00 m
    variation: 0.38,            // 0.00 - 1.00
  },
  material: {
    visibilityState: 'visible', // 'visible' | 'obscured' | 'dormant' | 'highlighted'
    inscriptionPreset: 'wayfinder', // 'wayfinder' | 'binding' | 'warning' | 'lineage' | 'blank'
    glyphSeed: 108,
    swatch: 'slate_ink',        // 'slate_ink' | 'bronze_ochre' | 'limestone_cobalt' | 'heartwood_ember'
    engravingDepth: 0.85,       // 0.00 - 1.00
    weathering: 0.42,           // 0.00 - 1.00
  },
  layers: { pigment: true, geometry: true, scatter: true, effects: true, collision: true },
};

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const A64_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULT_STATE)));

export const A64_PRESET_VARIANTS = deepFreeze({
  carved_tablet: JSON.parse(JSON.stringify(DEFAULT_STATE)),
  interactable_runestone: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A64_RUNESTONE_CLUE_02',
    seed: 71903,
    params: { shape: 'runestone', width: 0.48, height: 0.92, depth: 0.34, trimStyle: 'root', trimRelief: 0.025, socketRadius: 1.25, socketOffsetY: 0.48, variation: 0.65 },
    material: { visibilityState: 'obscured', inscriptionPreset: 'lineage', glyphSeed: 314, swatch: 'limestone_cobalt', engravingDepth: 0.78, weathering: 0.68 },
  },
  ritual_sigil_disc: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A64_SIGIL_DISC_03',
    seed: 82541,
    params: { shape: 'sigil_disc', width: 0.64, height: 0.64, depth: 0.14, trimStyle: 'bronze', trimRelief: 0.03, socketRadius: 1.00, socketOffsetY: 0.34, variation: 0.22 },
    material: { visibilityState: 'highlighted', inscriptionPreset: 'binding', glyphSeed: 512, swatch: 'bronze_ochre', engravingDepth: 0.92, weathering: 0.30 },
  },
  carved_ancestral_root: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A64_ANCESTRAL_ROOT_04',
    seed: 93817,
    params: { shape: 'carved_root', width: 0.72, height: 0.86, depth: 0.42, trimStyle: 'root', trimRelief: 0.02, socketRadius: 1.20, socketOffsetY: 0.44, variation: 0.75 },
    material: { visibilityState: 'visible', inscriptionPreset: 'warning', glyphSeed: 777, swatch: 'heartwood_ember', engravingDepth: 0.88, weathering: 0.52 },
  },
  buried_sword_socket: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A64_SWORD_SOCKET_05',
    seed: 55109,
    params: { shape: 'sword_socket', width: 0.76, height: 0.96, depth: 0.48, trimStyle: 'bronze', trimRelief: 0.025, socketRadius: 1.35, socketOffsetY: 0.50, variation: 0.48 },
    material: { visibilityState: 'highlighted', inscriptionPreset: 'lineage', glyphSeed: 909, swatch: 'slate_ink', engravingDepth: 0.90, weathering: 0.45 },
  },
});

export const A64_SUMI_PALETTES = deepFreeze({
  slate_ink: { base: '#343d4b', dark: '#0f131a', trim: '#64748b', rune: '#7dd3fc', moss: '#2d4a3e' },
  bronze_ochre: { base: '#4a3d2f', dark: '#17120c', trim: '#b48a4e', rune: '#f3e5ab', moss: '#354b3a' },
  limestone_cobalt: { base: '#6e7680', dark: '#1e242d', trim: '#94a3b8', rune: '#38bdf8', moss: '#365341' },
  heartwood_ember: { base: '#3a2822', dark: '#120b09', trim: '#78513c', rune: '#fb7185', moss: '#2b3e34' },
});

const PARAM_BOUNDS = {
  width: [0.2, 1.2], height: [0.2, 1.3], depth: [0.08, 0.6], trimRelief: [0, 0.05], socketRadius: [0.4, 2.5], socketOffsetY: [0, 1], variation: [0, 1],
};
const MATERIAL_BOUNDS = { engravingDepth: [0, 1], weathering: [0, 1] };
const ENUMS = {
  shape: ['tablet', 'runestone', 'sigil_disc', 'carved_root', 'sword_socket'],
  trimStyle: ['chiseled', 'bronze', 'root', 'none'],
  visibilityState: ['visible', 'obscured', 'dormant', 'highlighted'],
  inscriptionPreset: ['wayfinder', 'binding', 'warning', 'lineage', 'blank'],
};

/** Full A64 state: default, then preset (`preset`), then explicit values, clamped like the page's sliders. */
export function resolveA64State(input = {}) {
  const preset = A64_PRESET_VARIANTS[input.preset] || A64_PRESET_VARIANTS.carved_tablet;
  const state = JSON.parse(JSON.stringify(preset));
  state.preset = A64_PRESET_VARIANTS[input.preset] ? input.preset : 'carved_tablet';
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if ([0, 1, 2].includes(Number(input.lod))) state.lod = Number(input.lod);
  Object.assign(state.params, input.params || {});
  Object.assign(state.material, input.material || {});
  Object.assign(state.layers, input.layers || {});
  for (const [key, [lo, hi]] of Object.entries(PARAM_BOUNDS)) {
    const n = Number(state.params[key]);
    state.params[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.params[key];
  }
  for (const [key, [lo, hi]] of Object.entries(MATERIAL_BOUNDS)) {
    const n = Number(state.material[key]);
    state.material[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.material[key];
  }
  for (const key of ['shape', 'trimStyle']) if (!ENUMS[key].includes(state.params[key])) state.params[key] = preset.params[key];
  for (const key of ['visibilityState', 'inscriptionPreset']) if (!ENUMS[key].includes(state.material[key])) state.material[key] = preset.material[key];
  if (!A64_SUMI_PALETTES[state.material.swatch]) state.material.swatch = preset.material.swatch;
  state.material.glyphSeed = Number.isFinite(Number(state.material.glyphSeed)) ? Number(state.material.glyphSeed) : preset.material.glyphSeed;
  return state;
}

// =========================================================================
// 4. INSCRIPTION MASK (canvas drawing) & WEATHERED STONE PBR TEXTURES
// =========================================================================
/** Draws crisp, readable geometric arcane / sumi-e runes onto a 2D canvas context. */
export function drawReadableInscriptionMask(ctx, size, preset, glyphSeed, depth) {
  ctx.clearRect(0, 0, size, size);
  if (preset === 'blank' || depth <= 0.02) return;

  const rng = createRng(glyphSeed * 97 + 13);
  const cx = size * 0.5;
  const cy = size * 0.5;

  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${clamp(depth, 0.1, 1.0)})`;
  ctx.fillStyle = `rgba(255, 255, 255, ${clamp(depth * 0.85, 0.1, 1.0)})`;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer Sacred Frame Border
  ctx.lineWidth = 6;
  ctx.strokeRect(size * 0.16, size * 0.14, size * 0.68, size * 0.72);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(size * 0.19, size * 0.17, size * 0.62, size * 0.66);

  if (preset === 'wayfinder') {
    // Compass Star + Central Axis Spine + Directional Runes
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.21);
    ctx.lineTo(cx, size * 0.79);
    ctx.moveTo(size * 0.26, cy);
    ctx.lineTo(size * 0.74, cy);
    ctx.stroke();
    // Cardinal Arrowheads
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.19);
    ctx.lineTo(cx - 18, size * 0.26);
    ctx.lineTo(cx + 18, size * 0.26);
    ctx.closePath();
    ctx.fill();
  } else if (preset === 'binding') {
    // Concentric Ward Rings + Octagonal Knot
    for (let r = 0; r < 3; r++) {
      ctx.lineWidth = 6 - r * 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, size * (0.24 - r * 0.055), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const rad = size * 0.22;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  } else if (preset === 'warning') {
    // Inverted Caution Triangle + Eye / Fracture Sigil
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.74);
    ctx.lineTo(size * 0.25, size * 0.27);
    ctx.lineTo(size * 0.75, size * 0.27);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy - 10, 44, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - 10, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'lineage') {
    // Vertical Ancestral Tree / Sword-Hilt Crest
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.22);
    ctx.lineTo(cx, size * 0.78);
    ctx.moveTo(cx - 56, size * 0.38);
    ctx.lineTo(cx + 56, size * 0.38);
    ctx.stroke();
    for (let b = 0; b < 3; b++) {
      const by = size * (0.46 + b * 0.10);
      ctx.beginPath();
      ctx.moveTo(cx, by);
      ctx.lineTo(cx - 42 + b * 6, by - 24);
      ctx.moveTo(cx, by);
      ctx.lineTo(cx + 42 - b * 6, by - 24);
      ctx.stroke();
    }
  }

  // Procedural Elder-Futhark / Sumi-e Glyph Columns flanking center
  const rows = 4;
  ctx.lineWidth = 4.5;
  for (const side of [-1, 1]) {
    const gx = cx + side * (size * 0.23);
    for (let r = 0; r < rows; r++) {
      const gy = size * (0.28 + r * 0.14);
      const h = 24;
      ctx.beginPath();
      ctx.moveTo(gx, gy - h * 0.5);
      ctx.lineTo(gx, gy + h * 0.5);
      if (rng() > 0.3) {
        ctx.moveTo(gx, gy - 4);
        ctx.lineTo(gx + (rng() > 0.5 ? 12 : -12), gy - 14);
      }
      if (rng() > 0.35) {
        ctx.moveTo(gx, gy + 4);
        ctx.lineTo(gx + (rng() > 0.5 ? 12 : -12), gy + 14);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** A drawing recorder with the 2D-context calls the mask uses; getImageData gives `pixels` (blank by default). */
export function createRecordingCanvas(pixels = null) {
  const calls = [];
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'getImageData') return (x, y, w, h) => ({ data: pixels || new Uint8ClampedArray(w * h * 4) });
      return (...args) => { calls.push([String(key), ...args.map((a) => (Array.isArray(a) ? [...a] : a))]); };
    },
    set(target, key, value) { calls.push(['=' + String(key), value]); target[key] = value; return true; },
  });
  return { width: 512, height: 512, calls, getContext: () => ctx, isRecording: true };
}

function defaultMaskCanvas(size) {
  const doc = globalThis.document;
  if (doc?.createElement) {
    const canvas = doc.createElement('canvas');
    canvas.width = canvas.height = size;
    if (canvas.getContext?.('2d', { willReadFrequently: true })) return canvas;
  }
  return createRecordingCanvas();
}

const texSize = 512;
const textureCache = new Map();

function pbrTextures(THREE, state, maskCanvas) {
  const { swatch, visibilityState: vis, inscriptionPreset: preset, engravingDepth: depth, weathering: wear, glyphSeed } = state.material;
  const key = [swatch, state.seed, vis, preset, glyphSeed, depth, wear].join('|');
  if (!maskCanvas && textureCache.has(key)) return textureCache.get(key);
  const canvas = maskCanvas || defaultMaskCanvas(texSize);
  const pal = A64_SUMI_PALETTES[swatch];

  const mCtx = canvas.getContext('2d', { willReadFrequently: true });
  drawReadableInscriptionMask(mCtx, texSize, preset, glyphSeed, depth);
  const maskData = mCtx.getImageData(0, 0, texSize, texSize).data;

  const aData = new Uint8Array(texSize * texSize * 4);
  const rData = new Uint8Array(texSize * texSize * 4);
  const bData = new Uint8Array(texSize * texSize * 4);
  const eData = new Uint8Array(texSize * texSize * 4);

  const cBase = new THREE.Color(pal.base);
  const cDark = new THREE.Color(pal.dark);
  const cRune = new THREE.Color(pal.rune);
  const cMoss = new THREE.Color(pal.moss);
  const tmp = new THREE.Color();

  const mossFactor = vis === 'obscured' ? 0.85 : (wear * 0.35);
  const runeGlowScale = vis === 'highlighted' ? 1.0 : (vis === 'visible' ? 0.22 : (vis === 'obscured' ? 0.12 : 0.0));

  for (let y = 0; y < texSize; y++) {
    const ny = y / texSize;
    for (let x = 0; x < texSize; x++) {
      const nx = x / texSize;
      const idx = (y * texSize + x) * 4; // canvas order (mask read back)
      const out = ((texSize - 1 - y) * texSize + x) * 4; // texture order: canvas rows shown flipped

      const grain = fbm2D(nx * 8.0, ny * 8.0, state.seed + 31, 3);
      const pit = valueNoise2D(nx * 24.0, ny * 24.0, state.seed + 73);
      const mossNoise = fbm2D(nx * 5.5 + 1.4, ny * 5.5, state.seed + 91, 3);

      // Engraved inscription mask eroded slightly by weathering
      const rawMask = maskData[idx + 3] / 255.0;
      const erodedMask = Math.max(0, rawMask * (1.0 - wear * 0.45 * (1.0 - pit)));

      tmp.copy(cDark).lerp(cBase, 0.38 + grain * 0.48 - wear * 0.12);

      // Moss / lichen patina in crevices or when partially obscured
      const mossMask = smoothstep(mossNoise + (1.0 - ny) * 0.15, 0.58 - mossFactor * 0.35, 0.85);
      if (mossMask > 0.01 && mossFactor > 0.02) tmp.lerp(cMoss, mossMask * Math.min(0.92, mossFactor));

      // Carve inscription groove into Albedo
      if (erodedMask > 0.02) {
        tmp.lerp(cDark, erodedMask * 0.72);
        if (runeGlowScale > 0.05) tmp.lerp(cRune, erodedMask * runeGlowScale * 0.85);
      }

      aData[out] = Math.round(tmp.r * 255);
      aData[out + 1] = Math.round(tmp.g * 255);
      aData[out + 2] = Math.round(tmp.b * 255);
      aData[out + 3] = 255;

      let rough = 0.55 + wear * 0.32 + (grain - 0.5) * 0.18 + mossMask * 0.25;
      if (erodedMask > 0.05) rough -= 0.22;
      const rByte = Math.round(clamp(rough, 0.18, 1.0) * 255);
      rData[out] = rData[out + 1] = rData[out + 2] = rByte;
      rData[out + 3] = 255;

      const bumpVal = clamp(0.55 + (grain - 0.5) * 0.35 - erodedMask * 0.50, 0.0, 1.0);
      const bByte = Math.round(bumpVal * 255);
      bData[out] = bData[out + 1] = bData[out + 2] = bByte;
      bData[out + 3] = 255;

      // Localized emissive (strictly bound to the carved inscription & visibility state)
      const emsStrength = erodedMask * runeGlowScale;
      eData[out] = Math.round(cRune.r * emsStrength * 255);
      eData[out + 1] = Math.round(cRune.g * emsStrength * 255);
      eData[out + 2] = Math.round(cRune.b * emsStrength * 255);
      eData[out + 3] = 255;
    }
  }
  const make = (data, srgb) => {
    const texture = new THREE.DataTexture(data, texSize, texSize, THREE.RGBAFormat);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    if (srgb && THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  };
  const textures = { tAlb: make(aData, true), tRgh: make(rData, false), tBmp: make(bData, false), tEms: make(eData, true), maskCanvas: canvas };
  if (!maskCanvas) textureCache.set(key, textures);
  return textures;
}

// =========================================================================
// 6. PROCEDURAL GEOMETRY BUILDERS (5 SHAPES + TRIM + LOD)
// =========================================================================
function applyPlanarInscriptionUVs(THREE, geo, width, height) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = clamp((pos.getX(i) / Math.max(0.01, width)) + 0.5, 0.02, 0.98);
    uv[i * 2 + 1] = clamp(pos.getY(i) / Math.max(0.01, height), 0.02, 0.98);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function perturbLowPolyVertices(THREE, geo, seed, amount, protectTopSwordSlot = false) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3).fill(1.0);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    if (!(protectTopSwordSlot && y > 0.35 && Math.abs(x) < 0.12 && Math.abs(z) < 0.12)) {
      const n1 = fbm2D(x * 4.5 + y * 3.2, z * 4.5 - y * 2.1, seed, 2) - 0.5;
      const n2 = hash2D(Math.round(x * 20), Math.round(y * 20), seed + 17) - 0.5;
      const disp = (n1 * 0.7 + n2 * 0.3) * amount * 0.065;
      x += disp;
      z += disp * 0.85;
      if (y > 0.04) y += disp * 0.55;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
}

function buildRelic(THREE, state, layer, bodyMaterial, trimMaterial) {
  const { shape, width, height, depth, trimStyle, trimRelief, variation } = state.params;
  const lod = state.lod;
  const seed = state.seed;

  if (shape === 'tablet') {
    // 1. Carved Tablet (Beveled Ritual Stele with Arch/Notched Crown)
    const hw = width * 0.5;
    const bevel = lod === 2 ? 0 : Math.min(0.025, depth * 0.18);
    const s = new THREE.Shape();
    s.moveTo(-hw, 0);
    s.lineTo(hw, 0);
    s.lineTo(hw, height * 0.78);
    s.lineTo(hw * 0.65, height);
    s.lineTo(-hw * 0.65, height);
    s.lineTo(-hw, height * 0.78);
    s.closePath();
    const ext = new THREE.ExtrudeGeometry(s, {
      depth: Math.max(0.04, depth - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelSegments: lod === 0 ? 2 : 1,
      steps: lod === 0 ? 3 : 1,
      bevelSize: bevel,
      bevelThickness: bevel,
    });
    ext.translate(0, 0, -(depth - bevel * 2) * 0.5);
    perturbLowPolyVertices(THREE, ext, seed, variation);
    applyPlanarInscriptionUVs(THREE, ext, width, height);
    const mesh = new THREE.Mesh(ext, bodyMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'CarvedTabletBody';
    layer.add(mesh);
    // Dedicated front inscription plaque for crisp readable runes
    const plaqueGeo = new THREE.PlaneGeometry(width * 0.76, height * 0.74, lod === 0 ? 4 : 1, lod === 0 ? 4 : 1);
    const pCol = new Float32Array(plaqueGeo.attributes.position.count * 3).fill(1.0);
    plaqueGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    const plaque = new THREE.Mesh(plaqueGeo, bodyMaterial);
    plaque.position.set(0, height * 0.44, depth * 0.5 + 0.008);
    plaque.name = 'TabletInscriptionFace';
    layer.add(plaque);
  } else if (shape === 'runestone') {
    // 2. Interactable Runestone (Faceted Standing Monolith)
    const segs = lod === 2 ? 5 : (lod === 1 ? 6 : 8);
    const cyl = new THREE.CylinderGeometry(width * 0.34, width * 0.52, height, segs, lod === 0 ? 4 : 2);
    cyl.translate(0, height * 0.5, 0);
    cyl.scale(1.0, 1.0, depth / Math.max(0.1, width));
    perturbLowPolyVertices(THREE, cyl, seed + 13, variation * 1.25);
    applyPlanarInscriptionUVs(THREE, cyl, width, height);
    const mesh = new THREE.Mesh(cyl, bodyMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'InteractableRunestoneBody';
    layer.add(mesh);
  } else if (shape === 'sigil_disc') {
    // 3. Ritual Sigil Disc (Mounted Astrolabe / Ward Medallion on Low Plinth)
    const plinthH = Math.min(0.14, height * 0.22);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(width * 0.75, plinthH, depth * 1.35), trimMaterial);
    plinth.name = 'SigilDiscPlinth';
    plinth.position.set(0, plinthH * 0.5, 0);
    plinth.castShadow = true;
    layer.add(plinth);

    const rad = Math.min(width, height - plinthH * 0.5) * 0.5;
    const radialSegs = lod === 2 ? 12 : (lod === 1 ? 18 : 28);
    const discGeo = new THREE.CylinderGeometry(rad, rad, depth, radialSegs, 1);
    discGeo.rotateX(Math.PI / 2);
    discGeo.translate(0, plinthH * 0.6 + rad, 0);
    perturbLowPolyVertices(THREE, discGeo, seed + 29, variation * 0.65);
    // Planar UVs centered on disc face
    const pos = discGeo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = clamp((pos.getX(i) / (rad * 2)) + 0.5, 0.02, 0.98);
      uv[i * 2 + 1] = clamp(((pos.getY(i) - plinthH * 0.6) / (rad * 2)), 0.02, 0.98);
    }
    discGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const discMesh = new THREE.Mesh(discGeo, bodyMaterial);
    discMesh.castShadow = true;
    discMesh.receiveShadow = true;
    discMesh.name = 'RitualSigilDiscBody';
    layer.add(discMesh);
  } else if (shape === 'carved_root') {
    // 4. Carved Ancestral Root (Twisted Gnarled Trunk + Carved Rune Recess)
    const segs = lod === 2 ? 6 : (lod === 1 ? 8 : 12);
    const rootGeo = new THREE.CylinderGeometry(width * 0.28, width * 0.48, height, segs, lod === 0 ? 6 : 3);
    rootGeo.translate(0, height * 0.5, 0);
    rootGeo.scale(1.0, 1.0, depth / Math.max(0.1, width));
    const pos = rootGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = y / Math.max(0.01, height);
      const twist = Math.sin(t * Math.PI * 1.4 + (seed % 7)) * (0.25 + variation * 0.35);
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setX(i, x * Math.cos(twist) - z * Math.sin(twist) + Math.sin(t * Math.PI) * 0.06);
      pos.setZ(i, x * Math.sin(twist) + z * Math.cos(twist));
    }
    perturbLowPolyVertices(THREE, rootGeo, seed + 47, variation * 1.1);
    applyPlanarInscriptionUVs(THREE, rootGeo, width, height);
    const rootMesh = new THREE.Mesh(rootGeo, bodyMaterial);
    rootMesh.castShadow = true;
    rootMesh.receiveShadow = true;
    rootMesh.name = 'CarvedAncestralRootBody';
    layer.add(rootMesh);
    // Flat carved bark-recess plaque on front face for readable inscription
    const barkPlaque = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, height * 0.56, 0.03), bodyMaterial);
    const bpCol = new Float32Array(barkPlaque.geometry.attributes.position.count * 3).fill(1.0);
    barkPlaque.geometry.setAttribute('color', new THREE.BufferAttribute(bpCol, 3));
    barkPlaque.position.set(0, height * 0.48, depth * 0.42);
    barkPlaque.name = 'RootCarvedRecessPlaque';
    layer.add(barkPlaque);
  } else if (shape === 'sword_socket') {
    // 5. Buried Sword Socket (Split Ritual Cairn + Angled Hilt-Slot & Embedded Sword Hilt Anchor)
    const cairnH = height * 0.58;
    const cairnGeo = new THREE.DodecahedronGeometry(0.5, lod === 0 ? 1 : 0);
    cairnGeo.scale(width, cairnH, depth);
    cairnGeo.translate(0, cairnH * 0.45, 0);
    perturbLowPolyVertices(THREE, cairnGeo, seed + 61, variation * 0.85, true);
    applyPlanarInscriptionUVs(THREE, cairnGeo, width, cairnH);
    const cairnMesh = new THREE.Mesh(cairnGeo, bodyMaterial);
    cairnMesh.castShadow = true;
    cairnMesh.receiveShadow = true;
    cairnMesh.name = 'SwordSocketCairnBase';
    layer.add(cairnMesh);

    const slotCollar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.12), trimMaterial);
    slotCollar.name = 'SwordSocketSlotCollar';
    slotCollar.position.set(0, cairnH * 0.88, 0);
    layer.add(slotCollar);

    const hiltGroup = new THREE.Group();
    hiltGroup.name = 'BuriedSwordHiltAnchor';
    hiltGroup.position.set(0, cairnH * 0.88, 0);
    hiltGroup.rotation.z = degToRad(-8);
    const exposedH = Math.max(0.24, height - cairnH * 0.85);
    const bladeStub = new THREE.Mesh(new THREE.BoxGeometry(0.055, exposedH * 0.25, 0.014), trimMaterial);
    bladeStub.position.y = exposedH * 0.10;
    const crossguard = new THREE.Mesh(new THREE.BoxGeometry(Math.min(width * 0.55, 0.30), 0.036, 0.05), trimMaterial);
    crossguard.position.y = exposedH * 0.24;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, exposedH * 0.52, 8), trimMaterial);
    grip.position.y = exposedH * 0.52;
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), trimMaterial);
    pommel.position.y = exposedH * 0.82;
    hiltGroup.add(bladeStub, crossguard, grip, pommel);
    layer.add(hiltGroup);
  }

  // Optional Trim Border Frame (Chiseled / Bronze Inlay / Root-Bound)
  if (trimStyle !== 'none' && trimRelief > 0.001) {
    const frameH = shape === 'sword_socket' ? height * 0.52 : height * 0.88;
    const frameW = width + trimRelief * 1.4;
    const frameD = depth + trimRelief * 1.4;
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(frameW, trimRelief * 1.4, frameD), trimMaterial);
    topBand.name = 'TrimTopBand';
    topBand.position.set(0, frameH, 0);
    const botBand = new THREE.Mesh(new THREE.BoxGeometry(frameW * 1.04, trimRelief * 1.8, frameD * 1.06), trimMaterial);
    botBand.name = 'TrimBottomBand';
    botBand.position.set(0, trimRelief * 0.9, 0);
    layer.add(topBand, botBand);
  }

  // Exact measured bounds (the page rounds them to centimetres)
  layer.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(layer).getSize(new THREE.Vector3());
  return { x: +size.x.toFixed(2), y: +size.y.toFixed(2), z: +size.z.toFixed(2) };
}

// =========================================================================
// 7. PIGMENT LAYER (SUMI-E INK WASH VERTEX AO & TRIM PALETTE)
// =========================================================================
function applyPigmentColors(THREE, state, layer, bodyMaterial, trimMaterial, textures) {
  const pal = A64_SUMI_PALETTES[state.material.swatch];
  const cNeutral = new THREE.Color(0xffffff);
  const cInk = new THREE.Color(0x0b0e14);
  const cMoss = new THREE.Color(pal.moss);
  const tmp = new THREE.Color();
  const vis = state.material.visibilityState;
  const wear = state.layers.pigment ? state.material.weathering : 0.0;

  layer.children.forEach((mesh) => {
    if (!mesh.isMesh || !mesh.geometry || !mesh.geometry.attributes.color) return;
    const posAttr = mesh.geometry.attributes.position;
    const colAttr = mesh.geometry.attributes.color;
    for (let i = 0; i < posAttr.count; i++) {
      if (!state.layers.pigment) {
        colAttr.setXYZ(i, 0.62, 0.66, 0.72);
        continue;
      }
      const py = posAttr.getY(i);
      tmp.copy(cNeutral);
      if (py < 0.14) tmp.lerp(cInk, (1.0 - py / 0.14) * 0.35); // sumi-e ink-wash grounding near base contact
      if (vis === 'obscured') tmp.lerp(cMoss, 0.38); // moss veil tint if partially obscured
      else if (wear > 0.1) tmp.lerp(cInk, wear * 0.14);
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;
  });

  // As written on the page: `material.trimStyle` (the style itself lives in params).
  if (state.material.trimStyle === 'bronze') {
    trimMaterial.color.set(pal.trim);
    trimMaterial.metalness = 0.65;
    trimMaterial.roughness = 0.32 + wear * 0.25;
  } else if (state.material.trimStyle === 'root') {
    trimMaterial.color.set('#3f2e21');
    trimMaterial.metalness = 0.05;
    trimMaterial.roughness = 0.82;
  } else {
    trimMaterial.color.set(pal.base);
    trimMaterial.metalness = 0.12;
    trimMaterial.roughness = 0.68;
  }
  bodyMaterial.map = state.layers.pigment ? textures.tAlb : null;
  bodyMaterial.emissiveMap = state.layers.pigment ? textures.tEms : null;
  bodyMaterial.needsUpdate = true;
}

// =========================================================================
// 8. SCATTER LAYER (PEBBLES, INCENSE STUBS & ANCHOR CLAMPS)
// =========================================================================
function buildScatter(THREE, state, layer) {
  if (state.lod === 2) return;
  const { width, depth, variation } = state.params;
  const rng = createRng(state.seed + 419);
  const dummy = new THREE.Object3D();
  const pal = A64_SUMI_PALETTES[state.material.swatch];

  const pebbleCount = state.lod === 1 ? 8 : 16;
  const pebGeo = new THREE.DodecahedronGeometry(0.032, 0);
  pebGeo.scale(1.3, 0.55, 1.1);
  const pebMat = new THREE.MeshStandardMaterial({ color: pal.base, roughness: 0.78, flatShading: true });
  const pebInst = new THREE.InstancedMesh(pebGeo, pebMat, pebbleCount);
  const radX = width * 0.56 + 0.06;
  const radZ = depth * 0.56 + 0.06;
  for (let i = 0; i < pebbleCount; i++) {
    const ang = (i / pebbleCount) * Math.PI * 2 + rng() * 0.4;
    const rScale = 0.95 + rng() * 0.35;
    dummy.position.set(Math.cos(ang) * radX * rScale, 0.012, Math.sin(ang) * radZ * rScale);
    dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    const sc = 0.65 + rng() * (0.65 + variation * 0.4);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    pebInst.setMatrixAt(i, dummy.matrix);
  }
  pebInst.instanceMatrix.needsUpdate = true;
  pebInst.name = 'A64-base-pebbles';
  layer.add(pebInst);

  const stubCount = 4;
  const stubGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.055, 6);
  const stubMat = new THREE.MeshStandardMaterial({ color: 0xf3e5ab, roughness: 0.45 });
  const stubInst = new THREE.InstancedMesh(stubGeo, stubMat, stubCount);
  for (let s = 0; s < stubCount; s++) {
    dummy.position.set((s - 1.5) * (width * 0.22) + (rng() - 0.5) * 0.04, 0.025, depth * 0.5 + 0.11 + rng() * 0.05);
    dummy.rotation.set((rng() - 0.5) * 0.18, rng() * Math.PI, (rng() - 0.5) * 0.18);
    dummy.scale.set(1, 0.7 + rng() * 0.6, 1);
    dummy.updateMatrix();
    stubInst.setMatrixAt(s, dummy.matrix);
  }
  stubInst.instanceMatrix.needsUpdate = true;
  stubInst.name = 'A64-incense-stubs';
  layer.add(stubInst);

  const clampGeo = new THREE.BoxGeometry(0.06, 0.045, 0.08);
  const clampMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
  const clampInst = new THREE.InstancedMesh(clampGeo, clampMat, 4);
  const corners = [
    [-width * 0.48, 0.02, -depth * 0.48],
    [width * 0.48, 0.02, -depth * 0.48],
    [-width * 0.48, 0.02, depth * 0.48],
    [width * 0.48, 0.02, depth * 0.48],
  ];
  corners.forEach((pt, idx) => {
    dummy.position.set(pt[0], pt[1], pt[2]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    clampInst.setMatrixAt(idx, dummy.matrix);
  });
  clampInst.instanceMatrix.needsUpdate = true;
  clampInst.name = 'A64-pedestal-clamps';
  layer.add(clampInst);
}

// =========================================================================
// 9. EFFECTS LAYER (LOCALIZED RUNE MOTES)
// =========================================================================
function buildEffects(THREE, state, layer) {
  const pal = A64_SUMI_PALETTES[state.material.swatch];
  const vis = state.material.visibilityState;
  if (state.lod < 2 && (vis === 'highlighted' || vis === 'visible')) {
    const rng = createRng(state.seed + 881);
    const count = vis === 'highlighted' ? 24 : 10;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rng() - 0.5) * (state.params.width * 0.9);
      pos[i * 3 + 1] = 0.12 + rng() * (state.params.height * 0.85);
      pos[i * 3 + 2] = (rng() - 0.5) * (state.params.depth * 1.4);
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mMat = new THREE.PointsMaterial({
      color: pal.rune, size: 0.024, transparent: true, opacity: vis === 'highlighted' ? 0.78 : 0.35, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const motes = new THREE.Points(mGeo, mMat);
    motes.name = 'LocalizedRuneMotes';
    layer.add(motes);
  }
}

// =========================================================================
// 14. ACCEPTANCE CHECKS (seam span, collider fit, anchor policy)
// =========================================================================
export function checkA64Relic(state, bounds, scale = 1) {
  const seamDeltaMm = (bounds.x * scale <= A64_SOURCE_QUEST_ANCHOR.maxPedestalBaseSpan) ? 0.0 : ((bounds.x * scale - A64_SOURCE_QUEST_ANCHOR.maxPedestalBaseSpan) * 1000);
  return {
    seamDeltaMm,
    socketSeamPass: seamDeltaMm === 0,
    colliderFitPass: bounds.x > 0 && bounds.y > 0 && bounds.z > 0,
    anchorLocked: state.anchorGuard,
    inventedRewardOrFlag: false,
  };
}

/** Build the owner's A64 into render / collision / sockets. Returns state, bounds and checks. */
export function buildA64RitualRelic(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA64State(input);
  if ([0, 1, 2].includes(Number(options.lod))) state.lod = Number(options.lod);
  const baseY = Number(options.baseY) || 0;

  const assetRoot = new THREE.Group();
  assetRoot.name = state.assetId;
  assetRoot.position.y = baseY;
  render.add(assetRoot);
  const layers = { geometry: new THREE.Group(), scatter: new THREE.Group(), effects: new THREE.Group() };
  for (const [key, layer] of Object.entries(layers)) {
    layer.name = 'Layer_' + key[0].toUpperCase() + key.slice(1);
  }

  const textures = pbrTextures(THREE, state, options.maskCanvas || null);
  const bodyMaterial = new THREE.MeshStandardMaterial({
    map: textures.tAlb, roughnessMap: textures.tRgh, bumpMap: textures.tBmp, bumpScale: 0.035,
    emissive: new THREE.Color(0xffffff), emissiveMap: textures.tEms, emissiveIntensity: 1.0,
    roughness: 1.0, metalness: 0.08, vertexColors: true, flatShading: true,
  });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.45, flatShading: true });

  const bounds = buildRelic(THREE, state, layers.geometry, bodyMaterial, trimMaterial);
  applyPigmentColors(THREE, state, layers.geometry, bodyMaterial, trimMaterial, textures);
  buildScatter(THREE, state, layers.scatter);
  buildEffects(THREE, state, layers.effects);
  for (const [key, layer] of Object.entries(layers)) {
    layer.visible = state.layers[key] !== false && !(key === 'effects' && options.effects === false);
    assetRoot.add(layer);
  }

  // The page's tight box collider hull: the measured bounds, centred over the base.
  if (state.layers.collision !== false && collision) {
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(bounds.x, bounds.y, bounds.z),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 }),
    );
    hull.name = 'A64-relic-hull';
    hull.position.set(0, baseY + bounds.y * 0.5, 0);
    hull.userData = { role: 'collider' };
    collision.add(hull);
  }

  if (sockets) {
    const add = (name, x, y, z, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.set(x, y + baseY, z);
      socket.userData = { moduleId: 'A64', ...metadata };
      sockets.add(socket);
    };
    add('interaction-socket', 0, state.params.socketOffsetY, 0, {
      role: 'interaction', radius: state.params.socketRadius, approach: '+Z',
      anchorId: A64_SOURCE_QUEST_ANCHOR.anchorId, flagPolicy: A64_SOURCE_QUEST_ANCHOR.flagPolicy,
      inscription: state.material.inscriptionPreset, visibility: state.material.visibilityState,
    });
    add('pedestal-seat', 0, 0, 0, { role: 'seat', neighbour: 'A58/A61 pedestal', maxBaseSpan: A64_SOURCE_QUEST_ANCHOR.maxPedestalBaseSpan });
  }

  return { state, bounds, maskCanvas: textures.maskCanvas, checks: checkA64Relic(state, bounds) };
}
