// Companion ability handler — fires Z/X/V/B abilities inside the GameWorld3D loop.
// Keeps GameWorld3D smaller by externalizing the casting logic + effect spawning.

import * as THREE from 'three';
import {
  getCompanionAbilityState,
  getCompanionAbilityById,
  startCompanionCooldown,
} from './companionAbilityStore';
import { getAbilityState, updateTargetHP, clearTarget } from './abilityStore';
import { getPlayerHUD, setHP } from './playerHUDStore';
import { createBiteEffect } from './BiteEffect';
import { createLifeDrainEffect } from './LifeDrainEffect';
import { createCompanionTeleportDash } from './CompanionTeleportDashEffect';
import { createHealEffect } from './HealEffect';
import { playActionSound } from './combatAudioStore';
import { reportEnemyKill } from './useQuestStore';
import { QUESTS } from './questData';
import { pickForwardCombatTargets } from './combat/FreeAimCombatTargets';
import { withPlayerDamageBonus } from './combat/targetDamageBonus.mjs';
import { enemyKillExperience } from './killExperience.mjs';

/**
 * Kill an enemy + award XP/quest progress. Mirrors the logic used by
 * left-click attacks and player abilities in GameWorld3D.
 *
 * @param {object} ctx — { en, enemies, cachedDeathClip, scene, companionDefId,
 *                         playerXPRef, playerLevelRef, setScore, setPlayerXP,
 *                         setPlayerLevel, spawnXPFloat, xpForLevel, awardXP }
 */
export function handleEnemyKill(ctx) {
  const {
    en, cachedDeathClip, companionDefId,
    playerXPRef, playerLevelRef, setScore, setPlayerXP, setPlayerLevel,
    spawnXPFloat, xpForLevel, awardXP,
  } = ctx;
  playActionSound('enemy_death');
  en.hp = 0;
  en.dying = true;
  en.deathTimer = 0;
  if (en.walkAction) en.walkAction.fadeOut(0.15);
  if (en.idleAction) en.idleAction.fadeOut(0.15);
  if (cachedDeathClip && en.mixer) {
    const da = en.mixer.clipAction(cachedDeathClip);
    da.setLoop(THREE.LoopOnce);
    da.clampWhenFinished = true;
    da.reset().fadeIn(0.15).play();
  }
  if (getAbilityState().target?.id === en.id) clearTarget();
  const killXP = enemyKillExperience(en, playerLevelRef.current, xpForLevel) || 0; // killExperience.mjs
  setScore((prev) => prev + 100 * killXP);
  reportEnemyKill(QUESTS, en.tier);
  let newXP = playerXPRef.current + killXP;
  let newLevel = playerLevelRef.current;
  let needed = xpForLevel(newLevel);
  let levelsGained = 0;
  while (newXP >= needed) { newXP -= needed; newLevel++; levelsGained++; needed = xpForLevel(newLevel); }
  playerXPRef.current = newXP;
  playerLevelRef.current = newLevel;
  setPlayerXP(newXP);
  setPlayerLevel(newLevel);
  const awardedXP = awardXP({ newLevel, newXP, xpForNext: xpForLevel(newLevel), levelsGained, xpGained: killXP });
  spawnXPFloat(awardedXP ?? killXP, en);
  if (levelsGained > 0) playActionSound('level_up');
}

/**
 * Fire a companion ability. Returns an effect handle to push onto activeEffects,
 * or null if the cast failed (cooldown / no target / no model).
 */
// Melee range for companion targeted abilities (game units ≈ feet).
// teleport_dash is a gap-closer and is exempt — it's how the companion
// gets INTO range in the first place.
const COMPANION_ABILITY_RANGE = 4;

