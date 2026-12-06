// The four sky lands of the atlas map (owner, 2026-12-05): "I'm going to give you 3 replacements for
// the sky ... I upgraded them, made them better ... there will be a new sky area ... make sure that
// none of the skylands are kind of close to each other. And make sure that they don't interfere with
// each other at all."
//
// Which page hangs where (the three upgraded pages take the place of the three older ones at the same
// vortices; the Cloudborne island is the new one):
//   grass vortex (-145, 195)  Aethelgard, the seven-island archipelago      (was the single-island Aethelgard)
//   snow vortex  (-514, 705)  Kazehana Celestia, five districts              (was the one-district Kazehana)
//   sand vortex  (645, -265)  Sirocco Solis, four districts                  (was the one-district Sirocco)
//   ocean vortex (915, 165)   the Cloudborne sky island, 1500 x 1500 m       (this column led nowhere before)
//
// Why they are stacked, not spread. The upgraded lands are 620 to 760 m across and the Cloudborne
// rock is 1,400 m across with a cloud bank of 2,000 m; the map is 2,000 m square and a player is kept
// inside +-980 m. They cannot all stand apart in plan, so they are set apart in plan where that is
// possible and in height where it is not:
//   - Aethelgard, Sirocco and Kazehana share no ground: 180 m and more of open air between any two in
//     plan, and no vortex column closer than 140 m to another land's rock;
//   - each hangs at least 25 m above the highest ground under it (Kazehana is over the north-west
//     mountains, which is why it is the highest of the three);
//   - the Cloudborne island lies over the middle of the map, above all three: at least 100 m of air
//     between its lowest rock or cloud and the highest roof under it. Its own arrival platform, the
//     cloud deck at the south end of its causeway, is turned to the east and set beside the ocean
//     vortex, so the page's arrival is the game's arrival.
// A new vortex at the start, the owner's first thought, is not possible with this island: its arrival
// platform is 810 m from its middle, so with the platform over the start the island would hang half
// outside the map. The owner's second choice is taken: "put it somewhere where there's one already".
//
// Each land is the owner's page code as written (owner*.mjs, generated), then prepared for the game
// by skylandBake.mjs. What a page drew with its own GLSL (Aethelgard's grass, time-stream ribbons and
// motes; the whole Cloudborne island) is drawn here with the game's materials, because the game's
// default renderer (WebGPU) does not run GLSL materials: see standInAethelgardShaders and
// assembleCloudborne.
import { createOwnerKazehana } from "./ownerKazehana.mjs";
import { createOwnerSirocco } from "./ownerSirocco.mjs";
import { createOwnerAethelgard } from "./ownerAethelgard.mjs";
import { buildOwnerCloudborne } from "./ownerCloudborne.mjs";
import { bakeStaticMeshes, batchMovingMeshes, instanceMovingMeshes, quietSkyland, skylandStats } from "./skylandBake.mjs";

/**
 * Where each land hangs. x, z: where the page's origin is over the map; y: the height of the page's
 * y = 0; turns: quarter turns (the page's +z is the map's +z, -x, -z, +x for 0, 1, 2, 3); arrive: the
 * landing in the page's own coordinates, on the district named; lift: the column's climb in m/s.
 */
export const SKYLAND_PLACES = Object.freeze({
  grass: Object.freeze({ key: "aethelgard", name: "Aethelgard", x: 200, z: 200, y: 125, turns: 0, arrive: Object.freeze({ x: -238, z: -52, district: "The Sundial Sanctum" }) }),
  snow: Object.freeze({ key: "kazehana", name: "Kazehana Celestia", x: -590, z: 250, y: 272, turns: 1, arrive: Object.freeze({ x: 340, z: -62, district: "Kazehana Stepped Sanctuary Town" }) }),
  sand: Object.freeze({ key: "sirocco", name: "Sirocco Solis", x: 690, z: -650, y: 130, turns: 1, arrive: Object.freeze({ x: 280, z: 96, district: "The Sunken Sun-Vault Necropolis" }) }),
  ocean: Object.freeze({ key: "cloudborne", name: "Cloudborne", x: 0, z: 165, y: 592, turns: 3, lift: 30, arrive: Object.freeze({ x: 0, z: 800, district: "Cloud Arrival Platform" }) }),
});

