// Executions (owner request 2026-12-05): an enemy brought to 20% of its health or less can be executed for extra
// experience. Each weapon has one: the bow and the daggers play their own packs' Execution moves (the retargeted Unreal
// Archer and Dagger packs, 02_Attack/19_Execution); the sword has none of its own and borrows the daggers'.
// docs/game3d/EXECUTIONS_20261205.md.
//
// This file is the rules only (no three.js): who can be executed, by which move, the bonus, and the execution's timeline.
// The clips are made in executionClips.mjs; GameWorld3D.jsx runs the prompt, the F key and the kill.

// The values in one place. Owner's numbers: the 20% threshold. The rest are defaults chosen for this build.
export const EXECUTION = Object.freeze({
  // the share of its health at or under which an enemy can be executed (owner: "probably 20% HP")
  hpThreshold: 0.2,
  // extra experience on top of the enemy's normal kill experience, as a share of it (default: +50%)
  bonusXpShare: 0.5,
  // how close the hero must be: metres to the enemy's body edge (a little more than a melee swing's reach)
  range: 2.6,
  // the arc in front of the hero an enemy must be in (degrees, whole width)
  arcDegrees: 140,
  // where the enemy is held during the execution: this far in front of the hero (metres), slid there over `snapSeconds`
  standOff: Object.freeze({ bow: 1.15, dagger: 1.0 }),
  snapSeconds: 0.15,
  // the execution clip's playback speed (1: as authored)
  speed: 1,
  // without a measured blow, the kill lands this far through the move
  fallbackStrikeShare: 0.45,
});

// The pack moves each weapon may use. Every candidate of a pack is loaded (they share one animation chunk) and the one
// whose hips travel least over the ground is kept, since the enemy is held in place in front of the hero. Measured
// offline on the male body 2026-12-05: the Archer's Execution_01 stays in place (no hip travel) and its blow, a two-handed
// thrust at about 14 m/s at the hands, lands at 0.467 s; Execution_02 and _03 travel over 5 m. The Dagger pack's chunks
// are on the media host and could not be measured offline: the blow is measured in the game when the clip loads.
const A = (n) => `Archer_Animation_Sequence_02_Attack_19_Execution_01_Execution_AS_Execution_0${n}_Seq`;
const D = (n) => `Dagger_Animations_Sequence_02_Attack_19_Execution_01_Execution_AS_Execution_0${n}_Seq`;
export const EXECUTION_MOVES = Object.freeze({
  bow: Object.freeze({ state: 'executionBow', pack: 'Archer', candidates: Object.freeze([A(1), A(2), A(3)]),
    measuredStrike: Object.freeze({ [A(1)]: 0.467 }) }),
  dagger: Object.freeze({ state: 'executionDagger', pack: 'Dagger', candidates: Object.freeze([D(1), D(2), D(3), D(4)]),
    measuredStrike: Object.freeze({}) }),
});

// The move a held weapon executes with. family: the equipped weapon's mastery family ('bow', 'dual_blades', 'sword', ...).
// has(move): whether that move's clip loaded. The sword borrows the daggers' move (owner: "If the sword doesn't have an
// execution animation, then you can use one of the daggers"). Anything else (empty hands, other families): none.
export function executionMoveFor(family, has = () => true) {
  const move = family === 'bow' ? 'bow' : family === 'dual_blades' || family === 'sword' ? 'dagger' : null;
  return move && has(move) ? move : null;
}

// Whether this enemy can be executed now. Bosses, training dummies and anything already dying cannot.
// heldElsewhere(enemy): true while another system owns the body (a launch or juggle in the air).
export function isExecutable(enemy, { threshold = EXECUTION.hpThreshold, heldElsewhere = () => false } = {}) {
  if (!enemy || enemy.isBoss || enemy.practiceDummy || enemy.dying || enemy.defeated || enemy.alive === false) return false;
  if (!enemy.group?.position || enemy.group.visible === false) return false;
  const hp = Number(enemy.hp), maxHp = Number(enemy.maxHp);
  if (!(maxHp > 0) || !(hp > 0)) return false;
  if (hp / maxHp > threshold + 1e-9) return false;
  return !heldElsewhere(enemy);
}

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// The enemy the hero would execute: the nearest executable one within reach in front (a locked target first).
// yaw: the hero's facing (radians, atan2(x, z) convention, as the rest of the game). Returns { target, distance } or null.
export function pickExecutionTarget({ enemies = [], origin, yaw = 0, lockedId = null, range = EXECUTION.range,
  arcDegrees = EXECUTION.arcDegrees, threshold = EXECUTION.hpThreshold, heldElsewhere, canReach = () => true } = {}) {
  if (!origin) return null;
  const halfArc = (arcDegrees * Math.PI) / 360;
  let best = null;
  for (const enemy of enemies) {
    if (!isExecutable(enemy, { threshold, heldElsewhere })) continue;
    const p = enemy.group.position;
    const dx = p.x - origin.x, dz = p.z - origin.z;
    const distance = Math.max(0, Math.hypot(dx, dz) - (Number(enemy.hitRadius) || 0));
    if (distance > range) continue;
    if (distance > 0.05 && Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) > halfArc) continue;
    const locked = lockedId !== null && lockedId !== undefined && String(enemy.id) === String(lockedId);
    if ((!best || (locked && !best.locked) || (locked === best.locked && distance < best.distance)) && canReach(enemy))
      best = { target: enemy, distance, locked };
  }
  return best ? { target: best.target, distance: best.distance } : null;
}

