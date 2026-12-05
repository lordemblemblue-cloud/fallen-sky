// The four sky lands of the atlas (owner, 2026-12-05): the three upgraded pages in place of the old
// three, the new Cloudborne island at the ocean vortex, none close to another and none in another's way.
import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { atlasCanvasDocument as document } from "./canvasStub.mjs";
import { createOwnerAtlasRuntime } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs";
import { createAtlasWindGlider, ATLAS_WIND } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/vortex/windGlider.mjs";
import {
  SKYLAND_PLACES, SKYLAND_RULES, createSkyland, floorForFeet, mapToSkyland, skylandToMap,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/skylands/atlasSkylands.mjs";
import { createPlayerGlide } from "../../../../src/components/game3d/player/playerGlide.mjs";

const hadDocument = "document" in globalThis, previousDocument = globalThis.document;
globalThis.document = document; // the pages draw canvas textures through the global document
test.after(() => { if (hadDocument) globalThis.document = previousDocument; else delete globalThis.document; });

const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
const world = runtime.world;
const vortex = (id) => world.activeVortices.find((v) => v.id === id).group.position;
const lands = Object.fromEntries(Object.keys(SKYLAND_PLACES).map((id) => [id, createSkyland(THREE, id, { document })]));
for (const land of Object.values(lands)) land.group.updateMatrixWorld(true);
const LOWER = ["grass", "snow", "sand"];

/**
 * 20 m cells of a land in map coordinates: lowest and highest geometry, from every vertex of every
 * drawn piece but the moving ones (`clouds`: the Cloudborne cloud bank only, or everything but it).
 */
const CELL = 20;
function cellsOf(land, { clouds = null } = {}) {
  const cells = new Map(), v = new THREE.Vector3(), m = new THREE.Matrix4();
  land.group.traverse((o) => {
    if (!o.isMesh || o.userData.skylandMoving || o.isInstancedMesh) return;
    for (let p = o; p; p = p.parent) if (p.visible === false) return;
    const bank = o.name === "cloudborne-clouds";
    if (clouds === true && !bank) return;
    if (clouds === false && bank) return;
    const pos = o.geometry.attributes.position; m.copy(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      const key = Math.floor(v.x / CELL) + "," + Math.floor(v.z / CELL), c = cells.get(key);
      if (!c) cells.set(key, { x: Math.floor(v.x / CELL) * CELL + CELL / 2, z: Math.floor(v.z / CELL) * CELL + CELL / 2, lo: v.y, hi: v.y });
      else { if (v.y < c.lo) c.lo = v.y; if (v.y > c.hi) c.hi = v.y; }
    }
  });
  return cells;
}
const rock = Object.fromEntries(Object.entries(lands).map(([id, land]) => [id, cellsOf(land, { clouds: false })]));
const bank = cellsOf(lands.ocean, { clouds: true });

test("the four lands are the owner's pages, at the four vortices, each drawn in few draw calls", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(SKYLAND_PLACES).map(([id, p]) => [id, p.name])),
    { grass: "Aethelgard", snow: "Kazehana Celestia", sand: "Sirocco Solis", ocean: "Cloudborne" });
  const districts = { grass: 7, snow: 5, sand: 4, ocean: 8 };
  for (const [id, land] of Object.entries(lands)) {
    assert.equal(land.districts.length, districts[id], `${land.name}: its districts`);
    const stats = land.stats();
    assert.ok(stats.draws <= 200, `${land.name}: ${stats.draws} draw calls`);
    assert.ok(stats.triangles > 100000, `${land.name}: ${stats.triangles} triangles (the page's world, not a stand-in)`);
    let lights = 0, glsl = 0; land.group.traverse((o) => { if (o.isLight && o.visible) lights++; if (o.material?.isShaderMaterial) glsl++; });
    assert.equal(lights, 0, "the game lights its world itself");
    assert.equal(glsl, 0, "no GLSL material: the game's default renderer (WebGPU) would not draw it");
  }
  // Aethelgard keeps its 38,000 blades of grass, its ten time streams and its 950 motes, in the game's materials.
  const names = new Set(); lands.grass.group.traverse((o) => names.add(o.name));
  for (const n of ["aethelgard-grass", "aethelgard-time-stream", "aethelgard-motes"]) assert.ok(names.has(n), n);
});

