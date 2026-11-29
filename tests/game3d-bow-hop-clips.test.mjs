// The bow hop combo's clips, wired (hub 2026-11-29). The Animation Studio made five clips for both bodies
// (claude/high-jump-hover-20261129): the hops back, up-right and up-left, the shot in the air, and the spin shot. This
// session adds them as combo states; the bow runtime picks one per hop (combat/bowHopCombo.mjs bowHopClip) and the
// player controller plays a hop, then its shot in the air as the same swing, or the spin shot as one clip.
// docs/game3d/BOW_SPIRIT_20261128.md "The studio's clips".
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WEAPON_COMBO_STATES, WEAPON_COMBO_STATE_NAMES, PACK_ONLY_COMBO_STATES, PACK_ONLY_REMOTE_STAND_INS, BOW_HOP_STATES }
  from '../src/components/game3d/weapons/weaponComboClips.js';
import { AUTHORABLE_WEAPON_STATES, weaponClipPackEntries, loadWeaponClipPack } from '../src/components/game3d/weapons/weaponClipPack.mjs';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import { bakeRemoteComboClips, remoteComboKind } from '../src/components/game3d/weapons/remoteWeaponCombos.js';
import { BOW_RELEASE_CUE_KINDS, bowReleaseContactIndex } from '../src/components/game3d/combat/ArcheryChargeRules.mjs';
import { inkEffectForCue } from '../src/components/game3d/vfx/sumiInk/sumiInkTiming.mjs';
import { bowHopClip, BOW_HOP_CLIPS, BOW_SPIN_SHOT_DEG } from '../src/components/game3d/combat/bowHopCombo.mjs';
import { BOW_CINEMATIC, resolveBowCinematicConfig } from '../src/components/game3d/combat/BowCinematicRules.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { createHover } from '../src/components/game3d/player/jumpHover.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];
const HOP_STATES = ['bowHopBack', 'bowHopUpRight', 'bowHopUpLeft'];
const ALL = [...HOP_STATES, 'bowAirRelease', 'bowSpinShot'];
const packManifest = JSON.parse(read('public/models/animations/weapons/manifest.json'));

// ---------------------------------------------------------------------------------------------- the tables

test('the five clips are combo states of their own, made only in the pack, and the loader takes them on both bodies', () => {
  for (const state of ALL) {
    assert.deepEqual([...WEAPON_COMBO_STATES[state]], [state], `${state}: a kind of its own`);
    assert.ok(WEAPON_COMBO_STATE_NAMES.includes(state));
    assert.ok(PACK_ONLY_COMBO_STATES.includes(state), `${state}: the binder hands the pack's clip over as it is`);
    assert.ok(AUTHORABLE_WEAPON_STATES.includes(state), `${state}: loaded from the pack`);
  }
  assert.deepEqual([...BOW_HOP_STATES], HOP_STATES, 'the hops: nothing is loosed in one');
  for (const [rigId] of BODIES) {
    const listed = weaponClipPackEntries(packManifest, rigId).map((e) => e.state);
    for (const state of ALL) assert.ok(listed.includes(state), `${rigId}: ${state}`);
  }
  // the clip names the controller takes from the runtime are the tables' own
  assert.deepEqual(Object.values(BOW_HOP_CLIPS).sort(), [...ALL].sort());
});

test('the shot in the air and the spin shot loose an arrow on their release frame, with the bow ink\'s flick; a hop looses nothing', () => {
  for (const kind of ['bowAirRelease', 'bowSpinShot']) {
    assert.ok(BOW_RELEASE_CUE_KINDS.has(kind), kind);
    assert.deepEqual(inkEffectForCue({ type: 'hit', kind }), { effect: 'flick', weapon: 'bow' }, kind);
    assert.equal(bowReleaseContactIndex([{ serial: 4, bow: true }], { type: 'hit', kind, serial: 4 }), 0, kind);
  }
  for (const kind of HOP_STATES) {
    assert.equal(BOW_RELEASE_CUE_KINDS.has(kind), false, kind);
    assert.equal(inkEffectForCue({ type: 'hit', kind }), null, kind);
  }
  const runtime = read('src/components/game3d/player/bowManifestationRuntime.mjs');
  assert.match(runtime, /const BOW_RELEASE_CUES = new Set\(\['bowQuick', 'bowRelease', BOW_HOP_CLIPS\.shot, BOW_HOP_CLIPS\.spin\]\);/);
});

