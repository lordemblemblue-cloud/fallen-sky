// A53 Town House & Roof Kit — the owner's module, ported from
// a53_town_house_and_roof_kit.html (sections 1, 2, 4, 6-10 and 12). The build
// code is copied as written. Changes, all needed to run it in the game:
//   - state and materials are per instance (the page had one global `state`
//     and shared materials), so one module makes a whole street;
//   - the wall / roof / timber textures use the same per-pixel code in
//     DataTextures (rows bottom-up like the flipped canvas), cached per look;
//   - collision is the page's compound wall set: the front piers either side of
//     the 1.10 x 2.15 m doorway, the door header, the back wall and both side
//     walls. The interior floor and planks are ground. Kept as on the page and
//     noted for the owner: the hearth, buttresses and chimney are not in that
//     set, so they can be walked through; the loft steps are not ground (with
//     the game's 1.1 m step-up they would lift the player into the tie beams).
//     Roof navmesh, door gauge, capsule probe, neighbour party wall and CAD
//     guides are inspection-only; the door and the party-wall seam are sockets.

const lerp = (x, y, t) => (1 - t) * x + t * y; // THREE.MathUtils.lerp
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const degToRad = (degrees) => degrees * (Math.PI / 180);

// =========================================================================
// 1. DETERMINISTIC PRNG & PROCEDURAL 2D NOISE (A53's own constants)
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
  const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 0.019) * 43758.5453123;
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
    val += valueNoise2D(x * freq, y * freq, seed + i * 83) * amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

// =========================================================================
// 2. CONTRACT STATE, SOURCE-LOCKED ANCHORS & PRESETS
// =========================================================================
export const A53_LANDMARK_ANCHORS = Object.freeze({
  widthMeters: 6.0,
  depthMeters: 8.0,
  doorMinWidth: 1.10,
  doorMinHeight: 2.15,
  maxSafeRoofPitchDeg: 35.0,
  maxSafeRoofDamagePct: 45,
});

const DEFAULT_STATE = {
  moduleId: 'A53',
  assetId: 'A53_TOWNHOUSE_01',
  seed: 53042,
  realityMode: 'A', // 'A' = Intact/Repaired, 'B' = Burned/Ash
  roofLifted: false,
  params: {
    width: 6.0,                     // 4.0 - 10.0 m
    depth: 8.0,                     // 4.0 - 10.0 m
    wallHeight: 3.8,                // 3.0 - 6.0 m
    wallModule: 'timber_limestone', // 'timber_limestone' | 'arcade_plinth' | 'buttress_fortified' | 'chimney_hearth'
    doorPos: -0.25,                 // -1.0 to +1.0 along the front facade
    windowCount: 3,                 // 1 - 5
    windowOffset: 0.0,              // -0.60 to +0.60
    roofPitch: 32,                  // 18 - 52 degrees
    damage: 10,                     // 0 - 100 % (0-25 intact, 26-55 repaired, 56-100 burned)
    variation: 0.35,                // 0.00 - 1.00
  },
  material: { roofCladding: 'slate', weathering: 0.20, swatch: 'warm_limestone' },
  layers: { pigment: true, geometry: true, scatter: true, effects: true, collision: true },
};

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const A53_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULT_STATE)));

export const A53_PRESET_VARIANTS = deepFreeze({
  merchant_house: JSON.parse(JSON.stringify(DEFAULT_STATE)),
  repaired_atelier: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A53_REPAIRED_ATELIER_02', seed: 61820, realityMode: 'A',
    params: { width: 6.0, depth: 8.0, wallHeight: 4.2, wallModule: 'arcade_plinth', doorPos: 0.0, windowCount: 4, windowOffset: 0.0, roofPitch: 30, damage: 38, variation: 0.45 },
    material: { roofCladding: 'clay', weathering: 0.32, swatch: 'chalk_ashlar' },
  },
  burned_ruin: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A53_BURNED_QUARTER_03', seed: 77419, realityMode: 'B',
    params: { width: 6.0, depth: 8.0, wallHeight: 3.8, wallModule: 'chimney_hearth', doorPos: -0.25, windowCount: 3, windowOffset: 0.0, roofPitch: 32, damage: 84, variation: 0.65 },
    material: { roofCladding: 'slate', weathering: 0.92, swatch: 'charred_soot' },
  },
  compact_cottage: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A53_ROWHOUSE_04', seed: 29104, realityMode: 'A',
    params: { width: 4.5, depth: 6.0, wallHeight: 3.4, wallModule: 'buttress_fortified', doorPos: 0.25, windowCount: 2, windowOffset: -0.1, roofPitch: 38, damage: 12, variation: 0.28 },
    material: { roofCladding: 'clay', weathering: 0.15, swatch: 'river_stone' },
  },
});

export const A53_SWATCH_PALETTES = deepFreeze({
  warm_limestone: { stone: '#b8ad96', mortar: '#6e6556', timber: '#4a3525', repair: '#d6ccb8', char: '#181617' },
  chalk_ashlar: { stone: '#c7c5bc', mortar: '#7b7a72', timber: '#5c4332', repair: '#e2e0d8', char: '#191819' },
  river_stone: { stone: '#7a8288', mortar: '#3b4248', timber: '#2b2522', repair: '#9ca3af', char: '#121316' },
  charred_soot: { stone: '#494542', mortar: '#242120', timber: '#1c1817', repair: '#6e675f', char: '#0d0c0d' },
});

