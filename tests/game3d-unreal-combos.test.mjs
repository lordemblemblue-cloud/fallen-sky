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
import { WEAPON_COMBO_STATES, PACK_ONLY_COMBO_STATES, PACK_ONLY_REMOTE_STAND_INS, PACK_SKILL_COMBO_KINDS, weaponSkillComboKind,
  swordSkillComboKind } from '../src/components/game3d/weapons/weaponComboClips.js';
import { skillCombatFamily } from '../src/components/game3d/combat/ChargedSkillRules.mjs';
import { duelSkillProfile } from '../base44/shared/duelComboPolicy.mjs';
import { serverChargeFamily } from '../base44/shared/duelChargePolicy.mjs';
import { createAirJuggle, AIR_JUGGLE } from '../src/components/game3d/combat/airJuggle.mjs';
import { PACK_DODGE_FEEL, PACK_DODGE_TIMING, packDodgeTiming, packDodgePlan } from '../src/components/game3d/player/packDodgeTiming.mjs';
import { loadPackRunCycles } from '../src/components/game3d/player/packRunCycles.mjs';
import { syncFusedLocomotion } from '../src/components/game3d/player/fusedLocomotionSync.js';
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
    // (a few long skill dashes hand out only a share of their travel: seg.rootScale)
    const travel = Math.hypot(b.x - a.x, b.z - a.z) * UNREAL_COMBOS.rootMotionScale * (seg.rootScale ?? 1), handed = Math.hypot(rm.x.at(-1), rm.z.at(-1));
    assert.ok(close(handed, travel, 0.03 + 0.02 * travel), `${state}: ${handed.toFixed(2)} m handed, ${travel.toFixed(2)} m in the pack`);
    assert.ok(clip.userData.hits.every((t) => t > 0 && t <= clip.duration), `${state}: strikes inside`);
  }
});

// ---------------------------------------------------------------------------------------------- the real controller

const built = buildSync({
  entryPoints: ['src/components/game3d/player/LunaDashboardPlayerController.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
}).outputFiles;
async function liveController(rigId, bodyName, { extra = null, combatJump = false } = {}) {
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
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: native('Stand'), walk: native('Walk'), run: native('Run'),
    ...(extra ? await extra(model) : {}) });
  const binder = createWeaponComboBinder({ model, controller: ctl });
  const segments = await loadUnrealComboSegments(model, { load: localPackClip, segments: archerOnly });
  // the daggers' air chain, for the routing: the bow's air segments under the dagger states (the Dagger pack's attack
  // chunks are on the owner's media host, not in the repository)
  for (const [i, state] of UNREAL_COMBO_CHAINS.daggerAir.entries()) {
    const clip = segments[UNREAL_COMBO_CHAINS.bowAir[i]].clone(); clip.name = state; clip.userData = { ...segments[UNREAL_COMBO_CHAINS.bowAir[i]].userData };
    segments[state] = clip;
  }
  // ...and the daggers' skill moves, for their routing: the bow's skill segments under the dagger states
  for (const kind of [...PACK_SKILL_COMBO_KINDS.filter((k) => k.startsWith('dagger')), 'daggerLaunch', 'daggerSlam']) {
    for (const [i, state] of WEAPON_COMBO_STATES[kind].entries()) {
      const from = segments[WEAPON_COMBO_STATES[kind.replace('dagger', 'bow')][i]];
      const clip = from.clone(); clip.name = state; clip.userData = { ...from.userData }; segments[state] = clip;
    }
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
      if (combatJump) ctl.flushCombatJump();
      const state = ctl.getCurrent();
      if (states.at(-1)?.state !== state) states.push({ state, at: clock.seconds, y: holder.position.y });
      const r = ctl.consumeRootMotion();
      if (r) travel += Math.hypot(r.x, r.z);
      // the world's mover, without walls (a dodge's travel goes through it)
      ctl.updateMotion(holder, 1 / 60, 0, (dx, dz) => { holder.position.x += dx; holder.position.z += dz; return 0; });
      ctl.updateActionState({ moving: false, running: false, direction: 'forward', aiming: false, strafe: true });
    }
  };
  return { ctl, holder, step, cues, states, clock, mixer, travel: () => travel, resetTravel: () => { travel = 0; } };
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

