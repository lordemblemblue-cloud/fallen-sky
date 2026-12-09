// Owner, 2026-12-07: "Inside the towns, I noticed that you can't go inside the houses ... the player also needs to be
// able to buy a house or buy a part of the town where they can build a house. The town must also have people. Daily
// routines." The gated towns' houses are walked into and explored (both floors), two in each town are for sale, six
// plots outside each town's walls can be bought and built on, and ten townspeople in each town keep the world's hours.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { atlasCanvasDocument as document } from './game3d/worlds/fallenSkyAtlas/canvasStub.mjs';
import { createOwnerAtlasRuntime } from '../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs';
import { installTownLife } from '../src/components/game3d/worlds/fallenSkyAtlas/towns/townLife.mjs';
import { INDOOR_BODY_RADIUS } from '../src/components/game3d/worlds/fallenSkyAtlas/towns/townHouses.mjs';
import { createTownNavGrid } from '../src/components/game3d/worlds/fallenSkyAtlas/towns/townNavGrid.mjs';
import {
  BUILD_PRICES, BUILD_SECONDS, HOUSES_FOR_SALE, HOUSE_PRICES, PLOT_HALF, PLOT_PRICE, buildProgress,
  createTownPropertyStore, houseId, parsePropertyId, plotId, propertyPrice,
} from '../src/components/game3d/worlds/fallenSkyAtlas/towns/townProperty.mjs';
import { planTownResidents, residentActivityAt, residentLine } from '../src/components/game3d/worlds/fallenSkyAtlas/towns/townSchedule.mjs';
import {
  collectFallenSkyBlockerShapes, createFallenSkyBlockerIndex, isFallenSkyCapsuleBlocked,
} from '../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs';

function makeStore({ gold = 100000, at = 1e12 } = {}) {
  const purse = { gold, at };
  let saved = null;
  const storage = { get: () => saved, set: (v) => { saved = v; } };
  const store = createTownPropertyStore({
    storage,
    wallet: { balance: () => purse.gold, spend: (n) => (purse.gold >= n ? ((purse.gold -= n), { ok: true }) : { ok: false, reason: 'Not enough Silver' }) },
    now: () => purse.at,
  });
  return { store, purse, storage };
}

test('property: houses for sale, plots, building, Silver and the save', () => {
  const { store, purse, storage } = makeStore({ gold: 12000 });
  assert.equal(propertyPrice(houseId('MAP05', 0)), null, 'a resident\'s house is not for sale');
  for (const slot of HOUSES_FOR_SALE) assert.equal(propertyPrice(houseId('MAP05', slot)), HOUSE_PRICES[slot]);
  assert.equal(propertyPrice(plotId('MAP38', 3)), PLOT_PRICE);
  assert.equal(parsePropertyId('MAP99:house:1'), null);
  assert.equal(parsePropertyId('MAP05:plot:9'), null);

  assert.equal(store.buyHouse(houseId('MAP05', 0)).ok, false);
  const house = houseId('MAP05', HOUSES_FOR_SALE[0]);
  assert.deepEqual(store.buyHouse(house), { ok: true, price: HOUSE_PRICES[HOUSES_FOR_SALE[0]] });
  assert.equal(purse.gold, 12000 - HOUSE_PRICES[HOUSES_FOR_SALE[0]]);
  assert.equal(store.buyHouse(house).ok, false, 'not twice');
  const plot = plotId('MAP05', 2);
  assert.equal(store.buyPlot(plot).ok, true);
  assert.equal(store.build(plot, 0).ok, false, 'not enough Silver left to build');
  purse.gold += 10000;
  assert.equal(store.build(plot, 9).ok, false, 'a design that does not exist');
  assert.deepEqual(store.build(plot, 4), { ok: true, price: BUILD_PRICES[4] });
  assert.equal(store.build(plot, 1).ok, false, 'one house per plot');
  assert.equal(store.progress(plot).stage.id, 'foundation');
  purse.at += BUILD_SECONDS * 500;
  assert.equal(store.progress(plot).stage.id, 'walls');
  purse.at += BUILD_SECONDS * 600;
  assert.equal(store.progress(plot).finished, true);

  // the save holds it all, and junk in it is dropped
  const again = createTownPropertyStore({ storage, wallet: { balance: () => 0, spend: () => ({ ok: false }) }, now: () => purse.at });
  assert.deepEqual(again.state.houses, [house]);
  assert.equal(again.plot(plot).design, 4);
  const junk = createTownPropertyStore({ storage: { get: () => '{"houses":["MAP05:house:0","x"],"plots":{"bad":{}}}', set() {} } });
  assert.deepEqual(junk.state, { houses: [], plots: {} });
  assert.equal(buildProgress(null, 0), null);
});

