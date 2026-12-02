// A37 Mountain Generator — the owner's elevation register, ported from
// a37_mountain_generator_elevation_register.html (sections 1-3: hashing,
// SeededNoise2D, LIMITS / CLASS_PRESETS / DEFAULT_STATE and the
// MountainElevationRegister). The maths is copied as written; the only
// change is that each register owns its state (the page used one global
// `state`), so many mountains can share the code with their own seed,
// variation, preset and transform. UI, rendering and telemetry are left out.

export function hashStringFNV1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 2D Gradient / Value-Simplex Hybrid Noise Class
export class SeededNoise2D {
  constructor(seedInt) {
    const rand = mulberry32(seedInt);
    this.perm = new Uint8Array(512);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  lerp(a, b, t) {
    return a + t * (b - a);
  }

  grad(hash, x, y) {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2.0 * v : 2.0 * v) * 0.5;
  }

  noise(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = this.fade(xf);
    const v = this.fade(yf);

    const aa = this.perm[this.perm[X] + Y];
    const ab = this.perm[this.perm[X] + Y + 1];
    const ba = this.perm[this.perm[X + 1] + Y];
    const bb = this.perm[this.perm[X + 1] + Y + 1];

    const x1 = this.lerp(this.grad(aa, xf, yf), this.grad(ba, xf - 1, yf), u);
    const x2 = this.lerp(this.grad(ab, xf, yf - 1), this.grad(bb, xf - 1, yf - 1), u);
    return Math.max(-1, Math.min(1, this.lerp(x1, x2, v)));
  }

  fbm(x, y, octaves = 5, lacunarity = 2.05, gain = 0.5) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.noise(x * freq, y * freq);
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / (norm || 1);
  }

  ridged(x, y, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1.0;
    let prev = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      let n = 1.0 - Math.abs(this.noise(x * freq, y * freq));
      n = n * n;
      sum += n * amp * prev;
      norm += amp;
      prev = Math.max(0.25, Math.min(1.0, n * 1.6));
      freq *= 2.12;
      amp *= 0.5;
    }
    return Math.min(1.0, sum / (norm || 1));
  }
}

// Shared contract constants, presets and default state (as in the source).
export const A37_LIMITS = Object.freeze({
  widthMin: 50, widthMax: 1800,
  depthMin: 50, depthMax: 1800,
  baseYMin: -200, baseYMax: 500,
  promMin: 20, promMax: 800,
  peaksMin: 1, peaksMax: 7,
  slopeMin: 0.4, slopeMax: 2.5,
  walkableMaxDeg: 38.0,
  storyShrineMinY: 20.0,
  storyShrineMaxY: 760.0,
});

export const A37_CLASS_PRESETS = Object.freeze({
  foothill: Object.freeze({ label: 'Foothill', baseY: 25, summitY: 135, width: 360, depth: 340, peaks: 2, slope: 1.55, ridge: 0.28, roughness: 0.24, erosion: 0.38, snowLine: 0.92 }),
  crag:     Object.freeze({ label: 'Crag',     baseY: 40, summitY: 310, width: 420, depth: 390, peaks: 3, slope: 0.78, ridge: 0.78, roughness: 0.68, erosion: 0.46, snowLine: 0.76 }),
  massif:   Object.freeze({ label: 'Massif',   baseY: 40, summitY: 380, width: 680, depth: 640, peaks: 3, slope: 1.25, ridge: 0.62, roughness: 0.48, erosion: 0.52, snowLine: 0.68 }),
  alpine:   Object.freeze({ label: 'Alpine Peak', baseY: 80, summitY: 760, width: 1180, depth: 1120, peaks: 5, slope: 0.92, ridge: 0.84, roughness: 0.64, erosion: 0.58, snowLine: 0.54 }),
});

