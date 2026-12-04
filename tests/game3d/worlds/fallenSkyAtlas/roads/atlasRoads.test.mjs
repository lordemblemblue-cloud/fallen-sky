import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { atlasCanvasDocument } from "../canvasStub.mjs";
import { createOwnerAtlasRuntime } from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";
import {
  DECK_Y, SHAPE_PRESETS, SUBDIVS, TILE_SIZE, buildShapePreset, createRoadForgeMaterials, getRoadMaskHeight, getWorldPorts,
} from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/roads/roadForgeTiles.mjs";
import {
  ATLAS_ROAD_HALF_WIDTH, ATLAS_WATER_Y, atlasRoadPathsData,
} from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/roads/atlasRoadLayout.mjs";
import { withAtlasRoads, findA47OnRoadBridges } from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/roads/atlasRoadsRuntime.mjs";
import { ATLAS_ROAD_PATHS } from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/roads/atlasRoadPaths.mjs";
import { isClearOfAtlasRoads, nearestAtlasRoad } from "../../../../../src/components/game3d/worlds/fallenSkyAtlas/roads/atlasRoadCorridors.mjs";
import {
  collectFallenSkyBlockerShapes, createFallenSkyBlockerIndex, fallenSkyCapsuleContacts,
} from "../../../../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs";

// One build for the whole file.
const scene = new THREE.Scene();
const base = createOwnerAtlasRuntime(THREE, scene, { document: atlasCanvasDocument });
const runtime = withAtlasRoads(THREE, base, { document: atlasCanvasDocument, search: "" });
const world = runtime.world;
const { plan, built, imprints } = runtime.roads;
scene.updateMatrixWorld(true);
const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);
const groundHit = (x, z, refY) => {
  ray.set(new THREE.Vector3(x, 1500, z), down);
  const hits = ray.intersectObjects(runtime.getWalkableSurfaces(), true);
  return hits.find((h) => h.point.y <= refY + 1.1) ?? hits.at(-1) ?? null;
};
const route = (id) => plan.routes.find((r) => r.id === id);

test("RoadForge port: the page's deck profile, ports and the S-curve preset with its bridge centrepiece", () => {
  assert.equal(TILE_SIZE, 4); assert.equal(DECK_Y, 0.28); assert.equal(SUBDIVS, 14);
  assert.ok(Math.abs(getRoadMaskHeight("straight", 0, 0) - 0.045 + 0.042 * Math.exp(-((0.48 / 0.17) ** 2))) < 1e-9, "crown");
  assert.ok(getRoadMaskHeight("straight", 0.57, 0) < getRoadMaskHeight("straight", 0, 0), "wheel rut below the crown");
  assert.ok(Math.abs(getRoadMaskHeight("straight", 2, 0) - 0.14) < 1e-9, "raised shoulder at the tile edge");
  assert.deepEqual(getWorldPorts("curve", 0), [2, 1]);
  assert.deepEqual(getWorldPorts("straight", 1), [0, 2], "the page's own rotation table, kept as written");
  const mats = createRoadForgeMaterials(THREE, { document: atlasCanvasDocument });
  const { group, tiles } = buildShapePreset(THREE, mats, "s_curve", "forest");
  assert.equal(tiles.length, 9);
  assert.deepEqual(tiles.map((t) => t.pieceType), ["endcap", "straight", "curve", "straight", "bridge", "curve", "straight", "curve", "endcap"]);
  assert.deepEqual([tiles[4].gx, tiles[4].gz, tiles[4].rotSteps], [0, 0, 1], "the bridge is the centrepiece");
  // Turned the way three.js turns the tile (+90 deg about Y: N -> W -> S -> E), every port meets
  // the opposite port of the tile beside it: one unbroken road from trailhead to trailhead.
  const turn = (p, r) => { for (let i = 0; i < r; i++) p = [3, 0, 1, 2][p]; return p; };
  const ports = (t) => ({ endcap: [2], straight: [0, 2], bridge: [0, 2], curve: [2, 1] })[t.pieceType].map((p) => turn(p, t.rotSteps));
  const byKey = new Map(tiles.map((t) => [t.gx + "," + t.gz, t]));
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  // (The page's two trailheads face away from the road: their rounded end meets the neighbour.
  // Kept as written; checked here are the true joins.)
  for (const t of tiles) for (const p of ports(t)) {
    if (t.pieceType === "endcap") continue;
    const n = byKey.get(t.gx + dirs[p][0] + "," + (t.gz + dirs[p][1]));
    assert.ok(n && (n.pieceType === "endcap" || ports(n).includes((p + 2) % 4)), `${t.pieceType} at ${t.gx},${t.gz} port ${p}`);
  }
  const bridge = tiles[4].root.children.filter((c) => c.material === mats.woodBridge);
  assert.equal(bridge.filter((c) => c.geometry.parameters.width === 2.45).length, 11, "timber planks");
  assert.equal(bridge.filter((c) => c.geometry.parameters.depth === 3.85).length, 2, "parapet rails");
  assert.equal(tiles[4].curbGroup.children.length, 6, "stone posts");
  assert.ok(tiles[2].curbGroup.children.length >= 6, "curved curbstones");
  assert.equal(tiles[0].deckGeo.attributes.position.count, (SUBDIVS + 1) ** 2);
  for (const key of Object.keys(SHAPE_PRESETS)) assert.doesNotThrow(() => buildShapePreset(THREE, mats, key, "desert"));
  group.clear();
});

