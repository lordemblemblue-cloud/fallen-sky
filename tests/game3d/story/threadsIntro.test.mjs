// The intro's quest flow M01 -> M02 -> M03 on the atlas positions, with a walking stand-in player.
/* global URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { THREADS_INTRO_LINES, THREADS_INTRO_BEATS, THREADS_LINE_BY_ID, THREADS_INTRO_TEXT, THREADS_BOSS_STAGES, THREADS_FIGHT_TEXT } from '../../../src/components/game3d/story/threads/threadsIntroScript.mjs';
import { createThreadsStoryRuntime, THREADS_SITES, clearingLayout, STORY_DRAGONS, MERCHANT_EARSHOT } from '../../../src/components/game3d/story/threads/threadsStoryRuntime.mjs';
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

// ---- owner, 2026-12-04: the dialogue appears when it is supposed to; boss fights in three spoken stages ----

/** Runs the story and writes down what was on screen: every line (with its speaker) and every notice. */
function watch(story, seconds, until = () => false) {
  const lines = [];
  const notices = [];
  for (let t = 0; t < seconds; t += 1 / 30) {
    story.update(1 / 30);
    const ui = getStoryUi();
    if (ui.line && lines[lines.length - 1]?.id !== ui.line.id) lines.push({ id: ui.line.id, speaker: ui.line.speaker, combat: !!ui.line.combat });
    if (ui.notice && notices[notices.length - 1] !== ui.notice) notices.push(ui.notice);
    if (until(ui)) break;
  }
  return { lines, notices, ids: lines.map((l) => l.id) };
}

test('M01: he passes the cart without stopping, so the merchant calls after him and the warning counts', () => {
  const { story, player, run, walkTo } = makeStory();
  run(2.5);
  for (let i = 0; i < 300 && story.dialogue.busy; i++) story.update(1 / 30); // "Still a little light left."
  // down the road's west verge: 15 m from the cart at the nearest, never close enough to stop
  walkTo({ x: THREADS_SITES.aldren.x - 15, z: THREADS_SITES.aldren.z });
  assert.equal(story.progress.flags.merchant, undefined, 'walking past is not the conversation');
  assert.equal(getStoryUi().objective, 'Follow the road home.');
  const seen = [];
  for (let i = 0; i < 4000; i++) { // on south, away from him
    player.z -= 6 / 30;
    story.update(1 / 30);
    const line = getStoryUi().line;
    if (line && seen[seen.length - 1] !== line.id) seen.push(line.id);
    if (story.progress.flags.skyLines) break;
  }
  assert.equal(seen[0], 'm01_keep_road_lad', 'the merchant calls after him');
  assert.equal(story.progress.flags.merchantCalled, true);
  assert.ok(!story.dialogue.played.has('m01_merchant'), 'the roadside conversation did not play');
  assert.ok(!story.progress.journal.includes(THREADS_INTRO_TEXT.m01Note), 'he was not told about the animals');
  // the light falls beyond the merchant, within his earshot: the exchange is the script's, both voices
  for (let i = 0; i < 400 && !story.dialogue.choosing; i++) story.update(1 / 30);
  assert.ok(story.dialogue.played.has('m01_sky'));
  assert.ok(Math.hypot(player.x - THREADS_SITES.aldren.x, player.z - THREADS_SITES.aldren.z) <= MERCHANT_EARSHOT);
  assert.deepEqual(getStoryUi().choices.map((c) => c.id), ['fear']);
  // he walks on out of earshot with the merchant's last answer still open: it closes instead of hanging there
  for (let i = 0; i < 4000 && Math.hypot(player.x - THREADS_SITES.aldren.x, player.z - THREADS_SITES.aldren.z) <= MERCHANT_EARSHOT + 1; i++) { player.z -= 6 / 30; story.update(1 / 30); }
  story.update(1 / 30);
  assert.deepEqual(getStoryUi().choices, []);
  story.dispose();
});

test('M01: straight to the clearing, far from the merchant: nobody answers a line he cannot hear', () => {
  const { story, player, walkTo, waitQuiet } = makeStory();
  for (let i = 0; i < 90; i++) story.update(1 / 30);
  waitQuiet();
  // west off the road at once, then down to the clearing: never within 30 m of the cart
  walkTo({ x: THREADS_SITES.roadStart.x - 60, z: THREADS_SITES.roadStart.z - 10 });
  const said = [];
  const target = { x: THREADS_SITES.clearing.x, z: THREADS_SITES.clearing.z + 30 };
  for (let i = 0; i < 6000; i++) {
    const d = Math.hypot(target.x - player.x, target.z - player.z);
    if (d < 0.3) break;
    player.x += ((target.x - player.x) / d) * Math.min(d, 0.2);
    player.z += ((target.z - player.z) / d) * Math.min(d, 0.2);
    story.update(1 / 30);
    const line = getStoryUi().line;
    if (line && said[said.length - 1]?.id !== line.id) said.push({ id: line.id, speaker: line.speaker });
  }
  assert.equal(story.progress.flags.merchant, undefined);
  assert.equal(story.progress.flags.skyAlone, true);
  assert.ok(story.dialogue.played.has('m01_sky_alone'));
  assert.ok(!story.dialogue.played.has('m01_sky'), 'the exchange with the merchant did not play');
  assert.ok(!story.dialogue.played.has('m01_merchant_call'));
  assert.deepEqual(said.map((l) => l.speaker), ['Hero', 'Hero'], 'only the hero speaks');
  assert.deepEqual(said.map((l) => l.id), ['m01_something_fell', 'm01_not_lightning']);
  assert.ok(story.progress.journal.includes(THREADS_INTRO_TEXT.m01Journal), 'the journal still says where to go');
  assert.equal(getStoryUi().objective, 'Find where the light fell, when ready.');
  walkTo({ x: THREADS_SITES.clearing.x, z: THREADS_SITES.clearing.z + 22 });
  assert.equal(story.progress.quest, 'M02', 'the chapter completes the same way');
  // back at the cart later, the merchant has his line about it
  story.dispose();
});

