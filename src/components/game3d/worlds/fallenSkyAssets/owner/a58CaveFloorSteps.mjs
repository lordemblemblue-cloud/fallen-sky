// A58 Cave Floor & Natural Steps — the owner's module, ported from
// a58_cave_floor_natural_steps.html (sections 1, 2, 4, 6, 7, 8, 9). The build
// code is copied as written. Changes, all needed to run it in the game:
//   - state is per instance (the page had one global `state`);
//   - the canvas textures use the same per-pixel code in DataTextures (rows
//     bottom-up like the flipped canvas), cached per look;
//   - collision: the source's walker stands on the smooth ramp height
//     (evaluateRampColliderHeight) in 'smooth_ramp' and 'hybrid_slope', and on
//     step boxes in 'stepped_hull'. Those become invisible walkable ground
//     here, so the feet glide up the flight instead of snapping step by step.
//     In 'stepped_hull' the drawn floor is the ground on the landings;
//   - inspection-only pieces are left out (capsule walker, wireframes, the
//     neighbour demo boxes); the neighbour seams become sockets.
// The tile is 4 m x 4 m, entry landing at -Z (y 0), exit landing at +Z (y rise).

const lerp = (x, y, t) => (1 - t) * x + t * y; // THREE.MathUtils.lerp
const clamp = (value, min, max) => Math.max(min, Math.min(max, value)); // THREE.MathUtils.clamp
const smoothstep = (x, min, max) => { // THREE.MathUtils.smoothstep
  if (x <= min) return 0;
  if (x >= max) return 1;
  x = (x - min) / (max - min);
  return x * x * (3 - 2 * x);
};

// =========================================================================
// 1. DETERMINISTIC PRNG & VALUE NOISE (A58's own constants)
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
  const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 0.017) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uz = fz * fz * (3.0 - 2.0 * fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

function fbm2D(x, z, seed, octaves = 3) {
  let val = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, z * freq, seed + i * 97) * amp;
    freq *= 2.05;
    amp *= 0.5;
  }
  return val;
}

// =========================================================================
// 2. CONTRACT STATE, SOURCE-LOCKED ANCHORS & PRESETS
// =========================================================================
export const A58_SOURCE_ANCHORS = Object.freeze({
  tileSpanMeters: 4.0,
  standardRiseMeters: 0.9144, // 3.0 ft canonical rise anchor
  standardStepCount: 6,
  maxWalkableSlopeDeg: 45.0,
  maxSeamToleranceMm: 5.0,
});

const DEFAULT_STATE = {
  moduleId: 'A58',
  assetId: 'A58-CAVE-STEP-001',
  seed: 58091,
  lodMode: 'auto',
  params: {
    edgeRelief: 0.02,       // 0.00 - 0.12 m
    centerRelief: 0.14,     // 0.00 - 0.35 m
    rise: 0.9144,           // 0.20 - 1.80 m (source-proposed 0.9144m)
    tread: 0.48,            // 0.25 - 0.85 m
    count: 6,               // 2 - 12 steps
    collisionMode: 'smooth_ramp', // 'smooth_ramp' | 'hybrid_slope' | 'stepped_hull'
    variation: 0.35,        // 0.00 - 1.00
  },
  material: {
    roughness: 0.78,        // 0.10 - 1.00
    dampness: 0.42,         // 0.00 - 1.00
    dust: 0.38,             // 0.00 - 1.00
    swatch: 'charcoal_basalt',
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

export const A58_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULT_STATE)));

