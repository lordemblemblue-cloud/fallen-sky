/* global URL */
// Owner, 2026-12-06 16:01 EST: "When the player dies, they need to fall on the ground and they need to lay sideways as a
// body ... the players should at least be able to still see the 3D world ... small UI on the far right side that's
// translucent ... it should show the locations that you should be [respawning at] ... there should be respawn points
// throughout the actual map. Basically, if you're close to one, you should be [respawning at] it, and if they're not
// there, they need to be put there ... reduce the stamina cost [of weapons] like 30% ... if a player logs out, they
// should log back in the spot they actually logged out at."
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { COMBAT_RESOURCE_RULES, WEAPON_STAMINA_FACTOR, combatActionCost } from '../src/components/game3d/combat/CombatResourceLedger.mjs';
import { WORLD_CHECKPOINT_REGIONS, normalizeWorldCheckpoint, createWorldCheckpointStore } from '../src/components/game3d/worldCheckpoint.mjs';
import { ATLAS_RESPAWN_POINTS, ATLAS_RESPAWN_MAX_GAP } from '../src/components/game3d/death/atlasRespawnPoints.mjs';
import { rankRespawnPoints, nearestRespawnPoint, compassBearing, respawnPointDetail } from '../src/components/game3d/death/respawnChoices.mjs';
import { createPlayerDeathBody } from '../src/components/game3d/death/playerDeathBody.mjs';
import { createInstancedRespawnShrines } from '../src/components/game3d/death/WorldRespawnShrines.js';
import { DEATH_FALL_MS, DEATH_UI_DELAY_MS } from '../src/components/game3d/death/deathSequence.mjs';
import { FALLEN_SKY_MAP_PICTURES } from '../src/components/game3d/hud/fallenSkyMapManifest.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const world = read('src/components/game3d/GameWorld3D.jsx');

// ------------------------------------------------------------------------------------------------- stamina

test('weapons cost 30% less stamina: a basic attack or shot, a weapon skill, a quick guard; the rest is unchanged', () => {
  assert.equal(WEAPON_STAMINA_FACTOR, 0.7);
  assert.equal(combatActionCost('basic').stamina, 4.2);
  assert.equal(combatActionCost('guard').stamina, 8.4);
  assert.deepEqual(combatActionCost('skill', { skill_type: 'ACTIVE_ATTACK', hit_count: 1 }), { stamina: 3.5, will: 7 });
  // not weapons: dodging, Air Walk, gliding, and a spell's own cost
  assert.equal(combatActionCost('dodge').stamina, 16.5);
  assert.equal(combatActionCost('air_walk').stamina, 24);
  assert.equal(COMBAT_RESOURCE_RULES.airWalkGlideStaminaPerSecond, 6.5);
  assert.equal(combatActionCost('skill', { stamina_cost: 16, will_cost: 0 }).stamina, 16);
  // a full bar now pays for 23 basic attacks instead of 16
  assert.equal(Math.floor(COMBAT_RESOURCE_RULES.maxStamina / COMBAT_RESOURCE_RULES.basicStamina), 23);
});

// ------------------------------------------------------------------------------------------------- logging back in

