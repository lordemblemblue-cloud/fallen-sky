// The higher jump and the hover in the air (owner 2026-11-29): "The jump should be roughly about 4 times what it
// currently is right now." "When the player holds ... the right click on the mouse, they [are] left stuck in the air and
// they slowly descend ... so it goes 80% slower ... for about ... 3 to 4 seconds." With any weapon or none, once each time
// in the air. These checks hold the values (player/jumpHover.mjs), the hover's rules, a fall from a ledge
// (player/playerGlide.mjs), the world's wiring (GameWorld3D), the new Hover_Loop clip, and drive the real player
// controller on both fused bodies through the jump, a ceiling and the hover under a weapon's own upper body.
/* global URL, console */ // node globals (eslint.config.js gives them to .js/.jsx only)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { JUMP, HOVER, HOP, createHover, jumpTakeoffSpeed, jumpLaunchSpeed, jumpAirSeconds, jumpAverageFallSpeed, jumpMoveBlocked }
  from '../src/components/game3d/player/jumpHover.mjs';
import { createPlayerGlide } from '../src/components/game3d/player/playerGlide.mjs';
import { mobilityClipPackEntries, clipBindsToActor } from '../src/components/game3d/player/mobilityClipPack.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import { weaponClipUserData } from '../src/components/game3d/weapons/weaponClipPack.mjs';

globalThis.self ??= globalThis;
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const world = read('src/components/game3d/GameWorld3D.jsx');
const glideSource = read('src/components/game3d/player/playerGlide.mjs');
const library = read('src/components/game3d/player/playerAnimationLibrary.jsx');
const manifest = JSON.parse(read('public/models/animations/mocap/manifest.json'));
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];
const close = (a, b, tol) => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------------------------------------- the numbers

test('the jump goes about 4 times as high at the same gravity: 3.24 m, off at 10.8 m/s, 1.2 s in the air', () => {
  assert.ok(close(JUMP.apexMeters, 4 * JUMP.previousApexMeters, 0.01), `${JUMP.apexMeters} m against 4 x ${JUMP.previousApexMeters}`);
  assert.ok(close(JUMP.previousApexMeters, 5.4 ** 2 / (2 * 18), 0.005), 'the jump before: 5.4 m/s against 18 m/s²');
  assert.equal(JUMP.gravity, 18);
  assert.ok(close(jumpTakeoffSpeed(), 10.8, 1e-9));
  assert.ok(close(jumpAirSeconds(), 1.2, 1e-9));
  assert.ok(close(jumpAverageFallSpeed(), 5.4, 1e-9), 'the full jump falls its 3.24 m in 0.6 s');
});

test('the hover sinks at 20% of the full jump\'s average fall speed, for at most 3.5 s, once each time in the air', () => {
  assert.equal(HOVER.fallSpeedScale, 0.2);
  assert.ok(close(HOVER.descentSpeed, 1.08, 1e-9), `${HOVER.descentSpeed} m/s`);
  assert.equal(HOVER.maxSeconds, 3.5);
  assert.equal(HOVER.perAirborne, 1);
  // from the top of a jump the hover lasts about 3 s: inside the owner's 3 to 4 s
  assert.ok(close(JUMP.apexMeters / HOVER.descentSpeed, 3.0, 1e-9));
  const hover = createHover();
  let vy = -6;
  hover.update({ dt: 1 / 60, held: true, airborne: true, vy });
  assert.equal(hover.isHovering(), true, 'falling, held: hovering at once');
  for (let i = 0; i < 60; i++) vy = hover.ease(vy, 1 / 60);
  assert.ok(close(vy, -HOVER.descentSpeed, 0.02), `eased to the descent (${vy.toFixed(3)} m/s)`);
  for (let t = 0; t < HOVER.maxSeconds + 0.1; t += 1 / 60) hover.update({ dt: 1 / 60, held: true, airborne: true, vy });
  assert.equal(hover.isHovering(), false, 'spent after 3.5 s: normal falling resumes');
  hover.update({ dt: 1 / 60, held: true, airborne: true, vy: -8 });
  assert.equal(hover.isHovering(), false, 'once each time in the air');
  hover.update({ dt: 1 / 60, held: false, airborne: false, vy: 0 });
  assert.equal(hover.state().hoverAvailable, true, 'ready again on landing');
});