test('which clip a hop plays: its side in the air, the spin shot for a full turn left, else the plain shot', () => {
  const has = (state) => ALL.includes(state);
  const pick = (o) => bowHopClip({ aloft: true, hasClip: has, ...o });
  assert.equal(pick({ bearingDeg: 180 }), 'bowHopBack');
  assert.equal(pick({ bearingDeg: -180 }), 'bowHopBack');
  assert.equal(pick({ bearingDeg: 140 }), 'bowHopBack');
  assert.equal(pick({ bearingDeg: -90 }), 'bowHopUpRight', '- bearings turn right');
  assert.equal(pick({ bearingDeg: 270 }), 'bowHopUpRight', 'any turn');
  assert.equal(pick({ bearingDeg: 90 }), 'bowHopUpLeft');
  assert.equal(pick({ bearingDeg: 0 }), null, 'no clip for a hop straight ahead');
  assert.equal(pick({ bearingDeg: 30 }), null);
  assert.equal(BOW_SPIN_SHOT_DEG, 360);
  assert.equal(pick({ bearingDeg: 90, spinDeg: 360 }), 'bowSpinShot', 'the clip turns once round to the left');
  assert.equal(pick({ bearingDeg: -90, spinDeg: -360 }), 'bowHopUpRight', 'a turn to the right is not the clip\'s');
  assert.equal(pick({ bearingDeg: 90, spinDeg: 720 }), 'bowHopUpLeft', 'nor two turns');
  assert.equal(pick({ bearingDeg: 180, aloft: false }), null, 'on the ground the airborne clips do not fit');
  assert.equal(pick({ bearingDeg: 180, hasClip: (s) => s === 'bowHopBack' }), null, 'a hop needs its shot in the air');
  assert.equal(pick({ bearingDeg: 90, spinDeg: 360, hasClip: (s) => s !== 'bowSpinShot' }), 'bowHopUpLeft', 'no spin shot: a hop');
  assert.equal(pick({ bearingDeg: 180, config: resolveBowCinematicConfig({ hop: { clips: false } }) }), null, 'switched off');
  assert.equal(bowHopClip({ bearingDeg: 180, aloft: true }), null, 'no way to ask the body: none');
  assert.equal(BOW_CINEMATIC.hop.clips, true);
  assert.equal(BOW_CINEMATIC.hop.releaseAfterMs, 200);
});

test('the world hands the runtime the body\'s clips and the controller the hop\'s clip', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /hasClip: \(state\) => !!playerAnim\?\.getWeaponComboTiming\?\.\(state\),/);
  assert.match(world, /\.\.\.\(bowSpiritShot\?\.clip \? \{ bowHop: bowSpiritShot\.clip, releaseAt: bowSpiritShot\.releaseAt \} : \{\}\),/);
  // planned before the controller is asked, as the lift (the hop's clip follows the plan)
  assert.ok(world.indexOf('const bowSpiritShot = activeWeaponPath') < world.indexOf('swingAccepted = playerAnim.HandleCombat('));
});

// ---------------------------------------------------------------------------------------------- the bodies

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
const packClips = (model) => loadWeaponClipPack(model, {
  readManifest: async () => packManifest,
  loadClip: async (url) => (await parse(`public${url}`)).animations[0],
});

test('other players: the shot in the air plays the loose from full draw, the spin shot the power shot; a hop has no stand-in', async () => {
  const model = await loadBody('Male', 'fused-male-v1');
  const clips = bakeRemoteComboClips(model);
  assert.equal(PACK_ONLY_REMOTE_STAND_INS.bowAirRelease, 'bowRelease');
  assert.equal(PACK_ONLY_REMOTE_STAND_INS.bowSpinShot, 'bowCombo3');
  assert.ok(clips.bowRelease && clips.bowAirRelease === clips.bowRelease);
  assert.ok(clips.bowCombo3 && clips.bowSpinShot === clips.bowCombo3);
  const power = clips.bowCombo3.userData.hit;
  assert.ok(Math.abs(power - packManifest.bodies['fused-male-v1'].clips.bowSpinShot.hit) < 0.1, `its arrow about when the turn's leaves (${power} s)`);
  for (const state of HOP_STATES) {
    assert.equal(clips[state], undefined, `${state}: the body's own synced flight shows it`);
    assert.equal(PACK_ONLY_REMOTE_STAND_INS[state], undefined);
  }
  for (const state of ALL) assert.ok(remoteComboKind(state)?.startsWith('bow'), `${state}: the stand-in bow`);
});

