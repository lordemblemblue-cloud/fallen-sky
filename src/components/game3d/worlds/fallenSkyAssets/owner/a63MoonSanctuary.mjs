// A63 Moon Goddess Sanctuary & Seal Props — the owner's module, ported from
// a63_moon_goddess_sanctuary_and_seal_props.html (sections 1, 2, 4, 5 and the
// checks of 7). The build code is copied as written. Changes, all needed to
// run it in the game:
//   - state is per instance (the page had one global `state`);
//   - the sigil wash is painted by the owner's canvas painter, unchanged, on a
//     real canvas in the browser (a CanvasTexture, as on the page); without a
//     canvas (Node tests) a drawing recorder takes the same calls;
//   - collision: the dais tiers are ground (the steps are lower than a step);
//     the barrier socket pedestals, sigil monoliths and the north lunar
//     obelisk are the solids. The page's barrier collider is a ring outline
//     that seals the dais only in its encounter demo; the barrier panels stay
//     drawn, not solid, until an encounter drives them (the socket carries
//     the ring radius). NavMesh / staging overlays are inspection-only;
//   - the detached goddess actor proxy (a wireframe stand-in for the actor) and
//     the scene lights of the page are left out; the goddess focal anchor and
//     the lunar light anchor are sockets;
//   - the motes drift per frame from their own onBeforeRender.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const degToRad = (degrees) => degrees * (Math.PI / 180);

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
  assetId: 'AST-A63-MOON-SANCTUARY',
  seed: 63019,
  instanceVar: 1,
  sourceLock: true,
  daisRadius: 6.5,       // 4.0 - 12.0 m
  sealPositions: 0,      // 0 - 360 deg angular offset
  barrierSockets: 6,     // 3 - 12 perimeter sockets
  daisHeight: 0.45,      // 0.25 - 1.00 m
  lightIntensity: 1.4,   // 0.0 - 3.0
  effectIntensity: 1.0,  // 0.0 - 2.0
  silverWash: '#334155',
  cyanAccent: '#38bdf8',
  inkWash: 0.80,
  showGoddessProxy: true,
  layers: { pigment: true, dais: true, props: true, effects: true, collider: true },
};

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const A63_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULT_STATE)));

export const A63_PRESET_VARIANTS = deepFreeze({
  Source_Hexagonal_Sanctuary: JSON.parse(JSON.stringify(DEFAULT_STATE)),
  High_Lunar_Convergence: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'AST-A63-LUNAR-CONVERGENCE',
    daisRadius: 8.5, sealPositions: 30, barrierSockets: 8, lightIntensity: 2.3, effectIntensity: 1.65, cyanAccent: '#67e8f9',
  },
  Compact_Sealed_Shrine: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'AST-A63-SEALED-SHRINE',
    daisRadius: 4.8, sealPositions: 0, barrierSockets: 4, daisHeight: 0.35, lightIntensity: 0.9, effectIntensity: 0.7,
  },
});

// The page's slider ranges (its rng-* inputs).
const BOUNDS = {
  daisRadius: [4, 12], sealPositions: [0, 360], barrierSockets: [3, 12], daisHeight: [0.25, 1],
  lightIntensity: [0, 3], effectIntensity: [0, 2], inkWash: [0, 1],
};
const HEX = /^#[0-9a-f]{6}$/i;

/** Full A63 state: default, then preset (`preset`), then explicit values, clamped. */
export function resolveA63State(input = {}) {
  const preset = A63_PRESET_VARIANTS[input.preset] || A63_PRESET_VARIANTS.Source_Hexagonal_Sanctuary;
  const state = JSON.parse(JSON.stringify(preset));
  state.preset = A63_PRESET_VARIANTS[input.preset] ? input.preset : 'Source_Hexagonal_Sanctuary';
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if (Number.isFinite(Number(input.instanceVar))) state.instanceVar = Number(input.instanceVar);
  for (const key of ['sourceLock', 'showGoddessProxy']) if (typeof input[key] === 'boolean') state[key] = input[key];
  for (const [key, [lo, hi]] of Object.entries(BOUNDS)) {
    if (input[key] === undefined) continue;
    const n = Number(input[key]);
    if (Number.isFinite(n)) state[key] = clamp(n, lo, hi);
  }
  state.barrierSockets = Math.round(state.barrierSockets);
  for (const key of ['silverWash', 'cyanAccent']) if (HEX.test(String(input[key] || ''))) state[key] = input[key];
  Object.assign(state.layers, input.layers || {});
  return state;
}