export const A37_DEFAULT_STATE = Object.freeze({
  assetId: 'A37-MTN-001',
  seed: 37042,
  variation: 0,
  presetClass: 'massif',
  baseY: 40,
  summitY: 380,
  width: 680,
  depth: 640,
  peaks: 3,
  slope: 1.25,
  ridge: 0.62,
  roughness: 0.48,
  erosion: 0.52,
  transform: Object.freeze({ posX: 0, posY: 0, posZ: 0, rotY: 0, scale: 1.0 }),
  pigment: Object.freeze({ snowLine: 0.68, cliffThresh: 0.52, contourInk: 0.45, dryBrush: 0.65 }),
});

const clampNumber = (value, fallback, lo, hi) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};

/**
 * A full register state: the default state, then the named class preset's
 * shape (as the source's preset buttons apply it), then any explicit values.
 */
export function resolveA37State(input = {}) {
  const presetClass = A37_CLASS_PRESETS[input.presetClass] ? input.presetClass : A37_DEFAULT_STATE.presetClass;
  const preset = A37_CLASS_PRESETS[presetClass];
  const merged = {
    ...A37_DEFAULT_STATE,
    baseY: preset.baseY, summitY: preset.summitY, width: preset.width, depth: preset.depth,
    peaks: preset.peaks, slope: preset.slope, ridge: preset.ridge, roughness: preset.roughness, erosion: preset.erosion,
    ...input,
    presetClass,
    transform: { ...A37_DEFAULT_STATE.transform, ...(input.transform || {}) },
    pigment: { ...A37_DEFAULT_STATE.pigment, snowLine: preset.snowLine, ...(input.pigment || {}) },
  };
  const L = A37_LIMITS;
  merged.width = clampNumber(merged.width, preset.width, L.widthMin, L.widthMax);
  merged.depth = clampNumber(merged.depth, preset.depth, L.depthMin, L.depthMax);
  merged.baseY = clampNumber(merged.baseY, preset.baseY, L.baseYMin, L.baseYMax);
  merged.summitY = clampNumber(merged.summitY, preset.summitY, merged.baseY + L.promMin, merged.baseY + L.promMax);
  merged.peaks = clampNumber(merged.peaks, preset.peaks, L.peaksMin, L.peaksMax);
  merged.slope = clampNumber(merged.slope, preset.slope, L.slopeMin, L.slopeMax);
  merged.ridge = clampNumber(merged.ridge, preset.ridge, 0, 1);
  merged.roughness = clampNumber(merged.roughness, preset.roughness, 0, 1);
  merged.erosion = clampNumber(merged.erosion, preset.erosion, 0, 1);
  merged.seed = Number.isFinite(Number(merged.seed)) ? Number(merged.seed) : A37_DEFAULT_STATE.seed;
  merged.variation = Number.isFinite(Number(merged.variation)) ? Number(merged.variation) : 0;
  merged.transform.scale = clampNumber(merged.transform.scale, 1, 0.01, 100);
  return merged;
}

// Elevation register and procedural geology engine (source section 3).
export class MountainElevationRegister {
  constructor(state = {}) {
    this.state = resolveA37State(state);
    this.noise = new SeededNoise2D(37042);
    this.peakList = [];
    this.ridgeAngle = 0.4;
    this.rawPeakNorm = 1.0; // Normalization factor so exact Summit Y is hit!
    this.peakNormUV = { u: 0, v: 0 };
    this.rebuildSeedData();
  }

  computeCompositeSeed() {
    const state = this.state;
    const idHash = hashStringFNV1a(state.assetId || 'A37');
    return (idHash ^ ((state.seed | 0) * 2654435761) ^ ((state.variation | 0) * 374761393)) >>> 0;
  }

