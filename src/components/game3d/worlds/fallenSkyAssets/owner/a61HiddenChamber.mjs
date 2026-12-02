// A61 Hidden Chamber & Secret Opening — the owner's module, ported from
// a61_hidden_chamber_and_secret_opening.html (sections 1, 2, 4, 6-10, 13 and
// the acceptance checks of 15). The build code is copied as written. Changes,
// all needed to run it in the game:
//   - state and the stone material are per instance (the page had one global
//     `state`); the mineral textures use the same per-pixel code in
//     DataTextures (rows bottom-up like the flipped canvas), cached per look;
//   - the ceiling slab is drawn by default: the page's `cutawayCeiling: true`
//     is its top-down inspection view (the flag still works);
//   - collision: the page's collision layer is outlines and trigger volumes
//     (envelope box, kinematic false-wall outline, exit / checkpoint / quest
//     volumes), not solids. The solids here are the drawn pieces themselves:
//     front walls and lintel, perimeter and return walls, bypass walls and
//     roof, the false wall slab (it moves with its pivot / slide / drop rig)
//     and the checkpoint dais. Floors, sill, transition steps and the bypass
//     floor are ground. The envelope box is left out: as a solid it would be
//     an invisible wall around the whole room;
//   - the trigger volumes (reveal, quest, checkpoint, return exit) and the
//     corridor threshold become sockets; inspection-only pieces are left out
//     (capsule rig, sightline rays, CAD grid, connected-corridor outline,
//     navmesh overlay) and the sanctuary point light (scene lighting on the
//     page; the sconces and crystals glow);
//   - ONE CORRECTION (A61_RETURN_DOOR_FIX; the owner chose "Keep the fix",
//     2026-12-02): on the
//     page the return doorway is cut at the middle of whichever right-hand wall
//     segments lie near the corridor, so in all four presets the corridor cannot
//     be reached (octagonal / rectangular: doorway 1.8 / 2.2 m from it; cavern:
//     no doorway; rotunda: one half-aligned doorway and one into empty space).
//     With the fix, the doorway is the corridor's own 1.6 m band cut out of the
//     right-hand wall (lintel above), and the corridor starts at the wall (its
//     outer end stays where the page put it), so the floor runs on without a gap. Off, the page's geometry is exact;
//   - the opening: `params.revealProgress` (0 sealed … 100 open) poses the
//     false wall exactly as the page's slider does. Nothing in the game moves
//     it yet.

/** The return-doorway correction described above (on; owner 2026-12-02: "Keep the fix"); off builds the page's geometry exactly. */
export const A61_RETURN_DOOR_FIX = true;

const lerp = (x, y, t) => (1 - t) * x + t * y; // THREE.MathUtils.lerp
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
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
// 2. SHARED CONTRACT STATE, STORY ANCHORS & PRESETS
// =========================================================================
export const A61_PROTECTED_ANCHORS = Object.freeze({
  minEnvelopeSize: 4.00,
  maxEnvelopeSize: 24.00,
  minPlayerClearWidth: 1.40,
  minPlayerClearHeight: 2.20,
  corridorSeamWidth: 4.00,
  checkpointProtected: true,
  questSocketDecoupled: true,
});

const DEFAULT_STATE = {
  moduleId: 'A61',
  assetId: 'A61-CHAMBER-01',
  seed: 61804,
  lod: 0,
  anchorGuard: true,
  cutawayCeiling: true,
  params: {
    roomShape: 'octagonal',     // 'octagonal' | 'cavern' | 'rectangular' | 'rotunda'
    roomWidth: 10.0,            // 4.0 - 24.0 m
    roomDepth: 10.0,            // 4.0 - 24.0 m
    chamberHeight: 4.8,         // 3.0 - 10.0 m
    floorOffset: 0.0,           // -3.0 - +3.0 m
    falseWallMode: 'pivot',     // 'pivot' | 'slide' | 'drop'
    falseWallWidth: 2.2,        // 1.4 - 4.0 m
    falseWallThick: 0.65,       // 0.35 - 1.20 m
    revealProgress: 0,          // 0 - 100 %
    revealOffset: 1.5,          // -2.5 - +2.5 m (exterior trigger socket X)
    revealRadius: 1.1,          // 0.5 - 4.0 m
    questOffsetZ: -3.25,        // -8.0 - +2.0 m
    questRadius: 1.6,           // 0.5 - 4.0 m
    variation: 0.45,            // 0.0 - 1.0
  },
  material: {
    swatch: 'sumi_quartz',
    mineralSeam: 0.75,
    clueWear: 0.68,
    concealedEdge: 0.22,
    roughness: 0.62,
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

export const A61_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULT_STATE)));

export const A61_PRESET_VARIANTS = deepFreeze({
  octagonal_sanctuary: JSON.parse(JSON.stringify(DEFAULT_STATE)),
  vaulted_cavern: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A61-SUNKEN-CAVERN-02',
    seed: 72419,
    params: {
      roomShape: 'cavern', roomWidth: 12.0, roomDepth: 13.0, chamberHeight: 5.8, floorOffset: -1.20,
      falseWallMode: 'pivot', falseWallWidth: 2.4, falseWallThick: 0.75, revealProgress: 0, revealOffset: -1.6,
      revealRadius: 1.2, questOffsetZ: -4.0, questRadius: 1.8, variation: 0.72,
    },
    material: { swatch: 'basalt_ember', mineralSeam: 0.85, clueWear: 0.80, concealedEdge: 0.18, roughness: 0.54 },
  },
  rectangular_crypt: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A61-SLIDING-CRYPT-03',
    seed: 83912,
    params: {
      roomShape: 'rectangular', roomWidth: 8.5, roomDepth: 12.0, chamberHeight: 4.2, floorOffset: 0.60,
      falseWallMode: 'slide', falseWallWidth: 2.0, falseWallThick: 0.60, revealProgress: 0, revealOffset: 1.4,
      revealRadius: 1.0, questOffsetZ: -3.5, questRadius: 1.5, variation: 0.25,
    },
    material: { swatch: 'jade_sanctum', mineralSeam: 0.82, clueWear: 0.60, concealedEdge: 0.28, roughness: 0.66 },
  },
  circular_rotunda: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A61-MOON-ROTUNDA-04',
    seed: 94105,
    params: {
      roomShape: 'rotunda', roomWidth: 16.0, roomDepth: 16.0, chamberHeight: 7.2, floorOffset: 0.0,
      falseWallMode: 'drop', falseWallWidth: 2.8, falseWallThick: 0.80, revealProgress: 0, revealOffset: 1.8,
      revealRadius: 1.4, questOffsetZ: -5.0, questRadius: 2.2, variation: 0.35,
    },
    material: { swatch: 'obsidian_mist', mineralSeam: 0.90, clueWear: 0.72, concealedEdge: 0.15, roughness: 0.50 },
  },
});

