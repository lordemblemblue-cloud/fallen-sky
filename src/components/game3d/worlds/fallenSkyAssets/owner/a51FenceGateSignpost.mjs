// A51 Fence, Gate & Signpost — the owner's module, ported from the viewer /
// inspector version a51_fence_gate_and_signpost_viewer_inspector.html
// (sections 1, 2, 4-7). The build code is copied as written. Changes, all
// needed to run it in the game:
//   - state and materials are per instance (the page had one global `state`
//     and shared materials), so one module makes many fences;
//   - the wood and sign textures are painted by the owner's canvas code,
//     unchanged, on real canvases in the browser (CanvasTextures, as on the
//     page). Without a canvas (Node tests) a drawing recorder takes the same
//     calls and the materials have no maps;
//   - collision is the page's own collider set: one box per post, the fence
//     span box, the gate leaf box (it swings with the hinge, so an open gate
//     clears its portal) and the signpost box. NavMesh portal, swing arc and
//     the traveller demo are inspection-only; the gate portal and the sign's
//     text anchor become sockets;
//   - the pollen motes drift per frame from their own onBeforeRender.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (x, y, t) => (1 - t) * x + t * y; // THREE.MathUtils.lerp
const degToRad = (degrees) => degrees * (Math.PI / 180);

// =========================================================================
// 1. DETERMINISTIC PRNG & SUMI-E PROCEDURAL MATERIAL CHANNELS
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

// 4-step quantized toon gradient map for sumi-e stylized cel lighting
function createFourStepToonGradient(THREE) {
  const data = new Uint8Array([
    82, 80, 80, 255,
    146, 142, 140, 255,
    208, 204, 200, 255,
    255, 252, 246, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const A51_PALETTES = deepFreeze({
  aged_cedar: { name: 'Aged Cedar', woodBase: '#8f5d3c', woodGrain: '#4d2e1b', woodSilver: '#9e978e', ironBase: '#2d3138', ironRust: '#7c4328', moss: '#517347', signBoard: '#b88c5a', signInk: '#1c1917' },
  weathered_cypress: { name: 'Weathered Cypress', woodBase: '#a88458', woodGrain: '#634a2e', woodSilver: '#aba59c', ironBase: '#292d33', ironRust: '#753f24', moss: '#4c6e43', signBoard: '#c7a476', signInk: '#1e1b18' },
  charred_yakisugi: { name: 'Charred Yakisugi', woodBase: '#332e2b', woodGrain: '#1a1715', woodSilver: '#686460', ironBase: '#23262b', ironRust: '#844626', moss: '#5a7d4e', signBoard: '#4a413b', signInk: '#f4efe6' },
  silver_driftwood: { name: 'Silver Driftwood', woodBase: '#9b958c', woodGrain: '#59554f', woodSilver: '#c2bdb5', ironBase: '#32363d', ironRust: '#7a452b', moss: '#4f7046', signBoard: '#b5afa6', signInk: '#1b1918' },
});

/** A drawing recorder with the 2D-context calls the painters use (no canvas available). */
export function createRecordingCanvas() {
  const calls = [];
  const gradient = (kind, args) => ({
    toJSON: () => ({ [kind]: args }),
    addColorStop: (...stop) => { calls.push([kind + '.addColorStop', ...stop]); },
  });
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'createRadialGradient' || key === 'createLinearGradient') {
        return (...args) => { calls.push([key, ...args]); return gradient(key, args); };
      }
      return (...args) => { calls.push([String(key), ...args.map((a) => (Array.isArray(a) ? [...a] : a))]); };
    },
    set(target, key, value) { calls.push(['=' + String(key), value]); target[key] = value; return true; },
  });
  return { width: 0, height: 0, calls, getContext: () => ctx, isRecording: true };
}

function realCanvasOrRecorder() {
  const doc = globalThis.document;
  if (doc?.createElement) {
    const canvas = doc.createElement('canvas');
    if (canvas.getContext?.('2d')) return canvas;
  }
  return createRecordingCanvas();
}

function canvasTexture(THREE, canvas) {
  return canvas.isRecording ? null : new THREE.CanvasTexture(canvas);
}

