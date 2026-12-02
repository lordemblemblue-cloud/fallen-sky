// The retargeted Unreal Archer and Dagger packs as combos (owner request 2026-12-01): segments measured from the packs'
// motion, played in place with their travel handed to the world, chained by left click on the ground and in the air.
// docs/game3d/UNREAL_COMBOS_20261201.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { UNREAL_COMBO_SEGMENTS, UNREAL_COMBO_CHAINS, UNREAL_COMBOS, buildSegmentClip, hipsParentFrame, loadUnrealComboSegments }
  from '../src/components/game3d/weapons/unrealComboSegments.mjs';
import { WEAPON_COMBO_STATES, PACK_ONLY_COMBO_STATES, PACK_ONLY_REMOTE_STAND_INS } from '../src/components/game3d/weapons/weaponComboClips.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import { BOW_RELEASE_CUE_KINDS } from '../src/components/game3d/combat/ArcheryChargeRules.mjs';
import { BASIC_MELEE_COMBOS } from '../src/components/game3d/player/weaponRightClick.mjs';
import { inkEffectForCue } from '../src/components/game3d/vfx/sumiInk/sumiInkTiming.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { WEAPON_SWITCH_COMBO, switchCarry, switchFamily } from '../src/components/game3d/weapons/weaponSwitchCombo.mjs';
import { createPhantomBladeCombo } from '../src/components/game3d/combat/phantomBlade/phantomBladeCombo.mjs';
import { PHANTOM_BLADE } from '../src/components/game3d/combat/phantomBlade/phantomBladeConfig.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const catalog = JSON.parse(read('public/models/animations/unreal-retargeted/montage-map.json'));
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];
const close = (a, b, tol) => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------------------------------------- the table

test('every segment is a stretch of a real pack clip, with its strikes and cancel inside it', () => {
  const byName = new Map(catalog.clips.map((c) => [c.name, c]));
  for (const [state, seg] of Object.entries(UNREAL_COMBO_SEGMENTS)) {
    const entry = byName.get(seg.name);
    assert.ok(entry, `${state}: ${seg.name} is in the catalog`);
    assert.equal(entry.pack, seg.pack, state);
    assert.equal(entry.category, 'attack', state);
    assert.ok(seg.from >= 0 && seg.from < seg.to && seg.to <= entry.duration + 1e-3, `${state}: ${seg.from}..${seg.to} of ${entry.duration}`);
    assert.ok(seg.hits.length > 0 && seg.hits.every((h, i) => h > seg.from && h <= seg.to && (i === 0 || h > seg.hits[i - 1])), `${state}: hits`);
    assert.ok(seg.cancel >= seg.hits.at(-1) && seg.cancel <= seg.to + 1e-9, `${state}: cancel after the last strike, inside`);
  }
  for (const [kind, states] of Object.entries(UNREAL_COMBO_CHAINS)) {
    assert.deepEqual([...WEAPON_COMBO_STATES[kind]], [...states], `${kind}: the controller's chain`);
    for (const state of states) assert.ok(PACK_ONLY_COMBO_STATES.includes(state), `${state}: made only from the packs`);
  }
  const phantom = Object.entries(UNREAL_COMBO_SEGMENTS).filter(([, s]) => s.chain === 'phantom').map(([state]) => state);
  assert.deepEqual(phantom, [...WEAPON_COMBO_STATES.daggerPhantom], "Phantom Blade's six cuts, in its order");
  assert.ok(phantom.every((state) => UNREAL_COMBO_SEGMENTS[state].root === 'lock'), 'its spacing rules place the hero');
  for (const kind of ['bowGround', 'bowAir']) {
    assert.ok(BOW_RELEASE_CUE_KINDS.has(kind), `${kind}: an arrow on its release`);
    assert.deepEqual(inkEffectForCue({ type: 'hit', kind }), { effect: 'flick', weapon: 'bow' });
  }
  assert.ok(BASIC_MELEE_COMBOS.has('daggerAir'), 'a dagger air step lands on its own contact frame');
  for (const state of [...UNREAL_COMBO_CHAINS.bowGround, ...UNREAL_COMBO_CHAINS.bowAir]) assert.equal(PACK_ONLY_REMOTE_STAND_INS[state], 'bowQuick');
  for (const state of UNREAL_COMBO_CHAINS.daggerAir) assert.match(PACK_ONLY_REMOTE_STAND_INS[state], /^daggerLight[12]$/);
});

