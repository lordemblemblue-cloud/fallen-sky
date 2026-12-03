// The bow's spirit manifestation (owner 2026-11-28; docs/game3d/BOW_SPIRIT_20261128.md): where the spirits stand, the
// runtime that drives them through three shots and the finisher, the dodge from a spirit, and the spirits' ghosts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import * as THREE from 'three';
import { BOW_CINEMATIC, resolveBowCinematicConfig } from '../src/components/game3d/combat/BowCinematicRules.mjs';
import {
  groundDirection, turnDirection, manifestationSpot, manifestationBearing, finisherSpots, validateSpiritSpot,
} from '../src/components/game3d/combat/bowManifestation.mjs';
import { createBowCinematic } from '../src/components/game3d/player/bowCinematicCamera.mjs';
import { createBowManifestationRuntime } from '../src/components/game3d/player/bowManifestationRuntime.mjs';
import { planBowHop, hopBearing, createBowHopFlight, hopTravelShare, bowDanceInput, planBowDance, validateBowDancePath } from '../src/components/game3d/combat/bowHopCombo.mjs';
import { createBowSpiritVfx } from '../src/components/game3d/vfx/Game3DBowSpiritVfx.mjs';
import { BLINK_DODGE } from '../src/components/game3d/player/game3dBlinkDodge.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const at = (x = 0, y = 0, z = 0) => ({ x, y, z });
const near = (a, b, eps = 1e-9, m = '') => assert.ok(Math.abs(a - b) <= eps, `${m} ${a} vs ${b}`);
const nearPoint = (p, q, eps = 1e-9, m = '') => { near(p.x, q.x, eps, m + ' x'); near(p.z, q.z, eps, m + ' z'); };
const point3 = (v) => ({ x: v.x, y: v.y, z: v.z });

test("the owner's values: 3 shots, 3.5 m (the blink's distance), left, right, forward; the open choices are defaults", () => {
  assert.equal(BOW_CINEMATIC.sequence.standardLength, 3);
  assert.equal(BOW_CINEMATIC.sequence.displacementMeters, BLINK_DODGE.distance);
  assert.deepEqual([...BOW_CINEMATIC.manifestation.bearingsDeg], [90, -90, 0], 'straight back stands on the camera');
  assert.equal(BOW_CINEMATIC.manifestation.around, 'hero');
  assert.equal(BOW_CINEMATIC.manifestation.noTarget, 'aim');
  assert.equal(BOW_CINEMATIC.manifestation.finisher, 'volley');
  const tuned = resolveBowCinematicConfig({ manifestation: { around: 'target', bearingsDeg: [45, '-45'], applyRapidFire: false } });
  assert.equal(tuned.manifestation.around, 'target');
  assert.deepEqual([...tuned.manifestation.bearingsDeg], [45, -45]);
  assert.equal(tuned.manifestation.applyRapidFire, false);
  const refused = resolveBowCinematicConfig({ manifestation: { around: 'moon', bearingsDeg: ['x'], enabled: 'yes' } });
  assert.equal(refused.manifestation.around, 'hero');
  assert.deepEqual([...refused.manifestation.bearingsDeg], [90, -90, 0]);
  assert.equal(refused.manifestation.enabled, true);
});

test('the sides: left, right and ahead on the line toward the target, at 3.5 m around the hero', () => {
  nearPoint(turnDirection({ x: 0, z: 1 }, 90), { x: 1, z: 0 }, 1e-12, 'left of +Z is +X');
  nearPoint(turnDirection({ x: 0, z: 1 }, -90), { x: -1, z: 0 }, 1e-12);
  nearPoint(turnDirection({ x: 0, z: 1 }, 180), { x: 0, z: -1 }, 1e-12);
  const origin = at(2, 0.5, 2), target = at(2, 1, 12);
  const spots = [0, 1, 2].map((index) => manifestationSpot({ origin, target, index }));
  nearPoint(spots[0].desired, { x: 5.5, z: 2 }, 1e-9, 'left');
  nearPoint(spots[1].desired, { x: -1.5, z: 2 }, 1e-9, 'right');
  nearPoint(spots[2].desired, { x: 2, z: 5.5 }, 1e-9, 'forward');
  const back = resolveBowCinematicConfig({ manifestation: { bearingsDeg: [180] } });
  nearPoint(manifestationSpot({ origin, target, index: 0, config: back }).desired, { x: 2, z: -1.5 }, 1e-9, 'behind, one value away');
  for (const s of spots) {
    near(Math.hypot(s.desired.x - origin.x, s.desired.z - origin.z), 3.5, 1e-9, 'a new side each shot, always 3.5 m');
    assert.equal(s.desired.y, origin.y, 'the sweep finds the ground');
    assert.deepEqual(s.face, target, 'every spirit faces the target');
  }
  assert.equal(manifestationBearing(3), 90, 'a fourth shot (another sequence) starts over');
  // no target: the reticle's aim point; nor that: the camera's forward
  nearPoint(manifestationSpot({ origin: at(), aimPoint: at(-10, 0, 0), index: 0 }).desired, { x: 0, z: 3.5 });
  nearPoint(manifestationSpot({ origin: at(), aimDirection: { x: 0, z: -2 }, index: 0 }).desired, { x: -3.5, z: 0 });
});

test("the other reading (around 'target'), and the finisher always around the hero", () => {
  const cfg = resolveBowCinematicConfig({ manifestation: { around: 'target' } });
  const origin = at(0, 0, 0), target = at(0, 0, 10);
  const left = manifestationSpot({ origin, target, index: 0, config: cfg });
  nearPoint(left.desired, { x: -3.5, z: 10 }, 1e-9, 'a ring around the target, 0 deg facing the hero');
  near(Math.hypot(left.desired.x - target.x, left.desired.z - target.z), 3.5, 1e-9);
  const ring = finisherSpots({ origin, target, config: cfg });
  assert.equal(ring.length, 3);
  for (const s of ring) near(Math.hypot(s.desired.x, s.desired.z), 3.5, 1e-9, '"Every spirit reappears around you"');
});

