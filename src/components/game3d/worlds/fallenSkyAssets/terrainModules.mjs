import { getFallenSkyAssetRecord } from "./catalog.mjs";
import { buildAdvancedFallenSkyModule } from "./advancedModules.mjs";
import { A51_DEFAULT_STATE } from "./owner/a51FenceGateSignpost.mjs";
import { A52_DEFAULT_STATE } from "./owner/a52StoneGateway.mjs";
import { A53_DEFAULT_STATE } from "./owner/a53TownHouse.mjs";
import { A54_DEFAULT_STATE } from "./owner/a54TownMarket.mjs";
import { A38_DEFAULT_PARAMS } from "./owner/a38RidgeSwitchback.mjs";
import { A39_DEFAULT_PARAMS } from "./owner/a39HighPlateau.mjs";
import { A55_DEFAULT_STATE } from "./owner/a55CivicLandmarks.mjs";
import { A56_DEFAULT_STATE } from "./owner/a56CaveEntrance.mjs";
import { A58_DEFAULT_STATE } from "./owner/a58CaveFloorSteps.mjs";
import { A59_DEFAULT_STATE } from "./owner/a59CaveFormations.mjs";
import { A60_DEFAULT_STATE } from "./owner/a60CaveLake.mjs";
import { A61_DEFAULT_STATE } from "./owner/a61HiddenChamber.mjs";
import { A62_DEFAULT_STATE } from "./owner/a62BossArena.mjs";
import { A63_DEFAULT_STATE } from "./owner/a63MoonSanctuary.mjs";
import { A64_DEFAULT_STATE } from "./owner/a64RitualRelic.mjs";

// Default seeds of the owner's ported modules (their pages' DEFAULT_STATE).
const OWNER_MODULE_DEFAULT_SEEDS = Object.freeze({ A38: A38_DEFAULT_PARAMS.seed, A39: A39_DEFAULT_PARAMS.seed, A51: A51_DEFAULT_STATE.seed, A52: A52_DEFAULT_STATE.seed, A53: A53_DEFAULT_STATE.seed, A54: A54_DEFAULT_STATE.seed, A55: A55_DEFAULT_STATE.seed, A56: A56_DEFAULT_STATE.seed, A58: A58_DEFAULT_STATE.seed, A59: A59_DEFAULT_STATE.seed, A60: A60_DEFAULT_STATE.seed, A61: A61_DEFAULT_STATE.seed, A62: A62_DEFAULT_STATE.seed, A63: A63_DEFAULT_STATE.seed, A64: A64_DEFAULT_STATE.seed });
import {
  sampleFallenSkyWorldDraftBiomeWeights,
  sampleFallenSkyWorldDraftHeight,
  sampleFallenSkyWorldDraftRoadWeight,
} from "./worldAtlasDraft.mjs";
import {
  applyTerrainSurfaceEditsToGeometry,
  normalizeTerrainSurfaceEdits,
  validateTerrainSurfaceEdits,
} from "./terrainSculpt.mjs";

const BUILT_MODULES = new Set(Array.from({ length: 70 }, (_, index) => "A" + String(index + 1).padStart(2, "0")));
const TILE = 4;
const clamp = (n, d, lo, hi) => Number.isFinite(Number(n)) ? Math.min(hi, Math.max(lo, Number(n))) : d;
const smoothstep = (edge0, edge1, value) => {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};
const copy = (value) => JSON.parse(JSON.stringify(value));

function randomFor(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let next = Math.imul(value ^ (value >>> 15), 1 | value);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, z, seed) {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return value - Math.floor(value);
}

function noise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x, z, seed, octaves = 3) {
  let value = 0, amplitude = 0.5, frequency = 1;
  for (let index = 0; index < octaves; index++) {
    value += amplitude * noise(x * frequency, z * frequency, seed + index * 19);
    frequency *= 2.02;
    amplitude *= 0.5;
  }
  return value;
}

function dimensions(record) {
  const d = record.sourceSpec?.dimensions || {};
  return {
    w: clamp(d.width ?? d.w, TILE, 0.1, 10000),
    d: clamp(d.depth ?? d.d, TILE, 0.1, 10000),
  };
}

function disposeGroup(group) {
  const geometries = new Set(), materials = new Set();
  group.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    list.forEach((material) => material && materials.add(material));
  });
  while (group.children.length) group.remove(group.children[group.children.length - 1]);
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}

function addMesh(THREE, render, collision, geometry, material, xyz, euler, collidable = false) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(xyz.x || 0, xyz.y || 0, xyz.z || 0);
  if (euler) mesh.rotation.set(euler.x || 0, euler.y || 0, euler.z || 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  render.add(mesh);
  if (collidable) {
    const proxy = new THREE.Mesh(geometry.clone(), new THREE.MeshBasicMaterial({
      colorWrite: false, depthWrite: false, transparent: true, opacity: 0, side: THREE.DoubleSide,
    }));
    proxy.position.copy(mesh.position);
    proxy.rotation.copy(mesh.rotation);
    proxy.scale.copy(mesh.scale);
    proxy.name = mesh.name + "_collider";
    proxy.userData.role = "collider";
    collision.add(proxy);
    COLLIDER_PROXY_OF.set(mesh, proxy);
  }
  return mesh;
}

// Render mesh -> its collision copy. Pieces are marked walkable after addMesh
// returns (slabs, planks, treads), so the copy's role is fixed in rebuild().
const COLLIDER_PROXY_OF = new WeakMap();

/** Collision copies of walkable pieces are ground, never walls. */
function markWalkableProxies(renderRoot) {
  renderRoot.traverse((object) => {
    const role = object.userData?.role;
    if (!object.isMesh || (role !== "walkable-surface" && role !== "walkable")) return;
    const proxy = COLLIDER_PROXY_OF.get(object);
    if (proxy && proxy.userData.role === "collider") proxy.userData.role = "walkable-collider";
  });
}

