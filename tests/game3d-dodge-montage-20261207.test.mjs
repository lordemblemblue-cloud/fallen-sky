// Owner 2026-12-07: "when you're dodging, you don't really go nowhere" and "if you're doing a combo and you want to
// dodge, you should be able to dodge out that combo ... double tap one of the dodge keys and dodge, and it seems like
// everything is flowing smoothly". player/dodgeMontage.mjs holds the rules; these tests hold them to it:
// - the dodge travels 5-6.2 m on the ground (4.5-5.5 m in the air), where it went 2.4-3.5 m before, about walking pace;
// - a dodge cuts an attack, a combo or a cast at any moment, where it waited for the strike's cancel point before;
//   cut before its hit a swing lands nothing (no free hit), a hit already landed stays;
// - the dodge crossfades in with an eased blend, a little longer out of a swing, so the two poses mix for a moment;
// - riding, death, a hit reaction still refuse it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import {
  DODGE_MONTAGE, dodgeTravelDistance, dodgeMayCut, dodgeBlendIn, dodgeDashSeconds,
  DODGE_DISTANCE_MULTIPLIER, DODGE_DURATION_MULTIPLIER, DODGE_SPEED_MULTIPLIER,
} from '../src/components/game3d/player/dodgeMontage.mjs';

const read = (p) => readFileSync(p, 'utf8');
const bundle = (entry) => {
  const out = buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'] }).outputFiles[0].text;
  return (perf) => {
    const runtime = { exports: {} };
    new Function('module', 'exports', 'require', 'performance', out)(runtime, runtime.exports, createRequire(import.meta.url), perf);
    return runtime.exports;
  };
};

// ------------------------------------------------------------------------------------------------ the rules

test('the dodge travels clearly: 5-6.2 m on the ground, 4.5-5.5 m in the air, at least twice the old shortest', () => {
  const { ground, air, scale, share, maxSeconds } = DODGE_MONTAGE.travel;
  assert.deepEqual([ground.min, ground.max, air.min, air.max, scale, share, maxSeconds], [5, 6.2, 4.5, 5.5, 1.6, 0.9, 0.68]);
  // the clips' own measured travel (2.4-3.5 m before) is scaled, then held inside the band
  assert.equal(dodgeTravelDistance(2.4), 5 * 1.3, 'the old shortest ground dodge');
  assert.ok(Math.abs(dodgeTravelDistance(3.5) - 5.6 * 1.3) < 1e-9, 'the old longest ground dodge');
  assert.equal(dodgeTravelDistance(10), 6.2 * 1.3, 'never more than the band');
  for (const nothing of [null, undefined, NaN, 0, -3]) assert.equal(dodgeTravelDistance(nothing), 5 * 1.3, `no measure (${nothing}): the band's least`);
  assert.equal(dodgeTravelDistance(2, { airborne: true }), 4.5 * 1.3);
  assert.ok(Math.abs(dodgeTravelDistance(3.2, { airborne: true }) - 5.12 * 1.3) < 1e-9);
  assert.equal(dodgeTravelDistance(9, { airborne: true }), 5.5 * 1.3);
  assert.ok(dodgeTravelDistance(2.4) >= 2 * 2.4, 'at least twice the old shortest');
  // the steady dash: the clip's first nine tenths, at most 0.68 s (the old cap), so the clip's end settles
  assert.ok(Math.abs(dodgeDashSeconds(0.6) - 0.54) < 1e-9);
  assert.equal(dodgeDashSeconds(1.2), 0.68 * DODGE_DURATION_MULTIPLIER);
  assert.equal(DODGE_DISTANCE_MULTIPLIER, 1.3);
  assert.equal(DODGE_SPEED_MULTIPLIER, 1.5);
  assert.ok(Math.abs((dodgeTravelDistance(2.4) / dodgeDashSeconds(0.6 * DODGE_DURATION_MULTIPLIER)) / (5 / 0.54) - 1.5) < 1e-9);
  for (const nothing of [0, -1, NaN, null]) assert.equal(dodgeDashSeconds(nothing), 0);
  // at its shortest, faster than the run (9 m/s): it reads as a dash, not a step
  assert.ok(dodgeTravelDistance(null) / dodgeDashSeconds(0.6) > 9);
});