test("a spirit's spot is the hero's own collision walked toward it, and is kept out of enemies' bodies", () => {
  const wallSweep = (from, dir, distance) => { const reach = Math.min(distance, 2); return { x: from.x + dir.x * reach, y: 0.3, z: from.z + dir.z * reach, travelled: reach, blocked: reach < distance ? 'wall' : null }; };
  const spot = validateSpiritSpot({ origin: at(), desired: at(3.5, 0, 0), sweep: wallSweep });
  assert.deepEqual(spot, { x: 2, y: 0.3, z: 0, travelled: 2, blocked: 'wall' }, 'never through the wall');
  const pushed = validateSpiritSpot({ origin: at(), desired: at(3.5, 0, 0), sweep: wallSweep, clear: (p) => ({ ...p, z: p.z + 1 }) });
  assert.equal(pushed.z, 1, 'moved clear of a body');
  assert.deepEqual(validateSpiritSpot({ origin: at(1, 0, 1), desired: at(1, 0, 1) }), { x: 1, y: 0, z: 1, travelled: 0, blocked: null });
  assert.equal(groundDirection(at(), at()), null);
});

// ------------------------------------------------------------------------------------------------- the runtime
// hop: the hop combo (owner 2026-11-29, the default); false: the 2026-11-28 spirit manifestation
function rig({ stepTo = (from, to) => ({ x: to.x, z: to.z, y: 0 }), enabled = true, hop = false, launchHop = null, hasClip = null } = {}) {
  const model = new THREE.Object3D();
  const cinematic = createBowCinematic({ overrides: { hop: { enabled: hop } } });
  const calls = { show: [], dissolve: [], hideAll: 0, capture: 0, afterimage: [], trail: [], flick: [], volley: [], interrupts: 0 };
  const spirits = {
    show: (slot, o) => calls.show.push({ slot, ...o }), dissolve: (slot, s) => calls.dissolve.push({ slot, s }),
    dissolveAll: (s) => calls.dissolve.push({ slot: 'all', s }), hideAll: () => { calls.hideAll += 1; },
    capturePose: () => { calls.capture += 1; }, update: () => {}, describe: () => ({}),
  };
  const blinkVfx = { afterimage: (o) => calls.afterimage.push(o), trail: (o) => calls.trail.push(o) };
  const ink = { flickAt: (o) => calls.flick.push(o) };
  const controller = { interruptWeaponCombo: () => { calls.interrupts += 1; } };
  const runtime = createBowManifestationRuntime({ getModel: () => model, cinematic, spirits, blinkVfx, ink, stepTo,
    getController: () => controller, isEnabled: () => enabled, launchHop, hasClip });
  runtime.setVolley((from) => calls.volley.push({ ...from }));
  const tick = (nowMs) => { cinematic.update(nowMs, { dodgeSerial: 0, physical: model.position }); runtime.update(nowMs, 0.016); };
  return { model, cinematic, runtime, calls, tick };
}

test('2026-11-28 mode, three shots: the body vanishes, a spirit on a new side each shot looses its arrow, then all three fire at once', () => {
  const { model, cinematic, runtime, calls, tick } = rig();
  const target = at(0, 1, 10);
  tick(0);
  const first = runtime.planShot({ nowMs: 0, target });
  assert.equal(first.index, 0);
  nearPoint(first.spot, { x: 3.5, z: 0 }, 1e-9, 'left');
  assert.equal(runtime.hidesModel(), true, 'the body vanished');
  assert.equal(model.visible, false);
  assert.deepEqual(calls.afterimage[0].at, at(), 'its ink left where it stood');
  assert.equal(calls.trail.length, 1, 'the directional displacement');
  assert.equal(calls.show[0].slot, 0);
  assert.equal(calls.show[0].pose, 'live');
  near(calls.show[0].seconds, 0.15, 1e-12, 'over the displacement time');
  nearPoint(cinematic.frame().manifestation, { x: 3.5, z: 0 }, 1e-9, 'the camera leans toward it');
  runtime.arrowLoosed({ from: first.spot, toward: target });
  assert.equal(calls.flick.length, 1, "the Jade flick at the spirit's bow");
  assert.equal(calls.flick[0].weapon, 'bow');
  cinematic.release(190, model.position);
  tick(300);
  const second = runtime.planShot({ nowMs: 500, target });
  nearPoint(second.spot, { x: -3.5, z: 0 }, 1e-9, 'right');
  assert.deepEqual(calls.dissolve.at(-1), { slot: 0, s: 0.08 }, 'the last spirit lets go');
  cinematic.release(690, model.position);
  const third = runtime.planShot({ nowMs: 1000, target });
  nearPoint(third.spot, { x: 0, z: 3.5 }, 1e-9, 'forward');
  assert.equal(runtime.planShot({ nowMs: 1001, target }) !== null, true);
  // (a fourth press before the third arrow leaves is a fourth step of a still-open sequence; the press gate is the world's)
  const fresh = rig();
  fresh.tick(0);
  for (const [t, r] of [[0, 190], [500, 690], [1000, 1190]]) { fresh.runtime.planShot({ nowMs: t, target }); fresh.cinematic.release(r, fresh.model.position); }
  assert.equal(fresh.runtime.planShot({ nowMs: 1200, target }), null, "during the finisher's return: a plain arrow");
  fresh.tick(1300);
  assert.equal(fresh.model.visible, false, 'still returning');
  fresh.tick(1316); // the return (125 ms) is over: the finisher
  assert.equal(fresh.model.visible, true, 'back at the original combo position');
  const finisherShows = fresh.calls.show.slice(-3);
  assert.deepEqual(finisherShows.map((s) => s.slot), [0, 1, 2]);
  assert.ok(finisherShows.every((s) => s.pose === 'captured'), 'in the last arrow\'s release pose');
  assert.equal(fresh.calls.volley.length, 0, 'not before they have appeared');
  fresh.tick(1316 + 150);
  assert.equal(fresh.calls.volley.length, 3, '"All spirits fire at once"');
  for (const v of fresh.calls.volley) near(Math.hypot(v.x, v.z), 3.5, 1e-9, 'each from its spot around the hero');
  assert.deepEqual(fresh.calls.dissolve.at(-1), { slot: 'all', s: 0.08 });
  fresh.tick(2000);
  assert.equal(fresh.runtime.describe().finisher, null);
});

