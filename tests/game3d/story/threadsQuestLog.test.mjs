// The intro's chapters in the Quest Logbook and HUD tracker, and the chapters' experience.
// The second half plays the story against the game's real quest store, quest list, XP curve and HUD tracker
// view model (loaded through plainJsxHooks.mjs: those files are plain JavaScript in .jsx files).
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import * as THREE from 'three';
import {
  THREADS_STORY_QUESTS, THREADS_STORY_XP, THREADS_CAMPAIGN_NAME, projectThreadsQuestLog, syncThreadsQuestLog,
  threadsRewardsDue, threadsStepEvent, listedQuestSteps, threadsQuestLogSignature, installThreadsStoryQuests,
} from '../../../src/components/game3d/story/threads/threadsQuestLog.mjs';
import { THREADS_INTRO_TEXT, THREADS_INTRO_QUESTS } from '../../../src/components/game3d/story/threads/threadsIntroScript.mjs';
import { createThreadsStoryRuntime, THREADS_SITES, clearingLayout } from '../../../src/components/game3d/story/threads/threadsStoryRuntime.mjs';
import { getStoryUi, resetStoryUi } from '../../../src/components/game3d/story/threads/threadsStoryUi.mjs';
import { resetDragonPowersForTests } from '../../../src/components/game3d/story/threads/dragonPowerStore.mjs';
import { addQuestExperience } from '../../../src/components/game3d/questXpPayout.mjs';
import { createCanvasStub } from './canvasStub.mjs';

const here = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const read = (rel) => readFileSync(here(rel), 'utf8');

// ---- the game's own modules ----
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => { storage.set(key, String(value)); },
  removeItem: (key) => { storage.delete(key); },
};
register('./plainJsxHooks.mjs', import.meta.url);
const game = (rel) => import(new URL(`../../../src/components/game3d/${rel}`, import.meta.url).href);
const questStore = await game('useQuestStore.jsx');
const { QUESTS } = await game('questData.jsx');
const olderQuests = [...QUESTS]; // the data file's own list, before the chapters join it
const addedAtWorldStart = installThreadsStoryQuests(QUESTS); // what GameWorld3D.jsx does when the world is set up
const { xpForLevel, XP_TABLE } = await game('gameWorldConfig.jsx');
const { getJadeQuestTrackerEntries } = await game('hud/questTrackerViewModel.js');
const characters = await game('characterStorage.jsx');

/** A fresh character: the quest store reloads for it, as it does when the player picks another one. */
function useCharacter(id) {
  globalThis.localStorage.setItem(characters.userScopedKey('wwm_character_active_v1'), id);
  characters.notifyCharacterChange();
  assert.deepEqual(questStore.getQuestState().acceptedIds, [], `${id} starts with an empty quest log`);
}
const tracker = () => getJadeQuestTrackerEntries(QUESTS, questStore.getQuestState(), 3);
const trackedStory = () => tracker().find((entry) => THREADS_STORY_QUESTS.some((q) => q.id === entry.id)) || null;

// What GameWorld3D.jsx passes to the story: the store's own functions.
const questLog = {
  getState: questStore.getQuestState,
  accept: (quest) => questStore.acceptQuest(quest.id, quest),
  report: (quest, event) => questStore.reportQuestEvent([quest], event),
  complete: (quest) => questStore.completeQuest(quest.id, quest),
};