test('held while the jump still rises, the hover waits for the top; let go, it does not come back until landing', () => {
  const hover = createHover();
  assert.equal(hover.update({ dt: 0.1, held: true, airborne: true, vy: 6 }).hovering, false, 'rising fast: the jump goes on');
  assert.equal(hover.update({ dt: 0.1, held: true, airborne: true, vy: 0.4 }).hovering, true, 'at the top: the hover');
  assert.equal(hover.update({ dt: 0.1, held: false, airborne: true, vy: -1 }).hovering, false, 'let go: falling');
  assert.equal(hover.update({ dt: 0.1, held: true, airborne: true, vy: -3 }).hovering, false, 'pressed again in the same air: no');
  assert.equal(hover.update({ dt: 0.1, held: true, airborne: true, vy: -3, blocked: true }).hovering, false);
  const blocked = createHover();
  assert.equal(blocked.update({ dt: 0.1, held: true, airborne: true, vy: -2, blocked: true }).hovering, false, 'a glider, the Halo Wings, water: no hover');
  assert.equal(createHover().update({ dt: 0.1, held: true, airborne: false, vy: 0 }).hovering, false, 'on the ground: no hover');
});

test('in the jump\'s air the feet land on ground within reach; a move into anything higher is taken back', () => {
  // the jump before reached 0.81 m + a 1.1 m step: the higher jump keeps that reach
  assert.ok(close(JUMP.ledgeReach, JUMP.previousApexMeters + JUMP.stepUp, 0.02));
  const at = (ahead, feet) => jumpMoveBlocked({ aheadGroundY: ahead, takeoffY: 0, feetY: feet });
  assert.equal(at(0, 3), false, 'flat ground under the top of the jump');
  assert.equal(at(1.5, 3), false, 'a 1.5 m box under the feet: landed on');
  assert.equal(at(2.5, 3), true, 'a 2.5 m wall: out of reach, even with the feet above it');
  assert.equal(at(1.5, 0.2), true, 'a 1.5 m box face with the feet near the ground: a wall');
  assert.equal(at(1.2, 0.2), false, 'a step within reach of the feet');
  assert.equal(jumpMoveBlocked({ aheadGroundY: null, takeoffY: 0, feetY: 1 }), false, 'no ground found: the world\'s other checks decide');
});

// ---------------------------------------------------------------------------------------------- a fall from a ledge

test('a fall from a ledge sinks at the hover\'s rate while it holds, then gravity resumes; landing does no damage', () => {
  assert.match(glideSource, /landing does no damage \(the game has no fall damage\)/);
  const glide = createPlayerGlide();
  const hover = createHover();
  // walking along a 30 m cliff top, then off it
  let x = 0, ground = 30, heroY = 30;
  const step = (dt, held) => {
    hover.update({ dt, held, airborne: glide.mode() === 'fall', vy: glide.verticalSpeed() });
    const r = glide.update({ dt, x, z: 0, groundY: ground, heroY, hover });
    if (r.y !== null) heroY = r.y;
    return r;
  };
  for (let i = 0; i < 10; i++) { x += 0.1; step(1 / 60, false); }
  ground = 0; x += 0.1; heroY = 0; // the ground code glued the feet to the valley floor: the ledge
  step(1 / 60, false);
  assert.equal(glide.mode(), 'fall');
  for (let i = 0; i < 30; i++) step(1 / 60, true);
  assert.equal(hover.isHovering(), true);
  assert.ok(close(glide.verticalSpeed(), -HOVER.descentSpeed, 0.05), `sinking at ${glide.verticalSpeed().toFixed(2)} m/s`);
  const before = heroY;
  for (let i = 0; i < 60; i++) step(1 / 60, true);
  assert.ok(close(before - heroY, HOVER.descentSpeed, 0.05), `1 s of hover: ${(before - heroY).toFixed(2)} m down`);
  for (let t = 0; t < HOVER.maxSeconds && hover.isHovering(); t += 1 / 60) step(1 / 60, true);
  assert.equal(hover.isHovering(), false, 'spent: the hover ends');
  // held from the first frame of the fall: it engaged at once and held its whole 3.5 s
  assert.ok(close(hover.state().airSeconds, HOVER.maxSeconds, 0.1), `it held for its 3.5 s (in the air ${hover.state().airSeconds.toFixed(2)} s)`);
  const v0 = glide.verticalSpeed();
  for (let i = 0; i < 30; i++) step(1 / 60, true);
  assert.ok(glide.verticalSpeed() < v0 - 5, `gravity again (${v0.toFixed(2)} -> ${glide.verticalSpeed().toFixed(2)} m/s)`);
  let landed = false;
  for (let i = 0; i < 600 && !landed; i++) landed = step(1 / 60, true).landed;
  assert.ok(landed, 'lands');
  step(1 / 60, true);
  assert.equal(hover.state().hoverAvailable, true, 'ready again after landing');
});

// ---------------------------------------------------------------------------------------------- the world's wiring