// =========================================================================
// 4. LAYER 1: PROCEDURAL SUMI-E SILVER/CYAN SIGIL WASH PAINTER
// =========================================================================
export function paintSumiESigilTexture(ctx, state) {
  const size = 1024;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const rand = mulberry32(state.seed + state.instanceVar * 19);

  ctx.clearRect(0, 0, size, size);

  // Base silver-slate stone wash
  ctx.fillStyle = state.silverWash;
  ctx.fillRect(0, 0, size, size);

  // Sumi-e ink wash tonal clouds
  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 44;
    ctx.fillStyle = rand() > 0.45
      ? `rgba(11, 15, 20, ${0.09 * state.inkWash})`
      : `rgba(226, 232, 240, ${0.06 * state.inkWash})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const outerR = size * 0.47;

  // Concentric Lunar Phase Rings & Sumi-e Brush Strokes
  ctx.strokeStyle = state.cyanAccent;
  [0.24, 0.46, 0.72, 0.92].forEach((ratio, idx) => {
    ctx.lineWidth = idx === 0 || idx === 3 ? 5 : 3;
    ctx.setLineDash(idx === 1 ? [20, 14] : []);
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * ratio, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Crescent Moon Motif around Central Goddess Focal Anchor
  ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
  ctx.beginPath();
  ctx.arc(cx, cy, outerR * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = state.silverWash;
  ctx.beginPath();
  ctx.arc(cx + outerR * 0.055, cy - outerR * 0.03, outerR * 0.165, 0, Math.PI * 2);
  ctx.fill();

  // Radial Seal Conduits linking Center Anchor to each Barrier Socket
  const count = state.barrierSockets;
  const baseAngleRad = degToRad(state.sealPositions);
  for (let i = 0; i < count; i++) {
    const ang = baseAngleRad + (i / count) * Math.PI * 2 - Math.PI * 0.5;
    const sx = cx + Math.cos(ang) * (outerR * 0.24);
    const sy = cy + Math.sin(ang) * (outerR * 0.24);
    const ex = cx + Math.cos(ang) * (outerR * 0.92);
    const ey = cy + Math.sin(ang) * (outerR * 0.92);
    ctx.strokeStyle = state.cyanAccent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Seal Node Circle at 0.72R
    const nx = cx + Math.cos(ang) * (outerR * 0.72);
    const ny = cy + Math.sin(ang) * (outerR * 0.72);
    ctx.fillStyle = '#0b0f14';
    ctx.beginPath();
    ctx.arc(nx, ny, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Sumi-e Fine Ink Crack & Calligraphic Grain
  ctx.strokeStyle = `rgba(5, 8, 12, ${0.82 * state.inkWash})`;
  ctx.lineWidth = 2;
  for (let k = 0; k < 32; k++) {
    let a = rand() * Math.PI * 2;
    let rad = outerR * (0.26 + rand() * 0.62);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    for (let s = 0; s < 4; s++) {
      a += (rand() - 0.5) * 0.3;
      rad += (rand() - 0.3) * 24;
      ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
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

const LOD_SEGMENTS = [32, 16, 8];

// =========================================================================
// 5. GEOMETRY BUILD (LAYERS 1-4)
// =========================================================================
function buildSanctuary(THREE, state, groups, sigilMaterial, canvas, lod) {
  const rand = mulberry32(state.seed + state.instanceVar * 43);
  const segs = LOD_SEGMENTS[lod];
  const R = state.daisRadius;
  const H = state.daisHeight;
  const ground = [], solids = [];

  // LAYER 2: INDEPENDENT TIERED DAIS & STEPPED RIM GEOMETRY
  const lowerStepR = R + 0.55;
  const lowerH = H * 0.48;
  const lowerGeo = new THREE.CylinderGeometry(lowerStepR * 0.98, lowerStepR, lowerH, segs);
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85, metalness: 0.1, flatShading: true });
  const lowerMesh = new THREE.Mesh(lowerGeo, stoneMat);
  lowerMesh.position.y = lowerH * 0.5;
  lowerMesh.name = 'SanctuaryLowerStep';
  groups.dais.add(lowerMesh);

  const upperH = H * 0.52;
  const upperGeo = new THREE.CylinderGeometry(R * 0.985, R, upperH, segs);
  const upperMat = new THREE.MeshStandardMaterial({ color: '#283548', roughness: 0.82, metalness: 0.12, flatShading: true });
  const upperMesh = new THREE.Mesh(upperGeo, upperMat);
  upperMesh.position.y = lowerH + upperH * 0.5;
  upperMesh.name = 'SanctuaryUpperDais';
  groups.dais.add(upperMesh);
  ground.push(lowerMesh, upperMesh);

  const edgeMat = new THREE.LineBasicMaterial({ color: '#05080c', transparent: true, opacity: 0.7 });
  const lowerEdges = new THREE.LineSegments(new THREE.EdgesGeometry(lowerGeo, 20), edgeMat);
  lowerEdges.position.copy(lowerMesh.position);
  const upperEdges = new THREE.LineSegments(new THREE.EdgesGeometry(upperGeo, 20), edgeMat);
  upperEdges.position.copy(upperMesh.position);
  groups.dais.add(lowerEdges, upperEdges);

  // LAYER 1: SURFACE PIGMENT & SIGIL WASH OVERLAY DISC
  const sigilDiscGeo = new THREE.CircleGeometry(R * 0.975, segs);
  sigilDiscGeo.rotateX(-Math.PI / 2);
  const sigilDiscMesh = new THREE.Mesh(sigilDiscGeo, sigilMaterial);
  sigilDiscMesh.position.y = H + 0.008;
  sigilDiscMesh.name = 'SumiESigilWashDisc';
  groups.pigment.add(sigilDiscMesh);
  paintSumiESigilTexture(canvas.getContext('2d'), state);

  // LAYER 3: SIGIL STONES, BARRIER SOCKETS & LUNAR LIGHT ANCHORS
  const count = state.barrierSockets;
  const baseAngleRad = degToRad(state.sealPositions);
  const socketRingR = R * 0.88;
  const sigilStoneRingR = R * 0.68;
  const monolithMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75, flatShading: true });
  const socketMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, flatShading: true });
  const anchorCrystalMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', emissive: state.cyanAccent, emissiveIntensity: 0.7, roughness: 0.25 });
  const socketPositions = [];
  const sealNodes = [];
  let maxSeatDelta = 0;
  for (let i = 0; i < count; i++) {
    const angle = baseAngleRad + (i / count) * Math.PI * 2 - Math.PI * 0.5; // Seal #1 at the north origin
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const sx = cosA * socketRingR;
    const sz = sinA * socketRingR;
    const sockH = 0.55;
    const sockMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, sockH, 6), socketMat);
    sockMesh.name = 'A63-barrier-socket';
    sockMesh.position.set(sx, H + sockH * 0.5, sz);
    groups.props.add(sockMesh);
    solids.push(sockMesh);

    const gemMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), anchorCrystalMat);
    gemMesh.name = 'A63-socket-crystal';
    gemMesh.position.set(sx, H + sockH + 0.16, sz);
    groups.props.add(gemMesh);
    socketPositions.push(new THREE.Vector3(sx, H + sockH, sz));
    maxSeatDelta = Math.max(maxSeatDelta, Math.abs((sockMesh.position.y - sockH * 0.5) - H));

    const mx = cosA * sigilStoneRingR;
    const mz = sinA * sigilStoneRingR;
    const stoneH = 1.35 + (rand() - 0.5) * 0.25;
    const stoneMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, stoneH, 0.22), monolithMat);
    stoneMesh.name = 'A63-sigil-monolith';
    stoneMesh.position.set(mx, H + stoneH * 0.5, mz);
    stoneMesh.lookAt(0, H + stoneH * 0.5, 0);
    groups.props.add(stoneMesh);
    solids.push(stoneMesh);

    const runeMat = new THREE.MeshBasicMaterial({ color: state.cyanAccent });
    const runeMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.24, stoneH * 0.62), runeMat);
    runeMesh.name = 'A63-sigil-rune';
    runeMesh.position.set(mx - cosA * 0.12, H + stoneH * 0.52, mz - sinA * 0.12);
    runeMesh.lookAt(0, H + stoneH * 0.52, 0);
    groups.props.add(runeMesh);
    sealNodes.push({ index: i, angle, position: new THREE.Vector3(mx, H, mz) });
  }

  // Primary North Lunar Light Anchor Obelisk (Story Anchor)
  const northAnchorZ = -(R + 0.25);
  const obeliskH = 3.4;
  const obeliskMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, obeliskH, 4), monolithMat);
  obeliskMesh.position.set(0, obeliskH * 0.5, northAnchorZ);
  obeliskMesh.name = 'PrimaryNorthLunarAnchor';
  groups.props.add(obeliskMesh);
  solids.push(obeliskMesh);
  const lunarOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), anchorCrystalMat);
  lunarOrb.name = 'A63-lunar-orb';
  lunarOrb.position.set(0, obeliskH + 0.35, northAnchorZ);
  groups.props.add(lunarOrb);

  const minSocketSpacing = socketPositions.length >= 2 ? socketPositions[0].distanceTo(socketPositions[1]) : R * 2;

  // LAYER 4: LUMINOUS FX, LUNAR LIGHT BEAMS & BARRIER ENERGY ARCS (continues the same random stream)
  const beamHeight = 4.6;
  const beamGeo = new THREE.CylinderGeometry(0.45, 1.85, beamHeight, 16, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: state.cyanAccent, transparent: true, opacity: Math.min(0.32, state.lightIntensity * 0.12), side: THREE.DoubleSide, depthWrite: false,
  });
  const centralBeam = new THREE.Mesh(beamGeo, beamMat);
  centralBeam.name = 'A63-lunar-beam';
  centralBeam.position.set(0, H + beamHeight * 0.5, 0);
  groups.effects.add(centralBeam);

  const arcMat = new THREE.MeshBasicMaterial({
    color: state.cyanAccent, transparent: true, opacity: 0.28 * state.effectIntensity, side: THREE.DoubleSide, depthWrite: false,
  });
  for (let i = 0; i < socketPositions.length; i++) {
    const pA = socketPositions[i];
    const pB = socketPositions[(i + 1) % socketPositions.length];
    const chordLen = pA.distanceTo(pB);
    const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
    const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(chordLen, 1.45), arcMat);
    wallMesh.name = 'A63-barrier-energy-panel';
    wallMesh.position.set(mid.x, H + 0.72, mid.z);
    wallMesh.lookAt(0, H + 0.72, 0);
    groups.effects.add(wallMesh);
  }

  const moteCount = 90;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = rand() * Math.PI * 2;
    const rad = rand() * R * 0.92;
    motePos[i * 3] = Math.cos(a) * rad;
    motePos[i * 3 + 1] = H + 0.2 + rand() * 3.2;
    motePos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ color: state.cyanAccent, size: 0.09, transparent: true, opacity: Math.min(0.9, state.effectIntensity * 0.75) });
  const motesPoints = new THREE.Points(moteGeo, moteMat);
  motesPoints.name = 'A63-lunar-motes';
  groups.effects.add(motesPoints);

  return { ground, solids, sealNodes, socketRingR, motesPoints, minSocketSpacing, maxPropSeatDelta: maxSeatDelta, northAnchorZ, obeliskH };
}

// =========================================================================
// 7. ACCEPTANCE CHECKS (the page's T2-T4) & TOPOLOGY WARNINGS
// =========================================================================
export function checkA63Sanctuary(state, built) {
  const safeStagingR = Math.max(2.2, state.daisRadius * 0.56);
  return {
    seals: built.sealNodes.length,
    minSocketSpacing: built.minSocketSpacing,
    sealBarrierPass: built.minSocketSpacing >= 2.2 && built.sealNodes.length === state.barrierSockets,
    safeStagingRadius: safeStagingR,
    safeStagingPass: safeStagingR >= 2.2 && state.daisHeight <= 0.75,
    maxPropSeatDelta: built.maxPropSeatDelta,
    propSeatPass: built.maxPropSeatDelta < 0.005,
    sealPhaseWarning: state.sourceLock && state.sealPositions !== 0,
  };
}

/** Build the owner's A63 into render / collision / sockets. */
export function buildA63MoonSanctuary(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA63State(input);
  const lod = [0, 1, 2].includes(Number(options.lod)) ? Number(options.lod) : 0;
  const baseY = Number(options.baseY) || 0;

  const sanctuaryRoot = new THREE.Group();
  sanctuaryRoot.name = state.assetId;
  sanctuaryRoot.position.y = baseY;
  render.add(sanctuaryRoot);
  const groups = { pigment: new THREE.Group(), dais: new THREE.Group(), props: new THREE.Group(), effects: new THREE.Group() };
  for (const [key, group] of Object.entries(groups)) {
    group.name = 'Layer_' + key[0].toUpperCase() + key.slice(1);
    group.visible = state.layers[key] !== false && !(key === 'effects' && options.effects === false);
    sanctuaryRoot.add(group);
  }

  const canvas = options.canvas || defaultCanvas();
  const sigilTexture = canvas.isRecording ? null : new THREE.CanvasTexture(canvas);
  if (sigilTexture) {
    sigilTexture.colorSpace = THREE.SRGBColorSpace;
    sigilTexture.anisotropy = 4;
  }
  const sigilMaterial = new THREE.MeshStandardMaterial({
    map: sigilTexture, emissiveMap: sigilTexture, emissive: new THREE.Color(state.cyanAccent),
    emissiveIntensity: state.effectIntensity * 0.55, roughness: 0.78, metalness: 0.14,
    transparent: true, polygonOffset: true, polygonOffsetFactor: -1,
  });

  const built = buildSanctuary(THREE, state, groups, sigilMaterial, canvas, lod);
  if (sigilTexture) sigilTexture.needsUpdate = true;
  for (const mesh of built.ground) mesh.userData.role = 'walkable-surface';

  let last = null;
  built.motesPoints.onBeforeRender = () => {
    const now = (globalThis.performance?.now?.() ?? Date.now()) / 1000;
    const dt = last === null ? 0 : Math.min(now - last, 0.05);
    last = now;
    built.motesPoints.rotation.y += dt * 0.08;
  };

  if (state.layers.collider !== false && collision) {
    const collisionRoot = new THREE.Group();
    collisionRoot.name = 'A63-collision';
    collisionRoot.position.y = baseY;
    const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
    for (const mesh of built.solids) {
      const copy = new THREE.Mesh(mesh.geometry, hidden);
      copy.name = mesh.name + '-collider';
      copy.position.copy(mesh.position);
      copy.quaternion.copy(mesh.quaternion);
      copy.userData = { role: 'collider' };
      collisionRoot.add(copy);
    }
    collision.add(collisionRoot);
  }

  if (sockets) {
    const add = (name, x, y, z, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.set(x, y + baseY, z);
      socket.userData = { moduleId: 'A63', protected: state.sourceLock, ...metadata };
      sockets.add(socket);
    };
    add('goddess-focal-anchor', 0, state.daisHeight, 0, { role: 'actor-staging', actor: 'moon-goddess', safeStagingRadius: Math.max(2.2, state.daisRadius * 0.56), detached: true });
    add('north-lunar-anchor', 0, built.obeliskH + 0.35, built.northAnchorZ, { role: 'light-anchor', light: { color: state.cyanAccent, intensity: state.lightIntensity * 4.0, distance: 22, decay: 1.5, at: [0, 3.8, 0] } });
    add('barrier-ring', 0, state.daisHeight + 1.1, 0, { role: 'encounter-barrier', radius: built.socketRingR, height: 2.2, sides: state.barrierSockets });
    built.sealNodes.forEach((node) => add('seal-' + (node.index + 1), node.position.x, node.position.y, node.position.z, { role: 'seal', angle: node.angle }));
  }

  sanctuaryRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(groups.dais).union(new THREE.Box3().setFromObject(groups.props));
  const size = box.getSize(new THREE.Vector3());
  return { state, canvas, bounds: { x: size.x, y: size.y, z: size.z }, checks: checkA63Sanctuary(state, built) };
}
