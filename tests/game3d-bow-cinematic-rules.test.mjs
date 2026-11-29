// The basic bow attack's timing table and continuation state machine (owner 2026-11-28,
// combat/BowCinematicRules.mjs; docs/game3d/BOW_CINEMATIC_20261128.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOW_CINEMATIC, BOW_CINEMATIC_TARGETS, BOW_MANIFESTATION_ART, resolveBowCinematicConfig, bowCinematicOutsideTargets,
  createBowAttackSequence,
} from '../src/components/game3d/combat/BowCinematicRules.mjs';

const at = (x = 0, y = 0, z = 0) => ({ x, y, z });
const types = (events) => events.map((e) => e.type);
// a fixture length (the table's own is the owner's 3); null: a sequence that never completes
const withLength = (standardLength) => resolveBowCinematicConfig({ sequence: { standardLength } });
const openEnded = withLength(null);

test("every starting value sits inside the owner's targets, and the spec's fixed values are exact", () => {
  assert.deepEqual(bowCinematicOutsideTargets(BOW_CINEMATIC), []);
  assert.equal(BOW_CINEMATIC.timing.continuationWindowMs, 700);
  assert.equal(BOW_CINEMATIC.timing.spiritualDisappearanceMs, 80);
  assert.equal(BOW_CINEMATIC.timing.dodgeCancelDelayMs, 0, 'dodge cancellation: the next simulation update');
  assert.deepEqual(BOW_CINEMATIC_TARGETS.cameraDistanceIncrease, { min: 0.1, max: 0.2 });
  assert.deepEqual(BOW_CINEMATIC_TARGETS.cameraPullbackMs, { min: 180, max: 250 });
  assert.deepEqual(BOW_CINEMATIC_TARGETS.cameraRecoveryMs, { min: 200, max: 300 });
  assert.deepEqual(BOW_CINEMATIC_TARGETS.returnDisplacementMs, { min: 100, max: 150 });
  assert.deepEqual(BOW_CINEMATIC_TARGETS.directionalDisplacementMs, { min: 120, max: 180 });
  assert.deepEqual(BOW_CINEMATIC_TARGETS.rapidFireIntervalMs, { min: 250, max: 350 });
  // the owner's answers of 2026-11-28: "3 shots", "About 3.5 m" (the blink dodge's distance)
  assert.equal(BOW_CINEMATIC.sequence.standardLength, 3);
  assert.equal(BOW_CINEMATIC.sequence.displacementMeters, 3.5);
});

test("the manifestations are Jade like the bow's ink (owner 2026-11-28), not the spec's crimson", () => {
  assert.equal(BOW_MANIFESTATION_ART.colour, 'jade');
  assert.equal(BOW_MANIFESTATION_ART.colourFrom, 'sumiInk.bow');
  assert.deepEqual(BOW_MANIFESTATION_ART.cuttingWind, ['blue', 'white'], 'the rest of the art direction stands');
  assert.ok(Object.isFrozen(BOW_MANIFESTATION_ART));
});

test('playtest overrides change one value at a time and refuse what is not a number', () => {
  const tuned = resolveBowCinematicConfig({ camera: { distanceIncrease: 0.2, pullbackMs: '240' }, timing: { continuationWindowMs: 650 } });
  assert.equal(tuned.camera.distanceIncrease, 0.2);
  assert.equal(tuned.camera.pullbackMs, 240);
  assert.equal(tuned.timing.continuationWindowMs, 650);
  assert.equal(tuned.camera.recoveryMs, BOW_CINEMATIC.camera.recoveryMs, 'the rest stays the table');
  assert.deepEqual(bowCinematicOutsideTargets(tuned).map((v) => v.key), ['continuationWindowMs']);
  const refused = resolveBowCinematicConfig({ camera: { distanceIncrease: 'far', recoveryMs: -5, made_up: 3 }, timing: { continuationWindowMs: null } });
  assert.equal(refused.camera.distanceIncrease, BOW_CINEMATIC.camera.distanceIncrease);
  assert.equal(refused.camera.recoveryMs, BOW_CINEMATIC.camera.recoveryMs);
  assert.equal(refused.timing.continuationWindowMs, 700);
  assert.equal('made_up' in refused.camera, false);
  assert.equal(resolveBowCinematicConfig({ camera: { trackingShare: 4 } }).camera.trackingShare, 1, 'shares stay within 0..1');
  assert.equal(withLength(4).sequence.standardLength, 4);
  assert.equal(resolveBowCinematicConfig({ enabled: false }).enabled, false);
  assert.ok(Object.isFrozen(tuned) && Object.isFrozen(tuned.camera));
});

