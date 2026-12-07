// Phantom Blade, the basic dual-dagger combination (owner spec 2026-11-28, docs/game3d/phantom-blade/): the combination's
// rules (combat/phantomBlade/phantomBladeCombo.mjs), where its displacements may go (phantomBladePositioning.mjs), the
// world runtime (phantomBladeRuntime.mjs) against a stand-in world, the player controller's hooks (bundled like the
// sibling controller tests) and GameWorld3D's wiring (checked in source like the sibling tests).
// Each test names the spec section, and section 15's acceptance lines, that it checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import {
  PHANTOM_BLADE, PHANTOM_FRONTAL_MOVES, PHANTOM_REAR_MOVES, phantomCutClip, fitTimeScale, targetMs,
} from '../src/components/game3d/combat/phantomBlade/phantomBladeConfig.mjs';
import { createPhantomBladeCombo } from '../src/components/game3d/combat/phantomBlade/phantomBladeCombo.mjs';
import {
  planPassage, resolveClearSpot, sweepPath, clearOfBodies, passagePoint, planarDistance, enemyBodyRadius,
} from '../src/components/game3d/combat/phantomBlade/phantomBladePositioning.mjs';
import {
  createPhantomBladeRuntime, measureEnemyBodyRadius,
} from '../src/components/game3d/combat/phantomBlade/phantomBladeRuntime.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { playerRadiusM, clearanceM } = PHANTOM_BLADE.body;
const RING = 0.55 + playerRadiusM + clearanceM; // behind a fallback-sized body

// A stand-in for the world's collision probe (GameWorld3D's moveWorldActor + ground): a 24 m platform whose edge
// clamps like clampPlatformPosition, walls that refuse a step into them (with the hero's .62 m collision radius), and
// holes with no ground.
function world({ walls = [], holes = [], edge = 11.2 } = {}) {
  const r = 0.62;
  const inside = (rects, x, z, pad = 0) => rects.some((w) => x > w.x0 - pad && x < w.x1 + pad && z > w.z0 - pad && z < w.z1 + pad);
  const stepTo = (from, to) => {
    let x = Math.max(-edge, Math.min(edge, to.x));
    let z = Math.max(-edge, Math.min(edge, to.z));
    if (inside(walls, x, z, r)) { x = from.x; z = from.z; }
    return { x, z, y: inside(holes, x, z) ? null : 0 };
  };
  stepTo.inWall = (p) => inside(walls, p.x, p.z, r);
  return stepTo;
}
const at = (x, z) => ({ x, y: 0, z });
const body = (id, x, z, radius = 0.55) => ({ id, x, z, radius });

// ------------------------------------------------------------------------------------------------ config

test('§10 timing: the 700 ms window and the owner\'s targets; the existing dagger hooks fit the frontal cadence', () => {
  assert.equal(PHANTOM_BLADE.continuationMs, 700);
  assert.deepEqual(PHANTOM_BLADE.timingMs.frontalCut, [160, 220]);
  assert.deepEqual(PHANTOM_BLADE.timingMs.dissolve, [60, 80]);
  assert.deepEqual(PHANTOM_BLADE.timingMs.passage, [100, 150]);
  assert.deepEqual(PHANTOM_BLADE.timingMs.rearCut, [180, 220]);
  assert.deepEqual(PHANTOM_BLADE.timingMs.aerialSlash, [250, 350]);
  assert.deepEqual(PHANTOM_BLADE.timingMs.spin, [300, 450]);
  assert.deepEqual(PHANTOM_BLADE.timingMs.materialize, [80, 120]);
  assert.ok(Object.isFrozen(PHANTOM_BLADE) && Object.isFrozen(PHANTOM_BLADE.timingMs.frontalCut));
  // daggerLight1 / daggerLight2 cancel at 0.22 / 0.26 s (weapons/weaponComboClips.js, the clip pack's timing)
  for (const cancel of [0.22, 0.26, 0.12, 0.3]) {
    const scale = fitTimeScale(cancel, PHANTOM_BLADE.timingMs.frontalCut);
    const ms = cancel * 1000 / scale;
    assert.ok(ms >= 160 - 1e-9 && ms <= 220 + 1e-9, `a ${cancel} s cut plays in ${ms} ms`);
  }
  assert.equal(fitTimeScale(0.2, [160, 220]), 1, 'a cut already inside the target keeps its own speed');
  assert.equal(targetMs([60, 80]), 70);
  assert.ok(PHANTOM_BLADE.frontalCuts >= 4 && PHANTOM_BLADE.frontalCuts <= 5, '§3 four to five');
  assert.equal(PHANTOM_FRONTAL_MOVES.length, 6, '§3 six directional cuts');
  assert.equal(PHANTOM_REAR_MOVES.length, 4, '§5 four kinds of rear attack');
});

