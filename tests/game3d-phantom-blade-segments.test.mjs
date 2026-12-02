// Phantom Blade's own animation segments (the animation studio's pb* clips, docs/game3d/PHANTOM_BLADE_CLIPS_20261128.md),
// wired into the game: the combo and authorable state lists, the pack loader reading `hits`, the binder handing
// pack-only clips to the controller, the runtime choosing a frontal cut's segment, other players' stand-ins, and the
// world swinging the cut's own kind. The clips themselves are checked in tests/game3d-phantom-blade-clip-pack.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { URL } from 'node:url';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  WEAPON_COMBO_STATES, WEAPON_COMBO_STATE_NAMES, PACK_ONLY_COMBO_STATES, PACK_ONLY_REMOTE_STAND_INS, CHARGE_STATE_FOR_KIND,
} from '../src/components/game3d/weapons/weaponComboClips.js';
import {
  AUTHORABLE_WEAPON_STATES, weaponClipPackEntries, weaponClipUserData,
} from '../src/components/game3d/weapons/weaponClipPack.mjs';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import { BASIC_MELEE_COMBOS } from '../src/components/game3d/player/weaponRightClick.mjs';
import {
  PHANTOM_BLADE, PHANTOM_FRONTAL_MOVES, PHANTOM_PACK_KIND, phantomCutClip, phantomPackClip,
} from '../src/components/game3d/combat/phantomBlade/phantomBladeConfig.mjs';
import { createPhantomBladeRuntime } from '../src/components/game3d/combat/phantomBlade/phantomBladeRuntime.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const SEGMENTS = ['pbCutLeftToRight', 'pbCutRightToLeft', 'pbCutRising', 'pbCutFalling', 'pbCrossStrike', 'pbThrustsAlternating'];

test('§3 §9 the eight pb* states are combo states the controller binds and the pack loader loads', () => {
  assert.deepEqual([...WEAPON_COMBO_STATES.daggerPhantom], SEGMENTS, 'the six frontal cuts in the spec\'s order');
  assert.equal(SEGMENTS.length, PHANTOM_FRONTAL_MOVES.length);
  assert.deepEqual([...WEAPON_COMBO_STATES.daggerPhantomAerial], ['pbAerialSlash']);
  assert.deepEqual([...WEAPON_COMBO_STATES.daggerPhantomSpin], ['pbSpin']);
  // (the bow hop combo's clips are pack-only states too, after these: tests/game3d-bow-hop-clips)
  assert.deepEqual(PACK_ONLY_COMBO_STATES.filter((state) => state.startsWith('pb')), [...SEGMENTS, 'pbAerialSlash', 'pbSpin']);
  for (const state of PACK_ONLY_COMBO_STATES) {
    assert.ok(WEAPON_COMBO_STATE_NAMES.includes(state), `${state}: a combo state`);
    assert.ok(AUTHORABLE_WEAPON_STATES.includes(state), `${state}: loaded from the pack`);
  }
  assert.ok(BASIC_MELEE_COMBOS.has(PHANTOM_PACK_KIND), 'a cut lands at its own contact frame, like the hooks');
  assert.equal(CHARGE_STATE_FOR_KIND[PHANTOM_PACK_KIND], 'daggerCharge', 'a held frontal cut still charges as before');
  // every state the shipped manifest lists for Phantom Blade is now one the loader takes, on both bodies
  const manifest = JSON.parse(read('public/models/animations/weapons/manifest.json'));
  for (const rig of ['fused-male-v1', 'fused-female-v1']) {
    const listed = weaponClipPackEntries(manifest, rig).map((e) => e.state);
    // (the retargeted packs' chains are pack-only too, loaded from the Unreal packs, not this manifest: tests/game3d-unreal-combos)
    for (const state of PACK_ONLY_COMBO_STATES.filter((s) => s.startsWith('pb'))) assert.ok(listed.includes(state), `${rig}: ${state}`);
  }
});

test('the pack loader reads `hits` (every contact, sorted); `hit` stays the one that strikes', () => {
  const thrusts = weaponClipUserData({ hit: 0.07, hits: [0.16, 0.07], cancel: 0.18, sweep: [0.04, 0.19] });
  assert.deepEqual(thrusts.hits, [0.07, 0.16]);
  assert.equal(thrusts.hit, 0.07);
  assert.equal(weaponClipUserData({ hit: 0.1, hits: [0.1, Number.NaN] }).hits, undefined, 'a malformed list is ignored');
  assert.equal(weaponClipUserData({ hit: 0.1, hits: [] }).hits, undefined);
  assert.equal(weaponClipUserData({ hit: 0.1 }).hits, undefined, 'single-contact clips are unchanged');
  const manifest = JSON.parse(read('public/models/animations/weapons/manifest.json'));
  const spin = weaponClipPackEntries(manifest, 'fused-female-v1').find((e) => e.state === 'pbSpin');
  assert.deepEqual(weaponClipUserData(spin.entry).hits, [0.15, 0.29]);
});