// Procedural aged wood texture (albedo + bump) modulated by weathering & moss
function createWoodTextures(THREE, paletteKey, weatheringPct, mossPct, seed, makeCanvas) {
  const size = 256;
  const pal = A51_PALETTES[paletteKey];
  const rng = mulberry32(seed);
  const wFactor = weatheringPct / 100;
  const mFactor = mossPct / 100;

  const cAlb = makeCanvas();
  cAlb.width = cAlb.height = size;
  const ctx = cAlb.getContext('2d');
  const cBump = makeCanvas();
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d');

  const baseCol = new THREE.Color(pal.woodBase).lerp(new THREE.Color(pal.woodSilver), wFactor * 0.55);
  ctx.fillStyle = `#${baseCol.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Longitudinal grain fibers & age checks
  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.12 + rng() * 2.4) * 10;
    ctx.strokeStyle = rng() > 0.42 ? pal.woodGrain + '38' : 'rgba(255,248,236,0.12)';
    ctx.lineWidth = 1 + rng() * 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(size * 0.5, y + wave * 0.35, size, y);
    ctx.stroke();

    bCtx.strokeStyle = rng() > 0.5 ? '#666666' : '#9a9a9a';
    bCtx.lineWidth = 1;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }

  // Weathering age splits / cracks
  const splitCount = Math.round(4 + wFactor * 18);
  for (let s = 0; s < splitCount; s++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const slen = 18 + rng() * 55;
    ctx.strokeStyle = 'rgba(22, 18, 15, 0.48)';
    ctx.lineWidth = 1 + wFactor * 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + slen, sy + (rng() - 0.5) * 4);
    ctx.stroke();

    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(sx, sy);
    bCtx.lineTo(sx + slen, sy);
    bCtx.stroke();
  }

  // Damp moss seepage along lower / grain edges
  const mossPatches = Math.round(mFactor * 36);
  for (let m = 0; m < mossPatches; m++) {
    const mx = rng() * size;
    const my = rng() * size;
    const mr = 5 + rng() * 16;
    const grad = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
    grad.addColorStop(0, pal.moss + 'cc');
    grad.addColorStop(1, pal.moss + '00');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = canvasTexture(THREE, cAlb);
  if (map) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.needsUpdate = true; }
  const bumpMap = canvasTexture(THREE, cBump);
  if (bumpMap) { bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping; bumpMap.needsUpdate = true; }
  return { map, bumpMap, canvases: [cAlb, cBump] };
}

// Procedural sumi-e signpost plaque inscription texture
function createSignTextTexture(THREE, text, paletteKey, weatheringPct, mossPct, makeCanvas) {
  const w = 512;
  const h = 256;
  const pal = A51_PALETTES[paletteKey];
  const canvas = makeCanvas();
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const wFactor = weatheringPct / 100;

  const boardCol = new THREE.Color(pal.signBoard).lerp(new THREE.Color(pal.woodSilver), wFactor * 0.42);
  ctx.fillStyle = `#${boardCol.getHexString()}`;
  ctx.fillRect(0, 0, w, h);

  // Wood grain & aged ink border
  for (let y = 0; y < h; y += 3) {
    ctx.strokeStyle = y % 6 === 0 ? 'rgba(30,22,15,0.10)' : 'rgba(255,248,236,0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Sumi-e brush border frame
  ctx.strokeStyle = pal.signInk;
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // Decorative mountain crest icon on left
  ctx.fillStyle = pal.signInk;
  ctx.beginPath();
  ctx.moveTo(42, 168);
  ctx.lineTo(74, 96);
  ctx.lineTo(96, 136);
  ctx.lineTo(116, 84);
  ctx.lineTo(150, 168);
  ctx.closePath();
  ctx.fill();

  // Main inscription text
  const cleanText = (text && text.trim().length > 0) ? text.trim() : 'RIDGE TRAIL · D49';
  ctx.fillStyle = pal.signInk;
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cleanText.slice(0, 22), 168, 114);

  ctx.font = '500 18px "Inter", sans-serif';
  ctx.globalAlpha = 0.78;
  ctx.fillText('A51 WAYMARKER · SUMI-E SECTOR', 168, 154);
  ctx.globalAlpha = 1.0;

  // Top-edge moss patina
  if (mossPct > 10) {
    ctx.fillStyle = pal.moss + '88';
    ctx.fillRect(0, 0, w, 12 + (mossPct / 100) * 16);
  }

  const tex = canvasTexture(THREE, canvas);
  if (tex) tex.needsUpdate = true;
  return { tex, canvas };
}

