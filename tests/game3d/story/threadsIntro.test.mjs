// The intro's quest flow M01 -> M02 -> M03 on the atlas positions, with a walking stand-in player.
/* global URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { THREADS_INTRO_LINES, THREADS_INTRO_BEATS, THREADS_LINE_BY_ID, THREADS_INTRO_TEXT } from '../../../src/components/game3d/story/threads/threadsIntroScript.mjs';
import { createThreadsStoryRuntime, THREADS_SITES, clearingLayout } from '../../../src/components/game3d/story/threads/threadsStoryRuntime.mjs';
import { getStoryUi, resetStoryUi } from '../../../src/components/game3d/story/threads/threadsStoryUi.mjs';
import { getDragonPowerDamagePct, resetDragonPowersForTests } from '../../../src/components/game3d/story/threads/dragonPowerStore.mjs';
import { storyVoiceFiles } from '../../../tools/fallen-sky-story/record-story-voices.mjs';
import { createCanvasStub } from './canvasStub.mjs';

const here = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const flat = (s) => s.replace(/\s+/g, ' ');

test('every spoken line is in the owner\'s M01-M03 scripts word for word', () => {
  const scripts = ['M01', 'M02', 'M03'].map((m) => flat(readFileSync(here(`../../../docs/game3d/threads-of-our-pain/${m}.md`), 'utf8'))
    .replace(/[’]/g, "'")).join(' ');
  for (const line of THREADS_INTRO_LINES) assert.ok(scripts.includes(line.text), `${line.id}: ${line.text}`);
  for (const [id, beat] of Object.entries(THREADS_INTRO_BEATS)) {
    for (const l of [...beat.lines, ...(beat.choices || []).flatMap((c) => c.lines)]) assert.ok(THREADS_LINE_BY_ID[l], `${id}: ${l}`);
  }
});

test('every line has its ElevenLabs recording (the Entity two)', () => {
  const folder = here('../../../public/audio/fallen-sky/story/');
  const { lines } = JSON.parse(readFileSync(folder + 'voices.json', 'utf8'));
  for (const line of THREADS_INTRO_LINES) {
    assert.deepEqual(lines[line.id], storyVoiceFiles(line), line.id);
    for (const f of lines[line.id]) assert.ok(existsSync(folder + f), f);
  }
  assert.equal(lines.m03_cannot_keep.length, 2);
});

function makeStory() {
  resetStoryUi();
  resetDragonPowersForTests();
  const scene = new THREE.Scene();
  const player = { x: 0, y: 0, z: -14, alive: true, maxHp: 400, level: 1, name: 'Kaelen' };
  const bosses = [];
  const hits = [];
  const story = createThreadsStoryRuntime({
    THREE, scene, world: null, sampleGroundY: () => 0, characterId: `test-${Math.random()}`,
    getPlayer: () => player,
    teleportPlayer: (x, z) => { player.x = x; player.z = z; },
    bossEntities: bosses, setBosses: () => {},
    enemyStatsFor: (level, tier) => ({ maxHP: tier === 'normal' ? 107 : 498, level }),
    applyPlayerDamage: (n) => hits.push(n), createCanvas: createCanvasStub,
  });
  const run = (seconds) => { for (let t = 0; t < seconds; t += 1 / 30) story.update(1 / 30); };
  const walkTo = (p, speed = 6) => {
    for (let i = 0; i < 4000; i++) {
      const d = Math.hypot(p.x - player.x, p.z - player.z);
      if (d < 0.3) break;
      const s = Math.min(d, speed / 30);
      player.x += ((p.x - player.x) / d) * s;
      player.z += ((p.z - player.z) / d) * s;
      story.update(1 / 30);
    }
  };
  const waitQuiet = () => { for (let i = 0; i < 3000 && story.dialogue.busy; i++) story.update(1 / 30); };
  return { story, player, bosses, run, walkTo, waitQuiet, hits };
}

test('M01: the road start, the merchant by walking up, a choice, the falling light, the clearing threshold', () => {
  const { story, player, run, walkTo, waitQuiet } = makeStory();
  run(0.1);
  assert.deepEqual([player.x, player.z], [THREADS_SITES.roadStart.x, THREADS_SITES.roadStart.z], 'the intro starts on the road');
  run(2);
  assert.equal(getStoryUi().line?.id, 'm01_still_light');
  walkTo({ x: THREADS_SITES.aldren.x, z: THREADS_SITES.aldren.z + 7 });
  run(0.1);
  assert.ok(story.dialogue.played.has('m01_merchant'));
  for (let i = 0; i < 900 && !story.dialogue.choosing; i++) story.update(1 / 30);
  assert.deepEqual(getStoryUi().choices.map((c) => c.id), ['ask_ridge', 'offer_help', 'ask_strange', 'walk_on']);
  assert.ok(story.dialogue.choose('offer_help'));
  assert.equal(getStoryUi().line?.id, 'm01_need_hand');
  waitQuiet();
  assert.equal(story.progress.flags.helpedMerchant, true);
  walkTo({ x: THREADS_SITES.aldren.x, z: THREADS_SITES.aldren.z - 20 });
  run(4);
  assert.ok(story.dialogue.played.has('m01_sky'), 'the light falls after the warning');
  assert.equal(getStoryUi().objective, 'Find where the light fell, when ready.');
  waitQuiet();
  walkTo({ x: THREADS_SITES.clearing.x, z: THREADS_SITES.clearing.z + 22 });
  assert.equal(story.progress.quest, 'M02');
  assert.equal(getStoryUi().objective, 'Find the source of the light.');
  assert.ok(story.dialogue.played.has('m01_glow'));
  story.dispose();
});

test('a character selected after the world mounts starts its own opening quest', () => {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map([[`fallenSky.threadsStory.v1`, JSON.stringify({ placeholder: { quest: 'done', flags: {}, journal: [] } })]]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
  });
  let selectedCharacterId = null;
  const scene = new THREE.Scene();
  const player = { x: 0, y: 0, z: -14, alive: true, maxHp: 400, level: 1, name: 'Kaelen' };
  const story = createThreadsStoryRuntime({
    THREE, scene, world: null, sampleGroundY: () => 0, characterId: 'placeholder',
    getCharacterId: () => selectedCharacterId, getPlayer: () => player,
    teleportPlayer: (x, z) => { player.x = x; player.z = z; },
    bossEntities: [], setBosses: () => {}, enemyStatsFor: () => ({ maxHP: 100, level: 1 }),
    applyPlayerDamage: () => {}, createCanvas: createCanvasStub,
  });

  try {
    story.update(1 / 30); // the mounted world ticks before a character is selected
    selectedCharacterId = 'fresh-character';
    story.update(1 / 30);
    for (let i = 0; i < 60; i++) story.update(1 / 30);
    assert.equal(story.progress.quest, 'M01');
    assert.equal(getStoryUi().line?.id, 'm01_still_light');
    const saved = JSON.parse(data.get('fallenSky.threadsStory.v1'));
    assert.equal(saved['fresh-character']?.quest, 'M01');
    assert.equal(saved.placeholder.quest, 'done');
  } finally {
    story.dispose();
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  }
});

test('M02 then M03: meeting, the twig, the wolf, readiness, the fight, its end and the dragon power', () => {
  const { story, player, bosses, run, walkTo, waitQuiet } = makeStory();
  story.jumpTo('M02');
  const lay = clearingLayout();
  player.x = lay.lookout.x; player.z = lay.lookout.z + 10;
  walkTo({ x: lay.goddess.x + 3, z: lay.goddess.z + 6 });
  assert.ok(story.dialogue.played.has('m02_meet'));
  waitQuiet();
  walkTo(lay.twig);
  assert.ok(story.dialogue.played.has('m02_twig'));
  waitQuiet();
  walkTo({ x: lay.wolf.x - 4, z: lay.wolf.z + 3 });
  assert.ok(story.dialogue.played.has('m02_wolf'));
  for (let i = 0; i < 600 && !getStoryUi().caption; i++) story.update(1 / 30);
  assert.equal(getStoryUi().caption, "The wolf's shadow moved first.");
  for (let i = 0; i < 900 && !story.dialogue.choosing; i++) story.update(1 / 30);
  story.dialogue.choose('shadow');
  waitQuiet();
  assert.ok(story.dialogue.played.has('m02_ready'));
  walkTo(lay.safe);
  run(0.2);
  assert.equal(story.progress.quest, 'M03');
  run(0.2);
  assert.ok(story.dialogue.played.has('m03_rise'));
  assert.equal(bosses.length, 0, 'no fight while they talk');
  waitQuiet();
  run(0.2);
  assert.equal(bosses.length, 1);
  assert.equal(getStoryUi().objective, 'Keep the creature away from the woman.');
  const boss = bosses[0];
  assert.equal(boss.metadata.palette, 'black');
  run(9);
  assert.ok(story.dialogue.played.has('m03_speaks'));
  boss.hp = boss.maxHp * 0.5;
  run(0.2);
  assert.ok(story.dialogue.played.has('m03_phase_b'));
  waitQuiet();
  boss.hp = 0;
  run(0.2);
  boss.defeated = true; // the game's boss death (tested in storyDragon.test.mjs)
  run(0.2);
  assert.equal(getDragonPowerDamagePct(story.progress && undefined), 5, '+5 % damage');
  assert.ok(story.dialogue.played.has('m03_after'));
  waitQuiet();
  run(0.5);
  assert.equal(story.progress.quest, 'done');
  assert.ok(story.progress.journal.includes(THREADS_INTRO_TEXT.m03Journal));
  story.dispose();
  resetDragonPowersForTests();
});