test('GameWorld3D: one hover from the right button for the jump and a ledge fall, and the reach rule in every move', () => {
  assert.match(world, /const playerHover = createHover\(\);/);
  assert.match(world, /playerAnim\.setHover\?\.\(playerHover\);/);
  // the button: pressed starts it whatever the weapon does with it; let go, a menu or losing focus ends it
  assert.match(world, /rightPressAt = performance\.now\(\);\s*rightButtonHeld = true;/);
  assert.match(world, /if \(e\.button === 2\) \{\s*rightButtonHeld = false;/);
  assert.match(world, /rightClickAction=null;rightButtonHeld=false;return;/);
  assert.match(world, /const onInputBlur = \(\) => \{\s*altCursorHeld\.current = false;\s*rightButtonHeld = false;/);
  // once a frame before the body moves: in the air (the jump or a ledge fall), unless something else owns the air
  assert.match(world, /playerHover\.update\(\{ dt: delta, held: rightButtonHeld, airborne: !!air\?\.jumping \|\| fallingNow,\s*vy: fallingNow \? playerGlide\.verticalSpeed\(\) : \(air\?\.vy \?\? 0\),\s*blocked: !!mounted \|\| playerGlide\.isGliding\(\) \|\| haloWingsFlying\(\) \|\| playerSwim\.isSwimming\(\) \|\| getPlayerHUD\(\)\.hp <= 0 \}\);/);
  assert.ok(world.indexOf('playerHover.update(') < world.indexOf('playerAnim.updateMotion(model,delta,gy'), 'before the jump moves the body');
  assert.match(world, /groundAt: glideGroundAt, hover: playerHover,/);
  // the reach rule: in the jump's air, a move into ground out of reach is taken back
  assert.match(world, /const jumpReach=playerAnim\?\.getJumpReach\?\.\(\);[\s\S]{0,400}if\(jumpMoveBlocked\(\{aheadGroundY:ahead,takeoffY:jumpReach\.takeoffY,feetY:model\.position\.y\}\)\)\{\s*model\.position\.x=fromX;model\.position\.z=fromZ;/);
  // the jump's ceiling: the same ray as the Air Walk's, passed to the controller
  assert.match(world, /\},footY=>sampleAirWalkCeilingY\(model,footY\)\);/);
  assert.doesNotMatch(world, /fallDamage|fall_damage/i, 'no fall damage added');
  assert.match(library, /Hover_Loop: 'hoverLoop',/);
});

// ---------------------------------------------------------------------------------------------- the clips

const SLOTS = { Jump_Start: 'jumpStart', Jump_Loop: 'jumpLoop', Jump_Land: 'jumpLand', Fall_Loop: 'fallLoop', Hover_Loop: 'hoverLoop' };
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
const packCache = {};
async function packClips(rigId) {
  if (packCache[rigId]) return packCache[rigId];
  const entries = mobilityClipPackEntries(manifest, rigId);
  const out = {};
  for (const [name, slot] of Object.entries(SLOTS)) {
    const entry = entries.find((e) => e.name === name);
    assert.ok(entry, `${name} listed for ${rigId}`);
    const gltf = await parse(`public/${entry.url.replace(/^\//, '')}`);
    const clip = gltf.animations[0];
    clip.userData = { ...(gltf.parser.json.animations[0].extras || {}) };
    out[name] = { clip, slot };
  }
  return (packCache[rigId] = out);
}
const slotted = (clips) => Object.fromEntries(Object.values(clips).map(({ clip, slot }) => {
  const bound = clip.clone(); bound.name = slot; bound.userData = clip.userData; return [slot, bound];
}));
const quatDeg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180 / Math.PI;

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: Hover_Loop binds, loops, stays in place and is an airborne clip from the studio`, async () => {
    const model = await loadBody(bodyName, rigId);
    const { clip } = (await packClips(rigId)).Hover_Loop;
    assert.ok(clipBindsToActor(clip, model));
    const x = clip.userData;
    assert.equal(x.loop, true); assert.equal(x.airborne, true); assert.equal(x.inPlace, true); assert.equal(x.kind, 'hover-loop');
    assert.match(x.source || '', /AtomXEveAnimationStudio: keyframed in Blender/);
    assert.ok(close(clip.duration, 1.6, 0.01));
    for (const track of clip.tracks.filter((t) => t.name.endsWith('.quaternion'))) {
      const n = track.values.length;
      const a = new THREE.Quaternion().fromArray(track.values, 0), b = new THREE.Quaternion().fromArray(track.values, n - 4);
      assert.ok(quatDeg(a, b) < 0.5, `${track.name} closes its loop`);
    }
    const hips = clip.tracks.find((t) => t.name.endsWith('Hips.position'));
    for (let i = 0; i < hips.times.length; i++) assert.ok(Math.hypot(hips.values[i * 3] - hips.values[0], hips.values[i * 3 + 2] - hips.values[2]) < 0.03, 'in place');
  });
}

// ---------------------------------------------------------------------------------------------- the real controller

const built = buildSync({
  entryPoints: ['src/components/game3d/player/LunaDashboardPlayerController.jsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
}).outputFiles;
async function liveController(rigId, bodyName, { ceilingY = null } = {}) {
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
    ...slotted(await packClips(rigId)) });
  createWeaponComboBinder({ model, controller: ctl });
  const hover = createHover();
  ctl.setHover(hover);
  let held = false;
  // as GameWorld3D a frame: the animation, the mixer, the late layers, then the hover and the body's height
  const step = (seconds, each = null) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      ctl.updateAnimation(1 / 60);
      mixer.update(1 / 60);
      ctl.lateUpdate(1 / 60);
      model.updateMatrixWorld(true);
      const air = ctl.getAirState();
      hover.update({ dt: 1 / 60, held, airborne: air.jumping, vy: air.vy ?? 0 });
      ctl.updateMotion(holder, 1 / 60, 0, undefined, ceilingY === null ? undefined : () => ceilingY);
      ctl.updateActionState({ moving: false, running: false, direction: 'forward', aiming: ctl.getIsAiming(), strafe: true });
      each?.();
    }
  };
  return { ctl, model, holder, hover, step, hold: (v) => { held = v; } };
}

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: the jump: 3.24 m at the top, 1.2 s up and down, take-off, airborne, the fall's pose past the top, landing; nothing freezes or pops`, async () => {
    const { ctl, model, holder, step } = await liveController(rigId, bodyName);
    step(0.5);
    assert.ok(ctl.requestJump(), 'the jump starts');
    const bones = ['Hips', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg', 'Spine2'].map((n) => model.getObjectByName(`mixamorig${n}`));
    let last = bones.map((b) => b.quaternion.clone());
    let top = 0, airborneFrames = 0, landedAt = null, still = 0, frozen = 0, worstTurn = 0, worstAt = '';
    const states = [];
    step(2, () => {
      const y = holder.position.y;
      top = Math.max(top, y);
      const state = ctl.getCurrent();
      if (states.at(-1) !== state) states.push(state);
      const q = bones.map((b) => b.quaternion.clone());
      const turns = q.map((x, i) => quatDeg(x, last[i]));
      if (y > 0.05) {
        airborneFrames += 1;
        // a held pose: still for more than two frames in a row (a sway's turning point is still for a frame or two)
        still = Math.max(...turns) < 0.01 ? still + 1 : 0;
        frozen = Math.max(frozen, still > 2 ? still : 0);
        const m = Math.max(...turns);
        if (m > worstTurn) { worstTurn = m; worstAt = `${state} at ${y.toFixed(2)} m`; }
      } else if (airborneFrames > 0 && landedAt === null) landedAt = airborneFrames / 60;
      last = q;
    });
    console.log(`${bodyName}: top ${top.toFixed(3)} m, in the air ${landedAt?.toFixed(3)} s, states ${states.join(' > ')}, the legs and hips turn at most ${worstTurn.toFixed(1)} deg a frame (${worstAt})`);
    assert.ok(close(top, JUMP.apexMeters, 0.06), `the top: ${top.toFixed(3)} m`);
    assert.ok(landedAt !== null && close(landedAt, jumpAirSeconds(), 0.05), `in the air ${landedAt} s`);
    const order = ['jumpStart', 'jumpLoop', 'fallLoop', 'jumpLand'];
    assert.deepEqual(states.filter((s) => order.includes(s)), order, `the poses in order: ${states.join(' > ')}`);
    assert.equal(frozen, 0, 'no pose held in the air');
    assert.ok(worstTurn < 15, `no pop: ${worstTurn.toFixed(1)} deg in one frame (${worstAt})`);
  });

  test(`${bodyName}: a ceiling 3 m over the ground stops the rise with the head under it`, async () => {
    const { ctl, holder, step } = await liveController(rigId, bodyName, { ceilingY: 3 });
    step(0.5);
    assert.ok(ctl.requestJump());
    let top = 0, landed = false;
    step(1.5, () => { top = Math.max(top, holder.position.y); if (top > 0.1 && holder.position.y === 0) landed = true; });
    assert.ok(close(top, 3 - JUMP.headClearance, 0.02), `the feet stop at ${top.toFixed(3)} m (head under the 3 m ceiling)`);
    assert.ok(landed, 'and come back down');
  });

  test(`${bodyName}: held through the jump, the hover takes over at the top: 1.08 m/s down, the sword's stance and the bow's draw over the hover's legs`, async () => {
    const { ctl, model, holder, hover, step, hold } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
    step(0.6);
    hold(true);
    assert.ok(ctl.requestJump());
    let engagedAt = null, engagedY = null;
    step(1, () => { if (engagedAt === null && hover.isHovering()) { engagedAt = ctl.getAirState().airSeconds; engagedY = holder.position.y; } });
    assert.ok(engagedAt !== null, 'the hover engaged');
    assert.ok(engagedY > JUMP.apexMeters - 0.1, `at the top of the jump (${engagedY.toFixed(2)} m)`);
    const air = ctl.getAirState();
    assert.equal(air.phase, 'hovering');
    assert.equal(air.hovering, true);
    assert.equal(ctl.getCurrent(), 'idleSword', 'the sword\'s own stance on the upper body');
    // the legs are the hover's
    const thigh = model.getObjectByName('mixamorigLeftUpLeg');
    const clip = ctl.actions.hoverLoop.getClip();
    const track = clip.tracks.find((t) => t.name === `${thigh.name}.quaternion`);
    const y0 = holder.position.y;
    step(1);
    const pose = new THREE.Quaternion().fromArray(track.createInterpolant().evaluate(ctl.getAirState().hoverSeconds % clip.duration)).normalize();
    assert.ok(quatDeg(thigh.quaternion, pose) < 6, `the thigh is the hover's (${quatDeg(thigh.quaternion, pose).toFixed(1)} deg)`);
    assert.ok(close(y0 - holder.position.y, HOVER.descentSpeed, 0.08), `1 s of hover: ${(y0 - holder.position.y).toFixed(3)} m down`);
    // a swing in the air that ends while hovering: the jump flies on and still lands (only a landing ends on a busy reset)
    assert.ok(ctl.HandleCombat('swordCombo', { speed: 1 }), 'a sword swing while hovering');
    step(0.9);
    assert.equal(ctl.getAirState().jumping, true, 'still in the jump after the swing ended');
    assert.ok(ctl.getJumpOffset() > 0.5, 'still well up');
    // the bow drawn while hovering: the draw on the upper body, the legs still the hover's
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    ctl.setAiming(true);
    step(0.8);
    assert.match(ctl.getCurrent(), /^bow(Draw|Hold)$/, `the bow drawn in the air (${ctl.getCurrent()})`);
    assert.equal(ctl.getAirState().hovering, true);
    ctl.setAiming(false);
    // let go: falling again; the hover does not come back in the same air
    hold(false); step(0.1); hold(true); step(0.2);
    assert.equal(hover.isHovering(), false);
    let landed = false;
    step(3, () => { if (holder.position.y === 0) landed = true; });
    assert.ok(landed, 'lands');
    step(0.5);
    assert.equal(ctl.getAirState().hoverAvailable, true, 'ready again on the ground');
    assert.equal(ctl.getJumpOffset(), 0, 'no height left over');
    assert.equal(ctl.getDebugState().jumpPhase, null, 'the jump over');
  });
}

