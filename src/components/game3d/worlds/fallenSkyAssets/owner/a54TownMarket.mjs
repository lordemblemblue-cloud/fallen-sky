// A54 Town Clutter & Market Props — the owner's module, ported from
// module_a54_town_clutter_and_market_props_sumi_e_stylized_low_poly.html
// (sections 1-3: state, texture painters and the TownMarketA54 build). The
// build code is copied as written. Changes, all needed to run it in the game:
//   - state and materials are per instance (one per market cluster);
//   - the wood, fabric, wicker, signboard and pottery textures are painted by
//     the owner's canvas code, unchanged, on real canvases in the browser
//     (CanvasTextures, as on the page). Without a canvas (Node tests) a
//     drawing recorder takes the same calls and the materials have no maps;
//   - collision is the page's own collider list: the stall, the cart, the
//     laundry post, the crates on the ground and the barrels; the NPC lane
//     between stall and cart stays clear (the page's lane check is reported);
//   - the stall lantern's point light is scene lighting and becomes a socket
//     (the lantern core still glows); the market sign anchor and the NPC lane
//     are sockets; lane / collider guides and clay mode are inspection-only;
//   - the sign, lantern, garment sway and mote drift run from the first mote's
//     onBeforeRender (map modules get no frame loop).

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// =========================================================================
// 1. DETERMINISTIC PRNG, STATE & PRESETS
// =========================================================================
function createRng(seedVal) {
  let s = (Number(seedVal) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const A54_THEMES = deepFreeze({
  autumn: { woodHex: '#8a6242', fabricHex: '#b84a39', potteryHex: '#b36345', laundry: ['#b84a39', '#d4a359', '#d9d2c5', '#3d5a73', '#8c4a3e'] },
  indigo: { woodHex: '#736557', fabricHex: '#2f506e', potteryHex: '#6c8f83', laundry: ['#2f506e', '#5a7f8c', '#d8d5cc', '#8f6b47', '#3b4c63'] },
  ash: { woodHex: '#594f47', fabricHex: '#7d3838', potteryHex: '#7a756f', laundry: ['#7d3838', '#5c5852', '#c7bfb4', '#9e7c4c', '#3d3f45'] },
});

export const A54_GEOM_SPECS = deepFreeze([
  { key: 'crateSize', label: 'Crate Size', unit: 'm', min: 0.3, max: 1.0, step: 0.02 },
  { key: 'barrelSize', label: 'Barrel Size', unit: 'm', min: 0.4, max: 0.8, step: 0.02 },
  { key: 'stallWidth', label: 'Stall Width', unit: 'm', min: 2.0, max: 4.0, step: 0.05 },
  { key: 'cartLength', label: 'Cart Length', unit: 'm', min: 1.5, max: 3.0, step: 0.05 },
  { key: 'damage', label: 'Damage & Tilt', unit: '%', min: 0, max: 100, step: 1 },
]);

export const A54_PLACE_SPECS = deepFreeze([
  { key: 'clusterSpread', label: 'Cluster Spread', unit: 'm', min: 0.2, max: 1.4, step: 0.05 },
  { key: 'cartOffset', label: 'Cart Offset', unit: 'm', min: 0.2, max: 1.8, step: 0.05 },
  { key: 'npcLaneWidth', label: 'NPC Lane Width', unit: 'm', min: 1.2, max: 2.8, step: 0.05 },
  { key: 'scatterDensity', label: 'Scatter Density', unit: '%', min: 0, max: 100, step: 5 },
]);

function defaultState() {
  return {
    assetId: 'A54-TOWN-MARKET-001',
    seed: 54091,
    lod: 0,
    anchorsLocked: true,
    geom: { crateSize: 0.60, barrelSize: 0.58, stallWidth: 3.0, cartLength: 2.2, damage: 18, canopySag: 0.14 },
    placement: { clusterSpread: 0.55, cartOffset: 0.55, npcLaneWidth: 1.6, scatterDensity: 80 },
    pigment: { theme: 'autumn', fabricColor: '#b84a39', fabricPattern: 'striped', woodWear: 42 },
    layers: { geometry: true, pigment: true, scatter: true, effects: true },
  };
}

export const A54_DEFAULT_STATE = deepFreeze(defaultState());
const HEX = /^#[0-9a-f]{6}$/i;

/** Full A54 state: the source default, then explicit values, clamped to the page's specs. */
export function resolveA54State(input = {}) {
  const state = defaultState();
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if ([0, 1, 2].includes(Number(input.lod))) state.lod = Number(input.lod);
  for (const spec of A54_GEOM_SPECS) {
    const n = Number(input.geom?.[spec.key]);
    if (Number.isFinite(n)) state.geom[spec.key] = clamp(n, spec.min, spec.max);
  }
  if (Number.isFinite(Number(input.geom?.canopySag))) state.geom.canopySag = Number(input.geom.canopySag);
  for (const spec of A54_PLACE_SPECS) {
    const n = Number(input.placement?.[spec.key]);
    if (Number.isFinite(n)) state.placement[spec.key] = clamp(n, spec.min, spec.max);
  }
  // The page's presets (variant select "preset_<theme>"): theme, its fabric colour and pattern.
  if (A54_THEMES[input.preset]) {
    state.preset = input.preset;
    state.pigment.theme = input.preset;
    state.pigment.fabricColor = A54_THEMES[input.preset].fabricHex;
    state.pigment.fabricPattern = input.preset === 'indigo' ? 'sumi_wave' : input.preset === 'ash' ? 'solid' : 'striped';
  }
  const pig = input.pigment || {};
  if (A54_THEMES[pig.theme]) state.pigment.theme = pig.theme;
  if (HEX.test(String(pig.fabricColor || ''))) state.pigment.fabricColor = pig.fabricColor;
  if (['striped', 'sumi_wave', 'solid'].includes(pig.fabricPattern)) state.pigment.fabricPattern = pig.fabricPattern;
  if (Number.isFinite(Number(pig.woodWear))) state.pigment.woodWear = clamp(Number(pig.woodWear), 0, 100);
  Object.assign(state.layers, input.layers || {});
  return state;
}

// =========================================================================
// 2. PROCEDURAL SUMI-E PBR TEXTURE PAINTERS (CANVASES)
// =========================================================================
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
      return (...args) => { calls.push([String(key), ...args]); };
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

function createWoodTextures(seed, baseHex, wearPct, makeCanvas) {
  const size = 256;
  const col = makeCanvas();
  const rgh = makeCanvas();
  const bmp = makeCanvas();
  col.width = rgh.width = bmp.width = size;
  col.height = rgh.height = bmp.height = size;
  const c = col.getContext('2d');
  const r = rgh.getContext('2d');
  const b = bmp.getContext('2d');
  const rng = createRng(seed ^ 0x54a11);
  const wear = wearPct / 100;

  c.fillStyle = baseHex;
  c.fillRect(0, 0, size, size);
  r.fillStyle = `rgb(${Math.round(185 + wear * 55)},${Math.round(185 + wear * 55)},${Math.round(185 + wear * 55)})`;
  r.fillRect(0, 0, size, size);
  b.fillStyle = 'rgb(128,128,128)';
  b.fillRect(0, 0, size, size);

  // Longitudinal grain streaks
  for (let i = 0; i < 110; i++) {
    const y = rng() * size;
    const h = 1 + rng() * 4;
    const dark = rng() > 0.38;
    c.fillStyle = dark ? `rgba(22, 16, 12, ${0.06 + rng() * 0.14 + wear * 0.12})` : `rgba(235, 215, 185, ${0.04 + wear * 0.09})`;
    c.fillRect(0, y, size, h);
    b.fillStyle = dark ? 'rgba(90,90,90,0.28)' : 'rgba(165,165,165,0.22)';
    b.fillRect(0, y, size, h);
  }
  // Plank seams
  for (let p = 1; p < 4; p++) {
    const py = p * (size / 4);
    c.fillStyle = 'rgba(16, 12, 10, 0.55)';
    c.fillRect(0, py - 1, size, 2.5);
    b.fillStyle = 'rgb(40,40,40)';
    b.fillRect(0, py - 1, size, 2.5);
  }
  // Wear scuffs
  if (wear > 0.05) {
    for (let i = 0; i < Math.floor(wear * 40); i++) {
      const x = rng() * size, y = rng() * size;
      c.fillStyle = `rgba(34, 30, 28, ${0.14 * wear})`;
      c.fillRect(x, y, 8 + rng() * 24, 2 + rng() * 5);
    }
  }
  return { col, rgh, bmp };
}

function createFabricTextures(seed, fabricHex, pattern, makeCanvas) {
  const size = 256;
  const col = makeCanvas();
  const bmp = makeCanvas();
  col.width = bmp.width = size;
  col.height = bmp.height = size;
  const c = col.getContext('2d');
  const b = bmp.getContext('2d');
  createRng(seed ^ 0x54f22); // the page creates (and never reads) this generator

  c.fillStyle = fabricHex;
  c.fillRect(0, 0, size, size);
  b.fillStyle = 'rgb(128,128,128)';
  b.fillRect(0, 0, size, size);

  if (pattern === 'striped') {
    c.fillStyle = 'rgba(242, 234, 216, 0.78)';
    for (let x = 0; x < size; x += 32) c.fillRect(x, 0, 14, size);
  } else if (pattern === 'sumi_wave') {
    c.strokeStyle = 'rgba(242, 234, 216, 0.65)';
    c.lineWidth = 3;
    for (let row = 0; row < 8; row++) {
      for (let colIdx = -1; colIdx < 6; colIdx++) {
        const cx = colIdx * 48 + (row % 2) * 24;
        const cy = row * 34 + 16;
        for (const rad of [10, 18, 25]) {
          c.beginPath();
          c.arc(cx, cy, rad, Math.PI, 0);
          c.stroke();
        }
      }
    }
  }
  // Weave grid
  for (let i = 0; i < size; i += 4) {
    c.fillStyle = 'rgba(18, 20, 26, 0.07)';
    c.fillRect(0, i, size, 1);
    c.fillRect(i, 0, 1, size);
    b.fillStyle = 'rgba(150,150,150,0.22)';
    b.fillRect(0, i, size, 1);
    b.fillStyle = 'rgba(105,105,105,0.22)';
    b.fillRect(i, 0, 1, size);
  }
  const grad = c.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, 'rgba(14,16,22,0.18)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(14,16,22,0.24)');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);
  return { col, bmp };
}