test('a plain jump buffers an immediate bow press and blends into the air chain before the old takeoff ends', async () => {
  const { ctl, step, cues, holder } = await liveController('fused-female-v1', 'Female',{combatJump:true});
  step(0.5);
  assert.equal(ctl.requestJump(), true);
  assert.equal(ctl.HandleCombat('bowQuick', { speed: 1, combo: false }), true);
  step(0.12);
  assert.equal(ctl.getCurrent(), 'bowAir1');
  assert.ok(holder.position.y > 0.12);
  step(0.5);
  assert.equal(cues.filter(c=>c.type==='hit'&&c.kind==='bowAir').length,1);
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
  assert.match(world, /loadWeaponClipPack\(fbx\)\.then\(clips => \{ originalClips = clips; applyRecoveredClips\(\); \}\)/);
  assert.match(world, /loadUnrealComboSegments\(fbx\)\.then\(segments => \{ recoveredSegments = segments; applyRecoveredClips\(\); \}\)/);
  assert.match(world, /const all = \{ \.\.\.originalClips, \.\.\.recoveredSegments \};/);
  assert.match(world, /const rootStep = playerAnim\?\.consumeRootMotion\?\.\(\);\s*if \(rootStep\) \{\s*comboRootStep\.set\(rootStep\.x, 0, rootStep\.z\)\.applyQuaternion\(model\.quaternion\)\.multiply\(model\.scale\);\s*moveWorldActor\(model, comboRootStep\.x, comboRootStep\.z\);/);
  assert.match(world, /const bowSpiritShot = forceBowSpirit\s*\? bowSpirit\.planShot/);
  assert.match(world, /const packComboNow = playerAnim\?\.getComboState\?\.\(\);\s*(\/\/[^\n]*\s*)?const packBowShot = \(comboKind === 'bowQuick'\s*&& \/\^bow\(Ground\|Air\)\$\/\.test\(\(packComboNow\?\.queued \? packComboNow\.queuedKind : packComboNow\?\.kind\) \|\| ''\)\)\s*\|\| \(!!launchSlam && comboKind === launchSlam && activeWeaponPath === 'ranged'\);\s*(\/\/[^\n]*\s*)*const packBowSkill = [^\n]*\s*const bowShotWaits = BOW_ARROW_ON_RELEASE_FRAME && activeWeaponPath === 'ranged' && \(comboKind === 'bowCombo' \|\| packBowShot \|\| packBowSkill\);/);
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

// ---------------------------------------------------------------------------------------------- slice 3: the skills

const registryApi = (() => {
  const out = buildSync({ entryPoints: ['src/components/game3d/skills/skillRegistry.jsx'], bundle: true, platform: 'node',
    format: 'cjs', write: false, outdir: 'unused', external: ['three'], loader: { '.js': 'jsx', '.jsx': 'jsx' } }).outputFiles;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', out[0].text)(mod, mod.exports, createRequire(import.meta.url));
  return mod.exports;
})();

test("the bow's and daggers' first skills have the sword's numbers: one hit like Heavy Strike, three like Triple Slash", () => {
  const sword1 = registryApi.getSkillById('sword_heavy_strike'), sword3 = registryApi.getSkillById('sword_triple_slash');
  const same = (a, b, keys) => { for (const k of keys) assert.deepEqual(a[k], b[k], `${a.skill_id}.${k} = ${b.skill_id}.${k}`); };
  for (const id of ['axe_ranged_skill_2', 'guardian_crushing_blow']) {
    const s = registryApi.getSkillById(id);
    same(s, sword1, ['cast_type', 'hit_count', 'cooldown', 'max_level', 'scaling']);
    assert.equal(skillCombatFamily(s), 'single');
  }
  for (const id of ['ranged_double_shot', 'guardian_twin_fang']) {
    const s = registryApi.getSkillById(id);
    same(s, sword3, ['cast_type', 'hit_count', 'hit_delay', 'cooldown', 'max_level', 'scaling']);
    assert.equal(skillCombatFamily(s), 'three_hit');
  }
  // the ids, names and weapons stay (learned skills, skill points and hotbars carry over)
  assert.equal(registryApi.getSkillById('ranged_double_shot').skill_name, 'Double Shot');
  assert.equal(registryApi.getSkillById('axe_ranged_skill_2').weapon_type, 'ranged');
  assert.equal(registryApi.getSkillById('guardian_twin_fang').weapon_type, 'guardian');
  // the rest of the core ladder is untouched
  assert.equal(registryApi.getSkillById('axe_ranged_skill_4').max_level, 30);
  assert.equal(registryApi.getSkillById('axe_defensive_skill_2').cooldown, 5);
});

test('duels: the server profiles of the four match the sword\'s, and the 3-hit ones charge like Triple Slash', () => {
  const pick = (p) => ({ offsets: p.offsets, multiplier: p.multiplier, cooldownMs: p.cooldownMs });
  const one = pick(duelSkillProfile('sword_heavy_strike')), three = pick(duelSkillProfile('sword_triple_slash'));
  assert.deepEqual(pick(duelSkillProfile('axe_ranged_skill_2')), one);
  assert.deepEqual(pick(duelSkillProfile('guardian_crushing_blow')), one);
  assert.deepEqual(pick(duelSkillProfile('ranged_double_shot')), three);
  assert.deepEqual(pick(duelSkillProfile('guardian_twin_fang')), three);
  assert.equal(duelSkillProfile('axe_ranged_skill_2').weaponPath, 'ranged');
  assert.equal(duelSkillProfile('guardian_twin_fang').weaponPath, 'defense');
  assert.equal(serverChargeFamily('ranged_double_shot'), 'three_hit');
  assert.equal(serverChargeFamily('guardian_twin_fang'), 'three_hit');
  assert.equal(serverChargeFamily('axe_ranged_skill_2'), 'single');
  assert.deepEqual(pick(duelSkillProfile('axe_ranged_skill_4')), { offsets: [0], multiplier: 1.45, cooldownMs: 7200 }, 'the rest of the ladder unchanged');
});

test('a skill cast plays its weapon\'s pack move at its mastery tier (levels 1-3, 4-6, 7-9, 10); a shield keeps its own', () => {
  const tiers = [[1, 1], [3, 1], [4, 2], [6, 2], [7, 3], [9, 3], [10, 4]];
  for (const [level, tier] of tiers) {
    assert.equal(weaponSkillComboKind('axe_ranged_skill_2', level, 10, 'bow'), 'bowSingleTier' + tier);
    assert.equal(weaponSkillComboKind('ranged_double_shot', level, 10, 'bow'), 'bowTripleTier' + tier);
    assert.equal(weaponSkillComboKind('guardian_crushing_blow', level, 10, 'dual_blades'), 'daggerSingleTier' + tier);
    assert.equal(weaponSkillComboKind('guardian_twin_fang', level, 10, 'dual_blades'), 'daggerTripleTier' + tier);
    assert.equal(swordSkillComboKind('sword_heavy_strike', level, 10), 'swordSingleTier' + tier, 'the sword\'s tiers unchanged');
  }
  assert.equal(weaponSkillComboKind('guardian_crushing_blow', 10, 10, 'shield'), null);
  assert.equal(weaponSkillComboKind('ranged_double_shot', 10, 10, 'dual_blades'), null);
  assert.equal(weaponSkillComboKind('ranged_barrage', 10, 10, 'bow'), null);
  assert.equal(weaponSkillComboKind('toString', 1, 10, 'bow'), null);
  assert.equal(PACK_SKILL_COMBO_KINDS.length, 16);
  for (const kind of PACK_SKILL_COMBO_KINDS) {
    assert.deepEqual([...WEAPON_COMBO_STATES[kind]], [...UNREAL_COMBO_CHAINS[kind]], kind);
    assert.equal(WEAPON_COMBO_STATES[kind].length, /Triple/.test(kind) ? 3 : 1, kind);
    for (const state of WEAPON_COMBO_STATES[kind]) {
      const seg = UNREAL_COMBO_SEGMENTS[state];
      assert.ok(seg && seg.pack === (kind.startsWith('bow') ? 'Archer' : 'Dagger'), `${state}: a ${kind.startsWith('bow') ? 'bow' : 'dagger'} segment`);
      assert.ok(PACK_ONLY_COMBO_STATES.includes(state) && PACK_ONLY_REMOTE_STAND_INS[state], `${state}: pack-only, with a stand-in for other players`);
      // a 3-hit step reaches its strike and its cancel inside the 0.5 s before the next hit
      if (/Triple/.test(kind) && !/Hit3$/.test(state))
        assert.ok((seg.cancel - seg.from) / UNREAL_COMBOS.speed[seg.chain] < 0.5, `${state}: cancels before the next hit`);
    }
  }
  for (const tier of [1, 2, 3, 4]) {
    assert.ok(BOW_RELEASE_CUE_KINDS.has('bowSingleTier' + tier) && BOW_RELEASE_CUE_KINDS.has('bowTripleTier' + tier));
    assert.deepEqual(inkEffectForCue({ type: 'hit', kind: 'bowTripleTier' + tier }), { effect: 'flick', weapon: 'bow' });
  }
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: Double Shot at tier 2 plays its three bow steps on their casts, one release cue each; Ranged Art 2 at tier 4 its leap`, async () => {
    const { ctl, step, states, cues, clock } = await liveController(rigId, bodyName);
    step(0.5);
    const cast = [];
    for (let i = 0; i < 3; i++) {
      cast.push(clock.seconds);
      assert.equal(ctl.HandleCombat('bowTripleTier2', { combo: true, hitIndex: i, speed: 1 }), true, `hit ${i + 1}`);
      step(0.5);
    }
    const seen = states.filter((s) => /^bowTripleTier2Hit/.test(s.state));
    assert.deepEqual(seen.map((s) => s.state), ['bowTripleTier2Hit1', 'bowTripleTier2Hit2', 'bowTripleTier2Hit3'], states.map((s) => s.state).join(' > '));
    seen.forEach((s, i) => assert.ok(s.at - cast[i] < 0.05, `hit ${i + 1} on screen ${(s.at - cast[i]).toFixed(3)} s after its cast`));
    step(1);
    const released = cues.filter((c) => c.type === 'hit' && c.kind === 'bowTripleTier2');
    assert.equal(released.length, 3, 'one release a hit');
    released.forEach((c, i) => assert.ok(c.at - cast[i] < 0.7, `arrow ${i + 1} ${(c.at - cast[i]).toFixed(3)} s after its cast (the world waits at most 0.7 s)`));
    step(1);
    const t0 = clock.seconds;
    assert.equal(ctl.HandleCombat('bowSingleTier4', { combo: true, hitIndex: 0, speed: 1 }), true);
    step(1.6);
    const leap = cues.find((c) => c.type === 'hit' && c.kind === 'bowSingleTier4');
    assert.ok(leap && leap.at - t0 < 0.7, `the diving shot's release ${(leap?.at - t0).toFixed(3)} s after the cast`);
  });
}

test('daggers: Twin Fang at tier 3 steps through its three moves 0.5 s apart; Crushing Blow\'s heavy flag plays its one move', async () => {
  const { ctl, step, states } = await liveController('fused-male-v1', 'Male');
  ctl.setEquipmentContext({ weaponType: 'dual_blades', equipped: true, summon: true });
  step(0.5);
  for (let i = 0; i < 3; i++) { assert.equal(ctl.HandleCombat('daggerTripleTier3', { combo: true, hitIndex: i, speed: 1 }), true); step(0.5); }
  assert.deepEqual(states.map((s) => s.state).filter((s) => /^daggerTripleTier3/.test(s)), ['daggerTripleTier3Hit1', 'daggerTripleTier3Hit2', 'daggerTripleTier3Hit3']);
  step(1.5);
  assert.equal(ctl.HandleCombat('daggerSingleTier1', { combo: true, hitIndex: 0, heavy: true, speed: 1 }), true);
  assert.equal(ctl.getCurrent(), 'daggerSingleTier1');
});

test('the world picks the skill move for the weapon in hand, and a bow skill\'s arrow waits for its release at most 0.7 s', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /weaponSkillComboKind\(pendingSkillStrike\.skillId, getSkillMasteryLevel\(pendingSkillStrike\.skillId\),\s*getSkillById\(pendingSkillStrike\.skillId\)\?\.max_level, styleFamily\)/);
  assert.match(world, /const packSkillKind = packSkillWanted && playerAnim\?\.hasPackCombo\?\.\(packSkillWanted\) \? packSkillWanted : null;/);
  // duels and the world alike (the world's also takes the launcher and the slam: slice 4)
  assert.equal(world.split("(isSkillStrike ? (packSkillKind || 'bowCombo') : 'bowCombo')").length - 1, 1, 'duels');
  assert.equal(world.split("(isSkillStrike ? (packSkillKind || 'bowCombo') : (launchSlam || (forceBowSpirit ? 'bowCombo' : 'bowQuick')))").length - 1, 1, 'the world');
  assert.equal(world.split('(swordSkillKind||packSkillKind||basicMeleeKind)').length - 1, 1);
  assert.equal(world.split('(swordSkillKind||packSkillKind||launchSlam||basicMeleeKind)').length - 1, 1);
  assert.match(world, /const packBowSkill = isSkillStrike && activeWeaponPath === 'ranged' && !!packSkillKind && comboKind === packSkillKind;/);
  assert.match(world, /const contactSerial = swingAccepted && \(!isSkillStrike \|\| packBowSkill\)/);
  assert.match(world, /const PACK_SKILL_RELEASE_WAIT_MS=700;/);
  assert.match(world, /if \(pendingMeleeContacts\[i\]\.skill && waited > PACK_SKILL_RELEASE_WAIT_MS\) pendingMeleeContacts\.splice\(i, 1\)\[0\]\.land\(1\);/);
  const executor = read('src/components/game3d/skills/skillExecutor.jsx');
  assert.match(executor, /const isDoubleShot = skill\.skill_id === 'ranged_double_shot';\s*for \(let i = 0; i < skill\.hit_count; i \+= 1\) \{/, 'Double Shot rides the 3-hit schedule with its bow sound');
});

// ---------------------------------------------------------------------------------------------- slice 4: launch, juggle, slam

const foe = (extra = {}) => ({ id: 'e1', alive: true, dying: false, group: { position: { x: 0, y: 0, z: 0 } }, ...extra });
const run = (juggle, seconds, from, events = []) => {
  let t = from;
  for (let i = 0; i < Math.round(seconds * 60); i++) { t += 1 / 60; events.push(...juggle.update(1 / 60, t)); }
  return t;
};

test('a launch carries a body about as high as the hero\'s jump and lets it fall; a plain landing lies it down briefly', () => {
  const j = createAirJuggle();
  const e = foe();
  assert.equal(j.launch(e, 0), true);
  assert.equal(j.isAirborne(e), true);
  let peak = 0, t = 0;
  for (let i = 0; i < 120 && j.isAirborne(e); i++) { t += 1 / 60; j.update(1 / 60, t); peak = Math.max(peak, j.heightOf(e)); }
  assert.ok(close(peak, AIR_JUGGLE.launch.rise, 0.1), `peak ${peak.toFixed(2)} m`);
  assert.equal(j.stateOf(e), 'down');
  assert.ok(j.holds(e) && j.tiltOf(e, t) === AIR_JUGGLE.tilt.down);
  const events = [];
  run(j, AIR_JUGGLE.downSeconds * 0.5 + AIR_JUGGLE.riseSeconds + 0.05, t, events);
  assert.deepEqual(events.map((ev) => ev.type), ['recovered']);
  assert.equal(j.holds(e), false);
});

test('hits on a body that is up keep it up (the juggle); a slam drives it into the ground, where it lies and gets up', () => {
  const j = createAirJuggle();
  const e = foe();
  j.launch(e, 0);
  let t = run(j, 0.5, 0); // about the top
  // an air chain: a hit every 0.35 s for 2 s
  let lowest = Infinity;
  for (let k = 0; k < 6; k++) {
    assert.equal(j.hit(e, t), true, `hit ${k + 1}`);
    for (let i = 0; i < 21; i++) { t += 1 / 60; j.update(1 / 60, t); lowest = Math.min(lowest, j.heightOf(e)); }
  }
  assert.ok(j.isAirborne(e) && lowest > 1.5, `held up: never below ${lowest.toFixed(2)} m over six hits`);
  const events = [];
  assert.equal(j.slam(e, t), true);
  const before = t;
  t = run(j, 0.5, t, events);
  const slammed = events.find((ev) => ev.type === 'slammed');
  assert.ok(slammed && slammed.speed > AIR_JUGGLE.slam.speed * 0.9, 'slammed into the ground at the slam\'s speed');
  assert.equal(j.stateOf(e), 'down');
  t = run(j, AIR_JUGGLE.downSeconds + AIR_JUGGLE.riseSeconds, t, events);
  assert.equal(events.at(-1).type, 'recovered');
  assert.ok(t - before > AIR_JUGGLE.downSeconds, 'lay for its time');
  // a hit on a body on its feet does nothing; a slam on one knocks it down where it stands
  assert.equal(j.hit(e, t), false);
  assert.equal(j.slam(e, t), true);
  assert.equal(j.stateOf(e), 'down');
});

test('bosses, wide bodies and the dead are never launched; a body killed while up falls and is let go', () => {
  const j = createAirJuggle();
  assert.equal(j.launch(foe({ isBoss: true }), 0), false);
  assert.equal(j.launch(foe({ bodyRadius: 2 }), 0), false);
  assert.equal(j.launch(foe({ alive: false }), 0), false);
  assert.equal(j.launch(foe({ bodyRadius: 0.6, practiceDummy: true }), 0), true, 'the training dummy can be');
  const e = foe();
  j.launch(e, 0);
  run(j, 0.3, 0);
  e.alive = false; e.dying = true;
  const events = [];
  run(j, 1.5, 0.3, events);
  assert.equal(j.holds(e), false);
  assert.deepEqual(events.filter((ev) => ev.target === e).map((ev) => ev.type), ['landed']);
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: the bow's launcher plays on the ground; in a jump's air its slam dives the hero to the ground`, async () => {
    const { ctl, holder, step, cues } = await liveController(rigId, bodyName);
    step(0.5);
    assert.equal(ctl.HandleCombat('bowLaunch', { speed: 1, combo: false }), true);
    assert.equal(ctl.getCurrent(), 'bowLaunch');
    step(1.4);
    assert.ok(cues.some((c) => c.type === 'hit' && c.kind === 'bowLaunch'), 'the launcher\'s release cue (its arrow lifts the enemy)');
    assert.equal(ctl.requestJump(), true);
    step(0.55);
    const high = holder.position.y;
    assert.ok(high > 1.5, `up at ${high.toFixed(2)} m`);
    assert.equal(ctl.HandleCombat('bowSlam', { speed: 1, combo: false }), true);
    assert.equal(ctl.getCurrent(), 'bowSlam');
    step(0.25);
    assert.ok(holder.position.y < 1e-6, `dived to the ground from ${high.toFixed(2)} m within 0.25 s (now ${holder.position.y.toFixed(2)} m)`);
    assert.equal(ctl.getCurrent(), 'bowSlam', 'the slam plays on through the landing');
    step(0.6);
    assert.ok(cues.some((c) => c.type === 'hit' && c.kind === 'bowSlam'));
  });
}

test('daggers: the launcher on the ground, the slam in the air; on the ground a slam press is refused by the controller', async () => {
  const { ctl, step } = await liveController('fused-male-v1', 'Male');
  ctl.setEquipmentContext({ weaponType: 'dual_blades', equipped: true, summon: true });
  step(0.5);
  assert.equal(ctl.HandleCombat('daggerLaunch', { speed: 1, combo: false }), true);
  assert.equal(ctl.getCurrent(), 'daggerLaunch');
  step(1.5);
  assert.equal(ctl.launchBowHop({ rise: 3.24 }), true);
  step(0.3);
  assert.equal(ctl.HandleCombat('daggerSlam', { speed: 1, combo: false }), true);
  assert.equal(ctl.getCurrent(), 'daggerSlam');
});

test('the world: S + left click launches on the ground and slams in the air; hits move the struck body; held bodies do not act', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /import \{ createAirJuggle \} from '\.\/combat\/airJuggle\.mjs';/);
  assert.match(world, /&& !!keys\.current\['s'\] && \(juggleWeapon === 'bow'\) === !!isRangedClickAttack\s*\? juggleWeapon \+ \(playerAnim\?\.getAirState\?\.\(\)\.airborne \? 'Slam' : 'Launch'\) : null;/);
  assert.match(world, /const juggleWanted = basicBudget\.ok && !isSkillStrike && !activeDuel && !isMountedRef\.current && juggleWeapon/);
  assert.match(world, /const launchSlam = juggleWanted && playerAnim\?\.hasPackCombo\?\.\(juggleWanted\) \? juggleWanted : null;/);
  assert.match(world, /const phantomPress = basicBudget\.ok && !isSkillStrike && !activeDuel && !isRangedClickAttack && !launchSlam &&/);
  assert.match(world, /\(launchSlam \|\| \(forceBowSpirit \? 'bowCombo' : 'bowQuick'\)\)\)\s*: !isRangedClickAttack \? \(swordSkillKind\|\|packSkillKind\|\|launchSlam\|\|basicMeleeKind\)/);
  assert.match(world, /\|\| \(!!launchSlam && comboKind === launchSlam && activeWeaponPath === 'ranged'\);/, 'the bow\'s launcher and slam loose on their release');
  assert.match(world, /\(comboKind === basicMeleeKind \|\| comboKind === launchSlam \|\| bowShotWaits\)/, 'the daggers\' land on their contact');
  assert.match(world, /if\(appliedDamage>0&&!closestEnemy\.practiceDummy\)juggleStruck\(closestEnemy\);/);
  assert.match(world, /placeJuggled\(airJuggle\.update\(delta, performance\.now\(\) \/ 1000\)\);\s*\/\/ ─── Enemy AI/);
  assert.match(world, /if \(airJuggle\.holds\(enemy\)\) \{\s*enemyTelegraphs\.clear\(enemy\);\s*enemy\.attacking = false;/);
  for (const kind of ['bowLaunch', 'bowSlam']) assert.ok(BOW_RELEASE_CUE_KINDS.has(kind), kind);
  for (const kind of ['daggerLaunch', 'daggerSlam']) assert.ok(BASIC_MELEE_COMBOS.has(kind), kind);
  for (const state of ['bowLaunch', 'daggerLaunch', 'bowSlam', 'daggerSlam']) {
    assert.ok(PACK_ONLY_COMBO_STATES.includes(state) && PACK_ONLY_REMOTE_STAND_INS[state], state);
    assert.deepEqual([...WEAPON_COMBO_STATES[state]], [state]);
  }
  assert.ok(UNREAL_COMBO_SEGMENTS.bowSlam.slam && UNREAL_COMBO_SEGMENTS.daggerSlam.slam);
});

// ---------------------------------------------------------------------------------------------- slice 5: fast, fluid dodges

const DODGE_DIRS = { back: 'backward', 'back-left': 'backwardLeft', 'back-right': 'backwardRight', forward: 'forward',
  'forward-left': 'forwardLeft', 'forward-right': 'forwardRight', left: 'left', right: 'right' };
const dodgeGroupOf = (c) => (String(c.sourcePath || '').split('\\').join('/').match(/06_Dodge\/([^/]+)/) || [])[1];

test('every pack dodge (both packs, ground and air, every direction) has its measured timing, inside its clip', () => {
  let n = 0;
  for (const c of catalog.clips.filter((x) => x.category === 'dodge')) {
    const group = dodgeGroupOf(c);
    if (!group || /to_Run/.test(group)) continue;
    const data = { weaponDodge: true, dodgePack: c.pack, dodgeGroup: group, dodgeDirection: DODGE_DIRS[c.direction] };
    const t = packDodgeTiming(data);
    assert.ok(t, `${c.pack} ${group} ${c.direction}: measured`);
    assert.ok(t.start > 0 && t.start < t.end && t.end <= c.duration + 1e-3 && t.up > t.start && t.up <= c.duration + 1e-3, `${c.pack} ${group} ${c.direction}: times inside`);
    assert.ok(t.distance > 2 && t.distance < 4, `${c.pack} ${group} ${c.direction}: ${t.distance} m`);
    n++;
  }
  assert.ok(n >= 96, `${n} clips`); // 32 Archer, 65 Dagger (its in-place and root-motion sets)
  assert.equal(packDodgeTiming({ weaponDodge: true, dodgeTransition: true, dodgePack: 'Archer', dodgeGroup: '05_Dodge_to_Run', dodgeDirection: 'forward' }), null);
  assert.equal(packDodgeTiming({ dodgePack: 'Archer', dodgeGroup: '01_Dodge', dodgeDirection: 'forward' }), null, 'only the pack dodges');
});

test('a planned dodge starts at its first motion and returns control after 0.6 s on the ground, 0.45 s in the air', () => {
  for (const [key, timing] of Object.entries(PACK_DODGE_TIMING)) {
    const [pack, group, direction] = key.split('|');
    const air = /Air/.test(group);
    const plan = packDodgePlan({ weaponDodge: true, dodgePack: pack, dodgeGroup: group, dodgeDirection: direction }, { airborne: air });
    assert.ok(plan, key);
    assert.ok(close(plan.startAt, Math.max(0, timing.start - PACK_DODGE_FEEL.lead), 1e-9), `${key}: from its first motion`);
    assert.ok(plan.timeScale >= PACK_DODGE_FEEL.minScale && plan.timeScale <= PACK_DODGE_FEEL.maxScale, `${key}: x${plan.timeScale.toFixed(2)}`);
    const want = air ? PACK_DODGE_FEEL.seconds.air : PACK_DODGE_FEEL.seconds.ground;
    assert.ok(close(plan.duration, want, 0.01) || plan.timeScale === PACK_DODGE_FEEL.maxScale || plan.timeScale === PACK_DODGE_FEEL.minScale, `${key}: ${plan.duration.toFixed(2)} s`);
    assert.ok(plan.travel.start >= 0 && plan.travel.start < plan.travel.end && plan.travel.end <= 1, `${key}: travel inside`);
    assert.equal(plan.distance, timing.distance);
  }
  assert.equal(packDodgePlan({ weaponDodge: true, dodgePack: 'Archer', dodgeGroup: '01_Dodge', dodgeDirection: 'forward' },
    { config: { ...PACK_DODGE_FEEL, enabled: false } }), null);
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: the bow's forward roll travels its measured distance in its window and hands back to the stance at 0.6 s`, async () => {
    const entry = catalog.clips.find((c) => c.category === 'dodge' && c.pack === 'Archer' && dodgeGroupOf(c) === '01_Dodge' && c.direction === 'forward');
    let key = null, plan = null;
    const { ctl, holder, step, clock } = await liveController(rigId, bodyName, { extra: async (model) => {
      const source = await localPackClip(model, 'Archer', entry.name);
      const clip = source.clone();
      key = 'unrealDodge_test_forward'; clip.name = key;
      clip.userData = { weaponDodge: true, dodgePack: 'Archer', dodgeGroup: '01_Dodge', dodgeDirection: 'forward', dodgeAirborne: false,
        dodgeTravel: { distance: 3.6, start: 0.05, end: 0.82 }, dodgeDistance: 3.6, airborne: false };
      plan = packDodgePlan(clip.userData);
      return { [key]: clip };
    } });
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    step(0.5);
    const from = holder.position.clone();
    const t0 = clock.seconds;
    assert.equal(ctl.requestDodge(new THREE.Vector3(0, 0, 1), 'forward', { animationKey: key, duration: plan.duration, distance: plan.distance, plan }), true);
    assert.equal(ctl.getCurrent(), key);
    assert.ok(close(ctl.actions[key].time, plan.startAt, 0.02), `from its first motion (${ctl.actions[key].time.toFixed(3)} s)`);
    step(plan.travel.end * plan.duration + 0.04);
    const travelled = Math.hypot(holder.position.x - from.x, holder.position.z - from.z);
    assert.ok(close(travelled, plan.distance, 0.12), `${travelled.toFixed(2)} m of ${plan.distance} m by the end of its window`);
    step(plan.duration - (clock.seconds - t0) + 0.1);
    assert.notEqual(ctl.getCurrent(), key, `back in the stance by ${(clock.seconds - t0).toFixed(2)} s (now ${ctl.getCurrent()})`);
    const after = Math.hypot(holder.position.x - from.x, holder.position.z - from.z);
    assert.ok(after - travelled < 0.05, 'no slide after the roll');
    assert.equal(ctl.requestDodge(new THREE.Vector3(1, 0, 0), 'right', { animationKey: key, duration: plan.duration, distance: plan.distance, plan }), true, 'another dodge at once');
  });
}

test('the world plays each pack dodge by its plan (the old whole clip only without one)', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /const plan = packDodgePlan\(data, \{ airborne \}\);/);
  assert.match(world, /animationKey: selected\?\.key \|\| null, duration, distance, airborne, plan,/);
  const controller = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
  assert.match(controller, /const timing=plan\?\{timeScale:plan\.timeScale,duration:plan\.duration\}/);
  assert.match(controller, /const travel = plan\?\.travel \|\| clipData\.dodgeTravel;/);
});

