// The in-game map of every Fallen Sky place, the ogre camps of five and the ogres' lower poly count (owner, 2026-12-05
// 21:03-21:17). docs/game3d/MAPS_AND_OGRES_20261205.md
/* global URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { FALLEN_SKY_MAP_PICTURES, FALLEN_SKY_MAP_REVISION } from '../src/components/game3d/hud/fallenSkyMapManifest.mjs';
import {
  FALLEN_SKY_REGION_MAPS, FALLEN_SKY_WORLD_REGION, atlasMonsterPlan, fallenSkyMapFor, fallenSkyMapMarkers,
  fallenSkyMapSquare, fallenSkyZoneAt, isFallenSkyMapRegion, zoneInGrid,
} from '../src/components/game3d/hud/fallenSkyMapLayouts.mjs';
import { getFallenSkyLiveMap, publishFallenSkyLiveMap, clearFallenSkyLiveMap, subscribeFallenSkyLiveMap } from '../src/components/game3d/hud/fallenSkyLiveMapStore.mjs';
import { FS2_SAND, FS2_WATER, FS2_OVERWORLD } from '../src/components/game3d/worlds/fallenSky2/vortexTravel.mjs';
import { RAID_ABYSSAL, RAID_GOLDEN_DRAGON } from '../src/components/game3d/worlds/raids/raidRegions.mjs';
import { FALLEN_SKY_PLAY_REGION } from '../src/components/game3d/worlds/fallenSkyAssets/playWorld.mjs';
import { planAtlasOgreCamps, ATLAS_OGRE_CAMPS, OGRE_MESH_DETAIL } from '../src/components/game3d/monsters/atlasOgreCamps.mjs';
import { planOwnerMonsterGroups } from '../src/components/game3d/monsters/ownerMonsterRoster.mjs';
import { simplifySkinnedGeometry, simplifyModelMeshes } from '../src/components/game3d/monsters/lowPolySkinned.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const MAPS = FALLEN_SKY_MAP_PICTURES;

// ------------------------------------------------------------------------------------------------ the maps

test('every Fallen Sky place has a map picture: the atlas, four sky lands, three dungeons, two raids', () => {
  assert.deepEqual(Object.keys(MAPS).sort(), ['abyssal-dungeon', 'atlas', 'golden-dragon-sanctum', 'mossburn-cave', 'sand-fall-cavern',
    'skyland-grass', 'skyland-ocean', 'skyland-sand', 'skyland-snow', 'whirlpool-grotto']);
  for (const map of Object.values(MAPS)) {
    assert.ok(map.url.startsWith('/game3d/maps/fallen-sky-' + map.id + '-v' + FALLEN_SKY_MAP_REVISION + '.'), map.url);
    assert.ok(existsSync(new URL(`../public${map.url}`, import.meta.url)), map.url + ' is in public/');
    const { minX, maxX, minZ, maxZ } = map.bounds;
    assert.ok(maxX > minX && maxZ > minZ, map.id);
    const [w, h] = map.pixels;
    assert.ok(Math.abs(w * map.metresPerPixel - (maxX - minX)) < map.metresPerPixel * 2, `${map.id} picture matches its bounds`);
    assert.ok(Math.abs(h * map.metresPerPixel - (maxZ - minZ)) < map.metresPerPixel * 2, `${map.id} picture matches its bounds`);
    if (map.kind !== 'atlas') {
      assert.ok(map.zones.names.length >= 4, `${map.id} names its zones`);
      assert.equal(map.zones.grid.length, map.zones.cols * map.zones.rows);
      assert.ok(map.floorHigh >= map.floorLow);
    }
  }
});

test('the dungeons and raids are found by their regions; the atlas region holds the atlas, sky lands and cave', () => {
  assert.equal(FALLEN_SKY_WORLD_REGION, FALLEN_SKY_PLAY_REGION);
  assert.equal(FS2_OVERWORLD, FALLEN_SKY_PLAY_REGION);
  assert.deepEqual(FALLEN_SKY_REGION_MAPS, {
    [FS2_SAND]: 'sand-fall-cavern', [FS2_WATER]: 'whirlpool-grotto',
    [RAID_GOLDEN_DRAGON]: 'golden-dragon-sanctum', [RAID_ABYSSAL]: 'abyssal-dungeon',
  });
  for (const region of [FALLEN_SKY_PLAY_REGION, FS2_SAND, FS2_WATER, RAID_GOLDEN_DRAGON, RAID_ABYSSAL]) assert.ok(isFallenSkyMapRegion(region));
  for (const region of ['wolfveil', 'forest', 'lunar-cave', 'astral-dungeon', 'temporary-platform']) {
    assert.ok(!isFallenSkyMapRegion(region), region + ' keeps its own map');
    assert.equal(fallenSkyMapFor(region, { x: 0, y: 0, z: 0 }), null);
  }
  assert.equal(fallenSkyMapFor(FS2_SAND)?.id, 'sand-fall-cavern');
  assert.equal(fallenSkyMapFor(RAID_ABYSSAL)?.id, 'abyssal-dungeon');
});

test('in the Fallen Sky world the map follows the player: the ground, up on a sky land, down in the cave', () => {
  const at = (x, y, z) => fallenSkyMapFor(FALLEN_SKY_PLAY_REGION, { x, y, z })?.id;
  assert.equal(at(0, 2, -14), 'atlas', 'the start');
  assert.equal(at(0, 0, -14), 'atlas');
  assert.equal(fallenSkyMapFor(FALLEN_SKY_PLAY_REGION, { x: 0, z: 0 })?.id, 'atlas', 'no height known: the atlas');
  for (const map of Object.values(MAPS).filter((m) => m.kind === 'skyland' || m.kind === 'cave')) {
    for (const p of map.points) {
      const y = map.floorLow + 2;
      assert.equal(at(p.x, y, p.z), map.id, `${map.id}: ${p.name} is on its own map`);
      assert.equal(at(p.x, 4, p.z), 'atlas', `${map.id}: under ${p.name}, on the ground, is the atlas`);
    }
  }
  const cave = MAPS['mossburn-cave'];
  assert.ok(cave.floorLow > 850, 'the cave is drawn 900 m up');
});

test('zones: the name under the player comes from the place\'s own zones; the atlas names towns and country', () => {
  const grotto = MAPS['whirlpool-grotto'];
  assert.ok(grotto.zones.names.includes('Whirlpool Plunge Basin'));
  const entry = grotto.points.find((p) => p.kind === 'entry');
  assert.ok(zoneInGrid(grotto, entry.x, entry.z), 'the grotto\'s entrance is on a named floor');
  assert.equal(zoneInGrid(grotto, grotto.bounds.minX - 50, 0), null);
  const atlas = MAPS.atlas;
  assert.equal(fallenSkyZoneAt(atlas, { x: 0, z: -14 }), 'Wolfveil Town & Oath Tree');
  assert.match(fallenSkyZoneAt(atlas, { x: 700, z: -700 }), /Desert|Observatory|Escarpment/);
  const gold = MAPS['golden-dragon-sanctum'];
  assert.ok(gold.zones.names.some((n) => /Natural Cave Entrance/.test(n)));
  assert.ok(gold.zones.names.some((n) => /Golden Dragon Sanctum/.test(n)));
});

test('the atlas map charts its ways up and down and every planned monster group and ogre camp, with levels', () => {
  const atlas = MAPS.atlas;
  const sites = atlas.sites;
  assert.deepEqual(sites.filter((s) => s.kind === 'vortex').map((s) => s.leadsTo).sort(),
    ['skyland-grass', 'skyland-ocean', 'skyland-sand', 'skyland-snow']);
  assert.deepEqual(sites.filter((s) => s.kind === 'dungeon').map((s) => s.leadsTo).sort(), ['mossburn-cave', 'sand-fall-cavern', 'whirlpool-grotto']);
  const markers = fallenSkyMapMarkers(atlas);
  const groups = planOwnerMonsterGroups();
  const { camps } = planAtlasOgreCamps({ groups });
  for (const g of groups) {
    const m = markers.find((k) => k.id === 'group:' + g.id);
    assert.ok(m, g.id);
    assert.deepEqual([m.x, m.z, m.levelRange[0], m.count], [g.center.x, g.center.z, g.level, g.members.length]);
  }
  for (const c of camps) {
    const m = markers.find((k) => k.id === 'ogres:' + c.id);
    assert.ok(m?.ogres, c.id);
    assert.deepEqual(m.levelRange, c.levels);
  }
  assert.equal(atlasMonsterPlan(), atlasMonsterPlan(), 'planned once');
  // the other maps chart their entrance and way out (the raids and sky lands their own points)
  for (const map of Object.values(MAPS).filter((m) => m.kind !== 'atlas')) assert.ok(fallenSkyMapMarkers(map).length >= 1, map.id);
  // the square the SVG shows holds the whole picture
  for (const map of Object.values(MAPS)) {
    const sq = fallenSkyMapSquare(map);
    const e = 1e-6;
    assert.ok(sq.minX <= map.bounds.minX + e && sq.maxX >= map.bounds.maxX - e && sq.minZ <= map.bounds.minZ + e && sq.maxZ >= map.bounds.maxZ - e, map.id);
    assert.ok(Math.abs((sq.maxX - sq.minX) - (sq.maxZ - sq.minZ)) < 1e-6);
  }
});

test('live map: GameWorld3D\'s living monsters and the player\'s height, cleaned; cleared on teardown', () => {
  const seen = [];
  const off = subscribeFallenSkyLiveMap((s) => seen.push(s));
  publishFallenSkyLiveMap({
    region: FS2_WATER, player: { x: 1, y: 2, z: 3 },
    enemies: [{ id: 'a', name: 'Wyrm', x: 4, y: 1, z: 5, level: 20, tier: 'miniBoss' }, { id: 'b', x: NaN, z: 1 }, { id: 'c', x: 1, z: 1, alive: false }],
    npcs: [{ id: 'n', x: 0, z: 0 }],
  });
  const s = getFallenSkyLiveMap();
  assert.equal(s.region, FS2_WATER);
  assert.deepEqual(s.player, { x: 1, y: 2, z: 3 });
  assert.deepEqual(s.enemies.map((e) => [e.id, e.name, e.level, e.tier]), [['a', 'Wyrm', 20, 'miniBoss']]);
  assert.equal(s.npcs[0].name, 'NPC');
  clearFallenSkyLiveMap();
  assert.equal(getFallenSkyLiveMap().enemies.length, 0);
  off();
  assert.ok(seen.length >= 3);
});

test('the HUD shows the Fallen Sky minimap and world map; the game publishes the live map; Wolfveil is unchanged', () => {
  const hud = read('src/components/game3d/hud/JadeSoulHUD.jsx');
  assert.match(hud, /region==='wolfveil'\?<WolfveilMinimap \/>:isFallenSkyMapRegion\(region\)\?<FallenSkyMinimap region=\{region\} \/>:/);
  const overlay = read('src/components/game3d/hud/AXEWorldMapOverlay.jsx');
  assert.match(overlay, /const fsMap=fsRegion\?fallenSkyMapFor\(region,\{x:position\.x,z:position\.z,y:fsPlayerY\}\):null;/);
  assert.match(overlay, /<image href=\{fsMap\.url\}/);
  assert.match(overlay, /region==='wolfveil'&&<WolfveilWorldMapLayers/);
  const minimap = read('src/components/game3d/hud/FallenSkyMinimap.jsx');
  assert.match(minimap, /<image href=\{map\.url\}/);
  const mapData = read('src/components/game3d/hud/worldMapData.js');
  assert.match(mapData, /if\(isFallenSkyMapRegion\(region\)\)return fallenSkyMapMarkers\(/);
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /if\(\(fallenSkyPlayWorld\|\|fs2DungeonRegion\) && performance\.now\(\)-lastFallenSkyMapSync>=250\)\{/);
  assert.match(world, /publishFallenSkyLiveMap\(\{\r?\n\s+region,player:at\?\{x:at\.x,y:at\.y,z:at\.z\}:null,/);
  assert.match(world, /clearFallenSkyLiveMap\(\);/);
});

// ------------------------------------------------------------------------------------------------ the ogres

test('ogre camps: five ogres each, every one its own level, a chief one tier up, more camps than before', () => {
  const groups = planOwnerMonsterGroups();
  const { camps, spawns } = planAtlasOgreCamps({ groups });
  assert.ok(camps.length >= 14, `${camps.length} camps`);
  for (const c of camps) {
    assert.equal(c.size, 5, c.id);
    const mine = spawns.filter((s) => s.campId === c.id);
    assert.equal(mine.length, 5);
    assert.equal(new Set(mine.map((s) => s.level)).size, 5, `${c.id}: five different levels`);
    assert.deepEqual(mine.map((s) => s.level - c.level), [...ATLAS_OGRE_CAMPS.levelSpread].map((d) => (c.level + d < 1 ? 1 - c.level : d)));
    assert.deepEqual(c.levels, [Math.min(...mine.map((s) => s.level)), Math.max(...mine.map((s) => s.level))]);
    const [chief, ...rest] = mine;
    assert.equal(chief.tier, 'elite');
    assert.match(chief.name, /^Crazed Ogre Chief · Ogre Camp \d+$/);
    assert.ok(chief.level > Math.max(...rest.map((s) => s.level)));
    for (const s of rest) { assert.equal(s.tier, 'normal'); assert.match(s.name, /^Crazed Ogre · Ogre Camp \d+$/); }
    assert.ok(chief.xpReward > rest[0].xpReward);
  }
  const horde = read('src/components/game3d/wolfveil/WolfveilZombieHordeRuntime.js');
  assert.match(horde, /id:spawn\.id,name:spawn\.name\|\|namePrefix\+' · '\+spawn\.campLabel,/);
  assert.match(horde, /derived:getAXEEnemyStats\(spawn\.level,spawn\.tier\|\|'normal'\),/);
});

// a skinned test body: a capped cylinder with a uv seam, weighted between two bones by height
function skinnedCylinder({ nonIndexed = false } = {}) {
  let g = new THREE.CylinderGeometry(0.4, 0.5, 2, 48, 60, false);
  if (nonIndexed) g = g.toNonIndexed();
  const p = g.attributes.position, n = p.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const t = Math.min(1, Math.max(0, (p.getY(i) + 1) / 2)); si[i * 4 + 1] = 1; sw[i * 4] = 1 - t; sw[i * 4 + 1] = t; }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.addGroup(0, Infinity, 0);
  return g;
}

test('the ogres\' mesh: fewer triangles, every vertex kept as the file has it (skin, uv), the shape and groups kept', () => {
  for (const nonIndexed of [false, true]) {
    const g = skinnedCylinder({ nonIndexed });
    const original = new Set();
    const keyOf = (geo, v) => ['position', 'uv', 'skinIndex', 'skinWeight']
      .map((a) => Array.from({ length: geo.attributes[a].itemSize }, (_, k) => geo.attributes[a].array[v * geo.attributes[a].itemSize + k].toFixed(4)).join(',')).join('|');
    for (let v = 0; v < g.attributes.position.count; v++) original.add(keyOf(g, v));
    const before = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
    const r = simplifySkinnedGeometry(g, { ratio: 0.4 });
    assert.ok(r.after <= Math.ceil(r.before * 0.4) && r.after > r.before * 0.2, JSON.stringify(r));
    const idx = g.index.array, count = g.attributes.position.count;
    assert.equal(idx.length, r.after * 3);
    for (let t = 0; t < idx.length; t += 3) {
      assert.ok(idx[t] < count && idx[t + 1] < count && idx[t + 2] < count);
      assert.ok(idx[t] !== idx[t + 1] && idx[t + 1] !== idx[t + 2] && idx[t] !== idx[t + 2], 'no collapsed triangle');
    }
    for (let v = 0; v < count; v++) assert.ok(original.has(keyOf(g, v)), 'every vertex is one of the file\'s');
    const after = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
    assert.ok(after.min.distanceTo(before.min) < 0.02 && after.max.distanceTo(before.max) < 0.02, 'the silhouette holds');
    assert.deepEqual(g.groups, [{ start: 0, count: idx.length, materialIndex: 0 }]);
  }
  // a model: shared geometry once, small meshes left alone
  const root = new THREE.Group();
  const body = skinnedCylinder();
  root.add(new THREE.Mesh(body), new THREE.Mesh(body), new THREE.Mesh(new THREE.PlaneGeometry(1, 1)));
  const sum = simplifyModelMeshes(root, OGRE_MESH_DETAIL);
  assert.equal(sum.meshes, 1);
  assert.ok(sum.after < sum.before);
  assert.deepEqual(OGRE_MESH_DETAIL, { ratio: 0.4, minTriangles: 2500 });
  assert.equal(simplifySkinnedGeometry(new THREE.PlaneGeometry(1, 1), { ratio: 0.5 }).skipped, 'nothing to gain');
});

test('the game draws the atlas ogres and simplifies their mesh (Wolfveil\'s horde as it was)', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  const horde = read('src/components/game3d/wolfveil/WolfveilZombieHordeRuntime.js');
  assert.match(world, /planned:planAtlasOgreCamps\(\)\.spawns,height:ATLAS_OGRE_CAMPS\.height,namePrefix:'Crazed Ogre',\r?\n.*\r?\n\s+simplify:root=>simplifyModelMeshes\(root,OGRE_MESH_DETAIL\),/);
  // drawn and fighting on the atlas, where '=' is off: the owner's-monster exemption of the enemy loop
  assert.match(world, /\s+ownerMonster:\{species:'crazedOgre'\},\r?\n/);
  assert.match(world, /if \(!enemy\.isBoss && !enemy\.ownerMonster\) enemy\.group\.visible = npcsVisible/);
  assert.match(world, /if \(\(!npcsVisible && !enemy\.ownerMonster\) \|\| !enemy\.group\.visible\) \{/);
  assert.match(horde, /\.\.\.\(ownerMonster\?\{ownerMonster:\{\.\.\.ownerMonster,groupId:spawn\.campId\}\}:\{\}\),/);
  assert.equal((world.match(/simplify:root=>/g) || []).length, 1);
  assert.equal((world.match(/ownerMonster:\{species:'crazedOgre'\}/g) || []).length, 1, 'Wolfveil\'s horde passes none');
  assert.match(horde, /if\(typeof simplify==='function'\)\{/);
  assert.match(horde, /minGroundY=-Infinity,isSuppressed=\(\)=>false,simplify=null,/);
});
