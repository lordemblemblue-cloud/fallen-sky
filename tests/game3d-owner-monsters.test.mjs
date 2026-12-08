// The owner's monsters (2026-12-05): BestiaryForge and Phantom Legion groups of up to five on the atlas map, and the
// mini-bosses for the dungeons (Spirit Shadow Lycanthrope, Abyssal Leviathan Wyrm, the Crystalline Ice Golem as a
// giant). docs/game3d/QUEST_MONSTERS_20261205.md
/* global URL, performance */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { generateAll } from '../tools/owner-monsters/import-owner-monsters.mjs';
import { createOwnerMonsterActors } from '../src/components/game3d/monsters/ownerMonsterActors.mjs';
import {
  planOwnerMonsterGroups, OWNER_MONSTER_SPECIES, OWNER_MONSTER_GROUPS, OWNER_MONSTER_PLACEMENT, monsterBiomeAt,
} from '../src/components/game3d/monsters/ownerMonsterRoster.mjs';
import { createOwnerMonsterRuntime, OWNER_MONSTER_RUNTIME } from '../src/components/game3d/monsters/ownerMonsterRuntime.mjs';
import { spawnOwnerMiniBoss, OWNER_MINI_BOSSES } from '../src/components/game3d/monsters/ownerMiniBosses.mjs';
import { ATLAS_ISOLATED_ZONES } from '../src/components/game3d/worlds/fallenSkyAtlas/isolatedZones/zonePolicy.mjs';
import { selectCameraBowTarget } from '../src/components/game3d/combat/BowCameraAim.mjs';
import { pickForwardCombatTargets } from '../src/components/game3d/combat/FreeAimCombatTargets.mjs';
import { createCanvasStub } from './game3d/story/canvasStub.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const actors = createOwnerMonsterActors(THREE, { createCanvas: createCanvasStub });

test('the monster modules are the owner\'s pages as written (re-run the importer when a page changes)', () => {
  for (const { module, text } of generateAll()) assert.equal(read(module.slice(module.indexOf('src/'))), text, module);
});

test('every species builds and plays idle, moving, attacking and its death fall; static parts are merged', () => {
  for (const species of [...Object.keys(OWNER_MONSTER_SPECIES), ...Object.keys(OWNER_MINI_BOSSES)]) {
    const a = actors.makeActor(species);
    for (const state of ['idle', 'move', 'attack']) for (let i = 0; i < 12; i++) a.update(1 / 30, state);
    a.holder.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(a.model.root).getSize(new THREE.Vector3());
    assert.ok(size.y > 0.8 && size.y < 12, `${species}: a real size (${size.y.toFixed(2)} m high)`);
    assert.ok(a.drawCalls.after <= a.drawCalls.before, species);
    for (let i = 0; i < 40; i++) a.update(1 / 30, 'dying');
    assert.ok(a.model.root.rotation.z > 1.2, `${species} falls`);
    a.revive();
    assert.equal(a.model.root.rotation.z, 0);
    a.dispose();
  }
  const wolf = actors.makeActor('wolf');
  assert.ok(wolf.drawCalls.after < wolf.drawCalls.before / 2, `the wolf: ${wolf.drawCalls.before} -> ${wolf.drawCalls.after} pieces`);
  // every monster has its own materials: one fading does not fade another
  const other = actors.makeActor('wolf');
  wolf.fadeMaterials[0].opacity = 0.2;
  assert.equal(other.fadeMaterials[0].opacity, 1);
});

test('the groups: five to seven (owner 17:15), by biome, spread over the whole map, never in a town or the Moon Sanctum, the same on every client', () => {
  const plan = planOwnerMonsterGroups();
  assert.deepEqual(plan, planOwnerMonsterGroups(), 'deterministic');
  // owner 2026-12-07: "we need to have more monsters on the map ... more groups": 64 (was 34)
  assert.ok(plan.length >= 56 && plan.length <= OWNER_MONSTER_PLACEMENT.maxGroups, `${plan.length} groups`);
  const all = plan.flatMap((g) => g.members);
  assert.ok(all.length <= OWNER_MONSTER_PLACEMENT.maxGroups * 7);
  for (const g of plan) {
    assert.ok(g.members.length >= 5 && g.members.length <= 7, g.id);
    assert.ok(g.level >= 1 && g.level <= 40, g.id);
    assert.equal(g.members.filter((m) => m.tier !== 'normal').length, 1, `${g.id}: one leader`);
    assert.equal(monsterBiomeAt(g.center.x, g.center.z), g.biome);
    const kinds = OWNER_MONSTER_GROUPS[g.biome].flatMap((k) => k.members);
    for (const m of g.members) assert.ok(kinds.includes(m.species), `${g.id}: ${m.species} belongs in ${g.biome}`);
    for (const z of ATLAS_ISOLATED_ZONES) {
      const inside = z.kind === 'sanctum' ? Math.hypot(g.center.x - z.x, g.center.z - z.z) < z.radius
        : Math.abs(g.center.x - z.x) < z.halfX && Math.abs(g.center.z - z.z) < z.halfZ;
      assert.ok(!inside, `${g.id} not in ${z.id}`);
    }
    for (const h of plan) if (h !== g) assert.ok(Math.hypot(g.center.x - h.center.x, g.center.z - h.center.z) >= OWNER_MONSTER_PLACEMENT.spacing, 'spread out (105 m since 2026-12-07)');
  }
  // the whole map, not one corner: groups in each quarter
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) assert.ok(plan.some((g) => g.center.x * sx > 200 && g.center.z * sz > 200), `a group in the ${sx},${sz} quarter`);
  const species = new Set(all.map((m) => m.species));
  for (const s of ['wolf', 'skeleton', 'briar', 'scorpion', 'mummy', 'basilisk', 'yeti', 'captain', 'vanguard', 'halberdier', 'marksman']) {
    assert.ok(species.has(s), `${s} is met somewhere`);
  }
});

