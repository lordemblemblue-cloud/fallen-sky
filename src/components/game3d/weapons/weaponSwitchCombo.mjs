// Switching weapons mid-combo (owner request 2026-12-01: "when you're doing hits with your dagger, you can switch to the
// bow, and ... continue with the combo"). docs/game3d/UNREAL_COMBOS_20261201.md, slice 2.
//
// A combo keeps a running count of its steps. A basic press with the other weapon (daggers <-> bow), made while the chain
// is still open, does not start that weapon's chain over: it plays the step that comes next in the count, on the new
// weapon's chain. Daggers 1, 2, then the bow: the bow's step 3. The window is the chain's own grace plus `graceSeconds`,
// for the quick-switch key (Shift+1 / Shift+2) and the new weapon forming in the hand.
//
// Pure: no clock, no three.js. The player controller keeps the chain; Phantom Blade takes the carry as its first cut.

export const WEAPON_SWITCH_COMBO = Object.freeze({
  enabled: true,
  // added to the chain's grace (LunaDashboardPlayerController WEAPON_COMBO_CHAIN_GRACE_SECONDS) for a press with the
  // other weapon
  graceSeconds: 0.6,
});

// The combo kinds a switch carries between, by weapon: the retargeted packs' chains (weapons/unrealComboSegments.mjs)
// and Phantom Blade's cuts (its studio segments, or the dagger hooks it falls back to).
export const SWITCH_COMBO_FAMILY = Object.freeze({
  bowGround: 'bow',
  bowAir: 'bow',
  daggerAir: 'dagger',
  daggerPhantom: 'dagger',
  daggerLight: 'dagger',
  daggerStab: 'dagger', daggerHeavy: 'dagger', daggerAirHeavy: 'dagger',
  bowHeavy: 'bow', bowAirHeavy: 'bow',
});

export const switchFamily = (kind) => SWITCH_COMBO_FAMILY[kind] || null;

/**
 * Whether a press of `kind` at `at` continues `chain` ({ kind, step, until }) across a weapon switch, and from which step.
 * Returns the number of steps already played (the new chain's index is that count, wrapped to its length), or null when
 * the press is not a switch (same weapon, another kind of move, the window closed, or switching is off).
 */
export function switchCarry(chain, kind, at, { config = WEAPON_SWITCH_COMBO } = {}) {
  if (!config.enabled || !chain || !chain.kind || !(chain.step > 0)) return null;
  const from = switchFamily(chain.kind);
  const to = switchFamily(kind);
  if (!from || !to || from === to) return null;
  return at <= chain.until + config.graceSeconds ? chain.step : null;
}
