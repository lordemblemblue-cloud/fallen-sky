// A55 Fountain, Well & Bell Tower — the owner's module, ported from
// module_a55_fountain_well_and_bell_tower_sumi_e_stylized_low_poly.html
// (sections 1-4: state, texture painters, geometry helpers and the
// CivicLandmarkEnsembleA55 build). The build code is copied as written.
// Changes, all needed to run it in the game:
//   - state and materials are per instance (one per civic square);
//   - the limestone, timber, bronze and inscription textures are painted by the
//     owner's canvas code, unchanged, on real canvases in the browser
//     (CanvasTextures, as on the page). Without a canvas (Node tests) a drawing
//     recorder takes the same calls and the materials have no maps;
//   - lights on the page (well lantern, belfry) are scene lighting and become
//     sockets; the civic walker demo and gizmos are inspection-only.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// =========================================================================
// 1. DETERMINISTIC PRNG, CONTRACT SPECIFICATIONS & DEFAULT STATE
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

export const A55_FOUNTAIN_SPECS = deepFreeze([
  { key: 'basinDiameter', label: 'Basin Diameter', unit: 'm', min: 3.0, max: 7.5, step: 0.05, lockedSource: true },
  { key: 'basinHeight', label: 'Basin Wall Height', unit: 'm', min: 0.55, max: 1.35, step: 0.05 },
  { key: 'rimWidth', label: 'Coping Rim Width', unit: 'm', min: 0.22, max: 0.62, step: 0.02 },
  { key: 'waterLevel', label: 'Water Fill Ratio', unit: '%', min: 15, max: 92, step: 1 },
]);
export const A55_TOWER_SPECS = deepFreeze([
  { key: 'towerHeight', label: 'Bell Tower Height [TBD]', unit: 'm', min: 6.0, max: 12.0, step: 0.1 },
  { key: 'towerWidth', label: 'Tower Base Footprint', unit: 'm', min: 2.2, max: 3.6, step: 0.05 },
  { key: 'bellDrop', label: 'Bell Anchor Drop', unit: 'm', min: 0.35, max: 1.30, step: 0.05, lockedSource: true },
]);
export const A55_WELL_SPECS = deepFreeze([
  { key: 'wellDiameter', label: 'Well Curb Diameter', unit: 'm', min: 1.10, max: 2.40, step: 0.05 },
  { key: 'bucketDrop', label: 'Bucket Rope Drop', unit: 'm', min: 0.25, max: 1.45, step: 0.05 },
]);

function defaultState() {
  return {
    assetId: 'A55_FOUNTAIN_WELL_BELLTOWER',
    seed: 55108,
    lod: 0,
    anchorsLocked: true,
    condition: 'intact', // 'intact' | 'cracked' | 'destroyed'
    geom: {
      basinDiameter: 5.00, // source-attributed 5 m fountain diameter
      basinHeight: 0.88,
      rimWidth: 0.38,
      waterLevel: 78,
      towerHeight: 8.60,   // proposed / TBD (distinct from the 13 m watchtower)
      towerWidth: 2.75,
      bellDrop: 0.72,
      wellDiameter: 1.55,
      bucketDrop: 0.68,
      damageSeverity: 0,
    },
    landmarks: { fountain: [0.0, 0.0, 0.0], well: [-4.40, 0.0, -3.10], tower: [4.30, 0.0, -4.10] },
    pigment: {
      limestoneHex: '#c8c2b4',
      timberHex: '#8c5b38',
      bronzeHex: '#b48749',
      waterHex: '#358f9c',
      inkWash: 58,
      patina: 34,
      waterOpacity: 82,
      inscriptionText: 'FONS PRIMUS • WARD OF THE FALLEN SKY',
      inscriptionContrast: 88,
    },
    scatter: { mossDensity: 65, rubbleDensity: 45 },
    fx: { waterActive: true, bellRinging: true, lanternsOn: true, walkerActive: true },
    layers: { geometry: true, clayMode: false, scatter: true, effects: true, gizmos: false },
  };
}

export const A55_DEFAULT_STATE = deepFreeze(defaultState());
export const a55DefaultState = defaultState;

// =========================================================================
// 2. SUMI-E PROCEDURAL PBR TEXTURES & HIGH-CONTRAST INSCRIPTION PLAQUE
// =========================================================================
function hexToRgb(hex) {
  const s = String(hex).replace('#', '');
  const n = parseInt(s.length === 3 ? s.split('').map((c) => c + c).join('') : s, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance([r, g, b]) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export { hexToRgb as a55HexToRgb };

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
      // measureText: the page shrinks the inscription until it fits; a recorder measures 0.6 em per glyph.
      if (key === 'measureText') return (text) => { calls.push(['measureText', text]); return { width: String(text).length * (parseFloat(String(target.font).split(' ')[1]) || 10) * 0.6 }; };
      return (...args) => { calls.push([String(key), ...args]); };
    },
    set(target, key, value) { calls.push(['=' + String(key), value]); target[key] = value; return true; },
  });
  return { width: 0, height: 0, calls, getContext: () => ctx, isRecording: true };
}

export function realCanvasOrRecorder() {
  const doc = globalThis.document;
  if (doc?.createElement) {
    const canvas = doc.createElement('canvas');
    if (canvas.getContext?.('2d')) return canvas;
  }
  return createRecordingCanvas();
}

export function createLimestoneTextures(seed, hex, inkWashPct, crackFactor, makeCanvas) {
  const size = 512;
  const col = makeCanvas();
  const bmp = makeCanvas();
  col.width = bmp.width = size;
  col.height = bmp.height = size;
  const c = col.getContext('2d');
  const b = bmp.getContext('2d');
  const rng = createRng(seed ^ 0xa55101);
  const wash = inkWashPct / 100;

  c.fillStyle = hex;
  c.fillRect(0, 0, size, size);
  b.fillStyle = 'rgb(128,128,128)';
  b.fillRect(0, 0, size, size);

  // Sumi-e painterly mineral clouds
  for (let i = 0; i < 65; i++) {
    const x = rng() * size, y = rng() * size;
    const rx = 24 + rng() * 96, ry = 8 + rng() * 28;
    const ang = (rng() - 0.5) * 0.5;
    const dark = rng() > 0.4;
    const alpha = (0.04 + rng() * 0.11) * (0.35 + wash * 0.85);
    c.fillStyle = dark ? `rgba(26, 29, 36, ${alpha})` : `rgba(248, 245, 236, ${alpha * 0.7})`;
    c.beginPath();
    c.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    c.fill();
    const bv = dark ? 102 : 152;
    b.fillStyle = `rgba(${bv},${bv},${bv},0.18)`;
    b.beginPath();
    b.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    b.fill();
  }
  // Fine sedimentary limestone pitting
  for (let i = 0; i < 1200; i++) {
    const x = rng() * size, y = rng() * size, s = 1 + rng() * 2.2;
    const hi = rng() > 0.55;
    c.fillStyle = hi ? 'rgba(255,252,244,0.08)' : 'rgba(20,22,28,0.13)';
    c.fillRect(x, y, s, s);
    b.fillStyle = hi ? 'rgba(168,168,168,0.24)' : 'rgba(84,84,84,0.24)';
    b.fillRect(x, y, s, s);
  }
  // Sumi-e fracture veins when cracked or destroyed
  if (crackFactor > 0.04) {
    const veinCount = Math.round(4 + crackFactor * 16);
    for (let v = 0; v < veinCount; v++) {
      let vx = rng() * size, vy = rng() * size;
      c.strokeStyle = `rgba(18, 20, 25, ${0.35 + crackFactor * 0.5})`;
      c.lineWidth = 1.2 + rng() * 2.2 * crackFactor;
      b.strokeStyle = 'rgb(28,28,28)';
      b.lineWidth = c.lineWidth + 1;
      c.beginPath(); b.beginPath();
      c.moveTo(vx, vy); b.moveTo(vx, vy);
      const steps = 5 + Math.floor(rng() * 6);
      for (let k = 0; k < steps; k++) {
        vx += (rng() - 0.5) * 52;
        vy += 12 + rng() * 34;
        c.lineTo(vx, vy); b.lineTo(vx, vy);
      }
      c.stroke(); b.stroke();
    }
  }
  return { col, bmp };
}