function makeRock(THREE, render, collision, seed, radius, colorA, colorB, scaleY = 0.72) {
  const geometry = new THREE.IcosahedronGeometry(radius, 1);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const low = new THREE.Color(colorA), high = new THREE.Color(colorB), color = new THREE.Color();
  const rng = randomFor(seed);
  const planes = [];
  for (let index = 0; index < 5; index++) {
    planes.push({
      normal: new THREE.Vector3(rng() - 0.5, rng() - 0.3, rng() - 0.5).normalize(),
      distance: radius * (0.55 + rng() * 0.35),
    });
  }
  for (let index = 0; index < positions.count; index++) {
    const vertex = new THREE.Vector3(positions.getX(index), positions.getY(index), positions.getZ(index));
    for (const plane of planes) {
      const projection = vertex.dot(plane.normal);
      if (projection > plane.distance) vertex.addScaledVector(plane.normal, plane.distance - projection);
    }
    vertex.y *= scaleY;
    positions.setXYZ(index, vertex.x, vertex.y, vertex.z);
    const shade = Math.min(1, Math.max(0,
      vertex.y / radius * 0.5 + 0.5 + (noise(vertex.x * 3, vertex.z * 3, seed) - 0.5) * 0.25));
    color.lerpColors(low, high, shade);
    colors.set([color.r, color.g, color.b], index * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = addMesh(THREE, render, collision, geometry,
    new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, flatShading: true }),
    { x: 0, y: 0, z: 0 }, null, true);
  mesh.userData.role = "obstacle";
  return mesh;
}

function makeGrassTuft(THREE, height, tipColor, rng) {
  const group = new THREE.Group();
  const material = createMaterial(THREE, tipColor, { side: THREE.DoubleSide });
  for (let index = 0; index < 6; index++) {
    const bladeHeight = height * (0.72 + rng() * 0.45);
    const geometry = new THREE.ConeGeometry(0.042, bladeHeight, 3);
    geometry.translate(0, bladeHeight / 2, 0);
    const angle = index / 6 * Math.PI * 2 + rng() * 0.35;
    const blade = new THREE.Mesh(geometry, material);
    blade.rotation.set(0.18 + rng() * 0.24, angle, (rng() - 0.5) * 0.22);
    blade.position.set(Math.cos(angle) * 0.04, 0, Math.sin(angle) * 0.04);
    blade.castShadow = true;
    group.add(blade);
  }
  group.userData.sway = true;
  return group;
}

function makeTree(THREE, seed, options = {}) {
  const rng = randomFor(seed), height = options.height || 3.4;
  const visual = new THREE.Group(), collision = new THREE.Group();
  const bark = createMaterial(THREE, options.bark || "#6b5340");
  const trunkGeometry = new THREE.CylinderGeometry(0.14, 0.28, height * 0.55, 7);
  trunkGeometry.translate(0, height * 0.275, 0);
  const trunk = addMesh(THREE, visual, collision, trunkGeometry, bark, { x: 0, y: 0, z: 0 },
    { z: (rng() - 0.5) * 0.14 }, true);
  trunk.name = "tree-trunk";
  for (let index = 0; index < 5; index++) {
    const angle = index / 5 * Math.PI * 2 + rng() * 0.4;
    const rootGeometry = new THREE.CylinderGeometry(0.04, 0.11, 0.78, 5);
    rootGeometry.rotateZ(Math.PI / 2.6);
    const root = addMesh(THREE, visual, collision, rootGeometry, bark,
      { x: Math.cos(angle) * 0.28, y: 0.12, z: Math.sin(angle) * 0.28 }, { y: -angle }, true);
    root.name = "tree-root";
  }
  if (!options.trunkOnly) {
    const dead = Boolean(options.dead), branchCount = dead ? 4 : 5;
    const foliage = ["#2f8f5b", "#4eb368", "#7ac75c", "#a8cf57"];
    for (let branch = 0; branch < branchCount; branch++) {
      const angle = branch / branchCount * Math.PI * 2 + rng() * 0.5;
      const length = (0.75 + rng() * 0.55) * (dead ? 0.9 : 1);
      const branchGeometry = new THREE.CylinderGeometry(0.035, 0.085, length, 5);
      branchGeometry.translate(0, length / 2, 0);
      const limb = addMesh(THREE, visual, collision, branchGeometry, bark,
        { x: 0, y: height * (0.38 + rng() * 0.18), z: 0 },
        { x: 0.5 + rng() * 0.45, y: angle, z: 0 }, false);
      if (!dead) {
        const tip = new THREE.Vector3(0, length, 0).applyEuler(limb.rotation).add(limb.position);
        const crownGeometry = new THREE.DodecahedronGeometry(0.62 + rng() * 0.32, 1);
        crownGeometry.scale(1.15, 0.78, 1.15);
        const crown = addMesh(THREE, visual, collision, crownGeometry,
          createMaterial(THREE, foliage[branch % foliage.length]), { x: tip.x, y: tip.y, z: tip.z }, null);
        crown.userData.sway = true;
      }
    }
    if (!dead) {
      const crown = addMesh(THREE, visual, collision, new THREE.DodecahedronGeometry(0.92, 1),
        createMaterial(THREE, "#4eb368"), { x: 0, y: height * 0.76, z: 0 }, null);
      crown.scale.set(1.15, 0.8, 1.15);
      crown.userData.sway = true;
    }
  }
  return { visual, collision };
}

function terrainGeometry(THREE, width, depth, segments, heightAt, colorAt, normalAt = null) {
  const geometry = new THREE.PlaneGeometry(width, depth, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i), y = heightAt(x, z);
    positions.setY(i, y);
    colorAt(x, y, z, color);
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (normalAt) {
    const normals = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const normal = normalAt(positions.getX(i), positions.getZ(i));
      normals.set([normal.x, normal.y, normal.z], i * 3);
    }
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  } else {
    geometry.computeVertexNormals();
  }
  return geometry;
}

function roadDistance(id, x, z) {
  if (id === "A02") return Math.abs(x - Math.pow((z + 2) / 4, 1.6) * 0.78);
  if (id === "A03") return Math.abs(x + Math.pow((z + 2) / 4, 1.6) * 0.78);
  if (id === "A04") return x > 0 ? Math.min(Math.abs(x), Math.abs(z)) : Math.abs(x);
  if (id === "A05") return Math.min(Math.abs(x), Math.abs(z));
  if (id === "A13") return x + 0.85;
  return Math.abs(x);
}

function createMaterial(THREE, color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.04, flatShading: true, ...options });
}