function makeStory({ characterId, sheet = { level: 1, xp: 0 }, paid = [], withLog = true } = {}) {
  resetStoryUi();
  resetDragonPowersForTests();
  const scene = new THREE.Scene();
  const player = { x: 0, y: 0, z: -14, alive: true, maxHp: 400, level: 1, name: 'Kaelen' };
  const bosses = [];
  const story = createThreadsStoryRuntime({
    THREE, scene, world: null, sampleGroundY: () => 0, characterId,
    getPlayer: () => player,
    teleportPlayer: (x, z) => { player.x = x; player.z = z; },
    bossEntities: bosses, setBosses: () => {},
    enemyStatsFor: (level, tier) => ({ maxHP: tier === 'normal' ? 107 : 498, level }),
    applyPlayerDamage: () => {}, createCanvas: createCanvasStub,
    questLog: withLog ? questLog : null,
    // the game's payout: the reward goes up the game's curve
    awardStoryXp: ({ id, xp }) => {
      const next = addQuestExperience({ level: sheet.level, xp: sheet.xp, gained: xp, xpForLevel });
      sheet.level = next.newLevel;
      sheet.xp = next.newXP;
      paid.push(`${id}:${xp}`);
      return true;
    },
  });
  const run = (seconds) => { for (let t = 0; t < seconds; t += 1 / 30) story.update(1 / 30); };
  const walkTo = (p, speed = 6) => {
    for (let i = 0; i < 6000; i++) {
      const d = Math.hypot(p.x - player.x, p.z - player.z);
      if (d < 0.3) break;
      const s = Math.min(d, speed / 30);
      player.x += ((p.x - player.x) / d) * s;
      player.z += ((p.z - player.z) / d) * s;
      story.update(1 / 30);
    }
  };
  const waitQuiet = () => { for (let i = 0; i < 3000 && story.dialogue.busy; i++) story.update(1 / 30); };
  return { story, player, bosses, run, walkTo, waitQuiet, sheet, paid };
}

// ---------------------------------------------------------------------------------------------------------

test('the three chapters are quest log entries: no giver, their atlas place, the scripts\' own words', () => {
  assert.deepEqual(THREADS_STORY_QUESTS.map((q) => [q.id, q.title]), THREADS_INTRO_QUESTS.map((q) => [q.id, q.title]));
  const atlas = read('../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasWorld.mjs');
  const shown = new Set(Object.values(THREADS_INTRO_TEXT));
  for (const quest of THREADS_STORY_QUESTS) {
    assert.equal(quest.npcId, undefined, `${quest.id} has no quest giver`);
    assert.equal(quest.mainStory, true);
    assert.equal(quest.cannotAbandon, true);
    assert.equal(quest.campaignName, THREADS_CAMPAIGN_NAME);
    assert.ok(atlas.includes(`code: '${quest.site}', name: '${quest.location}'`), `${quest.id}: ${quest.location} is the atlas's name for ${quest.site}`);
    assert.ok(atlas.includes(`['${quest.id}','${quest.title}','${quest.site}'`), `${quest.id}: the atlas places it at ${quest.site}`);
    assert.ok(shown.has(quest.description), `${quest.id}: the description is one of the script's written lines`);
    assert.equal(quest.reward.xp, THREADS_STORY_XP[quest.id]);
    assert.deepEqual(Object.keys(quest.reward), ['xp'], 'experience only: no points, items or currency');
    for (const step of quest.objectives) {
      assert.ok(shown.has(step.label), `${quest.id}.${step.id}: "${step.label}"`);
      assert.equal(step.count, 1);
      assert.ok(threadsStepEvent(step).type, `${quest.id}.${step.id} has a quest-store event`);
    }
    assert.equal(new Set(quest.objectives.map((s) => s.targetId)).size, quest.objectives.length, 'each step has its own event target');
  }
  // the steps are the ones the narrative models name for each chapter
  const models = { M01: 'm01MerchantBridge.mjs', M02: 'm02ClearingBridge.mjs', M03: 'm03QuestBridge.mjs' };
  for (const quest of THREADS_STORY_QUESTS) {
    const source = read(`../../../src/components/game3d/narrative/${models[quest.id]}`);
    for (const step of quest.objectives) assert.ok(source.includes(`"OBJECTIVE","${step.id}"`), `${quest.id}.${step.id} is in ${models[quest.id]}`);
  }
});