export function createTimberTexture(seed, hex, washPct, makeCanvas) {
  const size = 256;
  const col = makeCanvas();
  col.width = col.height = size;
  const c = col.getContext('2d');
  const rng = createRng(seed ^ 0xa55202);
  const wash = washPct / 100;
  c.fillStyle = hex;
  c.fillRect(0, 0, size, size);
  for (let i = 0; i < 120; i++) {
    const y = rng() * size, h = 1 + rng() * 3.5;
    c.fillStyle = rng() > 0.42 ? `rgba(24, 15, 9, ${0.07 + rng() * 0.14 + wash * 0.08})` : 'rgba(240, 210, 175, 0.06)';
    c.fillRect(0, y, size, h);
  }
  for (let p = 1; p < 4; p++) {
    c.fillStyle = 'rgba(18, 12, 8, 0.48)';
    c.fillRect(0, p * 64 - 1, size, 2);
  }
  return col;
}

export function createBronzeTexture(seed, hex, patinaPct, makeCanvas) {
  const size = 256;
  const col = makeCanvas();
  col.width = col.height = size;
  const c = col.getContext('2d');
  const rng = createRng(seed ^ 0xa55303);
  const pat = patinaPct / 100;
  c.fillStyle = hex;
  c.fillRect(0, 0, size, size);
  for (let i = 0; i < 140; i++) {
    c.fillStyle = rng() > 0.5 ? 'rgba(255,238,200,0.08)' : 'rgba(36,24,12,0.12)';
    c.fillRect(0, rng() * size, size, 1 + rng() * 2);
  }
  if (pat > 0.02) {
    for (let i = 0; i < 38; i++) {
      c.fillStyle = `rgba(52, 124, 108, ${pat * 0.34})`;
      c.beginPath();
      c.arc(rng() * size, rng() * size, 6 + rng() * 24, 0, Math.PI * 2);
      c.fill();
    }
  }
  return col;
}

/** The 1024 x 256 carved limestone tablet + bump, with the page's WCAG contrast ratio for T2 (>= 4.5:1). */
export function createInscriptionTextures(text, contrastPct, crackFactor, makeCanvas) {
  const w = 1024, h = 256;
  const col = makeCanvas();
  const bmp = makeCanvas();
  col.width = bmp.width = w;
  col.height = bmp.height = h;
  const c = col.getContext('2d');
  const b = bmp.getContext('2d');

  // Dressed pale limestone tablet face (kept clean for legibility even when destroyed)
  const bgRgb = [224, 218, 204];
  c.fillStyle = `rgb(${bgRgb[0]},${bgRgb[1]},${bgRgb[2]})`;
  c.fillRect(0, 0, w, h);
  b.fillStyle = 'rgb(160,160,160)';
  b.fillRect(0, 0, w, h);

  // Border molding & corner sumi-e ink frame
  c.strokeStyle = '#5c5346';
  c.lineWidth = 10;
  c.strokeRect(18, 18, w - 36, h - 36);
  c.strokeStyle = '#8b7352';
  c.lineWidth = 3;
  c.strokeRect(30, 30, w - 60, h - 60);
  b.strokeStyle = 'rgb(75,75,75)';
  b.lineWidth = 10;
  b.strokeRect(18, 18, w - 36, h - 36);

  // Hairline peripheral weathering crack that avoids the centre glyph band
  if (crackFactor > 0.25) {
    c.strokeStyle = 'rgba(42,38,34,0.45)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(56, 22); c.lineTo(82, 58); c.lineTo(70, 92);
    c.moveTo(w - 74, h - 22); c.lineTo(w - 96, h - 64);
    c.stroke();
  }

  const cleanText = (String(text || '').trim() || 'FONS PRIMUS').slice(0, 54);
  const tNorm = Math.max(0.45, Math.min(1.0, contrastPct / 100));
  const inkVal = Math.round(68 * (1 - tNorm) + 16); // dark sumi-ink engraved glyphs (16..55)
  const fgRgb = [inkVal, inkVal - 2, inkVal - 4];

  // Auto-scale the serif font to fit the tablet width
  let fontSize = 46;
  c.font = `700 ${fontSize}px "Cinzel", Georgia, serif`;
  while (c.measureText(cleanText).width > w - 130 && fontSize > 22) {
    fontSize -= 2;
    c.font = `700 ${fontSize}px "Cinzel", Georgia, serif`;
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = 'rgba(255,253,246,0.75)'; // chiselled highlight bevel above the glyph
  c.fillText(cleanText, w / 2, h / 2 - 2);
  c.fillStyle = `rgb(${fgRgb[0]},${fgRgb[1]},${fgRgb[2]})`; // deep sumi-ink carved glyph fill
  c.fillText(cleanText, w / 2, h / 2);
  c.font = '600 18px "Cinzel", Georgia, serif';
  c.fillStyle = `rgb(${fgRgb[0] + 18},${fgRgb[1] + 16},${fgRgb[2] + 14})`;
  c.fillText('CIVIC SANCTUARY • FOURTEEN METER SQUARE', w / 2, h - 54);

  // Engraved depth in the bump map
  b.font = `700 ${fontSize}px "Cinzel", Georgia, serif`;
  b.textAlign = 'center';
  b.textBaseline = 'middle';
  b.fillStyle = 'rgb(24,24,24)';
  b.fillText(cleanText, w / 2, h / 2);

  const L1 = Math.max(relativeLuminance(bgRgb), relativeLuminance(fgRgb));
  const L2 = Math.min(relativeLuminance(bgRgb), relativeLuminance(fgRgb));
  const contrastRatio = Number(((L1 + 0.05) / (L2 + 0.05)).toFixed(2));
  return { col, bmp, contrastRatio, renderedText: cleanText };
}

// =========================================================================
// 3. ARCHITECTURAL LOW-POLY GEOMETRY HELPERS
// =========================================================================
export function createChamferBox(THREE, w, h, d, bevel = 0.03) {
  const b = Math.min(bevel, w * 0.16, h * 0.16, d * 0.16);
  if (b <= 0.003) return new THREE.BoxGeometry(w, h, d);
  const iw = Math.max(0.02, w - b * 2);
  const ih = Math.max(0.02, h - b * 2);
  const sh = new THREE.Shape();
  sh.moveTo(-iw / 2, -ih / 2);
  sh.lineTo(iw / 2, -ih / 2);
  sh.lineTo(iw / 2, ih / 2);
  sh.lineTo(-iw / 2, ih / 2);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: Math.max(0.02, d - b * 2), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 1,
  });
  geo.center();
  return geo;
}

// Radial trapezoidal coping block in the XZ plane, extruded vertically along Y
export function createRadialCopingSegment(THREE, rInner, rOuter, segAngle, height, bevel = 0.024) {
  const halfA = segAngle * 0.475; // slight mortar gap between adjacent coping stones
  const b = Math.min(bevel, height * 0.2, (rOuter - rInner) * 0.18);
  const ri = rInner + b;
  const ro = rOuter - b;
  const sh = new THREE.Shape();
  sh.moveTo(Math.cos(-halfA) * ri, Math.sin(-halfA) * ri);
  sh.lineTo(Math.cos(-halfA) * ro, Math.sin(-halfA) * ro);
  sh.lineTo(Math.cos(halfA) * ro, Math.sin(halfA) * ro);
  sh.lineTo(Math.cos(halfA) * ri, Math.sin(halfA) * ri);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: Math.max(0.04, height - b * 2), bevelEnabled: b > 0.002, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 1,
  });
  geo.rotateX(-Math.PI * 0.5);
  return geo;
}

export { clamp as a55Clamp, createRng as a55CreateRng };

// =========================================================================
// 4. THE PAGE'S CivicLandmarkEnsembleA55 BUILD, ONE SECTION PER FUNCTION
// (ctx: THREE, state, layers, mats, rng (one stream, in the page's order),
//  lod, g, crack, isDestroyed, isCracked, anim, anchors, lights)
// =========================================================================
export function a55EffectiveCrackFactor(state) {
  const sev = state.geom.damageSeverity / 100;
  if (state.condition === 'destroyed') return Math.max(0.72, sev);
  if (state.condition === 'cracked') return Math.max(0.35, sev * 0.75);
  return sev * 0.25;
}

