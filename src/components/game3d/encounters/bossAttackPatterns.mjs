// Boss attack patterns for the dungeon and raid bosses (encounters/dungeonBossRoster.mjs lists each boss's moves).
//
// Pure: no three.js. A boss "brain" decides, frame by frame, where the boss walks and which of its moves it starts;
// each move is a warning painted on the floor (its telegraph: circles, rings, cones, lines), a windup, then the strike
// at the moment the warning fills. The player is hit only if they are still inside the shape when it strikes, so every
// move can be read and dodged. The runtime (dungeonBossEncounter.mjs) moves the model, paints the warnings and applies
// the damage this module reports.
//
// Directions: yaw 0 faces +Z; a yaw faces (sin yaw, cos yaw), the game's own convention.

export const DEG = Math.PI / 180;

/** The player's body: a strike reaches them if it reaches within this of their feet. */
export const PLAYER_RADIUS = 0.35;

const wrapAngle = (a) => {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
};

/** The yaw that faces from `from` toward `to` ({x, z}). */
export const yawToward = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

/**
 * Is (px, pz) inside a world shape (padded by `pad`, the player's radius)?
 * Shapes: { kind: 'circle', x, z, r } | { kind: 'ring', x, z, inner, outer } |
 *         { kind: 'cone', x, z, yaw, range, arc } (arc: the full width, radians) |
 *         { kind: 'line', x, z, yaw, length, width } (a strip from (x, z) forward).
 */
export function shapeContains(shape, px, pz, pad = PLAYER_RADIUS) {
  if (!shape || !Number.isFinite(px) || !Number.isFinite(pz)) return false;
  const dx = px - shape.x, dz = pz - shape.z;
  const d = Math.hypot(dx, dz);
  switch (shape.kind) {
    case 'circle': return d <= shape.r + pad;
    case 'ring': return d <= shape.outer + pad && d >= shape.inner - pad;
    case 'cone': {
      if (d > shape.range + pad) return false;
      if (d <= pad + 0.6) return true; // standing on the boss's toes
      const off = Math.abs(wrapAngle(Math.atan2(dx, dz) - shape.yaw));
      // the edge, widened by the player's body at that distance
      return off <= shape.arc / 2 + Math.asin(Math.min(1, pad / d));
    }
    case 'line': {
      const fx = Math.sin(shape.yaw), fz = Math.cos(shape.yaw);
      const along = dx * fx + dz * fz;
      const across = Math.abs(-dx * fz + dz * fx);
      return along >= -pad && along <= shape.length + pad && across <= shape.width / 2 + pad;
    }
    default: return false;
  }
}

/** A small deterministic random source (tests and replays); Math.random is the default in the game. */
export function seededRandom(seed = 1) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * One move made concrete: its shapes placed in the world from where the boss stands and where the player is, and its
 * strike moments. `attack` is a roster move: { id, name, anim, windup, recover, damage, shapes: [...], strikes?,
 * dash?, leap? }. A roster shape is { kind, at: 'self' | 'player', ...sizes, count?, spread?, fan?: [degrees] }.
 * Returns { id, name, anim, windup, recover, total, damage, shapes, strikes: [{ t, shapes: [index], damage }], motion }.
 */
