// A56 Cave Entrance & Left Wall — the owner's module, ported from
// a56_cave_entrance_and_left_wall.html (sections 1, 2, 4-8, 9 part 1, 10, 11
// sockets, 13 anchors). The build code is copied as written. Changes, all
// needed to run it inside the game:
//   - state is per instance (the page had one global `state`);
//   - the canvas textures are generated with the same per-pixel code into
//     DataTextures (rows written top-down as the canvas had them), so the
//     module builds without a DOM and identical settings share one texture;
//   - colliders are real (invisible) boxes for the game's blocker index
//     instead of wireframes; the walk-in navmesh corridor is walkable ground;
//   - inspection-only pieces are left out: the normal-check arrows, the
//     player capsule probe, the CAD grid and the neighbour wireframes (their
//     seam positions become sockets).
// Convention (from the source): +Z daylight mouth, -Z deeper interior,
// -X integrated left wall, +X right jamb / A57 right-wall seam.

// =========================================================================
// 1. DETERMINISTIC PRNG & VALUE NOISE
// =========================================================================
const lerp = (x, y, t) => (1 - t) * x + t * y; // THREE.MathUtils.lerp
const clamp = (value, min, max) => Math.max(min, Math.min(max, value)); // THREE.MathUtils.clamp
const degToRad = (degrees) => degrees * (Math.PI / 180); // THREE.MathUtils.degToRad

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
    freq *= 2.03;
    amp *= 0.5;
  }
  return val;
}

// =========================================================================
// 2. SHARED CONTRACT STATE & PROTECTED ANCHORS
// =========================================================================
export const A56_PROTECTED_ANCHORS = Object.freeze({
  minEntranceClearWidth: 3.00,  // m
  minArchCrownHeight: 2.20,     // m
  modularWallLength: 4.00,      // m (A58 floor & A57 right-wall grid seam)
  modularWallHeight: 4.00,      // m
});

const DEFAULT_STATE = {
  moduleId: 'A56',
  assetId: 'A56-CAVE-ENTRANCE-LW-01',
  seed: 56088,
  lodMode: 'auto',
  params: {
    mouthShape: 'parabolic', // 'parabolic' | 'gothic' | 'jagged' | 'lintel'
    entranceWidth: 4.0,      // 3.0 - 5.0 m default (2.4 - 5.5 m inspector bounds)
    wallLength: 4.0,         // 3.0 - 6.0 m default 4.0 m
    wallHeight: 4.0,         // 3.0 - 6.0 m default 4.0 m
    archRatio: 0.80,         // 0.45 - 0.92 of wallHeight (0.80 * 4.0 = 3.20 m crown)
    rockFacets: 14,          // 6 - 24 circumferential segments
    thickness: 0.80,         // 0.40 - 1.80 m
    orientation: 0,          // -180 to +180 deg (0/90/180/270 + fine)
    slopeFollow: 0,          // -15 to +15 deg
    variation: 0.45,         // 0.00 - 1.00
  },
  material: {
    swatch: 'blue_slate',
    mossIntensity: 0.68,     // 0.00 - 1.00
    wetness: 0.58,           // 0.00 - 1.00
    roughness: 0.78,         // 0.20 - 1.00
  },
  layers: {
    pigment: true,
    geometry: true,
    scatter: true,
    effects: true,
    collision: true,
  },
};
export const A56_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULT_STATE)));

export const A56_PRESET_VARIANTS = deepFreeze({
  standard_portal: JSON.parse(JSON.stringify(DEFAULT_STATE)),
  gothic_fissure: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A56-GOTHIC-FISSURE-02',
    seed: 64120,
    params: { mouthShape: 'gothic', entranceWidth: 3.4, wallLength: 4.0, wallHeight: 4.6, archRatio: 0.86, rockFacets: 12, thickness: 0.95, orientation: 0, slopeFollow: 0, variation: 0.60 },
    material: { swatch: 'sumi_basalt', mossIntensity: 0.52, wetness: 0.72, roughness: 0.74 },
  },
  mossy_grotto: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A56-MOSSY-GROTTO-03',
    seed: 78312,
    params: { mouthShape: 'jagged', entranceWidth: 4.8, wallLength: 4.0, wallHeight: 4.2, archRatio: 0.78, rockFacets: 18, thickness: 0.85, orientation: 0, slopeFollow: 0, variation: 0.55 },
    material: { swatch: 'ochre_karst', mossIntensity: 0.94, wetness: 0.65, roughness: 0.82 },
  },
  sloped_descent: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A56-SLOPED-DESCENT-04',
    seed: 91044,
    params: { mouthShape: 'lintel', entranceWidth: 4.0, wallLength: 4.0, wallHeight: 4.0, archRatio: 0.75, rockFacets: 10, thickness: 0.90, orientation: 0, slopeFollow: -10, variation: 0.40 },
    material: { swatch: 'serpentine_dark', mossIntensity: 0.42, wetness: 0.85, roughness: 0.64 },
  },
});