test('the chapters join the game\'s quest list when the world starts; the 32 older quests are as they were', () => {
  assert.equal(olderQuests.length, 32, 'the data file holds its 32 older quests and no chapter');
  assert.equal(olderQuests.filter((q) => q.mainStory || ['M01', 'M02', 'M03'].includes(q.id)).length, 0);
  assert.equal(addedAtWorldStart, 3);
  assert.equal(installThreadsStoryQuests(QUESTS), 0, 'a remount adds no second copy');
  assert.deepEqual(QUESTS.slice(0, 32), olderQuests, 'the older quests keep their place and their data');
  assert.deepEqual(QUESTS.slice(32), [...THREADS_STORY_QUESTS]);
  assert.equal(new Set(QUESTS.map((q) => q.id)).size, QUESTS.length, 'no quest id is used twice');
  // no quest giver offers a chapter and accepting one spawns nothing: they are not NPC quests
  assert.ok(THREADS_STORY_QUESTS.every((q) => !q.npcId && !q.spawnCount));
  assert.equal(installThreadsStoryQuests(null), 0);
  const world = read('../../../src/components/game3d/GameWorld3D.jsx');
  assert.ok(world.includes('installThreadsStoryQuests(QUESTS);'), 'the game world installs them');
  assert.ok(!read('../../../src/components/game3d/questData.jsx').includes('threadsQuestLog'), 'the data file is untouched');
});

test('the log follows the story: which chapter is open and which steps are done', () => {
  const at = (quest, flags = {}) => Object.fromEntries(projectThreadsQuestLog({ quest, flags }).map((e) => [e.id, [e.status, e.done.join(' ')]]));
  assert.deepEqual(at('M01'), { M01: ['active', ''], M02: ['locked', ''], M03: ['locked', ''] });
  assert.deepEqual(at('M01', { merchant: true }).M01, ['active', 'merchant_warning']);
  // the streak in the sky is not the cue yet: the step is done when the light has landed
  assert.deepEqual(at('M01', { merchant: true, sky: true }).M01, ['active', 'merchant_warning']);
  assert.deepEqual(at('M01', { merchant: true, sky: true, skyLines: true }).M01, ['active', 'merchant_warning fragment_cue']);
  // he never met the merchant and the light has fallen: the road part is over all the same
  assert.deepEqual(at('M01', { sky: true, skyLines: true }).M01, ['active', 'merchant_warning fragment_cue']);
  assert.deepEqual(at('M02', { meet: true, wolf: true }), {
    M01: ['completed', 'merchant_warning fragment_cue voluntary_clearing_arrival'],
    M02: ['active', 'clearing_approach wolf_observation_and_warning'],
    M03: ['locked', ''],
  });
  assert.deepEqual(at('M03', { beastDefeated: true }).M03, ['active', 'boss_defeated']);
  assert.deepEqual(at('M03', { sanctumDragonDefeated: true }).M03, ['active', 'boss_defeated']);
  assert.deepEqual(at('done').M03, ['completed', 'boss_defeated aftermath_acknowledged']);
  assert.notEqual(threadsQuestLogSignature({ quest: 'M02', flags: {} }), threadsQuestLogSignature({ quest: 'M02', flags: { meet: true } }));
});

test('a step that is not reached yet is not listed; the done ones always are', () => {
  const rows = (done) => THREADS_STORY_QUESTS[1].objectives.map((o) => ({ ...o, done: done.includes(o.id) }));
  const listed = (done) => listedQuestSteps(rows(done)).map((r) => r.id);
  assert.deepEqual(listed([]), ['clearing_approach']);
  assert.deepEqual(listed(['clearing_approach']), ['clearing_approach', 'barrier_observation', 'wolf_observation_and_warning']);
  assert.deepEqual(listed(['clearing_approach', 'wolf_observation_and_warning']).includes('voluntary_readiness'), false, 'both clues come first');
  assert.equal(listed(['clearing_approach', 'barrier_observation', 'wolf_observation_and_warning']).length, 4);
  // a quest with no hidden steps is listed whole
  assert.equal(listedQuestSteps([{ id: 'a', done: false }, { id: 'b', done: false }]).length, 2);
});