// 1. CENTRAL FOUNTAIN (ANCHOR_FOUNTAIN_CENTER = [0, 0, 0])
export function a55BuildFountain(ctx) {
  const { THREE, state, layers, mats, rng, lod, g, crack, isDestroyed, isCracked, anim, anchors } = ctx;
  const [fx, fy, fz] = state.landmarks.fountain;
  anchors.ANCHOR_FOUNTAIN_CENTER = [fx, fy, fz];
  const fountainGrp = new THREE.Group();
  fountainGrp.name = 'Civic_Fountain';
  fountainGrp.position.set(fx, fy, fz);
  layers.geometry.add(fountainGrp);

  const segs = lod === 0 ? 16 : lod === 1 ? 12 : 8;
  const outerR = g.basinDiameter * 0.5;
  const rimW = Math.min(g.rimWidth, outerR * 0.42);
  const innerR = Math.max(0.65, outerR - rimW);
  const wallH = g.basinHeight;
  const stepH = 0.16;
  const bevel = lod === 2 ? 0 : 0.022;

  // Stepped 16-gon outer plinth ring
  const plinthMesh = new THREE.Mesh(new THREE.CylinderGeometry(outerR + 0.24, outerR + 0.30, stepH, segs), mats.limestoneDark);
  plinthMesh.name = 'A55-fountain-plinth';
  plinthMesh.position.y = stepH * 0.5;
  plinthMesh.castShadow = plinthMesh.receiveShadow = true;
  fountainGrp.add(plinthMesh);
  // Basin recessed floor disk (inside the fountain, not ground)
  const basinFloor = new THREE.Mesh(new THREE.CylinderGeometry(innerR + rimW * 0.5, innerR + rimW * 0.5, 0.14, segs), mats.mortar);
  basinFloor.position.y = stepH + 0.07;
  basinFloor.receiveShadow = true;
  fountainGrp.add(basinFloor);
  // Recessed dark mortar wall ring (lowered on the breached side when destroyed)
  const mortarRingH = (wallH - stepH) * (isDestroyed ? 0.62 : 0.88);
  const wallCore = new THREE.Mesh(new THREE.CylinderGeometry(outerR - 0.06, outerR - 0.04, mortarRingH, segs, 1, true), mats.mortar);
  wallCore.position.y = stepH + mortarRingH * 0.5;
  fountainGrp.add(wallCore);

  // Individually sculpted radial limestone wall & coping blocks
  const segAngle = (Math.PI * 2) / segs;
  const fallenBlocks = [];
  for (let i = 0; i < segs; i++) {
    const ang = i * segAngle;
    // Keep the front +Z inscription sector intact so the plaque stays anchored & readable
    const distToFrontZ = Math.abs(Math.atan2(Math.sin(ang - Math.PI * 0.5), Math.cos(ang - Math.PI * 0.5)));
    const isFrontPlaqueSector = distToFrontZ < 0.45;
    // Breach sector on the -X / +Z-left flank (around 2.45 rad)
    const distToBreach = Math.abs(Math.atan2(Math.sin(ang - 2.45), Math.cos(ang - 2.45)));
    const breached = isDestroyed && !isFrontPlaqueSector && distToBreach < (0.42 + crack * 0.38);

    const lowerH = (wallH - stepH - 0.16) * (breached ? 0.42 : 1.0);
    const lowerBlk = new THREE.Mesh(createRadialCopingSegment(THREE, innerR, outerR - 0.03, segAngle, lowerH, bevel * 0.7), i % 2 === 0 ? mats.limestone : mats.limestoneDark);
    lowerBlk.position.y = stepH;
    lowerBlk.rotation.y = -ang;
    if (isCracked && !isFrontPlaqueSector) lowerBlk.rotation.z = (rng() - 0.5) * 0.04 * crack;
    lowerBlk.castShadow = lowerBlk.receiveShadow = true;
    fountainGrp.add(lowerBlk);

    if (breached) {
      const fallDist = outerR + 0.55 + rng() * 0.45;
      fallenBlocks.push({ x: fx + Math.cos(ang) * fallDist, z: fz + Math.sin(ang) * fallDist, ry: -ang + (rng() - 0.5) * 0.8, rx: 0.25 + (rng() - 0.5) * 0.4 });
      continue;
    }
    // Overhanging chamfered limestone coping cap block
    const capH = 0.17;
    const capMesh = new THREE.Mesh(createRadialCopingSegment(THREE, innerR - 0.05, outerR + 0.07, segAngle, capH, bevel), mats.limestone);
    capMesh.position.y = stepH + lowerH;
    capMesh.rotation.y = -ang;
    if ((isCracked || isDestroyed) && !isFrontPlaqueSector) {
      capMesh.rotation.x = (rng() - 0.5) * 0.08 * crack;
      capMesh.rotation.z = (rng() - 0.5) * 0.08 * crack;
      capMesh.position.y -= rng() * 0.02 * crack;
    }
    capMesh.castShadow = capMesh.receiveShadow = true;
    fountainGrp.add(capMesh);
  }

  // READABLE CARVED INSCRIPTION PLAQUE ON THE +Z FRONT FACE (ANCHOR_INSCRIPTION_PLAQUE)
  const plaqueW = Math.min(2.15, outerR * 0.78);
  const plaqueH = Math.min(0.52, wallH * 0.58);
  const plaqueZ = outerR + 0.075;
  const plaqueY = stepH + (wallH - stepH) * 0.52;
  const plaqueGrp = new THREE.Group();
  plaqueGrp.name = 'Carved_Inscription_Plaque';
  plaqueGrp.position.set(0, plaqueY, plaqueZ);
  plaqueGrp.rotation.x = -0.10;
  fountainGrp.add(plaqueGrp);
  const plaqueFrame = new THREE.Mesh(createChamferBox(THREE, plaqueW + 0.10, plaqueH + 0.10, 0.08, 0.015), mats.bronze);
  plaqueFrame.castShadow = true;
  plaqueGrp.add(plaqueFrame);
  const plaqueTablet = new THREE.Mesh(new THREE.BoxGeometry(plaqueW, plaqueH, 0.095), mats.inscription);
  plaqueTablet.name = 'Inscription_Tablet_Face';
  plaqueTablet.position.z = 0.012;
  plaqueGrp.add(plaqueTablet);
  if (lod < 2) {
    const rosGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.03, 6);
    rosGeo.rotateX(Math.PI * 0.5);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const ros = new THREE.Mesh(rosGeo, mats.bronze);
        ros.position.set(sx * (plaqueW * 0.5 - 0.06), sy * (plaqueH * 0.5 - 0.06), 0.058);
        plaqueGrp.add(ros);
      }
    }
  }
  anchors.ANCHOR_INSCRIPTION_PLAQUE = [fx, fy + plaqueY, fz + plaqueZ + 0.06];

  // Central sculpted pedestal, spill bowl & four bronze spouts
  const pedH = wallH + 0.92;
  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, pedH, 8), mats.limestoneDark);
  pedBase.position.y = stepH + pedH * 0.5;
  pedBase.castShadow = pedBase.receiveShadow = true;
  fountainGrp.add(pedBase);
  const bowlY = stepH + pedH;
  const bowlGroup = new THREE.Group();
  bowlGroup.position.set(0, bowlY, 0);
  if (isDestroyed) {
    bowlGroup.rotation.z = 0.16 * crack;
    bowlGroup.rotation.x = 0.08 * crack;
  }
  fountainGrp.add(bowlGroup);
  const bowlPts = [
    new THREE.Vector2(0.28, 0), new THREE.Vector2(0.86, 0.22), new THREE.Vector2(0.95, 0.36),
    new THREE.Vector2(0.84, 0.36), new THREE.Vector2(0.68, 0.16), new THREE.Vector2(0, 0.14),
  ];
  const upperBowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, lod === 2 ? 8 : 12), mats.limestone);
  upperBowl.castShadow = true;
  bowlGroup.add(upperBowl);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 8), mats.bronze);
  finial.position.y = 0.38;
  finial.castShadow = true;
  bowlGroup.add(finial);
  const spoutY = bowlY - 0.12;
  for (let s = 0; s < 4; s++) {
    const sa = (s * Math.PI) / 2 + Math.PI * 0.25;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.28, 6), mats.bronze);
    nozzle.rotation.z = Math.PI * 0.42;
    nozzle.rotation.y = -sa;
    nozzle.position.set(Math.cos(sa) * 0.52, spoutY, Math.sin(sa) * 0.52);
    fountainGrp.add(nozzle);
  }

  // Cerulean-jade water surface disk (clamped below the breached or intact rim)
  const maxSafeWaterH = isDestroyed ? (wallH - stepH) * 0.36 : (wallH - stepH - 0.08);
  const waterFill = Math.min(maxSafeWaterH, (g.waterLevel / 100) * (wallH - stepH - 0.06));
  const waterSurfaceY = stepH + Math.max(0.16, waterFill);
  const waterDisk = new THREE.Mesh(new THREE.CylinderGeometry(innerR + 0.02, innerR + 0.02, 0.04, segs), mats.water);
  waterDisk.name = 'A55-fountain-water';
  waterDisk.position.y = waterSurfaceY;
  fountainGrp.add(waterDisk);

  // Water jets, ripples & mist (effects layer)
  if (state.fx.waterActive && !isDestroyed) {
    for (let s = 0; s < 4; s++) {
      const sa = (s * Math.PI) / 2 + Math.PI * 0.25;
      const start = new THREE.Vector3(fx + Math.cos(sa) * 0.62, fy + spoutY - 0.02, fz + Math.sin(sa) * 0.62);
      const mid = new THREE.Vector3(fx + Math.cos(sa) * (innerR * 0.48), fy + spoutY + 0.14, fz + Math.sin(sa) * (innerR * 0.48));
      const end = new THREE.Vector3(fx + Math.cos(sa) * (innerR * 0.66), fy + waterSurfaceY + 0.02, fz + Math.sin(sa) * (innerR * 0.66));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const jet = new THREE.Mesh(new THREE.TubeGeometry(curve, lod === 2 ? 6 : 12, 0.026, 5, false), mats.waterJet);
      layers.effects.add(jet);
      anim.waterJets.push({ mesh: jet, phase: s * 1.4 });
      const rip = new THREE.Mesh(
        new THREE.RingGeometry(0.10, 0.15, 16),
        new THREE.MeshBasicMaterial({ color: '#c4f7ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
      );
      rip.rotation.x = -Math.PI * 0.5;
      rip.position.set(end.x, fy + waterSurfaceY + 0.028, end.z);
      layers.effects.add(rip);
      anim.ripples.push({ mesh: rip, phase: s * 0.25 });
    }
    const mistCount = lod === 2 ? 4 : 10;
    const mistGeo = new THREE.OctahedronGeometry(0.032, 0);
    for (let m = 0; m < mistCount; m++) {
      const mp = new THREE.Mesh(mistGeo, mats.waterJet);
      const ma = rng() * Math.PI * 2;
      const mr = 0.4 + rng() * (innerR * 0.65);
      mp.position.set(fx + Math.cos(ma) * mr, fy + waterSurfaceY + 0.1, fz + Math.sin(ma) * mr);
      layers.effects.add(mp);
      anim.mistParticles.push({ mesh: mp, baseY: fy + waterSurfaceY + 0.06, phase: rng() * Math.PI * 2 });
    }
  }
  return { fountainGrp, fallenBlocks, outerR, innerR, wallH, stepH, waterSurfaceY, plinthMesh };
}

// 2. STONE & TIMBER WELL (ANCHOR_WELL_CENTER)
export function a55BuildWell(ctx) {
  const { THREE, state, layers, mats, lod, g, crack, isDestroyed, anchors, lights } = ctx;
  const bevel = lod === 2 ? 0 : 0.022;
  const [wx, wy, wz] = state.landmarks.well;
  anchors.ANCHOR_WELL_CENTER = [wx, wy, wz];
  const wellGrp = new THREE.Group();
  wellGrp.name = 'Civic_Stone_Well';
  wellGrp.position.set(wx, wy, wz);
  layers.geometry.add(wellGrp);

  const wellR = g.wellDiameter * 0.5;
  const curbH = 0.86;
  const wellSegs = lod === 2 ? 8 : 12;

  const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(wellR + 0.12, wellR + 0.16, 0.14, wellSegs), mats.limestoneDark);
  wellBase.position.y = 0.07;
  wellBase.castShadow = wellBase.receiveShadow = true;
  wellGrp.add(wellBase);
  const wellWall = new THREE.Mesh(new THREE.CylinderGeometry(wellR, wellR + 0.03, curbH, wellSegs, 1, true), mats.limestone);
  wellWall.position.y = 0.14 + curbH * 0.5;
  wellWall.castShadow = wellWall.receiveShadow = true;
  wellGrp.add(wellWall);
  const wellRimAngle = (Math.PI * 2) / wellSegs;
  for (let i = 0; i < wellSegs; i++) {
    const rSeg = new THREE.Mesh(createRadialCopingSegment(THREE, wellR - 0.18, wellR + 0.06, wellRimAngle, 0.12, bevel * 0.6), i % 2 === 0 ? mats.limestone : mats.limestoneDark);
    rSeg.position.y = 0.14 + curbH;
    rSeg.rotation.y = -i * wellRimAngle;
    rSeg.castShadow = true;
    wellGrp.add(rSeg);
  }
  const wellVoid = new THREE.Mesh(new THREE.CylinderGeometry(wellR - 0.17, wellR - 0.17, curbH - 0.05, wellSegs), mats.mortar);
  wellVoid.position.y = 0.14 + curbH * 0.45;
  wellGrp.add(wellVoid);
  const wellWater = new THREE.Mesh(new THREE.CircleGeometry(wellR - 0.18, wellSegs), mats.water);
  wellWater.rotation.x = -Math.PI * 0.5;
  wellWater.position.y = 0.34;
  wellGrp.add(wellWater);

  // Twin timber uprights, windlass, crank, pitched slate canopy
  const postH = 2.05;
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(createChamferBox(THREE, 0.14, postH, 0.14, 0.015), mats.timber);
    post.position.set(sx * (wellR - 0.06), 0.14 + postH * 0.5, 0);
    post.castShadow = true;
    wellGrp.add(post);
  }
  const spindleY = 0.14 + curbH + 0.78;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, wellR * 1.65, 8), mats.timber);
  drum.rotation.z = Math.PI * 0.5;
  drum.position.y = spindleY;
  drum.castShadow = true;
  wellGrp.add(drum);
  const ropeWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.34, 8), mats.rope);
  ropeWrap.rotation.z = Math.PI * 0.5;
  ropeWrap.position.y = spindleY;
  wellGrp.add(ropeWrap);
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.04), mats.iron);
  crankArm.position.set(wellR + 0.08, spindleY - 0.12, 0);
  wellGrp.add(crankArm);
  const crankHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.20, 6), mats.bronze);
  crankHandle.rotation.z = Math.PI * 0.5;
  crankHandle.position.set(wellR + 0.18, spindleY - 0.25, 0);
  wellGrp.add(crankHandle);
  const bucketDrop = g.bucketDrop;
  const dropRope = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, bucketDrop, 5), mats.rope);
  dropRope.position.y = spindleY - bucketDrop * 0.5;
  wellGrp.add(dropRope);
  const bucketY = spindleY - bucketDrop - 0.14;
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.125, 0.28, 8), mats.timber);
  bucket.position.y = bucketY;
  bucket.castShadow = true;
  wellGrp.add(bucket);
  const bucketHoop = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.014, 5, 10), mats.iron);
  bucketHoop.rotation.x = Math.PI * 0.5;
  bucketHoop.position.y = bucketY + 0.05;
  wellGrp.add(bucketHoop);
  anchors.ANCHOR_WELL_BUCKET = [wx, wy + bucketY, wz];

  const wellRoofGrp = new THREE.Group();
  wellRoofGrp.position.y = 0.14 + postH;
  if (isDestroyed) wellRoofGrp.rotation.z = -0.09 * crack;
  wellGrp.add(wellRoofGrp);
  const roofSpan = g.wellDiameter + 0.55;
  for (const sz of [-1, 1]) {
    const slope = new THREE.Mesh(createChamferBox(THREE, roofSpan, 0.08, 0.88, 0.01), mats.slateRoof);
    slope.position.set(0, 0.26, sz * 0.34);
    slope.rotation.x = sz * 0.58;
    slope.castShadow = true;
    wellRoofGrp.add(slope);
  }
  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(roofSpan + 0.08, 0.09, 0.09), mats.bronze);
  ridgeBeam.position.y = 0.52;
  wellRoofGrp.add(ridgeBeam);

  // Small warm lantern on the well post (its point light is a socket in the game)
  const wellLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.15, 6), mats.lanternGlow);
  wellLantern.position.set(-(wellR + 0.12), spindleY + 0.12, 0);
  wellGrp.add(wellLantern);
  if (state.fx.lanternsOn) {
    lights.push({ name: 'well-lantern-light', position: [wx - (wellR + 0.12), wy + spindleY + 0.12, wz], color: '#ffba63', intensity: 2.2, distance: 5.5, decay: 1.8 });
  }
  return { wellGrp, wellR, curbH, spindleY };
}