test('stopping: no attack for 700 ms dissolves the spirit and returns the hero to the original combo position', () => {
  const { model, cinematic, runtime, calls, tick } = rig();
  tick(0);
  const shot = runtime.planShot({ nowMs: 0, target: at(0, 0, 10) });
  cinematic.release(190, model.position);
  tick(800);
  assert.equal(model.visible, false, 'still inside the window');
  tick(891); // 190 + 700
  assert.deepEqual(calls.dissolve.at(-1), { slot: 0, s: 0.08 });
  assert.deepEqual(calls.trail.at(-1).from, shot.spot, 'the return displacement, from the spirit');
  assert.deepEqual(calls.trail.at(-1).to, at(), 'to the original combo position');
  tick(1000);
  assert.equal(model.visible, false, 'returning (125 ms)');
  tick(1017);
  assert.equal(model.visible, true);
  assert.equal(runtime.hidesModel(), false);
  assert.deepEqual(model.position, new THREE.Vector3(0, 0, 0), 'the body never moved');
});

test("a dodge from a spirit: the hero materializes at its validated spot, the shot is cut, the dodge starts there", () => {
  const wall = (from, to) => (to.x > 2 ? null : { x: to.x, z: to.z, y: 0 }); // a wall at x = 2
  const { model, cinematic, runtime, calls, tick } = rig({ stepTo: wall });
  tick(0);
  const shot = runtime.planShot({ nowMs: 0, target: at(0, 0, 10) });
  assert.ok(shot.spot.x <= 2 + 1e-9 && shot.spot.x > 1.5, `the spirit stops at the wall (${shot.spot.x})`);
  assert.equal(runtime.ownsInk({ type: 'hit', kind: 'bowQuick' }), true, 'its ink is the spirit\'s, not the unseen body\'s');
  assert.equal(runtime.cancelForDodge(), true);
  near(model.position.x, shot.spot.x, 1e-9, 'materialized at the spirit');
  assert.equal(model.visible, true);
  assert.equal(calls.interrupts, 1, 'the shot under way is cut, so the dodge is granted at once');
  assert.ok(calls.hideAll > 0, 'the spirit becomes the hero');
  assert.equal(runtime.cancelForDodge(), false, 'nothing to cancel any more');
  assert.equal(runtime.ownsInk({ type: 'hit', kind: 'bowQuick' }), false);
  // the dodge's counter commits the sequence on the next update: full camera tracking at the new spot
  cinematic.update(16, { dodgeSerial: 0, physical: model.position });
  cinematic.update(32, { dodgeSerial: 1, physical: model.position });
  assert.equal(cinematic.frame().phase, 'idle');
});

test('no spirit when it does not apply: duels, riding, another weapon, switched off', () => {
  assert.equal(rig({ enabled: false }).runtime.planShot({ nowMs: 0, target: at(0, 0, 5) }), null);
  assert.equal(rig({ enabled: false, hop: true }).runtime.planShot({ nowMs: 0, target: at(0, 0, 5) }), null);
  const off = rig();
  off.cinematic.setTuning({ manifestation: { enabled: false } });
  assert.equal(off.runtime.planShot({ nowMs: 0, target: at(0, 0, 5) }), null);
  assert.equal(off.model.visible, true);
});

// ------------------------------------------------------------------------------------------------- the hop combo
// the world's movement step: the hop in flight carries the hero (x and z; y too when nothing lifted them)
const fly = (r) => {
  let step;
  do {
    step = r.runtime.stepHop(0.05);
    if (step) { r.model.position.x = step.x; r.model.position.z = step.z; if (!step.lifted) r.model.position.y = step.y; }
  } while (step && !step.done);
};
// where `to` lies from `from`, measured against the line toward `target`: { ahead, left } (unit cosines)
const sideOf = (from, to, target) => {
  const d = groundDirection(from, target), m = groundDirection(from, to);
  return { ahead: d.x * m.x + d.z * m.z, left: m.x * d.z - m.z * d.x };
};

test("the hop combo, the owner's answers (MI-FS-BOW-06): back, right, left; no attack-driven jump; a spin on the last", () => {
  assert.deepEqual({ ...BOW_CINEMATIC.hop, bearingsDeg: [...BOW_CINEMATIC.hop.bearingsDeg] },
    { enabled: true, distanceMeters: 3.5, bearingsDeg: [180, -90, 90], riseMeters: 0, spiritsAlongTheWay: true,
      spinDeg: 360, spinMs: 300, clips: true, releaseAfterMs: 200 });
  near(BOW_CINEMATIC.hop.distanceMeters, BLINK_DODGE.distance, 1e-12, 'the blink dodge distance');
  near(BOW_CINEMATIC.hop.spinMs, BOW_CINEMATIC.timing.rapidFireIntervalMs, 1e-12, 'the spin ends about as the finisher begins');
  const tuned = resolveBowCinematicConfig({ hop: { enabled: false, riseMeters: '1.5', bearingsDeg: [90], spiritsAlongTheWay: false,
    spinDeg: -360, spinMs: 450 } });
  assert.deepEqual([tuned.hop.enabled, tuned.hop.riseMeters, [...tuned.hop.bearingsDeg], tuned.hop.spiritsAlongTheWay, tuned.hop.spinDeg, tuned.hop.spinMs],
    [false, 0, [90], false, -360, 450], 'a spin may turn right, but legacy rise tuning is ignored');
  const refused = resolveBowCinematicConfig({ hop: { enabled: 'yes', distanceMeters: -2, riseMeters: null, bearingsDeg: ['x'], spinMs: -1, spinDeg: 'x' } });
  assert.deepEqual([refused.hop.enabled, refused.hop.distanceMeters, refused.hop.riseMeters, [...refused.hop.bearingsDeg], refused.hop.spinMs, refused.hop.spinDeg],
    [true, 3.5, 0, [180, -90, 90], 300, 360]);
  const plan = planBowHop({ origin: at(2, 0.5, 2), target: at(2, 1, 12), index: 0 });
  nearPoint(plan.desired, { x: 2, z: -1.5 }, 1e-9, 'back: away from the target');
  assert.equal(hopBearing(3), 180, 'a fourth hop (another sequence) starts over');
  // the flight: eased like the blink's, over its time, then done at the end it was given
  const flight = createBowHopFlight();
  assert.equal(flight.update(0.1), null, 'idle');
  flight.start({ from: at(), to: at(0, 0, -3.5), seconds: 0.15 });
  near(flight.update(0.075).z, -3.5 * hopTravelShare(0.075, 0.15), 1e-12, 'half the time, half the way');
  const end = flight.update(0.1);
  assert.deepEqual([end.z, end.done, flight.isActive()], [-3.5, true, false]);
});