// ---------------------------------------------------------------------------------------------- the bow's hops
// The bow-attack session's rising hops (OWNER-20261129-BOW-SPIRIT-COMBO, agreed through the hub 2026-11-29; owner: "Full
// high jump" for each hop): playerAnim.launchBowHop({ rise }) and the air state the bow code reads.

test('a hop rises a full high jump above where it starts; a hop out of a hover ends it, spent until landing', () => {
  assert.equal(HOP.riseMeters, JUMP.apexMeters);
  assert.ok(close(jumpLaunchSpeed(HOP.riseMeters), jumpTakeoffSpeed(), 1e-9));
  const hover = createHover();
  hover.update({ dt: 1 / 60, held: true, airborne: true, vy: -2 });
  assert.equal(hover.isHovering(), true);
  assert.equal(hover.state().vy, -2, 'the air state can read a ledge fall\'s speed from the hover');
  hover.end();
  assert.equal(hover.isHovering(), false);
  hover.update({ dt: 1 / 60, held: true, airborne: true, vy: -1 });
  assert.equal(hover.isHovering(), false, 'spent: no second hover in the same air');
  assert.equal(hover.state().hoverAvailable, false);
  hover.update({ dt: 1 / 60, airborne: false });
  assert.equal(hover.state().hoverAvailable, true, 'ready again on landing');
  assert.equal(hover.state().vy, null);
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: three hops in a row, each a full high jump above the last top, no take-off clip; the air state reads the height and the speed`, async () => {
    const { ctl, holder, step } = await liveController(rigId, bodyName);
    step(0.5);
    const still = ctl.getAirState();
    assert.equal(still.heightAboveGround, 0); assert.equal(still.velocityY, 0); assert.equal(still.phase, null);
    assert.equal(ctl.launchBowHop(), true, 'the first hop, from the ground');
    const tops = []; const seen = new Set(); let hops = 1, mid = null;
    step(5, () => {
      seen.add(ctl.getCurrent());
      const air = ctl.getAirState();
      if (!mid && hops === 2 && air.velocityY > 0) mid = { air, y: holder.position.y };
      if (air.jumping && air.velocityY <= 0 && tops.length < hops) {
        tops.push(holder.position.y);
        if (hops < 3) { hops += 1; assert.equal(ctl.launchBowHop(), true, `hop ${hops}, from the top of the last`); }
      }
    });
    console.log(`${bodyName}: hop tops ${tops.map((y) => y.toFixed(3)).join(', ')} m; poses ${[...seen].join(' > ')}`);
    assert.equal(tops.length, 3);
    tops.forEach((y, i) => assert.ok(close(y, (i + 1) * HOP.riseMeters, 0.08), `top ${i + 1}: ${y.toFixed(3)} m`));
    assert.ok(mid && close(mid.air.heightAboveGround, mid.y, 1e-9), 'heightAboveGround is the height over the ground');
    assert.ok(mid.air.velocityY === mid.air.vy && mid.air.phase === 'rising', 'velocityY is the jump\'s, rising');
    assert.ok(!seen.has('jumpStart'), 'no take-off clip');
    assert.ok(seen.has('jumpLoop') && seen.has('fallLoop'), 'the airborne loop, then the fall\'s pose');
    assert.equal(holder.position.y, 0, 'landed');
    step(1);
    assert.equal(ctl.getDebugState().jumpPhase, null, 'the hops over');
    assert.equal(ctl.getDebugState().isBusy, false, 'nothing left busy');
    assert.equal(ctl.getJumpOffset(), 0, 'no height left over');
  });

  test(`${bodyName}: a hop under a drawn bow: the draw plays on over the airborne loop's legs, a blink in the air leaves it drawn, and it lands drawn and not busy`, async () => {
    const { ctl, model, holder, step } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    ctl.setAiming(true);
    step(0.8);
    assert.match(ctl.getCurrent(), /^bow(Draw|Hold)$/, 'drawn on the ground');
    assert.equal(ctl.launchBowHop(), true);
    step(0.5);
    assert.match(ctl.getCurrent(), /^bow(Draw|Hold)$/, `still drawn in the air, no take-off clip (${ctl.getCurrent()})`);
    assert.ok(holder.position.y > 2.5, `well up (${holder.position.y.toFixed(2)} m)`);
    const thigh = model.getObjectByName('mixamorigLeftUpLeg');
    const clip = ctl.actions.jumpLoop.getClip();
    const track = clip.tracks.find((t) => t.name === `${thigh.name}.quaternion`);
    const pose = new THREE.Quaternion().fromArray(track.createInterpolant().evaluate(0.5 % clip.duration)).normalize();
    assert.ok(quatDeg(thigh.quaternion, pose) < 6, `the thigh is the airborne loop's (${quatDeg(thigh.quaternion, pose).toFixed(1)} deg)`);
    // a blink in the jump's air (owner 2026-11-29; tests/game3d-air-dodge.test.mjs): granted, the jump flies on, the bow
    // is still drawn when the hero is seen again
    assert.equal(ctl.requestBlink(0.14), true, 'a blink in the jump\'s air');
    step(0.2);
    assert.equal(ctl.getAirState().jumping, true, 'still in the jump after the blink');
    assert.match(ctl.getCurrent(), /^bow(Draw|Hold)$/, `still drawn after the blink (${ctl.getCurrent()})`);
    let landed = false, report = null;
    // the world reports the landing as it sees it (GameWorld3D -> CoreAnimationController -> setAirborneState)
    step(1.5, () => {
      if (!landed && holder.position.y === 0) { landed = true; report = ctl.setAirborneState({ grounded: true, justLanded: true }); }
    });
    assert.ok(landed, 'lands');
    assert.equal(report, false, 'the world\'s landing report is the jump\'s own: no second landing over the draw');
    assert.match(ctl.getCurrent(), /^bow(Draw|Hold)$/, 'still drawn after landing');
    assert.equal(ctl.getDebugState().jumpPhase, null);
    assert.equal(ctl.getDebugState().isBusy, false, 'not busy: the next shot is not refused');
    assert.equal(ctl.requestBlink(0), true, 'the blink works again on the ground');
  });

  test(`${bodyName}: a hop out of a hover ends it (spent until landing); a ceiling caps the hop; refused mounted, swimming, gliding, in a ledge fall or in Halo flight`, async () => {
    const ceilingY = 6;
    const { ctl, holder, hover, step, hold } = await liveController(rigId, bodyName, { ceilingY });
    step(0.5);
    hold(true);
    assert.ok(ctl.requestJump());
    step(1);
    assert.equal(hover.isHovering(), true, 'hovering at the top');
    const y0 = holder.position.y;
    assert.ok(y0 + HOP.riseMeters > ceilingY - JUMP.headClearance, 'a full hop from here would reach past the ceiling');
    assert.equal(ctl.launchBowHop(), true, 'a hop out of the hover');
    assert.equal(hover.isHovering(), false, 'the hover ends');
    let top = 0, landed = false, backInAir = false, availableInAir = false;
    step(3, () => {
      if (!landed && holder.position.y === 0) landed = true;
      if (landed) return;
      top = Math.max(top, holder.position.y);
      backInAir ||= hover.isHovering();
      availableInAir ||= ctl.getAirState().hoverAvailable;
    });
    assert.ok(close(top, ceilingY - JUMP.headClearance, 0.02), `the head stays under the ceiling: the feet stop at ${top.toFixed(3)} m`);
    assert.equal(backInAir, false, 'held all along, the hover does not come back in the same air');
    assert.equal(availableInAir, false, 'spent until landing');
    assert.ok(landed, 'lands');
    step(1);
    assert.equal(ctl.getAirState().hoverAvailable, true, 'ready again on the ground');
    hold(false);
    ctl.setMounted(true); assert.equal(ctl.launchBowHop(), false, 'mounted'); ctl.setMounted(false); step(0.3);
    ctl.setSwimming(true); assert.equal(ctl.launchBowHop(), false, 'swimming'); ctl.setSwimming(false); step(0.3);
    ctl.setGliding('fall'); assert.equal(ctl.launchBowHop(), false, 'a ledge fall: the world owns the height');
    ctl.setGliding('glide'); assert.equal(ctl.launchBowHop(), false, 'gliding');
    // Halo flight owns its own air: no hop, no reach rule
    const wings = ctl.requestWingsFromGlide({ worldY: 12, floorY: 0, haloPercent: 100 });
    assert.equal(wings.ok, true, `the wings open (${wings.reason})`);
    assert.equal(ctl.getAirState().phase, 'flying');
    assert.equal(ctl.getAirState().jumping, false);
    assert.equal(ctl.getJumpReach(), null, 'the reach rule is the jump\'s, not the flight\'s');
    assert.equal(ctl.launchBowHop(), false, 'no hop in Halo flight');
  });
}