test('continue: an arrow inside the 700 ms window advances to the next manifestation', () => {
  const seq = createBowAttackSequence(() => openEnded); // the owner's 3 would complete on the third arrow
  assert.deepEqual(types(seq.release(1000, { position: at(2, 0, 3) })), ['begin']);
  assert.equal(seq.frame().active, true);
  assert.deepEqual(seq.frame().origin, at(2, 0, 3), 'the original combo position');
  assert.deepEqual(seq.update(1500, {}), []);
  assert.deepEqual(seq.release(1699, { position: at(2, 0, 3) }), [{ type: 'advance', index: 1 }]);
  assert.equal(seq.frame().windowEndsAt, 1699 + 700, 'each release opens its own window');
  seq.update(2300, {});
  assert.deepEqual(seq.release(2399, { position: at(2, 0, 3) }), [{ type: 'advance', index: 2 }]);
  assert.equal(seq.frame().index, 2);
});

test('continue: a press that went down inside the window holds the sequence while the bow is drawn', () => {
  const seq = createBowAttackSequence();
  seq.release(0, { position: at() });
  assert.deepEqual(seq.update(650, { attackHeldSince: 640 }), []);
  assert.equal(seq.frame().held, true);
  assert.deepEqual(seq.update(1900, { attackHeldSince: 640 }), [], 'a full 1.2 s draw does not run the window out');
  assert.deepEqual(types(seq.release(1950, { position: at() })), ['advance']);
  // a press that only went down after the window had closed does not continue it
  const late = createBowAttackSequence();
  late.release(0, { position: at() });
  assert.deepEqual(types(late.update(705, { attackHeldSince: 702 })), ['dissolve', 'return']);
  // the press seen one frame late still counts when it went down in time
  const lateFrame = createBowAttackSequence();
  lateFrame.release(0, { position: at() });
  assert.deepEqual(lateFrame.update(706, { attackHeldSince: 699 }), []);
});

test('stop: no attack for 700 ms dissolves the manifestation and returns to the original combo position', () => {
  const seq = createBowAttackSequence();
  seq.release(100, { position: at(5, 1, -2) });
  seq.release(400, { position: at(5, 1, -2) });
  assert.deepEqual(seq.update(1100, {}), [], 'still inside the window (400 + 700)');
  const stop = seq.update(1101, { physical: at(5, 1, -2) });
  assert.deepEqual(stop, [
    { type: 'dissolve', ms: 80 },
    { type: 'return', to: at(5, 1, -2), ms: 125 },
  ]);
  assert.equal(seq.frame().phase, 'returning');
  assert.equal(seq.frame().active, false, 'the camera starts its recovery here');
  assert.deepEqual(seq.update(1200, {}), []);
  assert.deepEqual(seq.update(1226, {}), [{ type: 'end', reason: 'stopped' }], 'after the 125 ms return');
  assert.equal(seq.frame().phase, 'idle');
  // the next arrow is a new sequence
  assert.deepEqual(types(seq.release(2000, { position: at() })), ['begin']);
});

test('dodge-cancel: a dodge from an active sequence commits on the next update, at the manifestation', () => {
  const seq = createBowAttackSequence();
  seq.update(0, { dodgeSerial: 7 }); // the counter's first reading is not a dodge
  seq.release(10, { position: at(0, 0, 0) });
  assert.equal(seq.setManifestation(at(1.5, 0, 2)) !== null, true);
  assert.deepEqual(seq.dodgeOrigin(), at(1.5, 0, 2), 'where a dodge from it starts');
  // the dodge starts in the key handler; the next simulation update cancels the sequence
  const events = seq.update(26, { dodgeSerial: 8, physical: at(0, 0, 0) });
  assert.deepEqual(events, [
    { type: 'commit', position: at(1.5, 0, 2) },
    { type: 'end', reason: 'dodge' },
  ]);
  assert.equal(events.some((e) => e.type === 'return'), false, 'dodging commits the new spot: no return');
  assert.equal(seq.frame().phase, 'idle');
  assert.equal(seq.dodgeOrigin(), null);
  // without a manifestation (none is built yet) the commit is the player's own physical spot
  const plain = createBowAttackSequence();
  plain.update(0, { dodgeSerial: 0 });
  plain.release(5, { position: at(3, 0, 3) });
  assert.deepEqual(plain.update(21, { dodgeSerial: 1, physical: at(3, 0, 3.2) })[0], { type: 'commit', position: at(3, 0, 3.2) });
  // a dodge outside a sequence changes nothing
  const idle = createBowAttackSequence();
  idle.update(0, { dodgeSerial: 0 });
  assert.deepEqual(idle.update(16, { dodgeSerial: 1 }), []);
  assert.deepEqual(types(idle.release(30, { position: at() })), ['begin'], 'and an old dodge never cancels a later sequence');
  assert.deepEqual(idle.update(46, { dodgeSerial: 1 }), []);
});

test('dodge-cancel: a configured delay waits for the first update after it', () => {
  const seq = createBowAttackSequence(() => resolveBowCinematicConfig({ timing: { dodgeCancelDelayMs: 30 } }));
  seq.update(0, { dodgeSerial: 0 });
  seq.release(0, { position: at() });
  assert.deepEqual(seq.update(10, { dodgeSerial: 1 }), []);
  assert.deepEqual(seq.update(25, { dodgeSerial: 1 }), []);
  assert.deepEqual(types(seq.update(41, { dodgeSerial: 1 })), ['commit', 'end']);
});

