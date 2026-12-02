// A52 Stone Gateway & Arch — the owner's module, ported from the long version
// module_a52_stone_gateway_and_arch_sumi_e_stylized_low_poly.html (sections
// 1-4: state, textures, geometry helpers and the StoneGatewayA52 build). The
// build code is copied as written. Changes, all needed to run it in the game:
//   - the class's state and materials stay per instance (one per gateway);
//   - the granite and bronze textures are painted by the owner's canvas code,
//     unchanged, on real canvases in the browser (CanvasTextures, as on the
//     page). Without a canvas (Node tests) a drawing recorder takes the same
//     calls and the materials have no maps;
//   - collision is the page's own set: left jamb, right jamb and the upper arch
//     box (it starts at the spring line, 1.8 m or more up, so the opening stays
//     clear). The navmesh ribbon and the traverser demo are inspection-only;
//   - the spirit motes and the rune pulse run from the first mote's
//     onBeforeRender (map modules get no frame loop);
//   - the protected join anchors and the portal threshold become sockets.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// =========================================================================
// 1. DETERMINISTIC PRNG, STATE & PROTECTED ANCHORS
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

export const A52_PROTECTED_ANCHORS = Object.freeze({
  ANCHOR_LEFT_JOIN: Object.freeze({ id: 'ANCHOR_LEFT_JOIN', label: 'Left Wall Join Anchor', locked: true }),
  ANCHOR_RIGHT_JOIN: Object.freeze({ id: 'ANCHOR_RIGHT_JOIN', label: 'Right Wall Join Anchor', locked: true }),
  ANCHOR_PORTAL_CENTER: Object.freeze({ id: 'ANCHOR_PORTAL_CENTER', label: 'Portal Center Threshold Anchor', locked: true }),
});

export const A52_GEOM_SPECS = Object.freeze([
  { key: 'openingWidth', label: 'Opening Width', unit: 'm', min: 3.0, max: 5.0, step: 0.05 },
  { key: 'openingHeight', label: 'Opening Height', unit: 'm', min: 3.0, max: 6.0, step: 0.05 },
  { key: 'supportWidth', label: 'Support Width', unit: 'm', min: 0.5, max: 1.0, step: 0.02 },
  { key: 'archCurvature', label: 'Arch Curvature', unit: '0.15-1', min: 0.15, max: 1.0, step: 0.02 },
  { key: 'columnBlocks', label: 'Column Blocks', unit: 'blk', min: 3, max: 10, step: 1 },
  { key: 'trim', label: 'Cornice & Trim', unit: '0-1', min: 0.0, max: 1.0, step: 0.05 },
  { key: 'carving', label: 'Carving & Relief', unit: '0-1', min: 0.0, max: 1.0, step: 0.05 },
].map((spec) => Object.freeze(spec)));

function defaultState() {
  return {
    assetId: 'A52_STONE_GATEWAY',
    seed: 52088,
    lod: 0,
    params: { openingWidth: 3.8, openingHeight: 4.5, supportWidth: 0.78, archCurvature: 0.62, columnBlocks: 6, trim: 0.75, carving: 0.72 },
    layers: {
      geometry: true,
      scatter: true,
      effects: true,
      pigment: { graniteHex: '#7d848d', bronzeHex: '#b68a4c', inkWash: 0.55, patina: 0.35 },
    },
  };
}

export const A52_DEFAULT_STATE = Object.freeze(defaultState());
const HEX = /^#[0-9a-f]{6}$/i;

/** Full A52 state: the source default, then explicit values, clamped to the page's GEOM_SPECS. */
export function resolveA52State(input = {}) {
  const state = defaultState();
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if ([0, 1, 2].includes(Number(input.lod))) state.lod = Number(input.lod);
  for (const spec of A52_GEOM_SPECS) {
    const n = Number(input.params?.[spec.key]);
    if (Number.isFinite(n)) state.params[spec.key] = clamp(n, spec.min, spec.max);
  }
  const layers = input.layers || {};
  for (const key of ['geometry', 'scatter', 'effects']) if (typeof layers[key] === 'boolean') state.layers[key] = layers[key];
  const pig = layers.pigment || input.pigment || {};
  for (const key of ['graniteHex', 'bronzeHex']) if (HEX.test(String(pig[key] || ''))) state.layers.pigment[key] = pig[key];
  for (const key of ['inkWash', 'patina']) if (Number.isFinite(Number(pig[key]))) state.layers.pigment[key] = clamp(Number(pig[key]), 0, 1);
  return state;
}

