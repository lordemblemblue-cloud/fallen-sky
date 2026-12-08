/* global URL, EventTarget */
// Owner, 2026-12-07 16:33 EST: "The map, it doesn't show the correct direction you're traveling in. You also need to
// have teleport points ... from your map ... we can just unlock all of them. I noticed that some features on the
// floating islands aren't working properly ... some of the floating islands are supposed to have bosses there which
// you're supposed to fight ... the experience given out by the monsters aren't actually even out correctly. And we need
// to have more monsters on the map ... more groups ... when you're walking or running, it's a little too loud ...
// reduced by at least 30% ... the spells ... the poly count for the spells need to be at least 3 times the detail."
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { atlasCanvasDocument as document } from './game3d/worlds/fallenSkyAtlas/canvasStub.mjs';
import { mapArrowDegrees, mapHeadingRadians } from '../src/components/game3d/hud/mapHeading.mjs';
import { game3dGame2MovementBasis } from '../src/components/game3d/player/Game3DGame2Camera.mjs';
import { MAP_TELEPORT_EVENT, mapTeleportPoints, mapTeleportRefusal, requestMapTeleport } from '../src/components/game3d/death/mapTeleport.mjs';
import { ATLAS_RESPAWN_POINTS } from '../src/components/game3d/death/atlasRespawnPoints.mjs';
import { createSkyland } from '../src/components/game3d/worlds/fallenSkyAtlas/skylands/atlasSkylands.mjs';
import { createSkylandFeatures } from '../src/components/game3d/worlds/fallenSkyAtlas/skylands/skylandFeatures.mjs';
import { createSkylandBosses, SKYLAND_IDS } from '../src/components/game3d/encounters/skylandBosses.mjs';
import { SKYLAND_BOSSES, SKYLAND_BOSS_RESPAWN_SECONDS } from '../src/components/game3d/encounters/skylandBossRoster.mjs';
import { killExperience, enemyKillExperience, killTierOf, killXpGapFactor, KILL_XP_RULES } from '../src/components/game3d/killExperience.mjs';
import { planOwnerMonsterGroups, OWNER_MONSTER_PLACEMENT } from '../src/components/game3d/monsters/ownerMonsterRoster.mjs';
import { OWNER_MONSTER_RUNTIME } from '../src/components/game3d/monsters/ownerMonsterRuntime.mjs';
import { planAtlasOgreCamps } from '../src/components/game3d/monsters/atlasOgreCamps.mjs';
import { NATURE_STEP_GAIN, NATURE_WADE_GAIN } from '../src/components/game3d/audio/natureSoundscape.mjs';
import { SPELL_DETAIL, ParticleField, Ribbon, refineLightning, lightningPath } from '../src/components/game3d/skills/magic/vfx/spellVfxKit.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const world = read('src/components/game3d/GameWorld3D.jsx');
const hadDocument = 'document' in globalThis, previousDocument = globalThis.document;
globalThis.document = document;
test.after(() => { if (hadDocument) globalThis.document = previousDocument; else delete globalThis.document; });

// the game's XP curve (gameWorldConfig.jsx is JSX: its table, read from the source)
const XP_TABLE = JSON.parse(read('src/components/game3d/gameWorldConfig.jsx').match(/export const XP_TABLE = (\[[^\]]*\]);/)[1]);
const xpForLevel = (level) => (level >= 155 ? Infinity : XP_TABLE[Math.min(level - 1, XP_TABLE.length - 1)] || 200);

// ------------------------------------------------------------------------------------------------- the map arrow

