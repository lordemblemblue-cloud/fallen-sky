// The intro's chapters in the game's Quest Logbook and HUD quest tracker, and what each chapter pays.
// Owner, 2026-12-04 (voice): "Make sure the quest appears inside the quest log book. Make sure you get proper
// experience with the quest."
//
// The story runtime (threadsStoryRuntime.mjs) owns the story's progress. The quest log only shows it: this
// module turns that progress into the log entries the existing quest store keeps (useQuestStore.jsx) and brings
// the store in line with it. Nothing here advances the story, and the log cannot advance it either: a chapter
// that is abandoned or missing in the log comes back the next time the story is read.
//
// Pure: no React, no Three.js, no storage. The game passes the store's functions in (GameWorld3D.jsx).
import { THREADS_INTRO_QUESTS, THREADS_INTRO_TEXT, THREADS_SITE_NAMES } from './threadsIntroScript.mjs';

export const THREADS_CAMPAIGN_NAME = 'The Threads of Our Pain';

/**
 * What each chapter pays, once per character. PROPOSED values for the owner to tune: the scripts ask for
 * "modest main-quest experience" (M01), a "modest XP/narrative checkpoint" (M02) and "tutorial XP" at the
 * boss's defeat (M03), and R137 leaves the amounts open ("XP/loot values remain pending source balancing").
 * They follow the game's own curve (gameWorldConfig.jsx XP_TABLE = 5, 7, 14, 22, ...): M01 is the level 1 to 2
 * step, M02 the level 2 to 3 step, M03 the next two steps (14 + 22). A new character ends the intro at level 5.
 * The chapters hand out no stat points, items or currency.
 */
export const THREADS_STORY_XP = Object.freeze({ M01: 5, M02: 7, M03: 36 });

// The event the quest store matches each kind of step with (AXEQuestFramework.objectiveMatchesAXEQuestEvent).
const EVENT_FOR_TYPE = Object.freeze({
  interact: 'world_interact', discover_location: 'location_discovered', talk: 'npc_talked', defeat_boss: 'boss_killed',
});

const step = (questId, id, type, label, revealAfter = null) => Object.freeze({
  id, type, count: 1, label,
  targetId: type === 'defeat_boss' ? 'm03_fractured_beast' : `threads_${questId}_${id}`,
  ...(revealAfter ? { revealAfter: Object.freeze([].concat(revealAfter)) } : {}),
});

// The step ids are the scripts' "Required progression" steps as the narrative models name them
// (narrative/m01MerchantBridge.mjs, m02ClearingBridge.mjs, m03QuestBridge.mjs). A step with `revealAfter`
// stays out of the log until those steps are done (R137: "no omniscient journal").
const STEPS = Object.freeze({
  M01: Object.freeze([
    step('M01', 'merchant_warning', 'interact', THREADS_INTRO_TEXT.m01Road),
    step('M01', 'fragment_cue', 'interact', THREADS_INTRO_TEXT.m01Onward, 'merchant_warning'),
    step('M01', 'voluntary_clearing_arrival', 'discover_location', THREADS_INTRO_TEXT.m01Journal, 'fragment_cue'),
  ]),
  M02: Object.freeze([
    step('M02', 'clearing_approach', 'discover_location', THREADS_INTRO_TEXT.m02Objective),
    step('M02', 'barrier_observation', 'interact', THREADS_INTRO_TEXT.m02Edge, 'clearing_approach'),
    step('M02', 'wolf_observation_and_warning', 'interact', THREADS_INTRO_TEXT.m02Moves, 'clearing_approach'),
    step('M02', 'voluntary_readiness', 'interact', THREADS_INTRO_TEXT.m02Stand, ['barrier_observation', 'wolf_observation_and_warning']),
  ]),
  M03: Object.freeze([
    step('M03', 'boss_defeated', 'defeat_boss', THREADS_INTRO_TEXT.m03Objective),
    step('M03', 'aftermath_acknowledged', 'interact', THREADS_INTRO_TEXT.m03Aftermath, 'boss_defeated'),
  ]),
});

// What the log says under each chapter's title: the chapter's own first objective, so nothing ahead is told.
const DESCRIPTIONS = Object.freeze({
  M01: THREADS_INTRO_TEXT.m01Road,
  M02: THREADS_INTRO_TEXT.m02Objective,
  M03: THREADS_INTRO_TEXT.m03Objective,
});

/** The three chapters as the quest store, the Quest Logbook and the HUD tracker read quests. */
export const THREADS_STORY_QUESTS = Object.freeze(THREADS_INTRO_QUESTS.map((chapter, index) => Object.freeze({
  id: chapter.id,
  title: chapter.title,
  description: DESCRIPTIONS[chapter.id],
  category: 'story',
  mainStory: true, // the logbook lists it under Main Story
  cannotAbandon: true, // the story goes on whether or not the log shows it
  campaignName: THREADS_CAMPAIGN_NAME,
  chapterNumber: index + 1,
  site: chapter.site,
  location: THREADS_SITE_NAMES[chapter.site] || null,
  unlockLevel: 1,
  recommendedLevel: 1,
  repeatable: false,
  priority: 1000 - index,
  objectives: STEPS[chapter.id],
  optionalObjectives: Object.freeze([]),
  reward: Object.freeze({ xp: THREADS_STORY_XP[chapter.id] || 0 }),
})));

export const threadsStoryQuest = (id) => THREADS_STORY_QUESTS.find((q) => q.id === id) || null;