test("coordinates: a land's own coordinates and the map's go back and forth", () => {
  for (const place of Object.values(SKYLAND_PLACES)) for (const [x, z] of [[0, 0], [120, -40], [-333, 271]]) {
    const m = skylandToMap(place, x, z), back = mapToSkyland(place, m.x, m.z);
    assert.ok(Math.abs(back.x - x) < 1e-9 && Math.abs(back.z - z) < 1e-9);
  }
  // Cloudborne's arrival platform (the page's z = +810) faces the ocean vortex.
  const p = SKYLAND_PLACES.ocean, arrival = skylandToMap(p, 0, 810), v = vortex("ocean");
  assert.ok(Math.hypot(arrival.x - v.x, arrival.z - v.z) < 120, `${arrival.x}, ${arrival.z}`);
});

test("every land hangs over the map, clear of the ground under it", () => {
  for (const [id, cells] of Object.entries(rock)) {
    let worst = Infinity, at = null;
    for (const c of cells.values()) {
      let ground = -Infinity;
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) ground = Math.max(ground, world.getTerrainHeight(c.x - 7.5 + a * 5, c.z - 7.5 + b * 5));
      if (c.lo - ground < worst) { worst = c.lo - ground; at = c; }
    }
    assert.ok(worst >= SKYLAND_RULES.groundClearance, `${lands[id].name}: ${worst.toFixed(1)} m over the ground at (${at.x}, ${at.z})`);
  }
  // Walkable floor only inside the bounds the player is kept in.
  for (const land of Object.values(lands)) {
    const b = land.box;
    for (let x = b.min.x; x <= b.max.x; x += 30) for (let z = b.min.z; z <= b.max.z; z += 30) {
      const m = skylandToMap(land.place, x, z), h = land.sample(m.x, 1e6, m.z);
      if (h !== null) assert.ok(Math.abs(m.x) <= SKYLAND_RULES.bounds && Math.abs(m.z) <= SKYLAND_RULES.bounds, `${land.name}: floor at (${m.x.toFixed(0)}, ${m.z.toFixed(0)})`);
    }
  }
});

test("no two lands are close: the lower three apart in plan, Cloudborne high above them", () => {
  const gap = (a, b) => { let d = Infinity; for (const p of a.values()) for (const q of b.values()) d = Math.min(d, Math.hypot(p.x - q.x, p.z - q.z)); return d - CELL; };
  for (let i = 0; i < LOWER.length; i++) for (let j = i + 1; j < LOWER.length; j++) {
    const d = gap(rock[LOWER[i]], rock[LOWER[j]]);
    assert.ok(d >= SKYLAND_RULES.planGap, `${lands[LOWER[i]].name} and ${lands[LOWER[j]].name}: ${d.toFixed(0)} m apart`);
  }
  // Where Cloudborne (its rock and its cloud bank) is over a lower land, there is at least 100 m of air between.
  for (const id of LOWER) {
    let worst = Infinity, shared = 0;
    for (const upper of [rock.ocean, bank]) for (const c of rock[id].values()) {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const u = upper.get(`${Math.floor(c.x / CELL) + a},${Math.floor(c.z / CELL) + b}`);
        if (u) { shared++; worst = Math.min(worst, u.lo - c.hi); }
      }
    }
    assert.ok(shared > 0, `Cloudborne is over ${lands[id].name} (the test would show nothing otherwise)`);
    assert.ok(worst >= SKYLAND_RULES.stackGap, `Cloudborne over ${lands[id].name}: ${worst.toFixed(0)} m of air`);
  }
});

test("each column rises clear of every land, and its own land is beside it, not over it", () => {
  for (const [id, land] of Object.entries(lands)) {
    const v = vortex(id);
    for (const [other, cells] of Object.entries(rock)) {
      let d = Infinity; for (const c of cells.values()) d = Math.min(d, Math.hypot(c.x - v.x, c.z - v.z) - CELL * 0.71);
      const need = other === id ? SKYLAND_RULES.ownColumn : other === "ocean" ? 0 : SKYLAND_RULES.columnClearance;
      if (other === "ocean" && other !== id) continue; // Cloudborne is over the middle of the map: the glider test checks the column tops out under it
      assert.ok(d >= need, `the ${id} column is ${d.toFixed(0)} m from ${lands[other].name}'s rock`);
    }
    assert.ok(Math.hypot(land.landing.x - v.x, land.landing.z - v.z) < 130, `${land.name}: landing ${Math.hypot(land.landing.x - v.x, land.landing.z - v.z).toFixed(0)} m from its column`);
  }
});