test('what a dodge may cut: an attack, a combo, a cast; never a hit reaction, death, or another dodge', () => {
  for (const s of ['attack', 'combo', 'casting']) assert.equal(dodgeMayCut(s), true, s);
  for (const s of ['hit_react', 'dead', 'dodge', 'block', 'aim', 'none', undefined]) assert.equal(dodgeMayCut(s), false, String(s));
  assert.equal(DODGE_MONTAGE.cutsSwingAnyTime, true);
});

test('the blend: the dodge crossfades in eased, a little longer out of a swing, both still quick', () => {
  assert.equal(dodgeBlendIn(), DODGE_MONTAGE.blend.in);
  assert.equal(dodgeBlendIn({ fromSwing: true }), DODGE_MONTAGE.blend.fromSwing);
  assert.ok(dodgeBlendIn() > 0.045, 'longer than the old 0.045 s snap');
  assert.ok(dodgeBlendIn({ fromSwing: true }) > dodgeBlendIn());
  assert.ok(dodgeBlendIn({ fromSwing: true }) <= 0.15, 'still quick enough to read as a dodge');
});

// ------------------------------------------------------------------------------------------------ the state machine

test('the combat state machine: a dodge starts out of an attack, a combo or a cast; a hit reaction and death still refuse', () => {
  const { CorePlayerStateMachine, PLAYER_PRIORITIES } = bundle('src/components/game3d/player/CorePlayerStateMachine.jsx')({ now: () => 0 });
  assert.ok(PLAYER_PRIORITIES.dodge < PLAYER_PRIORITIES.combo, 'the priorities themselves are unchanged');
  for (const busy of ['attack', 'combo', 'casting']) {
    const sm = new CorePlayerStateMachine();
    assert.equal(sm.startCombat(busy, { lock: 1 }), true);
    assert.equal(sm.getSnapshot().locked ?? sm.current.locked, true, `${busy} holds the lock`);
    assert.equal(sm.canStart('attack'), PLAYER_PRIORITIES.attack > PLAYER_PRIORITIES[busy], `${busy}: other states keep their priorities`);
    assert.equal(sm.canStart('dodge'), true, `${busy}: a dodge may cut it`);
    assert.equal(sm.startCombat('dodge', { lock: 0.5 }), true);
    assert.equal(sm.current.combat, 'dodge');
  }
  const hit = new CorePlayerStateMachine();
  hit.startCombat('hit_react', { lock: 1 });
  assert.equal(hit.canStart('dodge'), false, 'a hit reaction is not cut');
  const dead = new CorePlayerStateMachine();
  dead.startCombat('dead', { lock: 1 });
  assert.equal(dead.canStart('dodge'), false, 'dead');
});

// ------------------------------------------------------------------------------------------------ the controller

const makeController = bundle('src/components/game3d/player/LunaDashboardPlayerController.jsx');
function controllerFor() {
  const clock = { seconds: 0 };
  const { createLunaDashboardPlayerController } = makeController({ now: () => clock.seconds * 1000 });
  const root = new THREE.Object3D();
  const mixer = new THREE.AnimationMixer(root);
  const clip = (name, duration, userData = {}) => {
    const c = new THREE.AnimationClip(name, duration, [new THREE.VectorKeyframeTrack('.position', [0, duration], [0, 0, 0, 0, 0, 0])]);
    c.userData = userData;
    return c;
  };
  const ctl = createLunaDashboardPlayerController({ mixer });
  ctl.bindClips({
    idle: clip('idle', 1),
    daggerLight1: clip('daggerLight1', 0.333, { combo: 'daggerLight', index: 0, windUp: 0.04, hit: 0.12, sweep: [0.04, 0.18], cancel: 0.22 }),
    daggerLight2: clip('daggerLight2', 0.367, { combo: 'daggerLight', index: 1, windUp: 0.06, hit: 0.15, sweep: [0.06, 0.22], cancel: 0.26 }),
    dodgeRollForward: clip('dodgeRollForward', 0.6),
  });
  const travelled = { x: 0, z: 0 };
  const model = new THREE.Object3D();
  const cues = [];
  const step = (seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      ctl.updateAnimation(1 / 60);
      mixer.update(1 / 60);
      ctl.updateMotion(model, 1 / 60, 0, (dx, dz) => { travelled.x += dx; travelled.z += dz; return undefined; });
      cues.push(...(ctl.pollComboEvents?.() || []));
    }
  };
  return { ctl, mixer, step, cues, travelled, clock };
}
const forward = () => new THREE.Vector3(0, 0, 1);
const hits = (cues) => cues.filter((c) => c.type === 'hit').length;