/** To the start of M03's fight: the dragon is up and the first stage has begun. */
function startFight() {
  const made = makeStory();
  const { story, player, bosses, run, waitQuiet } = made;
  story.jumpTo('M03');
  Object.assign(player, clearingLayout().safe); // where M02 leaves him: behind her
  const first = watch(story, 60, () => bosses.length === 1);
  waitQuiet();
  run(0.1);
  assert.equal(bosses.length, 1);
  return { ...made, boss: bosses[0], first };
}

test('M03: three stages, each opening with its card and each one spoken', () => {
  const { story, boss, first } = startFight();
  const cards = THREADS_BOSS_STAGES.m03_fractured_beast;
  // the stages carry the script's own words: its three scene headings, and its names for the fight's phases
  const m03 = readFileSync(here('../../../docs/game3d/threads-of-our-pain/M03.md'), 'utf8');
  cards.forEach((card, i) => {
    assert.ok(m03.includes(`## Scene ${i + 1} — ${card.name}`), `stage ${card.stage}: "${card.name}" is M03's scene ${i + 1} heading`);
    assert.ok(m03.includes(`Phase ${'ABC'[i]}, ${card.phase}:`), `stage ${card.stage} plays "Phase ${'ABC'[i]}, ${card.phase}"`);
  });
  // before the fight they talk: a conversation, not fight captions
  assert.deepEqual(first.lines.map((l) => l.combat), [false, false, false, false]);
  assert.equal(first.lines[0].id, 'm03_if_i_release');

  // stage 1: the card at once, the creature's line a few seconds in
  const one = watch(story, 20, () => story.dialogue.played.has('m03_speaks') && !story.dialogue.busy);
  assert.deepEqual(one.notices.slice(0, 2), ['Stage 1 of 3 · What stands up', 'Dodge its claws and tail. Strike when it pulls back.']);
  assert.deepEqual(one.ids, ['m03_cannot_keep', 'm03_who_talking', 'm03_watch_hands']);
  assert.deepEqual(one.lines.map((l) => l.speaker), ['Entity', 'Hero', 'Goddess']);
  assert.ok(one.lines.every((l) => l.combat), 'spoken in the fight: captions, the HUD stays');
  assert.equal(story.dialogue.conversing, false);

  // stage 2 (below 70 %): its card, and the woman's line for it
  boss.hp = boss.maxHp * 0.6;
  const two = watch(story, 6, () => story.dialogue.played.has('m03_phase_b') && !story.dialogue.busy);
  assert.equal(two.notices[0], 'Stage 2 of 3 · Keep it away from her');
  assert.ok(watch(story, 4).notices.includes('It turns on the light. Hit it while it charges.'), 'the hint follows the card');
  assert.deepEqual(two.lines, [{ id: 'm03_turn_first', speaker: 'Goddess', combat: true }]);

  // stage 3 (below 35 %): its card, then the creature speaks again: its own line, nothing new
  boss.hp = boss.maxHp * 0.3;
  const three = watch(story, 12, (ui) => ui.line?.id === 'm03_cannot_keep');
  assert.equal(three.notices[0], 'Stage 3 of 3 · The last sound');
  assert.deepEqual(three.lines, [{ id: 'm03_cannot_keep', speaker: 'Entity', combat: true }]);
  assert.deepEqual(THREADS_INTRO_BEATS.m03_final.lines, ['m03_cannot_keep'], 'the recorded line, no new words');
  const after = watch(story, 6);
  assert.ok(after.notices.includes('It charges and rests less. Step aside, then finish it.'), 'the hint follows the card');
  assert.deepEqual(after.ids.filter((id) => id !== 'm03_cannot_keep'), [], 'the hero does not ask his question twice');
  assert.equal(boss.stage, 3);
  assert.equal(boss.stageCount, 3);
  story.dispose();
});