function buildModule(THREE, record, state, render, collision, sockets) {
  if (buildAdvancedFallenSkyModule(THREE, record, state, render, collision, sockets)) return;
  const id = record.uploadId, size = dimensions(record);
  const width = size.w;
  const depth = id === "A08" ? 4 : size.d;
  const halfW = width / 2, halfD = depth / 2;
  const seed = (state.seed + state.variation * 131) >>> 0;
  const rng = randomFor(seed);
  const segments = state.worldTerrainCell ? 32 : state.lod === "0" ? 28 : state.lod === "2" ? 8 : 16;
  const baseHeight = (x, z) => state.baseY
    + Math.cos(x / width * Math.PI) * Math.cos(z / depth * Math.PI) * state.relief
    - z / depth * state.slopeNS + x / width * state.slopeEW;
  const material = (color, options) => createMaterial(THREE, color, options);
  const addSurface = (heightAt, colorAt, name, normalAt = null) => {
    const geo = terrainGeometry(THREE, width, depth, segments, heightAt, colorAt, normalAt);
    const mesh = addMesh(THREE, render, collision, geo,
      material("#ffffff", { vertexColors: true, side: THREE.DoubleSide }), { x: 0, y: 0, z: 0 }, null, true);
    mesh.name = name;
    mesh.userData = { moduleId: id, role: "walkable-surface", sculptableSurface: true };
    const collider = collision.children[collision.children.length - 1];
    if (collider?.geometry) {
      collider.name = name + "-collision";
      collider.userData = { moduleId: id, role: "walkable-collider", sculptableSurface: true };
    }
    return mesh;
  };
  const greenA = new THREE.Color("#345e38"), greenB = new THREE.Color("#6ca150");
  const dirtA = new THREE.Color("#8c6a4a"), dirtB = new THREE.Color("#c7a473");

  if (state.worldTerrainCell) {
    const transform = state.transform || {};
    const scale = Math.max(0.01, Number(transform.scale) || 1);
    const originX = Number(transform.posX) || 0;
    const originY = Number(transform.posY) || 0;
    const originZ = Number(transform.posZ) || 0;
    const yaw = (Number(transform.rotY) || 0) * Math.PI / 180;
    const cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw);
    const worldXZ = (x, z) => ({
      x: originX + scale * (x * cosYaw + z * sinYaw),
      z: originZ + scale * (-x * sinYaw + z * cosYaw),
    });
    const heightAt = (x, z) => {
      const world = worldXZ(x, z);
      return (sampleFallenSkyWorldDraftHeight(world.x, world.z) - originY) / scale;
    };
    const normalAt = (x, z) => {
      const epsilon = 0.08;
      const slopeX = (heightAt(x + epsilon, z) - heightAt(x - epsilon, z)) / (2 * epsilon);
      const slopeZ = (heightAt(x, z + epsilon) - heightAt(x, z - epsilon)) / (2 * epsilon);
      return new THREE.Vector3(-slopeX, 1, -slopeZ).normalize();
    };
    const terrainPalette = {
      forest: [new THREE.Color("#4e793f"), new THREE.Color("#92b95b")],
      snow: [new THREE.Color("#a9c3c8"), new THREE.Color("#e5eeeb")],
      desert: [new THREE.Color("#a87443"), new THREE.Color("#e1bd82")],
      marsh: [new THREE.Color("#34594b"), new THREE.Color("#78936a")],
      ash: [new THREE.Color("#504344"), new THREE.Color("#91786b")],
    };
    const rockPalette = [new THREE.Color("#625d55"), new THREE.Color("#978b79")];
    const roadPalette = [new THREE.Color("#6b523b"), new THREE.Color("#a18156")];
    const shaded = new THREE.Color();
    addSurface(heightAt, (x, y, z, color) => {
      const world = worldXZ(x, z);
      const weights = sampleFallenSkyWorldDraftBiomeWeights(world.x, world.z);
      const variation = 0.38 + 0.26 * (0.5 + 0.5 * Math.sin(world.x * 0.047 + world.z * 0.012)
        * Math.cos(world.z * 0.039 - world.x * 0.009));
      color.setRGB(0, 0, 0);
      for (const [biome, weight] of Object.entries(weights)) {
        const [low, high] = terrainPalette[biome];
        shaded.copy(low).lerp(high, variation);
        color.r += shaded.r * weight;
        color.g += shaded.g * weight;
        color.b += shaded.b * weight;
      }
      const steepness = 1 - normalAt(x, z).y;
      const rockExposure = Math.min(0.78,
        0.42 * smoothstep(28, 76, sampleFallenSkyWorldDraftHeight(world.x, world.z))
        + 0.62 * smoothstep(0.14, 0.46, steepness));
      shaded.copy(rockPalette[0]).lerp(rockPalette[1], variation);
      color.lerp(shaded, rockExposure);
      const roadWeight = sampleFallenSkyWorldDraftRoadWeight(world.x, world.z) * 0.82;
      shaded.copy(roadPalette[0]).lerp(roadPalette[1], variation);
      color.lerp(shaded, roadWeight);
    }, "fallen-sky-continuous-biome-ground", normalAt);
    const foundation = new THREE.Mesh(
      new THREE.BoxGeometry(width, 64 / scale, depth),
      material("#38312b", { roughness: 1, side: THREE.DoubleSide }),
    );
    foundation.name = "fallen-sky-terrain-foundation";
    // A deep, flat substrate keeps the A37-carved terrain visually grounded.
    foundation.position.y = (-64 - originY) / scale;
    foundation.receiveShadow = true;
    foundation.userData = { moduleId: id, role: "terrain-foundation", collision: false };
    render.add(foundation);
  } else if (["A01","A02","A03","A04","A05","A13"].includes(id)) {
    const heightAt = (x, z) => {
      const distance = roadDistance(id, x, z);
      const w = 1.15 + (noise(x * 1.4, z * 1.4, seed) - 0.5) * 0.24;
      const rut = distance < w ? -0.055 * Math.exp(-Math.pow((distance - 0.45) / 0.22, 2)) : 0.04;
      return baseHeight(x, z) + rut;
    };
    addSurface(heightAt, (x, y, z, color) => {
      const n = noise(x * 1.6, z * 1.6, seed);
      const road = roadDistance(id, x, z) < 1.12 + (n - 0.5) * 0.28;
      color.lerpColors(road ? dirtA : greenA, road ? dirtB : greenB, n);
    }, id + "-walkable-surface");
    for (let i = 0; i < Math.floor(14 * state.density); i++) {
      const radius = 0.07 + rng() * 0.07;
      const rock = addMesh(THREE, render, collision, new THREE.IcosahedronGeometry(radius, 1),
        material(rng() > 0.5 ? "#8b8378" : "#b8ab98"),
        { x: (rng() - 0.5) * 3.4, y: 0.05, z: (rng() - 0.5) * 3.4 }, null);
      rock.scale.set(1 + rng() * 0.28, 0.55, 0.8 + rng() * 0.3);
      rock.rotation.y = rng() * Math.PI;
      rock.name = "roadside-rock";
      rock.userData = { moduleId: id, role: "scatter-prop" };
    }
  } else if (id === "A06" || id === "A07") {
    const brick = id === "A07";
    const floorColor = new THREE.Color(brick ? "#8e8275" : "#858d96");
    addSurface(baseHeight, (x, y, z, color) => color.copy(floorColor), id + "-walkable-surface");
    const cols = brick ? 7 : 5, rows = brick ? 11 : 5;
    const cellW = (width - 0.16) / cols, cellD = (depth - 0.16) / rows;
    const palette = brick ? ["#b55d42","#c9734e","#9c4b36","#bf8356"] : ["#9aa2aa","#828b94","#b2b9bf","#757e87"];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const x = -halfW + (col + 0.5) * cellW + (row % 2) * cellW * 0.42;
      const z = -halfD + (row + 0.5) * cellD;
      if (Math.abs(x) > halfW - 0.12) continue;
      const slab = addMesh(THREE, render, collision, new THREE.BoxGeometry(cellW * 0.9, 0.08, cellD * 0.88),
        material(palette[Math.floor(rng() * palette.length)]),
        { x, y: baseHeight(x, z) + 0.04 + (rng() - 0.5) * 0.015, z }, null, true);
      slab.name = "paving-slab";
      slab.userData = { moduleId: id, role: "walkable-surface" };
    }
  } else if (id === "A08") {
    const bridgeWidth = 2.4, length = 4, woods = ["#8c5f3c","#734d30","#a67a53","#966d48"];
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const plank = addMesh(THREE, render, collision, new THREE.BoxGeometry(bridgeWidth, 0.09, 0.28),
        material(woods[i % woods.length]),
        { x: 0, y: state.baseY + t * (0.72 + state.relief * 0.4) + 0.05, z: -length / 2 + t * length },
        { x: -0.17, y: 0, z: 0 }, true);
      plank.name = "bridge-deck-plank";
      plank.userData = { moduleId: id, role: "walkable-surface" };
    }
    const beam = material("#5c3c24");
    for (const side of [-1, 1]) {
      const rail = addMesh(THREE, render, collision, new THREE.BoxGeometry(0.1, 0.1, length + 0.15), beam,
        { x: side * (bridgeWidth / 2 - 0.12), y: state.baseY + 1.18, z: 0 }, { x: -0.17, y: 0, z: 0 }, true);
      rail.name = "bridge-rail";
      rail.userData = { moduleId: id, role: "obstacle" };
      for (let post = 0; post < 3; post++) {
        const t = post / 2;
        const support = addMesh(THREE, render, collision, new THREE.BoxGeometry(0.13, 1.05, 0.13), beam,
          { x: side * (bridgeWidth / 2 - 0.12), y: state.baseY + t * 0.72 + 0.5, z: -length / 2 + 0.25 + t * (length - 0.5) }, null, true);
        support.name = "bridge-rail-post";
      }
    }
  } else if (id === "A09") {
    const wood = material("#5a4231");
    const post = addMesh(THREE, render, collision, new THREE.CylinderGeometry(0.06, 0.09, 2.3, 6), wood,
      { x: 0, y: state.baseY + 1.15, z: 0 }, null, true);
    post.name = "lantern-post";
    const arm = addMesh(THREE, render, collision, new THREE.BoxGeometry(0.08, 0.08, 0.65), wood,
      { x: 0, y: state.baseY + 2.15, z: 0.28 }, null);
    arm.name = "lantern-arm";
    addMesh(THREE, render, collision, new THREE.ConeGeometry(0.22, 0.18, 4), material("#394047", { metalness: 0.5 }),
      { x: 0, y: state.baseY + 1.98, z: 0.52 }, null).name = "lantern-roof";
    addMesh(THREE, render, collision, new THREE.BoxGeometry(0.22, 0.28, 0.22),
      material("#ffdf88", { emissive: "#ffaa33", emissiveIntensity: 2.2, roughness: 0.3 }),
      { x: 0, y: state.baseY + 1.76, z: 0.52 }, null).name = "lantern-glass";
    const light = new THREE.PointLight(0xffbb55, 1.2, 5);
    light.position.set(0, state.baseY + 1.76, 0.52);
    light.name = "lantern-light";
    render.add(light);
  } else if (id === "A10") {
    const stone = material("#9aa1a8");
    for (const side of [-1, 1]) {
      addMesh(THREE, render, collision, new THREE.BoxGeometry(1.1, 0.4, 1.1), stone,
        { x: side * 1.75, y: state.baseY + 0.2, z: 0 }, null, true).name = "gateway-plinth";
      addMesh(THREE, render, collision, new THREE.BoxGeometry(0.82, 3, 0.82), stone,
        { x: side * 1.75, y: state.baseY + 1.9, z: 0 }, null, true).name = "gateway-column";
    }
    for (let i = 0; i < 7; i++) {
      const angle = i / 6 * Math.PI;
      addMesh(THREE, render, collision, new THREE.BoxGeometry(0.62, 0.52, 0.88), stone,
        { x: Math.cos(angle) * 1.75, y: state.baseY + 3.25 + Math.sin(angle) * 1.05, z: 0 },
        { z: angle - Math.PI / 2 }, true).name = "gateway-arch-block";
    }
  } else if (id === "A11") {
    const low = new THREE.Color("#47525e"), high = new THREE.Color("#80878f");
    const heightAt = (x, z) => baseHeight(x, z) - 0.16 * Math.exp(-(x*x + z*z) * 0.7)
      + (noise(x * 2, z * 2, seed) - 0.5) * 0.1;
    addSurface(heightAt, (x, y, z, color) => color.lerpColors(low, high, noise(x * 1.8, z * 1.8, seed)), "cave-floor-surface");
    const puddle = addMesh(THREE, render, collision, new THREE.CircleGeometry(1.05, 16),
      material("#2ea8b8", { roughness: 0.18, transparent: true, opacity: 0.82 }),
      { x: 0, y: baseHeight(0, 0) - 0.08, z: 0 }, { x: -Math.PI / 2 });
    puddle.name = "cave-puddle";
  } else if (id === "A12") {
    for (let i = 0; i < 6; i++) {
      const h = (i + 1) * 0.9144 / 6, tread = depth / 6;
      const step = addMesh(THREE, render, collision, new THREE.BoxGeometry(3.4, h, tread * 0.98),
        material("#707882"),
        { x: 0, y: state.baseY + h / 2, z: halfD - (i + 0.5) * tread }, null, true);
      step.name = "cave-stair-tread";
      step.userData = { moduleId: id, role: "walkable-surface" };
    }
  } else if (id === "A14" || id === "A15") {
    const lunar = id === "A15";
    const low = new THREE.Color(lunar ? "#133a47" : "#264a2b");
    const high = new THREE.Color(lunar ? "#286e7a" : "#4d7c3f");
    addSurface(baseHeight, (x, y, z, color) => color.lerpColors(low, high, fbm(x * 1.5, z * 1.5, seed)),
      id + "-walkable-surface");
    for (let i = 0; i < Math.floor(42 * state.density); i++) {
      const x = (rng() - 0.5) * 3.5, z = (rng() - 0.5) * 3.5;
      const tuft = makeGrassTuft(THREE, 0.32 + rng() * 0.22, lunar ? "#c9f0ff" : "#8fd462", rng);
      tuft.position.set(x, baseHeight(x, z), z);
      render.add(tuft);
    }
  } else if (id === "A16") {
    for (let i = 0; i < Math.floor(10 * state.density); i++) {
      const angle = rng() * Math.PI * 2, radius = rng() * 0.65;
      const tuft = makeGrassTuft(THREE, 0.45 + rng() * 0.25, "#8cd45e", rng);
      tuft.position.set(Math.cos(angle) * radius, state.baseY, Math.sin(angle) * radius);
      render.add(tuft);
    }
  } else if (id === "A17") {
    const mossGeometry = new THREE.SphereGeometry(1.1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    mossGeometry.scale(1.1, 0.24, 0.92);
    addMesh(THREE, render, collision, mossGeometry, material("#4b8f42"),
      { x: 0, y: state.baseY, z: 0 }, null, false).name = "moss-patch";
  } else if (id === "A18") {
    const palette = ["#2f8f5b", "#4eb368", "#83c959", "#b8d65a"];
    for (let i = 0; i < 6; i++) {
      const leaf = addMesh(THREE, render, collision, new THREE.DodecahedronGeometry(0.55 + rng() * 0.3, 1),
        material(palette[i % palette.length]),
        { x: (rng() - 0.5) * 1.1, y: state.baseY + 0.7 + rng() * 0.6, z: (rng() - 0.5) * 1.1 }, null);
      leaf.userData.sway = true;
    }
  } else if (id === "A19" || id === "A20") {
    const tree = makeTree(THREE, seed, { trunkOnly: id === "A19", height: id === "A19" ? 3.4 : 4.8 });
    tree.visual.position.y = state.baseY;
    tree.collision.position.y = state.baseY;
    render.add(tree.visual);
    collision.add(tree.collision);
  } else if (id === "A21") {
    addMesh(THREE, render, collision, new THREE.CylinderGeometry(0.12, 0.24, 1.8, 6), material("#594130"),
      { x: 0, y: state.baseY + 0.9, z: 0 }, null, true).name = "pine-trunk";
    for (let tier = 0; tier < 5; tier++) {
      const cone = addMesh(THREE, render, collision, new THREE.ConeGeometry(1.55 - tier * 0.26, 1.25 - tier * 0.1, 7),
        material(tier % 2 ? "#4b8a58" : "#36734b"),
        { x: 0, y: state.baseY + 1.45 + tier * 0.78, z: 0 }, null);
      cone.userData.sway = true;
    }
  } else if (id === "A22") {
    const log = addMesh(THREE, render, collision, new THREE.CylinderGeometry(0.24, 0.3, 3.1, 7), material("#7a6855"),
      { x: 0, y: state.baseY + 0.24, z: 0 }, { z: Math.PI / 2 }, true);
    log.name = "fallen-log";
    const snag = makeTree(THREE, seed + 5, { dead: true, height: 2.3, bark: "#8a7968" });
    snag.visual.position.set(-0.9, state.baseY, -0.5);
    snag.collision.position.copy(snag.visual.position);
    render.add(snag.visual);
    collision.add(snag.collision);
  } else if (id === "A23") {
    for (let i = 0; i < 4; i++) {
      const shrub = addMesh(THREE, render, collision, new THREE.DodecahedronGeometry(0.45 + rng() * 0.25, 1),
        material("#3b7d42"), { x: (rng() - 0.5) * 1.2, y: state.baseY + 0.28, z: (rng() - 0.5) * 1.2 }, null);
      shrub.scale.set(1.2, 0.75, 1.1);
      shrub.userData.sway = true;
    }
    for (let i = 0; i < 6; i++) {
      const angle = i / 6 * Math.PI * 2;
      const frond = addMesh(THREE, render, collision, new THREE.ConeGeometry(0.14, 0.95, 3), material("#6cb852"),
        { x: Math.cos(angle) * 0.55, y: state.baseY + 0.25, z: Math.sin(angle) * 0.55 },
        { x: 0.95, y: angle, z: 0 });
      frond.userData.sway = true;
    }
  } else if (id === "A24") {
    const flowerColors = ["#f2c94c", "#eb6b7b", "#a88beb", "#f7f3e3"];
    for (let i = 0; i < Math.floor(10 * state.density); i++) {
      const x = (rng() - 0.5) * 1.8, z = (rng() - 0.5) * 1.8;
      const stemHeight = 0.9 + rng() * 0.5;
      const stem = addMesh(THREE, render, collision, new THREE.CylinderGeometry(0.015, 0.02, stemHeight, 4),
        material("#4c8c42"), { x, y: state.baseY + stemHeight / 2, z }, null);
      stem.userData.sway = true;
      addMesh(THREE, render, collision, new THREE.OctahedronGeometry(0.09, 0),
        material(flowerColors[i % flowerColors.length]), { x, y: state.baseY + stemHeight, z }, null);
    }
  } else if (id === "A25" || id === "A26" || id === "A27") {
    const count = id === "A25" ? Math.floor(16 * state.density) : id === "A26" ? 5 : 2;
    for (let i = 0; i < count; i++) {
      const radius = id === "A25" ? 0.12 + rng() * 0.18 : id === "A26" ? 0.55 + rng() * 0.65 : i ? 1.05 : 1.15;
      const rock = makeRock(THREE, render, collision, seed + i * (id === "A27" ? 13 : 7),
        radius, id === "A27" ? "#707780" : id === "A26" ? "#646d75" : "#757d85",
        id === "A27" ? "#aeb5bd" : id === "A26" ? "#9aa3ab" : "#a6adb5",
        id === "A25" ? 0.6 : 0.85);
      if (id === "A27") {
        rock.position.set(i ? 0.68 : -0.62, state.baseY + (i ? 0.66 : 0.72), i ? 0.1 : 0);
        rock.rotation.z = i ? -0.18 : 0.14;
      } else {
        rock.position.set((rng() - 0.5) * (id === "A25" ? 2.2 : 1.8),
          state.baseY + radius * 0.45, (rng() - 0.5) * (id === "A25" ? 2.2 : 1.8));
      }
      rock.userData.moduleId = id;
    }
  } else if (id === "A28") {
    const geometry = terrainGeometry(THREE, width, depth, segments,
      (x, z) => Math.sin(z * 5) * 0.08 + (fbm(x * 1.5, z * 1.5, seed) - 0.5) * 0.65,
      (x, y, z, color) => color.lerpColors(new THREE.Color("#5a626b"), new THREE.Color("#979ea6"),
        0.5 + 0.5 * Math.sin(z * 4.5 + fbm(x, z, seed) * 2)));
    const wall = addMesh(THREE, render, collision, geometry, material("#ffffff", { vertexColors: true, side: THREE.DoubleSide }),
      { x: 0, y: state.baseY + 2, z: -0.5 }, { x: Math.PI / 2 }, true);
    wall.name = "strata-cliff-wall";
    wall.userData.role = "obstacle";
  } else if (id === "A29") {
    const heightAt = (x, z) => state.baseY + ((depth / 2 - z) / depth) * 1.45 + (fbm(x * 2, z * 2, seed) - 0.5) * 0.2;
    addSurface(heightAt, (x, y, z, color) => color.lerpColors(new THREE.Color("#6b6e73"), new THREE.Color("#9c968c"), fbm(x * 2, z * 2, seed)),
      "scree-slope-walkable-surface");
    for (let i = 0; i < Math.floor(18 * state.density); i++) {
      const x = (rng() - 0.5) * 3.4, z = (rng() - 0.5) * 3.4;
      const rock = makeRock(THREE, render, collision, seed + i, 0.14 + rng() * 0.18, "#6e7278", "#a39f98", 0.7);
      rock.position.set(x, heightAt(x, z) + 0.1, z);
    }
  } else if (["A30","A31","A32","A33","A34"].includes(id)) {
    const dune = id === "A31";
    const heightAt = (x, z) => baseHeight(x, z) + Math.sin(x * 7.5 + z * 2) * 0.025
      + (dune ? Math.sin(x / width * Math.PI) * 0.78 * Math.cos(z / depth * Math.PI * 0.7) : 0);
    addSurface(heightAt, (x, y, z, color) => color.lerpColors(new THREE.Color("#cfa165"), new THREE.Color("#f0dfb9"),
      Math.min(1, Math.max(0, fbm(x * 1.2, z * 1.2, seed) + (y - state.baseY) * 0.35))),
      "desert-walkable-surface");
    if (id === "A32") {
      const tree = makeTree(THREE, seed, { dead: true, height: 2.1, bark: "#b8a38a" });
      tree.visual.position.y = heightAt(0, 0) - 0.12;
      tree.collision.position.y = tree.visual.position.y;
      render.add(tree.visual); collision.add(tree.collision);
    } else if (id === "A33") {
      const rock = makeRock(THREE, render, collision, seed, 1.1, "#c2905b", "#e6c89c", 0.78);
      rock.position.set(0, heightAt(0, 0) + 0.52, 0);
    } else if (id === "A34") {
      for (let i = 0; i < 5; i++) {
        const x = (rng() - 0.5) * 2.8, z = (rng() - 0.5) * 2.8, radius = 0.14 + rng() * 0.18;
        const rock = makeRock(THREE, render, collision, seed + i * 11, radius, "#b88b5a", "#dfc298", 0.65);
        rock.position.set(x, heightAt(x, z) + radius * 0.35, z);
      }
    }
  } else if (id === "A35") {
    addSurface((x, z) => baseHeight(x, z) + (fbm(x * 2.2, z * 2.2, seed) - 0.5) * 0.18,
      (x, y, z, color) => color.lerpColors(new THREE.Color("#2b2826"), new THREE.Color("#5e534b"), fbm(x * 2, z * 2, seed)),
      "burned-land-walkable-surface");
    const ember = addMesh(THREE, render, collision, new THREE.SphereGeometry(0.18, 6, 6),
      material("#ff6622", { emissive: "#e63e00", emissiveIntensity: 1.8 }),
      { x: 0.3, y: baseHeight(0.3, -0.2) + 0.02, z: -0.2 }, null);
    ember.scale.set(2.2, 0.15, 1.5);
    ember.name = "ember-patch";
  } else if (id === "A36") {
    addSurface((x, z) => baseHeight(x, z) + Math.sin(x * 1.4) * 0.18 + (fbm(x * 1.5, z * 1.5, seed) - 0.5) * 0.16,
      (x, y, z, color) => color.lerpColors(new THREE.Color("#cbe2f2"), new THREE.Color("#f4f9fc"), fbm(x * 1.4, z * 1.4, seed)),
      "snow-ice-walkable-surface");
    const ice = addMesh(THREE, render, collision, new THREE.CircleGeometry(1.15, 14),
      material("#9ee4f5", { roughness: 0.15, transparent: true, opacity: 0.84 }),
      { x: -0.4, y: baseHeight(-0.4, 0.3) + 0.04, z: 0.3 }, { x: -Math.PI / 2 });
    ice.name = "ice-patch";
  }

  const edgeTypes = record.sourceSpec?.edgeTypes || {};
  const anchorPositions = [
    ["N", 0, state.baseY, -halfD], ["S", 0, state.baseY, halfD],
    ["E", halfW, state.baseY, 0], ["W", -halfW, state.baseY, 0],
  ];
  for (const [direction, x, y, z] of anchorPositions) {
    const edgeType = edgeTypes[direction];
    if (edgeType === "none") continue;
    const socket = new THREE.Object3D();
    socket.name = "socket-" + direction.toLowerCase();
    socket.position.set(x, y, z);
    socket.userData = { direction, edgeType: edgeType || "untyped" };
    sockets.add(socket);
  }
}