export const A58_PRESET_VARIANTS = deepFreeze({
  default_6step: JSON.parse(JSON.stringify(DEFAULT_STATE)),
  worn_grotto: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A58-GROTTO-STEPS-002',
    seed: 71204,
    params: { edgeRelief: 0.035, centerRelief: 0.22, rise: 0.9144, tread: 0.50, count: 6, collisionMode: 'smooth_ramp', variation: 0.62 },
    material: { roughness: 0.54, dampness: 0.78, dust: 0.22, swatch: 'mossy_slate' },
  },
  steep_chasm: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A58-CHASM-ASCENT-003',
    seed: 90412,
    params: { edgeRelief: 0.015, centerRelief: 0.12, rise: 1.35, tread: 0.36, count: 8, collisionMode: 'hybrid_slope', variation: 0.40 },
    material: { roughness: 0.85, dampness: 0.25, dust: 0.58, swatch: 'iron_ochre' },
  },
  shallow_terrace: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A58-TERRACE-STEP-004',
    seed: 33418,
    params: { edgeRelief: 0.02, centerRelief: 0.16, rise: 0.60, tread: 0.65, count: 4, collisionMode: 'smooth_ramp', variation: 0.28 },
    material: { roughness: 0.72, dampness: 0.35, dust: 0.65, swatch: 'pale_limestone' },
  },
});

export const A58_SWATCH_PALETTES = deepFreeze({
  charcoal_basalt: { base: '#2b3038', ink: '#12151a', dust: '#7c8594', damp: '#0d1117', crystal: 0x38bdf8 },
  mossy_slate:     { base: '#2c3834', ink: '#131a17', dust: '#788c7e', damp: '#0e1714', crystal: 0x34d399 },
  iron_ochre:      { base: '#47342b', ink: '#1f1511', dust: '#a88c74', damp: '#1a100c', crystal: 0xfbbf24 },
  pale_limestone:  { base: '#5e5d56', ink: '#292824', dust: '#b8b5a6', damp: '#22211d', crystal: 0x7dd3fc },
});

const PARAM_BOUNDS = {
  edgeRelief: [0, 0.12], centerRelief: [0, 0.35], rise: [0.2, 1.8], tread: [0.25, 0.85], count: [2, 12], variation: [0, 1],
};
const MATERIAL_BOUNDS = { roughness: [0.1, 1], dampness: [0, 1], dust: [0, 1] };
const COLLISION_MODES = ['smooth_ramp', 'hybrid_slope', 'stepped_hull'];