test('controller: a dodge goes the distance the world asks, over its own time, through the world\'s collision', () => {
  const { ctl, step, travelled } = controllerFor();
  step(0.2);
  const distance = dodgeTravelDistance(3.5);
  assert.equal(ctl.requestDodge(forward(), 'forward', { animationKey: 'dodgeRollForward', duration: 0.6, distance }), true);
  step(1);
  assert.ok(Math.abs(travelled.z - distance) < 0.005, `travelled ${travelled.z.toFixed(3)} m of ${distance} m`);
  assert.ok(Math.abs(travelled.x) < 1e-6);
});

test('controller: an authored pack dodge goes its whole scaled distance along its own travel window', async () => {
  const { packDodgePlan } = await import('../src/components/game3d/player/packDodgeTiming.mjs');
  const airborne = false;
  const { ctl, step, travelled } = controllerFor();
  const clipData = { weaponDodge: true, dodgePack: 'Archer', dodgeGroup: '01_Dodge', dodgeDirection: 'forward' };
  const plan = packDodgePlan(clipData, { airborne });
  assert.ok(plan && plan.travel.end <= 1);
  const clip = new THREE.AnimationClip('packDodge', 1.4, [new THREE.VectorKeyframeTrack('.position', [0, 1.4], [0, 0, 0, 0, 0, 0])]);
  clip.userData = clipData;
  ctl.bindClips({ packDodge: clip });
  step(0.2);
  const distance = dodgeTravelDistance(plan.distance, { airborne });
  assert.ok(distance > plan.distance * 1.5, `${plan.distance.toFixed(2)} m became ${distance.toFixed(2)} m`);
  assert.equal(ctl.requestDodge(forward(), 'forward', { animationKey: 'packDodge', duration: plan.duration, distance, airborne, plan }), true);
  step(plan.duration + 0.3);
  assert.ok(Math.abs(travelled.z - distance) < 0.01, `travelled ${travelled.z.toFixed(3)} m of ${distance.toFixed(3)} m`);
});

test('controller: a dodge cuts a combo at once, before its hit; the cut swing lands nothing; the next swing starts after', () => {
  const { ctl, step, cues, travelled } = controllerFor();
  step(0.2);
  assert.equal(ctl.HandleCombat('daggerLight', { hitIndex: 0 }), true);
  step(2 / 60); // inside the wind-up, well before the hit (0.12 s) and the cancel point (0.22 s)
  assert.equal(ctl.getDebugState().isBusy, true);
  const before = hits(cues);
  assert.equal(ctl.requestDodge(forward(), 'forward', { animationKey: 'dodgeRollForward', duration: 0.6, distance: 5 }), true, 'cut at once');
  assert.equal(ctl.getCurrent(), 'dodgeRollForward');
  assert.equal(ctl.getComboState(), null, 'the combo is over');
  step(1);
  assert.equal(hits(cues), before, 'the cut swing lands nothing');
  assert.ok(Math.abs(travelled.z - 5) < 0.005, `and the dodge went its whole way (${travelled.z.toFixed(3)} m)`);
  assert.equal(ctl.getDebugState().isBusy, false);
  assert.equal(ctl.HandleCombat('daggerLight', { hitIndex: 0 }), true, 'the next swing starts');
});