// =========================================================================
// 2. CONTRACT STATE & SOURCE-LOCKED DEFAULTS
// =========================================================================
const DEFAULTS = {
  assetId: 'A51_Fence_Gate_Signpost',
  seed: 51304,
  sourceLock: true,
  activeLod: 0,
  // Fence Segment Geometry (2–4 m length, 1–1.4 m height)
  fenceLengthM: 3.00,
  postSpacingM: 1.50,
  fenceHeightM: 1.20,
  railCount: 3,
  // Hinged Gate Sub-Assembly
  gateAngleDeg: 0.0,
  gateWidthM: 1.10,
  hingeSide: 'left', // 'left' | 'right'
  // Separate Signpost & Protected Text Anchor
  signText: 'RIDGE TRAIL · D49',
  signStyle: 'cantilever', // 'cantilever' | 'arrow_blade' | 'roofed_kosatsu'
  signAnchorHeightM: 1.52,
  signOffsetX: 2.35,
  signOffsetZ: 0.35,
  signYawDeg: -18,
  // Weathering & Pigment
  palette: 'aged_cedar',
  weatheringPct: 48,
  mossPct: 42,
  rustPct: 35,
  instanceVarPct: 40,
  layers: { geometry: true, pigment: true, scatter: true, effects: true },
};

export const A51_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULTS)));

// The page's slider ranges (bindRangeAndNumber calls).
const BOUNDS = {
  fenceLengthM: [2, 4], postSpacingM: [1, 2], fenceHeightM: [1, 1.4], railCount: [2, 4], gateAngleDeg: [0, 115],
  gateWidthM: [0.9, 1.4], signAnchorHeightM: [1.1, 1.85], weatheringPct: [0, 100], mossPct: [0, 100], rustPct: [0, 100],
};
const FREE_NUMBERS = ['signOffsetX', 'signOffsetZ', 'signYawDeg', 'instanceVarPct'];
const MATERIAL_KEYS = ['palette', 'weatheringPct', 'mossPct', 'rustPct', 'seed', 'signText'];

/** Full A51 state: the source default, then explicit values, clamped like the page's sliders. */
export function resolveA51State(input = {}) {
  const state = JSON.parse(JSON.stringify(DEFAULTS));
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if ([0, 1, 2].includes(Number(input.activeLod))) state.activeLod = Number(input.activeLod);
  for (const [key, [lo, hi]] of Object.entries(BOUNDS)) {
    if (input[key] === undefined) continue;
    const n = Number(input[key]);
    if (Number.isFinite(n)) state[key] = clamp(n, lo, hi);
  }
  state.railCount = Math.round(state.railCount);
  for (const key of FREE_NUMBERS) if (Number.isFinite(Number(input[key]))) state[key] = Number(input[key]);
  if (['left', 'right'].includes(input.hingeSide)) state.hingeSide = input.hingeSide;
  if (['cantilever', 'arrow_blade', 'roofed_kosatsu'].includes(input.signStyle)) state.signStyle = input.signStyle;
  if (A51_PALETTES[input.palette]) state.palette = input.palette;
  if (typeof input.signText === 'string') state.signText = input.signText;
  if (typeof input.sourceLock === 'boolean') state.sourceLock = input.sourceLock;
  Object.assign(state.layers, input.layers || {});
  return state;
}