test('finisher: completing the standard sequence returns to the combo position, then the finisher plays', () => {
  const config = withLength(3);
  const seq = createBowAttackSequence(() => config);
  seq.release(0, { position: at(4, 0, 4) });
  seq.release(300, { position: at(4, 0, 4) });
  const last = seq.release(600, { position: at(4, 0, 4) });
  assert.deepEqual(types(last), ['advance', 'complete', 'dissolve', 'return']);
  assert.deepEqual(last.find((e) => e.type === 'return').to, at(4, 0, 4));
  assert.equal(seq.frame().active, false);
  assert.deepEqual(types(seq.release(650, { position: at(4, 0, 4) })), [], "a click during the finisher's return waits");
  assert.deepEqual(seq.update(700, {}), []);
  assert.deepEqual(seq.update(725, {}), [{ type: 'finisher', position: at(4, 0, 4) }, { type: 'end', reason: 'finisher' }]);
  assert.equal(seq.frame().phase, 'idle');
  // with no length (null) no sequence ever completes; the table's own is the owner's 3
  const open = createBowAttackSequence(() => openEnded);
  for (let i = 0; i < 12; i++) assert.equal(types(open.release(i * 300, { position: at() })).includes('complete'), false);
  const owners = createBowAttackSequence();
  assert.deepEqual([0, 300, 600].map((t) => types(owners.release(t, { position: at() })).includes('complete')), [false, false, true]);
});

test("shot(): the spirit's step begins before its arrow; the arrow opens the window; the third arrow completes", () => {
  const seq = createBowAttackSequence();
  assert.deepEqual(seq.shot(0, { position: at(1, 0, 1) }), [{ type: 'begin', index: 0, origin: at(1, 0, 1) }]);
  assert.equal(seq.frame().pendingShots, 1);
  assert.deepEqual(seq.update(650, {}), [], 'the shot holds the sequence until its arrow');
  assert.deepEqual(seq.release(190, { position: at(1, 0, 1) }), [], 'its arrow: no second step');
  assert.equal(seq.frame().windowEndsAt, 890, 'the window follows the arrow');
  assert.deepEqual(seq.shot(500, { position: at(1, 0, 1) }), [{ type: 'advance', index: 1 }]);
  assert.deepEqual(seq.release(690, { position: at(1, 0, 1) }), []);
  assert.deepEqual(seq.shot(1000, { position: at(1, 0, 1) }), [{ type: 'advance', index: 2 }]);
  assert.deepEqual(types(seq.release(1190, { position: at(1, 0, 1) })), ['complete', 'dissolve', 'return'], 'the third arrow');
  assert.deepEqual(seq.shot(1200, { position: at(1, 0, 1) }), [], 'no step during the finisher\'s return');
  assert.deepEqual(types(seq.update(1316, {})), ['finisher', 'end']);
});

test('shot(): two shots before an arrow do not skip a step, and a shot cut short stops holding the sequence', () => {
  const seq = createBowAttackSequence(() => openEnded);
  seq.shot(0, { position: at() });
  seq.shot(100, { position: at() });
  assert.equal(seq.frame().index, 1);
  seq.release(190, { position: at() });
  seq.release(290, { position: at() });
  assert.equal(seq.frame().index, 1, 'each arrow belongs to a shot already counted');
  assert.equal(seq.frame().released, 2);
  const cut = createBowAttackSequence();
  cut.shot(0, { position: at() }); // its arrow never comes (a hit reaction cut the shot)
  assert.deepEqual(cut.update(600, {}), [], 'held while the shot may still loose');
  assert.deepEqual(types(cut.update(701, {})), ['dissolve', 'return'], 'then the window runs out');
});

test('interrupted (death, riding, swimming, gliding, no bow): the sequence ends at once', () => {
  const seq = createBowAttackSequence();
  seq.release(0, { position: at() });
  assert.deepEqual(seq.update(100, { interrupted: true }), [{ type: 'dissolve', ms: 80 }, { type: 'end', reason: 'interrupted' }]);
  assert.equal(seq.frame().phase, 'idle');
  const off = createBowAttackSequence(() => resolveBowCinematicConfig({ enabled: false }));
  assert.deepEqual(off.release(0, { position: at() }), [], 'switched off, nothing starts');
  assert.equal(off.frame().active, false);
});

test('the sequence keeps the latest physical position as the camera anchor', () => {
  const seq = createBowAttackSequence();
  seq.release(0, { position: at(1, 0, 1) });
  seq.update(16, { physical: at(1.2, 0, 1) });
  assert.deepEqual(seq.frame().anchor, at(1.2, 0, 1));
  assert.deepEqual(seq.frame().origin, at(1, 0, 1), 'the original combo position is where the sequence began');
  seq.update(32, { physical: { x: NaN, y: 0, z: 0 } });
  assert.deepEqual(seq.frame().anchor, at(1.2, 0, 1), 'a broken reading keeps the last good one');
});
