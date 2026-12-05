// Layout correction of the map sites (owner, 2026-12-05, with thirteen screenshots): "there's
// structures that are kind of like flat ... surfaces, no design interior inside of it, and it's badly
// poorly placed ... You'll see houses that are incomplete or floating in the air. You'll see things
// blocking the road ... Either they got to be removed, they have nothing to do with the quest, or they
// have to be upgraded."
//
// What those structures are: the atlas page draws each of its 45 map sites with stand-ins (boxes with
// pyramid roofs, slabs, three-stone gates, discs, cones), all set at the height of the site's centre,
// so on any slope one end hangs in the air and the other is buried, and several stand on the roads.
// The three gated towns and the Lunar Clearing already replaced theirs with the owner's own designs.
//
// What this does to the other 38 sites:
//   - every stand-in piece and the site's blue marker crystal is hidden (kept in the scene for normal
//     disposal, as the gated towns do; hidden pieces are neither floor nor wall);
//   - kept: the megalith ruins at the Woodland Shrine (MAP24), which the page builds stone by stone on
//     the ground, and the page's trees, which the botanical pass already redraws;
//   - houses: where the page stands a house, a store, a clinic, a guardhouse or a shelter, one of the
//     owner's homesteads is built instead (atlasHomesteads.mjs), in the version of the ground it
//     stands on, on the flattest spot near the page's own position that is clear of the roads and
//     the water, its door toward the road;
//   - the one site a playable quest uses, the Opening Forest Road (MAP02, chapter M01): the merchant's
//     cart was a box in the lake against the side of the bridge. A cart now stands on the bridge deck
//     beside the merchant (atlasStandIns.mjs; a stand-in, see there);
//   - the cleared sites are given back to the landscaping (trees, bushes, grass grow there again), so
//     no bare ruled rectangle is left where a site was. A house keeps its own yard clear.
// Nothing in the page's code or data changes: the 45 maps, their names, quests and places stay as the
// page has them, for the quests that are still to be built there.
import { legacyAuthoredTreeKind } from "../landscaping/atlasBotanicalReview.mjs";
import { THREADS_SITES } from "../../../story/threads/threadsStoryRuntime.mjs";
import { createHomesteadKit, buildHomestead, seatHomestead, homesteadPoint, HOMESTEAD_FOOTPRINT, HOMESTEAD_PLINTHS } from "./atlasHomesteads.mjs";
import { buildMerchantCartGeometry, MERCHANT_CART } from "./atlasStandIns.mjs";

/** Sites that already are the owner's finished designs (the gated towns, the Lunar Clearing's sanctum). */
export const FINISHED_SITES = Object.freeze(["MAP03", "MAP05", "MAP37", "MAP38"]);
/** Atlas-wide planning entries and the archive inside the hub: no structure of their own (the runtime hides them). */
export const PLANNING_ENTRIES = Object.freeze(["MAP01", "MAP07", "MAP45"]);

/**
 * Where the page stands a dwelling, as [x, z] from the site's centre (its own stand-in positions).
 * One homestead replaces each.
 */
export const SITE_HOUSES = Object.freeze({
  MAP10: Object.freeze([[-13, 0], [13, 4]]),            // Family Homes: two households
  MAP14: Object.freeze([[-14, -8], [14, -8], [0, 14]]), // Border Town: two houses and the guardhouse
  MAP24: Object.freeze([[16, -14]]),                    // Woodland Shrine: the shrine house
  MAP28: Object.freeze([[8, 16]]),                      // Tameri Water: the clinic
  MAP31: Object.freeze([[-8, -6], [-6, 12]]),           // Hamlet: a house and the storm shelter
  MAP35: Object.freeze([[-14, 0]]),                     // Frontier Store
  MAP36: Object.freeze([[-14, 0], [14, 0]]),            // Twin Writing Sanctuaries: the two pavilions
  MAP41: Object.freeze([[-10, -10]]),                   // Abandoned City Quarter: its one house
  MAP44: Object.freeze([[0, 0], [-18, 14]]),            // Public Village Settlement: two houses
});