test('dance combo: diagonal retreat, then two continuous flank arcs, with a spirit shooting from each departure', () => {
  const r = rig({ hop: true });
  const { model, cinematic, runtime, calls, tick } = r;
  const target = at(0, 1, 10);
  tick(0);
  const first = runtime.planShot({ nowMs: 0, target });
  assert.equal(first.hop, true);
  assert.deepEqual(first.spot, at(), 'the spirit stays where the hero took off');
  nearPoint(first.to, { x: -3.5 / Math.SQRT2, z: -3.5 / Math.SQRT2 }, 1e-8, 'diagonal retreat');
  assert.equal(runtime.hopping(), true);
  assert.equal(runtime.hidesModel(), false, 'the hero never vanishes: they move');
  assert.equal(model.visible, true);
  assert.equal(calls.afterimage.length, 1, 'departure ghost without hiding the hero');
  assert.equal(cinematic.frame().manifestation, null, 'no lean: the camera follows the hero');
  assert.deepEqual([calls.show[0].slot, calls.show[0].pose], [0, 'live'], 'the spirit draws and looses with the hero');
  assert.equal(calls.trail.length, 1, 'the hop leaves its stroke');
  fly(r);
  nearPoint(model.position, first.to, 1e-9, 'the hero is where the dance step ended');
  assert.equal(runtime.hopping(), false);
  // the release frame: the hero's arrow (no flick from the combo: the bow's own ink) and the spirit's (its Jade flick)
  runtime.arrowLoosed({ from: point3(model.position), toward: target, spirit: false });
  assert.equal(calls.flick.length, 0);
  runtime.arrowLoosed({ from: first.spot, toward: target, spirit: true });
  assert.equal(calls.flick.length, 1);
  assert.deepEqual(calls.dissolve.at(-1), { slot: 0, s: 0.08 }, 'the spirit lets go once it has shot');
  cinematic.release(190, model.position);
  tick(300);
  const second = runtime.planShot({ nowMs: 500, target });
  const s2 = sideOf(second.origin, second.to, target);
  assert.ok(second.curved && s2.left < -0.9, 'curves around the right flank');
  assert.ok(Math.hypot(second.to.x - second.origin.x, second.to.z - second.origin.z) <= 3.5 + 1e-9);
  near(Math.hypot(second.to.x-target.x,second.to.z-target.z),Math.hypot(second.origin.x-target.x,second.origin.z-target.z),1e-8);
  fly(r);
  cinematic.release(690, model.position);
  const third = runtime.planShot({ nowMs: 1000, target });
  const s3 = sideOf(third.origin, third.to, target);
  assert.ok(third.curved && s3.left < -0.9, 'continues the flank arc rather than reversing');
  fly(r);
  cinematic.release(1190, model.position);
  const where = point3(model.position);
  tick(1300); tick(1316); // the return time passes; nothing returns: the finisher around the hero where they are
  nearPoint(model.position, where, 1e-12, 'the hero stays');
  assert.equal(calls.trail.length, 3, 'no stroke back to an origin');
  tick(1466);
  assert.equal(calls.volley.length, 3, '"All spirits fire at once"');
  for (const v of calls.volley) near(Math.hypot(v.x - where.x, v.z - where.z), 3.5, 1e-9, 'around the hero');
});

test('dance input follows the camera and normalizes all diagonals', () => {
  const basis = { forward: {x:0,z:1}, right:{x:1,z:0} };
  assert.equal(bowDanceInput({},basis),null);
  assert.equal(bowDanceInput({w:true,s:true},basis),null);
  for (const keys of [{w:true},{a:true},{s:true},{d:true},{w:true,a:true},{w:true,d:true},{s:true,a:true},{s:true,d:true}]) {
    const dir=bowDanceInput(keys,basis);
    near(Math.hypot(dir.x,dir.z),1,1e-12);
    const p=planBowDance({origin:at(),target:at(0,0,10),steer:dir});
    assert.equal(p.controlled,true);
    nearPoint(p.desired,{x:dir.x*3.5,z:dir.z*3.5},1e-9);
  }
});
test('dance path length is capped; wall or enemy boundary stops the curved path', () => {
  const from=at(0,0,4), target=at(), plan=planBowDance({origin:from,target,index:1});
  const sweep=(p,d,r)=>({x:p.x+d.x*r,y:p.y,z:p.z+d.z*r,blocked:null});
  const full=validateBowDancePath({from,plan,sweep});
  assert.ok(plan.curved && full.travelled<=3.5+1e-9);
  assert.ok(full.points.length>2);
  for(const p of full.points) near(Math.hypot(p.x,p.z),4,1e-8);
  const blocked=validateBowDancePath({from,plan,sweep,clear:p=>Math.abs(p.x)<0.8});
  assert.equal(blocked.blocked,'body');
  assert.ok(blocked.travelled<full.travelled);
  const flight=createBowHopFlight();
  flight.start({from,to:full.end,path:full.points,seconds:0.15});
  const middle=flight.update(0.075);
  assert.ok(Math.hypot(middle.x,middle.z)>3.99);
  assert.equal(flight.update(0.075).done,true);
});
test('bow attacks never relaunch the player, even with stale rise tuning; existing air movement owns height', () => {
  const launches = [];
  const target = at(0, 0, 10);
  for (const height of [0, 2]) {
    for (let chain = 0; chain < 10; chain++) {
      const r = rig({ hop: true, launchHop: (options) => { launches.push(options); return true; } });
      r.cinematic.setTuning({ hop: { riseMeters: 3.24 } });
      r.model.position.y = height;
      r.tick(0);
      for (const nowMs of [0, 500, 1000]) {
        const shot = r.runtime.planShot({ nowMs, target });
        assert.equal(shot.hop, true, 'directional combo remains enabled');
        const move = r.runtime.stepHop(0.15);
        assert.equal(move.lifted, height > 0, 'only existing air movement owns Y');
        assert.ok(Math.hypot(move.x - r.model.position.x, move.z - r.model.position.z) > 0);
        r.model.position.x = move.x;
        r.model.position.z = move.z;
        if (!move.lifted) r.model.position.y = move.y;
        assert.equal(r.model.position.y, height);
        r.cinematic.release(nowMs + 190, r.model.position);
      }
    }
  }
  assert.deepEqual(launches, [], '60 accepted shots never invoke the jump hook');
});