/** Rules the placement keeps (tests check them against the lands as built). */
export const SKYLAND_RULES = Object.freeze({
  bounds: 970,          // every walkable point of a land is inside +-970 m (the player is kept inside +-980)
  groundClearance: 25,  // lowest rock above the highest ground under it (m)
  planGap: 150,         // between the rock of any two of the three lower lands, in plan (m)
  columnClearance: 100, // from any vortex column to another land's rock, in plan (m); the lower three
  ownColumn: 40,        // from a land's own column to its rock, in plan (m): the column is 28 m wide at the top
  stackGap: 100,        // between the Cloudborne island's underside and the roofs under it (m)
  step: 1.1,            // a floor this far above the feet is still stepped onto
});

const STEP = SKYLAND_RULES.step;

/** Map coordinates of a point given in a land's own coordinates, and back. */
export function skylandToMap(place, x, z) {
  const a = (-place.turns * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
  return { x: place.x + x * c + z * s, z: place.z - x * s + z * c };
}
export function mapToSkyland(place, x, z) {
  const a = (-place.turns * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), dx = x - place.x, dz = z - place.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/**
 * The floor for feet at height y where a page only knows its highest surface at (x, z): that surface
 * if the feet can step onto it; under a deck or a bridge, the ground beside it (the nearest point
 * within 9 m whose surface the feet can stand on). -Infinity when there is none.
 */
export function floorForFeet(highest, x, z, y) {
  const top = highest(x, z);
  if (!(top > y + STEP)) return top;
  for (const r of [2.5, 5, 9]) {
    let best = -Infinity;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4, h = highest(x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (h <= y + STEP && h > best) best = h;
    }
    if (best > -Infinity) return best;
  }
  return -Infinity;
}

// ---------------------------------------------------------------------------------------------
// Aethelgard: stand-ins for what the page draws with GLSL.

const displayColour = (THREE, r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/**
 * Replace the page's three GLSL materials with ones every renderer of the game draws:
 *   - grass: the page's blade colours (root, mid by shade, gold tip: its fragment shader's own numbers)
 *     are set into the blade's vertices and into one colour per blade; the wind bend is not drawn;
 *   - time-stream ribbons: the page's thread and rune pattern (its fragment shader's formula at one
 *     moment) is written once into a texture, with its edge and end fades; the flow is shown by the
 *     shards the page already moves along each stream;
 *   - motes: 950 points become 950 small facets, bobbing by the page's own formula.
 * Returns { update(elapsed, phase) } for the motes.
 */
export function standInAethelgardShaders(THREE, group) {
  let grass = null, points = null; const ribbons = [];
  group.traverse((o) => {
    if (!o.material?.isShaderMaterial) return;
    if (o.isInstancedMesh && o.geometry.attributes.aBladeHeight) grass = o;
    else if (o.isPoints) points = o;
    else if (o.isMesh && o.geometry.attributes.uv) ribbons.push(o);
  });
  const retired = new Set();

  if (grass) {
    const g = grass.geometry, height = g.attributes.aBladeHeight, shade = g.attributes.aShade;
    const colour = new Float32Array(height.count * 3), c = new THREE.Color();
    for (let i = 0; i < height.count; i++) {
      // The page's fragment shader at shade 0.5, without its wind glow.
      const h = height.getX(i), mid = [mix(0.24, 0.38, 0.5), mix(0.42, 0.47, 0.5), mix(0.18, 0.2, 0.5)];
      const t1 = smooth(0, 0.52, h), t2 = smooth(0.48, 1, h) * (0.55 + 0.5 * 0.45);
      c.copy(displayColour(THREE, mix(mix(0.11, mid[0], t1), 0.74, t2), mix(mix(0.17, mid[1], t1), 0.71, t2), mix(mix(0.09, mid[2], t1), 0.36, t2)));
      colour.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colour, 3));
    // One tint per blade from its shade: darker and greener to lighter and yellower, round the middle value.
    for (let i = 0; i < grass.count; i++) { const sh = shade.getX(i); grass.setColorAt(i, c.setRGB(0.82 + 0.36 * sh, 0.9 + 0.2 * sh, 0.86 + 0.28 * sh)); }
    grass.instanceColor.needsUpdate = true;
    retired.add(grass.material);
    // Unlit, as the page draws it ("lights: false"): a lit blade seen from behind would be black.
    grass.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    grass.material.name = "aethelgard-grass"; grass.name = "aethelgard-grass"; grass.castShadow = false; grass.receiveShadow = false;
  }

  if (ribbons.length) {
    // The fragment shader's colour and alpha at flow phase 0, away from the traveller.
    const W = 2048, H = 32, data = new Uint8Array(W * H * 4), c = new THREE.Color();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W, v = (j + 0.5) / H;
      const edge = Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.75), end = smooth(0, 0.05, u) * (1 - smooth(0.95, 1, u));
      const thread1 = Math.sin(v * 16 + Math.sin(u * 20) * 1.6) * 0.5 + 0.5, thread2 = Math.sin(v * 9 - Math.cos(u * 30) * 1.4) * 0.5 + 0.5;
      const pulse = Math.sin(u * 46) * 0.5 + 0.5, k = Math.pow(thread1, 2) * 0.75 + pulse * 0.25;
      const rune = (Math.sin(u * 160) > 0.92 ? 1 : 0) * (1 - Math.abs(v - 0.5) * 2.8 > 0.42 ? 1 : 0);
      c.copy(displayColour(THREE, Math.min(1, mix(0.32, 1, k) + rune * 0.65), Math.min(1, mix(0.9, 0.79, k) + 0.96 * rune * 0.65), Math.min(1, mix(1, 0.36, k) + 0.8 * rune * 0.65)));
      const alpha = Math.min(0.92, (0.22 + Math.pow(thread1 * thread2, 1.4) * 0.42 + rune * 0.3) * edge * end), at = (j * W + i) * 4;
      // The texture is read as sRGB: write the display values.
      c.convertLinearToSRGB(); data[at] = c.r * 255; data[at + 1] = c.g * 255; data[at + 2] = c.b * 255; data[at + 3] = alpha * 255;
    }
    const map = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    material.name = "aethelgard-time-stream";
    for (const ribbon of ribbons) { retired.add(ribbon.material); ribbon.material = material; ribbon.name = "aethelgard-time-stream"; ribbon.renderOrder = 2; }
  }

  let motes = null;
  if (points) {
    const p = points.geometry.attributes.position, phase = points.geometry.attributes.aPhase, c = new THREE.Color();
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false }); material.name = "aethelgard-motes";
    const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.16, 0), material, p.count);
    mesh.name = "aethelgard-motes"; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.raycast = () => {};
    // The page's glow runs from cyan at a point's rim to gold at its heart: each mote takes one of the two.
    const cyan = displayColour(THREE, 0.4, 0.92, 1), gold = displayColour(THREE, 1, 0.86, 0.45);
    for (let i = 0; i < p.count; i++) mesh.setColorAt(i, c.copy(cyan).lerp(gold, (Math.sin(phase.getX(i) * 7.3) + 1) / 2));
    mesh.instanceColor.needsUpdate = true;
    points.parent.add(mesh); points.removeFromParent(); retired.add(points.material); points.geometry.dispose();
    const m = new THREE.Matrix4();
    motes = {
      mesh,
      update(elapsed, flowPhase) {
        for (let i = 0; i < p.count; i++) {
          const a = phase.getX(i); // the page's vertex shader: p.y += sin(uFlowPhase * 0.8 + aPhase) * 3.2; p.x += cos(uTime * 0.35 + aPhase * 1.7) * 2.2
          m.makeTranslation(p.getX(i) + Math.cos(elapsed * 0.35 + a * 1.7) * 2.2, p.getY(i) + Math.sin(flowPhase * 0.8 + a) * 3.2, p.getZ(i));
          mesh.setMatrixAt(i, m);
        }
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
    motes.update(0, 0);
  }
  for (const material of retired) material.dispose();
  return { grass, ribbons, motes };
}