test('§3 the frontal cuts name different directional moves and do not repeat one hook twice in a row', () => {
  for (const stage of ['frontal', 'rear']) {
    const clips = [0, 1, 2, 3, 4].map((i) => phantomCutClip(stage, i));
    assert.equal(new Set(clips.slice(0, 4).map((c) => c.move)).size, 4, `${stage}: four different moves`);
    for (let i = 1; i < clips.length; i++) assert.notEqual(clips[i].hitIndex, clips[i - 1].hitIndex, `${stage} cut ${i}`);
    for (const c of clips) assert.equal(c.kind, 'daggerLight');
  }
  assert.equal(phantomCutClip('frontal', 0).move, 'cutLeftToRight');
  assert.equal(phantomCutClip('frontal', 0).hitIndex, 1, 'left to right: the left hook (daggerLight2)');
  assert.equal(phantomCutClip('frontal', 1).hitIndex, 0, 'right to left: the right hook (daggerLight1)');
});

// ------------------------------------------------------------------------------------------------ the combination

// Plays a cut: plan, accept it at `t`, its hit event `hitAfter` ms later.
function cut(combo, t, { canPass = false, hitAfter = 120 } = {}) {
  const plan = combo.plan({ at: t, canPass });
  combo.commit(plan, t);
  if (plan.action === 'cut') combo.noteEvent(t + hitAfter);
  return plan;
}

test('§15 four (or five) rapid frontal cuts, then the next press passes through the enemy', () => {
  for (const frontalCuts of [4, 5]) {
    const combo = createPhantomBladeCombo({ config: { ...PHANTOM_BLADE, frontalCuts } });
    let t = 1000;
    for (let i = 0; i < frontalCuts; i++, t += 200) {
      const plan = cut(combo, t, { canPass: true });
      assert.equal(plan.action, 'cut');
      assert.equal(plan.stage, 'frontal');
      assert.equal(plan.index, i);
      assert.equal(plan.move, PHANTOM_FRONTAL_MOVES[i]);
    }
    assert.equal(combo.plan({ at: t, canPass: true }).action, 'passage', `${frontalCuts} cuts, then the passage`);
  }
});

test('§10 a press inside the 700 ms window continues; after it a new combination starts where the hero is', () => {
  const combo = createPhantomBladeCombo();
  cut(combo, 1000); // hit event at 1120
  assert.equal(combo.plan({ at: 1120 + 700 }).index, 1, 'at 700 ms the window is still open');
  const late = createPhantomBladeCombo();
  cut(late, 1000);
  const plan = late.plan({ at: 1120 + 701 });
  assert.equal(plan.index, 0);
  assert.equal(plan.fresh, true, 'a lapsed window opens a new combination');
  // a press before the cut on screen has reached its hit event continues the combination (no delay is imposed)
  const quick = createPhantomBladeCombo();
  quick.commit(quick.plan({ at: 0 }), 0);
  assert.equal(quick.plan({ at: 90 }).index, 1, 'the window is a maximum, never a wait');
  // missed attacks count: the event is the cut's contact frame whatever it struck
  assert.deepEqual(late.update(1120 + 701), [{ type: 'ended' }], 'the physical hero simply stops');
});

test('§4 §10 the passage: waits for the cut on screen, dissolves 60-80 ms, travels 100-150 ms, emerges; presses are held', () => {
  const combo = createPhantomBladeCombo();
  let t = 0;
  for (let i = 0; i < 4; i++, t += 200) cut(combo, t);
  const passage = combo.plan({ at: t, canPass: true });
  combo.commit(passage, t);
  assert.equal(combo.passagePhase(), 'waiting');
  assert.equal(combo.plan({ at: t + 10 }).action, 'hold', 'a press while the passage is under way waits for it');
  assert.ok(combo.beginDissolve(t + 50));
  const { dissolveMs, travelMs } = combo.timing;
  assert.ok(dissolveMs >= 60 && dissolveMs <= 80 && travelMs >= 100 && travelMs <= 150);
  assert.deepEqual(combo.update(t + 50 + dissolveMs - 1), []);
  assert.deepEqual(combo.update(t + 50 + dissolveMs), [{ type: 'travel' }]);
  assert.ok(combo.travelShare(t + 50 + dissolveMs + travelMs / 2) > 0.4);
  assert.deepEqual(combo.update(t + 50 + dissolveMs + travelMs), [{ type: 'emerge' }]);
  const state = combo.getState();
  assert.equal(state.stage, 'rear');
  assert.equal(state.form, 'phantom');
  // a passage whose cut never lets it start is dropped after the press buffer
  const stuck = createPhantomBladeCombo();
  for (let i = 0, s = 0; i < 4; i++, s += 200) cut(stuck, s);
  stuck.commit(stuck.plan({ at: 800, canPass: true }), 800);
  assert.deepEqual(stuck.update(800 + PHANTOM_BLADE.pressBufferMs + 1), [{ type: 'expired' }]);
  assert.equal(stuck.isActive(), false);
});

