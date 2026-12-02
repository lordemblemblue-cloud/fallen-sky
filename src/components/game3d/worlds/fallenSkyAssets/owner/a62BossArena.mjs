// A62 Boss Arena Floor & Safe Edge — the owner's module, ported from
// a62_boss_arena_floor_and_safe_edge.html (sections 1, 2, 4, 5 and the checks
// of 7). The build code is copied as written. Changes, all needed to run it in
// the game:
//   - state is per instance (the page had one global `state`);
//   - the ritual markings are painted by the owner's canvas painter, unchanged,
//     on a real canvas in the browser (a CanvasTexture, as on the page). Where
//     there is no canvas (Node tests) a drawing recorder takes the same calls
//     and the overlay has no map;
//   - collision: the page's own collider list is the obstacle cylinders
//     (radius + 0.15 m, open-ended); those are the solids. The floor, safe
//     edge, the two connectors and the markings overlay (it covers the floor
//     ring's 1 cm centre hole) are ground. Ring, lane, camera-bound and
//     dome overlays are inspection-only and left out;
//   - the protected story-anchor markers (entrance checkpoint ring, boss core,
//     exit gate block) become sockets: drawn, the exit gate block would stand
//     across the exit connector as a slab the page never made solid;
//   - the embers rise per frame from their own onBeforeRender (map modules get
//     no frame loop); the live combat probe is left out.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// =========================================================================
// 1. DETERMINISTIC PRNG
// =========================================================================
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================================
// 2. STATE & SERIALIZATION CONTRACT
// =========================================================================
const DEFAULT_STATE = {
  assetId: 'ENV_A62_BOSS_ARENA_01',
  seed: 62088,
  instanceVar: 1,
  sourceLock: true,
  // Geometry & Layout Controls
  diameter: 34.0,       // 24.0 - 52.0 m (Standard Boss Arena 30-40m)
  safeEdgeWidth: 3.2,   // 1.5 - 6.0 m
  rimElevation: 0.45,   // 0.15 - 1.50 m
  obstacleSlots: 4,     // 0 - 8 pillars
  safeLanes: 2,         // 1 - 4 transit corridors
  cameraBounds: 18.5,   // 14.0 - 32.0 m
  hazardMask: 22,       // 0 - 65 %
  hazardPattern: 'radial', // 'radial' | 'crescent' | 'fracture'
  // Material & FX Controls
  primaryStone: '#1e2530',
  ritualPigment: '#d97706',
  ritualGlow: 0.70,
  inkWear: 0.80,
  embersEnabled: true,
  hazardMistEnabled: true,
  fxIntensity: 65,
  layers: { markings: true, floor: true, scatter: true, effects: true, collider: true },
};

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const A62_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULT_STATE)));

export const A62_PRESET_VARIANTS = deepFreeze({
  Standard_Boss_Arena_34m: JSON.parse(JSON.stringify(DEFAULT_STATE)),
  Opening_Clearing_28m: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'ENV_A62_OPENING_CLEARING_01',
    diameter: 28.0, safeEdgeWidth: 2.6, rimElevation: 0.30, obstacleSlots: 2, safeLanes: 2, cameraBounds: 16.0, hazardMask: 10,
  },
  Grand_Ritual_Sanctum_46m: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'ENV_A62_GRAND_SANCTUM_01',
    diameter: 46.0, safeEdgeWidth: 4.2, rimElevation: 0.65, obstacleSlots: 6, safeLanes: 4, cameraBounds: 25.0, hazardMask: 32,
    hazardPattern: 'crescent', ritualPigment: '#dc2626',
  },
});

// The page's slider ranges (its rng-* inputs).
const BOUNDS = {
  diameter: [24, 52], safeEdgeWidth: [1.5, 6], rimElevation: [0.15, 1.5], obstacleSlots: [0, 8], safeLanes: [1, 4],
  cameraBounds: [14, 32], hazardMask: [0, 65], ritualGlow: [0, 1.5], inkWear: [0, 1], fxIntensity: [0, 100],
};
const INTEGER_KEYS = ['obstacleSlots', 'safeLanes', 'hazardMask'];
const PATTERNS = ['radial', 'crescent', 'fracture'];
const HEX = /^#[0-9a-f]{6}$/i;

