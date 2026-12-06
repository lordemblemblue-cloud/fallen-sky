// Owner, 2026-12-05: the fish in the water, the water 1.5 times as deep, diving with a rebindable key (Ctrl), sprint
// swimming with a faster stroke, and the Mossburn cave dungeon.
/* global process, URL, performance */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { deepenedHeight, ATLAS_WATER_DEPTH } from '../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasWaterDepth.mjs';
import { createPlayerSwimState, SWIM } from '../src/components/game3d/player/playerSwimState.mjs';
import { locomotionTimeScale, SWIM_STROKE_CADENCE_MAX, LOCOMOTION_CADENCE } from '../src/components/game3d/player/fusedLocomotionSync.js';
import {
  GAME3D_DEFAULT_KEYBINDS, rebindGame3DAction, game3dBindingLabel, game3dIsModifierCode,
} from '../src/components/game3d/player/Game3DKeybinds.mjs';
import { createUnderwaterView } from '../src/components/game3d/player/underwaterView.mjs';
import { planFishSchools, createFishSchools, FISH_SPECIES, FISH_SCHOOLS } from '../src/components/game3d/fish/fishSchools.mjs';
import { createMossburnCave, MOSSBURN_CAVE, mossburnMouthLayout } from '../src/components/game3d/worlds/caves/mossburnCave.mjs';
import { createPixelCanvasStub } from './game3d/worlds/caves/pixelCanvasStub.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// ------------------------------------------------------------------------------------------------ deeper water

test('the water is 1.5 times as deep: only ground under the water line goes down, the shore stays', () => {
  assert.equal(ATLAS_WATER_DEPTH.factor, 1.5);
  assert.equal(deepenedHeight(-4, 0), -6); // 4 m deep -> 6 m
  assert.equal(deepenedHeight(-0.35 - 7.16, -0.35), -0.35 - 7.16 * 1.5);
  assert.equal(deepenedHeight(2, 0), 2, 'dry land is not touched');
  assert.equal(deepenedHeight(0, 0), 0, 'the shore line stays where it is');
  assert.match(read('src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs'),
    /world\.waterDepthResult = installAtlasWaterDepth\(THREE, world\);/);
});

// ------------------------------------------------------------------------------------------------ diving

function floatingSwimmer() {
  const swim = createPlayerSwimState();
  const frame = (dive, n = 1) => { let r; for (let i = 0; i < n; i++) r = swim.update({ dt: 0.05, surfaceY: 0, bedY: -9, currentY: -9, dive }); return r; };
  frame(0, 40); // in and floating
  return { swim, frame };
}

test('holding Swim down dives toward the bed, Jump rises, and the body drifts back up when neither is held', () => {
  const { swim, frame } = floatingSwimmer();
  assert.equal(swim.isSwimming(), true);
  assert.equal(swim.getSubmerge(), 0);
  const down = frame(-1, 20); // 1 s
  assert.ok(Math.abs(down.submerge - SWIM.diveSpeed) < 1e-6, 'dives at the dive speed');
  assert.equal(down.underwater, true);
  assert.ok(down.rootY < -SWIM.waterline - 2);
  const bottom = { ...frame(-1, 200) }; // (the state object is reused frame to frame)
  assert.ok(bottom.rootY >= -9 + SWIM.bedClearance - 1e-6, 'never into the bed');
  const up = frame(1, 10);
  assert.ok(Math.abs(bottom.submerge - up.submerge - SWIM.riseSpeed * 0.5) < 1e-6, 'rises with Jump');
  const drift = swim.getSubmerge();
  frame(0, 20);
  assert.ok(swim.getSubmerge() < drift, 'drifts up when nothing is held');
  swim.reset();
  assert.equal(swim.getSubmerge(), 0);
  assert.equal(swim.isUnderwater(), false);
});

test('the dive key is a rebindable Swim down binding, left Ctrl by default, and Ctrl can be bound to it (and not to walking)', () => {
  assert.equal(GAME3D_DEFAULT_KEYBINDS.swimDown, 'ControlLeft');
  assert.equal(game3dBindingLabel('ControlLeft'), 'CTRL');
  assert.equal(game3dIsModifierCode('ControlRight'), true);
  const right = rebindGame3DAction(GAME3D_DEFAULT_KEYBINDS, 'swimDown', 'ControlRight');
  assert.equal(right.ok, true);
  assert.equal(right.bindings.swimDown, 'ControlRight');
  const key = rebindGame3DAction(GAME3D_DEFAULT_KEYBINDS, 'swimDown', 'KeyN');
  assert.equal(key.ok, true, 'any free key works too');
  assert.equal(rebindGame3DAction(GAME3D_DEFAULT_KEYBINDS, 'moveForward', 'ControlLeft').ok, false, 'Ctrl is not a walk key');
  assert.match(read('src/components/game3d/PauseMenu.jsx'), /\(\(event\.ctrlKey\|\|event\.shiftKey\)&&!game3dIsModifierCode\(event\.code\)\)/,
    'the keybind menu captures a Ctrl press for Swim down');
});

