// A browser check of the real components: the Quest Logbook, the HUD quest tracker and the story overlay,
// fed by the real story runtime and the real quest store. No game world: a stand-in player walks the story.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import * as THREE from 'three';
import AXEQuestLogbookWorkspace from '../../../src/components/game3d/axe/services/AXEQuestLogbookWorkspace.jsx';
import JadeQuestTracker from '../../../src/components/game3d/hud/JadeQuestTracker.jsx';
import ThreadsStoryOverlay from '../../../src/components/game3d/hud/ThreadsStoryOverlay.jsx';
import { createThreadsStoryRuntime, THREADS_SITES, clearingLayout } from '../../../src/components/game3d/story/threads/threadsStoryRuntime.mjs';
import { getStoryUi } from '../../../src/components/game3d/story/threads/threadsStoryUi.mjs';
import * as questStore from '../../../src/components/game3d/useQuestStore.jsx';
import { QUESTS } from '../../../src/components/game3d/questData.jsx';
import { installThreadsStoryQuests } from '../../../src/components/game3d/story/threads/threadsQuestLog.mjs';
import { addQuestExperience } from '../../../src/components/game3d/questXpPayout.mjs';
import { xpForLevel } from '../../../src/components/game3d/gameWorldConfig.jsx';

installThreadsStoryQuests(QUESTS); // what GameWorld3D.jsx does when the world is set up
const sheet = { level: 1, xp: 0 };
const paid = [];
const player = { x: 0, y: 0, z: -14, alive: true, maxHp: 400, level: 1, name: 'Kaelen' };
const bosses = [];
let story = null;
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
const untilChoosing = () => { for (let i = 0; i < 900 && !story.dialogue.choosing; i++) story.update(1 / 30); };

const steps = {
  start() {
    story = createThreadsStoryRuntime({
      THREE, scene: new THREE.Scene(), world: null, sampleGroundY: () => 0, characterId: 'harness',
      getPlayer: () => player, teleportPlayer: (x, z) => { player.x = x; player.z = z; },
      bossEntities: bosses, setBosses: () => {}, enemyStatsFor: (level, tier) => ({ maxHP: tier === 'normal' ? 107 : 498, level }),
      applyPlayerDamage: () => {}, createCanvas: () => document.createElement('canvas'),
      questLog: {
        getState: questStore.getQuestState,
        accept: (quest) => questStore.acceptQuest(quest.id, quest),
        report: (quest, event) => questStore.reportQuestEvent([quest], event),
        complete: (quest) => questStore.completeQuest(quest.id, quest),
      },
      awardStoryXp: ({ id, xp }) => {
        const next = addQuestExperience({ level: sheet.level, xp: sheet.xp, gained: xp, xpForLevel });
        sheet.level = next.newLevel; sheet.xp = next.newXP; paid.push(`${id}:${xp}`);
        return true;
      },
    });
    run(0.3);
  },
  m01_light() {
    walkTo({ x: THREADS_SITES.aldren.x, z: THREADS_SITES.aldren.z + 7 });
    untilChoosing(); story.dialogue.choose('offer_help'); waitQuiet();
    walkTo({ x: THREADS_SITES.aldren.x, z: THREADS_SITES.aldren.z - 20 });
    run(4); waitQuiet();
  },
  m02_mid() {
    walkTo({ x: THREADS_SITES.clearing.x, z: THREADS_SITES.clearing.z + 22 });
    run(0.2);
    const lay = clearingLayout();
    walkTo({ x: lay.goddess.x + 3, z: lay.goddess.z + 6 }); waitQuiet();
    walkTo(lay.twig); waitQuiet(); run(0.2);
  },
  fight() {
    const lay = clearingLayout();
    walkTo({ x: lay.wolf.x - 4, z: lay.wolf.z + 3 });
    untilChoosing(); story.dialogue.choose('shadow'); waitQuiet();
    walkTo(lay.safe); run(0.3);
  },
  fight_talk() { for (let i = 0; i < 300 && !getStoryUi().line; i++) story.update(1 / 30); }, // "If I release this..."
  fight_stage2() {
    waitQuiet(); run(0.3);
    for (let i = 0; i < 900 && !story.dialogue.played.has('m03_speaks'); i++) story.update(1 / 30);
    waitQuiet();
    bosses[0].hp = bosses[0].maxHp * 0.6;
    for (let i = 0; i < 300 && getStoryUi().line?.id !== 'm03_turn_first'; i++) story.update(1 / 30);
  },
  done() {
    waitQuiet();
    bosses[0].hp = 0; run(0.2); bosses[0].defeated = true; run(0.3);
    waitQuiet(); run(8);
  },
};

const roots = new Map();
function mount(id, node) {
  const el = document.getElementById(id);
  let root = roots.get(id);
  if (!root) { root = createRoot(el); roots.set(id, root); }
  flushSync(() => root.render(node));
}
window.__harness = {
  step(name) { steps[name](); return this.state(); },
  state: () => ({ quest: story?.progress.quest, flags: story?.progress.flags, sheet: { ...sheet }, paid: [...paid], ui: getStoryUi(), log: questStore.getQuestState() }),
  logbook: () => mount('logbook', <AXEQuestLogbookWorkspace onClose={() => {}} />),
  tracker: () => mount('hud', <JadeQuestTracker onOpenLogbook={() => {}} />),
  overlay: () => mount('overlay', <ThreadsStoryOverlay />),
  unmount(id) { roots.get(id)?.unmount(); roots.delete(id); },
};