const PARAM_BOUNDS = {
  width: [4, 10], depth: [4, 10], wallHeight: [3, 6], doorPos: [-1, 1], windowCount: [1, 5], windowOffset: [-0.6, 0.6],
  roofPitch: [18, 52], damage: [0, 100], variation: [0, 1],
};
const WALL_MODULES = ['timber_limestone', 'arcade_plinth', 'buttress_fortified', 'chimney_hearth'];

/** Full A53 state: default, then preset (`preset`), then explicit values, clamped like the page's sliders. */
export function resolveA53State(input = {}) {
  const preset = A53_PRESET_VARIANTS[input.preset] || A53_PRESET_VARIANTS.merchant_house;
  const state = JSON.parse(JSON.stringify(preset));
  state.preset = A53_PRESET_VARIANTS[input.preset] ? input.preset : 'merchant_house';
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if (input.realityMode === 'A' || input.realityMode === 'B') state.realityMode = input.realityMode;
  if (typeof input.roofLifted === 'boolean') state.roofLifted = input.roofLifted;
  Object.assign(state.params, input.params || {});
  Object.assign(state.material, input.material || {});
  Object.assign(state.layers, input.layers || {});
  for (const [key, [lo, hi]] of Object.entries(PARAM_BOUNDS)) {
    const n = Number(state.params[key]);
    state.params[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.params[key];
  }
  state.params.windowCount = Math.round(state.params.windowCount);
  if (!WALL_MODULES.includes(state.params.wallModule)) state.params.wallModule = preset.params.wallModule;
  const w = Number(state.material.weathering);
  state.material.weathering = Number.isFinite(w) ? clamp(w, 0, 1) : preset.material.weathering;
  if (!['slate', 'clay'].includes(state.material.roofCladding)) state.material.roofCladding = preset.material.roofCladding;
  if (!A53_SWATCH_PALETTES[state.material.swatch]) state.material.swatch = preset.material.swatch;
  return state;
}

// =========================================================================
// 4. PROCEDURAL TEXTURES (LIMESTONE, SLATE / CLAY, TIMBER) AS DATATEXTURES
// =========================================================================
const texSize = 256;
const textureCache = new Map();

function makeTexture(THREE, data, srgb) {
  const texture = new THREE.DataTexture(data, texSize, texSize, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  if (srgb && THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function materialTextures(THREE, state) {
  const key = [state.material.swatch, state.material.weathering, state.material.roofCladding, state.seed].join('|');
  if (textureCache.has(key)) return textureCache.get(key);
  const pal = A53_SWATCH_PALETTES[state.material.swatch];
  const weather = state.material.weathering; // 0 = intact / repaired, 1 = heavy soot char
  const isClay = state.material.roofCladding === 'clay';
  const set = () => ({ a: new Uint8Array(texSize * texSize * 4), r: new Uint8Array(texSize * texSize * 4), b: new Uint8Array(texSize * texSize * 4) });
  const wall = set(), roof = set(), timber = set();
  const put = (target, x, y, ar, ag, ab, rough, bump) => {
    const idx = ((texSize - 1 - y) * texSize + x) * 4; // canvas rows, shown flipped
    target.a[idx] = ar; target.a[idx + 1] = ag; target.a[idx + 2] = ab; target.a[idx + 3] = 255;
    target.r[idx] = target.r[idx + 1] = target.r[idx + 2] = rough; target.r[idx + 3] = 255;
    target.b[idx] = target.b[idx + 1] = target.b[idx + 2] = bump; target.b[idx + 3] = 255;
  };

  // 1. Limestone ashlar + repair patches vs charred soot streaks
  {
    const cStone = new THREE.Color(pal.stone);
    const cMortar = new THREE.Color(pal.mortar);
    const cRepair = new THREE.Color(pal.repair);
    const cChar = new THREE.Color(pal.char);
    const tmp = new THREE.Color();
    const rows = 8;
    const cols = 4;
    const rowH = texSize / rows;
    const colW = texSize / cols;
    for (let y = 0; y < texSize; y++) {
      const rowIdx = Math.floor(y / rowH);
      const localY = y % rowH;
      const isHorizJoint = localY < 2.5 || localY > rowH - 1.5;
      const stagger = (rowIdx % 2) * (colW * 0.5);
      for (let x = 0; x < texSize; x++) {
        const sx = (x + stagger) % texSize;
        const colIdx = Math.floor(sx / colW);
        const localX = sx % colW;
        const isVertJoint = localX < 2.5 || localX > colW - 1.5;
        const blockHash = hash2D(colIdx, rowIdx, state.seed);
        const grain = fbm2D((x / texSize) * 10, (y / texSize) * 10, state.seed, 3);
        const sootNoise = fbm2D((x / texSize) * 4, (y / texSize) * 2.2, state.seed + 55, 3);
        if (isHorizJoint || isVertJoint) {
          tmp.copy(cMortar).multiplyScalar(0.85 + grain * 0.3);
        } else {
          tmp.copy(cStone).multiplyScalar(0.84 + blockHash * 0.22 + (grain - 0.5) * 0.16);
          if (blockHash > 0.76 && weather < 0.65) tmp.lerp(cRepair, 0.55);
        }
        const sootFactor = clamp((weather * 1.25 + sootNoise * 0.55 - 0.45), 0, 0.94);
        if (sootFactor > 0.01) tmp.lerp(cChar, sootFactor);
        const roughByte = Math.round(clamp(0.72 + grain * 0.22 + sootFactor * 0.15, 0.2, 1.0) * 255);
        const bumpByte = (isHorizJoint || isVertJoint) ? 45 : Math.round(145 + grain * 95);
        put(wall, x, y, Math.round(tmp.r * 255), Math.round(tmp.g * 255), Math.round(tmp.b * 255), roughByte, bumpByte);
      }
    }
  }

  // 2. Slate shingles vs clay terracotta roof tiles
  {
    const cBase = new THREE.Color(isClay ? '#9e472a' : '#394452');
    const cHighlight = new THREE.Color(isClay ? '#c2613e' : '#536275');
    const cShadow = new THREE.Color(isClay ? '#4d2012' : '#1b222b');
    const cRepairTile = new THREE.Color(isClay ? '#d47a55' : '#68798f');
    const cChar = new THREE.Color('#121112');
    const tmp = new THREE.Color();
    const courses = 10;
    const tilesPerCourse = 8;
    const courseH = texSize / courses;
    const tileW = texSize / tilesPerCourse;
    for (let y = 0; y < texSize; y++) {
      const cIdx = Math.floor(y / courseH);
      const ly = (y % courseH) / courseH; // 0 top, 1 bottom lip
      const stagger = (cIdx % 2) * (tileW * 0.5);
      for (let x = 0; x < texSize; x++) {
        const sx = (x + stagger) % texSize;
        const tIdx = Math.floor(sx / tileW);
        const lx = (sx % tileW) / tileW;
        const tHash = hash2D(tIdx, cIdx, state.seed + 19);
        const grain = fbm2D((x / texSize) * 12, (y / texSize) * 12, state.seed + 29, 2);
        const barrel = isClay ? Math.sin(lx * Math.PI) : 0.5;
        tmp.copy(cBase).lerp(cHighlight, barrel * 0.45 + (tHash - 0.5) * 0.25);
        if (ly > 0.86 || lx < 0.06 || lx > 0.94) tmp.lerp(cShadow, 0.72);
        if (tHash > 0.82 && weather < 0.55) tmp.lerp(cRepairTile, 0.65);
        const soot = clamp(weather * 1.15 + grain * 0.35 - 0.35, 0, 0.92);
        if (soot > 0.01) tmp.lerp(cChar, soot);
        const rVal = isClay ? 0.55 : 0.45;
        const rByte = Math.round(clamp(rVal + grain * 0.25 + soot * 0.3, 0.15, 1.0) * 255);
        const bByte = ly > 0.86 ? 40 : Math.round(120 + barrel * 110);
        put(roof, x, y, Math.round(tmp.r * 255), Math.round(tmp.g * 255), Math.round(tmp.b * 255), rByte, bByte);
      }
    }
  }

  // 3. Weathered timber grain & charred bark
  {
    const cWood = new THREE.Color(pal.timber);
    const cGrain = new THREE.Color(pal.timber).multiplyScalar(0.55);
    const cChar = new THREE.Color('#100e0f');
    const tmp = new THREE.Color();
    for (let y = 0; y < texSize; y++) {
      for (let x = 0; x < texSize; x++) {
        const streak = fbm2D((x / texSize) * 3.0, (y / texSize) * 18.0, state.seed + 71, 3);
        tmp.copy(cWood).lerp(cGrain, streak * 0.75);
        const soot = clamp(weather * 1.2 + streak * 0.25 - 0.2, 0, 0.95);
        tmp.lerp(cChar, soot);
        const rByte = Math.round(clamp(0.68 + streak * 0.25, 0.2, 1.0) * 255);
        const bByte = Math.round(90 + streak * 140);
        put(timber, x, y, Math.round(tmp.r * 255), Math.round(tmp.g * 255), Math.round(tmp.b * 255), rByte, bByte);
      }
    }
  }

  const tex = (s) => ({ tAlb: makeTexture(THREE, s.a, true), tRgh: makeTexture(THREE, s.r, false), tBmp: makeTexture(THREE, s.b, false) });
  const textures = { wallTex: tex(wall), roofTex: tex(roof), timberTex: tex(timber) };
  textureCache.set(key, textures);
  return textures;
}

// =========================================================================
// 6. GEOMETRY HELPERS & OPENING SOLVER (DOOR + WINDOWS)
// =========================================================================
function addBox(THREE, parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

/** Door centre (the 1.10 x 2.15 m doorway never overlaps a corner post) and window slots, as on the page. */
export function computeOpenings(params) {
  const { width, depth, wallHeight, doorPos, windowCount, windowOffset } = params;
  const doorW = A53_LANDMARK_ANCHORS.doorMinWidth;
  const doorH = Math.min(A53_LANDMARK_ANCHORS.doorMinHeight, wallHeight - 0.45);
  const maxDoorCenter = Math.max(0.1, (width * 0.5) - 0.35 - (doorW * 0.5));
  const doorCenterX = clamp(doorPos * maxDoorCenter, -maxDoorCenter, maxDoorCenter);

  const frontWindows = [];
  const sideWindows = [];
  const winW = 0.78;
  const winH = 1.05;
  const groundWinY = 1.55;
  const upperWinY = wallHeight > 4.2 ? wallHeight - 1.25 : groundWinY;

  const candidateSlots = [-0.65, -0.22, 0.22, 0.65].map((f) => f * (width * 0.5 - 0.65) + windowOffset * 0.6);
  for (const cx of candidateSlots) {
    if (frontWindows.length >= Math.min(2, windowCount)) break;
    const clampedX = clamp(cx, -width * 0.5 + 0.65, width * 0.5 - 0.65);
    if (Math.abs(clampedX - doorCenterX) > (doorW * 0.5 + winW * 0.5 + 0.22)) {
      frontWindows.push({ x: clampedX, y: groundWinY, w: winW, h: winH });
    }
  }
  const remaining = Math.max(0, windowCount - frontWindows.length);
  for (let i = 0; i < remaining; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tier = Math.floor(i / 2);
    const zPos = clamp((tier === 0 ? -0.2 : 0.25) * depth + windowOffset * 0.8, -depth * 0.5 + 0.9, depth * 0.5 - 0.9);
    sideWindows.push({ side, z: zPos, y: upperWinY, w: winW, h: winH });
  }
  return { doorW, doorH, doorCenterX, frontWindows, sideWindows };
}

// =========================================================================
// 7. GEOMETRY LAYER (WALLS, INDEPENDENT INTERIOR, INDEPENDENT ROOF)
// =========================================================================
function buildGeometry(THREE, state, subGroups, mats, lod) {
  const { wallMaterial, timberMaterial, roofMaterial, windowGlassMaterial } = mats;
  const box = (parent, ...args) => addBox(THREE, parent, ...args);
  const { width, depth, wallHeight, wallModule, roofPitch, damage, variation } = state.params;
  const rng = createRng(state.seed + 101);
  const openings = computeOpenings(state.params);
  const wallThick = 0.28;
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const frontZ = halfD - wallThick * 0.5;
  const backZ = -halfD + wallThick * 0.5;
  const ground = [];

  // INTERIOR: stone plinth & timber plank floor
  ground.push(box(subGroups.interior, width - 0.1, 0.16, depth - 0.1, 0, 0.08, 0, wallMaterial));
  const plankCount = lod === 2 ? 4 : Math.max(6, Math.round(width * 2));
  const plankW = (width - wallThick * 2) / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const px = -halfW + wallThick + (p + 0.5) * plankW;
    const yJitter = (rng() - 0.5) * 0.008 * variation;
    ground.push(box(subGroups.interior, plankW * 0.96, 0.04, depth - wallThick * 2, px, 0.18 + yJitter, 0, timberMaterial));
  }
  // Exposed interior ceiling tie-beams
  const beamCount = lod === 2 ? 2 : Math.max(3, Math.round(depth / 2.2));
  for (let b = 0; b < beamCount; b++) {
    const bz = -halfD + 0.8 + (b / Math.max(1, beamCount - 1)) * (depth - 1.6);
    if (damage > 72 && b === Math.floor(beamCount / 2)) {
      box(subGroups.interior, width * 0.45, 0.16, 0.18, -width * 0.22, wallHeight - 0.45, bz, timberMaterial, 0, 0, -0.28);
    } else {
      box(subGroups.interior, width - 0.2, 0.16, 0.18, 0, wallHeight - 0.12, bz, timberMaterial);
    }
  }
  // Interior stone hearth & timber loft ladder along the back wall
  const hearthX = width * 0.22;
  box(subGroups.interior, 1.35, 1.45, 0.65, hearthX, 0.90, backZ + 0.35, wallMaterial);
  box(subGroups.interior, 1.50, 0.14, 0.75, hearthX, 1.66, backZ + 0.36, timberMaterial);
  const fireboxMat = new THREE.MeshBasicMaterial({ color: damage > 55 ? 0x1c1917 : 0x7c2d12 });
  box(subGroups.interior, 0.72, 0.68, 0.12, hearthX, 0.62, backZ + 0.66, fireboxMat);
  if (lod < 2) {
    const stairSteps = 6;
    const stairH = Math.min(2.6, wallHeight * 0.72);
    const stairD = Math.min(2.4, depth * 0.45);
    for (let s = 0; s < stairSteps; s++) {
      const sy = 0.22 + ((s + 1) / stairSteps) * stairH;
      const sz = -0.6 + (s / stairSteps) * stairD;
      box(subGroups.interior, 0.72, 0.08, (stairD / stairSteps) * 1.1, -halfW + 0.68, sy, sz, timberMaterial);
    }
  }

  // WALLS: front wall (+Z) segmented around the doorway & front windows
  const doorLeft = openings.doorCenterX - openings.doorW * 0.5;
  const doorRight = openings.doorCenterX + openings.doorW * 0.5;
  const leftPierW = doorLeft - (-halfW);
  if (leftPierW > 0.05) box(subGroups.walls, leftPierW, wallHeight, wallThick, -halfW + leftPierW * 0.5, wallHeight * 0.5, frontZ, wallMaterial);
  const rightPierW = halfW - doorRight;
  if (rightPierW > 0.05) box(subGroups.walls, rightPierW, wallHeight, wallThick, doorRight + rightPierW * 0.5, wallHeight * 0.5, frontZ, wallMaterial);
  const lintelH = wallHeight - openings.doorH;
  if (lintelH > 0.05) box(subGroups.walls, openings.doorW, lintelH, wallThick, openings.doorCenterX, openings.doorH + lintelH * 0.5, frontZ, wallMaterial);
  // Door jamb frame posts & header trim
  box(subGroups.walls, 0.11, openings.doorH, wallThick + 0.06, doorLeft + 0.055, openings.doorH * 0.5, frontZ, timberMaterial);
  box(subGroups.walls, 0.11, openings.doorH, wallThick + 0.06, doorRight - 0.055, openings.doorH * 0.5, frontZ, timberMaterial);
  box(subGroups.walls, openings.doorW + 0.16, 0.14, wallThick + 0.08, openings.doorCenterX, openings.doorH + 0.05, frontZ, timberMaterial);
  // Front windows: glass panes + sills / headers
  openings.frontWindows.forEach((win) => {
    box(subGroups.walls, win.w, win.h, wallThick + 0.04, win.x, win.y, frontZ, windowGlassMaterial);
    box(subGroups.walls, win.w + 0.14, 0.08, wallThick + 0.12, win.x, win.y - win.h * 0.5 - 0.03, frontZ, timberMaterial);
    box(subGroups.walls, win.w + 0.14, 0.08, wallThick + 0.12, win.x, win.y + win.h * 0.5 + 0.03, frontZ, timberMaterial);
  });
  // Back wall (-Z)
  box(subGroups.walls, width, wallHeight, wallThick, 0, wallHeight * 0.5, backZ, wallMaterial);
  // Left (-X) & right (+X) side walls (upper breach when burn damage > 65 %)
  const sideWallLen = depth - wallThick * 2;
  [-1, 1].forEach((side) => {
    const wx = side * (halfW - wallThick * 0.5);
    if (damage > 65 && side === 1) {
      const intactH = wallHeight * 0.64;
      box(subGroups.walls, wallThick, intactH, sideWallLen, wx, intactH * 0.5, 0, wallMaterial);
      box(subGroups.walls, wallThick, wallHeight - intactH, sideWallLen * 0.42, wx, intactH + (wallHeight - intactH) * 0.5, -sideWallLen * 0.28, wallMaterial);
    } else {
      box(subGroups.walls, wallThick, wallHeight, sideWallLen, wx, wallHeight * 0.5, 0, wallMaterial);
    }
  });
  openings.sideWindows.forEach((win) => {
    const wx = win.side * (halfW - wallThick * 0.5);
    box(subGroups.walls, wallThick + 0.04, win.h, win.w, wx, win.y, win.z, windowGlassMaterial);
    box(subGroups.walls, wallThick + 0.12, 0.08, win.w + 0.14, wx, win.y - win.h * 0.5 - 0.03, win.z, timberMaterial);
  });
  // Timber corner posts, horizontal girders & the wall module's features
  [[-halfW + 0.09, -halfD + 0.09], [halfW - 0.09, -halfD + 0.09], [-halfW + 0.09, halfD - 0.09], [halfW - 0.09, halfD - 0.09]].forEach(([cx, cz]) => {
    box(subGroups.walls, 0.22, wallHeight + 0.04, 0.22, cx, wallHeight * 0.5, cz, timberMaterial);
  });
  const midBeamY = wallHeight * 0.56;
  box(subGroups.walls, width + 0.08, 0.15, 0.34, 0, midBeamY, frontZ, timberMaterial);
  box(subGroups.walls, width + 0.08, 0.15, 0.34, 0, midBeamY, backZ, timberMaterial);
  box(subGroups.walls, width + 0.10, 0.16, 0.36, 0, wallHeight - 0.06, frontZ, timberMaterial);
  box(subGroups.walls, width + 0.10, 0.16, 0.36, 0, wallHeight - 0.06, backZ, timberMaterial);
  if (lod < 2) {
    if (wallModule === 'arcade_plinth') {
      box(subGroups.walls, width + 0.34, 0.18, 0.42, 0, midBeamY + 0.04, frontZ + 0.14, timberMaterial);
      const corbelCount = Math.max(3, Math.round(width / 1.4));
      for (let c = 0; c < corbelCount; c++) {
        const bx = -halfW + 0.4 + (c / Math.max(1, corbelCount - 1)) * (width - 0.8);
        if (Math.abs(bx - openings.doorCenterX) > 0.75) box(subGroups.walls, 0.14, 0.38, 0.28, bx, midBeamY - 0.20, frontZ + 0.12, timberMaterial, 0.35, 0, 0);
      }
    } else if (wallModule === 'buttress_fortified') {
      [-1, 1].forEach((sx) => {
        [-halfD * 0.65, halfD * 0.65].forEach((bz) => {
          box(subGroups.walls, 0.38, wallHeight * 0.75, 0.44, sx * (halfW + 0.12), wallHeight * 0.375, bz, wallMaterial, 0, 0, -sx * 0.08);
        });
      });
    } else if (wallModule === 'chimney_hearth') {
      const pitchRadC = degToRad(roofPitch);
      const ridgeH = wallHeight + Math.tan(pitchRadC) * halfW;
      const stackH = ridgeH + 0.85;
      box(subGroups.walls, 0.56, stackH, 0.95, halfW + 0.18, stackH * 0.5, -depth * 0.18, wallMaterial);
      box(subGroups.walls, 0.68, 0.16, 1.08, halfW + 0.18, stackH + 0.06, -depth * 0.18, timberMaterial);
    }
  }

  // ROOF: gable ends, exposed rafters, segmented cladding panels
  const pitchRad = degToRad(roofPitch);
  const eaveOverhangX = 0.38;
  const eaveOverhangZ = 0.42;
  const roofSpanHalfW = halfW + eaveOverhangX;
  const roofRiseH = Math.tan(pitchRad) * roofSpanHalfW;
  const slopeLen = roofSpanHalfW / Math.cos(pitchRad);
  const roofDepthLen = depth + eaveOverhangZ * 2;

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfW, 0);
  gableShape.lineTo(halfW, 0);
  gableShape.lineTo(0, Math.tan(pitchRad) * halfW);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: wallThick, bevelEnabled: false });
  const frontGable = new THREE.Mesh(gableGeo, wallMaterial);
  frontGable.position.set(0, wallHeight, frontZ - wallThick * 0.5);
  subGroups.roof.add(frontGable);
  const backGable = new THREE.Mesh(gableGeo, wallMaterial);
  backGable.position.set(0, wallHeight, backZ - wallThick * 0.5);
  subGroups.roof.add(backGable);

  const rafterCount = lod === 2 ? 4 : Math.max(6, Math.round(roofDepthLen / 0.95));
  for (let r = 0; r < rafterCount; r++) {
    const rz = -roofDepthLen * 0.5 + 0.25 + (r / Math.max(1, rafterCount - 1)) * (roofDepthLen - 0.5);
    const leftBroken = damage > 68 && (r % 3 === 1);
    const rightBroken = damage > 55 && (r % 2 === 0);
    if (!leftBroken) box(subGroups.roof, slopeLen, 0.12, 0.10, -roofSpanHalfW * 0.5, wallHeight + roofRiseH * 0.5 - 0.06, rz, timberMaterial, 0, 0, pitchRad);
    else box(subGroups.roof, slopeLen * 0.45, 0.12, 0.10, -roofSpanHalfW * 0.72, wallHeight + roofRiseH * 0.24 - 0.06, rz, timberMaterial, 0, 0, pitchRad);
    if (!rightBroken) box(subGroups.roof, slopeLen, 0.12, 0.10, roofSpanHalfW * 0.5, wallHeight + roofRiseH * 0.5 - 0.06, rz, timberMaterial, 0, 0, -pitchRad);
    else box(subGroups.roof, slopeLen * 0.42, 0.12, 0.10, roofSpanHalfW * 0.74, wallHeight + roofRiseH * 0.22 - 0.06, rz, timberMaterial, 0, 0, -pitchRad);
  }
  box(subGroups.roof, 0.16, 0.20, roofDepthLen, 0, wallHeight + roofRiseH - 0.04, 0, timberMaterial); // ridge beam

  const panelCols = lod === 2 ? 2 : 5;
  const panelD = roofDepthLen / panelCols;
  [-1, 1].forEach((side) => {
    const tiltZ = -side * pitchRad;
    const centerX = side * roofSpanHalfW * 0.5;
    const centerY = wallHeight + roofRiseH * 0.5 + 0.04;
    for (let c = 0; c < panelCols; c++) {
      const pz = -roofDepthLen * 0.5 + (c + 0.5) * panelD;
      const panelSeed = hash2D(c, side + 2, state.seed);
      const burnThreshold = 1.0 - (damage / 105.0);
      if (damage > 30 && panelSeed > burnThreshold) {
        const remFrac = 0.32;
        const remSpan = slopeLen * remFrac;
        const offFactor = 0.5 + (1.0 - remFrac) * 0.5;
        box(subGroups.roof, remSpan, 0.10, panelD * 0.98, side * roofSpanHalfW * offFactor, wallHeight + roofRiseH * (1.0 - offFactor) + 0.04, pz, roofMaterial, 0, 0, tiltZ);
      } else {
        const sagging = (damage > 25 && panelSeed > 0.65) ? -0.025 * variation : 0;
        box(subGroups.roof, slopeLen, 0.10, panelD * 0.99, centerX, centerY + sagging, pz, roofMaterial, 0, 0, tiltZ);
      }
    }
  });
  subGroups.roof.position.y = state.roofLifted ? 2.6 : 0.0;
  return { openings, ground };
}

// =========================================================================
// 8. SCATTER LAYER (RIDGE TILES, WINDOW BOXES OR BURNED DEBRIS, LANTERN ARM)
// =========================================================================
function buildScatter(THREE, state, layer, mats, lod) {
  if (lod === 2) return;
  const { roofMaterial, timberMaterial } = mats;
  const { width, depth, wallHeight, roofPitch, damage, variation } = state.params;
  const rng = createRng(state.seed + 303);
  const openings = computeOpenings(state.params);
  const pitchRad = degToRad(roofPitch);
  const roofSpanHalfW = width * 0.5 + 0.38;
  const roofRiseH = Math.tan(pitchRad) * roofSpanHalfW;
  const roofDepthLen = depth + 0.84;
  const roofLiftY = state.roofLifted ? 2.6 : 0.0;
  const dummy = new THREE.Object3D();

  const ridgeCount = Math.max(6, Math.round(roofDepthLen / 0.34));
  const ridgeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.32, 5, 1, false, 0, Math.PI);
  ridgeGeo.rotateX(Math.PI * 0.5);
  const ridgeInst = new THREE.InstancedMesh(ridgeGeo, roofMaterial, ridgeCount);
  ridgeInst.name = 'A53-ridge-tiles';
  let validRidge = 0;
  for (let i = 0; i < ridgeCount; i++) {
    const rz = -roofDepthLen * 0.5 + 0.2 + (i / Math.max(1, ridgeCount - 1)) * (roofDepthLen - 0.4);
    if (damage > 45 && rng() < (damage - 35) / 85) continue;
    dummy.position.set((rng() - 0.5) * 0.015 * variation, wallHeight + roofRiseH + 0.09 + roofLiftY, rz);
    dummy.rotation.set(0, 0, (rng() - 0.5) * 0.08 * variation);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ridgeInst.setMatrixAt(validRidge++, dummy.matrix);
  }
  ridgeInst.count = validRidge;
  ridgeInst.instanceMatrix.needsUpdate = true;
  layer.add(ridgeInst);

  if (damage <= 50) {
    if (openings.frontWindows.length > 0) {
      const boxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.76, 0.16, 0.20), timberMaterial, openings.frontWindows.length);
      boxInst.name = 'A53-window-boxes';
      const bushMat = new THREE.MeshStandardMaterial({ color: 0x2f5e36, roughness: 0.85, flatShading: true });
      const bushInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.12, 0), bushMat, openings.frontWindows.length * 4);
      bushInst.name = 'A53-window-greenery';
      let bIdx = 0;
      openings.frontWindows.forEach((win, idx) => {
        const wy = win.y - win.h * 0.5 - 0.11;
        const wz = depth * 0.5 + 0.12;
        dummy.position.set(win.x, wy, wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        boxInst.setMatrixAt(idx, dummy.matrix);
        for (let k = 0; k < 4; k++) {
          dummy.position.set(win.x - 0.26 + k * 0.17, wy + 0.12, wz + (rng() - 0.5) * 0.04);
          dummy.rotation.set(rng(), rng(), rng());
          const sc = 0.8 + rng() * 0.45;
          dummy.scale.set(sc, sc * 0.85, sc);
          dummy.updateMatrix();
          bushInst.setMatrixAt(bIdx++, dummy.matrix);
        }
      });
      boxInst.instanceMatrix.needsUpdate = true;
      bushInst.instanceMatrix.needsUpdate = true;
      layer.add(boxInst, bushInst);
    }
  } else {
    const debrisCount = Math.min(48, Math.round((damage - 40) * 0.75));
    const debrisInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.65, 0.06, 0.09), timberMaterial, debrisCount);
    debrisInst.name = 'A53-burned-debris';
    for (let d = 0; d < debrisCount; d++) {
      const dx = (rng() - 0.5) * (width - 0.9);
      const dz = (rng() - 0.5) * (depth - 0.9);
      dummy.position.set(dx, 0.23 + rng() * 0.05, dz);
      dummy.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI * 2, (rng() - 0.5) * 0.35);
      const sc = 0.5 + rng() * 1.1;
      dummy.scale.set(sc, 1, 0.8 + rng() * 0.6);
      dummy.updateMatrix();
      debrisInst.setMatrixAt(d, dummy.matrix);
    }
    debrisInst.instanceMatrix.needsUpdate = true;
    layer.add(debrisInst);
  }

  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.06), timberMaterial);
  armMesh.name = 'A53-lantern-arm';
  armMesh.position.set(width * 0.5 + 0.18, Math.min(wallHeight - 0.4, 2.75), depth * 0.5 - 0.12);
  layer.add(armMesh);
}