/** Full A62 state: default, then preset (`preset`), then explicit values, clamped. */
export function resolveA62State(input = {}) {
  const preset = A62_PRESET_VARIANTS[input.preset] || A62_PRESET_VARIANTS.Standard_Boss_Arena_34m;
  const state = JSON.parse(JSON.stringify(preset));
  state.preset = A62_PRESET_VARIANTS[input.preset] ? input.preset : 'Standard_Boss_Arena_34m';
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if (Number.isFinite(Number(input.instanceVar))) state.instanceVar = Number(input.instanceVar);
  for (const key of ['sourceLock', 'embersEnabled', 'hazardMistEnabled']) if (typeof input[key] === 'boolean') state[key] = input[key];
  for (const [key, [lo, hi]] of Object.entries(BOUNDS)) {
    if (input[key] === undefined) continue;
    const n = Number(input[key]);
    if (Number.isFinite(n)) state[key] = clamp(n, lo, hi);
  }
  for (const key of INTEGER_KEYS) state[key] = Math.round(state[key]);
  if (PATTERNS.includes(input.hazardPattern)) state.hazardPattern = input.hazardPattern;
  for (const key of ['primaryStone', 'ritualPigment']) if (HEX.test(String(input[key] || ''))) state[key] = input[key];
  Object.assign(state.layers, input.layers || {});
  return state;
}

// =========================================================================
// 4. PROCEDURAL SUMI-E & RITUAL MARKINGS TEXTURE PAINTER (LAYER 1)
// =========================================================================
/**
 * Paints worn basalt stone, sumi-e brush cracks, concentric ritual sigils,
 * safe lanes and hazard masks onto a 1024 x 1024 2D canvas context.
 */
