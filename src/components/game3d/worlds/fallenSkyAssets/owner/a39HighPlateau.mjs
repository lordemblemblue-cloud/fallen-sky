// A39 High Plateau & Landing Shelf — the owner's module, ported from
// fallen_sky_module_a39_high_plateau_landing_shelf.html (section 1: presets, noise,
// the micro-bump texture; section 4: HighPlateauModule).
// The build code is copied as written. Changes, all needed to run it in the game:
//   - state (LOD, layers, material, connected ridge, overlays) and the shared scatter
//     geometries / materials are per instance instead of page globals;
//   - the 256 x 256 micro-bump map is painted by the owner's per-pixel loop into a
//     DataTexture (rows flipped so it lands as the page's CanvasTexture does);
//   - the page's HUD, flight profile canvas, toast, topology warning text and the
//     FlightController demo (section 5) are studio UI and are left out; the wind
//     ribbons and beacon lantern move from their own onBeforeRender (map modules get
//     no frame loop). The clearance ring and approach chevron stay visible and the
//     collider wireframe hidden, as on the page by default.

const clampN = (value, min, max) => Math.max(min, Math.min(max, value));
const lerpN = (x, y, t) => (1 - t) * x + t * y; // THREE.MathUtils.lerp
const DEG2RAD = Math.PI / 180;
const degToRad = (d) => d * DEG2RAD; // THREE.MathUtils.degToRad

// =========================================================================
// 1. CONSTANTS, PRESETS, MULBERRY32 PRNG & PROCEDURAL 256² MICRO-BUMP
// =========================================================================
export const A39_PRESETS = Object.freeze({
  aerie:   Object.freeze({ label: 'Aerie Shelf',        width: 22, depth: 18, elevation: 16, lip: 0.90, slope: 72, clearance: 9.0,  sockets: 4 }),
  skydock: Object.freeze({ label: 'Broad Sky-Dock',     width: 34, depth: 26, elevation: 22, lip: 1.20, slope: 68, clearance: 14.0, sockets: 6 }),
  narrow:  Object.freeze({ label: 'Narrow Cliff Ledge', width: 14, depth: 12, elevation: 28, lip: 0.65, slope: 78, clearance: 6.5,  sockets: 2 }),
  citadel: Object.freeze({ label: 'Steep Citadel Mesa', width: 28, depth: 24, elevation: 42, lip: 1.45, slope: 82, clearance: 11.0, sockets: 8 }),
});

export const A39_PAINT_RES = 32;
const PAINT_RES = A39_PAINT_RES;
const PAINT_HEX = [null, '#cfc1a5', '#51734a', '#b59c74']; // 1 stone, 2 sparse grass, 3 approach wear

