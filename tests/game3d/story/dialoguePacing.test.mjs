// Conversational spacing between lines (owner, 2026-12-05: "space everything out"; issue #737).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGUE_GAP, gapAfter, createDialoguePlayer, readingSeconds } from '../../../src/components/game3d/story/threads/threadsDialogue.mjs';
import { THREADS_LINE_BY_ID } from '../../../src/components/game3d/story/threads/threadsIntroScript.mjs';

const L = THREADS_LINE_BY_ID;

test('a turn change leaves a longer beat than the same speaker going on', () => {
  assert.equal(gapAfter(L.m01_animals_ridge, L.m01_seen_anything), DIALOGUE_GAP.newSpeaker);
  assert.equal(gapAfter(L.m01_hold_strap, L.m01_thanks_home), 1.8, 'the strap is held before the thanks');
  assert.equal(gapAfter(L.m03_cannot_keep, L.m03_who_talking, { combat: true }), DIALOGUE_GAP.combat);
  assert.equal(gapAfter(L.m01_not_a_thing, null, { choicesNext: true }), DIALOGUE_GAP.beforeChoices);
  assert.ok(DIALOGUE_GAP.newSpeaker > DIALOGUE_GAP.sameSpeaker);
});

test('the player waits the spoken time plus the gap, and a click still skips both', () => {
  const ui = {};
  const player = createDialoguePlayer({ setUi: (patch) => Object.assign(ui, patch) });
  player.play('m01_merchant');
  assert.equal(ui.line.id, 'm01_animals_ridge');
  const first = readingSeconds(L.m01_animals_ridge.text);
  player.update(first + 0.1);
  assert.equal(ui.line.id, 'm01_animals_ridge', 'still in the pause after his line');
  player.update(DIALOGUE_GAP.newSpeaker);
  assert.equal(ui.line.id, 'm01_seen_anything');
  player.skip();
  player.update(0.01);
  assert.equal(ui.line.id, 'm01_not_a_thing');
});