test("tiles follow the atlas's own four roads, about 4 m each, end to end", () => {
  assert.equal(plan.routes.length, 4);
  for (const [i, ribbon] of world.compactedRoadSegments.entries()) {
    const r = plan.routes[i];
    const pos = ribbon.geometry.attributes.position;
    const pts = r.path.curve.getSpacedPoints(120);
    for (let k = 0; k < pts.length; k++) {
      assert.ok(Math.hypot(pts[k].x - pos.getX(k * 5 + 2), pts[k].y - pos.getZ(k * 5 + 2)) < 0.06, `${r.id} follows the atlas road at ${k}`);
    }
    assert.ok(r.tileLength > 3.9 && r.tileLength < 4.1, `${r.id} tile ${r.tileLength}`);
    assert.ok(Math.abs(r.tiles.at(-1).s1 - r.length) < 1e-6, `${r.id} reaches its end`);
    assert.equal(r.tiles[0].s0, r.joinedStart ? ATLAS_ROAD_HALF_WIDTH * 0.9 : 0);
    for (let t = 1; t < r.tiles.length; t++) assert.equal(r.tiles[t].s0, r.tiles[t - 1].s1, "tiles abut");
  }
  assert.equal(route("road4").joinedStart, true, "road 4 leaves road 3 at MAP06");
  assert.equal(route("road2").ext0 > 0, true, "road 2's start in the river is carried to the bank");
  assert.equal(built.tileCount, plan.routes.reduce((n, r) => n + r.tiles.length, 0));
  for (const r of world.compactedRoadSegments) {
    assert.equal(r.visible, false, "the page's dirt ribbon is replaced");
    assert.ok(!runtime.getWalkableSurfaces().includes(r));
  }
});

test("no gaps at joins: neighbouring tiles share their joint row exactly, across chunks too", () => {
  const rows = new Map();
  for (const deck of built.decks) {
    const pos = deck.mesh.geometry.attributes.position;
    for (const range of deck.ranges) {
      const row = (k) => Array.from({ length: SUBDIVS + 1 }, (_, j) => {
        const i = range.start + k * (SUBDIVS + 1) + j;
        return [pos.getX(i), pos.getY(i), pos.getZ(i)];
      });
      rows.set(deck.route + ":" + range.tile.index, { first: row(0), last: row(SUBDIVS) });
    }
  }
  let joints = 0;
  for (const r of plan.routes) for (let t = 1; t < r.tiles.length; t++) {
    const a = rows.get(r.id + ":" + (t - 1)).last, b = rows.get(r.id + ":" + t).first;
    for (let j = 0; j <= SUBDIVS; j++) for (let c = 0; c < 3; c++) assert.equal(a[j][c], b[j][c], `${r.id} joint ${t} column ${j}`);
    joints++;
  }
  assert.ok(joints > 700, String(joints));
});

