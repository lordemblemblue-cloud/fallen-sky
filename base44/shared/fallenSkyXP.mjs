// Fallen Sky PvE leveling curve. Integer XP, no exponential late-game runaway.
// At cap, callers expose Infinity (client) or null (server).
export function xpRequirement(level) {
  if (!Number.isSafeInteger(level) || level < 1) throw new RangeError('Invalid character level');
  const n = level - 1;
  return 100 + 10 * n + Math.floor(n * n / 2);
}

// Difficulty is applied once to monster XP using the receiving hero's level.
// Keep the saved XP thresholds unchanged: recalculating historical totals
// against a new requirement curve could silently de-level existing characters.
export const FALLEN_SKY_LEVEL_DIFFICULTY = Object.freeze([
  Object.freeze({ min: 1, max: 89, divisorStart: 1, divisorEnd: 1.2 }),
  Object.freeze({ min: 90, max: 134, divisorStart: 1.56, divisorEnd: 1.56 }),
  Object.freeze({ min: 135, max: 154, divisorStart: 2.028, divisorEnd: 2.028 }),
  Object.freeze({ min: 155, max: 200, divisorStart: 2.6364, divisorEnd: 2.6364 }),
]);

export function monsterXpDifficulty(level) {
  if (!Number.isSafeInteger(level) || level < 1 || level > 200) throw new RangeError('Invalid character level');
  const tier = FALLEN_SKY_LEVEL_DIFFICULTY.find(t => level <= t.max);
  return tier.divisorStart + (tier.divisorEnd - tier.divisorStart) * (level - tier.min) / (tier.max - tier.min);
}

export function applyMonsterXpDifficulty(reward, playerLevel) {
  if (!Number.isFinite(reward) || reward < 0) throw new RangeError('Invalid monster XP');
  if (reward === 0) return 0;
  return Math.max(1, Math.round(reward / monsterXpDifficulty(playerLevel)));
}