function makeRuntime(extra = {}) {
  const scene = new THREE.Scene();
  const enemies = [];
  const events = [];
  const rt = createOwnerMonsterRuntime({
    THREE, scene, enemies, enemyStatsFor: (level, tier) => ({ maxHP: 100 + level * 10, attack: 5, tier }),
    tierFor: (name) => ({ xp: name === 'normal' ? 1 : 5, scale: 1.2 }), sampleGroundY: () => 4,
    createCanvas: createCanvasStub, dispatch: { dispatchEvent: (e) => events.push(e) }, ...extra,
  });
  const tick = (player, seconds = 0.6) => { for (let t = 0; t < seconds; t += 1 / 30) rt.update(1 / 30, player); };
  return { rt, enemies, events, scene, tick };
}

test('groups come in near the player as ordinary enemies, fight with the owner\'s moves, report when beaten, go away far off', () => {
  const { rt, enemies, events, tick } = makeRuntime();
  const g = rt.plan[0];
  tick({ x: g.center.x + 30, z: g.center.z });
  // the nearest group comes in first (with 64 groups a neighbour may follow it a check later)
  assert.equal(rt.active[0].id, g.id);
  const own = () => enemies.filter((e) => e.ownerMonster.groupId === g.id);
  assert.equal(own().length, g.members.length);
  const leader = own().find((e) => e.ownerMonster.leader);
  assert.ok(leader && leader.tier !== 'normal' && leader.xpReward === 5);
  for (const e of own()) {
    assert.ok(e.group && e.mixer && e.hp > 0 && e.maxHp === e.hp && e.derived.level === g.level && e.home.length === 3);
    assert.equal(e.ownerMonster.groupId, g.id);
    e.attacking = true;
  }
  tick({ x: g.center.x + 30, z: g.center.z }, 0.3);
  for (const e of own()) assert.ok(e.ownerActor.mode && /attack|rend|whip|howl|barrage|tempest|finisher|roar/.test(e.ownerActor.mode), e.ownerActor.mode);
  // the whole group beaten: one report, and they come back together later
  for (const e of own()) { e.attacking = false; e.dying = true; e.respawnAt = performance.now() + 10000; }
  tick({ x: g.center.x + 30, z: g.center.z }, 0.3);
  assert.equal(events.filter((e) => e.type === 'ownerMonsterGroupCleared' && e.detail.groupId === g.id).length, 1);
  assert.ok(own().every((e) => e.respawnAt - performance.now() > (OWNER_MONSTER_RUNTIME.respawnSeconds - 2) * 1000));
  // far away: released from the enemy list
  tick({ x: 5000, z: 5000 }, 0.7);
  assert.equal(rt.active.length, 0);
  assert.equal(enemies.length, 0);
  rt.dispose();
});

test('never more than the cap at once, and none while a dragon fight has the map unloaded', () => {
  let suppressed = false;
  const { rt, enemies, tick } = makeRuntime({ isSuppressed: () => suppressed });
  for (const g of rt.plan) tick({ x: g.center.x, z: g.center.z }, 0.6);
  assert.ok(enemies.length <= OWNER_MONSTER_RUNTIME.maxActive);
  const g = rt.plan[1];
  tick({ x: g.center.x, z: g.center.z }, 1.2);
  assert.ok(enemies.length > 0);
  suppressed = true;
  tick({ x: g.center.x, z: g.center.z }, 0.7);
  assert.equal(enemies.length, 0, 'the arena alone');
  rt.dispose();
});