export const A56_SLATE_SWATCHES = Object.freeze({
  blue_slate:      Object.freeze({ base: '#3d4a5a', dark: '#1c232d', vein: '#7c93ad', moss: '#2e6f40' }),
  sumi_basalt:     Object.freeze({ base: '#2c3138', dark: '#12151a', vein: '#64748b', moss: '#276338' }),
  ochre_karst:     Object.freeze({ base: '#5c584f', dark: '#292622', vein: '#948c7a', moss: '#3a7a42' }),
  serpentine_dark: Object.freeze({ base: '#283b3a', dark: '#101a1a', vein: '#4d7c78', moss: '#22663c' }),
});

// Inspector bounds from the source's parameter comments.
const PARAM_BOUNDS = {
  entranceWidth: [2.4, 5.5], wallLength: [3.0, 6.0], wallHeight: [3.0, 6.0], archRatio: [0.45, 0.92],
  rockFacets: [6, 24], thickness: [0.40, 1.80], orientation: [-180, 180], slopeFollow: [-15, 15], variation: [0, 1],
};
const MATERIAL_BOUNDS = { mossIntensity: [0, 1], wetness: [0, 1], roughness: [0.2, 1] };
const MOUTH_SHAPES = ['parabolic', 'gothic', 'jagged', 'lintel'];

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/**
 * Full A56 state: the default, then the named preset (`preset`), then explicit
 * `seed`, `assetId`, `params`, `material` and `layers` values, clamped to the
 * inspector bounds.
 */