// =========================================================================
// 9. EFFECTS LAYER (WARM LANTERN GLOW VS SMOLDERING ASH MOTES)
// =========================================================================
function buildEffects(THREE, state, layer, mats, lod) {
  if (lod === 2) return;
  const { width, depth, wallHeight, damage } = state.params;
  const rng = createRng(state.seed + 505);
  if (damage <= 50) {
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 });
    const lanternMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), lanternMat);
    lanternMesh.name = 'A53-lantern-glow';
    lanternMesh.position.set(width * 0.5 + 0.34, Math.min(wallHeight - 0.58, 2.57), depth * 0.5 - 0.12);
    layer.add(lanternMesh);
    mats.windowGlassMaterial.emissive.setHex(0xf59e0b);
    mats.windowGlassMaterial.emissiveIntensity = 0.52;
  } else {
    mats.windowGlassMaterial.emissive.setHex(0x9a3412);
    mats.windowGlassMaterial.emissiveIntensity = 0.18;
    const moteCount = 65;
    const pos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      pos[i * 3] = (rng() - 0.5) * (width - 0.5);
      pos[i * 3 + 1] = 0.35 + rng() * (wallHeight + 1.4);
      pos[i * 3 + 2] = (rng() - 0.5) * (depth - 0.5);
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const moteMat = new THREE.PointsMaterial({ color: 0xf97316, size: 0.045, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false });
    const motes = new THREE.Points(moteGeo, moteMat);
    motes.name = 'AshMotes';
    layer.add(motes);
  }
}

