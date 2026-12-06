// The jump and the hover in the air (owner 2026-11-29): every value in one place, and the hover's rules.
//
// "The player needs to be able to jump way higher than that. The jump should be roughly about 4 times what it currently
// is right now." Height means the top of the jump: 0.81 m before (5.4 m/s against 18 m/s²), 3.24 m now, at the same
// gravity, so the jump takes off at twice the speed and stays in the air twice as long (1.2 s on flat ground).
//
// "When the player holds ... the right click on the mouse, they [are] left stuck in the air and they slowly descend
// ... so it goes 80% slower ... for about ... 3 to 4 seconds before it stopped." With any weapon or none, once each time
// the player is in the air (owner: "Every weapon", "Once per jump"). The hover sinks at a steady 20% of the full jump's
// own average falling speed (3.24 m in 0.6 s: 5.4 m/s, so 1.08 m/s): from the top of a jump it lasts about 3 s, and it
// never lasts longer than maxSeconds. Held while the jump is still rising, it waits for the top, so a player who aims
// (right-click) before jumping still gets the whole height. The game has no fall damage (player/playerGlide.mjs), and
// the hover adds none.
//
// The controller (LunaDashboardPlayerController) owns the jump's physics; player/playerGlide.mjs owns a fall from a ledge;
// GameWorld3D reads the right button and runs one hover for both, and the bow-attack session reads state() (read-only).
//
// The bow-attack session's rising hops (OWNER-20261129-BOW-SPIRIT-COMBO, agreed through the hub 2026-11-29; owner: "Full
// high jump" for each hop): the controller's launchBowHop lifts the body HOP.riseMeters above where it is, under the
// jump's own gravity, ceiling and landing.

export const JUMP = Object.freeze({
  gravity: 18, // m/s², unchanged (playerGlide's fall uses the same)
  previousApexMeters: 0.81, // the jump before 2026-11-29: 5.4 m/s against 18 m/s²
  apexMeters: 3.24, // "about 4 times" the previous top
  terminalFall: 26, // m/s, as playerGlide's fall
  // A ceiling over the jump stops the rise with the head under it: the feet stay this far below the ceiling.
  headClearance: 1.95,
  // The highest ground the jump may land on, above the ground it took off from: the previous jump's reach (its top,
  // 0.81 m, plus the 1.1 m step the feet take onto a floor). The higher jump gives height and time in the air, not
  // places the game kept out of reach; ground higher than this, or more than a step above the feet in the air, is a
  // wall (the move into it is taken back), never a landing.
  ledgeReach: 1.9,
  stepUp: 1.1, // m: the step the feet take onto a floor in the air (GameWorld3D WOLFVEIL_FLOOR_STEP_UP)
  // Past the top: once the body falls faster than this, the airborne pose turns into the fall's.
  fallPoseSpeed: 1.2,
});

/**
 * In the jump's air, is the ground a move would end over a wall rather than a landing? Ground more than the jump's
 * reach above the ground it took off from, or more than a step above the feet now, is a wall (the world takes the
 * move back); anything lower is landed on when the feet come down to it.
 */
export function jumpMoveBlocked({ aheadGroundY, takeoffY, feetY }, jump = JUMP) {
  if (!finiteNumber(aheadGroundY)) return false;
  const from = finiteNumber(takeoffY) ? takeoffY : feetY;
  return (finiteNumber(from) && aheadGroundY > from + jump.ledgeReach) || (finiteNumber(feetY) && aheadGroundY > feetY + jump.stepUp);
}
function finiteNumber(v) { return typeof v === 'number' && Number.isFinite(v); }

/** The take-off speed (m/s) for the jump's top: sqrt(2 g h). 10.8 m/s for 3.24 m. */
export const jumpTakeoffSpeed = (jump = JUMP) => Math.sqrt(2 * jump.gravity * jump.apexMeters);
/** Time in the air on flat ground (s): up and back down. 1.2 s. */
export const jumpAirSeconds = (jump = JUMP) => (2 * jumpTakeoffSpeed(jump)) / jump.gravity;
/** The full jump's average falling speed from its top (m/s): the top over the time it takes to fall from it. 5.4 m/s. */
export const jumpAverageFallSpeed = (jump = JUMP) => jump.apexMeters / Math.sqrt((2 * jump.apexMeters) / jump.gravity);
/** The launch speed (m/s) that rises that many metres under the jump's gravity: sqrt(2 g rise). */
export const jumpLaunchSpeed = (rise, jump = JUMP) => Math.sqrt(2 * jump.gravity * Math.max(0, rise));

// The bow's hops: each rises this far above where the body is when it launches (a full high jump).
export const HOP = Object.freeze({ riseMeters: JUMP.apexMeters });

