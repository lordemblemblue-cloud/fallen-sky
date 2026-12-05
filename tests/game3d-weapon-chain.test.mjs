// The three-weapon chain (owner request 2026-12-05): the sword's basic chains carry a combo's count to and from the bow's
// and the daggers', and a chain swing that cuts in over another weapon's swing blends in over its own wind-up.
// docs/game3d/WEAPON_CHAIN_COMBOS_20261205.md. The bow and dagger chains themselves are tested where they were
// (tests/game3d-unreal-combos.test.mjs and the Phantom Blade suites); this file checks that they are left as they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WEAPON_CHAIN_COMBO, CHAIN_COMBO_FAMILY, SWORD_CHAIN_FAMILY, chainCarry, chainWeapon, switchInBlend, easeBlend }
  from '../src/components/game3d/weapons/weaponChainCombo.mjs';
import { WEAPON_SWITCH_COMBO, SWITCH_COMBO_FAMILY, switchCarry } from '../src/components/game3d/weapons/weaponSwitchCombo.mjs';
import { WEAPON_COMBO_STATES } from '../src/components/game3d/weapons/weaponComboClips.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import { loadWeaponClipPack } from '../src/components/game3d/weapons/weaponClipPack.mjs';
import { UNREAL_COMBO_SEGMENTS, loadUnrealComboSegments } from '../src/components/game3d/weapons/unrealComboSegments.mjs';
import { basicMeleeComboKind } from '../src/components/game3d/player/weaponRightClick.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { createPhantomBladeCombo } from '../src/components/game3d/combat/phantomBlade/phantomBladeCombo.mjs';
import { PHANTOM_BLADE, fitTimeScale, phantomPackClip } from '../src/components/game3d/combat/phantomBlade/phantomBladeConfig.mjs';

const fileUrl = (path) => new URL('../' + path, import.meta.url);
const read = (path) => readFileSync(fileUrl(path), 'utf8');
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];
const DT = 1 / 60;
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;
const BOW_KINDS = Object.keys(SWITCH_COMBO_FAMILY).filter((kind) => SWITCH_COMBO_FAMILY[kind] === 'bow');
const DAGGER_KINDS = Object.keys(SWITCH_COMBO_FAMILY).filter((kind) => SWITCH_COMBO_FAMILY[kind] === 'dagger');
const SWORD_KINDS = Object.keys(SWORD_CHAIN_FAMILY);

// ---------------------------------------------------------------------------------------------- the count

test('between the bow and the daggers the count is the approved rule\'s own answer', () => {
  const kinds = Object.keys(SWITCH_COMBO_FAMILY);
  assert.deepEqual(kinds.sort(), ['bowAir', 'bowGround', 'daggerAir', 'daggerLight', 'daggerPhantom'], 'the bow/dagger chains are the five they were');
  let asked = 0;
  for (const from of kinds) for (const to of kinds) for (const step of [undefined, 0, 1, 2, 5, 9]) {
    for (const late of [-1, 0, WEAPON_SWITCH_COMBO.graceSeconds - 1e-6, WEAPON_SWITCH_COMBO.graceSeconds, WEAPON_SWITCH_COMBO.graceSeconds + 1e-3, 5]) {
      const chain = { kind: from, index: 0, step, until: 10 };
      assert.equal(chainCarry(chain, to, 10 + late), switchCarry(chain, to, 10 + late), `${from} ${step} -> ${to} at +${late}`);
      asked += 1;
    }
  }
  assert.equal(asked, 5 * 5 * 6 * 6);
  // ...which still carries between the two weapons and nowhere else
  assert.equal(chainCarry({ kind: 'bowGround', step: 2, until: 10 }, 'daggerPhantom', 10.5), 2);
  assert.equal(chainCarry({ kind: 'daggerAir', step: 3, until: 10 }, 'bowAir', 10.5), 3);
  assert.equal(chainCarry({ kind: 'bowGround', step: 2, until: 10 }, 'bowAir', 10), null, 'the same weapon: its own chain');
});