// ---------------------------------------------------------------------------------------------- one segment

test('a segment: resampled, timing shifted to its start, the hips held over their first ground spot and the travel handed out', () => {
  // a source with hips walking 2 m along +Z over 1 s and rising 0.3 m, and one other bone with sparse keys
  const hips = new THREE.VectorKeyframeTrack('mixamorigHips.position', [0, 1], [0, 1, 0, 0, 1.3, 2]);
  const spine = new THREE.QuaternionKeyframeTrack('mixamorigSpine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0.7071, 0, 0.7071]);
  const source = new THREE.AnimationClip('src', 1, [hips, spine]);
  const frame = { m: new THREE.Matrix4(), mInv: new THREE.Matrix4() };
  const seg = { pack: 'Dagger', name: 'x', from: 0.25, to: 0.75, hits: [0.5], cancel: 0.6, chain: 'daggerAir', root: 'displace', air: true };
  const clip = buildSegmentClip(source, 'daggerAir1', seg, { frame });
  assert.ok(close(clip.duration, 0.5, 1e-6));
  assert.equal(clip.tracks.length, 2, 'every track kept (the sparse one resampled)');
  assert.equal(clip.tracks[1].times.length, Math.round(0.5 * UNREAL_COMBOS.fps) + 1);
  const h = clip.tracks[0];
  for (let i = 0; i < h.times.length; i++) {
    assert.ok(close(h.values[i * 3 + 2], 0.5, 1e-5) && close(h.values[i * 3], 0, 1e-6), 'held over the first ground spot');
  }
  assert.ok(close(h.values.at(-2), 1.225, 1e-5), 'the height as authored');
  const rm = clip.userData.rootMotion;
  assert.ok(close(rm.z.at(-1), 1.0, 1e-5) && close(rm.x.at(-1), 0, 1e-6), 'the travel over the segment: 1 m forward');
  assert.deepEqual([clip.userData.hit, clip.userData.hits, clip.userData.cancel].map((v) => JSON.stringify(v)),
    [JSON.stringify(0.25), JSON.stringify([0.25]), JSON.stringify(0.35)].map((v) => JSON.stringify(JSON.parse(v))));
  assert.ok(close(clip.userData.sweep[0], 0.25 - UNREAL_COMBOS.sweep[0], 1e-9) && close(clip.userData.sweep[1], 0.25 + UNREAL_COMBOS.sweep[1], 1e-9));
  assert.equal(clip.userData.airborne, true);
  assert.deepEqual(clip.userData.airHang, { ...UNREAL_COMBOS.airHang });
  assert.equal(clip.userData.speedScale, UNREAL_COMBOS.speed.daggerAir);
  const locked = buildSegmentClip(source, 'pbCutRising', { ...seg, chain: 'phantom', root: 'lock', air: false }, { frame });
  assert.equal(locked.userData.rootMotion, null, "Phantom Blade's cuts travel nowhere");
  assert.ok(close(locked.tracks[0].values[2], locked.tracks[0].values.at(-1), 1e-6), 'and still play in place');
});

// ---------------------------------------------------------------------------------------------- the real packs

const loader = new GLTFLoader();
loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
const parse = (path) => { const b = readFileSync(path); return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
async function loadBody(bodyName, rigId) {
  const gltf = await parse(`public/models/characters/fused/${bodyName}_Fused_v2.glb`);
  const model = gltf.scene;
  model.animations = gltf.animations;
  model.userData.rigId = rigId;
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((n) => { if (n.isSkinnedMesh) box.expandByObject(n); });
  model.scale.multiplyScalar(1.7 / (box.max.y - box.min.y));
  model.updateMatrixWorld(true);
  return model;
}
// the game's loader reads the same catalog; here the chunks the repository holds (the Archer pack: the Dagger pack's
// attacks are fetched from the owner's media host at run time)
const chunks = new Map();
async function localPackClip(model, pack, name) {
  const entry = catalog.clips.find((c) => c.name === name && c.pack === pack);
  const file = `public/models/animations/unreal-retargeted/${entry.targets[model.userData.rigId].chunk}`;
  if (!chunks.has(file)) chunks.set(file, parse(file).then((g) => g.animations).catch(() => []));
  return (await chunks.get(file)).find((c) => c.name === name) || null;
}
const archerOnly = Object.fromEntries(Object.entries(UNREAL_COMBO_SEGMENTS).filter(([, s]) => s.pack === 'Archer'));

test('the Archer segments on a real body: in place, their travel what the pack moves the hips, their strikes inside', async () => {
  const model = await loadBody('Male', 'fused-male-v1');
  const clips = await loadUnrealComboSegments(model, { load: localPackClip, segments: archerOnly });
  assert.deepEqual(Object.keys(clips).sort(), Object.keys(archerOnly).sort());
  const hipsBone = model.getObjectByName('mixamorigHips');
  const frame = hipsParentFrame(model);
  for (const [state, clip] of Object.entries(clips)) {
    const seg = archerOnly[state];
    assert.ok(close(clip.duration, seg.to - seg.from, 0.02), `${state}: ${clip.duration}`);
    const h = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
    const p = new THREE.Vector3();
    const first = new THREE.Vector3().fromArray(h.values, 0).applyMatrix4(frame.m);
    let drift = 0;
    for (let i = 0; i < h.times.length; i++) { p.fromArray(h.values, i * 3).applyMatrix4(frame.m); drift = Math.max(drift, Math.hypot(p.x - first.x, p.z - first.z)); }
    assert.ok(drift < 1e-4, `${state}: in place (${drift})`);
    // the travel handed out equals the source's own hips travel over the segment (model space)
    const source = await localPackClip(model, seg.pack, seg.name);
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(source).play();
    const at = (t) => { mixer.setTime(t); model.updateMatrixWorld(true); return model.worldToLocal(hipsBone.getWorldPosition(new THREE.Vector3())); };
    const a = at(seg.from), b = at(seg.to - 1e-3);
    mixer.stopAllAction(); mixer.uncacheRoot(model);
    const rm = clip.userData.rootMotion;
    const travel = Math.hypot(b.x - a.x, b.z - a.z), handed = Math.hypot(rm.x.at(-1), rm.z.at(-1));
    assert.ok(close(handed, travel, 0.03 + 0.02 * travel), `${state}: ${handed.toFixed(2)} m handed, ${travel.toFixed(2)} m in the pack`);
    assert.ok(clip.userData.hits.every((t) => t > 0 && t <= clip.duration), `${state}: strikes inside`);
  }
});

// ---------------------------------------------------------------------------------------------- the real controller

const built = buildSync({
  entryPoints: ['src/components/game3d/player/LunaDashboardPlayerController.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
}).outputFiles;
async function liveController(rigId, bodyName) {
  const clock = { seconds: 0 };
  const runtime = { exports: {} };
  new Function('module', 'exports', 'require', 'performance', built[0].text)(
    runtime, runtime.exports, createRequire(import.meta.url), { now: () => clock.seconds * 1000 },
  );
  const model = await loadBody(bodyName, rigId);
  const holder = new THREE.Group(); holder.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const ctl = runtime.exports.createLunaDashboardPlayerController({ mixer });
  const native = (name) => model.animations.find((c) => c.name === name);
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: native('Stand'), walk: native('Walk'), run: native('Run') });
  const binder = createWeaponComboBinder({ model, controller: ctl });
  const segments = await loadUnrealComboSegments(model, { load: localPackClip, segments: archerOnly });
  // the daggers' air chain, for the routing: the bow's air segments under the dagger states (the Dagger pack's attack
  // chunks are on the owner's media host, not in the repository)
  for (const [i, state] of UNREAL_COMBO_CHAINS.daggerAir.entries()) {
    const clip = segments[UNREAL_COMBO_CHAINS.bowAir[i]].clone(); clip.name = state; clip.userData = { ...segments[UNREAL_COMBO_CHAINS.bowAir[i]].userData };
    segments[state] = clip;
  }
  assert.equal(binder.setAuthoredClips(segments), true);
  ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
  const cues = [], states = [];
  let travel = 0;
  const step = (seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      ctl.updateAnimation(1 / 60);
      mixer.update(1 / 60);
      ctl.lateUpdate(1 / 60);
      model.updateMatrixWorld(true);
      for (const cue of ctl.pollComboEvents()) cues.push({ ...cue, at: clock.seconds });
      const state = ctl.getCurrent();
      if (states.at(-1)?.state !== state) states.push({ state, at: clock.seconds, y: holder.position.y });
      const r = ctl.consumeRootMotion();
      if (r) travel += Math.hypot(r.x, r.z);
      ctl.updateMotion(holder, 1 / 60, 0);
      ctl.updateActionState({ moving: false, running: false, direction: 'forward', aiming: false, strafe: true });
    }
  };
  return { ctl, holder, step, cues, states, clock, travel: () => travel, resetTravel: () => { travel = 0; } };
}

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: left click with the bow chains the Archer pack's ground combo, its air combo in the air, each arrow on its release; the body follows the travel`, async () => {
    const { ctl, holder, step, cues, states, clock, travel, resetTravel } = await liveController(rigId, bodyName);
    assert.equal(ctl.hasPackCombo('bowGround'), true);
    assert.equal(ctl.hasPackCombo('bowAir'), true);
    step(0.5);
    // four presses, each as the step before reaches its cancel point
    const pressedAt = [];
    for (let i = 0; i < 4; i++) {
      pressedAt.push(clock.seconds);
      // the world's basic bow press ('bowQuick'; 'bowCombo' too) on the ground
      assert.equal(ctl.HandleCombat(i % 2 ? 'bowCombo' : 'bowQuick', { speed: 1, combo: false }), true, `press ${i + 1}`);
      const seg = archerOnly[UNREAL_COMBO_CHAINS.bowGround[i]];
      step((seg.cancel - seg.from) / UNREAL_COMBOS.speed.bowGround + 0.05);
    }
    const chain = states.map((s) => s.state).filter((s) => /^bowGround\d$/.test(s));
    assert.deepEqual(chain, UNREAL_COMBO_CHAINS.bowGround, `the ground chain in order: ${states.map((s) => s.state).join(' > ')}`);
    const hits = cues.filter((c) => c.type === 'hit');
    assert.deepEqual(hits.map((c) => c.kind), ['bowGround', 'bowGround', 'bowGround', 'bowGround'], 'one release cue a step');
    const firstHit = (UNREAL_COMBO_SEGMENTS.bowGround1.hits[0] - UNREAL_COMBO_SEGMENTS.bowGround1.from) / UNREAL_COMBOS.speed.bowGround;
    assert.ok(close(hits[0].at - pressedAt[0], firstHit, 0.05), `the first arrow ${(hits[0].at - pressedAt[0]).toFixed(3)} s after the press (${firstHit.toFixed(3)})`);
    assert.ok(travel() > 0.5, `the body followed the combo's travel (a ${travel().toFixed(2)} m path in the model's space)`);
    step(1.5);
    // in the air: the air chain, each step lifting the hero a little
    resetTravel();
    assert.equal(ctl.launchBowHop({ rise: 3.24 }), true);
    step(0.3);
    const before = states.length;
    for (let i = 0; i < 4; i++) {
      assert.equal(ctl.HandleCombat('bowCombo', { speed: 1 }), true, `air press ${i + 1}`);
      const seg = archerOnly[UNREAL_COMBO_CHAINS.bowAir[i]];
      step((seg.cancel - seg.from) / UNREAL_COMBOS.speed.bowAir + 0.05);
    }
    const air = states.slice(before).map((s) => s.state).filter((s) => /^bowAir\d$/.test(s));
    assert.deepEqual(air, UNREAL_COMBO_CHAINS.bowAir, 'the air chain in order');
    // the hang: the chain holds the hero about where it began (each step pops, gravity is lighter), sinking a little
    const began = states.slice(before).find((s) => s.state === 'bowAir1').y;
    assert.ok(holder.position.y > 1 && Math.abs(holder.position.y - began) < 0.8,
      `held: began at ${began.toFixed(2)} m, ${holder.position.y.toFixed(2)} m after four air steps (pop ${UNREAL_COMBOS.airHang.pop} m/s, gravity x${UNREAL_COMBOS.airHang.gravityScale})`);
    assert.deepEqual(cues.filter((c) => c.type === 'hit').slice(4).map((c) => c.kind), ['bowAir', 'bowAir', 'bowAir', 'bowAir']);
    step(3);
    assert.ok(holder.position.y < 1e-6, 'and lands');
  });
}