function mulberry32(a) {
  return function () {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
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
function smoothstep01(t) {
  const c = clampN(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/** The page's 256 x 256 geological strata + slab fracture micro-bump pixels, RGBA, page row order. */
export function a39MicroBumpPixels() {
  const data = new Uint8ClampedArray(256 * 256 * 4);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = x / 256, v = y / 256;
      const strata = Math.sin((v * 14 + valueNoise(u * 5, v * 5, 3901) * 0.9) * Math.PI * 2) * 0.30 + 0.5;
      const crack = valueNoise(u * 16, v * 9, 3917) < 0.14 ? -0.22 : 0;
      const grit = hash2D(x, y, 3931) * 0.20;
      const val = Math.round(clampN(strata * 0.72 + grit + crack, 0, 1) * 255);
      const idx = (y * 256 + x) * 4;
      data[idx] = val; data[idx + 1] = val; data[idx + 2] = val; data[idx + 3] = 255;
    }
  }
  return data;
}

let bumpPixelsCache = null;
function createSlabBumpTexture(THREE) {
  bumpPixelsCache ??= a39MicroBumpPixels();
  const flipped = new Uint8Array(256 * 256 * 4);
  for (let y = 0; y < 256; y++) flipped.set(bumpPixelsCache.subarray(y * 1024, y * 1024 + 1024), (255 - y) * 1024);
  const tex = new THREE.DataTexture(flipped, 256, 256, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function defaultParams() {
  return {
    preset: 'aerie',
    width: 22,         // 10..40 m
    depth: 18,         // 10..40 m
    elevation: 16,     // 6..60 m
    lip: 0.90,         // 0.2..2.5 m
    slope: 72,         // 45..88 deg
    clearance: 9.0,    // 4..16 m clear pad diameter
    sockets: 4,        // 0..8 ledge sockets
    variation: 0.35,   // 0..1
    posX: 0, posZ: 0, absY: 0, rotY: 0,
    seed: 39042,
  };
}
export const A39_DEFAULT_PARAMS = Object.freeze(defaultParams());
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Parameters as the page's controls give them:
 *   { preset, params: { width, depth, elevation, lip, slope, clearance, sockets, variation, seed },
 *     material: { deck, slate, grass (hex), grassAmt, inkWash (0..1) },
 *     layers: { geom, pigment, scatter, effects }, connectedRidge (the north ridge buttress),
 *     paintBuffer (32 x 32 brush ids) }
 * A preset is applied as the page's preset buttons do (its values over the current ones);
 * the page's update() then clamps every value and its validateTopology() clamps the
 * clearance to the deck and the lip to the slope.
 */
export function resolveA39State(input = {}) {
  const params = defaultParams();
  if (A39_PRESETS[input.preset]) {
    const { label, ...values } = A39_PRESETS[input.preset];
    Object.assign(params, { preset: input.preset }, values);
  }
  for (const key of ['width', 'depth', 'elevation', 'lip', 'slope', 'clearance', 'sockets', 'variation']) {
    const n = Number(input.params?.[key]);
    if (Number.isFinite(n)) params[key] = n;
  }
  const seed = Number(input.params?.seed ?? input.seed);
  if (Number.isFinite(seed)) params.seed = Math.trunc(seed);
  // The page's update() clamps ...
  params.width = clampN(params.width, 10, 40);
  params.depth = clampN(params.depth, 10, 40);
  params.elevation = clampN(params.elevation, 6, 60);
  params.lip = clampN(params.lip, 0.2, 2.5);
  params.slope = clampN(params.slope, 45, 88);
  params.clearance = clampN(params.clearance, 4, 16);
  params.sockets = clampN(Math.round(params.sockets), 0, 8);
  params.variation = clampN(params.variation, 0, 1);
  // ... and its validateTopology().
  const warnings = [];
  const maxSafeClr = Math.min(16, Math.min(params.width, params.depth) - 2.4);
  if (params.clearance > maxSafeClr) {
    warnings.push(`Clearance Ø (${params.clearance.toFixed(1)}m) clamped to ${maxSafeClr.toFixed(1)}m to fit shelf deck.`);
    params.clearance = Math.max(4, +maxSafeClr.toFixed(1));
  }
  const maxSafeLip = params.slope > 82 ? 1.4 : 2.5;
  if (params.lip > maxSafeLip) {
    warnings.push(`Lip (${params.lip.toFixed(2)}m) clamped to ${maxSafeLip}m at ${params.slope}° slope to prevent cliff self-intersection.`);
    params.lip = maxSafeLip;
  }
  const mat = input.material || {};
  const unit = (value, fallback) => (Number.isFinite(Number(value)) ? clampN(Number(value), 0, 1) : fallback);
  const material = {
    deck: HEX.test(String(mat.deck || '')) ? mat.deck : '#cfc1a5',
    slate: HEX.test(String(mat.slate || '')) ? mat.slate : '#545c69',
    grass: HEX.test(String(mat.grass || '')) ? mat.grass : '#51734a',
    grassAmt: unit(mat.grassAmt, 0.52),
    inkWash: unit(mat.inkWash, 0.34),
  };
  const layers = { geom: true, pigment: true, scatter: true, effects: true };
  for (const key of Object.keys(layers)) if (typeof input.layers?.[key] === 'boolean') layers[key] = input.layers[key];
  const paintBuffer = new Uint8Array(PAINT_RES * PAINT_RES);
  if (Array.isArray(input.paintBuffer) && input.paintBuffer.length === paintBuffer.length) {
    paintBuffer.set(input.paintBuffer.map((v) => clampN(Math.round(Number(v) || 0), 0, 3)));
  }
  return { params, material, layers, connectedRidge: input.connectedRidge !== false, paintBuffer, warnings };
}

function disposeMeshGroup(group, sharedMats = []) {
  while (group.children.length) {
    const obj = group.children[0];
    group.remove(obj);
    obj.traverse((ch) => {
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) {
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
        mats.forEach((m) => { if (!sharedMats.includes(m)) m.dispose(); });
      }
    });
  }
}

// =========================================================================
// 4. MODULE A39: HIGH PLATEAU & LANDING SHELF (the page's class)
// =========================================================================
export class HighPlateauA39 {
  constructor(THREE, resolved, { lod = 0, id = 'A39_HIGH_PLATEAU_01' } = {}) {
    this.THREE = THREE;
    this.id = id;
    // Per-instance page state.
    this.state = {
      connectedRidge: resolved.connectedRidge,
      activeLod: lod,
      colliderRebuilds: 0,
      layers: { ...resolved.layers },
      overlays: { wire: false, collider: false, clearance: true },
      material: {
        deck: new THREE.Color(resolved.material.deck),
        slate: new THREE.Color(resolved.material.slate),
        grass: new THREE.Color(resolved.material.grass),
        grassAmt: resolved.material.grassAmt,
        inkWash: resolved.material.inkWash,
      },
    };
    this.paintColors = PAINT_HEX.map((hex) => (hex ? new THREE.Color(hex) : null));
    this.slabBumpTex = createSlabBumpTexture(THREE);
    // The page's shared scatter pieces (module-level there).
    this.tuftGeo = new THREE.ConeGeometry(0.16, 0.42, 4).translate(0, 0.21, 0);
    this.tuftMat = new THREE.MeshStandardMaterial({ color: '#53754b', flatShading: true, roughness: 0.88 });
    this.stoneGeo = new THREE.DodecahedronGeometry(0.32, 0);
    this.stoneMat = new THREE.MeshStandardMaterial({ color: '#7c7e82', flatShading: true, roughness: 0.92 });
    this.scrubGeo = new THREE.IcosahedronGeometry(0.35, 0);
    this.scrubMat = new THREE.MeshStandardMaterial({ color: '#466341', flatShading: true, roughness: 0.90 });

    this.root = new THREE.Group();
    this.geomGroup = new THREE.Group();
    this.scatterGroup = new THREE.Group();
    this.propsGroup = new THREE.Group();
    this.effectsGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.root.add(this.geomGroup, this.scatterGroup, this.propsGroup, this.effectsGroup, this.overlayGroup);

    this.plateauMat = new THREE.MeshStandardMaterial({
      vertexColors: true, flatShading: true,
      roughness: 0.86, metalness: 0.04,
      bumpMap: this.slabBumpTex, bumpScale: 0.22,
    });

    this.params = { ...resolved.params };
    this.paintBuffer = new Uint8Array(resolved.paintBuffer);
    this.shelfMesh = null;
    this.ridgeButtressMesh = null;
    this.socketProps = [];
    this.socketPositions = [];
    this.obstacleSpheres = []; // { x, y, z, r, label } in local space
    this.stoneMatrices = [];
    this.windRibbons = [];
    this.downdraftRing = null;
    this.colliderData = null;

    // Protected Source-Locked Story Anchor: ANC-PLATEAU-BEACON on outer rim flank
    this.anchor = {
      id: 'ANC-PLATEAU-BEACON',
      locked: true,
      localPos: new THREE.Vector3(),
      group: new THREE.Group(),
      glow: null, ring: null,
    };
    const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.2, 6), new THREE.MeshStandardMaterial({ color: '#8f8474', flatShading: true, roughness: 0.9 }));
    bBase.position.y = 0.6; bBase.castShadow = true;
    const bLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), new THREE.MeshStandardMaterial({ color: '#f5b963', emissive: '#f5b963', emissiveIntensity: 0.78, flatShading: true }));
    bLantern.position.y = 1.65;
    this.anchor.glow = bLantern;
    this.anchor.base = bBase;
    this.anchor.ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#34d399' }));
    this.anchor.ring.position.y = 0.08;
    this.anchor.group.add(bBase, bLantern, this.anchor.ring);
    this.propsGroup.add(this.anchor.group);
  }

  create() {
    this.rebuildGeometry(true);
    return this;
  }

  // Exact deterministic boundary height along North (+Z) seam for <1mm Connected Ridge stitching!
  evalNorthSeamHeight(lx) {
    const p = this.params;
    const hw = p.width * 0.5;
    const t = clampN(Math.abs(lx) / hw, 0, 1);
    const flatDeck = 1.0 - smoothstep01((t - 0.85) / 0.15);
    const rimVar = (valueNoise(lx * 0.22 + 3.1, 1.0, p.seed) - 0.5) * 0.45 * p.variation * (1 - flatDeck);
    return p.elevation * flatDeck + rimVar;
  }

  // Continuous local heightfield sampler (flat deck inside shelf, sloped cliff escarpment outside)
  sampleLocalHeight(lx, lz) {
    const p = this.params;
    const hw = p.width * 0.5, hd = p.depth * 0.5;
    const dx = Math.max(0, Math.abs(lx) - hw);
    const dz = Math.max(0, Math.abs(lz) - hd);
    const outDist = Math.hypot(dx, dz);
    if (outDist <= 0.001) return p.elevation; // Flat walkable/landable deck!
    const tanS = Math.tan(degToRad(p.slope));
    return Math.max(0, p.elevation - outDist * tanS);
  }

  // Check if local (lx, lz) lies inside the protected Clear Landing Pad or South (-Z) Flight Approach Corridor
  isInClearOrApproach(lx, lz, extraPad = 0) {
    const clrR = this.params.clearance * 0.5 + extraPad;
    if (Math.hypot(lx, lz) <= clrR) return true; // Independent Clear Pad
    // South (-Z) Approach Corridor: width = clearance * 0.85, extending from Z = 0 to -Depth/2
    if (lz <= 0 && Math.abs(lx) <= clrR * 0.88) return true;
    return false;
  }

  // Persistent 32x32 Material Paint Brush (0 Collider Rebuilds!)
  getPaintAtLocal(lx, lz) {
    const hw = this.params.width * 0.5, hd = this.params.depth * 0.5;
    const gx = clampN(Math.round(((lx + hw) / this.params.width) * (PAINT_RES - 1)), 0, PAINT_RES - 1);
    const gz = clampN(Math.round(((lz + hd) / this.params.depth) * (PAINT_RES - 1)), 0, PAINT_RES - 1);
    return this.paintBuffer[gz * PAINT_RES + gx];
  }

  paintAtLocalXZ(lx, lz, brushId, radiusM) {
    const hw = this.params.width * 0.5, hd = this.params.depth * 0.5;
    let changed = false;
    for (let gz = 0; gz < PAINT_RES; gz++) {
      const vz = lerpN(-hd, hd, gz / (PAINT_RES - 1));
      for (let gx = 0; gx < PAINT_RES; gx++) {
        const vx = lerpN(-hw, hw, gx / (PAINT_RES - 1));
        if (Math.hypot(vx - lx, vz - lz) <= radiusM) {
          const idx = gz * PAINT_RES + gx;
          if (this.paintBuffer[idx] !== brushId) {
            this.paintBuffer[idx] = brushId;
            changed = true;
          }
        }
      }
    }
    if (changed) this.updateMaterialOnly();
    return changed;
  }

  computeVertexColor(lx, ly, lz, ny) {
    const THREE = this.THREE;
    if (!this.state.layers.pigment) return [0.66, 0.68, 0.72]; // Neutral clay inspection
    const m = this.state.material;
    const p = this.params;
    const tmp = new THREE.Color();
    const isDeck = ny > 0.78 && Math.abs(ly - p.elevation) < 0.45;

    if (isDeck) {
      const paintId = this.getPaintAtLocal(lx, lz);
      if (paintId > 0 && this.paintColors[paintId]) {
        tmp.copy(this.paintColors[paintId]);
      } else {
        tmp.copy(m.deck);
        const r = Math.hypot(lx, lz);
        const clrR = p.clearance * 0.5;
        // Readable worn stone approach path & clear landing pad center
        if (r < clrR || (lz < 0 && Math.abs(lx) < clrR * 0.7)) {
          tmp.lerp(new THREE.Color('#dfd4be'), 0.45);
        } else {
          // Sparse alpine grass pockets outside clear pad
          const gn = valueNoise(lx * 0.35 + 3.1, lz * 0.35 + 7.4, p.seed + 11);
          const gMask = smoothstep01((gn - (1 - m.grassAmt) * 0.65) / 0.35);
          tmp.lerp(m.grass, gMask * 0.78);
        }
      }
    } else {
      // Layered geological slate cliff escarpment
      tmp.copy(m.slate);
      const strata = Math.sin(ly * 1.45 + valueNoise(lx * 0.15, lz * 0.15, p.seed) * 2.2) * 0.5 + 0.5;
      tmp.lerp(m.deck, strata * 0.32);
    }

    // Sumi-e ink wash contrast (never pure black!)
    const ink = new THREE.Color('#222832');
    tmp.lerp(ink, clampN((1 - ny) * m.inkWash * 0.75, 0, 0.48));
    return [tmp.r, tmp.g, tmp.b];
  }

  // CRITICAL: Strictly Material-Only Update — 0 Collider Rebuilds!
  updateMaterialOnly() {
    const THREE = this.THREE;
    this.plateauMat.bumpMap = this.state.layers.pigment ? this.slabBumpTex : null;
    this.plateauMat.wireframe = this.state.overlays.wire;
    this.plateauMat.needsUpdate = true;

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
    recolor(this.shelfMesh);
    recolor(this.ridgeButtressMesh);
  }

  // Build watertight geological shelf (flat top deck + sculpted overhanging lip + stratified sloped cliff)
  buildShelfGeometry() {
    const THREE = this.THREE;
    const p = this.params;
    const hw = p.width * 0.5, hd = p.depth * 0.5;
    const segX = this.state.activeLod === 2 ? 12 : (this.state.activeLod === 1 ? 22 : 36);
    const segZ = this.state.activeLod === 2 ? 10 : (this.state.activeLod === 1 ? 18 : 30);
    const cliffRings = this.state.activeLod === 2 ? 3 : (this.state.activeLod === 1 ? 5 : 8);

    const pos = [], uvs = [], idx = [];
    const addV = (x, y, z, u, v) => { pos.push(x, y, z); uvs.push(u, v); return pos.length / 3 - 1; };

    // 1. Flat Top Deck Grid (exact Elevation Y)
    const topIds = [];
    for (let iz = 0; iz <= segZ; iz++) {
      const lz = lerpN(-hd, hd, iz / segZ);
      const row = [];
      for (let ix = 0; ix <= segX; ix++) {
        const lx = lerpN(-hw, hw, ix / segX);
        row.push(addV(lx, p.elevation, lz, ix / segX, iz / segZ));
      }
      topIds.push(row);
    }
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = topIds[iz][ix], b = topIds[iz][ix + 1], c = topIds[iz + 1][ix], d = topIds[iz + 1][ix + 1];
        idx.push(a, c, b, b, c, d);
      }
    }

    // 2. Perimeter Ring Loop (CCW around top deck) -> Extrude downward with Lip Overhang & Sloped Cliff Skirt
    const rimPts = [];
    for (let ix = 0; ix < segX; ix++) rimPts.push([lerpN(-hw, hw, ix / segX), -hd, 0, -1]);
    for (let iz = 0; iz < segZ; iz++) rimPts.push([hw, lerpN(-hd, hd, iz / segZ), 1, 0]);
    for (let ix = segX; ix > 0; ix--) rimPts.push([lerpN(-hw, hw, ix / segX), hd, 0, 1]);
    for (let iz = segZ; iz > 0; iz--) rimPts.push([-hw, lerpN(-hd, hd, iz / segZ), -1, 0]);

    const N = rimPts.length;
    const slopeRun = p.elevation / Math.tan(degToRad(p.slope));
    const ringIds = [];

    for (let r = 0; r <= cliffRings; r++) {
      const t = r / cliffRings; // 0 = top rim, 1 = valley base Y=0
      const ring = [];
      for (let i = 0; i < N; i++) {
        const [rx, rz, nx, nz] = rimPts[i];
        const isNorthSeam = (nz > 0.5 && this.state.connectedRidge);
        const y = lerpN(p.elevation, 0, t);

        // Lip overhang bevel right below deck (t ~ 0.12), then outward cliff slope flare
        let outExpand = 0;
        if (r === 0) outExpand = 0;
        else if (r === 1) outExpand = isNorthSeam ? 0 : p.lip * 0.45; // Sculpted cap lip
        else {
          const strataJog = Math.sin(t * Math.PI * 5 + p.seed * 0.1) * 0.35 * p.variation;
          const rockNoise = (valueNoise(rx * 0.18 + t * 3.1, rz * 0.18 + 5.7, p.seed) - 0.5) * 1.4 * p.variation;
          outExpand = isNorthSeam ? 0 : (t * slopeRun - p.lip * (1 - t) * 0.35 + strataJog + rockNoise);
        }
        ring.push(addV(rx + nx * outExpand, y, rz + nz * outExpand, i / N * 4, t * 2));
      }
      ringIds.push(ring);
    }

    for (let r = 0; r < cliffRings; r++) {
      for (let i = 0; i < N; i++) {
        const next = (i + 1) % N;
        const a = ringIds[r][i], b = ringIds[r][next], c = ringIds[r + 1][i], d = ringIds[r + 1][next];
        idx.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return { geo, segX };
  }

  // Connected North (+Z) Mountain-Ridge Buttress sharing exact North seam vertices (<1mm seam!)
  buildConnectedRidgeButtress(segX) {
    const THREE = this.THREE;
    const p = this.params;
    const hw = p.width * 0.5, hd = p.depth * 0.5;
    const extZ = 24;
    const segZ = 10;
    const pos = [], uvs = [], idx = [];

    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const lz = hd + tz * extZ;
      for (let ix = 0; ix <= segX; ix++) {
        const tx = ix / segX;
        const lx = lerpN(-hw, hw, tx);
        // Exact elevation along tz=0 seam, rising gently into rear mountain ridge
        const ridgeRise = tz * (6 + p.elevation * 0.25) * (1 - Math.pow(tx * 2 - 1, 2) * 0.55);
        const ridgeNoise = (valueNoise(lx * 0.12 + 2.1, lz * 0.12 + 4.3, p.seed) - 0.5) * 3.5 * tz * p.variation;
        const ly = p.elevation + ridgeRise + ridgeNoise;
        pos.push(lx, ly, lz);
        uvs.push(tx, tz);
      }
    }
    const row = segX + 1;
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * row + ix, b = a + 1, c = a + row, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.plateauMat);
    mesh.receiveShadow = true; mesh.castShadow = true;
    return mesh;
  }

  rebuildGeometry(rebuildCollider = true) {
    const THREE = this.THREE;
    const sharedMats = [this.plateauMat, this.tuftMat, this.stoneMat, this.scrubMat];
    disposeMeshGroup(this.geomGroup, sharedMats);
    disposeMeshGroup(this.scatterGroup, sharedMats);
    disposeMeshGroup(this.effectsGroup, sharedMats);
    disposeMeshGroup(this.overlayGroup, sharedMats);
    // Dispose old socket props (keep protected anchor group!)
    this.socketProps.forEach((sp) => {
      this.propsGroup.remove(sp);
      sp.traverse((ch) => { if (ch.geometry) ch.geometry.dispose(); if (ch.material) ch.material.dispose(); });
    });
    this.socketProps = [];
    this.socketPositions = [];
    this.obstacleSpheres = [];
    this.stoneMatrices = [];
    this.windRibbons = [];

    const p = this.params;
    const hw = p.width * 0.5, hd = p.depth * 0.5;

    // 1. Main Plateau Shelf Mesh
    const { geo, segX } = this.buildShelfGeometry();
    this.shelfMesh = new THREE.Mesh(geo, this.plateauMat);
    this.shelfMesh.castShadow = true;
    this.shelfMesh.receiveShadow = true;
    this.geomGroup.add(this.shelfMesh);

    // 2. Connected North Ridge Buttress
    if (this.state.connectedRidge) {
      this.ridgeButtressMesh = this.buildConnectedRidgeButtress(segX);
      this.geomGroup.add(this.ridgeButtressMesh);
    } else {
      this.ridgeButtressMesh = null;
    }
    this.geomGroup.visible = this.state.layers.geom;

    // 3. Re-Seat Protected Story Anchor (ANC-PLATEAU-BEACON) on outer West-South rim flank (strictly outside clear pad!)
    const ancX = -hw + 1.4;
    const ancZ = -hd + 1.6;
    this.anchor.localPos.set(ancX, p.elevation, ancZ);
    this.anchor.group.position.copy(this.anchor.localPos);
    this.obstacleSpheres.push({ x: ancX, y: p.elevation + 1.0, z: ancZ, r: 0.9, label: 'ANC-PLATEAU-BEACON' });

    // 4. Modular Ledge Sockets (0..8) placed evenly along outer East/West/North rim (outside Clear Pad & South Approach!)
    for (let i = 0; i < p.sockets; i++) {
      const t = (i + 0.5) / Math.max(1, p.sockets);
      // Distribute along East (+X), North (+Z), and West (-X) outer rims
      let sx, sz;
      if (i % 3 === 0) { sx = hw - 1.1; sz = lerpN(-hd * 0.65, hd * 0.72, t); }
      else if (i % 3 === 1) { sx = -hw + 1.1; sz = lerpN(-hd * 0.45, hd * 0.75, t); }
      else { sx = lerpN(-hw * 0.68, hw * 0.68, t); sz = hd - 1.1; }
      if (this.isInClearOrApproach(sx, sz, 0.8)) continue;
      this.socketPositions.push({ x: sx, y: p.elevation, z: sz, index: i + 1 });

      const sg = new THREE.Group();
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 0.9), new THREE.MeshStandardMaterial({ color: '#7a7772', flatShading: true, roughness: 0.9 }));
      bracket.position.y = 0.32; bracket.castShadow = true;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.1, 5), new THREE.MeshStandardMaterial({ color: '#9c8c74', flatShading: true, roughness: 0.88 }));
      post.position.y = 0.95;
      sg.add(bracket, post);
      sg.position.set(sx, p.elevation, sz);
      this.propsGroup.add(sg);
      this.socketProps.push(sg);
      this.obstacleSpheres.push({ x: sx, y: p.elevation + 0.7, z: sz, r: 0.8, label: `SOCKET_${i + 1}` });
    }

    // 5. Instanced Scatter (strictly culled outside Clearance radius & South approach corridor!)
    this.buildScatter(hw, hd);

    // 6. Effects Layer (Wind Ribbons, Landing Downdraft Dust Ring, Approach Threshold Chevron)
    this.buildEffects(hw, hd);

    // 7. Diagnostic Overlays (Collider Wireframe + Clearance Pad Ring)
    this.buildOverlays();

    // 8. Apply Sumi-e Pigment & Painted Overrides
    this.updateMaterialOnly();

    // 9. Explicit Analytical + Heightfield Collider
    if (rebuildCollider) {
      this.state.colliderRebuilds++;
      this.colliderData = {
        type: 'high_plateau_deck_and_escarpment_collider',
        deckY: p.elevation,
        width: p.width,
        depth: p.depth,
        clearPad: { cx: 0, cz: 0, radius: p.clearance * 0.5 },
        obstacles: this.obstacleSpheres.slice(),
        sampleHeight: (lx, lz) => this.sampleLocalHeight(lx, lz),
      };
    }
  }

  buildScatter(hw, hd) {
    const THREE = this.THREE;
    const p = this.params;
    const rng = mulberry32(p.seed);
    const mult = this.state.activeLod === 2 ? 0.3 : (this.state.activeLod === 1 ? 0.6 : 1.0);
    const dummy = new THREE.Object3D();

    const tuftMax = Math.round(48 * mult);
    const stoneMax = Math.round(24 * mult);
    const scrubMax = Math.round(16 * mult);

    const tufts = new THREE.InstancedMesh(this.tuftGeo, this.tuftMat, tuftMax);
    const stones = new THREE.InstancedMesh(this.stoneGeo, this.stoneMat, stoneMax);
    const scrubs = new THREE.InstancedMesh(this.scrubGeo, this.scrubMat, scrubMax);

    let tC = 0, sC = 0, scC = 0;
    const tryPlace = (extraPad) => {
      for (let k = 0; k < 18; k++) {
        const lx = (rng() * 2 - 1) * (hw - 0.9);
        const lz = (rng() * 2 - 1) * (hd - 0.9);
        if (!this.isInClearOrApproach(lx, lz, extraPad)) return { lx, lz };
      }
      return null;
    };

    for (let i = 0; i < tuftMax; i++) {
      const pt = tryPlace(0.4); if (!pt) continue;
      const sc = 0.7 + rng() * 0.9;
      dummy.position.set(pt.lx, p.elevation, pt.lz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(sc); dummy.updateMatrix();
      tufts.setMatrixAt(tC++, dummy.matrix);
    }
    tufts.count = tC; tufts.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < stoneMax; i++) {
      const pt = tryPlace(0.8); if (!pt) continue;
      const sc = 0.75 + rng() * 1.1;
      dummy.position.set(pt.lx, p.elevation + 0.14 * sc, pt.lz);
      dummy.rotation.set(rng(), rng() * 6, 0);
      dummy.scale.set(sc * 1.2, sc * 0.6, sc); dummy.updateMatrix();
      stones.setMatrixAt(sC++, dummy.matrix);
      this.stoneMatrices.push(dummy.matrix.clone());
      this.obstacleSpheres.push({ x: pt.lx, y: p.elevation + 0.3 * sc, z: pt.lz, r: 0.42 * sc, label: 'SCATTER_STONE' });
    }
    stones.count = sC; stones.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < scrubMax; i++) {
      const pt = tryPlace(0.6); if (!pt) continue;
      const sc = 0.7 + rng() * 0.8;
      dummy.position.set(pt.lx, p.elevation + 0.18 * sc, pt.lz);
      dummy.rotation.set(0, rng() * 6, 0);
      dummy.scale.set(sc * 1.1, sc * 0.7, sc); dummy.updateMatrix();
      scrubs.setMatrixAt(scC++, dummy.matrix);
    }
    scrubs.count = scC; scrubs.instanceMatrix.needsUpdate = true;

    this.scatterGroup.add(tufts, stones, scrubs);
    this.scatterGroup.visible = this.state.layers.scatter;
  }

  buildEffects() {
    const THREE = this.THREE;
    const p = this.params;
    // High-altitude wind ribbons drifting across plateau
    const ribMat = new THREE.MeshBasicMaterial({ color: '#eef6fc', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 0.32), ribMat);
      m.position.set((i - 1.5) * 6, p.elevation + 2.2 + i * 1.4, (i - 1.5) * 4);
      m.rotation.x = -Math.PI * 0.42;
      this.effectsGroup.add(m);
      this.windRibbons.push({ mesh: m, spd: 3.5 + i * 0.9, baseZ: m.position.z });
    }

    // Landing downdraft dust ring (expands when flyer touches down)
    this.downdraftRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.4, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#e6d8be', transparent: true, opacity: 0, depthWrite: false }),
    );
    this.downdraftRing.position.set(0, p.elevation + 0.05, 0);
    this.effectsGroup.add(this.downdraftRing);
    this.effectsGroup.visible = this.state.layers.effects;
  }

  buildOverlays() {
    const THREE = this.THREE;
    const p = this.params;
    const clrR = p.clearance * 0.5;

    // 1. Toggleable Clear Landing Zone Ring + Readable South Approach Chevron
    const clrGroup = new THREE.Group();
    clrGroup.userData = { kind: 'clearance' };
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(clrR - 0.14, clrR, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
    );
    ring.position.y = p.elevation + 0.04;
    // Approach chevron pointing North (+Z) from South lip
    const chevPts = [
      new THREE.Vector3(-clrR * 0.45, p.elevation + 0.05, -p.depth * 0.45),
      new THREE.Vector3(0, p.elevation + 0.05, -p.depth * 0.34),
      new THREE.Vector3(clrR * 0.45, p.elevation + 0.05, -p.depth * 0.45),
    ];
    const chev = new THREE.Line(new THREE.BufferGeometry().setFromPoints(chevPts), new THREE.LineBasicMaterial({ color: '#f5b963' }));
    clrGroup.add(ring, chev);
    clrGroup.visible = this.state.overlays.clearance;
    this.overlayGroup.add(clrGroup);

    // 2. Collider Wireframe Overlay
    const colWire = new THREE.Mesh(
      this.shelfMesh.geometry.clone(),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.38 }),
    );
    colWire.position.y = 0.06;
    colWire.userData = { kind: 'collider' };
    colWire.visible = this.state.overlays.collider;
    this.overlayGroup.add(colWire);
  }

  /** The page's animate() step for this module: wind ribbons, downdraft ring, beacon lantern. */
  animate(dt, nowMs) {
    if (this.state.layers.effects) {
      for (const r of this.windRibbons) {
        r.mesh.position.x += dt * r.spd;
        if (r.mesh.position.x > this.params.width * 0.75) r.mesh.position.x = -this.params.width * 0.75;
      }
      if (this.downdraftRing && this.downdraftRing.material.opacity > 0.01) {
        this.downdraftRing.material.opacity = Math.max(0, this.downdraftRing.material.opacity - dt * 0.85);
        this.downdraftRing.scale.addScalar(dt * 1.4);
      } else if (this.downdraftRing) {
        this.downdraftRing.scale.setScalar(1.0);
      }
    }
    if (this.anchor.glow) {
      this.anchor.glow.rotation.y = nowMs * 0.0018;
    }
  }

  measureNorthSeamGap() {
    if (!this.state.connectedRidge || !this.ridgeButtressMesh) return 0;
    const hd = this.params.depth * 0.5;
    const pos = this.ridgeButtressMesh.geometry.attributes.position;
    let maxGap = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getZ(i) - hd) < 0.02) {
        maxGap = Math.max(maxGap, Math.abs(pos.getY(i) - this.params.elevation));
      }
    }
    return maxGap;
  }

  /** The page's self-test T2: props, sockets and scatter stones inside the clear pad (0 = PASS). */
  countClearPadIntrusions() {
    const clrR = this.params.clearance * 0.5;
    let intrusions = 0;
    for (const ob of this.obstacleSpheres) {
      if (Math.hypot(ob.x, ob.z) - ob.r < clrR) intrusions++;
    }
    return intrusions;
  }

  getShelfTriCount() {
    return this.shelfMesh ? (this.shelfMesh.geometry.index.count / 3) : 0;
  }

  serialize() {
    return {
      id: this.id,
      connectedRidge: this.state.connectedRidge,
      params: { ...this.params },
      material: {
        deck: '#' + this.state.material.deck.getHexString(),
        slate: '#' + this.state.material.slate.getHexString(),
        grass: '#' + this.state.material.grass.getHexString(),
        grassAmt: this.state.material.grassAmt,
        inkWash: this.state.material.inkWash,
      },
      paintBuffer: Array.from(this.paintBuffer),
      anchorLocked: this.anchor.locked,
    };
  }

  getAnchors() { return [this.anchor]; }
  getCollider() { return this.colliderData; }

  dispose() {
    const sharedMats = [this.plateauMat, this.tuftMat, this.stoneMat, this.scrubMat];
    disposeMeshGroup(this.geomGroup, sharedMats);
    disposeMeshGroup(this.scatterGroup, sharedMats);
    disposeMeshGroup(this.effectsGroup, sharedMats);
    disposeMeshGroup(this.overlayGroup, sharedMats);
    disposeMeshGroup(this.propsGroup, []);
    for (const piece of [this.plateauMat, this.tuftMat, this.stoneMat, this.scrubMat, this.tuftGeo, this.stoneGeo, this.scrubGeo, this.slabBumpTex]) piece.dispose();
  }
}