/** Full A58 state: default, then preset (`preset`), then explicit values, clamped. */
export function resolveA58State(input = {}) {
  const preset = A58_PRESET_VARIANTS[input.preset] || A58_PRESET_VARIANTS.default_6step;
  const state = JSON.parse(JSON.stringify(preset));
  state.preset = A58_PRESET_VARIANTS[input.preset] ? input.preset : 'default_6step';
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  Object.assign(state.params, input.params || {});
  Object.assign(state.material, input.material || {});
  Object.assign(state.layers, input.layers || {});
  for (const [key, [lo, hi]] of Object.entries(PARAM_BOUNDS)) {
    const n = Number(state.params[key]);
    state.params[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.params[key];
  }
  state.params.count = Math.round(state.params.count);
  if (!COLLISION_MODES.includes(state.params.collisionMode)) state.params.collisionMode = preset.params.collisionMode;
  for (const [key, [lo, hi]] of Object.entries(MATERIAL_BOUNDS)) {
    const n = Number(state.material[key]);
    state.material[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.material[key];
  }
  if (!A58_SWATCH_PALETTES[state.material.swatch]) state.material.swatch = preset.material.swatch;
  return state;
}

// =========================================================================
// 4. PROCEDURAL STONE / DUST / DAMP TEXTURES
// =========================================================================
const texSize = 256;
const textureCache = new Map();

function stoneTextures(THREE, state) {
  const { roughness, dampness, dust } = state.material;
  const pigmentOn = state.layers.pigment;
  const key = [state.material.swatch, state.seed, roughness, dampness, dust, pigmentOn].join('|');
  if (textureCache.has(key)) return textureCache.get(key);
  const swatch = A58_SWATCH_PALETTES[state.material.swatch];
  const aData = new Uint8Array(texSize * texSize * 4);
  const rData = new Uint8Array(texSize * texSize * 4);
  const bData = new Uint8Array(texSize * texSize * 4);

  const cBase = new THREE.Color(pigmentOn ? swatch.base : '#64748b');
  const cInk = new THREE.Color(pigmentOn ? swatch.ink : '#334155');
  const cDust = new THREE.Color(pigmentOn ? swatch.dust : '#94a3b8');
  const cDamp = new THREE.Color(pigmentOn ? swatch.damp : '#1e293b');
  const tmp = new THREE.Color();

  for (let y = 0; y < texSize; y++) {
    for (let x = 0; x < texSize; x++) {
      const u = (x / texSize) * 8.0;
      const v = (y / texSize) * 8.0;

      const n1 = fbm2D(u, v, state.seed, 3);
      const n2 = fbm2D(u * 2.5 + 11.3, v * 2.5 + 4.7, state.seed + 31, 2);
      const puddleMask = fbm2D(u * 0.45 + 3.1, v * 0.45 + 8.2, state.seed + 73, 2);

      const crevice = clamp((0.52 - n1) * 2.2, 0, 1);
      tmp.copy(cBase).lerp(cInk, crevice * 0.75);

      const isDamp = puddleMask < (dampness * 0.72);
      if (!isDamp && dust > 0.01) {
        const dustWeight = clamp(crevice * dust * 1.15 + (n2 > 0.68 ? dust * 0.35 : 0), 0, 0.85);
        tmp.lerp(cDust, dustWeight);
      }

      let pixelRough = roughness * (0.78 + n2 * 0.35);
      if (isDamp) {
        const wetBlend = smoothstep(dampness * 0.72 - puddleMask, 0.0, 0.18);
        tmp.lerp(cDamp, wetBlend * 0.68);
        pixelRough = lerp(pixelRough, 0.11, wetBlend * 0.92);
      }

      const idx = ((texSize - 1 - y) * texSize + x) * 4; // canvas rows, shown flipped
      aData[idx] = Math.round(tmp.r * 255);
      aData[idx + 1] = Math.round(tmp.g * 255);
      aData[idx + 2] = Math.round(tmp.b * 255);
      aData[idx + 3] = 255;

      const rByte = Math.round(clamp(pixelRough, 0.05, 1.0) * 255);
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rByte;
      rData[idx + 3] = 255;

      const bByte = Math.round(clamp((n1 * 0.7 + n2 * 0.3) * 255, 0, 255));
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bByte;
      bData[idx + 3] = 255;
    }
  }
  const make = (data, srgb) => {
    const texture = new THREE.DataTexture(data, texSize, texSize, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 2);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    if (srgb && THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  };
  const textures = { albedoTex: make(aData, true), roughTex: make(rData, false), bumpTex: make(bData, false) };
  textureCache.set(key, textures);
  return textures;
}

// =========================================================================
// 6. PROCEDURAL HEIGHTFIELD & STEP PROFILE MATH (4.0m x 4.0m Tile)
// =========================================================================
export function evaluateTileSurface(x, z, params, seed) {
  const halfSpan = 2.0; // 4.0m x 4.0m tile
  const { edgeRelief, centerRelief, rise, tread, count, variation } = params;

  const totalFlightDepth = Math.min(3.2, count * tread);
  const entryDepth = Math.max(0.4, (4.0 - totalFlightDepth) * 0.5);
  const flightStartZ = -halfSpan + entryDepth;
  const flightEndZ = flightStartZ + totalFlightDepth;

  let baseY = 0.0;
  let stepIndex = -1;
  let isTreadFlat = true;

  if (z <= flightStartZ) {
    baseY = 0.0;
    stepIndex = 0;
  } else if (z >= flightEndZ) {
    baseY = rise;
    stepIndex = count;
  } else {
    const localZ = z - flightStartZ;
    const exactStep = (localZ / totalFlightDepth) * count;
    const sIdx = Math.min(count - 1, Math.floor(exactStep));
    const frac = exactStep - sIdx;
    stepIndex = sIdx + 1;

    const stepRise = rise / count;
    // Natural eroded nosing bevel (first 16% of step transitions riser with organic wear)
    const riserBevel = 0.16;
    if (frac < riserBevel) {
      const t = frac / riserBevel;
      const smoothT = t * t * (3.0 - 2.0 * t);
      baseY = (sIdx + smoothT) * stepRise;
      isTreadFlat = false;
    } else {
      baseY = (sIdx + 1) * stepRise;
      isTreadFlat = true;
    }
  }

  // Perimeter edge mask: 0 at outer edges (|x|=2 or |z|=2), 1 in interior
  const edgeDistX = Math.max(0, 1.0 - Math.abs(x) / halfSpan);
  const edgeDistZ = Math.max(0, 1.0 - Math.abs(z) / halfSpan);
  const perimeterMask = smoothstep(Math.min(edgeDistX, edgeDistZ), 0.0, 0.28);

  // Multi-scale organic rock relief (centerRelief in middle, edgeRelief near borders)
  const nMacro = fbm2D(x * 0.85 + 5.2, z * 0.85 + 3.7, seed, 3) - 0.5;
  const nMicro = (valueNoise2D(x * 3.4, z * 3.4, seed + 19) - 0.5) * (0.5 + variation * 0.7);
  const stepWornDip = isTreadFlat ? -Math.pow(1.0 - Math.abs(x) / halfSpan, 2.0) * 0.018 * variation : 0;

  const activeReliefAmp = lerp(edgeRelief, centerRelief, perimeterMask);
  // Lock exact 0.0 offset at outermost border vertices (|z| >= 1.98) so entry/exit seams stay flush
  const borderLock = Math.abs(z) >= 1.97 ? 0.0 : 1.0;
  const reliefOffset = ((nMacro * 1.3 + nMicro * 0.5) * activeReliefAmp + stepWornDip * perimeterMask) * borderLock;

  return { y: baseY + reliefOffset, baseY, stepIndex, isTreadFlat, perimeterMask, flightStartZ, flightEndZ, totalFlightDepth };
}

/** The smooth ramp height the source's walker and smooth-ramp collider use. */
export function evaluateRampColliderHeight(z, params) {
  const halfSpan = 2.0;
  const { rise, tread, count } = params;
  const totalFlightDepth = Math.min(3.2, count * tread);
  const entryDepth = Math.max(0.4, (4.0 - totalFlightDepth) * 0.5);
  const flightStartZ = -halfSpan + entryDepth;
  const flightEndZ = flightStartZ + totalFlightDepth;

  if (z <= flightStartZ) return 0.0;
  if (z >= flightEndZ) return rise;
  const t = (z - flightStartZ) / totalFlightDepth;
  return t * rise;
}

// =========================================================================
// 7. MESH BUILDERS
// =========================================================================
function rebuildGeometryLayer(THREE, state, layer, stoneMaterial, lod) {
  const segX = lod === 0 ? 34 : (lod === 1 ? 20 : 12);
  const segZ = lod === 0 ? 44 : (lod === 1 ? 24 : 14);

  const geo = new THREE.PlaneGeometry(4.0, 4.0, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cCrevice = new THREE.Color(0x64748b);
  const cHighlight = new THREE.Color(0xffffff);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const surf = evaluateTileSurface(x, z, state.params, state.seed);
    pos.setY(i, surf.y);

    const deltaFromBase = surf.y - surf.baseY;
    const inkFactor = clamp(0.5 + deltaFromBase * 3.2, 0.38, 1.15);
    tmpColor.copy(cCrevice).lerp(cHighlight, inkFactor * 0.85);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const floorMesh = new THREE.Mesh(geo, stoneMaterial);
  floorMesh.name = 'CaveFloorAndStepsMesh';
  floorMesh.receiveShadow = true;
  floorMesh.userData.role = state.params.collisionMode === 'stepped_hull' ? 'walkable-surface' : 'environment-prop';
  layer.add(floorMesh);

  const skirtDepth = 0.22;
  const buildSkirtWall = (isXAxis, fixedCoord) => {
    const steps = isXAxis ? segZ : segX;
    const positions = [];
    const uvs = [];
    const cols = [];
    const indices = [];

    for (let s = 0; s <= steps; s++) {
      const t = -2.0 + (s / steps) * 4.0;
      const x = isXAxis ? fixedCoord : t;
      const z = isXAxis ? t : fixedCoord;
      const topY = evaluateTileSurface(x, z, state.params, state.seed).y;
      const botY = Math.min(-skirtDepth, topY - skirtDepth);

      positions.push(x, topY, z, x, botY, z);
      uvs.push(s / steps, 1, s / steps, 0);
      cols.push(0.75, 0.78, 0.82, 0.35, 0.38, 0.42);

      if (s < steps) {
        const a = s * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        if ((isXAxis && fixedCoord > 0) || (!isXAxis && fixedCoord < 0)) {
          indices.push(a, b, c, b, d, c);
        } else {
          indices.push(a, c, b, b, c, d);
        }
      }
    }

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    sGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    sGeo.setIndex(indices);
    sGeo.computeVertexNormals();
    const skirt = new THREE.Mesh(sGeo, stoneMaterial);
    skirt.name = 'CaveFloorSkirt';
    skirt.userData.role = 'environment-prop';
    return skirt;
  };

  layer.add(buildSkirtWall(true, -2.0));
  layer.add(buildSkirtWall(true, 2.0));
  layer.add(buildSkirtWall(false, -2.0));
  layer.add(buildSkirtWall(false, 2.0));
  return floorMesh;
}

function rebuildScatterLayer(THREE, state, layer, lod) {
  if (lod === 2) return; // Low-poly LOD2 drops scatter props
  const swatch = A58_SWATCH_PALETTES[state.material.swatch];
  const crystalPropMaterial = new THREE.MeshPhysicalMaterial({
    color: swatch.crystal, roughness: 0.2, metalness: 0.05, clearcoat: 0.8,
    emissive: new THREE.Color(swatch.crystal), emissiveIntensity: state.layers.effects ? 0.35 : 0.0, flatShading: true,
  });
  const pebbleMaterial = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, flatShading: true });

  const rng = createRng(state.seed + 404);
  const pebbleCount = lod === 0 ? 38 : 16;
  const crystalClusterCount = lod === 0 ? 6 : 3;

  const pebbleGeo = new THREE.DodecahedronGeometry(0.055, 0);
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMaterial, pebbleCount);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < pebbleCount; i++) {
    const side = rng() > 0.5 ? 1 : -1;
    const px = side * lerp(1.15, 1.88, rng());
    const pz = lerp(-1.85, 1.85, rng());
    const surf = evaluateTileSurface(px, pz, state.params, state.seed);
    dummy.position.set(px, surf.y + 0.015, pz);
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    const s = 0.5 + rng() * 1.1 * (0.5 + state.params.variation);
    dummy.scale.set(s * 1.3, s * 0.65, s);
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(i, dummy.matrix);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  pebbleInst.name = 'A58-pebbles';
  layer.add(pebbleInst);

  const crystalGeo = new THREE.ConeGeometry(0.045, 0.22, 5);
  crystalGeo.translate(0, 0.11, 0);
  const crystalInst = new THREE.InstancedMesh(crystalGeo, crystalPropMaterial, crystalClusterCount * 3);

  let cIdx = 0;
  for (let c = 0; c < crystalClusterCount; c++) {
    const side = c % 2 === 0 ? -1 : 1;
    const cx = side * lerp(1.52, 1.86, rng());
    const cz = lerp(-1.5, 1.5, rng());
    const surf = evaluateTileSurface(cx, cz, state.params, state.seed);

    for (let sub = 0; sub < 3; sub++) {
      dummy.position.set(cx + (rng() - 0.5) * 0.09, surf.y - 0.01, cz + (rng() - 0.5) * 0.09);
      dummy.rotation.set((rng() - 0.5) * 0.55, rng() * Math.PI * 2, -side * (0.2 + rng() * 0.4));
      const sc = 0.65 + rng() * 0.85;
      dummy.scale.set(sc, sc * (0.8 + rng() * 0.7), sc);
      dummy.updateMatrix();
      crystalInst.setMatrixAt(cIdx++, dummy.matrix);
    }
  }
  crystalInst.instanceMatrix.needsUpdate = true;
  crystalInst.name = 'A58-crystal-outcrops';
  layer.add(crystalInst);
}

function rebuildEffectsLayer(THREE, state, layer, lod) {
  if (lod === 2) return;
  const rng = createRng(state.seed + 808);
  const damp = state.material.dampness;

  if (damp > 0.1) {
    const puddleCount = Math.max(2, Math.round(damp * 8));
    const puddleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: damp * 0.22, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    for (let i = 0; i < puddleCount; i++) {
      const px = (rng() - 0.5) * 2.8;
      const pz = (rng() - 0.5) * 3.4;
      const surf = evaluateTileSurface(px, pz, state.params, state.seed);
      if (!surf.isTreadFlat) continue;
      const rad = 0.12 + rng() * 0.18 * damp;
      const pGeo = new THREE.CircleGeometry(rad, 12);
      pGeo.rotateX(-Math.PI / 2);
      const pMesh = new THREE.Mesh(pGeo, puddleMat);
      pMesh.position.set(px, surf.y + 0.006, pz);
      pMesh.name = 'A58-damp-glint';
      layer.add(pMesh);
    }
  }

  const moteCount = 45;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const mx = (rng() - 0.5) * 3.6;
    const mz = (rng() - 0.5) * 3.6;
    const baseY = evaluateRampColliderHeight(mz, state.params);
    motePos[i * 3] = mx;
    motePos[i * 3 + 1] = baseY + 0.15 + rng() * 0.95;
    motePos[i * 3 + 2] = mz;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xbae6fd, size: 0.025, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.name = 'DustMotes';
  layer.add(motes);
}

// =========================================================================
// 8. COLLISION / WALKABLE GROUND
// =========================================================================
function rebuildCollisionAndNavmesh(THREE, state, layer) {
  const { rise, tread, count, collisionMode } = state.params;
  const totalFlightDepth = Math.min(3.2, count * tread);
  const entryDepth = Math.max(0.4, (4.0 - totalFlightDepth) * 0.5);
  const flightStartZ = -2.0 + entryDepth;
  const flightEndZ = flightStartZ + totalFlightDepth;
  const slopeDeg = Math.atan2(rise, totalFlightDepth) * 180 / Math.PI;
  const hidden = () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0, side: THREE.DoubleSide });

  if (collisionMode === 'smooth_ramp' || collisionMode === 'hybrid_slope') {
    // The source's ramp proxy (x +-1.85, entry flat, flight slope, exit flat, y + 0.015) as ground.
    const y0 = 0.015, y1 = rise + 0.015;
    const strip = [
      [-2.0, y0], [flightStartZ, y0], [flightEndZ, y1], [2.0, y1],
    ];
    const positions = [];
    for (let i = 0; i < strip.length - 1; i++) {
      const [za, ya] = strip[i], [zb, yb] = strip[i + 1];
      if (zb - za < 1e-6) continue;
      positions.push(-1.85, ya, za, 1.85, ya, za, 1.85, yb, zb, -1.85, ya, za, 1.85, yb, zb, -1.85, yb, zb);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    const ramp = new THREE.Mesh(geo, hidden());
    ramp.name = 'A58-smooth-ramp-ground';
    ramp.userData = { role: 'walkable-collider', groundProxy: true };
    layer.add(ramp);
  } else {
    // Discrete Stepped Hull boxes (walkable: their tops are the stair treads)
    const stepRise = rise / count;
    const stepDepth = totalFlightDepth / count;
    for (let s = 0; s < count; s++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(3.7, stepRise, stepDepth), hidden());
      box.name = 'A58-stepped-hull-' + (s + 1);
      box.position.set(0, (s + 0.5) * stepRise, flightStartZ + (s + 0.5) * stepDepth);
      box.userData = { role: 'walkable-collider', groundProxy: true };
      layer.add(box);
    }
  }
  return { slopeDeg, flightStartZ, flightEndZ, totalFlightDepth };
}