test('after a plain jump (not a hop) the air chain takes the press once the take-off is over', async () => {
  const { ctl, step } = await liveController('fused-female-v1', 'Female');
  step(0.5);
  assert.equal(ctl.requestJump(), true);
  step(0.05);
  assert.equal(ctl.HandleCombat('bowQuick', { speed: 1, combo: false }), false, 'the take-off still refuses it');
  step(0.4);
  assert.equal(ctl.getCurrent(), 'jumpLoop');
  assert.equal(ctl.HandleCombat('bowQuick', { speed: 1, combo: false }), true);
  assert.equal(ctl.getCurrent(), 'bowAir1');
});

test('daggers: in the air left click chains the air combo; on the ground the press stays the game\'s (Phantom Blade\'s)', async () => {
  const { ctl, step, states } = await liveController('fused-male-v1', 'Male');
  ctl.setEquipmentContext({ weaponType: 'dual_blades', equipped: true, summon: true });
  step(0.5);
  ctl.HandleCombat('daggerLight', { speed: 1 });
  step(0.5);
  assert.equal(states.some((s) => /^daggerAir/.test(s.state)), false, 'on the ground: not the air chain');
  step(1);
  assert.equal(ctl.launchBowHop({ rise: 3.24 }), true);
  step(0.2);
  assert.equal(ctl.HandleCombat('daggerLight', { speed: 1 }), true);
  assert.equal(ctl.getCurrent(), 'daggerAir1');
  // a skill's swing keeps its own moves
  step(0.6);
  ctl.HandleCombat('daggerLight', { speed: 1, combo: true, hitIndex: 0 });
  assert.notEqual(ctl.getCurrent(), 'daggerAir2', 'a skill strike is not routed to the pack');
});