export function planAttack(attack, boss, player, rng = Math.random) {
  const facing = yawToward(boss, player);
  const shapes = [];
  const strikes = [];
  const stagger = Number(attack.stagger) || 0;
  const groups = []; // each roster shape -> the indices it made (they strike together, or staggered)
  for (const spec of attack.shapes || []) {
    const made = [];
    const fan = spec.fan ? spec.fan.map((deg) => deg * DEG) : [0];
    const count = Math.max(1, Math.round(Number(spec.count) || 1));
    for (let i = 0; i < count; i++) {
      for (const turn of fan) {
        let x, z;
        if (spec.at === 'player') {
          // a spread of drops around the player: the first exactly on them, the rest around
          const k = i === 0 ? 0 : (Number(spec.spread) || 0);
          const a = rng() * Math.PI * 2;
          x = player.x + Math.sin(a) * k;
          z = player.z + Math.cos(a) * k;
        } else {
          x = boss.x;
          z = boss.z;
        }
        const yaw = spec.at === 'player' ? facing : facing + turn;
        const shape = { kind: spec.kind, x, z, yaw };
        if (spec.kind === 'circle') shape.r = spec.r;
        if (spec.kind === 'ring') { shape.inner = spec.inner; shape.outer = spec.outer; }
        if (spec.kind === 'cone') { shape.range = spec.range; shape.arc = (spec.arc || 90) * DEG; }
        if (spec.kind === 'line') { shape.length = spec.length; shape.width = spec.width; }
        shape.delay = (spec.delay || 0) + (spec.at === 'player' && count > 1 ? i * stagger : 0);
        made.push(shapes.length);
        shapes.push(shape);
      }
    }
    groups.push(made);
  }
  // when each shape lands: the windup, plus its own delay (staggered drops, a second hit of a combo)
  const byTime = new Map();
  shapes.forEach((shape, index) => {
    const t = +(attack.windup + shape.delay).toFixed(3);
    if (!byTime.has(t)) byTime.set(t, []);
    byTime.get(t).push(index);
  });
  for (const [t, indices] of [...byTime].sort((a, b) => a[0] - b[0])) strikes.push({ t, shapes: indices, damage: attack.damage });
  // extra hits of the same shapes (a two-swipe combo)
  for (const extra of attack.repeats || []) {
    strikes.push({ t: +(attack.windup + extra).toFixed(3), shapes: groups.flat(), damage: attack.damage });
  }
  strikes.sort((a, b) => a.t - b.t);
  const last = strikes.length ? strikes[strikes.length - 1].t : attack.windup;
  let motion = null;
  if (attack.dash) {
    // a charge along its own line, starting when the warning fills
    const len = Math.min(attack.dash.distance, Math.max(0, Math.hypot(player.x - boss.x, player.z - boss.z) + 2));
    motion = { kind: 'dash', start: attack.windup - 0.05, duration: attack.dash.seconds,
      from: { x: boss.x, z: boss.z }, to: { x: boss.x + Math.sin(facing) * len, z: boss.z + Math.cos(facing) * len } };
  } else if (attack.leap) {
    // a leap onto the marked spot: it leaves before the warning fills and lands as it strikes
    const target = shapes[0] ? { x: shapes[0].x, z: shapes[0].z } : { x: player.x, z: player.z };
    // stop short of the centre by the boss's own reach, so it lands beside the player, not inside them
    const dist = Math.hypot(target.x - boss.x, target.z - boss.z);
    const keep = Math.min(dist, Number(attack.leap.stopShort) || 1.2);
    const k = dist > 0 ? (dist - keep) / dist : 0;
    motion = { kind: 'leap', start: Math.max(0, attack.windup - attack.leap.seconds), duration: attack.leap.seconds,
      height: attack.leap.height || 3, from: { x: boss.x, z: boss.z },
      to: { x: boss.x + (target.x - boss.x) * k, z: boss.z + (target.z - boss.z) * k } };
  }
  return {
    id: attack.id, name: attack.name, anim: attack.anim || null,
    windup: attack.windup, recover: attack.recover ?? 0.8, total: last + (attack.recover ?? 0.8),
    damage: attack.damage, shapes, strikes, motion, facing,
  };
}

/** The phase a boss is in by the share of HP it has left: the last phase whose `below` the share is at or under. */
export function phaseFor(phases, hp, maxHp) {
  const share = maxHp > 0 ? Math.max(0, Number(hp) || 0) / maxHp : 0;
  let index = 0;
  phases.forEach((phase, i) => { if (share <= phase.below + 1e-9) index = i; });
  return index;
}

/** Can a move be used at this distance (its `use: { minDist, maxDist }`)? */
export function attackFits(attack, distance) {
  const use = attack.use || {};
  return distance >= (use.minDist ?? 0) && distance <= (use.maxDist ?? Infinity);
}

/**
 * The damage of one strike on the player: a share of their max HP (as the story dragons do), times the game's
 * level-gap rule between the boss and the player (x0.5 for a player far above the boss to x1.5 far below), times the
 * boss's own damage scale. At least 1.
 */