export const SITE_RULES = Object.freeze({
  searchRadius: 40,     // how far from the page's position a house may move (m)
  searchStep: 3,
  houseSpacing: 34,     // centre to centre (a house with its roof is 23 m wide)
  roadMargin: 2.5,      // clear ground between the house's footprint and a road's edge (m)
  waterMargin: 0.6,     // the ground under a house is at least this far above the water
  maxDrop: 1.7,         // highest to lowest ground under the plinth (m): the foundation's height
  maxPorchGap: 0.62,    // floor line above the ground in front of the step (two extra treads at most)
  vortexClearance: 40,
  yardRadius: 15.5,     // kept clear of planting round a house (m from the plinth's centre)
  megalithClearance: 31, // MAP24: round the page's megalith ruins (their middle is 18 m west, 14 m north of the centre)
});

const houseBiome = (name) => (name === "desert" || name === "steppe" || name === "oasis" ? "desert" : name === "snow" || name === "alpine" ? "winter" : "forest");

function roadCentres(world) {
  const points = [];
  for (const road of world.compactedRoadSegments || []) {
    const p = road.geometry.attributes.position;
    for (let r = 0; r * 5 + 7 < p.count; r++) {
      const ax = p.getX(r * 5 + 2), az = p.getZ(r * 5 + 2), bx = p.getX(r * 5 + 7), bz = p.getZ(r * 5 + 7), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
      for (let i = 0; i < n; i++) points.push({ x: ax + ((bx - ax) * i) / n, z: az + ((bz - az) * i) / n });
    }
  }
  return points;
}

/**
 * Choose where one house stands. Returns { x, z, yaw, biome, seat, moved } or null when nothing
 * within reach is fit to build on. Deterministic: the same world gives the same answer.
 */
export function chooseHomesteadSite(world, nominal, { taken = [], avoid = [], roads = roadCentres(world), rules = SITE_RULES } = {}) {
  const heightAt = world.getTerrainHeight, waterY = world.waterMesh?.position?.y ?? -0.35, f = HOMESTEAD_FOOTPRINT;
  const vortices = (world.activeVortices || []).map((v) => ({ x: v.group?.position?.x ?? v.x, z: v.group?.position?.z ?? v.z }));
  let best = null;
  for (let dz = -rules.searchRadius; dz <= rules.searchRadius; dz += rules.searchStep) for (let dx = -rules.searchRadius; dx <= rules.searchRadius; dx += rules.searchStep) {
    const moved = Math.hypot(dx, dz); if (moved > rules.searchRadius) continue;
    const x = nominal.x + dx, z = nominal.z + dz;
    if (Math.abs(x) > 955 || Math.abs(z) > 955) continue;
    if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < rules.houseSpacing)) continue;
    if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < a.radius)) continue;
    if (vortices.some((v) => Math.hypot(v.x - x, v.z - z) < rules.vortexClearance)) continue;
    // The door looks at the nearest road within 120 m (else along the page's own +z); the three other
    // quarter turns are tried too and cost a little, so a house turns away only for better ground.
    let road = null, roadDistance = 120;
    for (const p of roads) { const d = Math.hypot(p.x - x, p.z - z); if (d < roadDistance) { roadDistance = d; road = p; } }
    const facing = road ? Math.atan2(road.x - x, road.z - z) : 0;
    for (let turn = 0; turn < 4; turn++) {
      const site = { x, z, yaw: facing + (turn * Math.PI) / 2 };
      const biome = houseBiome(world.landscapeBiome?.(x, z, heightAt(x, z)) || "meadow");
      let fit = true;
      for (let i = 0; i <= 4 && fit; i++) for (let j = 0; j <= 6 && fit; j++) {
        const p = homesteadPoint(site, -f.halfX + (2 * f.halfX * i) / 4, f.back + ((f.front + 1.6 - f.back) * j) / 6);
        const ground = heightAt(p.x, p.z);
        if (world.roadClearance?.(p.x, p.z, rules.roadMargin) || ground < waterY + rules.waterMargin || world.landscapeBiome?.(p.x, p.z, ground) === "water") fit = false;
      }
      if (!fit) continue;
      const seat = seatHomestead(heightAt, site, biome);
      if (seat.drop > rules.maxDrop || seat.gap > rules.maxPorchGap) continue;
      // Level ground first, but not at any distance: 1 m of foundation is worth about 18 m of walking.
      const cost = seat.drop * 2.2 + seat.gap * 3 + moved * 0.12 + (turn ? 1.2 : 0) + (road ? Math.max(0, roadDistance - 45) * 0.03 : 0);
      if (!best || cost < best.cost - 1e-9) best = { ...site, biome, seat, moved, cost, roadDistance: road ? roadDistance : null };
    }
  }
  return best;
}

