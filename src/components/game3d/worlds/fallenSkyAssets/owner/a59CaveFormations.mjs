// A59 Cave Formations & Crystal Props — the owner's module, ported from
// a59_cave_formations_crystal_props.html (sections 1, 2, 4, 5, 6, 8, 9). The
// build code is copied as written. Changes, all needed to run it in the game:
//   - state and materials are per instance (the page had one global `state`
//     and shared materials), so one module makes many formations;
//   - layers: geometry / scatter / effects are built and hidden by their
//     layer switch as on the page; pigment and wetness feed the vertex ink;
//   - collision: the page's amber hull (bounds of geometry + scatter, x0.92 /
//     x0.95 / x0.92, only for formations 0.65 m or larger) is the solid
//     collider. Its inner capsule proxy sits inside the hull and adds nothing,
//     so it is left out. Bounds come from the real shard instances (three
//     r171); on the page's three r128 the unit shard was counted unplaced;
//   - inspection-only pieces are left out (2.0 m clearance gauge, connected
//     arch demo); the clearance number and the anchor rules become checks and
//     the formation anchor becomes a socket.

const lerp = (x, y, t) => (1 - t) * x + t * y; // THREE.MathUtils.lerp
const clamp = (value, min, max) => Math.max(min, Math.min(max, value)); // THREE.MathUtils.clamp
const smoothstep = (x, min, max) => { // THREE.MathUtils.smoothstep
  if (x <= min) return 0;
  if (x >= max) return 1;
  x = (x - min) / (max - min);
  return x * x * (3 - 2 * x);
};
const degToRad = (degrees) => degrees * (Math.PI / 180);

// =========================================================================
// 1. DETERMINISTIC PRNG (Mulberry32) & NOISE HELPERS
// =========================================================================
function createSeededRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function hash3(x, y, z, seed) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 0.013) * 43758.5453123;
  return h - Math.floor(h);
}

// =========================================================================
// 2. SHARED CONTRACT STATE & PRESETS (A59)
// =========================================================================
const DEFAULT_STATE = {
  moduleId: 'A59',
  assetId: 'A59_CAVE_CRYSTAL_01',
  seed: 59042,
  archetype: 'shelf_cluster', // 'shelf_cluster' | 'stalactite' | 'stalagmite' | 'vein_outcrop'
  lodMode: 'auto',
  protectAnchor: true,
  params: {
    length: 1.35,           // 0.20 - 2.00 m
    taper: 0.28,            // 0.05 - 0.95 ratio
    clusterDensity: 9,      // 1 - 24 count
    glow: 0.32,             // 0.00 - 1.00 (subtle facet/core only)
    fracture: 0.25,         // 0.00 - 1.00 cleavage severity
    wetness: 0.55,          // 0.00 - 1.00 roughness/ink darkening
    variation: 0.45,        // 0.00 - 1.00 per-instance jitter
  },
  pigments: { stone: 'sumi_basalt', crystal: 'celadon_quartz' },
  transform: { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
  layers: { pigment: true, geometry: true, scatter: true, effects: true, collision: true },
};

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const A59_DEFAULT_STATE = deepFreeze(JSON.parse(JSON.stringify(DEFAULT_STATE)));

export const A59_PRESET_VARIANTS = deepFreeze({
  default_shelf: JSON.parse(JSON.stringify(DEFAULT_STATE)),
  deep_stalactite: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A59_STALACTITE_WET_02',
    seed: 88214,
    archetype: 'stalactite',
    params: { length: 1.85, taper: 0.16, clusterDensity: 5, glow: 0.18, fracture: 0.35, wetness: 0.88, variation: 0.50 },
    pigments: { stone: 'slate_moss', crystal: 'indigo_fluorite' },
  },
  fractured_spire: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A59_AMETHYST_CLUSTER_03',
    seed: 14099,
    archetype: 'stalagmite',
    params: { length: 1.55, taper: 0.42, clusterDensity: 16, glow: 0.52, fracture: 0.68, wetness: 0.40, variation: 0.65 },
    pigments: { stone: 'sumi_basalt', crystal: 'indigo_fluorite' },
  },
  micro_vein: {
    ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
    assetId: 'A59_MINERAL_VEIN_04',
    seed: 33910,
    archetype: 'vein_outcrop',
    params: { length: 0.38, taper: 0.55, clusterDensity: 6, glow: 0.25, fracture: 0.15, wetness: 0.62, variation: 0.30 },
    pigments: { stone: 'limestone_wash', crystal: 'amber_calcite' },
  },
});