// ---------------------------------------------------------------------------------------------
// The Cloudborne island: the page fills triangle lists and shades them itself.

/**
 * Meshes from the page's triangle lists. The page's shader lights flat colours with a sun and a sky
 * tint and writes them straight to the screen, so its colours are display colours: they are stored
 * as such and the game's lights do the shading. Water and clouds keep the page's opacities, but for
 * the clouds, which the page draws 94 % solid and are drawn solid here (no sorting through 70,000
 * triangles of cloud).
 */
export function assembleCloudborne(THREE) {
  const page = buildOwnerCloudborne(), group = new THREE.Group(), c = new THREE.Color();
  const geometryOf = (list) => {
    const colour = new Float32Array(list.colors.length);
    for (let i = 0; i < colour.length; i += 3) { c.setRGB(list.colors[i], list.colors[i + 1], list.colors[i + 2], THREE.SRGBColorSpace); colour[i] = c.r; colour[i + 1] = c.g; colour[i + 2] = c.b; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(list.positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(list.normals, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colour, 3));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  };
  const rock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 }); rock.name = "cloudborne-island";
  // The page wraps its light round a cloud and adds a sky tint, so a cloud's underside is blue-grey, never black:
  // here a blue-grey glow of its own stands in for that (the whole map can see this bank from below).
  const cloud = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, emissive: displayColour(THREE, 0.55, 0.63, 0.78), emissiveIntensity: 0.5 }); cloud.name = "cloudborne-cloud";
  const water = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.78, depthWrite: false }); water.name = "cloudborne-water";
  const piece = (name, list, material, parent = group) => {
    const mesh = new THREE.Mesh(geometryOf(list), material);
    mesh.name = "cloudborne-" + name; mesh.castShadow = false; mesh.receiveShadow = true; mesh.raycast = () => {}; parent.add(mesh); return mesh;
  };
  piece("island", page.builders.world, rock);
  piece("cloud-entry", page.builders.cloudEntry, cloud);
  const lake = piece("water", page.builders.water, water); lake.renderOrder = 2; lake.receiveShadow = false;
  const drift = new THREE.Group(); drift.name = "cloudborne-cloud-bank"; group.add(drift);
  const bank = piece("clouds", page.builders.clouds, cloud, drift); bank.frustumCulled = false; bank.receiveShadow = false;
  // The sentinel over the northern arena and the six sky-relics: drawn and moved as the page moves them (the relics are
  // found in the game by skylands/skylandFeatures.mjs; the sentinel is not fought).
  const sentinel = piece("sentinel", page.builders.boss, rock); sentinel.frustumCulled = false;
  const sentinelBase = page.getTerrainHeight(page.BOSS_ARENA.x, page.BOSS_ARENA.z);
  const relics = new THREE.InstancedMesh(geometryOf(page.builders.relic), rock, page.skyRelics.length);
  relics.name = "cloudborne-relics"; relics.frustumCulled = false; relics.castShadow = false; relics.raycast = () => {}; group.add(relics);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3(0, 0, 0), at = new THREE.Vector3();
  const update = (elapsed) => {
    // Page lines 1836-1858 (its frame loop), with the player's part left out: the sentinel as when no one is in its arena.
    sentinel.position.set(page.BOSS_ARENA.x, sentinelBase + 8.0 + Math.sin(elapsed * 2.2) * 1.2, page.BOSS_ARENA.z); sentinel.rotation.y = elapsed * 0.45;
    // a relic found (skylandFeatures.mjs) is no longer drawn, as on the page
    page.skyRelics.forEach((r, i) => { m.compose(at.set(r.x, r.y + Math.sin(elapsed * 2.4 + i) * 0.65, r.z), q.setFromAxisAngle(up, elapsed * 1.3 + i), r.found ? zero : one); relics.setMatrixAt(i, m); });
    relics.instanceMatrix.needsUpdate = true;
    drift.position.set(Math.sin(elapsed * 0.06) * 14.0, 0, Math.cos(elapsed * 0.05) * 12.0); drift.rotation.y = elapsed * 0.005;
  };
  update(0);
  const onLand = (x, z) => page.getIslandMask(x, z) > 0.005 || page.getCloudBridgeMask(x, z) > 0.25;
  return {
    group, page, update,
    /** The page's own walkable height for feet at y (terrain, cloud deck, upper floors, bridges); -Infinity off the island. */
    sample: (x, z, y) => (onLand(x, z) ? page.getWalkableHeightAt(x, z, y) : -Infinity),
    districts: [
      { id: "arrival", name: "Cloud Arrival Platform", cx: page.CLOUD_ENTRY_POS.x, cz: page.CLOUD_ENTRY_POS.z },
      { id: "meadow", name: "South Arrival Meadow", cx: page.SPAWN_POS.x, cz: page.SPAWN_POS.z },
      { id: "lake", name: "Celestial Sky-Lake", cx: page.LAKE_CENTER.x, cz: page.LAKE_CENTER.z },
      { id: "sanctum", name: "West Autumn Sanctum", cx: page.SANCTUM_POS.x, cz: page.SANCTUM_POS.z },
      { id: "cloister", name: "Sunken Cloister", cx: page.CLOISTER_POS.x, cz: page.CLOISTER_POS.z },
      { id: "aqueduct", name: "Sky Aqueduct", cx: page.COLONNADE_POS.x, cz: page.COLONNADE_POS.z },
      { id: "observatory", name: "Alpine Astrolabe Observatory", cx: page.OBSERVATORY_POS.x, cz: page.OBSERVATORY_POS.z },
      { id: "arena", name: "Northern Citadel Arena", cx: page.BOSS_ARENA.x, cz: page.BOSS_ARENA.z },
    ],
  };
}