// ---------------------------------------------------------------------------------------------- hybrid gaits (owner 2026-12-02)

// today's bow and dagger walk and run (the Mixamo packs' mocap clips), with their measured speeds (glTF extras)
async function mocapGaits(bodyName) {
  const dir = `public/models/animations/mocap${bodyName === 'Male' ? '' : '/female'}`;
  const out = {};
  for (const [file, state] of [['Bow_Walk', 'bowWalk'], ['Bow_Run', 'bowRun'], ['Dagger_Walk', 'daggerWalk'], ['Dagger_Run', 'daggerRun']]) {
    const path = new URL(`../${dir}/${file}.glb`, import.meta.url);
    const bytes = readFileSync(path);
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    const clip = gltf.animations[0];
    clip.name = state;
    clip.userData = { ...(gltf.parser.json.animations?.[0]?.extras || {}) };
    out[state] = clip;
  }
  return out;
}

async function gaitController(rigId, bodyName) {
  const mocap = await mocapGaits(bodyName);
  const harness = await liveController(rigId, bodyName, { extra: async () => mocap });
  const model = harness.holder.children[0];
  model.userData.fusedCharacter = true;
  const gaits = await loadPackRunCycles(model, { load: localPackClip, catalog });
  assert.equal(harness.ctl.setPackGaitClips(gaits), 16, 'the packs\' 16 walk and run loops bound');
  // the world each frame: the body moved at `speed` (m/s) and the stride fitted (player/fusedLocomotionSync.js)
  const move = (seconds, speed, { direction = 'forward', running = speed > 6 } = {}) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      harness.clock.seconds += 1 / 60;
      harness.ctl.updateAnimation(1 / 60);
      harness.mixer.update(1 / 60);
      harness.ctl.lateUpdate(1 / 60);
      harness.holder.position.z += speed / 60;
      harness.ctl.updateMotion(harness.holder, 1 / 60, 0, () => 0);
      harness.ctl.updateActionState({ moving: speed > 0, running, direction, aiming: false, strafe: true });
      syncFusedLocomotion(harness.ctl, model, speed);
      const state = harness.ctl.getCurrent();
      if (harness.states.at(-1)?.state !== state) harness.states.push({ state, at: harness.clock.seconds });
    }
  };
  // the feet's slide (m/s) of the gait on screen at `speed`: what its planted feet cannot cover
  const slide = (speed) => {
    const action = harness.ctl.actions[harness.ctl.getCurrent()];
    return Math.abs(speed - action.getEffectiveTimeScale() * action.getClip().userData.speed * model.getWorldScale(new THREE.Vector3()).y);
  };
  return { ...harness, model, move, slide };
}