export const A59_STONE_PALETTES = deepFreeze({
  sumi_basalt: { base: 0x262b33, inkShadow: 0x111419, edgeHighlight: 0x525c6b },
  limestone_wash: { base: 0x5c5b55, inkShadow: 0x2a2926, edgeHighlight: 0x8c8a80 },
  slate_moss: { base: 0x28332f, inkShadow: 0x131a17, edgeHighlight: 0x4b6158 },
});

export const A59_CRYSTAL_PALETTES = deepFreeze({
  celadon_quartz: { base: 0x3b7a75, core: 0x7dd3fc, facet: 0xbae6fd },
  indigo_fluorite: { base: 0x3b3878, core: 0x818cf8, facet: 0xc7d2fe },
  amber_calcite: { base: 0x7a5228, core: 0xfbbf24, facet: 0xfef08a },
});

export const A59_ARCHETYPES = Object.freeze(['shelf_cluster', 'stalactite', 'stalagmite', 'vein_outcrop']);

const PARAM_BOUNDS = {
  length: [0.2, 2], taper: [0.05, 0.95], clusterDensity: [1, 24], fracture: [0, 1], variation: [0, 1], glow: [0, 1], wetness: [0, 1],
};

/** Full A59 state: default, then preset (`preset`), then explicit values, clamped like the page's sliders. */
export function resolveA59State(input = {}) {
  const preset = A59_PRESET_VARIANTS[input.preset] || A59_PRESET_VARIANTS.default_shelf;
  const state = JSON.parse(JSON.stringify(preset));
  state.preset = A59_PRESET_VARIANTS[input.preset] ? input.preset : 'default_shelf';
  if (input.assetId) state.assetId = String(input.assetId);
  if (Number.isFinite(Number(input.seed))) state.seed = Number(input.seed) >>> 0;
  if (A59_ARCHETYPES.includes(input.archetype)) state.archetype = input.archetype;
  if (typeof input.protectAnchor === 'boolean') state.protectAnchor = input.protectAnchor;
  Object.assign(state.params, input.params || {});
  Object.assign(state.pigments, input.pigments || {});
  Object.assign(state.layers, input.layers || {});
  if (input.transform) Object.assign(state.transform, input.transform);
  for (const [key, [lo, hi]] of Object.entries(PARAM_BOUNDS)) {
    const n = Number(state.params[key]);
    state.params[key] = Number.isFinite(n) ? clamp(n, lo, hi) : preset.params[key];
  }
  state.params.clusterDensity = Math.round(state.params.clusterDensity);
  if (!A59_STONE_PALETTES[state.pigments.stone]) state.pigments.stone = preset.pigments.stone;
  if (!A59_CRYSTAL_PALETTES[state.pigments.crystal]) state.pigments.crystal = preset.pigments.crystal;
  return state;
}

