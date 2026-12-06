// The owner's botanical bush studio (webgpu_dx12_botanical_bush_studio_5_forest_1_winter_1_desert.html,
// sent 2026-12-05) as the bushes of the atlas map. Owner, 2026-12-05: "You replace all those bushes
// with the one I just gave you. There's different types of each environment as well ... In fact, you
// replace all of them with the one I gave you."
//
// The plants are the owner's page code (ownerBushStudio.mjs, generated): BotanicalBushSystem builds
// each of its seven species in the page's two versions, 'high' (its hero version) and 'low' (its game
// version). This file takes those two finished shapes per species and nothing else from the class:
//   - wood and leaves become one piece with one material, so a bush is one draw;
//   - the page bends each bush on the CPU, vertex by vertex, every frame (wind and the touch of a
//     hand), which does not carry to some two thousand bushes on a 2 km map: the same motion runs on
//     the GPU instead (landscaping/floraMotion.mjs, owner 2026-12-06), from the page's own sway weights
//     per vertex (bushSwayAttribute) and its touch spring.
import { loadOwnerBushStudio, OWNER_BUSH_SPECIES } from "./ownerBushStudio.mjs";

export { OWNER_BUSH_SPECIES };
/** Which species grow where (the page's own grouping: five forest, one winter, one desert). */
export const BUSH_SPECIES_BY_BIOME = Object.freeze({
  forest: Object.freeze(["forest_hazel", "forest_blackberry", "forest_fern", "forest_holly", "forest_birch"]),
  winter: Object.freeze(["winter_frostberry"]),
  desert: Object.freeze(["desert_agave_sage"]),
});
/** The page's foliage roughness per species (its foliageMaterial). */
const ROUGHNESS = { winter_frostberry: 0.52, forest_holly: 0.44 };

const hash = (a, b, seed) => { const v = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453123; return v - Math.floor(v); };
function noise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed), c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * The species of a bush at (x, z). `fields` are the landscape's biome weights there ({ desert, snow,
 * steppe, forest, oasis, y, line }); `roll` is the bush's own 0-1 number. Snow ground takes the
 * frostberry, sand and dry scrub the agave and sage, everything else one of the five forest species.
 * The forest species grow in thickets: each has a slow field of its own across the map, and a bush
 * usually takes the species whose field is strongest where it stands, so hazel stands by hazel.
 */
export function bushSpeciesAt(x, z, fields = {}, roll = 0.5) {
  const snow = Math.max(fields.snow || 0, Number.isFinite(fields.line) && Number.isFinite(fields.y) ? (fields.y > fields.line ? 1 : 0) : 0);
  const dry = Math.max(fields.desert || 0, (fields.steppe || 0) * 0.9);
  if (snow > 0.5 && snow >= dry) return "winter_frostberry";
  if (dry > 0.5) return "desert_agave_sage";
  const forest = BUSH_SPECIES_BY_BIOME.forest;
  let best = 0, bestWeight = -Infinity, second = 0, secondWeight = -Infinity;
  for (let i = 0; i < forest.length; i++) {
    let w = noise(x * 0.011 + i * 37.1, z * 0.011 - i * 19.7, 4201 + i);
    if (forest[i] === "forest_fern") w += 0.22 * (fields.forest || 0) - 0.1;       // ferns keep to the shade
    if (forest[i] === "forest_holly") w += 0.14 * (fields.forest || 0) - 0.06;     // holly under the trees
    if (forest[i] === "forest_birch") w += 0.16 * (1 - (fields.forest || 0)) - 0.06; // birch scrub in the open
    if (w > bestWeight) { second = best; secondWeight = bestWeight; best = i; bestWeight = w; }
    else if (w > secondWeight) { second = i; secondWeight = w; }
  }
  return forest[roll < 0.82 ? best : second];
}

/**
 * The page's own sway weights per vertex, as the attribute the wind and touch motion reads
 * (landscaping/floraMotion.mjs): [flex, phase, leaf]. The page turns a wood vertex by 0.038 x flex and
 * a leaf by 0.055 x flex (flex from its swayMeta), times 0.72 (0.22 for the agave); flex here is that
 * angle relative to a leaf tip 1 m up, so the motion's sway angle applies at a leaf tip.
 */
export function bushSwayAttribute(woodMeta, leafMeta, species) {
  const stiffness = species === "desert_agave_sage" ? 0.22 : 0.72;
  const out = new Float32Array((woodMeta.length / 2 + leafMeta.length / 2) * 3);
  let o = 0;
  const put = (meta, leaf) => {
    for (let i = 0; i < meta.length; i += 2) {
      out[o++] = (leaf ? 1 : 0.038 / 0.055) * meta[i] / 0.34 * stiffness;
      out[o++] = meta[i + 1];
      out[o++] = leaf ? 1 : 0;
    }
  };
  put(woodMeta, false); put(leafMeta, true);
  return out;
}