// ---------------------------------------------------------------------------------------------- the real controller

const built = buildSync({
  entryPoints: ['src/components/game3d/player/LunaDashboardPlayerController.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
}).outputFiles;
async function liveController(rigId, bodyName, { pack = true } = {}) {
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
  if (pack) assert.equal(binder.setAuthoredClips(await packClips(model)), true, 'the pack is in the controller');
  ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
  const hover = createHover();
  ctl.setHover(hover);
  const input = { held: false, aiming: false }; // the right button (the hover) and the aim (the bow's draw)
  const cues = [];
  const states = [];
  const drawing = [];
  // as GameWorld3D a frame: the animation, the mixer, the late layers, the swing's cues, then the hover and the body's height
  const step = (seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      ctl.updateAnimation(1 / 60);
      mixer.update(1 / 60);
      ctl.lateUpdate(1 / 60);
      model.updateMatrixWorld(true);
      for (const cue of ctl.pollComboEvents()) cues.push({ ...cue, at: clock.seconds });
      const state = ctl.getCurrent();
      if (states.at(-1)?.state !== state) states.push({ state, at: clock.seconds });
      drawing.push({ state, at: clock.seconds, drawn: ctl.getBowDrawing() });
      const air = ctl.getAirState();
      hover.update({ dt: 1 / 60, held: input.held, airborne: air.jumping, vy: air.vy ?? 0 });
      ctl.updateMotion(holder, 1 / 60, 0);
      ctl.updateActionState({ moving: false, running: false, direction: 'forward', aiming: input.aiming, strafe: true });
    }
  };
  return { ctl, holder, step, cues, states, drawing, clock, hover, input, exports: runtime.exports };
}

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: a hop plays its clip, then its shot in the air as the same swing; a press during it waits behind the shot; the spin shot looses at the end of its turn`, async () => {
    const { ctl, holder, step, cues, states, drawing, clock } = await liveController(rigId, bodyName);
    step(0.5);
    // as GameWorld3D: the runtime lifts the hero (planShot), then the press names the hop's clip
    assert.equal(ctl.launchBowHop({ rise: 3.24 }), true);
    const pressed1 = clock.seconds;
    assert.equal(ctl.HandleCombat('bowCombo', { speed: 1, bowHop: 'bowHopBack', releaseAt: 0.2 }), true);
    const first = ctl.getLastSwingSerial();
    assert.equal(ctl.getCurrent(), 'bowHopBack');
    // a second press 0.1 s in: sooner than the game's rapid-fire interval allows (the queue's worst case)
    step(0.1);
    assert.equal(ctl.launchBowHop({ rise: 3.24 }), true, 'more of the same airborne period');
    assert.equal(ctl.HandleCombat('bowCombo', { speed: 1, bowHop: 'bowHopUpRight', releaseAt: 0.2 }), true, 'buffered');
    const second = ctl.getLastSwingSerial();
    assert.ok(second > first);
    step(0.55);
    // the last hop: the spin shot, pressed while the second shot in the air plays
    assert.equal(ctl.launchBowHop({ rise: 3.24 }), true);
    assert.equal(ctl.HandleCombat('bowCombo', { speed: 1, bowHop: 'bowSpinShot' }), true);
    const third = ctl.getLastSwingSerial();
    step(1.0);
    const order = states.map((s) => s.state).filter((s) => ALL.includes(s));
    assert.deepEqual(order, ['bowHopBack', 'bowAirRelease', 'bowHopUpRight', 'bowAirRelease', 'bowSpinShot'], `the clips in order: ${states.map((s) => `${s.state}@${(s.at - pressed1).toFixed(2)}`).join(' > ')}`);
    const hits = cues.filter((c) => c.type === 'hit');
    assert.deepEqual(hits.map((c) => [c.kind, c.serial]), [['bowAirRelease', first], ['bowAirRelease', second], ['bowSpinShot', third]],
      'one release per press, each with its press\'s number; no hop sends one');
    // the first shot in the air begins 0.2 s into its hop (the quick shot's release frame, as before the clips)
    const t1 = hits[0].at - pressed1;
    assert.ok(t1 > 0.19 && t1 < 0.24, `the first arrow ${t1.toFixed(3)} s after the press`);
    // the buffered hop starts at that shot's cancel point (0.16 s), its own shot 0.2 s later
    const gap = hits[1].at - hits[0].at;
    assert.ok(gap > 0.34 && gap < 0.42, `the second arrow ${gap.toFixed(3)} s after the first`);
    // the spin shot's arrow at the end of its turn (hit 0.5 s)
    const spinStart = states.find((s) => s.state === 'bowSpinShot').at;
    const t3 = hits[2].at - spinStart;
    assert.ok(t3 > 0.48 && t3 < 0.53, `the spin shot's arrow ${t3.toFixed(3)} s into its turn`);
    // the world's arrows: each release looses its own press's arrow
    const pending = [{ serial: first, bow: true }, { serial: second, bow: true }, { serial: third, bow: true }];
    for (const [i, cue] of hits.entries()) {
      const index = bowReleaseContactIndex(pending, cue);
      assert.equal(pending.splice(index, 1)[0].serial, [first, second, third][i]);
    }
    // the arrow is on the string while the spin shot draws, and gone once loosed; never during a hop
    const spinDrawn = drawing.filter((d) => d.state === 'bowSpinShot');
    assert.ok(spinDrawn.some((d) => d.drawn) && spinDrawn.at(-1).drawn === false, 'drawn in the turn, loosed at its end');
    assert.ok(drawing.filter((d) => HOP_STATES.includes(d.state)).every((d) => d.drawn === false), 'the bow ready in a hop');
    assert.ok(holder.position.y > 3, `the hops climb (${holder.position.y.toFixed(2)} m)`);
  });
}

