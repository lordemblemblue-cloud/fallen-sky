// The jump carries the held direction (owner 2026-12-05, in the Animation Studio session): "When somebody jumps, they
// just jump straight ... If somebody is holding W while they jump, then they should jump towards that direction as well.
// That way they can continue moving." These checks hold the travel's numbers (player/jumpHover.mjs JUMP_TRAVEL and
// stepJumpTravel) and its wiring in the player controller and GameWorld3D. They need nothing installed; the real
// controller on both fused bodies is driven in tests/game3d-jump-travel-live.test.mjs.
/* global URL */ // node globals (eslint.config.js gives them to .js/.jsx only)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JUMP, JUMP_TRAVEL, stepJumpTravel, jumpAirSeconds } from '../src/components/game3d/player/jumpHover.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const controller = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
const world = read('src/components/game3d/GameWorld3D.jsx').replace(/\r\n/g, '\n');
const close = (a, b, tol) => Math.abs(a - b) <= tol;
const speedOf = (v) => Math.hypot(v.x, v.z);
const RUN = 9, WALK = 4; // m/s (axe/player/AXEPlayerTraversalConfig.js movement.runSpeed / walkSpeed)

// one plain jump on flat ground: the travel it leaves with, the keys each frame, the distance at landing
function flyJump({ start, wishAt = () => start, fps = 60 } = {}) {
  let v = { ...start }, x = 0, z = 0;
  const dt = 1 / fps;
  for (let t = 0; t < jumpAirSeconds() - 1e-9; t += dt) {
    v = stepJumpTravel(v, wishAt(t), dt);
    x += v.x * dt; z += v.z * dt;
  }
  return { x, z, v };
}

// ---------------------------------------------------------------------------------------------- the numbers

test('the values: steered over about 0.2 s, coasting over about 1.5 s, a crawl under 5 cm/s is a stop', () => {
  assert.equal(JUMP_TRAVEL.steerSeconds, 0.2);
  assert.equal(JUMP_TRAVEL.coastSeconds, 1.5);
  assert.equal(JUMP_TRAVEL.stopSpeed, 0.05);
  assert.ok(Object.isFrozen(JUMP_TRAVEL));
  // the jump itself is unchanged: 3.24 m at the top, 1.2 s in the air
  assert.equal(JUMP.apexMeters, 3.24);
  assert.ok(close(jumpAirSeconds(), 1.2, 1e-9));
});

test('a running jump carries on at the run\'s speed: about 10.8 m in its 1.2 s; a walking one about 4.8 m', () => {
  const run = flyJump({ start: { x: 0, z: RUN } });
  assert.ok(close(run.z, RUN * jumpAirSeconds(), 0.01), `running: ${run.z.toFixed(2)} m`);
  assert.ok(close(run.x, 0, 1e-9));
  assert.ok(close(speedOf(run.v), RUN, 1e-9), 'still at run speed when the feet come down');
  const walk = flyJump({ start: { x: WALK, z: 0 } });
  assert.ok(close(walk.x, WALK * jumpAirSeconds(), 0.01), `walking: ${walk.x.toFixed(2)} m`);
});

test('a standing jump with no key held goes straight up: no travel at all', () => {
  const still = flyJump({ start: { x: 0, z: 0 } });
  assert.equal(still.x, 0);
  assert.equal(still.z, 0);
});

test('let go in the air, the take-off\'s momentum carries on and fades: about half of it is left over a whole jump', () => {
  const coast = flyJump({ start: { x: 0, z: RUN }, wishAt: () => ({ x: 0, z: 0 }) });
  const left = speedOf(coast.v) / RUN;
  assert.ok(close(left, Math.exp(-jumpAirSeconds() / JUMP_TRAVEL.coastSeconds), 1e-9), `${(left * 100).toFixed(1)}% left`);
  assert.ok(left > 0.4 && left < 0.5);
  // never a dead stop: it still covers about 7.4 m
  const expected = RUN * JUMP_TRAVEL.coastSeconds * (1 - Math.exp(-jumpAirSeconds() / JUMP_TRAVEL.coastSeconds));
  assert.ok(close(coast.z, expected, 0.06), `${coast.z.toFixed(2)} m against ${expected.toFixed(2)} m`);
  // let go at the top (0.6 s in): about 9.9 m
  const top = flyJump({ start: { x: 0, z: RUN }, wishAt: (t) => (t < 0.6 ? { x: 0, z: RUN } : { x: 0, z: 0 }) });
  assert.ok(top.z > 9.5 && top.z < 10.3, `let go at the top: ${top.z.toFixed(2)} m`);
});