// =========================================================================
// 5. PROCEDURAL GEOMETRY BUILDERS (Low-Poly Faceted + Sumi-e Vertex Ink)
// =========================================================================
function applySumiVertexColors(THREE, geometry, palette, isCrystal, wetness, pigmentEnabled) {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const colors = new Float32Array(pos.count * 3);

  const cBase = new THREE.Color(pigmentEnabled ? palette.base : 0x64748b);
  const cShadow = new THREE.Color(pigmentEnabled ? palette.inkShadow : 0x334155);
  const cHigh = new THREE.Color(pigmentEnabled ? (isCrystal ? palette.facet : palette.edgeHighlight) : 0x94a3b8);

  // Wetness darkens porous stone ink slightly while increasing specular gloss
  const wetDarken = isCrystal ? (1.0 - wetness * 0.12) : (1.0 - wetness * 0.28);
  const tmpColor = new THREE.Color();

  geometry.computeBoundingBox();
  const minY = geometry.boundingBox.min.y;
  const maxY = geometry.boundingBox.max.y;
  const spanY = Math.max(0.001, maxY - minY);

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const ny = norm ? norm.getY(i) : 0.5;
    const hFactor = (y - minY) / spanY;

    const inkWeight = clamp((1.0 - ny) * 0.45 + (1.0 - hFactor) * 0.35, 0, 1);
    tmpColor.copy(cBase).lerp(cShadow, inkWeight);

    const tipFactor = smoothstep(hFactor, 0.55, 1.0);
    tmpColor.lerp(cHigh, tipFactor * (isCrystal ? 0.55 : 0.3));

    tmpColor.multiplyScalar(wetDarken);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function buildFacetedPrismGeometry(THREE, opts) {
  const { length, baseRadius, taper, sides, fracture, seed, invertHang = false } = opts;

  const rng = createSeededRng(seed);
  const rings = 4; // Low-poly vertical segments
  const tipRadius = Math.max(0.008, baseRadius * taper);

  // Diagonal cleavage plane normal & threshold if fracture > 0
  const cleaveAngle = (rng() - 0.5) * 1.1;
  const cleaveNormal = new THREE.Vector3(Math.sin(cleaveAngle), Math.cos(cleaveAngle), (rng() - 0.5) * 0.6).normalize();
  const cleaveHeight = length * (1.0 - fracture * 0.42);

  const vertices = [];
  const indices = [];

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const yRaw = t * length;
    const radiusAtT = lerp(baseRadius, tipRadius, Math.pow(t, 0.85));

    for (let s = 0; s < sides; s++) {
      const theta = (s / sides) * Math.PI * 2;
      const facetJitter = 1.0 + (hash3(s, r, 1, seed) - 0.5) * 0.18;
      const vx = Math.cos(theta) * radiusAtT * facetJitter;
      const vz = Math.sin(theta) * radiusAtT * facetJitter;
      let vy = yRaw;

      if (fracture > 0.02 && vy > cleaveHeight * 0.75) {
        const planeOffset = (vx * cleaveNormal.x + vz * cleaveNormal.z) * (fracture * 0.65);
        vy = Math.min(vy, cleaveHeight + planeOffset);
      }

      if (invertHang) vy = -vy;
      vertices.push(vx, vy, vz);
    }
  }

  const apexIdx = vertices.length / 3;
  let apexY = fracture > 0.05 ? cleaveHeight : length + baseRadius * 0.45;
  if (invertHang) apexY = -apexY;
  vertices.push(0, apexY, 0);

  const baseCenterIdx = vertices.length / 3;
  vertices.push(0, 0, 0);

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      const a = r * sides + s;
      const b = r * sides + sNext;
      const c = (r + 1) * sides + sNext;
      const d = (r + 1) * sides + s;
      if (!invertHang) {
        indices.push(a, b, c, a, c, d);
      } else {
        indices.push(a, c, b, a, d, c);
      }
    }
  }

  const topRingStart = rings * sides;
  for (let s = 0; s < sides; s++) {
    const sNext = (s + 1) % sides;
    if (!invertHang) {
      indices.push(topRingStart + s, topRingStart + sNext, apexIdx);
      indices.push(sNext, s, baseCenterIdx);
    } else {
      indices.push(topRingStart + sNext, topRingStart + s, apexIdx);
      indices.push(s, sNext, baseCenterIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildRockShelfGeometry(THREE, width, height, depth, seed, lod) {
  const detail = lod === 2 ? 0 : 1;
  const geo = new THREE.IcosahedronGeometry(1.0, detail);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Flatten top shelf surface for crystal seating, taper underside like an overhang
    if (y > 0.15) {
      y = 0.15 + (y - 0.15) * 0.25;
    } else {
      const taperUnder = clamp(1.0 + y * 0.45, 0.35, 1.0);
      x *= taperUnder;
      z *= taperUnder;
    }

    const n = (hash3(Math.round(x * 10), Math.round(y * 10), Math.round(z * 10), seed) - 0.5) * 0.24;
    pos.setXYZ(i, (x + n) * width * 0.5, (y + n * 0.6) * height * 0.5, (z + n) * depth * 0.5);
  }

  geo.computeVertexNormals();
  return geo;
}

function buildMineralVeinGeometry(THREE, shelfW, shelfH, shelfD, seed, count) {
  const rng = createSeededRng(seed + 777);
  const geometries = [];

  for (let v = 0; v < count; v++) {
    const pts = [];
    const startAngle = rng() * Math.PI * 2;
    const segs = 5;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const a = startAngle + (t - 0.5) * 1.3;
      const rScale = 0.46 + (rng() - 0.5) * 0.04;
      const px = Math.cos(a) * shelfW * rScale;
      const pz = Math.sin(a) * shelfD * rScale;
      const py = lerp(-shelfH * 0.22, shelfH * 0.11, t);
      pts.push(new THREE.Vector3(px, py, pz));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    geometries.push(new THREE.TubeGeometry(curve, 8, 0.014, 4, false));
  }

  return mergeBufferGeometriesSimple(THREE, geometries);
}

function mergeBufferGeometriesSimple(THREE, geos) {
  if (!geos.length) return new THREE.BufferGeometry();
  let totalVerts = 0;
  let totalIndices = 0;
  geos.forEach((g) => {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;
  geos.forEach((g) => {
    positions.set(g.attributes.position.array, vOffset * 3);
    normals.set(g.attributes.normal.array, vOffset * 3);
    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) indices[iOffset + i] = idx[i] + vOffset;
      iOffset += idx.length;
    }
    vOffset += g.attributes.position.count;
    g.dispose();
  });

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

// =========================================================================
// 4 + 9. PER-INSTANCE MATERIALS, SET AS updateMaterialsOnly() SETS THEM
// =========================================================================
function createMaterials(THREE, state) {
  const { glow, wetness } = state.params;
  const crystalPalette = A59_CRYSTAL_PALETTES[state.pigments.crystal];
  const effectiveGlow = state.layers.effects ? glow : 0.0;
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.72, metalness: 0.08, flatShading: true });
  const crystalMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.25, metalness: 0.05, reflectivity: 0.85,
    clearcoat: 0.65, clearcoatRoughness: 0.2, emissive: new THREE.Color(0x000000), emissiveIntensity: 0.0, flatShading: true,
  });
  const veinMaterial = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.3, metalness: 0.35, emissive: new THREE.Color(0x38bdf8), emissiveIntensity: 0.2, flatShading: true });
  const effectHighlightMaterial = new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.35 });
  const effectCoreMaterial = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false });

  stoneMaterial.roughness = lerp(0.88, 0.28, wetness);
  crystalMaterial.roughness = lerp(0.42, 0.08, wetness);
  crystalMaterial.clearcoat = lerp(0.35, 0.95, wetness);
  crystalMaterial.emissive.setHex(crystalPalette.core);
  crystalMaterial.emissiveIntensity = effectiveGlow * 0.42;
  veinMaterial.color.setHex(crystalPalette.facet);
  veinMaterial.emissive.setHex(crystalPalette.core);
  veinMaterial.emissiveIntensity = 0.15 + effectiveGlow * 0.55;
  effectHighlightMaterial.color.setHex(crystalPalette.facet);
  effectHighlightMaterial.opacity = 0.12 + effectiveGlow * 0.48;
  effectCoreMaterial.color.setHex(crystalPalette.core);
  effectCoreMaterial.opacity = effectiveGlow * 0.35;
  return { stoneMaterial, crystalMaterial, veinMaterial, effectHighlightMaterial, effectCoreMaterial };
}