test('the world loads the segments over the weapon pack, applies their travel through its mover, and hands left click to them', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /Promise\.all\(\[loadWeaponClipPack\(fbx\)\.catch\(\(\) => \(\{\}\)\), loadUnrealComboSegments\(fbx\)\.catch\(\(\) => \(\{\}\)\)\]\)/);
  assert.match(world, /const all = \{ \.\.\.clips, \.\.\.segments \};/);
  assert.match(world, /const rootStep = playerAnim\?\.consumeRootMotion\?\.\(\);\s*if \(rootStep\) \{\s*comboRootStep\.set\(rootStep\.x, 0, rootStep\.z\)\.applyQuaternion\(model\.quaternion\)\.multiply\(model\.scale\);\s*moveWorldActor\(model, comboRootStep\.x, comboRootStep\.z\);/);
  assert.match(world, /&& !playerAnim\?\.hasPackCombo\?\.\('bowGround'\)\s*\?\s*bowSpirit\.planShot/);
  assert.match(world, /const packComboNow = playerAnim\?\.getComboState\?\.\(\);\s*const packBowShot = comboKind === 'bowQuick'\s*&& \/\^bow\(Ground\|Air\)\$\/\.test\(\(packComboNow\?\.queued \? packComboNow\.queuedKind : packComboNow\?\.kind\) \|\| ''\);\s*const bowShotWaits = BOW_ARROW_ON_RELEASE_FRAME && activeWeaponPath === 'ranged' && \(comboKind === 'bowCombo' \|\| packBowShot\);/);
  assert.match(world, /&& !\(playerAnim\?\.getAirState\?\.\(\)\.airborne && playerAnim\?\.hasPackCombo\?\.\('daggerAir'\)\)\s*(\/\/[^\n]*\s*)?\?\s*phantomBlade\.press/);
  // a switch from the bow mid-combo: Phantom Blade's cuts go on from the next step (slice 2)
  assert.match(world, /phantomBlade\.press\(\{ attackSpeed: getAXEAttackSpeedMult\(getPlayerHUD\(\)\.derived\),\s*carry: playerAnim\?\.comboCarryFor\?\.\('daggerPhantom'\) \?\? null \}\)/);
});