test('the keys steer in the air, quickly but not instantly: a side key turns the travel within about half a second', () => {
  let v = { x: 0, z: RUN };
  v = stepJumpTravel(v, { x: RUN, z: 0 }, JUMP_TRAVEL.steerSeconds);
  assert.ok(close(v.x, RUN * (1 - Math.exp(-1)), 1e-9), 'one steerSeconds: 63% of the way');
  assert.ok(close(v.z, RUN * Math.exp(-1), 1e-9));
  for (let i = 0; i < 24; i++) v = stepJumpTravel(v, { x: RUN, z: 0 }, 1 / 60); // 0.4 s more
  assert.ok(v.x > 0.95 * RUN && v.z < 0.05 * RUN, `turned: (${v.x.toFixed(2)}, ${v.z.toFixed(2)})`);
  // from a standing jump, W pressed in the air gets going too
  const late = flyJump({ start: { x: 0, z: 0 }, wishAt: (t) => (t < 0.3 ? { x: 0, z: 0 } : { x: 0, z: RUN }) });
  assert.ok(late.z > 5.5 && late.z < 8.1, `W from 0.3 s in: ${late.z.toFixed(2)} m`);
});

test('frame-rate independent: 30, 60 and 144 frames a second give the same travel', () => {
  const at = (fps) => {
    let v = { x: 0, z: RUN };
    const dt = 1 / fps;
    for (let i = 0; i < Math.round(0.5 * fps); i++) v = stepJumpTravel(v, { x: -WALK, z: 0 }, dt); // 0.5 s
    return v;
  };
  const a = at(30), b = at(60), c = at(144);
  assert.ok(close(a.x, b.x, 1e-9) && close(a.z, b.z, 1e-9) && close(b.x, c.x, 1e-9) && close(b.z, c.z, 1e-9));
});

test('bad input is no travel: missing or non-finite values, a negative or missing time step', () => {
  assert.deepEqual(stepJumpTravel(null, null, 1 / 60), { x: 0, z: 0 });
  assert.deepEqual(stepJumpTravel({ x: NaN, z: Infinity }, { x: 'a', z: undefined }, 1 / 60), { x: 0, z: 0 });
  assert.deepEqual(stepJumpTravel({ x: 0, z: RUN }, { x: 0, z: 0 }, -1), { x: 0, z: RUN });
  assert.deepEqual(stepJumpTravel({ x: 0, z: RUN }, { x: RUN, z: 0 }, NaN), { x: 0, z: RUN });
  assert.deepEqual(stepJumpTravel({ x: 0.01, z: 0.02 }, { x: 0, z: 0 }, 1 / 60), { x: 0, z: 0 }, 'a crawl is a stop');
});

// ---------------------------------------------------------------------------------------------- the controller

const slice = (from, to) => {
  const a = controller.indexOf(from), b = controller.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, `${from} ... ${to}`);
  return controller.slice(a, b);
};