// =========================================================================
// 8. FULL GEOMETRY & SCATTER BUILD ([GEO] PATH)
// =========================================================================
function buildFormation(THREE, state, layerGroups, materials, lod) {
  const { stoneMaterial, crystalMaterial, veinMaterial, effectHighlightMaterial, effectCoreMaterial } = materials;
  const rng = createSeededRng(state.seed);
  const { length, taper, clusterDensity, fracture, variation, wetness } = state.params;

  const crystalSides = lod === 0 ? 6 : (lod === 1 ? 5 : 4);
  const stonePalette = A59_STONE_PALETTES[state.pigments.stone];
  const crystalPalette = A59_CRYSTAL_PALETTES[state.pigments.crystal];

  const isHanging = state.archetype === 'stalactite';
  const hasShelf = state.archetype === 'shelf_cluster' || state.archetype === 'vein_outcrop';

  // 1. Build Rock Shelf Prop (if archetype uses shelf/outcrop)
  const shelfW = Math.max(0.45, length * 0.78);
  const shelfH = Math.max(0.18, length * 0.24);
  const shelfD = Math.max(0.42, length * 0.68);

  if (hasShelf) {
    const shelfGeo = buildRockShelfGeometry(THREE, shelfW, shelfH, shelfD, state.seed, lod);
    applySumiVertexColors(THREE, shelfGeo, stonePalette, false, wetness, state.layers.pigment);
    const shelfMesh = new THREE.Mesh(shelfGeo, stoneMaterial);
    shelfMesh.name = 'A59-rock-shelf';
    shelfMesh.position.y = -shelfH * 0.35;
    layerGroups.geometry.add(shelfMesh);

    if (lod < 2) {
      const veinCount = state.archetype === 'vein_outcrop' ? 5 : 3;
      const veinGeo = buildMineralVeinGeometry(THREE, shelfW, shelfH, shelfD, state.seed, veinCount);
      const veinMesh = new THREE.Mesh(veinGeo, veinMaterial);
      veinMesh.name = 'A59-mineral-veins';
      veinMesh.position.y = -shelfH * 0.35;
      layerGroups.geometry.add(veinMesh);
    }
  }

  // 2. Build Primary Crystal Spires or Stalactite/Stalagmite Formations
  const primaryCount = lod === 2 ? Math.min(3, clusterDensity) : clusterDensity;
  const spireGeometries = [];
  const shardMatrices = [];

  for (let i = 0; i < primaryCount; i++) {
    const isMainHero = i === 0;
    const vJitter = variation;

    const sizeFactor = isMainHero
      ? 1.0
      : clamp(0.32 + rng() * 0.58 * (0.6 + vJitter * 0.6), 0.2, 0.92);

    const spireLen = clamp(length * sizeFactor, 0.14, 2.0);
    const baseRad = spireLen * (state.archetype === 'stalactite' || state.archetype === 'stalagmite' ? 0.14 : 0.11) * (1.0 + (rng() - 0.5) * 0.3 * vJitter);

    const prismGeo = buildFacetedPrismGeometry(THREE, {
      length: spireLen,
      baseRadius: baseRad,
      taper,
      sides: crystalSides,
      fracture: clamp(fracture * (0.7 + rng() * 0.6), 0, 1),
      seed: state.seed + i * 31,
      invertHang: isHanging,
    });

    const angle = isMainHero ? 0 : (i / primaryCount) * Math.PI * 2 + (rng() - 0.5) * 0.5 * vJitter;
    const spreadRadius = isMainHero ? 0 : (0.06 + rng() * shelfW * 0.32) * (hasShelf ? 1.0 : 0.55);
    const tiltMagnitude = isMainHero ? (rng() - 0.5) * 0.12 * vJitter : (0.15 + rng() * 0.42 * (0.5 + vJitter));

    const rotEuler = new THREE.Euler(
      Math.sin(angle) * tiltMagnitude,
      rng() * Math.PI * 2,
      -Math.cos(angle) * tiltMagnitude,
    );
    const posVec = new THREE.Vector3(
      Math.cos(angle) * spreadRadius,
      hasShelf ? -0.02 : 0,
      Math.sin(angle) * spreadRadius,
    );

    const mat4 = new THREE.Matrix4().compose(posVec, new THREE.Quaternion().setFromEuler(rotEuler), new THREE.Vector3(1, 1, 1));
    prismGeo.applyMatrix4(mat4);
    spireGeometries.push(prismGeo);

    // Facet edge highlight & inner core glow on hero spires (Effects Layer, LOD0)
    if (lod === 0 && i < 4) {
      const edgesGeo = new THREE.EdgesGeometry(prismGeo, 28);
      const edgeLines = new THREE.LineSegments(edgesGeo, effectHighlightMaterial);
      edgeLines.name = 'A59-facet-highlight';
      layerGroups.effects.add(edgeLines);

      if (isMainHero || i === 1) {
        const coreGeo = new THREE.CylinderGeometry(baseRad * 0.15, baseRad * 0.32, spireLen * 0.55, 5);
        const coreMesh = new THREE.Mesh(coreGeo, effectCoreMaterial);
        coreMesh.name = 'A59-core-glow';
        coreMesh.position.copy(posVec);
        coreMesh.position.y += (isHanging ? -1 : 1) * spireLen * 0.32;
        coreMesh.rotation.copy(rotEuler);
        layerGroups.effects.add(coreMesh);
      }
    }

    // Collect scatter transforms for secondary micro-shards (LOD0 & LOD1)
    if (lod < 2) {
      const shardsPerSpire = lod === 0 ? 3 : 1;
      for (let k = 0; k < shardsPerSpire; k++) {
        const sa = rng() * Math.PI * 2;
        const sr = spreadRadius + baseRad * (0.9 + rng() * 1.4);
        const sPos = new THREE.Vector3(Math.cos(sa) * sr, hasShelf ? -0.04 : 0, Math.sin(sa) * sr);
        const sTilt = 0.35 + rng() * 0.55;
        const sRot = new THREE.Euler(Math.sin(sa) * sTilt, rng() * Math.PI * 2, -Math.cos(sa) * sTilt);
        const sScaleVal = clamp(spireLen * (0.16 + rng() * 0.14), 0.05, 0.32);
        const sScale = new THREE.Vector3(sScaleVal, sScaleVal * (1.2 + rng() * 0.6), sScaleVal);
        shardMatrices.push(new THREE.Matrix4().compose(sPos, new THREE.Quaternion().setFromEuler(sRot), sScale));
      }
    }
  }

  const mergedSpires = mergeBufferGeometriesSimple(THREE, spireGeometries);
  const useCrystalPalette = state.archetype === 'shelf_cluster' || state.archetype === 'vein_outcrop';
  applySumiVertexColors(THREE, mergedSpires, useCrystalPalette ? crystalPalette : stonePalette, useCrystalPalette, wetness, state.layers.pigment);
  const primaryMesh = new THREE.Mesh(mergedSpires, useCrystalPalette ? crystalMaterial : stoneMaterial);
  primaryMesh.name = 'A59-primary-formation';
  layerGroups.geometry.add(primaryMesh);

  // 3. Build Scatter Layer via InstancedMesh (Secondary Crystal Shards & Nodules)
  if (shardMatrices.length > 0) {
    const unitShardGeo = buildFacetedPrismGeometry(THREE, {
      length: 1.0, baseRadius: 0.22, taper: 0.12, sides: 5, fracture: fracture * 0.5, seed: state.seed + 999, invertHang: isHanging,
    });
    applySumiVertexColors(THREE, unitShardGeo, crystalPalette, true, wetness, state.layers.pigment);
    const instancedShards = new THREE.InstancedMesh(unitShardGeo, crystalMaterial, shardMatrices.length);
    shardMatrices.forEach((m, idx) => instancedShards.setMatrixAt(idx, m));
    instancedShards.instanceMatrix.needsUpdate = true;
    instancedShards.name = 'A59-secondary-shards';
    layerGroups.scatter.add(instancedShards);
  }
}