test('the chapters\' experience follows the game\'s curve and is due once', () => {
  // M01 = the level 1 to 2 step, M02 = the 2 to 3 step, M03 = the next two
  assert.deepEqual([THREADS_STORY_XP.M01, THREADS_STORY_XP.M02, THREADS_STORY_XP.M03], [XP_TABLE[0], XP_TABLE[1], XP_TABLE[2] + XP_TABLE[3]]);
  let sheet = { newLevel: 1, newXP: 0 };
  const levels = [];
  for (const id of ['M01', 'M02', 'M03']) {
    sheet = addQuestExperience({ level: sheet.newLevel, xp: sheet.newXP, gained: THREADS_STORY_XP[id], xpForLevel });
    levels.push(sheet.newLevel);
  }
  assert.deepEqual(levels, [2, 3, 5], 'a new character: level 2 after M01, 3 after M02, 5 after the fight');
  assert.equal(sheet.newXP, 0);
  const due = (quest, flags) => threadsRewardsDue({ quest, flags }).map((r) => `${r.id}:${r.xp}`);
  assert.deepEqual(due('M01', {}), []);
  assert.deepEqual(due('M02', {}), ['M01:5']);
  assert.deepEqual(due('M03', { rewarded: { M01: true } }), ['M02:7']);
  // M03 pays at the creature's defeat, before the aftermath ends the chapter
  assert.deepEqual(due('M03', { beastDefeated: true, rewarded: { M01: true, M02: true } }), ['M03:36']);
  assert.deepEqual(due('done', { rewarded: { M01: true, M02: true, M03: true } }), []);
  assert.deepEqual(due('done', {}), ['M01:5', 'M02:7', 'M03:36'], 'a character who finished before this existed is owed all three');
});

test('quest experience arithmetic: the claim handler\'s sum, the cap and bad data', () => {
  assert.deepEqual(addQuestExperience({ level: 1, xp: 0, gained: 50, xpForLevel }), { newLevel: 5, newXP: 2, levelsGained: 4, xpForNext: 35 });
  assert.deepEqual(addQuestExperience({ level: 3, xp: 10, gained: 0, xpForLevel }), { newLevel: 3, newXP: 10, levelsGained: 0, xpForNext: 14 });
  assert.equal(addQuestExperience({ level: 154, xp: 159, gained: 1000, xpForLevel }).newLevel, 155, 'the climb stops at the level cap');
  assert.equal(addQuestExperience({ level: 2, xp: 0, gained: -30, xpForLevel }).newXP, 0, 'a reward never takes experience away');
  assert.equal(addQuestExperience({ level: 1, xp: 0, gained: 999, xpForLevel: () => 0 }).levelsGained, 0, 'a broken curve cannot loop for ever');
  // GameWorld3D pays NPC quests and the chapters through this one function
  const world = read('../../../src/components/game3d/GameWorld3D.jsx');
  assert.equal(world.split('addQuestExperience({').length - 1, 1, 'one place does the sum');
  assert.ok(world.includes('payQuestExperience({ xp: q.reward?.xp, points: q.reward?.points })'), 'the NPC quest claim');
  assert.ok(world.includes('awardStoryXp: ({ xp }) => { payQuestExperience({ xp, showFloat: true }); return true; }'), 'the chapters');
});

// ---------------------------------------------------------------------------------------------------------

