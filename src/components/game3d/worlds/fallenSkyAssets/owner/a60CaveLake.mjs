// A60 Cave Lake & Dripping Water — the owner's module, ported from
// a60_cave_lake_and_dripping_water.html (sections 1, 2, 4, 5, 7, 8). The build
// code and the water shader are copied as written. Changes, all needed to run
// it in the game:
//   - state is per instance (the page had one global `state`);
//   - the water shader stays the owner's GLSL (classic WebGL draws it); a
//     node-material twin with the same maths is registered for WebGPU, the
//     game's pattern for GLSL materials (src/lib/webgpuMaterialTwins.js);
//   - the shader measured the basin depth from the world origin, where the
//     page's lake always sat; here it is measured from the lake's own centre
//     (uBasinCentre) and its scale. The wave field stays in world space as the
//     owner designed it (neighbouring tiles share it);
//   - drips: map modules get no frame loop, so the page's animate() step
//     (time, drips, splash rings, mist drift, motes) runs from the first water
//     tile's onBeforeRender, only while the lake is drawn. Splashes are put in
//     world space for the shader (the page's lake sat at the origin);
//   - the mist's canvas gradient is computed per pixel into a DataTexture with
//     the same stops;
//   - ground: the drawn basin shell is walkable ground (the bowl, the north
//     safe exit and the rim); water tiles are tagged `water-surface` for swimming.
//     Nothing blocks: the page has no solid colliders;
//   - inspection-only pieces are left out (navmesh ramp overlay, swim-volume
//     wireframe, tile seam lines, dirty-tile wireframe, demo swimmer); their
//     measurements become checks; the drip anchor and safe exit are sockets.
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, varying, modelWorldMatrix, positionGeometry, cameraProjectionMatrix, cameraViewMatrix, cameraPosition,
  vec2, vec3, vec4, float, fract, sin, cos, dot, floor, mix, abs, smoothstep, clamp as tClamp, exp, pow, length,
  normalize, max, min, distance, select, uniformArray,
} from 'three/tsl';
import { setNodeTwin } from '../../../../../lib/webgpuMaterialTwins.js';
import { uniformOf } from '../../../../../lib/webgpuNodeKit.js';

const degToRad = (degrees) => degrees * (Math.PI / 180);
const radToDeg = (radians) => radians * (180 / Math.PI);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// =========================================================================
// 1. DETERMINISTIC PRNG & SHARED WAVE FIELD (World-Space Continuity)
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

/**
 * Deterministic world-space wave height at (worldX, worldZ, time), shared by
 * adjacent 4 m water tiles and CPU probes so tile seams stay watertight.
 */
export function evaluateSharedWaveHeight(worldX, worldZ, time, amp, freq) {
  if (amp <= 0.00001) return 0.0;
  const w = freq * Math.PI * 2.0;
  const w1 = Math.sin(worldX * 1.15 + worldZ * 0.65 + time * w) * 0.45;
  const w2 = Math.cos(worldX * 0.72 - worldZ * 1.28 + time * w * 1.17) * 0.35;
  const rDist = Math.hypot(worldX - 0.8, worldZ + 0.6);
  const w3 = Math.sin(rDist * 2.6 - time * w * 1.6) * Math.exp(-rDist * 0.14) * 0.25;
  return amp * (w1 + w2 + w3);
}

// =========================================================================
// 2. STATE & SERIALIZATION CONTRACT
// =========================================================================
const DEFAULT_STATE = {
  assetId: 'A60-CAVE-LAKE-001',
  seed: 60421,
  anchorLocked: true,
  // Geometry / Topology parameters
  waterLevel: 0.00,
  depth: 2.40,
  bankGradient: 22,
  gridCount: 3, // N x N grid of 4m x 4m tiles
  // Material / FX parameters
  rippleAmp: 0.06,
  rippleFreq: 1.2,
  mist: 45,
  dripCadence: 2.5,
  deepTeal: '#0b4f5c',
  silverBlue: '#7aa8b8',
  inkContour: 0.75,
  motesEnabled: true,
  moteDensity: 60,
  layers: { water: true, basin: true, scatter: true, effects: true, collider: true },
};

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const A60_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULT_STATE)));