// =========================================================================
// 6. COLLISION (the page's hull) & CLEARANCE / ANCHOR CHECKS
// =========================================================================
function instancedBounds(THREE, mesh) {
  const box = new THREE.Box3(), part = new THREE.Box3(), matrix = new THREE.Matrix4();
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    box.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(matrix));
  }
  return box.applyMatrix4(mesh.matrixWorld);
}

function formationBounds(THREE, layerGroups) {
  const box = new THREE.Box3();
  for (const layer of [layerGroups.geometry, layerGroups.scatter]) {
    layer.updateMatrixWorld(true); // not parented yet: its own frame
    layer.traverse((object) => {
      if (object.isInstancedMesh) box.union(instancedBounds(THREE, object));
      else if (object.isMesh) box.expandByObject(object);
    });
  }
  if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.5, 0.5, 0.5));
  return box;
}

function buildCollision(THREE, size, center, collisionGroup) {
  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim < 0.65) return 0; // Rule: separate collision hulls ONLY for large formations (>= 0.65m)
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(size.x * 0.92, size.y * 0.95, size.z * 0.92),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 }),
  );
  hull.name = 'A59-formation-hull';
  hull.position.copy(center);
  hull.userData = { role: 'collider' };
  collisionGroup.add(hull);
  return 1;
}