test('§5 §15 continue attacking from the rear; finishing the combination keeps the final position (materializes there)', () => {
  const combo = createPhantomBladeCombo();
  let t = 0;
  for (let i = 0; i < 4; i++, t += 200) cut(combo, t);
  combo.commit(combo.plan({ at: t, canPass: true }), t);
  combo.beginDissolve(t);
  combo.update(t + 70); combo.update(t + 70 + 125);
  t += 200;
  for (let i = 0; i < PHANTOM_BLADE.rearCuts; i++, t += 200) {
    const plan = combo.plan({ at: t });
    assert.equal(plan.stage, 'rear');
    assert.equal(plan.index, i);
    assert.equal(plan.move, PHANTOM_REAR_MOVES[i]);
    combo.commit(plan, t);
    const events = combo.noteEvent(t + 120);
    if (i < PHANTOM_BLADE.rearCuts - 1) assert.deepEqual(events, []);
    else assert.deepEqual(events, [{ type: 'complete' }, { type: 'materialize', reason: 'complete' }]);
  }
  assert.equal(combo.getState().form, 'materializing');
  const events = combo.update(t + combo.timing.materializeMs);
  assert.deepEqual(events, [{ type: 'materialized' }]);
  assert.equal(combo.getState().form, 'physical');
  assert.equal(combo.plan({ at: t + 200 }).fresh, true, 'the next press opens a new combination from there');
});

test('§2 §10 §15 stop attacking: after 700 ms the phantom materializes where it is; nothing returns it', () => {
  const combo = createPhantomBladeCombo();
  let t = 0;
  for (let i = 0; i < 4; i++, t += 200) cut(combo, t);
  combo.commit(combo.plan({ at: t, canPass: true }), t);
  combo.beginDissolve(t);
  combo.update(t + 70);
  combo.update(t + 195); // emerged at t + 195: the passage's release event
  cut(combo, t + 300); // one rear cut, its hit at t + 420
  assert.deepEqual(combo.update(t + 420 + 700), [], 'inside the window: still the phantom');
  assert.deepEqual(combo.update(t + 420 + 701), [{ type: 'materialize', reason: 'stopped' }]);
  assert.equal(combo.getState().stage, 'idle');
});

test('§4 with no enemy to pass through, the press after the frontal cuts opens a new frontal combination in place', () => {
  const combo = createPhantomBladeCombo();
  for (let i = 0, t = 0; i < 4; i++, t += 200) cut(combo, t);
  const plan = combo.plan({ at: 800, canPass: false });
  assert.equal(plan.action, 'cut');
  assert.equal(plan.stage, 'frontal');
  assert.equal(plan.index, 0);
  assert.equal(combo.nextIsPassage({ at: 800 }), true);
});

test('a press taking a still-queued press\'s place replays that cut instead of skipping one', () => {
  const combo = createPhantomBladeCombo();
  combo.commit(combo.plan({ at: 0 }), 0);
  const second = combo.plan({ at: 50 });
  combo.commit(second, 50);
  const replaced = combo.plan({ at: 90, replacesQueued: true });
  assert.equal(replaced.index, second.index);
  assert.equal(replaced.replaces, true);
  combo.commit(replaced, 90);
  assert.equal(combo.getState().index, 1);
});

test('§9 §15 a dodge cancels every stage: frontal, waiting, dissolving, travelling, rear; then a new attack', () => {
  const stages = {
    frontal: (combo) => { cut(combo, 0); },
    waiting: (combo) => { for (let i = 0; i < 4; i++) cut(combo, i * 200); combo.commit(combo.plan({ at: 800, canPass: true }), 800); },
    dissolve: (combo) => { stages.waiting(combo); combo.beginDissolve(800); },
    travel: (combo) => { stages.dissolve(combo); combo.update(870); },
    rear: (combo) => { stages.travel(combo); combo.update(995); cut(combo, 1000); },
  };
  for (const [name, setup] of Object.entries(stages)) {
    const combo = createPhantomBladeCombo();
    setup(combo);
    const result = combo.cancel(1050, 'dodge');
    assert.equal(result.active, true, name);
    const phantom = name === 'travel' || name === 'rear';
    assert.deepEqual(result.events, phantom ? [{ type: 'materialize', reason: 'dodge' }] : [], `${name}: materializes`);
    assert.equal(combo.passagePhase(), null, name);
    const next = combo.plan({ at: 1100 });
    assert.equal(next.action, 'cut', `${name}: dodge -> attack`);
    assert.equal(next.index, 0);
  }
});

test('a cut whose event never comes stops holding the window open', () => {
  const combo = createPhantomBladeCombo();
  combo.commit(combo.plan({ at: 0 }), 0); // cut short before its contact (a hit reaction): no event
  const late = PHANTOM_BLADE.pressBufferMs + 1000 + 1;
  assert.deepEqual(combo.update(late), [{ type: 'ended' }]);
  assert.equal(combo.plan({ at: late }).fresh, true);
});

// ------------------------------------------------------------------------------------------------ positions

