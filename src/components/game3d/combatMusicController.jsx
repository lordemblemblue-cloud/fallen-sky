// Gameplay combat state stays independent of the regular battle soundtrack.
// Boss encounters and the existing entry/exploration audio retain their owners.
import { createRegularBattleMusic } from './audio/regularBattleMusic.mjs';

let inCombat = false;
let worldAudioRef = null;
let worldTargetVolume = 0.5;
let worldFade = null, resumeTimer = null;
let regularAudioActive = false, bossAudioActive = false;
let worldPausedForBattle = false;

function cancelWorldTimers() {
  if (worldFade !== null) clearInterval(worldFade);
  if (resumeTimer !== null) clearTimeout(resumeTimer);
  worldFade = resumeTimer = null;
}
function fadeWorld(a, target, duration, done = () => {}) {
  if (worldFade !== null) clearInterval(worldFade);
  const start = a.volume;
  const at = Date.now();
  worldFade = setInterval(() => {
    const progress = Math.min(1, (Date.now() - at) / duration);
    a.volume = Math.max(0, Math.min(1, start + (target - start) * progress));
    if (progress === 1) {
      clearInterval(worldFade);
      worldFade = null;
      done();
    }
  }, 25);
}
function onBattleStart() {
  cancelWorldTimers();
  regularAudioActive = true;
  const a = worldAudioRef?.current;
  if (!a || (worldPausedForBattle && a.paused)) return;
  worldPausedForBattle = true;
  fadeWorld(a, 0, 2000, () => {
    if (regularAudioActive || bossAudioActive) a.pause();
  });
}
function onBattleStop() {
  regularAudioActive = false;
  cancelWorldTimers();
  if (bossAudioActive || !worldPausedForBattle) return;
  resumeTimer = setTimeout(() => {
    resumeTimer = null;
    if (regularAudioActive || bossAudioActive) return;
    const a = worldAudioRef?.current;
    worldPausedForBattle = false;
    if (!a) return;
    if (a.paused) a.play().catch(() => {});
    fadeWorld(a, worldTargetVolume, 1200);
  }, 3000);
}
const battle = createRegularBattleMusic({ onStart: onBattleStart, onStop: onBattleStop });

export function bindWorldAudio(ref, volume) {
  if (worldAudioRef?.current !== ref?.current) {
    cancelWorldTimers();
    worldPausedForBattle = false;
  }
  worldAudioRef = ref;
  worldTargetVolume = volume;
}
export function setWorldTargetVolume(v) {
  worldTargetVolume = v;
  if (!regularAudioActive && !bossAudioActive && worldAudioRef?.current && worldFade === null)
    worldAudioRef.current.volume = v;
}

// Preserve existing gameplay combat flag semantics for every consumer.
export function enterCombat() { inCombat = true; }
export function exitCombat() { inCombat = false; }
export function isInCombat() { return inCombat; }

export function enterRegularBattleMusic() {
  if (!bossAudioActive) battle.enter();
}
export function exitRegularBattleMusic() { battle.exit(); }
export function suspendRegularBattleMusicForBoss() {
  bossAudioActive = true;
  regularAudioActive = false;
  cancelWorldTimers();
  battle.exit({ immediate: true, suppressWorld: true });
}
export function releaseRegularBattleMusicAfterBoss() {
  bossAudioActive = false;
  onBattleStop();
}
export function teardownCombatMusic() {
  cancelWorldTimers();
  inCombat = regularAudioActive = bossAudioActive = worldPausedForBattle = false;
  battle.dispose();
}
