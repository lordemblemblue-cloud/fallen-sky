// Fallen Sky's third-person action camera (owner 2026-12-05: "the camera seems to jump everywhere"; wanted: an
// action camera like Elden Ring's, maybe Devil May Cry 5's). Pure math on plain {x, y, z} objects, no three.js:
// PlayerCameraSystem feeds it and owns the THREE camera.
//
// What was wrong (the owner's video, the Fractured Beast fight):
// - The lock-on aimed at the boss's combat hit-body, which story dragons move every frame to whichever wing, leg,
//   tail or head part is nearest the hero. The bearing to it swung around, and when the dragon flew over the hero
//   it flipped to the other side.
// - The lock-on then SNAPPED the camera straight to its pose whenever the eye was not already behind the hero, so a
//   swing became a teleport, often into the dragon's body or out over the sky.
// - The follow camera's "eased" wall recovery never eased (it read a distance the clip test does not return), so
//   pillars popped the camera in and out.
//
// What it does now:
// - Lock-on frames a stable point: a big boss's body centre (hudAnchor), else the middle of its body volumes, else
//   the middle of its model; smoothed, so a jumpy source cannot jerk the view.
// - The camera turns toward the target at a capped speed and stops turning while the target is overhead or
//   underfoot (its bearing means nothing there), so it cannot flip 180 degrees in a frame.
// - Nothing teleports: lock in and out, zoom, sprint pullback and wall recovery are all eased.
// - Tall or flying targets: the camera drops and tilts up, keeping the hero on screen; big bodies push it back.
// - Walls and pillars: the arm pulls in at once (never shows the inside of a wall), waits, then eases back out.

export const ACTION_CAMERA = Object.freeze({
  // shared
  distanceRate: 6, // 1/s: zoom, sprint pullback and lock distance ease at this rate
  armReturnDelay: 0.2, // s the arm stays pulled in after an obstruction clears (no flicker past pillars)
  armReturnRate: 4.5, // 1/s outward recovery after that
  // lock-on, after Elden Ring: camera behind the hero, the target ahead, the view between them
  lockBlendRate: 6, // 1/s: how fast the framing blends in and out
  lockYawRate: 7, // 1/s: turn toward the target...
  lockYawMaxSpeed: 3.4, // rad/s ...but never faster than this (fast bosses cannot whip the view)
  lockNearFade: Object.freeze([1.2, 4]), // m, flat: closer than this the target's bearing fades out of the turn
  lockFocusRate: 9, // 1/s: smoothing of the point on the target
  lockRadiusRate: 1.5, // 1/s: smoothing of the target's measured size (wings flap)
  lockPitch: 0.2, // rad, eye above the hero's chest for a level target
  lockPitchFollow: 0.7, // share of the target's elevation the camera tilts by (a flying target: the camera drops)
  lockPitchMin: -0.45,
  lockPitchMax: 0.62,
  lockPitchRate: 4, // 1/s
  lockEyeFloor: 0.55, // m above the hero's feet the eye may drop to when looking up (flat ground)
  lockDistanceMin: 4.4, // m, never closer than this while locked
  lockSizeShare: 0.55, // extra metres per metre of target radius beyond 1 m...
  lockSizeMax: 3.6, // ...up to this
  lockFarShare: 0.06, // extra metres per metre of flat distance beyond 5 m...
  lockFarMax: 0.8, // ...up to this
  lockMaxDistance: 9,
  lockLookShare: 0.55, // where the view aims between the hero (0) and the target (1)
  lockHeroMargin: 0.72, // share of the half field of view the hero may sit off centre
});

const finite = (v) => Number.isFinite(v);
export const finitePoint = (p) => !!p && finite(p.x) && finite(p.y) && finite(p.z);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Frame-rate independent exponential approach. */
export function damp(current, target, rate, dt) {
  if (!finite(current)) return target;
  if (!finite(target) || !(dt > 0) || !(rate > 0)) return current;
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function dampPoint(current, target, rate, dt) {
  if (!finitePoint(current)) return { x: target.x, y: target.y, z: target.z };
  return { x: damp(current.x, target.x, rate, dt), y: damp(current.y, target.y, rate, dt), z: damp(current.z, target.z, rate, dt) };
}

export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Turn `current` toward `target` by the shortest way: exponential at `rate`, scaled by `weight` (0..1), and
 * never faster than `maxSpeed` rad/s.
 */
export function dampAngle(current, target, { rate, dt, weight = 1, maxSpeed = Infinity }) {
  if (!finite(current)) return finite(target) ? target : 0;
  if (!finite(target) || !(dt > 0)) return current;
  const delta = wrapAngle(target - current);
  let step = delta * (1 - Math.exp(-rate * dt)) * clamp(weight, 0, 1);
  const cap = maxSpeed * dt;
  if (Math.abs(step) > cap) step = Math.sign(step) * cap;
  return current + step;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Game 3D orbit yaw that looks from `from` toward `to` (yaw 0 looks down -Z). */
export const yawToward = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

function volumesBounds(volumes) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const v of volumes) {
    if (!finitePoint(v) || !finite(v.r)) continue;
    minX = Math.min(minX, v.x - v.r); maxX = Math.max(maxX, v.x + v.r);
    minY = Math.min(minY, v.y - v.r); maxY = Math.max(maxY, v.y + v.r);
    minZ = Math.min(minZ, v.z - v.r); maxZ = Math.max(maxZ, v.z + v.r);
  }
  if (!(maxX >= minX)) return null;
  const x = (minX + maxX) / 2, y = (minY + maxY) / 2, z = (minZ + maxZ) / 2;
  return { x, y, z, r: Math.hypot(maxX - x, maxZ - z) };
}