export function paintRitualPigmentTexture(ctx, state) {
  const size = 1024;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const rand = mulberry32(state.seed + state.instanceVar * 17);

  ctx.clearRect(0, 0, size, size);

  // Base worn stone pigment
  ctx.fillStyle = state.primaryStone;
  ctx.fillRect(0, 0, size, size);

  // Worn stone grain & Sumi-e ink wash mottling
  for (let i = 0; i < 420; i++) {
    const rx = rand() * size;
    const ry = rand() * size;
    const rad = 8 + rand() * 38;
    ctx.fillStyle = rand() > 0.5
      ? `rgba(10, 14, 22, ${0.06 * state.inkWear})`
      : `rgba(148, 163, 184, ${0.04 * state.inkWear})`;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const outerR = size * 0.48;
  const safeEdgeRatio = state.safeEdgeWidth / (state.diameter * 0.5);
  const playableR = outerR * (1.0 - safeEdgeRatio);

  // Hazard Mask Zones (masked out of Safe Lanes and Safe Edge)
  if (state.hazardMask > 0) {
    const hazardAlpha = Math.min(0.75, 0.25 + (state.hazardMask / 65) * 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, playableR * 0.96, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = `rgba(127, 29, 29, ${hazardAlpha})`;
    if (state.hazardPattern === 'radial') {
      const sectorCount = 4;
      const arcSpan = (state.hazardMask / 100) * (Math.PI * 2 / sectorCount);
      for (let s = 0; s < sectorCount; s++) {
        const midAngle = (Math.PI / 4) + s * (Math.PI / 2); // Diagonal quadrants away from N/S/E/W safe lanes
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, playableR * 0.95, midAngle - arcSpan * 0.5, midAngle + arcSpan * 0.5);
        ctx.closePath();
        ctx.fill();
      }
    } else if (state.hazardPattern === 'crescent') {
      const innerHaz = playableR * (0.85 - (state.hazardMask / 100) * 0.55);
      ctx.beginPath();
      ctx.arc(cx, cy, playableR * 0.92, 0, Math.PI * 2);
      ctx.arc(cx, cy, Math.max(playableR * 0.28, innerHaz), 0, Math.PI * 2, true);
      ctx.fill();
    } else {
      const pocketCount = Math.ceil((state.hazardMask / 65) * 14);
      for (let p = 0; p < pocketCount; p++) {
        const ang = (Math.PI / 4) + (p * 1.37);
        const dist = playableR * (0.35 + (p % 3) * 0.2);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, playableR * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Carve out Safe Lanes cleanly from hazard masks
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,1)';
    const laneHalfPx = (2.4 / state.diameter) * size;

    ctx.fillRect(cx - laneHalfPx, 0, laneHalfPx * 2, size); // Lane 1: North-South
    if (state.safeLanes >= 2) ctx.fillRect(0, cy - laneHalfPx, size, laneHalfPx * 2); // Lane 2: East-West
    if (state.safeLanes >= 3) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-laneHalfPx * 0.8, -size * 0.5, laneHalfPx * 1.6, size);
      ctx.restore();
    }
    if (state.safeLanes >= 4) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-Math.PI / 4);
      ctx.fillRect(-laneHalfPx * 0.8, -size * 0.5, laneHalfPx * 1.6, size);
      ctx.restore();
    }

    // Clear center Boss Spawn Anchor circle
    ctx.beginPath();
    ctx.arc(cx, cy, playableR * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Concentric Ritual Markings & Sumi-e Brush Strokes
  ctx.strokeStyle = state.ritualPigment;
  ctx.lineWidth = 4;
  [0.24, 0.55, 0.88].forEach((ratio, idx) => {
    ctx.beginPath();
    ctx.setLineDash(idx === 1 ? [18, 12] : []);
    ctx.arc(cx, cy, playableR * ratio, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Safe Edge Perimeter Ring Band
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, playableR, 0, Math.PI * 2);
  ctx.stroke();

  // Sumi-e Ink Brush Fracture Lines
  ctx.strokeStyle = `rgba(6, 9, 15, ${0.85 * state.inkWear})`;
  ctx.lineWidth = 2.5;
  for (let c = 0; c < 36; c++) {
    let ang = rand() * Math.PI * 2;
    let rad = playableR * (0.25 + rand() * 0.65);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
    for (let step = 0; step < 5; step++) {
      ang += (rand() - 0.5) * 0.25;
      rad += (rand() - 0.3) * 28;
      ctx.lineTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
    }
    ctx.stroke();
  }
}

/** A drawing recorder with the 2D-context calls the painter uses (no canvas available). */
export function createRecordingCanvas() {
  const calls = [];
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      return (...args) => { calls.push([String(key), ...args.map((a) => (Array.isArray(a) ? [...a] : a))]); };
    },
    set(target, key, value) { calls.push(['=' + String(key), value]); target[key] = value; return true; },
  });
  return { width: 1024, height: 1024, calls, getContext: () => ctx, isRecording: true };
}

function defaultCanvas() {
  const doc = globalThis.document;
  if (doc?.createElement) {
    const canvas = doc.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    if (canvas.getContext?.('2d')) return canvas;
  }
  return createRecordingCanvas();
}

// =========================================================================
// 5. SPATIAL QUERIES
// =========================================================================
export function evaluateFloorHeight(state, x, z) {
  const outerR = state.diameter * 0.5;
  const playableR = outerR - state.safeEdgeWidth;
  const r = Math.hypot(x, z);
  if (r <= playableR) {
    const normR = r / Math.max(playableR, 0.1);
    return -0.15 * (1.0 - normR * normR); // subtle concave combat dish
  } else if (r <= outerR) {
    const t = Math.min(1.0, (r - playableR) / 0.45); // beveled step up onto the safe edge walkway
    return t * state.rimElevation;
  }
  return state.rimElevation;
}