test('without the clips (a body without the pack): the hop\'s press plays the quick shot, as before', async () => {
  const { ctl, step, cues, states } = await liveController('fused-male-v1', 'Male', { pack: false });
  step(0.5);
  ctl.launchBowHop({ rise: 3.24 });
  assert.equal(ctl.HandleCombat('bowCombo', { speed: 1, bowHop: 'bowHopBack', releaseAt: 0.2 }), true);
  assert.equal(ctl.getCurrent(), 'bowQuick');
  step(0.6);
  assert.equal(states.some((s) => ALL.includes(s.state)), false);
  assert.deepEqual(cues.filter((c) => c.type === 'hit').map((c) => c.kind), ['bowQuick']);
});

// ---------------------------------------------------------------------------------------------- every shot in the air
// Owner 2026-11-29, asked whether plain shots in the air outside the combo should use the aerial release: "Yes, all air
// shots". A plain jump keeps the controller busy (no shot then, as before); the hover, a ledge fall and the air after a
// hop take shots, and so do a skill's arrows there.

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: in the hover a tap's quick shot carries on into the aerial release at its own release frame, and a skill's three arrows each loose with it`, async () => {
    const { ctl, step, cues, states, clock, hover, input, exports } = await liveController(rigId, bodyName);
    assert.equal(exports.BOW_AERIAL_RELEASE_IN_AIR, true, 'one switch');
    const hits = () => cues.filter((c) => c.type === 'hit');
    step(0.5);
    // on the ground: the quick shot, as always
    assert.equal(ctl.HandleCombat('bowCombo', { speed: 1 }), true);
    step(0.6);
    assert.deepEqual(hits().map((c) => c.kind), ['bowQuick'], 'on the ground nothing changes');
    // held through the jump: the hover takes over at the top
    input.held = true;
    assert.equal(ctl.requestJump(), true);
    step(0.75);
    assert.equal(hover.isHovering(), true, 'hovering');
    const tapAt = clock.seconds;
    assert.equal(ctl.HandleCombat('bowCombo', { speed: 1 }), true);
    assert.equal(ctl.getCurrent(), 'bowQuick', 'the quick shot draws first');
    step(0.6);
    const tap = hits().at(-1);
    assert.equal(tap.kind, 'bowAirRelease');
    assert.ok(tap.at - tapAt > 0.19 && tap.at - tapAt < 0.24, `its arrow ${(tap.at - tapAt).toFixed(3)} s after the press, as the quick shot's`);
    assert.equal(hits().filter((c) => c.kind === 'bowQuick').length, 1, 'no second cue from the quick shot');
    const tapStates = states.filter((s) => s.at >= tapAt).map((s) => s.state);
    assert.deepEqual(tapStates.slice(0, 2), ['bowQuick', 'bowAirRelease']);
    // a skill's three arrows in the hover: each its own shot, each loosed with the aerial release
    const before = hits().length;
    const skillAt = clock.seconds;
    for (let i = 0; i < 3; i++) { assert.equal(ctl.HandleCombat('bowCombo', { speed: 1, combo: true, hitIndex: 0 }), true, `arrow ${i + 1}`); step(0.05); }
    step(1.2);
    assert.equal(hover.isHovering(), true, 'still hovering');
    const skill = hits().slice(before);
    assert.deepEqual(skill.map((c) => c.kind), ['bowAirRelease', 'bowAirRelease', 'bowAirRelease'], `the skill's arrows: ${skill.map((c) => `${c.kind}@${(c.at - skillAt).toFixed(2)}`).join(', ')}`);
    for (let i = 1; i < skill.length; i++) assert.ok(skill[i].serial >= skill[i - 1].serial, 'in press order');
  });

  test(`${bodyName}: in the hover a held draw's release is the aerial release at once`, async () => {
    const { ctl, step, cues, clock, hover, input } = await liveController(rigId, bodyName);
    step(0.5);
    input.held = true;
    assert.equal(ctl.requestJump(), true);
    step(0.75);
    assert.equal(hover.isHovering(), true);
    input.aiming = true;
    step(1.5);
    assert.equal(ctl.getCurrent(), 'bowHold', 'fully drawn in the hover');
    input.aiming = false;
    const at = clock.seconds;
    assert.equal(ctl.HandleCombat('bowCombo', { speed: 1 }), true);
    assert.equal(ctl.getCurrent(), 'bowAirRelease', 'loosed from the held draw');
    step(0.3);
    const hit = cues.filter((c) => c.type === 'hit').at(-1);
    assert.equal(hit.kind, 'bowAirRelease');
    assert.ok(hit.at - at < 0.04, `the arrow on its first frame (${(hit.at - at).toFixed(3)} s)`);
  });
}