test('the atlas position is saved and read back: log back in where you logged out', () => {
  assert.ok(WORLD_CHECKPOINT_REGIONS.includes('fallen-sky-world'));
  const saved = { region: 'fallen-sky-world', x: 412.5, y: 6.2, z: -233.1, yaw: 1.2 };
  let raw = null;
  const store = createWorldCheckpointStore({ get: () => raw, setChecked: (v) => { raw = v; return true; } }, () => 1234);
  assert.equal(store.save(saved), true);
  assert.deepEqual(store.read(), { version: 1, ...saved, savedAt: 1234 });
  // a vortex dungeon or a raid is not saved: logging out there keeps the last place on the atlas
  assert.equal(normalizeWorldCheckpoint({ ...saved, region: 'fs2-sand-dungeon', version: 1, savedAt: 1 }), null);
  const view = read('src/pages/GameView.jsx');
  assert.match(view, /const requestedRegion=target\?'wolfveil':region==='forest'\?'forest':FALLEN_SKY_PLAY_REGION;/);
  assert.match(view, /const resume=savedCheckpoint\?\.region===requestedRegion\?savedCheckpoint:null;/);
  // the world streams that part of the atlas in before it tests the ground there, and falls back to the nearest point
  const resume = world.slice(world.indexOf('const tryResumeCheckpoint = (point) => {'), world.indexOf('checkpointTeleporterRef.current = tryResumeCheckpoint;'));
  assert.match(resume, /if \(fallenSkyPlayWorld && ownerAtlasMap\) \{/);
  assert.match(resume, /atlasRespawnLanding\(\{ x:point\.x, y:point\.y, z:point\.z \}\)/);
  assert.match(resume, /atlasRespawnLanding\(nearestRespawnPoint\(point, ATLAS_RESPAWN_POINTS\)\)/);
  assert.match(world, /const atlasRespawnLanding = point => \{\s*syncFallenSkyStream\(point\);/);
});

// ------------------------------------------------------------------------------------------------- the points

test('respawn points across the atlas: the town gate, every named place, wayshrines between', () => {
  const ids = new Set(ATLAS_RESPAWN_POINTS.map((p) => p.id));
  assert.equal(ids.size, ATLAS_RESPAWN_POINTS.length, 'unique ids');
  const home = ATLAS_RESPAWN_POINTS.filter((p) => p.default);
  assert.equal(home.length, 1);
  assert.equal(home[0].label, 'Wolfveil Town Gate');
  const places = FALLEN_SKY_MAP_PICTURES.atlas.labels.filter((l) => l.kind !== 'aerial');
  for (const l of places) {
    const near = Math.min(...ATLAS_RESPAWN_POINTS.map((p) => Math.hypot(p.x - l.x, p.z - l.z)));
    assert.ok(near <= Math.max(l.w, l.d) / 2 + 30, `${l.code} ${l.name}: a point within ${Math.round(near)} m`);
  }
  assert.ok(ATLAS_RESPAWN_POINTS.filter((p) => p.kind === 'wayshrine').length >= 20);
  for (const p of ATLAS_RESPAWN_POINTS) {
    assert.ok(Math.abs(p.x) <= 975 && Math.abs(p.z) <= 975, p.id);
    assert.ok(Math.hypot(p.marker.x - p.x, p.marker.z - p.z) <= 3.3, p.id + ': its shrine beside it');
  }
});

test('the panel offers the nearest points first (the nearest chosen), and the way home', () => {
  const at = { x: -150, z: -60 };
  const ranked = rankRespawnPoints(at, ATLAS_RESPAWN_POINTS, { limit: 4 });
  assert.equal(ranked[0].id, nearestRespawnPoint(at).id);
  for (let i = 1; i < ranked.length - 1; i++) assert.ok(ranked[i].distance >= ranked[i - 1].distance);
  assert.ok(ranked.some((p) => p.default), 'the town gate is always there');
  const far = rankRespawnPoints({ x: 900, z: 900 }, ATLAS_RESPAWN_POINTS, { limit: 4 });
  assert.equal(far.length, 5);
  assert.equal(far.at(-1).default, true);
  assert.equal(compassBearing({ x: 0, z: 0 }, { x: 0, z: 50 }), 'N');
  assert.equal(compassBearing({ x: 0, z: 0 }, { x: 40, z: -40 }), 'SE');
  assert.match(respawnPointDetail(ranked[0]), /^\D+ · \d+ m [NSEW]{1,2}$/);
});

// ------------------------------------------------------------------------------------------------- the body

/** A small humanoid rig, facing +z, its left on +x (as the game's Mixamo rigs). */
function humanoid() {
  const model = new THREE.Group(), armature = new THREE.Group();
  model.add(armature);
  const bone = (name, parent, x, y, z) => { const b = new THREE.Bone(); b.name = 'mixamorig:' + name; b.position.set(x, y, z); parent.add(b); return b; };
  const hips = bone('Hips', armature, 0, 0.97, 0);
  const spine = bone('Spine', hips, 0, 0.1, 0), spine1 = bone('Spine1', spine, 0, 0.12, 0), spine2 = bone('Spine2', spine1, 0, 0.12, 0);
  const neck = bone('Neck', spine2, 0, 0.15, 0), head = bone('Head', neck, 0, 0.1, 0);
  bone('HeadTop_End', head, 0, 0.18, 0);
  for (const [side, sx] of [['Left', 1], ['Right', -1]]) {
    const arm = bone(side + 'Arm', spine2, 0.18 * sx, 0.1, 0), fore = bone(side + 'ForeArm', arm, 0, -0.28, 0);
    bone(side + 'Hand', fore, 0, -0.25, 0);
    const up = bone(side + 'UpLeg', hips, 0.1 * sx, -0.05, 0), leg = bone(side + 'Leg', up, 0, -0.45, 0);
    bone(side + 'Foot', leg, 0, -0.42, 0);
  }
  const bones = [];
  model.traverse((n) => { if (n.isBone) bones.push(n); });
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(0.3, 1.7, 0.2), new THREE.MeshBasicMaterial());
  model.add(mesh);
  model.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  const rest = bones.map((b) => [b, b.quaternion.clone(), b.position.clone()]);
  const mixer = () => { for (const [b, q, p] of rest) { b.quaternion.copy(q); b.position.copy(p); } }; // rewrites the bones each frame
  return { model, bones, mesh, mixer, rest, joint: (name) => model.getObjectByName('mixamorig:' + name).getWorldPosition(new THREE.Vector3()) };
}

const run = (rig, body, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) { rig.mixer(); body.update(1 / 60); } };