test('the binder hands pack-only clips to the controller as they are (no baked clip to replace)', () => {
  const pushed = [];
  const controller = { setWeaponComboClips: (clips) => { pushed.push(clips); return true; } };
  const binder = createWeaponComboBinder({ model: new THREE.Object3D(), controller });
  const clip = (name) => Object.assign(new THREE.AnimationClip(name, 0.2, []), { userData: { variant: 'standard', hit: 0.1 } });
  const authored = { pbCutRising: clip('pbCutRising'), pbSpin: clip('pbSpin'), swordCombo1: clip('swordCombo1') };
  assert.equal(binder.setAuthoredClips(authored), true);
  const last = pushed[pushed.length - 1];
  assert.equal(last.pbCutRising, authored.pbCutRising);
  assert.equal(last.pbSpin, authored.pbSpin);
  assert.equal(last.swordCombo1, undefined, 'an authored clip with nothing baked to replace stays out, as before');
  const other = { pbCutRising: Object.assign(clip('pbCutRising'), { userData: { variant: 'longBlade' } }) };
  binder.setAuthoredClips(other);
  assert.equal(pushed[pushed.length - 1].pbCutRising, undefined, 'only the standard move set');
});

test('§3 a frontal cut plays the studio\'s segment where the body has the whole set; rear cuts keep the hooks', () => {
  const segmentOf = { cutLeftToRight: 'pbCutLeftToRight', cutRightToLeft: 'pbCutRightToLeft',
    cutRisingDiagonal: 'pbCutRising', cutFallingDiagonal: 'pbCutFalling', crossStrike: 'pbCrossStrike',
    alternatingThrusts: 'pbThrustsAlternating' };
  for (const [i, move] of PHANTOM_FRONTAL_MOVES.entries()) {
    const pack = phantomPackClip('frontal', i);
    assert.deepEqual(pack, { kind: PHANTOM_PACK_KIND, hitIndex: i });
    assert.equal(WEAPON_COMBO_STATES[pack.kind][pack.hitIndex], segmentOf[move], `${move} plays its own segment`);
  }
  assert.equal(phantomPackClip('rear', 0), null, 'the rear segments wait for the owner (PB-7)');
  const plans = (bound) => {
    const model = new THREE.Object3D();
    const controller = {
      getComboState: () => null,
      interruptWeaponCombo: () => null,
      getWeaponComboTiming: (kind, index) => (kind === PHANTOM_PACK_KIND ? (bound(index) ? { cancel: 0.16, hit: 0.1, duration: 0.2 } : null)
        : { cancel: index % 2 ? 0.26 : 0.22, hit: 0.12, duration: 0.33 }),
    };
    let t = 0;
    const runtime = createPhantomBladeRuntime({ getModel: () => model, getEnemies: () => [], getController: () => controller,
      stepTo: (from, to) => ({ x: to.x, z: to.z, y: 0 }), now: () => t, measure: () => null });
    const out = [];
    for (let i = 0; i < PHANTOM_BLADE.frontalCuts; i++, t += 200) {
      const plan = runtime.press({ attackSpeed: 1 });
      runtime.started(plan, i + 1);
      runtime.noteCue({ type: 'hit', serial: i + 1 });
      out.push(plan);
    }
    return out;
  };
  const withSegments = plans(() => true);
  assert.deepEqual(withSegments.map((p) => [p.kind, p.hitIndex]), [0, 1, 2, 3].map((i) => [PHANTOM_PACK_KIND, i]));
  assert.ok(withSegments.every((p) => Math.abs(p.speed - 1) < 1e-9), 'the segments fit 160-220 ms at their own speed');
  const placeholders = plans(() => false);
  assert.deepEqual(placeholders.map((p) => [p.kind, p.hitIndex]), [0, 1, 2, 3].map((i) => ['daggerLight', phantomCutClip('frontal', i).hitIndex]));
  const partial = plans((i) => i !== 5); // one segment missing on this body: the controller would refuse the kind
  assert.ok(partial.every((p) => p.kind === 'daggerLight'), 'the whole set or the hooks, never a refused kind');
});

test('other players: a pb* state plays the hook its cut stood in for (their avatars do not load the pack)', () => {
  for (const [i, state] of SEGMENTS.entries()) {
    assert.equal(PACK_ONLY_REMOTE_STAND_INS[state], WEAPON_COMBO_STATES.daggerLight[phantomCutClip('frontal', i).hitIndex], state);
  }
  const remote = read('src/components/game3d/weapons/remoteWeaponCombos.js');
  assert.match(remote, /for \(const \[state, standIn\] of Object\.entries\(PACK_ONLY_REMOTE_STAND_INS\)\) \{\s*\n\s*if \(!clips\[state\] && clips\[standIn\]\) clips\[state\] = clips\[standIn\];/);
});

test('GameWorld3D swings the cut\'s own kind', () => {
  const src = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(src, /swingAccepted = playerAnim\.HandleCombat\(phantomCut\?\.kind \|\| montage, \{/);
});
