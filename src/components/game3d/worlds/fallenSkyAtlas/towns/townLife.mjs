// Life in the gated towns (owner 2026-12-07): houses to walk into and explore, two empty houses in each town to
// buy, building plots outside the walls to buy and build a house on, and townspeople keeping a daily routine by the
// world's clock: up at dawn, at work, lunch by the fountain, a stroll past the stalls, an evening chat, home to bed;
// the night watch the other way round.
//
// installTownLife(THREE, { runtime, parent, store, getHour, ... }) on the owner's atlas runtime (ownerAtlasRuntime).
// The game calls update(dt, feet) every frame, bodyRadiusAt(feet) for the player's collision, prompt(feet) for the
// "E · ..." hint and interact(feet) on E; cameraRoot goes to the camera's colliders.
import { createTownHouse, createTownHouseIndex } from './townHouses.mjs';
import { createTownNavGrid } from './townNavGrid.mjs';
import { ACTIVITY_LABELS, TOWN_JOBS, planTownResidents, residentActivityAt, residentLine } from './townSchedule.mjs';
import { createTownsfolkKit } from './townsfolkModels.mjs';
import { buildSignPost, createPlotSite, makeSignTexture } from './townPlots.mjs';
import { HOUSES_FOR_SALE, PLOT_LAYOUT, TOWN_SITES, buildProgress, houseId, plotId, propertyPrice } from './townProperty.mjs';
import {
  collectFallenSkyBlockerShapes, createFallenSkyBlockerIndex, isFallenSkyCapsuleBlocked,
} from '../../fallenSkyAssets/collisionShapes.mjs';

export const TOWN_LIFE = Object.freeze({
  activeRange: 210, // metres from a town's middle: its people are about and its walking grid is built
  navHalf: 52, // the walking grid reaches round the plots outside the walls (+-47 m)
  personRadius: 0.3,
  walkSpeed: 1.25,
  talkRange: 2.6,
  navCellsPerFrame: 1200,
  pathsPerFrame: 2,
});

const PLAZA = { x: 0, z: -2 };
const STALLS = Object.freeze([
  Object.freeze({ id: 'stall_west', x: -9, z: 20, rotY: Math.PI / 2, awning: [0xb91c1c, 0xf5f0e1] }),
  Object.freeze({ id: 'stall_east', x: 9, z: 20, rotY: -Math.PI / 2, awning: [0x1d4ed8, 0xf5f0e1] }),
]);
const fmt = (n) => Number(n).toLocaleString('en-US');

/** A market stall (front +z): a counter with goods, four posts and a striped awning. */
function buildStall(THREE, colors) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9, flatShading: true });
  const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(2.2, 0.95, 0.8), wood, 0, 0.475, 0);
  add(new THREE.BoxGeometry(2.34, 0.06, 0.92), wood, 0, 0.98, 0.02);
  for (const [x, z] of [[-1.05, -0.38], [1.05, -0.38], [-1.05, 0.42], [1.05, 0.42]]) add(new THREE.BoxGeometry(0.08, 2.4, 0.08), wood, x, 1.2, z);
  for (let i = 0; i < 5; i++) {
    const stripe = new THREE.MeshStandardMaterial({ color: colors[i % 2], roughness: 0.8, flatShading: true });
    add(new THREE.BoxGeometry(0.5, 0.05, 1.4), stripe, -1.0 + i * 0.5, 2.42, 0.1, 0.22);
  }
  const goods = [0xc8893f, 0xa3622a, 0x6b8e23, 0xd9b26f, 0x9b2c2c];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.MeshStandardMaterial({ color: goods[i % goods.length], roughness: 0.8, flatShading: true });
    add(new THREE.CylinderGeometry(0.09, 0.11, 0.14 + (i % 3) * 0.05, 6), m, -0.85 + i * 0.34, 1.08, 0.05 + (i % 2) * 0.18);
  }
  return g;
}