// =========================================================================
// 9. CONNECTED NEIGHBOUR SEAMS (as sockets) & ACCEPTANCE CHECKS
// =========================================================================
function addNeighbourSockets(THREE, state, sockets, transform) {
  if (!sockets) return;
  const { rise } = state.params;
  const yaw = transform.rotY * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw);
  const add = (name, p, metadata) => {
    const socket = new THREE.Object3D();
    socket.name = name;
    socket.position.set(p[0] * c + p[2] * s, p[1] + transform.baseY, -p[0] * s + p[2] * c);
    socket.userData = { moduleId: 'A58', role: 'seam', ...metadata };
    sockets.add(socket);
  };
  add('entry-floor-seam', [0, 0, -2.0], { neighbour: 'lower floor', edgeType: 'floor', direction: '-Z' });
  add('exit-landing-seam', [0, rise, 2.0], { neighbour: 'upper landing', edgeType: 'floor', direction: '+Z' });
  add('left-wall-seam', [-2.12, 0, 0], { neighbour: 'A56 left wall', edgeType: 'wall', direction: '-X' });
  add('right-wall-seam', [2.12, 0, 0], { neighbour: 'A57 right wall', edgeType: 'wall', direction: '+X' });
}

export function checkA58Anchors(state, slopeDeg) {
  const entryTileY = evaluateTileSurface(0, -2.0, state.params, state.seed).y;
  const exitTileY = evaluateTileSurface(0, 2.0, state.params, state.seed).y;
  const seamDeltaMm = Math.max(Math.abs(entryTileY - 0.0) * 1000.0, Math.abs(exitTileY - state.params.rise) * 1000.0);
  return {
    seamDeltaMm,
    seamPass: seamDeltaMm <= A58_SOURCE_ANCHORS.maxSeamToleranceMm,
    slopeDeg,
    slopePass: slopeDeg <= A58_SOURCE_ANCHORS.maxWalkableSlopeDeg,
  };
}