// 3. CIVIC BELL TOWER (ANCHOR_TOWER_CENTER & ANCHOR_BELL_PIVOT)
export function a55BuildTower(ctx) {
  const { THREE, state, layers, mats, lod, g, crack, isDestroyed, anim, anchors, lights } = ctx;
  const bevel = lod === 2 ? 0 : 0.022; // the fountain section's bevel, shared on the page
  const [tx, ty, tz] = state.landmarks.tower;
  anchors.ANCHOR_TOWER_CENTER = [tx, ty, tz];
  const towerGrp = new THREE.Group();
  towerGrp.name = 'Civic_Bell_Tower';
  towerGrp.position.set(tx, ty, tz);
  layers.geometry.add(towerGrp);

  const totalH = g.towerHeight; // 6.00..12.00 m (proposed / TBD, distinct from the 13 m watchtower)
  const baseW = g.towerWidth;
  const plinthTH = 0.38;
  const roofH = Math.min(2.15, totalH * 0.24);
  const belfryH = Math.min(2.35, Math.max(1.65, totalH * 0.26));
  const shaftH = Math.max(2.6, totalH - plinthTH - belfryH - roofH);
  const topShaftW = baseW * 0.88;

  // Stepped stone foundation plinth
  const tPlinth = new THREE.Mesh(createChamferBox(THREE, baseW + 0.36, plinthTH, baseW + 0.36, bevel), mats.limestoneDark);
  tPlinth.name = 'A55-tower-plinth';
  tPlinth.position.y = plinthTH * 0.5;
  tPlinth.castShadow = tPlinth.receiveShadow = true;
  towerGrp.add(tPlinth);
  // Tapered ashlar shaft (4-sided frustum turned 45 degrees to square up)
  const rBot = (baseW * Math.SQRT2) * 0.5;
  const rTop = (topShaftW * Math.SQRT2) * 0.5;
  const shaftGeo = new THREE.CylinderGeometry(rTop, rBot, shaftH, 4);
  shaftGeo.rotateY(Math.PI * 0.25);
  const shaftMesh = new THREE.Mesh(shaftGeo, mats.limestone);
  shaftMesh.name = 'A55-tower-shaft';
  shaftMesh.position.y = plinthTH + shaftH * 0.5;
  shaftMesh.castShadow = shaftMesh.receiveShadow = true;
  towerGrp.add(shaftMesh);

  // Corner quoins, lancet slits, bronze tie-bar
  if (lod < 2) {
    const quoinCourses = Math.max(4, Math.floor(shaftH / 0.65));
    for (let q = 0; q < quoinCourses; q++) {
      const frac = (q + 0.5) / quoinCourses;
      const qy = plinthTH + frac * shaftH;
      const curHalf = (baseW * (1 - frac) + topShaftW * frac) * 0.5;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const qW = q % 2 === 0 ? 0.36 : 0.24;
          const qD = q % 2 === 0 ? 0.24 : 0.36;
          const quoin = new THREE.Mesh(new THREE.BoxGeometry(qW, (shaftH / quoinCourses) * 0.82, qD), mats.limestoneDark);
          quoin.position.set(sx * (curHalf - qW * 0.32), qy, sz * (curHalf - qD * 0.32));
          towerGrp.add(quoin);
        }
      }
    }
    const slitY = plinthTH + shaftH * 0.56;
    const midHalf = (baseW + topShaftW) * 0.25;
    for (let f = 0; f < 4; f++) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.32, shaftH * 0.42, 0.08), mats.mortar);
      const ang = (f * Math.PI) / 2;
      slit.position.set(Math.sin(ang) * (midHalf + 0.01), slitY, Math.cos(ang) * (midHalf + 0.01));
      slit.rotation.y = ang;
      towerGrp.add(slit);
    }
    const tieBar = new THREE.Mesh(createChamferBox(THREE, topShaftW + 0.10, 0.09, topShaftW + 0.10, 0.01), mats.bronze);
    tieBar.position.y = plinthTH + shaftH * 0.85;
    towerGrp.add(tieBar);
  }

  // Moulded stringcourse cornice beneath the belfry
  const belfryFloorY = plinthTH + shaftH;
  const cornice = new THREE.Mesh(createChamferBox(THREE, topShaftW + 0.34, 0.22, topShaftW + 0.34, bevel), mats.limestoneDark);
  cornice.position.y = belfryFloorY + 0.11;
  cornice.castShadow = true;
  towerGrp.add(cornice);

  // Open timber belfry stage
  const belfryBaseY = belfryFloorY + 0.22;
  const postOffset = topShaftW * 0.5 - 0.16;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tPost = new THREE.Mesh(createChamferBox(THREE, 0.18, belfryH, 0.18, 0.02), mats.timber);
      tPost.position.set(sx * postOffset, belfryBaseY + belfryH * 0.5, sz * postOffset);
      tPost.castShadow = true;
      towerGrp.add(tPost);
      if (lod < 2) {
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.52, 0.11), mats.timber);
        b1.position.set(sx * (postOffset - 0.18), belfryBaseY + belfryH - 0.28, sz * postOffset);
        b1.rotation.z = sx * 0.68;
        towerGrp.add(b1);
      }
    }
  }
  const railY = belfryBaseY + 0.42;
  for (let f = 0; f < 4; f++) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(topShaftW - 0.28, 0.09, 0.09), mats.timber);
    const ang = (f * Math.PI) / 2;
    rail.position.set(Math.sin(ang) * postOffset, railY, Math.cos(ang) * postOffset);
    rail.rotation.y = ang;
    towerGrp.add(rail);
  }
  const crossbeamY = belfryBaseY + belfryH - 0.14;
  const crossbeam = new THREE.Mesh(createChamferBox(THREE, topShaftW - 0.12, 0.18, 0.22, 0.02), mats.timber);
  crossbeam.position.y = crossbeamY;
  crossbeam.castShadow = true;
  towerGrp.add(crossbeam);

  // Flared slate pyramid roof + bronze finial spire
  const roofBaseY = belfryBaseY + belfryH;
  const eavesPlate = new THREE.Mesh(createChamferBox(THREE, topShaftW + 0.52, 0.12, topShaftW + 0.52, 0.02), mats.timber);
  eavesPlate.position.y = roofBaseY + 0.06;
  towerGrp.add(eavesPlate);
  const pyrGeo = new THREE.ConeGeometry((topShaftW + 0.68) * Math.SQRT1_2, roofH, 4);
  pyrGeo.rotateY(Math.PI * 0.25);
  const pyrRoof = new THREE.Mesh(pyrGeo, mats.slateRoof);
  pyrRoof.position.y = roofBaseY + 0.12 + roofH * 0.5;
  if (isDestroyed) pyrRoof.rotation.z = 0.06 * crack;
  pyrRoof.castShadow = true;
  towerGrp.add(pyrRoof);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.62, 6), mats.bronze);
  spire.position.y = roofBaseY + 0.12 + roofH + 0.28;
  towerGrp.add(spire);

  // PROTECTED BELL SUSPENSION ANCHOR (ANCHOR_BELL_PIVOT)
  const maxDrop = Math.min(g.bellDrop, belfryH - 0.85);
  const bellPivotLocalY = crossbeamY - 0.08;
  const bellAssembly = new THREE.Group();
  bellAssembly.name = 'ANCHOR_BELL_PIVOT';
  bellAssembly.position.set(0, bellPivotLocalY, 0);
  towerGrp.add(bellAssembly);
  anim.bellPivot = bellAssembly;
  const hangerLen = Math.max(0.16, maxDrop - 0.22);
  const hangerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, hangerLen, 6), mats.iron);
  hangerRod.position.y = -hangerLen * 0.5;
  bellAssembly.add(hangerRod);
  const yokeY = -hangerLen;
  const yoke = new THREE.Mesh(createChamferBox(THREE, 0.58, 0.14, 0.20, 0.015), mats.timber);
  yoke.position.y = yokeY;
  bellAssembly.add(yoke);
  const bellH = 0.68;
  const bellPts = [
    new THREE.Vector2(0.06, 0),       // top crown
    new THREE.Vector2(0.22, -0.06),   // shoulder
    new THREE.Vector2(0.26, -0.34),   // waist
    new THREE.Vector2(0.36, -0.56),   // sound bow
    new THREE.Vector2(0.42, -bellH),  // flared lip outer
    new THREE.Vector2(0.36, -bellH),  // flared lip inner
    new THREE.Vector2(0.22, -0.36),   // inner cavity
    new THREE.Vector2(0.0, -0.10),
  ];
  const bellMesh = new THREE.Mesh(new THREE.LatheGeometry(bellPts, lod === 2 ? 8 : 16), mats.bronze);
  bellMesh.name = 'A55-bronze-bell';
  bellMesh.position.y = yokeY - 0.06;
  bellMesh.castShadow = true;
  bellAssembly.add(bellMesh);
  const clapperPivot = new THREE.Group();
  clapperPivot.position.y = yokeY - 0.16;
  bellAssembly.add(clapperPivot);
  anim.clapperPivot = clapperPivot;
  const clapperStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.54, 5), mats.iron);
  clapperStem.position.y = -0.27;
  const clapperBall = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 1), mats.bronze);
  clapperBall.position.y = -0.55;
  clapperPivot.add(clapperStem, clapperBall);
  const bellRope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, belfryH * 0.72, 5), mats.rope);
  bellRope.position.set(0.26, -(belfryH * 0.36), 0);
  bellAssembly.add(bellRope);
  anchors.ANCHOR_BELL_PIVOT = [tx, ty + bellPivotLocalY, tz];

  // Expanding acoustic resonance rings; the belfry lantern's light is a socket in the game
  const bellCenterWorldY = ty + bellPivotLocalY - hangerLen - 0.38;
  if (state.fx.bellRinging) {
    for (let r = 0; r < 3; r++) {
      const aRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.52, 24), mats.acousticRing.clone());
      aRing.rotation.x = Math.PI * 0.5;
      aRing.position.set(tx, bellCenterWorldY, tz);
      layers.effects.add(aRing);
      anim.acousticRings.push({ mesh: aRing, phase: r / 3 });
    }
  }
  if (state.fx.lanternsOn) {
    lights.push({ name: 'belfry-light', position: [tx, ty + belfryBaseY + 0.55, tz], color: '#ffbe6b', intensity: 3.5, distance: 9.0, decay: 1.7 });
  }
  return { towerGrp, baseW, plinthTH, totalH, belfryBaseY };
}