test('the map arrow points the way the body faces (both maps are drawn with +z up and +x right)', () => {
  const arrowDir = (deg) => ({ x: Math.sin(deg * Math.PI / 180), z: Math.cos(deg * Math.PI / 180) });
  for (const facing of [0, 0.7, Math.PI / 2, 2.4, -1.2]) {
    const d = arrowDir(mapArrowDegrees({ heading: facing, yaw: 1.234 }));
    assert.ok(Math.abs(d.x - Math.sin(facing)) < 1e-9 && Math.abs(d.z - Math.cos(facing)) < 1e-9, `heading ${facing}`);
  }
  // before the world publishes a heading: the camera's own forward, never its back (the old arrow)
  for (const yaw of [0, 0.5, 2, -2.5]) {
    const fwd = game3dGame2MovementBasis(yaw).forward, d = arrowDir(mapArrowDegrees({ yaw }));
    assert.ok(Math.abs(d.x - fwd.x) < 1e-9 && Math.abs(d.z - fwd.z) < 1e-9, `yaw ${yaw}`);
    const old = arrowDir(yaw * 180 / Math.PI);
    assert.ok(old.x * fwd.x + old.z * fwd.z < -0.99, 'the old arrow pointed backwards');
  }
  assert.equal(mapHeadingRadians({}), 0);
  assert.match(world, /mapHeadingScratch\.set\(0, 0, 1\)\.applyQuaternion\(model\.quaternion\);/);
  assert.match(world, /heading: Math\.atan2\(mapHeadingScratch\.x, mapHeadingScratch\.z\),/);
  for (const ui of ['src/components/game3d/hud/FallenSkyMinimap.jsx', 'src/components/game3d/hud/AXEWorldMapOverlay.jsx']) {
    const src = read(ui);
    assert.match(src, /mapArrowDegrees\(position\)/, ui);
    assert.doesNotMatch(src, /rotate\(.{0,6}\(Number\(position\??\.yaw\)\|\|0\)\*180\/Math\.PI/, ui + ': not the camera yaw');
  }
});

// ------------------------------------------------------------------------------------------------- teleports

test('teleport points: the respawn points, all unlocked, the town first; the rules; the world answers by id', async () => {
  const points = mapTeleportPoints();
  assert.equal(points.length, ATLAS_RESPAWN_POINTS.length);
  assert.ok(points.every((p) => p.unlocked), 'all unlocked for now');
  assert.equal(points[0].kind, 'start');
  assert.equal(mapTeleportPoints({ unlockAll: false }).filter((p) => p.unlocked).length, 1, 'only the town gate when earned one by one');
  const point = ATLAS_RESPAWN_POINTS[3];
  const ok = { ready: true, onAtlas: true, point, unlocked: true, alive: true, secondsSinceLast: 99 };
  assert.equal(mapTeleportRefusal(ok), null);
  assert.match(mapTeleportRefusal({ ...ok, alive: false }), /down/);
  assert.match(mapTeleportRefusal({ ...ok, point: null }), /not known/);
  assert.match(mapTeleportRefusal({ ...ok, mounted: true }), /Dismount/);
  assert.match(mapTeleportRefusal({ ...ok, riding: true }), /coaster/);
  assert.match(mapTeleportRefusal({ ...ok, inCave: true }), /cave/);
  assert.match(mapTeleportRefusal({ ...ok, secondsSinceLast: 1 }), /moment/);
  assert.match(mapTeleportRefusal({ ...ok, onAtlas: false }), /open world/);
  // the page asks by id and closes the map when the world says yes
  const target = new EventTarget();
  target.addEventListener(MAP_TELEPORT_EVENT, (e) => e.detail.respond({ ok: e.detail.pointId === point.id, label: point.label }));
  assert.deepEqual(await requestMapTeleport(point.id, { target }), { ok: true, label: point.label });
  assert.equal((await requestMapTeleport('nowhere', { target, timeoutMs: 50 })).ok, false);
  assert.equal((await requestMapTeleport('x', { target: new EventTarget(), timeoutMs: 20 })).ok, false, 'no world: no');
  // the world: the registry's point (never a position from the page), the respawn's own landing
  assert.match(world, /const point = ATLAS_RESPAWN_POINTS\.find\(candidate => candidate\.id === request\?\.pointId\) \|\| null;/);
  assert.match(world, /const landing = atlasRespawnLanding\(point\);/);
  assert.match(world, /window\.addEventListener\(MAP_TELEPORT_EVENT, onMapTeleport\);/);
  assert.match(world, /window\.removeEventListener\(MAP_TELEPORT_EVENT, onMapTeleport\);/);
  const overlay = read('src/components/game3d/hud/AXEWorldMapOverlay.jsx');
  assert.match(overlay, /requestMapTeleport\(id\)/);
  assert.match(overlay, /Teleport here/);
  assert.match(overlay, /data-testid="map-teleport-list"/);
});

// ------------------------------------------------------------------------------------------------- the sky lands

const scene = new THREE.Scene(), lands = {};
for (const id of ['grass', 'snow', 'sand', 'ocean']) { lands[id] = createSkyland(THREE, id, { document }); scene.add(lands[id].group); }
scene.updateMatrixWorld(true);
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('sky land waystones: every land\'s chain reaches all its districts (Aethelgard\'s and Cloudborne\'s were blocked)', () => {
  const expected = { grass: 7, snow: 5, sand: 4, ocean: 8 };
  for (const [id, land] of Object.entries(lands)) {
    const f = createSkylandFeatures(THREE, { getLand: (k) => lands[k] ?? null, scene, storage: memory() });
    f.update(1 / 30, {});
    const first = land.group.children[0].children.find((g) => g.name === 'skyland-waystone');
    let at = first.position.clone().applyMatrix4(land.group.children[0].matrixWorld);
    const seen = new Set();
    for (let k = 0; k < 20; k++) {
      assert.match(f.prompt(at) || '', /Waystone/, `${land.key}: a waystone answers (${f.prompt(at)})`);
      const r = f.interact(at);
      const h = land.sample(r.teleport.x, r.teleport.y + 1, r.teleport.z);
      assert.ok(h !== null && Math.abs(h - r.teleport.y) < 1.2, `${land.key}: lands on the floor`);
      if (seen.has(r.message)) break;
      seen.add(r.message);
      at = new THREE.Vector3(r.teleport.x, r.teleport.y, r.teleport.z);
    }
    assert.equal(seen.size, expected[id], `${land.key}: every district`);
    f.dispose();
  }
  // Aethelgard's flow of time still turns, off its sundial island's waystone
  const f = createSkylandFeatures(THREE, { getLand: (k) => lands[k] ?? null, scene, storage: memory() });
  f.update(1 / 30, {});
  const land = lands.grass, sd = land.source.islands.find((i) => i.id === 'sundial');
  const p = new THREE.Vector3(sd.cx + 25, 0, sd.cz + 10).applyMatrix4(land.group.children[0].matrixWorld);
  p.y = land.sample(p.x, 1e5, p.z);
  assert.match(f.prompt(p), /sundial is still|Turn time/);
  f.dispose();
});

test('sky land bosses: each wakes in its arena, fights with its own moves and phases, dies, and stands again', () => {
  let clock = 0;
  const enemies = [], hits = [], notes = [];
  const player = { x: 0, y: 0, z: 0, alive: true, maxHp: 1000, level: 30 };
  const bosses = createSkylandBosses({ THREE, scene, enemies, getLand: (id) => lands[id], enemyStatsFor: (level) => ({ maxHP: 5000, level }),
    createCanvas: () => document.createElement('canvas'), getPlayer: () => player, applyPlayerDamage: (amount, info) => hits.push(info.attackName),
    notify: (t) => notes.push(t), now: () => clock });
  const step = (seconds) => { for (let t = 0; t < seconds; t += 1 / 30) { clock += 1 / 30; bosses.update(1 / 30, player); } };
  for (const [key, def] of Object.entries(SKYLAND_BOSSES)) {
    const land = lands[SKYLAND_IDS[key]];
    const c = new THREE.Vector3(def.arena.page.x, 0, def.arena.page.z).applyMatrix4(land.group.children[0].matrixWorld);
    Object.assign(player, { x: c.x + 400, z: c.z, y: land.sample(c.x, 1e5, c.z) });
    step(0.5);
    assert.equal(bosses.live[key], undefined, `${key}: not brought in from far away`);
    Object.assign(player, { x: c.x, z: c.z - 10, y: land.sample(c.x, 1e5, c.z - 10) });
    hits.length = 0;
    step(20);
    const entry = enemies.find((e) => e.skylandBoss === key);
    assert.ok(entry && bosses.live[key], `${key}: in its arena`);
    assert.equal(entry.name, def.name);
    assert.equal(killTierOf(entry), 'gateBoss', 'a gate boss for its experience');
    assert.ok(new Set(hits).size >= 2, `${key}: its own moves (${[...new Set(hits)]})`);
    assert.ok(hits.every((h) => def.attacks.some((a) => a.name === h)));
    assert.ok(Math.abs(entry.group.position.y - land.sample(entry.group.position.x, entry.group.position.y + 2, entry.group.position.z)) < 2.5, 'on the land\'s floor');
    if (key === 'cloudborne') assert.equal(land.group.getObjectByName('cloudborne-sentinel').visible, false, 'the page sentinel steps aside');
    // the phases
    entry.hp = entry.maxHp * 0.5; step(3);
    entry.hp = entry.maxHp * 0.2; step(4);
    for (const phase of def.phases) if (phase.line) assert.ok(notes.includes(phase.line), `${key}: ${phase.line}`);
    // the kill, the death fade, then gone; back after its respawn time
    entry.hp = 0; entry.dying = true; step(1);
    entry.alive = false; entry.dying = false; step(0.1);
    assert.ok(bosses.beaten(key) && !bosses.live[key] && !enemies.includes(entry), `${key}: beaten`);
    step(2);
    assert.ok(!bosses.live[key], 'stays beaten for now');
    clock += SKYLAND_BOSS_RESPAWN_SECONDS; step(0.2);
    assert.ok(bosses.live[key], `${key}: stands again`);
    Object.assign(player, { x: c.x + 400 }); step(0.1);
    assert.equal(bosses.live[key], undefined, 'taken out when the player leaves');
  }
  assert.equal(Object.keys(SKYLAND_BOSSES).length, 4);
  assert.equal(SKYLAND_BOSSES.cloudborne.phases.length, 3, "Aetherion's three phases");
  bosses.dispose();
  // the world brings them in on the atlas and takes them down with it
  assert.match(world, /skyBosses=createSkylandBosses\(\{THREE,scene,enemies,getLand:id=>ownerWind\.getSkyland\(id\)/);
  assert.match(world, /skyBosses\?\.update\(delta,model\.position\);/);
  assert.match(world, /skyBosses\?\.dispose\(\);/);
});

// ------------------------------------------------------------------------------------------------- experience

test('kill experience: the same number of kills per level at every level, by tier and level gap', () => {
  for (const level of [1, 2, 5, 9, 10, 20, 40, 80, 150]) {
    const xp = killExperience({ monsterLevel: level, playerLevel: level, xpForLevel });
    const kills = xpForLevel(level) / xp;
    assert.ok(kills >= 4.9 && kills <= 10.5, `level ${level}: ${kills.toFixed(1)} kills a level (${xp} XP)`);
  }
  // by tier, in kills
  const base = killExperience({ monsterLevel: 20, playerLevel: 20, xpForLevel });
  for (const [tier, kills] of Object.entries(KILL_XP_RULES.tierKills)) assert.equal(killExperience({ monsterLevel: 20, tier, playerLevel: 20, xpForLevel }), base * kills, tier);
  // the gap: more for a stronger monster (to +50%), the same within 3 levels below, then less (to 10%)
  assert.equal(killXpGapFactor(25, 20), 1.5); assert.equal(killXpGapFactor(22, 20), 1.2);
  assert.equal(killXpGapFactor(17, 20), 1); assert.ok(Math.abs(killXpGapFactor(15, 20) - 0.7) < 1e-9);
  assert.equal(killXpGapFactor(1, 40), 0.1);
  // the groups' wolf and the camps' ogre of the same level now pay alike (was 1 against 77 at level 20)
  const wolf = { tier: 'normal', derived: { level: 20 }, xpReward: 1 }, ogre = { tier: 'normal', level: 20, xpReward: 77 };
  assert.equal(enemyKillExperience(wolf, 20, xpForLevel), enemyKillExperience(ogre, 20, xpForLevel));
  assert.ok(enemyKillExperience({ tier: 'normal', derived: { level: 40 } }, 40, xpForLevel) >= enemyKillExperience(wolf, 20, xpForLevel), 'a level-40 monster is never worth less');
  assert.equal(enemyKillExperience({ tier: 'normal', level: 5, xpReward: 0 }, 5, xpForLevel), 0, 'training dummies still give none');
  assert.equal(killTierOf({ isBoss: true, dungeonBoss: true, tier: 'miniBoss' }), 'caveBoss');
  assert.equal(killTierOf({ tier: 'elite' }), 'elite');
  // every kill path pays by the rule
  assert.match(world, /const killXP = enemyKillExperience\(closestEnemy, playerLevelRef\.current, xpForLevel\);/);
  for (const f of ['src/components/game3d/companionAbilityHandler.jsx', 'src/components/game3d/legacyTargetedAbilities.jsx']) {
    assert.match(read(f), /enemyKillExperience\(en, playerLevelRef\.current, xpForLevel\)/, f);
    assert.doesNotMatch(read(f), /en\.xpReward \|\| 1/, f);
  }
});

test('more monster groups: 64 across the atlas (was 34), closer together, more of them out at once', () => {
  const groups = planOwnerMonsterGroups();
  assert.ok(groups.length >= 60, String(groups.length));
  assert.equal(OWNER_MONSTER_PLACEMENT.spacing, 105);
  assert.equal(OWNER_MONSTER_RUNTIME.maxActive, 40);
  let sum = 0, n = 0;
  for (let x = -800; x <= 740; x += 40) for (let z = -800; z <= 800; z += 40) { sum += Math.min(...groups.map((g) => Math.hypot(g.center.x - x, g.center.z - z))); n++; }
  assert.ok(sum / n < 95, `the nearest group is ${Math.round(sum / n)} m away on average (was 121)`);
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++)
    assert.ok(Math.hypot(groups[i].center.x - groups[j].center.x, groups[i].center.z - groups[j].center.z) >= 105 - 1e-6);
  assert.ok(planAtlasOgreCamps({ groups }).camps.length >= 12, 'the ogre camps still fit');
  assert.ok(new Set(groups.map((g) => g.biome)).size >= 4, 'every biome');
});

// ------------------------------------------------------------------------------------------------- footsteps, spells

test('walking and running 40% quieter (wading too)', () => {
  assert.ok(Math.abs(NATURE_STEP_GAIN - 1.8 * 0.6) < 1e-9);
  assert.equal(NATURE_WADE_GAIN, 0.6);
});

test('spells: three times the detail (curves, facets, lightning, particles, trails) and finer textures', () => {
  assert.deepEqual({ ...SPELL_DETAIL }, { geometry: 3, lightning: 3, texture: 2, particles: 3 });
  // particles: each sheds two finer companions
  const field = new ParticleField({ capacity: 10 });
  assert.equal(field.capacity, 30);
  field.emit({ x: 0, y: 0, z: 0, vx: 1, size: 0.5, life: 1 });
  assert.equal(field.next, 3);
  assert.ok(field.size0[1] < 0.5 * 0.5 && field.size0[2] < 0.5 * 0.5, 'the companions are finer');
  // trails: a smooth curve through their points, three drawn points for each
  const r = new Ribbon({ points: 5 });
  assert.equal(r.rn, 13);
  r.setPoints([0, 1, 2, 3, 4].map((i) => new THREE.Vector3(i, Math.sin(i), 0)));
  r.update(null);
  const pos = r.geometry.attributes.position.array;
  assert.ok(Array.from(pos).every(Number.isFinite));
  // lightning: its jags kept, finer forks between them
  const coarse = lightningPath(new THREE.Vector3(), new THREE.Vector3(0, 0, 10), { segments: 8 });
  const fine = refineLightning(coarse, 3, 0.9);
  assert.equal(fine.length, 8 * 3 + 1);
  for (let i = 0; i < coarse.length; i++) assert.ok(fine[i * 3].equals(coarse[i]), 'the jags stay');
  // the shapes: three times the curve segments
  const kit = read('src/components/game3d/skills/magic/vfx/spellVfxKit.mjs');
  assert.match(kit, /new THREE\.RingGeometry\(inner, outer, 216, 3\)/);
  assert.match(kit, /new THREE\.SphereGeometry\(1, 96, 48,/);
  assert.match(kit, /canvas\.width = w \* k; canvas\.height = h \* k;/);
  assert.match(kit, /function sigilDetail\(g, style\)/);
});