export const A60_PRESET_VARIANTS = deepFreeze({
  Default_Cave_Pool: JSON.parse(JSON.stringify(DEFAULT_STATE)),
  Deep_Submerged_Sanctuary: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    waterLevel: 0.45, depth: 4.80, bankGradient: 26, mist: 72, dripCadence: 4.5, deepTeal: '#073944', silverBlue: '#8ec5d6',
  },
  Shallow_Steep_Warning_Case: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    waterLevel: -0.35, depth: 0.65, bankGradient: 48, mist: 20,
  },
});

// Slider ranges of the page's inspector (its rng-* inputs).
const BOUNDS = {
  waterLevel: [-1.5, 1.5], depth: [0.2, 6], bankGradient: [5, 65], gridCount: [2, 5],
  rippleAmp: [0, 0.25], rippleFreq: [0, 3], mist: [0, 100], dripCadence: [0.2, 10], inkContour: [0, 1], moteDensity: [10, 100],
};
const NUMERIC = Object.keys(BOUNDS);
const HEX = /^#[0-9a-f]{6}$/i;

/** Full A60 state: default, then preset (`preset`), then explicit values, clamped. */
export function resolveA60State(input = {}) {
  const preset = A60_PRESET_VARIANTS[input.preset] || A60_PRESET_VARIANTS.Default_Cave_Pool;
  const state = JSON.parse(JSON.stringify(preset));
  state.preset = A60_PRESET_VARIANTS[input.preset] ? input.preset : 'Default_Cave_Pool';
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if (typeof input.anchorLocked === 'boolean') state.anchorLocked = input.anchorLocked;
  if (typeof input.motesEnabled === 'boolean') state.motesEnabled = input.motesEnabled;
  for (const key of NUMERIC) {
    if (input[key] === undefined) continue;
    const n = Number(input[key]);
    if (Number.isFinite(n)) state[key] = clamp(n, ...BOUNDS[key]);
  }
  state.gridCount = Math.round(state.gridCount);
  for (const key of ['deepTeal', 'silverBlue']) if (HEX.test(String(input[key] || ''))) state[key] = input[key];
  Object.assign(state.layers, input.layers || {});
  return state;
}

// =========================================================================
// 4. SUMI-E STYLIZED WATER SHADER (Shared World-Space Coords + Ink Rim)
// =========================================================================
const WATER_VERTEX = /* glsl */`
  uniform float uTime;
  uniform float uRippleAmp;
  uniform float uRippleFreq;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;

  // Analytical world-space wave identical to CPU evaluateSharedWaveHeight()
  float calcWave(vec2 wp, float t) {
    if (uRippleAmp <= 0.00001) return 0.0;
    float w = uRippleFreq * 6.2831853;
    float w1 = sin(wp.x * 1.15 + wp.y * 0.65 + t * w) * 0.45;
    float w2 = cos(wp.x * 0.72 - wp.y * 1.28 + t * w * 1.17) * 0.35;
    float rDist = length(wp - vec2(0.8, -0.6));
    float w3 = sin(rDist * 2.6 - t * w * 1.6) * exp(-rDist * 0.14) * 0.25;
    return uRippleAmp * (w1 + w2 + w3);
  }

  void main() {
    vUv = uv;
    vec4 worldPos4 = modelMatrix * vec4(position, 1.0);
    float h = calcWave(worldPos4.xz, uTime);
    worldPos4.y += h;

    // Finite difference normal in world space for seamless tile normals
    float eps = 0.08;
    float hx = calcWave(worldPos4.xz + vec2(eps, 0.0), uTime) - h;
    float hz = calcWave(worldPos4.xz + vec2(0.0, eps), uTime) - h;
    vNormal = normalize(vec3(-hx, eps, -hz));
    vWorldPos = worldPos4.xyz;

    gl_Position = projectionMatrix * viewMatrix * worldPos4;
  }
`;