// =========================================================================
// 10. COLLISION (the page's compound wall boxes) & SAFETY CHECKS
// =========================================================================
export function a53WallColliders(params) {
  const { width, depth, wallHeight } = params;
  const openings = computeOpenings(params);
  const wallThick = 0.30;
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const frontZ = halfD - wallThick * 0.5;
  const boxes = [];
  const add = (name, w, h, d, x, y, z) => boxes.push({ name, size: [w, h, d], center: [x, y, z] });
  const doorLeft = openings.doorCenterX - openings.doorW * 0.5;
  const doorRight = openings.doorCenterX + openings.doorW * 0.5;
  if (doorLeft - (-halfW) > 0.05) {
    const lw = doorLeft + halfW;
    add('A53-front-left-pier', lw, wallHeight, wallThick, -halfW + lw * 0.5, wallHeight * 0.5, frontZ);
  }
  if (halfW - doorRight > 0.05) {
    const rw = halfW - doorRight;
    add('A53-front-right-pier', rw, wallHeight, wallThick, doorRight + rw * 0.5, wallHeight * 0.5, frontZ);
  }
  if (wallHeight - openings.doorH > 0.05) {
    const hh = wallHeight - openings.doorH;
    add('A53-door-header', openings.doorW, hh, wallThick, openings.doorCenterX, openings.doorH + hh * 0.5, frontZ);
  }
  add('A53-back-wall', width, wallHeight, wallThick, 0, wallHeight * 0.5, -halfD + wallThick * 0.5);
  add('A53-left-wall', wallThick, wallHeight, depth - wallThick * 2, -halfW + wallThick * 0.5, wallHeight * 0.5, 0);
  add('A53-right-wall', wallThick, wallHeight, depth - wallThick * 2, halfW - wallThick * 0.5, wallHeight * 0.5, 0);
  return boxes;
}

