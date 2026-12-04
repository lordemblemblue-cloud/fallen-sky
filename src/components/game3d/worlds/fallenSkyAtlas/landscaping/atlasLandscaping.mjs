// Landscaping of the Fallen Sky atlas with the owner's two pages (owner, 2026-12-03: "These trees belong in
// their respective environments. Two types of trees for each type of environment. They're supposed to be
// able to be affected by like snow and other things of that nature. ... You should also put landscaping
// in its own as well. We have the trees. The trees can go with landscaping."):
//   - the six botanical specimens (ownerBotanicalTrees.mjs, generated from their page) by biome:
//     split dead snag + scrub acacia in the desert, sumi-e oak + sakura in the grass, tree snowman +
//     alpine pine in the snow;
//   - FloraForge's plants (ownerFloraForge.mjs) in clusters, and its curated garden (stone pavement path
//     and plant beds) beside the roads.
// Each species is baked once per detail level and drawn as one instanced mesh per material. The pages'
// motion (wind sway, snow load and droop, snapping and regrowth, petal drift, plant spring and flutter,
// snowfall, seeds) follows their own numbers, cited where applied.
//
// Budget (the world's: about 500 draw calls and 1.5 M triangles): the page trees are 12k-58k triangles each,
// so only the nearest stand as written; the reductions are listed in LANDSCAPE_TREE_LODS and in
// docs/game3d/modular-map/LANDSCAPING_20261203.md.
import { createOwnerBotanicalTrees } from "./ownerBotanicalTrees.mjs";
import { createOwnerFloraForge } from "./ownerFloraForge.mjs";
import { bakeOwnerTree, bakeOwnerPlant, bakeOwnerTile, branchSubset } from "./landscapeBake.mjs";
import { LANDSCAPE_UNIFORMS, treeMotionMaterial, plantMotionMaterial } from "./landscapeMotion.mjs";
import {
  OWNER_TREE_SPECIES, ROAD_HALF_WIDTH, atlasBiomeAt, atlasTownFootprints, createPieceIndex, createRoadIndex,
  ownerGardenSites, ownerPlantSites, ownerTreeSites,
} from "./landscapePlacement.mjs";

/** ?landscaping=0 in the address leaves the atlas as the page built it (generic trees and all). */
export function isAtlasLandscapingEnabled(search = globalThis.location?.search || "") {
  return !/(?:^|[?&])landscaping=0(?:&|$)/.test(String(search));
}

// Detail levels of the owner's trees. "near" is the page as written. The others lower only what the
// budget forces (the page's knobs; ownerBotanicalTrees.mjs DETAIL):
//   mid: wood and snow-mantle segments halved, a quarter of the leaf cards at twice the size (the same
//        leaf area), one quad per card instead of 2 x 2, no buried root system;
//   far: wood and mantle segments a quarter (at least 5 round, 2 along), a twentieth of the leaf cards at
//        4.5 x the size, no roots, ink outline, branch collars or second/third-order twigs.
// Each level also has a triangle cap: trees are taken nearest first, and one that would pass its level's
// cap is drawn at the next level (past the far cap, the farthest trees are not drawn).
export const LANDSCAPE_TREE_LODS = Object.freeze([
  Object.freeze({ name: "near", radius: 44, maxTriangles: 180000, detail: Object.freeze({}) }),
  Object.freeze({ name: "mid", radius: 150, maxTriangles: 300000, detail: Object.freeze({ segments: 0.5, leaves: 0.25, leafScale: 2, leafSegments: 1, roots: false }) }),
  Object.freeze({ name: "far", radius: 420, maxTriangles: 220000, detail: Object.freeze({ segments: 0.25, leaves: 0.05, leafScale: 4.5, leafSegments: 1, roots: false, outline: false, collars: false, subBranches: false }) }),
]);
export const LANDSCAPE_PLANT_RADIUS = 96;   // plants and gardens are drawn within this distance
export const LANDSCAPE_REASSIGN_METERS = 10; // detail levels are re-picked after the player moves this far
const SAKURA = 3;
const PETALS_PER_SAKURA = 42;   // the page's drifting petals per sakura
const PETAL_TREES = 8;          // the nearest sakuras that drift petals
const SNOW_COUNT = 650;         // the page's snowfall points
const PARTICLE_MAX = 180;       // FloraForge's pollen / seed pool

// The pages' defaults (their sliders): trees windStrength 0.35, snowRate 0.65; plants windSpeed 0.38,
// windDirDeg 35, gustTurbulence 0.45, stiffnessMult 1.
export const LANDSCAPE_WEATHER_DEFAULTS = Object.freeze({ treeWind: 0.35, snow: 0.65, plantWind: 0.38, windDirDeg: 35, gust: 0.45 });

/**
 * The weather the landscaping reads each frame: options.weather() or the shared
 * globalThis.__fallenSkyAtlasWeather = { wind 0..1, snow 0..1, windDirDeg } (the storms session's state; see
 * the hand-over note). Missing values fall back to the pages' defaults.
 */
