// Low-poly character mode (docs/GAME3D_LOW_POLY_CHARACTER_20261204.md): the Graphics quality preset picks Eve's
// body file; in Low the Knight Armor costume replaces Eve or Adam with the Knight body built on their own
// rig (removable in Vanity); a quality or costume change swaps the body without rebuilding the world; and armor
// masks baked on the full body still apply to the low one. Also pins the assets' budgets and rig contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { glbStatsFile, readGlb } from '../scripts/game3d-glb-stats.mjs';
import {
  game3dModelDetail, readGame3DModelDetail, readGame3DGraphicsQuality, game3dLowGraphicsNoticeDue,
  readLowGraphicsNoticeMuted, muteLowGraphicsNotice,
} from '../src/components/game3d/performance/Game3DModelDetail.mjs';
import { activateCloneUltraWorldGraphics } from '../src/components/game3d/game3dPauseMenuModel.mjs';
import { nextWorldBuild } from '../src/components/game3d/player/game3dWorldBuildKey.mjs';
import { applyBodyMasks, lowPolySource, throughSource } from '../src/components/onboarding/armorBodyMask.js';
import {
  FUSED_FEMALE_HIGH_MODEL_URL as FUSED_FEMALE_CHARACTER_MODEL_URL, FUSED_MALE_HIGH_MODEL_URL as FUSED_MALE_CHARACTER_MODEL_URL,
  FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS, characterModelUrlForDetail, isCharacterDetailVariant,
  knightCostumeModelUrl, rigFamilyUrls,
} from '../src/lib/characterModelDetail.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicFile = (url) => path.join(root, 'public', url.replace(/^\//, ''));
const glb = (url) => readGlb(fs.readFileSync(publicFile(url)));

