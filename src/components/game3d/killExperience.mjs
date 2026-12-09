// The experience of a kill, the same rule for every monster (owner, 2026-12-07: "the experience given out by the
// monsters aren't actually even out correctly").
//
// Before: the atlas's monster groups gave their tier's flat XP whatever their level (a normal wolf 1, an elite 5, at
// level 2 or level 40), the ogre camps and zombies a level curve of their own (77 at level 20), quest monsters 15-70,
// mini-bosses 12, dungeon bosses 30, while every level from 10 on needs 160 (gameWorldConfig.jsx XP_TABLE).
// Now: a kill is worth a share of the XP the monster's own level needs, so a level takes about the same number of
// kills at any level (KILL_XP_RULES.killsPerLevel of same-level normal monsters), times the monster's tier in
// kills (an elite is worth three), with a level-gap rule: more for a monster above you, less for one far below.
//
// Pure: the level curve is passed in (gameWorldConfig.jsx xpForLevel; Infinity at the level cap).
export const KILL_XP_RULES = Object.freeze({
  killsPerLevel: 10, // same-level normal monsters to fill a level
  tierKills: Object.freeze({ normal: 1, champion: 2, elite: 3, miniBoss: 8, caveBoss: 15, gateBoss: 25, worldBoss: 60 }),
  abovePerLevel: 0.05, aboveMax: 3, // +50% at ten levels, +100% at twenty, bounded
  belowGrace: 3, belowPerLevel: 0.15, belowMin: 0.1, // more than 3 levels below you: -15% a level, down to 10%
});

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
  const finisher = execution === true ? 1.25 : headshot === true ? 1.15 : 1;
  const chain = 1 + Math.min(5, Math.max(0, Math.floor(Number(chainCount) || 1) - 1)) * 0.03;
  return Math.max(1, Math.round(base * kills * killXpGapFactor(level, playerLevel, rules) * finisher * chain));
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