test('the world dives with the bound key and keeps browser shortcuts off while Ctrl is held in the water', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /if \(e\.code === swimDownCode\(\)\) \{ swimDownHeld = true; if \(playerSwim\.isSwimming\(\)\) e\.preventDefault\(\); \}/);
  assert.match(world, /if \(swimDownHeld && e\.ctrlKey && playerSwim\.isSwimming\(\) && \/\^\(Key\[WASD\]\|Space\|ShiftLeft\|ShiftRight\)\$\/\.test\(e\.code\)\) e\.preventDefault\(\);/);
  assert.match(world, /dive: swimDownHeld \? -1 : keys\.current\[' '\] \? 1 : 0,/);
  assert.match(world, /underwaterView\.update\(camera\.position\.y, waterSurface\.surfaceAt\(/);
});

test('under the water the view is tinted through the fog the scene already has (no material recompiles)', () => {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xaabbcc, 0.002);
  const view = createUnderwaterView({ THREE, scene, container: null, doc: null });
  view.update(5, 0);
  assert.equal(scene.fog.density, 0.002);
  view.update(-3, 0);
  assert.ok(scene.fog.density > 0.002, 'thicker under water');
  assert.notEqual(scene.fog.color.getHex(), 0xaabbcc);
  view.update(4, 0);
  assert.equal(scene.fog.density, 0.002, 'back as it was above the water');
  assert.equal(scene.fog.color.getHex(), 0xaabbcc);
  view.dispose();
});

// ------------------------------------------------------------------------------------------------ sprint swimming

test('sprint swims faster and the stroke speeds up with it', () => {
  assert.ok(SWIM.sprintSpeed > SWIM.speed);
  const clip = 1.4, body = 1;
  const normal = locomotionTimeScale(clip, body, SWIM.speed, SWIM_STROKE_CADENCE_MAX);
  const sprint = locomotionTimeScale(clip, body, SWIM.sprintSpeed, SWIM_STROKE_CADENCE_MAX);
  assert.ok(sprint > normal, 'a faster stroke');
  assert.ok(SWIM_STROKE_CADENCE_MAX > LOCOMOTION_CADENCE.max, 'the stroke may go past the run cadence cap');
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /const baseMoveSpeed=swimmingNow\?\(keys\.current\['shift'\]&&isMoving\?SWIM\.sprintSpeed:SWIM\.speed\):/);
});

// ------------------------------------------------------------------------------------------------ fish

function lake() {
  // a 400 m round lake (deep in the middle) at x 0, and a sea from x 740
  return (x, z) => {
    if (x >= 740) return { surface: 0, bed: -12 };
    const r = Math.hypot(x, z);
    return r < 200 ? { surface: 0, bed: -2 - 8 * (1 - r / 200) } : null;
  };
}

test('fish schools are planned the same every time, in water deep enough for their species', () => {
  const waterAt = lake();
  const a = planFishSchools({ waterAt }), b = planFishSchools({ waterAt });
  assert.deepEqual(a, b);
  assert.ok(a.length > 4 && a.length <= FISH_SCHOOLS.maxSchools);
  for (const s of a) {
    const spec = FISH_SPECIES[s.species];
    assert.ok(spec, s.species);
    assert.ok(s.surface - s.bed >= spec.minDepth, `${s.id} deep enough`);
  }
  const species = new Set(a.map((s) => s.species));
  for (const name of ['koi', 'angelfish', 'lionfish', 'tuna']) assert.ok(species.has(name), name);
});