test('a quick shot whose hero lands before its release frame looses as on the ground', async () => {
  const { ctl, step, cues, states, holder } = await liveController('fused-male-v1', 'Male');
  step(0.5);
  // a tiny lift (5 cm: about 0.15 s in the air), then a plain tap: in the air at the press, landed by the release
  assert.equal(ctl.launchBowHop({ rise: 0.05 }), true);
  assert.equal(ctl.HandleCombat('bowCombo', { speed: 1 }), true);
  assert.equal(ctl.getCurrent(), 'bowQuick');
  step(0.6);
  assert.ok(holder.position.y < 1e-6, 'landed');
  assert.deepEqual(cues.filter((c) => c.type === 'hit').map((c) => c.kind), ['bowQuick'], 'its own release, on the ground');
  assert.equal(states.some((s) => s.state === 'bowAirRelease'), false);
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: a plain jump's shot takes over from the airborne pose and looses with the aerial release; not in the take-off`, async () => {
    const { ctl, step, cues, states, clock, holder } = await liveController(rigId, bodyName);
    step(0.5);
    assert.equal(ctl.requestJump(), true);
    step(0.05);
    assert.equal(ctl.getCurrent(), 'jumpStart');
    assert.equal(ctl.HandleCombat('bowCombo', { speed: 1 }), false, 'the take-off still refuses it (its end plays the airborne loop)');
    step(0.45);
    assert.equal(ctl.getCurrent(), 'jumpLoop', 'airborne');
    const at = clock.seconds;
    assert.equal(ctl.HandleCombat('bowCombo', { speed: 1 }), true, 'taken in the air');
    assert.equal(ctl.getCurrent(), 'bowQuick');
    step(0.6);
    const hits = cues.filter((c) => c.type === 'hit');
    assert.deepEqual(hits.map((c) => c.kind), ['bowAirRelease']);
    assert.ok(hits[0].at - at > 0.19 && hits[0].at - at < 0.24, `the arrow ${(hits[0].at - at).toFixed(3)} s after the press`);
    step(1.2);
    assert.ok(holder.position.y < 1e-6, 'and the jump lands');
    const after = states.filter((s) => s.at >= at).map((s) => s.state);
    assert.deepEqual(after.slice(0, 2), ['bowQuick', 'bowAirRelease'], after.join(' > '));
  });
}
