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
import { manifestationRing, turnDirection, yawFacing, groundDirection } from './bowManifestation.mjs';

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

// Owner-approved dance: a diagonal retreat followed by two continuous flank arcs.
// WASD overrides automatic movement in camera space; no attack changes vertical velocity.
export function bowDanceInput(keys = {}, basis = {}) {
  const forward = Number(!!keys.w) - Number(!!keys.s);
  const right = Number(!!keys.d) - Number(!!keys.a);
  const x = forward * (basis.forward?.x || 0) + right * (basis.right?.x || 0);
  const z = forward * (basis.forward?.z || 0) + right * (basis.right?.z || 0);
  const length = Math.hypot(x, z);
  return length > 1e-6 ? { x: x / length, z: z / length } : null;
}

export function planBowDance({ origin, target = null, aimPoint = null, aimDirection = null, steer = null,
  index = 0, config = BOW_CINEMATIC } = {}) {
  const from = copy(origin);
  const ring = manifestationRing({ origin: from, target, aimPoint, aimDirection, config, around: 'hero' });
  const max = Math.min(3.5, Math.max(0, Number(config.hop.distanceMeters) || 0));
  const automatic = hopBearing(index, config);
  const side = Math.sign(hopBearing(1, config)) || 1;
  const controlled = groundDirection({ x: 0, z: 0 }, steer);
  const first = index % Math.max(1, config.sequence.standardLength || 3) === 0;
  const orbit = !controlled && !first && finitePoint(target) && Math.abs(automatic) === 90;
  const bearing = first && Math.abs(automatic) === 180 ? side * 135 : orbit ? side * 90 : automatic;
  const direction = controlled || turnDirection(ring.reference, bearing);
  const bearingDeg = Math.atan2(direction.x * ring.reference.z - direction.z * ring.reference.x,
    direction.x * ring.reference.x + direction.z * ring.reference.z) * 180 / Math.PI;
  const points = [];
  const radius = finitePoint(target) ? Math.hypot(from.x - target.x, from.z - target.z) : 0;
  const count = Math.max(1, Math.ceil(max / 0.25));
  // An orbit preserves radius and is limited by arc length, not just its endpoint chord.
  const curved = orbit && radius >= 0.75;
  const sweepDeg = curved ? -side * Math.min(75, max / radius * 180 / Math.PI) : 0;
  for (let i = 1; i <= count; i++) {
    const u = i / count;
    const radial = curved ? turnDirection({ x: from.x - target.x, z: from.z - target.z }, sweepDeg * u) : null;
    points.push(curved ? { x: target.x + radial.x, y: from.y, z: target.z + radial.z }
      : { x: from.x + direction.x * max * u, y: from.y, z: from.z + direction.z * max * u });
  }
  return { points, desired: points.at(-1), bearingDeg, spinBearing: controlled ? bearingDeg : automatic,
    face: ring.face, distance: max, curved, controlled: !!controlled };
}

// Sweep the actual polyline, never only its destination. Stop at the first blocked
// segment or enemy boundary; do not redirect through a wall or spend extra reach.
export function validateBowDancePath({ from, plan, sweep, clear = () => true } = {}) {
  const points = [copy(from)];
  let blocked = null, travelled = 0;
  for (const goal of plan.points) {
    const prev = points.at(-1);
    const dir = groundDirection(prev, goal);
    const distance = Math.min(Math.hypot(goal.x - prev.x, goal.z - prev.z), plan.distance - travelled);
    if (!dir || distance <= 1e-6) continue;
    const next = sweep?.(prev, dir, distance);
    if (!next || !finitePoint(next) || !Number.isFinite(next.y)) { blocked = 'wall'; break; }
    const length = Math.hypot(next.x - prev.x, next.z - prev.z);
    if (length > plan.distance - travelled + 1e-6) { blocked = 'reach'; break; }
    if (!clear(next)) { blocked = 'body'; break; }
    if (length > 1e-6) { points.push(copy(next)); travelled += length; }
    if (next.blocked || length < distance * 0.95) { blocked = next.blocked || 'wall'; break; }
  }
  return { points, end: points.at(-1), blocked, travelled };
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
    start({ from, to, path = null, seconds = 0.15, lifted = false } = {}) {
      if (!finitePoint(from) || !finitePoint(to)) { move = null; return false; }
      const points = Array.isArray(path) && path.length > 1 ? path.map(copy) : [copy(from), copy(to)];
      const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z));
      move = { points, lengths, total: lengths.reduce((a, b) => a + b, 0), from: copy(from), to: copy(to), seconds: Math.max(0, Number(seconds) || 0), elapsed: 0, lifted: !!lifted };
      return true;
    },
    update(dt) {
      if (!move) return null;
      move.elapsed += Number.isFinite(dt) ? Math.max(0, dt) : 0;
      const share = hopTravelShare(move.elapsed, move.seconds);
      const done = move.elapsed >= move.seconds;
      const { from, to, lifted, points, lengths, total } = move;
      let at = { ...to };
      if (!done && total > 1e-6) {
        let remaining = total * share;
        let i = 0;
        while (i < lengths.length - 1 && remaining > lengths[i]) remaining -= lengths[i++];
        const a = points[i], b = points[i + 1];
        const u = lengths[i] > 1e-6 ? Math.min(1, remaining / lengths[i]) : 0;
        at = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u };
      } else if (!done) at = { ...from };
      if (done) move = null;
      return { ...at, lifted, done };
    },
    cancel() { move = null; },
    isActive: () => !!move,
  };
}
