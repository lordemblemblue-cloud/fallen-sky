// The basic bow attack's camera (owner, 2026-11-28: "Basic Archery Cinematic Camera and Manifestation Rules";
// docs/game3d/BOW_CINEMATIC_20261128.md). The values are combat/BowCinematicRules.mjs's.
//
//   anchor     the player's physical position (the original combo position) stays the camera's pivot for the whole
//              sequence; a manifestation never takes the camera away from it
//   pullback   when the sequence begins the camera eases out by `distanceIncrease` of its distance (about 10–20 %)
//              over `pullbackMs`, and back over `recoveryMs` once it ends (stopped, completed, a dodge, interrupted)
//   tracking   toward an active manifestation the pivot leans a capped share of the way across the ground, and up a
//              little for an aerial one. The view direction stays the player's, so mouse look, the centre reticle
//              and every arrow's aim are untouched; while the bow is aimed (right button) the lean is off.
//   dodge      a committed dodge ends the sequence: the pivot is the player's new physical spot (full tracking) and
//              the camera recovers
//
// PlayerCameraSystem reads sample() each frame. No angle changes, no cuts: stronger camera work is the owner's for
// special abilities, ultimates and executions. Maths and state only: no three.js, no DOM.
import {
  BOW_CINEMATIC, BOW_MANIFESTATION_SPEC, bowManifestationGaps, createBowAttackSequence, resolveBowCinematicConfig,
} from '../combat/BowCinematicRules.mjs';

const ZERO = Object.freeze({ x: 0, y: 0, z: 0 });
const smooth01 = (t) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const finitePoint = (p) => !!p && [p.x, p.y, p.z].every(Number.isFinite);

/**
 * How far the pivot leans from the anchor toward a manifestation: { x, y, z } in metres.
 * Across the ground: trackingShare of the way, at most trackingMaxMeters. Up: only for a manifestation at least
 * aerialMinHeight above the anchor, aerialLiftShare of its height, at most aerialLiftMaxMeters. Never down.
 */
export function bowCinematicLean(anchor, manifestation, camera = BOW_CINEMATIC.camera) {
  if (!finitePoint(anchor) || !finitePoint(manifestation)) return { ...ZERO };
  const dx = manifestation.x - anchor.x, dz = manifestation.z - anchor.z;
  const flat = Math.hypot(dx, dz);
  const reach = Math.min(flat * Math.max(0, camera.trackingShare), Math.max(0, camera.trackingMaxMeters));
  const k = flat > 1e-6 ? reach / flat : 0;
  const rise = manifestation.y - anchor.y;
  const lift = rise >= camera.aerialMinHeight
    ? Math.min(rise * Math.max(0, camera.aerialLiftShare), Math.max(0, camera.aerialLiftMaxMeters)) : 0;
  return { x: dx * k, y: lift, z: dz * k };
}

/**
 * The camera's pivot this frame: the anchor plus the lean, the lean scaled down while the bow is aimed (aimBlend 1 =
 * fully aimed: no lean). Without a cinematic sample, the fallback (the player's position) as it is.
 */
export function bowCinematicPivot(sample, fallback, aimBlend = 0) {
  if (!sample || !finitePoint(sample.anchor)) return fallback;
  const keep = 1 - Math.max(0, Math.min(1, Number.isFinite(aimBlend) ? aimBlend : 0));
  const lean = sample.lean || ZERO;
  return { x: sample.anchor.x + lean.x * keep, y: sample.anchor.y + lean.y * keep, z: sample.anchor.z + lean.z * keep };
}

/**
 * The pullback itself: the eye moves back along its own line to the target, so the view direction (and the centre
 * reticle's aim) stays exactly the same. `scale` 1.15 puts the eye 15 % further from the target. Returns a new pose.
 */
export function bowCinematicPullback(pose, scale = 1) {
  if (!pose || !finitePoint(pose.eye) || !finitePoint(pose.target) || !Number.isFinite(scale) || scale === 1) return pose;
  const { eye, target } = pose;
  return { ...pose, eye: {
    x: target.x + (eye.x - target.x) * scale,
    y: target.y + (eye.y - target.y) * scale,
    z: target.z + (eye.z - target.z) * scale,
  } };
}

/**
 * The shoulder (aimed) camera's pullback: its target lies far ahead, so the eye moves back along the same view line by
 * `meters` (the boom's share) instead of by a share of the whole line. Returns the new eye.
 */
export function bowCinematicExtendEye(eye, target, meters = 0) {
  if (!finitePoint(eye) || !finitePoint(target) || !(meters > 0)) return eye;
  const dx = eye.x - target.x, dy = eye.y - target.y, dz = eye.z - target.z;
  const length = Math.hypot(dx, dy, dz);
  if (!(length > 1e-6)) return eye;
  const k = (length + meters) / length;
  return { x: target.x + dx * k, y: target.y + dy * k, z: target.z + dz * k };
}

/**
 * The camera's distance scale and lean, eased between the sequence's frames.
 *   update(nowMs, frame)   frame: the sequence's frame() ({ active, anchor, manifestation })
 *   sample()               { distanceScale, lean, anchor, active, easing }
 * The distance scale eases with a smoothstep over pullbackMs (out) or recoveryMs (back), starting from wherever it is,
 * so a sequence that ends during the pullback never jumps. The lean follows its goal exponentially, reaching about
 * 95 % of it within the same times.
 */