function fakeHost(initial = {}) {
  const data = new Map(Object.entries(initial));
  const events = [];
  return {
    events,
    localStorage: { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    dispatchEvent: (e) => events.push(e),
  };
}

test('Low and unknown settings use low-poly, Medium through Ultra enable the original body', () => {
  assert.equal(game3dModelDetail('low'), 'low');
  assert.equal(game3dModelDetail('medium'), 'high');
  assert.equal(game3dModelDetail('high'), 'high');
  assert.equal(game3dModelDetail('ultra'), 'high');
  for (const unset of [undefined, null, '', 'custom', 'invalid']) {
    assert.equal(game3dModelDetail(unset), 'low');
    assert.equal(readGame3DModelDetail(fakeHost({game_graphics_settings: JSON.stringify({quality:unset})})), 'low');
  }
  // the game's default preset is Low, so a player with no saved settings starts in low-poly mode
  assert.equal(readGame3DModelDetail(fakeHost()), 'low');
  assert.equal(readGame3DModelDetail(fakeHost({ game_graphics_settings: '{"quality":"high"}' })), 'high');
  assert.equal(readGame3DModelDetail(fakeHost({ game_graphics_settings: 'not json' })), 'low');
});

test('a new player starts in Low graphics and is told so on entering the world', () => {
  const host = fakeHost();
  activateCloneUltraWorldGraphics(host.localStorage);
  assert.equal(JSON.parse(host.localStorage.getItem('game_graphics_settings')).quality, 'low', 'Low is saved on first launch');
  assert.equal(readGame3DGraphicsQuality(host), 'low');
  // a player's own choice is kept
  const chosen = fakeHost({ game_graphics_settings: '{"quality":"high","artStyle":"original"}' });
  activateCloneUltraWorldGraphics(chosen.localStorage);
  assert.equal(readGame3DGraphicsQuality(chosen), 'high');
  assert.ok(game3dLowGraphicsNoticeDue('low') && !game3dLowGraphicsNoticeDue('medium'));
  assert.ok(!game3dLowGraphicsNoticeDue('high') && !game3dLowGraphicsNoticeDue('low', true));
  assert.equal(readLowGraphicsNoticeMuted(host), false);
  muteLowGraphicsNotice(host);
  assert.equal(readLowGraphicsNoticeMuted(host), true);
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  assert.match(read('src/components/game3d/GameWorld3D.jsx'), /\{!entryMode && !loading && <Game3DLowGraphicsNotice\/>\}/);
  assert.match(read('src/components/game3d/performance/AdaptiveGraphics.mjs'), /return saved\?\.quality \|\| 'low'/);
});

test('only Eve has a low-poly body; the detail pair swaps both ways', () => {
  const overrides = fs.readFileSync(path.join(root, 'src/lib/characterModelOverrides.js'), 'utf8');
  assert.ok(overrides.includes(`FUSED_FEMALE_CHARACTER_MODEL_URL = '${FUSED_FEMALE_CHARACTER_MODEL_URL}'`), 'same Eve file');
  const loader = fs.readFileSync(path.join(root, 'src/components/onboarding/avatarAssetRuntime.js'), 'utf8');
  assert.ok(loader.includes('rigFamilyUrls(localBody.gender)'), 'the avatar loader allows every file of the body\'s rig');
  assert.deepEqual(rigFamilyUrls('female'), [FUSED_FEMALE_CHARACTER_MODEL_URL, FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS.female]);
  assert.deepEqual(rigFamilyUrls('male'), [FUSED_MALE_CHARACTER_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS.male]);
  assert.equal(knightCostumeModelUrl(FUSED_FEMALE_LOW_CHARACTER_MODEL_URL), KNIGHT_COSTUME_MODEL_URLS.female);
  assert.equal(knightCostumeModelUrl(FUSED_MALE_CHARACTER_MODEL_URL), KNIGHT_COSTUME_MODEL_URLS.male);
  assert.equal(knightCostumeModelUrl('/models/characters/Artemis_Character_v5.glb'), null);
  assert.ok(isCharacterDetailVariant(FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS.female));
  assert.ok(isCharacterDetailVariant(FUSED_MALE_CHARACTER_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS.male));
  assert.ok(!isCharacterDetailVariant(KNIGHT_COSTUME_MODEL_URLS.female, KNIGHT_COSTUME_MODEL_URLS.male));
  assert.equal(characterModelUrlForDetail(FUSED_FEMALE_CHARACTER_MODEL_URL, 'low'), FUSED_FEMALE_LOW_CHARACTER_MODEL_URL);
  assert.equal(characterModelUrlForDetail(FUSED_FEMALE_CHARACTER_MODEL_URL, 'high'), FUSED_FEMALE_CHARACTER_MODEL_URL);
  assert.equal(characterModelUrlForDetail(FUSED_MALE_CHARACTER_MODEL_URL, 'low'), FUSED_MALE_CHARACTER_MODEL_URL);
  assert.ok(isCharacterDetailVariant(FUSED_FEMALE_CHARACTER_MODEL_URL, FUSED_FEMALE_LOW_CHARACTER_MODEL_URL));
  assert.ok(isCharacterDetailVariant(FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, FUSED_FEMALE_CHARACTER_MODEL_URL));
  assert.ok(!isCharacterDetailVariant(FUSED_FEMALE_CHARACTER_MODEL_URL, FUSED_MALE_CHARACTER_MODEL_URL));
});

test('a quality change swaps the body in the running world instead of rebuilding it', () => {
  const start = { key: 3, url: FUSED_FEMALE_CHARACTER_MODEL_URL };
  const swapped = nextWorldBuild(start, FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, { canSwap: true, detailSwap: true });
  assert.equal(swapped.key, 3);
  assert.equal(swapped.url, FUSED_FEMALE_LOW_CHARACTER_MODEL_URL);
  // a different body during play still rebuilds, and so does a detail change before the world can swap
  assert.equal(nextWorldBuild(start, FUSED_MALE_CHARACTER_MODEL_URL, { canSwap: true }).key, 4);
  assert.equal(nextWorldBuild(start, FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, { canSwap: false, detailSwap: true }).key, 4);
});

test('the low-poly Eve keeps the full body contract and stays within budget', () => {
  const low = glb(FUSED_FEMALE_LOW_CHARACTER_MODEL_URL).json;
  const high = glb(FUSED_FEMALE_CHARACTER_MODEL_URL).json;
  const stats = glbStatsFile(publicFile(FUSED_FEMALE_LOW_CHARACTER_MODEL_URL));
  const highStats = glbStatsFile(publicFile(FUSED_FEMALE_CHARACTER_MODEL_URL));
  assert.ok(stats.triangles <= 4500, `${stats.triangles} triangles`);
  assert.ok(stats.triangles * 5 < highStats.triangles, 'at least 5x fewer triangles than the full body');
  assert.ok(stats.bytes <= 2.0 * 1048576, `${(stats.bytes / 1048576).toFixed(2)} MB`);
  for (const t of stats.textures) assert.ok(Math.max(t.width, t.height) <= 1024, `texture ${t.width}x${t.height}`);
  assert.equal(low.extras.rigId, high.extras.rigId);
  const joints = (j) => j.skins[0].joints.map((i) => j.nodes[i].name);
  assert.deepEqual(joints(low), joints(high), 'same skeleton, same joint order');
  assert.deepEqual(low.animations.map((a) => a.name), high.animations.map((a) => a.name), 'same clips');
  assert.deepEqual(low.materials.map((m) => m.name), high.materials.map((m) => m.name), 'same materials');
  assert.deepEqual(low.nodes.filter((n) => 'mesh' in n).map((n) => n.name), high.nodes.filter((n) => 'mesh' in n).map((n) => n.name));
  assert.deepEqual(low.meshes[0].extras.targetNames, high.meshes[0].extras.targetNames, 'creator and expression shape keys');
  // every low primitive maps back to the full primitive the armor masks were baked on
  low.meshes.forEach((mesh, m) => mesh.primitives.forEach((p, i) => {
    const hp = high.meshes[m].primitives[i];
    assert.equal(p.extras.low_poly_source.count, high.accessors[hp.attributes.POSITION].count, `${mesh.name}[${i}]`);
  }));
});

test('masks baked on the full body hide the matching low-poly vertices', () => {
  // full body: 6 vertices; low body: 3 vertices mapped to full vertices 1, 4, 5
  const map = new Uint16Array([1, 4, 5]);
  const b64 = Buffer.from(map.buffer).toString('base64');
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
  geometry.setIndex([0, 1, 2]);
  geometry.userData.low_poly_source = { count: 6, map: b64 };
  assert.deepEqual([...lowPolySource(geometry).map], [1, 4, 5]);
  assert.deepEqual([...throughSource(Uint8Array.from([0, 1, 0, 0, 1, 1]), map)], [1, 1, 1]);
  assert.equal(throughSource(Uint8Array.from([1, 0, 1, 1, 0, 0]), map), null);
  const bits = Buffer.from([0b00110010]).toString('base64'); // full vertices 1, 4, 5 hidden
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  const root = new THREE.Group(); root.add(mesh);
  applyBodyMasks(root, [{ primitives: [{ count: 6, hidden: 3, bits }] }]);
  assert.equal(mesh.geometry.index.count, 0, 'the fully covered low triangle is dropped');
  applyBodyMasks(root, []);
  assert.equal(mesh.geometry.index.count, 3, 'taking the piece off restores it');
});

test('the Knight costume bodies keep Eve\'s and Adam\'s rigs, clips and weapon bones', () => {
  for (const [gender, body] of [['female', FUSED_FEMALE_CHARACTER_MODEL_URL], ['male', FUSED_MALE_CHARACTER_MODEL_URL]]) {
    const url = KNIGHT_COSTUME_MODEL_URLS[gender];
    assert.ok(fs.existsSync(publicFile(url)), url);
    const { json: knight, bin: kbin } = glb(url);
    const { json: own, bin: obin } = glb(body);
    assert.equal(knight.extras.rigId, own.extras.rigId, gender + ' rig id');
    const joints = (j) => j.skins[0].joints.map((i) => j.nodes[i].name);
    assert.deepEqual(joints(knight), joints(own), gender + ': same joints in the same order');
    assert.ok(joints(knight).includes('mixamorig:RightHand') && joints(knight).includes('mixamorig:LeftHand'), 'weapon sockets');
    const ibm = (j, b) => { const a = j.accessors[j.skins[0].inverseBindMatrices]; const v = j.bufferViews[a.bufferView];
      return Buffer.from(b.buffer, b.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), a.count * 64).toString('hex'); };
    assert.equal(ibm(knight, kbin), ibm(own, obin), gender + ': same inverse bind matrices');
    assert.deepEqual(knight.animations.map((a) => a.name), own.animations.map((a) => a.name), gender + ': same clips');
    assert.deepEqual(knight.nodes.map((n) => n.name), own.nodes.map((n) => n.name), gender + ': same node tree');
    const stats = glbStatsFile(publicFile(url));
    assert.ok(stats.triangles <= 6000, `${gender} knight ${stats.triangles} triangles`);
    assert.ok(stats.bytes <= 2.0 * 1048576, `${gender} knight ${(stats.bytes / 1048576).toFixed(2)} MB`);
  }
});