export const A61_SUMI_SWATCHES = deepFreeze({
  sumi_quartz: { base: '#333b48', dark: '#0f131a', mineral: '#7dd3fc', clue: '#f3e5ab' },
  jade_sanctum: { base: '#2c3e3c', dark: '#0d1615', mineral: '#34d399', clue: '#f3e5ab' },
  basalt_ember: { base: '#343032', dark: '#100e10', mineral: '#f59e0b', clue: '#fb7185' },
  obsidian_mist: { base: '#262a33', dark: '#090b0f', mineral: '#a5b4fc', clue: '#e2e8f0' },
});

// The page's slider ranges (bindControlPair calls).
const PARAM_BOUNDS = {
  roomWidth: [3.5, 24], roomDepth: [3.5, 24], chamberHeight: [3, 10], floorOffset: [-3, 3], falseWallWidth: [1.4, 4],
  falseWallThick: [0.35, 1.2], revealOffset: [-2.5, 2.5], revealRadius: [0.5, 4], questOffsetZ: [-8, 2], questRadius: [0.5, 4],
  variation: [0, 1], revealProgress: [0, 100],
};
const MATERIAL_BOUNDS = { mineralSeam: [0, 1], clueWear: [0, 1], concealedEdge: [0, 1], roughness: [0.15, 1] };
const SHAPES = ['octagonal', 'cavern', 'rectangular', 'rotunda'];
const MODES = ['pivot', 'slide', 'drop'];