// =========================================================================
// 4. GEOMETRY & COLLIDER BUILD (FENCE, HINGED GATE, INDEPENDENT SIGNPOST)
// =========================================================================
function buildFence(THREE, state, groups, materials) {
  const { geometryGroup, scatterGroup, effectsGroup, colliders } = groups;
  const addInkEdges = (mesh, parent, thresholdDeg = 22) => {
    if (!mesh.geometry) return;
    const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdDeg);
    const line = new THREE.LineSegments(edges, materials.inkOutline);
    line.position.copy(mesh.position);
    line.rotation.copy(mesh.rotation);
    line.scale.copy(mesh.scale);
    parent.add(line);
  };
  const collider = (geometry, name) => {
    const mesh = new THREE.Mesh(geometry, materials.colliderHidden);
    mesh.name = name;
    mesh.userData = { role: 'collider' };
    return mesh;
  };
  const pollenMotes = [];

  const rng = mulberry32(state.seed);
  const varAmt = state.instanceVarPct / 100;
  const lod = state.activeLod;

  const fenceL = state.fenceLengthM;
  const fenceH = state.fenceHeightM;
  const gateW = state.gateWidthM;
  const totalSpan = fenceL + gateW;
  const startX = -totalSpan * 0.5;
  const fenceEndX = startX + fenceL;
  const gateEndX = fenceEndX + gateW;

  const postW = 0.12;

  // A. FENCE SEGMENT POSTS & RAILS (2–4 m span, 1–1.4 m height, 2–4 rails)
  const bayCount = Math.max(1, Math.round(fenceL / state.postSpacingM));
  const actualSpacing = fenceL / bayCount;
  const postPositionsX = [];
  for (let i = 0; i <= bayCount; i++) postPositionsX.push(startX + i * actualSpacing);
  postPositionsX.push(gateEndX); // terminal gate latch / hinge post

  postPositionsX.forEach((px) => {
    const hJitter = 1.0 + (rng() - 0.5) * 0.04 * varAmt;
    const pH = fenceH * hJitter + 0.08;
    const tiltZ = (rng() - 0.5) * 0.025 * varAmt;

    const postMesh = new THREE.Mesh(new THREE.BoxGeometry(postW, pH, postW), materials.woodMain);
    postMesh.name = 'A51-fence-post';
    postMesh.position.set(px, pH * 0.5, 0);
    postMesh.rotation.z = tiltZ;
    geometryGroup.add(postMesh);
    addInkEdges(postMesh, geometryGroup, 22);

    // Chamfered pyramid cap on every post
    const capGeo = new THREE.ConeGeometry(postW * 0.78, 0.07, 4);
    capGeo.rotateY(Math.PI * 0.25);
    const capMesh = new THREE.Mesh(capGeo, materials.woodTrim);
    capMesh.position.set(px, pH + 0.035, 0);
    capMesh.rotation.z = tiltZ;
    geometryGroup.add(capMesh);
    addInkEdges(capMesh, geometryGroup, 20);

    // Static post collider box
    const colMesh = collider(new THREE.BoxGeometry(postW * 1.15, pH + 0.06, postW * 1.15), 'A51-post-collider');
    colMesh.position.set(px, (pH + 0.06) * 0.5, 0);
    colliders.add(colMesh);

    // Moss cushions anchored to the post footing
    const mossCount = lod === 2 ? 1 : 3;
    for (let m = 0; m < mossCount; m++) {
      const ang = rng() * Math.PI * 2;
      const mMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045 + rng() * 0.025, 0), materials.mossMat);
      mMesh.scale.set(1.25, 0.42, 1.1);
      mMesh.position.set(px + Math.cos(ang) * (postW * 0.62), 0.018, Math.sin(ang) * (postW * 0.62));
      mMesh.visible = state.mossPct > 5;
      scatterGroup.add(mMesh);
    }
  });

  // Horizontal fence rails stitched across every bay
  const railCount = state.railCount;
  const railMinY = 0.24;
  const railMaxY = fenceH - 0.14;
  for (let r = 0; r < railCount; r++) {
    const t = railCount === 1 ? 0.5 : r / (railCount - 1);
    const ry = lerp(railMinY, railMaxY, t);
    for (let b = 0; b < bayCount; b++) {
      const bx0 = postPositionsX[b];
      const bx1 = postPositionsX[b + 1];
      const baySpan = bx1 - bx0;
      const bayCenter = (bx0 + bx1) * 0.5;
      const railMesh = new THREE.Mesh(new THREE.BoxGeometry(baySpan - postW * 0.65, 0.085, 0.042), materials.woodTrim);
      railMesh.name = 'A51-fence-rail';
      railMesh.position.set(bayCenter, ry, 0);
      railMesh.rotation.x = (rng() - 0.5) * 0.03 * varAmt;
      geometryGroup.add(railMesh);
      addInkEdges(railMesh, geometryGroup, 22);

      // Forged iron tenon brackets at post joints
      if (lod < 2) {
        [-1, 1].forEach((side) => {
          const jx = bayCenter + side * (baySpan * 0.5 - postW * 0.55);
          const brk = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.095, 0.052), materials.ironFitting);
          brk.position.set(jx, ry, 0);
          scatterGroup.add(brk);
        });
      }
    }
  }

  // Static fence span collider (blocks passage across the fence segment)
  const fenceColMesh = collider(new THREE.BoxGeometry(fenceL, fenceH, 0.16), 'A51-fence-span-collider');
  fenceColMesh.position.set(startX + fenceL * 0.5, fenceH * 0.5, 0);
  colliders.add(fenceColMesh);

  // B. HINGED GATE SUB-ASSEMBLY (swings around the hinge post)
  const hingeIsLeft = state.hingeSide === 'left';
  const pivotX = hingeIsLeft ? (fenceEndX + postW * 0.5) : (gateEndX - postW * 0.5);
  const dirSign = hingeIsLeft ? 1 : -1;
  const leafSpan = Math.max(0.55, gateW - postW);
  const gateH = fenceH - 0.06;

  const gatePivotGroup = new THREE.Group();
  gatePivotGroup.name = 'A51-gate-pivot';
  gatePivotGroup.position.set(pivotX, 0, 0);
  geometryGroup.add(gatePivotGroup);

  const stileNear = new THREE.Mesh(new THREE.BoxGeometry(0.075, gateH, 0.065), materials.woodMain);
  stileNear.position.set(dirSign * 0.045, gateH * 0.5 + 0.04, 0);
  gatePivotGroup.add(stileNear);
  addInkEdges(stileNear, gatePivotGroup, 22);

  const stileFar = new THREE.Mesh(new THREE.BoxGeometry(0.075, gateH, 0.065), materials.woodMain);
  stileFar.position.set(dirSign * (leafSpan - 0.045), gateH * 0.5 + 0.04, 0);
  gatePivotGroup.add(stileFar);
  addInkEdges(stileFar, gatePivotGroup, 22);

  for (let r = 0; r < railCount; r++) {
    const t = railCount === 1 ? 0.5 : r / (railCount - 1);
    const ry = lerp(railMinY, railMaxY, t);
    const gRail = new THREE.Mesh(new THREE.BoxGeometry(leafSpan - 0.04, 0.08, 0.04), materials.woodTrim);
    gRail.position.set(dirSign * (leafSpan * 0.5), ry, 0);
    gatePivotGroup.add(gRail);
    addInkEdges(gRail, gatePivotGroup, 22);
  }

  // Diagonal cross-brace
  const diagLen = Math.hypot(leafSpan - 0.12, railMaxY - railMinY);
  const diagAng = Math.atan2(railMaxY - railMinY, leafSpan - 0.12);
  const diagBrace = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.065, 0.032), materials.woodMain);
  diagBrace.position.set(dirSign * (leafSpan * 0.5), (railMinY + railMaxY) * 0.5, 0);
  diagBrace.rotation.z = dirSign * diagAng;
  gatePivotGroup.add(diagBrace);
  addInkEdges(diagBrace, gatePivotGroup, 22);

  // Forged iron strap hinges & latch bar (move with the gate)
  [railMinY + 0.05, railMaxY - 0.05].forEach((hy) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.042, 0.074), materials.ironFitting);
    strap.position.set(dirSign * 0.14, hy, 0);
    gatePivotGroup.add(strap);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.07, 8), materials.ironFitting);
    barrel.position.set(0, hy, 0.038);
    gatePivotGroup.add(barrel);
  });
  const latchBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.034, 0.082), materials.ironFitting);
  latchBar.position.set(dirSign * (leafSpan - 0.02), (railMinY + railMaxY) * 0.5 + 0.08, 0);
  gatePivotGroup.add(latchBar);

  // The gate leaf collider rotates with the hinge (in a copy of the pivot, see buildA51FenceGateSignpost).
  const gateCollider = collider(new THREE.BoxGeometry(leafSpan, gateH + 0.04, 0.14), 'A51-gate-leaf-collider');
  gateCollider.position.set(dirSign * (leafSpan * 0.5), (gateH + 0.04) * 0.5, 0);

  // C. SEPARATE SIGNPOST ASSEMBLY (independent X, Z, yaw)
  const signpostGeoGroup = new THREE.Group();
  signpostGeoGroup.name = 'A51-signpost';
  geometryGroup.add(signpostGeoGroup);

  const sPostH = state.signAnchorHeightM + 0.24;
  const sPost = new THREE.Mesh(new THREE.BoxGeometry(0.13, sPostH, 0.13), materials.woodMain);
  sPost.position.set(0, sPostH * 0.5, 0);
  signpostGeoGroup.add(sPost);
  addInkEdges(sPost, signpostGeoGroup, 22);

  const sCap = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.08, 4), materials.woodTrim);
  sCap.position.set(0, sPostH + 0.04, 0);
  sCap.rotation.y = Math.PI * 0.25;
  signpostGeoGroup.add(sCap);
  addInkEdges(sCap, signpostGeoGroup, 20);

  const boardW = 0.78;
  const boardH = 0.36;
  const boardX = 0.28;
  const boardY = state.signAnchorHeightM;

  if (state.signStyle === 'arrow_blade') {
    const shape = new THREE.Shape();
    shape.moveTo(-boardW * 0.5, -boardH * 0.42);
    shape.lineTo(boardW * 0.32, -boardH * 0.42);
    shape.lineTo(boardW * 0.52, 0);
    shape.lineTo(boardW * 0.32, boardH * 0.42);
    shape.lineTo(-boardW * 0.5, boardH * 0.42);
    shape.closePath();
    const extrude = new THREE.ExtrudeGeometry(shape, { depth: 0.036, bevelEnabled: false });
    extrude.translate(0, 0, -0.018);
    const arrowMesh = new THREE.Mesh(extrude, materials.signPlaque);
    arrowMesh.name = 'A51-sign-plaque';
    arrowMesh.position.set(boardX, boardY, 0);
    signpostGeoGroup.add(arrowMesh);
    addInkEdges(arrowMesh, signpostGeoGroup, 22);
  } else {
    const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, 0.038), materials.signPlaque);
    boardMesh.name = 'A51-sign-plaque';
    boardMesh.position.set(boardX, boardY, 0);
    signpostGeoGroup.add(boardMesh);
    addInkEdges(boardMesh, signpostGeoGroup, 22);
    if (state.signStyle === 'roofed_kosatsu') {
      const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.14, 0.045, 0.16), materials.ironFitting);
      roofMesh.position.set(boardX, boardY + boardH * 0.5 + 0.03, 0);
      signpostGeoGroup.add(roofMesh);
      addInkEdges(roofMesh, signpostGeoGroup, 20);
    }
  }

  // Signpost scatter: iron collar bands & base moss cushion
  const signpostScatterGroup = new THREE.Group();
  scatterGroup.add(signpostScatterGroup);
  [-0.12, 0.12].forEach((dy) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.032, 0.15), materials.ironFitting);
    band.position.set(0, boardY + dy, 0);
    signpostScatterGroup.add(band);
  });
  const signMoss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), materials.mossMat);
  signMoss.scale.set(1.3, 0.4, 1.2);
  signMoss.position.set(0.05, 0.02, 0.05);
  signMoss.visible = state.mossPct > 5;
  signpostScatterGroup.add(signMoss);

  // Separate signpost static collider
  const signpostCollider = collider(new THREE.BoxGeometry(0.92, sPostH + 0.06, 0.24), 'A51-signpost-collider');
  colliders.add(signpostCollider);

  // D. EFFECTS: FLOATING MOSS / POLLEN MOTES
  const moteCount = lod === 2 ? 4 : 12;
  const moteGeo = new THREE.SphereGeometry(0.011, 4, 4);
  for (let i = 0; i < moteCount; i++) {
    const m = new THREE.Mesh(moteGeo, materials.pollenMote);
    m.name = 'A51-pollen-mote';
    const bx = (rng() - 0.5) * (totalSpan + 1.2);
    const by = 0.25 + rng() * (fenceH + 0.35);
    const bz = (rng() - 0.5) * 0.9;
    m.position.set(bx, by, bz);
    m.userData = { bx, by, bz, phase: rng() * Math.PI * 2 };
    effectsGroup.add(m);
    pollenMotes.push(m);
  }

  // Gate pose & signpost placement (the page's in-place updates)
  const gateRad = degToRad(state.gateAngleDeg);
  gatePivotGroup.rotation.y = -dirSign * gateRad; // swing outward (+Z) around the hinge post axis
  const clearRatio = Math.sin(Math.min(gateRad, Math.PI * 0.5));
  const gatePassageClearM = Math.round(Math.max(0, (state.gateWidthM - 0.14) * clearRatio) * 100) / 100;

  const ox = state.signOffsetX;
  const oz = state.signOffsetZ;
  const yawRad = degToRad(state.signYawDeg);
  signpostGeoGroup.position.set(ox, 0, oz);
  signpostGeoGroup.rotation.y = yawRad;
  signpostScatterGroup.position.set(ox, 0, oz);
  signpostScatterGroup.rotation.y = yawRad;
  signpostCollider.position.set(ox + Math.cos(yawRad) * 0.24, (sPostH + 0.06) * 0.5, oz - Math.sin(yawRad) * 0.24);
  signpostCollider.rotation.y = yawRad;

  return { gatePivotGroup, gateCollider, pollenMotes, fenceEndX, gateW, postW, gatePassageClearM, sPostH, boardX, boardY };
}