// =========================================================================
// 2. PROCEDURAL SUMI-E STYLIZED REALISM PBR TEXTURES (CANVASES)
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

function generateGranitePBR(seed, graniteHex, inkWash, makeCanvas) {
  const size = 512;
  const colCanvas = makeCanvas();
  const rghCanvas = makeCanvas();
  const bmpCanvas = makeCanvas();
  colCanvas.width = rghCanvas.width = bmpCanvas.width = size;
  colCanvas.height = rghCanvas.height = bmpCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');
  const rCtx = rghCanvas.getContext('2d');
  const bCtx = bmpCanvas.getContext('2d');
  const rng = createRng(seed ^ 0xa52f19);

  // Base granite fill
  cCtx.fillStyle = graniteHex;
  cCtx.fillRect(0, 0, size, size);
  // Base roughness (matte stone ~0.82) & neutral bump
  rCtx.fillStyle = 'rgb(208,208,208)';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  // Painterly sumi-e brushwork strokes (warm & cool mineral washes)
  for (let i = 0; i < 68; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 28 + rng() * 110;
    const ry = 6 + rng() * 26;
    const ang = (rng() - 0.5) * 0.45;
    const dark = rng() > 0.42;
    const a = (0.04 + rng() * 0.14) * (0.35 + inkWash * 0.9);
    cCtx.fillStyle = dark ? `rgba(18, 22, 29, ${a})` : `rgba(218, 226, 236, ${a * 0.65})`;
    cCtx.beginPath();
    cCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    cCtx.fill();

    const rVal = dark ? 226 : 184;
    rCtx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.18)`;
    rCtx.beginPath();
    rCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    rCtx.fill();

    const bVal = dark ? 102 : 154;
    bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.16)`;
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Subtle chisel striations & mineral speckles
  for (let i = 0; i < 1600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = 1 + rng() * 2.4;
    const bright = rng() > 0.55;
    cCtx.fillStyle = bright ? 'rgba(235,240,248,0.08)' : 'rgba(14,17,23,0.14)';
    cCtx.fillRect(x, y, s, s);
    bCtx.fillStyle = bright ? 'rgba(180,180,180,0.22)' : 'rgba(80,80,80,0.22)';
    bCtx.fillRect(x, y, s, s);
  }

  // Soft crevice ink-wash darkening around edges & base weathering
  const grad = cCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, `rgba(15,18,24,${0.18 * inkWash})`);
  grad.addColorStop(0.15, 'rgba(0,0,0,0)');
  grad.addColorStop(0.82, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(12,16,20,${0.32 * inkWash})`);
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  return { colCanvas, rghCanvas, bmpCanvas };
}

function generateBronzePBR(seed, bronzeHex, patina, makeCanvas) {
  const size = 256;
  const colCanvas = makeCanvas();
  const rghCanvas = makeCanvas();
  colCanvas.width = rghCanvas.width = size;
  colCanvas.height = rghCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');
  const rCtx = rghCanvas.getContext('2d');
  const rng = createRng(seed ^ 0xb7092e);

  cCtx.fillStyle = bronzeHex;
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(82,82,82)'; // ~0.32 roughness
  rCtx.fillRect(0, 0, size, size);

  // Brushed metal horizontal streaks
  for (let i = 0; i < 180; i++) {
    const y = rng() * size;
    const h = 1 + rng() * 2;
    cCtx.fillStyle = rng() > 0.5 ? 'rgba(255,235,195,0.09)' : 'rgba(42,28,14,0.12)';
    cCtx.fillRect(0, y, size, h);
    rCtx.fillStyle = rng() > 0.5 ? 'rgba(65,65,65,0.2)' : 'rgba(110,110,110,0.2)';
    rCtx.fillRect(0, y, size, h);
  }

  // Subtle dark patina in crevices
  if (patina > 0.01) {
    for (let i = 0; i < 36; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 8 + rng() * 28;
      cCtx.fillStyle = `rgba(34, 58, 52, ${patina * 0.24})`;
      cCtx.beginPath();
      cCtx.arc(x, y, r, 0, Math.PI * 2);
      cCtx.fill();
      rCtx.fillStyle = `rgba(175, 175, 175, ${patina * 0.35})`;
      rCtx.beginPath();
      rCtx.arc(x, y, r, 0, Math.PI * 2);
      rCtx.fill();
    }
  }
  return { colCanvas, rghCanvas };
}

// =========================================================================
// 3. SCULPTED LOW-POLY GEOMETRY HELPERS (CHAMFERED STONES & VOUSSOIRS)
// =========================================================================
function createChamferedBlockGeometry(THREE, w, h, d, bevel = 0.045, bevelSegments = 1) {
  const b = Math.min(bevel, w * 0.18, h * 0.18, d * 0.18);
  const iw = Math.max(0.02, w - b * 2);
  const ih = Math.max(0.02, h - b * 2);
  const shape = new THREE.Shape();
  shape.moveTo(-iw * 0.5, -ih * 0.5);
  shape.lineTo(iw * 0.5, -ih * 0.5);
  shape.lineTo(iw * 0.5, ih * 0.5);
  shape.lineTo(-iw * 0.5, ih * 0.5);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, d - b * 2), bevelEnabled: b > 0.002, bevelThickness: b, bevelSize: b, bevelSegments, curveSegments: 1,
  });
  geo.center();
  return geo;
}

function createTrapezoidStoneGeometry(THREE, bottomW, topW, h, d, bevel = 0.038, bevelSegments = 1) {
  const b = Math.min(bevel, bottomW * 0.16, topW * 0.16, h * 0.16, d * 0.16);
  const bw = Math.max(0.02, bottomW - b * 2);
  const tw = Math.max(0.02, topW - b * 2);
  const ih = Math.max(0.02, h - b * 2);
  const shape = new THREE.Shape();
  shape.moveTo(-bw * 0.5, -ih * 0.5);
  shape.lineTo(bw * 0.5, -ih * 0.5);
  shape.lineTo(tw * 0.5, ih * 0.5);
  shape.lineTo(-tw * 0.5, ih * 0.5);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, d - b * 2), bevelEnabled: b > 0.002, bevelThickness: b, bevelSize: b, bevelSegments, curveSegments: 1,
  });
  geo.center();
  return geo;
}

// Arch intrados point (x, y) for u in [-1, 1]: segmental -> semicircular -> pointed gothic
export function evalArchPoint(u, halfW, archRise, curvature) {
  const au = Math.abs(u);
  const x = u * halfW;
  const circY = Math.sqrt(Math.max(0, 1.0 - au * au));
  const pointedY = Math.pow(Math.max(0, 1.0 - au), 0.72);
  const pointedBlend = Math.max(0, Math.min(1, (curvature - 0.62) / 0.38));
  const yNorm = circY * (1 - pointedBlend) + pointedY * pointedBlend;
  return { x, y: yNorm * archRise };
}

// =========================================================================
// 4. MODULE A52 — STONE GATEWAY & ARCH (the page's StoneGatewayA52 build)
// =========================================================================
function createMaterials(THREE, state, makeCanvas) {
  const pig = state.layers.pigment;
  const gMaps = generateGranitePBR(state.seed, pig.graniteHex, pig.inkWash, makeCanvas);
  const bMaps = generateBronzePBR(state.seed, pig.bronzeHex, pig.patina, makeCanvas);
  const tex = (canvas, srgb, repeat) => {
    if (canvas.isRecording) return null;
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const texGraniteCol = tex(gMaps.colCanvas, true, true);
  const texGraniteRgh = tex(gMaps.rghCanvas, false, true);
  const texGraniteBmp = tex(gMaps.bmpCanvas, false, true);
  const texBronzeCol = tex(bMaps.colCanvas, true, false);
  const texBronzeRgh = tex(bMaps.rghCanvas, false, false);
  return {
    canvases: [gMaps.colCanvas, gMaps.rghCanvas, gMaps.bmpCanvas, bMaps.colCanvas, bMaps.rghCanvas],
    granite: new THREE.MeshStandardMaterial({
      map: texGraniteCol, roughnessMap: texGraniteRgh, bumpMap: texGraniteBmp, bumpScale: 0.015 + state.params.carving * 0.035,
      roughness: 0.88, metalness: 0.06, flatShading: true,
    }),
    graniteDark: new THREE.MeshStandardMaterial({ map: texGraniteCol, color: new THREE.Color('#6b727d'), roughness: 0.92, metalness: 0.05, flatShading: true }),
    mortar: new THREE.MeshStandardMaterial({ color: new THREE.Color('#2a2e35'), roughness: 0.96, metalness: 0.02, flatShading: true }),
    bronze: new THREE.MeshStandardMaterial({ map: texBronzeCol, roughnessMap: texBronzeRgh, metalness: 0.82, roughness: 0.32, flatShading: true }),
    moss: new THREE.MeshStandardMaterial({ color: new THREE.Color('#4a6650'), roughness: 0.92, metalness: 0.02, flatShading: true }),
    rune: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5ef2da'), emissive: new THREE.Color('#32dfc6'), emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.1, flatShading: true,
    }),
    shimmer: new THREE.MeshBasicMaterial({ color: new THREE.Color('#5ef2da'), transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
  };
}

function buildGateway(THREE, state, layers, mats) {
  const motes = [];
  const p = state.params;
  const lod = state.lod;
  const rng = createRng(state.seed);
  const halfW = p.openingWidth * 0.5;
  const supW = p.supportWidth;
  const depth = Math.max(0.75, supW * 1.18);
  const bevel = lod === 2 ? 0.0 : 0.038;
  const bevelSegs = lod === 0 ? 1 : 0;

  // Arch geometry proportions
  const maxRise = Math.min(halfW * 1.15, p.openingHeight * 0.48);
  const archRise = Math.max(0.35, maxRise * (0.25 + p.archCurvature * 0.75));
  const springY = Math.max(1.8, p.openingHeight - archRise);

  // 1. WIDE STEPPED CHAMFERED PLINTH BASES
  const plinthH1 = 0.26;
  const plinthH2 = 0.20;
  const plinthTotalH = plinthH1 + plinthH2;

  for (const side of [-1, 1]) {
    const cx = side * (halfW + supW * 0.5);

    const p1 = new THREE.Mesh(createChamferedBlockGeometry(THREE, supW + 0.42, plinthH1, depth + 0.42, bevel * 1.2, bevelSegs), mats.graniteDark);
    p1.position.set(cx, plinthH1 * 0.5, 0);
    p1.castShadow = p1.receiveShadow = true;
    layers.geometry.add(p1);

    const p2 = new THREE.Mesh(createChamferedBlockGeometry(THREE, supW + 0.22, plinthH2, depth + 0.22, bevel, bevelSegs), mats.granite);
    p2.position.set(cx, plinthH1 + plinthH2 * 0.5, 0);
    p2.castShadow = p2.receiveShadow = true;
    layers.geometry.add(p2);

    // Recessed dark mortar core inside pillar so joints look genuinely deep
    const shaftH = Math.max(0.8, springY - plinthTotalH - 0.34);
    const core = new THREE.Mesh(new THREE.BoxGeometry(supW * 0.86, shaftH, depth * 0.86), mats.mortar);
    core.position.set(cx, plinthTotalH + shaftH * 0.5, 0);
    layers.geometry.add(core);

    // 2. INTERLOCKING STAGGERED ASHLAR COLUMN BLOCKS
    const courses = Math.round(p.columnBlocks);
    const courseH = shaftH / courses;
    const mortarGap = 0.024;
    for (let c = 0; c < courses; c++) {
      const yCenter = plinthTotalH + (c + 0.5) * courseH;
      const stagger = (c % 2 === 0 ? 1 : -1) * 0.025;
      const jitterX = (rng() - 0.5) * 0.02;
      const jitterD = (rng() - 0.5) * 0.03;
      const matPick = rng() > 0.65 ? mats.graniteDark : mats.granite;
      if (lod < 2 && c % 2 === 1) {
        const dHalf = depth * 0.5 - mortarGap * 0.5;
        for (const zSide of [-1, 1]) {
          const blk = new THREE.Mesh(createChamferedBlockGeometry(THREE, supW + stagger, courseH - mortarGap, dHalf + jitterD * 0.5, bevel, bevelSegs), matPick);
          blk.position.set(cx + jitterX, yCenter, zSide * (dHalf * 0.5 + mortarGap * 0.5));
          blk.castShadow = blk.receiveShadow = true;
          layers.geometry.add(blk);
        }
      } else {
        const blk = new THREE.Mesh(createChamferedBlockGeometry(THREE, supW + stagger, courseH - mortarGap, depth + jitterD, bevel, bevelSegs), matPick);
        blk.position.set(cx + jitterX, yCenter, 0);
        blk.castShadow = blk.receiveShadow = true;
        layers.geometry.add(blk);
      }
    }

    // 6. CARVED RELIEF PILASTERS / RECESSED RUNIC CHANNELS
    if (p.carving > 0.05 && lod < 2) {
      const pilW = Math.max(0.12, supW * (0.28 + p.carving * 0.14));
      const pilD = 0.04 + p.carving * 0.06;
      for (const zFace of [-1, 1]) {
        for (const ribSide of [-1, 1]) {
          const rib = new THREE.Mesh(createChamferedBlockGeometry(THREE, pilW * 0.34, shaftH * 0.92, pilD, bevel * 0.4, 0), mats.graniteDark);
          rib.position.set(cx + ribSide * pilW * 0.48, plinthTotalH + shaftH * 0.5, zFace * (depth * 0.5 + pilD * 0.35));
          rib.castShadow = rib.receiveShadow = true;
          layers.geometry.add(rib);
        }
      }
    }

    // 3. STEPPED MOLDED IMPOST CAPITALS + BURNISHED ANTIQUE BRONZE COLLAR & RIVETS
    const capY = plinthTotalH + shaftH;
    const capH1 = 0.15;
    const capH2 = 0.19;
    const collar = new THREE.Mesh(createChamferedBlockGeometry(THREE, supW + 0.10, 0.11, depth + 0.10, 0.015, 0), mats.bronze);
    collar.position.set(cx, capY + 0.03, 0);
    collar.castShadow = collar.receiveShadow = true;
    layers.geometry.add(collar);
    if (lod < 2) {
      const studGeo = new THREE.OctahedronGeometry(0.032, 0);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const stud = new THREE.Mesh(studGeo, mats.bronze);
          stud.position.set(cx + sx * (supW * 0.5 + 0.055), capY + 0.03, sz * (depth * 0.5 + 0.055));
          layers.geometry.add(stud);
        }
      }
    }
    const cap1 = new THREE.Mesh(createChamferedBlockGeometry(THREE, supW + 0.22, capH1, depth + 0.22, bevel, bevelSegs), mats.granite);
    cap1.position.set(cx, capY + 0.09 + capH1 * 0.5, 0);
    cap1.castShadow = cap1.receiveShadow = true;
    layers.geometry.add(cap1);
    const cap2 = new THREE.Mesh(createChamferedBlockGeometry(THREE, supW + 0.34, capH2, depth + 0.34, bevel, bevelSegs), mats.graniteDark);
    cap2.position.set(cx, capY + 0.09 + capH1 + capH2 * 0.5, 0);
    cap2.castShadow = cap2.receiveShadow = true;
    layers.geometry.add(cap2);
  }

  // 4. RADIALLY ALIGNED TRAPEZOIDAL BEVELED ARCH VOUSSOIRS + PROTRUDING KEYSTONE
  const archSegments = lod === 0 ? 11 : lod === 1 ? 9 : 7; // odd count so the centre is always the keystone
  const midIdx = Math.floor(archSegments / 2);
  const voussoirH = Math.max(0.46, supW * 0.72);
  const archRingDepth = depth * 0.96;
  for (let i = 0; i < archSegments; i++) {
    const u0 = -1 + (2 * i) / archSegments;
    const u1 = -1 + (2 * (i + 1)) / archSegments;
    const um = (u0 + u1) * 0.5;
    const p0 = evalArchPoint(u0, halfW, archRise, p.archCurvature);
    const p1 = evalArchPoint(u1, halfW, archRise, p.archCurvature);
    const pm = evalArchPoint(um, halfW, archRise, p.archCurvature);
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const chord = Math.hypot(dx, dy);
    const tangentAng = Math.atan2(dy, dx);
    const nx = -dy / (chord || 1);
    const ny = dx / (chord || 1);
    const isKeystone = i === midIdx;
    const vH = isKeystone ? voussoirH * 1.28 : voussoirH;
    const vD = isKeystone ? archRingDepth + 0.16 : archRingDepth + (i % 2 === 0 ? 0.03 : 0);
    const bottomW = chord * 0.98;
    const topW = chord * (isKeystone ? 1.38 : 1.18);
    const vGeo = createTrapezoidStoneGeometry(THREE, bottomW, topW, vH, vD, bevel, bevelSegs);
    const vMesh = new THREE.Mesh(vGeo, isKeystone ? mats.granite : i % 2 === 0 ? mats.granite : mats.graniteDark);
    vMesh.position.set(pm.x + nx * (vH * 0.48), springY + pm.y + ny * (vH * 0.48), 0);
    vMesh.rotation.z = tangentAng;
    vMesh.castShadow = vMesh.receiveShadow = true;
    layers.geometry.add(vMesh);

    if (isKeystone) {
      // Bronze crest medallion on the protruding keystone (front & back)
      const medGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.07, 6);
      medGeo.rotateX(Math.PI * 0.5);
      for (const zFace of [-1, 1]) {
        const med = new THREE.Mesh(medGeo, mats.bronze);
        med.position.set(pm.x, springY + pm.y + vH * 0.52, zFace * (vD * 0.5 + 0.02));
        layers.geometry.add(med);
        const kRune = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mats.rune);
        kRune.position.set(pm.x, springY + pm.y + vH * 0.52, zFace * (vD * 0.5 + 0.065));
        layers.effects.add(kRune);
      }
    } else if (lod < 2) {
      // Glowing engraved cyan-jade runes along the inner arch voussoirs
      for (const zFace of [-1, 1]) {
        const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.025), mats.rune);
        rBar.position.set(pm.x + nx * (vH * 0.32), springY + pm.y + ny * (vH * 0.32), zFace * (vD * 0.5 + 0.015));
        rBar.rotation.z = tangentAng;
        layers.effects.add(rBar);
      }
    }
  }

  // 5. CONFIGURABLE UPPER CORNICE / STEPPED TRIM CAPSTONES WITH BRONZE ACCENTS
  const crownTopY = springY + archRise + voussoirH * 1.12;
  if (p.trim > 0.04) {
    const totalSpanW = (halfW + supW) * 2 + 0.24 + p.trim * 0.35;
    const trimH = 0.14 + p.trim * 0.22;
    const cornice1 = new THREE.Mesh(createChamferedBlockGeometry(THREE, totalSpanW * 0.96, trimH * 0.65, depth + 0.24, bevel, bevelSegs), mats.graniteDark);
    cornice1.position.set(0, crownTopY + trimH * 0.25, 0);
    cornice1.castShadow = cornice1.receiveShadow = true;
    layers.geometry.add(cornice1);
    const cornice2 = new THREE.Mesh(createChamferedBlockGeometry(THREE, totalSpanW, trimH * 0.72, depth + 0.38, bevel, bevelSegs), mats.granite);
    cornice2.position.set(0, crownTopY + trimH * 0.85, 0);
    cornice2.castShadow = cornice2.receiveShadow = true;
    layers.geometry.add(cornice2);
    const bronzeTrim = new THREE.Mesh(createChamferedBlockGeometry(THREE, totalSpanW * 0.98, 0.055, depth + 0.30, 0.01, 0), mats.bronze);
    bronzeTrim.position.set(0, crownTopY + trimH * 0.52, 0);
    layers.geometry.add(bronzeTrim);
  }

  // 7. SCATTER LAYER: moss tufts & weathered stone chips on plinths / capitals
  const tuftCount = lod === 2 ? 4 : 10;
  for (let i = 0; i < tuftCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const onCapital = i % 3 === 0;
    const cx = side * (halfW + supW * 0.5) + (rng() - 0.5) * (supW * 0.75);
    const cy = onCapital ? springY - 0.02 : plinthTotalH + 0.02;
    const cz = (rng() > 0.5 ? 1 : -1) * (depth * 0.48 + 0.05);
    const isMoss = rng() > 0.3;
    const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(isMoss ? 0.08 + rng() * 0.07 : 0.05 + rng() * 0.05, 0), isMoss ? mats.moss : mats.graniteDark);
    tuft.scale.set(1.2, 0.65, 1.1);
    tuft.position.set(cx, cy, cz);
    layers.scatter.add(tuft);
  }

  // 8. EFFECTS LAYER: inner portal edge shimmer + rising spirit motes
  const shimmerPts = [];
  for (let i = 0; i <= 18; i++) {
    const u = -1 + (2 * i) / 18;
    const pt = evalArchPoint(u, halfW - 0.03, archRise - 0.03, p.archCurvature);
    shimmerPts.push(new THREE.Vector3(pt.x, springY + pt.y, 0));
  }
  const shimmerCurve = new THREE.CatmullRomCurve3(shimmerPts);
  const shimmerTube = new THREE.Mesh(new THREE.TubeGeometry(shimmerCurve, 20, 0.035, 5, false), mats.shimmer);
  shimmerTube.name = 'A52-portal-shimmer';
  layers.effects.add(shimmerTube);

  const moteCount = lod === 2 ? 4 : 10;
  for (let i = 0; i < moteCount; i++) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), mats.rune);
    m.name = 'A52-spirit-mote';
    const baseX = (rng() - 0.5) * (p.openingWidth * 0.82);
    const baseZ = (rng() - 0.5) * 0.85;
    const phase = rng() * Math.PI * 2;
    const speed = 0.25 + rng() * 0.35;
    m.position.set(baseX, rng() * p.openingHeight * 0.85, baseZ);
    layers.effects.add(m);
    motes.push({ mesh: m, baseX, baseZ, phase, speed, maxY: p.openingHeight * 0.92 });
  }

  // 9. COLLIDERS (strictly left jamb, right jamb, upper arch — open centre corridor)
  const totalTopY = crownTopY + (p.trim > 0.04 ? 0.35 : 0.05);
  const colliders = [
    { id: 'COL_LEFT_JAMB', center: [-(halfW + supW * 0.5), springY * 0.5, 0], size: [supW, springY, depth] },
    { id: 'COL_RIGHT_JAMB', center: [halfW + supW * 0.5, springY * 0.5, 0], size: [supW, springY, depth] },
    { id: 'COL_UPPER_ARCH', center: [0, springY + (totalTopY - springY) * 0.5, 0], size: [(halfW + supW) * 2, Math.max(0.4, totalTopY - springY), depth] },
  ];
  return { motes, colliders, halfW, supW, depth, springY, archRise, crownTopY };
}

/** The page's portal traversability check (agent 0.55 m wide, sampled through the opening). */
export function verifyPortalTraversability(state, colliders, agentWidth = 0.55) {
  let hits = 0;
  for (let s = -6; s <= 6; s++) {
    const z = (s / 6) * 2.4;
    for (const y of [0.4, 1.0, 1.6]) {
      for (const col of colliders) {
        const min = col.center.map((c, i) => c - col.size[i] * 0.5), max = col.center.map((c, i) => c + col.size[i] * 0.5);
        const hitX = 0 >= min[0] - agentWidth * 0.5 && 0 <= max[0] + agentWidth * 0.5;
        const hitY = y >= min[1] && y <= max[1];
        const hitZ = z >= min[2] && z <= max[2];
        if (hitX && hitY && hitZ) hits += 1;
      }
    }
  }
  return { traversable: hits === 0 && state.params.openingWidth >= 3.0 && state.params.openingHeight >= 3.0, hits, colliderCount: colliders.length };
}

/** Build the owner's A52 into render / collision / sockets. */
export function buildA52StoneGateway(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA52State(input);
  if ([0, 1, 2].includes(Number(options.lod))) state.lod = Number(options.lod);
  const baseY = Number(options.baseY) || 0;

  const root = new THREE.Group();
  root.name = state.assetId;
  root.position.y = baseY;
  render.add(root);
  const layers = { geometry: new THREE.Group(), scatter: new THREE.Group(), effects: new THREE.Group() };
  Object.entries(layers).forEach(([k, g]) => { g.name = `Layer_${k}`; root.add(g); });

  const mats = createMaterials(THREE, state, options.canvasFactory || realCanvasOrRecorder);
  const built = buildGateway(THREE, state, layers, mats);
  layers.geometry.visible = state.layers.geometry;
  layers.scatter.visible = state.layers.scatter;
  layers.effects.visible = state.layers.effects && options.effects !== false;

  // The page's updateAnimation() for the motes and the rune pulse (the traverser demo is left out).
  const first = built.motes[0]?.mesh;
  if (first) {
    let last = null;
    first.onBeforeRender = () => {
      const nowMs = globalThis.performance?.now?.() ?? Date.now();
      const dt = last === null ? 0 : Math.min((nowMs - last) / 1000, 0.1);
      if (last !== null && dt <= 0) return;
      last = nowMs;
      mats.rune.emissiveIntensity = 1.35 + 0.35 * Math.sin(nowMs * 0.0032);
      for (const m of built.motes) {
        m.mesh.position.y += dt * m.speed;
        if (m.mesh.position.y > m.maxY) m.mesh.position.y = 0.15;
        m.mesh.position.x = m.baseX + Math.sin(nowMs * 0.0018 + m.phase) * 0.16;
        m.mesh.rotation.y += dt * 1.4;
      }
    };
  }

  if (collision) {
    const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
    for (const spec of built.colliders) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...spec.size), hidden);
      mesh.name = spec.id;
      mesh.position.set(spec.center[0], spec.center[1] + baseY, spec.center[2]);
      mesh.userData = { role: 'collider' };
      collision.add(mesh);
    }
  }

  if (sockets) {
    const add = (anchor, x, y, z, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = anchor.id;
      socket.position.set(x, y + baseY, z);
      socket.userData = { moduleId: 'A52', label: anchor.label, locked: anchor.locked, ...metadata };
      sockets.add(socket);
    };
    const outer = built.halfW + built.supW;
    add(A52_PROTECTED_ANCHORS.ANCHOR_LEFT_JOIN, -outer, 0, 0, { role: 'wall-join', direction: '-X' });
    add(A52_PROTECTED_ANCHORS.ANCHOR_RIGHT_JOIN, outer, 0, 0, { role: 'wall-join', direction: '+X' });
    add(A52_PROTECTED_ANCHORS.ANCHOR_PORTAL_CENTER, 0, 0, 0, { role: 'portal', width: state.params.openingWidth, height: state.params.openingHeight });
  }

  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  layers.geometry.traverse((o) => {
    if (o.isMesh && o.geometry) {
      o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    }
  });
  const sz = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
  return {
    state,
    canvases: mats.canvases,
    colliders: built.colliders,
    dimensions: { w: Number(sz.x.toFixed(2)), h: Number(sz.y.toFixed(2)), d: Number(sz.z.toFixed(2)) },
    checks: verifyPortalTraversability(state, built.colliders),
  };
}