function countMeshes(object) { let n = 0; object.traverse((o) => { if (o.isMesh) n++; }); return n; }

/** The bridge deck under (x, z): its height, or null off the deck. */
function deckAt(THREE, floors, x, z) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 400, z), new THREE.Vector3(0, -1, 0));
  const hit = ray.intersectObjects(floors || [], false)[0];
  return hit ? hit.point.y : null;
}

/**
 * Hide the page's stand-ins at every site that is not one of the owner's finished designs. Run after
 * the water crossings (which turn the page's bridge placeholders into real bridges first) and before
 * the roads are built, so the 10 m lane modules of the site kits (MAP30, MAP44) are not turned into
 * stray lengths of road that lead from nowhere to nowhere.
 * Returns { hidden: { code: pieces }, kept: { code: meshes }, released: Set<code>, hiddenPieces }.
 */
export function releaseAtlasSites(world) {
  if (world.siteRelease) return world.siteRelease;
  const hidden = {}, released = new Set(), kept = {};
  const skip = new Set([...FINISHED_SITES, ...PLANNING_ENTRIES]);
  for (const group of world.landmarksGroup.children) {
    const code = group.userData?.data?.code;
    if (!code || skip.has(code) || group.visible === false) continue;
    let pieces = 0, keptHere = 0;
    for (const child of group.children) {
      if (child.visible === false) continue;
      const tree = legacyAuthoredTreeKind(child, world) !== null;
      const megaliths = code === "MAP24" && child.isGroup && countMeshes(child) > 40;
      if (tree || megaliths) { keptHere += countMeshes(child); continue; }
      pieces += countMeshes(child);
      child.visible = false; child.userData.layoutReleased = true;
    }
    hidden[code] = pieces; if (keptHere) kept[code] = keptHere;
    released.add(code);
  }
  world.releasedMapSites = released; // read by atlasLandscapeProtection: these footprints are open land again
  world.siteRelease = { hidden, kept, released, hiddenPieces: Object.values(hidden).reduce((sum, n) => sum + n, 0) };
  return world.siteRelease;
}

/**
 * Build the homesteads and the merchant's cart (and hide the stand-ins, if releaseAtlasSites has not
 * run yet). Run after the roads and bridges are in place (world.roadClearance) and before the
 * landscaping passes plant anything.
 */