// ---------------------------------------------------------------------------------------------- slice 2: switching mid-combo

test('the switch rule: the other weapon inside the window carries the step count; the same weapon, a closed window or no chain does not', () => {
  assert.equal(switchFamily('bowGround'), 'bow');
  assert.equal(switchFamily('daggerPhantom'), 'dagger');
  assert.equal(switchFamily('swordCombo'), null, 'swords are not part of it (yet)');
  const chain = { kind: 'daggerAir', step: 2, until: 10 };
  assert.equal(switchCarry(chain, 'bowAir', 10), 2);
  assert.equal(switchCarry(chain, 'bowGround', 10 + WEAPON_SWITCH_COMBO.graceSeconds), 2, 'the extra grace for the switch');
  assert.equal(switchCarry(chain, 'bowAir', 10 + WEAPON_SWITCH_COMBO.graceSeconds + 0.01), null, 'closed');
  assert.equal(switchCarry(chain, 'daggerPhantom', 10), null, 'same weapon: its own chain rules');
  assert.equal(switchCarry({ kind: null, index: -1, until: -Infinity }, 'bowAir', 0), null);
  assert.equal(switchCarry(chain, 'bowAir', 10, { config: { ...WEAPON_SWITCH_COMBO, enabled: false } }), null);
});

test('Phantom Blade takes a carry: its frontal cuts go on from the step after it (fresh when idle), never as the passage', () => {
  const combo = createPhantomBladeCombo();
  const opened = combo.plan({ at: 0, carry: 2 });
  assert.equal(opened.action, 'cut');
  assert.deepEqual([opened.stage, opened.index, opened.fresh], ['frontal', 2, true]);
  combo.commit(opened, 0);
  combo.noteEvent(100);
  const next = combo.plan({ at: 150 });
  assert.deepEqual([next.stage, next.index], ['frontal', 3], 'then its own order');
  assert.equal(combo.plan({ at: 150, carry: PHANTOM_BLADE.frontalCuts + 1 }).index, 1, 'wrapped to the frontal cuts');
  // at the end of the frontal cuts a carry is a cut, not the passage
  combo.commit(next, 150); combo.noteEvent(200);
  assert.equal(combo.nextIsPassage({ at: 220 }), true);
  assert.equal(combo.nextIsPassage({ at: 220, carry: 3 }), false);
  assert.equal(combo.plan({ at: 220, carry: 3 }).action, 'cut');
  // a passage under way still holds the press
  combo.commit({ action: 'passage' }, 220);
  assert.equal(combo.plan({ at: 230, carry: 1 }).action, 'hold');
});