  rebuildSeedData() {
    const state = this.state;
    const cSeed = this.computeCompositeSeed();
    this.noise = new SeededNoise2D(cSeed);
    const rng = mulberry32(cSeed ^ 0x9e3779b9);

    this.ridgeAngle = (rng() - 0.5) * Math.PI * 1.4;
    this.peakList = [];

    const count = Math.max(1, Math.min(7, Math.round(state.peaks)));
    const cosR = Math.cos(this.ridgeAngle);
    const sinR = Math.sin(this.ridgeAngle);

    for (let i = 0; i < count; i++) {
      if (i === 0) {
        // Primary peak near center
        const offAlong = (rng() - 0.5) * 0.16;
        const offCross = (rng() - 0.5) * 0.10;
        this.peakList.push({
          u: offAlong * cosR - offCross * sinR,
          v: offAlong * sinR + offCross * cosR,
          weight: 1.0,
          radius: 0.52 + rng() * 0.12,
        });
      } else {
        // Subsidiary peaks distributed along the ridge spine
        const t = ((i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2)) / Math.ceil(count / 2);
        const along = t * 0.46 + (rng() - 0.5) * 0.12;
        const cross = (rng() - 0.5) * (0.34 * (1.0 - state.ridge * 0.65));
        this.peakList.push({
          u: Math.max(-0.68, Math.min(0.68, along * cosR - cross * sinR)),
          v: Math.max(-0.68, Math.min(0.68, along * sinR + cross * cosR)),
          weight: 0.56 + rng() * 0.34,
          radius: 0.36 + rng() * 0.18,
        });
      }
    }

    // Calibrate exact peak normalization so max normalized height === 1.0
    // and outer border (|u|=1 or |v|=1) === 0.0 (exact Base Y lock!)
    let maxVal = 0.0001;
    let bestU = 0, bestV = 0;
    const scanSteps = 84;
    for (let j = 0; j <= scanSteps; j++) {
      const v = -1 + (2 * j) / scanSteps;
      for (let i = 0; i <= scanSteps; i++) {
        const u = -1 + (2 * i) / scanSteps;
        const hRaw = this.evaluateUnscaledUV(u, v);
        if (hRaw > maxVal) {
          maxVal = hRaw;
          bestU = u;
          bestV = v;
        }
      }
    }
    // Fine local polish around peak
    for (let j = -6; j <= 6; j++) {
      for (let i = -6; i <= 6; i++) {
        const u = Math.max(-1, Math.min(1, bestU + i * 0.004));
        const v = Math.max(-1, Math.min(1, bestV + j * 0.004));
        const hRaw = this.evaluateUnscaledUV(u, v);
        if (hRaw > maxVal) {
          maxVal = hRaw;
          bestU = u;
          bestV = v;
        }
      }
    }
    this.rawPeakNorm = maxVal;
    this.peakNormUV = { u: bestU, v: bestV };
  }

