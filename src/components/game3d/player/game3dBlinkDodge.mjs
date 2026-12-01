// The blink dodge (owner, 2026-11-28): double-tap W / A / S / D and the hero vanishes and reappears a short way off,
// leaving a spirit afterimage where they stood and a light spirit trail to where they arrive
// (vfx/Game3DBlinkDodgeVfx.mjs). It replaces the eight-way double-tap moves of game3dDodgeProfiles.mjs, whose clips
// and rules stay in the code, unused. The R roll is switched off for now (GAME3D_ROLL_KEY_ENABLED).
//
//   direction   by the BODY, never the camera: W the way the hero faces, S behind them, A their left, D their right
//   reach       about 3.5 m, cut short so the hero never lands inside a wall, past the ground's edge or off a ledge
//   cost        the dodge's own: its stamina (CombatResourceLedger), its 0.45 s of invulnerability, no cooldown
//
// Rules and maths only: no three.js, no DOM. GameWorld3D supplies the collision sweep and the ground.
import { createDoubleTapDetector } from './game3dDodgeProfiles.mjs';
import { dodgeDirectionFromAxes } from './game3dEightWayDodge.mjs';

// Owner, 2026-11-28: "we wont use the roll with r disable for now". The roll's code stays (GameWorld3D's R branch,
// the controller's requestRoll, the "Roll dodges" setting): set this to true to bring the R roll back.
export const GAME3D_ROLL_KEY_ENABLED = false;
// The pause menu's "Roll dodges" switch chose between the double-tap moves the blink replaced: nothing reads the
// setting now, so the switch is hidden (the saved choice is kept in AXEControlSettingsStore).
export const GAME3D_ROLL_DODGE_SETTING_SHOWN = false;

// The `anim` a blinking player's packets carry, so other players see the blink (RemotePlayersManager).
export const BLINK_DODGE_ANIM = 'blinkDodge';

export const BLINK_DODGE = Object.freeze({
  // metres (owner: "About 3.5 m", the reach of the flips and the roll it replaces)
  distance: 3.5,
  // the hero is unseen this long while the world carries them to the landing spot (the camera follows smoothly)
  vanishSeconds: 0.14,
  // one blink's lock before the next dodge: the quickest double-tap dodge it replaces (the side step's 0.44 s)
  lockSeconds: 0.44,
  // packets say BLINK_DODGE_ANIM this long: three of the 10 Hz guest packets, so one always arrives
  signalSeconds: 0.3,
  // the sweep that finds the landing spot walks the line in steps of this length (metres)
  sweepStep: 0.25,
  // a sweep step may climb or drop this much (metres): the tallest step the hero's feet take onto a floor
  maxStepUp: 1.1,
  maxStepDown: 1.1,
});

// The four keys, by the body.
export const BLINK_DODGE_KEYS = Object.freeze({ w: 'forward', s: 'backward', a: 'left', d: 'right' });

export function blinkDirectionForKey(key) {
  return BLINK_DODGE_KEYS[String(key ?? '').toLowerCase()] || null;
}

/**
 * The world direction of a blink for a body yawed by `facingYaw`. This world's convention (characterDodgeVector.js):
 * the body faces (sin yaw, 0, cos yaw) and its right is (-forward.z, 0, forward.x). The camera is no part of it.
 * Returns a unit { x, z }.
 */
export function blinkDirectionVector(facingYaw, direction = 'forward') {
  const yaw = Number.isFinite(facingYaw) ? facingYaw : 0;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  if (direction === 'backward') return { x: -fx, z: -fz };
  if (direction === 'left') return { x: fz, z: -fx };
  if (direction === 'right') return { x: -fz, z: fx };
  return { x: fx, z: fz };
}

/**
 * Double taps of the blink keys, remembering how the hero stood when the FIRST tap landed. With a free camera,
 * walking turns the body toward the keys, so by the second tap the first one has already begun turning it; the
 * blink goes by the facing from before that turn (and the world puts the body back on it).
 *
 *   keyDown(key, nowMs, { repeat, facingYaw })   null, or { key, direction, facingYaw } when the tap completes a pair
 *   keyUp(key), reset()                          as the detector's
 */
