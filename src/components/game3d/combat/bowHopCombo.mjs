// The bow combo's hops (owner, 2026-11-29; docs/game3d/BOW_SPIRIT_20261128.md "The hop combo"). Pure maths and timing:
// no three.js, no DOM. The values are combat/BowCinematicRules.mjs's (BOW_CINEMATIC.hop, and the hop's travel time
// timing.directionalDisplacementMs).
//
// The owner's words: "they'll end up at a 90 degrees angle from the right or left, back right or left. I'll say back,
// upper right, left, like you climbing up a ladder backwards ... It's kind of like a combo that can go around the enemy
// doing lots of damage, but the camera will follow you as well". Asked who moves: "Me and my spirits" ("You move
// around and up the enemy, and spirit versions of you appear along the way and shoot too").
//
// Positions are { x, y, z } (y up, metres); directions on the ground { x, z }; + bearings turn toward the left (the
// conventions of combat/bowManifestation.mjs, whose ring maths these reuse).
import { BOW_CINEMATIC } from './BowCinematicRules.mjs';
import { manifestationRing, turnDirection, yawFacing } from './bowManifestation.mjs';

const finitePoint = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.z);
const copy = (p) => ({ x: Number(p?.x) || 0, y: Number.isFinite(p?.y) ? p.y : 0, z: Number(p?.z) || 0 });

/** The direction of hop `index` (0-based), in degrees from the line toward the target; the list repeats. */
export function hopBearing(index, config = BOW_CINEMATIC) {
  const list = config.hop.bearingsDeg;
  const n = list.length;
  return list[((Math.trunc(Number(index) || 0) % n) + n) % n];
}

/**
 * Where hop `index` from `origin` (the hero, wherever they are now) should end before any collision is considered:
 * { desired, direction, distance, bearingDeg, face, yaw }. The line toward the target is the one the spirits use: a
 * lock-on or what the reticle covers; with no target the reticle's aim point (the owner's "Ring toward crosshair");
 * else the camera's forward. `desired` keeps the origin's height (the sweep finds the ground under it).
 */
export function planBowHop({ origin, target = null, aimPoint = null, aimDirection = null, index = 0, config = BOW_CINEMATIC } = {}) {
  const from = copy(origin);
  const ring = manifestationRing({ origin: from, target, aimPoint, aimDirection, config, around: 'hero' });
  const bearingDeg = hopBearing(index, config);
  const direction = turnDirection(ring.reference, bearingDeg);
  const distance = Math.max(0, Number(config.hop.distanceMeters) || 0);
  const desired = { x: from.x + direction.x * distance, y: from.y, z: from.z + direction.z * distance };
  return { desired, direction, distance, bearingDeg, face: ring.face, yaw: yawFacing(desired, ring.face) };
}

// The studio's clips for the hops (weapons/weaponComboClips.js; made for both bodies on 2026-11-29): a hop of each side,
// the shot in the air that follows a hop, and the spin shot. The spin shot turns the body once round to the left
// (counter-clockwise seen from above), so it stands in only for a full turn to the left.
export const BOW_HOP_CLIPS = Object.freeze({ back: 'bowHopBack', right: 'bowHopUpRight', left: 'bowHopUpLeft',
  shot: 'bowAirRelease', spin: 'bowSpinShot' });
export const BOW_SPIN_SHOT_DEG = 360;

/**
 * The clip a hop plays, or null for the plain shot (the quick shot, as before the clips):
 * - the spin shot, when this hop's turn (`spinDeg`, signed: + to the left) is the clip's own full turn to the left;
 * - else the hop of its side, by its bearing (+ to the left, any turn): back from 135° either way, right from -45° to
 *   -135°, left from 45° to 135°; a hop straight ahead has none. It needs the shot in the air that follows it.
 * Only with config.hop.clips, only in the air (`aloft`: the jump lifted the hero, or they were already up: on the ground
 * the airborne clips do not fit), and only when `hasClip(state)` says the body has every clip that takes.
 */
export function bowHopClip({ bearingDeg = 0, spinDeg = 0, aloft = false, hasClip = () => false, config = BOW_CINEMATIC } = {}) {
  if (!config.hop?.clips || !aloft || typeof hasClip !== 'function') return null;
  if (Number(spinDeg) === BOW_SPIN_SHOT_DEG && hasClip(BOW_HOP_CLIPS.spin)) return BOW_HOP_CLIPS.spin;
  const b = ((((Number(bearingDeg) || 0) % 360) + 540) % 360) - 180; // -180 .. 180
  const side = Math.abs(b) >= 135 ? BOW_HOP_CLIPS.back : b <= -45 ? BOW_HOP_CLIPS.right : b >= 45 ? BOW_HOP_CLIPS.left : null;
  return side && hasClip(side) && hasClip(BOW_HOP_CLIPS.shot) ? side : null;
}

/** How far along its hop the hero is after `elapsed` of `seconds`: a smoothstep, as the blink's travel. */
export function hopTravelShare(elapsed, seconds) {
  if (!(seconds > 0)) return 1;
  const u = Math.max(0, Math.min(1, (Number(elapsed) || 0) / seconds));
  return u * u * (3 - 2 * u);
}

/**
 * One hop in flight. start({ from, to, seconds, lifted }) when the shot is taken; update(dt) every frame returns null
 * while idle, else { x, y, z, lifted, done }: where the hero is now along the cleared line (`lifted`: the jump physics
 * carries the height, so the world sets x and z only). cancel() ends it where the hero is; isActive().
 */
export function createBowHopFlight() {
  let move = null; // { from, to, seconds, elapsed, lifted }
  return {
    start({ from, to, seconds = 0.15, lifted = false } = {}) {
      if (!finitePoint(from) || !finitePoint(to)) { move = null; return false; }
      move = { from: copy(from), to: copy(to), seconds: Math.max(0, Number(seconds) || 0), elapsed: 0, lifted: !!lifted };
      return true;
    },
    update(dt) {
      if (!move) return null;
      move.elapsed += Number.isFinite(dt) ? Math.max(0, dt) : 0;
      const share = hopTravelShare(move.elapsed, move.seconds);
      const done = move.elapsed >= move.seconds;
      const { from, to, lifted } = move;
      const at = done ? { ...to } : {
        x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, z: from.z + (to.z - from.z) * share,
      };
      if (done) move = null;
      return { ...at, lifted, done };
    },
    cancel() { move = null; },
    isActive: () => !!move,
  };
}