test('the sword\'s chains carry the count to and from the bow\'s and the daggers\', inside the same window', () => {
  const grace = WEAPON_SWITCH_COMBO.graceSeconds;
  assert.equal(grace, 0.6, 'the window is the bow/dagger switch window');
  for (const sword of SWORD_KINDS) for (const other of [...BOW_KINDS, ...DAGGER_KINDS]) {
    for (const [from, to] of [[sword, other], [other, sword]]) {
      const chain = { kind: from, index: 1, step: 2, until: 10 };
      assert.equal(chainCarry(chain, to, 9), 2, `${from} -> ${to} while the swing plays`);
      assert.equal(chainCarry(chain, to, 10 + grace), 2, `${from} -> ${to} at the end of the window`);
      assert.equal(chainCarry(chain, to, 10 + grace + 1e-3), null, `${from} -> ${to} after the window`);
      assert.equal(chainCarry({ ...chain, step: 7 }, to, 10), 7, 'the count is not wrapped here: each chain wraps it to its own length');
      assert.equal(chainCarry({ ...chain, step: 0 }, to, 10), null, 'no step played, nothing to carry');
      assert.equal(chainCarry({ ...chain, step: undefined }, to, 10), null);
    }
  }
  // the sword's two chains are one weapon: a change of stance is not a switch
  assert.equal(chainCarry({ kind: 'swordCombo', step: 2, until: 10 }, 'swordTwoHand', 10), null);
  assert.equal(chainCarry({ kind: 'swordTwoHand', step: 2, until: 10 }, 'swordCombo', 10), null);
  // only chain steps carry: not a skill's swing, a charge, the stab, a quick shot, a hop, a launcher
  for (const kind of ['swordCharge', 'swordTwoHandCharge', 'swordSingleTier1', 'swordTripleTier2', 'daggerStab', 'daggerCharge',
    'bowQuick', 'bowRelease', 'bowCombo', 'bowHopBack', 'bowLaunch', 'daggerSlam', 'bowSingleTier1', 'kick', undefined]) {
    assert.equal(chainCarry({ kind: 'bowGround', step: 2, until: 10 }, kind, 10), null, `to ${kind}`);
    assert.equal(chainCarry({ kind, step: 2, until: 10 }, 'swordCombo', 10), null, `from ${kind}`);
  }
  assert.equal(chainCarry(null, 'swordCombo', 0), null);
  assert.equal(chainCarry({ kind: null, index: -1, until: -Infinity }, 'swordCombo', 0), null, 'the controller\'s empty chain');
});

test('each half can be turned off on its own', () => {
  const chain = { kind: 'swordCombo', index: 1, step: 2, until: 10 };
  const swordOff = { ...WEAPON_CHAIN_COMBO, sword: false };
  assert.equal(chainCarry(chain, 'bowGround', 10, { config: swordOff }), null, 'the sword leaves the count');
  assert.equal(chainCarry({ ...chain, kind: 'bowGround' }, 'daggerPhantom', 10, { config: swordOff }), 2, '...and the bow/dagger rule stays');
  const switchOff = { ...WEAPON_SWITCH_COMBO, enabled: false };
  assert.equal(chainCarry(chain, 'bowGround', 10, { switchConfig: switchOff }), null, 'switching off is off for all three');
  assert.equal(chainCarry({ ...chain, kind: 'bowGround' }, 'daggerPhantom', 10, { switchConfig: switchOff }), null);
  const blendOff = { ...WEAPON_CHAIN_COMBO, switchIn: { ...WEAPON_CHAIN_COMBO.switchIn, enabled: false } };
  assert.equal(switchInBlend({ from: 'swordCombo', to: 'bowGround', hit: 0.25 }, { config: blendOff }), null, 'the blend alone');
  assert.equal(chainCarry(chain, 'bowGround', 10, { config: blendOff }), 2, '...the count stays');
  assert.ok(switchInBlend({ from: 'swordCombo', to: 'bowGround', hit: 0.25 }, { config: swordOff }), 'the blend does not depend on the count');
});

test('every chain is a combo the game plays, and the sword\'s two are the ones a basic sword click swings', () => {
  for (const [kind, weapon] of Object.entries(CHAIN_COMBO_FAMILY)) {
    assert.ok(Array.isArray(WEAPON_COMBO_STATES[kind]) && WEAPON_COMBO_STATES[kind].length > 0, `${kind} has states`);
    assert.equal(chainWeapon(kind), weapon);
  }
  assert.deepEqual([...new Set(Object.values(CHAIN_COMBO_FAMILY))].sort(), ['bow', 'dagger', 'sword'], 'three weapons');
  assert.equal(basicMeleeComboKind({ family: 'sword', stance: false }), 'swordCombo');
  assert.equal(basicMeleeComboKind({ family: 'sword', stance: true }), 'swordTwoHand');
  assert.equal(basicMeleeComboKind({ family: 'sword', stance: true, longBlade: true }), 'swordCombo', 'a long blade keeps its own combo');
  assert.deepEqual(SWORD_KINDS.sort(), ['swordCombo', 'swordTwoHand']);
  assert.equal(chainWeapon('swordCharge'), null);
  assert.equal(chainWeapon(undefined), null);
});

// ---------------------------------------------------------------------------------------------- the blend's rule

