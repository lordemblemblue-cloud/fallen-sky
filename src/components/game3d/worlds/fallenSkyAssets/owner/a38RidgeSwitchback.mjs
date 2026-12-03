// A38 Mountain Ridgeline & Switchback Trail — the owner's module, ported from
// fallen_sky_module_a38_mountain_ridgeline_switchback_trail.html (section 1:
// presets and noise, the micro-bump texture; section 4: RidgeSwitchbackModule).
// The build code is copied as written. Changes, all needed to run it in the game:
//   - state (LOD, layers, material, neighbour aprons) and the shared scatter
//     geometries / materials are per instance instead of page globals;
//   - the 256 x 256 micro-bump map is painted by the owner's per-pixel loop into
//     a DataTexture (rows flipped so it lands as the page's CanvasTexture does);
//   - the page's camera far-plane tweak, HUD, profile canvas, toast and hiker
//     traverse demo are studio UI and are left out; the nav ribbon and collider
//     wireframe overlays are kept (hidden, as on the page by default).
// One correction, behind A38_CAIRN_CLEARANCE_FIX (owner decision pending): the cairn is
// moved further out until it clears the trail bed and shoulder (see rebuildGeometry, step 3).

const clampN = (value, min, max) => Math.max(min, Math.min(max, value));

// =========================================================================
// 1. CONSTANTS, CLASS PRESETS, DETERMINISTIC NOISE & MICRO-BUMP TEXTURE
// =========================================================================
export const A38_PRESETS = Object.freeze({
  alpine: Object.freeze({ label: 'Alpine Switchback',   ridgeLength: 180, trailWidth: 3.0, crestCount: 3, ridgeDirection: 35,  saddles: 0.42, grade: 11.5, switchbackRadius: 6.0, shoulder: 1.2 }),
  twin:   Object.freeze({ label: 'Twin Saddle Pass',    ridgeLength: 140, trailWidth: 3.4, crestCount: 2, ridgeDirection: 15,  saddles: 0.68, grade: 9.5,  switchbackRadius: 7.5, shoulder: 1.5 }),
  crest:  Object.freeze({ label: 'High Crest Traverse', ridgeLength: 300, trailWidth: 2.8, crestCount: 5, ridgeDirection: 65,  saddles: 0.35, grade: 13.0, switchbackRadius: 6.5, shoulder: 1.0 }),
  steep:  Object.freeze({ label: 'Steep Serpentine',    ridgeLength: 120, trailWidth: 2.6, crestCount: 3, ridgeDirection: 110, saddles: 0.28, grade: 16.5, switchbackRadius: 4.5, shoulder: 0.9 }),
});

export const A38_PAINT_W = 40, A38_PAINT_H = 28;
const PAINT_W = A38_PAINT_W, PAINT_H = A38_PAINT_H;
const PAINT_HEX = [null, '#4c6e46', '#5a606a', '#b59467']; // 1 grass pocket, 2 exposed rock, 3 worn path

function hash2D(ix, iz, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function valueNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2D(xi, zi, seed), b = hash2D(xi + 1, zi, seed);
  const c = hash2D(xi, zi + 1, seed), d = hash2D(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, seed) {
  return valueNoise(x, z, seed) * 0.62 + valueNoise(x * 2.1, z * 2.1, seed + 53) * 0.38;
}
function smoothstep01(t) {
  const c = clampN(t, 0, 1);
  return c * c * (3 - 2 * c);
}
export { hash2D as a38Hash2D, valueNoise as a38ValueNoise };

/** The page's 256 x 256 micro-bump pixels (worn gravel + rock strata), RGBA, page row order. */
export function a38MicroBumpPixels() {
  const data = new Uint8ClampedArray(256 * 256 * 4);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = x / 256, v = y / 256;
      const strata = Math.sin((v * 14 + valueNoise(u * 6, v * 6, 3801) * 0.9) * Math.PI * 2) * 0.3 + 0.5;
      const gravel = hash2D(x, y, 3819) * 0.28;
      const val = Math.round(clampN(strata * 0.72 + gravel, 0, 1) * 255);
      const idx = (y * 256 + x) * 4;
      data[idx] = val; data[idx + 1] = val; data[idx + 2] = val; data[idx + 3] = 255;
    }
  }
  return data;
}