/**
 * The point the lock-on frames on its target, and the target's flat radius (metres).
 * `lock`: the lock-on ref ({ group, sourceEnemy? }). `body`: { height, radius } measured from the model once per
 * lock (the fallback for targets without a named body). Never the hit-body proxy's own position when the target
 * names a body, because that proxy jumps between the parts nearest the hero.
 */
export function lockFocusOf(lock, body = {}) {
  const source = lock?.sourceEnemy || null;
  let bounds = null;
  if (typeof source?.getBodyVolumes === 'function') {
    const volumes = source.getBodyVolumes();
    if (Array.isArray(volumes) && volumes.length) bounds = volumesBounds(volumes);
  }
  const anchor = source?.hudAnchor;
  if (finitePoint(anchor)) return { focus: { x: anchor.x, y: anchor.y, z: anchor.z }, radius: bounds ? bounds.r : (body.radius ?? 1) };
  if (bounds) return { focus: { x: bounds.x, y: bounds.y, z: bounds.z }, radius: bounds.r };
  const p = lock?.group?.position;
  if (!finitePoint(p)) return null;
  return { focus: { x: p.x, y: p.y + (finite(body.height) ? body.height : 1.1), z: p.z }, radius: finite(body.radius) ? body.radius : 0.6 };
}

/**
 * Where the lock-on wants the orbit: yaw toward the target (with the weight it may turn by), pitch that drops for a
 * raised target and distance that grows with its size. `hero`: the hero's chest (the follow pivot + target height).
 * `targetHeight`: that height, for the eye's floor.
 */
export function lockOnFraming({ hero, focus, radius = 1, yaw = 0, baseDistance = 4.4, targetHeight = 1.45, config = ACTION_CAMERA }) {
  const dx = focus.x - hero.x, dz = focus.z - hero.z;
  const flat = Math.hypot(dx, dz);
  const [near0, near1] = config.lockNearFade;
  const yawWeight = flat > 1e-3 ? smoothstep(near0, near1, flat) : 0;
  const lockYaw = flat > 1e-3 ? yawToward(hero, focus) : yaw;
  const distance = clamp(
    Math.max(finite(baseDistance) ? baseDistance : 0, config.lockDistanceMin)
      + Math.min(config.lockSizeMax, Math.max(0, (finite(radius) ? radius : 1) - 1) * config.lockSizeShare)
      + Math.min(config.lockFarMax, Math.max(0, flat - 5) * config.lockFarShare),
    config.lockDistanceMin, config.lockMaxDistance);
  const elevation = Math.atan2(focus.y - hero.y, Math.max(flat, 2));
  // the eye may drop toward the hero's feet to look up, not below them
  const floor = Math.asin(clamp(-(targetHeight - config.lockEyeFloor) / distance, -1, 0));
  const pitch = clamp(config.lockPitch - elevation * config.lockPitchFollow, Math.max(config.lockPitchMin, floor), config.lockPitchMax);
  return { yaw: lockYaw, yawWeight, pitch, distance, flat };
}

const unit = (from, to) => {
  const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z;
  const l = Math.hypot(x, y, z);
  return l > 1e-9 ? { x: x / l, y: y / l, z: z / l, l } : null;
};

/**
 * The lock-on's look point: the view turns from the hero toward the target by `share` of the angle between them,
 * but never so far that the hero sits more than `maxHeroAngle` (rad) off the centre of the screen.
 */
export function lockOnLookPoint({ eye, hero, focus, share = ACTION_CAMERA.lockLookShare, maxHeroAngle = 0.35 }) {
  const a = unit(eye, hero), b = unit(eye, focus);
  if (!a || !b) return { x: hero.x, y: hero.y, z: hero.z };
  const theta = Math.acos(clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1));
  if (theta < 1e-5) return { x: hero.x, y: hero.y, z: hero.z };
  const turn = Math.min(theta * share, Math.max(0, maxHeroAngle));
  // slerp a -> b by `turn` radians
  const s = Math.sin(theta);
  const wa = Math.sin(theta - turn) / s, wb = Math.sin(turn) / s;
  const d = { x: a.x * wa + b.x * wb, y: a.y * wa + b.y * wb, z: a.z * wa + b.z * wb };
  return { x: eye.x + d.x * a.l, y: eye.y + d.y * a.l, z: eye.z + d.z * a.l };
}

/**
 * Spring arm: `desired` is the arm's free length, `limit` how long it may be this frame (the first obstruction).
 * Pulls in at once, holds for `armReturnDelay`, then eases out. Returns the length to use, or null when free.
 */
export function createSpringArm() { return { length: null, hold: 0 }; }
export function stepSpringArm(arm, { desired, limit, dt, config = ACTION_CAMERA }) {
  if (!finite(desired) || !finite(limit)) { arm.length = null; return null; }
  const blocked = limit < desired - 1e-4;
  if (arm.length === null) {
    if (!blocked) return null;
    arm.length = limit;
    arm.hold = config.armReturnDelay;
    return arm.length;
  }
  if (limit <= arm.length) {
    arm.length = limit;
    if (blocked) arm.hold = config.armReturnDelay;
  } else {
    arm.hold = Math.max(0, arm.hold - dt);
    if (arm.hold <= 0) arm.length = damp(arm.length, limit, config.armReturnRate, dt);
  }
  if (!blocked && arm.length >= desired - 0.01) { arm.length = null; return null; }
  return arm.length;
}
