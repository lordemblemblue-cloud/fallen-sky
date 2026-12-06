// Combat Foundation 2.2. Sound choices are presentation only.
// Custom skill audio already plays in skillSoundEffects at cast/hit times;
// do not layer an unrelated generic swing on top of those authored cues.
export const AUTHORED_SKILL_SOUNDS = new Set([
  'sword_triple_slash', 'ranged_double_shot',
]);

// Each weapon has its own swing (2026-12-05): the sword, the daggers, the bow's release; other melee weapons use
// the generic melee swing. `family` is the held weapon's family (sword, dual_blades, bow, sky, ...).
const SWING_BY_FAMILY = Object.freeze({ sword: 'player_sword_swing', dual_blades: 'player_dagger_swing' });
const CUT_BY_FAMILY = Object.freeze({ sword: 'player_sword_cut', dual_blades: 'player_dagger_cut', bow: 'player_arrow_hit' });

export function selectCombatSwingSound({ weaponPath = 'melee', family = null, skillId = null, hasSound = () => false } = {}) {
  if (AUTHORED_SKILL_SOUNDS.has(skillId)) return null;
  const chain = weaponPath === 'ranged' ? ['player_ranged_release']
    : [SWING_BY_FAMILY[family], 'player_melee_swing'].filter(Boolean);
  for (const key of chain) if (hasSound(key)) return key;
  return hasSound('player_attack') ? 'player_attack' : null;
}

// The melee combo animates consecutive skill hits as MELEE_ATTACK,
// MELEE_COMBO_2 and MELEE_COMBO_3 (hitIndex % 3). The third swing of each
// cycle gets the finisher layer on top of its normal swing. Ranged shots,
// mount soul echoes and authored skill tracks are left alone.
export const COMBO_FINISHER_HIT_INDEX = 2;

export function selectComboFinisherSound({
  weaponPath = 'melee', skillId = null, hitIndex = 0, soulEcho = false, hasSound = () => false,
} = {}) {
  if (weaponPath === 'ranged' || soulEcho || AUTHORED_SKILL_SOUNDS.has(skillId)) return null;
  const index = Number(hitIndex);
  if (!Number.isInteger(index) || index < 0 || index % 3 !== COMBO_FINISHER_HIT_INDEX) return null;
  return hasSound('combo_finisher') ? 'combo_finisher' : null;
}

// Called at the actual resolved contact frame. Misses have no contact sound.
// The held weapon's own cut (a sword, a dagger, an arrow) is the contact sound when it has one; else the generic
// enemy impacts as before. A critical or lethal blow keeps the owner's heavy impact when there is one (2026-12-05).
export function selectCombatImpactSound({ kind = 'normal', family = null, hasSound = () => false } = {}) {
  if (kind === 'miss') return null;
  const heavy = kind === 'lethal' ? 'enemy_lethal_hit' : kind === 'critical' ? 'enemy_critical_hit' : null;
  if (heavy && hasSound(heavy)) return heavy;
  const cut = CUT_BY_FAMILY[family];
  if (cut && hasSound(cut)) return cut;
  const preferred = kind === 'lethal' ? 'enemy_lethal_hit'
    : kind === 'critical' ? 'enemy_critical_hit'
    : 'enemy_hit';
  if (hasSound(preferred)) return preferred;
  return hasSound('enemy_hit') ? 'enemy_hit' : null;
}