test('only the schools near the player are built and swim, and a frame of them is cheap', () => {
  const scene = new THREE.Scene();
  const waterAt = lake();
  const schools = planFishSchools({ waterAt });
  const fish = createFishSchools({ THREE, scene, waterAt, schools });
  const near = schools[0];
  for (let i = 0; i < 60; i++) fish.update(1 / 30, { x: near.center.x, y: 0, z: near.center.z });
  const built = scene.children.length;
  assert.ok(built >= 1 && built < schools.length, 'not every school at once');
  const t0 = performance.now();
  for (let i = 0; i < 300; i++) fish.update(1 / 60, { x: near.center.x, y: -2, z: near.center.z + 2 });
  assert.ok((performance.now() - t0) / 300 < 2, 'well under 2 ms a frame');
  for (let i = 0; i < 60; i++) fish.update(1 / 30, { x: 5000, y: 0, z: 5000 });
  assert.equal(scene.children.length, 0, 'released when the player is far');
  fish.dispose();
});

test('the fish and the cave are imported from the owner\'s pages as written', () => {
  execFileSync(process.execPath, ['tools/owner-monsters/import-owner-monsters.mjs', '--check'], { cwd: new URL('..', import.meta.url) });
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /const fishSchools=ownerAtlasMap\?createFishSchools\(/);
  assert.match(world, /fishSchools\?\.update\(delta,model\.position\);/);
});

// ------------------------------------------------------------------------------------------------ Mossburn cave

test('the cave mouth stands on its own ground and opens toward the atlas start', () => {
  const layout = mossburnMouthLayout(() => 2);
  const f = layout.facing;
  assert.ok(Math.abs(Math.hypot(f.x, f.z) - 1) < 1e-9);
  const toStart = { x: MOSSBURN_CAVE.faceToward.x - layout.site.x, z: MOSSBURN_CAVE.faceToward.z - layout.site.z };
  assert.ok(f.x * toStart.x + f.z * toStart.z > 0);
  assert.ok(Math.hypot(layout.trigger.x - layout.mound.x, layout.trigger.z - layout.mound.z) > layout.mound.r,
    'the arch can be walked into before the mound stops the player');
});

test('walking into the arch loads only the cave; traps hurt, rock blocks, the rune ring walks the player out', () => {
  const scene = new THREE.Scene();
  const worldRoot = new THREE.Group();
  scene.add(worldRoot);
  const player = new THREE.Object3D();
  const notices = [], hurt = [];
  let bossDisposed = 0;
  const cave = createMossburnCave({
    THREE, scene, worldRoot, groundAt: () => 2, createCanvas: createPixelCanvasStub,
    hooks: {
      onNotice: (t) => notices.push(t), damagePlayer: (f) => hurt.push(f),
      teleport: ({ x, y, z }) => player.position.set(x, y, z),
      movePlayer: (dx, dz) => { player.position.x += dx; player.position.z += dz; },
      spawnBoss: () => ({ entry: { alive: true, name: 'Spirit Shadow Lycanthrope' }, update() {}, dispose() { bossDisposed++; } }),
    },
  });
  const L = cave.layout;
  player.position.set(L.trigger.x, 2, L.trigger.z);
  cave.update(1 / 60, { player });
  assert.equal(cave.isInside(), true);
  assert.equal(worldRoot.visible, false, 'the map is not drawn in the cave');
  assert.ok(player.position.y > MOSSBURN_CAVE.altitude - 20, 'the player is in the cave, high over the map');
  const stats = cave.stats;
  assert.equal(stats.boss, true, 'the Lycanthrope waits in the sanctum');
  assert.ok(stats.meshesAfter < stats.meshesBefore / 2, `static rock merged (${stats.meshesBefore} -> ${stats.meshesAfter})`);
  assert.ok(cave.safeCheckpoint());
  // the page's swinging log trap
  const s = MOSSBURN_CAVE.scale, W = (px, pz) => ({ x: MOSSBURN_CAVE.mouth.x + px * s, y: 900, z: MOSSBURN_CAVE.mouth.z + pz * s });
  const log = cave.cave.traps.find((t) => t.kind === 'log');
  let w = W(log.triggerPos.x, log.triggerPos.z);
  player.position.set(w.x, cave.playerGroundY(w), w.z);
  cave.update(1 / 60, { player });
  w = W(log.hitPos.x, log.hitPos.z);
  player.position.set(w.x, cave.playerGroundY(w), w.z);
  for (let i = 0; i < 300 && !hurt.length; i++) cave.update(1 / 60, { player });
  assert.ok(hurt.length >= 1 && hurt[0] > 0 && hurt[0] < 0.2, 'the log hits for a share of the HP');
  // rock walls
  const from = W(0, 150), into = W(0, 190), pos = { ...into };
  assert.equal(cave.resolveCollision(pos, from), true);
  assert.ok(Math.abs(pos.z - into.z) > 1, 'kept out of the rock');
  // out through the rune ring
  w = W(MOSSBURN_CAVE.exitPage.x, MOSSBURN_CAVE.exitPage.z);
  player.position.set(w.x, cave.playerGroundY(w), w.z);
  cave.update(1 / 60, { player });
  assert.equal(cave.isInside(), false);
  assert.equal(worldRoot.visible, true, 'the map is back');
  assert.ok(Math.hypot(player.position.x - L.outside.x, player.position.z - L.outside.z) < 1e-6, 'in front of the arch');
  assert.equal(bossDisposed, 1, 'an unbeaten boss goes back to its sanctum for next time');
  // standing in front of the arch does not load it again until the player has stepped away
  cave.update(1 / 60, { player });
  assert.equal(cave.isInside(), false);
  cave.dispose();
});