test('the body falls sideways, lies on its side on the ground, stays there, and stands again on respawn', () => {
  const rig = humanoid();
  rig.model.position.set(5, 2, -3);
  rig.model.updateMatrixWorld(true);
  const ground = () => 2;
  const body = createPlayerDeathBody({ THREE, model: rig.model, sampleGroundY: ground });
  assert.equal(body.begin({ side: new THREE.Vector3(1, 0, 0) }), true);
  assert.equal(rig.mesh.frustumCulled, false, 'a body lying out of its standing bounds is never culled');
  run(rig, body, 0.3);
  const early = body.state();
  assert.ok(early.angle > 0.06 && early.angle < 0.8 && !early.landed, 'it is still falling');
  run(rig, body, 2.4);
  const st = body.state();
  assert.ok(st.landed && st.settled, 'on the ground and settled');
  assert.ok(Math.abs(st.angle - Math.PI / 2) < 0.03, 'flat ground: on its side');
  const head = rig.joint('Head'), hips = rig.joint('Hips'), feet = rig.joint('LeftFoot');
  assert.ok(head.x - 5 > 1, 'it fell toward the side it was given');
  assert.ok(head.y - 2 < 0.4 && hips.y - 2 < 0.4, `lying: head ${(head.y - 2).toFixed(2)} m, hips ${(hips.y - 2).toFixed(2)} m above the ground`);
  const ys = rig.bones.map((b) => b.getWorldPosition(new THREE.Vector3()).y - 2);
  assert.ok(Math.min(...ys) >= -0.02 && Math.min(...ys) < 0.15, `resting on the ground, not floating or sunk (${Math.min(...ys).toFixed(3)})`);
  assert.ok(Math.abs(feet.x - 5) < 0.8, 'about its feet');
  // it stays exactly as it lies whatever the animations write
  const before = rig.bones.map((b) => b.getWorldPosition(new THREE.Vector3()));
  run(rig, body, 0.5);
  rig.bones.forEach((b, i) => assert.ok(b.getWorldPosition(new THREE.Vector3()).distanceTo(before[i]) < 1e-6, b.name));
  body.reset();
  assert.equal(body.state(), null);
  assert.equal(rig.mesh.frustumCulled, true);
  for (const [b, q, p] of rig.rest) { assert.ok(b.quaternion.angleTo(q) < 1e-6 && b.position.distanceTo(p) < 1e-6, b.name + ' back to the rig pose'); }
});

test('on a slope the body lies along the ground, falling uphill it leans less, downhill more', () => {
  for (const [slope, expectLess] of [[0.3, true], [-0.3, false]]) {
    const rig = humanoid();
    const body = createPlayerDeathBody({ THREE, model: rig.model, sampleGroundY: (x) => slope * x });
    body.begin({ side: new THREE.Vector3(1, 0, 0) });
    run(rig, body, 2.6);
    const st = body.state();
    assert.equal(st.finalAngle < Math.PI / 2, expectLess, String(slope));
    for (const b of rig.bones) {
      const p = b.getWorldPosition(new THREE.Vector3());
      assert.ok(p.y >= slope * p.x - 0.03, `${b.name} above the slope`);
    }
  }
});