/** Full A61 state: default, then preset (`preset`), then explicit values, clamped like the page's sliders. */
export function resolveA61State(input = {}) {
  const preset = A61_PRESET_VARIANTS[input.preset] || A61_PRESET_VARIANTS.octagonal_sanctuary;
  const state = JSON.parse(JSON.stringify(preset));
  state.preset = A61_PRESET_VARIANTS[input.preset] ? input.preset : 'octagonal_sanctuary';
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if ([0, 1, 2].includes(Number(input.lod))) state.lod = Number(input.lod);
  state.cutawayCeiling = typeof input.cutawayCeiling === 'boolean' ? input.cutawayCeiling : false;
  Object.assign(state.params, input.params || {});
  Object.assign(state.material, input.material || {});
  Object.assign(state.layers, input.layers || {});
  for (const [key, [lo, hi]] of Object.entries(PARAM_BOUNDS)) {
    const n = Number(state.params[key]);
    state.params[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.params[key];
  }
  state.params.revealProgress = Math.round(state.params.revealProgress);
  if (!SHAPES.includes(state.params.roomShape)) state.params.roomShape = preset.params.roomShape;
  if (!MODES.includes(state.params.falseWallMode)) state.params.falseWallMode = preset.params.falseWallMode;
  for (const [key, [lo, hi]] of Object.entries(MATERIAL_BOUNDS)) {
    const n = Number(state.material[key]);
    state.material[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.material[key];
  }
  if (!A61_SUMI_SWATCHES[state.material.swatch]) state.material.swatch = preset.material.swatch;
  return state;
}

// =========================================================================
// 4. PROCEDURAL PBR TEXTURES (MINERAL SEAMS & WEAR)
// =========================================================================
const texSize = 256;
const textureCache = new Map();

function mineralTextures(THREE, state) {
  const { swatch, mineralSeam: minSeam, clueWear, concealedEdge: edgeGap, roughness: baseRough } = state.material;
  const key = [swatch, state.seed, minSeam, clueWear, edgeGap, baseRough].join('|');
  if (textureCache.has(key)) return textureCache.get(key);
  const pal = A61_SUMI_SWATCHES[swatch];
  const aData = new Uint8Array(texSize * texSize * 4);
  const rData = new Uint8Array(texSize * texSize * 4);
  const bData = new Uint8Array(texSize * texSize * 4);

  const cBase = new THREE.Color(pal.base);
  const cDark = new THREE.Color(pal.dark);
  const cMineral = new THREE.Color(pal.mineral);
  const cClue = new THREE.Color(pal.clue);
  const tmp = new THREE.Color();

  for (let y = 0; y < texSize; y++) {
    const ny = y / texSize;
    for (let x = 0; x < texSize; x++) {
      const nx = x / texSize;
      const grain = fbm2D(nx * 6.0, ny * 6.0, state.seed + 19, 3);
      const strata = Math.sin((ny * 5.0 + grain * 1.4) * Math.PI * 2.0) * 0.5 + 0.5;
      const veinRidge = Math.abs(fbm2D(nx * 9.5 + 2.3, ny * 9.5, state.seed + 53, 3) - 0.5);
      const isMineralVein = veinRidge < (0.015 + minSeam * 0.032) && minSeam > 0.02;

      const scuffWave = Math.abs(Math.sin((nx * 14.0 + grain * 2.5) * Math.PI));
      const isClueScuff = ny > 0.68 && scuffWave > (0.96 - clueWear * 0.14) && clueWear > 0.05;

      const borderDist = Math.min(nx, 1.0 - nx, ny, 1.0 - ny);
      const isHairline = borderDist < (0.012 + edgeGap * 0.03);

      tmp.copy(cDark).lerp(cBase, 0.35 + strata * 0.42 + grain * 0.25);
      if (isMineralVein) tmp.lerp(cMineral, minSeam * 0.68);
      if (isClueScuff) tmp.lerp(cClue, clueWear * 0.35);
      if (isHairline) tmp.lerp(cDark, 0.35 + edgeGap * 0.60);

      const idx = ((texSize - 1 - y) * texSize + x) * 4; // canvas rows, shown flipped
      aData[idx] = Math.round(tmp.r * 255);
      aData[idx + 1] = Math.round(tmp.g * 255);
      aData[idx + 2] = Math.round(tmp.b * 255);
      aData[idx + 3] = 255;

      let effRough = baseRough + (grain - 0.5) * 0.18;
      if (isMineralVein) effRough -= minSeam * 0.32;
      if (isClueScuff) effRough -= clueWear * 0.18;
      effRough = clamp(effRough, 0.14, 1.0);
      const rByte = Math.round(effRough * 255);
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rByte;
      rData[idx + 3] = 255;

      const bumpVal = isHairline ? 0.10 : (isMineralVein ? 0.85 : (0.35 + strata * 0.40));
      const bByte = Math.round(clamp(bumpVal * 255, 0, 255));
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bByte;
      bData[idx + 3] = 255;
    }
  }
  const make = (data, srgb) => {
    const texture = new THREE.DataTexture(data, texSize, texSize, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3, 3);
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

// =========================================================================
// 6. PROCEDURAL CHAMBER ENVELOPE, FALSE WALL, RETURN BYPASS & CHECKPOINT
// =========================================================================
// Spatial contract (the page's): the exterior A57/A58 corridor approaches along
// +Z to Z = 0 (threshold at Y = 0); the false wall portal is centred at X = 0;
// the chamber lies behind, in -Z; its floor is at Y = floorOffset, bridged from
// Y = 0 by steps; the return bypass leaves from the right-rear; the checkpoint
// pedestal stands in the left-rear alcove.
function computeChamberWallPolygon(THREE, shape, roomWidth, roomDepth, seed, variation, lod) {
  const hw = roomWidth * 0.5;
  const hd = roomDepth * 0.5;
  const pts = [];
  if (shape === 'rectangular') {
    pts.push(new THREE.Vector2(-hw, hd));
    pts.push(new THREE.Vector2(hw, hd));
    pts.push(new THREE.Vector2(hw, -hd));
    pts.push(new THREE.Vector2(-hw, -hd));
  } else if (shape === 'octagonal') {
    const cutX = hw * 0.36;
    const cutZ = hd * 0.36;
    pts.push(new THREE.Vector2(-hw + cutX, hd));
    pts.push(new THREE.Vector2(hw - cutX, hd));
    pts.push(new THREE.Vector2(hw, hd - cutZ));
    pts.push(new THREE.Vector2(hw, -hd + cutZ));
    pts.push(new THREE.Vector2(hw - cutX, -hd));
    pts.push(new THREE.Vector2(-hw + cutX, -hd));
    pts.push(new THREE.Vector2(-hw, -hd + cutZ));
    pts.push(new THREE.Vector2(-hw, hd - cutZ));
  } else {
    // Vaulted Cavern or Circular Rotunda
    const segs = lod === 2 ? 10 : (lod === 1 ? 14 : 20);
    for (let i = 0; i < segs; i++) {
      const ang = (Math.PI * 0.5) - (i / segs) * Math.PI * 2.0;
      let rx = hw;
      let rz = hd;
      if (shape === 'cavern') {
        const n = fbm2D(Math.cos(ang) * 2.2, Math.sin(ang) * 2.2, seed + 11, 2);
        const jitter = 0.86 + n * (0.28 * variation + 0.12);
        rx *= jitter;
        rz *= jitter;
      }
      pts.push(new THREE.Vector2(Math.cos(ang) * rx, Math.sin(ang) * rz));
    }
  }
  return pts;
}

function buildChamber(THREE, state, layer, stoneMaterial, roles, returnDoorFix = A61_RETURN_DOOR_FIX) {
  const buildBoxSolid = (w, h, d, x, y, z, name, colorHex = null) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3).fill(1.0);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    let mat = stoneMaterial;
    if (colorHex !== null) {
      mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, metalness: 0.25, flatShading: true });
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = name;
    return mesh;
  };
  const solid = (mesh) => { roles.solid.push(mesh); return mesh; };
  const ground = (mesh) => { roles.ground.push(mesh); mesh.userData.role = 'walkable-surface'; return mesh; };

  const { roomShape, roomWidth, roomDepth, chamberHeight, floorOffset, falseWallWidth, falseWallThick, variation } = state.params;
  const lod = state.lod;
  const wallThick = 0.65;
  const portalH = Math.min(chamberHeight - 0.35, 2.75);
  const halfDoorW = falseWallWidth * 0.5;
  const frontWallZ = -falseWallThick * 0.5;
  const chamberCenterZ = -falseWallThick - roomDepth * 0.5;
  const minFloorY = Math.min(0, floorOffset);
  const maxRoofY = Math.max(portalH + 0.6, floorOffset + chamberHeight);
  const totalWallSpanH = maxRoofY - minFloorY;
  const wallMidY = minFloorY + totalWallSpanH * 0.5;
  const occluders = [];

  // A. FRONT SECRET ENTRANCE WALL FRAME (Z = 0 to -falseWallThick), opening [-halfDoorW, +halfDoorW] x [0, portalH]
  const sideSpanW = Math.max(0.75, (roomWidth - falseWallWidth) * 0.5 + wallThick);
  const leftFrontWall = solid(buildBoxSolid(sideSpanW, totalWallSpanH, falseWallThick, -halfDoorW - sideSpanW * 0.5, wallMidY, frontWallZ, 'FrontSecretWallLeft'));
  const rightFrontWall = solid(buildBoxSolid(sideSpanW, totalWallSpanH, falseWallThick, halfDoorW + sideSpanW * 0.5, wallMidY, frontWallZ, 'FrontSecretWallRight'));
  const lintelH = Math.max(0.45, maxRoofY - portalH);
  const lintelWall = solid(buildBoxSolid(falseWallWidth + 0.04, lintelH, falseWallThick, 0, portalH + lintelH * 0.5, frontWallZ, 'FrontSecretLintel'));
  const sillSlab = ground(buildBoxSolid(falseWallWidth + 0.30, 0.14, falseWallThick + 0.16, 0, -0.07, frontWallZ, 'SecretThresholdSill'));
  layer.add(leftFrontWall, rightFrontWall, lintelWall, sillSlab);
  occluders.push(leftFrontWall, rightFrontWall, lintelWall);

  // B. INDEPENDENT FALSE WALL SLAB & KINEMATIC PIVOT/SLIDE/DROP RIG
  const falseWallPivotGroup = new THREE.Group();
  falseWallPivotGroup.name = 'FalseWallKinematicRig';
  falseWallPivotGroup.position.set(-halfDoorW, 0, -falseWallThick);
  const gapInset = state.material.concealedEdge * 0.018;
  const doorW = falseWallWidth - gapInset * 2.0;
  const doorH = portalH - gapInset;
  const doorD = falseWallThick - 0.02;
  const falseWallSlabMesh = solid(buildBoxSolid(doorW, doorH, doorD, halfDoorW, doorH * 0.5, falseWallThick * 0.5, 'FalseWallSecretSlab'));
  const bevelBacking = solid(buildBoxSolid(doorW + 0.12, doorH + 0.08, 0.08, halfDoorW, doorH * 0.5, -0.02, 'FalseWallConcealedLip', 0x1e2530));
  const hingeAxle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, portalH + 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 }),
  );
  hingeAxle.name = 'FalseWallHingeAxle';
  hingeAxle.position.set(0.04, portalH * 0.5, 0.04);
  falseWallPivotGroup.add(falseWallSlabMesh, bevelBacking, hingeAxle);
  layer.add(falseWallPivotGroup);
  occluders.push(falseWallSlabMesh, bevelBacking);

  // C. CHAMBER FLOOR, STEP/RAMP TRANSITION & PERIMETER WALL SHELL
  const polyPts = computeChamberWallPolygon(THREE, roomShape, roomWidth, roomDepth, state.seed, variation, lod);
  const floorShape = new THREE.Shape();
  polyPts.forEach((p, idx) => {
    if (idx === 0) floorShape.moveTo(p.x, p.y);
    else floorShape.lineTo(p.x, p.y);
  });
  floorShape.closePath();
  const floorExtrude = new THREE.ExtrudeGeometry(floorShape, { depth: 0.32, bevelEnabled: false });
  floorExtrude.rotateX(Math.PI / 2);
  const fCol = new Float32Array(floorExtrude.attributes.position.count * 3).fill(1.0);
  floorExtrude.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  const chamberFloorMesh = ground(new THREE.Mesh(floorExtrude, stoneMaterial));
  chamberFloorMesh.position.set(0, floorOffset, chamberCenterZ);
  chamberFloorMesh.receiveShadow = true;
  chamberFloorMesh.name = 'HiddenChamberFloor';
  layer.add(chamberFloorMesh);
  occluders.push(chamberFloorMesh);

  if (Math.abs(floorOffset) > 0.04) {
    const stepCount = Math.max(2, Math.min(10, Math.round(Math.abs(floorOffset) / 0.22)));
    const bridgeRun = 1.65;
    const stepD = bridgeRun / stepCount;
    const stepRise = floorOffset / stepCount;
    for (let s = 0; s < stepCount; s++) {
      const topY = (s + 1) * stepRise;
      const slabH = Math.abs(topY) + 0.25;
      layer.add(ground(buildBoxSolid(falseWallWidth + 0.2, slabH, stepD + 0.03, 0, topY - slabH * 0.5, -falseWallThick - (s + 0.5) * stepD, `FloorTransitionStep_${s + 1}`)));
    }
  }

  const returnZ = chamberCenterZ - roomDepth * 0.18;
  const returnWidth = 1.6;
  const returnHeight = 2.4;
  // A61_RETURN_DOOR_FIX: the doorway is the corridor's own width band (z = returnZ +- returnWidth / 2) cut out
  // of every right-hand wall segment it passes through; the corridor starts at the wall's innermost point there.
  const band = [returnZ - returnWidth * 0.5, returnZ + returnWidth * 0.5];
  let fixStartX = null;
  if (returnDoorFix) {
    for (let i = 0; i < polyPts.length; i++) {
      const pA = polyPts[i], pB = polyPts[(i + 1) % polyPts.length];
      const zA = chamberCenterZ - pA.y, zB = chamberCenterZ - pB.y;
      if (Math.max(pA.x, pB.x) <= 0 || Math.max(zA, zB) < band[0] || Math.min(zA, zB) > band[1]) continue;
      for (const z of [band[0], returnZ, band[1], zA, zB]) {
        if (z < Math.min(zA, zB) || z > Math.max(zA, zB) || z < band[0] || z > band[1]) continue;
        const x = zA === zB ? Math.min(pA.x, pB.x) : pA.x + (pB.x - pA.x) * (z - zA) / (zB - zA);
        if (x > 0) fixStartX = fixStartX === null ? x : Math.min(fixStartX, x);
      }
    }
  }
  for (let i = 0; i < polyPts.length; i++) {
    const pA = polyPts[i];
    const pB = polyPts[(i + 1) % polyPts.length];
    const wA = new THREE.Vector2(pA.x, chamberCenterZ - pA.y);
    const wB = new THREE.Vector2(pB.x, chamberCenterZ - pB.y);
    if (wA.y > -falseWallThick - 0.5 && wB.y > -falseWallThick - 0.5) continue; // the front secret wall covers +Z
    const segVec = new THREE.Vector2().subVectors(wB, wA);
    const segLen = segVec.length();
    if (segLen < 0.25) continue;
    const mid = new THREE.Vector2().addVectors(wA, wB).multiplyScalar(0.5);
    const angle = Math.atan2(segVec.y, segVec.x);
    if (fixStartX !== null) {
      const zLo = Math.min(wA.y, wB.y), zHi = Math.max(wA.y, wB.y);
      if (mid.x > 0 && zHi >= band[0] && zLo <= band[1] && wA.y !== wB.y) {
        // The part of this segment inside the corridor band is the doorway: wall pieces outside it, a lintel over it.
        const tOf = (z) => clamp((z - wA.y) / (wB.y - wA.y), 0, 1);
        const t0 = Math.min(tOf(band[0]), tOf(band[1])), t1 = Math.max(tOf(band[0]), tOf(band[1]));
        const at = (t) => wA.clone().lerp(wB, t);
        const wallY = floorOffset + chamberHeight * 0.5;
        const retLintelH = Math.max(0.4, chamberHeight - returnHeight);
        const pieces = [];
        const piece = (ta, tb, h, y, name, extra) => {
          const len = (tb - ta) * segLen;
          if (len <= 0.05) return;
          const centre = at((ta + tb) * 0.5);
          pieces.push(buildBoxSolid(len + extra, h, wallThick, centre.x, y, centre.y, name));
        };
        piece(0, t0, chamberHeight + 0.4, wallY, 'ChamberWallReturnLeft', 0.15);
        piece(t1, 1, chamberHeight + 0.4, wallY, 'ChamberWallReturnRight', 0.15);
        piece(t0, t1, retLintelH, floorOffset + returnHeight + retLintelH * 0.5, 'ChamberWallReturnLintel', 0.2);
        for (const mesh of pieces) {
          mesh.rotation.y = -angle;
          layer.add(solid(mesh));
          occluders.push(mesh);
        }
      } else {
        const wallSeg = solid(buildBoxSolid(segLen + 0.24, chamberHeight + 0.4, wallThick, mid.x, floorOffset + chamberHeight * 0.5, mid.y, `ChamberPerimeterWall_${i}`));
        wallSeg.rotation.y = -angle;
        layer.add(wallSeg);
        occluders.push(wallSeg);
      }
      continue;
    }
    const isRightReturnWall = mid.x > roomWidth * 0.30 && Math.abs(mid.y - returnZ) < Math.max(1.8, segLen * 0.6);
    if (isRightReturnWall && segLen > returnWidth + 0.4) {
      const sideW = (segLen - returnWidth) * 0.5;
      const dir = segVec.clone().normalize();
      const pLeftMid = wA.clone().addScaledVector(dir, sideW * 0.5);
      const pRightMid = wB.clone().addScaledVector(dir, -sideW * 0.5);
      const segL = solid(buildBoxSolid(sideW + 0.15, chamberHeight + 0.4, wallThick, pLeftMid.x, floorOffset + chamberHeight * 0.5, pLeftMid.y, 'ChamberWallReturnLeft'));
      segL.rotation.y = -angle;
      const segR = solid(buildBoxSolid(sideW + 0.15, chamberHeight + 0.4, wallThick, pRightMid.x, floorOffset + chamberHeight * 0.5, pRightMid.y, 'ChamberWallReturnRight'));
      segR.rotation.y = -angle;
      const retLintelH = Math.max(0.4, chamberHeight - returnHeight);
      const segTop = solid(buildBoxSolid(returnWidth + 0.2, retLintelH, wallThick, mid.x, floorOffset + returnHeight + retLintelH * 0.5, mid.y, 'ChamberWallReturnLintel'));
      segTop.rotation.y = -angle;
      layer.add(segL, segR, segTop);
      occluders.push(segL, segR, segTop);
    } else {
      const wallSeg = solid(buildBoxSolid(segLen + 0.24, chamberHeight + 0.4, wallThick, mid.x, floorOffset + chamberHeight * 0.5, mid.y, `ChamberPerimeterWall_${i}`));
      wallSeg.rotation.y = -angle;
      layer.add(wallSeg);
      occluders.push(wallSeg);
    }
  }

  // D. SEPARATE RETURN BYPASS CORRIDOR (Right-Rear Independent Exit)
  // (A61_RETURN_DOOR_FIX: the corridor starts at the doorway; its outer end stays at roomWidth / 2 + 2.8.)
  const bypassStartX = fixStartX !== null ? Math.min(fixStartX, roomWidth * 0.5) : roomWidth * 0.5;
  const bypassLen = 2.8 + (roomWidth * 0.5 - bypassStartX);
  const bypassMidX = bypassStartX + bypassLen * 0.5;
  const bypassFloor = ground(buildBoxSolid(bypassLen, 0.25, returnWidth + 0.6, bypassMidX, floorOffset - 0.125, returnZ, 'ReturnBypassFloor'));
  const bypassRoof = solid(buildBoxSolid(bypassLen, 0.30, returnWidth + 0.6, bypassMidX, floorOffset + returnHeight + 0.15, returnZ, 'ReturnBypassRoof'));
  const bypassNorthW = solid(buildBoxSolid(bypassLen, returnHeight, 0.35, bypassMidX, floorOffset + returnHeight * 0.5, returnZ - returnWidth * 0.5 - 0.17, 'ReturnBypassWallN'));
  const bypassSouthW = solid(buildBoxSolid(bypassLen, returnHeight, 0.35, bypassMidX, floorOffset + returnHeight * 0.5, returnZ + returnWidth * 0.5 + 0.17, 'ReturnBypassWallS'));
  layer.add(bypassFloor, bypassRoof, bypassNorthW, bypassSouthW);
  occluders.push(bypassFloor, bypassRoof, bypassNorthW, bypassSouthW);

  // E. PROTECTED INTERNAL CHECKPOINT PEDESTAL (Left-Rear Sanctuary)
  const ckptX = -roomWidth * 0.26;
  const ckptZ = chamberCenterZ - roomDepth * 0.22;
  const pedBase = solid(buildBoxSolid(1.2, 0.22, 1.2, ckptX, floorOffset + 0.11, ckptZ, 'CheckpointDaisBase', 0x26303d));
  const pedPillar = solid(buildBoxSolid(0.48, 0.95, 0.48, ckptX, floorOffset + 0.68, ckptZ, 'CheckpointRunestonePillar', 0x384659));
  const pedOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.75, roughness: 0.2 }),
  );
  pedOrb.position.set(ckptX, floorOffset + 1.42, ckptZ);
  pedOrb.name = 'CheckpointBeaconCrystal';
  layer.add(pedBase, pedPillar, pedOrb);

  // F. CHAMBER ROOF / CEILING SLAB (the page's cutaway toggle hides it for top-down inspection)
  const roofMesh = new THREE.Mesh(floorExtrude.clone(), stoneMaterial);
  roofMesh.position.set(0, floorOffset + chamberHeight + 0.32, chamberCenterZ);
  roofMesh.name = 'HiddenChamberCeilingRoof';
  roofMesh.visible = !state.cutawayCeiling;
  layer.add(roofMesh);
  occluders.push(roofMesh);

  updateFalseWallKinematics(state, falseWallPivotGroup);

  const totalW = roomWidth + 2.8 + wallThick; // the page's formula (the fix keeps the corridor's outer end)
  const totalH = Math.max(portalH + 0.6, floorOffset + chamberHeight + 0.35) - Math.min(0, floorOffset);
  const totalD = falseWallThick + roomDepth + wallThick * 2.0;
  return {
    falseWallPivotGroup, occluders,
    measuredBounds: { x: +totalW.toFixed(2), y: +totalH.toFixed(2), z: +totalD.toFixed(2) },
    sockets: { chamberCenterZ, returnZ, ckptX, ckptZ, portalH },
  };
}