export function isInsideSafeLaneOrAnchor(state, x, z, clearance = 2.4) {
  const r = Math.hypot(x, z);
  const outerR = state.diameter * 0.5;
  if (r < 3.6) return true; // Boss Spawn Core
  if (Math.abs(x) < clearance && Math.abs(z) > outerR * 0.55) return true; // Checkpoint & Exit Gate approaches
  if (Math.abs(x) < clearance) return true;
  if (state.safeLanes >= 2 && Math.abs(z) < clearance) return true;
  if (state.safeLanes >= 3 && Math.abs(x - z) * 0.7071 < clearance * 0.85) return true;
  if (state.safeLanes >= 4 && Math.abs(x + z) * 0.7071 < clearance * 0.85) return true;
  return false;
}

export function isInsideHazardMask(state, x, z) {
  if (state.hazardMask <= 0) return false;
  if (isInsideSafeLaneOrAnchor(state, x, z, 2.2)) return false;
  const playableR = (state.diameter * 0.5) - state.safeEdgeWidth;
  const r = Math.hypot(x, z);
  if (r >= playableR * 0.95) return false;
  if (state.hazardPattern === 'radial') {
    const ang = Math.atan2(z, x);
    const sector = ((ang % (Math.PI / 2)) + (Math.PI / 2)) % (Math.PI / 2);
    const arcSpan = (state.hazardMask / 100) * (Math.PI / 2);
    return Math.abs(sector - Math.PI / 4) < arcSpan * 0.5;
  } else if (state.hazardPattern === 'crescent') {
    const innerHaz = Math.max(playableR * 0.28, playableR * (0.85 - (state.hazardMask / 100) * 0.55));
    return r >= innerHaz && r <= playableR * 0.92;
  }
  const pocketCount = Math.ceil((state.hazardMask / 65) * 14);
  for (let p = 0; p < pocketCount; p++) {
    const ang = (Math.PI / 4) + (p * 1.37);
    const dist = playableR * (0.35 + (p % 3) * 0.2);
    if (Math.hypot(x - Math.cos(ang) * dist, z - Math.sin(ang) * dist) < playableR * 0.14) return true;
  }
  return false;
}

const LOD_RADIAL_SEGMENTS = [48, 28, 16];