function boundsOf(state) {
  const totalSpan = state.fenceLengthM + state.gateWidthM;
  const maxExtentX = Math.max(totalSpan * 0.5, Math.abs(state.signOffsetX) + 0.65);
  return {
    w: Math.round((totalSpan * 0.5 + maxExtentX) * 100) / 100,
    h: Math.round(Math.max(state.fenceHeightM + 0.14, state.signAnchorHeightM + 0.32) * 100) / 100,
    d: Math.round(Math.max(state.gateWidthM + 0.25, Math.abs(state.signOffsetZ) + 0.45) * 100) / 100,
  };
}

/** Build the owner's A51 into render / collision / sockets. Returns state, gate clearance, bounds and checks. */
export function buildA51FenceGateSignpost(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA51State(input);
  if ([0, 1, 2].includes(Number(options.lod))) state.activeLod = Number(options.lod);
  const baseY = Number(options.baseY) || 0;
  const makeCanvas = options.canvasFactory || realCanvasOrRecorder;

  const moduleRoot = new THREE.Group();
  moduleRoot.name = state.assetId;
  moduleRoot.position.y = baseY;
  render.add(moduleRoot);
  const geometryGroup = new THREE.Group(), pigmentGroup = new THREE.Group(), scatterGroup = new THREE.Group(), effectsGroup = new THREE.Group();
  geometryGroup.name = 'Layer_Geometry';
  pigmentGroup.name = 'Layer_Pigment';
  scatterGroup.name = 'Layer_Scatter';
  effectsGroup.name = 'Layer_Effects';
  moduleRoot.add(geometryGroup, pigmentGroup, scatterGroup, effectsGroup);

  const toonGradient = createFourStepToonGradient(THREE);
  const wood = createWoodTextures(THREE, state.palette, state.weatheringPct, state.mossPct, state.seed, makeCanvas);
  const sign = createSignTextTexture(THREE, state.signText, state.palette, state.weatheringPct, state.mossPct, makeCanvas);
  const initPal = A51_PALETTES[state.palette];
  const materials = {
    woodMain: new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.015, gradientMap: toonGradient }),
    woodTrim: new THREE.MeshToonMaterial({ color: new THREE.Color('#d8cfc4'), map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.018, gradientMap: toonGradient }),
    ironFitting: new THREE.MeshToonMaterial({ color: new THREE.Color(initPal.ironBase), gradientMap: toonGradient }),
    mossMat: new THREE.MeshToonMaterial({ color: new THREE.Color(initPal.moss), gradientMap: toonGradient }),
    signPlaque: new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), map: sign.tex, gradientMap: toonGradient }),
    inkOutline: new THREE.LineBasicMaterial({ color: '#181615', transparent: true, opacity: 0.86 }),
    pollenMote: new THREE.MeshBasicMaterial({ color: '#95b87a', transparent: true, opacity: 0.68 }),
    colliderHidden: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 }),
  };
  // The page's layer switch: without pigment the wood and sign lose their maps.
  if (!state.layers.pigment) materials.woodMain.map = materials.woodTrim.map = materials.signPlaque.map = null;

  const colliders = new THREE.Group();
  colliders.name = 'A51-collision';
  colliders.position.y = baseY;
  const built = buildFence(THREE, state, { geometryGroup, scatterGroup, effectsGroup, colliders }, materials);
  const colliderPivot = new THREE.Group();
  colliderPivot.name = 'A51-gate-pivot-collision';
  colliderPivot.position.copy(built.gatePivotGroup.position);
  colliderPivot.rotation.copy(built.gatePivotGroup.rotation);
  colliderPivot.add(built.gateCollider);
  colliders.add(colliderPivot);
  if (collision) collision.add(colliders);

  // The page's material-only update (updateMaterialsOnlyInPlace) runs whenever the palette, weathering, moss,
  // rust, seed or sign text is edited: iron rust blend, moss tint and moss cushion size. The source default
  // look (as loaded) has none of it, so it is applied only when one of those differs from the default.
  if (MATERIAL_KEYS.some((key) => state[key] !== DEFAULTS[key])) {
    const pal = A51_PALETTES[state.palette];
    materials.ironFitting.color.set(pal.ironBase).lerp(new THREE.Color(pal.ironRust), (state.rustPct / 100) * 0.72);
    materials.mossMat.color.set(pal.moss);
    const mScale = 0.65 + (state.mossPct / 100) * 0.75;
    scatterGroup.traverse((obj) => {
      if (obj.isMesh && obj.material === materials.mossMat) {
        obj.visible = state.mossPct > 5;
        obj.scale.set(1.25 * mScale, 0.42 * mScale, 1.1 * mScale);
      }
    });
  }

  geometryGroup.visible = state.layers.geometry;
  pigmentGroup.visible = state.layers.pigment;
  scatterGroup.visible = state.layers.scatter;
  effectsGroup.visible = state.layers.effects && options.effects !== false;

  // Pollen motes drift as on the page (animate()), while drawn.
  const first = built.pollenMotes[0];
  if (first) {
    let lastFrame = -1;
    first.onBeforeRender = () => {
      const tSec = (globalThis.performance?.now?.() ?? Date.now()) * 0.001;
      if (tSec === lastFrame) return;
      lastFrame = tSec;
      built.pollenMotes.forEach((m) => {
        const d = m.userData;
        m.position.x = d.bx + Math.sin(tSec * 0.7 + d.phase) * 0.12;
        m.position.y = d.by + Math.cos(tSec * 0.9 + d.phase) * 0.06;
      });
    };
  }

  if (sockets) {
    const add = (name, x, y, z, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.set(x, y + baseY, z);
      socket.userData = { moduleId: 'A51', ...metadata };
      sockets.add(socket);
    };
    add('gate-portal', built.fenceEndX + built.gateW * 0.5, 0, 0, {
      role: 'portal', width: built.gateW - built.postW, open: state.gateAngleDeg >= 35.0, clearWidth: built.gatePassageClearM, hinge: state.hingeSide,
    });
    const yaw = degToRad(state.signYawDeg);
    add('sign-text-anchor', state.signOffsetX + Math.cos(yaw) * built.boardX, built.boardY, state.signOffsetZ - Math.sin(yaw) * built.boardX, {
      role: 'text-anchor', text: state.signText, protected: state.sourceLock, style: state.signStyle,
    });
  }

  return {
    state,
    canvases: [...wood.canvases, sign.canvas],
    gatePassageClearM: built.gatePassageClearM,
    gateOpenState: state.gateAngleDeg >= 35.0 ? 'CLEAR' : 'BLOCKED',
    bounds: boundsOf(state),
    checks: { fenceBoundsPass: state.fenceLengthM >= 2.0 && state.fenceLengthM <= 4.0 && state.fenceHeightM >= 1.0 && state.fenceHeightM <= 1.4 },
  };
}