export function createBlinkTapTracker({ keys = BLINK_DODGE_KEYS, detector = null } = {}) {
  const taps = detector || createDoubleTapDetector({ keys: Object.keys(keys) });
  let first = null; // { key, at, facingYaw }: the tap a second one may complete
  const same = (a, b) => !!a && !!b && a.key === b.key && a.at === b.at;
  return {
    keyDown(key, nowMs = 0, { repeat = false, facingYaw = 0 } = {}) {
      const k = String(key ?? '').toLowerCase();
      const before = taps.pending();
      if (taps.keyDown(k, nowMs, { repeat })) {
        const stood = same(first, before) && Number.isFinite(first.facingYaw) ? first.facingYaw : facingYaw;
        first = null;
        const direction = keys[k] || null;
        return direction ? { key: k, direction, facingYaw: Number.isFinite(stood) ? stood : 0 } : null;
      }
      const after = taps.pending();
      if (after && !same(after, before)) first = { key: after.key, at: after.at, facingYaw };
      return null;
    },
    keyUp(key) { taps.keyUp(key); },
    reset() { taps.reset(); first = null; },
    pending: () => taps.pending(),
    windowMs: taps.windowMs,
  };
}

export function createDirectionalDodgeTapTracker({ keys = BLINK_DODGE_KEYS, windowMs = 320 } = {}) {
  const validKeys = new Set(Object.keys(keys));
  const held = new Set();
  let group = null;
  let pending = null;

  const directionForHeld = () => dodgeDirectionFromAxes(
    Number(held.has('w')) - Number(held.has('s')),
    Number(held.has('d')) - Number(held.has('a')),
    'forward',
  );
  const vectorCopy = (value) => value && Number.isFinite(value.x) && Number.isFinite(value.z)
    ? { x: value.x, y: Number(value.y) || 0, z: value.z } : null;

  return {
    keyDown(key, nowMs = 0, { repeat = false, facingYaw = 0, vector = null } = {}) {
      const k = String(key ?? '').toLowerCase();
      if (!validKeys.has(k) || repeat || held.has(k)) return null;
      held.add(k);

      const direction = directionForHeld();
      if (!group) group = { keys: new Set(), direction, vector: null, facingYaw };
      group.keys.add(k);
      group.direction = direction;
      group.vector = vectorCopy(vector) || group.vector;

      if (pending && nowMs - pending.at > windowMs) pending = null;
      if (pending && nowMs >= pending.at && nowMs - pending.at <= windowMs && pending.direction === direction) {
        const tap = {
          key: k,
          direction,
          facingYaw: Number.isFinite(pending.facingYaw) ? pending.facingYaw : facingYaw,
          vector: vectorCopy(vector) || group.vector || pending.vector,
        };
        pending = null;
        group.triggered = true;
        return tap;
      }
      return null;
    },
    keyUp(key, nowMs = 0) {
      const k = String(key ?? '').toLowerCase();
      held.delete(k);
      if (!group || !group.keys.has(k)) return;
      group.keys.delete(k);
      if (group.keys.size > 0) return;
      if (!group.triggered) pending = { direction: group.direction, at: nowMs, facingYaw: group.facingYaw, vector: group.vector };
      group = null;
    },
    reset() { held.clear(); group = null; pending = null; },
    pending: () => pending ? { direction: pending.direction, at: pending.at } : null,
    windowMs,
  };
}

const finite = (...values) => values.every((v) => Number.isFinite(v));

/**
 * Where a blink from `from` along `dir` lands: the far end of the longest clear run, at most `distance` away.
 * The world walks an unseen probe along the line, a `step` at a time, through the SAME collision the hero walks
 * through, and reports where each step came to rest and the ground under it:
 *
 *   stepTo({ x, y, z }, { x, z })   ->   { x, z, y }   (y null: no ground there); null: the move is refused
 *
 * The run ends at the first step that
 *   - has no ground under it (the map's edge, a hole)                       never into empty air
 *   - is turned aside or stopped by a wall, a trunk, a rail, a boundary     never into or through geometry
 *   - climbs or drops more than a stride (maxStepUp / maxStepDown)          never onto a roof or off a ledge
 * A step that is only cut short along the line (the hero pressed against the obstacle) still counts: the blink ends
 * there. Returns { x, y, z, travelled, blocked }: blocked is null for a full run, else 'wall' | 'no-ground' | 'ledge'.
 */
