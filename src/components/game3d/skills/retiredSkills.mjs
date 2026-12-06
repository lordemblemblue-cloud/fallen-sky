// The old buff skills, removed from the game (owner, 2026-12-05: "old buff animations ... buff effects for some of
// the old skills. Those old skills need to be removed. The ones that were there before we did any work on the actual
// system"; asked, the owner chose to remove them). They came before the Arcana spells: when cast, the hero played a
// "power surge" gesture and the buff showed as flat 2D rings and glows drawn over the screen
// (PassiveSkillAuraEffects, also removed).
//
// Castable (skill registry): Heaven's Riposte, AEGIS Shield, Decisive Blow, Focus, God's Deflection and the AXE
// Power Charge. In the old skill catalogue and the loot table only (never castable, shown by the same overlays):
// Repulsion, Barrier, Heaven's Destruction, Haste and the loot-only Power Charge.
//
// Saved skill bars, learned-skill lists and bags drop these ids when they load, so no player keeps a dead slot.
export const RETIRED_SKILL_IDS = Object.freeze([
  'heavens_riposte', 'aegis_shield', 'decisive_blow', 'focus', 'gods_deflection', 'axe_power_charge',
  'repulsion', 'barrier_aura', 'heavens_destruction', 'haste', 'power_charge',
]);
const RETIRED = new Set(RETIRED_SKILL_IDS);

/** True for a retired skill id, or a slot entry ({ id }) that holds one. */
export function isRetiredSkill(entry) {
  const id = typeof entry === 'string' ? entry : entry && typeof entry === 'object' ? entry.id : null;
  return typeof id === 'string' && RETIRED.has(id);
}