test('M03 stage 2: the blast at the light is announced, and the notice says what became of it', () => {
  const { story, boss } = startFight();
  boss.hp = boss.maxHp * 0.6;
  const fight = story.getDragon();
  // nobody hits it: the warning, then the barrier takes the blast
  const lost = watch(story, 60, (ui) => ui.notice === THREADS_FIGHT_TEXT.barrierHit(2));
  assert.ok(lost.notices.includes(THREADS_FIGHT_TEXT.barrierThreat), lost.notices.join(' | '));
  assert.ok(lost.notices.indexOf(THREADS_FIGHT_TEXT.barrierThreat) < lost.notices.indexOf('The barrier took the blast: 2 of 3 left.'));
  assert.equal(fight.getState().integrity, 2);
  // the next one is broken by ordinary damage while it charges
  let struck = false;
  const saved = watch(story, 80, (ui) => {
    const state = fight.getState();
    if (!struck && state.move === 'groundblast' && state.moveTime > 2.2 && state.moveTime < 3.2) { boss.hp -= boss.maxHp * 0.04; struck = true; }
    return ui.notice === THREADS_FIGHT_TEXT.interrupted;
  });
  assert.ok(struck, 'a second blast at the light came');
  assert.equal(saved.notices[saved.notices.length - 1], 'You broke its blast.');
  assert.equal(fight.getState().integrity, 2, 'the barrier lost nothing');
  story.dispose();
});

test('M03: the fight starts again and its stages are spoken again; the scene-2 exchange is not repeated', () => {
  const { story, boss, player } = startFight();
  watch(story, 20, () => story.dialogue.played.has('m03_speaks') && !story.dialogue.busy);
  boss.hp = boss.maxHp * 0.6;
  watch(story, 0.3);
  assert.equal(getStoryUi().notice, 'Stage 2 of 3 · Keep it away from her'); // its hint is still to come
  player.alive = false;
  const down = watch(story, 8);
  assert.ok(down.notices.includes('The fight starts again.'));
  assert.ok(!down.notices.some((n) => n.includes('Hit it while it charges')), 'the old stage\'s hint does not come up after the reset');
  assert.equal(boss.hp, boss.maxHp);
  player.alive = true;
  boss.hp = boss.maxHp * 0.6;
  const again = watch(story, 8, (ui) => ui.line?.id === 'm03_turn_first');
  assert.equal(again.notices.filter((n) => n.startsWith('Stage 2 of 3')).length, 1);
  assert.deepEqual(again.ids, ['m03_turn_first'], 'her stage-2 line again, and not "You cannot keep them from us."');
  story.dispose();
});

test('the other story dragons: three stages with their cards, and no lines (none are written)', () => {
  const { story, player, bosses } = makeStory();
  story.jumpTo('done');
  const sand = STORY_DRAGONS.find((d) => d.def.id === 'sand_dragon_map37');
  player.x = sand.site.x + 20; player.z = sand.site.z;
  const start = watch(story, 6, () => bosses.length === 1);
  const boss = bosses[0];
  assert.equal(boss.name, 'Sand Dragon');
  const cards = THREADS_BOSS_STAGES.default;
  assert.equal(THREADS_BOSS_STAGES[sand.def.id], undefined, 'no script of its own');
  const one = watch(story, 1);
  assert.ok([...start.notices, ...one.notices].includes(`Stage 1 of 3 · ${cards[0].name}`));
  boss.hp = boss.maxHp * 0.6;
  const two = watch(story, 5);
  assert.deepEqual(two.notices.slice(0, 2), ['Stage 2 of 3 · Sky and dash', 'It takes to the air. Leave the marked ground.']);
  boss.hp = boss.maxHp * 0.3;
  const three = watch(story, 6);
  assert.deepEqual(three.notices.slice(0, 2), ['Stage 3 of 3 · The charge', 'It rams and rests less. Step aside, then strike.']);
  assert.deepEqual([...start.lines, ...one.lines, ...two.lines, ...three.lines], [], 'it does not speak');
  assert.ok(cards.every((c) => !c.beat));
  story.dispose();
});

test('a conversation holds the notices back, so a reward told during one is still read', () => {
  const { story, player, bosses, waitQuiet, run } = makeStory();
  story.jumpTo('M03');
  Object.assign(player, clearingLayout().safe);
  watch(story, 60, () => bosses.length === 1);
  waitQuiet();
  run(0.1);
  const boss = bosses[0];
  boss.hp = 0;
  run(0.2);
  boss.defeated = true;
  // the aftermath conversation starts at once: the dragon-power notice is set but not on screen yet
  const during = watch(story, 4);
  assert.ok(story.dialogue.conversing);
  assert.deepEqual(during.lines.map((l) => l.combat), during.lines.map(() => false), 'the aftermath is a conversation');
  const power = 'Dragon power collected: +5 % damage (Fractured Beast)';
  assert.equal(getStoryUi().notice, power);
  waitQuiet();
  // still there after the conversation and the fade (it was 6 s long and many more have passed)
  const afterwards = watch(story, 5.5);
  assert.equal(afterwards.notices[0], power);
  assert.equal(getStoryUi().notice, power, 'its 6 seconds only started when it could be seen');
  watch(story, 8);
  assert.equal(getStoryUi().notice, null);
  story.dispose();
});
