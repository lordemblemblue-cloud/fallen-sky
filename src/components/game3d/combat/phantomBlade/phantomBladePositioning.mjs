// Where a Phantom Blade displacement may take the hero (owner spec §4, §13). Pure maths: no three.js, no DOM.
//
// Positions are { x, y, z } in metres. The world supplies its collision as a probe, the blink dodge's contract
// (player/game3dBlinkDodge.mjs):
//
//   stepTo({ x, y, z }, { x, z })  ->  { x, z, y }: where one short step of the hero's own movement came to rest, and
//                                      the ground there (y null: none) | null: the move is refused
//
// The probe walks the hero's own collision: walls, terrain, gates, rails, the ground's edge. Enemies are not part of
// it, so a phantom passes through enemy bodies and never through the world. Enemy bodies are circles
// { id, x, z, radius } checked here: the hero is never put inside one, and keeps `clearanceM` from each.
import { PHANTOM_BLADE } from './phantomBladeConfig.mjs';

const finite = (...values) => values.every((v) => Number.isFinite(v));
const point = (p) => ({ x: Number(p?.x) || 0, y: Number(p?.y) || 0, z: Number(p?.z) || 0 });
export const planarDistance = (a, b) => Math.hypot((Number(b?.x) || 0) - (Number(a?.x) || 0),
  (Number(b?.z) || 0) - (Number(a?.z) || 0));

/** An enemy's body radius: measured from its model (enemy.phantomBodyRadius, set by the runtime), else the capsule. */
export function enemyBodyRadius(enemy, config = PHANTOM_BLADE) {
  const { fallbackEnemyRadiusM, minEnemyRadiusM, maxEnemyRadiusM } = config.body;
  const r = Number(enemy?.phantomBodyRadius ?? enemy?.bodyRadius);
  return Number.isFinite(r) && r > 0 ? Math.min(maxEnemyRadiusM, Math.max(minEnemyRadiusM, r)) : fallbackEnemyRadiusM;
}

/** True when a hero standing at `p` keeps `clearanceM` between their boundary and every body's. */
export function clearOfBodies(p, bodies = [], config = PHANTOM_BLADE) {
  const { playerRadiusM, clearanceM } = config.body;
  for (const b of bodies) {
    if (!b || !finite(b.x, b.z, b.radius)) continue;
    if (planarDistance(p, b) < b.radius + playerRadiusM + clearanceM - 1e-6) return false;
  }
  return true;
}

/**
 * Walks the hero's own collision from `from` straight toward `to`, a step at a time. The run ends at the first step
 * that is refused, turned aside or stopped (a wall, a trunk, a gate, a rail, the ground's edge), has no ground under
 * it, or climbs or drops more than a stride.
 * Returns { points, end, travelled, arrived, blocked }: points from `from` through every step's resting point;
 * arrived when the run reached `to`; blocked null, or 'wall' | 'no-ground' | 'ledge' | 'short'.
 */
export function sweepPath({ from, to, stepTo, config = PHANTOM_BLADE } = {}) {
  const { stepM, maxStepUpM, maxStepDownM } = config.sweep;
  const start = point(from);
  const goal = { x: Number(to?.x) || 0, z: Number(to?.z) || 0 };
  const points = [start];
  const distance = planarDistance(start, goal);
  if (typeof stepTo !== 'function' || !(stepM > 0)) return { points, end: start, travelled: 0, arrived: false, blocked: 'wall' };
  if (!(distance > 1e-6)) return { points, end: start, travelled: 0, arrived: true, blocked: null };
  const nx = (goal.x - start.x) / distance, nz = (goal.z - start.z) / distance;
  let cur = start;
  let run = 0;
  let blocked = null;
  const steps = Math.ceil(distance / stepM - 1e-9);
  for (let i = 0; i < steps && !blocked; i++) {
    const len = Math.min(stepM, distance - run);
    if (!(len > 1e-6)) break;
    run += len;
    const got = stepTo({ ...cur }, { x: cur.x + nx * len, z: cur.z + nz * len });
    if (!got || !finite(got.x, got.z)) { blocked = 'wall'; break; }
    const ax = got.x - cur.x, az = got.z - cur.z;
    const along = ax * nx + az * nz;
    const aside = Math.abs(az * nx - ax * nz);
    if (aside > len * 0.2 || along < len * 0.05) { blocked = 'wall'; break; } // turned aside, or not let forward
    if (!Number.isFinite(got.y)) { blocked = 'no-ground'; break; }
    const rise = got.y - cur.y;
    if (rise > maxStepUpM || -rise > maxStepDownM) { blocked = 'ledge'; break; }
    cur = { x: got.x, y: got.y, z: got.z };
    points.push(cur);
    if (along < len * 0.8) blocked = 'wall'; // pressed against it: the run ends here
  }
  const arrived = !blocked && planarDistance(cur, goal) <= 0.02;
  return { points, end: cur, travelled: planarDistance(start, cur), arrived, blocked: arrived ? null : blocked || 'short' };
}

// (dx, dz) turned by `degrees` about the up axis, in this world's convention (a body yawed by `yaw` faces
// (sin yaw, cos yaw)): positive turns toward the facing's left.
function turn(dx, dz, degrees) {
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { x: dx * c + dz * s, z: -dx * s + dz * c };
}