test('played through: every chapter and step shows in the quest log and the HUD tracker, and pays once', () => {
  useCharacter('quest-log-playthrough');
  const { story, player, bosses, run, walkTo, waitQuiet, sheet, paid } = makeStory({ characterId: 'quest-log-playthrough' });
  const log = () => questStore.getQuestState();
  const steps = (id) => log().objectiveProgress[id] || {};

  // M01: the chapter is in the log from the first moment, with the road as its objective
  run(0.2);
  assert.deepEqual(log().acceptedIds, ['M01']);
  assert.deepEqual([trackedStory().title, trackedStory().objective, trackedStory().tracked], ['The Journey Home', 'Follow the road home.', true]);
  assert.equal(getStoryUi().objective, 'Follow the road home.');
  walkTo({ x: THREADS_SITES.aldren.x, z: THREADS_SITES.aldren.z + 7 });
  run(0.2);
  assert.equal(steps('M01').merchant_warning, 1, 'the merchant\'s warning ticks the first step');
  assert.equal(trackedStory().objective, 'Keep to the road.');
  for (let i = 0; i < 900 && !story.dialogue.choosing; i++) story.update(1 / 30);
  story.dialogue.choose('walk_on');
  waitQuiet();
  walkTo({ x: THREADS_SITES.aldren.x, z: THREADS_SITES.aldren.z - 20 });
  run(4);
  assert.equal(steps('M01').fragment_cue, 1, 'the falling light ticks the second');
  assert.equal(trackedStory().objective, 'Find where the light fell, when ready.');
  assert.deepEqual(paid, [], 'nothing is paid before a chapter is complete');
  waitQuiet();
  walkTo({ x: THREADS_SITES.clearing.x, z: THREADS_SITES.clearing.z + 22 });
  run(0.2);

  // M02
  assert.deepEqual(log().completedIds, ['M01']);
  assert.deepEqual(log().acceptedIds, ['M02']);
  assert.deepEqual(paid, ['M01:5']);
  assert.equal(sheet.level, 2);
  assert.equal(getStoryUi().notice, 'The Journey Home: +5 XP');
  assert.deepEqual([trackedStory().title, trackedStory().objective], ['The Broken Seal', 'Find the source of the light.']);
  const lay = clearingLayout();
  walkTo({ x: lay.goddess.x + 3, z: lay.goddess.z + 6 });
  run(0.2);
  assert.equal(steps('M02').clearing_approach, 1);
  assert.equal(trackedStory().objective, 'Look closer at the edge of the light.');
  waitQuiet();
  walkTo(lay.twig);
  run(0.2);
  assert.equal(steps('M02').barrier_observation, 1);
  assert.equal(trackedStory().objective, 'Tell her if anything moves.');
  assert.equal(getStoryUi().objective, 'Tell her if anything moves.');
  waitQuiet();
  walkTo({ x: lay.wolf.x - 4, z: lay.wolf.z + 3 });
  run(0.2);
  assert.equal(steps('M02').wolf_observation_and_warning, 1);
  assert.equal(trackedStory().objective, 'Stand behind her, or at the outer lookout.');
  for (let i = 0; i < 900 && !story.dialogue.choosing; i++) story.update(1 / 30);
  story.dialogue.choose('shadow');
  waitQuiet();
  walkTo(lay.safe);
  run(0.3);

  // M03
  assert.deepEqual(log().completedIds, ['M01', 'M02']);
  assert.deepEqual(paid, ['M01:5', 'M02:7']);
  assert.equal(sheet.level, 3);
  assert.deepEqual([trackedStory().title, trackedStory().objective], ['The Fractured Beast', 'Keep the creature away from the woman.']);
  waitQuiet();
  run(0.3);
  assert.equal(bosses.length, 1);
  const boss = bosses[0];
  boss.hp = 0;
  run(0.2);
  boss.defeated = true;
  run(0.3);
  assert.equal(steps('M03').boss_defeated, 1);
  assert.deepEqual(paid, ['M01:5', 'M02:7', 'M03:36'], 'the fight pays at the creature\'s defeat');
  assert.equal(sheet.level, 5);
  assert.deepEqual(log().acceptedIds, ['M03'], 'the chapter stays open through the aftermath');
  assert.equal(trackedStory().objective, 'Stay close.');
  waitQuiet();
  run(1);
  assert.equal(story.progress.quest, 'done');
  assert.deepEqual(log().completedIds, ['M01', 'M02', 'M03']);
  assert.deepEqual(log().acceptedIds, []);
  assert.equal(trackedStory(), null, 'nothing of the story is left open in the tracker');
  assert.deepEqual(story.progress.flags.rewarded, { M01: true, M02: true, M03: true });
  // both notices are still to be read once the screen has cleared: the dragon power, then the experience
  const seen = new Set();
  for (let i = 0; i < 30 * 30; i++) { story.update(1 / 30); if (getStoryUi().notice) seen.add(getStoryUi().notice); }
  assert.ok([...seen].some((n) => n.startsWith('Dragon power collected: +5 % damage')), [...seen].join(' | '));
  assert.ok(seen.has('The Fractured Beast: +36 XP'), [...seen].join(' | '));
  story.dispose();

  // the game is loaded again: nothing is accepted, completed or paid a second time
  const again = makeStory({ characterId: 'quest-log-playthrough', sheet, paid });
  again.run(12);
  assert.deepEqual(paid, ['M01:5', 'M02:7', 'M03:36']);
  assert.equal(sheet.level, 5);
  assert.deepEqual(log().completedIds, ['M01', 'M02', 'M03']);
  assert.deepEqual(log().completionCounts, { M01: 1, M02: 1, M03: 1 });
  again.story.dispose();
});