test('Female: bow 1, 2 on the ground, then the daggers carry on (step 3), then the bow again plays its step 4', async () => {
  const { ctl, step, states, cues } = await liveController('fused-female-v1', 'Female');
  step(0.5);
  for (let i = 0; i < 2; i++) {
    assert.equal(ctl.HandleCombat('bowQuick', { speed: 1, combo: false }), true);
    const seg = archerOnly[UNREAL_COMBO_CHAINS.bowGround[i]];
    step((seg.cancel - seg.from) / UNREAL_COMBOS.speed.bowGround + 0.05);
  }
  assert.equal(ctl.getComboChain().step, 2);
  // Shift+2: the daggers (the world then asks Phantom Blade, which takes the carry as its cut)
  ctl.setEquipmentContext({ weaponType: 'dual_blades', equipped: true, summon: true });
  const carry = ctl.comboCarryFor('daggerPhantom');
  assert.equal(carry, 2, 'two steps played with the bow');
  assert.equal(ctl.HandleCombat('daggerLight', { speed: 1, hitIndex: carry }), true);
  assert.match(ctl.getCurrent(), /^daggerLight/);
  assert.equal(ctl.getComboChain().step, 3, 'the count goes on');
  step(0.45);
  // and back to the bow: its step 4, not its first
  ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
  assert.equal(ctl.comboCarryFor('bowGround'), 3);
  assert.equal(ctl.HandleCombat('bowQuick', { speed: 1, combo: false }), true);
  step(0.05);
  assert.equal(ctl.getCurrent(), 'bowGround4', states.map((s) => s.state).join(' > '));
  assert.equal(ctl.getComboChain().step, 4);
  // the bow step looses its arrow on its own release
  step(1.4);
  assert.equal(cues.filter((c) => c.type === 'hit' && c.kind === 'bowGround').length, 3);
  // the window closed: a new combo starts at the bow's first step
  step(2);
  assert.equal(ctl.comboCarryFor('daggerPhantom'), null);
  ctl.HandleCombat('bowQuick', { speed: 1, combo: false });
  step(0.05);
  assert.equal(ctl.getCurrent(), 'bowGround1');
});

