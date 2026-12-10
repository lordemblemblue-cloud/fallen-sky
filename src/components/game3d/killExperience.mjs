// The experience of a kill, the same rule for every monster (owner, 2026-12-07: "the experience given out by the
// monsters aren't actually even out correctly").
//
// Before: the atlas's monster groups gave their tier's flat XP whatever their level (a normal wolf 1, an elite 5, at
// level 2 or level 40), the ogre camps and zombies a level curve of their own (77 at level 20), quest monsters 15-70,
// mini-bosses 12, dungeon bosses 30, while every level from 10 on needs 160 (gameWorldConfig.jsx XP_TABLE).
// A kill starts from a share of the monster's XP requirement, then applies the receiving hero's difficulty tier,
// so leveling becomes progressively slower. The base reward is multiplied by the monster's tier in
// kills (an elite is worth three), with a level-gap rule: more for a monster above you, less for one far below.
//
// Pure: the level curve is passed in (gameWorldConfig.jsx xpForLevel; Infinity at the level cap).
import { applyMonsterXpDifficulty } from '../../../base44/shared/fallenSkyXP.mjs';

export const KILL_XP_RULES = Object.freeze({
  killsPerLevel: 10, // baseline before receiving-hero difficulty
  tierKills: Object.freeze({ normal: 1, champion: 2, elite: 3, miniBoss: 8, caveBoss: 15, gateBoss: 25, worldBoss: 60 }),
  abovePerLevel: 0.05, aboveMax: 3, // +50% at ten levels, +100% at twenty, bounded
  belowGrace: 3, belowPerLevel: 0.15, belowMin: 0.1, // more than 3 levels below you: -15% a level, down to 10%
  // Keep the original modest-gap reward ceiling; exceptional risk earns a separate floor.
  abovePlayerNeedShare: 0.30,
  challengeStart: 0.20, challengeFullGap: 30, challengeLevels: 1.5,
  challengeTierStep: 0.15, // champion +15%, elite and above +30% on the challenge floor only
});

// Provisional PvE tuning: one finishing bonus plus a modest chain bonus.
export const KILL_SKILL_XP = Object.freeze({
  headshot: 0.15, execution: 0.25, chainStep: 0.03,
  chainCap: 0.15, totalCap: 0.40, chainWindowMs: 10000,
});

export function killSkillBonusFactor({ headshot = false, execution = false, chainCount = 1 } = {}) {
  const r = KILL_SKILL_XP;
  const finisher = execution === true ? r.execution : headshot === true ? r.headshot : 0;
  const count = Number.isFinite(chainCount) ? Math.max(1, Math.floor(chainCount)) : 1;
  return 1 + Math.min(r.totalCap, finisher + Math.min(r.chainCap, (count - 1) * r.chainStep));
}

// One instance per player combat session. Caller admits only confirmed hostile
// rewardable death transitions; reset on death, encounter exit and world change.
// A spawn-life receipt must be unique, never a recycled enemy template ID.
export function createKillXpChain() {
  let last = null, count = 0;
  const seen = new Set();
  return {
    record({ receipt, nowMs, eligible = false } = {}) {
      if (!eligible || typeof receipt !== 'string' || !receipt || !Number.isFinite(nowMs)) return null;
      if (seen.has(receipt)) return null;
      if (last === null || nowMs < last || nowMs - last > KILL_SKILL_XP.chainWindowMs) count = 0;
      // Receipts are encounter-scoped; caller resets at encounter exit.
      seen.add(receipt);
      count = Math.min(6, count + 1);
      last = nowMs;
      return count;
    },
    reset() { last = null; count = 0; seen.clear(); },
  };
}

const finiteNeed = (xpForLevel, level) => {
  for (let l = level; l >= 1; l--) {
    const need = Number(xpForLevel(l));
    if (Number.isFinite(need) && need > 0) return need;
  }
  return 10;
};

/** The level-gap factor: monster level against the player's. */
export function killXpGapFactor(monsterLevel, playerLevel, rules = KILL_XP_RULES) {
  const gap = (Number(monsterLevel) || 1) - (Number(playerLevel) || 1);
  if (gap >= 0) return Math.min(rules.aboveMax, 1 + rules.abovePerLevel * gap);
  const under = -gap - rules.belowGrace;
  return under <= 0 ? 1 : Math.max(rules.belowMin, 1 - rules.belowPerLevel * under);
}

