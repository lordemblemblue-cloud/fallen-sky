// Owner 2026-12-05: "some old animations that can possibly play when you first load the game up ... They need to be
// removed from the character" (the code-made placeholder moves and the old uploaded moves, shown until the new packs
// finished loading). The hero is shown, and the loading screen lifts, only once its final clip set is bound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

const world = readFileSync(new URL('../src/components/game3d/GameWorld3D.jsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const gameView = readFileSync(new URL('../src/pages/GameView.jsx', import.meta.url), 'utf8');
const between = (from, to) => {
  const a = world.indexOf(from), b = world.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, `${from} ... ${to}`);
  return world.slice(a, b);
};

test('the world is announced only with the final clip set bound, never on the placeholder idle', () => {
  const setup = between('      let avatarReadyReported = false', '    // The body the actor shows (shownAvatarUrl)');
  assert.match(setup, /const announce = \(\) => \{\n\s+if \(avatarReadyReported \|\| !avatarPrepared \|\| !avatarClipsFinal\) return;/);
  assert.doesNotMatch(setup, /if \(playerAnim\.has\('idle'\)\) markAvatarReady\(\);/, 'no early ready on the placeholders');
  assert.match(setup, /if \(playerAnim\.has\('idle'\)\) prepareAvatarScene\(\);/, 'the shaders still compile from the start');
  assert.doesNotMatch(setup, /onMontageReady/, 'no interim montage set: the final set includes it');
  assert.match(setup, /playerAnim\.bindClips\(clipsByKey\);\n\s+clearTimeout\(finalClipsTimer\);\n\s+avatarClipsFinal = true;/);
  assert.match(setup, /Missing optional animation clips must not strand a rendered actor\.[\s\S]{0,200}avatarClipsFinal = true;\n\s+markAvatarReady\(\);/);
});

test('a slow pack never strands the player: the wait ends below GameView\'s 30 s entry watchdog', () => {
  const ms = Number(/const AVATAR_FINAL_CLIPS_TIMEOUT_MS = (\d+);/.exec(world)?.[1]);
  assert.ok(ms >= 10000 && ms < 30000, `${ms} ms`);
  assert.match(gameView, /timer=window\.setTimeout\(check,30000\);/);
  assert.match(world, /setTimeout\(\(\) => \{\n\s+if \(avatarLoadDisposed \|\| modelRef\.current !== fbx \|\| avatarClipsFinal\) return;[\s\S]{0,220}avatarClipsFinal = true;\n\s+markAvatarReady\(\);\n\s+\}, AVATAR_FINAL_CLIPS_TIMEOUT_MS\);/);
});

test('character select shows the hero only once its final clips are bound', () => {
  assert.match(world, /let avatarClipsFinal = false;/);
  assert.match(world, /model\.visible=entryPreviewModeRef\.current==='select'&&!avatarSwapPending&&avatarClipsFinal;/);
  // every new body (the first and each swap) starts hidden again
  assert.match(between('const setupPlayerAvatar = (fbx, swap = null) => {', '    let shownAvatarUrl = '), /avatarClipsFinal = false;/);
});