let bumpPixelsCache = null;
function createMicroBumpTexture(THREE) {
  bumpPixelsCache ??= a38MicroBumpPixels();
  const flipped = new Uint8Array(256 * 256 * 4);
  for (let y = 0; y < 256; y++) flipped.set(bumpPixelsCache.subarray(y * 1024, y * 1024 + 1024), (255 - y) * 1024);
  const tex = new THREE.DataTexture(flipped, 256, 256, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 5);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function defaultParams() {
  return {
    preset: 'alpine',
    ridgeLength: 180,      // 50..400 m
    trailWidth: 3.0,       // 2.0..5.0 m (proposed default 2.5–4.0 m)
    crestCount: 3,         // 1..6
    ridgeDirection: 35,    // 0..360 deg
    saddles: 0.42,         // 0..1.0
    grade: 11.5,           // 4..22 %
    switchbackRadius: 6.0, // 2.5..14.0 m
    shoulder: 1.2,         // 0.4..3.0 m
    perInstanceVar: 0.35,  // 0..1.0
    posX: 0, absY: 0, posZ: 0, rotY: 0,
    seed: 38042,
  };
}
export const A38_DEFAULT_PARAMS = Object.freeze(defaultParams());
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Parameters as the page's controls give them:
 *   { preset, params: { ridgeLength, trailWidth, crestCount, ridgeDirection, saddles, grade,
 *     switchbackRadius, shoulder, perInstanceVar, seed }, material: { grass, rock, path (hex),
 *     grassCov, rockExp, inkWash (0..1) }, layers: { geom, pigment, scatter, effects },
 *   showNeighbors (the connecting aprons), paintBuffer (40 x 28 brush ids) }
 * A preset is applied as the page's preset buttons do (its values over the current ones);
 * update() then clamps every value as the page does.
 */
export function resolveA38State(input = {}) {
  const params = defaultParams();
  if (A38_PRESETS[input.preset]) Object.assign(params, { preset: input.preset }, A38_PRESETS[input.preset]);
  for (const key of ['ridgeLength', 'trailWidth', 'crestCount', 'ridgeDirection', 'saddles', 'grade', 'switchbackRadius', 'shoulder', 'perInstanceVar']) {
    const n = Number(input.params?.[key]);
    if (Number.isFinite(n)) params[key] = n;
  }
  const seed = Number(input.params?.seed ?? input.seed);
  if (Number.isFinite(seed)) params.seed = Math.trunc(seed);
  params.ridgeLength = clampN(params.ridgeLength, 50, 400);
  params.trailWidth = clampN(params.trailWidth, 2.0, 5.0);
  params.crestCount = clampN(Math.round(params.crestCount), 1, 6);
  params.saddles = clampN(params.saddles, 0, 1);
  params.grade = clampN(params.grade, 4.0, 22.0);
  params.switchbackRadius = clampN(params.switchbackRadius, 2.5, 14.0);
  params.shoulder = clampN(params.shoulder, 0.4, 3.0);
  params.perInstanceVar = clampN(params.perInstanceVar, 0, 1);
  params.ridgeDirection = ((params.ridgeDirection % 360) + 360) % 360;
  const mat = input.material || {};
  const material = {
    grass: HEX.test(String(mat.grass || '')) ? mat.grass : '#4c6e46',
    rock: HEX.test(String(mat.rock || '')) ? mat.rock : '#5a606a',
    path: HEX.test(String(mat.path || '')) ? mat.path : '#b59467',
    grassCov: Number.isFinite(Number(mat.grassCov)) ? clampN(Number(mat.grassCov), 0, 1) : 0.62,
    rockExp: Number.isFinite(Number(mat.rockExp)) ? clampN(Number(mat.rockExp), 0, 1) : 0.58,
    inkWash: Number.isFinite(Number(mat.inkWash)) ? clampN(Number(mat.inkWash), 0, 1) : 0.38,
  };
  const layers = { geom: true, pigment: true, scatter: true, effects: true };
  for (const key of Object.keys(layers)) if (typeof input.layers?.[key] === 'boolean') layers[key] = input.layers[key];
  const paintBuffer = new Uint8Array(PAINT_W * PAINT_H);
  if (Array.isArray(input.paintBuffer) && input.paintBuffer.length === paintBuffer.length) {
    paintBuffer.set(input.paintBuffer.map((v) => clampN(Math.round(Number(v) || 0), 0, 3)));
  }
  return { params, material, layers, showNeighbors: input.showNeighbors !== false, paintBuffer };
}

// =========================================================================
// 4. MODULE A38: MOUNTAIN RIDGELINE & SWITCHBACK TRAIL (the page's class)
// =========================================================================
/**
 * The cairn placement correction (see rebuildGeometry, section 3). On by default in the game;
 * `cairnClearanceFix: false` gives the page's placement exactly. Owner decision pending.
 */
export const A38_CAIRN_CLEARANCE_FIX = true;

export class RidgeSwitchbackA38 {
  constructor(THREE, resolved, { lod = 0, id = 'A38_RIDGE_SWITCHBACK_01', cairnClearanceFix = A38_CAIRN_CLEARANCE_FIX } = {}) {
    this.THREE = THREE;
    this.id = id;
    this.cairnClearanceFix = cairnClearanceFix;
    this.type = 'terrain_ridgeline';
    // Per-instance page state: LOD, layers, material, neighbour aprons, nav overlay.
    this.state = {
      activeLod: lod,
      showNeighbors: resolved.showNeighbors,
      showNavOverlay: false,
      layers: { ...resolved.layers },
      overlays: { wire: false },
      material: {
        grass: new THREE.Color(resolved.material.grass),
        rock: new THREE.Color(resolved.material.rock),
        path: new THREE.Color(resolved.material.path),
        grassCov: resolved.material.grassCov,
        rockExp: resolved.material.rockExp,
        inkWash: resolved.material.inkWash,
      },
    };
    this.paintColors = PAINT_HEX.map((hex) => (hex ? new THREE.Color(hex) : null));
    this.microBumpTex = createMicroBumpTexture(THREE);
    // The page's shared scatter pieces (module-level there).
    this.tuftGeo = new THREE.ConeGeometry(0.42, 1.05, 4).translate(0, 0.52, 0);
    this.tuftMat = new THREE.MeshStandardMaterial({ color: '#4f7348', flatShading: true, roughness: 0.88 });
    this.outcropGeo = new THREE.DodecahedronGeometry(1.0, 0);
    this.outcropMat = new THREE.MeshStandardMaterial({ color: '#6b7078', flatShading: true, roughness: 0.92 });
    this.guideGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.75, 5).translate(0, 0.37, 0);
    this.guideMat = new THREE.MeshStandardMaterial({ color: '#a89b86', flatShading: true, roughness: 0.90 });

    this.root = new THREE.Group();
    this.geomGroup = new THREE.Group();
    this.scatterGroup = new THREE.Group();
    this.propsGroup = new THREE.Group();
    this.effectsGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.root.add(this.geomGroup, this.scatterGroup, this.propsGroup, this.effectsGroup, this.overlayGroup);

    this.ridgeMat = new THREE.MeshStandardMaterial({
      vertexColors: true, flatShading: true,
      roughness: 0.88, metalness: 0.03,
      bumpMap: this.microBumpTex, bumpScale: 0.45,
    });

    this.params = { ...resolved.params };

    this.paintBuffer = new Uint8Array(resolved.paintBuffer);
    this.trailSamples = [];  // Dense 3D switchback spline points { x, y, z, dist, gradePct, isHairpin }
    this.trailStats = { avgGrade: 0, maxGrade: 0, totalLen: 0, elevGain: 0, hairpinCount: 0, minClearance: 3.0 };
    this.outcropPositions = []; // Tracked to prove 0 trail obstructions

    this.ridgeMesh = null;
    this.southApron = null;
    this.northApron = null;
    this.tuftInst = null;
    this.rockInst = null;
    this.guideInst = null;
    this.mistGroup = null;
    this.navMeshRibbon = null;
    this.colliderWire = null;
    this.colliderData = null;

    // Protected Story Anchor: ANC-RIDGE-CAIRN (Wayfarer Overlook Stone Shrine on saddle shoulder)
    this.anchorCairn = {
      id: 'ANC-RIDGE-CAIRN',
      locked: true,
      localPos: new THREE.Vector3(0, 0, 0),
      group: new THREE.Group(), ring: null,
    };
    const cBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 2.4), new THREE.MeshStandardMaterial({ color: '#8f8476', flatShading: true, roughness: 0.9 }));
    cBase.position.y = 0.5; cBase.castShadow = true;
    const cRoof = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.5, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: '#b55a45', flatShading: true, roughness: 0.85 }));
    cRoof.position.y = 1.75; cRoof.castShadow = true;
    const cGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: '#f5b963', emissive: '#f5b963', emissiveIntensity: 0.65, flatShading: true }));
    cGem.position.y = 3.0;
    this.anchorCairn.ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.16, 8, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#34d399' }));
    this.anchorCairn.ring.position.y = 0.12;
    this.anchorCairn.group.add(cBase, cRoof, cGem, this.anchorCairn.ring);
    this.cairnBase = cBase;

    // Trailhead & Summit Pass Anchors
    const makePost = (col) => {
      const g = new THREE.Group();
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.2, 6), new THREE.MeshStandardMaterial({ color: col, flatShading: true }));
      p.position.y = 1.1; g.add(p); return g;
    };
    this.anchorHead = { id: 'ANC-TRAIL-HEAD', locked: false, localPos: new THREE.Vector3(), group: makePost('#34d399') };
    this.anchorPass = { id: 'ANC-SUMMIT-PASS', locked: false, localPos: new THREE.Vector3(), group: makePost('#38bdf8') };
    this.propsGroup.add(this.anchorCairn.group, this.anchorHead.group, this.anchorPass.group);
  }

  create() {
    this.applyTransform();
    this.rebuildGeometry(true);
    return this;
  }

  applyTransform() {
    const THREE = this.THREE;
    const p = this.params;
    this.root.position.set(p.posX, p.absY, p.posZ);
    // Combine World Rot Y + Ridge Direction cleanly
    this.root.rotation.set(0, THREE.MathUtils.degToRad(p.rotY + p.ridgeDirection), 0);
  }

  getHalfDims() {
    const halfZ = this.params.ridgeLength * 0.5;
    const halfX = Math.max(28, this.params.ridgeLength * 0.36);
    return { halfX, halfZ, widthX: halfX * 2, lengthZ: this.params.ridgeLength };
  }

  // 1. Build continuous 3D serpentine switchback trail polyline from South Base (-halfZ) to North Summit (+halfZ)
  buildSwitchbackSpline() {
    const THREE = this.THREE;
    const p = this.params;
    const { halfX, halfZ } = this.getHalfDims();

    // Number of switchback legs scales smoothly with ridge length & switchback radius
    const legCount = THREE.MathUtils.clamp(Math.round(p.ridgeLength / Math.max(24, p.switchbackRadius * 5.2)), 3, 7);
    const latAmp = Math.min(halfX * 0.52, Math.max(p.switchbackRadius * 1.45, halfX * 0.36));

    // Build control waypoints: South Entry -> alternating serpentine legs -> North Pass Exit
    const ctrl = [];
    ctrl.push(new THREE.Vector3(0, 0, -halfZ));
    for (let i = 0; i < legCount; i++) {
      const t0 = (i + 0.35) / (legCount + 0.3);
      const z = THREE.MathUtils.lerp(-halfZ * 0.86, halfZ * 0.84, t0);
      const side = (i % 2 === 0) ? 1 : -1;
      const x = side * latAmp;
      ctrl.push(new THREE.Vector3(x, 0, z));
    }
    ctrl.push(new THREE.Vector3(0, 0, halfZ));

    // Smooth CatmullRom spline through serpentine waypoints (smooth hairpin arcs!)
    const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.45);
    const sampleCount = 140;
    const pts2D = curve.getSpacedPoints(sampleCount);

    // Assign monotonic elevation strictly governed by target `grade` (%) along arc length!
    const targetTan = p.grade / 100.0;
    let cumDist = 0, cumY = 0;
    let sumGrade = 0, maxGrade = 0, hairpins = 0;
    this.trailSamples = [];

    for (let i = 0; i < pts2D.length; i++) {
      const pt = pts2D[i];
      let segDist = 0;
      if (i > 0) {
        segDist = Math.hypot(pt.x - pts2D[i - 1].x, pt.z - pts2D[i - 1].z);
        cumDist += segDist;
        // Gentle saddle undulation modulation while keeping grade strictly bounded near target
        const vFrac = i / (pts2D.length - 1);
        const saddleMod = 1.0 - Math.sin(vFrac * Math.PI * p.crestCount) * p.saddles * 0.22;
        // Flatten entry & exit aprons slightly for smooth neighbor connection
        const endEase = smoothstep01(Math.min(vFrac, 1 - vFrac) / 0.06);
        const localTan = targetTan * THREE.MathUtils.lerp(0.35, saddleMod, endEase);
        cumY += segDist * localTan;
      }
      // Detect hairpin apexes (local |x| peaks)
      const isHairpin = i > 4 && i < pts2D.length - 5 &&
        Math.abs(pt.x) > Math.abs(pts2D[i - 1].x) && Math.abs(pt.x) >= Math.abs(pts2D[i + 1].x);
      if (isHairpin) hairpins++;

      const gPct = (i > 0 && segDist > 0.001) ? ((cumY - this.trailSamples[i - 1].y) / segDist) * 100 : 0;
      if (i > 0) { sumGrade += gPct; if (gPct > maxGrade) maxGrade = gPct; }

      this.trailSamples.push({ x: pt.x, y: cumY, z: pt.z, dist: cumDist, gradePct: gPct, isHairpin });
    }

    this.trailStats = {
      avgGrade: sumGrade / Math.max(1, pts2D.length - 1),
      maxGrade,
      totalLen: cumDist,
      elevGain: cumY,
      hairpinCount: hairpins,
      minClearance: p.trailWidth,
    };
  }

  // Closest point on the 3D switchback trail polyline
  queryTrailProximity(lx, lz) {
    let bestD2 = Infinity, bestSample = this.trailSamples[0];
    for (let i = 0; i < this.trailSamples.length; i++) {
      const s = this.trailSamples[i];
      const dx = lx - s.x, dz = lz - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestSample = s; }
    }
    return { dist: Math.sqrt(bestD2), sample: bestSample };
  }

  // 2. Base Uncarved Mountain Ridgeline Heightfield Y(lx, lz)
  sampleRawRidgeY(lx, lz) {
    const THREE = this.THREE;
    const p = this.params;
    const { halfX, halfZ } = this.getHalfDims();
    const vNorm = THREE.MathUtils.clamp((lz + halfZ) / p.ridgeLength, 0, 1); // 0 South Base -> 1 North Summit
    const uNorm = lx / halfX; // -1..+1

    // Base ramp rising smoothly from 0 at South Base to Summit Pass height at North
    const summitY = this.trailStats.elevGain;
    const baseRamp = vNorm * summitY;

    // Multi-crest ridgeline profile with carved saddles
    const crestWave = Math.sin(vNorm * Math.PI * p.crestCount);
    const crestBoost = Math.max(0, crestWave) * (14 + p.ridgeLength * 0.08) * (1 - p.saddles * 0.45);
    const saddleDip  = Math.min(0, crestWave) * p.saddles * 10.0;

    // Lateral ridge spine falloff (steep flanks off the ridgeline)
    const latEnv = Math.exp(-(uNorm * uNorm) * 2.2);
    const flankDrop = (1 - latEnv) * (12 + summitY * 0.35);

    // Sumi-e rocky roughness (damped to 0 at South/North boundary edges for <1mm neighbor seam!)
    const endFade = Math.sin(vNorm * Math.PI);
    const noise = (fbm(lx * 0.035 + 2.1, lz * 0.035 + 5.7, p.seed) - 0.48) * (10 + p.perInstanceVar * 14) * endFade;

    return baseRamp + (crestBoost + saddleDip) * latEnv * endFade - flankDrop * endFade + noise;
  }

  // 3. Final Carved Switchback Ridgeline Heightfield Y(lx, lz)
  sampleLocalHeight(lx, lz) {
    const THREE = this.THREE;
    const p = this.params;
    const rawY = this.sampleRawRidgeY(lx, lz);
    const { dist, sample } = this.queryTrailProximity(lx, lz);
    const halfBed = p.trailWidth * 0.5;
    const totalCarve = halfBed + p.shoulder + 2.8;

    if (dist <= halfBed) {
      return sample.y; // Flat cross-section walkable trail bed!
    } else if (dist < totalCarve) {
      const t = smoothstep01((dist - halfBed) / (totalCarve - halfBed));
      // Slight raised outer shoulder berm for natural trail silhouette
      const berm = Math.sin(t * Math.PI) * 0.16 * (p.shoulder / 1.5);
      return THREE.MathUtils.lerp(sample.y + berm, rawY, t);
    }
    return rawY;
  }

  getPaintAtLocal(lx, lz) {
    const THREE = this.THREE;
    const { halfX, halfZ } = this.getHalfDims();
    const gx = THREE.MathUtils.clamp(Math.round(((lx + halfX) / (halfX * 2)) * (PAINT_W - 1)), 0, PAINT_W - 1);
    const gz = THREE.MathUtils.clamp(Math.round(((lz + halfZ) / (halfZ * 2)) * (PAINT_H - 1)), 0, PAINT_H - 1);
    return this.paintBuffer[gz * PAINT_W + gx];
  }

  computeVertexColor(lx, ly, lz, ny) {
    const THREE = this.THREE;
    const state = this.state;
    if (!state.layers.pigment) return [0.64, 0.67, 0.72]; // Neutral clay inspection mode
    const m = state.material;
    const p = this.params;
    const paintId = this.getPaintAtLocal(lx, lz);
    const tmp = new THREE.Color();

    if (paintId > 0 && this.paintColors[paintId]) {
      tmp.copy(this.paintColors[paintId]);
    } else {
      const { dist } = this.queryTrailProximity(lx, lz);
      const slopeDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(ny, -1, 1)));
      const pocketN = valueNoise(lx * 0.09 + 3.1, lz * 0.09 + 6.7, p.seed + 11);

      // 1. Base Rock Exposure vs Sheltered Grass Pockets
      tmp.copy(m.rock);
      const grassMask = smoothstep01((32 - slopeDeg) / 14) * smoothstep01((pocketN - (1 - m.grassCov) * 0.65) / 0.35);
      tmp.lerp(m.grass, THREE.MathUtils.clamp(grassMask * 0.92, 0, 0.92));

      // Extra exposed rock strata on steep faces
      const cliffMask = smoothstep01((slopeDeg - (38 - m.rockExp * 18)) / 12);
      tmp.lerp(m.rock, cliffMask * 0.85);

      // 2. Worn Ochre Switchback Path + Shoulder Transition
      const halfBed = p.trailWidth * 0.5;
      if (dist < halfBed + p.shoulder) {
        const pathT = 1.0 - smoothstep01((dist - halfBed * 0.85) / (p.shoulder + halfBed * 0.15));
        tmp.lerp(m.path, pathT * 0.94);
      }
    }

    // Sumi-e Ink Wash contrast
    const ink = new THREE.Color('#1d232c');
    tmp.lerp(ink, THREE.MathUtils.clamp((1 - ny) * m.inkWash * 0.85, 0, 0.55));
    return [tmp.r, tmp.g, tmp.b];
  }

  // Material-Only Update — 0 Collider Rebuilds
  updateMaterialOnly() {
    const THREE = this.THREE;
    const state = this.state;
    this.ridgeMat.bumpMap = state.layers.pigment ? this.microBumpTex : null;
    this.ridgeMat.wireframe = state.overlays.wire;
    this.ridgeMat.needsUpdate = true;

    const recolor = (mesh) => {
      if (!mesh) return;
      const pos = mesh.geometry.attributes.position, nrm = mesh.geometry.attributes.normal;
      const cols = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const [r, g, b] = this.computeVertexColor(pos.getX(i), pos.getY(i), pos.getZ(i), nrm ? nrm.getY(i) : 1);
        cols[i * 3] = r; cols[i * 3 + 1] = g; cols[i * 3 + 2] = b;
      }
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    };
    recolor(this.ridgeMesh);
    recolor(this.southApron);
    recolor(this.northApron);
  }

  rebuildGeometry(rebuildCollider = true) {
    const THREE = this.THREE;
    const state = this.state;
    this.buildSwitchbackSpline();

    const p = this.params;
    const { halfX, halfZ } = this.getHalfDims();
    const segsZ = state.activeLod === 2 ? 32 : (state.activeLod === 1 ? 56 : 96);
    const segsX = state.activeLod === 2 ? 22 : (state.activeLod === 1 ? 38 : 64);

    // 1. Main Ridgeline & Carved Switchback Mesh
    const pos = [], uvs = [], idx = [];
    for (let iz = 0; iz <= segsZ; iz++) {
      const lz = THREE.MathUtils.lerp(-halfZ, halfZ, iz / segsZ);
      for (let ix = 0; ix <= segsX; ix++) {
        const lx = THREE.MathUtils.lerp(-halfX, halfX, ix / segsX);
        pos.push(lx, this.sampleLocalHeight(lx, lz), lz);
        uvs.push(ix / segsX, iz / segsZ);
      }
    }
    const row = segsX + 1;
    for (let iz = 0; iz < segsZ; iz++) {
      for (let ix = 0; ix < segsX; ix++) {
        const a = iz * row + ix, b = a + 1, c = a + row, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    this.ridgeMesh = new THREE.Mesh(geo, this.ridgeMat);
    this.ridgeMesh.castShadow = true;
    this.ridgeMesh.receiveShadow = true;
    this.geomGroup.add(this.ridgeMesh);

    // 2. Connected South Base Approach Apron & North Upper Pass Connector (exact shared boundary vertices!)
    const apronLen = 28;
    const buildApron = (isNorth) => {
      const zEdge = isNorth ? halfZ : -halfZ;
      const zFar  = isNorth ? halfZ + apronLen : -halfZ - apronLen;
      const aPos = [], aUvs = [], aIdx = [];
      for (let iz = 0; iz <= 4; iz++) {
        const t = iz / 4;
        const lz = THREE.MathUtils.lerp(isNorth ? zEdge : zFar, isNorth ? zFar : zEdge, t);
        for (let ix = 0; ix <= segsX; ix++) {
          const lx = THREE.MathUtils.lerp(-halfX, halfX, ix / segsX);
          const ly = this.sampleLocalHeight(lx, zEdge); // Exact shared height along seam!
          aPos.push(lx, ly, lz);
          aUvs.push(ix / segsX, t);
        }
      }
      for (let iz = 0; iz < 4; iz++) {
        for (let ix = 0; ix < segsX; ix++) {
          const a = iz * row + ix, b = a + 1, c = a + row, d = c + 1;
          aIdx.push(a, c, b, b, c, d);
        }
      }
      const aGeo = new THREE.BufferGeometry();
      aGeo.setAttribute('position', new THREE.Float32BufferAttribute(aPos, 3));
      aGeo.setAttribute('uv', new THREE.Float32BufferAttribute(aUvs, 2));
      aGeo.setIndex(aIdx);
      aGeo.computeVertexNormals();
      const m = new THREE.Mesh(aGeo, this.ridgeMat);
      m.receiveShadow = true;
      m.visible = state.showNeighbors;
      return m;
    };
    this.southApron = buildApron(false);
    this.northApron = buildApron(true);
    this.geomGroup.add(this.southApron, this.northApron);
    this.geomGroup.visible = state.layers.geom;

    // 3. Re-Seat Anchored Props (ANC-RIDGE-CAIRN strictly outside trail clearance + Trailhead & Summit Pass)
    const midSample = this.trailSamples[Math.floor(this.trailSamples.length * 0.52)];
    const cairnX = midSample.x + (midSample.x >= 0 ? 1 : -1) * (p.trailWidth * 0.5 + p.shoulder + 2.6);
    const cairnZ = midSample.z;
    let cairnXFixed = cairnX;
    if (this.cairnClearanceFix) {
      // A38_CAIRN_CLEARANCE_FIX: the page offsets the cairn sideways from one trail point, so
      // another bend of the trail can pass right by it (default ridge: 2.19 m from the trail
      // centre; the page's own audit then fails). Move it further out the same way, 0.5 m at a
      // time, until its 1.2 m half-width clears the trail bed and shoulder of every sample.
      const side = midSample.x >= 0 ? 1 : -1;
      const need = p.trailWidth * 0.5 + p.shoulder + 1.2;
      for (let step = 0; step < 40 && this.queryTrailProximity(cairnXFixed, cairnZ).dist < need; step++) cairnXFixed += side * 0.5;
    }
    const cairnY = this.sampleLocalHeight(cairnXFixed, cairnZ);
    this.anchorCairn.localPos.set(cairnXFixed, cairnY, cairnZ);
    this.anchorCairn.group.position.copy(this.anchorCairn.localPos);

    const sHead = this.trailSamples[0];
    this.anchorHead.localPos.set(sHead.x + p.trailWidth * 0.65, this.sampleLocalHeight(sHead.x + p.trailWidth * 0.65, sHead.z), sHead.z);
    this.anchorHead.group.position.copy(this.anchorHead.localPos);

    const sPass = this.trailSamples[this.trailSamples.length - 1];
    this.anchorPass.localPos.set(sPass.x + p.trailWidth * 0.65, this.sampleLocalHeight(sPass.x + p.trailWidth * 0.65, sPass.z), sPass.z);
    this.anchorPass.group.position.copy(this.anchorPass.localPos);

    // 4. Instanced Scatter (Grass Tufts, Outcrop Rocks strictly outside trail, Switchback Edge Guide Stones)
    this.buildScatter(halfX, halfZ);

    // 5. Drifting Ridge Mist Effects
    this.buildMist(halfX, halfZ);

    // 6. Collider Wireframe & Walkable Switchback NavMesh Ribbon
    this.buildOverlays();

    // 7. Apply Sumi-e Pigment & Painted Overrides
    this.updateMaterialOnly();

    // 8. Recompute Heightfield & NavMesh Collider
    if (rebuildCollider) {
      this.colliderData = {
        type: 'ridgeline_heightfield_and_switchback_navmesh',
        trailSamples: this.trailSamples,
        trailWidth: p.trailWidth,
        stats: { ...this.trailStats },
        sampleHeight: (lx, lz) => this.sampleLocalHeight(lx, lz),
      };
    }
  }

  buildScatter(halfX, halfZ) {
    const THREE = this.THREE;
    const state = this.state;
    const p = this.params;
    const mult = state.activeLod === 2 ? 0.3 : (state.activeLod === 1 ? 0.6 : 1.0);
    const dummy = new THREE.Object3D();
    const safeClear = p.trailWidth * 0.5 + p.shoulder + 1.2;
    this.outcropPositions = [];

    // 1. Instanced Alpine Grass Tufts (sheltered grass pockets, outside trail)
    const tuftMax = Math.round(95 * mult);
    this.tuftInst = new THREE.InstancedMesh(this.tuftGeo, this.tuftMat, tuftMax);
    let tCnt = 0;
    for (let i = 0; i < tuftMax * 3 && tCnt < tuftMax; i++) {
      const lx = (hash2D(i, 1, p.seed) * 2 - 1) * halfX * 0.9;
      const lz = (hash2D(i, 2, p.seed) * 2 - 1) * halfZ * 0.92;
      if (this.queryTrailProximity(lx, lz).dist < p.trailWidth * 0.5 + 0.6) continue;
      const ly = this.sampleLocalHeight(lx, lz);
      const sc = 0.7 + hash2D(i, 3, p.seed) * 0.9;
      dummy.position.set(lx, ly - 0.05, lz);
      dummy.rotation.set(0, hash2D(i, 4, p.seed) * Math.PI * 2, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this.tuftInst.setMatrixAt(tCnt++, dummy.matrix);
    }
    this.tuftInst.count = tCnt;
    this.tuftInst.instanceMatrix.needsUpdate = true;

    // 2. Instanced Cliff Outcrop Rocks (strictly outside trail clearance!)
    const rockMax = Math.round(55 * mult);
    this.rockInst = new THREE.InstancedMesh(this.outcropGeo, this.outcropMat, rockMax);
    let rCnt = 0;
    for (let i = 0; i < rockMax * 3 && rCnt < rockMax; i++) {
      const lx = (hash2D(i + 400, 1, p.seed) * 2 - 1) * halfX * 0.88;
      const lz = (hash2D(i + 400, 2, p.seed) * 2 - 1) * halfZ * 0.90;
      if (this.queryTrailProximity(lx, lz).dist < safeClear) continue;
      const ly = this.sampleLocalHeight(lx, lz);
      const sc = 1.0 + hash2D(i + 400, 3, p.seed) * 1.8;
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(i, i * 1.7, 0);
      dummy.scale.set(sc * 1.2, sc * 0.65, sc);
      dummy.updateMatrix();
      this.rockInst.setMatrixAt(rCnt++, dummy.matrix);
      this.outcropPositions.push({ x: lx, z: lz, r: sc * 1.1, y: ly, matrix: dummy.matrix.clone() });
    }
    this.rockInst.count = rCnt;
    this.rockInst.instanceMatrix.needsUpdate = true;

    // 3. Instanced Switchback Edge Guide Stones along outer shoulder
    const guideCount = Math.min(28, Math.floor(this.trailSamples.length / 5));
    this.guideInst = new THREE.InstancedMesh(this.guideGeo, this.guideMat, guideCount);
    for (let i = 0; i < guideCount; i++) {
      const s = this.trailSamples[Math.min(this.trailSamples.length - 1, i * 5 + 3)];
      const side = (i % 2 === 0) ? 1 : -1;
      const gx = s.x + side * (p.trailWidth * 0.5 + p.shoulder * 0.55);
      const gz = s.z;
      dummy.position.set(gx, this.sampleLocalHeight(gx, gz), gz);
      dummy.rotation.set(0, i * 1.3, 0);
      dummy.scale.setScalar(0.85 + (i % 3) * 0.15);
      dummy.updateMatrix();
      this.guideInst.setMatrixAt(i, dummy.matrix);
    }
    this.guideInst.instanceMatrix.needsUpdate = true;

    this.scatterGroup.add(this.tuftInst, this.rockInst, this.guideInst);
    this.scatterGroup.visible = state.layers.scatter;
  }

  buildMist(halfX, halfZ) {
    const THREE = this.THREE;
    this.mistGroup = new THREE.Group();
    const mGeo = new THREE.CylinderGeometry(halfX * 0.55, halfX * 0.72, 2.5, 14);
    const mMat = new THREE.MeshBasicMaterial({ color: '#eef5fa', transparent: true, opacity: 0.18, depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(mGeo, mMat);
      m.position.set((i - 1) * halfX * 0.35, this.trailStats.elevGain * (0.48 + i * 0.18), (i - 1) * halfZ * 0.35);
      this.mistGroup.add(m);
    }
    this.effectsGroup.add(this.mistGroup);
    this.effectsGroup.visible = this.state.layers.effects;
  }

  buildOverlays() {
    const THREE = this.THREE;
    const p = this.params;
    const halfW = p.trailWidth * 0.5;
    const nPos = [], nCol = [], nIdx = [];
    const samples = this.trailSamples;

    // Build continuous walkable NavMesh corridor ribbon colored by grade %
    for (let i = 0; i < samples.length; i++) {
      const cur = samples[i];
      const next = samples[Math.min(samples.length - 1, i + 1)];
      const prev = samples[Math.max(0, i - 1)];
      const tx = next.x - prev.x, tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len, nz = tx / len;

      const lx = cur.x + nx * halfW, lz = cur.z + nz * halfW;
      const rx = cur.x - nx * halfW, rz = cur.z - nz * halfW;
      nPos.push(lx, cur.y + 0.35, lz, rx, cur.y + 0.35, rz);

      // Green <= 16%, Amber 16–20%, Red > 20%
      const g = cur.gradePct;
      const c = g <= 16 ? [0.20, 0.85, 0.58] : (g <= 20 ? [0.96, 0.72, 0.35] : [0.98, 0.44, 0.52]);
      nCol.push(c[0], c[1], c[2], c[0], c[1], c[2]);

      if (i < samples.length - 1) {
        const a = i * 2, b = a + 1, c2 = a + 2, d = a + 3;
        nIdx.push(a, c2, b, b, c2, d);
      }
    }
    const nGeo = new THREE.BufferGeometry();
    nGeo.setAttribute('position', new THREE.Float32BufferAttribute(nPos, 3));
    nGeo.setAttribute('color', new THREE.Float32BufferAttribute(nCol, 3));
    nGeo.setIndex(nIdx);
    this.navMeshRibbon = new THREE.Mesh(
      nGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, side: THREE.DoubleSide }),
    );
    this.navMeshRibbon.visible = this.state.showNavOverlay;

    this.colliderWire = new THREE.Mesh(
      this.ridgeMesh.geometry.clone(),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.32 }),
    );
    this.colliderWire.position.y = 0.25;
    this.colliderWire.visible = this.state.showNavOverlay;

    this.overlayGroup.add(this.navMeshRibbon, this.colliderWire);
  }

  measureMaxSeamGap() {
    const { halfZ } = this.getHalfDims();
    let maxGap = 0;
    const checkEdge = (apron, zEdge) => {
      if (!apron) return;
      const pos = apron.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        if (Math.abs(pos.getZ(i) - zEdge) < 0.05) {
          maxGap = Math.max(maxGap, Math.abs(pos.getY(i) - this.sampleLocalHeight(pos.getX(i), zEdge)));
        }
      }
    };
    checkEdge(this.southApron, -halfZ);
    checkEdge(this.northApron,  halfZ);
    return maxGap;
  }

  // Programmatic NavMesh corridor sweep (forward Base→Summit + reverse Summit→Base)
  auditCorridorAndReturn() {
    const p = this.params;
    const halfW = p.trailWidth * 0.5;
    let obstructed = 0, minClear = p.trailWidth;

    // Check every outcrop rock & cairn against trail polyline
    for (const s of this.trailSamples) {
      for (const rk of this.outcropPositions) {
        const edgeDist = Math.hypot(s.x - rk.x, s.z - rk.z) - rk.r;
        if (edgeDist < halfW) obstructed++;
        else if (edgeDist * 2 < minClear) minClear = Math.min(minClear, edgeDist * 2);
      }
      const cairnClear = Math.hypot(s.x - this.anchorCairn.localPos.x, s.z - this.anchorCairn.localPos.z) - 1.2;
      if (cairnClear < halfW) obstructed++;
    }

    // Verify continuous forward & reverse connectivity (no vertical steps > 1.8m between adjacent samples)
    let maxStep = 0;
    for (let i = 1; i < this.trailSamples.length; i++) {
      maxStep = Math.max(maxStep, Math.abs(this.trailSamples[i].y - this.trailSamples[i - 1].y));
    }
    return {
      continuousForward: maxStep < 1.8,
      continuousReturn: maxStep < 1.8,
      obstructed,
      minClearance: minClear,
      hairpinPinch: p.switchbackRadius < p.trailWidth * 0.75,
    };
  }
}