export function planBlinkDestination({ from, dir, distance = BLINK_DODGE.distance, step = BLINK_DODGE.sweepStep,
  maxStepUp = BLINK_DODGE.maxStepUp, maxStepDown = BLINK_DODGE.maxStepDown, stepTo } = {}) {
  const start = { x: Number(from?.x) || 0, y: Number(from?.y) || 0, z: Number(from?.z) || 0 };
  const stay = (blocked) => ({ ...start, travelled: 0, blocked });
  const length = Math.hypot(Number(dir?.x) || 0, Number(dir?.z) || 0);
  if (!(length > 1e-6) || !(distance > 0) || !(step > 0) || typeof stepTo !== 'function') return stay('wall');
  const nx = dir.x / length, nz = dir.z / length;
  let cur = { ...start };
  let blocked = null;
  let run = 0; // metres asked for so far
  const steps = Math.ceil(distance / step - 1e-9);
  for (let i = 0; i < steps && !blocked; i++) {
    const len = Math.min(step, distance - run);
    if (!(len > 1e-6)) break;
    run += len;
    const got = stepTo({ ...cur }, { x: cur.x + nx * len, z: cur.z + nz * len });
    if (!got || !finite(got.x, got.z)) { blocked = 'wall'; break; }
    const ax = got.x - cur.x, az = got.z - cur.z;
    const along = ax * nx + az * nz;
    const aside = Math.abs(az * nx - ax * nz);
    // turned aside (a wall met at an angle, a trunk grazed) or not let forward at all
    if (aside > len * 0.2 || along < len * 0.05) { blocked = 'wall'; break; }
    if (!Number.isFinite(got.y)) { blocked = 'no-ground'; break; }
    const rise = got.y - cur.y;
    if (rise > maxStepUp || -rise > maxStepDown) { blocked = 'ledge'; break; }
    cur = { x: got.x, y: got.y, z: got.z };
    if (along < len * 0.8) blocked = 'wall'; // cut short: pressed against it, the blink ends here
  }
  return { ...cur, travelled: Math.hypot(cur.x - start.x, cur.z - start.z), blocked };
}

/** How far along its line the unseen hero is `elapsed` seconds into a blink, 0..1 (eased at both ends). */
export function blinkTravelShare(elapsed, seconds = BLINK_DODGE.vanishSeconds) {
  if (!(seconds > 0)) return 1;
  const u = Math.max(0, Math.min(1, (Number(elapsed) || 0) / seconds));
  return u * u * (3 - 2 * u);
}

/**
 * One hero's blink in flight. start({ from, to }) when the dodge is granted; update(dt) every frame returns null
 * while idle, else { x, y, z, done }: where the unseen hero is now, `done` on the frame they reappear at `to`.
 * isActive(): unseen and in transit. isSignalling(): packets still say BLINK_DODGE_ANIM. cancel(): ends it at once
 * and returns the landing spot (null if idle), for a death or a teardown mid-blink.
 */
export function createBlinkDodge({ vanishSeconds = BLINK_DODGE.vanishSeconds, signalSeconds = BLINK_DODGE.signalSeconds } = {}) {
  let move = null; // { from, to, elapsed }
  let signal = 0;
  const point = (p) => ({ x: Number(p?.x) || 0, y: Number(p?.y) || 0, z: Number(p?.z) || 0 });
  return {
    start({ from, to } = {}) {
      move = { from: point(from), to: point(to), elapsed: 0 };
      signal = Math.max(signalSeconds, vanishSeconds);
      return true;
    },
    update(dt) {
      const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      if (signal > 0) signal = Math.max(0, signal - step);
      if (!move) return null;
      move.elapsed += step;
      const share = blinkTravelShare(move.elapsed, vanishSeconds);
      const done = move.elapsed >= vanishSeconds;
      const { from, to } = move;
      const at = done ? { ...to } : {
        x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, z: from.z + (to.z - from.z) * share,
      };
      if (done) move = null;
      return { ...at, done };
    },
    cancel() {
      const to = move ? { ...move.to } : null;
      move = null;
      signal = 0;
      return to;
    },
    isActive: () => !!move,
    isSignalling: () => signal > 0,
    vanishSeconds,
  };
}

/**
 * Another player's blink, read from their packets. Their `anim` says BLINK_DODGE_ANIM for a few packets; this
 * avatar hides where it is DRAWN when the first one arrives (leaving the afterimage there) and reappears at the
 * newest position the packets gave once the blink's time is up, with the trail between the two.
 *
 *   note(anim)     for every accepted packet: true when it starts a blink (hide, afterimage)
 *   update(dt)     every frame: true on the frame the avatar reappears (snap to the newest target, trail)
 *   isHidden()     the avatar is unseen
 */
export function createRemoteBlink({ hideSeconds = BLINK_DODGE.vanishSeconds + 0.06 } = {}) {
  let last = null;
  let hidden = 0; // seconds left unseen
  return {
    note(anim) {
      const starts = anim === BLINK_DODGE_ANIM && last !== BLINK_DODGE_ANIM && !(hidden > 0);
      last = anim;
      if (starts) hidden = hideSeconds;
      return starts;
    },
    update(dt) {
      if (!(hidden > 0)) return false;
      hidden = Math.max(0, hidden - (Number.isFinite(dt) ? Math.max(0, dt) : 0));
      return hidden === 0;
    },
    isHidden: () => hidden > 0,
    reset() { last = null; hidden = 0; },
  };
}