export function readLandscapeWeather(source) {
  const w = (typeof source === "function" ? source() : source) || globalThis.__fallenSkyAtlasWeather || null;
  const num = (v, d) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
  const D = LANDSCAPE_WEATHER_DEFAULTS;
  return {
    treeWind: num(w?.wind, D.treeWind), plantWind: num(w?.wind, D.plantWind), snow: num(w?.snow, D.snow),
    windDirDeg: Number.isFinite(w?.windDirDeg) ? w.windDirDeg : D.windDirDeg, gust: D.gust,
  };
}

/**
 * The atlas's own scatter on and around the roads (owner question 3 of the atlas doc, decided here):
 *   - its 1,100 generic trees (a 5-sided trunk and a dodecahedron crown) are replaced by the owner's six
 *     trees, which take their sites (landscapePlacement.ownerTreeSites);
 *   - every other scatter piece (rocks, bushes, flowers, meadow grass) whose footprint reaches onto a
 *     road is taken out; the rest stay as the page placed them.
 * Runs before the atlas runtime indexes the solid scatter, so removed rocks and trunks never collide.
 */
export function clearAtlasScatter(THREE, world, roads) {
  const report = { genericTreesHidden: 0, removedFromRoads: {} };
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const mesh of world.scatterGroup.children) {
    if (!mesh.isInstancedMesh) continue;
    const g = mesh.geometry, t = g.type, par = g.parameters || {};
    const genericTrunk = t === "CylinderGeometry" && par.height === 4.2;
    const genericCrown = t === "DodecahedronGeometry" && par.radius === 2.9;
    if (genericTrunk || genericCrown) {
      if (genericTrunk) report.genericTreesHidden = mesh.count;
      mesh.count = 0;
      mesh.visible = false;
      continue;
    }
    if (t === "CylinderGeometry") continue; // bamboo (MAP39 terrace, off the roads)
    if (!g.boundingSphere) g.computeBoundingSphere();
    const r0 = g.boundingSphere.radius;
    let kept = 0, removed = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      m.decompose(p, q, s);
      const reach = r0 * Math.max(s.x, s.z);
      if (roads.distance(p.x, p.z, 12) < ROAD_HALF_WIDTH + reach && s.x > 0.01) { removed++; continue; }
      if (kept !== i) mesh.setMatrixAt(kept, m);
      kept++;
    }
    if (removed) {
      mesh.count = kept;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null;
      report.removedFromRoads[mesh.geometry === world.SHARED_CARVED_ROCK_GEO ? "rocks" : t.replace("Geometry", "").toLowerCase() + ":" + mesh.material.color.getHexString()] = removed;
    }
  }
  return report;
}

function makeInstanced(THREE, geometry, material, capacity, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, capacity));
  mesh.count = 0;
  mesh.name = name;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; // instances move with the player; the whole set is near the camera
  mesh.userData.role = "decoration";
  return mesh;
}

function treeDepthMaterial(THREE, source, patched) {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: source.map || null, alphaTest: source.alphaTest || 0, side: source.side });
  depth.onBeforeCompile = patched.onBeforeCompile;
  depth.customProgramCacheKey = () => "atlas-landscape-tree-depth";
  return depth;
}

/**
 * Builds the landscaping into world.root. Call before the atlas runtime indexes its solid pieces.
 * options: document (canvas factory), weather (function or object), getPlayerPosition (() => {x,y,z}),
 *          towns (published town footprints [{x, z, w, d}]), random (for snapping and petals; Math.random).
 */