test('townspeople: ten in each town, their day and the night watch\'s', () => {
  const people = planTownResidents('MAP05', 'forest');
  assert.equal(people.length, 10);
  assert.equal(new Set(people.map((p) => p.homeSlot)).size, 4);
  for (const p of people) assert.ok(!HOUSES_FOR_SALE.includes(p.homeSlot), 'nobody lives in a house for sale');
  const baker = people.find((p) => p.job === 'baker'), watch = people.find((p) => p.job === 'guard_night');
  const at = (p, h) => residentActivityAt({ ...p, shiftHours: 0 }, h);
  assert.equal(at(baker, 3).activity, 'sleep');
  assert.equal(at(baker, 9).activity, 'work');
  assert.equal(at(baker, 9).place, 'stall_west');
  assert.equal(at(baker, 12.5).activity, 'eat');
  assert.equal(at(baker, 20).activity, 'chat');
  assert.equal(at(watch, 3).activity, 'work');
  assert.equal(at(watch, 10).activity, 'sleep');
  assert.ok(residentLine(baker, 'work').length > 10);
  assert.ok(Math.abs(people[3].shiftHours) <= 0.42);
});

test('the walking grid: through a doorway, never into a boxed-in corner', () => {
  // a 10 m room (walls 0.3 m) with a 1.5 m door on its south side, a pocket boxed in by furniture in one corner
  const solid = (x, z) => {
    const wall = (Math.abs(x) > 4.85 && Math.abs(x) < 5.15 && Math.abs(z) < 5.15) || (Math.abs(z) > 4.85 && Math.abs(z) < 5.15 && Math.abs(x) < 5.15);
    const door = z > 4 && Math.abs(x) < 0.75;
    const pocket = x > -4 && x < -2 && z > -4 && z < -2 && !(x > -3.4 && x < -2.6 && z > -3.4 && z < -2.6);
    return (wall && !door) || pocket;
  };
  const grid = createTownNavGrid({ center: { x: 0, z: 0 }, half: 10, cell: 0.5, groundAt: () => 0, isBlocked: (x, y, z) => solid(x, z) });
  while (!grid.ready()) grid.step(500);
  const path = grid.findPath({ x: 0, z: 9 }, { x: 0, z: 0 });
  assert.ok(path && path.length >= 2);
  assert.ok(path.every((p) => !solid(p.x, p.z)));
  assert.equal(grid.reachable(-3, -3), false, 'the boxed-in corner is not part of the walking area');
  assert.equal(grid.findPath({ x: 0, z: 9 }, { x: 8, z: -8 }).length > 0, true);
});

// ---- the owner's atlas (one build for the tests below) ----
const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
scene.updateMatrixWorld(true);
const { store, purse } = makeStore();
let hour = 9;
const life = installTownLife(THREE, { runtime, parent: scene, store, getHour: () => hour, now: () => purse.at, document });
const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);

function playerProbe(x, z) {
  runtime.updateFocus({ x, z });
  scene.updateMatrixWorld(true);
  const walk = runtime.getWalkableSurfaces();
  const blockers = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
  const ground = (px, pz, ref) => {
    ray.set(new THREE.Vector3(px, 1500, pz), down);
    const hits = ray.intersectObjects(walk, true);
    if (!hits.length) return null;
    return (hits.find((h) => h.point.y <= ref + 1.1) ?? hits[hits.length - 1]).point.y;
  };
  return { ground, blocked: (p, r) => isFallenSkyCapsuleBlocked(p, r, blockers) };
}

/** The player's walk from 3 m outside a house's door: how much of the ground floor it reaches and whether the loft. */
function exploreHouse(h, radius = INDOOR_BODY_RADIUS) {
  const { ground, blocked } = playerProbe(h.door.x, h.door.z);
  const C = 0.4, start = h.doorPoint(3);
  const y0 = ground(start.x, start.z, h.baseY + 0.3);
  const key = (i, j, y) => `${i},${j},${Math.round(y / 0.25)}`;
  const queue = [[Math.round(start.x / C), Math.round(start.z / C), y0]], seen = new Set([key(queue[0][0], queue[0][1], y0)]);
  let groundCells = 0, upper = false;
  while (queue.length) {
    const [i, j, y] = queue.shift();
    if (h.contains(i * C, y, j * C)) { if (h.upstairs(y)) upper = true; else groundCells++; }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, x = a * C, z = b * C;
      if (Math.hypot(x - h.center.x, z - h.center.z) > 11) continue;
      const g = ground(x, z, y);
      if (g === null || g > y + 1.1) continue;
      const k = key(a, b, g);
      if (seen.has(k)) continue;
      // indoors and in the doorway the body is INDOOR_BODY_RADIUS (the game's own rule: life.bodyRadiusAt)
      const r = life.bodyRadiusAt({ x, y: g, z }) ?? 0.62;
      if (blocked({ x, y: g, z }, Math.min(r, radius))) continue;
      seen.add(k); queue.push([a, b, g]);
    }
  }
  return { groundArea: groundCells * C * C, upper };
}