test('a character who finished the intro before this existed gets the log entries and the experience once', () => {
  useCharacter('quest-log-old-save');
  globalThis.localStorage.setItem('fallenSky.threadsStory.v1', JSON.stringify({ 'quest-log-old-save': { quest: 'done', flags: { sanctumDragonDefeated: true }, journal: [] } }));
  const { story, run, sheet, paid } = makeStory({ characterId: 'quest-log-old-save', sheet: { level: 9, xp: 12 } });
  run(0.5);
  assert.deepEqual(questStore.getQuestState().completedIds, ['M01', 'M02', 'M03']);
  assert.deepEqual(paid, ['M01:5', 'M02:7', 'M03:36']);
  assert.deepEqual(sheet, { level: 9, xp: 60 }, '48 experience on top of what the character had');
  assert.equal(getStoryUi().notice, 'Story chapters: +48 XP');
  run(12);
  assert.equal(paid.length, 3);
  story.dispose();
});

test('a chapter abandoned in the logbook comes back with its steps; the story is not set back', () => {
  useCharacter('quest-log-abandon');
  const { story, run, paid } = makeStory({ characterId: 'quest-log-abandon' });
  story.jumpTo('M02');
  Object.assign(story.progress.flags, { meet: true, twig: true });
  run(0.3);
  assert.equal(questStore.getQuestState().objectiveProgress.M02.barrier_observation, 1);
  assert.equal(questStore.abandonQuest('M02').ok, true);
  assert.deepEqual(questStore.getQuestState().acceptedIds, []);
  run(6); // the log is looked at again every few seconds
  assert.deepEqual(questStore.getQuestState().acceptedIds, ['M02']);
  assert.deepEqual(questStore.getQuestState().objectiveProgress.M02, { clearing_approach: 1, barrier_observation: 1, wolf_observation_and_warning: 0, voluntary_readiness: 0 });
  assert.equal(story.progress.quest, 'M02');
  assert.deepEqual(paid, ['M01:5'], 'M01 was paid once, by the jump past it');
  story.dispose();
});

test('a quest giver that is not drawn cannot be talked to (the hidden archers in the Fallen Sky map)', () => {
  // GameWorld3D hides the legacy quest givers outside Wolfveil (npcsVisibleRef). The same switch has to take
  // them out of the talk prompt and the E key, or an invisible giver hands out its quests at the town fountain.
  const world = read('../../../src/components/game3d/GameWorld3D.jsx').replace(/\r\n/g, '\n');
  assert.ok(world.includes('const questGiversAbsent = npcSuppressed || !npcsVisible;'));
  const loop = world.slice(world.indexOf('questNPCs.forEach((qn) => {'), world.indexOf('// ─── Living Quest NPC proximity ───'));
  assert.ok(loop.includes('qn.group.visible = !npcSuppressed && npcsVisible;'), 'the givers are drawn by the visibility switch');
  assert.ok(loop.includes('if (questGiversAbsent) return;'), 'a hidden giver is never the nearest one');
  assert.ok(loop.includes('if (questGiversAbsent) {\n          if (nearbyQuestNPCRef.current) { nearbyQuestNPCRef.current = null; setNearbyQuestNPC(null); }'), 'and the prompt is cleared');
  assert.ok(!loop.includes('if (npcSuppressed) return;'));
  const living = world.slice(world.indexOf('// ─── Living Quest NPC proximity ───'), world.indexOf("window.dispatchEvent(new CustomEvent('openLivingQuest'))"));
  assert.ok(living.includes('if (questGiversAbsent) {'), 'the living quest giver follows the same switch');
});