test("a hop never goes through a wall: the hero's own collision walked toward its end, on the ground under them", () => {
  const wall = (from, to) => (to.z < -2 ? null : { x: to.x, z: to.z, y: 0 }); // a wall at z = -2, behind the hero
  const r = rig({ hop: true, stepTo: wall });
  r.tick(0);
  const shot = r.runtime.planShot({ nowMs: 0, target: at(0, 0, 10) });
  assert.ok(shot.to.z >= -2 - 1e-9 && shot.to.z < -1.5, `the hop stops at the wall (${shot.to.z})`);
  assert.equal(shot.blocked, 'wall');
  const high = rig({ hop: true, stepTo: wall });
  high.model.position.y = 3; // in the air: the sweep still runs on the ground under the hero, not "off a ledge"
  high.tick(0);
  const fromAir = high.runtime.planShot({ nowMs: 0, target: at(0, 0, 10) });
  assert.ok(fromAir.to.z < -1.5, `the hop from the air travels (${fromAir.to.z})`);
});

test('a dodge in the hop combo stops the hop where the hero is, cuts the shot and lets the spirits go', () => {
  const r = rig({ hop: true });
  r.tick(0);
  r.runtime.planShot({ nowMs: 0, target: at(0, 0, 10) });
  const step = r.runtime.stepHop(0.05);
  r.model.position.set(step.x, step.y, step.z);
  const there = point3(r.model.position);
  assert.equal(r.runtime.cancelForDodge(), true);
  assert.equal(r.runtime.hopping(), false, 'the hop stops');
  assert.deepEqual(point3(r.model.position), there, 'nothing to materialize: the dodge starts where the hero is');
  assert.equal(r.calls.interrupts, 1, 'the shot under way is cut, so the dodge is granted at once');
  assert.ok(r.calls.hideAll > 0, 'the spirits let go');
  assert.equal(r.runtime.cancelForDodge(), false, 'nothing to cancel any more');
});

test('stopping in the hop combo: the spirit dissolves after 700 ms, the hero stays where the hops took them', () => {
  const r = rig({ hop: true });
  r.tick(0);
  const shot = r.runtime.planShot({ nowMs: 0, target: at(0, 0, 10) });
  fly(r);
  r.cinematic.release(190, r.model.position);
  r.tick(891);
  assert.deepEqual(r.calls.dissolve.at(-1), { slot: 0, s: 0.08 });
  r.tick(1100);
  nearPoint(r.model.position, shot.to, 1e-9);
  assert.equal(r.model.visible, true);
  assert.equal(r.calls.trail.length, 1, 'only the hop\'s own stroke');
});

test('the last hop spins the body once around, on top of the world\'s facing, and ends where it began', () => {
  const r = rig({ hop: true });
  const facing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4); // where the aim turns the body
  const yawOf = (q) => { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z); };
  const turn = (a) => ((a % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; // to -pi..pi
  // one world frame: the hop step (movement), the facing step (a slerp toward the aim), then the runtime's update
  const frame = (nowMs) => {
    r.runtime.stepHop(0.016);
    r.model.quaternion.slerp(facing, 0.2);
    r.cinematic.update(nowMs, { dodgeSerial: 0, physical: r.model.position });
    r.runtime.update(nowMs, 0.016);
  };
  r.model.quaternion.copy(facing);
  r.tick(0);
  for (const [t, rel] of [[0, 190], [500, 690]]) {
    const shot = r.runtime.planShot({ nowMs: t, target: at(0, 1, 10) });
    assert.equal(shot.spins, false, 'no spin on the first two hops');
    r.cinematic.release(rel, r.model.position);
  }
  frame(900);
  near(turn(yawOf(r.model.quaternion) - 0.4), 0, 1e-9, 'untouched before the last hop');
  const last = r.runtime.planShot({ nowMs: 1000, target: at(0, 1, 10) });
  assert.equal(last.spins, true);
  // eased over 300 ms, toward the left (+), on top of the facing the world gave the body that frame
  const ease = (u) => u * u * (3 - 2 * u);
  for (let t = 1000; t <= 1320; t += 16) {
    frame(t);
    const u = Math.min(1, (t - 1000) / 300);
    near(turn(yawOf(r.model.quaternion) - 0.4), u >= 1 ? 0 : turn(2 * Math.PI * ease(u)), 1e-6, `at ${t - 1000} ms`);
  }
  near(turn(yawOf(r.model.quaternion) - 0.4), 0, 1e-6, 'a whole turn ends on the facing it began from');
  frame(1400);
  assert.equal(r.runtime.describe().spinning, false);
  near(turn(yawOf(r.model.quaternion) - 0.4), 0, 1e-6, 'and the facing is never left turned');
});

