// What the Faded Ones HUD shows of the player's class: its four abilities (keys 1-4) with their cooldowns, the
// special and its meter, Veil Breach. Read from the native fighter the hangar fight runs; the same numbers the
// match HUD shows (client/DuelistGame.jsx), without the match.
import { classById } from '../../core/classes.mjs';
import { MOVES } from '../../core/moves.mjs';
import { moveFor } from '../../core/ranks.mjs';
import { levelFromXp } from '../../core/progression.mjs';
import { classProgressOf } from '../../client/prefs.mjs';

/** The class and level a player brings into the mission, from their saved prefs (classless when none is set). */
export function storyClassOf(prefs) {
  const def = classById(prefs?.classId);
  if (!def) return { classId: null, level: 1 };
  return { classId: def.id, level: levelFromXp(classProgressOf(prefs)[def.id] || 0).level };
}

/**
 * fighter: the native fighter (or null outside the fight); now: the fight's clock; idle: { classId, level } to
 * describe the class before the fight starts. Returns null for a classless fighter.
 */
export function kitView(fighter, now = 0, idle = null) {
  const def = classById(fighter ? fighter.classId : idle?.classId);
  if (!def) return null;
  const left = (id) => (fighter ? Math.max(0, (fighter.cooldowns?.[id] ?? 0) - now) : 0);
  return {
    classId: def.id, name: def.name, color: def.color, level: fighter ? fighter.level : idle?.level ?? 1, inFight: !!fighter,
    abilities: def.abilities.map((a, i) => ({ id: a.id, name: a.name, slot: i + 1, ready: left(a.id),
      total: (fighter ? moveFor(fighter, a.id) : MOVES[a.id])?.cooldown ?? 0, will: MOVES[a.id]?.will ?? 0 })),
    special: { id: def.special.id, name: def.special.name, cost: def.special.cost },
    meter: fighter && Number.isFinite(fighter.meter) ? fighter.meter : 0,
    breach: { ready: left('breach') },
    will: fighter ? fighter.vitals.will : null, maxWill: fighter ? fighter.vitals.max.will : null,
  };
}