// =========================================================================
// 7. FALSE WALL KINEMATICS (PIVOT / SLIDE / DROP)
// =========================================================================
export function updateFalseWallKinematics(state, falseWallPivotGroup) {
  const { falseWallMode, falseWallWidth, falseWallThick, revealProgress } = state.params;
  const t = clamp(revealProgress / 100.0, 0.0, 1.0);
  const halfDoorW = falseWallWidth * 0.5;
  const portalH = Math.min(state.params.chamberHeight - 0.35, 2.75);

  falseWallPivotGroup.position.set(-halfDoorW, 0, -falseWallThick);
  falseWallPivotGroup.rotation.set(0, 0, 0);

  if (falseWallMode === 'pivot') {
    falseWallPivotGroup.rotation.y = -t * degToRad(95); // swings 95 degrees inward around the left jamb
  } else if (falseWallMode === 'slide') {
    falseWallPivotGroup.position.x = -halfDoorW - t * (falseWallWidth * 0.94); // retracts into the left wall pocket
  } else if (falseWallMode === 'drop') {
    falseWallPivotGroup.position.y = -t * (portalH - 0.04); // descends into a floor recess
  }
  falseWallPivotGroup.updateMatrixWorld(true);
}

// =========================================================================
// 8. PIGMENT LAYER (SUMI-E INK WASH VERTEX AO & MINERAL VEIN TINT)
// =========================================================================
function applyPigmentColors(THREE, state, layer, stoneMaterial, tAlb) {
  const pal = A61_SUMI_SWATCHES[state.material.swatch];
  const cNeutral = new THREE.Color(0xffffff);
  const cMineral = new THREE.Color(pal.mineral);
  const cClue = new THREE.Color(pal.clue);
  const cInk = new THREE.Color(0x0b0e14);
  const tmp = new THREE.Color();
  const minSeam = state.layers.pigment ? state.material.mineralSeam : 0.0;
  const clueWear = state.layers.pigment ? state.material.clueWear : 0.0;

  layer.children.forEach((mesh) => {
    if (!mesh.isMesh || !mesh.geometry || !mesh.geometry.attributes.color) return;
    const posAttr = mesh.geometry.attributes.position;
    const colAttr = mesh.geometry.attributes.color;
    for (let i = 0; i < posAttr.count; i++) {
      if (!state.layers.pigment) {
        colAttr.setXYZ(i, 0.60, 0.64, 0.70);
        continue;
      }
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      const pz = posAttr.getZ(i);
      tmp.copy(cNeutral);
      const wave = Math.sin((py * 1.8 + px * 0.4 + pz * 0.4) * Math.PI) * 0.5 + 0.5;
      if (wave > 0.75 && minSeam > 0.01) tmp.lerp(cMineral, (wave - 0.75) * 2.2 * minSeam);
      if (Math.abs(py) < 0.85 && clueWear > 0.05) tmp.lerp(cClue, clueWear * 0.16);
      if (py < 0.15) tmp.lerp(cInk, 0.25);
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;
  });
  stoneMaterial.map = state.layers.pigment ? tAlb : null;
  stoneMaterial.needsUpdate = true;
}

// =========================================================================
// 9. SCATTER LAYER (MINERAL VEIN CRYSTALS, ENVIRONMENTAL CLUES & SCONCES)
// =========================================================================
function buildScatter(THREE, state, layer) {
  if (state.lod === 2) return;
  const { roomWidth, roomDepth, chamberHeight, floorOffset, falseWallWidth, falseWallThick, revealOffset, variation } = state.params;
  const rng = createRng(state.seed + 311);
  const dummy = new THREE.Object3D();
  const pal = A61_SUMI_SWATCHES[state.material.swatch];

  // 1. Exterior environmental clue cluster near the reveal trigger socket
  const clueStoneGeo = new THREE.DodecahedronGeometry(0.18, 0);
  clueStoneGeo.scale(1.3, 0.55, 1.1);
  const clueMat = new THREE.MeshStandardMaterial({ color: pal.clue, emissive: pal.clue, emissiveIntensity: 0.15, roughness: 0.5, flatShading: true });
  const clueCount = state.lod === 1 ? 6 : 12;
  const clueInst = new THREE.InstancedMesh(clueStoneGeo, clueMat, clueCount);
  for (let i = 0; i < clueCount; i++) {
    const spreadX = revealOffset + (rng() - 0.5) * 1.1;
    const spreadZ = 0.22 + rng() * 0.85;
    dummy.position.set(spreadX, 0.05, spreadZ);
    dummy.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI * 2, (rng() - 0.5) * 0.3);
    const sc = 0.55 + rng() * 0.75;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    clueInst.setMatrixAt(i, dummy.matrix);
  }
  clueInst.instanceMatrix.needsUpdate = true;
  clueInst.name = 'A61-environmental-clues';
  layer.add(clueInst);

  // 2. Interior mineral vein crystal clusters along walls & ceiling haunches
  const crysCount = state.lod === 1 ? 14 : 28;
  const crysGeo = new THREE.ConeGeometry(0.10, 0.58, 5);
  crysGeo.translate(0, 0.29, 0);
  const crysMat = new THREE.MeshStandardMaterial({ color: pal.mineral, emissive: pal.mineral, emissiveIntensity: 0.38, roughness: 0.22, metalness: 0.15, flatShading: true });
  const crysInst = new THREE.InstancedMesh(crysGeo, crysMat, crysCount);
  const chamberCenterZ = -falseWallThick - roomDepth * 0.5;
  const hw = roomWidth * 0.42;
  const hd = roomDepth * 0.42;
  for (let c = 0; c < crysCount; c++) {
    const ang = (c / crysCount) * Math.PI * 2.0 + rng() * 0.35;
    const px = Math.cos(ang) * hw;
    const pz = chamberCenterZ + Math.sin(ang) * hd;
    const py = floorOffset + 0.15 + rng() * (chamberHeight * 0.65);
    dummy.position.set(px, py, pz);
    dummy.rotation.set((rng() - 0.5) * 0.8, rng() * Math.PI * 2, (rng() - 0.5) * 0.8);
    const sc = 0.65 + rng() * (0.65 + variation * 0.5);
    dummy.scale.set(sc, sc * (0.8 + rng() * 0.7), sc);
    dummy.updateMatrix();
    crysInst.setMatrixAt(c, dummy.matrix);
  }
  crysInst.instanceMatrix.needsUpdate = true;
  crysInst.name = 'A61-mineral-crystals';
  layer.add(crysInst);

  // 3. Interior sanctuary wall sconces flanking the false wall & checkpoint pedestal
  const sconceGeo = new THREE.CylinderGeometry(0.08, 0.04, 0.34, 6);
  const sconceMat = new THREE.MeshStandardMaterial({ color: 0xf3e5ab, emissive: 0xf59e0b, emissiveIntensity: 0.55, roughness: 0.35 });
  const sconceInst = new THREE.InstancedMesh(sconceGeo, sconceMat, 4);
  const sPositions = [
    [-falseWallWidth * 0.5 - 0.45, floorOffset + 1.85, -falseWallThick - 0.22],
    [falseWallWidth * 0.5 + 0.45, floorOffset + 1.85, -falseWallThick - 0.22],
    [-roomWidth * 0.34, floorOffset + 2.05, chamberCenterZ - roomDepth * 0.25],
    [roomWidth * 0.34, floorOffset + 2.05, chamberCenterZ - roomDepth * 0.25],
  ];
  sPositions.forEach((sp, idx) => {
    dummy.position.set(sp[0], sp[1], sp[2]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sconceInst.setMatrixAt(idx, dummy.matrix);
  });
  sconceInst.instanceMatrix.needsUpdate = true;
  sconceInst.name = 'A61-wall-sconces';
  layer.add(sconceInst);
}

// =========================================================================
// 10. EFFECTS LAYER (CONCEALED EDGE GLINT & DUST MOTES)
// =========================================================================
function buildEffects(THREE, state, layer) {
  const { roomWidth, roomDepth, chamberHeight, floorOffset, falseWallWidth, falseWallThick } = state.params;
  const portalH = Math.min(chamberHeight - 0.35, 2.75);
  const chamberCenterZ = -falseWallThick - roomDepth * 0.5;

  // 1. Concealed edge hairline frame highlight (subtle sumi-e gold perimeter trace at Z = +0.01)
  const framePts = [
    new THREE.Vector3(-falseWallWidth * 0.5, 0.01, 0.01),
    new THREE.Vector3(-falseWallWidth * 0.5, portalH, 0.01),
    new THREE.Vector3(falseWallWidth * 0.5, portalH, 0.01),
    new THREE.Vector3(falseWallWidth * 0.5, 0.01, 0.01),
  ];
  const frameGeo = new THREE.BufferGeometry().setFromPoints(framePts);
  const frameMat = new THREE.LineBasicMaterial({ color: 0xf3e5ab, transparent: true, opacity: 0.25 + state.material.concealedEdge * 0.55 });
  const frame = new THREE.Line(frameGeo, frameMat);
  frame.name = 'A61-concealed-edge-glint';
  layer.add(frame);

  // 4. Sanctuary dust motes
  if (state.lod < 2) {
    const rng = createRng(state.seed + 709);
    const count = 60;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rng() - 0.5) * (roomWidth * 0.72);
      pos[i * 3 + 1] = floorOffset + 0.3 + rng() * (chamberHeight * 0.72);
      pos[i * 3 + 2] = chamberCenterZ + (rng() - 0.5) * (roomDepth * 0.72);
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mMat = new THREE.PointsMaterial({ color: 0xf3e5ab, size: 0.045, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false });
    const motes = new THREE.Points(mGeo, mMat);
    motes.name = 'SanctuaryDustMotes';
    layer.add(motes);
  }
}

