// Sumi-e ink on the weapon attacks: which cue starts which ink, and that every move gives the ink its timing from
// the clip's own data (docs/game3d/SUMI_INK_ATTACKS_20261128.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SUMI_INK_COLORS, SUMI_INK_SPIRIT_BLUE, SUMI_INK_WEAPONS, inkWeaponFor, inkHexToLinear,
} from '../src/components/game3d/vfx/sumiInk/sumiInkPalette.mjs';
import {
  SUMI_INK_TIMING, SUMI_INK_LIMITS, inkEffectForCue, strokeProgress, strokeStillRecording, flipbookFrame, dryThreshold,
} from '../src/components/game3d/vfx/sumiInk/sumiInkTiming.mjs';
import { WEAPON_COMBO_STATES, defaultMovesFor } from '../src/components/game3d/weapons/weaponComboClips.js';

test('the owner\'s colours: crimson cutting ink for the sword and daggers (Phantom Blade spec), jade for the bow', () => {
  assert.deepEqual({ ...SUMI_INK_COLORS }, { dagger: '#DC143C', sword: '#DC143C', bow: '#00A86B' });
  assert.equal(SUMI_INK_SPIRIT_BLUE, '#007FFF', 'the daggers\' spirit blue (the earlier azure)');
  assert.deepEqual([...SUMI_INK_WEAPONS], ['dagger', 'sword', 'bow']);
  const crimson = inkHexToLinear('#DC143C');
  assert.ok(crimson[0] > 0.7 && crimson[1] < 0.01 && crimson[2] < 0.06, 'linear crimson');
  assert.deepEqual(inkHexToLinear('#000000'), [0, 0, 0]);
});

test('which weapon\'s ink an attack leaves', () => {
  for (const kind of ['swordCombo', 'swordTwoHand', 'swordTripleTier3', 'swordSingleTier1', 'swordCharge']) assert.equal(inkWeaponFor({ kind }), 'sword', kind);
  for (const kind of ['daggerLight', 'daggerStab', 'daggerCharge']) assert.equal(inkWeaponFor({ kind }), 'dagger', kind);
  for (const kind of ['bowRelease', 'bowQuick', 'bowCombo']) assert.equal(inkWeaponFor({ kind }), 'bow', kind);
  assert.equal(inkWeaponFor({ family: 'dual_blades' }), 'dagger');
  assert.equal(inkWeaponFor({ family: 'sword' }), 'sword');
  assert.equal(inkWeaponFor({ family: 'bow' }), 'bow');
  assert.equal(inkWeaponFor({ family: 'sky' }), null, 'only the three weapons the owner named leave ink');
  assert.equal(inkWeaponFor({ kind: 'punch' }), null);
  assert.equal(inkWeaponFor({ kind: 'kick', family: 'sword' }), 'sword', 'the family decides when the kind is no weapon move');
  assert.equal(inkWeaponFor(), null);
});

test('cues: a sword or dagger sweep starts a stroke, a bow shot\'s release starts the flick, nothing else', () => {
  assert.deepEqual(inkEffectForCue({ type: 'sweep', kind: 'swordCombo', state: 'swordCombo1', seconds: 0.2 }), { effect: 'stroke', weapon: 'sword' });
  assert.deepEqual(inkEffectForCue({ type: 'sweep', kind: 'daggerLight', state: 'daggerLight2' }), { effect: 'stroke', weapon: 'dagger' });
  assert.deepEqual(inkEffectForCue({ type: 'sweep', kind: 'swordTripleTier2', state: 'swordTripleTier2Hit3' }), { effect: 'stroke', weapon: 'sword' });
  assert.deepEqual(inkEffectForCue({ type: 'hit', kind: 'bowRelease', state: 'bowRelease' }), { effect: 'flick', weapon: 'bow' });
  assert.deepEqual(inkEffectForCue({ type: 'hit', kind: 'bowQuick', state: 'bowQuick' }), { effect: 'flick', weapon: 'bow' });
  assert.deepEqual(inkEffectForCue({ type: 'hit', kind: 'bowCombo', state: 'bowCombo2' }), { effect: 'flick', weapon: 'bow' });
  // the melee splash comes from the strike's resolution (a landed hit), never from the swing's contact frame
  assert.equal(inkEffectForCue({ type: 'hit', kind: 'swordCombo', state: 'swordCombo1' }), null);
  assert.equal(inkEffectForCue({ type: 'sweep', kind: 'bowCombo' }), null);
  assert.equal(inkEffectForCue({ type: 'sweep', kind: 'punch' }), null);
  assert.equal(inkEffectForCue(null), null);
});