test('the world poses the body after the animations and picks the side; no ash', () => {
  assert.match(world, /playerDeathBody = createPlayerDeathBody\(\{ THREE, model: fbx, sampleGroundY \}\);/);
  assert.match(world, /playerDeathBody\?\.begin\(\{ side: deathFallSide\(model\) \}\);/);
  const late = world.indexOf('playerAnim?.lateUpdate?.(delta);');
  assert.ok(late > 0 && world.indexOf('if (playerDeathElapsed !== null) playerDeathBody?.update(delta);') > late, 'after the late pose');
  assert.match(world, /const deathFallSide = actor => \{/);
  assert.doesNotMatch(world, /playerDeathAsh/);
  assert.ok(DEATH_UI_DELAY_MS > DEATH_FALL_MS && DEATH_UI_DELAY_MS < 2500);
});

// ------------------------------------------------------------------------------------------------- the panel

test('the panel: small, translucent, on the right, over a world that stays in view', () => {
  const panel = read('src/components/game3d/death/RespawnMapOverlay.jsx');
  assert.doesNotMatch(panel, /fixed inset-0/, 'nothing covers the whole screen');
  assert.match(panel, /className="fixed right-3 top-1\/2 z-\[200\][^"]*w-\[min\(340px,calc\(100vw-1\.5rem\)\)\][^"]*bg-slate-950\/40[^"]*shadow-\[[^"]*backdrop-blur-\[6px\]/);
  assert.match(panel, /aria-modal="false"/);
  assert.match(panel, /'axeRespawnOptionsQuery'/);
  assert.match(panel, /\{ spawnId: chosen\.id, deathPosition \}/);
  assert.match(panel, /document\.exitPointerLock/);
  assert.match(panel, /event\.key === 'Enter'/);
  // the world answers with its points on the atlas and its way out in a dungeon or a raid
  assert.match(world, /window\.addEventListener\('axeRespawnOptionsQuery', onRespawnOptionsQuery\);/);
  assert.match(world, /respond\(\{ kind: 'atlas', points: rankRespawnPoints\(at, ATLAS_RESPAWN_POINTS, \{ limit: 4 \}\) \}\);/);
  assert.match(world, /nearestRespawnPoint\(request\.deathPosition\|\|actor\.position\)/);
  // dead, the pointer stays free for the panel and hovering does not swing the camera
  assert.match(world, /if \(!isAXEClickToMoveEnabled\(\) && getPlayerHUD\(\)\.hp > 0 &&\s*document\.pointerLockElement !== renderer\.domElement\)/);
  assert.match(world, /e\.target === renderer\.domElement && !isAXEClickToMoveEnabled\(\) && getPlayerHUD\(\)\.hp > 0\)/);
});

test('a shrine stands at every atlas point: four instanced meshes for the whole map', () => {
  const scene = new THREE.Scene();
  const shrines = createInstancedRespawnShrines({ scene, points: ATLAS_RESPAWN_POINTS });
  assert.equal(shrines.meshes.length, 4);
  assert.equal(shrines.count, ATLAS_RESPAWN_POINTS.length);
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  ATLAS_RESPAWN_POINTS.forEach((p, i) => {
    shrines.meshes[0].getMatrixAt(i, m);
    v.setFromMatrixPosition(m);
    assert.ok(Math.hypot(v.x - p.marker.x, v.z - p.marker.z) < 1e-3 && Math.abs(v.y - p.marker.y - 0.12) < 1e-3, p.id);
  });
  assert.match(world, /createInstancedRespawnShrines\(\{ scene, points: ATLAS_RESPAWN_POINTS \}\)/);
  shrines.dispose();
  assert.equal(scene.children.length, 0);
});

// ------------------------------------------------------------------------------------------------- the built atlas

test('the built atlas still accepts every landing, and no open land is far from a point', async () => {
  const { buildAtlasProbe } = await import('../scripts/plan-atlas-respawn-points.mjs');
  const probe = await buildAtlasProbe();
  try {
    for (const p of ATLAS_RESPAWN_POINTS) {
      assert.equal(probe.refuse(p.x, p.z), null, `${p.id} (${p.label}): the game would take this landing`);
      assert.ok(Math.abs(probe.ground(p.x, p.z) - p.y) < 0.3, `${p.id}: the ground is where it was planned`);
    }
    let worst = 0;
    for (let x = -940; x <= 940; x += 80) for (let z = -940; z <= 940; z += 80) {
      const why = probe.refuse(x, z);
      if (why === 'water' || why === 'bounds' || why === 'no floor') continue;
      worst = Math.max(worst, Math.min(...ATLAS_RESPAWN_POINTS.map((p) => Math.hypot(p.x - x, p.z - z))));
    }
    assert.ok(worst <= ATLAS_RESPAWN_MAX_GAP + 15, `open land at most ${Math.round(worst)} m from a respawn point`);
  } finally { probe.dispose(); }
});