// =========================================================================
// 15. ACCEPTANCE CHECKS (the page's T1-T4 and seam delta)
// =========================================================================
export function checkA61Chamber(THREE, state, built) {
  const p = state.params;
  const chamberCenterZ = -p.falseWallThick - p.roomDepth * 0.5;
  // T1: no premature visibility at 0 % sealed: 16 sightlines from the corridor to the chamber are all blocked.
  const sealed = { ...state, params: { ...p, revealProgress: 0 } };
  updateFalseWallKinematics(sealed, built.falseWallPivotGroup);
  built.root.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  let occludedCount = 0;
  for (let i = 0; i < 16; i++) {
    const u = ((i % 4) + 0.5) / 4 - 0.5;
    const v = (Math.floor(i / 4) + 0.5) / 4;
    const origin = new THREE.Vector3(u * 1.4, 0.35 + v * 1.8, 2.2).applyMatrix4(built.root.matrixWorld);
    const target = new THREE.Vector3(u * (p.roomWidth * 0.6), p.floorOffset + 0.4 + v * 2.2, chamberCenterZ).applyMatrix4(built.root.matrixWorld);
    raycaster.set(origin, new THREE.Vector3().subVectors(target, origin).normalize());
    const hits = raycaster.intersectObjects(built.occluders, false);
    if (hits.length > 0 && hits[0].distance < origin.distanceTo(target)) occludedCount++;
  }
  updateFalseWallKinematics(state, built.falseWallPivotGroup);
  built.root.updateMatrixWorld(true);
  // T2: pivot & capsule clearance
  const doorClearW = p.falseWallWidth - (p.falseWallMode === 'pivot' ? p.falseWallThick * 0.35 : 0.1);
  const doorClearH = Math.min(p.chamberHeight - 0.35, 2.75);
  // T3: separate return bypass & checkpoint pedestal
  const returnZ = chamberCenterZ - p.roomDepth * 0.18;
  const ckptX = -p.roomWidth * 0.26;
  const ckptZ = chamberCenterZ - p.roomDepth * 0.22;
  const distReturnToCkpt = Math.hypot((p.roomWidth * 0.5) - ckptX, returnZ - ckptZ);
  // T4: decoupled quest trigger strictly behind the false wall
  const questWorldZ = chamberCenterZ + p.questOffsetZ;
  return {
    sightlinesBlocked: occludedCount,
    visibilityPass: occludedCount === 16,
    doorClearWidth: doorClearW,
    doorClearHeight: doorClearH,
    pivotClearPass: doorClearW >= A61_PROTECTED_ANCHORS.minPlayerClearWidth && doorClearH >= A61_PROTECTED_ANCHORS.minPlayerClearHeight,
    returnCheckpointSeparation: distReturnToCkpt,
    returnCheckpointPass: distReturnToCkpt > 2.2,
    questIsolatedPass: questWorldZ + p.questRadius <= -p.falseWallThick,
    seamDeltaMm: p.falseWallWidth <= A61_PROTECTED_ANCHORS.corridorSeamWidth ? 0.0 : (p.falseWallWidth - A61_PROTECTED_ANCHORS.corridorSeamWidth) * 1000,
  };
}