test('every town house: walk in from the street and explore both floors', () => {
  const houses = life.houses.houses;
  assert.equal(houses.length, 18);
  for (const h of houses) {
    const { groundArea, upper } = exploreHouse(h);
    assert.ok(groundArea > 12, `${h.id} ${h.name}: only ${groundArea.toFixed(1)} m2 of the ground floor reached`);
    assert.ok(upper, `${h.id} ${h.name}: the stairs do not reach the loft`);
  }
});

test('indoor body, doorway and cutaway', () => {
  const h = life.houses.byId(houseId('MAP05', 0));
  const outside = h.doorPoint(1.2), far = h.doorPoint(8), inside = h.doorPoint(-2);
  assert.equal(life.bodyRadiusAt({ x: outside.x, y: h.baseY, z: outside.z }), INDOOR_BODY_RADIUS);
  assert.equal(life.bodyRadiusAt({ x: far.x, y: h.baseY, z: far.z }), null);
  life.update(1 / 30, { x: inside.x, y: h.floorY, z: inside.z });
  assert.equal(life.houses.current, h);
  assert.equal(h.refs.roofGroup.visible, false);
  assert.equal(h.refs.upperGroup.visible, false);
  assert.ok(life.cameraRoot.children.length > 4, 'the walls stop the camera indoors');
  life.update(1 / 30, { x: inside.x, y: h.upperY, z: inside.z });
  assert.equal(h.refs.upperGroup.visible, true, 'upstairs the loft shows, the roof stays off');
  assert.equal(h.refs.roofGroup.visible, false);
  life.update(1 / 30, { x: far.x, y: h.baseY, z: far.z });
  assert.equal(life.houses.current, null);
  assert.equal(h.refs.roofGroup.visible, true);
  assert.equal(h.refs.upperGroup.visible, true);
  assert.equal(life.cameraRoot.children.length, 0);
});

test('the townspeople keep their day, walking every route', () => {
  for (const s of life.sites) {
    const feet = { x: s.center.x, y: s.center.y, z: s.center.z + 20 };
    let guard = 0;
    while (!s.ready && guard++ < 200) life.update(1 / 30, feet);
    assert.ok(s.ready, `${s.id}: walking grid built`);
    const failuresBefore = life.stats.pathFailures;
    for (const h of [9, 12.5, 20, 23.5, 3]) {
      hour = h;
      for (let f = 0; f < 30 * 150; f++) life.update(1 / 30, feet);
      const notThere = s.residents.filter((r) => !r.arrived).map((r) => `${r.name} (${r.job}, ${r.activity})`);
      // the water carrier and the strollers keep moving between stops
      assert.ok(notThere.length <= 2, `${s.id} at ${h}h: still walking: ${notThere.join(', ')}`);
      for (const r of s.residents) assert.ok(s.grid.reachable(r.pos.x, r.pos.z), `${r.name} stands somewhere reachable`);
      if (h === 9) {
        const baker = s.residents.find((r) => r.job === 'baker');
        assert.equal(baker.activity, 'work');
        assert.ok(baker.body.root.visible);
      }
      if (h === 3) {
        const asleep = s.residents.filter((r) => r.job !== 'guard_night');
        assert.ok(asleep.every((r) => !r.body.root.visible), 'asleep at home, out of sight');
        assert.ok(s.residents.find((r) => r.job === 'guard_night').body.root.visible, 'the night watch is out');
        for (const r of asleep) assert.ok(s.houses[r.homeSlot].contains(r.pos.x, r.pos.y, r.pos.z), `${r.name} sleeps in their own house`);
      }
    }
    assert.equal(life.stats.pathFailures, failuresBefore, `${s.id}: every walk found its way`);
  }
});