test('the switched-in blend: a share of the wind-up, between its shortest and longest, eased', () => {
  const rule = WEAPON_CHAIN_COMBO.switchIn;
  assert.deepEqual({ ...rule }, { enabled: true, windUpShare: 0.7, maxSeconds: 0.16, minSeconds: 0.1, contactLead: 0.7, cutSeconds: 0.06 });
  const blend = (hit, speed = 1, startAt = 0) => switchInBlend({ from: 'swordCombo', to: 'bowGround', hit, speed, startAt });
  // the sword's swings (contact at 0.217 and 0.233 s): 0.7 of the wind-up, up to 0.16 s
  assert.ok(near(blend(0.2167).seconds, 0.1517, 1e-4));
  assert.ok(near(blend(0.2333).seconds, 0.16, 1e-9));
  assert.ok(near(blend(0.6).seconds, 0.16, 1e-9), 'never longer');
  assert.ok(near(switchInBlend({ from: 'bowGround', to: 'swordCombo' }).seconds, 0.06, 1e-9), 'a clip that names no contact frame: the plain cut');
  // a contact that comes soon: at least 0.1 s
  assert.ok(near(blend(0.12).seconds, 0.1, 1e-9));
  assert.ok(near(blend(0.1).seconds, 0.1, 1e-9));
  // ...unless the swing would be less than about three quarters in at its contact: wind-up / 0.7
  assert.ok(near(blend(0.083, 1.2).seconds, 0.083 / 1.2 / 0.7, 1e-9), 'the bow\'s second ground step at its 1.2 speed');
  assert.ok(near(blend(0.067).seconds, 0.067 / 0.7, 1e-9));
  // ...and never under the cut between two hits of one weapon
  assert.ok(near(blend(0.02).seconds, 0.06, 1e-9));
  assert.ok(near(blend(0).seconds, 0.06, 1e-9));
  // speed and a later start shorten the wind-up
  assert.ok(near(blend(0.2167, 2.2).seconds, 0.1, 1e-9));
  assert.ok(near(blend(0.3, 1, 0.1).seconds, 0.14, 1e-9));
  assert.ok(near(blend(0.2167, 0).seconds, 0.1517, 1e-4), 'a speed of nothing counts as 1');
  for (const hit of [0, 0.03, 0.07, 0.1, 0.143, 0.2, 0.3, 1]) {
    const { seconds, ease } = blend(hit);
    assert.equal(ease, true);
    assert.ok(seconds >= rule.cutSeconds - 1e-12 && seconds <= rule.maxSeconds + 1e-12, `${hit}: ${seconds}`);
    // from a wind-up of 0.1 s the swing is fully in at its contact; from 0.07 s it is at least 0.78 in
    if (hit >= 0.1) assert.ok(seconds <= hit + 1e-12, `${hit}: over by the contact`);
    if (hit >= 0.07) assert.ok(easeBlend(hit / seconds) >= 0.78, `${hit}: ${easeBlend(hit / seconds)} in at the contact`);
  }
  let last = 0;
  for (let hit = 0; hit <= 0.5; hit += 0.005) { const s = blend(hit).seconds; assert.ok(s >= last - 1e-12, 'longer wind-up, never a shorter blend'); last = s; }
});

test('only a chain swing of another weapon blends that way', () => {
  for (const [from, to] of [['swordCombo', 'bowGround'], ['bowGround', 'swordTwoHand'], ['daggerPhantom', 'swordCombo'], ['swordCombo', 'daggerLight'],
    ['bowGround', 'daggerPhantom'], ['daggerAir', 'bowAir'], ['daggerLight', 'bowGround']]) {
    assert.ok(switchInBlend({ from, to, hit: 0.2 }), `${from} -> ${to}`);
  }
  for (const [from, to] of [['swordCombo', 'swordCombo'], ['swordCombo', 'swordTwoHand'], ['bowGround', 'bowAir'], ['daggerPhantom', 'daggerLight'],
    ['swordCombo', 'bowQuick'], ['bowRelease', 'swordCombo'], ['swordCombo', 'bowHopBack'], ['swordCharge', 'bowGround'], ['daggerStab', 'swordCombo'],
    ['swordSingleTier1', 'bowGround'], ['bowGround', 'daggerLaunch'], [undefined, 'swordCombo'], ['swordCombo', undefined]]) {
    assert.equal(switchInBlend({ from, to, hit: 0.2 }), null, `${from} -> ${to}`);
  }
});

test('the eased weight: no speed at either end, half way at half time', () => {
  assert.equal(easeBlend(0), 0);
  assert.equal(easeBlend(1), 1);
  assert.equal(easeBlend(0.5), 0.5);
  assert.equal(easeBlend(-1), 0);
  assert.equal(easeBlend(2), 1);
  assert.equal(easeBlend(NaN), 0);
  assert.ok(near(easeBlend(0.7), 0.784, 1e-9));
  for (let t = 0; t < 1; t += 0.05) {
    assert.ok(easeBlend(t + 0.05) > easeBlend(t), 'rising');
    assert.ok(near(easeBlend(t) + easeBlend(1 - t), 1, 1e-12), 'the same in and out');
  }
  assert.ok(easeBlend(0.01) < 0.001 && easeBlend(0.99) > 0.999, 'slow at both ends');
});