/**
 * runtime: createOwnerAtlasRuntime's result. parent: where the people are added (the scene).
 * store: a town-property store (townProperty.mjs). getHour(): the world clock (0-24). now(): ms.
 * onCollisionChanged(): a house was finished on a plot (rebuild the player's blockers).
 * onEnterHouse(text): the player stepped into a house (a one-line notice).
 */
export function installTownLife(THREE, {
  runtime, parent, store, getHour = () => 12, now = () => Date.now(), document = globalThis.document,
  onCollisionChanged = () => {}, onEnterHouse = () => {},
} = {}) {
  const world = runtime.world;
  const towns = runtime.territoryTowns?.towns;
  if (!towns?.houses) throw new Error('Town life needs the gated towns (territoryGatedTowns) in the atlas.');
  const kit = createTownsfolkKit(THREE);
  const terrainAt = (x, z) => world.getTerrainHeight(x, z);
  const sites = [];
  const allHouses = [];

  for (const site of TOWN_SITES) {
    const group = towns[site.theme];
    if (!group) continue;
    group.updateMatrixWorld(true);
    const houses = towns.houses[site.theme].map((refs, slot) =>
      createTownHouse(refs, { id: houseId(site.id, slot), townId: site.id, theme: site.theme }));
    houses.forEach((h, slot) => { h.slot = slot; allHouses.push(h); });
    const toWorld = (x, z, y = 0) => new THREE.Vector3(x, y, z).applyMatrix4(group.matrixWorld);
    const center = toWorld(0, 0);
    sites.push({ ...site, group, houses, toWorld, center, residents: [], people: null, grid: null, blockers: null,
      active: false, ready: false, plots: [], signs: new Map(), stallSpots: {} });
  }

  // ---- the market stalls (a vendor's place in each town), solid like the rest of the town ----
  for (const s of sites) {
    for (const stall of STALLS) {
      const g = buildStall(THREE, stall.awning);
      g.name = `town-stall:${s.id}:${stall.id}`;
      g.position.set(stall.x, 0, stall.z);
      g.rotation.y = stall.rotY;
      s.group.add(g);
      g.updateMatrixWorld(true);
      const spot = s.toWorld(stall.x, stall.z);
      const local = new THREE.Vector3(spot.x, terrainAt(spot.x, spot.z), spot.z).applyMatrix4(new THREE.Matrix4().copy(s.group.matrixWorld).invert());
      g.position.y = Math.max(0, local.y);
      runtime.addSite(g, "town-stall");
      const behind = new THREE.Vector3(0, 0, -1.05).applyMatrix4(g.matrixWorld);
      const front = new THREE.Vector3(0, 0, 1.7).applyMatrix4(g.matrixWorld);
      const face = Math.atan2(front.x - behind.x, front.z - behind.z);
      s.stallSpots[stall.id] = { vendor: { x: behind.x, z: behind.z, facing: face }, front: { x: front.x, z: front.z, facing: face + Math.PI } };
    }
  }

  // ---- for-sale signs at the two empty houses, and the owner's sign once bought ----
  for (const s of sites) {
    for (const slot of HOUSES_FOR_SALE) {
      const h = s.houses[slot];
      if (!h.door) continue;
      const price = propertyPrice(h.id);
      const forSale = buildSignPost(THREE, makeSignTexture(THREE, document, ['FOR SALE', `${fmt(price)} Silver`]));
      const mine = buildSignPost(THREE, makeSignTexture(THREE, document, ['YOUR HOME', h.name.replace(/^#\d+\s*/, '')], { color: '#cfe8e2' }));
      const inv = new THREE.Matrix4().copy(s.group.matrixWorld).invert();
      for (const sign of [forSale, mine]) {
        const at = new THREE.Vector3(h.door.x + h.doorDir.x * 2.4 - h.doorDir.z * 1.7, h.baseY, h.door.z + h.doorDir.z * 2.4 + h.doorDir.x * 1.7).applyMatrix4(inv);
        sign.position.copy(at);
        sign.rotation.y = Math.atan2(h.doorDir.x, h.doorDir.z) - (s.group.rotation?.y || 0);
        s.group.add(sign);
      }
      s.signs.set(h.id, { forSale, mine });
    }
  }

  // ---- the building plots ----
  for (const s of sites) {
    for (const layout of PLOT_LAYOUT) {
      const id = plotId(s.id, layout.slot);
      const plot = createPlotSite(THREE, { townGroup: s.group, layout, theme: s.theme, kit: towns.buildHouse, groundAt: terrainAt, document, id });
      plot.registered = null; // the finished house's index entry
      s.plots.push(plot);
    }
  }

  // ---- the houses as places (cutaway, indoor body, camera) ----
  let lastHouse = null;
  const index = createTownHouseIndex(allHouses, {
    onCutaway(h) {
      if (h && h !== lastHouse) onEnterHouse(describeHouse(h));
      lastHouse = h;
    },
  });

  function residentsOf(h) {
    const s = sites.find((t) => t.id === h.townId);
    return s ? s.residents.filter((r) => r.homeSlot === h.slot) : [];
  }
  function describeHouse(h) {
    const name = h.name.replace(/^#\d+\s*/, '');
    if (h.plotId) return `${name} · Your home`;
    if (store.owns(h.id)) return `${name} · Your home · press E inside to rest`;
    const price = propertyPrice(h.id);
    if (price !== null) return `${name} · For sale · ${fmt(price)} Silver · press E to buy`;
    const people = residentsOf(h).map((r) => r.name);
    if (!people.length) return name;
    const list = people.length > 1 ? `${people.slice(0, -1).join(', ')} and ${people[people.length - 1]}` : people[0];
    return `${name} · Home of ${list}`;
  }

  // ---- property state on the map ----
  let lastBuildCheck = 0;
  function refreshProperty() {
    const t = now();
    for (const s of sites) {
      for (const [id, signs] of s.signs) {
        const owned = store.owns(id);
        signs.forSale.visible = !owned;
        signs.mine.visible = owned;
      }
      for (const plot of s.plots) {
        const record = store.plot(plot.id);
        const progress = record ? buildProgress(record, t) : null;
        const stage = plot.show(record, progress);
        if (stage === 'built' && !plot.registered) registerPlotHouse(s, plot);
      }
    }
  }
  function registerPlotHouse(s, plot) {
    const refs = plot.house;
    refs.root.updateMatrixWorld(true);
    runtime.addSite(refs.root, "town-plot");
    const h = createTownHouse(refs, { id: `${plot.id}:home`, townId: s.id, theme: s.theme });
    h.plotId = plot.id;
    index.add(h);
    plot.registered = h;
    if (s.grid?.ready()) {
      s.blockers = blockersFor(s);
      const c = plot.center();
      s.grid.refresh(c.x - 9, c.z - 9, c.x + 9, c.z + 9);
    }
    onCollisionChanged();
  }
  const unsubscribe = store.subscribe(() => refreshProperty());
  refreshProperty();

  // ---- the walking grid of a town ----
  function blockersFor(s) {
    const pieces = runtime.piecesNear(s.center.x, s.center.z, TOWN_LIFE.navHalf + 16);
    return { pieces, index: createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(pieces.solids)) };
  }
  function startGrid(s) {
    s.blockers = blockersFor(s);
    // floors low enough to walk on (paving, house floors, rugs), hashed by 4 m cells for the ground probe
    const hash = new Map(), box = new THREE.Box3();
    const key = (i, j) => i + ',' + j;
    for (const f of s.blockers.pieces.floors) {
      if (f === world.terrainMesh || !f.geometry) continue;
      if (!f.geometry.boundingBox) f.geometry.computeBoundingBox();
      box.copy(f.geometry.boundingBox).applyMatrix4(f.matrixWorld);
      if (box.max.y - terrainAt((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2) > 1.4) continue;
      for (let i = Math.floor(box.min.x / 4); i <= Math.floor(box.max.x / 4); i++) {
        for (let j = Math.floor(box.min.z / 4); j <= Math.floor(box.max.z / 4); j++) {
          if (!hash.has(key(i, j))) hash.set(key(i, j), []);
          hash.get(key(i, j)).push(f);
        }
      }
    }
    const ray = new THREE.Raycaster(), origin = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0), hits = [];
    const groundAt = (x, z) => {
      const t = terrainAt(x, z);
      if (!Number.isFinite(t)) return null;
      let best = t;
      const list = hash.get(key(Math.floor(x / 4), Math.floor(z / 4)));
      if (list) {
        origin.set(x, t + 0.8, z); ray.set(origin, down); ray.far = 2.5;
        for (const f of list) {
          hits.length = 0;
          f.raycast(ray, hits);
          for (const hit of hits) if (hit.point.y <= t + 0.75 && hit.point.y > best) best = hit.point.y;
        }
      }
      return best;
    };
    const probe = { x: 0, y: 0, z: 0 };
    s.grid = createTownNavGrid({
      center: s.center, half: TOWN_LIFE.navHalf, cell: 0.5, maxStep: 0.7, groundAt,
      isBlocked: (x, y, z) => { probe.x = x; probe.y = y; probe.z = z; return isFallenSkyCapsuleBlocked(probe, TOWN_LIFE.personRadius, s.blockers.index); },
    });
  }

  // ---- the townspeople ----
  for (const s of sites) s.residents = planTownResidents(s.id, s.theme).map((r, i) => ({ ...r, index: i }));
  function spawnPeople(s) {
    s.people = new THREE.Group();
    s.people.name = `townsfolk:${s.id}`;
    parent.add(s.people);
    for (const r of s.residents) {
      r.body = kit.createPerson(r, TOWN_JOBS[r.job]);
      s.people.add(r.body.root);
      r.pos = null; r.path = null; r.goalKey = null; r.mode = 'idle'; r.roam = r.index; r.dwell = 0; r.talkUntil = 0; r.retryAt = 0;
    }
  }

  const ring = (s, i, count, radius) => {
    const a = (i / count) * Math.PI * 2 + 0.3;
    const p = s.toWorld(PLAZA.x + Math.sin(a) * radius, PLAZA.z + Math.cos(a) * radius);
    const c = s.toWorld(PLAZA.x, PLAZA.z);
    return { x: p.x, z: p.z, facing: Math.atan2(c.x - p.x, c.z - p.z) };
  };
  /** Where the resident should be for what the hour holds: { key, x, z, facing, mode, hidden }. */
  function goalFor(s, r, act) {
    const home = s.houses[r.homeSlot];
    const inside = home.doorPoint(-1.7) || home.center;
    const facingOut = Math.atan2(home.doorDir?.x || 0, home.doorDir?.z || 1);
    const at = (key, p, mode = 'idle', extra = {}) => ({ key, x: p.x, z: p.z, facing: p.facing ?? 0, mode, ...extra });
    if (act.place === 'home') {
      const off = (r.index % 3 - 1) * 0.8;
      const p = { x: inside.x - (home.doorDir?.z || 0) * off, z: inside.z + (home.doorDir?.x || 0) * off, facing: facingOut + Math.PI };
      return at(`home:${act.activity}`, p, 'idle', { hidden: act.activity === 'sleep' });
    }
    if (act.place === 'plaza') {
      const p = ring(s, r.index, s.residents.length, 7.2);
      return at(`plaza:${act.activity}`, p, 'idle');
    }
    if (act.place === 'market') {
      const spots = [...Object.values(s.stallSpots).map((v) => v.front), ...[0, 1, 2, 3, 4].map((i) => ring(s, i * 2 + 1, 10, 8.5))];
      const p = spots[r.roam % spots.length];
      return at(`market:${r.roam}`, { x: p.x + Math.sin(r.index) * 0.6, z: p.z + Math.cos(r.index) * 0.6, facing: p.facing }, 'idle', { roam: 9 + (r.seed % 7) });
    }
    switch (act.place) {
      case 'stall_west': case 'stall_east': {
        const spot = s.stallSpots[act.place].vendor;
        const shared = s.residents.filter((o) => TOWN_JOBS[o.job].work === act.place).indexOf(r);
        return at(act.place, { x: spot.x + Math.cos(spot.facing) * (shared ? 0.8 : 0), z: spot.z - Math.sin(spot.facing) * (shared ? 0.8 : 0), facing: spot.facing }, 'work');
      }
      case 'south_gate': { const p = s.toWorld(3.4, 30.2); return at('south_gate', { x: p.x, z: p.z, facing: Math.atan2(...(() => { const f = s.toWorld(3.4, 40); return [f.x - p.x, f.z - p.z]; })()) }, 'work'); }
      case 'north_gate': { const p = s.toWorld(-2.8, -30); return at('north_gate', { x: p.x, z: p.z, facing: Math.atan2(...(() => { const f = s.toWorld(-2.8, -40); return [f.x - p.x, f.z - p.z]; })()) }, 'work'); }
      case 'home_garden': {
        const d = home.doorDir || { x: 0, z: 1 };
        const p = { x: home.door.x + d.x * 2.3 + d.z * 1.6, z: home.door.z + d.z * 2.3 - d.x * 1.6 };
        return at('home_garden', { ...p, facing: Math.atan2(-d.x, -d.z) }, 'work');
      }
      case 'plots': {
        const building = s.plots.find((p) => p.stage === 'building') || s.plots[1];
        const f = building.workSpot(), c = building.center();
        return at(`plots:${building.id}`, { x: f.x, z: f.z, facing: Math.atan2(c.x - f.x, c.z - f.z) }, 'work');
      }
      case 'plaza_bench': {
        const p = ring(s, r.index, s.residents.length, 4.1);
        return at('plaza_bench', { x: p.x, z: p.z, facing: p.facing + Math.PI }, r.job === 'elder' ? 'sit' : 'work');
      }
      case 'water_round': {
        const stops = [s.toWorld(0, 6), ...s.houses.map((h) => h.doorPoint(2.1)).filter(Boolean)];
        const p = stops[r.roam % stops.length];
        return at(`water:${r.roam}`, { x: p.x, z: p.z, facing: 0 }, 'work', { roam: 6 });
      }
      default: {
        const p = ring(s, r.index, s.residents.length, 7.2);
        return at('plaza', p, 'idle');
      }
    }
  }

  function placeAt(s, r, goal) {
    const k = s.grid.nearestOpen(goal.x, goal.z, null, 3);
    const p = k >= 0 ? s.grid.point(k) : { x: goal.x, y: terrainAt(goal.x, goal.z), z: goal.z };
    r.pos = { x: p.x, y: p.y, z: p.z };
    r.path = null; r.arrived = true; r.facing = goal.facing; r.mode = goal.mode;
    stats.placed++;
  }

  let clock = 0;
  const stats = { paths: 0, pathFailures: 0, placed: 0 };
  function simulate(s, dt, feet) {
    const hour = getHour();
    let paths = 0;
    const t = now();
    for (const r of s.residents) {
      const act = residentActivityAt(r, hour);
      r.activity = act.activity;
      const goal = goalFor(s, r, act);
      if (!r.pos) { placeAt(s, r, goal); r.goalKey = goal.key; }
      if (goal.key !== r.goalKey) {
        if (paths >= TOWN_LIFE.pathsPerFrame || t < r.retryAt) { /* next frame */ } else {
          paths++;
          const path = s.grid.findPath(r.pos, goal);
          r.goalKey = goal.key; r.dwell = 0; stats.paths++;
          if (!path?.length) stats.pathFailures++;
          if (path?.length) { r.path = path; r.arrived = false; }
          else if (!feet || Math.hypot(feet.x - r.pos.x, feet.z - r.pos.z) > 45) placeAt(s, r, goal);
          else { r.goalKey = null; r.retryAt = t + 4000; }
        }
      }
      const talking = r.talkUntil > t;
      let speed = 0;
      if (!talking && r.path?.length) {
        const next = r.path[0];
        const dx = next.x - r.pos.x, dz = next.z - r.pos.z, d = Math.hypot(dx, dz);
        const v = TOWN_LIFE.walkSpeed * (0.9 + (r.seed % 20) / 100);
        if (d < 0.05) { r.path.shift(); if (!r.path.length) { r.arrived = true; r.path = null; } } else {
          const stepLen = Math.min(d, v * dt);
          r.pos.x += dx / d * stepLen; r.pos.z += dz / d * stepLen;
          const g = s.grid.sample(r.pos.x, r.pos.z);
          r.pos.y = Number.isFinite(g?.y) ? g.y : next.y;
          r.facing = dampAngle(r.facing ?? 0, Math.atan2(dx, dz), dt * 8);
          speed = v;
          if (stepLen >= d) { r.path.shift(); if (!r.path.length) { r.arrived = true; r.path = null; } }
        }
      }
      if (r.arrived && !talking) {
        r.facing = dampAngle(r.facing ?? 0, goal.facing, dt * 4);
        if (goal.roam) { r.dwell += dt; if (r.dwell > goal.roam) { r.roam++; r.dwell = 0; } }
      }
      if (talking && feet) r.facing = dampAngle(r.facing ?? 0, Math.atan2(feet.x - r.pos.x, feet.z - r.pos.z), dt * 6);
      const mode = speed > 0 ? 'walk' : talking ? 'idle' : r.arrived ? goal.mode : 'idle';
      const body = r.body;
      body.root.visible = !(r.arrived && goal.hidden && !talking);
      body.root.position.set(r.pos.x, r.pos.y, r.pos.z);
      body.root.rotation.y = r.facing ?? 0;
      kit.animate(body, dt, mode, speed, clock);
    }
  }
  function dampAngle(a, b, k) {
    const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    return a + d * Math.min(1, Math.max(0, k));
  }

  /** Every frame with the player's feet (a Vector3-like {x, y, z}). */
  function update(dt, feet) {
    const step = Math.min(0.1, Math.max(0, Number(dt) || 0));
    clock += step;
    if (feet) index.update(feet);
    const t = now();
    if (t - lastBuildCheck > 1000) { lastBuildCheck = t; if (sites.some((s) => s.plots.some((p) => p.stage === 'building'))) refreshProperty(); }
    for (const s of sites) {
      const d = feet ? Math.hypot(feet.x - s.center.x, feet.z - s.center.z) : Infinity;
      const wantActive = d < TOWN_LIFE.activeRange || (s.active && d < TOWN_LIFE.activeRange + 30);
      if (wantActive && !s.grid) startGrid(s);
      if (wantActive && s.grid && !s.grid.ready()) { if (s.grid.step(TOWN_LIFE.navCellsPerFrame)) s.ready = true; }
      if (wantActive && s.ready && !s.people) spawnPeople(s);
      if (!wantActive && s.active) {
        s.active = false;
        if (s.people) s.people.visible = false;
        for (const r of s.residents) r.pos = null; // back in their places by the hour when the player returns
      }
      if (wantActive && s.ready && s.people) {
        s.active = true;
        s.people.visible = true;
        simulate(s, step, feet);
      }
    }
  }

  // ---- the player's prompts and E ----
  function nearestResident(feet) {
    let best = null, bestD = TOWN_LIFE.talkRange;
    for (const s of sites) {
      if (!s.active) continue;
      for (const r of s.residents) {
        if (!r.pos || !r.body?.root.visible) continue;
        const d = Math.hypot(feet.x - r.pos.x, feet.z - r.pos.z);
        if (d < bestD && Math.abs(feet.y - r.pos.y) < 2) { best = r; bestD = d; }
      }
    }
    return best;
  }
  function plotAt(feet) {
    for (const s of sites) for (const p of s.plots) if (p.contains(feet.x, feet.z, 2.2)) return p;
    return null;
  }
  function houseHere(feet) {
    return index.houseAt(feet.x, feet.y, feet.z) || index.doorwayAt(feet.x, feet.z);
  }
  const ownedHouse = (h) => h && (h.plotId || store.owns(h.id));

  /** What E would do here: { key, kind, label } or null. Cheap: call it every frame. */
  function prompt(feet) {
    if (!feet) return null;
    const r = nearestResident(feet);
    if (r) return { key: `resident:${r.id}`, kind: 'resident', id: r.id, label: `Talk to ${r.name} · ${r.title} · ${ACTIVITY_LABELS[r.activity] || ''}`.trim() };
    const h = houseHere(feet);
    if (h && ownedHouse(h) && index.houseAt(feet.x, feet.y, feet.z)) return { key: `rest:${h.id}`, kind: 'rest', id: h.id, label: 'Rest at home' };
    if (h && !h.plotId && !store.owns(h.id) && propertyPrice(h.id) !== null) {
      return { key: `house:${h.id}`, kind: 'house', id: h.id, label: `Buy ${h.name.replace(/^#\d+\s*/, '')} · ${fmt(propertyPrice(h.id))} Silver` };
    }
    const p = plotAt(feet);
    if (p) {
      const record = store.plot(p.id);
      if (!record) return { key: `plot:${p.id}`, kind: 'plot', id: p.id, label: `Buy this building plot · ${fmt(propertyPrice(p.id))} Silver` };
      if (record.design === null) return { key: `build:${p.id}`, kind: 'build', id: p.id, label: 'Build a house on your plot' };
      const progress = buildProgress(record, now());
      if (!progress.finished) return { key: `building:${p.id}:${progress.stage.id}`, kind: 'building', id: p.id, label: `Builders at work · ${progress.stage.label}` };
    }
    return null;
  }

  /**
   * E pressed. Returns { message } (a notice), { open: 'property', id } (the deed panel), { rest: true, message },
   * or null when there is nothing here.
   */
  function interact(feet) {
    const p = prompt(feet);
    if (!p) return null;
    if (p.kind === 'resident') {
      const r = nearestResident(feet);
      r.talkUntil = now() + 5000;
      r.talks = (r.talks || 0) + 1;
      return { message: `${r.name} the ${r.title}: "${residentLine(r, r.activity, Boolean(r.path?.length), r.talks)}"` };
    }
    if (p.kind === 'rest') return { rest: true, message: 'You rest at home. Health restored.' };
    if (p.kind === 'house' || p.kind === 'plot' || p.kind === 'build') return { open: 'property', id: p.id };
    if (p.kind === 'building') {
      const progress = buildProgress(store.plot(p.id), now());
      const m = Math.floor(progress.secondsLeft / 60), sec = String(progress.secondsLeft % 60).padStart(2, '0');
      return { message: `${progress.stage.label} · about ${m}:${sec} until your house is finished` };
    }
    return null;
  }

  /** The deed panel's facts for a house or plot id. */
  function describeProperty(id) {
    for (const s of sites) {
      const h = s.houses.find((x) => x.id === id);
      if (h) return { kind: 'house', id, town: s.name, theme: s.theme, name: h.name.replace(/^#\d+\s*/, ''), price: propertyPrice(id), owned: store.owns(id) };
      const p = s.plots.find((x) => x.id === id);
      if (p) {
        const record = store.plot(id);
        return {
          kind: 'plot', id, town: s.name, theme: s.theme, name: `Building plot ${p.layout.slot + 1}`, price: propertyPrice(id),
          owned: Boolean(record), design: record?.design ?? null, progress: record ? buildProgress(record, now()) : null,
          designs: (towns.houseThemes || []).map((t) => ({ id: t.id, name: t.name.replace(/^#\d+\s*/, '') })),
        };
      }
    }
    return null;
  }

  return {
    sites, houses: index, cameraRoot: index.cameraRoot, stats,
    bodyRadiusAt: (feet) => index.bodyRadiusAt(feet),
    update, prompt, interact, describeProperty, refreshProperty,
    residents: () => sites.flatMap((s) => s.residents),
    dispose() {
      unsubscribe();
      for (const s of sites) {
        if (s.people) parent.remove(s.people);
        s.plots.forEach((p) => p.dispose());
      }
      kit.dispose();
    },
  };
}