export function correctAtlasSites(THREE, world, { document, waterCrossings = null, rules = SITE_RULES } = {}) {
  const root = new THREE.Group(); root.name = "atlas-layout-correction";
  const { hidden, kept, released, hiddenPieces } = releaseAtlasSites(world);
  world.root.add(root);

  // Homesteads.
  const kit = createHomesteadKit(THREE, { document });
  const roads = roadCentres(world), homesteads = [], skipped = [], floors = [], colliders = [], protectedAreas = [];
  for (const [code, houses] of Object.entries(SITE_HOUSES)) {
    const map = world.MAPS_DATA.find((m) => m.code === code);
    if (!map) continue;
    const avoid = code === "MAP24" ? [{ x: map.x - 18, z: map.z + 14, radius: rules.megalithClearance }] : [];
    houses.forEach(([dx, dz], index) => {
      const nominal = { x: map.x + dx, z: map.z + dz };
      const site = chooseHomesteadSite(world, nominal, { taken: homesteads.map((h) => h.site), avoid, roads, rules });
      if (!site) { skipped.push({ code, index, nominal }); return; }
      const house = buildHomestead(THREE, kit, site.biome, site, site.seat, { name: `homestead-${code.toLowerCase()}-${index + 1}` });
      house.code = code; house.nominal = nominal; house.moved = site.moved; house.roadDistance = site.roadDistance;
      root.add(house.group); house.group.updateMatrixWorld(true);
      homesteads.push(house); floors.push(...house.floors); colliders.push(...house.colliders);
      const yard = homesteadPoint(site, 0, HOMESTEAD_PLINTHS[site.biome].z + 0.8);
      protectedAreas.push({ x: yard.x, z: yard.z, radius: rules.yardRadius });
    });
  }

  // The merchant's cart on the bridge deck at the Opening Forest Road, behind where the merchant stands.
  let cart = null;
  const merchant = THREADS_SITES.aldren, deck = deckAt(THREE, waterCrossings?.floors, merchant.x, merchant.z);
  if (deck !== null) {
    // The deck's direction here, from the road's own centre line; the cart stands 2.4 m further along
    // the bridge (away from the hub) and against the curb on the merchant's side.
    let a = null, b = null, nearest = Infinity;
    for (let i = 0; i + 1 < roads.length; i++) { const d = Math.hypot(roads[i].x - merchant.x, roads[i].z - merchant.z); if (d < nearest && Math.hypot(roads[i + 1].x - roads[i].x, roads[i + 1].z - roads[i].z) < 4) { nearest = d; a = roads[i]; b = roads[i + 1]; } }
    if (a && nearest < 3) {
      let fx = b.x - a.x, fz = b.z - a.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
      const hub = { x: 0, z: 0 }; if (fx * (hub.x - merchant.x) + fz * (hub.z - merchant.z) > 0) { fx = -fx; fz = -fz; } // forward = away from the hub
      const t = (merchant.x - a.x) * fx + (merchant.z - a.z) * fz, centre = { x: a.x + fx * t, z: a.z + fz * t };
      let rx = -fz, rz = fx; if (rx * (merchant.x - centre.x) + rz * (merchant.z - centre.z) < 0) { rx = -rx; rz = -rz; } // toward the merchant's side
      const along = MERCHANT_CART.halfLength + 0.75, side = 2.16 - MERCHANT_CART.halfWidth - 0.05; // 2.16 m: the kit's curb line
      const x = centre.x + fx * along + rx * side, z = centre.z + fz * along + rz * side, y = deckAt(THREE, waterCrossings.floors, x, z);
      if (y !== null) {
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02, flatShading: true }); material.name = "stand-in-merchant-cart";
        const mesh = new THREE.Mesh(buildMerchantCartGeometry(THREE), material);
        mesh.name = "merchant-cart"; mesh.position.set(x, y, z); mesh.rotation.y = Math.atan2(fx, fz); mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.standIn = true; root.add(mesh);
        const solid = new THREE.Mesh(new THREE.BoxGeometry(MERCHANT_CART.halfWidth * 2, MERCHANT_CART.height, MERCHANT_CART.halfLength * 2), new THREE.MeshBasicMaterial({ visible: false }));
        solid.name = "merchant-cart-collider"; solid.position.set(x, y + MERCHANT_CART.height / 2, z); solid.rotation.y = mesh.rotation.y; solid.userData.ownerInstanceId = "atlas:merchant-cart";
        root.add(solid); colliders.push(solid);
        cart = { mesh, solid, x, y, z, yaw: mesh.rotation.y, passage: 2.16 + side - MERCHANT_CART.halfWidth };
      }
    }
  }
  root.updateMatrixWorld(true);
  world.layoutProtectedAreas = protectedAreas; // read by atlasLandscapeProtection: these circles stay clear (house yards)
  return {
    root, kit, hidden, kept, released, homesteads, skipped, floors, colliders, cart, protectedAreas, hiddenPieces,
    update(position) { for (const house of homesteads) house.update(position); },
    dispose() { for (const house of homesteads) house.dispose(); kit.dispose(); root.removeFromParent(); },
  };
}