for (const [rigId, bodyName] of BODIES) {
  for (const [family, prefix] of [['bow', 'bow'], ['dual_blades', 'dagger']]) {
    test(`${bodyName}, ${prefix}: slow = the pack's walk, 4 m/s = the pack's run as a jog, 9 m/s = today's run; the stride carries over, no snap or flicker`, async () => {
      const g = await gaitController(rigId, bodyName);
      g.ctl.setEquipmentContext({ weaponType: family, equipped: true, summon: true });
      g.move(0.4, 0);
      g.move(1.2, 1.2);
      assert.equal(g.ctl.getCurrent(), `${prefix}PackWalk`, `slow (${g.ctl.getMeasuredSpeed().toFixed(2)} m/s): ${g.states.map((s) => s.state).join(' > ')}`);
      assert.ok(g.slide(1.2) < 0.05, `no slide at 1.2 m/s (${g.slide(1.2).toFixed(2)})`);
      g.move(1.5, 4);
      assert.equal(g.ctl.getCurrent(), `${prefix}PackRun`, '4 m/s: the jog');
      assert.ok(g.slide(4) < 0.05, `no slide at 4 m/s (${g.slide(4).toFixed(2)})`);
      // steady: no flicker between bands
      const before = g.states.length;
      g.move(2, 4);
      assert.equal(g.states.length, before, 'held at a steady 4 m/s');
      // up to full speed: today's run, the stride carried from the jog
      const jog = g.ctl.actions[`${prefix}PackRun`];
      let phaseBefore = null, phaseAfter = null;
      for (let i = 0; i < 90 && g.ctl.getCurrent() !== `${prefix}Run`; i++) {
        phaseBefore = jog.time / jog.getClip().duration;
        g.move(1 / 60, 9);
        if (g.ctl.getCurrent() === `${prefix}Run`) { const run = g.ctl.actions[`${prefix}Run`]; phaseAfter = run.time / run.getClip().duration; }
      }
      assert.equal(g.ctl.getCurrent(), `${prefix}Run`, '9 m/s: today\'s run');
      const jump = Math.abs(((phaseAfter - phaseBefore + 1.5) % 1) - 0.5);
      assert.ok(jump < 0.08, `the stride carried over (phase ${phaseBefore.toFixed(2)} -> ${phaseAfter.toFixed(2)})`);
      g.move(1, 9);
      // today's run at full speed keeps its glide (its stride is short of 9 m/s even at its fastest cadence)
      const glide = g.slide(9);
      assert.ok(glide > 0, `full speed glides ${glide.toFixed(2)} m/s, as today`);
      // and back down: the jog again
      g.move(1.5, 4);
      assert.equal(g.ctl.getCurrent(), `${prefix}PackRun`, 'back to the jog');
    });
  }
}