test('§4 §15 the phantom passes through the enemy and emerges right behind it, a few centimetres clear of its body', () => {
  const stepTo = world();
  const enemy = body('wolf', 0, 1.5);
  const plan = planPassage({ from: at(0, 0), target: enemy, bodies: [enemy], stepTo });
  assert.equal(plan.ok, true);
  assert.equal(plan.turned, 0, 'straight behind');
  assert.ok(Math.abs(plan.to.x) < 1e-9 && Math.abs(plan.to.z - (1.5 + RING)) < 1e-6, JSON.stringify(plan.to));
  const gap = planarDistance(plan.to, enemy) - enemy.radius - playerRadiusM;
  assert.ok(gap >= clearanceM - 1e-6 && gap <= 0.1, `boundaries ${gap} m apart: a few centimetres, never inside`);
  assert.ok(plan.path.some((p) => planarDistance(p, enemy) < enemy.radius), 'its swept line runs through the enemy body');
  assert.ok(clearOfBodies(plan.to, [enemy]));
  // §13 no uncontrolled teleport: one passage is bounded by the reach and the largest body
  const most = PHANTOM_BLADE.reachM + PHANTOM_BLADE.body.maxEnemyRadiusM + playerRadiusM + clearanceM;
  assert.ok(planarDistance(plan.from, plan.to) <= most);
  // on top of the enemy: the way the hero faces
  const over = planPassage({ from: at(0, 1.5), facingYaw: Math.PI / 2, target: enemy, bodies: [enemy], stepTo });
  assert.ok(over.ok && over.to.x > 1 && Math.abs(over.to.z - 1.5) < 1e-6);
});

test('§4 §13 never through walls: a wall behind turns the spot around the enemy; walls all round refuse the passage', () => {
  const enemy = body('wolf', 0, 1.5);
  const backWall = world({ walls: [{ x0: -0.3, x1: 0.3, z0: 2.2, z1: 3.0 }] });
  const around = planPassage({ from: at(0, 0), target: enemy, bodies: [enemy], stepTo: backWall });
  assert.equal(around.ok, true);
  assert.notEqual(around.turned, 0, 'the closest valid spot around the enemy');
  assert.ok(Math.abs(around.turned) <= 90);
  assert.ok(!backWall.inWall(around.to) && around.path.every((p) => !backWall.inWall(p)), 'no step inside the wall');
  assert.ok(Math.abs(planarDistance(around.to, enemy) - RING) < 1e-6, 'still as close as the bodies allow');
  const wideWall = world({ walls: [{ x0: -5, x1: 5, z0: 2.0, z1: 3.0 }] });
  assert.deepEqual(planPassage({ from: at(0, 0), target: enemy, bodies: [enemy], stepTo: wideWall }),
    { ok: false, reason: 'obstructed' }, 'no spot behind: no passage (the hero stays where they are)');
  const between = world({ walls: [{ x0: -5, x1: 5, z0: 0.7, z1: 0.75 }] });
  assert.equal(planPassage({ from: at(0, 0), target: enemy, bodies: [enemy], stepTo: between }).ok, false,
    'a wall between the hero and the enemy is never crossed');
  const hole = world({ holes: [{ x0: -1, x1: 1, z0: 2.3, z1: 3.2 }] });
  const edge = planPassage({ from: at(0, 0), target: enemy, bodies: [enemy], stepTo: hole });
  assert.ok(edge.ok && edge.turned !== 0, 'no ground straight behind: a spot with ground');
  assert.deepEqual(planPassage({ from: at(0, 0), target: body('far', 0, 2.5), bodies: [], stepTo: world() }),
    { ok: false, reason: 'out-of-reach' }, 'only a target the cuts could reach');
});

test('§13 another enemy standing behind: the phantom never ends inside any body', () => {
  const stepTo = world();
  const front = body('a', 0, 1.5);
  const behind = body('b', 0, 2.75);
  const plan = planPassage({ from: at(0, 0), target: front, bodies: [front, behind], stepTo });
  assert.equal(plan.ok, true);
  assert.notEqual(plan.turned, 0);
  assert.ok(clearOfBodies(plan.to, [front, behind]));
});

test('§13 an enemy that moved during the passage: the phantom comes out at the closest clear spot, not the start', () => {
  const stepTo = world();
  const planned = at(0, 1.5 + RING);
  const moved = body('wolf', 0, 2.4); // walked onto the emergence spot
  const spot = resolveClearSpot({ p: planned, bodies: [moved], stepTo });
  assert.equal(spot.moved, true);
  assert.ok(clearOfBodies(spot, [moved]));
  assert.ok(planarDistance(spot, planned) < RING + 0.1, 'close to where it was going');
  assert.ok(planarDistance(spot, at(0, 0)) > 1, 'not back at the start');
  assert.equal(resolveClearSpot({ p: at(5, 5), bodies: [moved], stepTo }).moved, false, 'a clear spot stays');
});

test('§9 §13 a dodge halfway through the enemy: the closest clear spot on the phantom\'s own line', () => {
  const stepTo = world();
  const enemy = body('wolf', 0, 1.5);
  const plan = planPassage({ from: at(0, 0), target: enemy, bodies: [enemy], stepTo });
  const halfway = passagePoint(plan, 0.55); // z ~1.46: inside the body
  assert.ok(!clearOfBodies(halfway, [enemy]));
  const spot = resolveClearSpot({ p: halfway, bodies: [enemy], stepTo, along: plan.path });
  assert.ok(clearOfBodies(spot, [enemy]));
  const exits = [1.5 - RING, 1.5 + RING].map((z) => Math.abs(z - halfway.z));
  assert.ok(planarDistance(spot, halfway) <= Math.min(...exits) + 0.11, 'the nearer way out');
  assert.ok(planarDistance(spot, at(0, 0)) > 0.2, 'not the combination\'s start');
});

