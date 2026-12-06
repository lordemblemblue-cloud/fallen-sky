// Keep gameplay combat state separate from the adaptive soundtrack.
import { adaptiveWorldMusic } from './audio/adaptiveWorldMusic.mjs';

let inCombat = false;

// Retain the legacy entry call sites: the title element must never be
// bound as an exploration track. The entry lifecycle owns the new mixer.
export function bindWorldAudio() {}
export function setWorldTargetVolume(v) { adaptiveWorldMusic.setVolume(v); }
export function enterCombat() { inCombat = true; }
export function exitCombat() { inCombat = false; }
export function isInCombat() { return inCombat; }

export function enterRegularBattleMusic() { adaptiveWorldMusic.setBattle(true); }
export function exitRegularBattleMusic() { adaptiveWorldMusic.setBattle(false); }
export function suspendRegularBattleMusicForBoss() { adaptiveWorldMusic.setBoss(true); }
export function releaseRegularBattleMusicAfterBoss() { adaptiveWorldMusic.setBoss(false); }
export function teardownCombatMusic() {
  inCombat = false;
  adaptiveWorldMusic.dispose();
}
