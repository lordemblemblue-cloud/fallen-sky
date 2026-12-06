// What the owner's sky-land pages let you do, in the game (owner, 2026-12-06): ride Kazehana's and Sirocco's coasters,
// turn Aethelgard's time, attune its Chrono-Relics, find Cloudborne's Sky-Relics, travel by waystone.
import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { atlasCanvasDocument as document } from "./canvasStub.mjs";
import { createSkyland } from "../../../../src/components/game3d/worlds/fallenSkyAtlas/skylands/atlasSkylands.mjs";
import {
  createSkylandFeatures, SKYLAND_RIDES, TIME_FLOW, SKYLAND_FEATURE_RULES,
} from "../../../../src/components/game3d/worlds/fallenSkyAtlas/skylands/skylandFeatures.mjs";

const hadDocument = "document" in globalThis, previousDocument = globalThis.document;
globalThis.document = document;
test.after(() => { if (hadDocument) globalThis.document = previousDocument; else delete globalThis.document; });

const scene = new THREE.Scene();
const lands = {};
for (const id of ["grass", "snow", "sand", "ocean"]) { lands[id] = createSkyland(THREE, id, { document }); scene.add(lands[id].group); }
scene.updateMatrixWorld(true);
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const make = (storage = memory(), notes = []) => ({ f: createSkylandFeatures(THREE, { getLand: (id) => lands[id] ?? null, scene, notice: (t) => notes.push(t), storage }), notes, storage });
const inner = (land) => land.group.children[0];
const world = (land, p) => p.clone().applyMatrix4(inner(land).matrixWorld);
const page = (land, p) => p.clone().applyMatrix4(inner(land).matrixWorld.clone().invert());

for (const [id, key] of [["snow", "kazehana"], ["sand", "sirocco"]]) {
  test(`${key}: both coasters board from their stations and ride with the page's own physics`, () => {
    const land = lands[id], src = land.source;
    assert.equal(src.coasterTracks.length, 2, "two coasters");
    assert.ok(src.coasterStations.length >= 4, "their boarding stations");
    for (const track of src.coasterTracks) {
      const { f } = make();
      f.update(1 / 30, {}); // builds the waystones
      const st = src.coasterStations.find((s) => s.track === track);
      const at = world(land, st.platPos);
      assert.match(f.prompt(at), new RegExp(`Board the ${track.name}`));
      assert.ok(f.interact(at));
      assert.ok(f.riding());
      const R = SKYLAND_RIDES[key];
      let last = null, travelled = 0;
      for (let i = 0; i < 90; i++) {
        const r = f.update(1 / 30, { position: at, input: { forward: i < 45 } });
        assert.ok(r?.riding, "still riding");
        assert.ok(r.speed >= R.min && r.speed <= R.max, `speed ${r.speed}`);
        if (last) travelled += r.position.distanceTo(last);
        last = r.position.clone();
        // the hero rides on the track: within the trough's width of it
        const local = page(land, r.position);
        const near = track.frames.reduce((d, fr) => Math.min(d, fr.p.distanceTo(local)), Infinity);
        assert.ok(near < 3.5, `on the track (${near.toFixed(2)} m off)`);
      }
      assert.ok(travelled > 120, `a real run (${travelled.toFixed(0)} m in 3 s)`);
      // Space: onto the ground if there is ground under the board, else at the next station
      let out = f.requestExit(last);
      for (let i = 0; i < 2400 && !out?.exited; i++) out = f.update(1 / 30, { position: last, input: {} }) || out;
      assert.ok(out?.exited, "off the coaster");
      assert.ok(!f.riding());
      assert.ok(out.landed, "a place to stand");
      const h = land.sample(out.landed.x, out.landed.y + 1, out.landed.z);
      assert.ok(h !== null && Math.abs(h - out.landed.y) < 1.2, `landed on the land, never into the sky (${track.name})`);
      f.dispose();
    }
  });
}