test('a game left while the light was falling: on return it has fallen, once, and the story goes on', () => {
  useCharacter('quest-log-midfall');
  globalThis.localStorage.setItem('fallenSky.threadsStory.v1', JSON.stringify({
    'quest-log-midfall': { quest: 'M01', flags: { teleported: true, opened: true, merchant: true, sky: true }, journal: [] },
  }));
  const { story, player, run, walkTo } = makeStory({ characterId: 'quest-log-midfall' });
  Object.assign(player, { x: THREADS_SITES.aldren.x, z: THREADS_SITES.aldren.z - 30 });
  run(0.3);
  assert.equal(story.progress.flags.skyLines, true);
  assert.equal(getStoryUi().objective, 'Find where the light fell, when ready.');
  assert.ok(story.progress.journal.includes(THREADS_INTRO_TEXT.m01Journal));
  assert.equal(trackedStory().objective, 'Find where the light fell, when ready.');
  assert.ok(!story.dialogue.played.has('m01_sky') && !story.dialogue.played.has('m01_sky_alone'), 'no second fall, no exchange out of nowhere');
  walkTo({ x: THREADS_SITES.clearing.x, z: THREADS_SITES.clearing.z + 22 });
  assert.ok(story.dialogue.played.has('m01_glow'), 'the line at the distant glow still comes');
  assert.equal(story.progress.quest, 'M02');
  story.dispose();
});

test('the log is kept in line by calls that are safe to repeat', () => {
  const state = { acceptedIds: [], completedIds: [], objectiveProgress: {} };
  const calls = [];
  const store = {
    getState: () => state,
    accept: (quest) => { calls.push(`accept ${quest.id}`); state.acceptedIds.push(quest.id); state.objectiveProgress[quest.id] = {}; return { ok: true }; },
    report: (quest, event) => {
      calls.push(`report ${event.targetId}`);
      const step = quest.objectives.find((o) => o.targetId === event.targetId);
      state.objectiveProgress[quest.id][step.id] = 1;
    },
    complete: (quest) => { calls.push(`complete ${quest.id}`); state.acceptedIds = state.acceptedIds.filter((id) => id !== quest.id); state.completedIds.push(quest.id); return { ok: true }; },
  };
  const progress = { quest: 'M02', flags: { meet: true } };
  assert.deepEqual(syncThreadsQuestLog(progress, store), [
    'accept M01', 'step M01.merchant_warning', 'step M01.fragment_cue', 'step M01.voluntary_clearing_arrival', 'complete M01',
    'accept M02', 'step M02.clearing_approach',
  ]);
  const before = calls.length;
  assert.deepEqual(syncThreadsQuestLog(progress, store), [], 'a second time changes nothing');
  assert.equal(calls.length, before);
  assert.deepEqual(syncThreadsQuestLog(progress, null), [], 'no store: nothing to do');
  // a store that refuses a chapter is asked again later, and the next chapter does not jump the queue's own steps
  const refusing = { getState: () => ({ acceptedIds: [], completedIds: [], objectiveProgress: {} }), accept: () => ({ ok: false, reason: 'X' }), report: () => assert.fail('no step without the chapter'), complete: () => assert.fail('no completion without the chapter') };
  assert.deepEqual(syncThreadsQuestLog(progress, refusing), []);
});

test('without a quest log or a payout the story plays the same (fixtures, the map lab)', () => {
  useCharacter('quest-log-none');
  resetStoryUi();
  const scene = new THREE.Scene();
  const player = { x: 0, y: 0, z: -14, alive: true, maxHp: 400, level: 1, name: 'Kaelen' };
  const story = createThreadsStoryRuntime({
    THREE, scene, world: null, sampleGroundY: () => 0, characterId: 'quest-log-none', getPlayer: () => player,
    teleportPlayer: (x, z) => { player.x = x; player.z = z; }, bossEntities: [], setBosses: () => {},
    enemyStatsFor: () => ({ maxHP: 100, level: 1 }), applyPlayerDamage: () => {}, createCanvas: createCanvasStub,
  });
  story.jumpTo('M02');
  for (let i = 0; i < 60; i++) story.update(1 / 30);
  assert.deepEqual(questStore.getQuestState().acceptedIds, []);
  assert.equal(story.progress.flags.rewarded, undefined, 'unpaid chapters stay due for a session that can pay them');
  assert.equal(getStoryUi().objective, 'Find the source of the light.');
  story.dispose();
});