test('the sweep stops at walls, ledges and the ground\'s edge, and reports why', () => {
  assert.equal(sweepPath({ from: at(0, 0), to: at(0, 3), stepTo: world() }).arrived, true);
  assert.equal(sweepPath({ from: at(0, 0), to: at(0, 3), stepTo: world({ walls: [{ x0: -1, x1: 1, z0: 2, z1: 2.5 }] }) }).blocked, 'wall');
  assert.equal(sweepPath({ from: at(0, 0), to: at(0, 3), stepTo: world({ holes: [{ x0: -1, x1: 1, z0: 1, z1: 9 }] }) }).blocked, 'no-ground');
  const ledge = (from, to) => ({ x: to.x, z: to.z, y: to.z > 1 ? 3 : 0 });
  assert.equal(sweepPath({ from: at(0, 0), to: at(0, 3), stepTo: ledge }).blocked, 'ledge');
  assert.equal(sweepPath({ from: at(10, 0), to: at(13, 0), stepTo: world() }).arrived, false, 'the platform edge');
});

test('enemy bodies: measured from the model, clamped to a body\'s size, else the actor capsule', () => {
  assert.equal(enemyBodyRadius({}), 0.55);
  assert.equal(enemyBodyRadius({ phantomBodyRadius: 0.8 }), 0.8);
  assert.equal(enemyBodyRadius({ phantomBodyRadius: 9 }), PHANTOM_BLADE.body.maxEnemyRadiusM);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.8, 0.8)));
  group.position.set(3, 0, 4);
  group.updateMatrixWorld(true);
  const enemy = { group };
  assert.ok(Math.abs(measureEnemyBodyRadius(enemy) - 0.5) < 1e-6, 'the mean of the half extents');
  assert.equal(enemy.phantomBodyRadius, measureEnemyBodyRadius(enemy), 'measured once');
});

// ------------------------------------------------------------------------------------------------ the runtime

function fakeController() {
  let swing = null;
  const calls = { interrupts: 0 };
  return {
    calls,
    setSwing(s) { swing = s; },
    getComboState: () => swing,
    interruptWeaponCombo() { calls.interrupts += 1; swing = null; return null; },
    getWeaponComboTiming: (kind, index) => ({ state: `${kind}${index + 1}`, duration: 0.33, hit: 0.12, cancel: index % 2 ? 0.26 : 0.22 }),
  };
}
function rig({ enemies: list = null, enabled = { on: true } } = {}) {
  const clock = { t: 1000 };
  const model = new THREE.Object3D(); // at the origin, facing +z
  const enemy = { id: 'wolf', alive: true, group: new THREE.Object3D() };
  enemy.group.position.set(0, 0, 1.5);
  const enemies = list || [enemy];
  const controller = fakeController();
  const cues = [];
  const runtime = createPhantomBladeRuntime({
    getModel: () => model, getEnemies: () => enemies, pickTarget: () => enemies.find((e) => e.alive) || null,
    stepTo: world(), getController: () => controller, isEnabled: () => enabled.on, now: () => clock.t,
    measure: () => null, onCue: (c) => cues.push(c.type),
  });
  let serial = 0;
  const cutOnce = () => {
    const plan = runtime.press({ attackSpeed: 1 });
    if (plan?.action !== 'cut') return plan;
    runtime.started(plan, ++serial);
    clock.t += 120; runtime.noteCue({ type: 'hit', serial }); clock.t += 80; runtime.update();
    return plan;
  };
  const passThrough = () => {
    for (let i = 0; i < PHANTOM_BLADE.frontalCuts; i++) cutOnce();
    const plan = runtime.press({});
    runtime.started(plan);
    return plan;
  };
  return { clock, model, enemy, enemies, controller, runtime, cues, cutOnce, passThrough, enabled };
}
const yawOf = (model) => {
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(model.quaternion);
  return Math.atan2(f.x, f.z);
};

test('§15 the whole combination: frontal cuts, through the enemy, rear cuts, and the hero keeps the final spot', () => {
  const r = rig();
  for (let i = 0; i < PHANTOM_BLADE.frontalCuts; i++) {
    const plan = r.cutOnce();
    assert.equal(plan.stage, 'frontal');
    assert.ok(plan.speed > 0);
  }
  assert.deepEqual([r.model.position.x, r.model.position.z], [0, 0], 'the frontal cuts stand in place');
  const passage = r.runtime.press({});
  assert.equal(passage.action, 'passage');
  r.runtime.started(passage);
  assert.ok(r.runtime.holdsPress(), 'a press now waits for the phantom');
  r.controller.setSwing({ time: 0.1, cancel: 0.22, queued: false });
  r.runtime.update();
  assert.equal(r.runtime.getState().passagePhase, 'waiting', 'the cut on screen plays to its cancel point first');
  r.controller.setSwing({ time: 0.23, cancel: 0.22, queued: false });
  r.runtime.update();
  assert.equal(r.runtime.getState().passagePhase, 'dissolve');
  assert.equal(r.controller.calls.interrupts, 1, 'its recovery gives way to the passage');
  r.clock.t += 70; r.runtime.update();
  assert.equal(r.model.visible, false, 'travelling: unseen');
  assert.ok(r.runtime.hidesModel());
  r.clock.t += 60; r.runtime.update();
  assert.ok(r.model.position.z > 0.2 && r.model.position.z < 1.5 + RING, `on its way: ${r.model.position.z}`);
  r.clock.t += 70; r.runtime.update();
  assert.equal(r.model.visible, true);
  assert.ok(Math.abs(r.model.position.z - (1.5 + RING)) < 1e-6, 'emerged right behind the enemy');
  assert.ok(Math.abs(Math.abs(yawOf(r.model)) - Math.PI) < 1e-6, 'facing the enemy\'s back');
  assert.equal(r.runtime.getState().form, 'phantom');
  for (let i = 0; i < PHANTOM_BLADE.rearCuts; i++) assert.equal(r.cutOnce().stage, 'rear');
  assert.ok(r.cues.includes('complete') && r.cues.includes('materialize'));
  r.clock.t += 200; r.runtime.update();
  assert.equal(r.runtime.getState().form, 'physical');
  assert.ok(Math.abs(r.model.position.z - (1.5 + RING)) < 1e-6, 'never returned to the start');
});