export function resolveA56State(input = {}) {
  const preset = A56_PRESET_VARIANTS[input.preset] || A56_PRESET_VARIANTS.standard_portal;
  const state = JSON.parse(JSON.stringify(preset));
  state.preset = A56_PRESET_VARIANTS[input.preset] ? input.preset : 'standard_portal';
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  Object.assign(state.params, input.params || {});
  Object.assign(state.material, input.material || {});
  Object.assign(state.layers, input.layers || {});
  for (const [key, [lo, hi]] of Object.entries(PARAM_BOUNDS)) {
    const n = Number(state.params[key]);
    state.params[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.params[key];
  }
  state.params.rockFacets = Math.round(state.params.rockFacets);
  if (!MOUTH_SHAPES.includes(state.params.mouthShape)) state.params.mouthShape = preset.params.mouthShape;
  for (const [key, [lo, hi]] of Object.entries(MATERIAL_BOUNDS)) {
    const n = Number(state.material[key]);
    state.material[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.material[key];
  }
  if (!A56_SLATE_SWATCHES[state.material.swatch]) state.material.swatch = preset.material.swatch;
  return state;
}

// =========================================================================
// 4. PROCEDURAL TEXTURES (SLATE, MINERAL VEINS, DAMP ROCK)
// =========================================================================
const texSize = 256;
const textureCache = new Map();

function caveTextures(THREE, state) {
  const key = [state.material.swatch, state.seed, state.material.wetness, state.material.roughness].join('|');
  if (textureCache.has(key)) return textureCache.get(key);
  const pal = A56_SLATE_SWATCHES[state.material.swatch];
  const wetness = state.material.wetness;
  const baseRough = state.material.roughness;

  const aData = new Uint8Array(texSize * texSize * 4);
  const rData = new Uint8Array(texSize * texSize * 4);
  const bData = new Uint8Array(texSize * texSize * 4);

  const cBase = new THREE.Color(pal.base);
  const cDark = new THREE.Color(pal.dark);
  const cVein = new THREE.Color(pal.vein);
  const tmp = new THREE.Color();

  for (let y = 0; y < texSize; y++) {
    const ny = y / texSize;
    for (let x = 0; x < texSize; x++) {
      const nx = x / texSize;

      // Stratified slate cleavage bands + fractal rock grain
      const strata = Math.sin(ny * Math.PI * 10 + fbm2D(nx * 5, ny * 5, state.seed, 2) * 3.2) * 0.5 + 0.5;
      const grain = fbm2D(nx * 14, ny * 14, state.seed + 17, 3);
      const veinNoise = Math.abs(fbm2D(nx * 7 + 2.1, ny * 7, state.seed + 41, 3) - 0.5);
      const isMineralVein = veinNoise < 0.032;

      tmp.copy(cDark).lerp(cBase, 0.35 + strata * 0.45 + grain * 0.25);
      if (isMineralVein) {
        tmp.lerp(cVein, 0.65);
      }

      // Damp rock darkens stone albedo slightly while lowering roughness
      const dampStreak = fbm2D(nx * 4.5, ny * 2.0, state.seed + 93, 3);
      const localWet = clamp(wetness * (0.55 + dampStreak * 0.75), 0, 1);
      tmp.multiplyScalar(1.0 - localWet * 0.26);

      // Canvas row y is the image's top row y; the canvas texture showed it
      // flipped (flipY), so store rows bottom-up for the same look.
      const idx = ((texSize - 1 - y) * texSize + x) * 4;
      aData[idx] = Math.round(tmp.r * 255);
      aData[idx + 1] = Math.round(tmp.g * 255);
      aData[idx + 2] = Math.round(tmp.b * 255);
      aData[idx + 3] = 255;

      // Roughness channel: damp streaks drop roughness toward 0.16 for wet specular glints
      const effRough = clamp(baseRough * (1.0 - localWet * 0.72) + (grain - 0.5) * 0.14, 0.14, 1.0);
      const rByte = Math.round(effRough * 255);
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rByte;
      rData[idx + 3] = 255;

      // Bump height for slate cleavage
      const bByte = Math.round(clamp((strata * 0.55 + grain * 0.45) * 255, 0, 255));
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
  const textures = { tAlb: make(aData, true), tRgh: make(rData, false), tBmp: make(bData, false) };
  textureCache.set(key, textures);
  return textures;
}

// The one geometry correction: in the source, the interior and exterior
// shells are wound inside-out (interior faces point away from the cave, the
// exterior ones point in), so with FrontSide the walls render from the wrong
// side and the moss tint lands on downward faces. The source's own
// inward-normals check reports this as a fail. The fix swaps two vertices of
// each shell triangle; the end and base caps were already right. Positions,
// UVs and every other layer are unchanged. Set false to get the source as is.
// The owner chose to keep this fix (2026-12-02, "Keep the fix").
export const A56_SHELL_WINDING_FIX = true;

// =========================================================================
// 6. PROCEDURAL ARCH PROFILE & SOLID VOLUMETRIC CAVE SHELL BUILDER
// =========================================================================
export function evaluateInnerArchPoint(u, halfW, crownH, shapeMode, seed, variation) {
  // u = 0 -> Right Base (+halfW, 0)
  // u = 0.5 -> Crown (0, crownH)
  // u = 1.0 -> Left Base (-halfW, 0)
  const theta = u * Math.PI; // 0 to PI
  let x = Math.cos(theta) * halfW;
  let y = 0;

  if (shapeMode === 'parabolic') {
    const normX = x / Math.max(0.01, halfW);
    y = crownH * Math.max(0, 1.0 - normX * normX);
  } else if (shapeMode === 'gothic') {
    const normX = Math.abs(x) / Math.max(0.01, halfW);
    y = crownH * Math.pow(Math.max(0, 1.0 - normX), 0.72);
  } else if (shapeMode === 'jagged') {
    const normX = x / Math.max(0.01, halfW);
    const baseArch = crownH * Math.max(0, 1.0 - normX * normX);
    const stepNoise = (hash2D(Math.round(u * 20), 3, seed) - 0.5) * 0.48 * variation;
    y = Math.max(0, baseArch + (u > 0.08 && u < 0.92 ? stepNoise : 0));
  } else if (shapeMode === 'lintel') {
    const normX = Math.abs(x) / Math.max(0.01, halfW);
    if (normX > 0.85) {
      const t = (1.0 - normX) / 0.15;
      y = crownH * Math.sin(t * Math.PI * 0.5);
    } else {
      y = crownH * (0.96 + (hash2D(Math.round(u * 16), 7, seed) - 0.5) * 0.08 * variation);
    }
  }

  // Pin exact floor endpoints at u=0 and u=1 for flush A58 threshold seam
  if (u <= 0.0001) { x = halfW; y = 0; }
  if (u >= 0.9999) { x = -halfW; y = 0; }

  return { x, y };
}

function evaluateOuterShellPoint(u, halfW, wallHeight, thickness) {
  const leftExtraMass = thickness * 0.65;
  const rightJambX = halfW + thickness;
  const leftWallOuterX = -(halfW + thickness + leftExtraMass);
  const topY = wallHeight;

  // Piecewise perimeter mapping along Right Vertical -> Top Ridge -> Left Vertical
  if (u < 0.25) {
    const t = u / 0.25;
    return { x: rightJambX, y: t * topY };
  } else if (u <= 0.75) {
    const t = (u - 0.25) / 0.50;
    return { x: lerp(rightJambX, leftWallOuterX, t), y: topY };
  } else {
    const t = (u - 0.75) / 0.25;
    return { x: leftWallOuterX, y: (1.0 - t) * topY };
  }
}

function rebuildGeometryLayer(THREE, state, layer, rockMaterial, lod) {
  const { entranceWidth, wallLength, wallHeight, archRatio, rockFacets, thickness, slopeFollow, variation, mouthShape } = state.params;

  // Scale circumferential & depth subdivisions by LOD
  const uSegs = lod === 2 ? Math.max(6, Math.floor(rockFacets * 0.5)) : (lod === 1 ? Math.max(8, Math.floor(rockFacets * 0.75)) : rockFacets);
  const zSegs = lod === 2 ? 3 : (lod === 1 ? 5 : 8);

  const halfW = entranceWidth * 0.5;
  const halfL = wallLength * 0.5;
  const crownH = wallHeight * archRatio;
  const slopeTan = Math.tan(degToRad(slopeFollow));

  const innerRings = [];
  const outerRings = [];

  for (let iz = 0; iz <= zSegs; iz++) {
    const vz = iz / zSegs; // 0 = Daylight Mouth (+halfL), 1 = Deep Interior (-halfL)
    const zBase = halfL - vz * wallLength;
    // Slope follow elevates/descends floor & roof along depth (-Z)
    const slopeYOffset = (halfL - zBase) * slopeTan;

    // Slight natural tunnel taper inside while keeping clear width >= entranceWidth - 0.25m
    const tunnelTaper = 1.0 - Math.sin(vz * Math.PI) * 0.04 * variation;

    const inRing = [];
    const outRing = [];

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const pIn = evaluateInnerArchPoint(u, halfW * tunnelTaper, crownH, mouthShape, state.seed, variation);
      const pOut = evaluateOuterShellPoint(u, halfW, wallHeight, thickness);

      // Facet rock displacement (zeroed at floor u=0/1 and seam boundaries for watertight fit)
      const isBase = (iu === 0 || iu === uSegs);
      const isSeamEdge = (iz === 0 || iz === zSegs);
      const nIn = (fbm2D(u * 6.5, vz * 4.5, state.seed + 11, 3) - 0.5) * 0.38 * variation;
      const nOut = (fbm2D(u * 5.0 + 3.1, vz * 4.0, state.seed + 23, 3) - 0.5) * 0.46 * variation;

      // Radial direction from arch center (0, crownH * 0.35)
      const radIn = new THREE.Vector2(pIn.x, pIn.y - crownH * 0.35).normalize();
      const radOut = new THREE.Vector2(pOut.x, pOut.y - wallHeight * 0.4).normalize();

      const inDisp = isBase ? 0 : nIn * (isSeamEdge ? 0.35 : 1.0);
      const outDisp = isBase ? 0 : nOut * (isSeamEdge ? 0.35 : 1.0);

      const ix = pIn.x + radIn.x * inDisp;
      const iy = (isBase ? 0 : Math.max(0.15, pIn.y + radIn.y * inDisp)) + slopeYOffset;

      const ox = pOut.x + radOut.x * outDisp;
      const oy = (isBase ? 0 : Math.max(0.25, pOut.y + radOut.y * outDisp)) + slopeYOffset;

      inRing.push(new THREE.Vector3(ix, iy, zBase));
      outRing.push(new THREE.Vector3(ox, oy, zBase));
    }

    innerRings.push(inRing);
    outerRings.push(outRing);
  }

  const positions = [];
  const uvs = [];
  const daylightFactors = []; // 1.0 near entrance mouth (+Z), 0.0 deep inside (-Z)

  function pushTri(a, b, c, uvA, uvB, uvC, dA, dB, dC) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(uvA[0], uvA[1], uvB[0], uvB[1], uvC[0], uvC[1]);
    daylightFactors.push(dA, dB, dC);
  }

  // 1. INTERIOR CAVERN WALLS & ARCH CEILING
  let inwardNormalValidCount = 0;
  let totalInteriorTris = 0;

  for (let iz = 0; iz < zSegs; iz++) {
    const vz0 = iz / zSegs;
    const vz1 = (iz + 1) / zSegs;
    const d0 = Math.pow(1.0 - vz0, 1.35);
    const d1 = Math.pow(1.0 - vz1, 1.35);

    for (let iu = 0; iu < uSegs; iu++) {
      const u0 = iu / uSegs;
      const u1 = (iu + 1) / uSegs;

      const p00 = innerRings[iz][iu];
      const p10 = innerRings[iz][iu + 1];
      const p01 = innerRings[iz + 1][iu];
      const p11 = innerRings[iz + 1][iu + 1];

      const e1 = new THREE.Vector3().subVectors(p01, p00);
      const e2 = new THREE.Vector3().subVectors(p10, p00);
      // Checked on the winding actually pushed (see A56_SHELL_WINDING_FIX).
      const triNormal = A56_SHELL_WINDING_FIX
        ? new THREE.Vector3().crossVectors(e2, e1).normalize()
        : new THREE.Vector3().crossVectors(e1, e2).normalize();
      const toCenter = new THREE.Vector3(-p00.x, (crownH * 0.35) - p00.y, 0).normalize();
      if (triNormal.dot(toCenter) > -0.1) inwardNormalValidCount++;
      totalInteriorTris++;

      if (A56_SHELL_WINDING_FIX) {
        pushTri(p00, p10, p01, [u0 * 2, vz0 * 2], [u1 * 2, vz0 * 2], [u0 * 2, vz1 * 2], d0, d0, d1);
        pushTri(p10, p11, p01, [u1 * 2, vz0 * 2], [u1 * 2, vz1 * 2], [u0 * 2, vz1 * 2], d0, d1, d1);
      } else {
        pushTri(p00, p01, p10, [u0 * 2, vz0 * 2], [u0 * 2, vz1 * 2], [u1 * 2, vz0 * 2], d0, d1, d0);
        pushTri(p10, p01, p11, [u1 * 2, vz0 * 2], [u0 * 2, vz1 * 2], [u1 * 2, vz1 * 2], d0, d1, d1);
      }
    }
  }
  const interiorNormalCheckPassed = (totalInteriorTris > 0 && (inwardNormalValidCount / totalInteriorTris) >= 0.95);

  // 2. EXTERIOR ROCK SHELL (Outward-facing rock cliff & left wall exterior)
  for (let iz = 0; iz < zSegs; iz++) {
    const vz0 = iz / zSegs;
    const vz1 = (iz + 1) / zSegs;
    const d0 = Math.pow(1.0 - vz0, 1.15) * 0.85;
    const d1 = Math.pow(1.0 - vz1, 1.15) * 0.85;

    for (let iu = 0; iu < uSegs; iu++) {
      const u0 = iu / uSegs;
      const u1 = (iu + 1) / uSegs;

      const o00 = outerRings[iz][iu];
      const o10 = outerRings[iz][iu + 1];
      const o01 = outerRings[iz + 1][iu];
      const o11 = outerRings[iz + 1][iu + 1];

      if (A56_SHELL_WINDING_FIX) {
        pushTri(o00, o01, o10, [u0 * 2, vz0 * 2], [u0 * 2, vz1 * 2], [u1 * 2, vz0 * 2], d0, d1, d0);
        pushTri(o10, o01, o11, [u1 * 2, vz0 * 2], [u0 * 2, vz1 * 2], [u1 * 2, vz1 * 2], d0, d1, d1);
      } else {
        pushTri(o00, o10, o01, [u0 * 2, vz0 * 2], [u1 * 2, vz0 * 2], [u0 * 2, vz1 * 2], d0, d0, d1);
        pushTri(o10, o11, o01, [u1 * 2, vz0 * 2], [u1 * 2, vz1 * 2], [u0 * 2, vz1 * 2], d0, d1, d1);
      }
    }
  }

  // 3. FRONT DAYLIGHT ENTRANCE FACE CAP (iz = 0, facing +Z) & REAR SEAM CAP (iz = zSegs, facing -Z)
  for (let iu = 0; iu < uSegs; iu++) {
    const u0 = iu / uSegs;
    const u1 = (iu + 1) / uSegs;

    const fi0 = innerRings[0][iu];
    const fi1 = innerRings[0][iu + 1];
    const fo0 = outerRings[0][iu];
    const fo1 = outerRings[0][iu + 1];
    pushTri(fi0, fo0, fi1, [u0, 0], [u0, 1], [u1, 0], 1.0, 1.0, 1.0);
    pushTri(fi1, fo0, fo1, [u1, 0], [u0, 1], [u1, 1], 1.0, 1.0, 1.0);

    const bi0 = innerRings[zSegs][iu];
    const bi1 = innerRings[zSegs][iu + 1];
    const bo0 = outerRings[zSegs][iu];
    const bo1 = outerRings[zSegs][iu + 1];
    pushTri(bi0, bi1, bo0, [u0, 0], [u1, 0], [u0, 1], 0.0, 0.0, 0.0);
    pushTri(bi1, bo1, bo0, [u1, 0], [u1, 1], [u0, 1], 0.0, 0.0, 0.0);
  }

  // 4. BOTTOM BASE CAPS (Right Jamb Base iu=0 & Left Wall Base iu=uSegs)
  for (let iz = 0; iz < zSegs; iz++) {
    const vz0 = iz / zSegs;
    const vz1 = (iz + 1) / zSegs;

    const ri0 = innerRings[iz][0];
    const ri1 = innerRings[iz + 1][0];
    const ro0 = outerRings[iz][0];
    const ro1 = outerRings[iz + 1][0];
    pushTri(ri0, ri1, ro0, [0, vz0], [0, vz1], [1, vz0], 0.5, 0.2, 0.5);
    pushTri(ri1, ro1, ro0, [0, vz1], [1, vz1], [1, vz0], 0.2, 0.2, 0.5);

    const li0 = innerRings[iz][uSegs];
    const li1 = innerRings[iz + 1][uSegs];
    const lo0 = outerRings[iz][uSegs];
    const lo1 = outerRings[iz + 1][uSegs];
    pushTri(li0, lo0, li1, [0, vz0], [1, vz0], [0, vz1], 0.5, 0.5, 0.2);
    pushTri(li1, lo0, lo1, [0, vz1], [1, vz0], [1, vz1], 0.2, 0.5, 0.2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.userData.daylightFactors = daylightFactors;
  geo.computeVertexNormals();

  const colors = new Float32Array((positions.length / 3) * 3).fill(1.0);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const caveMesh = new THREE.Mesh(geo, rockMaterial);
  caveMesh.castShadow = true;
  caveMesh.receiveShadow = true;
  caveMesh.name = 'CaveEntranceAndLeftWallMesh';
  caveMesh.userData.role = 'environment-prop';
  layer.add(caveMesh);

  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const metrics = {
    measuredBounds: {
      x: +(bb.max.x - bb.min.x).toFixed(3),
      y: +(bb.max.y - bb.min.y).toFixed(3),
      z: +(bb.max.z - bb.min.z).toFixed(3),
    },
    clearMouthWidth: +(entranceWidth * (1.0 - 0.04 * variation)).toFixed(3),
    crownClearance: +crownH.toFixed(3),
    vertices: positions.length / 3,
    triangles: positions.length / 9,
    interiorNormalCheckPassed,
  };
  return { caveMesh, innerRings, crownH, halfW, metrics };
}

// =========================================================================
// 7. PIGMENT LAYER UPDATE (SLATE VERTEX TINT + DAYLIGHT MOSS GRADIENT)
// =========================================================================
function applyPigmentColorsToMesh(THREE, state, caveMesh, rockMaterial, tAlb) {
  if (!caveMesh || !caveMesh.geometry) return;
  const geo = caveMesh.geometry;
  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const colAttr = geo.attributes.color;
  const daylightFactors = geo.userData.daylightFactors;
  const pal = A56_SLATE_SWATCHES[state.material.swatch];

  const cNeutral = new THREE.Color(0xffffff);
  const cMoss = new THREE.Color(pal.moss).multiplyScalar(1.35);
  const cDeepShadow = new THREE.Color(0x64748b);
  const tmp = new THREE.Color();

  const mossStrength = state.layers.pigment ? state.material.mossIntensity : 0.0;

  for (let i = 0; i < posAttr.count; i++) {
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);
    const dFactor = daylightFactors ? daylightFactors[i] : 0.5;

    tmp.copy(cDeepShadow).lerp(cNeutral, 0.45 + dFactor * 0.55);

    if (mossStrength > 0.01 && state.layers.pigment) {
      const upwardBias = clamp((ny + 0.15) * 1.15, 0, 1);
      const daylightBias = clamp(dFactor * 1.25 + (nz > 0.2 ? 0.25 : 0), 0, 1);
      const mossWeight = clamp(upwardBias * daylightBias * mossStrength * 1.15, 0, 0.88);
      tmp.lerp(cMoss, mossWeight);
    }

    if (!state.layers.pigment) {
      tmp.setHex(0x94a3b8);
    }

    colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  colAttr.needsUpdate = true;

  rockMaterial.map = state.layers.pigment ? tAlb : null;
  rockMaterial.needsUpdate = true;
}

// =========================================================================
// 8. SCATTER LAYER (DAYLIGHT MOSS TUFTS, MINERAL SHARDS & ANCHORED CRYSTALS)
// =========================================================================
function rebuildScatterLayer(THREE, state, layer, cave, rockMaterial, lod) {
  if (lod === 2 || !cave.caveMesh || !cave.innerRings) return;

  const { entranceWidth, wallLength, wallHeight, archRatio, slopeFollow, variation } = state.params;
  const rng = createRng(state.seed + 307);
  const halfW = entranceWidth * 0.5;
  const halfL = wallLength * 0.5;
  const crownH = wallHeight * archRatio;
  const slopeTan = Math.tan(degToRad(slopeFollow));
  const dummy = new THREE.Object3D();

  // 1. Daylight Moss Tufts near Entrance Threshold & Outer Arch Ledges
  const tuftCount = lod === 1 ? 14 : 28;
  const tuftGeo = new THREE.DodecahedronGeometry(0.16, 0);
  tuftGeo.scale(1.3, 0.55, 1.1);
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0x2f7a44, roughness: 0.88, flatShading: true });
  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);

  for (let i = 0; i < tuftCount; i++) {
    const u = 0.08 + rng() * 0.84;
    const pIn = evaluateInnerArchPoint(u, halfW, crownH, state.params.mouthShape, state.seed, variation);
    const zPos = halfL - rng() * Math.min(1.35, wallLength * 0.35);
    const slopeY = (halfL - zPos) * slopeTan;

    dummy.position.set(pIn.x + (rng() - 0.5) * 0.25, pIn.y + slopeY + 0.06, zPos);
    dummy.rotation.set((rng() - 0.5) * 0.4, rng() * Math.PI * 2, (rng() - 0.5) * 0.4);
    const sc = (0.65 + rng() * 0.85) * (0.4 + state.material.mossIntensity * 0.8);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(i, dummy.matrix);
  }
  tuftInst.instanceMatrix.needsUpdate = true;
  tuftInst.name = 'A56-daylight-moss-tufts';
  layer.add(tuftInst);

  // 2. Anchored Left-Wall Mineral Crystal Clusters
  const crystalCount = lod === 1 ? 8 : 16;
  const crysGeo = new THREE.ConeGeometry(0.075, 0.36, 5);
  crysGeo.translate(0, 0.18, 0);
  const crysMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 0.28, roughness: 0.22, metalness: 0.1, flatShading: true,
  });
  const crysInst = new THREE.InstancedMesh(crysGeo, crysMat, crystalCount);

  const innerRings = cave.innerRings;
  for (let c = 0; c < crystalCount; c++) {
    const iz = Math.min(innerRings.length - 1, Math.max(1, Math.floor((0.25 + rng() * 0.7) * (innerRings.length - 1))));
    const ring = innerRings[iz];
    const iu = Math.min(ring.length - 2, Math.max(1, Math.floor((0.72 + rng() * 0.22) * (ring.length - 1))));
    const pt = ring[iu];

    dummy.position.set(pt.x + 0.03, pt.y, pt.z);
    dummy.rotation.set((rng() - 0.5) * 0.5, (rng() - 0.5) * 0.5, -Math.PI * 0.36 + (rng() - 0.5) * 0.35);
    const sc = 0.65 + rng() * 0.85;
    dummy.scale.set(sc, sc * (0.8 + rng() * 0.6), sc);
    dummy.updateMatrix();
    crysInst.setMatrixAt(c, dummy.matrix);
  }
  crysInst.instanceMatrix.needsUpdate = true;
  crysInst.name = 'A56-left-wall-crystals';
  layer.add(crysInst);

  // 3. Fallen Slate Scree Shards along Left Wall Base (-X)
  const shardCount = lod === 1 ? 10 : 20;
  const shardGeo = new THREE.TetrahedronGeometry(0.14, 0);
  shardGeo.scale(1.4, 0.45, 1.1);
  const shardInst = new THREE.InstancedMesh(shardGeo, rockMaterial, shardCount);

  for (let s = 0; s < shardCount; s++) {
    const zPos = -halfL + 0.25 + rng() * (wallLength - 0.5);
    const slopeY = (halfL - zPos) * slopeTan;
    const xPos = -halfW + 0.14 + rng() * 0.38;

    dummy.position.set(xPos, slopeY + 0.04, zPos);
    dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    const sc = 0.6 + rng() * 0.9;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    shardInst.setMatrixAt(s, dummy.matrix);
  }
  shardInst.instanceMatrix.needsUpdate = true;
  shardInst.name = 'A56-scree-shards';
  layer.add(shardInst);
}