  // u, v in [-1, 1] across mountain footprint.
  // Guaranteed 0.0 on outer boundary max(|u|, |v|) >= 1 so Base Y is strictly respected.
  evaluateUnscaledUV(u, v) {
    const state = this.state;
    const edgeCheb = Math.max(Math.abs(u), Math.abs(v));
    if (edgeCheb >= 1.0) return 0.0;

    // Smooth C2 boundary envelope vanishing at footprint border
    const radial = Math.min(1.0, Math.hypot(u * 0.92, v * 0.92));
    const borderFade = Math.max(0.0, 1.0 - edgeCheb * edgeCheb);
    const smoothBorder = borderFade * borderFade * (3.0 - 2.0 * borderFade);
    if (smoothBorder <= 0.00001) return 0.0;

    // Sum multi-peak domes
    let peakField = 0.0;
    for (let i = 0; i < this.peakList.length; i++) {
      const pk = this.peakList[i];
      const du = u - pk.u;
      const dv = v - pk.v;
      const d = Math.hypot(du, dv) / pk.radius;
      const contrib = pk.weight * Math.exp(-Math.pow(d, 1.85));
      // Smooth max blend between peaks
      peakField = 0.5 * (peakField + contrib + Math.hypot(peakField - contrib, 0.08)) - 0.04;
    }
    peakField = Math.max(0.0, peakField);

    // Anisotropic ridge spine modulation
    const cosR = Math.cos(this.ridgeAngle);
    const sinR = Math.sin(this.ridgeAngle);
    const rx = u * cosR + v * sinR;
    const ry = -u * sinR + v * cosR;
    const spineEnvelope = Math.exp(-Math.pow(Math.abs(ry) * (1.8 + state.ridge * 2.4), 1.6)) * Math.exp(-rx * rx * 1.4);
    const ridgedNoise = this.noise.ridged(u * 2.4 + 3.1, v * 2.4 - 1.7, 4);

    let macro = peakField * (1.0 - state.ridge * 0.32) + spineEnvelope * ridgedNoise * state.ridge * 0.72;
    macro = Math.max(0.0, macro);

    // Slope profile exponent (concave scree vs convex dome)
    macro = Math.pow(macro, state.slope);

    // Crag roughness FBM
    const cragFbm = this.noise.fbm(u * 4.6 - 5.2, v * 4.6 + 2.8, 5, 2.1, 0.52);
    const cragRidged = this.noise.ridged(u * 6.2 + 1.4, v * 6.2 + 4.9, 3);
    const detail = (cragFbm * 0.55 + (cragRidged - 0.45) * 0.45) * state.roughness * 0.34 * (0.25 + macro * 0.85);

    let h = Math.max(0.0, macro + detail);

    // Stratified geological terracing & radial hydraulic gully carving
    if (state.erosion > 0.001 && h > 0.01) {
      // Radial gullies emanating from primary peak
      const pk0 = this.peakList[0];
      const gu = u - pk0.u;
      const gv = v - pk0.v;
      const angle = Math.atan2(gv, gu);
      const dist = Math.hypot(gu, gv);
      const warp = this.noise.fbm(u * 3.2, v * 3.2, 3) * 0.85;
      const gullyWave = Math.pow(Math.abs(Math.sin(angle * 7.0 + warp * 3.2)), 0.55);
      const gullyCarve = (1.0 - gullyWave) * state.erosion * 0.16 * Math.sin(Math.min(1, dist * 1.4) * Math.PI) * h;

      // Geological terrace steps
      const strataFreq = 9.0;
      const sPhase = h * strataFreq;
      const sFloor = Math.floor(sPhase);
      const sFrac = sPhase - sFloor;
      const smoothStep = sFrac * sFrac * (3.0 - 2.0 * sFrac);
      const terraced = (sFloor + Math.pow(smoothStep, 1.0 + state.erosion * 2.6)) / strataFreq;
      const terraceMix = state.erosion * 0.42 * (1.0 - radial * 0.35);

      h = h * (1.0 - terraceMix) + terraced * terraceMix - gullyCarve;
    }

    return Math.max(0.0, h * smoothBorder);
  }

  evaluateNormalizedUV(u, v) {
    const raw = this.evaluateUnscaledUV(u, v);
    return Math.max(0.0, Math.min(1.0, raw / (this.rawPeakNorm || 1.0)));
  }

  // Convert World (x, z) -> Local normalized (u, v) accounting for Component Transform
  worldToUV(wx, wz) {
    const state = this.state;
    const tx = wx - state.transform.posX;
    const tz = wz - state.transform.posZ;
    const rad = (-state.transform.rotY * Math.PI) / 180.0;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const lx = (tx * cosA - tz * sinA) / state.transform.scale;
    const lz = (tx * sinA + tz * cosA) / state.transform.scale;
    const u = lx / (state.width * 0.5);
    const v = lz / (state.depth * 0.5);
    return { u, v, lx, lz };
  }

  uvToWorld(u, v) {
    const state = this.state;
    const lx = u * (state.width * 0.5) * state.transform.scale;
    const lz = v * (state.depth * 0.5) * state.transform.scale;
    const rad = (state.transform.rotY * Math.PI) / 180.0;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const wx = lx * cosA - lz * sinA + state.transform.posX;
    const wz = lx * sinA + lz * cosA + state.transform.posZ;
    const hNorm = this.evaluateNormalizedUV(u, v);
    const prominence = state.summitY - state.baseY;
    const localY = state.baseY + hNorm * prominence;
    const wy = localY * state.transform.scale + state.transform.posY;
    return { wx, wy, wz, hNorm };
  }