// 4. SCATTER LAYER (instanced moss, rubble & fallen coping, spare bucket & rope)
export function a55BuildScatter(ctx, fountainR, wellR, towerW, fallenBlocks) {
  const { THREE, state, layers, mats, rng, lod, crack } = ctx;
  const dummy = new THREE.Object3D();
  const [fx, , fz] = state.landmarks.fountain;
  const [wx, , wz] = state.landmarks.well;
  const [tx, , tz] = state.landmarks.tower;

  const mossCount = Math.round(((lod === 2 ? 10 : 28) * state.scatter.mossDensity) / 100);
  if (mossCount > 0) {
    const mossInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.11, 0), mats.moss, mossCount);
    mossInst.name = 'Instanced_Moss_Tufts';
    for (let i = 0; i < mossCount; i++) {
      const pick = i % 3;
      let mx = 0, mz = 0;
      const ang = rng() * Math.PI * 2;
      if (pick === 0) {
        mx = fx + Math.cos(ang) * (fountainR + 0.26);
        mz = fz + Math.sin(ang) * (fountainR + 0.26);
      } else if (pick === 1) {
        mx = wx + Math.cos(ang) * (wellR + 0.14);
        mz = wz + Math.sin(ang) * (wellR + 0.14);
      } else {
        const side = (i % 4);
        const half = towerW * 0.5 + 0.18;
        const off = (rng() - 0.5) * towerW;
        mx = tx + (side < 2 ? (side === 0 ? -half : half) : off);
        mz = tz + (side >= 2 ? (side === 2 ? -half : half) : off);
      }
      dummy.position.set(mx, 0.05, mz);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(1.3 + rng() * 0.6, 0.55, 1.1 + rng() * 0.5);
      dummy.updateMatrix();
      mossInst.setMatrixAt(i, dummy.matrix);
    }
    mossInst.instanceMatrix.needsUpdate = true;
    layers.scatter.add(mossInst);
  }

  const baseRubble = Math.round(((lod === 2 ? 8 : 22) * state.scatter.rubbleDensity) / 100);
  const extraDestroyRubble = Math.round(crack * (lod === 2 ? 10 : 24));
  const totalRubble = baseRubble + extraDestroyRubble + fallenBlocks.length;
  if (totalRubble > 0) {
    const rubInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.15, 0), mats.limestoneDark, totalRubble);
    rubInst.name = 'Instanced_Limestone_Rubble';
    rubInst.castShadow = true;
    let idx = 0;
    for (const fb of fallenBlocks) { // breached coping blocks first, near the breached rim
      dummy.position.set(fb.x, 0.11, fb.z);
      dummy.rotation.set(fb.rx, fb.ry, 0.15);
      dummy.scale.set(2.4, 0.95, 1.4);
      dummy.updateMatrix();
      rubInst.setMatrixAt(idx++, dummy.matrix);
    }
    while (idx < totalRubble) {
      const nearBreach = crack > 0.35 && rng() > 0.35;
      const ang = nearBreach ? 2.45 + (rng() - 0.5) * 1.1 : rng() * Math.PI * 2;
      const safeAng = Math.abs(ang - Math.PI * 0.5) < 0.35 ? ang + 0.55 : ang; // keep the +Z inscription read zone clear
      const rad = fountainR + 0.42 + rng() * 1.15;
      dummy.position.set(fx + Math.cos(safeAng) * rad, 0.06, fz + Math.sin(safeAng) * rad);
      dummy.rotation.set(rng() * 2, rng() * 3, rng() * 2);
      const sc = 0.55 + rng() * (0.65 + crack * 0.85);
      dummy.scale.set(sc * 1.2, sc * 0.65, sc);
      dummy.updateMatrix();
      rubInst.setMatrixAt(idx++, dummy.matrix);
    }
    rubInst.instanceMatrix.needsUpdate = true;
    layers.scatter.add(rubInst);
  }

  const spareBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.26, 8), mats.timber);
  spareBucket.position.set(wx + wellR + 0.32, 0.13, wz + 0.28);
  spareBucket.rotation.z = 0.08;
  spareBucket.castShadow = true;
  layers.scatter.add(spareBucket);
  const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.042, 6, 12), mats.rope);
  ropeCoil.rotation.x = Math.PI * 0.5;
  ropeCoil.position.set(wx + wellR + 0.24, 0.042, wz - 0.32);
  layers.scatter.add(ropeCoil);
}