// =========================================================================
// 9. EFFECTS LAYER (DAYLIGHT DUST MOTES)
// =========================================================================
function rebuildEffectsLayer(THREE, state, layer, lod) {
  if (lod === 2) return;

  const { entranceWidth, wallLength, wallHeight, archRatio, slopeFollow } = state.params;
  const rng = createRng(state.seed + 509);
  const halfL = wallLength * 0.5;
  const crownH = wallHeight * archRatio;
  const slopeTan = Math.tan(degToRad(slopeFollow));

  const moteCount = 60;
  const pos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const z = halfL - rng() * Math.min(2.2, wallLength * 0.55);
    const slopeY = (halfL - z) * slopeTan;
    pos[i * 3] = (rng() - 0.5) * (entranceWidth * 0.85);
    pos[i * 3 + 1] = slopeY + 0.25 + rng() * (crownH * 0.78);
    pos[i * 3 + 2] = z;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xfef3c7, size: 0.04, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.name = 'DaylightDustMotes';
  layer.add(motes);
}

// =========================================================================
// 10. COLLISION / NAVMESH LAYER
// =========================================================================
function rebuildCollisionAndNavmesh(THREE, state, layer) {
  const { entranceWidth, wallLength, wallHeight, archRatio, thickness, slopeFollow } = state.params;
  const halfW = entranceWidth * 0.5;
  const halfL = wallLength * 0.5;
  const crownH = wallHeight * archRatio;
  const slopeTan = Math.tan(degToRad(slopeFollow));
  const hidden = () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });

  const addColliderBox = (name, w, h, d, x, y, z, tiltX = 0) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hidden());
    box.name = name;
    box.position.set(x, y, z);
    box.rotation.x = tiltX;
    box.userData.role = 'collider';
    layer.add(box);
  };

  const midSlopeY = halfL * slopeTan;
  const tiltRad = -Math.atan(slopeTan);

  // 1. Left Wall Solid Rock Collider (-X)
  const leftWallW = thickness * 1.65;
  addColliderBox('A56-left-wall-collider', leftWallW, wallHeight, wallLength, -(halfW + leftWallW * 0.5), wallHeight * 0.5 + midSlopeY, 0, tiltRad);

  // 2. Right Jamb Solid Rock Collider (+X)
  addColliderBox('A56-right-jamb-collider', thickness, wallHeight, wallLength, halfW + thickness * 0.5, wallHeight * 0.5 + midSlopeY, 0, tiltRad);

  // 3. Overhead Arch Crown Rock Collider (Leaves exact clear crown height unobstructed!)
  const lintelH = Math.max(0.25, wallHeight - crownH);
  addColliderBox('A56-arch-crown-collider', entranceWidth + thickness * 2.65, lintelH, wallLength, -thickness * 0.325, crownH + lintelH * 0.5 + midSlopeY, 0, tiltRad);

  // 4. Walkable Interior Navmesh Corridor Plane (follows slopeFollow angle!)
  const navW = Math.max(1.2, entranceWidth - 0.35);
  const slopeHypotenuse = wallLength / Math.cos(degToRad(slopeFollow));
  const navGeo = new THREE.PlaneGeometry(navW, slopeHypotenuse + 1.6);
  navGeo.rotateX(-Math.PI / 2);
  const navMesh = new THREE.Mesh(navGeo, hidden());
  navMesh.name = 'A56-walk-in-navmesh-corridor';
  navMesh.position.set(0, midSlopeY + 0.02, 0);
  navMesh.rotation.x = tiltRad;
  navMesh.userData = { role: 'walkable-collider', groundProxy: true };
  layer.add(navMesh);
}