test('§2 §15 stop attacking after the passage: the hero materializes where the phantom stands', () => {
  const r = rig();
  r.passThrough();
  r.runtime.update(); r.clock.t += 70; r.runtime.update(); r.clock.t += 125; r.runtime.update();
  const spot = r.model.position.clone();
  r.clock.t += 701; r.runtime.update();
  assert.ok(r.cues.includes('materialize'));
  assert.ok(r.model.position.distanceTo(spot) < 1e-9, 'stays exactly there');
  assert.equal(r.runtime.isActive(), true, 'still materializing');
  r.clock.t += 120; r.runtime.update();
  assert.equal(r.runtime.isActive(), false);
});

test('§9 §15 dodge-cancel halfway through: out at the closest clear spot, visible, the swing ended, then attack again', () => {
  const r = rig();
  r.passThrough();
  r.runtime.update(); r.clock.t += 70; r.runtime.update(); r.clock.t += 60; r.runtime.update();
  assert.ok(r.runtime.isTravelling());
  const before = r.controller.calls.interrupts;
  assert.equal(r.runtime.cancelForDodge(), true);
  assert.equal(r.model.visible, true);
  assert.ok(r.controller.calls.interrupts > before, 'the rest of the attack is cancelled');
  assert.ok(clearOfBodies(r.model.position, [{ x: 0, z: 1.5, radius: 0.55 }]), 'never inside the enemy');
  assert.ok(r.model.position.z > 0.2, 'not back at the start');
  const next = r.runtime.press({});
  assert.equal(next.action, 'cut', 'dodge -> attack');
  assert.equal(r.runtime.cancelForDodge(), false, 'nothing to cancel: the dodge is the plain dodge');
});

test('§9 a dodge during a frontal or rear cut ends it there; the dodge then starts from that spot', () => {
  const r = rig();
  r.cutOnce();
  r.controller.setSwing({ time: 0.05, cancel: 0.22, queued: false });
  assert.equal(r.runtime.cancelForDodge(), true);
  assert.equal(r.controller.calls.interrupts, 1);
  assert.deepEqual([r.model.position.x, r.model.position.z], [0, 0]);
  const rear = rig();
  rear.passThrough();
  rear.runtime.update(); rear.clock.t += 70; rear.runtime.update(); rear.clock.t += 125; rear.runtime.update();
  rear.cutOnce();
  const spot = rear.model.position.clone();
  assert.equal(rear.runtime.cancelForDodge(), true);
  assert.ok(rear.model.position.distanceTo(spot) < 1e-9, 'materialized where the phantom stood');
  assert.ok(rear.cues.includes('materialize'));
});

test('§9 §13 a phantom that walked into the enemy between cuts materializes clear of it before the dodge', () => {
  const r = rig();
  r.passThrough();
  r.runtime.update(); r.clock.t += 70; r.runtime.update(); r.clock.t += 125; r.runtime.update();
  r.model.position.z -= 0.4; // walked back toward the enemy: inside its clearance (found live, 2026-11-28)
  assert.ok(!clearOfBodies(r.model.position, [{ x: 0, z: 1.5, radius: 0.55 }]));
  assert.equal(r.runtime.cancelForDodge(), true);
  assert.ok(clearOfBodies(r.model.position, [{ x: 0, z: 1.5, radius: 0.55 }]), 'materialized clear of the body');
  assert.ok(r.model.position.z > 1.5, 'out on the side it stood, not back at the start');
});

test('off outside Phantom Blade\'s ground (a duel, a mount, another weapon): the press is the ordinary one', () => {
  const r = rig();
  r.cutOnce();
  r.enabled.on = false;
  assert.equal(r.runtime.press({}), null);
  r.runtime.update();
  assert.equal(r.runtime.isActive(), false, 'a combination under way ends where the hero is');
});

