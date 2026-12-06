// ─── Buff Engine — Active Buff Lifecycle ───────────────────────────────
// Owns the ACTIVE_BUFF skills still in the game: the AXE Divine Reflection Guard and Divine Control Guard.
// The old buffs (Heaven's Riposte, AEGIS Shield, Decisive Blow, Focus, God's Deflection, Power Charge) are removed
// (owner 2026-12-05; skills/retiredSkills.mjs).
//
// State shape (singleton):
//   {
//     buffs: {
//       [skill_id]: {
//         skill_id, level, startedAt, expiresAt,
//         values: { ...computed numeric values for this cast }
//       }
//     }
//   }
//
// Subscribers get the full buffs map. Subscribe from HUD / damage layer.

import { getSkillById, scaleStat } from './skillRegistry';

const _listeners = new Set();
let _state = { buffs: {} };

const now = () => performance.now();
const emit = () => _listeners.forEach((fn) => fn(_state));

export function getBuffs() { return _state.buffs; }
export function subscribeBuffs(fn) {
  _listeners.add(fn);
  fn(_state);
  return () => _listeners.delete(fn);
}

/**
 * Activate a buff skill at the given level. Replaces any existing instance.
 * Returns the computed buff record.
 */
export function activateBuff(skill_id, level = 1, _ctx = {}) {
  const skill = getSkillById(skill_id);
  if (!skill || skill.skill_type !== 'ACTIVE_BUFF') return null;

  const startedAt = now();
  const expiresAt = startedAt + (skill.duration || 0) * 1000;

  // Compute per-skill values up front so the consumer never has to look back
  // at the skill registry to figure out what the buff means right now.
  const values = {};
  switch (skill_id) {
    case 'axe_anti_reflection':
      values.reflection_reduction_pct = scaleStat(skill, 'reflection_reduction_pct', level);
      break;
    case 'axe_control_protection':
      values.control_resist_pct = scaleStat(skill, 'control_resist_pct', level);
      break;
    default:
      break;
  }

  const record = {
    skill_id,
    level,
    startedAt,
    expiresAt,
    values,
  };

  _state = { buffs: { ..._state.buffs, [skill_id]: record } };
  emit();
  return record;
}

/** Remove a buff explicitly. */
export function clearBuff(skill_id) {
  if (!_state.buffs[skill_id]) return;
  const next = { ..._state.buffs };
  delete next[skill_id];
  _state = { buffs: next };
  emit();
}

/** Is the buff currently active? (not expired and present) */
export function isBuffActive(skill_id) {
  const b = _state.buffs[skill_id];
  return !!b && b.expiresAt > now();
}

/** Reduce reflected damage while Divine Reflection Guard is active. */
export function applyAXEReflectionProtection(reflectedDamage) {
  const b = _state.buffs.axe_anti_reflection;
  if (!b || b.expiresAt < now()) return Math.max(0, Number(reflectedDamage) || 0);
  const reduction = Math.max(0, Math.min(1, Number(b.values.reflection_reduction_pct || 0)));
  return Math.max(0, Math.round((Number(reflectedDamage) || 0) * (1 - reduction)));
}

/** Current stun/control resistance from Divine Control Guard, 0..1. */
export function getAXEControlResistance() {
  const b = _state.buffs.axe_control_protection;
  if (!b || b.expiresAt < now()) return 0;
  return Math.max(0, Math.min(1, Number(b.values.control_resist_pct || 0)));
}

export function rollAXEControlProtection() {
  return Math.random() < getAXEControlResistance();
}


/** Tick — drop expired buffs. Call every frame. */
export function tickBuffEngine() {
  const t = now();
  const next = {};
  let changed = false;
  for (const [id, b] of Object.entries(_state.buffs)) {
    if (b.expiresAt > t) next[id] = b;
    else changed = true;
  }
  if (changed) { _state = { buffs: next }; emit(); }
}