test('talking to a townsperson, and the prompts for a house for sale and a plot', () => {
  hour = 9;
  const s = life.sites[0];
  for (let f = 0; f < 60; f++) life.update(1 / 30, { x: s.center.x, y: s.center.y, z: s.center.z + 20 });
  const baker = s.residents.find((r) => r.job === 'baker');
  const feet = { x: baker.pos.x + 1, y: baker.pos.y, z: baker.pos.z };
  assert.equal(life.prompt(feet).kind, 'resident');
  assert.match(life.interact(feet).message, /Baker: "/);
  const forSale = life.houses.byId(houseId('MAP05', HOUSES_FOR_SALE[0]));
  const step = forSale.doorPoint(1.6);
  const p = life.prompt({ x: step.x, y: forSale.baseY, z: step.z });
  assert.equal(p.kind, 'house');
  assert.match(p.label, /Silver/);
  assert.deepEqual(life.interact({ x: step.x, y: forSale.baseY, z: step.z }), { open: 'property', id: forSale.id });
});

test('the plots: level open ground off the roads, bought, built on, and the house walked into', () => {
  for (const s of life.sites) {
    for (const plot of s.plots) {
      const c = plot.center();
      const heights = [];
      for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
        const p = new THREE.Vector3(a * PLOT_HALF.across, 0, b * PLOT_HALF.deep).applyMatrix4(plot.root.matrixWorld);
        heights.push(runtime.world.getTerrainHeight(p.x, p.z));
        assert.equal(runtime.world.roadClearance(p.x, p.z, 0.5), false, `${plot.id} lies on a road`);
      }
      assert.ok(Math.max(...heights) - Math.min(...heights) < 0.8, `${plot.id} is not level: ${heights.map((v) => v.toFixed(2))}`);
      const { blocked } = playerProbe(c.x, c.z);
      let solid = 0;
      for (let a = -PLOT_HALF.across + 0.5; a <= PLOT_HALF.across - 0.5; a += 1) {
        for (let b = -PLOT_HALF.deep + 0.5; b <= PLOT_HALF.deep - 0.5; b += 1) {
          const p = new THREE.Vector3(a, 0, b).applyMatrix4(plot.root.matrixWorld);
          if (blocked({ x: p.x, y: runtime.world.getTerrainHeight(p.x, p.z), z: p.z }, 0.3)) solid++;
        }
      }
      assert.ok(solid <= 2, `${plot.id}: ${solid} spots taken by trees, rocks or walls`);
    }
  }
  // buy one, build the town's banquet house on it, wait for the builders
  const s = life.sites[0], plot = s.plots[4];
  assert.equal(life.prompt(Object.assign(plot.center(), {})).kind, 'plot');
  assert.equal(store.buyPlot(plot.id).ok, true);
  assert.equal(life.prompt(plot.center()).kind, 'build');
  assert.equal(store.build(plot.id, 2).ok, true);
  assert.equal(plot.stage, 'building');
  assert.equal(life.prompt(plot.center()).kind, 'building');
  purse.at += (BUILD_SECONDS + 5) * 1000;
  life.update(1 / 30, { x: s.center.x, y: s.center.y, z: s.center.z });
  assert.equal(plot.stage, 'built');
  const home = plot.registered;
  assert.ok(home, 'the finished house joins the town');
  const { groundArea, upper } = exploreHouse(home);
  assert.ok(groundArea > 12 && upper, `the new house is walked into (${groundArea.toFixed(1)} m2) and up`);
  assert.ok(s.grid.reachable(home.doorPoint(-1.7).x, home.doorPoint(-1.7).z), 'townspeople can walk in too');
  const inside = home.doorPoint(-2);
  assert.equal(life.prompt({ x: inside.x, y: home.floorY, z: inside.z }).kind, 'rest');
});

test('all 18 placed houses expose the authored stair route in both directions',()=>{
  for(const h of life.houses.houses.slice(0,18)){
    const r=h.refs.stairRoute;
    assert.ok(r,h.id);
    for(const descending of [false,true]){
      let prev=h.toWorld(r.x,descending?r.endY:r.startY,descending?r.endZ:r.startZ);
      for(let i=1;i<=50;i++){
        const t=descending?1-i/50:i/50;
        const p=h.toWorld(r.x,r.startY+(r.endY-r.startY)*t,r.startZ+(r.endZ-r.startZ)*t);
        const y=h.stairGroundAt(p.x,prev.y,p.z);
        assert.ok(Number.isFinite(y),h.id+' lost stair contact');
        assert.ok(Math.abs(y-p.y)<1e-5,h.id+' stair transform mismatch');
        prev={...p,y};
      }
    }
  }
});