function colliderCopy(THREE, mesh) {
  const copy = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 }));
  copy.name = mesh.name + '-collider';
  copy.position.copy(mesh.position);
  copy.rotation.copy(mesh.rotation);
  copy.scale.copy(mesh.scale);
  copy.userData = { role: 'collider' };
  return copy;
}

/** Build the owner's A61 into render / collision / sockets. Returns state, bounds, checks and the false-wall rig. */
export function buildA61HiddenChamber(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA61State(input);
  if ([0, 1, 2].includes(Number(options.lod))) state.lod = Number(options.lod);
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

  const { tAlb, tRgh, tBmp } = mineralTextures(THREE, state);
  const stoneMaterial = new THREE.MeshStandardMaterial({
    map: tAlb, roughnessMap: tRgh, bumpMap: tBmp, bumpScale: 0.05, roughness: 1.0, metalness: 0.08,
    vertexColors: true, flatShading: true, side: THREE.FrontSide,
  });

  const roles = { solid: [], ground: [] };
  const chamber = buildChamber(THREE, state, layers.geometry, stoneMaterial, roles, options.returnDoorFix ?? A61_RETURN_DOOR_FIX);
  applyPigmentColors(THREE, state, layers.geometry, stoneMaterial, tAlb);
  buildScatter(THREE, state, layers.scatter);
  buildEffects(THREE, state, layers.effects);

  // Collision: copies of the drawn solids, the false wall's inside a copy of its rig. The ground is the
  // drawn floor, sill, steps and bypass floor themselves (role walkable-surface).
  const collisionRoot = new THREE.Group();
  collisionRoot.name = 'A61-collision';
  collisionRoot.position.y = baseY;
  const collisionRig = new THREE.Group();
  collisionRig.name = 'FalseWallKinematicRig-collision';
  collisionRig.position.copy(chamber.falseWallPivotGroup.position);
  collisionRig.rotation.copy(chamber.falseWallPivotGroup.rotation);
  collisionRoot.add(collisionRig);
  for (const mesh of roles.solid) (mesh.parent === chamber.falseWallPivotGroup ? collisionRig : collisionRoot).add(colliderCopy(THREE, mesh));
  if (state.layers.collision !== false && collision) collision.add(collisionRoot);

  const s = chamber.sockets, p = state.params;
  if (sockets) {
    const add = (name, x, y, z, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.set(x, y + baseY, z);
      socket.userData = { moduleId: 'A61', ...metadata };
      sockets.add(socket);
    };
    add('corridor-threshold', 0, 0, 0, { role: 'seam', neighbour: 'A57/A58 corridor', width: A61_PROTECTED_ANCHORS.corridorSeamWidth, direction: '+Z' });
    add('reveal-trigger', p.revealOffset, 0.95, 0.65, { role: 'trigger', radius: p.revealRadius, opens: 'false-wall' });
    add('quest-trigger', 0, p.floorOffset + 1.15, s.chamberCenterZ + p.questOffsetZ, { role: 'quest-trigger', radius: p.questRadius, decoupled: true });
    add('checkpoint', s.ckptX, p.floorOffset + 1.1, s.ckptZ, { role: 'checkpoint', radius: 1.35, protected: true });
    add('return-exit', p.roomWidth * 0.5 + 1.4, p.floorOffset + 1.2, s.returnZ, { role: 'exit', direction: '+X' });
  }

  const built = { root: assetRoot, falseWallPivotGroup: chamber.falseWallPivotGroup, occluders: chamber.occluders };
  return {
    state,
    falseWallRig: chamber.falseWallPivotGroup,
    collisionRig,
    measuredBounds: chamber.measuredBounds,
    checks: checkA61Chamber(THREE, state, built),
  };
}