/**
 * Makes the chapters known to the game's quest list: the QUESTS array of questData.jsx, which the HUD quest
 * tracker and the Quest Logbook read. They join it when the game world starts, the way the Three Roads
 * pledges do (threeroads/pledgeworld/pledgeRegistration.mjs), so the data file keeps its 32 older quests.
 * Safe to call again: a chapter already in the list is left where it is. Returns how many were added.
 */
export function installThreadsStoryQuests(quests) {
  let added = 0;
  if (!Array.isArray(quests)) return added;
  for (const chapter of THREADS_STORY_QUESTS) {
    const index = quests.findIndex((quest) => quest?.id === chapter.id);
    if (index < 0) { quests.push(chapter); added++; }
    else if (quests[index] !== chapter) quests[index] = chapter;
  }
  return added;
}

/** The quest-store event that marks one step done. */
export function threadsStepEvent(objective) {
  return { type: EVENT_FOR_TYPE[objective.type], targetId: objective.targetId, count: 1 };
}

const ORDER = ['M01', 'M02', 'M03', 'done'];

/**
 * The story's progress as log entries: for each chapter, whether it is hidden ('locked': not reached yet),
 * 'active' or 'completed', and which of its steps are done. `progress` is the runtime's { quest, flags }.
 */
export function projectThreadsQuestLog(progress) {
  const at = Math.max(0, ORDER.indexOf(progress?.quest));
  const f = progress?.flags || {};
  const doneNow = {
    M01: {
      // the road part is over once he has been warned, or once the light has drawn him off it
      merchant_warning: !!(f.merchant || f.skyLines),
      fragment_cue: !!f.skyLines,
      voluntary_clearing_arrival: false,
    },
    M02: {
      clearing_approach: !!f.meet,
      barrier_observation: !!f.twig,
      wolf_observation_and_warning: !!f.wolf,
      voluntary_readiness: false,
    },
    M03: { boss_defeated: !!(f.beastDefeated || f.sanctumDragonDefeated), aftermath_acknowledged: false },
  };
  return THREADS_STORY_QUESTS.map((quest, index) => {
    const status = index < at ? 'completed' : index === at ? 'active' : 'locked';
    const done = quest.objectives
      .filter((o) => status === 'completed' || (status === 'active' && doneNow[quest.id]?.[o.id]))
      .map((o) => o.id);
    return { id: quest.id, status, done };
  });
}

/**
 * The steps the Quest Logbook lists. `rows`: a quest's steps with { id, done, revealAfter? }. A step with
 * `revealAfter` is not listed until the steps it names are done: a chapter does not tell what comes next.
 * Hidden steps still count in the log's progress numbers, so the logbook and the HUD tracker agree.
 */
export function listedQuestSteps(rows) {
  const list = Array.isArray(rows) ? rows : [];
  return list.filter((row) => row.done || !Array.isArray(row.revealAfter) ||
    row.revealAfter.every((id) => list.find((other) => other.id === id)?.done));
}

/** A short text that changes whenever the projection would: lets the runtime sync only on a change. */
export function threadsQuestLogSignature(progress) {
  return projectThreadsQuestLog(progress).map((e) => `${e.id}:${e.status}:${e.done.join(',')}`).join('|');
}

/**
 * Brings the quest store in line with the story. `store`:
 *   getState() -> { acceptedIds, completedIds, objectiveProgress }
 *   accept(quest), report(quest, event), complete(quest)
 * Every call is safe to repeat: a chapter already in the log is not accepted twice, a step already counted is
 * not reported again, a chapter already completed is left alone. Returns what it did (for tests and logs).
 */
export function syncThreadsQuestLog(progress, store) {
  const did = [];
  if (!store?.getState) return did;
  for (const entry of projectThreadsQuestLog(progress)) {
    if (entry.status === 'locked') continue;
    const quest = threadsStoryQuest(entry.id);
    let state = store.getState() || {};
    if ((state.completedIds || []).includes(quest.id)) continue;
    if (!(state.acceptedIds || []).includes(quest.id)) {
      const result = store.accept?.(quest);
      if (result && result.ok === false) continue; // the store said no: try again on the next change
      did.push(`accept ${quest.id}`);
      state = store.getState() || {};
    }
    const stored = state.objectiveProgress?.[quest.id] || {};
    for (const objective of quest.objectives) {
      if (!entry.done.includes(objective.id) || Number(stored[objective.id]) >= 1) continue;
      store.report?.(quest, threadsStepEvent(objective));
      did.push(`step ${quest.id}.${objective.id}`);
    }
    if (entry.status === 'completed') {
      const result = store.complete?.(quest);
      if (!result || result.ok !== false) did.push(`complete ${quest.id}`);
    }
  }
  return did;
}

/**
 * The chapters whose reward is due: completed in the story and not yet paid to this character.
 * `flags.rewarded` is the story's own record of what was paid ({ M01: true, ... }), kept with the story's
 * progress so a chapter is paid once whatever happens to the quest log.
 */
export function threadsRewardsDue(progress) {
  const paid = progress?.flags?.rewarded || {};
  // M03 pays at the creature's defeat (M03: "At defeat award once proposed tutorial XP"), before the aftermath.
  const earned = (e) => e.status === 'completed' || (e.id === 'M03' && e.done.includes('boss_defeated'));
  return projectThreadsQuestLog(progress)
    .filter((e) => earned(e) && !paid[e.id] && THREADS_STORY_XP[e.id] > 0)
    .map((e) => ({ id: e.id, title: threadsStoryQuest(e.id).title, xp: THREADS_STORY_XP[e.id] }));
}
