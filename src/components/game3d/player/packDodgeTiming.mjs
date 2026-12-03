// Fast, fluid dodges from the retargeted Archer and Dagger packs (owner 2026-12-01: "Make sure all the dodge animations ...
// in both the air and on the ground works perfectly. Make sure it's fast and fluid"). docs/game3d/UNREAL_COMBOS_20261201.md,
// slice 5.
//
// The world plays the pack's dodge for the weapon in hand, direction and ground or air (GameWorld3D findWeaponDodgeAction).
// Before this, a ground dodge played its whole 1.68 s clip, and the body travelled from 5% to 82% of it, a guessed 3-3.6 m,
// so it kept sliding after the roll had ended. Each dodge here starts at its first motion, plays so that the hero is back
// in control after `seconds`, travels only while the clip travels and as far as it does, and its tail (the slow getting
// up) is cut: the stride or stance blends in from there.
//
// Times are in the clip's seconds, measured 2026-12-02 on both fused bodies (the hips' travel over the ground, 5% to 95%;
// back up = the hips within 4 cm of their final height after their lowest point). The bodies agree on every time; the
// distance is their mean (the female body travels about 4% less). Pure data and arithmetic: no clock, no three.js.

export const PACK_DODGE_FEEL = Object.freeze({
  enabled: true,
  // the hero is back in control this long after the press (seconds): ground and air
  seconds: Object.freeze({ ground: 0.6, air: 0.45 }),
  // the clip starts this long before its travel begins (the wind-up before it is skipped)
  lead: 0.05,
  // the slowest and fastest a dodge may play (a time scale on the clip)
  minScale: 1, maxScale: 2.6,
  // share of the measured distance the body travels
  distanceScale: 1,
});

const T = (start, end, up, distance) => Object.freeze({ start, end, up, distance });