// 5. COLLIDERS (the page's set), CIVIC NAV WAYPOINTS & THE PAGE'S CLEARANCE CHECK
export function a55Colliders(state, fountainR, wellR, towerW) {
  const [fx, , fz] = state.landmarks.fountain;
  const [wx, , wz] = state.landmarks.well;
  const [tx, , tz] = state.landmarks.tower;
  return [
    { id: 'COL_FOUNTAIN', type: 'cylinder', x: fx, z: fz, radius: fountainR + 0.28, height: state.geom.basinHeight + 1.0 },
    { id: 'COL_WELL', type: 'cylinder', x: wx, z: wz, radius: wellR + 0.18, height: 2.6 },
    { id: 'COL_BELL_TOWER', type: 'box', x: tx, z: tz, radius: (towerW + 0.36) * 0.55, halfW: (towerW + 0.36) * 0.5, height: state.geom.towerHeight },
  ];
}

export function a55NavWaypoints(state, fountainR, wellR, towerW) {
  const [fx, , fz] = state.landmarks.fountain;
  const [wx, , wz] = state.landmarks.well;
  const [tx, , tz] = state.landmarks.tower;
  return [
    [fx, 0, Math.min(6.4, fz + fountainR + 0.95)],          // inscription read point
    [Math.max(-6.4, wx + 0.4), 0, Math.min(6.4, fz + fountainR * 0.72)],
    [wx + wellR + 0.82, 0, wz + 0.65],                     // well stop
    [0, 0, Math.max(-6.4, -(fountainR + 1.05))],           // north middle
    [tx - (towerW * 0.5 + 0.85), 0, tz + 0.75],            // tower stop
    [Math.min(6.4, tx - 0.4), 0, Math.min(6.4, fz + fountainR * 0.72)],
  ];
}