/**
 * Build the seven species once. Returns per species { hero, game } geometries (position, normal,
 * colour, uv, and the page's sway weights `aFlora`) and its material, the triangle counts, and
 * dispose(). `motion` (landscaping/floraMotion.mjs) gives the materials the page's wind and touch.
 */
export function createBushKit(THREE, { document, motion = null } = {}) {
  const { BotanicalTextures, BotanicalBushSystem } = loadOwnerBushStudio(THREE, { document });
  const maps = BotanicalTextures.createFoliageAndBarkMaps();
  const species = {}, triangles = {};
  for (const id of OWNER_BUSH_SPECIES) {
    const system = new BotanicalBushSystem(id, maps);
    const geometry = (lod) => {
      const { woodData, leafData } = system.lodData[lod], g = new THREE.BufferGeometry();
      const join = (key, size) => g.setAttribute(key === "positions" ? "position" : key === "normals" ? "normal" : key === "colors" ? "color" : "uv",
        new THREE.Float32BufferAttribute([...woodData[key], ...leafData[key]], size));
      join("positions", 3); join("normals", 3); join("colors", 3); join("uvs", 2);
      g.setAttribute("aFlora", new THREE.BufferAttribute(bushSwayAttribute(woodData.swayMeta, leafData.swayMeta, id), 3));
      g.computeBoundingBox(); g.computeBoundingSphere();
      return g;
    };
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true, normalMap: maps.normalMap, normalScale: new THREE.Vector2(1.25, 1.25), roughnessMap: maps.roughnessMap,
      roughness: ROUGHNESS[id] ?? 0.64, metalness: 0.02, side: THREE.DoubleSide, flatShading: true,
    });
    material.name = "bush-studio-" + id;
    motion?.apply(material, id === "desert_agave_sage" ? "bushStiff" : "bush"); // the page's wind and touch
    species[id] = { hero: geometry("high"), game: geometry("low"), material };
    triangles[id] = { hero: species[id].hero.attributes.position.count / 3, game: species[id].game.attributes.position.count / 3 };
    // The class also built meshes and two materials of its own for its viewer: not used here.
    system.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    system.woodMaterial.dispose(); system.foliageMaterial.dispose();
  }
  return {
    species, triangles, maps,
    dispose() {
      for (const s of Object.values(species)) { s.hero.dispose(); s.game.dispose(); s.material.dispose(); }
      maps.normalMap?.dispose?.(); maps.roughnessMap?.dispose?.();
    },
  };
}

// ---- the bushes of the map, drawn ---------------------------------------------------------------
export const BUSH_FIELD = Object.freeze({
  cell: 120,        // game-version batches: one per species per 120 m square
  far: 150,         // a batch is drawn while the viewer is within this distance of its square (m)
  heroRange: 18,    // a bush this close is drawn in the page's hero version ...
  heroKeep: 23,     // ... and stays so until it is this far away
  heroMax: 8,       // at most this many at once (the nearest), so the cost is bounded (a hero bush is 2,000 to 8,000 triangles)
  airborne: 60,     // above this height over the ground only the game version is drawn
});

/**
 * Draw bushes: every bush in the page's game version, batched by species, and the few nearest the
 * viewer in the page's hero version instead. Points are { x, y, z, s, rot, species }.
 * Returns { add(points), update(position), count, counts(), dispose() }.
 */