/** XP for killing a monster of `monsterLevel` and `tier` (a key of KILL_XP_RULES.tierKills) at `playerLevel`. */
export function killExperience({ monsterLevel = 1, tier = 'normal', playerLevel = 1, xpForLevel, rules = KILL_XP_RULES, headshot = false, execution = false, chainCount = 1 } = {}) {
  if (typeof xpForLevel !== 'function') throw new Error('killExperience: xpForLevel is required');
  const level = Math.max(1, Math.round(Number(monsterLevel) || 1));
  const base = Math.max(1, Math.ceil(finiteNeed(xpForLevel, level) / rules.killsPerLevel));
  const kills = rules.tierKills[tier] ?? 1;
  const skill = killSkillBonusFactor({ headshot, execution, chainCount });
  const heroLevel=Math.min(200,Math.max(1,Math.round(Number(playerLevel)||1)));
  const scaled=base*killXpGapFactor(level,heroLevel,rules);
  const cap=level>heroLevel && Number.isFinite(rules.abovePlayerNeedShare)
    ? finiteNeed(xpForLevel,heroLevel)*rules.abovePlayerNeedShare : Infinity;
  const ordinaryReward = Math.min(scaled,cap)*kills;
  // A monster twice the hero's level is an exceptional fight, not an ordinary farm.
  // Require a meaningful absolute gap too: e.g. level 2 vs 4 is not an endgame challenge.
  const gap = Math.max(0,level-heroLevel);
  let challengeReward = 0;
  if (gap > 0 && Number.isFinite(rules.challengeLevels) && rules.challengeFullGap > 0 &&
      rules.challengeStart >= 0 && rules.challengeStart < 1) {
    const progress = Math.min(1,gap/heroLevel,gap/rules.challengeFullGap);
    const t = Math.max(0,(progress-rules.challengeStart)/(1-rules.challengeStart));
    const whole = Math.floor(rules.challengeLevels);
    let target = 0;
    for(let i=0;i<whole;i++) target += finiteNeed(xpForLevel,heroLevel+i);
    target += (rules.challengeLevels-whole)*finiteNeed(xpForLevel,heroLevel+whole);
    const tierFactor = 1 + Math.max(0,Math.min(3,kills)-1)*(rules.challengeTierStep || 0);
    challengeReward = target*t*t*tierFactor;
  }
  // Preserve the relative challenge floor, tier weights and capped skill bonus;
  // apply the receiving hero's progression difficulty once, before rounding.
  return applyMonsterXpDifficulty(Math.max(ordinaryReward,challengeReward)*skill,heroLevel);
}

/** The tier a kill counts as: an encounter's own, a boss by its kind, else the enemy's tier. */
export function killTierOf(enemy, rules = KILL_XP_RULES) {
  if (enemy?.xpTier && rules.tierKills[enemy.xpTier]) return enemy.xpTier;
  if (enemy?.isBoss) return enemy.dungeonBoss ? 'caveBoss' : enemy.tier === 'miniBoss' ? 'miniBoss' : 'worldBoss';
  const tier = enemy?.tier || enemy?.derived?.tier || 'normal';
  return rules.tierKills[tier] ? tier : 'normal';
}

/**
 * The XP for an enemy of the game's list (its level from its stats). An enemy whose xpReward is 0 gives none, as
 * before (training dummies, visual spawns, cinematic and story fights handle their own).
 */
export function enemyKillExperience(enemy, playerLevel, xpForLevel, rules = KILL_XP_RULES, killContext = {}) {
  if (!enemy || Number(enemy.xpReward) === 0) return 0;
  const level = enemy.derived?.level ?? enemy.level ?? playerLevel;
  return killExperience({ monsterLevel: level, tier: killTierOf(enemy, rules), playerLevel, xpForLevel, rules, headshot: killContext.headshot, execution: killContext.execution, chainCount: killContext.chainCount });
}