export function a55VerifyCivicClearance(colliders, waypoints) {
  const [f, w, t] = colliders;
  const distFW = Math.hypot(f.x - w.x, f.z - w.z) - (f.radius + w.radius);
  const distFT = Math.hypot(f.x - t.x, f.z - t.z) - (f.radius + t.radius);
  const distWT = Math.hypot(w.x - t.x, w.z - t.z) - (w.radius + t.radius);
  const minGap = Number(Math.min(distFW, distFT, distWT).toFixed(2));
  const inSquare = colliders.every((c) => Math.abs(c.x) + c.radius * 0.65 <= 7.05 && Math.abs(c.z) + c.radius * 0.65 <= 7.05);
  const readPt = waypoints[0];
  const readClear = Math.hypot(readPt[0] - w.x, readPt[2] - w.z) > w.radius + 0.45 && Math.hypot(readPt[0] - t.x, readPt[2] - t.z) > t.radius + 0.45;
  return { valid: minGap >= 0.35 && inSquare && readClear, minGap, inSquare, readClear };
}

// =========================================================================
// 6. PER-INSTANCE MATERIALS (the page's initMaterials), STATE AND THE BUILD
// =========================================================================
/**
 * The page's initMaterials(). The page paints the limestone pair once here and
 * again at the start of every rebuild with the same inputs (identical result),
 * so it is painted once.
 */