function createWickerTexture(seed, makeCanvas) {
  const size = 128;
  const col = makeCanvas();
  col.width = col.height = size;
  const c = col.getContext('2d');
  c.fillStyle = '#a88352';
  c.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 16) {
      const offset = (y / 8) % 2 === 0 ? 0 : 8;
      c.fillStyle = '#c49f6c';
      c.fillRect((x + offset) % size, y, 12, 6);
      c.strokeStyle = 'rgba(42, 28, 16, 0.55)';
      c.strokeRect((x + offset) % size, y, 12, 6);
    }
  }
  return col;
}

function createSignboardTexture(seed, accentHex, makeCanvas) {
  const w = 256, h = 128;
  const col = makeCanvas();
  col.width = w; col.height = h;
  const c = col.getContext('2d');
  c.fillStyle = '#473628';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#c49b5a';
  c.lineWidth = 6;
  c.strokeRect(8, 8, w - 16, h - 16);
  c.strokeStyle = '#ebe2d0';
  c.lineWidth = 4;
  c.beginPath();
  c.arc(64, 64, 30, 0.2, Math.PI * 1.9);
  c.stroke();
  c.fillStyle = accentHex;
  c.beginPath();
  c.arc(64, 64, 14, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#efe7d8';
  c.fillRect(114, 38, 108, 8);
  c.fillRect(114, 58, 82, 7);
  c.fillRect(114, 78, 96, 7);
  c.fillRect(160, 28, 8, 70);
  return col;
}

function createPotteryTexture(baseHex, makeCanvas) {
  const size = 128;
  const col = makeCanvas();
  col.width = col.height = size;
  const c = col.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#d8d0c3');
  g.addColorStop(0.28, baseHex);
  g.addColorStop(0.85, '#3b2d26');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  c.fillStyle = 'rgba(20,22,28,0.28)';
  c.fillRect(0, 32, size, 6);
  c.fillRect(0, 44, size, 3);
  return col;
}

// =========================================================================
// 3. MODULE A54 — TOWN CLUTTER & MARKET PROPS (the page's TownMarketA54)
// =========================================================================
function createMaterials(THREE, state, makeCanvas) {
  const th = A54_THEMES[state.pigment.theme] || A54_THEMES.autumn;
  const wTex = createWoodTextures(state.seed, th.woodHex, state.pigment.woodWear, makeCanvas);
  const fTex = createFabricTextures(state.seed, state.pigment.fabricColor, state.pigment.fabricPattern, makeCanvas);
  const wickTex = createWickerTexture(state.seed, makeCanvas);
  const signTex = createSignboardTexture(state.seed, state.pigment.fabricColor, makeCanvas);
  const potTex = createPotteryTexture(th.potteryHex, makeCanvas);
  const canvases = [wTex.col, wTex.rgh, wTex.bmp, fTex.col, fTex.bmp, wickTex, signTex, potTex];
  const tex = (canvas, srgb, wrap) => {
    if (canvas.isRecording) return null;
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = wrap;
    return t;
  };
  const pigment = state.layers.pigment !== false;
  const R = THREE.RepeatWrapping;
  const t = {
    woodCol: tex(wTex.col, true, R), woodRgh: tex(wTex.rgh, false, R), woodBmp: tex(wTex.bmp, false, R),
    fabCol: tex(fTex.col, true, R), fabBmp: tex(fTex.bmp, false, R), wicker: tex(wickTex, true, R),
    sign: tex(signTex, true, THREE.ClampToEdgeWrapping), pot: tex(potTex, true, R),
  };
  const map = (x) => (pigment ? x : null);
  return {
    canvases,
    wood: new THREE.MeshStandardMaterial({ map: map(t.woodCol), roughnessMap: t.woodRgh, bumpMap: t.woodBmp, bumpScale: 0.025, roughness: 0.85, metalness: 0.05, flatShading: true }),
    woodDark: new THREE.MeshStandardMaterial({ map: map(t.woodCol), color: new THREE.Color('#7a6a5e'), roughness: 0.9, metalness: 0.05, flatShading: true }),
    fabric: new THREE.MeshStandardMaterial({ map: map(t.fabCol), bumpMap: t.fabBmp, bumpScale: 0.015, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide, flatShading: true }),
    iron: new THREE.MeshStandardMaterial({ color: new THREE.Color('#3a3f47'), roughness: 0.45, metalness: 0.78, flatShading: true }),
    bronze: new THREE.MeshStandardMaterial({ color: new THREE.Color('#b08850'), roughness: 0.36, metalness: 0.82, flatShading: true }),
    wicker: new THREE.MeshStandardMaterial({ map: map(t.wicker), roughness: 0.92, metalness: 0.02, flatShading: true }),
    pottery: new THREE.MeshStandardMaterial({ map: map(t.pot), roughness: 0.42, metalness: 0.1, flatShading: true }),
    sign: new THREE.MeshStandardMaterial({ map: map(t.sign), roughness: 0.78, metalness: 0.06, flatShading: true }),
    rope: new THREE.MeshStandardMaterial({ color: new THREE.Color('#b59f7e'), roughness: 0.95, flatShading: true }),
    fruit: new THREE.MeshStandardMaterial({ color: new THREE.Color('#d97b38'), roughness: 0.72, flatShading: true }),
    lanternGlow: new THREE.MeshStandardMaterial({ color: new THREE.Color('#ffdfa0'), emissive: new THREE.Color('#ffae42'), emissiveIntensity: 2.0, roughness: 0.25 }),
    mote: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe5b4'), transparent: true, opacity: 0.7 }),
    laundryMats: th.laundry.map((hex) => new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.9, side: THREE.DoubleSide, flatShading: true })),
  };
}

