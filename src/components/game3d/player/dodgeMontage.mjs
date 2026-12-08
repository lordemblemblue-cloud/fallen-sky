// The dodge as a montage section of the player's animation (owner, 2026-12-07: "when you're dodging, you don't really
// go nowhere ... animations need to be put on a better timer with a animation montage, which it transitions to one
// animation to another, and possibly can mix two animations together ... if you're doing a combo and you want to
// dodge, you should be able to dodge out that combo ... double tap one of the dodge keys and dodge, and it seems like
// everything is flowing smoothly and working together").
//
// AGENTS.md protects the bow and dagger combo systems, their dodge-cancellation included; this is the owner's own,
// explicit request for that particular change. The combos' clips, their hits and their timings are unchanged: a dodge
// may now cut them at any moment (before, only after a swing's hit had landed), and the dodge itself travels clearly.
//
//   - travel: a dodge covers TRAVEL metres (it played the pack clip's measured reach, 2.4-3.5 m in 0.6 s: about what a
//     walk covers in that time, so it read as not moving). Along the clip's own travel window (packDodgeTiming.mjs);
//     at a steady speed otherwise, over the first SHARE of the clip, so the last of it is the settle and the clip's
//     end (which releases the hero) never cuts the travel short.
//   - cut: a dodge cuts an attack, a combo or a cast at any time (the swing then lands nothing; a hit already landed
//     stays). A hit reaction and death still win over it.
//   - blend: the dodge crossfades in from whatever was playing (the two poses mixed for BLEND seconds, eased), longer
//     when it cuts a swing, so the body flows out of the strike into the dodge instead of snapping.
// Pure data and arithmetic.

// Owner 2026-12-08: distance and actual average movement speed scale independently.
export const DODGE_DISTANCE_MULTIPLIER = 1.3;
export const DODGE_SPEED_MULTIPLIER = 1.5;
export const DODGE_DURATION_MULTIPLIER = DODGE_DISTANCE_MULTIPLIER / DODGE_SPEED_MULTIPLIER;
export const DODGE_MONTAGE = Object.freeze({
  travel: Object.freeze({ ground: Object.freeze({ min: 5, max: 6.2 }), air: Object.freeze({ min: 4.5, max: 5.5 }), scale: 1.6,
    share: 0.9, maxSeconds: 0.68 }),
  blend: Object.freeze({ in: 0.09, fromSwing: 0.13 }),
  // what a dodge may cut, at any moment (CorePlayerStateMachine's combat states)
  cuts: Object.freeze(['attack', 'combo', 'casting']),
  cutsSwingAnyTime: true,
});

/** How far a dodge travels (m) from its clip's measured reach. */
export function dodgeTravelDistance(measured, { airborne = false, config = DODGE_MONTAGE } = {}) {
  const band = airborne ? config.travel.air : config.travel.ground;
  if (!(Number.isFinite(measured) && measured > 0)) return band.min * DODGE_DISTANCE_MULTIPLIER;
  return Math.min(band.max, Math.max(band.min, measured * config.travel.scale)) * DODGE_DISTANCE_MULTIPLIER;
}

/** How long a steady-speed dodge travels (s) inside a clip of clipSeconds: its first SHARE, at most maxSeconds. */
export function dodgeDashSeconds(clipSeconds, config = DODGE_MONTAGE) {
  if (!(Number.isFinite(clipSeconds) && clipSeconds > 0)) return 0;
  return Math.min(config.travel.maxSeconds * DODGE_DURATION_MULTIPLIER, clipSeconds * config.travel.share);
}

/** May a dodge start over this combat state (CorePlayerStateMachine.current.combat)? */
export function dodgeMayCut(combatState, config = DODGE_MONTAGE) {
  return config.cuts.includes(combatState);
}

/** The crossfade into the dodge (s): longer out of a swing, so the two poses mix. */
export function dodgeBlendIn({ fromSwing = false } = {}, config = DODGE_MONTAGE) {
  return fromSwing ? config.blend.fromSwing : config.blend.in;
}