// '<pack>|<pack folder>|<direction>': the measured travel window, the moment the body is back up, the distance (m)
export const PACK_DODGE_TIMING = Object.freeze({
  'Archer|01_Dodge|backward': T(0.167, 0.95, 1.283, 3.54),
  'Archer|01_Dodge|backwardLeft': T(0.15, 0.933, 1.283, 3.54),
  'Archer|01_Dodge|backwardRight': T(0.167, 0.95, 1.283, 3.54),
  'Archer|01_Dodge|forward': T(0.217, 0.967, 1.283, 3.54),
  'Archer|01_Dodge|forwardLeft': T(0.217, 0.95, 1.283, 3.54),
  'Archer|01_Dodge|forwardRight': T(0.217, 0.967, 1.283, 3.54),
  'Archer|01_Dodge|left': T(0.233, 0.9, 1.283, 3.54),
  'Archer|01_Dodge|right': T(0.233, 0.933, 1.283, 3.54),
  'Archer|02_Dodge_Combat|backward': T(0.167, 0.95, 1.283, 3.54),
  'Archer|02_Dodge_Combat|backwardLeft': T(0.15, 0.933, 1.283, 3.54),
  'Archer|02_Dodge_Combat|backwardRight': T(0.167, 0.95, 1.283, 3.54),
  'Archer|02_Dodge_Combat|forward': T(0.217, 0.967, 1.283, 3.54),
  'Archer|02_Dodge_Combat|forwardLeft': T(0.217, 0.95, 1.283, 3.54),
  'Archer|02_Dodge_Combat|forwardRight': T(0.217, 0.967, 1.283, 3.54),
  'Archer|02_Dodge_Combat|left': T(0.233, 0.9, 1.283, 3.54),
  'Archer|02_Dodge_Combat|right': T(0.233, 0.933, 1.283, 3.54),
  'Archer|03_Dodge_Air|backward': T(0.133, 0.8, 0.85, 3.37),
  'Archer|03_Dodge_Air|backwardLeft': T(0.133, 0.8, 0.85, 3.37),
  'Archer|03_Dodge_Air|backwardRight': T(0.133, 0.8, 0.85, 3.37),
  'Archer|03_Dodge_Air|forward': T(0.217, 0.817, 0.733, 3.37),
  'Archer|03_Dodge_Air|forwardLeft': T(0.217, 0.8, 0.733, 3.37),
  'Archer|03_Dodge_Air|forwardRight': T(0.217, 0.8, 0.733, 3.37),
  'Archer|03_Dodge_Air|left': T(0.217, 0.817, 0.817, 3.37),
  'Archer|03_Dodge_Air|right': T(0.233, 0.8, 0.85, 3.37),
  'Archer|04_Dodge_Air_Combat|backward': T(0.133, 0.8, 0.85, 3.37),
  'Archer|04_Dodge_Air_Combat|backwardLeft': T(0.133, 0.8, 0.85, 3.37),
  'Archer|04_Dodge_Air_Combat|backwardRight': T(0.133, 0.8, 0.85, 3.37),
  'Archer|04_Dodge_Air_Combat|forward': T(0.217, 0.817, 0.733, 3.37),
  'Archer|04_Dodge_Air_Combat|forwardLeft': T(0.217, 0.8, 0.733, 3.37),
  'Archer|04_Dodge_Air_Combat|forwardRight': T(0.217, 0.8, 0.733, 3.37),
  'Archer|04_Dodge_Air_Combat|left': T(0.217, 0.817, 0.817, 3.37),
  'Archer|04_Dodge_Air_Combat|right': T(0.233, 0.8, 0.85, 3.37),
  'Dagger|01_Dodge|backward': T(0.233, 0.9, 1.467, 2.37),
  'Dagger|01_Dodge|backwardLeft': T(0.25, 0.883, 1.467, 2.37),
  'Dagger|01_Dodge|backwardRight': T(0.25, 0.9, 1.467, 2.37),
  'Dagger|01_Dodge|forward': T(0.217, 0.967, 1.283, 3.54),
  'Dagger|01_Dodge|forwardLeft': T(0.217, 0.95, 1.283, 3.54),
  'Dagger|01_Dodge|forwardRight': T(0.217, 0.967, 1.283, 3.54),
  'Dagger|01_Dodge|left': T(0.317, 0.867, 1.467, 2.37),
  'Dagger|01_Dodge|right': T(0.283, 0.883, 1.467, 2.37),
  'Dagger|02_Dodge_Combat|backward': T(0.233, 0.917, 1.217, 2.37),
  'Dagger|02_Dodge_Combat|backwardLeft': T(0.267, 0.917, 1.217, 2.37),
  'Dagger|02_Dodge_Combat|backwardRight': T(0.2, 0.9, 1.217, 2.37),
  'Dagger|02_Dodge_Combat|forward': T(0.217, 0.867, 1.5, 3.54),
  'Dagger|02_Dodge_Combat|forwardLeft': T(0.217, 0.883, 1.5, 3.54),
  'Dagger|02_Dodge_Combat|forwardRight': T(0.217, 0.883, 1.5, 3.54),
  'Dagger|02_Dodge_Combat|left': T(0.35, 0.9, 1.217, 2.37),
  'Dagger|02_Dodge_Combat|right': T(0.233, 0.85, 1.217, 2.37),
  'Dagger|03_Dodge_Air|backward': T(0.167, 0.883, 0.883, 2.37),
  'Dagger|03_Dodge_Air|backwardLeft': T(0.15, 0.883, 0.883, 2.37),
  'Dagger|03_Dodge_Air|backwardRight': T(0.167, 0.883, 0.883, 2.37),
  'Dagger|03_Dodge_Air|forward': T(0.133, 0.8, 0.767, 3.46),
  'Dagger|03_Dodge_Air|forwardLeft': T(0.133, 0.8, 0.767, 3.46),
  'Dagger|03_Dodge_Air|forwardRight': T(0.133, 0.8, 0.767, 3.46),
  'Dagger|03_Dodge_Air|left': T(0.317, 0.833, 0.867, 2.37),
  'Dagger|03_Dodge_Air|right': T(0.283, 0.867, 0.85, 2.35),
  'Dagger|04_Dodge_Air_Combat|backward': T(0.167, 0.883, 0.883, 2.37),
  'Dagger|04_Dodge_Air_Combat|backwardLeft': T(0.15, 0.883, 0.883, 2.37),
  'Dagger|04_Dodge_Air_Combat|backwardRight': T(0.167, 0.883, 0.883, 2.37),
  'Dagger|04_Dodge_Air_Combat|forward': T(0.133, 0.8, 0.767, 3.46),
  'Dagger|04_Dodge_Air_Combat|forwardLeft': T(0.133, 0.8, 0.767, 3.46),
  'Dagger|04_Dodge_Air_Combat|forwardRight': T(0.133, 0.8, 0.767, 3.46),
  'Dagger|04_Dodge_Air_Combat|left': T(0.317, 0.833, 0.867, 2.37),
  'Dagger|04_Dodge_Air_Combat|right': T(0.283, 0.867, 0.85, 2.35),
});

/** The measured timing of a pack dodge clip (its userData from the animation library), or null. */
export function packDodgeTiming(clipData) {
  if (!clipData?.weaponDodge || clipData.dodgeTransition) return null;
  const key = `${clipData.dodgePack}|${clipData.dodgeGroup}|${clipData.dodgeDirection}`;
  return Object.prototype.hasOwnProperty.call(PACK_DODGE_TIMING, key) ? PACK_DODGE_TIMING[key] : null;
}

/**
 * How to play a pack dodge fast: { startAt (clip s), timeScale, duration (s until control returns), distance (m),
 * travel: { start, end } as shares of that duration (player/dodgeMoves.js dodgeTravelShare) }, or null (no timing, or off).
 * airborne: the jump's air (its own feel).
 */
export function packDodgePlan(clipData, { airborne = false, config = PACK_DODGE_FEEL } = {}) {
  const timing = config.enabled ? packDodgeTiming(clipData) : null;
  if (!timing) return null;
  const startAt = Math.max(0, timing.start - config.lead);
  const seconds = airborne ? config.seconds.air : config.seconds.ground;
  const timeScale = Math.min(config.maxScale, Math.max(config.minScale, (timing.up - startAt) / seconds));
  const duration = (timing.up - startAt) / timeScale;
  const share = (t) => Math.max(0, Math.min(1, (t - startAt) / timeScale / duration));
  return { startAt, timeScale, duration, distance: timing.distance * config.distanceScale,
    travel: { start: share(timing.start), end: share(timing.end) } };
}