// =========================================================================
// 5. GEOMETRY BUILD (LAYERS 1-5)
// =========================================================================
function buildArena(THREE, state, groups, ritualMaterial, canvas, lod) {
  const rand = mulberry32(state.seed + state.instanceVar * 31);
  const radialSegs = LOD_RADIAL_SEGMENTS[lod];
  const outerR = state.diameter * 0.5;
  const playableR = outerR - state.safeEdgeWidth;
  const ground = [];

  // LAYER 2: ARENA FLOOR & SAFE EDGE PERIMETER GEOMETRY
  const ringSegs = 12;
  const floorGeo = new THREE.RingGeometry(0.01, outerR + 0.6, radialSegs, ringSegs);
  floorGeo.rotateX(-Math.PI / 2);
  const fPos = floorGeo.attributes.position;
  const fColors = [];
  const colPlayable = new THREE.Color('#1a222d');
  const colSafeEdge = new THREE.Color('#283545');
  const colOuterLip = new THREE.Color('#0f1620');
  for (let i = 0; i < fPos.count; i++) {
    const vx = fPos.getX(i);
    const vz = fPos.getZ(i);
    const r = Math.hypot(vx, vz);
    let vy = evaluateFloorHeight(state, vx, vz);
    if (r > outerR + 0.15) vy = -0.85; // outer beveled cliff skirt drop
    fPos.setY(i, vy);
    const c = new THREE.Color();
    if (r <= playableR) c.copy(colPlayable);
    else if (r <= outerR + 0.1) c.copy(colSafeEdge);
    else c.copy(colOuterLip);
    fColors.push(c.r, c.g, c.b);
  }
  floorGeo.setAttribute('color', new THREE.Float32BufferAttribute(fColors, 3));
  floorGeo.computeVertexNormals();
  const floorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.08, flatShading: true });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.name = 'ArenaFloorAndSafeEdge';
  groups.floor.add(floorMesh);
  ground.push(floorMesh);

  const edgeGeo = new THREE.EdgesGeometry(floorGeo, 24);
  const edgeLine = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: '#05080d', transparent: true, opacity: 0.6 }));
  edgeLine.name = 'A62-sumi-edge-lines';
  groups.floor.add(edgeLine);

  // Entrance Checkpoint Connector (South, +Z) & Exit Gate Connector (North, -Z)
  const bridgeMat = new THREE.MeshStandardMaterial({ color: '#273344', roughness: 0.8, flatShading: true });
  const checkpointBridge = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 3.6), bridgeMat);
  checkpointBridge.position.set(0, state.rimElevation - 0.15, outerR + 1.4);
  checkpointBridge.name = 'EntranceCheckpointConnector';
  groups.floor.add(checkpointBridge);
  const exitGateBridge = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 3.6), bridgeMat);
  exitGateBridge.position.set(0, state.rimElevation - 0.15, -(outerR + 1.4));
  exitGateBridge.name = 'ExitGateConnector';
  groups.floor.add(exitGateBridge);
  ground.push(checkpointBridge, exitGateBridge);

  // LAYER 1: SURFACE PIGMENT & RITUAL OVERLAY MESH
  const decalGeo = new THREE.CircleGeometry(outerR * 0.99, radialSegs);
  decalGeo.rotateX(-Math.PI / 2);
  const dPos = decalGeo.attributes.position;
  for (let i = 0; i < dPos.count; i++) {
    dPos.setY(i, evaluateFloorHeight(state, dPos.getX(i), dPos.getZ(i)) + 0.015);
  }
  decalGeo.computeVertexNormals();
  const decalMesh = new THREE.Mesh(decalGeo, ritualMaterial);
  decalMesh.name = 'RitualMarkingsOverlay';
  groups.markings.add(decalMesh);
  ground.push(decalMesh); // 1.5 cm over the floor; also covers the floor ring's 1 cm hole at the boss core
  paintRitualPigmentTexture(canvas.getContext('2d'), state);

  // LAYER 3: OBSTACLE SLOTS & ANCHORED PERIMETER PROPS
  const activeObstacles = [];
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#2b3748', roughness: 0.78, flatShading: true });
  const pillarCapMat = new THREE.MeshStandardMaterial({ color: '#d97706', emissive: '#92400e', emissiveIntensity: 0.4, roughness: 0.5 });
  const targetRingR = playableR * 0.62;
  let placed = 0;
  let candidateAttempts = 0;
  while (placed < state.obstacleSlots && candidateAttempts < 32) {
    const baseAngle = ((placed + 0.5) / Math.max(1, state.obstacleSlots)) * Math.PI * 2 + (candidateAttempts * 0.22);
    const jitterR = targetRingR + (rand() - 0.5) * 1.4;
    const ox = Math.cos(baseAngle) * jitterR;
    const oz = Math.sin(baseAngle) * jitterR;
    candidateAttempts++;
    if (isInsideSafeLaneOrAnchor(state, ox, oz, 2.6)) continue;
    if (activeObstacles.some((o) => Math.hypot(o.x - ox, o.z - oz) < 3.4)) continue;

    const baseH = evaluateFloorHeight(state, ox, oz);
    const pRadius = 0.85 + rand() * 0.25;
    const pHeight = 2.4 + rand() * 1.1;
    const pillarMesh = new THREE.Mesh(new THREE.CylinderGeometry(pRadius * 0.82, pRadius, pHeight, 7), pillarMat);
    pillarMesh.name = 'A62-obstacle-pillar';
    pillarMesh.position.set(ox, baseH + pHeight * 0.5 - 0.05, oz);
    pillarMesh.rotation.y = rand() * Math.PI;
    groups.scatter.add(pillarMesh);
    const capMesh = new THREE.Mesh(new THREE.CylinderGeometry(pRadius * 0.86, pRadius * 0.86, 0.14, 7), pillarCapMat);
    capMesh.name = 'A62-ritual-band-cap';
    capMesh.position.set(ox, baseH + pHeight * 0.72, oz);
    groups.scatter.add(capMesh);
    activeObstacles.push({ x: ox, z: oz, radius: pRadius, height: pHeight });
    placed++;
  }

  const propCount = 8;
  const brazierMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, flatShading: true });
  const flameMat = new THREE.MeshBasicMaterial({ color: state.ritualPigment });
  let maxSeatErr = 0;
  for (let i = 0; i < propCount; i++) {
    const ang = (i / propCount) * Math.PI * 2 + (Math.PI / propCount);
    const propR = outerR - Math.min(0.65, state.safeEdgeWidth * 0.25);
    const px = Math.cos(ang) * propR;
    const pz = Math.sin(ang) * propR;
    const groundY = evaluateFloorHeight(state, px, pz);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.15, 6), brazierMat);
    stand.name = 'A62-brazier-stand';
    stand.position.set(px, groundY + 0.575, pz);
    groups.scatter.add(stand);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), flameMat);
    orb.name = 'A62-brazier-flame';
    orb.position.set(px, groundY + 1.32, pz);
    groups.scatter.add(orb);
    maxSeatErr = Math.max(maxSeatErr, Math.abs((stand.position.y - 0.575) - groundY));
  }

  // LAYER 4: RESTRAINED COMBAT FX (continues the same random stream)
  const moteCount = Math.floor((state.fxIntensity / 100) * 160);
  const positions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = rand() * outerR * 0.9;
    positions[i * 3] = Math.cos(ang) * rad;
    positions[i * 3 + 1] = 0.2 + rand() * 3.8;
    positions[i * 3 + 2] = Math.sin(ang) * rad;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const emberMat = new THREE.PointsMaterial({ color: state.ritualPigment, size: 0.11, transparent: true, opacity: state.embersEnabled ? 0.8 : 0.0 });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  emberPoints.name = 'A62-rising-embers';
  emberPoints.visible = state.embersEnabled;
  groups.effects.add(emberPoints);

  const mistMat = new THREE.MeshBasicMaterial({
    color: '#991b1b', transparent: true, depthWrite: false, side: THREE.DoubleSide,
    opacity: state.hazardMistEnabled && state.hazardMask > 0 ? (state.fxIntensity / 100) * 0.24 : 0.0,
  });
  for (let q = 0; q < 4; q++) {
    const ang = (Math.PI / 4) + q * (Math.PI / 2);
    const dist = outerR * 0.48;
    const mistDisc = new THREE.Mesh(new THREE.CircleGeometry(outerR * 0.24, 16), mistMat);
    mistDisc.name = 'A62-hazard-mist';
    mistDisc.rotation.x = -Math.PI / 2;
    mistDisc.position.set(Math.cos(ang) * dist, 0.08, Math.sin(ang) * dist);
    groups.effects.add(mistDisc);
  }

  return { activeObstacles, emberPoints, ground, propSeatMaxError: maxSeatErr, outerR, playableR };
}