// =========================================================================
// THE MAP BUILD
// =========================================================================
/**
 * Build A38 into the map's groups. render: the page's layers (ridge + aprons, scatter,
 * anchors' props, mist; overlays hidden); the ridge and the two aprons are the walkable
 * ground (`walkable-surface`); collision: the cairn base and the outcrop rocks (the trail
 * stays clear of both by the page's own rule); sockets: the cairn (locked), trailhead,
 * summit pass and the trail centreline every tenth sample.
 */
export function buildA38RidgeSwitchback(THREE, input, { render, collision, sockets }, options = {}) {
  const resolved = resolveA38State(input);
  const lod = [0, 1, 2].includes(Number(options.lod)) ? Number(options.lod) : 0;
  const baseY = Number(options.baseY) || 0;
  const mod = new RidgeSwitchbackA38(THREE, resolved, { lod, cairnClearanceFix: options.cairnClearanceFix ?? A38_CAIRN_CLEARANCE_FIX });
  // The page's root carries posX / absY / posZ / rotY; the map places the module, so they stay 0
  // and only the ridge direction turns it, as on the page.
  mod.create();
  mod.root.position.y = baseY;
  mod.root.name = mod.id;
  mod.geomGroup.name = 'Layer_Geometry';
  mod.scatterGroup.name = 'Layer_Scatter';
  mod.propsGroup.name = 'Layer_Props';
  mod.effectsGroup.name = 'Layer_Effects';
  mod.overlayGroup.name = 'Layer_Overlays';
  mod.effectsGroup.visible = mod.state.layers.effects && options.effects !== false;
  for (const mesh of [mod.ridgeMesh, mod.southApron, mod.northApron]) {
    mesh.userData.role = 'walkable-surface';
  }
  mod.ridgeMesh.name = 'A38-ridgeline';
  mod.southApron.name = 'A38-south-apron';
  mod.northApron.name = 'A38-north-apron';
  render.add(mod.root);
  mod.root.updateMatrixWorld(true);

  const rootMatrix = mod.root.matrixWorld;
  if (collision) {
    const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
    // The cairn's stone base (2.4 m box) at its anchor.
    const cairn = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 2.4), hidden);
    cairn.name = 'A38-cairn-collider';
    cairn.userData = { role: 'collider' };
    cairn.matrixAutoUpdate = false;
    cairn.matrix.copy(rootMatrix).multiply(new THREE.Matrix4().makeTranslation(mod.anchorCairn.localPos.x, mod.anchorCairn.localPos.y + 0.5, mod.anchorCairn.localPos.z));
    collision.add(cairn);
    // Each outcrop rock: its own instance transform on the page's dodecahedron.
    mod.outcropPositions.forEach((rk, i) => {
      const rock = new THREE.Mesh(mod.outcropGeo, hidden);
      rock.name = `A38-outcrop-collider-${i}`;
      rock.userData = { role: 'collider' };
      rock.matrixAutoUpdate = false;
      rock.matrix.copy(rootMatrix).multiply(rk.matrix);
      collision.add(rock);
    });
  }

  if (sockets) {
    const add = (name, local, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.copy(local.clone().applyMatrix4(rootMatrix));
      socket.userData = { moduleId: 'A38', ...metadata };
      sockets.add(socket);
    };
    add(mod.anchorCairn.id, mod.anchorCairn.localPos, { role: 'anchor', locked: true });
    add(mod.anchorHead.id, mod.anchorHead.localPos, { role: 'anchor', locked: false });
    add(mod.anchorPass.id, mod.anchorPass.localPos, { role: 'anchor', locked: false });
    mod.trailSamples.forEach((s, i) => {
      if (i % 10 === 0 || i === mod.trailSamples.length - 1) {
        add(`A38-trail-${i}`, new THREE.Vector3(s.x, s.y, s.z), { role: 'nav-waypoint', index: i, gradePct: s.gradePct });
      }
    });
  }

  return {
    module: mod,
    state: resolved,
    trailSamples: mod.trailSamples,
    trailStats: { ...mod.trailStats },
    checks: { ...mod.auditCorridorAndReturn(), maxSeamGap: mod.measureMaxSeamGap() },
    halfDims: mod.getHalfDims(),
  };
}