const WATER_FRAGMENT = /* glsl */`
  uniform float uTime;
  uniform vec3 uDeepTeal;
  uniform vec3 uSilverBlue;
  uniform float uInkContour;
  uniform float uBasinHalfSpan;
  uniform vec2 uBasinCentre;
  uniform float uBankSlopeRad;
  uniform float uMaxDepth;
  uniform vec4 uSplashPos[4];

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;

  // Procedural micro-caustic & sumi-e brush ripple pattern (material channel detail)
  float causticPattern(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float minDist = 1.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 neighbor = vec2(float(x), float(y));
        vec2 pt = fract(sin(vec2(dot(i + neighbor, vec2(127.1, 311.7)), dot(i + neighbor, vec2(269.5, 183.3)))) * 43758.5453);
        pt = 0.5 + 0.5 * sin(t * 1.3 + 6.2831 * pt);
        vec2 diff = neighbor + pt - f;
        minDist = min(minDist, length(diff));
      }
    }
    return pow(clamp(minDist, 0.0, 1.0), 2.4);
  }

  void main() {
    // Estimate local water depth relative to sculpted basin bowl (from the lake's own centre)
    float radialNorm = length(vWorldPos.xz - uBasinCentre) / max(uBasinHalfSpan, 0.1);
    float localDepth = clamp((1.0 - smoothstep(0.15, 0.98, radialNorm)) * uMaxDepth, 0.0, uMaxDepth);

    float micro1 = sin(vWorldPos.x * 9.0 + vWorldPos.z * 7.0 + uTime * 3.2) * 0.035;
    float micro2 = cos(vWorldPos.x * 6.5 - vWorldPos.z * 11.0 - uTime * 2.7) * 0.035;
    vec3 N = normalize(vNormal + vec3(micro1, 0.0, micro2));

    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

    float c1 = causticPattern(vWorldPos.xz * 0.85, uTime);
    vec3 L = normalize(vec3(0.5, 0.85, 0.4));
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 36.0);
    float celSpec = smoothstep(0.25, 0.35, spec) * 0.65;

    float dripRing = 0.0;
    for (int i = 0; i < 4; i++) {
      float age = uTime - uSplashPos[i].z;
      if (age > 0.0 && age < 1.8) {
        float d = distance(vWorldPos.xz, uSplashPos[i].xy);
        float radius = age * 1.45;
        float ring = exp(-abs(d - radius) * 14.0) * (1.0 - age / 1.8);
        dripRing += ring;
      }
    }

    float depthFactor = clamp(localDepth / 2.2, 0.0, 1.0);
    vec3 baseCol = mix(uSilverBlue * 0.78, uDeepTeal, depthFactor);
    baseCol += uSilverBlue * (c1 * 0.22 + fresnel * 0.42 + celSpec + dripRing * 0.75);

    float shoreEdge = 1.0 - smoothstep(0.0, 0.28, localDepth);
    float inkBand = smoothstep(0.45, 0.85, shoreEdge) * uInkContour;
    vec3 finalCol = mix(baseCol, vec3(0.05, 0.09, 0.13), inkBand * 0.65);
    finalCol = mix(finalCol, uSilverBlue * 1.25, smoothstep(0.82, 0.98, shoreEdge) * 0.6);

    float alpha = mix(0.68, 0.94, depthFactor);
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

// The same shader as TSL nodes, for WebGPURenderer (src/lib/webgpuMaterialTwins.js draws it in the GLSL's place).
function createWaterTwin(classic) {
  const u = classic.uniforms;
  const time = uniformOf(u.uTime, 'float'), amp = uniformOf(u.uRippleAmp, 'float'), freq = uniformOf(u.uRippleFreq, 'float');
  const deepTeal = uniformOf(u.uDeepTeal, 'color'), silverBlue = uniformOf(u.uSilverBlue, 'color');
  const inkContour = uniformOf(u.uInkContour, 'float'), halfSpan = uniformOf(u.uBasinHalfSpan, 'float');
  const centre = uniformOf(u.uBasinCentre, 'vec2'), maxDepth = uniformOf(u.uMaxDepth, 'float');
  const splashes = uniformArray(u.uSplashPos.value, 'vec4');

  const calcWave = (wp, t) => {
    const w = freq.mul(6.2831853);
    const w1 = sin(wp.x.mul(1.15).add(wp.y.mul(0.65)).add(t.mul(w))).mul(0.45);
    const w2 = cos(wp.x.mul(0.72).sub(wp.y.mul(1.28)).add(t.mul(w).mul(1.17))).mul(0.35);
    const rDist = length(wp.sub(vec2(0.8, -0.6)));
    const w3 = sin(rDist.mul(2.6).sub(t.mul(w).mul(1.6))).mul(exp(rDist.mul(-0.14))).mul(0.25);
    return select(amp.lessThanEqual(0.00001), float(0), amp.mul(w1.add(w2).add(w3)));
  };
  const base = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz;
  const h = calcWave(base.xz, time);
  const world = vec3(base.x, base.y.add(h), base.z);
  const eps = 0.08;
  const hx = calcWave(world.xz.add(vec2(eps, 0)), time).sub(h);
  const hz = calcWave(world.xz.add(vec2(0, eps)), time).sub(h);
  const vWorld = varying(world, 'v_a60World');
  const vNormal = varying(normalize(vec3(hx.negate(), eps, hz.negate())), 'v_a60Normal');

  const caustic = (p, t) => {
    const i = floor(p), f = fract(p);
    let minDist = float(1);
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const neighbor = vec2(x, y);
      const cell = i.add(neighbor);
      let pt = fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))).mul(43758.5453));
      pt = sin(t.mul(1.3).add(pt.mul(6.2831))).mul(0.5).add(0.5);
      minDist = min(minDist, length(neighbor.add(pt).sub(f)));
    }
    return pow(tClamp(minDist, 0, 1), 2.4);
  };

  const material = new NodeMaterial();
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(world, 1));
  material.fragmentNode = Fn(() => {
    const wp = vWorld;
    const radialNorm = length(wp.xz.sub(centre)).div(max(halfSpan, 0.1));
    const localDepth = tClamp(float(1).sub(smoothstep(0.15, 0.98, radialNorm)).mul(maxDepth), 0, maxDepth);
    const micro1 = sin(wp.x.mul(9).add(wp.z.mul(7)).add(time.mul(3.2))).mul(0.035);
    const micro2 = cos(wp.x.mul(6.5).sub(wp.z.mul(11)).sub(time.mul(2.7))).mul(0.035);
    const N = normalize(vNormal.add(vec3(micro1, 0, micro2)));
    const V = normalize(cameraPosition.sub(wp));
    const fresnel = pow(float(1).sub(max(dot(N, V), 0)), 3);
    const c1 = caustic(wp.xz.mul(0.85), time);
    const L = normalize(vec3(0.5, 0.85, 0.4));
    const H = normalize(L.add(V));
    const spec = pow(max(dot(N, H), 0), 36);
    const celSpec = smoothstep(0.25, 0.35, spec).mul(0.65);
    let dripRing = float(0);
    for (let i = 0; i < 4; i++) {
      const s = splashes.element(i);
      const age = time.sub(s.z);
      const d = distance(wp.xz, s.xy);
      const ring = exp(abs(d.sub(age.mul(1.45))).mul(-14)).mul(float(1).sub(age.div(1.8)));
      dripRing = dripRing.add(select(age.greaterThan(0).and(age.lessThan(1.8)), ring, float(0)));
    }
    const depthFactor = tClamp(localDepth.div(2.2), 0, 1);
    const baseCol = mix(silverBlue.mul(0.78), deepTeal, depthFactor)
      .add(silverBlue.mul(c1.mul(0.22).add(fresnel.mul(0.42)).add(celSpec).add(dripRing.mul(0.75))));
    const shoreEdge = float(1).sub(smoothstep(0, 0.28, localDepth));
    const inkBand = smoothstep(0.45, 0.85, shoreEdge).mul(inkContour);
    const inked = mix(baseCol, vec3(0.05, 0.09, 0.13), inkBand.mul(0.65));
    const finalCol = mix(inked, silverBlue.mul(1.25), smoothstep(0.82, 0.98, shoreEdge).mul(0.6));
    return vec4(finalCol, mix(0.68, 0.94, depthFactor));
  })();
  return material;
}

function createWaterMaterial(THREE, state) {
  const uniforms = {
    uTime: { value: 0 },
    uRippleAmp: { value: state.rippleAmp },
    uRippleFreq: { value: state.rippleFreq },
    uDeepTeal: { value: new THREE.Color(state.deepTeal) },
    uSilverBlue: { value: new THREE.Color(state.silverBlue) },
    uInkContour: { value: state.inkContour },
    uWaterLevel: { value: state.waterLevel },
    uBasinHalfSpan: { value: 6.0 },
    uBasinCentre: { value: new THREE.Vector2(0, 0) },
    uBankSlopeRad: { value: degToRad(state.bankGradient) },
    uMaxDepth: { value: state.depth },
    uSplashPos: { value: [new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0)] },
  };
  const material = new THREE.ShaderMaterial({
    name: 'A60 sumi-e cave lake water',
    uniforms, transparent: true, side: THREE.DoubleSide, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT,
  });
  setNodeTwin(material, createWaterTwin);
  return material;
}

// =========================================================================
// 5. PROCEDURAL GEOMETRY & SCATTER BUILDERS
// =========================================================================
const TILE_SIZE = 4.0; // Strictly 4 m water tiles per contract
const LOD_SEGMENTS = [16, 8, 2];

/**
 * Cave basin bed height at local (x, z): a bowl from -depth up to a +1.85 m
 * rim, with the North safe-exit ramp (z < 0, |x| < 2.2) at bankGradient.
 */
export function evaluateBasinHeight(state, x, z, halfSpan) {
  const bankSlopeRad = degToRad(state.bankGradient);
  const tanSlope = Math.tan(bankSlopeRad);

  const inExitCorridor = Math.abs(x) < 2.2 && z < 0;
  const distFromCenter = Math.hypot(x, z);
  const rimRadius = halfSpan * 0.96;

  const flatFloorRadius = Math.max(0.8, rimRadius - (state.depth + 1.2) / Math.max(tanSlope, 0.08));
  let bedY = -state.depth;

  if (distFromCenter > flatFloorRadius) {
    const run = distFromCenter - flatFloorRadius;
    bedY = -state.depth + run * tanSlope;
  }

  const rockNoise = (Math.sin(x * 0.9 + state.seed * 0.01) * Math.cos(z * 0.85) + 0) * 0.14;
  if (!inExitCorridor) {
    bedY += rockNoise;
  } else {
    bedY = Math.min(bedY, -state.depth + Math.max(0, (-z - flatFloorRadius * 0.6)) * tanSlope);
  }

  return Math.min(bedY, 1.85);
}

function mistTexture(THREE) {
  // ctx.createRadialGradient(64, 64, 8, 64, 64, 62), stops 0 / 0.6 / 1, sampled at pixel centres.
  const size = 128, data = new Uint8Array(size * size * 4);
  const stops = [[0, [186, 224, 235, 0.36]], [0.6, [122, 168, 184, 0.14]], [1, [122, 168, 184, 0]]];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const t = clamp((Math.hypot(x + 0.5 - 64, y + 0.5 - 64) - 8) / 54, 0, 1);
    const k = t <= 0.6 ? 0 : 1;
    const [t0, c0] = stops[k], [t1, c1] = stops[k + 1];
    const f = (t - t0) / (t1 - t0);
    const i = (y * size + x) * 4;
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(c0[c] + (c1[c] - c0[c]) * f);
    data[i + 3] = Math.round((c0[3] + (c1[3] - c0[3]) * f) * 255);
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
let sharedMist = null;

function buildLake(THREE, state, groups, waterMaterial, lod) {
  const rand = mulberry32(state.seed);
  const gridN = state.gridCount;
  const totalSpan = gridN * TILE_SIZE;
  const halfSpan = totalSpan * 0.5;
  const segs = LOD_SEGMENTS[lod];

  waterMaterial.uniforms.uWaterLevel.value = state.waterLevel;
  waterMaterial.uniforms.uBasinHalfSpan.value = halfSpan;
  waterMaterial.uniforms.uBankSlopeRad.value = degToRad(state.bankGradient);
  waterMaterial.uniforms.uMaxDepth.value = state.depth;

  // 1. WATER LAYER: Modular 4m x 4m Tiles
  for (let ix = 0; ix < gridN; ix++) {
    for (let iz = 0; iz < gridN; iz++) {
      const tileGeo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE, segs, segs);
      tileGeo.rotateX(-Math.PI / 2);
      const cx = -halfSpan + TILE_SIZE * (ix + 0.5);
      const cz = -halfSpan + TILE_SIZE * (iz + 0.5);
      const tileMesh = new THREE.Mesh(tileGeo, waterMaterial);
      tileMesh.position.set(cx, state.waterLevel, cz);
      tileMesh.name = `WaterTile_4m_${ix}_${iz}`;
      tileMesh.userData.role = 'water-surface';
      groups.water.add(tileMesh);
    }
  }

  // 2. BASIN & CAVE BANK GEOMETRY LAYER (Low-poly faceted Sumi-e rock aesthetic)
  const basinSegs = Math.max(16, gridN * 8);
  const basinGeo = new THREE.PlaneGeometry(totalSpan + 2.4, totalSpan + 2.4, basinSegs, basinSegs);
  basinGeo.rotateX(-Math.PI / 2);

  const posAttr = basinGeo.attributes.position;
  const colors = [];
  const colDeepRock = new THREE.Color('#131b24');
  const colWetSlate = new THREE.Color('#233542');
  const colDryRim = new THREE.Color('#3b4652');

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = evaluateBasinHeight(state, vx, vz, halfSpan + 0.6);
    posAttr.setY(i, vy);

    const heightAboveWater = vy - state.waterLevel;
    const c = new THREE.Color();
    if (heightAboveWater < -0.2) c.copy(colDeepRock);
    else if (heightAboveWater < 0.25) c.copy(colWetSlate);
    else c.copy(colDryRim);
    colors.push(c.r, c.g, c.b);
  }
  basinGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  basinGeo.computeVertexNormals();

  const basinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.08, flatShading: true });
  const basinMesh = new THREE.Mesh(basinGeo, basinMat);
  basinMesh.name = 'CaveBasinShell';
  basinMesh.userData.role = 'walkable-surface';
  groups.basin.add(basinMesh);

  const rimEdges = new THREE.EdgesGeometry(basinGeo, 28);
  const rimLine = new THREE.LineSegments(rimEdges, new THREE.LineBasicMaterial({ color: '#060a0f', transparent: true, opacity: 0.55 }));
  rimLine.name = 'A60-basin-ink-rim';
  groups.basin.add(rimLine);

  // 3. SCATTER LAYER: Drip Emitter Stalactite Tips & Shoreline Pebbles
  const dripEmitters = [];
  const emitterCount = 4 + gridN;
  const stalactiteMat = new THREE.MeshStandardMaterial({ color: '#2c3a47', roughness: 0.75, flatShading: true });
  const anchorMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5, roughness: 0.4 });

  for (let i = 0; i < emitterCount; i++) {
    const isPrimaryAnchor = (i === 0);
    const ex = isPrimaryAnchor && state.anchorLocked ? 0.0 : (rand() - 0.5) * (totalSpan * 0.72);
    const ez = isPrimaryAnchor && state.anchorLocked ? -1.2 : (rand() - 0.5) * (totalSpan * 0.72);
    const ey = 2.6 + rand() * 1.4;

    const coneHeight = 0.55 + rand() * 0.45;
    const coneGeo = new THREE.ConeGeometry(0.16 + rand() * 0.1, coneHeight, 6);
    coneGeo.rotateX(Math.PI); // Point downward
    const stalactite = new THREE.Mesh(coneGeo, isPrimaryAnchor ? anchorMat : stalactiteMat);
    stalactite.name = isPrimaryAnchor ? 'A60-drip-anchor-stalactite' : 'A60-drip-stalactite';
    stalactite.position.set(ex, ey + coneHeight * 0.5, ez);
    groups.scatter.add(stalactite);

    dripEmitters.push({
      id: isPrimaryAnchor ? 'ANCHOR-DRIP-PRIMARY' : `DRIP-EMITTER-${i}`,
      position: new THREE.Vector3(ex, ey, ez),
      timer: rand() * (1.0 / state.dripCadence),
      isProtected: isPrimaryAnchor,
    });
  }

  const pebbleGeo = new THREE.DodecahedronGeometry(0.18, 0);
  const pebbleMat = new THREE.MeshStandardMaterial({ color: '#1e2c38', roughness: 0.45, flatShading: true });
  const pebbleCount = gridN * 9;
  for (let p = 0; p < pebbleCount; p++) {
    const angle = rand() * Math.PI * 2;
    const rad = halfSpan * (0.55 + rand() * 0.35);
    const px = Math.cos(angle) * rad;
    const pz = Math.sin(angle) * rad;
    if (Math.abs(px) < 2.1 && pz < 0) continue; // Keep North safe-exit ramp free of obstacle pebbles

    const py = evaluateBasinHeight(state, px, pz, halfSpan + 0.6);
    const pebble = new THREE.Mesh(pebbleGeo, pebbleMat);
    pebble.name = 'A60-shore-pebble';
    pebble.position.set(px, py + 0.06, pz);
    pebble.scale.set(0.7 + rand() * 1.1, 0.45 + rand() * 0.5, 0.7 + rand() * 1.1);
    pebble.rotation.y = rand() * Math.PI;
    groups.scatter.add(pebble);
  }

  // 4. MEASUREMENTS (the page's collider overlay layer)
  const zSampleA = -halfSpan * 0.45;
  const zSampleB = -halfSpan * 0.90;
  const ySampleA = evaluateBasinHeight(state, 0, zSampleA, halfSpan + 0.6);
  const ySampleB = evaluateBasinHeight(state, 0, zSampleB, halfSpan + 0.6);
  const rise = Math.max(0.001, ySampleB - ySampleA);
  const run = Math.abs(zSampleB - zSampleA);
  const measuredExitSlopeDeg = radToDeg(Math.atan2(rise, run));
  const measuredMaxWaterDepth = Math.max(0, state.waterLevel - (-state.depth));

  // 5. EFFECTS: mist planes & magical motes (continues the same random stream)
  const mistSprites = [];
  const mistCount = 6;
  sharedMist ||= mistTexture(THREE);
  const mistMat = new THREE.MeshBasicMaterial({
    map: sharedMist, transparent: true, depthWrite: false, opacity: (state.mist / 100) * 0.75, side: THREE.DoubleSide,
  });
  for (let m = 0; m < mistCount; m++) {
    const mGeo = new THREE.PlaneGeometry(totalSpan * 0.58, totalSpan * 0.58);
    mGeo.rotateX(-Math.PI / 2);
    const mMesh = new THREE.Mesh(mGeo, mistMat);
    mMesh.name = 'A60-cave-mist';
    mMesh.position.set(
      (rand() - 0.5) * totalSpan * 0.45,
      state.waterLevel + 0.14 + m * 0.04,
      (rand() - 0.5) * totalSpan * 0.45,
    );
    mMesh.userData = { speed: 0.12 + rand() * 0.15, phase: rand() * Math.PI * 2 };
    groups.effects.add(mMesh);
    mistSprites.push(mMesh);
  }

  const moteCount = Math.floor((state.moteDensity / 100) * 140);
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rand() - 0.5) * totalSpan * 0.85;
    motePos[i * 3 + 1] = state.waterLevel + 0.2 + rand() * 2.4;
    motePos[i * 3 + 2] = (rand() - 0.5) * totalSpan * 0.85;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ color: state.silverBlue, size: 0.09, transparent: true, opacity: state.motesEnabled ? 0.85 : 0.0 });
  const motesPoints = new THREE.Points(moteGeo, moteMat);
  motesPoints.name = 'A60-magical-motes';
  motesPoints.visible = state.motesEnabled;
  groups.effects.add(motesPoints);

  return { dripEmitters, mistSprites, motesPoints, halfSpan, totalSpan, measuredExitSlopeDeg, measuredMaxWaterDepth };
}

// =========================================================================
// 7. DRIPPING WATER SIMULATION & SPLASH RINGS (the page's animate() step)
// =========================================================================
function createDripTicker(THREE, state, root, effects, waterMaterial, lake) {
  const dropGeo = new THREE.SphereGeometry(0.045, 6, 6);
  dropGeo.scale(0.8, 1.8, 0.8);
  const dropMat = new THREE.MeshBasicMaterial({ color: '#bae6fd' });
  const activeDrips = [];
  const world = new THREE.Vector3(), scale = new THREE.Vector3();
  let splashRingSlot = 0, last = null;
  const now = () => (globalThis.performance?.now?.() ?? Date.now()) * 0.001;

  function step(dt, elapsed) {
    const u = waterMaterial.uniforms;
    u.uTime.value = elapsed;
    root.getWorldPosition(world);
    root.getWorldScale(scale);
    u.uBasinCentre.value.set(world.x, world.z);
    u.uBasinHalfSpan.value = lake.halfSpan * scale.x;

    if (effects.visible) {
      const interval = 1.0 / Math.max(0.2, state.dripCadence);
      lake.dripEmitters.forEach((em) => {
        em.timer += dt;
        if (em.timer >= interval) {
          em.timer = 0;
          const dropMesh = new THREE.Mesh(dropGeo, dropMat);
          dropMesh.name = 'A60-drip';
          dropMesh.position.copy(em.position);
          effects.add(dropMesh);
          activeDrips.push({ mesh: dropMesh, vy: 0 });
        }
      });
    }

    for (let i = activeDrips.length - 1; i >= 0; i--) {
      const d = activeDrips[i];
      d.vy += 9.81 * dt;
      d.mesh.position.y -= d.vy * dt;
      d.mesh.getWorldPosition(world);
      const waveSurfaceY = state.waterLevel + evaluateSharedWaveHeight(world.x, world.z, elapsed, state.rippleAmp, state.rippleFreq);
      if (d.mesh.position.y <= waveSurfaceY) {
        u.uSplashPos.value[splashRingSlot].set(world.x, world.z, elapsed, 1.0);
        splashRingSlot = (splashRingSlot + 1) % 4;
        effects.remove(d.mesh);
        activeDrips.splice(i, 1);
      }
    }

    lake.mistSprites.forEach((m) => {
      m.rotation.y += dt * m.userData.speed;
      m.position.y = state.waterLevel + 0.15 + Math.sin(elapsed * 0.8 + m.userData.phase) * 0.04;
    });
    if (lake.motesPoints && lake.motesPoints.visible) lake.motesPoints.rotation.y = elapsed * 0.04;
  }

  return {
    step,
    activeDrips,
    tick() {
      const elapsed = now();
      if (last !== null && elapsed - last < 1e-4) return; // once per frame, whichever tile draws first
      const dt = last === null ? 0 : Math.min(elapsed - last, 0.05);
      last = elapsed;
      step(dt, elapsed);
    },
    dispose() { dropGeo.dispose(); dropMat.dispose(); },
  };
}

// =========================================================================
// 8. ACCEPTANCE CHECKS
// =========================================================================
export function checkA60Lake(state, lake) {
  const seamX = -2.0, seamZ = 0.75, tSample = 1.25;
  const hLeftTile = evaluateSharedWaveHeight(seamX - 0.000001, seamZ, tSample, state.rippleAmp, state.rippleFreq);
  const hRightTile = evaluateSharedWaveHeight(seamX + 0.000001, seamZ, tSample, state.rippleAmp, state.rippleFreq);
  const seamDelta = Math.abs(hLeftTile - hRightTile);
  return {
    exitSlopeDeg: lake.measuredExitSlopeDeg,
    shorelineExitPass: lake.measuredExitSlopeDeg <= 35.0,
    waterDepth: lake.measuredMaxWaterDepth,
    swimmablePass: lake.measuredMaxWaterDepth >= 1.0,
    waveSeamDelta: seamDelta,
    waveSeamPass: seamDelta < 0.0001,
    anchorLocked: state.anchorLocked,
  };
}

/** Build the owner's A60 into render / collision / sockets. Returns state, bounds, checks and the drip ticker. */
export function buildA60CaveLake(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA60State(input);
  const lod = [0, 1, 2].includes(Number(options.lod)) ? Number(options.lod) : 0;
  const baseY = Number(options.baseY) || 0;

  const moduleRoot = new THREE.Group();
  moduleRoot.name = state.assetId;
  moduleRoot.position.y = baseY;
  render.add(moduleRoot);
  const groups = { basin: new THREE.Group(), water: new THREE.Group(), scatter: new THREE.Group(), effects: new THREE.Group() };
  for (const [key, group] of Object.entries(groups)) {
    group.name = 'Layer_' + key[0].toUpperCase() + key.slice(1);
    group.visible = state.layers[key] !== false && !(key === 'effects' && options.effects === false);
    moduleRoot.add(group);
  }

  const waterMaterial = createWaterMaterial(THREE, state);
  const lake = buildLake(THREE, state, groups, waterMaterial, lod);
  const ticker = createDripTicker(THREE, state, moduleRoot, groups.effects, waterMaterial, lake);
  const firstTile = groups.water.children[0];
  if (firstTile) firstTile.onBeforeRender = () => ticker.tick();

  // The basin shell (role walkable-surface) is the ground; the page has no solid colliders, so nothing goes in `collision`.

  if (sockets) {
    const add = (name, position, metadata) => {
      const socket = new THREE.Object3D();
      socket.name = name;
      socket.position.copy(position);
      socket.position.y += baseY;
      socket.userData = { moduleId: 'A60', ...metadata };
      sockets.add(socket);
    };
    const anchor = lake.dripEmitters[0];
    add('drip-anchor', anchor.position, { role: 'story-anchor', id: anchor.id, protected: state.anchorLocked });
    // Where the north safe-exit corridor meets the basin's north edge (a neighbouring floor joins here).
    const exitZ = -(lake.totalSpan + 2.4) / 2;
    add('north-safe-exit', new THREE.Vector3(0, evaluateBasinHeight(state, 0, exitZ, lake.halfSpan + 0.6), exitZ), { role: 'shore-exit' });
    add('water-centre', new THREE.Vector3(0, state.waterLevel, 0), { role: 'water-surface', depth: lake.measuredMaxWaterDepth });
  }

  moduleRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(groups.basin);
  const size = box.getSize(new THREE.Vector3());
  return { state, ticker, waterMaterial, bounds: { x: size.x, y: size.y, z: size.z }, checks: checkA60Lake(state, lake) };
}