// =========================================================================
// 7. ACCEPTANCE CHECKS (the page's T1-T4) & TOPOLOGY WARNINGS
// =========================================================================
export function checkA62Arena(state, arena) {
  const { outerR, playableR } = arena;
  const bossSweepRadius = 4.5;
  const minObstacleDist = arena.activeObstacles.reduce((minD, obs) => Math.min(minD, Math.hypot(obs.x, obs.z) - obs.radius), playableR);
  const dodgeOrbitR = playableR + state.safeEdgeWidth * 0.5;
  let hazardHits = 0;
  for (let i = 0; i <= 20; i++) {
    if (isInsideHazardMask(state, 0, -outerR + (i / 20) * state.diameter)) hazardHits++;
  }
  return {
    playableRadius: playableR,
    minObstacleClearance: minObstacleDist,
    bossHitboxPass: playableR >= 8.5 && minObstacleDist >= bossSweepRadius,
    cameraBoundsPass: state.cameraBounds >= outerR && dodgeOrbitR <= state.cameraBounds,
    checkpointExitHazardHits: hazardHits,
    checkpointExitPass: hazardHits === 0,
    propSeatMaxError: arena.propSeatMaxError,
    propSeatPass: arena.propSeatMaxError < 0.01,
    obstacles: arena.activeObstacles.length,
  };
}