  // Primary Elevation Register API
  queryElevation(wx, wz) {
    const state = this.state;
    const { u, v } = this.worldToUV(wx, wz);
    const inside = Math.abs(u) <= 1.0 && Math.abs(v) <= 1.0;
    const cu = Math.max(-1.0, Math.min(1.0, u));
    const cv = Math.max(-1.0, Math.min(1.0, v));

    const hNorm = inside ? this.evaluateNormalizedUV(cu, cv) : 0.0;
    const prominence = state.summitY - state.baseY;
    const localElevation = state.baseY + hNorm * prominence;
    const worldY = localElevation * state.transform.scale + state.transform.posY;

    // Finite-difference analytical normal in world space
    const eps = Math.max(0.35, Math.min(state.width, state.depth) * 0.0025);
    const hL = this.sampleHeightOnly(wx - eps, wz);
    const hR = this.sampleHeightOnly(wx + eps, wz);
    const hD = this.sampleHeightOnly(wx, wz - eps);
    const hU = this.sampleHeightOnly(wx, wz + eps);

    const nx = hL - hR;
    const ny = 2.0 * eps;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz) || 1.0;
    const normal = { x: nx / len, y: ny / len, z: nz / len };
    const slopeDeg = (Math.acos(Math.max(-1, Math.min(1, normal.y))) * 180) / Math.PI;

    // Determine 2x2 Cell ID
    const cellCol = cu < 0 ? 0 : 1;
    const cellRow = cv < 0 ? 0 : 1;
    const cellId = inside ? `CELL_${cellRow}_${cellCol}` : 'OUTSIDE_FOOTPRINT';

    // Determine Geological Stratum
    let stratum = 'Basal Alluvium';
    if (slopeDeg > (1.0 - state.pigment.cliffThresh) * 78 + 18) {
      stratum = 'Sumi Basalt Cliff';
    } else if (hNorm >= state.pigment.snowLine) {
      stratum = 'Nival Snow Cap';
    } else if (hNorm >= state.pigment.snowLine * 0.68) {
      stratum = 'Sub-Alpine Shale';
    } else if (hNorm >= 0.16) {
      stratum = 'Montane Terraced Loam';
    }

    return {
      inside,
      u: cu,
      v: cv,
      hNorm,
      elevation: worldY,
      localElevation,
      normal,
      slopeDeg,
      walkable: inside && slopeDeg <= A37_LIMITS.walkableMaxDeg,
      cellId,
      stratum,
    };
  }

  sampleHeightOnly(wx, wz) {
    const state = this.state;
    const { u, v } = this.worldToUV(wx, wz);
    if (Math.abs(u) >= 1.0 || Math.abs(v) >= 1.0) {
      return state.baseY * state.transform.scale + state.transform.posY;
    }
    const hNorm = this.evaluateNormalizedUV(u, v);
    return (state.baseY + hNorm * (state.summitY - state.baseY)) * state.transform.scale + state.transform.posY;
  }

  // --- World composition (not in the source page) -------------------------
  // The register locks its border to Base Y. In the streamed world a mountain
  // stands on the surrounding ground, so it contributes only its rise above
  // Base Y: zero on and outside the footprint border, which keeps every seam
  // continuous with the ground around it.
  sampleRelief(wx, wz) {
    const state = this.state;
    const { u, v } = this.worldToUV(wx, wz);
    if (Math.abs(u) >= 1.0 || Math.abs(v) >= 1.0) return 0;
    return this.evaluateNormalizedUV(u, v) * (state.summitY - state.baseY) * state.transform.scale;
  }

  /** World-space XZ bounds of the footprint (for quick rejection). */
  footprintBounds() {
    const state = this.state;
    const r = Math.hypot(state.width, state.depth) * 0.5 * state.transform.scale;
    return { minX: state.transform.posX - r, maxX: state.transform.posX + r,
      minZ: state.transform.posZ - r, maxZ: state.transform.posZ + r };
  }
}

export function createA37ElevationRegister(state = {}) {
  return new MountainElevationRegister(state);
}