export function installBushField(THREE, world, kit, { parent = world.root, layout = BUSH_FIELD } = {}) {
  const root = new THREE.Group(); root.name = "atlas-bush-field"; parent.add(root);
  const bushes = [], batches = [], grid = new Map(), gridCell = 16;
  const dummy = new THREE.Object3D(), nothing = new THREE.Matrix4().makeScale(0, 0, 0), matrix = new THREE.Matrix4();
  const place = (b) => { dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, b.rot, 0); dummy.scale.setScalar(b.s); dummy.updateMatrix(); return dummy.matrix; };
  const still = (mesh) => { mesh.castShadow = false; mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.matrixAutoUpdate = false; mesh.userData.ownerBotanicalVisual = true; return mesh; };
  let pending = [], heroIds = [];
  const heroMeshes = {};
  for (const [id, species] of Object.entries(kit.species)) {
    // A fixed count for life (WebGPU, three r171: an instance batch whose count grew lost the instances past the count
    // it was first drawn with, so the bushes beside the player vanished): unused slots hold a zero matrix.
    const mesh = still(new THREE.InstancedMesh(species.hero, species.material, Math.max(2, layout.heroMax)));
    for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, nothing);
    mesh.name = "bush-studio-hero-" + id; mesh.visible = false; mesh.frustumCulled = false; root.add(mesh); heroMeshes[id] = mesh;
  }
  function flush() {
    if (!pending.length) return;
    const groups = new Map();
    for (const p of pending) {
      if (!kit.species[p.species]) continue;
      const key = Math.floor(p.x / layout.cell) + "," + Math.floor(p.z / layout.cell) + "," + p.species;
      if (!groups.has(key)) groups.set(key, []); groups.get(key).push(p);
    }
    for (const points of groups.values()) {
      // (at least 2: a batch of one would share its built shader, and so its matrices, with another; floraDetail.mjs)
      const species = points[0].species, mesh = still(new THREE.InstancedMesh(kit.species[species].game, kit.species[species].material, Math.max(2, points.length)));
      const batch = { mesh, x: 0, z: 0, half: 0, dirty: false };
      points.forEach((p, i) => {
        const bush = { x: p.x, y: p.y, z: p.z, s: p.s, rot: p.rot, species, batch, index: i, hero: false };
        mesh.setMatrixAt(i, place(bush)); bushes.push(bush); batch.x += p.x / points.length; batch.z += p.z / points.length;
        const k = Math.floor(p.x / gridCell) + "," + Math.floor(p.z / gridCell); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(bush);
      });
      for (const p of points) batch.half = Math.max(batch.half, Math.hypot(p.x - batch.x, p.z - batch.z));
      if (points.length < 2) { mesh.getMatrixAt(0, matrix); mesh.setMatrixAt(1, matrix); } // the spare repeats the bush (bounds) ...
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingBox(); mesh.computeBoundingSphere();
      if (points.length < 2) mesh.setMatrixAt(1, nothing); // ... and is then emptied
      mesh.name = "bush-studio-" + species; mesh.visible = false; root.add(mesh); batches.push(batch);
    }
    pending = []; root.updateMatrixWorld(true);
  }
  const within = (d, was, limit) => d < (was ? limit + 14 : limit);
  return {
    root,
    add(points) { pending.push(...points); },
    get count() { return bushes.length + pending.length; },
    counts() { flush(); const n = {}; for (const b of bushes) n[b.species] = (n[b.species] || 0) + 1; return n; },
    get batchCount() { flush(); return batches.length; },
    get heroCount() { return heroIds.length; },
    bushes: () => { flush(); return bushes; },
    update(position) {
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return;
      flush();
      const lift = Number.isFinite(position.y) ? Math.max(0, position.y - world.getTerrainHeight(position.x, position.z)) : 0;
      for (const batch of batches) batch.mesh.visible = within(Math.hypot(position.x - batch.x, position.z - batch.z) - batch.half, batch.mesh.visible, layout.far + lift);
      // The nearest bushes, in the hero version.
      const next = [];
      if (lift < layout.airborne) {
        const reach = Math.ceil(layout.heroKeep / gridCell), cx = Math.floor(position.x / gridCell), cz = Math.floor(position.z / gridCell);
        for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) for (const bush of grid.get((cx + dx) + "," + (cz + dz)) || []) {
          const d = Math.hypot(bush.x - position.x, bush.z - position.z);
          if (d < (bush.hero ? layout.heroKeep : layout.heroRange)) next.push([d, bush]);
        }
        next.sort((a, b) => a[0] - b[0]); next.length = Math.min(next.length, layout.heroMax);
      }
      const chosen = new Set(next.map(([, bush]) => bush));
      for (const bush of heroIds) if (!chosen.has(bush)) { bush.hero = false; bush.batch.mesh.setMatrixAt(bush.index, place(bush)); bush.batch.dirty = true; }
      for (const bush of chosen) if (!bush.hero) { bush.hero = true; bush.batch.mesh.setMatrixAt(bush.index, nothing); bush.batch.dirty = true; }
      for (const batch of batches) if (batch.dirty) { batch.mesh.instanceMatrix.needsUpdate = true; batch.dirty = false; }
      const same = heroIds.length === chosen.size && heroIds.every((bush) => chosen.has(bush));
      if (!same) {
        heroIds = [...chosen];
        const used = {};
        for (const bush of heroIds) { const mesh = heroMeshes[bush.species], i = used[bush.species] = (used[bush.species] ?? -1) + 1; matrix.copy(place(bush)); mesh.setMatrixAt(i, matrix); }
        for (const [id, mesh] of Object.entries(heroMeshes)) {
          const n = (used[id] ?? -1) + 1;
          for (let i = n; i < mesh.count; i++) mesh.setMatrixAt(i, nothing);
          mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true;
        }
      }
    },
    dispose() {
      root.removeFromParent();
      for (const batch of batches) batch.mesh.dispose?.();
      for (const mesh of Object.values(heroMeshes)) mesh.dispose?.();
    },
  };
}
