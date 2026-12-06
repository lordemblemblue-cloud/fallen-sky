// The story dragon's whole body is its hitbox (owner, 2026-12-05): bow shots, melee and dagger strikes, magic reach
// and the middle-click lock-on land on the head, back, tail, wings and legs, in the pose of the moment.
// docs/game3d/QUEST_MONSTERS_20261205.md
/* global URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createStoryDragonEncounter } from '../src/components/game3d/story/threads/storyDragonEncounter.mjs';
import { pickForwardCombatTargets } from '../src/components/game3d/combat/FreeAimCombatTargets.mjs';
import { selectCameraBowTarget } from '../src/components/game3d/combat/BowCameraAim.mjs';
import {
  rayHitBodyVolumes, nearestBodyVolume, bodyVolumesBounds, volumesAlong, targetBodyVolumes,
} from '../src/components/game3d/combat/bodyHitVolumes.mjs';
import { aimReach } from '../src/components/game3d/skills/magic/magicAim.mjs';
import { createCanvasStub } from './game3d/story/canvasStub.mjs';
import { createDragonArenaIsolation, createArenaCollisionRules, DRAGON_ARENA } from '../src/components/game3d/story/threads/dragonArenaIsolation.mjs';

const STEP = 1 / 60;

function liveDragon() {
  const scene = new THREE.Scene();
  const bosses = [];
  const player = { x: 0, y: 0, z: 30, alive: true, maxHp: 500, level: 1 };
  const fight = createStoryDragonEncounter({
    THREE, scene, createCanvas: createCanvasStub,
    def: { id: 'hitbox_dragon', name: 'Hitbox Dragon', palette: 'black', barrier: false },
    arenaCenter: { x: 0, z: 0 }, sampleGroundY: () => 0, getPlayer: () => player,
    applyPlayerDamage: () => {}, bossEntities: bosses, setBosses: () => {},
    enemyStatsFor: (level, tier) => ({ maxHP: tier === 'normal' ? 107 : 498, defense: 12, level }),
  });
  fight.start();
  for (let t = 0; t < 1.5; t += STEP) fight.update(STEP);
  return { fight, boss: bosses[0], player, scene };
}

test('body volumes: ray, nearest part, bounds', () => {
  const vols = [{ x: 0, y: 2, z: 0, r: 1, part: 'body' }, { x: 5, y: 2, z: 0, r: 0.5, part: 'head' }];
  const ray = { origin: { x: -10, y: 2, z: 0 }, direction: { x: 1, y: 0, z: 0 } };
  const hit = rayHitBodyVolumes(ray, vols);
  assert.equal(hit.part, 'body');
  assert.ok(Math.abs(hit.distance - 9) < 1e-9);
  const beside = { origin: { x: -10, y: 3.3, z: 0 }, direction: { x: 1, y: 0, z: 0 } };
  assert.equal(rayHitBodyVolumes(beside, vols), null);
  assert.equal(rayHitBodyVolumes(beside, vols, { pad: 0.4 })?.grace, true, 'only the padding met');
  assert.equal(nearestBodyVolume({ x: 7, z: 0 }, vols).volume.part, 'head');
  assert.ok(Math.abs(nearestBodyVolume({ x: 7, z: 0 }, vols).distance - 1.5) < 1e-9);
  assert.ok(bodyVolumesBounds(vols).r > 2.5);
  assert.equal(volumesAlong({ x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }, 1, 'leg', 4).length, 4);
  assert.equal(targetBodyVolumes({}), null);
});

test('the live dragon covers head, neck, body, tail, both wings and the legs, in metres', () => {
  const { boss } = liveDragon();
  const vols = boss.getBodyVolumes();
  const parts = new Set(vols.map((v) => v.part));
  for (const p of ['head', 'neck', 'body', 'tail', 'wing', 'leg']) assert.ok(parts.has(p), p);
  const b = bodyVolumesBounds(vols);
  assert.ok(b.max.x - b.min.x > 8, `about 21 m across the wings (got ${(b.max.x - b.min.x).toFixed(1)})`);
  assert.ok(vols.every((v) => v.r >= 0.5 && v.r < 2), 'every part at least half a metre');
});

test('a dagger or sword strike reaches any part: a wing tip, the tail, a leg', () => {
  const { boss } = liveDragon();
  const vols = boss.getBodyVolumes();
  for (const part of ['wing', 'tail', 'leg', 'head']) {
    const v = vols.filter((x) => x.part === part).sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z))[0];
    // stand 1.5 m outside that part, facing it
    const out = Math.hypot(v.x, v.z) > 0.1 ? { x: v.x / Math.hypot(v.x, v.z), z: v.z / Math.hypot(v.x, v.z) } : { x: 1, z: 0 };
    const origin = { x: v.x + out.x * (v.r + 1.5), z: v.z + out.z * (v.r + 1.5) };
    const yaw = Math.atan2(v.x - origin.x, v.z - origin.z);
    const picked = pickForwardCombatTargets({ enemies: [], bosses: [boss], origin, yaw, maxRange: 2.2 });
    assert.equal(picked[0]?.target, boss, `${part} in reach`);
  }
  // outside the whole body's reach, or with the body behind the hero: nothing
  const b = bodyVolumesBounds(vols);
  const far = { x: b.max.x + 3, z: (b.min.z + b.max.z) / 2 };
  assert.equal(pickForwardCombatTargets({ enemies: [], bosses: [boss], origin: far, yaw: -Math.PI / 2, maxRange: 2.2 }).length, 0, 'out of reach');
  const edge = { x: b.max.x + 0.5, z: far.z };
  const facingIn = pickForwardCombatTargets({ enemies: [], bosses: [boss], origin: edge, yaw: -Math.PI / 2, maxRange: 2.2 });
  const facingOut = pickForwardCombatTargets({ enemies: [], bosses: [boss], origin: edge, yaw: Math.PI / 2, maxRange: 2.2, arcDegrees: 90 });
  assert.ok(facingIn.length <= 1 && facingOut.length === 0, 'never a strike at a body behind the hero');
  // magic measures the same way
  const v0 = vols.find((v) => v.part === 'tail');
  assert.ok(aimReach({ x: v0.x + v0.r + 1, z: v0.z }, boss) <= 1.0001);
});

test('a bow shot through any body part lands, with no cached bounds (the pose of the moment)', () => {
  const { fight, boss } = liveDragon();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  for (const part of ['wing', 'tail', 'head', 'leg']) {
    const v = boss.getBodyVolumes().filter((x) => x.part === part)[0];
    camera.position.set(v.x + 18, v.y + 2, v.z + 18);
    camera.lookAt(v.x, v.y, v.z);
    camera.updateMatrixWorld(true);
    const origin = new THREE.Vector3(camera.position.x, camera.position.y - 1.5, camera.position.z);
    const shot = selectCameraBowTarget({ camera, origin, enemies: [], bosses: [boss] });
    assert.equal(shot?.target, boss, `aimed at the ${part}`);
  }
  // the dragon moves on: a shot at where a wing WAS a moment ago, after it moved far, misses
  const v = boss.getBodyVolumes().find((x) => x.part === 'wing');
  camera.position.set(v.x + 18, v.y + 2, v.z + 18);
  camera.lookAt(v.x, v.y, v.z);
  camera.updateMatrixWorld(true);
  fight.container.position.x += 60; // the whole frame moves 60 m (as a move's re-aim does)
  fight.update(STEP);
  const later = selectCameraBowTarget({ camera, origin: camera.position.clone(), enemies: [], bosses: [boss] });
  assert.equal(later, null, 'the body is where it is now, not where it was');
  // a shot at the head counts as a headshot
  const head = boss.getBodyVolumes().find((x) => x.part === 'head');
  camera.position.set(head.x, head.y + 1, head.z + 20);
  camera.lookAt(head.x, head.y, head.z);
  camera.updateMatrixWorld(true);
  const hs = selectCameraBowTarget({ camera, origin: camera.position.clone(), enemies: [], bosses: [boss] });
  assert.equal(hs?.target, boss);
  assert.equal(hs.headshot, hs.bodyPart === 'head');
});

test('the middle-click lock-on uses the whole body', () => {
  const src = readFileSync(new URL('../src/components/game3d/middleClickHandler.jsx', import.meta.url), 'utf8');
  assert.match(src, /rayHitBodyVolumes\(raycaster\.ray,volumes,\{pad:LOCK_ON_BODY_GRACE/);
});

// ---- only the arena loads during a dragon fight ----

function fakeAtlas() {
  const scene = new THREE.Scene();
  const root = new THREE.Group(); root.name = 'atlas';
  scene.add(root);
  const terrainGeo = new THREE.PlaneGeometry(1000, 1000, 100, 100);
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMesh = new THREE.Mesh(terrainGeo, new THREE.MeshBasicMaterial());
  root.add(terrainMesh);
  const landmarks = new THREE.Group(); root.add(landmarks);
  const sanctum = new THREE.Group(); sanctum.position.set(-75, 3, -330); landmarks.add(sanctum);
  const world = { root, terrainMesh, compactedRoadSegments: [], moonSanctum: { root: sanctum, site: { x: -75, z: -330 } }, getTerrainHeight: () => 0 };
  return { scene, root, world, sanctum, landmarks };
}

test('a fighting dragon\'s arena loads alone, in its shade, with the altar; the map returns after', () => {
  const { scene, root, world, sanctum, landmarks } = fakeAtlas();
  const iso = createDragonArenaIsolation({ THREE, scene, world });
  const arena = { id: 'm03', center: { x: -75, z: -330 } };
  // far from the arena: nothing changes
  assert.equal(iso.update([arena], { x: 200, z: 200 }), null);
  assert.equal(root.visible, true);
  // in the arena: the map is hidden, the arena ground, the shade and the altar draw
  assert.equal(iso.update([arena], { x: -70, z: -320 }), 'm03');
  assert.equal(root.visible, false, 'the whole map stops drawing');
  const kit = scene.children.find((o) => o.name === 'Dragon arena m03');
  assert.ok(kit, 'the arena kit is in the scene');
  assert.equal(sanctum.parent, kit, 'the altar draws with the arena');
  const worldPos = sanctum.getWorldPosition(new THREE.Vector3());
  assert.ok(worldPos.distanceTo(new THREE.Vector3(-75, 3, -330)) < 1e-6, 'and keeps its place');
  const slice = kit.children.find((o) => /isolated/.test(o.name));
  assert.ok(slice && slice.geometry.index.count < world.terrainMesh.geometry.index.count / 20, 'only the arena\'s ground');
  assert.ok(kit.getObjectByName('Dragon arena shade'), 'the shade around it');
  // a little way out, still in; far out, the map is back exactly as it was
  assert.equal(iso.update([arena], { x: -75 + DRAGON_ARENA.leaveBeyond - 1, z: -330 }), 'm03');
  assert.equal(iso.update([arena], { x: -75 + DRAGON_ARENA.leaveBeyond + 5, z: -330 }), null);
  assert.equal(root.visible, true);
  assert.equal(sanctum.parent, landmarks, 'the altar back in its place');
  assert.ok(!scene.children.some((o) => /^Dragon arena/.test(o.name)));
  // the fight ending (no arena fighting any more) also brings the map back
  iso.update([arena], { x: -75, z: -330 });
  assert.equal(root.visible, false);
  iso.update([], { x: -75, z: -330 });
  assert.equal(root.visible, true);
  // another dragon's arena (the Sand Dragon): no altar there, the arena and its shade only
  iso.update([{ id: 'sand', center: { x: 300, z: 300 } }], { x: 300, z: 305 });
  assert.equal(sanctum.parent, landmarks);
  assert.equal(root.visible, false);
  iso.dispose();
  assert.equal(root.visible, true);
});

test('in the hidden map around a dragon fight only what is drawn collides: no invisible walls or floors; the map\'s back once out (owner 2026-12-06)', () => {
  const { scene, root, world } = fakeAtlas();
  // a house of the map in the Sand Dragon's arena: its floor and its walls
  const houseFloor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8), new THREE.MeshBasicMaterial()); houseFloor.position.set(305, 1, 300); root.add(houseFloor);
  const iso = createDragonArenaIsolation({ THREE, scene, world });
  const rules = createArenaCollisionRules({ world, getArena: () => iso.active });
  const arena = { id: 'sand', center: { x: 300, z: 300 } };
  const inHouse = { x: 305, z: 300 };
  // the map shown: the house stands, its floor is a floor
  assert.equal(rules.active(inHouse), null);
  assert.equal(rules.ignoresBlockersAt(inHouse), false);
  assert.equal(rules.keepsHit(houseFloor), true);
  // the fight hides the map: the house is not there to walk into or stand on; the arena's ground still is
  iso.update([arena], { x: 300, z: 305 });
  assert.equal(root.visible, false);
  assert.ok(rules.active(inHouse));
  assert.equal(rules.ignoresBlockersAt(inHouse), true, 'no invisible walls');
  assert.equal(rules.keepsHit(houseFloor), false, 'no invisible floors');
  assert.equal(rules.keepsHit(world.terrainMesh), true, 'the arena ground is walked on');
  // the whole hidden part of the world, out to where the map comes back
  assert.equal(rules.ignoresBlockersAt({ x: 300 + DRAGON_ARENA.leaveBeyond - 1, z: 300 }), true);
  // walking out: the map comes back and everything in it collides again
  iso.update([arena], { x: 300 + DRAGON_ARENA.leaveBeyond + 5, z: 300 });
  assert.equal(root.visible, true);
  assert.equal(rules.ignoresBlockersAt(inHouse), false);
  assert.equal(rules.keepsHit(houseFloor), true);
  // at the Moon Sanctum (M03) the altar is kept, and its own grounds still stand
  iso.update([{ id: 'm03', center: { x: -75, z: -330 } }], { x: -75, z: -320 });
  assert.equal(rules.ignoresBlockersAt({ x: -75, z: -330 }), false, 'the altar stands');
  assert.equal(rules.ignoresBlockersAt({ x: -75 + 45, z: -330 }), true, 'the rest of the hidden map does not');
  iso.dispose();
});

test('the game walks and blocks the hero by those rules in a dragon fight', () => {
  const src = readFileSync(new URL('../src/components/game3d/GameWorld3D.jsx', import.meta.url), 'utf8');
  assert.match(src, /arenaCollision = createArenaCollisionRules\(\{ world: fallenSkyRuntime\.world, getArena: \(\) => threadsStory\.getIsolatedArena\(\) \}\)/);
  assert.match(src, /if\(arenaHere\)hits=hits\.filter\(hit=>arenaCollision\.keepsHit\(hit\.object\)\)/);
  assert.match(src, /if\(fallenSkyPlayWorld&&!arenaCollision\?\.ignoresBlockersAt\(position\)&&/);
});

test('every story dragon fight uses the arena loading', () => {
  const src = readFileSync(new URL('../src/components/game3d/story/threads/threadsStoryRuntime.mjs', import.meta.url), 'utf8');
  assert.match(src, /createDragonArenaIsolation\(\{ THREE, scene, world, groundAt \}\)/);
  assert.match(src, /if \(s === 'fight' \|\| s === 'dying'\) out\.push\(\{ id, center: rec\.center \}\)/);
  assert.match(src, /arenaIsolation\.update\(fightingArenas\(\), p\)/);
  assert.match(src, /arenaIsolation\.dispose\(\)/);
});

// ------------------------------------------------------------------------------------------------ 2026-12-05 15:28
// Owner: "it's almost close to impossible to lock onto it ... It will lock onto the dragon, but also cause you to
// freeze and not be able to attack."

test('a skill aimed at a locked dragon fires when its nearest part is in reach, not only its centre', async () => {
  const { planSelectedAbility } = await import('../src/components/game3d/combat/SelectedAbilityApproach.mjs');
  const volumes = [{ x: 0, y: 3, z: 0, r: 3, part: 'body' }, { x: 6, y: 5, z: 0, r: 1.5, part: 'wing' }];
  const target = { position: { x: 0, y: 3, z: 0 }, volumes, alive: true };
  // 4.5 m from the body's centre, 1.5 m from its surface: in reach (it used to walk into the dragon until it timed out)
  assert.equal(planSelectedAbility({ origin: { x: -4.5, y: 0, z: 0 }, target, meleeReach: 2.1 }).kind, 'fire');
  assert.equal(planSelectedAbility({ origin: { x: -4.5, y: 0, z: 0 }, target: { ...target, volumes: null }, meleeReach: 2.1 }).kind, 'approach',
    'an ordinary target keeps its centre rule');
  assert.equal(planSelectedAbility({ origin: { x: -12, y: 0, z: 0 }, target, meleeReach: 2.1 }).kind, 'approach');
});

test('a middle click near (not on) a large body still locks it; far off the reticle it does not', async () => {
  const { softLockBody, LOCK_ON_SOFT } = await import('../src/components/game3d/combat/bodyHitVolumes.mjs');
  const dragon = { alive: true, group: { visible: true }, getBodyVolumes: () => [{ x: 0, y: 5, z: -30, r: 2 }] };
  const ray = (dx) => { const l = Math.hypot(dx, 0, -1); return { origin: { x: 0, y: 5, z: 0 }, direction: { x: dx / l, y: 0, z: -1 / l } }; };
  assert.equal(softLockBody(ray(0.2), [dragon])?.en, dragon);
  assert.equal(softLockBody(ray(1.5), [dragon]), null);
  assert.ok(LOCK_ON_SOFT.degrees > 0);
});

test('the lock-on click falls back to the large body nearest the reticle, and skills measure to the body', () => {
  const click = readFileSync(new URL('../src/components/game3d/middleClickHandler.jsx', import.meta.url), 'utf8');
  assert.match(click, /const soft=softLockBody\(raycaster\.ray,\[\.\.\.enemies,\.\.\.rogues,\.\.\.bosses\]\);/);
  const world = readFileSync(new URL('../src/components/game3d/GameWorld3D.jsx', import.meta.url), 'utf8');
  assert.equal(world.match(/volumes:(opponent|selected)\.getBodyVolumes\?\.\(\)/g)?.length, 2);
  assert.match(world, /const toward=Math\.hypot\(dx,dz\)\|\|1;move\.set\(dx\/toward,0,dz\/toward\);/);
});
