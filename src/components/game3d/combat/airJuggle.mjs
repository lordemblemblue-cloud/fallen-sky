// Launch, juggle and slam (owner 2026-12-02: "air combos where you can hit your enemies in the air", "hit them down";
// controls "Back + click": hold S and left click on the ground launches, in the air slams). docs/game3d/
// UNREAL_COMBOS_20261201.md, slice 4.
//
// A launched body leaves the ground and falls back under gravity. Each hit on it while it is up gives it a small pop and
// a moment of lighter gravity, so a chain of air hits keeps it up (the juggle). A slam drives it into the ground, where it
// lies for a moment and gets up. While it is up, lying or getting up, it does not act (the world skips its AI).
//
// Pure: time in seconds and heights in metres are passed in; nothing here reads a clock, the world or three.js. The world
// places each body (its ground height plus heightOf) and leans it back (tiltOf).
//
// Presentation and enemy control only: damage, its roll and its numbers stay where they are. Bosses and bodies wider
// than `maxBodyRadius` are never moved; nor is anyone in a duel (the world never asks).

export const AIR_JUGGLE = Object.freeze({
  enabled: true,
  gravity: 22,                 // m/s² on a launched body
  launch: Object.freeze({ rise: 3.2 }), // how high a launch carries a body (m): about the hero's own jump (3.24 m)
  // a hit while up: the upward speed is at least `pop` (m/s), and gravity is `floatGravityScale` of itself for
  // `floatSeconds`, so the body hangs while the hits keep coming
  juggle: Object.freeze({ pop: 3.2, floatSeconds: 0.4, floatGravityScale: 0.3 }),
  slam: Object.freeze({ speed: 24 }), // a slam's downward speed (m/s)
  downSeconds: 1.4,            // lying after a slam (a plain landing from a launch: half of it)
  riseSeconds: 0.35,           // getting up
  maxAirSeconds: 6,            // a body up longer than this falls without its float
  tilt: Object.freeze({ air: 0.45, down: 1.35 }), // how far the body leans back (radians) while up, and lying
  maxBodyRadius: 1.2,          // wider bodies (bosses) stay on the ground
});

const STATES = Object.freeze({ AIR: 'air', DOWN: 'down', RISING: 'rising' });

/** Whether a target may be launched at all: alive, not a boss, not too wide. */
export function canAirJuggle(target, config = AIR_JUGGLE) {
  if (!config.enabled || !target || !target.group?.position) return false;
  if (!target.alive || target.dying || target.defeated || target.isBoss) return false;
  const radius = Number(target.bodyRadius);
  return !(Number.isFinite(radius) && radius > config.maxBodyRadius);
}

export function createAirJuggle({ config = AIR_JUGGLE } = {}) {
  const bodies = new Map(); // target -> { state, height, vy, floatUntil, slamming, since, until, peak }
  const launchSpeed = () => Math.sqrt(2 * config.gravity * config.launch.rise);
  const toAir = (target, at, vy) => {
    const own = bodies.get(target);
    const body = own && own.state === STATES.AIR ? own : { state: STATES.AIR, height: 0, vy: 0, floatUntil: -Infinity,
      slamming: false, since: at, until: null, peak: 0 };
    body.vy = Math.max(body.vy, vy);
    body.slamming = false;
    bodies.set(target, body);
    return body;
  };
  return {
    /** A launcher's hit: the body goes up (or, already up, at least as fast as a launch). False: not this target. */
    launch(target, at) {
      if (!canAirJuggle(target, config)) return false;
      toAir(target, at, launchSpeed());
      return true;
    },
    /** Any other hit: a body that is up gets its pop and its float. False: it is not up (nothing happens). */
    hit(target, at) {
      const body = bodies.get(target);
      if (!body || body.state !== STATES.AIR || body.slamming || !canAirJuggle(target, config)) return false;
      body.vy = Math.max(body.vy, config.juggle.pop);
      body.floatUntil = at + config.juggle.floatSeconds;
      return true;
    },
    /** A slam's hit: a body that is up is driven into the ground; one on its feet is knocked down where it stands. */
    slam(target, at) {
      if (!canAirJuggle(target, config)) return false;
      const body = bodies.get(target);
      if (body && body.state === STATES.AIR) {
        body.vy = -config.slam.speed;
        body.slamming = true;
        body.floatUntil = -Infinity;
        return true;
      }
      bodies.set(target, { state: STATES.DOWN, height: 0, vy: 0, floatUntil: -Infinity, slamming: false, since: at,
        until: at + config.downSeconds, peak: 0 });
      return true;
    },
    /**
     * Moves every body on by dt seconds (at: now). Returns its events: { type: 'landed' | 'slammed', target, speed },
     * { type: 'recovered', target }. A body that died while up falls to the ground and is let go there.
     */
    update(dt, at) {
      const events = [];
      const step = Math.max(0, Number(dt) || 0);
      for (const [target, body] of bodies) {
        if (body.state === STATES.AIR) {
          const floating = at < body.floatUntil && !body.slamming && at - body.since < config.maxAirSeconds;
          const g = config.gravity * (floating ? config.juggle.floatGravityScale : 1);
          body.height += body.vy * step - 0.5 * g * step * step;
          body.vy -= g * step;
          body.peak = Math.max(body.peak, body.height);
          if (body.height <= 0) {
            const speed = -body.vy;
            const slammed = body.slamming;
            if (target.dying || !target.alive) { bodies.delete(target); events.push({ type: 'landed', target, speed }); continue; }
            body.height = 0; body.vy = 0; body.state = STATES.DOWN; body.slamming = false;
            body.until = at + config.downSeconds * (slammed ? 1 : 0.5);
            events.push({ type: slammed ? 'slammed' : 'landed', target, speed });
          }
        } else if (body.state === STATES.DOWN && at >= body.until) {
          body.state = STATES.RISING; body.until = at + config.riseSeconds;
        } else if (body.state === STATES.RISING && at >= body.until) {
          bodies.delete(target);
          events.push({ type: 'recovered', target });
        }
        if (bodies.has(target) && (target.dying || !target.alive) && body.state !== STATES.AIR) bodies.delete(target);
      }
      return events;
    },
    /** The body's height above its ground (m); 0 when it is not up. */
    heightOf: (target) => Math.max(0, bodies.get(target)?.height || 0),
    /** How far the body leans back (radians): up, lying, or easing back upright while getting up. */
    tiltOf(target, at) {
      const body = bodies.get(target);
      if (!body) return 0;
      if (body.state === STATES.AIR) return config.tilt.air;
      if (body.state === STATES.DOWN) return config.tilt.down;
      const left = Math.max(0, Math.min(1, (body.until - at) / Math.max(1e-6, config.riseSeconds)));
      return config.tilt.down * left;
    },
    stateOf: (target) => bodies.get(target)?.state || null,
    /** True while the body is up, lying or getting up: it does not act. */
    holds: (target) => bodies.has(target),
    isAirborne: (target) => bodies.get(target)?.state === STATES.AIR,
    targets: () => [...bodies.keys()],
    release(target) { bodies.delete(target); },
    clear() { bodies.clear(); },
  };
}
