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
// PORT IN PROGRESS (2026-12-02): sections 1-3 are below; the build (section 4)
// is being ported next. Not wired into the map yet.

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
