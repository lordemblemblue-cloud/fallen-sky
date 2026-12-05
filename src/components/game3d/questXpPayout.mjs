// Quest experience: the level and XP a character has after a quest reward is added.
// The same arithmetic the quest claim handler in GameWorld3D.jsx has always done (add, then climb the curve),
// as one function so NPC quests and the story's chapters are paid the same way and the sum can be tested.
// Pure: the curve is passed in (gameWorldConfig.jsx xpForLevel, which returns Infinity at the level cap).

/**
 * `level`, `xp`: where the character is. `gained`: the reward. `xpForLevel(level)`: XP needed to leave a level.
 * Returns { newLevel, newXP, levelsGained, xpForNext }. A reward never takes a level away and a curve step
 * that is not a positive number ends the climb (no endless loop on bad data).
 */
export function addQuestExperience({ level, xp, gained, xpForLevel } = {}) {
  let newLevel = Math.max(1, Math.floor(Number(level) || 1));
  let newXP = Math.max(0, Number(xp) || 0) + Math.max(0, Number(gained) || 0);
  const need = (l) => Number(typeof xpForLevel === 'function' ? xpForLevel(l) : NaN);
  let needed = need(newLevel);
  let levelsGained = 0;
  while (Number.isFinite(needed) && needed > 0 && newXP >= needed) {
    newXP -= needed;
    newLevel += 1;
    levelsGained += 1;
    needed = need(newLevel);
  }
  return { newLevel, newXP, levelsGained, xpForNext: needed };
}