// The jump carries the body the way it was going (owner 2026-12-05): "If somebody is holding W while they jump, then they
// should jump towards that direction as well. That way they can continue moving." Before, the jump's own poses held the
// body still on the ground plane, so a jump out of a run stopped dead and went straight up.
//
// A jump taken while a direction is held leaves with the ground speed and heading the keys give (walk 4 m/s, run 9 m/s:
// a running jump covers about 11 m in its 1.2 s). In the air the keys steer it, quickly but not instantly; with no key
// held the take-off's momentum carries on and fades slowly, so the jump never stops dead in the air. With a direction
// still held when the feet come down, the jump lands into the run instead of the standing landing. A jump with no key
// held goes straight up, as before. Only the plain jump: the bow's hops and the combat jumps out of a swing keep their
// own movement (AGENTS.md, owner-protected bow and dagger systems).
//
// GameWorld3D hands the keys' ground velocity to the controller every frame (setJumpTravelWish); the controller moves the
// body by it through the world's own collision and the jump's reach rule (jumpMoveBlocked), and only while nothing else
// moves the body: a swing, a shot or the hover let the world's keys move it as before, a dodge or a dash own it.
export const JUMP_TRAVEL = Object.freeze({
  steerSeconds: 0.2, // a direction held in the air: the travel turns and speeds toward it over about this long
  coastSeconds: 1.5, // nothing held: the momentum fades over about this long (a whole jump keeps about half of it)
  stopSpeed: 0.05, // m/s: slower than this is no travel
});

/**
 * The jump's travel after dt (m/s on the ground plane, world x/z): eased toward the keys' velocity `wish` while one is
 * held, else coasting toward a stop. Frame-rate independent (an exponential ease).
 */
export function stepJumpTravel(travel, wish, dt, config = JUMP_TRAVEL) {
  const vx = finiteNumber(travel?.x) ? travel.x : 0, vz = finiteNumber(travel?.z) ? travel.z : 0;
  const wx = finiteNumber(wish?.x) ? wish.x : 0, wz = finiteNumber(wish?.z) ? wish.z : 0;
  const held = Math.hypot(wx, wz) > config.stopSpeed;
  const step = Math.max(0, finiteNumber(dt) ? dt : 0);
  const k = 1 - Math.exp(-step / Math.max(1e-3, held ? config.steerSeconds : config.coastSeconds));
  const x = vx + ((held ? wx : 0) - vx) * k, z = vz + ((held ? wz : 0) - vz) * k;
  return Math.hypot(x, z) < config.stopSpeed ? { x: 0, z: 0 } : { x, z };
}

export const HOVER = Object.freeze({
  fallSpeedScale: 0.2, // "80% slower"
  descentSpeed: 0.2 * jumpAverageFallSpeed(JUMP), // m/s: 1.08
  maxSeconds: 3.5, // "about ... 3 to 4 seconds"
  perAirborne: 1, // "Once per jump": ready again on landing
  // Held while rising faster than this (m/s), the hover waits for the top of the jump.
  engageRiseSpeed: 0.5,
  // The vertical speed eases into the hover's descent over about this long (no jolt), and gravity takes over after.
  easeSeconds: 0.18,
  // The hover's legs (the Hover_Loop clip, legs only) ease in under the upper body, and out again, over this long.
  poseBlendSeconds: 0.2,
});

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * One player's hover. GameWorld3D calls update() once a frame, before the jump and the fall move the body:
 *   dt        seconds since the last frame
 *   held      the right button is held
 *   airborne  the body is in the air: the controller's jump, or a fall from a ledge
 *   vy        its vertical speed now (m/s, + up)
 *   blocked   something else owns the air (an open glider, the Halo Wings, swimming, riding, dead)
 * The jump and the fall then ask isHovering() and, while it holds, move by ease(vy, dt) instead of gravity.
 */
export function createHover(config = HOVER) {
  let hovering = false, used = 0, seconds = 0, airSeconds = 0, airborne = false, lastVy = null;
  const state = () => Object.freeze({
    airborne,
    airSeconds,
    vy: lastVy, // the vertical speed it was last given (m/s, + up), null on the ground
    hovering,
    hoverSeconds: hovering ? seconds : 0,
    hoverSecondsLeft: hovering ? Math.max(0, config.maxSeconds - seconds) : (used < config.perAirborne ? config.maxSeconds : 0),
    hoverAvailable: used < config.perAirborne,
    descentSpeed: config.descentSpeed,
  });
  return {
    config,
    update({ dt = 0, held = false, airborne: inAir = false, vy = 0, blocked = false } = {}) {
      const step = Math.max(0, finite(dt) ? dt : 0);
      if (!inAir) {
        // landed (or never left): the hover is ready again
        airborne = false; hovering = false; used = 0; seconds = 0; airSeconds = 0; lastVy = null;
        return state();
      }
      airborne = true;
      airSeconds += step;
      lastVy = finite(vy) ? vy : null;
      if (hovering) {
        seconds += step;
        if (!held || blocked || seconds >= config.maxSeconds) hovering = false; // normal falling resumes
      } else if (held && !blocked && used < config.perAirborne && (!finite(vy) || vy <= config.engageRiseSpeed)) {
        hovering = true; used += 1; seconds = 0;
      }
      return state();
    },
    isHovering: () => hovering,
    /** Ends a hover now (a hop out of it); it stays spent until landing. */
    end() { hovering = false; },
    /** The vertical speed (m/s) after dt of hovering: eased from vy toward the steady descent. */
    ease(vy, dt) {
      const v = finite(vy) ? vy : 0;
      const k = Math.min(1, Math.max(0, finite(dt) ? dt : 0) / Math.max(1e-3, config.easeSeconds));
      return v + (-config.descentSpeed - v) * k;
    },
    state,
    reset() { hovering = false; used = 0; seconds = 0; airSeconds = 0; airborne = false; lastVy = null; },
  };
}