// =========================================================================
// 11. CONNECTED A58 FLOOR THRESHOLD & A57 RIGHT-WALL SEAM (as sockets)
// =========================================================================
function addConnectedSockets(THREE, state, sockets, baseY = 0) {
  if (!sockets) return;
  const { entranceWidth, wallLength, wallHeight, thickness, slopeFollow } = state.params;
  const halfW = entranceWidth * 0.5;
  const halfL = wallLength * 0.5;
  const slopeTan = Math.tan(degToRad(slopeFollow));
  // Sockets are read as direct children in module space: apply the orientation here.
  const yaw = degToRad(state.params.orientation), c = Math.cos(yaw), s = Math.sin(yaw);
  const add = (name, position, metadata) => {
    const socket = new THREE.Object3D();
    socket.name = name;
    socket.position.set(position[0] * c + position[2] * s, position[1] + baseY, -position[0] * s + position[2] * c);
    socket.userData = { moduleId: 'A56', ...metadata };
    sockets.add(socket);
  };
  add('a58-floor-threshold', [0, halfL * slopeTan, 0], {
    role: 'seam', neighbour: 'A58', size: [entranceWidth, wallLength], slopeDeg: slopeFollow,
  });
  add('a57-right-wall-seam', [halfW + thickness, wallHeight * 0.5 + halfL * slopeTan, 0], {
    role: 'seam', neighbour: 'A57', planeX: halfW + thickness, size: [wallLength, wallHeight],
  });
  add('daylight-mouth', [0, 0, halfL], { role: 'entrance', facing: '+Z' });
  add('cavern-interior', [0, wallLength * slopeTan, -halfL], { role: 'interior', facing: '-Z' });
}