// The extra experience an execution adds to this enemy's normal kill experience. None for an enemy worth none.
export function executionBonusXp(xpReward, share = EXECUTION.bonusXpShare) {
  const base = Number(xpReward) || 0;
  if (base <= 0 || !(share > 0)) return 0;
  return Math.max(1, Math.round(base * share));
}

// Where the enemy is held: `standOff` metres in front of the hero, turned to face the hero.
export function executionHoldPoint(origin, yaw, standOff) {
  return { x: origin.x + Math.sin(yaw) * standOff, z: origin.z + Math.cos(yaw) * standOff, yaw: wrapAngle(yaw + Math.PI) };
}

// How far a clip's hips travel over the ground (the largest distance from their first spot), from its hips position
// track's values (x, y, z per key). Used to keep the in-place execution of a pack.
export function hipGroundTravel(values) {
  if (!values || values.length < 6) return 0;
  const x0 = values[0], z0 = values[2];
  let most = 0;
  for (let i = 3; i + 2 < values.length; i += 3) most = Math.max(most, Math.hypot(values[i] - x0, values[i + 2] - z0));
  return most;
}

// The moment of the strongest blow: the time of the highest hand speed, ignoring the first `skip` seconds (the blend in).
export function strongestBlowTime(times, speeds, { skip = 0.1 } = {}) {
  let best = -1, at = null;
  for (let i = 0; i < Math.min(times.length, speeds.length); i++) {
    if (times[i] < skip || !Number.isFinite(speeds[i])) continue;
    if (speeds[i] > best) { best = speeds[i]; at = times[i]; }
  }
  return at;
}

// One execution's timeline, on the world's clock (ms). start() begins it; tick() reports the blow once and the end once.
// While it runs the hero is locked and unhurt, and the target is held (holds) until the blow.
export function createExecutionRuntime() {
  let active = null;
  return {
    isActive: () => !!active,
    current: () => active,
    // true while this enemy is held in front of the hero (until the blow)
    holds: (enemy) => !!active && !active.struck && active.target === enemy,
    start({ target, move, nowMs, durationSeconds, strikeSeconds, speed = EXECUTION.speed, bonusXp = 0 }) {
      if (active || !target || !(durationSeconds > 0)) return false;
      const s = speed > 0 ? speed : 1;
      const strike = Number.isFinite(strikeSeconds) && strikeSeconds > 0 && strikeSeconds < durationSeconds
        ? strikeSeconds : durationSeconds * EXECUTION.fallbackStrikeShare;
      active = { target, move, startedAt: nowMs, strikeAt: nowMs + (strike * 1000) / s,
        endAt: nowMs + (durationSeconds * 1000) / s, struck: false, bonusXp };
      return true;
    },
    // { strike: the blow lands this frame, end: the move is over this frame }
    tick(nowMs) {
      if (!active) return { strike: false, end: false };
      let strike = false;
      if (!active.struck && nowMs >= active.strikeAt) { active.struck = true; strike = true; }
      const end = nowMs >= active.endAt;
      if (end) active = null;
      return { strike, end };
    },
    cancel() { const was = active; active = null; return was; },
  };
}

// Ranged executions use the current bow reach, but a safe landing is still
// required. Never drag the enemy across the world to the archer.
export function planBowExecutionLanding(origin,target,{groundAt,walkable,clearance=()=>true}={}) {
  if(!origin||!target||typeof groundAt!=='function'||typeof walkable!=='function')return null;
  const yaw=Math.atan2(origin.x-target.x,origin.z-target.z);
  for(const offset of [0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,Math.PI]){
    const a=yaw+offset,x=target.x+Math.sin(a)*1.4,z=target.z+Math.cos(a)*1.4;
    const y=groundAt(x,z);
    if(!Number.isFinite(y)||!walkable(x,z)||!clearance({x,y,z}))continue;
    return {x,y,z,yaw:Math.atan2(target.x-x,target.z-z)};
  }
  return null;
}
