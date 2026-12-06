// Extra damage the player deals one particular target, carried on the target itself as `playerDamageBonusPct`.
// Owner, 2026-12-05: the first story dragon (M03, The Fractured Beast) takes 15 % more from the player
// (story/threads/threadsStoryRuntime.mjs STORY_DRAGONS, storyDragonEncounter.mjs).
// It is applied where a hit's damage lands on the target, after the hit is resolved (hit roll, crit, defence), so the
// number shown over the target is the number taken: the strike path (CombatSystem), bow shots at bosses
// (rogueAttackBridge), spells (magicWorldRuntime), companion abilities and the legacy targeted spells.
// A target without the field is untouched.

/** `amount` with the target's bonus added (unrounded; the caller rounds as it already did). */
export function withPlayerDamageBonus(target, amount) {
  const pct = Number(target?.playerDamageBonusPct);
  const n = Number(amount);
  if (!(pct > 0) || !Number.isFinite(n)) return amount;
  return (n * (100 + Math.min(pct, 500))) / 100;
}
