// The blink dodge in the jump's air (owner 2026-11-29: dodging while jumping).
//
// The blink (player/game3dBlinkDodge.mjs) was refused in the air, as the dodges it replaced were, and the bow's hop
// hook kept that rule for the hover and the hops. The owner wants the dodge in the jumps. So in a jump, a hover or one
// of the bow's hops the blink is granted as on the ground: the same double tap, direction by the body, reach, stamina,
// invulnerability and look. The unseen hero is carried across at their own height and the jump flies on: the blink
// does not stop it, restart it or put the hero on the ground, and the jump lands as it would have.
//
// Where it may go:
//   - walls, trunks, rails and the map's edge stop it, as on the ground (the world's own mover);
//   - a drop does not: the hero is in the air;
//   - ground the jump may not land on ends it (the jump's reach rule, player/jumpHover.mjs jumpMoveBlocked, which the
//     world's mover applies in the jump's air): ground more than a step above the feet, or more than the jump's reach
//     above the ground it took off from;
//   - never over a place with no ground under it.
// The probe walks the line at the LOWEST height the feet will have while the blink lasts, so those rules hold at every
// moment of it. A hero about to touch down inside the blink's time gets the ground's blink, with the ground's rules.
//
// Rules and maths only: no three.js, no DOM. GameWorld3D supplies the mover and the ground.
import { JUMP } from './jumpHover.mjs';
import { BLINK_DODGE, planBlinkDestination } from './game3dBlinkDodge.mjs';

const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/**
 * The feet's height (world y) over one blink in the jump's air.
 *   feetY      where the feet are now
 *   groundY    the ground under them now
 *   velocityY  the jump's vertical speed now (m/s, + up)
 *   hovering   the hover holds: a slow steady sink instead of gravity
 *   seconds    how long the hero is unseen
 * Returns { endY, lowestY, landsInside }:
 *   endY         where the feet are when the hero reappears (the far end of the trail)
 *   lowestY      the lowest they get on the way. It assumes gravity alone, which a hover only betters, so it is never
 *                above the truth
 *   landsInside  gravity alone would put them on the ground before the blink is over
 */
export function airBlinkHeights({ feetY, groundY, velocityY = 0, hovering = false, seconds = BLINK_DODGE.vanishSeconds } = {}, jump = JUMP) {
  const y0 = num(feetY);
  const floor = Math.min(num(groundY, y0), y0);
  const t = Math.max(0, num(seconds));
  const v = Math.max(-jump.terminalFall, num(velocityY));
  const byGravity = y0 + v * t - 0.5 * jump.gravity * t * t;
  const end = hovering ? y0 + v * t : byGravity;
  return {
    endY: Math.max(floor, end),
    lowestY: Math.max(floor, Math.min(y0, byGravity)),
    landsInside: byGravity <= floor + 1e-6,
  };
}

/**
 * The flight of a blink that starts now, from the controller's air state (playerAnim.getAirState()): null on the
 * ground, in a ledge fall or in Halo flight (the blink is then the ground's, as before), and null for a jump about to
 * touch down inside the blink's time; else the heights above.
 */
export function airBlinkFlight(air, from, seconds = BLINK_DODGE.vanishSeconds) {
  if (!air?.jumping) return null;
  const feetY = num(from?.y);
  const heights = airBlinkHeights({ feetY, groundY: feetY - Math.max(0, num(air.heightAboveGround)),
    velocityY: num(air.velocityY), hovering: !!air.hovering, seconds });
  return heights.landsInside ? null : heights;
}

/**
 * Where a blink in the jump's air ends: the far end of the longest clear run along `dir` at the feet's lowest height.
 * The world walks an unseen probe along the line at that height, a step at a time, through the same mover the hero
 * moves through in the air (walls, rails, bounds, and the jump's reach rule), and reports where each step came to rest
 * and the ground under it:
 *
 *   probe({ x, y, z }, { x, z })   ->   { x, z, ground }   (ground null: none there); null: the move is refused
 *
 * Returns { x, y, z, travelled, blocked }: y is the feet's height when the hero reappears; blocked is null for a full
 * run, else 'wall' (a wall, a rail, a bound, or ground the jump may not land on) | 'no-ground'.
 */
export function planAirBlink({ from, dir, distance = BLINK_DODGE.distance, step = BLINK_DODGE.sweepStep, heights, probe } = {}) {
  const feetY = num(heights?.lowestY, num(from?.y));
  const stepTo = (cur, to) => {
    const got = typeof probe === 'function' ? probe({ x: cur.x, y: feetY, z: cur.z }, to) : null;
    if (!got) return null;
    // the height never changes along the line: a drop is flown over; no ground at all ends the run
    return { x: got.x, z: got.z, y: Number.isFinite(got.ground) ? feetY : null };
  };
  const spot = planBlinkDestination({ from: { x: num(from?.x), y: feetY, z: num(from?.z) }, dir, distance, step,
    maxStepUp: Infinity, maxStepDown: Infinity, stepTo });
  return { x: spot.x, y: num(heights?.endY, feetY), z: spot.z, travelled: spot.travelled, blocked: spot.blocked };
}