function buildMarket(THREE, state, layers, mats) {
  const colliders = [];
  const registerCollider = (id, cx, cy, cz, sx, sy, sz) => {
    colliders.push({ id, min: [cx - sx * 0.5, cy - sy * 0.5, cz - sz * 0.5], max: [cx + sx * 0.5, cy + sy * 0.5, cz + sz * 0.5] });
  };
  const animatedRefs = { signPivot: null, lanternPivot: null, garments: [], motes: [] };
  const anchors = {};

  const g = state.geom;
  const pl = state.placement;
  const lod = state.lod;
  const rng = createRng(state.seed);
  const dmg = g.damage / 100;
  const halfLane = pl.npcLaneWidth * 0.5;
  anchors.ANCHOR_NPC_LANE_AXIS = { x: 0, width: pl.npcLaneWidth };

  // A. MARKET STALL (west of the NPC lane)
  const stallW = g.stallWidth;
  const stallD = 1.65;
  const stallH = 2.45;
  const stallX = -(halfLane + stallD * 0.5 + 0.35);
  const stallZ = 0;
  const stallGrp = new THREE.Group();
  stallGrp.name = 'A54-market-stall';
  stallGrp.position.set(stallX, 0, stallZ);
  layers.geometry.add(stallGrp);

  const postSize = 0.13;
  const postPositions = [
    [-stallD * 0.5 + 0.1, -stallW * 0.5 + 0.12, stallH - 0.28], // back-left
    [-stallD * 0.5 + 0.1, stallW * 0.5 - 0.12, stallH - 0.28],  // back-right
    [stallD * 0.5 - 0.1, -stallW * 0.5 + 0.12, stallH],         // front-left
    [stallD * 0.5 - 0.1, stallW * 0.5 - 0.12, stallH],          // front-right
  ];
  for (const [px, pz, ph] of postPositions) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(postSize, ph, postSize), mats.woodDark);
    post.position.set(px, ph * 0.5, pz);
    post.castShadow = post.receiveShadow = true;
    stallGrp.add(post);
    if (lod < 2) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.07), mats.woodDark);
      brace.position.set(px, ph - 0.28, pz + (pz < 0 ? 0.18 : -0.18));
      brace.rotation.x = pz < 0 ? 0.72 : -0.72;
      stallGrp.add(brace);
    }
  }
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, stallW + 0.24), mats.woodDark);
  frontBeam.position.set(stallD * 0.5 - 0.1, stallH, 0);
  frontBeam.castShadow = true;
  stallGrp.add(frontBeam);
  const backBeam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, stallW + 0.24), mats.woodDark);
  backBeam.position.set(-stallD * 0.5 + 0.1, stallH - 0.28, 0);
  stallGrp.add(backBeam);

  const counterH = 0.88;
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, stallW - 0.08), mats.wood);
  counterTop.position.set(stallD * 0.5 - 0.34, counterH, 0);
  counterTop.castShadow = counterTop.receiveShadow = true;
  stallGrp.add(counterTop);
  const counterApron = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, stallW - 0.24), mats.wood);
  counterApron.position.set(stallD * 0.5 - 0.08, counterH * 0.5, 0);
  counterApron.castShadow = counterApron.receiveShadow = true;
  stallGrp.add(counterApron);

  // Sagging fabric canopy (sloped back -> front)
  const segX = lod === 0 ? 10 : lod === 1 ? 6 : 3;
  const segZ = lod === 0 ? 12 : lod === 1 ? 6 : 3;
  const canopyGeo = new THREE.PlaneGeometry(stallD + 0.42, stallW + 0.36, segX, segZ);
  canopyGeo.rotateX(-Math.PI * 0.5);
  const cPos = canopyGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const z = cPos.getZ(i);
    const u = (x / (stallD + 0.42)) + 0.5; // 0 back -> 1 front
    const v = (z / (stallW + 0.36));       // -0.5 .. 0.5
    const slopeY = (stallH - 0.24) + u * 0.30;
    const sag = Math.sin(u * Math.PI) * Math.cos(v * Math.PI) * g.canopySag;
    cPos.setY(i, slopeY - sag);
  }
  canopyGeo.computeVertexNormals();
  const canopy = new THREE.Mesh(canopyGeo, mats.fabric);
  canopy.castShadow = canopy.receiveShadow = true;
  stallGrp.add(canopy);
  const valance = new THREE.Mesh(new THREE.PlaneGeometry(stallW + 0.34, 0.26, segZ, 1), mats.fabric);
  valance.rotation.y = Math.PI * 0.5;
  valance.position.set(stallD * 0.5 + 0.20, stallH - 0.08, 0);
  stallGrp.add(valance);
  registerCollider('COL_MARKET_STALL', stallX, stallH * 0.5, stallZ, stallD + 0.1, stallH, stallW + 0.1);

  // Swinging market sign (protected anchor)
  const signBracketZ = stallW * 0.5 - 0.12;
  const signBracketX = stallD * 0.5 + 0.22;
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.07), mats.woodDark);
  bracket.position.set(signBracketX, stallH - 0.22, signBracketZ);
  stallGrp.add(bracket);
  const signPivot = new THREE.Group();
  signPivot.name = 'ANCHOR_MARKET_SIGN';
  signPivot.position.set(signBracketX + 0.18, stallH - 0.26, signBracketZ);
  stallGrp.add(signPivot);
  animatedRefs.signPivot = signPivot;
  anchors.ANCHOR_MARKET_SIGN = [stallX + signBracketX + 0.18, stallH - 0.26, stallZ + signBracketZ];
  for (const cz of [-0.22, 0.22]) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 5), mats.bronze);
    chain.position.set(0, -0.12, cz);
    signPivot.add(chain);
  }
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.72), mats.sign);
  signBoard.position.set(0, -0.42, 0);
  signBoard.castShadow = true;
  signPivot.add(signBoard);

  // Hanging stall lantern (its point light is a socket in the game)
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(stallD * 0.5 + 0.12, stallH - 0.18, -(stallW * 0.5 - 0.12));
  stallGrp.add(lanternPivot);
  animatedRefs.lanternPivot = lanternPivot;
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.035), mats.iron);
  hook.position.set(-0.08, 0, 0);
  lanternPivot.add(hook);
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 6), mats.bronze);
  lCap.position.set(0.04, -0.14, 0);
  lanternPivot.add(lCap);
  const lCore = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.22, 6), mats.lanternGlow);
  lCore.position.set(0.04, -0.28, 0);
  lanternPivot.add(lCore);
  anchors.lanternLight = { position: [stallX + stallD * 0.5 + 0.2, stallH - 0.46, stallZ - (stallW * 0.5 - 0.12)], color: '#ffba66', intensity: 3.2, distance: 6.5, decay: 1.8 };

  // B. HAND CART (east of the NPC lane)
  const cartL = g.cartLength;
  const cartW = Math.min(1.35, Math.max(0.95, cartL * 0.52));
  const cartX = halfLane + pl.cartOffset + cartW * 0.5 + 0.18;
  const cartZ = 0.25;
  const cartGrp = new THREE.Group();
  cartGrp.name = 'A54-hand-cart';
  cartGrp.position.set(cartX, 0, cartZ);
  cartGrp.rotation.y = (rng() - 0.5) * 0.14;
  layers.geometry.add(cartGrp);

  const wheelR = 0.44;
  const bedY = wheelR + 0.16;
  const bed = new THREE.Mesh(new THREE.BoxGeometry(cartW, 0.09, cartL), mats.wood);
  bed.position.set(0, bedY, 0);
  bed.castShadow = bed.receiveShadow = true;
  cartGrp.add(bed);
  const railH = 0.42;
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, railH, cartL), mats.woodDark);
    rail.position.set(sx * (cartW * 0.5 + 0.02), bedY + railH * 0.5, 0);
    rail.rotation.z = -sx * 0.14;
    rail.castShadow = true;
    cartGrp.add(rail);
  }
  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(cartW, railH * 0.9, 0.06), mats.woodDark);
  tailgate.position.set(0, bedY + railH * 0.45, -cartL * 0.5);
  cartGrp.add(tailgate);
  for (const sx of [-1, 1]) {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.05), mats.woodDark);
    shaft.position.set(sx * (cartW * 0.34), bedY - 0.08, cartL * 0.5 + 0.46);
    shaft.rotation.x = 0.16;
    cartGrp.add(shaft);
  }
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, cartW + 0.34, 6), mats.iron);
  axle.rotation.z = Math.PI * 0.5;
  axle.position.set(0, wheelR, 0);
  cartGrp.add(axle);
  const spokes = lod === 0 ? 8 : lod === 1 ? 6 : 4;
  for (const sx of [-1, 1]) {
    const wGrp = new THREE.Group();
    wGrp.position.set(sx * (cartW * 0.5 + 0.12), wheelR, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.045, 6, spokes * 2), mats.iron);
    rim.rotation.y = Math.PI * 0.5;
    wGrp.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 6), mats.woodDark);
    hub.rotation.z = Math.PI * 0.5;
    wGrp.add(hub);
    for (let sp = 0; sp < spokes; sp++) {
      const ang = (sp / spokes) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, wheelR * 1.9, 0.04), mats.wood);
      spoke.rotation.x = ang;
      wGrp.add(spoke);
    }
    cartGrp.add(wGrp);
  }
  registerCollider('COL_MARKET_CART', cartX, bedY + 0.2, cartZ, cartW + 0.38, bedY + 0.7, cartL + 0.3);

  // C. LAUNDRY LINE (stall back post -> free-standing post)
  const postA = new THREE.Vector3(stallX - stallD * 0.5 + 0.1, stallH - 0.35, stallZ - stallW * 0.5 + 0.12);
  const postB = new THREE.Vector3(stallX - stallD * 0.5 - 0.65, stallH - 0.45, stallZ - stallW * 0.5 - 2.1);
  const laundryPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, postB.y + 0.25, 6), mats.woodDark);
  laundryPost.position.set(postB.x, (postB.y + 0.25) * 0.5, postB.z);
  laundryPost.castShadow = true;
  layers.geometry.add(laundryPost);
  registerCollider('COL_LAUNDRY_POST', postB.x, 1.1, postB.z, 0.26, 2.2, 0.26);

  const ropePts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const p = new THREE.Vector3().lerpVectors(postA, postB, t);
    p.y -= Math.sin(t * Math.PI) * 0.32;
    ropePts.push(p);
  }
  const ropeCurve = new THREE.CatmullRomCurve3(ropePts);
  const ropeMesh = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, lod === 2 ? 6 : 14, 0.015, 4, false), mats.rope);
  layers.geometry.add(ropeMesh);

  const garmentCount = lod === 2 ? 3 : 5;
  for (let i = 0; i < garmentCount; i++) {
    const t = (i + 1) / (garmentCount + 1);
    const pt = ropeCurve.getPoint(t);
    const gPivot = new THREE.Group();
    gPivot.position.copy(pt);
    const gw = 0.26 + rng() * 0.14;
    const gh = 0.42 + rng() * 0.22;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh, 2, 2), mats.laundryMats[i % mats.laundryMats.length]);
    cloth.position.y = -gh * 0.5;
    cloth.castShadow = true;
    gPivot.add(cloth);
    gPivot.rotation.y = Math.atan2(postB.x - postA.x, postB.z - postA.z) + Math.PI * 0.5;
    layers.geometry.add(gPivot);
    animatedRefs.garments.push({ pivot: gPivot, phase: rng() * Math.PI * 2 });
  }

  // E. INSTANCED CRATES
  const cs = g.crateSize;
  const crateGeo = new THREE.BoxGeometry(cs, cs, cs);
  const cratePlacements = [
    { x: stallX + 0.25, y: cs * 0.5, z: stallW * 0.5 + cs * 0.72 + pl.clusterSpread * 0.25, ry: 0.18 },
    { x: stallX - 0.35, y: cs * 0.5, z: stallW * 0.5 + cs * 0.85 + pl.clusterSpread * 0.45, ry: -0.25 },
    { x: stallX + 0.12, y: cs * 1.5, z: stallW * 0.5 + cs * 0.76 + pl.clusterSpread * 0.28, ry: 0.42 },
    { x: stallX + 0.32, y: cs * 0.5, z: -(stallW * 0.5 + cs * 0.72 + pl.clusterSpread * 0.22), ry: -0.15 },
    { x: cartX - 0.12, y: bedY + 0.05 + cs * 0.5, z: cartZ - 0.35, ry: 0.08, inCart: true },
    { x: cartX + 0.16, y: bedY + 0.05 + cs * 0.5, z: cartZ + 0.32, ry: -0.22, inCart: true },
    { x: cartX + cartW * 0.5 + cs * 0.65 + pl.clusterSpread * 0.3, y: cs * 0.5, z: cartZ - 0.65, ry: 0.35 },
  ];
  const crateInst = new THREE.InstancedMesh(crateGeo, mats.wood, cratePlacements.length);
  crateInst.name = 'Instanced_Crates';
  crateInst.castShadow = crateInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  cratePlacements.forEach((cp, idx) => {
    let px = cp.x;
    if (!cp.inCart && Math.abs(px) < halfLane + cs * 0.55) px = (px < 0 ? -1 : 1) * (halfLane + cs * 0.58);
    dummy.position.set(px, cp.y, cp.z);
    dummy.rotation.set((rng() - 0.5) * dmg * 0.18, cp.ry + (rng() - 0.5) * 0.2, (rng() - 0.5) * dmg * 0.18);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    crateInst.setMatrixAt(idx, dummy.matrix);
    if (!cp.inCart) registerCollider(`COL_CRATE_${idx}`, px, cp.y, cp.z, cs, cs, cs);
  });
  crateInst.instanceMatrix.needsUpdate = true;
  layers.geometry.add(crateInst);

  // F. INSTANCED BARRELS (LatheGeometry)
  const bs = g.barrelSize;
  const bRad = bs * 0.44;
  const bH = bs * 1.28;
  const barrelPts = [
    new THREE.Vector2(bRad * 0.80, 0),
    new THREE.Vector2(bRad * 0.94, bH * 0.22),
    new THREE.Vector2(bRad * 1.02, bH * 0.50),
    new THREE.Vector2(bRad * 0.94, bH * 0.78),
    new THREE.Vector2(bRad * 0.80, bH),
    new THREE.Vector2(bRad * 0.72, bH),
    new THREE.Vector2(bRad * 0.72, bH * 0.94),
    new THREE.Vector2(0, bH * 0.94),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelPts, lod === 0 ? 12 : lod === 1 ? 8 : 6);
  const barrelSpots = [
    { x: stallX + 0.18, z: -(stallW * 0.5 + bRad * 2.4 + pl.clusterSpread * 0.35) },
    { x: stallX - 0.38, z: -(stallW * 0.5 + bRad * 1.6 + pl.clusterSpread * 0.25) },
    { x: cartX + cartW * 0.5 + bRad * 1.5 + pl.clusterSpread * 0.25, z: cartZ + 0.55 },
    { x: cartX + cartW * 0.5 + bRad * 2.5 + pl.clusterSpread * 0.4, z: cartZ + 0.05 },
    { x: stallX - stallD * 0.5 - bRad * 1.4, z: stallW * 0.5 - 0.2 },
  ];
  const barrelInst = new THREE.InstancedMesh(barrelGeo, mats.woodDark, barrelSpots.length);
  barrelInst.name = 'Instanced_Barrels';
  barrelInst.castShadow = barrelInst.receiveShadow = true;
  barrelSpots.forEach((bp, idx) => {
    let px = bp.x;
    if (Math.abs(px) < halfLane + bRad + 0.08) px = (px < 0 ? -1 : 1) * (halfLane + bRad + 0.12);
    dummy.position.set(px, 0, bp.z);
    dummy.rotation.set((rng() - 0.5) * dmg * 0.12, rng() * Math.PI * 2, (rng() - 0.5) * dmg * 0.12);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    barrelInst.setMatrixAt(idx, dummy.matrix);
    registerCollider(`COL_BARREL_${idx}`, px, bH * 0.5, bp.z, bRad * 2, bH, bRad * 2);
  });
  barrelInst.instanceMatrix.needsUpdate = true;
  layers.geometry.add(barrelInst);

  // SCATTER: baskets with produce, pottery, broom
  const density = pl.scatterDensity / 100;
  const maxBaskets = Math.max(1, Math.round((lod === 2 ? 3 : 6) * density));
  const maxPots = Math.max(1, Math.round((lod === 2 ? 3 : 6) * density));
  const basketInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.15, 0.24, lod === 2 ? 6 : 8), mats.wicker, maxBaskets);
  basketInst.name = 'Instanced_Baskets';
  basketInst.castShadow = true;
  const fruitInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.16, 0), mats.fruit, maxBaskets);
  fruitInst.name = 'Instanced_Produce';
  for (let i = 0; i < maxBaskets; i++) {
    const onCounter = i < Math.min(3, maxBaskets);
    const bx = onCounter ? stallX + stallD * 0.5 - 0.34 : stallX + 0.22 + (rng() - 0.5) * 0.3;
    const by = onCounter ? counterH + 0.16 : 0.12;
    const bz = onCounter ? -stallW * 0.34 + i * (stallW * 0.32) : stallW * 0.5 + 0.95 + i * 0.32;
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.9 + rng() * 0.2);
    dummy.updateMatrix();
    basketInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(bx, by + 0.11, bz);
    dummy.scale.set(1.1, 0.55, 1.1);
    dummy.updateMatrix();
    fruitInst.setMatrixAt(i, dummy.matrix);
  }
  basketInst.instanceMatrix.needsUpdate = true;
  fruitInst.instanceMatrix.needsUpdate = true;
  layers.scatter.add(basketInst, fruitInst);

  const potPts = [new THREE.Vector2(0.08, 0), new THREE.Vector2(0.15, 0.16), new THREE.Vector2(0.13, 0.32), new THREE.Vector2(0.06, 0.42), new THREE.Vector2(0.09, 0.48)];
  const potInst = new THREE.InstancedMesh(new THREE.LatheGeometry(potPts, lod === 2 ? 6 : 10), mats.pottery, maxPots);
  potInst.name = 'Instanced_Pottery';
  potInst.castShadow = true;
  for (let i = 0; i < maxPots; i++) {
    const onCounter = i < 2;
    const px = onCounter ? stallX + stallD * 0.5 - 0.52 : cartX + cartW * 0.5 + 0.45 + (rng() - 0.5) * 0.4;
    const py = onCounter ? counterH + 0.04 : 0;
    const pz = onCounter ? -stallW * 0.22 + i * 0.55 : cartZ - 0.95 - i * 0.26;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.85 + rng() * 0.35);
    dummy.updateMatrix();
    potInst.setMatrixAt(i, dummy.matrix);
  }
  potInst.instanceMatrix.needsUpdate = true;
  layers.scatter.add(potInst);

  const broom = new THREE.Group();
  broom.name = 'A54-broom';
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.35, 5), mats.wood);
  handle.position.y = 0.68;
  const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 6), mats.wicker);
  bristles.position.y = 0.14;
  broom.add(handle, bristles);
  broom.position.set(stallX + stallD * 0.5 - 0.02, 0, stallW * 0.5 - 0.02);
  broom.rotation.z = -0.22;
  broom.rotation.x = 0.15;
  layers.scatter.add(broom);

  // EFFECTS: drifting dust motes
  const moteCount = lod === 2 ? 4 : 12;
  const moteGeo = new THREE.OctahedronGeometry(0.024, 0);
  for (let i = 0; i < moteCount; i++) {
    const m = new THREE.Mesh(moteGeo, mats.mote);
    m.name = 'A54-dust-mote';
    const bx = stallX + (rng() - 0.5) * 3.0;
    const by = 0.5 + rng() * 2.2;
    const bz = (rng() - 0.5) * stallW;
    m.position.set(bx, by, bz);
    layers.effects.add(m);
    animatedRefs.motes.push({ mesh: m, bx, by, bz, phase: rng() * Math.PI * 2 });
  }

  return { colliders, animatedRefs, anchors };
}

