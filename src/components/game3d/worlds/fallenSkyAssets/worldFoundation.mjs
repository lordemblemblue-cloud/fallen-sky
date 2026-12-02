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
    forest: [new THREE.Color("#6f9257"), new THREE.Color("#b6c784")],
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
function buildDistantForestSilhouettes(THREE) {
  const half = FALLEN_SKY_WORLD_ATLAS_DRAFT_INFO.extentMeters.width / 2;
  const spacing = 64;
  const candidates = { pine: [], broadleaf: [] };
  const hash = (x, z, salt) => {
    const value = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453123;
    return value - Math.floor(value);
  };

  for (let iz = 0; iz < half * 2 / spacing; iz++) {
    for (let ix = 0; ix < half * 2 / spacing; ix++) {
      const x = -half + spacing / 2 + ix * spacing;
      const z = -half + spacing / 2 + iz * spacing;
      const forestWeight = sampleFallenSkyWorldDraftBiomeWeights(x, z).forest;
      if (forestWeight < 0.62 || hash(ix, iz, 1201) > 0.58) continue;
      const treeX = x + (hash(ix, iz, 1202) - 0.5) * 38;
      const treeZ = z + (hash(ix, iz, 1203) - 0.5) * 38;
      if (Math.hypot(treeX, treeZ) < 280) continue;
      if (sampleFallenSkyWorldDraftRoadWeight(treeX, treeZ) > 0.16) continue;
      if (Math.abs(treeZ - (180 - treeX * 0.45)) < 28) continue;

      const style = hash(ix, iz, 1204) < 0.62 ? "pine" : "broadleaf";
      candidates[style].push({
        x: treeX,
        y: sampleFallenSkyWorldDraftHeight(treeX, treeZ),
        z: treeZ,
        height: 6.5 + hash(ix, iz, 1205) * 6.5,
        width: 2.4 + hash(ix, iz, 1206) * 2,
        yaw: hash(ix, iz, 1207) * Math.PI * 2,
        shade: hash(ix, iz, 1208),
      });
    }
  }

  const trunkGeometry = new THREE.CylinderGeometry(0.18, 0.28, 1, 5);
  const pineGeometry = new THREE.ConeGeometry(1, 1, 5, 1);
  pineGeometry.translate(0, 0.5, 0);
  const broadleafGeometry = new THREE.DodecahedronGeometry(1, 0);
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: "#624b37", roughness: 1 });
  const foliageMaterial = new THREE.MeshStandardMaterial({
    color: "#ffffff", roughness: 1, flatShading: true,
    emissive: "#11160f", emissiveIntensity: 0.14,
  });
  const dummy = new THREE.Object3D();

  function makeBatch(items, geometry, material, name, transform) {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.name = name;
    mesh.userData = { role: "distant-forest-lod", collision: false, sourceModules: ["A20", "A21"] };
    mesh.frustumCulled = true;
    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      transform(dummy, item);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      if (material === foliageMaterial) {
        const hue = item.shade < 0.62 ? 0.28 : 0.31;
        const foliage = new THREE.Color().setHSL(hue, 0.34, 0.3 + item.shade * 0.1);
        mesh.setColorAt(index, foliage);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  }

  const trunks = makeBatch(candidates.pine.concat(candidates.broadleaf), trunkGeometry, trunkMaterial,
    "fallen-sky-A20-A21-distant-tree-trunks", (object, item) => {
      object.position.set(item.x, item.y + item.height * 0.2, item.z);
      object.rotation.set(0, item.yaw, 0);
      object.scale.set(item.width * 0.11, item.height * 0.4, item.width * 0.11);
    });
  const pines = makeBatch(candidates.pine, pineGeometry, foliageMaterial,
    "fallen-sky-A21-distant-pine-canopies", (object, item) => {
      object.position.set(item.x, item.y + item.height * 0.38, item.z);
      object.rotation.set(0, item.yaw, 0);
      object.scale.set(item.width * 0.55, item.height * 0.64, item.width * 0.55);
    });
  const broadleaf = makeBatch(candidates.broadleaf, broadleafGeometry, foliageMaterial,
    "fallen-sky-A20-distant-broadleaf-canopies", (object, item) => {
      object.position.set(item.x, item.y + item.height * 0.68, item.z);
      object.rotation.set(0, item.yaw, 0);
      object.scale.set(item.width * 0.53, item.height * 0.34, item.width * 0.53);
    });
  return [trunks, pines, broadleaf].filter(Boolean);
}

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
  const rockLow = new THREE.Color("#79776c");
  const rockHigh = new THREE.Color("#c0b69e");
  const alpineLow = new THREE.Color("#92968b");
  const alpineHigh = new THREE.Color("#d0d0c3");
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
    const alpineExposure = smoothstep(52, 108, y) * (0.22 + steepness * 0.36);
    shade.copy(alpineLow).lerp(alpineHigh, variation);
    color.lerp(shade, alpineExposure);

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
      emissive: "#263522",
      emissiveIntensity: 0.38,
      roughness: 0.96,
      metalness: 0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    }),
  );
  terrain.name = "fallen-sky-far-biome-terrain";
  terrain.receiveShadow = true;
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
  const distantForestMeshes = buildDistantForestSilhouettes(THREE);
  for (const mesh of distantForestMeshes) root.add(mesh);

  let disposed = false;
  root.dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const object of [...root.children]) {
      if (object.parent) object.parent.remove(object);
      object.geometry?.dispose?.();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material?.dispose?.();
    }
    if (root.parent) root.parent.remove(root);
  };

  return root;
}