test('mini-bosses drop into any enemy list: miniBoss tier, no respawn, whole-body hitbox, gone on dispose', () => {
  for (const kind of Object.keys(OWNER_MINI_BOSSES)) {
    const scene = new THREE.Scene();
    const enemies = [];
    const boss = spawnOwnerMiniBoss({ THREE, scene, enemies, kind, position: { x: 10, y: 0, z: -4 }, level: 20,
      enemyStatsFor: () => ({ maxHP: 1000 }), createCanvas: createCanvasStub });
    for (let i = 0; i < 30; i++) boss.update(1 / 30, { x: 14, y: 0, z: 2 });
    const e = boss.entry;
    assert.equal(enemies[0], e);
    assert.ok(e.tier === 'miniBoss' && e.isQuestSpawn === true && e.maxHp > 1000, kind);
    const vols = e.getBodyVolumes();
    assert.ok(vols.length >= 10, `${kind}: ${vols.length} body volumes`);
    // a strike at any part of its body reaches it
    const v = vols[vols.length - 1];
    const origin = { x: v.x + v.r + 1, z: v.z };
    assert.equal(pickForwardCombatTargets({ enemies, origin, yaw: -Math.PI / 2, maxRange: 2 })[0]?.target, e, `${kind}: melee`);
    // and the bow
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    const mid = vols[Math.floor(vols.length / 2)];
    camera.position.set(mid.x, mid.y + 1, mid.z + 15);
    camera.lookAt(mid.x, mid.y, mid.z);
    camera.updateMatrixWorld(true);
    assert.equal(selectCameraBowTarget({ camera, origin: camera.position.clone(), enemies })?.target, e, `${kind}: bow`);
    boss.dispose();
    assert.equal(enemies.length, 0);
    assert.equal(scene.children.length, 0);
  }
});

test('the game world mounts the monsters on the owner\'s atlas, draws them always, and drops the hidden stand-ins there', () => {
  const src = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(src, /const ownerMonsters=ownerAtlasMap\?createOwnerMonsterRuntime\(\{/);
  assert.match(src, /isSuppressed:\(\)=>!!threadsStory\?\.getIsolatedArena\?\.\(\)/);
  assert.match(src, /ownerMonsters\?\.update\(delta,model\.position\);/);
  assert.match(src, /ownerMonsters\?\.dispose\(\);/);
  assert.match(src, /if \(!enemy\.isBoss && !enemy\.ownerMonster\) enemy\.group\.visible = npcsVisible/);
  assert.match(src, /const enemySpawnDefinitions=flatPlatform\|\|fs2DungeonRegion\|\|ownerAtlasMap\?\[\]/);
});

// ------------------------------------------------------------------------------------------------ the crazed ogres
// Owner 2026-12-05: "We also have some ogres that are crazy there ... the first map ... had models, like a mob that was
// already there, and it had animations as well. You can reuse those." The first map's horde, as ogre camps of 5-7.

test('ogre camps: five to seven, over the green country, apart from each other and from every monster group', async () => {
  const { planAtlasOgreCamps, ATLAS_OGRE_CAMPS } = await import('../src/components/game3d/monsters/atlasOgreCamps.mjs');
  const groups = planOwnerMonsterGroups();
  const { camps, spawns } = planAtlasOgreCamps({ groups });
  assert.deepEqual(planAtlasOgreCamps({ groups }), { camps, spawns }, 'the same on every client');
  assert.ok(camps.length >= 6, `${camps.length} camps`);
  assert.equal(spawns.length, camps.reduce((n, c) => n + c.size, 0));
  for (const c of camps) {
    assert.ok(c.size >= 5 && c.size <= 7, c.id);
    assert.ok(ATLAS_OGRE_CAMPS.biomes.includes(monsterBiomeAt(c.x, c.z)), c.id);
    for (const g of groups) assert.ok(Math.hypot(c.x - g.center.x, c.z - g.center.z) >= ATLAS_OGRE_CAMPS.awayFromGroups, `${c.id} apart from ${g.id}`);
    for (const d of camps) if (d !== c) assert.ok(Math.hypot(c.x - d.x, c.z - d.z) >= ATLAS_OGRE_CAMPS.spacing, `${c.id} apart from ${d.id}`);
    for (const z of ATLAS_ISOLATED_ZONES) {
      const inside = z.kind === 'sanctum' ? Math.hypot(c.x - z.x, c.z - z.z) < z.radius
        : Math.abs(c.x - z.x) < z.halfX && Math.abs(c.z - z.z) < z.halfZ;
      assert.ok(!inside, `${c.id} not in ${z.id}`);
    }
  }
  for (const s of spawns) assert.equal(s.isSafeSource, true);
});

test('the game brings the first map\'s horde in as ogres on the atlas, paused in a dragon fight or the cave', async () => {
  const { readFileSync } = await import('node:fs');
  const world = readFileSync(new URL('../src/components/game3d/GameWorld3D.jsx', import.meta.url), 'utf8');
  assert.match(world, /planned:planAtlasOgreCamps\(\)\.spawns,height:ATLAS_OGRE_CAMPS\.height,namePrefix:'Crazed Ogre',/);
  assert.match(world, /isSuppressed:\(\)=>!!threadsStory\?\.getIsolatedArena\?\.\(\)\|\|!!mossburnCave\?\.isInside\(\),/);
  const horde = readFileSync(new URL('../src/components/game3d/wolfveil/WolfveilZombieHordeRuntime.js', import.meta.url), 'utf8');
  assert.match(horde, /const planned=plannedSpawns\|\|planWolfveilZombieCamps\(\);/, 'Wolfveil keeps its own camps');
  assert.match(horde, /const scale=height\/maxDim;/);
});