export function a55CreateMaterials(THREE, state, makeCanvas) {
  const pig = state.pigment;
  const crack = a55EffectiveCrackFactor(state);
  const lime = createLimestoneTextures(state.seed, pig.limestoneHex, pig.inkWash, crack, makeCanvas);
  const timb = createTimberTexture(state.seed, pig.timberHex, pig.inkWash, makeCanvas);
  const brnz = createBronzeTexture(state.seed, pig.bronzeHex, pig.patina, makeCanvas);
  const insc = createInscriptionTextures(pig.inscriptionText, pig.inscriptionContrast, crack, makeCanvas);
  const tex = (canvas, srgb, repeat) => {
    if (canvas.isRecording) return null;
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const t = {
    limeCol: tex(lime.col, true, true),
    limeBmp: tex(lime.bmp, false, true),
    timbCol: tex(timb, true, true),
    brnzCol: tex(brnz, true, true),
    inscCol: tex(insc.col, true, false),
    inscBmp: tex(insc.bmp, false, false),
  };
  return {
    canvases: [lime.col, lime.bmp, timb, brnz, insc.col, insc.bmp],
    contrastRatio: insc.contrastRatio,
    renderedText: insc.renderedText,
    limestone: new THREE.MeshStandardMaterial({ map: t.limeCol, bumpMap: t.limeBmp, bumpScale: 0.025, roughness: 0.86, metalness: 0.04, flatShading: true }),
    limestoneDark: new THREE.MeshStandardMaterial({ map: t.limeCol, color: new THREE.Color('#9e988c'), bumpMap: t.limeBmp, bumpScale: 0.03, roughness: 0.9, metalness: 0.04, flatShading: true }),
    mortar: new THREE.MeshStandardMaterial({ color: new THREE.Color('#272b33'), roughness: 0.96, metalness: 0.02, flatShading: true }),
    timber: new THREE.MeshStandardMaterial({ map: t.timbCol, roughness: 0.78, metalness: 0.05, flatShading: true }),
    slateRoof: new THREE.MeshStandardMaterial({ color: new THREE.Color('#2f3846'), roughness: 0.72, metalness: 0.14, flatShading: true }),
    bronze: new THREE.MeshStandardMaterial({ map: t.brnzCol, roughness: 0.34, metalness: 0.84, flatShading: true }),
    iron: new THREE.MeshStandardMaterial({ color: new THREE.Color('#343942'), roughness: 0.46, metalness: 0.78, flatShading: true }),
    rope: new THREE.MeshStandardMaterial({ color: new THREE.Color('#baa37f'), roughness: 0.94, flatShading: true }),
    inscription: new THREE.MeshStandardMaterial({ map: t.inscCol, bumpMap: t.inscBmp, bumpScale: 0.032, roughness: 0.74, metalness: 0.05 }),
    water: new THREE.MeshStandardMaterial({
      color: new THREE.Color(pig.waterHex),
      emissive: new THREE.Color(pig.waterHex).multiplyScalar(0.18),
      roughness: 0.14,
      metalness: 0.12,
      transparent: true,
      opacity: pig.waterOpacity / 100,
    }),
    waterJet: new THREE.MeshBasicMaterial({ color: new THREE.Color('#a8f0fa'), transparent: true, opacity: 0.68 }),
    moss: new THREE.MeshStandardMaterial({ color: new THREE.Color('#4c6b4d'), roughness: 0.92, flatShading: true }),
    lanternGlow: new THREE.MeshStandardMaterial({ color: new THREE.Color('#ffe5ad'), emissive: new THREE.Color('#ffaa3b'), emissiveIntensity: 2.2, roughness: 0.2 }),
    acousticRing: new THREE.MeshBasicMaterial({ color: new THREE.Color('#f0c27b'), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    clay: new THREE.MeshStandardMaterial({ color: new THREE.Color('#b0b7c3'), roughness: 0.82, metalness: 0.04, flatShading: true }),
  };
}

// The page's saved variants (section 7), by name.
const A55_PRESETS = Object.freeze({
  source_default: () => {},
  weathered_cracked: (s) => {
    s.seed = 55219;
    s.condition = 'cracked';
    s.geom.damageSeverity = 46;
    s.pigment.inkWash = 72;
    s.pigment.patina = 58;
    s.scatter.mossDensity = 85;
    s.scatter.rubbleDensity = 65;
  },
  breached_rim: (s) => {
    s.seed = 55904;
    s.condition = 'destroyed';
    s.geom.damageSeverity = 86;
    s.geom.waterLevel = 32;
    s.pigment.inkWash = 80;
    s.pigment.patina = 70;
    s.scatter.rubbleDensity = 90;
    s.fx.waterActive = false;
    s.fx.bellRinging = false;
  },
});
export const A55_PRESET_NAMES = Object.freeze(Object.keys(A55_PRESETS));

// The page's protected landmark inputs: [landmark, axis, min, max]. The fountain stays at the origin.
const A55_LANDMARK_LIMITS = Object.freeze([
  ['well', 0, -6.2, -2.2],
  ['well', 2, -6.2, 5.5],
  ['tower', 0, 2.4, 6.0],
  ['tower', 2, -5.8, 5.2],
]);
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Page state from parameters, clamped as the page's controls clamp them:
 *   { preset, seed, lod, condition, geom: {...specs, damageSeverity}, landmarks: { well: [x, y, z], tower: [x, y, z] },
 *     pigment: {...}, scatter: {...}, fx: {...}, layers: {...} }
 * damageSeverity sets the condition as the page's damage slider does (25+ cracked, 70+ destroyed);
 * a condition then applies as the page's condition buttons do (intact = no damage, cracked at
 * least 42 when under 35, destroyed at least 82 when under 75).
 */
export function resolveA55State(input = {}) {
  const state = defaultState();
  if (A55_PRESETS[input.preset]) {
    A55_PRESETS[input.preset](state);
    state.preset = input.preset;
  }
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if ([0, 1, 2].includes(Number(input.lod))) state.lod = Number(input.lod);
  for (const spec of [...A55_FOUNTAIN_SPECS, ...A55_TOWER_SPECS, ...A55_WELL_SPECS]) {
    const n = Number(input.geom?.[spec.key]);
    if (Number.isFinite(n)) state.geom[spec.key] = clamp(n, spec.min, spec.max);
  }
  const sev = Number(input.geom?.damageSeverity);
  if (Number.isFinite(sev)) {
    state.geom.damageSeverity = clamp(Math.round(sev), 0, 100);
    const v = state.geom.damageSeverity;
    state.condition = v >= 70 ? 'destroyed' : v >= 25 ? 'cracked' : 'intact';
  }
  if (['intact', 'cracked', 'destroyed'].includes(input.condition)) {
    state.condition = input.condition;
    const g = state.geom;
    if (input.condition === 'intact') g.damageSeverity = 0;
    else if (input.condition === 'cracked' && g.damageSeverity < 35) g.damageSeverity = 42;
    else if (input.condition === 'destroyed' && g.damageSeverity < 75) g.damageSeverity = 82;
  }
  for (const [key, axis, min, max] of A55_LANDMARK_LIMITS) {
    const n = Number(input.landmarks?.[key]?.[axis]);
    if (Number.isFinite(n)) state.landmarks[key][axis] = Number(clamp(n, min, max).toFixed(2));
  }
  const pig = input.pigment || {};
  for (const key of ['limestoneHex', 'timberHex', 'bronzeHex', 'waterHex']) {
    if (HEX.test(String(pig[key] || ''))) state.pigment[key] = pig[key];
  }
  for (const [key, min, max] of [['inkWash', 0, 100], ['patina', 0, 100], ['waterOpacity', 35, 98], ['inscriptionContrast', 45, 100]]) {
    const n = Number(pig[key]);
    if (Number.isFinite(n)) state.pigment[key] = clamp(Math.round(n), min, max);
  }
  if (typeof pig.inscriptionText === 'string') state.pigment.inscriptionText = pig.inscriptionText.slice(0, 54);
  for (const key of ['mossDensity', 'rubbleDensity']) {
    const n = Number(input.scatter?.[key]);
    if (Number.isFinite(n)) state.scatter[key] = clamp(Math.round(n / 5) * 5, 0, 100);
  }
  for (const key of Object.keys(state.fx)) {
    if (typeof input.fx?.[key] === 'boolean') state.fx[key] = input.fx[key];
  }
  for (const key of Object.keys(state.layers)) {
    if (typeof input.layers?.[key] === 'boolean') state.layers[key] = input.layers[key];
  }
  return state;
}

/**
 * Build A55 into the map's groups. render: the page's three layers under one root;
 * collision: the page's three colliders (fountain and well as upright cylinders,
 * the tower as a box); sockets: the page's six anchors, the inscription read point
 * and civic nav waypoints, and the two lantern lights as light anchors.
 */
export function buildA55CivicLandmarks(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA55State(input);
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

  const mats = a55CreateMaterials(THREE, state, options.canvasFactory || realCanvasOrRecorder);
  const ctx = {
    THREE,
    state,
    layers,
    mats,
    rng: createRng(state.seed),
    lod: state.lod,
    g: state.geom,
    crack: a55EffectiveCrackFactor(state),
    isDestroyed: state.condition === 'destroyed',
    isCracked: state.condition === 'cracked',
    anim: { bellPivot: null, clapperPivot: null, acousticRings: [], ripples: [], waterJets: [], mistParticles: [] },
    anchors: {},
    lights: [],
  };
  // The page's rebuild order: fountain, well, tower, scatter (one random stream throughout).
  const fountain = a55BuildFountain(ctx);
  const well = a55BuildWell(ctx);
  const tower = a55BuildTower(ctx);
  a55BuildScatter(ctx, fountain.outerR, well.wellR, tower.baseW, fountain.fallenBlocks);
  const colliders = a55Colliders(state, fountain.outerR, well.wellR, tower.baseW);
  const waypoints = a55NavWaypoints(state, fountain.outerR, well.wellR, tower.baseW);
  const clearance = a55VerifyCivicClearance(colliders, waypoints);
  const bellAt = new THREE.Vector3().addVectors(tower.towerGrp.position, ctx.anim.bellPivot.position);
  const anchorConnectionError = Number(bellAt.distanceTo(new THREE.Vector3(...ctx.anchors.ANCHOR_BELL_PIVOT)).toFixed(4));

  layers.geometry.visible = state.layers.geometry;
  layers.scatter.visible = state.layers.scatter;
  layers.effects.visible = state.layers.effects && options.effects !== false;
  if (state.layers.clayMode) {
    [layers.geometry, layers.scatter].forEach((group) => group.traverse((o) => { if (o.isMesh) o.material = mats.clay; }));
  }

  // The page's updateAnimation(): bell and clapper swing, acoustic rings, ripples, mist.
  // Driven from one always-drawn effects mesh (map modules get no frame loop of their own).
  const anim = ctx.anim;
  const driver = anim.acousticRings[0]?.mesh || anim.ripples[0]?.mesh || anim.mistParticles[0]?.mesh;
  if (driver) {
    driver.frustumCulled = false;
    let lastT = null;
    driver.onBeforeRender = () => {
      const t = (globalThis.performance?.now?.() ?? Date.now()) * 0.001;
      if (t === lastT) return;
      lastT = t;
      if (anim.bellPivot && state.fx.bellRinging) {
        anim.bellPivot.rotation.z = Math.sin(t * 2.35) * 0.28;
        if (anim.clapperPivot) anim.clapperPivot.rotation.z = Math.sin(t * 2.35 - 0.55) * 0.24;
        for (const ar of anim.acousticRings) {
          const prog = (t * 0.55 + ar.phase) % 1;
          ar.mesh.scale.setScalar(1 + prog * 5.2);
          ar.mesh.material.opacity = (1 - prog) * 0.48;
        }
      }
      for (const rp of anim.ripples) {
        const prog = (t * 0.9 + rp.phase) % 1;
        rp.mesh.scale.setScalar(1 + prog * 3.2);
        rp.mesh.material.opacity = (1 - prog) * 0.55;
      }
      for (const mp of anim.mistParticles) mp.mesh.position.y = mp.baseY + ((t * 0.35 + mp.phase) % 0.55);
    };
  }

  if (collision) {
    const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
    for (const col of colliders) {
      const geometry = col.type === 'cylinder'
        ? new THREE.CylinderGeometry(col.radius, col.radius, col.height, 20)
        : new THREE.BoxGeometry(col.halfW * 2, col.height, col.halfW * 2);
      const mesh = new THREE.Mesh(geometry, hidden);
      mesh.name = col.id;
      mesh.position.set(col.x, baseY + col.height * 0.5, col.z);
      mesh.userData = { role: 'collider' };
      collision.add(mesh);
    }
  }

  if (sockets) {
    const add = (name, position, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.set(position[0], position[1] + baseY, position[2]);
      socket.userData = { moduleId: 'A55', ...metadata };
      sockets.add(socket);
    };
    for (const [name, position] of Object.entries(ctx.anchors)) add(name, position, { role: 'anchor', locked: state.anchorsLocked });
    add('inscription-read-point', waypoints[0], { role: 'read-point', text: mats.renderedText, contrastRatio: mats.contrastRatio });
    waypoints.forEach((p, i) => add(`civic-nav-${i}`, p, { role: 'nav-waypoint', index: i, next: (i + 1) % waypoints.length }));
    for (const light of ctx.lights) add(light.name, light.position, { role: 'light-anchor', light });
  }

  return {
    state,
    canvases: mats.canvases,
    colliders,
    waypoints,
    anchors: ctx.anchors,
    lights: ctx.lights,
    checks: {
      ...clearance,
      inscriptionContrastRatio: mats.contrastRatio,
      inscriptionReadable: mats.contrastRatio >= 4.5,
      anchorConnectionError,
    },
  };
}