test('the spin turns toward the side the last hop travels; a negative spinDeg turns against it', () => {
  const yawAfterHalf = (tuning) => {
    const r = rig({ hop: true });
    r.cinematic.setTuning({ hop: tuning });
    r.tick(0);
    for (const [t, rel] of [[0, 190], [500, 690]]) { r.runtime.planShot({ nowMs: t, target: at(0, 1, 10) }); r.cinematic.release(rel, r.model.position); }
    r.runtime.planShot({ nowMs: 1000, target: at(0, 1, 10) });
    r.runtime.update(1100, 0.016); // a third of the way round
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(r.model.quaternion);
    return Math.atan2(f.x, f.z); // + is toward the left (+X is the left of +Z)
  };
  assert.ok(yawAfterHalf({}) > 0.5, 'the default last hop goes up-left: the body turns left');
  assert.ok(yawAfterHalf({ bearingsDeg: [180, 90, -90] }) < -0.5, 'a last hop to the right turns right');
  assert.ok(yawAfterHalf({ spinDeg: -360 }) < -0.5, 'negative: against the travel side');
  assert.ok(yawAfterHalf({ bearingsDeg: [180, 90, 180] }) > 0.5, 'a straight hop turns left');
});

test("the studio's clips: in the air each hop names its side's clip and when its shot begins; the spin shot turns the body itself", () => {
  const CLIPS = new Set(['bowHopBack', 'bowHopUpRight', 'bowHopUpLeft', 'bowAirRelease', 'bowSpinShot']);
  const sequence = ({ tuning = {}, hasClip = (state) => CLIPS.has(state), airborne = true } = {}) => {
    const r = rig({ hop: true, hasClip });
    r.model.position.y = airborne ? 2 : 0;
    r.cinematic.setTuning({ hop: tuning });
    r.tick(0);
    const shots = [];
    for (const [t, rel] of [[0, 190], [500, 690]]) { shots.push(r.runtime.planShot({ nowMs: t, target: at(0, 1, 10) })); r.cinematic.release(rel, r.model.position); }
    shots.push(r.runtime.planShot({ nowMs: 1000, target: at(0, 1, 10) }));
    r.runtime.update(1100, 0.016);
    return { shots, r, turned: Math.abs(r.model.quaternion.y) > 0.3 };
  };
  const lifted = sequence();
  assert.deepEqual(lifted.shots.map((s) => [s.clip, s.releaseAt]), [['bowHopBack', 0.2], ['bowHopUpRight', 0.2], ['bowSpinShot', null]],
    'back, up-right (each with its shot in the air 0.2 s in: the quick shot\'s release), then the spin shot (its own release)');
  assert.equal(lifted.shots[2].spins, true);
  assert.equal(lifted.r.runtime.describe().spinning, false, "the clip turns the body: the code's own turn stays off");
  assert.equal(lifted.turned, false);
  assert.equal(lifted.r.runtime.describe().lastClip, 'bowSpinShot');
  // a turn to the right (or none, or half of one): the clip turns a full turn left only, so the last hop is a hop
  const right = sequence({ tuning: { spinDeg: -360 } });
  assert.equal(right.shots[2].clip, 'bowHopUpRight');
  assert.equal(right.turned, true, "and the code's own turn, toward the right");
  assert.equal(sequence({ tuning: { spinDeg: 0 } }).shots[2].clip, 'bowHopUpRight');
  assert.equal(sequence({ tuning: { spinDeg: 180 } }).shots[2].clip, 'bowHopUpRight');
  // no clips: switched off, a body without them, or on the ground (no lift): the plain shot, and the code's own turn
  for (const [why, options] of [['switched off', { tuning: { clips: false } }], ['no clips', { hasClip: () => false }],
    ['no shot in the air', { hasClip: (s) => s !== 'bowAirRelease' && s !== 'bowSpinShot' }], ['on the ground', { airborne: false }]]) {
    const plain = sequence(options);
    assert.deepEqual(plain.shots.map((s) => s.clip), [null, null, null], why);
    assert.equal(plain.turned, true, `${why}: the code's own turn`);
  }
  const later = sequence({ tuning: { releaseAfterMs: 350 } });
  assert.equal(later.shots[0].releaseAt, 0.35, 'one value: hop.releaseAfterMs');
});

test("ending a sequence never shows a body the combo did not hide (a dodge's blink hides the hero one frame in)", () => {
  // the hop combo never hides the body: a dodge mid-hop ends the combo while the blink has the hero unseen
  const r = rig({ hop: true });
  r.tick(0);
  r.runtime.planShot({ nowMs: 0, target: at(0, 0, 10) });
  r.model.visible = false; // the blink's vanish
  assert.equal(r.runtime.cancelForDodge(), true);
  assert.equal(r.model.visible, false, 'still unseen: the blink shows it again, not the combo');
  r.runtime.cancel();
  r.tick(2000);
  assert.equal(r.model.visible, false, 'nor later');
  // the 2026-11-28 mode hides the body itself, and shows it again when it ends
  const s = rig();
  s.tick(0);
  s.runtime.planShot({ nowMs: 0, target: at(0, 1, 10) });
  assert.equal(s.model.visible, false, 'the combo hid it');
  assert.equal(s.runtime.cancelForDodge(), true);
  assert.equal(s.model.visible, true, 'the body it hid comes back');
});

test('a dodge in the middle of the spin puts the body back on its facing at once', () => {
  const r = rig({ hop: true });
  r.tick(0);
  for (const [t, rel] of [[0, 190], [500, 690]]) { r.runtime.planShot({ nowMs: t, target: at(0, 1, 10) }); r.cinematic.release(rel, r.model.position); }
  r.runtime.planShot({ nowMs: 1000, target: at(0, 1, 10) });
  r.runtime.update(1150, 0.016); // half way round
  assert.equal(r.runtime.describe().spinning, true);
  assert.ok(Math.abs(r.model.quaternion.y) > 0.5, 'turned');
  assert.equal(r.runtime.cancelForDodge(), true);
  assert.deepEqual([r.model.quaternion.x, r.model.quaternion.y, r.model.quaternion.z, r.model.quaternion.w], [0, 0, 0, 1], 'back on its facing');
  assert.equal(r.runtime.describe().spinning, false);
});

test('the finisher around a hero in the air: the spirits float at the hero\'s height', () => {
  const r = rig({ hop: true });
  r.tick(0);
  for (const [t, rel] of [[0, 190], [500, 690], [1000, 1190]]) { r.runtime.planShot({ nowMs: t, target: at(0, 1, 10) }); fly(r); r.cinematic.release(rel, r.model.position); }
  r.model.position.y = 2.2; // the hops climbed (the jump physics, in the game)
  r.tick(1300); r.tick(1316);
  const shows = r.calls.show.slice(-3);
  assert.deepEqual(shows.map((s) => s.slot), [0, 1, 2]);
  for (const s of shows) near(s.at.y, 2.2, 1e-9, 'at the hero\'s height');
});

