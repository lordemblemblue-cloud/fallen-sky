import test from 'node:test';
import assert from 'node:assert/strict';
import { M02_OWNER_LINES, hasM02OwnerVoice, m02OwnerBeatLines } from '../../../src/components/game3d/story/threads/m02OwnerVoice.mjs';
import { createDialoguePlayer } from '../../../src/components/game3d/story/threads/threadsDialogue.mjs';
import { THREADS_INTRO_BEATS } from '../../../src/components/game3d/story/threads/threadsIntroScript.mjs';

test('owner M02 pack activates only with all exact filenames', () => {
  const files = Object.fromEntries(M02_OWNER_LINES.map(line => [line.id, [line.file]]));
  assert.equal(hasM02OwnerVoice(files), true);
  assert.equal(hasM02OwnerVoice({}), false);
  delete files[M02_OWNER_LINES[0].id];
  assert.equal(hasM02OwnerVoice(files), false);
});
test('M02 variant preserves other beats and appends the canonical readiness lines', () => {
  for (const [id, beat] of Object.entries(THREADS_INTRO_BEATS)) {
    assert.deepEqual(m02OwnerBeatLines(id, beat.lines, false), beat.lines);
    if (!['m02_meet','m02_ready'].includes(id)) assert.deepEqual(m02OwnerBeatLines(id, beat.lines, true), beat.lines);
  }
  assert.deepEqual(m02OwnerBeatLines('m02_meet', THREADS_INTRO_BEATS.m02_meet.lines, true), M02_OWNER_LINES.slice(0,6).map(x=>x.id));
  assert.deepEqual(m02OwnerBeatLines('m02_ready', THREADS_INTRO_BEATS.m02_ready.lines, true).slice(2), THREADS_INTRO_BEATS.m02_ready.lines);
});
test('owner playback uses its durations and retains the existing choice menu', () => {
  const spoken = []; let ui = {}; let stopped = 0;
  const player = createDialoguePlayer({ ownerVoiceReady: () => true, playVoice: line => {
    spoken.push(line.id); return { duration: null, stop: () => { stopped++; } };
  }, setUi: patch => { ui = {...ui,...patch}; } });
  player.play('m02_meet');
  assert.equal(ui.line.id, M02_OWNER_LINES[0].id);
  player.update(M02_OWNER_LINES[0].duration + 0.1);
  assert.equal(spoken.length, 1);
  player.skip(); player.update(0.2);
  assert.equal(stopped, 1);
  for (let i=0; i<200 && !player.choosing; i++) player.update(0.25);
  assert.deepEqual(spoken,M02_OWNER_LINES.slice(0,6).map(x=>x.id));
  assert.deepEqual(ui.choices.map(c=>c.id), THREADS_INTRO_BEATS.m02_meet.choices.map(c=>c.id));
  assert.equal(player.choose('hurt'), true);
  assert.equal(ui.line.id, 'm02_are_you_hurt');
});