export function checkA53House(state) {
  const openings = computeOpenings(state.params);
  return {
    doorClearWidth: openings.doorW,
    doorClearHeight: openings.doorH,
    doorPass: openings.doorW >= A53_LANDMARK_ANCHORS.doorMinWidth && openings.doorH >= Math.min(A53_LANDMARK_ANCHORS.doorMinHeight, state.params.wallHeight - 0.45),
    roofSafePass: state.params.roofPitch <= A53_LANDMARK_ANCHORS.maxSafeRoofPitchDeg && state.params.damage <= A53_LANDMARK_ANCHORS.maxSafeRoofDamagePct,
    realityMode: state.realityMode,
  };
}

/** Build the owner's A53 into render / collision / sockets. Front door faces +Z. */
export function buildA53TownHouse(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA53State(input);
  const lod = [0, 1, 2].includes(Number(options.lod)) ? Number(options.lod) : 0;
  const baseY = Number(options.baseY) || 0;

  const assetRoot = new THREE.Group();
  assetRoot.name = state.assetId;
  assetRoot.position.y = baseY;
  render.add(assetRoot);
  const layers = { geometry: new THREE.Group(), scatter: new THREE.Group(), effects: new THREE.Group() };
  for (const [key, layer] of Object.entries(layers)) {
    layer.name = 'Layer_' + key[0].toUpperCase() + key.slice(1);
    layer.visible = state.layers[key] !== false && !(key === 'effects' && options.effects === false);
    assetRoot.add(layer);
  }
  const subGroups = { walls: new THREE.Group(), interior: new THREE.Group(), roof: new THREE.Group() };
  subGroups.walls.name = 'WallsAssembly';
  subGroups.interior.name = 'IndependentInteriorAssembly';
  subGroups.roof.name = 'IndependentRoofAssembly';
  layers.geometry.add(subGroups.walls, subGroups.interior, subGroups.roof);

  const { wallTex, roofTex, timberTex } = materialTextures(THREE, state);
  const pigment = state.layers.pigment !== false;
  const mats = {
    wallMaterial: new THREE.MeshStandardMaterial({ map: pigment ? wallTex.tAlb : null, roughnessMap: wallTex.tRgh, bumpMap: wallTex.tBmp, bumpScale: 0.03, roughness: 1.0, metalness: 0.04, flatShading: true }),
    roofMaterial: new THREE.MeshStandardMaterial({ map: pigment ? roofTex.tAlb : null, roughnessMap: roofTex.tRgh, bumpMap: roofTex.tBmp, bumpScale: 0.04, roughness: 1.0, metalness: 0.08, flatShading: true }),
    timberMaterial: new THREE.MeshStandardMaterial({ map: pigment ? timberTex.tAlb : null, roughnessMap: timberTex.tRgh, bumpMap: timberTex.tBmp, bumpScale: 0.025, roughness: 1.0, metalness: 0.04, flatShading: true }),
    windowGlassMaterial: new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: new THREE.Color(0xf59e0b), emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.1 }),
  };

  const built = buildGeometry(THREE, state, subGroups, mats, lod);
  buildScatter(THREE, state, layers.scatter, mats, lod);
  buildEffects(THREE, state, layers.effects, mats, lod);
  for (const mesh of built.ground) mesh.userData.role = 'walkable-surface';

  if (state.layers.collision !== false && collision) {
    const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
    for (const spec of a53WallColliders(state.params)) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...spec.size), hidden);
      mesh.name = spec.name;
      mesh.position.set(spec.center[0], spec.center[1] + baseY, spec.center[2]);
      mesh.userData = { role: 'collider' };
      collision.add(mesh);
    }
  }

  if (sockets) {
    const add = (name, x, y, z, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.set(x, y + baseY, z);
      socket.userData = { moduleId: 'A53', ...metadata };
      sockets.add(socket);
    };
    add('front-door', built.openings.doorCenterX, 0, state.params.depth * 0.5, { role: 'door', width: built.openings.doorW, height: built.openings.doorH, facing: '+Z' });
    add('party-wall-seam', -state.params.width * 0.5, 0, 0, { role: 'seam', neighbour: 'adjacent A53', direction: '-X' });
    add('lantern-bracket', state.params.width * 0.5 + 0.34, Math.min(state.params.wallHeight - 0.58, 2.57), state.params.depth * 0.5 - 0.12, { role: 'light-anchor' });
  }

  return { state, openings: built.openings, colliders: a53WallColliders(state.params), checks: checkA53House(state) };
}