test('Male: in the air, daggers 1, 2, then a bow press made during the dagger step waits for its cancel point and plays bow air step 3', async () => {
  const { ctl, step, states, cues } = await liveController('fused-male-v1', 'Male');
  ctl.setEquipmentContext({ weaponType: 'dual_blades', equipped: true, summon: true });
  step(0.5);
  assert.equal(ctl.launchBowHop({ rise: 3.24 }), true);
  step(0.2);
  assert.equal(ctl.HandleCombat('daggerLight', { speed: 1 }), true);
  assert.equal(ctl.getCurrent(), 'daggerAir1');
  const d1 = archerOnly.bowAir1; // the stand-in dagger air steps are the bow air segments
  step((d1.cancel - d1.from) / UNREAL_COMBOS.speed.bowAir + 0.05);
  assert.equal(ctl.HandleCombat('daggerLight', { speed: 1 }), true);
  assert.equal(ctl.getCurrent(), 'daggerAir2');
  step(0.4);
  // switch and press during the dagger step (within the controller's press buffer of its cancel point): it waits behind it
  ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
  assert.equal(ctl.HandleCombat('bowQuick', { speed: 1, combo: false }), true);
  const waiting = ctl.getComboState();
  assert.equal(waiting.state, 'daggerAir2', 'the dagger step plays on');
  assert.equal(waiting.queued, true);
  assert.equal(waiting.queuedKind, 'bowAir', 'the world sees a bow step waiting (its arrow waits for the release)');
  const d2 = archerOnly.bowAir2;
  step((d2.cancel - d2.from) / UNREAL_COMBOS.speed.bowAir - 0.4 + 0.05);
  assert.equal(ctl.getCurrent(), 'bowAir3', states.map((s) => s.state).join(' > '));
  assert.equal(ctl.getComboChain().step, 3);
  step(1.2);
  assert.ok(cues.some((c) => c.type === 'hit' && c.kind === 'bowAir'), 'the bow step looses on its release');
});

test('Phantom Blade ended by a weapon switch keeps the cut on screen and the chain; any other end still cuts the swing', async () => {
  const { createPhantomBladeRuntime } = await import('../src/components/game3d/combat/phantomBlade/phantomBladeRuntime.mjs');
  let interrupts = 0, enabled = true, away = false, clock = 0;
  const model = new THREE.Object3D();
  const controller = { interruptWeaponCombo: () => { interrupts += 1; return null; }, getComboState: () => null,
    getWeaponComboTiming: () => ({ duration: 0.4, hit: 0.1, cancel: 0.3 }) };
  const runtime = createPhantomBladeRuntime({ getModel: () => model, getController: () => controller, isEnabled: () => enabled,
    switchedAway: () => away, stepTo: (from, to) => ({ x: to.x, z: to.z, y: from.y }), now: () => clock });
  const cut = runtime.press({ attackSpeed: 1 });
  assert.equal(cut.action, 'cut');
  runtime.started(cut, 1);
  enabled = false; away = true; // Shift+2: the bow
  runtime.update();
  assert.equal(interrupts, 0, 'the switch leaves the swing and the chain to the bow');
  enabled = true; away = false; clock += 10;
  runtime.started(runtime.press({ attackSpeed: 1 }), 2);
  enabled = false; // mounted, swimming, a duel...
  runtime.update();
  assert.equal(interrupts, 1, 'anything else cuts it as before');
});