test('§13 one combat entity: the phantom is the hero\'s own model, and nothing here deals damage or grants invulnerability', () => {
  const source = read('src/components/game3d/combat/phantomBlade/phantomBladeRuntime.mjs');
  assert.doesNotMatch(source, /applyDamage|resolveAXEHeroStrike|landStrike|Invul|dodgeVanish/);
  const world3d = read('src/components/game3d/GameWorld3D.jsx');
  const branch = world3d.slice(world3d.indexOf("} else if (phantomPress?.action === 'passage') {"));
  const body3 = branch.slice(0, branch.indexOf('} else {'));
  assert.match(body3, /phantomBlade\.started\(phantomPress\)/);
  assert.match(body3, /playerAttackCooldown\.current = basicAttackCooldown/, 'the passage press keeps the basic cooldown');
  assert.doesNotMatch(body3, /startDodgeVanish|playerInvulTimer|landStrike|applyDamage/, 'no strike, no invulnerability');
});

// ------------------------------------------------------------------------------------------------ the controller

const built = buildSync({
  entryPoints: ['src/components/game3d/player/LunaDashboardPlayerController.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
}).outputFiles;
function controllerFor(clock = { seconds: 0 }) {
  const runtime = { exports: {} };
  new Function('module', 'exports', 'require', 'performance', built[0].text)(
    runtime, runtime.exports, createRequire(import.meta.url), { now: () => clock.seconds * 1000 });
  const root = new THREE.Object3D();
  const mixer = new THREE.AnimationMixer(root);
  const clip = (name, duration, userData = {}) => {
    const c = new THREE.AnimationClip(name, duration, [new THREE.VectorKeyframeTrack('.position', [0, duration], [0, 0, 0, 0, 0, 0])]);
    c.userData = userData;
    return c;
  };
  const controller = runtime.exports.createLunaDashboardPlayerController({ mixer });
  controller.bindClips({
    idle: clip('idle', 1),
    daggerLight1: clip('daggerLight1', 0.333, { combo: 'daggerLight', index: 0, windUp: 0.04, hit: 0.12, sweep: [0.04, 0.18], cancel: 0.22 }),
    daggerLight2: clip('daggerLight2', 0.367, { combo: 'daggerLight', index: 1, windUp: 0.06, hit: 0.15, sweep: [0.06, 0.22], cancel: 0.26 }),
    dodgeRollForward: clip('dodgeRollForward', 0.5),
  });
  const step = (seconds) => { clock.seconds += seconds; controller.updateAnimation(seconds); mixer.update(seconds); };
  return { controller, mixer, clock, root, step };
}

test('controller: a combo clip\'s own timing, read for the cadence fit', () => {
  const { controller } = controllerFor();
  assert.deepEqual(controller.getWeaponComboTiming('daggerLight', 1), { state: 'daggerLight2', duration: 0.367, hit: 0.15, cancel: 0.26 });
  assert.equal(controller.getWeaponComboTiming('swordCombo', 0), null, 'no such clip on this body');
});

test('§9 controller: a dodge first asks the Phantom Blade hook; cut before its contact the swing lands nothing', () => {
  const { controller, root, step } = controllerFor();
  let asked = 0;
  controller.setDodgeCancel(() => { asked += 1; return !!controller.interruptWeaponCombo(); });
  assert.equal(controller.HandleCombat('daggerLight', { hitIndex: 1 }), true);
  step(0.05);
  assert.ok(!controller.pollComboEvents().some((e) => e.type === 'hit'), 'before its contact frame (0.15 s)');
  assert.equal(controller.requestDodge(new THREE.Vector3(0, 0, 1), 'forward'), true, 'the dodge cuts the swing');
  assert.equal(asked, 1);
  for (let i = 0; i < 10; i++) { step(0.05); assert.deepEqual(controller.pollComboEvents(), [], 'no hit cue: no damage'); }
  // the dodge's own lock, then the next attack (§9 step 5)
  assert.equal(controller.HandleCombat('daggerLight', { hitIndex: 0 }), false, 'not during the dodge');
  for (let i = 0; i < 20; i++) { step(0.05); controller.updateMotion(root, 0.05, 0, () => 0); }
  assert.equal(controller.HandleCombat('daggerLight', { hitIndex: 0 }), true, 'dodge -> attack');
});

test('§9 controller: a hit that already landed stays landed when a dodge cancels the rest', () => {
  const { controller, step } = controllerFor();
  controller.setDodgeCancel(() => !!controller.interruptWeaponCombo());
  controller.HandleCombat('daggerLight', { hitIndex: 0 });
  step(0.15);
  const cues = controller.pollComboEvents().map((e) => e.type);
  assert.ok(cues.includes('hit'), 'the contact frame passed: the world landed this strike');
  const interrupted = { value: null };
  controller.setDodgeCancel(() => { interrupted.value = controller.interruptWeaponCombo(); return !!interrupted.value; });
  assert.equal(controller.requestDodge(new THREE.Vector3(0, 0, 1), 'forward'), true);
  assert.equal(interrupted.value.hitSent, true);
});

test('§9 controller: a dodge asks the hook with no swing on screen too (a phantom between cuts materializes first)', () => {
  const { controller } = controllerFor();
  let asked = 0;
  controller.setDodgeCancel(() => { asked += 1; return true; });
  assert.equal(controller.requestDodge(new THREE.Vector3(0, 0, 1), 'forward'), true);
  assert.equal(asked, 1, 'asked before the dodge starts, though nothing was busy');
});

test('controller: with no Phantom Blade attack under way the hook ends nothing, and the dodge cuts the swing itself (owner 2026-12-07)', () => {
  // before 2026-12-07 a swing refused a dodge until its cancel point; the owner: "you should be able to dodge out that combo"
  for (const hooked of [false, true]) {
    const { controller, step } = controllerFor();
    let asked = 0;
    if (hooked) controller.setDodgeCancel(() => { asked += 1; return false; });
    controller.HandleCombat('daggerLight', { hitIndex: 0 });
    step(0.05);
    assert.equal(controller.requestDodge(new THREE.Vector3(0, 0, 1), 'forward'), true, hooked ? 'a hook with nothing to end: the dodge still cuts the swing' : 'no hook: the dodge cuts the swing');
    if (hooked) assert.equal(asked, 1, 'the hook is still asked first');
  }
});

// ------------------------------------------------------------------------------------------------ the world's wiring

test('GameWorld3D: one runtime, PvE dagger left clicks only, held presses, the walk gate, the dodge hook, cleanup', () => {
  const src = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(src, /const phantomBlade = createPhantomBladeRuntime\(\{/);
  assert.match(src, /isEnabled: \(\) => !isMountedRef\.current && !window\.__activeDuel && !dedicatedMode/, 'off in duels');
  // (in the air the Dagger pack's air chain takes the press, and a switch from the bow carries its count: unreal combos)
  assert.match(src, /basicMeleeKind === 'daggerLight' && !isMountedRef\.current\s*(&& !\(playerAnim\?\.getAirState\?\.\(\)\.airborne && playerAnim\?\.hasPackCombo\?\.\('daggerAir'\)\)\s*)?(\/\/[^\n]*\s*)?\? phantomBlade\.press\(/);
  assert.match(src, /\.\.\.\(phantomCut \? \{ hitIndex: phantomCut\.hitIndex, speed: phantomCut\.speed \} : \{\}\),/);
  assert.match(src, /if \(phantomCut && swingAccepted\) phantomBlade\.started\(phantomCut, playerAnim\.getLastSwingSerial\?\.\(\)\);/);
  assert.match(src, /const phantomHoldsPress = attackPressed\.current && phantomBlade\.holdsPress\(\);/);
  assert.match(src, /phantomBlade\.noteCue\(cue\);/);
  assert.match(src, /phantomBlade\.update\(\);\s*\n\s*\/\/ Glue player feet to terrain/, 'after the walk, before the feet are glued');
  // (the bow's spirit manifestation shares the visibility line since 2026-11-28: player/bowManifestationRuntime.mjs)
  assert.match(src, /if \(!dodgeVanish\.active && !phantomBlade\.hidesModel\(\)( && !bowSpirit\.hidesModel\(\))?\) model\.visible = true;/);
  assert.match(src, /playerAnim\.setDodgeCancel\?\.\(\(\) => phantomBlade\.cancelForDodge\(\)\);/);
  assert.match(src, /phantomBlade\.cancel\('death'\);/);
  assert.match(src, /phantomBlade\.dispose\(\);/);
  // the stepTo probe walks the hero's own collision
  assert.match(src, /moveWorldActor\(phantomProbe, to\.x - from\.x, to\.z - from\.z, false\);/);
});

test('§5 §15 the melee check reads the hero\'s true facing, so a rear cut after the turn reaches the enemy at any heading', async () => {
  const { isInFacingArc, pickForwardCombatTargets } = await import('../src/components/game3d/combat/FreeAimCombatTargets.mjs');
  const hero = new THREE.Object3D();
  const trueYaw = (o) => new THREE.Euler().setFromQuaternion(o.quaternion, 'YXZ').y;
  for (const deg of [0, 45, 100, 170, 180, -135, -95]) {
    const yaw = deg * Math.PI / 180;
    hero.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const ahead = { x: Math.sin(yaw) * 1.5, z: Math.cos(yaw) * 1.5 };
    assert.ok(isInFacingArc({ x: 0, z: 0 }, trueYaw(hero), ahead), `${deg}°: a foe straight ahead is in front`);
    const enemy = { id: 'e', alive: true, group: { visible: true, position: ahead } };
    assert.equal(pickForwardCombatTargets({ enemies: [enemy], origin: { x: 0, z: 0 }, yaw: trueYaw(hero), maxRange: 2 }).length, 1);
    if (Math.abs(deg) >= 135) assert.equal(isInFacingArc({ x: 0, z: 0 }, hero.rotation.y, ahead), false,
      `${deg}°: rotation.y puts it behind (the bug the strike pick had)`);
  }
  const src = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(src, /const heroFacingYaw = \(actor\) => facingEuler\.setFromQuaternion\(actor\.quaternion, 'YXZ'\)\.y;/);
  assert.match(src, /yaw: heroFacingYaw\(model\), maxRange: attackRange,/, 'the PvE strike pick');
  assert.match(src, /yaw: heroFacingYaw\(actor\), maxRange: ENEMY_ATTACK_RANGE/, 'the passage target pick');
});
