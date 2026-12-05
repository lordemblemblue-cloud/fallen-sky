import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { game3dModelDetail } from '../src/components/game3d/performance/Game3DModelDetail.mjs';
import { characterModelUrlForDetail, FUSED_FEMALE_HIGH_MODEL_URL, FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, isCharacterDetailVariant, KNIGHT_COSTUME_MODEL_URLS } from '../src/lib/characterModelDetail.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
test('character selection uses full detail and excludes the low graphics costume', () => {
  const avatar = read('src/components/game3d/useGameAvatar.js');
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /useGameAvatar\(\{entryMode\}\)/);
  assert.match(avatar, /game3dCharacterModel\(localCharacter\|\|appearance,entryMode\?'high':detail\)/);
  assert.match(avatar, /!entryMode&&detail==='low'&&costume===/);
  assert.match(world, /useLowPolyKnightAutoEquip\(!entryMode\)/);
  const entry = read('src/pages/GameView.jsx');
  assert.match(entry, /entryMode=\{phase==='login'\}/);
  assert.match(entry, /const expected=game3dCharacterModel\(character\)/);
});
test('default Low swaps Eve or her Knight costume in place; Medium and higher restore the original', () => {
  assert.equal(characterModelUrlForDetail(FUSED_FEMALE_HIGH_MODEL_URL, game3dModelDetail(undefined)), FUSED_FEMALE_LOW_CHARACTER_MODEL_URL);
  for (const preset of ['medium', 'high', 'ultra']) {
    assert.equal(characterModelUrlForDetail(FUSED_FEMALE_HIGH_MODEL_URL, game3dModelDetail(preset)), FUSED_FEMALE_HIGH_MODEL_URL);
  }
  assert.ok(isCharacterDetailVariant(FUSED_FEMALE_HIGH_MODEL_URL, FUSED_FEMALE_LOW_CHARACTER_MODEL_URL));
  assert.ok(isCharacterDetailVariant(FUSED_FEMALE_HIGH_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS.female));
});
test('a stale model cannot announce readiness for a different requested URL', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /const loadedModelUrl = shownAvatarUrl;/);
  assert.match(world, /modelRef\.current !== fbx \|\| loadedModelUrl !== appearanceRef\.current\.model_url\) return;/);
  assert.match(world, /detail: \{ modelUrl: loadedModelUrl,/);
});
test('world-only notice explains how to restore the full detail model', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  const notice = read('src/components/game3d/performance/Game3DLowGraphicsNotice.jsx');
  assert.match(world, /\{!entryMode && !loading && <Game3DLowGraphicsNotice\/>\}/);
  assert.match(notice, /original character and customization are unchanged/);
  assert.match(notice, /Medium or higher/);
});