test('the game uses the cave as the atlas natural zone, with its walls, interactions and the map\'s monsters held back', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /mossburnCave=createMossburnCave\(\{THREE,scene,worldRoot:fallenSkyRuntime\.world\.root,/);
  assert.match(world, /naturalZones=mossburnCave;/);
  assert.match(world, /const caveGround=mossburnCave\?\.groundAt\(x,z\);if\(caveGround!==undefined\)return caveGround;/);
  assert.match(world, /if\(!naturalZones\?\.isInside\(\)&&\(!fallenSkyInBounds\(/);
  assert.match(world, /if\(mossburnCave\?\.interact\(\)\)\{e\.preventDefault\(\);return;\}/);
  // its guardian: the Lycanthrope, fighting with its own moves (encounters/dungeonBossEncounter.mjs, mossburnGuardianDef)
  assert.match(world, /def:mossburnGuardianDef\(position,getPlayerHUD\(\)\.level\|\|1\)/);
  assert.equal(world.match(/\|\|!!mossburnCave\?\.isInside\(\)/g)?.length, 2, 'monsters and fish');
});

test('the guardian beaten, an exit door opens behind its dais; walking into it, or E beside it, leaves the cave (owner 2026-12-06)', () => {
  const scene = new THREE.Scene(), worldRoot = new THREE.Group(); scene.add(worldRoot);
  const player = new THREE.Object3D(), notices = [];
  const bossEntry = { alive: true, dying: false, name: 'Spirit Shadow Lycanthrope' };
  const cave = createMossburnCave({
    THREE, scene, worldRoot, groundAt: () => 2, createCanvas: createPixelCanvasStub,
    hooks: { onNotice: (t) => notices.push(t), teleport: ({ x, y, z }) => player.position.set(x, y, z),
      spawnBoss: () => ({ entry: bossEntry, update() {}, dispose() {} }) },
  });
  const L = cave.layout, s = MOSSBURN_CAVE.scale;
  const W = (px, pz) => ({ x: MOSSBURN_CAVE.mouth.x + px * s, z: MOSSBURN_CAVE.mouth.z + pz * s });
  const stand = (px, pz) => { const w = W(px, pz); player.position.set(w.x, MOSSBURN_CAVE.altitude, w.z); player.position.y = cave.playerGroundY(player.position); };
  player.position.set(L.trigger.x, 2, L.trigger.z);
  cave.update(1 / 60, { player });
  assert.equal(cave.isInside(), true);
  assert.equal(cave.stats.exitDoor, false, 'shut while the guardian lives');
  const d = MOSSBURN_CAVE.exitDoorPage;
  stand(d.x, d.z + 6); cave.update(1 / 60, { player });
  assert.equal(cave.isInside(), true, 'no way out through it yet');
  bossEntry.alive = false;
  stand(0, -340); cave.update(1 / 60, { player });
  assert.equal(cave.stats.exitDoor, true, 'open once it is beaten');
  assert.match(notices.join('\n'), /exit door/);
  // E beside it
  stand(d.x + 4, d.z + 9); cave.update(1 / 60, { player });
  assert.equal(cave.isInside(), true);
  assert.ok(cave.interact());
  assert.equal(cave.isInside(), false);
  assert.ok(Math.hypot(player.position.x - L.outside.x, player.position.z - L.outside.z) < 1e-6, 'in front of the arch');
  // and walking into it, on another visit
  player.position.set(L.trigger.x + 20, 2, L.trigger.z); cave.update(1 / 60, { player });
  player.position.set(L.trigger.x, 2, L.trigger.z); cave.update(1 / 60, { player });
  assert.equal(cave.isInside(), true);
  stand(d.x, d.z + 1.9 / s); cave.update(1 / 60, { player });
  assert.equal(cave.isInside(), false, 'walked out through the door');
  cave.dispose();
});
