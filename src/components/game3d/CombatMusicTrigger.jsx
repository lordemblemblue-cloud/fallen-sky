// ─── CombatMusicTrigger ──────────────────────────────────────────────
// Headless component. Listens to combat events on the window and tells
// the combatMusicController to enter/exit combat.
//
// Combat is considered ACTIVE when the player attacks an enemy OR takes
// damage from one. A 5-second idle timer ends combat once no new events
// have fired — that way short attack lulls don't drop the music.
//
// Events we listen to (already dispatched elsewhere in the game):
//   - rogueAITakeDamage   → player attacked a hostile player AI
//   - bossTakeDamage      → player attacked a world boss
//   - combatXPReward      → kill confirmed (keeps combat alive briefly)
//   - playerTookDamage    → player was hit (we dispatch this from setHP wrap)
//
// We also subscribe to the player HUD's HP — any drop triggers combat.

import { useEffect, useRef } from 'react';
import { enterCombat, exitCombat, enterRegularBattleMusic, exitRegularBattleMusic,
  suspendRegularBattleMusicForBoss, releaseRegularBattleMusicAfterBoss } from './combatMusicController';
import { REGULAR_BATTLE_ACTIVITY, BOSS_MUSIC_STARTED, BOSS_MUSIC_STOPPED } from './audio/regularBattleMusic.mjs';
import { subscribePlayerHUD } from './playerHUDStore';
import { setCombatFlag } from './talents/advancedClassStore';
import { noteCombatActivity } from './skills/skillMasteryStore';

const COMBAT_IDLE_TIMEOUT_MS = 5000;

export default function CombatMusicTrigger() {
  const idleTimerRef = useRef(null);
  const lastHpRef = useRef(null);

  useEffect(() => {
    let recentlyDamagedTimer = null;
    let musicIdleTimer = null;
    let bossActive = false;
    const clearMusicIdle = () => {
      if (musicIdleTimer !== null) clearTimeout(musicIdleTimer);
      musicIdleTimer = null;
    };
    const regularActivity = () => {
      if (bossActive || window.__gw3dBossEncounter?.isActive?.()) return;
      enterRegularBattleMusic();
      clearMusicIdle();
      musicIdleTimer = setTimeout(() => {
        musicIdleTimer = null;
        exitRegularBattleMusic();
      }, COMBAT_IDLE_TIMEOUT_MS);
    };
    const bossStarted = () => {
      bossActive = true;
      clearMusicIdle();
      suspendRegularBattleMusicForBoss();
    };
    const bossStopped = () => {
      bossActive = false;
      releaseRegularBattleMusicAfterBoss();
    };
    window.addEventListener(REGULAR_BATTLE_ACTIVITY, regularActivity);
    window.addEventListener(BOSS_MUSIC_STARTED, bossStarted);
    window.addEventListener(BOSS_MUSIC_STOPPED, bossStopped);
    if (window.__gw3dBossEncounter?.isActive?.()) bossStarted();

    const bump = () => {
      enterCombat();
      setCombatFlag('in_combat', true);
      noteCombatActivity(); // skill mastery: buffs that are up count as used
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        idleTimerRef.current = null;
        exitCombat();
        setCombatFlag('in_combat', false);
      }, COMBAT_IDLE_TIMEOUT_MS);
    };

    const markRecentlyDamaged = () => {
      setCombatFlag('recently_damaged', true);
      if (recentlyDamagedTimer) clearTimeout(recentlyDamagedTimer);
      recentlyDamagedTimer = setTimeout(() => {
        recentlyDamagedTimer = null;
        setCombatFlag('recently_damaged', false);
      }, COMBAT_IDLE_TIMEOUT_MS);
    };

    // Preserve legacy gameplay flag/mastery triggers; none starts battle music.
    const events = [
      'rogueAITakeDamage',
      'bossTakeDamage',
      'enemyTakeDamage',
      'combatXPReward',
      'playerTookDamage',
    ];
    events.forEach((ev) => window.addEventListener(ev, bump));

    // HP-drop detection — if HP decreased, the player just took damage.
    const unsubHud = subscribePlayerHUD((s) => {
      const prev = lastHpRef.current;
      if (prev != null && s.hp < prev) {
        bump();
        markRecentlyDamaged();
      }
      if (Number(s.hp || 0) <= 0) {
        clearMusicIdle();
        exitRegularBattleMusic();
      }
      setCombatFlag('dead', Number(s.hp || 0) <= 0);
      lastHpRef.current = s.hp;
    });

    return () => {
      window.removeEventListener(REGULAR_BATTLE_ACTIVITY, regularActivity);
      window.removeEventListener(BOSS_MUSIC_STARTED, bossStarted);
      window.removeEventListener(BOSS_MUSIC_STOPPED, bossStopped);
      clearMusicIdle();
      exitRegularBattleMusic();
      events.forEach((ev) => window.removeEventListener(ev, bump));
      unsubHud();
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      if (recentlyDamagedTimer) {
        clearTimeout(recentlyDamagedTimer);
        recentlyDamagedTimer = null;
      }
      setCombatFlag('in_combat', false);
      setCombatFlag('recently_damaged', false);
      setCombatFlag('dead', false);
    };
  }, []);

  return null;
}