// ---------------------------------------------------------------------------------------------

function prepare(THREE, key, options) {
  if (key === "cloudborne") {
    const land = assembleCloudborne(THREE);
    return { group: land.group, districts: land.districts, sample: land.sample, update: (elapsed) => land.update(elapsed), source: land.page, sync: [] };
  }
  const built = key === "kazehana" ? createOwnerKazehana(THREE, options) : key === "sirocco" ? createOwnerSirocco(THREE, options) : createOwnerAethelgard(THREE, options);
  for (const pool of built.pools || []) pool.removeFromParent();
  quietSkyland(built.group);
  const standIns = key === "aethelgard" ? standInAethelgardShaders(THREE, built.group) : null;
  const sync = [];
  if (built.motes?.length) sync.push(instanceMovingMeshes(THREE, built.group, built.motes, { name: key + "-motes" }));
  const instanced = instanceMovingMeshes(THREE, built.group, (built.animated || []).filter((o) => o.isMesh), { name: key + "-moving" });
  const batched = batchMovingMeshes(THREE, built.group, instanced.left, { name: key + "-moving" });
  sync.push(instanced, batched);
  const keep = (built.animated || []).filter((o) => o.parent);
  if (standIns?.grass) keep.push(standIns.grass);
  for (const ribbon of standIns?.ribbons || []) keep.push(ribbon);
  if (standIns?.motes) keep.push(standIns.motes.mesh);
  const baked = bakeStaticMeshes(THREE, built.group, { keep, keepGeometries: built.animatedGeometries || [], name: key });
  let frame = 0;
  return {
    group: built.group, districts: built.districts || built.islands, source: built, baked, sync,
    // Aethelgard has two kinds of floor, the islands and the streams of floating time over and between
    // them: each is taken only if the feet can stand on it, so a stream overhead is not a ceiling to fall through.
    sample: key === "aethelgard"
      ? (x, z, y) => { const solid = floorForFeet(built.solid, x, z, y), stream = built.stream(x, z, y); return Math.max(solid, stream <= y + STEP ? stream : -Infinity); }
      : (x, z, y) => floorForFeet(built.sample, x, z, y),
    update(elapsed, dt, focus) {
      built.update(elapsed, dt, focus);
      standIns?.motes?.update(elapsed, elapsed);
      // Instanced pieces every frame; the vertex-set batch (Aethelgard's 300 stones, 72,000 vertices) every second one.
      for (const s of sync) if (s !== batched || (frame & 1) === 0) s.sync();
      frame++;
    },
  };
}