test('a swing or a dodge is not cut by a band change; the band takes over when it ends', async () => {
  const g = await gaitController('fused-female-v1', 'Female');
  g.ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
  g.move(1.5, 4);
  assert.equal(g.ctl.getCurrent(), 'bowPackRun');
  assert.equal(g.ctl.HandleCombat('bowQuick', { speed: 1, combo: false }), true);
  const shot = g.ctl.getCurrent();
  g.move(0.3, 9);
  assert.equal(g.ctl.getCurrent(), shot, 'the shot plays on while the speed changes');
  g.move(2, 9);
  assert.equal(g.ctl.getCurrent(), 'bowRun', 'then the full-speed run');
});

test('the measured speed holds at a low frame rate (a long frame is not a teleport) and ignores a real teleport', async () => {
  const g = await gaitController('fused-male-v1', 'Male');
  for (let i = 0; i < 4; i++) { g.holder.position.z += 2; g.ctl.updateMotion(g.holder, 0.5, 0, () => 0); }
  assert.ok(close(g.ctl.getMeasuredSpeed(), 4, 0.1), `4 m/s over 0.5 s frames (${g.ctl.getMeasuredSpeed().toFixed(2)})`);
  g.holder.position.z += 30; g.ctl.updateMotion(g.holder, 1 / 60, 0, () => 0);
  assert.ok(close(g.ctl.getMeasuredSpeed(), 4, 0.1), 'a 30 m blink in one frame is not a speed');
});