function fireCompanionAbility({
  abilityId, scene, model, companionGroup, enemies, spawnDamageFloat, spawnHealFloat, onKill,
}) {
  const ab = getCompanionAbilityById(abilityId);
  if (!ab) return null;
  const cdLeft = getCompanionAbilityState().cooldowns[abilityId] || 0;
  if (cdLeft > 0) return null;

  const hitCompanionTarget = (enemy, damage) => {
    if (!enemy?.alive || enemy.dying || !enemy.group?.parent) return;
    const amount = Math.max(1, Math.round(withPlayerDamageBonus(enemy, damage))); // a story dragon takes more
    enemy.hp = Math.max(0, enemy.hp - amount);
    enemy.hitCooldown = 0.2;
    spawnDamageFloat(enemy.id, amount);
    updateTargetHP(enemy.id, enemy.hp);
    playActionSound('enemy_hit');
    if (enemy.hp <= 0) onKill(enemy); // existing XP + quest reward path, once
  };

  // Soul Wave is a directional AoE that does not require a locked target.
  // It uses the same existing forward cone and PvE-only filters as the player.
  if (ab.id === 'soul_wave') {
    if (!companionGroup?.parent) return null;
    const targets = pickForwardCombatTargets({
      enemies, origin: companionGroup.position,
      yaw: model.rotation.y, maxRange: ab.aoe_radius, radius: ab.aoe_radius,
    });
    if (!targets.length) return null;
    startCompanionCooldown(abilityId);
    for (const { target } of targets) hitCompanionTarget(target, ab.damage);
    return null;
  }

  // Heal — self-cast, no target needed
  if (ab.id === 'heal') {
    const hud = getPlayerHUD();
    // Healing a defeated hero must not bypass the game's death/respawn flow.
    // Resurrection needs its own separately validated ability and rules.
    if ((Number(hud.hp) || 0) <= 0) return null;
    const newHP = Math.min(hud.maxHP, hud.hp + ab.heal);
    const healed = newHP - hud.hp;
    setHP(newHP);
    if (healed > 0 && spawnHealFloat) spawnHealFloat(healed);
    startCompanionCooldown(abilityId);
    playActionSound('player_jump'); // pleasant whoosh — reuse existing soundbank
    const fx = createHealEffect(scene, () => ({
      x: model.position.x, y: model.position.y, z: model.position.z,
    }));
    return { fx };
  }

  // The other three require a target
  if (ab.requiresTarget) {
    const target = getAbilityState().target;
    if (!target) return null;
    const targetEnemy = enemies.find((e) => e.id === target.id && e.alive && !e.dying);
    if (!targetEnemy) return null;

    // Range gate — measure from the COMPANION (or player as fallback) to the
    // target. teleport_dash is exempt because it IS the gap-closer.
    if (ab.id !== 'teleport_dash') {
      const origin = companionGroup?.position || model.position;
      const dx = targetEnemy.group.position.x - origin.x;
      const dz = targetEnemy.group.position.z - origin.z;
      if ((dx * dx + dz * dz) > COMPANION_ABILITY_RANGE * COMPANION_ABILITY_RANGE) {
        return null;
      }
    }

    startCompanionCooldown(abilityId);

    if (ab.id === 'soul_triple') {
      // Each follow-up is an actual separate damage event (not 3x at t=0).
      // These only affect the originally selected living PvE enemy.
      const targetId = targetEnemy.id;
      for (let hit = 0; hit < 3; hit++) {
        setTimeout(() => {
          // Drop delayed hits immediately after the Game 3D scene tears down.
          if (typeof window !== 'undefined' && window.__gw3dEnemies !== enemies) return;
          if (!companionGroup?.parent || !model?.parent) return;
          const live = enemies.find(en => en.id === targetId && en.alive && !en.dying);
          if (!live) return;
          const origin = companionGroup.position;
          if (Math.hypot(live.group.position.x - origin.x,
            live.group.position.z - origin.z) > COMPANION_ABILITY_RANGE + 0.5) return;
          hitCompanionTarget(live, ab.damage);
        }, hit * 180);
      }
      return null;
    }

    if (ab.id === 'bite') {
      const dmg = Math.round(withPlayerDamageBonus(targetEnemy, ab.damage));
      targetEnemy.hp -= dmg;
      targetEnemy.hitCooldown = 0.2;
      spawnDamageFloat(targetEnemy.id, dmg);
      updateTargetHP(targetEnemy.id, Math.max(0, targetEnemy.hp));
      playActionSound('enemy_hit');
      const fx = createBiteEffect(
        scene,
        targetEnemy.group.position.x,
        targetEnemy.group.position.y,
        targetEnemy.group.position.z,
      );
      if (targetEnemy.hp <= 0) onKill(targetEnemy);
      return { fx };
    }

    if (ab.id === 'life_drain') {
      const dmg = Math.round(withPlayerDamageBonus(targetEnemy, ab.damage));
      targetEnemy.hp -= dmg;
      targetEnemy.hitCooldown = 0.2;
      spawnDamageFloat(targetEnemy.id, dmg);
      updateTargetHP(targetEnemy.id, Math.max(0, targetEnemy.hp));
      // Heal player
      const hud = getPlayerHUD();
      const newHP = Math.min(hud.maxHP, hud.hp + ab.heal);
      const healed = newHP - hud.hp;
      setHP(newHP);
      if (healed > 0 && spawnHealFloat) spawnHealFloat(healed);
      playActionSound('enemy_hit');
      const fx = createLifeDrainEffect(
        scene,
        () => ({ x: model.position.x, y: model.position.y, z: model.position.z }),
        () => ({
          x: targetEnemy.group.position.x,
          y: targetEnemy.group.position.y,
          z: targetEnemy.group.position.z,
        }),
      );
      if (targetEnemy.hp <= 0) onKill(targetEnemy);
      return { fx };
    }

    if (ab.id === 'teleport_dash') {
      const dmg = Math.round(withPlayerDamageBonus(targetEnemy, ab.damage));
      targetEnemy.hp -= dmg;
      targetEnemy.hitCooldown = 0.2;
      spawnDamageFloat(targetEnemy.id, dmg);
      updateTargetHP(targetEnemy.id, Math.max(0, targetEnemy.hp));
      playActionSound('player_attack');
      const fx = createCompanionTeleportDash(
        scene,
        () => ({ x: model.position.x, y: model.position.y, z: model.position.z }),
        () => ({
          x: targetEnemy.group.position.x,
          y: targetEnemy.group.position.y,
          z: targetEnemy.group.position.z,
        }),
      );
      if (targetEnemy.hp <= 0) onKill(targetEnemy);
      return { fx };
    }
  }

  return null;
}

/**
 * Top-level entry called from the GameWorld3D animate loop once per frame
 * when a Z/X/V/B key was pressed. Wraps cast firing + kill handling.
 *
 * Pass `ctx` containing everything fireCompanionAbility + handleEnemyKill need.
 * Pushes any resulting effect onto `ctx.activeEffectsRef.current`.
 */
export function processCompanionAbilityPress(ctx) {
  const { abilityId, scene, model, companionGroup, enemies, spawnDamageFloat, activeEffectsRef } = ctx;
  if (!abilityId || !model) return;
  const result = fireCompanionAbility({
    abilityId, scene, model, companionGroup, enemies,
    spawnDamageFloat,
    spawnHealFloat: (val) => spawnDamageFloat('player', -val),
    onKill: (en) => handleEnemyKill({ ...ctx, en }),
  });
  if (result?.fx) activeEffectsRef.current.push(result.fx);
}