// ------------------------------------------------------------------------------------------------- the ghosts
function skinnedHero(bindMode = THREE.AttachedBindMode) {
  const geometry = new THREE.BoxGeometry(0.4, 1.7, 0.3, 1, 2, 1);
  const count = geometry.attributes.position.count;
  const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { index[i * 4] = geometry.attributes.position.getY(i) > 0 ? 1 : 0; weight[i * 4] = 1; }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  const hips = new THREE.Bone(); const chest = new THREE.Bone(); chest.position.y = 0.8; hips.add(chest);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  mesh.bindMode = bindMode;
  const body = new THREE.Group();
  body.add(hips); body.add(mesh);
  body.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([hips, chest]));
  return { body, mesh, chest };
}

// a vertex where the renderer draws it, from the matrices it uploads (the skinning shader):
// world = matrixWorld · bindMatrixInverse · Σ weight · boneMatrix · bindMatrix · position
const drawnVertex = (mesh, i) => {
  mesh.updateMatrixWorld(true);
  const g = mesh.geometry;
  const p = new THREE.Vector3().fromBufferAttribute(g.attributes.position, i).applyMatrix4(mesh.bindMatrix);
  const out = new THREE.Vector3(), bone = new THREE.Matrix4(), v = new THREE.Vector3();
  for (let k = 0; k < 4; k++) {
    const w = g.attributes.skinWeight.getComponent(i, k);
    if (!w) continue;
    bone.fromArray(mesh.skeleton.boneMatrices, g.attributes.skinIndex.getComponent(i, k) * 16);
    out.addScaledVector(v.copy(p).applyMatrix4(bone), w);
  }
  return out.applyMatrix4(mesh.bindMatrixInverse).applyMatrix4(mesh.matrixWorld);
};

test('a spirit is drawn exactly where the hero would be, moved once, for attached and detached skins alike', async () => {
  for (const mode of [THREE.AttachedBindMode, THREE.DetachedBindMode]) {
    const { body, mesh, chest } = skinnedHero(mode);
    const scene = new THREE.Scene();
    scene.add(body);
    // the hero walked off after binding, turned 0.5 rad, and leans
    body.position.set(2, 0, 1); body.rotation.y = 0.5; chest.position.set(0, 0.8, 0.2);
    body.updateMatrixWorld(true);
    mesh.skeleton.update();
    const vfx = createBowSpiritVfx({ scene, loadAssets: async () => ({ inkTexture: new THREE.Texture(), trailGeometry: null }), random: () => 0.5 });
    vfx.bind(body);
    assert.equal(await vfx.ready, true);
    vfx.show(0, { at: at(5, 0, 0), face: at(5, 0, 10), seconds: 0 }); // facing +Z: yaw 0
    vfx.update(0.016);
    const ghost = scene.getObjectByName('AXE_BowSpiritVfx').children[0];
    assert.equal(ghost.bindMode, mode);
    // the spirit's move: the hero's feet to (5, 0, 0), turned from the hero's yaw (0.5) to the spirit's (0)
    const move = new THREE.Matrix4().makeTranslation(5, 0, 0).multiply(new THREE.Matrix4().makeRotationY(-0.5))
      .multiply(new THREE.Matrix4().makeTranslation(-2, 0, -1));
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const want = drawnVertex(mesh, i).applyMatrix4(move), got = drawnVertex(ghost, i);
      near(got.x, want.x, 1e-5, `${mode} vertex ${i} x`); near(got.y, want.y, 1e-5, `${mode} vertex ${i} y`);
      near(got.z, want.z, 1e-5, `${mode} vertex ${i} z`);
    }
    vfx.dispose();
  }
});

test("the spirits are the hero's own meshes posed at their spots, facing the target, and let go when dissolved", async () => {
  const { body, mesh, chest } = skinnedHero();
  const scene = new THREE.Scene();
  scene.add(body);
  const vfx = createBowSpiritVfx({ scene, loadAssets: async () => ({ inkTexture: new THREE.Texture(), trailGeometry: null }), random: () => 0.5 });
  vfx.bind(body);
  assert.equal(await vfx.ready, true);
  const info = vfx.describe();
  assert.equal(info.slots, 3);
  assert.equal(info.ghosts, 3, 'one ghost per slot for the one mesh, sharing its geometry');
  const ghosts = scene.getObjectByName('AXE_BowSpiritVfx').children;
  assert.ok(ghosts.every((g) => g.geometry === mesh.geometry && g.isSkinnedMesh));
  assert.ok(ghosts.every((g) => g.raycast !== THREE.Mesh.prototype.raycast), 'never a target or a collider');
  // spirit 0 at (5, 0, 0) facing +Z like the hero: the hero's pose moved 5 m along +X
  assert.equal(vfx.show(0, { at: at(5, 0, 0), face: at(5, 0, 10), seconds: 0.15 }), true);
  vfx.update(0.016);
  const own = ghosts[0].skeleton;
  const chestWorld = new THREE.Matrix4().fromArray(own.boneMatrices, 16).multiply(mesh.skeleton.boneInverses[1].clone().invert());
  const p = new THREE.Vector3().setFromMatrixPosition(chestWorld);
  near(p.x, 5, 1e-6, 'chest x'); near(p.y, 0.8, 1e-6, 'chest y'); near(p.z, 0, 1e-6, 'chest z');
  // spirit 1 at (0, 0, -3) facing (0, 0, -10): turned half round about its feet
  vfx.show(1, { at: at(0, 0, -3), face: at(0, 0, -10), seconds: 0 });
  chest.position.set(0, 0.8, 0.2); // the hero leans forward: a live spirit follows
  vfx.update(0.016);
  const turned = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(ghosts[1].skeleton.boneMatrices, 16)
    .multiply(mesh.skeleton.boneInverses[1].clone().invert()));
  near(turned.z, -3.2, 1e-6, 'the lean, mirrored toward the target'); near(turned.x, 0, 1e-6);
  assert.equal(vfx.describe().shown, 2);
  vfx.capturePose();
  vfx.dissolve(0, 0.08);
  vfx.update(0.1);
  assert.equal(vfx.describe().shown, 1, 'spirit 0 let go');
  vfx.hideAll();
  assert.equal(vfx.describe().shown, 0);
  vfx.release(body);
  assert.equal(vfx.describe().ghosts, 0);
  vfx.dispose();
});