export function isFallenSkyTerrainModuleAvailable(uploadId) {
  return BUILT_MODULES.has(String(uploadId || "").toUpperCase());
}

export function createFallenSkyTerrainModule(THREE, uploadId, initialState = {}) {
  const id = String(uploadId || "").toUpperCase();
  const record = getFallenSkyAssetRecord(id);
  if (!THREE?.Group || !THREE?.Mesh || !THREE?.Box3) {
    throw new TypeError("Pass the app's Three.js namespace to createFallenSkyTerrainModule.");
  }
  if (!record.sourceAvailable && !record.promptDerived) throw new Error("Missing source for " + id + "; no geometry was fabricated.");
  if (!BUILT_MODULES.has(id)) throw new RangeError("No native Three.js adapter is registered for " + id + ".");

  const root = new THREE.Group();
  root.name = "FallenSky_" + id;
  root.userData = {
    moduleId: id,
    masterTargetsProposed: [...record.masterTargetsProposed],
    promptDerived: Boolean(record.promptDerived),
    editorControls: copy(record.editorControls || []),
    sourceProvenance: record.promptDerived ? record.promptSpec?.measurements : null,
  };
  const renderRoot = new THREE.Group();
  const colliderRoot = new THREE.Group();
  const socketRoot = new THREE.Group();
  renderRoot.name = id + "_render";
  colliderRoot.name = id + "_colliders";
  // Collision copies are read by raycasts and the blocker index only; drawing
  // them (colour and depth writes off) still cost one draw call each.
  colliderRoot.visible = false;
  socketRoot.name = id + "_sockets";
  root.add(renderRoot, colliderRoot, socketRoot);

  const defaults = {
    seed: record.sourceSpec?.seed ?? OWNER_MODULE_DEFAULT_SEEDS[id] ?? 1037, variation: 0, baseY: 0, relief: 0.18,
    slopeNS: 0, slopeEW: 0, density: 1, materialTint: "#ffffff", lod: "auto",
    surfaceEdits: [],
    ...(id === "A57" ? {
      width: 4, passageWidth: 4, height: 4, overhang: 0.5, ceilingCurve: 0.55,
      mineralLayers: 3, pigment: "#575b60",
    } : {}),
    transform: { posX: 0, posY: 0, posZ: 0, rotY: 0, scale: 1 },
  };
  let state;
  let disposed = false;

  function normalize(patch) {
    const merged = { ...defaults, ...(state || {}), ...patch };
    merged.transform = { ...defaults.transform, ...(state?.transform || {}), ...(patch.transform || {}) };
    merged.seed = Math.trunc(clamp(merged.seed, 1037, 0, 0xffffffff)) >>> 0;
    merged.variation = Math.trunc(clamp(merged.variation, 0, -100000, 100000));
    merged.baseY = clamp(merged.baseY, 0, -10000, 10000);
    merged.relief = clamp(merged.relief, 0.18, 0, 20);
    merged.slopeNS = clamp(merged.slopeNS, 0, -10, 10);
    merged.slopeEW = clamp(merged.slopeEW, 0, -10, 10);
    merged.density = clamp(merged.density, 1, 0, 4);
    merged.materialTint = /^#[0-9a-f]{6}$/i.test(String(merged.materialTint)) ? String(merged.materialTint) : "#ffffff";
    merged.lod = ["auto","0","1","2"].includes(String(merged.lod)) ? String(merged.lod) : "auto";
    merged.surfaceEdits = normalizeTerrainSurfaceEdits(merged.surfaceEdits || []);
    if (id === "A57") {
      merged.width = clamp(merged.width, 4, 2, 8);
      merged.passageWidth = clamp(merged.passageWidth, 4, 3, 6);
      merged.height = clamp(merged.height, 4, 3, 6);
      merged.overhang = clamp(merged.overhang, 0.5, 0, 1.5);
      merged.ceilingCurve = clamp(merged.ceilingCurve, 0.55, 0, 1.5);
      merged.mineralLayers = Math.round(clamp(merged.mineralLayers, 3, 0, 8));
      merged.pigment = /^#[0-9a-f]{6}$/i.test(String(merged.pigment)) ? String(merged.pigment) : "#575b60";
    }
    for (const [key, fallback] of Object.entries(defaults.transform)) {
      merged.transform[key] = clamp(merged.transform[key], fallback, key === "scale" ? 0.01 : -100000, 100000);
    }
    return merged;
  }

  function validateA57(patch = {}) {
    if (id !== "A57") return { valid: true, errors: [], warnings: [] };
    const candidate = { ...defaults, ...(state || {}), ...(patch || {}) };
    const errors = [];
    const range = (key, min, max, label) => {
      const value = Number(candidate[key]);
      if (!Number.isFinite(value) || value < min || value > max) {
        errors.push(label + " must be between " + min + " and " + max + ".");
      }
    };
    range("width", 2, 8, "Module length");
    range("passageWidth", 3, 6, "Passage width");
    range("height", 3, 6, "Edge clearance");
    range("overhang", 0, 1.5, "Roof overhang");
    range("ceilingCurve", 0, 1.5, "Ceiling rise");
    range("mineralLayers", 0, 8, "Mineral layers");
    if (!Number.isInteger(Number(candidate.mineralLayers))) errors.push("Mineral layers must be a whole number.");
    if (Number(candidate.height) + Number(candidate.ceilingCurve) > 6) {
      errors.push("Edge clearance plus ceiling rise cannot exceed the proposed 6 m passage-clearance limit.");
    }
    if (patch && Object.prototype.hasOwnProperty.call(patch, "anchors")) {
      errors.push("A57 seam and story anchors are protected; edit geometry around them instead.");
    }
    if (!/^#[0-9a-f]{6}$/i.test(String(candidate.pigment))) errors.push("Surface pigment must be a six-digit hex color.");
    return {
      valid: errors.length === 0,
      errors,
      warnings: record.promptDerived ? ["Built from the A57 design prompt because the HTML source was not located."] : [],
    };
  }

  function validate(patch = {}) {
    const moduleValidation = validateA57(patch);
    const surfaceEdits = Object.prototype.hasOwnProperty.call(patch, "surfaceEdits")
      ? patch.surfaceEdits
      : state?.surfaceEdits || defaults.surfaceEdits;
    const sculptValidation = validateTerrainSurfaceEdits(surfaceEdits);
    return {
      valid: moduleValidation.valid && sculptValidation.valid,
      errors: [...moduleValidation.errors, ...sculptValidation.errors],
      warnings: moduleValidation.warnings,
    };
  }

  function rebuild() {
    disposeGroup(renderRoot);
    disposeGroup(colliderRoot);
    disposeGroup(socketRoot);
    buildModule(THREE, record, state, renderRoot, colliderRoot, socketRoot);
    markWalkableProxies(renderRoot);
    for (const surfaceRoot of [renderRoot, colliderRoot]) {
      surfaceRoot.traverse((object) => {
        if (object.isMesh && object.userData?.sculptableSurface) {
          applyTerrainSurfaceEditsToGeometry(object.geometry, state.surfaceEdits);
        }
      });
    }
    const preparedMaterials = new Set();
    const tintColor = new THREE.Color(state.materialTint);
    renderRoot.traverse((object) => {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material || preparedMaterials.has(material)) continue;
        preparedMaterials.add(material);
        if (material.userData?.modulePigment && state.pigment) material.color.set(state.pigment);
        material.userData.fallenSkyBaseColor = material.color?.clone?.() || null;
        if (material.userData.fallenSkyBaseColor) material.color.copy(material.userData.fallenSkyBaseColor).multiply(tintColor);
      }
    });
    root.position.set(state.transform.posX, state.transform.posY, state.transform.posZ);
    root.rotation.y = state.transform.rotY * Math.PI / 180;
    root.scale.setScalar(state.transform.scale);
    root.userData.state = copy(state);
  }

  const handle = {
    root, renderRoot, colliderRoot,
    get state() { return copy(state); },
    update(patch = {}) {
      if (disposed) throw new Error("Cannot update a disposed Fallen Sky module.");
      const validation = validate(patch);
      if (!validation.valid) throw new RangeError("Invalid " + id + " edit: " + validation.errors.join(" "));
      const patchKeys = Object.keys(patch);
      state = normalize(patch);
      const materialOnlyEdit = patchKeys.length > 0 && patchKeys.every((key) =>
        key === "materialTint" || (id === "A57" && key === "pigment"));
      if (materialOnlyEdit) {
        const preparedMaterials = new Set();
        const tintColor = new THREE.Color(state.materialTint);
        renderRoot.traverse((object) => {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            if (!material || preparedMaterials.has(material)) continue;
            preparedMaterials.add(material);
            if (id === "A57" && patchKeys.includes("pigment") && material.userData?.modulePigment) {
              material.userData.fallenSkyBaseColor = new THREE.Color(state.pigment);
            }
            const baseColor = material.userData.fallenSkyBaseColor || material.color?.clone?.();
            if (baseColor && material.color) material.color.copy(baseColor).multiply(tintColor);
          }
        });
        root.userData.state = copy(state);
        return handle;
      }
      rebuild();
      return handle;
    },
    getEditorControls() { return copy(record.editorControls || []); },
    getValidation(patch = {}) { return validate(patch); },
    reset() { return handle.update(copy(defaults)); },
    saveAsVariant(name) {
      const safeName = String(name || "A57 variant").trim().slice(0, 80);
      return { ...handle.serialize(), variantName: safeName };
    },
    serialize() { return { schemaVersion: 1, uploadId: id, state: copy(state) }; },
    restore(snapshot) {
      if (!snapshot || snapshot.schemaVersion !== 1 || String(snapshot.uploadId).toUpperCase() !== id) {
        throw new TypeError("Serialized state does not match module " + id + ".");
      }
      return handle.update(snapshot.state || {});
    },
    getBounds() {
      if (disposed) throw new Error("Cannot query a disposed Fallen Sky module.");
      root.updateWorldMatrix(true, true);
      return new THREE.Box3().setFromObject(renderRoot);
    },
    getAnchors() {
      if (disposed) throw new Error("Cannot query a disposed Fallen Sky module.");
      root.updateWorldMatrix(true, true);
      return socketRoot.children.map((socket) => ({
        name: socket.name, direction: socket.userData.direction, edgeType: socket.userData.edgeType,
        locked: Boolean(socket.userData.locked), promptDerived: Boolean(socket.userData.promptDerived),
        role: socket.userData.role || null,
        position: root.localToWorld(socket.position.clone()),
      }));
    },
    getCollider() {
      if (disposed) throw new Error("Cannot query a disposed Fallen Sky module.");
      return colliderRoot;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeGroup(renderRoot);
      disposeGroup(colliderRoot);
      disposeGroup(socketRoot);
      if (root.parent) root.parent.remove(root);
    },
  };
  const initialValidation = validate(initialState);
  if (!initialValidation.valid) throw new RangeError("Invalid " + id + " initial state: " + initialValidation.errors.join(" "));
  state = normalize(initialState);
  rebuild();
  return handle;
}