// ---------------------------------------------------------------------------------------------- the real controller

const catalog = JSON.parse(read('public/models/animations/unreal-retargeted/montage-map.json'));
const weaponManifest = JSON.parse(read('public/models/animations/weapons/manifest.json'));
const loader = new GLTFLoader();
// skeleton and clips only: no image decoding under Node
loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
const parse = (path) => {
  const bytes = readFileSync(fileUrl(path));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const chunks = new Map();
async function localPackClip(model, pack, name) {
  const entry = catalog.clips.find((clip) => clip.name === name && clip.pack === pack);
  const file = `public/models/animations/unreal-retargeted/${entry.targets[model.userData.rigId].chunk}`;
  if (!chunks.has(file)) chunks.set(file, parse(file).then((gltf) => gltf.animations).catch(() => []));
  return (await chunks.get(file)).find((clip) => clip.name === name) || null;
}
const archerOnly = Object.fromEntries(Object.entries(UNREAL_COMBO_SEGMENTS).filter(([, seg]) => seg.pack === 'Archer'));
const controllerCode = buildSync({ entryPoints: [fileUrl('src/components/game3d/player/LunaDashboardPlayerController.jsx').pathname],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'] }).outputFiles[0].text;
const WEAPON_OF = { swordCombo: 'sword', swordTwoHand: 'sword', bowGround: 'bow', bowQuick: 'bow', daggerPhantom: 'dual_blades', daggerLight: 'dual_blades' };

/**
 * The real controller on a real fused body with the clips the game plays: the weapon pack edited in Blender (the sword's
 * swings, the daggers' hooks, Phantom Blade's cuts), then the Archer pack's segments over it, as the world merges them.
 * The Dagger pack's attack clips are on the owner's media host, not in the repository: Phantom Blade plays the weapon
 * pack's cuts here.
 */
async function liveHero(rigId, bodyName) {
  const clock = { seconds: 0 };
  const runtime = { exports: {} };
  new Function('module', 'exports', 'require', 'performance', controllerCode)(runtime, runtime.exports, createRequire(import.meta.url),
    { now: () => clock.seconds * 1000 });
  const gltf = await parse(`public/models/characters/fused/${bodyName}_Fused_v2.glb`);
  const model = gltf.scene;
  model.animations = gltf.animations;
  model.userData.rigId = rigId;
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((node) => { if (node.isSkinnedMesh) box.expandByObject(node); });
  model.scale.multiplyScalar(1.7 / (box.max.y - box.min.y));
  const holder = new THREE.Group();
  holder.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const ctl = runtime.exports.createLunaDashboardPlayerController({ mixer });
  const native = (name) => model.animations.find((clip) => clip.name === name);
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: native('Stand'), walk: native('Walk'), run: native('Run') });
  const binder = createWeaponComboBinder({ model, controller: ctl });
  const pack = await loadWeaponClipPack(model, { readManifest: async () => weaponManifest,
    loadClip: async (url) => (await parse('public' + url)).animations?.[0] || null });
  const segments = await loadUnrealComboSegments(model, { load: localPackClip, segments: archerOnly });
  assert.equal(binder.setAuthoredClips({ ...pack, ...segments }), true);
  const hands = {};
  model.traverse((node) => { if (node.isBone) for (const name of ['RightHand', 'LeftHand']) if (!hands[name] && node.name.endsWith(name)) hands[name] = node; });
  const cues = [], frames = [], previous = {};
  const point = new THREE.Vector3();
  const step = (seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      clock.seconds += DT;
      ctl.updateAnimation(DT); mixer.update(DT); ctl.lateUpdate(DT);
      holder.updateMatrixWorld(true);
      const polled = ctl.pollComboEvents();
      for (const cue of polled) cues.push({ ...cue, at: clock.seconds });
      const travel = ctl.consumeRootMotion();
      if (travel) { holder.position.x += travel.x; holder.position.z += travel.z; }
      ctl.updateMotion(holder, DT, 0, (dx, dz) => { holder.position.x += dx; holder.position.z += dz; return 0; });
      ctl.updateActionState({ moving: false, running: false, direction: 'forward', aiming: false, strafe: true });
      const frame = { at: clock.seconds, state: ctl.getCurrent(), hits: polled.filter((cue) => cue.type === 'hit').map((cue) => cue.state), speed: {} };
      for (const [name, bone] of Object.entries(hands)) {
        bone.getWorldPosition(point);
        holder.worldToLocal(point);
        if (previous[name]) frame.speed[name] = point.distanceTo(previous[name]) / DT;
        previous[name] = point.clone();
      }
      frames.push(frame);
    }
  };
  const hold = (weaponType, twoHand = false) => ctl.setEquipmentContext({ weaponType, equipped: true, summon: true, twoHand });
  const press = (kind, options = {}) => ctl.HandleCombat(kind, { speed: 1, combo: false, ...options });
  // the action playing `state` (the mixer's own list: the controller keeps its actions to itself)
  const actionOf = (state) => mixer._actions.find((action) => action.getClip().name === state && action.isRunning()) || null;
  // on to the cancel point of the swing on screen (where the next press cuts in at once); its clip plays at its own rate
  const toCancel = () => {
    const swing = ctl.getComboState();
    if (swing) step(Math.max(0, swing.cancel - swing.time) / (actionOf(swing.state)?.getEffectiveTimeScale() || 1) + 1e-3);
  };
  hold('sword');
  step(0.5);
  assert.deepEqual(Object.keys(hands).sort(), ['LeftHand', 'RightHand']);
  return { ctl, holder, mixer, clock, cues, frames, step, hold, press, toCancel, actionOf };
}

