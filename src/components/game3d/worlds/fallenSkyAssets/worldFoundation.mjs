import {
  FALLEN_SKY_WORLD_ATLAS_DRAFT_INFO,
  sampleFallenSkyWorldDraftBiomeWeights,
  sampleFallenSkyWorldDraftHeight,
  sampleFallenSkyWorldDraftRoadWeight,
} from "./worldAtlasDraft.mjs";

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smoothstep = (edge0, edge1, value) => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function makePalette(THREE) {
  return {
    forest: [new THREE.Color("#5d8548"), new THREE.Color("#aac16a")],
    snow: [new THREE.Color("#b6cbd4"), new THREE.Color("#f4f5ee")],
    desert: [new THREE.Color("#b9854e"), new THREE.Color("#f0d69d")],
    marsh: [new THREE.Color("#496b50"), new THREE.Color("#a0aa7d")],
    ash: [new THREE.Color("#66554e"), new THREE.Color("#aa8d76")],
  };
}

/**
 * Builds one shared, non-colliding terrain backdrop beneath the streamed A01–A70
 * modules. The fine chunk surfaces remain the collision authority; this mesh keeps
 * the world visually continuous past the active detail window.
 */
export function createFallenSkyWorldFoundation(THREE, options = {}) {
  if (!THREE?.Group || !THREE?.PlaneGeometry || !THREE?.BoxGeometry || !THREE?.Mesh) {
    throw new TypeError("Pass the app's Three.js namespace to createFallenSkyWorldFoundation.");
  }

  const width = FALLEN_SKY_WORLD_ATLAS_DRAFT_INFO.extentMeters.width;
  const depth = FALLEN_SKY_WORLD_ATLAS_DRAFT_INFO.extentMeters.depth;
  const segments = Math.max(32, Math.min(1000, Math.trunc(Number(options.segments) || Math.ceil(width / 16))));
  const sampleDepth = Math.max(0, Number(options.renderDepth) || 0.08);
  const bedrockTop = Number.isFinite(Number(options.bedrockTop)) ? Number(options.bedrockTop) : -64;
  const bedrockThickness = Math.max(8, Number(options.bedrockThickness) || 64);
  const root = new THREE.Group();
  root.name = "FallenSky_ContinuousWorldFoundation";
  root.userData = {
    role: "world-foundation",
    collision: false,
    sampleStepMeters: width / segments,
    segments,
    extentMeters: { width, depth },
  };

  const bedrock = new THREE.Mesh(
    new THREE.BoxGeometry(width, bedrockThickness, depth),
    new THREE.MeshStandardMaterial({ color: "#40382f", roughness: 1, flatShading: true }),
  );
  bedrock.name = "fallen-sky-solid-bedrock";
  bedrock.position.y = bedrockTop - bedrockThickness / 2;
  bedrock.receiveShadow = false;
  bedrock.castShadow = false;
  bedrock.userData = { role: "world-foundation", collision: false };
  root.add(bedrock);

  const geometry = new THREE.PlaneGeometry(width, depth, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    positions.setY(index, sampleFallenSkyWorldDraftHeight(x, z) - sampleDepth);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();

  const colors = new Float32Array(positions.count * 3);
  const palette = makePalette(THREE);
  const rockLow = new THREE.Color("#625d55");
  const rockHigh = new THREE.Color("#978b79");
  const roadLow = new THREE.Color("#6b523b");
  const roadHigh = new THREE.Color("#a18156");
  const color = new THREE.Color();
  const shade = new THREE.Color();
  const normal = new THREE.Vector3();

  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    const y = positions.getY(index);
    const variation = clamp01(
      0.52 +
      0.25 * Math.sin(x * 0.047 + z * 0.012) * Math.cos(z * 0.039 - x * 0.009) +
      0.12 * Math.sin((x + z) * 0.12),
    );
    const weights = sampleFallenSkyWorldDraftBiomeWeights(x, z);
    color.setRGB(0, 0, 0);
    for (const [biome, weight] of Object.entries(weights)) {
      const colorsForBiome = palette[biome];
      if (!colorsForBiome || weight <= 0) continue;
      shade.copy(colorsForBiome[0]).lerp(colorsForBiome[1], variation);
      color.r += shade.r * weight;
      color.g += shade.g * weight;
      color.b += shade.b * weight;
    }

    normal.fromBufferAttribute(geometry.attributes.normal, index);
    const steepness = 1 - normal.y;
    const rockExposure = Math.min(
      0.78,
      0.42 * smoothstep(28, 76, y) + 0.62 * smoothstep(0.14, 0.46, steepness),
    );
    shade.copy(rockLow).lerp(rockHigh, variation);
    color.lerp(shade, rockExposure);

    const roadWeight = sampleFallenSkyWorldDraftRoadWeight(x, z) * 0.82;
    shade.copy(roadLow).lerp(roadHigh, variation);
    color.lerp(shade, roadWeight);
    colors.set([color.r, color.g, color.b], index * 3);
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const terrain = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      emissive: "#1a2116",
      emissiveIntensity: 0.28,
      roughness: 0.96,
      metalness: 0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    }),
  );
  terrain.name = "fallen-sky-far-biome-terrain";
  terrain.receiveShadow = false;
  terrain.castShadow = false;
  terrain.frustumCulled = true;
  terrain.userData = {
    role: "distant-world-terrain",
    collision: false,
    biomeSampled: true,
    mountainHeightfieldSampled: true,
    routeTintSampled: true,
  };
  root.add(terrain);

  let disposed = false;
  root.dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const object of [terrain, bedrock]) {
      if (object.parent) object.parent.remove(object);
      object.geometry?.dispose?.();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material?.dispose?.();
    }
    if (root.parent) root.parent.remove(root);
  };

  return root;
}