export function createAtlasLandscaping(THREE, world, options = {}) {
  const random = options.random || Math.random;
  const root = new THREE.Group();
  root.name = "FallenSky_AtlasLandscaping";
  world.root.add(root);

  // ---- where things stand
  const roads = createRoadIndex(world);
  const scatter = clearAtlasScatter(THREE, world, roads);
  const pieces = createPieceIndex(THREE, world);
  const towns = atlasTownFootprints(world, options.towns);
  const placement = ownerTreeSites(world, { roads, pieces, towns });
  const treeSites = placement.sites;
  const plantSites = ownerPlantSites(world, { roads, pieces, towns });
  const gardenSites = ownerGardenSites(world, { roads, pieces, towns });

  // ---- the owner's trees, baked per species and detail level
  const kit = createOwnerBotanicalTrees(THREE, { document: options.document });
  const motionMaterials = new Map();
  const motionMaterialFor = (material) => {
    if (!motionMaterials.has(material)) {
      const patched = treeMotionMaterial(material);
      patched.userData.depth = treeDepthMaterial(THREE, material, patched);
      motionMaterials.set(material, patched);
    }
    return motionMaterials.get(material);
  };
  const capacityOf = OWNER_TREE_SPECIES.map((sp) => treeSites.filter((s) => s.species === sp.index).length);
  const species = OWNER_TREE_SPECIES.map((sp) => {
    const lods = LANDSCAPE_TREE_LODS.map((lod) => {
      const baked = bakeOwnerTree(THREE, kit.build(sp.index, lod.detail));
      const capacity = capacityOf[sp.index];
      const treeAttr = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 4), 4);
      treeAttr.setUsage(THREE.DynamicDrawUsage);
      const meshes = baked.parts.map((part, i) => {
        part.geometry.setAttribute("aLsTree", treeAttr);
        const material = motionMaterialFor(part.material);
        const mesh = makeInstanced(THREE, part.geometry, material, capacity, `atlas-tree-${sp.key}-${lod.name}-${i}`);
        mesh.customDepthMaterial = material.userData.depth;
        mesh.castShadow = lod.name !== "far";
        mesh.receiveShadow = true;
        root.add(mesh);
        return mesh;
      });
      return { lod, baked, meshes, treeAttr, plainMaterials: baked.parts.map((p) => p.material) };
    });
    return { ...sp, lods, triangles: lods.map((l) => l.baked.triangles), branches: lods[0].baked.branches };
  });

  // ---- FloraForge
  const flora = createOwnerFloraForge(THREE, { document: options.document });
  const plantMotion = new Map();
  const plantMaterialFor = (material) => {
    if (!plantMotion.has(material)) plantMotion.set(material, plantMotionMaterial(material));
    return plantMotion.get(material);
  };
  flora.populateCuratedGarden();
  const gardenLayout = flora.gardenPlants.map((p) => ({ species: p.speciesId, x: p.root.position.x, z: p.root.position.z, scale: p.baseScale, rotY: p.root.rotation.y }));
  const gardenTiles = flora.gardenPavements.map((t) => ({ x: t.position.x, z: t.position.z, rotY: t.rotation.y, scale: t.scale.x }));
  // Garden plants and cluster plants are one list of plant instances in the world.
  const allPlants = [...plantSites];
  for (const g of gardenSites) {
    const c = Math.cos(g.rotY), s = Math.sin(g.rotY);
    for (const p of gardenLayout) {
      const x = g.x + p.x * c + p.z * s, z = g.z - p.x * s + p.z * c;
      allPlants.push({ species: p.species, x, z, y: world.getTerrainHeight(x, z), scale: p.scale, rotY: p.rotY + g.rotY, garden: true });
    }
  }
  const plantCapacity = new Array(flora.SPECIES_LIST.length).fill(0);
  allPlants.forEach((p) => { plantCapacity[p.species]++; });
  const plantSpecies = flora.SPECIES_LIST.filter((m) => !m.isPavement).map((meta) => {
    const plant = flora.buildPlantSpecies(meta.id);
    const baked = bakeOwnerPlant(THREE, plant);
    const capacity = plantCapacity[meta.id];
    const instAttr = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 4), 4);
    const yawAttr = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 2), 2);
    instAttr.setUsage(THREE.DynamicDrawUsage); yawAttr.setUsage(THREE.DynamicDrawUsage);
    const meshes = baked.parts.map((part, i) => {
      part.geometry.setAttribute("aLsPlantInst", instAttr);
      part.geometry.setAttribute("aLsPlantYaw", yawAttr);
      const mesh = makeInstanced(THREE, part.geometry, plantMaterialFor(part.material), capacity, `atlas-plant-${meta.id}-${i}`);
      mesh.castShadow = false; // the page's plants cast shadows; dropped for the budget (one shadow pass per mesh)
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    });
    return { meta, baked, meshes, instAttr, yawAttr, triangles: baked.triangles };
  });

  // Stone pavement tiles (one instanced mesh for every garden) and an unseen floor per garden to walk on.
  const tileBaked = bakeOwnerTile(THREE, flora.createBeveledStoneTile(0, 0, 0, 1));
  const tileMatrices = [];
  const gardenFloors = [];
  const dummy = new THREE.Object3D();
  for (const g of gardenSites) {
    const c = Math.cos(g.rotY), s = Math.sin(g.rotY);
    const floorParts = [];
    for (const t of gardenTiles) {
      const x = g.x + t.x * c + t.z * s, z = g.z - t.x * s + t.z * c;
      dummy.position.set(x, world.getTerrainHeight(x, z) - 0.03, z);
      dummy.rotation.set(0, t.rotY + g.rotY, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      tileMatrices.push(dummy.matrix.clone());
      for (const part of tileBaked.parts) floorParts.push(part.geometry.clone().applyMatrix4(dummy.matrix));
    }
    if (floorParts.length) {
      const floorGeo = floorParts.length === 1 ? floorParts[0] : mergeSimple(THREE, floorParts);
      const floor = new THREE.Mesh(floorGeo, new THREE.MeshBasicMaterial({ visible: false }));
      floor.name = "atlas-garden-path";
      floor.visible = false;
      floor.userData.role = "walkable-surface";
      floor.userData.ownerInstanceId = "atlas:garden";
      root.add(floor);
      floor.updateMatrixWorld(true);
      gardenFloors.push(floor);
    }
  }
  const tileMeshes = tileBaked.parts.map((part, i) => {
    const mesh = makeInstanced(THREE, part.geometry, part.material, tileMatrices.length, `atlas-garden-tiles-${i}`);
    tileMatrices.forEach((m, k) => mesh.setMatrixAt(k, m));
    mesh.count = tileMatrices.length;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  });

  // ---- trunks are solid: one upright cylinder per tree (the page's trunk base radius, scaled)
  const trunkColliders = treeSites.map((site) => {
    const t = OWNER_TREE_SPECIES[site.species].trunk;
    const height = t.height * site.scale;
    const geometry = trunkGeometry(THREE, t);
    const matrixWorld = new THREE.Matrix4().makeScale(site.scale, site.scale, site.scale).setPosition(site.x, site.y + height / 2, site.z);
    const reach = t.radius * site.scale;
    const solid = { geometry, matrixWorld, name: "atlas-landscape-trunk", userData: { ownerInstanceId: "atlas:landscaping", role: "collider" } };
    const bounds = new THREE.Box3(new THREE.Vector3(site.x - reach, site.y, site.z - reach), new THREE.Vector3(site.x + reach, site.y + height, site.z + reach));
    return { solid, bounds };
  });

  // ---- petals, snowfall, seeds, debris
  const petalGeo = new THREE.PlaneGeometry(0.18, 0.22);
  const petalMat = new THREE.MeshBasicMaterial({ color: "#fbcfe8", side: THREE.DoubleSide });
  const petals = makeInstanced(THREE, petalGeo, petalMat, PETAL_TREES * PETALS_PER_SAKURA, "atlas-sakura-petals");
  root.add(petals);
  const petalState = []; // { site, mesh-free state as on the page }
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(SNOW_COUNT * 3), snowVel = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i++) { snowPos[i * 3 + 1] = -9999; snowVel[i] = 1.4 + random() * 1.6; }
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snowPoints = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: "#ffffff", size: 0.16, transparent: true, opacity: 0.88 }));
  snowPoints.name = "atlas-winter-snowfall";
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  root.add(snowPoints);
  let snowBox = null;
  const partPos = new Float32Array(PARTICLE_MAX * 3), partVel = new Float32Array(PARTICLE_MAX * 3), partLife = new Float32Array(PARTICLE_MAX);
  for (let i = 0; i < PARTICLE_MAX; i++) partPos[i * 3 + 1] = -9999;
  const partGeo = new THREE.BufferGeometry();
  partGeo.setAttribute("position", new THREE.BufferAttribute(partPos, 3));
  const seeds = new THREE.Points(partGeo, new THREE.PointsMaterial({ color: 0xfef9c3, size: 0.11, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
  seeds.name = "atlas-pollen-seeds";
  seeds.frustumCulled = false;
  root.add(seeds);
  let partCursor = 0;
  const debris = [];
  const debrisRoot = new THREE.Group();
  debrisRoot.name = "atlas-snapped-branches";
  root.add(debrisRoot);

  // ---- state
  const weatherNow = { ...readLandscapeWeather(options.weather) };
  let snowLoad = weatherNow.snow; // the page starts every winter branch at snowLoad = snowRate (0.65)
  LANDSCAPE_UNIFORMS.uLsSnow.value = snowLoad;
  const treeState = new Map(); // site index -> { mask, branches: [{ broken, regenTimer }], regrowId, regrowScale }
  const plantState = allPlants.map(() => ({ bendX: 0, bendZ: 0, velX: 0, velZ: 0, rustle: 0, seedCooldown: 0 }));
  let assigned = null; // { x, z }
  const slots = { trees: [], plants: [] }; // what each instance slot shows
  const stats = { drawn: { near: 0, mid: 0, far: 0, plants: 0 }, triangles: 0, drawCalls: 0 };

  const instanceMatrix = (site) => {
    dummy.position.set(site.x, site.y, site.z);
    dummy.rotation.set(0, site.rotY, 0);
    dummy.scale.setScalar(site.scale);
    dummy.updateMatrix();
    return dummy.matrix;
  };
  const writeTreeSlot = (lodEntry, slot, siteIndex) => {
    const st = treeState.get(siteIndex);
    lodEntry.treeAttr.setXYZW(slot, treeSites[siteIndex].seed * 0.37, st ? st.mask : 0, st ? st.regrowId : -1, st ? st.regrowScale : 1);
  };

  function assign(px, pz) {
    assigned = { x: px, z: pz };
    const lists = species.map(() => LANDSCAPE_TREE_LODS.map(() => []));
    const far = LANDSCAPE_TREE_LODS.at(-1).radius;
    const order = [];
    treeSites.forEach((site, i) => { const d = Math.hypot(site.x - px, site.z - pz); if (d <= far) order.push([d, i]); });
    order.sort((a, b) => a[0] - b[0]);
    const left = LANDSCAPE_TREE_LODS.map((lod) => lod.maxTriangles);
    for (const [d, i] of order) {
      const sp = treeSites[i].species;
      let l = LANDSCAPE_TREE_LODS.findIndex((lod) => d <= lod.radius);
      while (l < LANDSCAPE_TREE_LODS.length && left[l] < species[sp].triangles[l]) l++;
      if (l >= LANDSCAPE_TREE_LODS.length) continue;
      left[l] -= species[sp].triangles[l];
      lists[sp][l].push(i);
    }
    slots.trees = lists;
    let tris = 0, calls = 0;
    const drawn = { near: 0, mid: 0, far: 0, plants: 0 };
    species.forEach((sp, s) => sp.lods.forEach((entry, l) => {
      const list = lists[s][l];
      list.forEach((siteIndex, k) => {
        const m = instanceMatrix(treeSites[siteIndex]);
        entry.meshes.forEach((mesh) => mesh.setMatrixAt(k, m));
        writeTreeSlot(entry, k, siteIndex);
      });
      entry.meshes.forEach((mesh) => { mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; mesh.visible = list.length > 0; mesh.boundingSphere = null; });
      entry.treeAttr.needsUpdate = true;
      drawn[entry.lod.name] += list.length;
      tris += list.length * entry.baked.triangles;
      calls += list.length ? entry.meshes.length : 0;
    }));
    const plantLists = plantSpecies.map(() => []);
    const plantIndexOfSpecies = new Map(plantSpecies.map((p, i) => [p.meta.id, i]));
    allPlants.forEach((p, i) => {
      if (Math.hypot(p.x - px, p.z - pz) <= LANDSCAPE_PLANT_RADIUS) plantLists[plantIndexOfSpecies.get(p.species)].push(i);
    });
    slots.plants = plantLists;
    plantSpecies.forEach((ps, s) => {
      const list = plantLists[s];
      list.forEach((plantIndex, k) => {
        const p = allPlants[plantIndex];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        ps.meshes.forEach((mesh) => mesh.setMatrixAt(k, dummy.matrix));
        ps.yawAttr.setXY(k, Math.cos(p.rotY), Math.sin(p.rotY));
      });
      ps.yawAttr.needsUpdate = true;
      ps.meshes.forEach((mesh) => { mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; mesh.visible = list.length > 0; mesh.boundingSphere = null; });
      drawn.plants += list.length;
      tris += list.length * ps.triangles;
      calls += list.length ? ps.meshes.length : 0;
    });
    tris += tileMatrices.length * tileBaked.triangles;
    calls += tileMeshes.length;
    Object.assign(stats, { drawn, triangles: tris, drawCalls: calls });
    // The nearest sakuras drift petals (the page: 42 around each sakura).
    const sakuras = [];
    for (let l = 0; l < 2; l++) for (const i of lists[SAKURA][l]) sakuras.push(i);
    sakuras.sort((a, b) => Math.hypot(treeSites[a].x - px, treeSites[a].z - pz) - Math.hypot(treeSites[b].x - px, treeSites[b].z - pz));
    const keep = new Set(sakuras.slice(0, PETAL_TREES));
    for (let k = petalState.length - 1; k >= 0; k--) if (!keep.has(petalState[k].site)) petalState.splice(k, 1);
    for (const site of keep) {
      if (petalState.some((p) => p.site === site)) continue;
      const t = treeSites[site];
      for (let i = 0; i < PETALS_PER_SAKURA; i++) {
        // the page: x within +-5.25 m, y 2.2..9.7 m, speed 0.35..0.8 m/s, a random phase and turn
        petalState.push({ site, x: (random() - 0.5) * 10.5 * t.scale, y: (2.2 + random() * 7.5) * t.scale, z: (random() - 0.5) * 10.5 * t.scale,
          rx: random() * 3, ry: random() * 3, rz: random() * 3, speedY: 0.35 + random() * 0.45, phase: random() * Math.PI * 2 });
      }
    }
  }

  function branchWorldPivot(siteIndex, branch, out) {
    const site = treeSites[siteIndex];
    out.copy(branch.pivot).applyMatrix4(instanceMatrix(site));
    return out;
  }

  // The page's snapBranch: the branch disappears, its heartwood socket shows, the limb tumbles away
  // (4.5 s), and it regrows after 8.5 s from 5 % of its size.
  function snap(siteIndex, branchId) {
    const site = treeSites[siteIndex];
    const sp = species[site.species];
    let st = treeState.get(siteIndex);
    if (!st) { st = { mask: 0, branches: sp.branches.map(() => ({ broken: false, regenTimer: 0 })), regrowId: -1, regrowScale: 1 }; treeState.set(siteIndex, st); }
    const b = st.branches[branchId];
    if (b.broken) return false;
    b.broken = true;
    b.regenTimer = 8.5;
    st.mask |= 1 << branchId;
    refreshSite(siteIndex);
    spawnDebris(siteIndex, branchId);
    return true;
  }
  function refreshSite(siteIndex) {
    const site = treeSites[siteIndex];
    species[site.species].lods.forEach((entry, l) => {
      const k = slots.trees[site.species]?.[l]?.indexOf(siteIndex) ?? -1;
      if (k < 0) return;
      writeTreeSlot(entry, k, siteIndex);
      entry.treeAttr.needsUpdate = true;
    });
  }
  const debrisGeometry = new Map();
  function spawnDebris(siteIndex, branchId) {
    const site = treeSites[siteIndex];
    const near = species[site.species].lods[0];
    const key = site.species + ":" + branchId;
    if (!debrisGeometry.has(key)) {
      debrisGeometry.set(key, near.baked.parts.map((part, i) => ({ geometry: branchSubset(THREE, part.geometry, branchId), material: near.plainMaterials[i] })).filter((p) => p.geometry));
    }
    const group = new THREE.Group();
    for (const part of debrisGeometry.get(key)) group.add(new THREE.Mesh(part.geometry, part.material));
    group.matrixAutoUpdate = true;
    instanceMatrix(site).decompose(group.position, group.quaternion, group.scale);
    debrisRoot.add(group);
    // the page: vel (+-1.1, 1.4, +-1.1) m/s, spin +-1.75 / +-1.25 / +-1.75 rad/s, gravity 9.8, life 4.5 s
    debris.push({ group, vel: new THREE.Vector3((random() - 0.5) * 2.2, 1.4, (random() - 0.5) * 2.2),
      ang: new THREE.Vector3((random() - 0.5) * 3.5, (random() - 0.5) * 2.5, (random() - 0.5) * 3.5), life: 4.5 });
    while (debris.length > 12) { const old = debris.shift(); debrisRoot.remove(old.group); }
  }

  const tmp = new THREE.Vector3();
  let lastPlayer = null;
  let treeClock = 0, plantClock = 0;
  function update(dt, elapsed, playerPosition) {
    const player = playerPosition || options.getPlayerPosition?.() || globalThis.__localPlayerPos || null;
    const weather = readLandscapeWeather(options.weather);
    Object.assign(weatherNow, weather);
    treeClock = elapsed; plantClock += dt;
    LANDSCAPE_UNIFORMS.uLsTime.value = treeClock;
    LANDSCAPE_UNIFORMS.uLsPlantTime.value = plantClock;
    LANDSCAPE_UNIFORMS.uLsWind.value = weather.treeWind;
    // the page: b.snowLoad += (snowRate - b.snowLoad) * min(1, dt * 1.2)
    snowLoad += (weather.snow - snowLoad) * Math.min(1, dt * 1.2);
    LANDSCAPE_UNIFORMS.uLsSnow.value = snowLoad;
    if (player && Number.isFinite(player.x) && (!assigned || Math.hypot(player.x - assigned.x, player.z - assigned.z) > LANDSCAPE_REASSIGN_METERS)) assign(player.x, player.z);
    if (!assigned) return;

    // Snapping. Touch (the page snaps a branch whose pivot is within 2.2 m of the moving explorer) and
    // heavy snow (snowLoad > strength * 1.08 while the snow rate is over 0.72, chance dt * 0.22 a frame).
    const moved = player && lastPlayer && Math.hypot(player.x - lastPlayer.x, player.y - lastPlayer.y, player.z - lastPlayer.z) > 1e-4;
    for (let s = 0; s < species.length; s++) {
      const sp = species[s];
      for (let l = 0; l < 2; l++) for (const siteIndex of slots.trees[s][l]) {
        const site = treeSites[siteIndex];
        if (moved && l === 0 && Math.hypot(site.x - player.x, site.z - player.z) < 16 * site.scale) {
          for (const b of sp.branches) {
            if (treeState.get(siteIndex)?.branches[b.id].broken) continue;
            if (branchWorldPivot(siteIndex, b, tmp).distanceTo(player) < 2.2) { snap(siteIndex, b.id); break; }
          }
        }
        if (weather.snow > 0.72) {
          for (const b of sp.branches) {
            if (b.hasSnow && snowLoad > b.strength * 1.08 && random() < dt * 0.22) snap(siteIndex, b.id);
          }
        }
      }
    }
    // Regrowth (the page: regenTimer counts down, then scale 0.05 grows by dt * 1.6 to 1).
    for (const [siteIndex, st] of treeState) {
      let changed = false;
      st.branches.forEach((b, id) => {
        if (!b.broken) return;
        b.regenTimer -= dt;
        if (b.regenTimer <= 0) { b.broken = false; st.mask &= ~(1 << id); st.regrowId = id; st.regrowScale = 0.05; changed = true; }
      });
      if (st.regrowId >= 0) {
        st.regrowScale = Math.min(1, st.regrowScale + dt * 1.6);
        if (st.regrowScale >= 1) st.regrowId = -1;
        changed = true;
      }
      if (changed) refreshSite(siteIndex);
      if (!st.mask && st.regrowId < 0) treeState.delete(siteIndex);
    }
    // Falling branches.
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.vel.y -= 9.8 * dt;
      d.group.position.addScaledVector(d.vel, dt);
      const ground = world.getTerrainHeight(d.group.position.x, d.group.position.z);
      if (d.group.position.y < ground) { d.group.position.y = ground; d.vel.set(0, 0, 0); d.ang.multiplyScalar(0.8); }
      d.group.rotation.x += d.ang.x * dt; d.group.rotation.y += d.ang.y * dt; d.group.rotation.z += d.ang.z * dt;
      d.life -= dt;
      if (d.life <= 0) { debrisRoot.remove(d.group); debris.splice(i, 1); }
    }

    // Petals (the page: fall at speedY, drift sin(now * 0.0015 + phase) * 0.65, spin 1.4 / 1.1 rad/s,
    // back to 8.8 m when below -1.5 m).
    petalState.forEach((p, k) => {
      const t = treeSites[p.site];
      p.y -= p.speedY * dt;
      p.x += Math.sin(elapsed * 1.5 + p.phase) * 0.65 * dt;
      p.rx += 1.4 * dt; p.ry += 1.1 * dt;
      if (p.y < -1.5) { p.y = 8.8 * t.scale; p.x = (random() - 0.5) * 9.5 * t.scale; }
      dummy.position.set(t.x + p.x, t.y + p.y, t.z + p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      petals.setMatrixAt(k, dummy.matrix);
    });
    petals.count = petalState.length;
    petals.visible = petalState.length > 0;
    petals.instanceMatrix.needsUpdate = true;

    // Winter snowfall around the player while in the snow (the page: 650 flakes over the winter trees,
    // falling at vel * (0.4 + snowRate * 1.4), drifting sin(now * 0.001 + i) * 0.4).
    const biome = player ? atlasBiomeAt(world, player.x, player.z) : null;
    snowPoints.visible = (biome === "snow" || biome === "alpine") && weather.snow > 0.02;
    if (snowPoints.visible) {
      const groundY = world.getTerrainHeight(player.x, player.z);
      if (!snowBox || Math.hypot(player.x - snowBox.x, player.z - snowBox.z) > 12) {
        snowBox = { x: player.x, z: player.z, y: groundY };
        for (let i = 0; i < SNOW_COUNT; i++) {
          snowPos[i * 3] = player.x + (random() - 0.5) * 32;
          snowPos[i * 3 + 1] = groundY - 2 + random() * 16;
          snowPos[i * 3 + 2] = player.z + (random() - 0.5) * 32;
        }
      }
      for (let i = 0; i < SNOW_COUNT; i++) {
        snowPos[i * 3 + 1] -= snowVel[i] * (0.4 + weather.snow * 1.4) * dt;
        snowPos[i * 3] += Math.sin(elapsed + i) * 0.4 * dt;
        if (snowPos[i * 3 + 1] < snowBox.y - 2.5) {
          snowPos[i * 3 + 1] = snowBox.y + 13.5;
          snowPos[i * 3] = snowBox.x + (random() - 0.5) * 32;
        }
      }
      snowGeo.attributes.position.needsUpdate = true;
    }

    // Plants: FloraForge's travelling wind wave, the explorer orb's push (the player is the orb), seeds
    // and the spring-damper, per plant on screen.
    const windRad = weather.windDirDeg * Math.PI / 180;
    const wDirX = Math.cos(windRad), wDirZ = Math.sin(windRad);
    const baseWind = weather.plantWind * 0.58;
    plantSpecies.forEach((ps, s) => {
      const list = slots.plants[s];
      for (let k = 0; k < list.length; k++) {
        const i = list[k], p = allPlants[i], st = plantState[i];
        const phase = p.x * 0.48 + p.z * 0.48 - plantClock * (1.8 + weather.plantWind * 3.2);
        const gust = (Math.sin(phase) * 0.5 + Math.sin(phase * 2.3 + i) * 0.35 + 0.45) * weather.gust;
        const windMag = baseWind * (0.55 + gust);
        let targetX = wDirZ * windMag, targetZ = -wDirX * windMag, touched = false;
        if (player) {
          const dx = p.x - player.x, dz = p.z - player.z, dist = Math.hypot(dx, dz);
          const effR = 1.25 + ps.meta.radius * 0.5;
          if (dist < effR && dist > 0.001 && Math.abs(player.y - p.y) < 2) {
            const push = (1 - dist / effR) * 1.45;
            targetX += (dz / dist) * push; targetZ += -(dx / dist) * push;
            st.rustle = Math.min(1, st.rustle + dt * 6);
            touched = true;
          }
        }
        st.seedCooldown = Math.max(0, st.seedCooldown - dt);
        if ((touched || windMag > 0.52) && st.seedCooldown <= 0) {
          emitSeeds(p.x, p.y + 0.72 * p.scale, p.z, ps.meta.id === 1 ? 7 : 2, wDirX * windMag * 2, wDirZ * windMag * 2);
          st.seedCooldown = ps.meta.id === 1 ? 0.28 : 0.75;
        }
        const accX = (targetX - st.bendX) * ps.meta.stiffness - st.velX * ps.meta.damping;
        const accZ = (targetZ - st.bendZ) * ps.meta.stiffness - st.velZ * ps.meta.damping;
        st.velX += accX * dt; st.velZ += accZ * dt;
        st.bendX = Math.max(-1.15, Math.min(1.15, st.bendX + st.velX * dt));
        st.bendZ = Math.max(-1.15, Math.min(1.15, st.bendZ + st.velZ * dt));
        st.rustle = Math.max(0, st.rustle - dt * 1.8);
        const flutterAmp = weather.plantWind * 0.06 + st.rustle * 0.14;
        ps.instAttr.setXYZW(k, st.bendX, st.bendZ, flutterAmp > 0.004 ? flutterAmp : 0, i * 1.7);
      }
      if (list.length) ps.instAttr.needsUpdate = true;
    });
    for (let i = 0; i < PARTICLE_MAX; i++) {
      if (partLife[i] <= 0) continue;
      partLife[i] -= dt;
      partPos[i * 3] += (partVel[i * 3] + wDirX * weather.plantWind * 1.8) * dt;
      partPos[i * 3 + 1] += partVel[i * 3 + 1] * dt;
      partPos[i * 3 + 2] += (partVel[i * 3 + 2] + wDirZ * weather.plantWind * 1.8) * dt;
      partVel[i * 3 + 1] -= 0.35 * dt;
      if (partLife[i] <= 0) partPos[i * 3 + 1] = -9999;
    }
    partGeo.attributes.position.needsUpdate = true;
    if (player) lastPlayer = { x: player.x, y: player.y, z: player.z };
  }
  function emitSeeds(x, y, z, count, wx, wz) {
    for (let i = 0; i < count; i++) {
      const idx = partCursor;
      partCursor = (partCursor + 1) % PARTICLE_MAX;
      partPos[idx * 3] = x + (random() - 0.5) * 0.28;
      partPos[idx * 3 + 1] = y + random() * 0.22;
      partPos[idx * 3 + 2] = z + (random() - 0.5) * 0.28;
      partVel[idx * 3] = wx * 1.4 + (random() - 0.5) * 1.2;
      partVel[idx * 3 + 1] = 0.7 + random() * 1.2;
      partVel[idx * 3 + 2] = wz * 1.4 + (random() - 0.5) * 1.2;
      partLife[idx] = 1.4 + random() * 1.4;
    }
  }

  let disposed = false;
  const api = {
    root, scatter, placement, treeSites, plantSites: allPlants, gardenSites, towns, roads, species, plantSpecies,
    trunkColliders, gardenFloors, tileMeshes, petals, snowPoints, seeds, stats, weather: weatherNow,
    get snowLoad() { return snowLoad; },
    get treeState() { return treeState; },
    assign, update, snap,
    /** World pivot of a site's branch (tests, live checks). */
    branchWorldPivot: (siteIndex, branchId) => branchWorldPivot(siteIndex, species[treeSites[siteIndex].species].branches[branchId], new THREE.Vector3()),
    dispose() {
      if (disposed) return;
      disposed = true;
      if (globalThis.__fallenSkyLandscaping === api) globalThis.__fallenSkyLandscaping = null;
      root.parent?.remove(root);
      const done = new Set();
      root.traverse((o) => {
        if (o.geometry && !done.has(o.geometry)) { done.add(o.geometry); o.geometry.dispose(); }
        for (const m of [o.material].flat()) if (m && !done.has(m)) { done.add(m); m.dispose(); }
      });
      for (const m of motionMaterials.values()) { m.dispose(); m.userData.depth?.dispose(); }
      for (const m of plantMotion.values()) m.dispose();
    },
  };
  // Live checks read it in the browser (window.__fallenSkyLandscaping), like window.__localPlayerPos.
  if (globalThis.window) globalThis.__fallenSkyLandscaping = api;
  return api;
}

const trunkGeometries = new Map();
function trunkGeometry(THREE, trunk) {
  const key = trunk.radius + ":" + trunk.height;
  if (!trunkGeometries.has(key)) trunkGeometries.set(key, new THREE.CylinderGeometry(trunk.radius, trunk.radius, trunk.height, 12));
  return trunkGeometries.get(key);
}

function mergeSimple(THREE, geometries) {
  let vertexCount = 0, indexCount = 0;
  for (const g of geometries) { vertexCount += g.attributes.position.count; indexCount += g.index.count; }
  const pos = new Float32Array(vertexCount * 3), index = new Uint32Array(indexCount);
  let v = 0, n = 0;
  for (const g of geometries) {
    pos.set(g.attributes.position.array, v * 3);
    for (let i = 0; i < g.index.count; i++) index[n + i] = g.index.array[i] + v;
    v += g.attributes.position.count; n += g.index.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