test("aethelgard: walking up to a Chrono-Relic attunes it; E at it turns the flow of time; the land's clock follows", () => {
  const land = lands.grass, notes = [];
  const { f, storage } = make(memory(), notes);
  f.update(1 / 30, {});
  const relics = land.source.chronoRelics;
  assert.equal(relics.length, 7);
  const r = relics[0];
  const at = world(land, new THREE.Vector3(r.x + 1, r.baseY - 2.4, r.z));
  f.update(1 / 30, { position: at });
  assert.ok(r.collected, "attuned");
  assert.equal(f.attuned, 1);
  assert.match(notes.join("\n"), /attuned — 1 of 7/);
  assert.match(f.prompt(at), /Turn time to Rewind/);
  assert.match(f.interact(at).message, /backward/);
  for (let i = 0; i < 90; i++) f.update(1 / 30, {});
  assert.ok(land.timeScale < -1.5, `time runs back (${land.timeScale.toFixed(2)})`);
  f.interact(at); for (let i = 0; i < 90; i++) f.update(1 / 30, {});
  assert.ok(Math.abs(land.timeScale) < 0.05, "frozen");
  f.interact(at); for (let i = 0; i < 90; i++) f.update(1 / 30, {});
  assert.ok(land.timeScale > 2.3, "surging");
  f.interact(at); for (let i = 0; i < 90; i++) f.update(1 / 30, {});
  assert.ok(Math.abs(land.timeScale - 1) < 0.05, "back to normal");
  assert.deepEqual(TIME_FLOW.map((t) => t.rate), [1, -1.8, 0, 2.6], "the page's presets");
  // kept: a new session sees the relic attuned
  const again = createSkylandFeatures(THREE, { getLand: (id) => lands[id] ?? null, scene, storage });
  r.collected = false;
  const fresh = createSkyland(THREE, "grass", { document }); scene.add(fresh.group); fresh.group.updateMatrixWorld(true);
  const g2 = createSkylandFeatures(THREE, { getLand: (id) => (id === "grass" ? fresh : null), scene, storage });
  g2.update(1 / 30, {});
  assert.ok(fresh.source.chronoRelics[0].collected, "remembered on a rebuilt land");
  fresh.dispose(); again.dispose(); g2.dispose(); f.dispose();
  land.timeScale = 1;
});

test("aethelgard: the land runs on its own clock, backward when time is turned back", () => {
  const land = lands.grass;
  const debris = land.source.timeStreams.length ? land.source : null;
  assert.ok(debris);
  land.timeScale = -1.8;
  const before = land.source.chronoState.flowPhase;
  for (let i = 0; i < 30; i++) land.update(i / 30, 1 / 30, null);
  assert.ok(land.source.chronoState.flowPhase < before - 1.5, "the streams of time flow back");
  land.timeScale = 1;
});

test("cloudborne: Sky-Relics are found within the page's reach and are no longer drawn", () => {
  const land = lands.ocean, notes = [];
  const { f } = make(memory(), notes);
  f.update(1 / 30, {});
  const r = land.source.skyRelics[0];
  const at = world(land, new THREE.Vector3(r.x + SKYLAND_FEATURE_RULES.skyRelic - 1, r.y - 2, r.z));
  f.update(1 / 30, { position: at });
  assert.ok(r.found);
  assert.equal(f.skyRelicsFound, 1);
  land.update(1, 1 / 30, null);
  const relics = inner(land).getObjectByName("cloudborne-relics"), m = new THREE.Matrix4();
  relics.getMatrixAt(0, m);
  assert.equal(new THREE.Vector3().setFromMatrixScale(m).length(), 0, "gone");
  f.dispose();
});

test("every land: a waystone at its districts; E at one travels to the next, onto the floor", () => {
  for (const id of ["grass", "snow", "sand", "ocean"]) {
    const land = lands[id];
    const { f } = make();
    f.update(1 / 30, {});
    const stones = [];
    inner(land).traverse((o) => { if (o.name === "skyland-waystone") stones.push(o); });
    assert.ok(stones.length >= 4, `${id}: ${stones.length} waystones`);
    const s0 = stones[0].getWorldPosition(new THREE.Vector3());
    const at = new THREE.Vector3(s0.x + 1, s0.y, s0.z);
    assert.match(f.prompt(at) || "", /Waystone — travel to|Board the|Turn time/);
    const act = f.interact(at);
    if (act?.teleport) {
      const h = land.sample(act.teleport.x, act.teleport.y + 1, act.teleport.z);
      assert.ok(h !== null && Math.abs(h - act.teleport.y) < 1.2, `${id}: lands on the floor`);
    }
    stones.forEach((s) => s.removeFromParent());
    f.dispose();
  }
});