test('a stroke measures its progress in the clip\'s own time over the clip\'s own sweep', () => {
  assert.equal(strokeProgress(0.1, [0.1, 0.3]), 0);
  assert.ok(Math.abs(strokeProgress(0.2, [0.1, 0.3]) - 0.5) < 1e-9);
  assert.equal(strokeProgress(0.5, [0.1, 0.3]), 1);
  assert.equal(strokeProgress(0.05, [0.1, 0.3]), 0, 'before the arc: its start');
  assert.equal(strokeProgress(0.2, null), null);
  assert.equal(strokeProgress(0.2, [0.3, 0.1]), null, 'a backwards window is no window');
  assert.equal(strokeProgress(Number.NaN, [0.1, 0.3]), null);
  const stroke = { state: 'swordCombo1', sweep: [0.09, 0.31], lastTime: 0.12, lastU: 0.1 };
  assert.equal(strokeStillRecording(stroke, { state: 'swordCombo1', time: 0.15, sweep: [0.09, 0.31] }), true);
  assert.equal(strokeStillRecording(stroke, { state: 'swordCombo2', time: 0.15, sweep: [0.1, 0.3] }), false, 'the next swing');
  assert.equal(strokeStillRecording(stroke, { state: 'swordCombo1', time: 0.02, sweep: [0.09, 0.31] }), false, 'the same move again');
  assert.equal(strokeStillRecording(stroke, null), false, 'the swing ended (a dodge, a hit)');
  assert.equal(strokeStillRecording({ ...stroke, lastU: 1 }, { state: 'swordCombo1', time: 0.32, sweep: [0.09, 0.31] }), false, 'the arc is done');
});

test('every sword and dagger move the game bakes has a cutting arc; every bow shot has its release', () => {
  const checked = [];
  for (const family of ['swordCombo', 'daggerCombo', 'bowCombo']) {
    for (const move of defaultMovesFor(family)) {
      if (move.idle || move.pose) continue;
      const end = move.keys[move.keys.length - 1].t;
      if (/^(sword|dagger)/.test(move.name)) {
        assert.ok(Array.isArray(move.sweep) && move.sweep[0] < move.sweep[1], `${move.name}: sweep ${move.sweep}`);
        assert.ok(move.sweep[0] >= 0 && move.sweep[1] <= end + 1e-9, `${move.name}: the arc is inside the clip`);
        checked.push(move.name);
      } else {
        assert.ok(Number.isFinite(move.hit) && move.hit >= 0 && move.hit <= end, `${move.name}: release at ${move.hit}`);
        checked.push(move.name);
      }
    }
  }
  for (const state of [...WEAPON_COMBO_STATES.swordCombo, ...WEAPON_COMBO_STATES.daggerLight, ...WEAPON_COMBO_STATES.daggerStab,
    'swordCharge', 'daggerCharge', 'bowRelease', 'bowQuick']) assert.ok(checked.includes(state), state);
});

test('the weapon clip pack (Blender clips, both bodies) gives the same timing the ink reads', () => {
  const manifest = JSON.parse(readFileSync('public/models/animations/weapons/manifest.json', 'utf8'));
  const bodies = Object.entries(manifest.bodies);
  assert.ok(bodies.length >= 2, 'both fused bodies');
  for (const [rig, body] of bodies) {
    for (const [state, entry] of Object.entries(body.clips)) {
      if (/^(sword|dagger)/.test(state) && !/^idle/i.test(state) && Array.isArray(entry.sweep)) {
        const [a, b] = entry.sweep;
        assert.ok(a < b && a >= 0 && b <= entry.duration + 1e-6, `${rig} ${state}: sweep ${entry.sweep}`);
        assert.ok(strokeProgress(a, entry.sweep) === 0 && strokeProgress(b, entry.sweep) === 1);
      }
      if (state === 'bowRelease' || state === 'bowQuick') {
        assert.ok(Number.isFinite(entry.hit ?? 0), `${rig} ${state}: release`);
      }
    }
  }
});

test('flipbook frames, drying and the pools', () => {
  assert.deepEqual(flipbookFrame(0, 0.16, 8), { a: 0, b: 1, t: 0 });
  assert.deepEqual(flipbookFrame(1, 0.16, 8), { a: 7, b: 7, t: 0 }, 'holds the last frame once grown');
  const mid = flipbookFrame(0.08, 0.16, 8);
  assert.equal(mid.a, 3);
  assert.ok(Math.abs(mid.t - 0.5) < 1e-9);
  assert.deepEqual(flipbookFrame(0.5, 0, 1), { a: 0, b: 0, t: 0 }, 'a single-cell drop');
  assert.equal(dryThreshold(0), 0);
  assert.equal(dryThreshold(0.3), 0, 'whole for the first third of its life');
  assert.ok(Math.abs(dryThreshold(1) - 1.15) < 1e-9, 'gone at the end');
  assert.ok(SUMI_INK_TIMING.splashGrow < SUMI_INK_TIMING.splashLife && SUMI_INK_TIMING.flickGrow < SUMI_INK_TIMING.flickLife);
  assert.ok(SUMI_INK_LIMITS.quads >= 64 && SUMI_INK_LIMITS.strokes >= 4 && SUMI_INK_LIMITS.strokeSamples >= 16);
});