test('the world: the shot is planned before the cooldown, arrows leave from the hero or a spirit and re-aim, spirits use the strike', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /const bowSpiritShot = activeWeaponPath === 'ranged' && !isSkillStrike(?: && !playerAnim\?\.hasPackCombo\?\.\('bowGround'\))?\s*\? bowSpirit\.planShot\(\{/);
  assert.match(world, /if \(bowSpiritShot\) playerAttackCooldown\.current = Math\.max\(playerAttackCooldown\.current, bowSpirit\.rapidFireCooldownSeconds\(\)\);/);
  assert.match(world, /const landStrike = \(charge = 1, \{ origin = null, spirit = false \} = \{\}\) => \{/);
  // the hop combo: the hero's arrow leaves from the hero; the 2026-11-28 mode: from the spirit that shoots for the body
  assert.match(world, /const arrowFrom = origin \|\| \(bowSpiritShot && !bowSpiritShot\.hop \? bowSpiritShot\.spot : null\) \|\| model\.position;/);
  assert.match(world, /if\(!isSkillStrike && \(spirit \|\| bowSpiritShot \|\| bowShotWaits\)\) bowAimTarget = aimBowFrom\(arrowFrom, spirit\);/);
  assert.match(world, /bowVisuals\.fire\(\{origin:arrowFrom,target:arrowTo\}\);/);
  assert.match(world, /bowSpirit\.arrowLoosed\(\{ from: arrowFrom, toward: arrowTo, spirit: spirit \|\| !bowSpiritShot\.hop \}\);/);
  assert.match(world, /chargeMultiplier:!isSkillStrike&&!spirit\?bowShot\?\.multiplier\|\|1:1/);
  assert.match(world, /if \(bowSpiritShot\) bowSpirit\.setVolley\(\(from\) => landStrike\(1, \{ origin: from, spirit: true \}\)\);/);
  // the spirit along a hop: one more arrow through the same strike, at the end of the hero's
  assert.match(world, /if \(!spirit && bowSpiritShot\?\.hop && bowSpiritShot\.spot\) landStrike\(1, \{ origin: bowSpiritShot\.spot, spirit: true \}\);\s*\};/);
  // the hop in flight, in the movement step after the blink's, through the world's own mover (its collision, and in
  // the jump's air the reach rule: player/jumpHover.mjs jumpMoveBlocked); input movement waits for it; the lift is the
  // studio's hook
  assert.match(world, /const hopStep = bowSpirit\.stepHop\(delta\);\s*if \(hopStep\) \{\s*const hopMoved = moveWorldActor\(model, hopStep\.x - model\.position\.x, hopStep\.z - model\.position\.z\);\s*if \(hopMoved && !hopStep\.lifted\) model\.position\.y = hopStep\.y;/);
  const mover = world.slice(world.indexOf('const moveWorldActor=(actor,dx,dz,mounted=false)=>{'), world.indexOf('const hopStep = bowSpirit.stepHop(delta);'));
  assert.match(mover, /if\(jumpMoveBlocked\(\{aheadGroundY:ahead,takeoffY:jumpReach\.takeoffY,feetY:model\.position\.y\}\)\)\{\s*model\.position\.x=fromX;model\.position\.z=fromZ;/,
    'the mover takes back a move onto ground beyond the jump\'s reach');
  assert.match(world, /!blinkDodge\.isActive\(\) && !bowSpirit\.hopping\(\) &&/);
  // no free repositioning: a shot the controller refuses ends the hop before it moves the hero
  assert.match(world, /if \(bowSpiritShot\?\.hop && !swingAccepted\) bowSpirit\.cancel\(\);/);
  assert.ok(world.indexOf('if (bowSpiritShot?.hop && !swingAccepted)') > world.indexOf('swingAccepted = playerAnim.HandleCombat('));
  // the bow's dodge-cancel chain is registered after main's Phantom Blade line, which stays as it is
  assert.match(world, /playerAnim\.setDodgeCancel\?\.\(\(\) => phantomBlade\.cancelForDodge\(\)\);/);
  assert.ok(world.indexOf('phantomBlade.cancelForDodge() || bowSpirit.cancelForDodge()') > world.indexOf('playerAnim.setDodgeCancel?.(() => phantomBlade.cancelForDodge());'));
  assert.match(world, /launchHop: \(options\) => playerAnim\?\.launchBowHop\?\.\(options\) === true,/);
  assert.match(world, /playerAnim\.setDodgeCancel\?\.\(\(\) => phantomBlade\.cancelForDodge\(\) \|\| bowSpirit\.cancelForDodge\(\)\);/);
  assert.match(world, /\(!dodgeVanish\.active \|\| !dodgeVanish\.hideModel\) && !phantomBlade\.hidesModel\(\) && !bowSpirit\.hidesModel\(\)\) model\.visible = true;/);
  assert.match(world, /const inked = bowSpirit\.ownsInk\(cue\) \|\| sumiInk\.onCue\(/);
  assert.match(world, /bowSpiritVfx\.bind\(fbx\);/);
  assert.match(world, /bowSpirit\.cancel\(\); bowSpiritVfx\.release\(old\);/);
  assert.match(world, /bowSpirit\.dispose\(\); bowSpiritVfx\.dispose\(\);/);
  assert.match(world, /stepTo: blinkStepTo,/);
  const blink = read('src/components/game3d/vfx/Game3DBlinkDodgeVfx.mjs');
  assert.match(blink, /export const createBlinkAfterimageMaterial = \(ink, palette = BLINK_DODGE_VFX\.palette\) => afterimageMaterial\(ink, palette\);/);
});