test("floors: the feet take what they can step onto, never a deck or a stream overhead", () => {
  // A deck 6 m over the ground: from the ground the feet stay on the ground beside the deck.
  const highest = (x, z) => (Math.abs(x) < 3 && Math.abs(z) < 20 ? 6 : 0);
  assert.equal(floorForFeet(highest, 0, 0, 0), 0);
  assert.equal(floorForFeet(highest, 0, 0, 5.5), 6);
  assert.equal(floorForFeet(highest, 10, 0, 0), 0);
  for (const land of Object.values(lands)) {
    const at = land.landing;
    assert.ok(Math.abs(land.sample(at.x, at.y + 0.5, at.z) - at.y) < 0.6, `${land.name}: standing on its landing`);
    assert.equal(land.sample(at.x, at.y - 30, at.z), null, `${land.name}: no floor reached from 30 m under the landing`);
    assert.equal(land.sample(at.x + 5000, at.y, at.z), null);
  }
});

test("the wind glider: jump into a column, ride it up, glide down onto its land", () => {
  const glider = createAtlasWindGlider(THREE, world, { document });
  try {
    assert.equal(glider.getDestinations().find((d) => d.id === "ocean").loaded, true, "Cloudborne is there from the start");
    glider.updateFocus({ x: 0, y: 2, z: -14 });
    assert.deepEqual(glider.getDestinations().filter((d) => d.loaded).map((d) => d.id), ["ocean"], "the other lands load near their column");
    for (const v of world.activeVortices) {
      const p = { x: v.group.position.x, y: v.group.position.y + 1, z: v.group.position.z };
      glider.updateFocus(p);
      const dest = glider.getDestinations().find((d) => d.id === v.id);
      assert.ok(dest.loaded && !dest.failed, `${v.id}: its land loads at the column`);
      const g = createPlayerGlide(); let spent = null, top = -Infinity, landed = false;
      const startGround = world.getTerrainHeight(p.x, p.z);
      for (let i = 0; i < 30 * 300 && !landed; i++) {
        const ground = glider.sampleSkyGround(p.x, p.y, p.z) ?? world.getTerrainHeight(p.x, p.z);
        const wind = glider.getWindUpdraft(p, g.getUpdraftId(), spent, true), lifting = g.isWindLifting();
        let steer = null;
        if (!wind) { steer = { x: dest.landing.x - p.x, z: dest.landing.z - p.z }; const l = Math.hypot(steer.x, steer.z) || 1; steer.x /= l; steer.z /= l; }
        const r = g.update({ dt: 1 / 30, x: p.x, z: p.z, heroY: i === 0 ? startGround : p.y, groundY: ground, updraft: wind, steer });
        if (Number.isFinite(r.y)) p.y = r.y;
        const vel = g.velocity(); p.x += vel.x / 30; p.z += vel.z / 30; top = Math.max(top, p.y);
        if (lifting && !g.getUpdraftId()) spent = v.id;
        glider.updateFocus(p);
        landed = i > 10 && g.mode() === "ground";
      }
      assert.ok(landed, `${v.id}: landed`);
      assert.ok(Math.abs(top - dest.capY) < 0.01, `${v.id}: rose to the column's top`);
      assert.ok(Math.hypot(p.x - dest.landing.x, p.z - dest.landing.z) < 6, `${v.id}: landed ${Math.hypot(p.x - dest.landing.x, p.z - dest.landing.z).toFixed(1)} m from the landing`);
      assert.ok(glider.sampleSkyGround(p.x, p.y + 0.5, p.z) !== null, `${v.id}: on ${dest.name}`);
      if (v.id !== "ocean") { // the top of the column is well under Cloudborne, rock or cloud
        let over = Infinity; const c = v.group.position;
        for (const cells of [rock.ocean, bank]) for (const q of cells.values()) if (Math.hypot(q.x - c.x, q.z - c.z) < 80) over = Math.min(over, q.lo);
        assert.ok(over - dest.capY >= 60, `${v.id}: the column tops out ${(over - dest.capY).toFixed(0)} m under Cloudborne`);
      }
    }
    // Far from a column and off its land, a land is put away again (all but Cloudborne).
    glider.updateFocus({ x: 0, y: 2, z: -14 });
    const loaded = Object.fromEntries(glider.getDestinations().map((d) => [d.id, d.loaded]));
    assert.equal(loaded.ocean, true); assert.equal(loaded.snow, false); assert.equal(loaded.sand, false);
    assert.ok(ATLAS_WIND.unloadRadius > ATLAS_WIND.loadRadius);
  } finally { glider.dispose(); }
});