/** Build the owner's A58 into render / collision / sockets. Returns state, checks. */
export function buildA58CaveFloorSteps(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA58State(input);
  const lod = [0, 1, 2].includes(Number(options.lod)) ? Number(options.lod) : 0;
  const baseY = Number(options.baseY) || 0;
  const rotY = Number(options.rotY) || 0;
  const group = new THREE.Group();
  group.name = state.assetId;
  group.position.y = baseY;
  group.rotation.y = rotY * Math.PI / 180;
  render.add(group);
  const collisionGroup = new THREE.Group();
  collisionGroup.position.y = baseY;
  collisionGroup.rotation.y = group.rotation.y;
  collision.add(collisionGroup);

  const { albedoTex, roughTex, bumpTex } = stoneTextures(THREE, state);
  const stoneMaterial = new THREE.MeshStandardMaterial({
    map: albedoTex, roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.035,
    vertexColors: true, roughness: 1.0, metalness: 0.06, flatShading: true,
  });

  if (state.layers.geometry) {
    const layer = new THREE.Group(); layer.name = 'Layer_Geometry'; group.add(layer);
    rebuildGeometryLayer(THREE, state, layer, stoneMaterial, lod);
  }
  if (state.layers.scatter) {
    const layer = new THREE.Group(); layer.name = 'Layer_Scatter'; group.add(layer);
    rebuildScatterLayer(THREE, state, layer, lod);
  }
  if (state.layers.effects && options.effects !== false) {
    const layer = new THREE.Group(); layer.name = 'Layer_Effects'; group.add(layer);
    rebuildEffectsLayer(THREE, state, layer, lod);
  }
  const flight = rebuildCollisionAndNavmesh(THREE, state, state.layers.collision ? collisionGroup : new THREE.Group());
  addNeighbourSockets(THREE, state, sockets, { rotY, baseY });
  return { state, flight, checks: checkA58Anchors(state, flight.slopeDeg) };
}