// One cut-in: `from`'s step i up to its cancel point, the other weapon in hand, then `to`'s step j, frame by frame.
function cutIn(hero, [from, i], [to, j], seconds = 0.3) {
  const { ctl, clock, frames, step, hold, press, toCancel, actionOf } = hero;
  hold(WEAPON_OF[from]);
  step(0.7);
  assert.equal(press(from, { hitIndex: i }), true, `${from} ${i}`);
  step(DT);
  toCancel();
  hold(WEAPON_OF[to]);
  const outgoing = ctl.getComboState();
  assert.equal(outgoing?.state, WEAPON_COMBO_STATES[from][i], 'still that swing, past its cancel point');
  const before = frames.at(-1);
  const cut = clock.seconds;
  assert.equal(press(to, { hitIndex: j }), true, `${to} ${j}`);
  const state = WEAPON_COMBO_STATES[to][j];
  const timing = ctl.getComboState();
  const table = ctl.getWeaponComboTiming(to, j);
  const action = actionOf(state);
  const rate = action.getEffectiveTimeScale();
  const rows = [];
  for (let k = 1; k <= Math.round(seconds / DT); k++) {
    step(DT);
    const frame = frames.at(-1);
    rows.push({ k, t: clock.seconds - cut, state: frame.state, weight: actionOf(state)?.getEffectiveWeight() ?? 0, contact: frame.hits.includes(state),
      hand: Math.max(frame.speed.RightHand || 0, frame.speed.LeftHand || 0), speed: frame.speed });
  }
  // the largest change of a hand's speed from one frame to the next, in the first 0.2 s
  let jump = 0, last = before;
  for (const row of rows.filter((item) => item.t <= 0.2 + 1e-6)) {
    for (const name of ['RightHand', 'LeftHand']) jump = Math.max(jump, Math.abs((row.speed[name] || 0) - (last.speed[name] || 0)));
    last = row;
  }
  step(1.4);
  return { state, timing, table, rate, rows, jump, contactFrame: rows.find((row) => row.contact)?.k ?? null };
}

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: sword 1, 2, then the bow plays its step 3, the daggers their step 4, the sword its step 5`, async () => {
    const { ctl, cues, hold, press, step, toCancel, clock } = await liveHero(rigId, bodyName);
    const chain = () => { const c = ctl.getComboChain(); return [ctl.getCurrent(), c.kind, c.index, c.step]; };
    assert.equal(press('swordCombo'), true);
    assert.deepEqual(chain(), ['swordCombo1', 'swordCombo', 0, 1]);
    step(DT); toCancel();
    assert.equal(press('swordCombo'), true);
    assert.deepEqual(chain(), ['swordCombo2', 'swordCombo', 1, 2]);
    step(DT); toCancel();
    // the bow comes to hand: the world sends its basic press as 'bowQuick', the controller plays the ground chain
    hold('bow');
    assert.equal(ctl.comboCarryFor('bowGround'), 2);
    assert.equal(press('bowQuick'), true);
    assert.deepEqual(chain(), ['bowGround3', 'bowGround', 2, 3]);
    step(DT); toCancel();
    // the daggers: the world asks the carry for Phantom Blade, whose plan names the cut (combat/phantomBlade)
    hold('dual_blades');
    const carry = ctl.comboCarryFor('daggerPhantom');
    assert.equal(carry, 3);
    const cut = createPhantomBladeCombo().plan({ at: clock.seconds * 1000, carry });
    assert.deepEqual([cut.action, cut.stage, cut.index], ['cut', 'frontal', 3 % PHANTOM_BLADE.frontalCuts]);
    // ...and its runtime swings the studio's segment for that cut at the speed that fits its cadence
    const segment = phantomPackClip(cut.stage, cut.index);
    assert.deepEqual(segment, { kind: 'daggerPhantom', hitIndex: 3 });
    const fitted = fitTimeScale(ctl.getWeaponComboTiming(segment.kind, segment.hitIndex).cancel, PHANTOM_BLADE.timingMs.frontalCut);
    assert.equal(press(segment.kind, { hitIndex: segment.hitIndex, speed: fitted }), true);
    assert.deepEqual(chain(), [WEAPON_COMBO_STATES.daggerPhantom[3], 'daggerPhantom', 3, 4]);
    step(DT); toCancel();
    // the sword again: the count goes on (5), wrapped to its three swings
    hold('sword');
    assert.equal(ctl.comboCarryFor('swordCombo'), 4);
    assert.equal(press('swordCombo'), true);
    assert.deepEqual(chain(), ['swordCombo2', 'swordCombo', 1, 5]);
    step(1.5);
    assert.equal(ctl.getCurrent(), 'idleSword', 'back to the stance of the weapon in hand');
    const hits = cues.filter((cue) => cue.type === 'hit').map((cue) => cue.state);
    assert.deepEqual(hits, ['swordCombo1', 'swordCombo2', 'bowGround3', WEAPON_COMBO_STATES.daggerPhantom[3], 'swordCombo2'], 'every swing reached its contact, once');
  });

  test(`${bodyName}: the bow, the sword, the bow; the daggers, the sword, the daggers; the two-hand stance`, async () => {
    const { ctl, hold, press, step, toCancel } = await liveHero(rigId, bodyName);
    const chain = () => { const c = ctl.getComboChain(); return [ctl.getCurrent(), c.kind, c.index, c.step]; };
    hold('bow'); step(0.4);
    assert.equal(press('bowQuick'), true);
    assert.deepEqual(chain(), ['bowGround1', 'bowGround', 0, 1]);
    step(DT); toCancel();
    hold('sword');
    assert.equal(press('swordCombo'), true);
    assert.deepEqual(chain(), ['swordCombo2', 'swordCombo', 1, 2]);
    step(DT); toCancel();
    hold('bow');
    assert.equal(press('bowQuick'), true);
    assert.deepEqual(chain(), ['bowGround3', 'bowGround', 2, 3]);
    step(3);
    // the daggers' own hooks (duels, and wherever Phantom Blade does not play)
    hold('dual_blades'); step(0.4);
    assert.equal(press('daggerLight'), true);
    assert.deepEqual(chain(), ['daggerLight1', 'daggerLight', 0, 1]);
    step(DT); toCancel();
    hold('sword');
    assert.equal(press('swordCombo'), true);
    assert.deepEqual(chain(), ['swordCombo2', 'swordCombo', 1, 2]);
    step(DT); toCancel();
    hold('dual_blades');
    assert.equal(press('daggerLight'), true);
    assert.deepEqual(chain(), ['daggerLight1', 'daggerLight', 0, 3], 'the count wrapped to the two hooks');
    step(3);
    // the sword's stance (the right button held): its two-hand swings take the count the same way
    hold('bow'); step(0.4);
    assert.equal(press('bowQuick'), true);
    step(DT); toCancel();
    hold('sword', true);
    assert.equal(press('swordTwoHand'), true);
    assert.deepEqual(chain(), ['swordTwoHand2', 'swordTwoHand', 1, 2]);
    step(DT); toCancel();
    // ...and letting go of the stance mid-chain is the same weapon: its own chain starts, as before
    hold('sword', false);
    assert.equal(press('swordCombo'), true);
    assert.deepEqual(chain(), ['swordCombo1', 'swordCombo', 0, 1]);
  });

  test(`${bodyName}: the window: the chain's grace and the switch's 0.6 s, then the count starts over`, async () => {
    const { ctl, hold, press, step, clock } = await liveHero(rigId, bodyName);
    const until = (seconds) => step(Math.max(0, seconds - clock.seconds));
    assert.equal(press('swordCombo'), true);
    let chain = ctl.getComboChain();
    hold('bow');
    until(chain.until + WEAPON_SWITCH_COMBO.graceSeconds - 3 * DT);
    assert.equal(ctl.getCurrent(), 'idleBow', 'the swing is long over');
    assert.equal(press('bowQuick'), true);
    assert.deepEqual([ctl.getCurrent(), ctl.getComboChain().step], ['bowGround2', 2], 'just inside the window');
    step(4);
    hold('sword');
    assert.equal(press('swordCombo'), true);
    assert.deepEqual([ctl.getCurrent(), ctl.getComboChain().step], ['swordCombo1', 1], 'long after: a new count');
    chain = ctl.getComboChain();
    hold('bow');
    until(chain.until + WEAPON_SWITCH_COMBO.graceSeconds + 2 * DT);
    assert.equal(ctl.comboCarryFor('bowGround'), null);
    assert.equal(press('bowQuick'), true);
    assert.deepEqual([ctl.getCurrent(), ctl.getComboChain().step], ['bowGround1', 1], 'just after the window');
  });

  test(`${bodyName}: a press with the next weapon during a swing waits for its cancel point, then carries on`, async () => {
    const { ctl, hold, press, step } = await liveHero(rigId, bodyName);
    assert.equal(press('swordCombo'), true);
    step(0.15);
    hold('bow');
    assert.equal(press('bowQuick'), true);
    let swing = ctl.getComboState();
    assert.deepEqual([swing.state, swing.queued, swing.queuedKind], ['swordCombo1', true, 'bowGround'], 'the sword\'s swing plays on');
    assert.ok(swing.time < swing.cancel);
    step(swing.cancel - swing.time + 2 * DT);
    swing = ctl.getComboState();
    assert.deepEqual([swing.state, ctl.getComboChain().step], ['bowGround2', 2]);
  });

  test(`${bodyName}: one weapon's own chain is as it was: its order, its count and its 0.06 s cut`, async () => {
    const { ctl, hold, press, step, toCancel, actionOf } = await liveHero(rigId, bodyName);
    const played = [];
    for (let n = 0; n < 4; n++) {
      assert.equal(press('swordCombo'), true);
      const state = ctl.getCurrent();
      played.push([state, ctl.getComboChain().step]);
      if (n > 0) {
        // the next hit of the same weapon: a straight 0.06 s cut
        const weights = [];
        for (let k = 1; k <= 5; k++) { step(DT); weights.push(actionOf(state).getEffectiveWeight()); }
        for (const [k, weight] of weights.entries()) assert.ok(near(weight, Math.min(1, ((k + 1) * DT) / 0.06), 0.02), `${state} frame ${k + 1}: ${weight}`);
      } else step(DT);
      toCancel();
    }
    assert.deepEqual(played, [['swordCombo1', 1], ['swordCombo2', 2], ['swordCombo3', 3], ['swordCombo1', 4]]);
    step(3);
    hold('bow'); step(0.4);
    const bow = [];
    for (let n = 0; n < 5; n++) { assert.equal(press('bowQuick'), true); bow.push([ctl.getCurrent(), ctl.getComboChain().step]); step(DT); toCancel(); }
    assert.deepEqual(bow, [['bowGround1', 1], ['bowGround2', 2], ['bowGround3', 3], ['bowGround4', 4], ['bowGround1', 5]]);
  });

  test(`${bodyName}: a swing of another weapon blends in over its wind-up, eased, and lands when its clip says`, async () => {
    const hero = await liveHero(rigId, bodyName);
    const cases = [
      [['swordCombo', 0], ['bowGround', 1]], [['swordCombo', 1], ['bowGround', 2]], [['swordCombo', 2], ['bowGround', 0]],
      [['bowGround', 0], ['swordCombo', 1]], [['bowGround', 2], ['swordCombo', 0]], [['bowGround', 3], ['swordTwoHand', 2]],
      [['swordCombo', 1], ['daggerPhantom', 2]], [['daggerPhantom', 1], ['swordCombo', 2]], [['swordTwoHand', 0], ['daggerPhantom', 5]],
      [['bowGround', 1], ['daggerPhantom', 2]], [['daggerPhantom', 2], ['bowGround', 3]],
      [['daggerLight', 0], ['swordCombo', 1]], [['swordCombo', 2], ['daggerLight', 1]],
    ];
    for (const [out, into] of cases) {
      const label = `${out.join(' ')} -> ${into.join(' ')}`;
      const { state, timing, table, rate, rows, contactFrame } = cutIn(hero, out, into);
      // the swing itself: its clip's own timing, untouched
      assert.deepEqual([timing.state, timing.hit, timing.cancel, timing.duration], [state, table.hit, table.cancel, table.duration], label);
      // its contact: the first frame its clip's time reaches its contact frame (the clip starts at 0 and plays at its rate)
      assert.equal(contactFrame, Math.max(1, Math.ceil(table.hit / (DT * rate) - 1e-6)), `${label}: contact frame`);
      // the blend the rule gives for this swing...
      const blend = switchInBlend({ from: out[0], to: into[0], hit: table.hit, speed: rate });
      assert.ok(blend && blend.seconds >= 0.06 && blend.seconds <= 0.16, label);
      // ...is the one on screen: eased, frame by frame
      for (const row of rows.filter((item) => item.k <= 12)) {
        assert.ok(near(row.weight, easeBlend(Math.min(1, row.t / blend.seconds)), 0.02), `${label}: frame ${row.k} weight ${row.weight}`);
      }
      // at the contact the swing is in: fully from a 0.1 s wind-up, at least three quarters before that
      const atContact = rows[contactFrame - 1].weight;
      assert.ok(atContact >= (table.hit / rate >= 0.1 ? 0.999 : 0.78), `${label}: ${atContact} in at its contact`);
    }
  });

  test(`${bodyName}: the cut-ins that snapped no longer do`, async () => {
    const hero = await liveHero(rigId, bodyName);
    // the largest frame-to-frame change of a hand's speed in the first 0.2 s (m/s); with the straight 0.06 s cut these
    // were 17 to 18, 29 to 30 and 23 on the two bodies
    const lunge = cutIn(hero, ['bowGround', 0], ['swordCombo', 1]);
    assert.ok(lunge.jump < 8, `out of the bow's lunge into the sword: ${lunge.jump}`);
    const kneel = cutIn(hero, ['swordCombo', 0], ['bowGround', 1]);
    assert.ok(kneel.jump < 16, `the sword into the bow's kneeling shot: ${kneel.jump}`);
    const rise = cutIn(hero, ['daggerPhantom', 2], ['bowGround', 3]);
    assert.ok(rise.jump < 12, `a dagger cut into the bow: ${rise.jump}`);
  });

  test(`${bodyName}: what does not carry: a heavy strike, a skill's swing, the stab; and the sword has no air chain yet`, async () => {
    const { ctl, hold, press, step, toCancel } = await liveHero(rigId, bodyName);
    hold('bow'); step(0.4);
    assert.equal(press('bowQuick'), true);
    step(DT); toCancel();
    hold('sword');
    assert.equal(press('swordCombo', { heavy: true }), true);
    assert.deepEqual([ctl.getCurrent(), ctl.getComboChain().step], ['swordCombo3', 1], 'a heavy strike is the last swing, its own count');
    step(3);
    hold('bow'); step(0.4);
    assert.equal(press('bowQuick'), true);
    step(DT); toCancel();
    hold('sword');
    assert.equal(press('swordTripleTier1', { combo: true, hitIndex: 0 }), true);
    assert.deepEqual([ctl.getCurrent(), ctl.getComboChain().step], ['swordTripleTier1Hit1', 1], 'a skill\'s swing keeps its own hits');
    step(3);
    assert.equal(press('swordCombo'), true);
    step(DT); toCancel();
    hold('dual_blades');
    assert.equal(press('daggerStab'), true);
    assert.deepEqual([ctl.getCurrent(), ctl.getComboChain().step], ['daggerStab', 1], 'the stab is not a chain step');
    step(3);
    // in the jump's air the bow has its air chain; a sword press starts no swing there (as before) and breaks nothing
    hold('sword'); step(0.4);
    assert.equal(ctl.requestJump({}), true);
    step(0.35);
    assert.equal(ctl.getAirState().airborne, true);
    const before = ctl.getComboChain();
    assert.equal(press('swordCombo'), false, 'no sword swing in the air');
    assert.deepEqual(ctl.getComboChain(), before);
    assert.equal(ctl.getComboState(), null);
    step(2.5);
    hold('bow'); step(0.4);
    assert.equal(ctl.requestJump({}), true);
    step(0.35);
    assert.equal(press('bowQuick'), true);
    assert.equal(ctl.getCurrent(), 'bowAir1');
  });
}

// ---------------------------------------------------------------------------------------------- the world's side

test('the world leaves the step to the controller for a basic sword click and asks it the carry for the daggers', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  // a basic press carries no hit index: the controller's chain picks the step (and so the carried one)
  assert.match(world, /hitIndex: comboKind && !isSkillStrike \? undefined : pendingSkillStrike\?\.hitIndex \?\? 0,/);
  // Phantom Blade opens on the cut after the steps the other weapons played
  assert.match(world, /carry: playerAnim\?\.comboCarryFor\?\.\('daggerPhantom'\) \?\? null/);
  const controller = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
  assert.match(controller, /const carried = config\.heavy \? null : chainCarry\(comboChain, kind, at\);/);
  assert.match(controller, /comboCarryFor: \(kind\) => chainCarry\(comboChain, kind, now\(\)\),/);
  assert.match(controller, /const fade = switchIn \? switchIn\.seconds : UPPER_BODY_STATES\.has\(currentState\) \? 0\.06 : MONTAGE_BLEND\.inSeconds;/,
    'the same-weapon cut and the first swing\'s blend are what they were');
});