export function checkA59Formation(state, colliderCount) {
  let headClearanceMeters = 2.0;
  if (state.archetype === 'stalactite') {
    // Local overhang clearance relative to the page's -0.85 m reference datum
    headClearanceMeters = Math.max(0, (1.15 - state.params.length * state.transform.scale[1]) - (-0.85));
  }
  return {
    colliderCount,
    headClearanceMeters,
    clearancePass: headClearanceMeters >= 1.85, // 2.0 m nominal, warn below 1.85 m
    glowPass: state.params.glow <= 0.85, // above 0.85 approaches blanket emission (the page's art rule)
    anchorPass: !state.protectAnchor || (Math.abs(state.transform.pos[0]) <= 0.35 && Math.abs(state.transform.pos[2]) <= 0.35),
  };
}

/** Build the owner's A59 into render / collision / sockets. Returns state, bounds, checks. */
export function buildA59CaveFormation(THREE, input, { render, collision, sockets }, options = {}) {
  const state = resolveA59State(input);
  const lod = [0, 1, 2].includes(Number(options.lod)) ? Number(options.lod) : 0;
  const baseY = Number(options.baseY) || 0;
  const [px, py, pz] = state.transform.pos;
  const [rx, ry, rz] = state.transform.rot;

  const assetRoot = new THREE.Group();
  assetRoot.name = state.assetId;
  assetRoot.position.set(px, py + baseY, pz);
  assetRoot.rotation.set(degToRad(rx), degToRad(ry), degToRad(rz));
  assetRoot.scale.set(...state.transform.scale);
  render.add(assetRoot);

  const layerGroups = { geometry: new THREE.Group(), scatter: new THREE.Group(), effects: new THREE.Group() };
  layerGroups.geometry.name = 'Layer_Geometry';
  layerGroups.scatter.name = 'Layer_Scatter';
  layerGroups.effects.name = 'Layer_Effects';

  const materials = createMaterials(THREE, state);
  buildFormation(THREE, state, layerGroups, materials, lod);

  // Bounds in the formation's own frame (the page measured them at its default identity transform).
  const box = formationBounds(THREE, layerGroups);
  for (const [key, layer] of Object.entries(layerGroups)) {
    layer.visible = state.layers[key] !== false && !(key === 'effects' && options.effects === false);
    assetRoot.add(layer);
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const collisionRoot = new THREE.Group();
  collisionRoot.position.copy(assetRoot.position);
  collisionRoot.rotation.copy(assetRoot.rotation);
  collisionRoot.scale.copy(assetRoot.scale);
  collision.add(collisionRoot);
  const colliderCount = buildCollision(THREE, size, center, state.layers.collision === false ? new THREE.Group() : collisionRoot);

  if (sockets) {
    const anchor = new THREE.Object3D();
    anchor.name = 'formation-anchor';
    anchor.position.set(px, py + baseY, pz);
    anchor.userData = { moduleId: 'A59', role: 'anchor', archetype: state.archetype, protected: state.protectAnchor, hanging: state.archetype === 'stalactite' };
    sockets.add(anchor);
  }

  return { state, bounds: { x: size.x, y: size.y, z: size.z }, checks: checkA59Formation(state, colliderCount) };
}