test("walkable: the deck is the ground on every road; no lips, no road piece is solid, edges are a small step", () => {
  const index = () => createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
  let worstRise = 0, worstEdge = 0, samples = 0, onDeck = 0, worstAt = "";
  const onPieces = new Set();
  for (const r of plan.routes) {
    for (const xTile of [-1.25, 0, 1.25]) {
      let prev = null, prevOnRoad = false;
      for (let s = r.tiles[0].s0 + 0.5; s < r.tiles.at(-1).s1 - 0.5; s += 2) {
        const p = r.localToWorld(s, xTile);
        runtime.updateFocus(p);
        const tile = r.tiles.find((t) => s >= t.s0 && s <= t.s1);
        const want = r.deckY(tile, s, xTile);
        const hit = groundHit(p.x, p.z, prev ?? want);
        assert.ok(hit, `${r.id} s ${s.toFixed(1)}: ground`);
        // Feet on the deck, or on an owner's piece standing on the road (a dais, a yard slab).
        assert.ok(hit.point.y >= want - 0.05, `${r.id} s ${s.toFixed(1)}: feet ${hit.point.y} under the deck ${want} (${hit.object.name})`);
        if (hit.object.name.startsWith("roadforge")) onDeck++; else onPieces.add(hit.object.name + ":" + (hit.object.userData.ownerInstanceId || ""));
        const onRoad = hit.object.name.startsWith("roadforge");
        if (prev !== null && prevOnRoad && onRoad && hit.point.y - prev > worstRise) { worstRise = hit.point.y - prev; worstAt = `${r.id} s ${s.toFixed(1)} (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) onto ${hit.object.name} ${hit.object.userData.ownerInstanceId || ""}`; }
        prev = hit.point.y; prevOnRoad = onRoad;
        samples++;
      }
    }
    // The deck's edge stands a small step above the ground beside the road.
    for (let s = r.tiles[0].s0 + 1; s < r.tiles.at(-1).s1; s += 8) {
      const tile = r.tiles.find((t) => s >= t.s0 && s <= t.s1);
      if (tile.bridge) continue;
      for (const xTile of [-2, 2]) {
        const p = r.localToWorld(s, xTile);
        worstEdge = Math.max(worstEdge, r.deckY(tile, s, xTile) - Math.max(plan.ground(p.x, p.z), ATLAS_WATER_Y));
      }
    }
  }
  assert.ok(samples > 1000);
  assert.ok(onDeck / samples > 0.95, `${onDeck}/${samples} on the deck; owner pieces on the road: ${[...onPieces]}`);
  assert.ok(worstRise < 0.6, `biggest rise between two samples 2 m apart: ${worstRise} at ${worstAt}`);
  assert.ok(worstEdge < 0.7, `deck edge above the ground beside it: ${worstEdge}`);
  runtime.updateFocus({ x: 0, z: -14 });
  const solids = runtime.getBlockingColliders();
  assert.ok(!solids.some((m) => String(m.name).startsWith("roadforge")), "nothing on a road is solid");
  assert.ok(index());
});

test("bridges: RoadForge bridges wherever a road crosses water; the hub's A47 on the river crossing is replaced", () => {
  for (const r of plan.routes) for (const t of r.tiles) {
    const f = r.frameAt((t.s0 + t.s1) / 2);
    if (plan.ground(f.x, f.z) < ATLAS_WATER_Y) assert.ok(t.bridge, `${r.id} tile ${t.index} over water is a bridge`);
    if (t.bridge) assert.equal(t.piece, "bridge");
  }
  const bridges = plan.routes.flatMap((r) => r.bridges.map((b) => [r, b]));
  assert.ok(bridges.length >= 4, String(bridges.length));
  for (const [r, b] of bridges) {
    for (let s = b.s0 + 0.25; s < b.s1; s += 1) {
      const tile = r.tiles.find((t) => s >= t.s0 && s <= t.s1);
      const f = r.frameAt(s);
      if (plan.ground(f.x, f.z) < ATLAS_WATER_Y) assert.ok(r.deckY(tile, s, 0) - ATLAS_WATER_Y >= 0.8, `${r.id} deck above water at ${s}`);
    }
  }
  // The hub's crossing: road 2 over the river at the A47.
  assert.deepEqual(runtime.roads.a47Replaced.map((a) => [a.map, a.route]), [["MAP05", "road2"]]);
  const r2 = route("road2"), hub = r2.bridges[0];
  runtime.updateFocus(r2.frameAt(hub.s0));
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
  let y = null;
  for (let s = hub.s0; s <= hub.s1; s += 0.25) {
    const p = r2.frameAt(s);
    const hit = groundHit(p.x, p.z, y ?? r2.deckY(r2.tiles[0], s, 0));
    assert.ok(hit, `ground at ${s}`);
    assert.deepEqual(fallenSkyCapsuleContacts({ x: p.x, y: hit.point.y, z: p.z }, 0.62, index, { height: 1.7 }), [], `clear at ${s}`);
    if (y !== null) assert.ok(Math.abs(hit.point.y - y) < 0.45, `no lip at ${s}: ${y} -> ${hit.point.y}`);
    y = hit.point.y;
  }
  // The planks are the floor on a bridge.
  const mid = r2.frameAt((hub.s0 + hub.s1) / 2);
  assert.equal(groundHit(mid.x, mid.z, 5).object.name, "roadforge-bridge-planks");
  // ?atlasA47=keep: the A47 stays (owner question); found on the crossing all the same.
  assert.equal(findA47OnRoadBridges(THREE, world, plan).length, 1);
});

