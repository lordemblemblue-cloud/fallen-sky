// Layout correction of the atlas (owner, 2026-12-05): the page's stand-in structures are gone from the
// map sites, the owner's homesteads stand where it had houses and sit on the ground, every bush is one
// of the owner's seven species, the bamboo is bamboo, nothing stands on a road, and the roads have
// broken edges with planting along them.
import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import * as THREE from "three";
import { atlasCanvasDocument as document } from "./canvasStub.mjs";
import { createOwnerAtlasRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";
import { atlasLandscapeProtection } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasSurfaceReview.mjs";
import { legacyAuthoredTreeKind } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasBotanicalReview.mjs";
import {
  FINISHED_SITES, PLANNING_ENTRIES, SITE_HOUSES, SITE_RULES,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/layout/atlasSiteCorrection.mjs";
import {
  HOMESTEAD_BIOMES, HOMESTEAD_FOOTPRINT, HOMESTEAD_PLINTHS, buildHomestead, createHomesteadKit, homesteadPoint, seatHomestead,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/layout/atlasHomesteads.mjs";
import {
  BUSH_FIELD, BUSH_SPECIES_BY_BIOME, bushSpeciesAt, createBushKit,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/layout/atlasBushes.mjs";
import { OWNER_BUSH_SPECIES } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/layout/ownerBushStudio.mjs";
import { ROAD_EDGE, dryRoadRuns } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/layout/atlasRoadVerges.mjs";
import { BAMBOO_CLUMP, MERCHANT_CART, buildBambooClumpGeometry, buildMerchantCartGeometry } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/layout/atlasStandIns.mjs";
import { isPageBamboo, isPageBush } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/layout/atlasLegacyScatter.mjs";
import { THREADS_SITES } from "../../../../src/components/game3d/story/threads/threadsStoryRuntime.mjs";
import {
  collectFallenSkyBlockerShapes, createFallenSkyBlockerIndex, fallenSkyCapsuleContacts,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

const triangles = (geometry) => (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;

test("the owner's pages are in the game as written: the generated modules are what the import tool gives", () => {
  const tool = fileURLToPath(new URL("../../../../tools/fallen-sky-atlas/layout-correction/import-owner-pages.mjs", import.meta.url));
  const out = execFileSync(process.execPath, [tool, "--check"], { encoding: "utf8" });
  assert.match(out, /in step: .*ownerHomesteads\.mjs/);
  assert.match(out, /in step: .*ownerBushStudio\.mjs/);
  assert.doesNotMatch(out, /DIFFERS/);
});

test("homesteads: one shell in three versions, each with its interior, and a seat that leaves no gap on a slope", () => {
  const kit = createHomesteadKit(THREE, { document });
  assert.deepEqual([...HOMESTEAD_BIOMES], ["forest", "desert", "winter"]);
  assert.deepEqual([kit.dims.W, kit.dims.D, kit.dims.wallH], [18, 16, 5], "the page's 18 x 16 x 5 m shell");
  assert.equal(kit.wallColliders.length, 5, "the page's own five wall boxes (the doorway is the gap in the front wall)");
  for (const biome of HOMESTEAD_BIOMES) {
    const v = kit.versions[biome];
    assert.ok(v.exterior.length > 3 && v.interior.length > 3, `${biome} has an exterior and an interior`);
    assert.ok(v.triangles.exterior > 1000 && v.triangles.interior > 400, JSON.stringify(v.triangles));
    for (const part of [...v.exterior, ...v.interior]) assert.ok(part.geometry.attributes.position.count > 0 && part.material.isMaterial);
  }
  // The three versions differ (walls, roof, furniture): not one house drawn three times.
  assert.notEqual(kit.versions.forest.triangles.exterior, kit.versions.desert.triangles.exterior);
  assert.notEqual(kit.versions.desert.triangles.interior, kit.versions.winter.triangles.interior);

  // A hillside falling 1 m in 10 toward +x and +z.
  const slope = (x, z) => 20 - 0.1 * x - 0.06 * z;
  for (const biome of HOMESTEAD_BIOMES) for (const yaw of [0, 0.9, Math.PI]) {
    const site = { x: 40, z: -30, yaw }, seat = seatHomestead(slope, site, biome), plinth = HOMESTEAD_PLINTHS[biome], f = HOMESTEAD_FOOTPRINT;
    const house = buildHomestead(THREE, kit, biome, site, seat, { name: "test-house" });
    house.group.updateMatrixWorld(true);
    const foundation = house.group.children.find((c) => c.name === "test-house-foundation");
    const box = new THREE.Box3().setFromObject(foundation);
    let highest = -Infinity, lowest = Infinity;
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      const p = homesteadPoint(site, -f.halfX + (2 * f.halfX * i) / 8, f.back + ((plinth.z + plinth.depth / 2 - f.back) * j) / 8), h = slope(p.x, p.z);
      highest = Math.max(highest, h); lowest = Math.min(lowest, h);
    }
    assert.ok(Math.abs(seat.y - (highest - 0.02)) < 0.05, `${biome}: the floor line is at the highest ground under the plinth (${seat.y} vs ${highest})`);
    assert.ok(seat.drop > 0.5, "the test slope does drop under the house");
    assert.ok(box.min.y < lowest - 0.3, `${biome} yaw ${yaw}: the foundation goes ${(lowest - box.min.y).toFixed(2)} m into the lowest ground: no corner hangs in the air`);
    assert.ok(box.max.y <= seat.y + 0.06, "and stops under the plinth");
    // The porch: the step's base reaches the ground, and there is a tread for every 0.3 m still to go.
    const stepBase = new THREE.Box3().setFromObject(house.group.children.find((c) => c.name === "test-house-step-base"));
    assert.ok(stepBase.min.y < seat.front - 0.3, "the step stands in the ground");
    assert.equal(house.floors.filter((m) => m.name.includes("tread-")).length, seat.treads);
    assert.equal(house.colliders.length, 5);
    assert.ok(house.floors.length >= 3, "plinth, step and room floor are ground");
    house.update({ x: 40, z: -30 }); assert.equal(house.interior.visible, true, "the interior is drawn from near");
    house.update({ x: 400, z: -30 }); assert.equal(house.interior.visible, false, "and not from far away");
    house.dispose();
  }
  kit.dispose();
});

test("bushes: the owner's seven species, each in a full and a game version, chosen by the ground", () => {
  assert.deepEqual(OWNER_BUSH_SPECIES.map((s) => s.id ?? s).sort(), ["desert_agave_sage", "forest_birch", "forest_blackberry", "forest_fern", "forest_hazel", "forest_holly", "winter_frostberry"]);
  assert.deepEqual(BUSH_SPECIES_BY_BIOME.forest.length, 5);
  assert.deepEqual([...BUSH_SPECIES_BY_BIOME.winter], ["winter_frostberry"]);
  assert.deepEqual([...BUSH_SPECIES_BY_BIOME.desert], ["desert_agave_sage"]);
  const kit = createBushKit(THREE, { document });
  assert.equal(Object.keys(kit.species).length, 7);
  for (const [id, s] of Object.entries(kit.species)) {
    const hero = triangles(s.hero), game = triangles(s.game);
    assert.ok(hero > 1000, `${id} full version ${hero}`);
    assert.ok(game >= 100 && game <= 600 && game < hero / 3, `${id} game version ${game} of ${hero}`); // the page's own low versions: 130 (agave) to 544 (frostberry)
    for (const g of [s.hero, s.game]) {
      g.computeBoundingBox();
      assert.ok(g.boundingBox.min.y > -0.35 && g.boundingBox.min.y < 0.2 && g.boundingBox.max.y > 0.4, `${id} stands on its origin (${g.boundingBox.min.y.toFixed(2)}..${g.boundingBox.max.y.toFixed(2)})`);
      assert.equal(g.attributes.color.count, g.attributes.position.count, "leaf and wood colours are in the vertices");
    }
    assert.equal(s.material.onBeforeCompile.toString().includes("uTime"), false, "no wind hook: a bush does not swim");
  }
  kit.dispose();
  const field = (o) => ({ snow: 0, desert: 0, steppe: 0, forest: 0.5, oasis: 0, y: 5, line: 60, water: 0, ...o });
  for (let i = 0; i < 40; i++) {
    const x = i * 37 - 600, z = i * 53 - 800, roll = (i * 0.37) % 1;
    assert.equal(bushSpeciesAt(x, z, field({ snow: 0.9 }), roll), "winter_frostberry");
    assert.equal(bushSpeciesAt(x, z, field({ y: 80 }), roll), "winter_frostberry", "above the snow line");
    assert.equal(bushSpeciesAt(x, z, field({ desert: 0.9 }), roll), "desert_agave_sage");
    assert.equal(bushSpeciesAt(x, z, field({ steppe: 0.8 }), roll), "desert_agave_sage");
    assert.ok(BUSH_SPECIES_BY_BIOME.forest.includes(bushSpeciesAt(x, z, field(), roll)));
  }
  // Thickets: over a 30 m patch one species leads, across the map all five turn up.
  const seen = new Set();
  for (let x = -900; x <= 900; x += 45) for (let z = -900; z <= 900; z += 45) seen.add(bushSpeciesAt(x, z, field(), 0.1));
  assert.equal(seen.size, 5);
});

test("stand-ins made for this correction: a covered cart that fits the bridge, and bamboo that reads as bamboo", () => {
  const cart = buildMerchantCartGeometry(THREE); cart.computeBoundingBox();
  assert.ok(cart.boundingBox.max.x - cart.boundingBox.min.x <= MERCHANT_CART.halfWidth * 2 + 0.5, "narrower than half the 4.3 m deck");
  assert.ok(cart.boundingBox.min.y > -0.05 && cart.boundingBox.max.y < MERCHANT_CART.height + 0.3);
  const near = buildBambooClumpGeometry(THREE), far = buildBambooClumpGeometry(THREE, { far: true });
  near.computeBoundingBox();
  assert.ok(near.boundingBox.max.y > 8 && near.boundingBox.max.y < BAMBOO_CLUMP.height + 0.8, "culms up to 8.6 m, as tall as the page's 9.5 m sticks sunk in the ground");
  assert.ok(triangles(near) <= 1000 && triangles(far) <= 200 && triangles(far) < triangles(near) / 3, `${triangles(near)} / ${triangles(far)} triangles`);
  cart.dispose(); near.dispose(); far.dispose();
});

// ---------------------------------------------------------------------------------------------
// The map itself: one build for the rest of the file.
const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
const world = runtime.world, layout = runtime.layoutCorrection;
scene.updateMatrixWorld(true);
const waterY = world.waterMesh.position.y;
const ray = new THREE.Raycaster();
const groundAt = (x, z, refY) => {
  ray.set(new THREE.Vector3(x, 1500, z), new THREE.Vector3(0, -1, 0)); ray.far = 4000;
  const hits = ray.intersectObjects(runtime.getWalkableSurfaces(), true);
  return (hits.find((h) => h.point.y <= refY + 1.1) ?? hits.at(-1))?.point.y ?? null;
};
const blockerIndex = () => createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
const site = (code) => world.landmarksGroup.children.find((g) => g.userData.data?.code === code);

test("map sites: every stand-in piece is hidden at the 38 sites; the megalith ruins, the trees and the owner's finished sites stay", () => {
  assert.equal(layout.released.size, 38);
  assert.equal(layout.hiddenPieces, Object.values(layout.hidden).reduce((a, b) => a + b, 0));
  assert.ok(layout.hiddenPieces > 380, String(layout.hiddenPieces));
  for (const code of [...FINISHED_SITES, ...PLANNING_ENTRIES]) assert.ok(!layout.released.has(code), code);
  for (const code of layout.released) {
    for (const child of site(code).children) {
      if (!child.visible) continue;
      // A page tree, as the botanical pass has since redrawn it (it adds its own tree to the page's group).
      const tree = legacyAuthoredTreeKind(child, world) !== null || child.children.some((c) => c.name === "owner-botanical-authored-tree");
      // (the sites' static meshes are drawn merged, performance/atlasDrawBudget.mjs: a merged mesh counts its parts)
      let meshes = 0; child.traverse((o) => { if (o.isMesh) meshes += o.userData.mergedParts || 1; });
      assert.ok(tree || (code === "MAP24" && child.isGroup && meshes > 40), `${code}: a visible piece that is neither a tree nor the megalith ruins (${child.name || child.type}, ${meshes} meshes)`);
    }
  }
  assert.ok(layout.kept.MAP24 > 80, "the Woodland Shrine keeps its megalith ruins");
  // The three gated towns are untouched: their town group is still there and drawn.
  for (const code of ["MAP05", "MAP37", "MAP38"]) assert.ok(site(code).children.some((c) => c.visible && c.userData?.role === "territory-town"), code);
  // A hidden piece is neither ground nor wall anywhere on the map.
  const hidden = new Set();
  for (const code of layout.released) for (const child of site(code).children) if (!child.visible) child.traverse((o) => hidden.add(o));
  for (const m of world.MAPS_DATA) {
    runtime.updateFocus({ x: m.x, z: m.z });
    for (const piece of [...runtime.getWalkableSurfaces(), ...runtime.getBlockingColliders()]) assert.ok(!hidden.has(piece), `${m.code}: hidden piece ${piece.name} still collides`);
  }
  // The 10 m lane modules of two site kits are not turned into stray lengths of road.
  let stray = 0; world.roadForge.group.traverse((o) => { if (/-local$/.test(o.name)) stray++; });
  assert.equal(stray, 0);
  // The page's own data is as it was: 45 maps, with their quests.
  assert.equal(world.MAPS_DATA.length, 45);
  assert.ok(world.MAPS_DATA.filter((m) => (m.quests || []).length).length >= 40);
});

test("homesteads stand where the page had houses: seated, clear of roads, water and each other, in the version of their ground", () => {
  const wanted = Object.values(SITE_HOUSES).reduce((n, list) => n + list.length, 0);
  assert.equal(wanted, 15);
  assert.equal(layout.homesteads.length, wanted, `not placed: ${JSON.stringify(layout.skipped)}`);
  assert.deepEqual(layout.skipped, []);
  const vortices = world.activeVortices.map((v) => v.group.position);
  for (const house of layout.homesteads) {
    const { site: s, seat, biome } = house, plinth = HOMESTEAD_PLINTHS[biome], f = HOMESTEAD_FOOTPRINT, where = `${house.group.name} at (${s.x}, ${s.z})`;
    const map = world.MAPS_DATA.find((m) => m.code === house.code);
    assert.ok(house.moved <= SITE_RULES.searchRadius + 1e-6, `${where} is ${house.moved.toFixed(1)} m from the page's position`);
    assert.ok(Math.hypot(s.x - map.x, s.z - map.z) < SITE_RULES.searchRadius + 30, `${where} belongs to ${map.name}`);
    // Seat: the floor line is the highest ground under the plinth; the foundation reaches below the lowest.
    assert.ok(seat.drop <= SITE_RULES.maxDrop && seat.gap <= SITE_RULES.maxPorchGap, `${where} drop ${seat.drop.toFixed(2)} gap ${seat.gap.toFixed(2)}`);
    const foundation = new THREE.Box3().setFromObject(house.group.children.find((c) => c.name.endsWith("-foundation")));
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
      const p = homesteadPoint(s, -plinth.width / 2 + 0.3 + ((plinth.width - 0.6) * i) / 6, plinth.z - plinth.depth / 2 + 0.3 + ((plinth.depth - 0.6) * j) / 6), ground = world.getTerrainHeight(p.x, p.z);
      assert.ok(ground <= seat.y + 0.03, `${where}: the ground does not come through the floor (${ground.toFixed(2)} vs ${seat.y.toFixed(2)})`);
      assert.ok(foundation.min.y < ground - 0.2, `${where}: nothing hangs in the air (foundation ${foundation.min.y.toFixed(2)}, ground ${ground.toFixed(2)})`);
    }
    // Clear of roads and water, with the porch.
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 6; j++) {
      const p = homesteadPoint(s, -f.halfX + (2 * f.halfX * i) / 4, f.back + ((f.front - f.back) * j) / 6), ground = world.getTerrainHeight(p.x, p.z);
      assert.ok(!world.roadClearance(p.x, p.z, 2), `${where} stands on a road`);
      assert.ok(ground > waterY + 0.5, `${where} stands in water`);
    }
    for (const other of layout.homesteads) if (other !== house) assert.ok(Math.hypot(other.site.x - s.x, other.site.z - s.z) >= SITE_RULES.houseSpacing - 1e-6, `${where} too close to ${other.group.name}`);
    for (const v of vortices) assert.ok(Math.hypot(v.x - s.x, v.z - s.z) >= SITE_RULES.vortexClearance, `${where} in a vortex`);
    // Version by ground: adobe on dry ground, the log house in the green.
    const f0 = world.surfacePainter.fieldsAt(s.x, s.z), dry = Math.max(f0.desert, f0.steppe, f0.oasis) > 0.5;
    assert.equal(biome, dry ? "desert" : "forest", `${where} is the ${biome} version on ${JSON.stringify({ desert: f0.desert.toFixed(2), steppe: f0.steppe.toFixed(2), oasis: f0.oasis.toFixed(2), snow: f0.snow.toFixed(2) })}`);
    assert.ok(f0.snow < 0.5, "no page house site lies in the snow (the winter lodge is a request to the owner)");
  }
  assert.ok(layout.homesteads.some((h) => h.biome === "forest") && layout.homesteads.some((h) => h.biome === "desert"));
});

test("a homestead is a house in the game: you walk in through the door onto its floor, and its walls stop you", () => {
  for (const house of [layout.homesteads.find((h) => h.biome === "forest"), layout.homesteads.find((h) => h.biome === "desert")]) {
    const s = house.site, plinth = HOMESTEAD_PLINTHS[house.biome], where = house.group.name;
    runtime.updateFocus({ x: s.x, z: s.z });
    const walk = runtime.getWalkableSurfaces(), walls = runtime.getBlockingColliders();
    for (const floor of house.floors) assert.ok(walk.includes(floor), `${where}: ${floor.name} is ground`);
    for (const wall of house.colliders) assert.ok(walls.includes(wall) && !walk.includes(wall), `${where}: ${wall.name} is a wall`);
    for (const mesh of house.group.children) if (mesh.isMesh && /exterior|interior/.test(mesh.name)) assert.ok(!walk.includes(mesh) && !walls.includes(mesh), "the drawn pieces are not collided with (the boxes are)");
    // From the yard, up the step, through the doorway to the middle of the room.
    const index = blockerIndex();
    const start = homesteadPoint(s, 0, plinth.stepZ + 4.5);
    let y = groundAt(start.x, start.z, world.getTerrainHeight(start.x, start.z)), highest = -Infinity;
    for (let d = plinth.stepZ + 4.5; d >= 0; d -= 0.2) {
      const p = homesteadPoint(s, 0, d), g = groundAt(p.x, p.z, y);
      assert.ok(g - y <= 0.42 && y - g <= 0.5, `${where}: step of ${(g - y).toFixed(2)} m at ${d.toFixed(1)} m from the middle of the room`);
      assert.deepEqual(fallenSkyCapsuleContacts({ x: p.x, y: g, z: p.z }, 0.42, index, { height: 1.7 }).map((c) => c.label), [], `${where}: blocked in the doorway at ${d.toFixed(1)}`);
      y = g; highest = Math.max(highest, g);
    }
    assert.ok(Math.abs(y - (house.seat.y + 0.65 + 0.12)) < 0.12, `${where}: standing on the room floor at ${y.toFixed(2)} (floor line ${house.seat.y.toFixed(2)})`);
    // Into a side wall and the back wall from inside: stopped.
    for (const [x, z] of [[8.6, 0], [-8.6, 0], [0, -7.6]]) {
      const p = homesteadPoint(s, x, z);
      assert.ok(fallenSkyCapsuleContacts({ x: p.x, y, z: p.z }, 0.42, index, { height: 1.7 }).length > 0, `${where}: the wall at (${x}, ${z}) stops the player`);
    }
    // And from outside beside the door.
    const beside = homesteadPoint(s, 5.5, 8.2);
    assert.ok(fallenSkyCapsuleContacts({ x: beside.x, y: house.seat.y + 0.2, z: beside.z }, 0.42, index, { height: 1.7 }).length > 0, `${where}: the front wall beside the door stops the player`);
  }
});

test("planting keeps out of the yards, and the cleared sites are open land again for the light planting only", () => {
  const all = atlasLandscapeProtection(world), light = atlasLandscapeProtection(world, { released: true });
  const quiet = world.MAPS_DATA.find((m) => m.code === "MAP15"); // a cleared site with no road through it
  assert.equal(all(quiet.x, quiet.z), true, "the botanical trees still keep off a cleared site (their number is unchanged)");
  assert.equal(light(quiet.x, quiet.z), false, "the low-poly trees, bushes, flowers and grass grow there again");
  const hub = world.MAPS_DATA.find((m) => m.code === "MAP05");
  assert.equal(light(hub.x + 10, hub.z + 10), true, "a finished site stays protected");
  const trees = [...(world.lowPolyForest?.trees || []), ...(world.botanicalReview?.treePoints || [])];
  const bushes = world.studioProps.bushField.bushes(), rocks = world.studioProps.plan.rocks;
  assert.ok(trees.length > 5000 && bushes.length > 2000);
  for (const yard of world.layoutProtectedAreas) {
    assert.equal(all(yard.x, yard.z), true); assert.equal(light(yard.x, yard.z), true);
    for (const [kind, list] of [["tree", trees], ["bush", bushes], ["rock", rocks]]) {
      const inside = list.filter((p) => Math.hypot(p.x - yard.x, p.z - yard.z) < yard.radius - 0.5);
      assert.equal(inside.length, 0, `${inside.length} ${kind}(s) in the yard at (${yard.x.toFixed(0)}, ${yard.z.toFixed(0)})`);
    }
  }
  // Something does grow on the cleared sites.
  const grown = [...layout.released].filter((code) => {
    const m = world.MAPS_DATA.find((q) => q.code === code);
    return [...trees, ...bushes].some((p) => Math.abs(p.x - m.x) < m.w / 2 && Math.abs(p.z - m.z) < m.d / 2);
  });
  assert.ok(grown.length >= 24, `${grown.length} of 38 cleared sites have trees or bushes on them`);
});

test("chapter 1's merchant stands on the bridge deck with his cart beside him, and the bridge stays passable", () => {
  const m = THREADS_SITES.aldren;
  runtime.updateFocus({ x: m.x, z: m.z });
  const down = (x, z, list) => { ray.set(new THREE.Vector3(x, 400, z), new THREE.Vector3(0, -1, 0)); ray.far = 1000; return ray.intersectObjects(list, false)[0]?.point.y ?? null; };
  const deck = down(m.x, m.z, runtime.waterCrossings.floors);
  assert.ok(deck !== null, "there is bridge deck under the merchant");
  assert.ok(deck > waterY + 0.5 && world.getTerrainHeight(m.x, m.z) < waterY, `the deck (${deck.toFixed(2)}) carries him over the lake (bed ${world.getTerrainHeight(m.x, m.z).toFixed(2)}, water ${waterY})`);
  const index = blockerIndex();
  assert.deepEqual(fallenSkyCapsuleContacts({ x: m.x, y: deck, z: m.z }, 0.4, index, { height: 1.7 }).map((c) => c.label), [], "he is not standing in a railing or in the cart");
  const cart = layout.cart;
  assert.ok(cart, "the cart was placed");
  assert.ok(Math.abs(cart.y - down(cart.x, cart.z, runtime.waterCrossings.floors)) < 0.02, "its wheels are on the deck");
  const gap = Math.hypot(cart.x - m.x, cart.z - m.z);
  assert.ok(gap > MERCHANT_CART.halfLength * 0.6 && gap < 4.5, `the cart is beside him (${gap.toFixed(2)} m)`);
  assert.ok(runtime.getBlockingColliders().includes(cart.solid), "the cart is solid");
  assert.ok(cart.passage >= 2.6, `${cart.passage.toFixed(2)} m of deck stays free beside the cart`);
  // Walk the deck's centre line past the merchant and the cart: never stopped.
  const centre = []; { const pos = world.compactedRoadSegments[0].geometry.attributes.position; for (let r = 0; r * 5 + 2 < pos.count; r++) centre.push({ x: pos.getX(r * 5 + 2), z: pos.getZ(r * 5 + 2) }); }
  let nearest = 0; centre.forEach((p, i) => { if (Math.hypot(p.x - m.x, p.z - m.z) < Math.hypot(centre[nearest].x - m.x, centre[nearest].z - m.z)) nearest = i; });
  assert.ok(Math.hypot(centre[nearest].x - m.x, centre[nearest].z - m.z) < 2.2, "the merchant is within the deck's width of the road's centre line");
  for (let i = Math.max(0, nearest - 30); i < Math.min(centre.length - 1, nearest + 30); i++) for (let t = 0; t < 1; t += 0.25) {
    const x = centre[i].x + (centre[i + 1].x - centre[i].x) * t, z = centre[i].z + (centre[i + 1].z - centre[i].z) * t;
    // The far lane from the cart: 0.9 m off the centre line, away from the cart.
    const side = Math.sign((cart.x - x) * (centre[i + 1].z - centre[i].z) - (cart.z - z) * (centre[i + 1].x - centre[i].x)) || 1;
    const l = Math.hypot(centre[i + 1].x - centre[i].x, centre[i + 1].z - centre[i].z) || 1, px = x - side * ((centre[i + 1].z - centre[i].z) / l) * 0.9, pz = z + side * ((centre[i + 1].x - centre[i].x) / l) * 0.9;
    const y = down(px, pz, runtime.waterCrossings.floors);
    if (y === null) continue;
    assert.deepEqual(fallenSkyCapsuleContacts({ x: px, y, z: pz }, 0.4, index, { height: 1.7 }).filter((c) => !/aldren/i.test(c.label || "")).map((c) => c.label), [], `the free lane is blocked at (${px.toFixed(1)}, ${pz.toFixed(1)})`);
  }
});

test("every bush on the map is one of the owner's species, by its ground; the page's ball bushes and bare sticks are not drawn", () => {
  const props = world.studioProps, field = props.bushField, counts = field.counts();
  assert.equal(Object.keys(counts).length, 7);
  for (const [id, n] of Object.entries(counts)) assert.ok(n >= 100, `${id}: ${n}`);
  assert.equal(field.count, Object.values(counts).reduce((a, b) => a + b, 0));
  assert.equal(field.count, props.plan.bushes.length + world.pageScatter.bushes, "the landscaping's bushes and the page's own, replaced one for one");
  assert.ok(world.pageScatter.bushes > 250, String(world.pageScatter.bushes));
  let balls = 0, sticks = 0, drawnBalls = 0, drawnSticks = 0;
  world.root.traverse((o) => {
    if (!o.isInstancedMesh) return;
    let shown = o.count > 0; for (let p = o; p && shown; p = p.parent) if (!p.visible) shown = false;
    if (isPageBush(o)) { balls++; if (shown) drawnBalls++; }
    if (isPageBamboo(o)) { sticks++; if (shown) drawnSticks++; }
  });
  assert.ok(balls > 0 && sticks > 0, "the page's scatter is still in the scene (for disposal)");
  assert.equal(drawnBalls, 0, "no ball bush is drawn");
  assert.equal(drawnSticks, 0, "no bare bamboo stick is drawn");
  assert.equal(world.pageScatter.bamboo, 160, "a clump stands where each of the page's 160 sticks stood");
  // Species by ground, for every bush.
  for (const b of field.bushes()) {
    const f = world.surfacePainter.fieldsAt(b.x, b.z), snowy = Math.max(f.snow, f.y > f.line ? 1 : 0), dry = Math.max(f.desert, f.steppe * 0.9);
    const expected = snowy > 0.5 ? "winter" : dry > 0.5 ? "desert" : "forest";
    assert.ok(BUSH_SPECIES_BY_BIOME[expected].includes(b.species), `${b.species} on ${expected} ground at (${b.x.toFixed(0)}, ${b.z.toFixed(0)})`);
    assert.ok(b.y <= world.getTerrainHeight(b.x, b.z) + 1e-6, "rooted in the ground");
    assert.ok(!world.roadClearance(b.x, b.z, 0.8), "not on a road");
  }
  // Near the player the nearest bushes are drawn in the full version, the rest in the game version; never both.
  const sample = field.bushes().find((b) => field.bushes().filter((o) => Math.hypot(o.x - b.x, o.z - b.z) < 12).length >= 3);
  world.updateNearField({ x: sample.x + 1, y: sample.y, z: sample.z + 1 }, true);
  assert.ok(field.heroCount >= 1 && field.heroCount <= BUSH_FIELD.heroMax, `${field.heroCount} full-detail bushes`);
  // (the hero batches keep a fixed count, landscaping/floraDetail.mjs: a slot not in use holds a zero-scale matrix)
  const placed = (m) => { let n = 0; for (let i = 0; i < m.count; i++) if ([0, 1, 2, 4, 5, 6, 8, 9, 10].some((k) => m.instanceMatrix.array[i * 16 + k] !== 0)) n++; return n; };
  const heroDrawn = field.root.children.filter((m) => m.visible && m.name.startsWith("bush-studio-hero-")).reduce((n, m) => n + placed(m), 0);
  assert.equal(heroDrawn, field.heroCount);
  world.updateNearField({ x: sample.x + 1, y: sample.y + 200, z: sample.z + 1 }, true);
  assert.equal(field.heroCount, 0, "none from the air");
  // No bush is wired to the page's wind (the hook that made the ball bushes swim).
  for (const m of field.root.children) assert.ok(!m.material.userData?.shader && !String(m.material.onBeforeCompile).includes("uTime"), m.name);
});

test("the near field follows the player between cell changes (the game reports the position every frame through the wind glider)", () => {
  assert.equal(typeof world.updateNearField, "function");
  const field = world.studioProps.bushField, bushes = field.bushes();
  const a = bushes.find((b) => bushes.filter((o) => Math.hypot(o.x - b.x, o.z - b.z) < 10).length >= 2);
  runtime.updateFocus({ x: a.x, y: a.y, z: a.z });
  const cell = runtime.loadedChunkIds[0], before = field.heroCount;
  assert.ok(before >= 1);
  // 30 m away inside the same 64 m cell if possible: only updateNearField is told.
  const step = [[30, 0], [-30, 0], [0, 30], [0, -30]].map(([dx, dz]) => ({ x: a.x + dx, y: a.y, z: a.z + dz })).find((p) => Math.floor(p.x / 64) === Math.floor(a.x / 64) && Math.floor(p.z / 64) === Math.floor(a.z / 64)) ?? { x: a.x + 30, y: a.y, z: a.z };
  world.updateNearField(step);
  assert.equal(runtime.loadedChunkIds[0], cell, "no focus update happened");
  const heroNow = new Set(field.bushes().filter((b) => b.hero));
  assert.ok(!heroNow.has(a), "the bush left 30 m behind is back in its game version");
  for (const b of heroNow) assert.ok(Math.hypot(b.x - step.x, b.z - step.z) <= BUSH_FIELD.heroKeep + 1e-6);
});

test("road edges: broken up with ground and dirt patches that are drawn only; open ends fade out; bridges and towns are left as built", () => {
  const edges = world.roadEdges;
  assert.ok(edges.patches > 1500 && edges.triangles >= edges.patches * 7, `${edges.patches} patches, ${edges.triangles} triangles`); // seven-sided fans, cut along the ground's facets
  const meshes = edges.root.children, height = world.getTerrainHeight;
  assert.ok(meshes.length > 4);
  const walk = new Set(), walls = new Set();
  for (const m of world.MAPS_DATA) { runtime.updateFocus({ x: m.x, z: m.z }); runtime.getWalkableSurfaces().forEach((o) => walk.add(o)); runtime.getBlockingColliders().forEach((o) => walls.add(o)); }
  let onRoad = 0, beside = 0;
  for (const mesh of meshes) {
    assert.ok(!walk.has(mesh) && !walls.has(mesh), "an edge patch is neither floor nor wall");
    const p = mesh.geometry.attributes.position, n = mesh.geometry.attributes.normal;
    for (let i = 0; i < p.count; i += 3) {
      assert.ok(n.getY(i) > 0.2, "every patch faces up");
      const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, lift = y - height(x, z);
      assert.ok(lift > 0.005 && lift < 0.12, `a patch lies ${lift.toFixed(3)} m over the ground at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      if (world.roadClearance(x, z, 0)) onRoad++; else beside++;
    }
  }
  assert.ok(onRoad > 3000 && beside > 3000, `patches both over the road's edge (${onRoad}) and beside it (${beside})`);
  // Open ends: the page's roads stop at the middle of three cleared sites and beside the hub town's side walls.
  const ends = edges.ends.map((e) => [Math.round(e.x), Math.round(e.z)]);
  for (const [x, z] of [[355, 455], [-450, 85], [-540, -340]]) assert.ok(ends.some((e) => Math.hypot(e[0] - x, e[1] - z) < 3), `the road end at (${x}, ${z}) fades out: ${JSON.stringify(ends)}`);
  const towns = world.biomeTerrain.towns;
  for (const e of edges.ends) {
    assert.ok(!towns.some((t) => Math.abs(e.x - t.x) < t.halfX && Math.abs(e.z - t.z) < t.halfZ), "no fade inside a town");
    const run = dryRoadRuns(world)[e.run];
    assert.ok(run[e.at === 0 ? 0 : run.length - 1].half >= ROAD_EDGE.fullWidth, "no fade where a bridge takes the road on");
  }
});

test("nothing this correction touched stands on a road: every road is walked end to end", () => {
  const offenders = new Map(); let samples = 0, cell = null, index = null, worstStep = 0;
  for (const road of world.compactedRoadSegments) {
    const pos = road.geometry.attributes.position, rows = pos.count / 5;
    let y = null;
    for (let r = 0; r + 1 < rows; r++) {
      const ax = pos.getX(r * 5 + 2), az = pos.getZ(r * 5 + 2), bx = pos.getX(r * 5 + 7), bz = pos.getZ(r * 5 + 7), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.75));
      for (let k = 0; k < n; k++) {
        const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
        runtime.updateFocus({ x, z });
        if (runtime.loadedChunkIds[0] !== cell) { cell = runtime.loadedChunkIds[0]; index = blockerIndex(); }
        const g = groundAt(x, z, y ?? world.getTerrainHeight(x, z) + 1);
        if (y !== null) worstStep = Math.max(worstStep, Math.abs(g - y));
        y = g; samples++;
        for (const c of fallenSkyCapsuleContacts({ x, y, z }, 0.4, index, { height: 1.7 })) {
          const id = String(c.label ?? "?").split("/")[0]; // a contact's label is "<owner id>/<piece name>"
          offenders.set(id, (offenders.get(id) || 0) + 1);
        }
      }
    }
  }
  assert.ok(samples > 3500, String(samples));
  const ids = [...offenders.keys()].map(String);
  // What may still touch a road's centre line: the gated towns' own gates and walls (the owner's finished designs).
  const released = [...layout.released].map((code) => "atlas:" + code.toLowerCase());
  for (const id of ids) {
    assert.ok(!released.includes(id), `a piece of the cleared site ${id} still blocks a road (${offenders.get(id)} samples)`);
    assert.ok(!/homestead|merchant-cart|scatter/.test(id), `${id} blocks a road (${offenders.get(id)} samples)`); // the cart stands against the curb, clear of the centre line
  }
  assert.ok(worstStep <= 1.1, `the largest step along a road is ${worstStep.toFixed(2)} m`);
});