// =========================================================================
// THE MAP BUILD
// =========================================================================
/**
 * Build A39 into the map's groups. render: the page's layers (shelf + north ridge buttress,
 * scatter, beacon and ledge sockets, wind ribbons; the clearance ring shown and the
 * collider wireframe hidden, as on the page); the shelf (deck and cliff skirt) and the
 * buttress are the walkable ground (`walkable-surface`, the page's heightfield collider);
 * collision: the page's obstacles in their real shapes (beacon base, socket brackets and
 * posts, scatter stones); sockets: the beacon (locked), the pad centre, the approach lip
 * and each ledge socket.
 */
export function buildA39HighPlateau(THREE, input, { render, collision, sockets }, options = {}) {
  const resolved = resolveA39State(input);
  const lod = [0, 1, 2].includes(Number(options.lod)) ? Number(options.lod) : 0;
  const baseY = Number(options.baseY) || 0;
  const mod = new HighPlateauA39(THREE, resolved, { lod });
  // The page's root carries posX / absY / posZ / rotY; the map places the module, so they stay 0.
  mod.create();
  mod.root.position.y = baseY;
  mod.root.name = mod.id;
  mod.geomGroup.name = 'Layer_Geometry';
  mod.scatterGroup.name = 'Layer_Scatter';
  mod.propsGroup.name = 'Layer_Props';
  mod.effectsGroup.name = 'Layer_Effects';
  mod.overlayGroup.name = 'Layer_Overlays';
  mod.effectsGroup.visible = mod.state.layers.effects && options.effects !== false;
  mod.shelfMesh.name = 'A39-plateau-shelf';
  mod.shelfMesh.userData.role = 'walkable-surface';
  if (mod.ridgeButtressMesh) {
    mod.ridgeButtressMesh.name = 'A39-north-ridge-buttress';
    mod.ridgeButtressMesh.userData.role = 'walkable-surface';
  }
  render.add(mod.root);
  mod.root.updateMatrixWorld(true);

  const rootMatrix = mod.root.matrixWorld;
  const local = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  if (collision) {
    const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
    const addCollider = (name, geometry, matrix) => {
      const mesh = new THREE.Mesh(geometry, hidden);
      mesh.name = name;
      mesh.userData = { role: 'collider' };
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(rootMatrix).multiply(matrix);
      collision.add(mesh);
    };
    const a = mod.anchor.localPos;
    addCollider('A39-beacon-collider', new THREE.CylinderGeometry(0.45, 0.65, 1.2, 6), local(a.x, a.y + 0.6, a.z));
    for (const s of mod.socketPositions) {
      addCollider(`A39-socket-${s.index}-bracket-collider`, new THREE.BoxGeometry(0.9, 0.65, 0.9), local(s.x, s.y + 0.32, s.z));
      addCollider(`A39-socket-${s.index}-post-collider`, new THREE.CylinderGeometry(0.12, 0.16, 1.1, 5), local(s.x, s.y + 0.95, s.z));
    }
    mod.stoneMatrices.forEach((m, i) => addCollider(`A39-stone-collider-${i}`, mod.stoneGeo, m));
  }

  if (sockets) {
    const add = (name, x, y, z, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.copy(new THREE.Vector3(x, y, z).applyMatrix4(rootMatrix));
      socket.userData = { moduleId: 'A39', ...metadata };
      sockets.add(socket);
    };
    const p = mod.params;
    add(mod.anchor.id, mod.anchor.localPos.x, mod.anchor.localPos.y, mod.anchor.localPos.z, { role: 'anchor', locked: true });
    add('A39-landing-pad', 0, p.elevation, 0, { role: 'landing-pad', radius: p.clearance * 0.5 });
    add('A39-approach-lip', 0, p.elevation, -p.depth * 0.5, { role: 'flight-approach', heading: 'north' });
    for (const s of mod.socketPositions) add(`A39-ledge-socket-${s.index}`, s.x, s.y, s.z, { role: 'ledge-socket', index: s.index });
  }

  // The page's animate() step, from one always-drawn wind ribbon (map modules get no frame loop).
  const driver = mod.windRibbons[0]?.mesh;
  if (driver) {
    driver.frustumCulled = false;
    let last = null;
    driver.onBeforeRender = () => {
      const now = globalThis.performance?.now?.() ?? Date.now();
      if (last === null) last = now;
      const dt = Math.min(0.05, (now - last) / 1000);
      if (dt <= 0) return;
      last = now;
      mod.animate(dt, now);
    };
  }

  return {
    module: mod,
    state: resolved,
    checks: {
      northSeamGap: mod.measureNorthSeamGap(),
      clearPadIntrusions: mod.countClearPadIntrusions(),
      obstacles: mod.obstacleSpheres.length,
      shelfTris: mod.getShelfTriCount(),
      warnings: resolved.warnings,
    },
  };
}