/**
 * Where a phantom passage through `target` emerges (§4): straight behind it on the far side from the hero, as close as
 * the two bodies allow with `clearanceM` between them, reached by a straight run through the hero's own collision
 * (crossing enemy bodies, never the world). When that spot is obstructed (a wall at the enemy's back, the ground's
 * edge, another enemy there), the closest valid spot around the enemy (§13), out to a quarter turn either way.
 *
 *   target   { id, x, z, radius }: the enemy, as the melee authority chose it
 *   bodies   every enemy body the hero must not end inside, the target's included
 *
 * Returns { ok: true, from, to, path, desired, turned, targetId } (turned: degrees from straight behind), or
 * { ok: false, reason }: 'no-target' | 'out-of-reach' | 'obstructed'.
 */
export function planPassage({ from, facingYaw = 0, target, bodies = [], stepTo, config = PHANTOM_BLADE } = {}) {
  if (!target || !finite(target.x, target.z)) return { ok: false, reason: 'no-target' };
  const start = point(from);
  const radius = Number.isFinite(target.radius) ? target.radius : config.body.fallbackEnemyRadiusM;
  const d = planarDistance(start, target);
  if (d > config.reachM + 1e-6) return { ok: false, reason: 'out-of-reach' };
  // from the hero through the enemy; standing on top of it, the way the hero faces
  const yaw = Number.isFinite(facingYaw) ? facingYaw : 0;
  const ux = d > 1e-4 ? (target.x - start.x) / d : Math.sin(yaw);
  const uz = d > 1e-4 ? (target.z - start.z) / d : Math.cos(yaw);
  const ring = radius + config.body.playerRadiusM + config.body.clearanceM;
  const desired = { x: target.x + ux * ring, z: target.z + uz * ring };
  const all = bodies.some((b) => b?.id === target.id) ? bodies : [...bodies, { ...target, radius }];
  for (const degrees of [0, ...config.aroundDegrees.flatMap((a) => [a, -a])]) {
    const u = turn(ux, uz, degrees);
    const spot = { x: target.x + u.x * ring, z: target.z + u.z * ring };
    if (!clearOfBodies(spot, all, config)) continue;
    const run = sweepPath({ from: start, to: spot, stepTo, config });
    if (!run.arrived || !clearOfBodies(run.end, all, config)) continue;
    return { ok: true, from: start, to: run.end, path: run.points, desired, turned: degrees, targetId: target.id ?? null };
  }
  return { ok: false, reason: 'obstructed' };
}

/** Where the phantom is `share` (0..1) of the way along a planned passage: on its swept straight line. */
export function passagePoint(plan, share) {
  const u = Math.max(0, Math.min(1, Number(share) || 0));
  const a = plan.from, b = plan.to;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u };
}

/**
 * The closest spot to `p` where the hero is clear of every body, reachable from `p` through the hero's own collision
 * (§13: an obstructed destination resolves to the closest valid combat position, never back to where the combination
 * began). Used where the phantom emerges when the enemy moved during the passage, where the hero materializes (never
 * inside an enemy's body), and where a dodge cancels a passage halfway through an enemy.
 *   along   spots to consider as well, e.g. the passage's own swept points
 * Returns { x, y, z, moved }: `p` itself (moved false) when it is already clear, or when nothing near is.
 */
export function resolveClearSpot({ p, bodies = [], stepTo, along = [], config = PHANTOM_BLADE, maxRuns = 24 } = {}) {
  const here = point(p);
  if (clearOfBodies(here, bodies, config)) return { ...here, moved: false };
  const reachOut = config.body.playerRadiusM + config.body.clearanceM;
  const candidates = along.map(point);
  // straight out of each body the hero stands in, then rings around the spot, 0.1 m apart
  let farthest = 0.1;
  for (const b of bodies) {
    if (!b || !finite(b.x, b.z, b.radius)) continue;
    const d = planarDistance(here, b);
    const need = b.radius + reachOut;
    if (d >= need) continue;
    const ux = d > 1e-4 ? (here.x - b.x) / d : 1, uz = d > 1e-4 ? (here.z - b.z) / d : 0;
    candidates.push({ x: b.x + ux * (need + 1e-3), y: here.y, z: b.z + uz * (need + 1e-3) });
    farthest = Math.max(farthest, need + b.radius + 0.1);
  }
  for (let r = 0.1; r <= Math.min(3, farthest) + 1e-9; r += 0.1) {
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      candidates.push({ x: here.x + Math.sin(a) * r, y: here.y, z: here.z + Math.cos(a) * r });
    }
  }
  const ordered = candidates.map((c, i) => ({ c, i, d: planarDistance(here, c) }))
    .sort((a, b) => a.d - b.d || a.i - b.i);
  let runs = 0;
  for (const { c } of ordered) {
    if (!clearOfBodies(c, bodies, config)) continue;
    if (runs++ >= maxRuns) break;
    const run = sweepPath({ from: here, to: c, stepTo, config });
    if (run.arrived && clearOfBodies(run.end, bodies, config)) return { ...run.end, moved: true };
  }
  return { ...here, moved: false };
}

/** The yaw that faces from `p` toward `target`, in this world's convention (forward = (sin yaw, cos yaw)). */
export function yawToward(p, target) {
  return Math.atan2((Number(target?.x) || 0) - (Number(p?.x) || 0), (Number(target?.z) || 0) - (Number(p?.z) || 0));
}