/** The page's NPC lane check: no collider may enter the lane between stall and cart. */
export function checkNpcLaneClearance(state, colliders) {
  const halfLane = state.placement.npcLaneWidth * 0.5;
  const collisions = [];
  for (const col of colliders) {
    const overlapsX = col.min[0] < halfLane && col.max[0] > -halfLane;
    const overlapsZ = col.min[2] < 4.5 && col.max[2] > -4.5;
    if (overlapsX && overlapsZ) collisions.push(col.id);
  }
  return { clear: collisions.length === 0 && state.placement.npcLaneWidth >= 1.2, collisions, laneWidth: state.placement.npcLaneWidth };
}

/** Build the owner's A54 into render / collision / sockets. The NPC lane runs along Z through x = 0. */
export function buildA54TownMarket(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA54State(input);
  if ([0, 1, 2].includes(Number(options.lod))) state.lod = Number(options.lod);
  const baseY = Number(options.baseY) || 0;

  const root = new THREE.Group();
  root.name = state.assetId;
  root.position.y = baseY;
  render.add(root);
  const layers = { geometry: new THREE.Group(), scatter: new THREE.Group(), effects: new THREE.Group() };
  layers.geometry.name = 'Layer_Geometry';
  layers.scatter.name = 'Layer_Scatter';
  layers.effects.name = 'Layer_Effects';
  Object.values(layers).forEach((group) => root.add(group));

  const mats = createMaterials(THREE, state, options.canvasFactory || realCanvasOrRecorder);
  const built = buildMarket(THREE, state, layers, mats);
  layers.geometry.visible = state.layers.geometry;
  layers.scatter.visible = state.layers.scatter;
  layers.effects.visible = state.layers.effects && options.effects !== false;

  // The page's updateEffects(): sign, lantern and garment sway, mote drift.
  const first = built.animatedRefs.motes[0]?.mesh;
  if (first) {
    let lastT = null;
    first.onBeforeRender = () => {
      const t = (globalThis.performance?.now?.() ?? Date.now()) * 0.001;
      if (t === lastT) return;
      lastT = t;
      const refs = built.animatedRefs;
      if (refs.signPivot) refs.signPivot.rotation.z = Math.sin(t * 1.6) * 0.07;
      if (refs.lanternPivot) refs.lanternPivot.rotation.z = Math.sin(t * 2.1 + 0.8) * 0.09;
      for (const gm of refs.garments) gm.pivot.rotation.z = Math.sin(t * 2.4 + gm.phase) * 0.14;
      for (const m of refs.motes) {
        m.mesh.position.y = m.by + Math.sin(t * 0.9 + m.phase) * 0.25;
        m.mesh.position.x = m.bx + Math.cos(t * 0.6 + m.phase) * 0.15;
      }
    };
  }

  if (collision) {
    const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
    for (const col of built.colliders) {
      const size = col.max.map((v, i) => v - col.min[i]);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), hidden);
      mesh.name = col.id;
      mesh.position.set((col.min[0] + col.max[0]) * 0.5, (col.min[1] + col.max[1]) * 0.5 + baseY, (col.min[2] + col.max[2]) * 0.5);
      mesh.userData = { role: 'collider' };
      collision.add(mesh);
    }
  }

  if (sockets) {
    const add = (name, position, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.set(position[0], position[1] + baseY, position[2]);
      socket.userData = { moduleId: 'A54', ...metadata };
      sockets.add(socket);
    };
    add('ANCHOR_MARKET_SIGN', built.anchors.ANCHOR_MARKET_SIGN, { role: 'sign', locked: state.anchorsLocked });
    add('ANCHOR_NPC_LANE_AXIS', [0, 0, 0], { role: 'npc-lane', width: built.anchors.ANCHOR_NPC_LANE_AXIS.width, axis: 'Z', locked: state.anchorsLocked });
    add('stall-lantern-light', built.anchors.lanternLight.position, { role: 'light-anchor', light: built.anchors.lanternLight });
  }

  return { state, canvases: mats.canvases, colliders: built.colliders, checks: checkNpcLaneClearance(state, built.colliders) };
}