test('controller: out of a swing the dodge crossfades in over the longer eased blend; out of standing, the short one', () => {
  for (const fromSwing of [true, false]) {
    const { ctl, step, mixer } = controllerFor();
    step(0.2);
    if (fromSwing) { assert.equal(ctl.HandleCombat('daggerLight', { hitIndex: 0 }), true); step(2 / 60); }
    assert.equal(ctl.requestDodge(forward(), 'forward', { animationKey: 'dodgeRollForward', duration: 0.6, distance: 5 }), true);
    const action = mixer.existingAction(ctl.actions.dodgeRollForward.getClip());
    step(1 / 60);
    const early = action.getEffectiveWeight();
    assert.ok(early > 0 && early < 1, `${fromSwing ? 'out of a swing' : 'standing'}: the two poses mix at first (${early.toFixed(2)})`);
    step(dodgeBlendIn({ fromSwing }) + 2 / 60);
    assert.ok(action.getEffectiveWeight() > 0.99, 'then the dodge alone');
  }
});

test('controller: riding and death still refuse a dodge, mid-combo or not', () => {
  const { ctl, step } = controllerFor();
  step(0.2);
  ctl.setMounted(true);
  assert.equal(ctl.requestDodge(forward(), 'forward', { animationKey: 'dodgeRollForward', duration: 0.6, distance: 5 }), false, 'riding');
  ctl.setMounted(false);
  step(1.2);
  assert.equal(ctl.HandleCombat('daggerLight', { hitIndex: 0 }), true);
  step(2 / 60);
  ctl.HandleDeath();
  step(0.2);
  assert.equal(ctl.requestDodge(forward(), 'forward', { animationKey: 'dodgeRollForward', duration: 0.6, distance: 5 }), false, 'dead');
});

// ------------------------------------------------------------------------------------------------ the wiring

test('GameWorld3D: a double tap goes to the dodge, which asks the state machine, travels the montage\'s distance and lays its trail', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /import \{ dodgeTravelDistance, DODGE_DURATION_MULTIPLIER \} from '\.\/player\/dodgeMontage\.mjs';/);
  assert.match(world, /const dodgeTap = dodgeTaps\.keyDown\(k, performance\.now\(\), \{[\s\S]{0,200}if \(dodgeTap\) \{\s*startDirectionalDodge\(dodgeTap\);/);
  const start = world.slice(world.indexOf('const startDirectionalDodge = (tap) => {'), world.indexOf('// Click-to-move: a Settings option'));
  assert.match(start, /if \(!playerStateMachine\.canStart\('dodge'\)\) return false;/);
  assert.match(start, /const reach = plan \? plan\.distance : Number\.isFinite\(data\.dodgeDistance\) \? data\.dodgeDistance : null;\s*const distance = blinkTravelLocked \? 0 : dodgeTravelDistance\(reach, \{ airborne \}\);/);
  assert.match(start, /const trailDistance = distance;/, 'the trail lays the distance travelled');
});

test('the controller: the cut at any moment, the blend out of a swing, and the speed from the distance', () => {
  const src = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
  assert.match(src, /import \{DODGE_MONTAGE,dodgeBlendIn,dodgeDashSeconds,DODGE_DURATION_MULTIPLIER,DODGE_DISTANCE_MULTIPLIER,DODGE_SPEED_MULTIPLIER\} from '\.\/dodgeMontage\.mjs';/);
  assert.match(src, /if \(isBusy && swing && \(DODGE_MONTAGE\.cutsSwingAnyTime \|\| swing\.time >= comboCancelAt\(currentState\)\)\) \{/);
  assert.match(src, /const fromSwing = isBusy && !!comboAction\(\);/);
  assert.match(src, /playState\(state,\{force:true,fade:dodgeBlendIn\(\{fromSwing\}\),ease:true,/);
  assert.match(src, /const dashSeconds = Number\.isFinite\(distance\) && distance > 0 \? dodgeDashSeconds\(timing\.duration\) : 0;\s*specialMoveTimer = dashSeconds > 0 \? dashSeconds : Math\.min\(\.68 \* \(fasterDodge \? DODGE_DURATION_MULTIPLIER : 1\),timing\.duration\);\s*specialMoveVelocity = dir\.multiplyScalar\(dashSeconds > 0 \? distance \/ dashSeconds : fallbackSpeed\);/);
  const sm = read('src/components/game3d/player/CorePlayerStateMachine.jsx');
  assert.match(sm, /if \(combatState === 'dodge' && dodgeMayCut\(this\.current\.combat\)\) return true;/);
});