test("territories come from the biome each road crosses: desert sand east and north-east, forest dirt elsewhere", () => {
  const t = (id) => route(id).tiles.map((x) => x.territory);
  assert.equal(t("road2").at(-1), "desert", "MAP37 desert escarpment");
  assert.equal(t("road1").at(-1), "desert", "Tameri sandstone to MAP14");
  assert.equal(t("road1")[0], "forest", "Lunar clearing");
  assert.ok(t("road3").every((x) => x === "forest") && t("road4").every((x) => x === "forest"));
  assert.ok(!plan.routes.some((r) => r.tiles.some((x) => x.territory === "winter")), "no atlas road reaches snow");
  const deckMats = new Set(built.decks.map((d) => d.mesh.material.name));
  assert.deepEqual([...deckMats].sort(), ["roadforge-desert", "roadforge-forest"]);
});

test("the road paths for towns and landscaping are up to date, and the clearance helper reads them", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(atlasRoadPathsData(plan))), ATLAS_ROAD_PATHS,
    "atlasRoadPaths.mjs is out of date: node tools/fallen-sky-atlas/export-atlas-roads.mjs");
  assert.equal(ATLAS_ROAD_PATHS.width, 6.4);
  const onRoad = nearestAtlasRoad(0, -14);
  assert.equal(onRoad.route, "road1");
  assert.ok(onRoad.edge < 0);
  assert.equal(isClearOfAtlasRoads(0, -14), false);
  assert.equal(isClearOfAtlasRoads(20, -14, 2), true);
  const bridge = ATLAS_ROAD_PATHS.routes.find((r) => r.id === "road2").bridges[0];
  assert.equal(nearestAtlasRoad(...bridge.from).piece, "bridge");
});

test("footprints and kick-up from the player's real position, only on the road", () => {
  const r = route("road1");
  const tile = r.tiles[100];
  runtime.updateFocus(r.frameAt(tile.s0));
  imprints.smoothAllTracks();
  const before = imprints.imprintCount;
  // Walk 6 m along the road centre at the deck's height.
  for (let s = tile.s0; s <= tile.s0 + 6; s += 0.1) {
    const p = r.frameAt(s);
    runtime.update(1 / 60, { x: p.x, y: r.deckY(tile, s, 0), z: p.z });
  }
  const prints = imprints.imprintCount - before;
  assert.ok(prints >= 8 && prints <= 10, `one print per 0.62 m: ${prints}`);
  assert.ok(imprints.liveParticles > 0, "kick-up");
  const deck = built.decks.find((d) => d.ranges.some((x) => x.tile === tile));
  const pos = deck.mesh.geometry.attributes.position;
  let pressed = 0;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < deck.rest[i * 3 + 1] - 0.01) pressed++;
  assert.ok(pressed > 0, "the deck is pressed down under the prints");
  // In the air above the road (a jump, a glide): no prints.
  const airborne = imprints.imprintCount;
  for (let s = tile.s0 + 6; s <= tile.s0 + 12; s += 0.1) {
    const p = r.frameAt(s);
    runtime.update(1 / 60, { x: p.x, y: r.deckY(tile, s, 0) + 2, z: p.z });
  }
  assert.equal(imprints.imprintCount, airborne);
  for (let i = 0; i < 120; i++) runtime.update(1 / 60, null);
  assert.equal(imprints.liveParticles, 0, "particles settle and vanish");
  imprints.smoothAllTracks();
  assert.equal(imprints.imprintCount, 0);
});

test("?atlasRoads=0 leaves the atlas as it was; dispose takes the roads away", () => {
  assert.equal(withAtlasRoads(THREE, base, { search: "?atlasRoads=0" }), base);
  const s2 = new THREE.Scene();
  const second = withAtlasRoads(THREE, createOwnerAtlasRuntime(THREE, s2, { document: atlasCanvasDocument }), { document: atlasCanvasDocument, search: "?atlasA47=keep" });
  assert.deepEqual(second.roads.a47Replaced, [], "?atlasA47=keep");
  second.dispose();
  assert.equal(s2.children.length, 0);
  assert.equal(second.disposed, true);
});