export function createBowCinematicCamera(getConfig = () => BOW_CINEMATIC) {
  const config = () => (typeof getConfig === 'function' ? getConfig() : getConfig) || BOW_CINEMATIC;
  let scale = 1;
  let goal = 1;
  let tween = null; // { from, to, startedAt, ms }
  let lean = { ...ZERO };
  let anchor = null;
  let active = false;
  let lastAt = null;
  const sample = () => ({ distanceScale: scale, lean: { ...lean }, anchor: anchor ? { ...anchor } : null, active, easing: !!tween });
  return {
    update(nowMs, frame = null) {
      if (!Number.isFinite(nowMs)) return sample();
      const { camera, enabled } = config();
      active = !!frame?.active && enabled !== false;
      const nextGoal = active ? 1 + Math.max(0, camera.distanceIncrease) : 1;
      if (nextGoal !== goal) {
        goal = nextGoal;
        tween = { from: scale, to: nextGoal, startedAt: nowMs, ms: Math.max(0, active ? camera.pullbackMs : camera.recoveryMs) };
      }
      if (tween) {
        const t = tween.ms > 0 ? (nowMs - tween.startedAt) / tween.ms : 1;
        scale = t >= 1 ? tween.to : tween.from + (tween.to - tween.from) * smooth01(t);
        if (t >= 1) tween = null;
      }
      anchor = finitePoint(frame?.anchor) ? { x: frame.anchor.x, y: frame.anchor.y, z: frame.anchor.z } : null;
      const target = active ? bowCinematicLean(frame.anchor, frame.manifestation, camera) : ZERO;
      const ms = Math.max(0, active ? camera.pullbackMs : camera.recoveryMs);
      const dt = lastAt === null ? 0 : Math.max(0, nowMs - lastAt);
      const k = ms > 0 ? 1 - Math.exp((-3 * dt) / ms) : 1;
      lean = { x: lean.x + (target.x - lean.x) * k, y: lean.y + (target.y - lean.y) * k, z: lean.z + (target.z - lean.z) * k };
      if (Math.hypot(target.x, target.y, target.z) === 0 && Math.hypot(lean.x, lean.y, lean.z) < 1e-4) lean = { ...ZERO };
      lastAt = nowMs;
      return sample();
    },
    sample,
    reset() { scale = 1; goal = 1; tween = null; lean = { ...ZERO }; anchor = null; active = false; lastAt = null; },
  };
}

/**
 * What GameWorld3D holds: one sequence and its camera.
 *   shot(nowMs, position)            a basic bow shot begins, before its arrow (the spirit manifestation)
 *   release(nowMs, position)         a basic bow arrow was loosed (not a skill's)
 *   frame()                          the sequence's frame (phase, index, origin, released, ...)
 *   update(nowMs, input)             once a frame, before the camera: the sequence's update() input
 *   sample()                         the camera's, for PlayerCameraSystem
 *   dodgeOrigin()                    where a dodge from the active manifestation starts (null: from the player)
 *   onSequenceEvent(listener)        the manifestation presenter's hook: listener(event, nowMs) for every moment of
 *                                    the sequence (begin, advance, dissolve, return, commit, complete, finisher, end);
 *                                    returns its remover. Nothing presents manifestations yet (the spec is missing).
 *   setTuning(overrides) / config()  playtest values over the table (resolveBowCinematicConfig)
 *   describe()                       a plain summary for QA (window.__fallenSkyBowCinematic.describe()), with the
 *                                    manifestation details still missing (bowManifestationGaps)
 */
export function createBowCinematic({ overrides = null, enabled = true } = {}) {
  let current = resolveBowCinematicConfig({ ...(overrides || {}), ...(enabled === false ? { enabled: false } : {}) });
  const sequence = createBowAttackSequence(() => current);
  const camera = createBowCinematicCamera(() => current);
  const recent = []; // the latest moments, for QA
  const listeners = new Set();
  const note = (nowMs, events) => {
    for (const event of events) {
      recent.push({ at: Math.round(nowMs), ...event });
      // a presenter's error never breaks the attack or the camera
      for (const listener of listeners) { try { listener({ ...event }, nowMs); } catch { /* ignored */ } }
    }
    while (recent.length > 12) recent.shift();
    return events;
  };
  return {
    shot: (nowMs, position) => note(nowMs, sequence.shot(nowMs, { position })),
    release: (nowMs, position) => note(nowMs, sequence.release(nowMs, { position })),
    frame: () => sequence.frame(),
    update(nowMs, input = {}) {
      const events = note(nowMs, sequence.update(nowMs, input));
      camera.update(nowMs, sequence.frame());
      return events;
    },
    sample: () => camera.sample(),
    dodgeOrigin: () => sequence.dodgeOrigin(),
    setManifestation: (position) => sequence.setManifestation(position),
    onSequenceEvent(listener) {
      if (typeof listener !== 'function') return () => false;
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setTuning(next = {}) { current = resolveBowCinematicConfig(next, current); return current; },
    config: () => current,
    describe: () => ({ ...sequence.frame(), camera: camera.sample(), recent: recent.map((e) => ({ ...e })), enabled: current.enabled,
      manifestationGaps: bowManifestationGaps(BOW_MANIFESTATION_SPEC, current) }),
    reset() { sequence.cancel(); camera.reset(); recent.length = 0; },
  };
}