// ---------------------------------------------------------------------------------------------- the bow hop clips
// The bow hop combo's clips (hub 2026-11-29, for the bow-attack session): keyed in the Animation Studio (package
// bow-hops, Blender), installed in the weapon pack for both bodies. The bow session adds their states and timing.
const packManifest = JSON.parse(read('public/models/animations/weapons/manifest.json'));
const HOP_CLIPS = { bowHopBack: 0.6, bowHopUpRight: 0.6, bowHopUpLeft: 0.6, bowAirRelease: 0.5, bowSpinShot: 0.6 };

test('the weapon pack lists the five bow hop clips for both bodies, made for the air', () => {
  for (const rig of ['fused-male-v1', 'fused-female-v1']) {
    const clips = packManifest.bodies[rig].clips;
    for (const [state, seconds] of Object.entries(HOP_CLIPS)) {
      const entry = clips[state];
      assert.ok(entry, `${rig} ${state}`);
      assert.equal(entry.duration, seconds);
      assert.equal(entry.airborne, true);
      assert.ok(existsSync(new URL(`../public/models/animations/weapons/${entry.file}`, import.meta.url)), entry.file);
      assert.equal(weaponClipUserData(entry).airborne, true, 'the pack carries the flag into the clip');
    }
  }
  assert.equal(weaponClipUserData({ file: 'bowQuick.glb' }).airborne, undefined, 'and only for those');
  // the spin shot looses at the end of its turn, and can be cancelled after that (bow session via the hub, 2026-11-29)
  for (const rig of ['fused-male-v1', 'fused-female-v1']) {
    const spin = packManifest.bodies[rig].clips.bowSpinShot;
    assert.equal(spin.full, 0.5); assert.equal(spin.hit, 0.5);
    assert.ok(spin.nock < spin.full && spin.cancel > spin.hit && spin.cancel <= spin.duration, JSON.stringify(spin));
  }
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: the bow hop clips bind and stay in place; the spin turns the body once round, counter-clockwise from above, and ends where it started`, async () => {
    const model = await loadBody(bodyName, rigId);
    const dir = packManifest.bodies[rigId].dir;
    for (const [state, seconds] of Object.entries(HOP_CLIPS)) {
      const clip = (await parse(`public/models/animations/weapons/${dir}${state}.glb`)).animations[0];
      assert.ok(clipBindsToActor(clip, model), `${state} binds`);
      assert.ok(close(clip.duration, seconds, 0.01), `${state}: ${clip.duration} s`);
      const hips = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
      for (let i = 0; i < hips.times.length; i++) {
        assert.ok(Math.hypot(hips.values[i * 3] - hips.values[0], hips.values[i * 3 + 2] - hips.values[2]) < 0.01, `${state} in place`);
      }
    }
    const clip = (await parse(`public/models/animations/weapons/${dir}bowSpinShot.glb`)).animations[0];
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(clip).play();
    const hipsBone = model.getObjectByName('mixamorigHips');
    const q = new THREE.Quaternion(), first = new THREE.Quaternion(), x = new THREE.Vector3();
    let total = 0, prev = null;
    const n = 36;
    for (let i = 0; i <= n; i++) {
      mixer.setTime((clip.duration * i) / n);
      model.updateMatrixWorld(true);
      hipsBone.getWorldQuaternion(q);
      if (i === 0) first.copy(q);
      x.set(1, 0, 0).applyQuaternion(q);
      const yaw = Math.atan2(-x.z, x.x); // about +Y: positive is counter-clockwise seen from above
      if (prev !== null) total += ((yaw - prev + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      prev = yaw;
    }
    const turned = (total * 180) / Math.PI;
    assert.ok(close(turned, 360, 3), `one turn, counter-clockwise from above: ${turned.toFixed(1)} deg`);
    assert.ok(quatDeg(first, q) < 2, `ends facing where it started (${quatDeg(first, q).toFixed(2)} deg)`);
    // the turn is over when the arrow leaves (hit 0.5 s): the body faces where it started
    mixer.setTime(packManifest.bodies[rigId].clips.bowSpinShot.hit);
    model.updateMatrixWorld(true);
    hipsBone.getWorldQuaternion(q);
    assert.ok(quatDeg(first, q) < 2, `facing forward at the release (${quatDeg(first, q).toFixed(2)} deg)`);
  });

  test(`${bodyName}: under the hover the hover's legs stay, even under a clip made for the air (the aerial release)`, async () => {
    const { ctl, model, hover, step, hold } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    step(0.6);
    const marked = ['bowDraw', 'bowHold'].map((s) => ctl.actions[s].getClip());
    for (const c of marked) c.userData.airborne = true;
    try {
      hold(true);
      assert.ok(ctl.requestJump());
      step(0.8);
      assert.equal(hover.isHovering(), true, 'hovering at the top');
      ctl.setAiming(true);
      step(0.6);
      assert.match(ctl.getCurrent(), /^bow(Draw|Hold)$/, 'drawn while hovering');
      const thigh = model.getObjectByName('mixamorigLeftUpLeg');
      const clip = ctl.actions.hoverLoop.getClip();
      const track = clip.tracks.find((t) => t.name === `${thigh.name}.quaternion`);
      const pose = new THREE.Quaternion().fromArray(track.createInterpolant().evaluate(ctl.getAirState().hoverSeconds % clip.duration)).normalize();
      assert.ok(quatDeg(thigh.quaternion, pose) < 6, `the thigh is the hover's (${quatDeg(thigh.quaternion, pose).toFixed(1)} deg)`);
    } finally {
      for (const c of marked) delete c.userData.airborne;
    }
  });

  test(`${bodyName}: in the air a clip made for the air keeps its own legs (the airborne legs leave it alone)`, async () => {
    const { ctl, model, step } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'bow', equipped: true, summon: true });
    ctl.setAiming(true);
    step(0.8);
    const marked = ['bowDraw', 'bowHold'].map((s) => ctl.actions[s].getClip());
    for (const c of marked) c.userData.airborne = true;
    try {
      assert.equal(ctl.launchBowHop(), true);
      step(0.5);
      const state = ctl.getCurrent();
      assert.match(state, /^bow(Draw|Hold)$/);
      const thigh = model.getObjectByName('mixamorigLeftUpLeg');
      const action = ctl.actions[state];
      const track = action.getClip().tracks.find((t) => t.name === `${thigh.name}.quaternion`);
      const own = new THREE.Quaternion().fromArray(track.createInterpolant().evaluate(action.time)).normalize();
      assert.ok(quatDeg(thigh.quaternion, own) < 3, `the thigh is the clip's own (${quatDeg(thigh.quaternion, own).toFixed(1)} deg)`);
    } finally {
      for (const c of marked) delete c.userData.airborne;
    }
  });
}