test('the Knight Armor is a removable Wardrobe costume, put on once in low-poly mode', () => {
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  const system = read('src/components/game3d/axe/progression/AXECostumeSystem.js');
  const store = read('src/components/game3d/axe/progression/AXECostumeStore.js');
  const avatar = read('src/components/game3d/useGameAvatar.js');
  assert.match(system, /axe_costume_knight: Object\.freeze\(\{[\s\S]*?cosmeticOnly: true[\s\S]*?bodyCostume: 'knight'/);
  const image = system.match(/appearanceImage: '([^']+)'/)[1];
  assert.ok(fs.existsSync(publicFile(image)), 'the Knight has its picture: ' + image);
  assert.match(store, /if \(state\.knightAutoEquipped\) return/, 'auto-equip runs once per character');
  assert.match(avatar, /enteredWorld&&detail==='low'/, 'only when entering the world in low-poly mode');
  assert.match(read('src/components/game3d/GameWorld3D.jsx'), /useLowPolyKnightAutoEquip\(!entryMode\)/);
  assert.match(avatar, /costumeBody:Boolean\(knightUrl\)/, 'no hair or armor layers over the costume body');
  // removal goes through the existing Vanity panel's costume Equip/Unequip
  assert.match(read('src/components/game3d/axe/services/AXEAppearanceDetails.jsx'), /unequipAXECostume\(\)/);
});