/** Build the owner's A62 into render / collision / sockets. */
export function buildA62BossArena(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA62State(input);
  const lod = [0, 1, 2].includes(Number(options.lod)) ? Number(options.lod) : 0;
  const baseY = Number(options.baseY) || 0;

  const moduleRoot = new THREE.Group();
  moduleRoot.name = state.assetId;
  moduleRoot.position.y = baseY;
  render.add(moduleRoot);
  const groups = { markings: new THREE.Group(), floor: new THREE.Group(), scatter: new THREE.Group(), effects: new THREE.Group() };
  for (const [key, group] of Object.entries(groups)) {
    group.name = 'Layer_' + key[0].toUpperCase() + key.slice(1);
    group.visible = state.layers[key] !== false && !(key === 'effects' && options.effects === false);
    moduleRoot.add(group);
  }

  const canvas = options.canvas || defaultCanvas();
  const ritualTexture = canvas.isRecording ? null : new THREE.CanvasTexture(canvas);
  if (ritualTexture) {
    ritualTexture.colorSpace = THREE.SRGBColorSpace;
    ritualTexture.anisotropy = 4;
  }
  const ritualMaterial = new THREE.MeshStandardMaterial({
    map: ritualTexture, emissiveMap: ritualTexture, emissive: new THREE.Color(state.ritualPigment),
    emissiveIntensity: state.ritualGlow * 0.45, roughness: 0.85, metalness: 0.08,
    transparent: true, polygonOffset: true, polygonOffsetFactor: -1,
  });

  const arena = buildArena(THREE, state, groups, ritualMaterial, canvas, lod);
  if (ritualTexture) ritualTexture.needsUpdate = true;
  for (const mesh of arena.ground) mesh.userData.role = 'walkable-surface';

  // The embers rise as on the page (animate()), while drawn.
  let last = null;
  arena.emberPoints.onBeforeRender = () => {
    const now = (globalThis.performance?.now?.() ?? Date.now()) / 1000;
    const dt = last === null ? 0 : Math.min(now - last, 0.05);
    last = now;
    if (dt <= 0) return;
    const pos = arena.emberPoints.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + dt * 0.35;
      if (y > 4.0) y = 0.2;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  };

  // Collision: the page's obstacle cylinder colliders, the only solids it lists.
  if (state.layers.collider !== false && collision) {
    const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
    for (const obs of arena.activeObstacles) {
      const collider = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius + 0.15, obs.radius + 0.15, obs.height, 12, 1, true), hidden);
      collider.name = 'A62-obstacle-collider';
      collider.position.set(obs.x, baseY + evaluateFloorHeight(state, obs.x, obs.z) + obs.height * 0.5, obs.z);
      collider.userData = { role: 'collider' };
      collision.add(collider);
    }
  }

  if (sockets) {
    const add = (name, x, y, z, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.set(x, y + baseY, z);
      socket.userData = { moduleId: 'A62', protected: state.sourceLock, ...metadata };
      sockets.add(socket);
    };
    add('entrance-checkpoint', 0, state.rimElevation + 0.04, arena.outerR + 1.2, { role: 'checkpoint', radius: 1.4, direction: '+Z' });
    add('boss-core', 0, evaluateFloorHeight(state, 0, 0), 0, { role: 'boss-spawn', radius: 3.6 });
    add('exit-gate', 0, state.rimElevation, -(arena.outerR + 2.4), { role: 'exit-gate', width: 3.4, height: 2.8, direction: '-Z' });
    add('camera-bounds', 0, state.rimElevation + 0.1, 0, { role: 'camera-bounds', radius: state.cameraBounds });
  }

  moduleRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(groups.floor);
  const size = box.getSize(new THREE.Vector3());
  return { state, canvas, bounds: { x: size.x, y: size.y, z: size.z }, checks: checkA62Arena(state, arena) };
}