// Owner 2026-12-03: the actual controller, both fused rigs. Dagger clip fixtures
// are still Archer stand-ins, as in the original #632 tests (remote pack).
for (const [rigId, bodyName] of BODIES) {
  test(bodyName+': ground bow contact -> buffered jump -> air attack keeps the chain and original serial',async()=>{
    const {ctl,step,cues,holder}=await liveController(rigId,bodyName,{combatJump:true});
    step(.5);
    assert.equal(ctl.HandleCombat('bowQuick',{speed:1}),true);
    const groundSerial=ctl.getLastSwingSerial();
    assert.equal(ctl.requestJump(),true);
    assert.equal(ctl.hasBufferedCombatJump(),true);
    assert.equal(ctl.HandleCombat('bowQuick',{speed:1}),true);
    const airSerial=ctl.getLastSwingSerial();
    step(.6); // authored bowGround1 cancel: .567 clip seconds / 1.2 speed + physical lift
    assert.equal(ctl.getCurrent(),'bowAir2');
    assert.equal(ctl.getComboChain().step,2);
    assert.ok(holder.position.y>.12);
    step(.65);
    assert.equal(cues.filter(c=>c.type==='hit'&&c.serial===groundSerial).length,1);
    assert.equal(cues.filter(c=>c.type==='hit'&&c.serial===airSerial).length,1);
    assert.ok(cues.find(c=>c.type==='hit'&&c.serial===groundSerial).at < cues.find(c=>c.type==='hit'&&c.serial===airSerial).at);
  });
  test(bodyName+': dagger launcher automatically takes off, then dagger air chain and slam remain available',async()=>{
    const {ctl,step,cues,holder}=await liveController(rigId,bodyName,{combatJump:true});
    ctl.setEquipmentContext({weaponType:'dual_blades',equipped:true,summon:true});
    step(.5);
    assert.equal(ctl.HandleCombat('daggerLaunch',{speed:1}),true);
    const serial=ctl.getLastSwingSerial();
    step(.5);
    assert.ok(ctl.getAirState().airborne);
    assert.ok(holder.position.y>0);
    assert.equal(cues.filter(c=>c.type==='hit'&&c.serial===serial).length,1);
    assert.equal(ctl.HandleCombat('daggerLight',{speed:1}),true);
    step(.15);
    assert.equal(ctl.getCurrent(),'daggerAir1');
    step(.3);
    assert.equal(ctl.HandleCombat('daggerSlam',{speed:1}),true);
    step(.8);
    assert.ok(holder.position.y<.1);
  });
}
