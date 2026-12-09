// The three-weapon chain (owner request 2026-12-05: "we have 3 weapon you can alternate between weapon while doing combo
// to chain your different attack"). docs/game3d/WEAPON_CHAIN_COMBOS_20261205.md.
//
// weaponSwitchCombo.mjs carries a combo's running count between the bow and the daggers: a basic press with the other
// weapon, made while the chain is still open, plays the step that comes next in the count on the new weapon's chain.
// This module adds the third weapon to that rule, and smooths the swing that a switch brings in:
//
// - The count. The sword's basic chains (its three one-hand swings, and the three two-hand swings of its stance) carry
//   the count to and from the bow's and the daggers' chains. Sword 1, 2, then the bow: the bow's step 3; then the
//   daggers: their step 4; then the sword again: its step 5, which is its second swing (the count wraps to each chain's
//   own length, as it does inside one weapon). Between the bow and the daggers the answer is weaponSwitchCombo.mjs's own,
//   asked of its own function; the window is its window.
//
// - The blend. A swing of one weapon's chain that cuts in over a swing of another weapon's chain starts from a pose its
//   clip was not made to follow (a sword's follow-through, then a kneeling bow shot). Inside one weapon the next hit cuts
//   in over 0.06 s, which those clips are made for; across weapons that same cut snapped the whole body into the new
//   pose in four frames. The switched-in swing instead blends in over its own wind-up, eased at both ends. Only the
//   blend's weight changes: the clip, where it starts, its speed, its contact frame, its cancel point and its travel are
//   what they were.
//
// Pure: no clock, no three.js. The player controller keeps the chain and plays the blend.

import { SWITCH_COMBO_FAMILY, WEAPON_SWITCH_COMBO, switchCarry } from './weaponSwitchCombo.mjs';

export const WEAPON_CHAIN_COMBO = Object.freeze({
  // the sword's basic chains carry the count (false: the bow/dagger rule alone, as before 2026-12-05)
  sword: true,
  // A chain swing cutting in over another weapon's chain swing blends in for
  //   windUpShare of its wind-up (its start to its contact frame, at its speed), no longer than maxSeconds,
  //   and no shorter than minSeconds, so a swing whose contact comes almost at once is not snapped into;
  //   yet never so long that the swing would be less than about three quarters in at its contact
  //   (the blend then lasts wind-up / contactLead), and never under cutSeconds.
  // A wind-up of 0.143 s or more is fully in before its contact; down to 0.1 s it is fully in by the contact frame.
  switchIn: Object.freeze({
    enabled: true,
    windUpShare: 0.7,
    maxSeconds: 0.16,
    minSeconds: 0.1,
    // the latest point of the blend the contact may fall on (eased: 0.7 of the way is 0.78 of the weight)
    contactLead: 0.7,
    // the cut between two hits of one weapon (LunaDashboardPlayerController startWeaponCombo)
    cutSeconds: 0.06,
  }),
});

// The sword's basic chains: the one-hand swings and the two-hand stance's (player/weaponRightClick.mjs).
export const SWORD_CHAIN_FAMILY = Object.freeze({
  swordCombo: 'sword',
  swordTwoHand: 'sword',
});

// Every chain the count can pass between, by weapon.
export const CHAIN_COMBO_FAMILY = Object.freeze({ ...SWITCH_COMBO_FAMILY, ...SWORD_CHAIN_FAMILY });

// The weapon whose chain `kind` is, or null (a skill, a charge, a hop, a launcher: not a chain step).
export const chainWeapon = (kind) => CHAIN_COMBO_FAMILY[kind] || null;

/**
 * Whether a press of `kind` at `at` continues `chain` ({ kind, step, until }) on another weapon, and from which step.
 * Returns the number of steps already played (the new chain's index is that count, wrapped to its length), or null when
 * the press does not carry the count (same weapon, another kind of move, the window closed, or switching is off).
 */
export function chainCarry(chain, kind, at, { config = WEAPON_CHAIN_COMBO, switchConfig = WEAPON_SWITCH_COMBO } = {}) {
  // bow <-> daggers: the approved rule's own answer
  // Alternate light/heavy sections share a count without replacing the original
  // light-only authored choreography. Heavy after L/LL/LLL selects a different clip.
  const branchKinds = new Set(['daggerStab','daggerHeavy','daggerAirHeavy','bowHeavy','bowAirHeavy']);
  if (chain && chain.step>0 && at<=chain.until && chain.kind!==kind &&
      chainWeapon(chain.kind) && chainWeapon(chain.kind)===chainWeapon(kind) &&
      (branchKinds.has(chain.kind)||branchKinds.has(kind))) return chain.step;
  const approved = switchCarry(chain, kind, at, { config: switchConfig });
  if (approved !== null || !config.sword) return approved;
  if (!switchConfig.enabled || !chain || !chain.kind || !(chain.step > 0)) return null;
  const from = chainWeapon(chain.kind);
  const to = chainWeapon(kind);
  if (!from || !to || from === to || (from !== 'sword' && to !== 'sword')) return null;
  return at <= chain.until + switchConfig.graceSeconds ? chain.step : null;
}

/**
 * How a chain swing blends in when it cuts in over the swing on screen.
 *   from     the combo kind of the swing on screen     to       the incoming swing's kind
 *   hit      the incoming clip's contact frame (clip seconds; a clip that names none lands at once, as the controller
 *            reads it: the plain cut)
 *   startAt  where the incoming clip starts (clip seconds)       speed    its time scale
 * Returns { seconds, ease: true } when the two belong to different weapons' chains, else null (the caller's own cut).
 * seconds is real time.
 */
export function switchInBlend({ from, to, hit, startAt = 0, speed = 1 } = {}, { config = WEAPON_CHAIN_COMBO } = {}) {
  const rule = config.switchIn;
  if (!rule || !rule.enabled) return null;
  const a = chainWeapon(from);
  const b = chainWeapon(to);
  if (!a || !b || a === b) return null;
  const rate = Number(speed) > 0 ? Number(speed) : 1;
  const begin = Number.isFinite(Number(startAt)) ? Math.max(0, Number(startAt)) : 0;
  const windUp = Number.isFinite(hit) ? Math.max(0, hit - begin) / rate : 0;
  const shortest = Math.max(rule.cutSeconds, Math.min(rule.minSeconds, windUp / rule.contactLead));
  return { seconds: Math.max(shortest, Math.min(rule.maxSeconds, windUp * rule.windUpShare)), ease: true };
}

// The eased blend's weight for a linear 0..1 progress: no speed at either end (smoothstep).
export const easeBlend = (amount) => {
  const t = Math.min(1, Math.max(0, Number(amount) || 0));
  return t * t * (3 - 2 * t);
};