// =========================================================================
// 13. PROTECTED ANCHOR & ACCEPTANCE CHECKS (source sections 13-14, no UI)
// =========================================================================
export function checkA56Anchors(state, metrics) {
  const seamDeltaMm = Math.abs(state.params.wallLength - A56_PROTECTED_ANCHORS.modularWallLength) * 1000;
  const widthOk = metrics.clearMouthWidth >= A56_PROTECTED_ANCHORS.minEntranceClearWidth - 0.15;
  const crownOk = metrics.crownClearance >= A56_PROTECTED_ANCHORS.minArchCrownHeight;
  // Walk test: 0.56 m wide x 1.85 m tall capsule through the mouth.
  const fitsWidth = metrics.clearMouthWidth >= 0.56 + 0.40;
  const fitsHeight = metrics.crownClearance >= 1.85 + 0.25;
  return {
    seamDeltaMm,
    anchorsPass: widthOk && crownOk,
    walkPass: fitsWidth && fitsHeight && metrics.interiorNormalCheckPassed,
    normalsPass: metrics.interiorNormalCheckPassed,
  };
}

/**
 * Build the owner's A56 into `render` (geometry, scatter, effects), `collision`
 * (solid boxes + walkable corridor) and `sockets`. Returns state and metrics.
 */
export function buildA56CaveEntrance(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA56State(input);
  const lod = [0, 1, 2].includes(Number(options.lod)) ? Number(options.lod) : 0;
  const baseY = Number(options.baseY) || 0;
  const oriented = new THREE.Group();
  oriented.name = state.assetId;
  oriented.position.y = baseY;
  oriented.rotation.y = degToRad(state.params.orientation);
  render.add(oriented);
  const collisionOriented = new THREE.Group();
  collisionOriented.position.y = baseY;
  collisionOriented.rotation.y = oriented.rotation.y;
  collision.add(collisionOriented);

  const { tAlb, tRgh, tBmp } = caveTextures(THREE, state);
  const rockMaterial = new THREE.MeshStandardMaterial({
    map: tAlb, roughnessMap: tRgh, bumpMap: tBmp, bumpScale: 0.045,
    roughness: 1.0, metalness: 0.06, vertexColors: true, flatShading: true, side: THREE.FrontSide,
  });

  let cave = { caveMesh: null, innerRings: null, metrics: null };
  if (state.layers.geometry) {
    const geometry = new THREE.Group();
    geometry.name = 'geometry';
    oriented.add(geometry);
    cave = rebuildGeometryLayer(THREE, state, geometry, rockMaterial, lod);
    applyPigmentColorsToMesh(THREE, state, cave.caveMesh, rockMaterial, tAlb);
  }
  if (state.layers.scatter) {
    const scatter = new THREE.Group();
    scatter.name = 'scatter';
    oriented.add(scatter);
    rebuildScatterLayer(THREE, state, scatter, cave, rockMaterial, lod);
  }
  if (state.layers.effects && options.effects !== false) {
    const effects = new THREE.Group();
    effects.name = 'effects';
    oriented.add(effects);
    rebuildEffectsLayer(THREE, state, effects, lod);
  }
  if (state.layers.collision) rebuildCollisionAndNavmesh(THREE, state, collisionOriented);
  addConnectedSockets(THREE, state, sockets, baseY);
  const checks = cave.metrics ? checkA56Anchors(state, cave.metrics) : null;
  return { state, metrics: cave.metrics, checks };
}