export function bossStrikeDamage({ maxHp, share, gapMultiplier = 1, scale = 1 }) {
  return Math.max(1, Math.round((Number(maxHp) || 100) * (Number(share) || 0) * (Number(gapMultiplier) || 1) * (Number(scale) || 1)));
}

/**
 * A boss's brain. `def`: a roster boss ({ arena: { x, z, radius, y }, home, speed, reach, leash, attacks, phases }).
 * tick(dt, { boss: { x, z, y, hp, maxHp }, player: { x, z, y, alive } }) returns what to do this frame:
 * { state, step: { dx, dz } | null, place: { x, z, lift } | null, facing, started: plan | null, strikes: [...],
 *   ended: plan | null, phase: index | null (a new phase), engaged: true | false | null (a change), reset: bool }.
 * `strikes`: [{ plan, shapes: [world shapes], damage }] whose moment is now (the runtime checks the player then).
 */
export function createBossBrain(def, { rng = Math.random } = {}) {
  const attacksById = new Map(def.attacks.map((a) => [a.id, a]));
  let state = 'dormant'; // dormant | chase | attack | rest | returning | dead
  let plan = null, planTime = 0, nextStrike = 0;
  let rest = 0;
  let phase = 0;
  let last = null;
  let awayTime = 0;
  let engaged = false;
  const opening = def.opening || null; // the move it opens the fight with (and each new phase with, if set)
  let pendingOpen = opening;

  // the boss never leaves its arena: a step, a charge or a leap is held inside this circle
  const bossRadius = def.arena.bossRadius ?? Math.max(1, def.arena.radius - 1.5);
  const clampToArena = (x, z) => {
    const dx = x - def.arena.x, dz = z - def.arena.z, d = Math.hypot(dx, dz);
    if (d <= bossRadius) return { x, z };
    return { x: def.arena.x + dx / d * bossRadius, z: def.arena.z + dz / d * bossRadius };
  };
  const clampStep = (boss, step) => {
    if (!step) return step;
    const to = clampToArena(boss.x + step.dx, boss.z + step.dz);
    return { dx: to.x - boss.x, dz: to.z - boss.z };
  };

  const inArena = (p) => p && Math.hypot(p.x - def.arena.x, p.z - def.arena.z) <= def.arena.radius &&
    (!Number.isFinite(def.arena.y) || !Number.isFinite(p.y) || Math.abs(p.y - def.arena.y) <= (def.arena.height ?? 6));

  function choose(distance) {
    const names = def.phases[phase].attacks;
    // the fight's opener and each new phase's signature move come first once the player is within its reach, even
    // closer than it would usually be used (a charge or a leap shortens to the distance)
    if (pendingOpen && names.includes(pendingOpen)) {
      const a = attacksById.get(pendingOpen);
      if (a && distance <= (a.use?.maxDist ?? Infinity)) { pendingOpen = null; return a; }
    }
    const fits = names.map((n) => attacksById.get(n)).filter((a) => a && attackFits(a, distance));
    if (!fits.length) return null;
    const fresh = fits.length > 1 ? fits.filter((a) => a.id !== last) : fits;
    const weights = fresh.map((a) => a.weight ?? 1);
    let roll = rng() * weights.reduce((s, w) => s + w, 0);
    for (let i = 0; i < fresh.length; i++) { roll -= weights[i]; if (roll <= 0) return fresh[i]; }
    return fresh[fresh.length - 1];
  }

  function restFor() {
    const [a, b] = def.phases[phase].rest || [1, 1.6];
    return a + (b - a) * rng();
  }

  function tick(dt, ctx) {
    const out = { state, step: null, place: null, facing: null, started: null, strikes: [], ended: null, phase: null, engaged: null, reset: false };
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const boss = ctx?.boss, player = ctx?.player;
    if (!boss) return out;
    if (state === 'dead') return out;
    if (boss.hp <= 0) { state = 'dead'; plan = null; out.state = state; out.ended = null; return out; }
    const alive = player && player.alive !== false;
    const distance = player ? Math.hypot(player.x - boss.x, player.z - boss.z) : Infinity;
    const speedScale = def.phases[phase].speed ?? 1;

    // phase by HP (any source of damage)
    const nextPhase = phaseFor(def.phases, boss.hp, boss.maxHp);
    if (nextPhase > phase) {
      phase = nextPhase;
      out.phase = phase;
      if (def.phases[phase].opening) pendingOpen = def.phases[phase].opening;
    }

    // engage when the player comes into the arena; let go when they leave it for long, or fall
    const here = alive && inArena(player);
    if (!engaged && here && state !== 'returning') { engaged = true; out.engaged = true; state = 'rest'; rest = def.wakeDelay ?? 0.8; }
    if (engaged) {
      awayTime = here ? 0 : awayTime + dt;
      if (!alive || awayTime > (def.leashSeconds ?? 4)) {
        engaged = false;
        out.engaged = false;
        if (plan) { out.ended = plan; plan = null; }
        state = 'returning';
      }
    }

    if (state === 'returning') {
      const home = def.home;
      const d = Math.hypot(home.x - boss.x, home.z - boss.z);
      if (d <= 0.6) {
        state = 'dormant';
        phase = 0;
        pendingOpen = opening;
        last = null;
        out.reset = true; // the runtime fills its HP again
      } else {
        const s = Math.min(d, (def.speed || 3) * 1.4 * dt);
        out.step = { dx: (home.x - boss.x) / d * s, dz: (home.z - boss.z) / d * s };
        out.facing = yawToward(boss, home);
      }
      // a player back in the arena while it walks home: it turns on them again
      if (here) { engaged = true; out.engaged = true; state = 'rest'; rest = 0.4; }
      out.state = state;
      return out;
    }

    if (state === 'dormant') { out.state = state; return out; }

    if (state === 'attack' && plan) {
      planTime += dt;
      while (nextStrike < plan.strikes.length && planTime >= plan.strikes[nextStrike].t) {
        const s = plan.strikes[nextStrike++];
        out.strikes.push({ plan, shapes: s.shapes.map((i) => plan.shapes[i]), damage: s.damage });
      }
      const m = plan.motion;
      if (m && planTime >= m.start) {
        const u = Math.min(1, (planTime - m.start) / Math.max(0.01, m.duration));
        const x = m.from.x + (m.to.x - m.from.x) * u, z = m.from.z + (m.to.z - m.from.z) * u;
        out.place = { x, z, lift: m.kind === 'leap' ? Math.sin(u * Math.PI) * m.height : 0, motion: m.kind };
      }
      if (planTime >= plan.total) {
        out.ended = plan;
        last = plan.id;
        plan = null;
        state = 'rest';
        rest = restFor();
      }
      out.state = state;
      return out;
    }

    // chase or rest: turn to the player, close in to its reach, and start a move when one fits
    if (player) out.facing = yawToward(boss, player);
    if (state === 'rest') {
      rest -= dt;
      if (rest <= 0) state = 'chase';
    }
    if (state === 'chase' && alive) {
      const attack = choose(distance);
      if (attack) {
        plan = planAttack(attack, boss, player, rng);
        if (plan.motion) plan.motion.to = clampToArena(plan.motion.to.x, plan.motion.to.z);
        planTime = 0;
        nextStrike = 0;
        state = 'attack';
        out.started = plan;
        out.facing = plan.facing;
        out.state = state;
        return out;
      }
    }
    // walk toward the player until within reach (a slow mover holds its ground farther out)
    const reach = def.reach ?? 3;
    if (alive && distance > reach) {
      const s = Math.min(distance - reach, (def.speed || 3) * speedScale * dt);
      out.step = clampStep(boss, { dx: (player.x - boss.x) / distance * s, dz: (player.z - boss.z) / distance * s });
    }
    out.state = state;
    return out;
  }

  return {
    tick,
    get state() { return state; },
    get phase() { return phase; },
    get engaged() { return engaged; },
    get plan() { return plan; },
    get planTime() { return planTime; },
    clampToArena,
    /** Back to its first phase, dormant (a new visit, or the runtime's reset). */
    reset() { state = 'dormant'; plan = null; phase = 0; pendingOpen = opening; last = null; engaged = false; awayTime = 0; },
  };
}