test('controller: a plain jump leaves with the keys\' travel; the Halo air jump, combat jumps and the bow\'s hops carry none', () => {
  assert.match(controller, /import \{ JUMP, HOVER, HOP, jumpTakeoffSpeed, jumpLaunchSpeed, stepJumpTravel \} from '\.\/jumpHover\.mjs';/);
  const request = slice('const requestJump=', 'const flushCombatJump = ');
  // the combat jump buffered out of a swing returns before the plain take-off sets any travel
  assert.ok(request.indexOf('combatJumpRequest = { serial: activeCombo.serial') < request.indexOf('jumpTravel={x:jumpTravelWish.x,z:jumpTravelWish.z};'));
  assert.match(request, /jumpPhase='takeoff';\s*\/\/[^\n]*\n\s*jumpTravel=\{x:jumpTravelWish\.x,z:jumpTravelWish\.z\};/);
  assert.match(request, /jumpTravel=null; \/\/ \(its own impulse, not the jump's travel\)\s*specialMoveVelocity=directionVector/);
  assert.match(slice('const flushCombatJump = ', 'const launchBowHop = '), /jumpOffset = 0; jumpVelocity = JUMP_SPEED; jumpPhase = 'takeoff';\s*jumpTravel = null;/);
  assert.match(slice('const launchBowHop = ', 'const requestAirWalkAction='), /jumpVelocity = jumpLaunchSpeed\(rise\);\s*jumpTravel = null;/);
});

test('controller: in the jump\'s air the travel moves the body only while the world\'s keys do not, and never over a dodge, a dash or a lock', () => {
  const motion = slice('const updateMotion = ', 'const setAiming = ');
  const air = motion.slice(motion.indexOf("if(jumpPhase==='takeoff' || jumpPhase==='airborne'){"));
  assert.match(air, /if\(jumpTravel&&!jumpTravelPaused&&!travelMove&&!\(specialMoveTimer>0&&specialMoveVelocity\)\)\{\s*jumpTravel=stepJumpTravel\(jumpTravel,jumpTravelWish,dt\);\s*if\(\(jumpTravel\.x\|\|jumpTravel\.z\)&&movementOverridden\(\)&&typeof moveWithCollision==='function'&&dt>0\)\{\s*const corrected=moveWithCollision\(jumpTravel\.x\*dt,jumpTravel\.z\*dt\);\s*if\(Number\.isFinite\(corrected\)\)correctedGroundY=corrected;/);
  // before the rising-ground and gravity lines, so they see the ground the travel reached
  assert.ok(air.indexOf('jumpTravel=stepJumpTravel(') < air.indexOf('correctedGroundY>lastAirGroundY'));
  // the world's own key movement and the travel are one rule: the same test the world asks
  assert.match(controller, /const movementOverridden = \(\) => blocksBowMovement\(\{busy:isBusy,dead:isDead,bowAttackActive:bowAttackAllowsMovement \|\| \(isBusy && !!comboAction\(\)\)\}\);/);
  assert.match(controller, /isMovementOverridden: movementOverridden,/);
});

test('controller: a plain jump coming down with a direction held runs on instead of the standing landing', () => {
  const motion = slice('const updateMotion = ', 'const setAiming = ');
  const landing = motion.slice(motion.indexOf('if(jumpVelocity<=0 && jumpOffset===0){'));
  assert.match(landing, /const runsOn=!!jumpTravel&&!!\(jumpTravel\.x\|\|jumpTravel\.z\)&&!!lastMovement\.moving&&\(JUMP_POSES\.has\(currentState\)\|\|!isBusy\);\s*jumpTravel=null;/);
  assert.match(landing, /\}else if\(runsOn\)\{\s*\/\/[^\n]*\n\s*jumpPhase=null;jumpPhaseSeconds=0;\s*resetBusy\(\);\s*\}else\{\s*isBusy=true;\s*if\(hasAction\(STATES\.JUMP_LAND\)\)playState\(STATES\.JUMP_LAND/);
  // a landing under a draw, a shot or a swing still plays on first, as before
  assert.ok(landing.indexOf('if(UPPER_BODY_STATES.has(currentState)){') < landing.indexOf('}else if(runsOn){'));
  // the landing time is still recorded first, so the world's own landing report is not played over it
  assert.ok(landing.indexOf('jumpLandedAt=now();') < landing.indexOf('}else if(runsOn){'));
});

test('controller: the world hands over the keys every frame; the travel can be read while it carries the body', () => {
  assert.match(controller, /setJumpTravelWish: \(x = 0, z = 0, \{ paused = false \} = \{\}\) => \{\s*jumpTravelWish = \{ x: Number\.isFinite\(x\) \? x : 0, z: Number\.isFinite\(z\) \? z : 0 \};\s*jumpTravelPaused = !!paused;/);
  assert.match(controller, /getJumpTravel: \(\) => \(jumpTravel && jumpAir\(\) \? \{ \.\.\.jumpTravel \} : null\),/);
});

// ---------------------------------------------------------------------------------------------- the world

test('GameWorld3D: the keys\' ground velocity to the controller every frame, paused by whatever owns the travel; the body turns toward the keys in the jump\'s air', () => {
  const at = world.indexOf('playerAnim?.setJumpTravelWish?.(');
  assert.ok(at > 0, 'the hand-over');
  // after the world's own key movement, before the hover and before the controller moves the body
  assert.ok(world.indexOf('if (canMove) {\n          move.normalize();') < at);
  assert.ok(at < world.indexOf('playerHover.update('));
  assert.ok(at < world.indexOf('playerAnim.updateMotion(model,delta,gy'));
  assert.match(world, /const travelOwned = airMode==='dash' \|\| blinkDodge\.isActive\(\) \|\| bowSpirit\.hopping\(\) \|\| !!window\.__axeTileInspectionEditing \|\|\s*dedicatedMode \|\| !!tornadoRes\.lockMovement \|\| bossSpecialLock \|\| mounted \|\| glidingNow \|\| swimmingNow \|\| !!skyFeatures\?\.riding\(\);/); // a sky land's coaster owns it too
  assert.match(world, /const keyed = isMoving && !travelOwned \? Math\.hypot\(move\.x, move\.z\) : 0;\s*playerAnim\?\.setJumpTravelWish\?\.\(keyed > 0 \? move\.x \/ keyed \* speed : 0, keyed > 0 \? move\.z \/ keyed \* speed : 0,\s*\{ paused: travelOwned \}\);/);
  // the turn: only while the jump carries the body, the world is not moving it itself, and the body is free to turn
  assert.match(world, /if \(keyed > 0 && !canMove && !holdFacing && playerAnim\?\.getJumpTravel\?\.\(\)\) \{\s*const targetQ = new THREE\.Quaternion\(\)\.setFromAxisAngle\(new THREE\.Vector3\(0, 1, 0\), Math\.atan2\(move\.x, move\.z\)\);\s*model\.quaternion\.slerp\(targetQ, Math\.min\(1, delta \* 12\)\);/);
  // the controller's moves go through the world's mover and the jump's reach rule, as the dodges' do
  assert.match(world, /if\(playerAnim\)playerAnim\.updateMotion\(model,delta,gy\?\?model\.position\.y,\(dx,dz\)=>\{\s*if\(!dedicatedMode && !tornadoRes\.lockMovement && !bossSpecialLock && !window\.__axeTileInspectionEditing\)\s*moveWorldActor\(model,dx,dz,mounted\);/);
  assert.match(world, /if\(jumpMoveBlocked\(\{aheadGroundY:ahead,takeoffY:jumpReach\.takeoffY,feetY:model\.position\.y\}\)\)\{/);
});