/**
 * Build the sky land of a vortex ("grass", "snow", "sand", "ocean") where SKYLAND_PLACES puts it.
 * Returns { id, key, name, place, group, landing, radius, box, bottom, top, floorLow, floorHigh, sample(x, y, z), update(elapsed, dt, position), stats(), dispose() }
 * in map coordinates: sample gives the floor for feet at (x, y, z) or null.
 */
export function createSkyland(THREE, id, options = {}) {
  const place = SKYLAND_PLACES[id];
  if (!place) throw new Error("No sky land at vortex " + id);
  const land = prepare(THREE, place.key, options), holder = new THREE.Group();
  holder.name = place.name; holder.position.set(place.x, place.y, place.z); holder.rotation.y = (-place.turns * Math.PI) / 2;
  holder.add(land.group); holder.userData = { role: "atlas-skyland", vortex: id, key: place.key };
  holder.updateMatrixWorld(true);
  // Extent of what is drawn (but the cloud bank, which is weather, not land), in the land's own coordinates.
  const box = new THREE.Box3(), piece = new THREE.Box3(), toLand = new THREE.Matrix4().copy(land.group.matrixWorld).invert(), local = new THREE.Matrix4();
  land.group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.skylandMoving || o.name === "cloudborne-clouds") return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(piece.copy(o.geometry.boundingBox).applyMatrix4(local.multiplyMatrices(toLand, o.matrixWorld)));
  });
  const radius = Math.max(Math.hypot(box.min.x, box.min.z), Math.hypot(box.max.x, box.min.z), Math.hypot(box.min.x, box.max.z), Math.hypot(box.max.x, box.max.z));
  // The lowest and highest floor, from a 24 m survey of the land.
  let floorLow = Infinity, floorHigh = -Infinity;
  for (let x = box.min.x; x <= box.max.x; x += 24) for (let z = box.min.z; z <= box.max.z; z += 24) {
    const h = land.sample(x, z, 1e6);
    if (Number.isFinite(h)) { floorLow = Math.min(floorLow, h); floorHigh = Math.max(floorHigh, h); }
  }
  const arriveY = land.sample(place.arrive.x, place.arrive.z, 1e6);
  if (!Number.isFinite(arriveY)) throw new Error(`${place.name}: no floor at its landing (${place.arrive.x}, ${place.arrive.z})`);
  const at = skylandToMap(place, place.arrive.x, place.arrive.z), focus = { x: 0, y: 0, z: 0 };
  // The land's own clock: it runs at `timeScale` (Aethelgard's flow of time, turned by skylandFeatures.mjs: back, still, fast).
  let disposed = false, clock = null, timeScale = 1;
  return {
    id, key: place.key, name: place.name, place, group: holder, districts: land.districts, source: land.source,
    landing: { x: at.x, y: place.y + arriveY, z: at.z },
    radius, box, bottom: place.y + box.min.y, top: place.y + box.max.y, floorLow: place.y + floorLow, floorHigh: place.y + floorHigh,
    sample(x, y, z) {
      const p = mapToSkyland(place, x, z);
      if (Math.abs(p.x) > radius + 60 || Math.abs(p.z) > radius + 60) return null;
      const h = land.sample(p.x, p.z, y - place.y);
      return Number.isFinite(h) && h + place.y <= y + STEP ? h + place.y : null;
    },
    get timeScale() { return timeScale; },
    set timeScale(v) { timeScale = Number.isFinite(v) ? v : 1; },
    update(elapsed, dt, position) {
      if (position) { const p = mapToSkyland(place, position.x, position.z); focus.x = p.x; focus.y = (position.y ?? place.y) - place.y; focus.z = p.z; }
      if (clock === null) clock = elapsed;
      const step = (dt || 0) * timeScale;
      clock += step;
      land.update(clock, step, focus);
    },
    stats: () => skylandStats(holder),
    dispose() {
      if (disposed) return; disposed = true;
      const geometries = new Set(), materials = new Set(), textures = new Set();
      holder.traverse((o) => {
        if (o.geometry) geometries.add(o.geometry);
        for (const m of [o.material].flat()) if (m) { materials.add(m); for (const t of Object.values(m)) if (t?.isTexture) textures.add(t); }
      });
      holder.removeFromParent(); geometries.forEach((g) => g.dispose()); materials.forEach((m) => m.dispose()); textures.forEach((t) => t.dispose());
    },
  };
}
