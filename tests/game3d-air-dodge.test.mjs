/* global URL, console */ // node globals (eslint.config.js gives them to .js/.jsx only)
// The blink dodge in the jump's air (owner 2026-11-29: dodging while jumping). The blink was refused in the air, and
// the bow's hop hook kept that for the hover and the hops. Now a jump, a hover or a bow hop grants it as the ground
// does, the unseen hero is carried across at their own height, and the jump flies on. These checks hold the heights and
// the air's landing rules (player/airBlinkDodge.mjs), the real player controller on both fused bodies, and the world's
// wiring (GameWorld3D), checked in source like the sibling tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { airBlinkHeights, airBlinkFlight, planAirBlink } from '../src/components/game3d/player/airBlinkDodge.mjs';
import { BLINK_DODGE, planBlinkDestination } from '../src/components/game3d/player/game3dBlinkDodge.mjs';
import { JUMP, HOVER, HOP, createHover, jumpAirSeconds, jumpMoveBlocked } from '../src/components/game3d/player/jumpHover.mjs';
import { mobilityClipPackEntries } from '../src/components/game3d/player/mobilityClipPack.mjs';
import { createPlayerMovementFallbackClips } from '../src/components/game3d/player/playerMovementFallbackClips.js';
import { createWeaponComboBinder } from '../src/components/game3d/weapons/weaponComboBinder.js';
import * as comboClips from '../src/components/game3d/weapons/weaponComboClips.js';

globalThis.self ??= globalThis;
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const close = (a, b, tol) => Math.abs(a - b) <= tol;
const T = BLINK_DODGE.vanishSeconds;

// ---------------------------------------------------------------------------------------------- the heights

test('the feet over one blink: where they end, the lowest they get (gravity alone), and a touch-down inside it', () => {
  // rising fast: the lowest is where they are now
  const rising = airBlinkHeights({ feetY: 1, groundY: 0, velocityY: 8 });
  assert.ok(close(rising.endY, 1 + 8 * T - 0.5 * JUMP.gravity * T * T, 1e-9));
  assert.equal(rising.lowestY, 1);
  assert.equal(rising.landsInside, false);
  // barely rising: the top comes inside the blink, and the end is lower than the start
  const cresting = airBlinkHeights({ feetY: 3.2, groundY: 0, velocityY: 0.5 });
  assert.ok(cresting.endY < 3.2 && cresting.lowestY === cresting.endY, JSON.stringify(cresting));
  // falling: the lowest is the end
  const falling = airBlinkHeights({ feetY: 2, groundY: 0, velocityY: -6 });
  assert.ok(close(falling.endY, 2 - 6 * T - 0.5 * JUMP.gravity * T * T, 1e-9));
  assert.equal(falling.lowestY, falling.endY);
  // hovering: the end is the hover's slow sink, the lowest still assumes gravity (the hover may end inside the blink)
  const hovering = airBlinkHeights({ feetY: 3, groundY: 0, velocityY: -HOVER.descentSpeed, hovering: true });
  assert.ok(close(hovering.endY, 3 - HOVER.descentSpeed * T, 1e-9));
  assert.ok(hovering.lowestY < hovering.endY, 'never above the truth');
  // about to touch down: gravity alone has them on the ground before the blink is over
  const landing = airBlinkHeights({ feetY: 0.5, groundY: 0, velocityY: -8 });
  assert.deepEqual(landing, { endY: 0, lowestY: 0, landsInside: true });
  // the fall's speed is capped like the jump's
  const capped = airBlinkHeights({ feetY: 50, groundY: 0, velocityY: -999 });
  assert.ok(close(capped.endY, 50 - JUMP.terminalFall * T - 0.5 * JUMP.gravity * T * T, 1e-9));
  // on uneven ground the feet are never put under the ground they are over
  assert.equal(airBlinkHeights({ feetY: 5.2, groundY: 5, velocityY: -9 }).lowestY, 5);
});

test('only the jump\'s own air flies a blink: the ground, a ledge fall, Halo flight and a touch-down keep the ground\'s blink', () => {
  const from = { x: 0, y: 2.5, z: 0 };
  const inJump = { jumping: true, heightAboveGround: 2.5, velocityY: 4, hovering: false };
  const flight = airBlinkFlight(inJump, from);
  assert.ok(flight && flight.lowestY === 2.5 && flight.endY > 2.5);
  assert.equal(airBlinkFlight({ jumping: false, falling: false, heightAboveGround: 0, velocityY: 0 }, { y: 0 }), null, 'on the ground');
  assert.equal(airBlinkFlight({ jumping: false, falling: true, heightAboveGround: null, velocityY: -5 }, from), null, 'a ledge fall');
  assert.equal(airBlinkFlight({ jumping: false, phase: 'flying', heightAboveGround: null, velocityY: null }, from), null, 'Halo flight');
  assert.equal(airBlinkFlight(null, from), null);
  assert.equal(airBlinkFlight({ jumping: true, heightAboveGround: 0.3, velocityY: -7 }, { x: 0, y: 0.3, z: 0 }), null, 'about to touch down');
  // the ground under the feet comes from the jump's own height
  const high = airBlinkFlight({ jumping: true, heightAboveGround: 1, velocityY: -9 }, { x: 0, y: 11, z: 0 });
  assert.equal(high, null, '1 m over ground at 10 m, falling at 9 m/s: on it inside the blink');
});

// ---------------------------------------------------------------------------------------------- where it may go

// A test world along +x, with the game's own rules for the probe: a wall holds it at its face, and in the jump's air
// the mover takes back a move onto ground the jump may not land on (GameWorld3D moveWorldActor: jumpMoveBlocked).
function world({ groundAt = () => 0, wallX = Infinity, takeoffY = 0 } = {}) {
  const calls = [];
  return {
    calls,
    probe(from, to) {
      calls.push({ from: { ...from }, to: { ...to } });
      const x = Math.min(to.x, wallX);
      const ahead = groundAt(x, to.z);
      if (ahead !== null && jumpMoveBlocked({ aheadGroundY: ahead, takeoffY, feetY: from.y })) return { x: from.x, z: from.z, ground: groundAt(from.x, from.z) };
      return { x, z: to.z, ground: ahead };
    },
    // the same world for the ground's blink (a probe step with the ground under it)
    stepTo(from, to) {
      const x = Math.min(to.x, wallX);
      return { x, z: to.z, y: groundAt(x, to.z) };
    },
  };
}
const dir = { x: 1, z: 0 };
const heights = (feetY, velocityY = 0, groundY = 0) => airBlinkHeights({ feetY, groundY, velocityY });

test('in the air over open ground a blink goes its whole 3.5 m at the feet\'s own height', () => {
  const w = world();
  const h = heights(2, 3);
  const landing = planAirBlink({ from: { x: 1, y: 2, z: -4 }, dir, heights: h, probe: w.probe });
  assert.ok(close(landing.x, 1 + BLINK_DODGE.distance, 1e-9) && landing.z === -4);
  assert.equal(landing.y, h.endY, 'the hero reappears where the jump has carried their height');
  assert.equal(landing.blocked, null);
  assert.ok(close(landing.travelled, BLINK_DODGE.distance, 1e-9));
  assert.ok(w.calls.length > 0 && w.calls.every((c) => c.from.y === h.lowestY), 'the probe walks at the lowest height the feet will have');
});

test('a drop does not stop a blink in the air (it stops the ground\'s); no ground at all does', () => {
  const pit = world({ groundAt: (x) => (x <= 0.6 ? 0 : -5) });
  const over = planAirBlink({ from: { x: 0, y: 2, z: 0 }, dir, heights: heights(2), probe: pit.probe });
  assert.ok(close(over.x, BLINK_DODGE.distance, 1e-9), `flown over the drop: ${over.x}`);
  assert.equal(over.blocked, null);
  const walked = planBlinkDestination({ from: { x: 0, y: 0, z: 0 }, dir, stepTo: pit.stepTo });
  assert.equal(walked.blocked, 'ledge', 'on the ground the same line ends at the ledge');
  const hole = world({ groundAt: (x) => (x <= 1.3 ? 0 : null) });
  const edge = planAirBlink({ from: { x: 0, y: 2, z: 0 }, dir, heights: heights(2), probe: hole.probe });
  assert.equal(edge.blocked, 'no-ground');
  assert.ok(edge.x <= 1.3 + 1e-9, `never over a place with no ground: ${edge.x}`);
});

test('a wall stops a blink in the air as on the ground; held in place, it happens where the hero is', () => {
  const walled = world({ wallX: 1.1 });
  const stopped = planAirBlink({ from: { x: 0, y: 2.4, z: 0 }, dir, heights: heights(2.4), probe: walled.probe });
  assert.ok(close(stopped.x, 1.1, 1e-9));
  assert.equal(stopped.blocked, 'wall');
  const held = planAirBlink({ from: { x: 3, y: 2.4, z: 1 }, dir, distance: 0, heights: heights(2.4, 2), probe: world().probe });
  assert.ok(held.x === 3 && held.z === 1 && held.travelled === 0);
  assert.equal(held.y, heights(2.4, 2).endY, 'still at the jump\'s height');
});

test('ground the jump may not land on ends a blink in the air: more than a step above the feet, or beyond the jump\'s reach', () => {
  // a 3 m ledge ahead, the feet 1.5 m up: more than a step (1.1 m) above the feet
  const ledge = world({ groundAt: (x) => (x <= 2.1 ? 0 : 3) });
  const low = planAirBlink({ from: { x: 0, y: 1.5, z: 0 }, dir, heights: heights(1.5), probe: ledge.probe });
  assert.equal(low.blocked, 'wall');
  assert.ok(low.x <= 2.1 + 1e-9, `stopped before the ledge: ${low.x}`);
  // the feet above it (3.2 m, three hops up): within a step of the feet, but 3 m is beyond the reach (1.9 m) of a jump
  // that took off from 0
  const high = planAirBlink({ from: { x: 0, y: 3.2, z: 0 }, dir, heights: heights(3.2), probe: ledge.probe });
  assert.equal(high.blocked, 'wall');
  assert.ok(high.x <= 2.1 + 1e-9, `not onto a ledge out of the jump's reach: ${high.x}`);
  // a 1.5 m ledge with the feet 1 m up: a step for the feet and within the reach, so the blink goes on over it
  const stepUp = world({ groundAt: (x) => (x <= 1 ? 0 : 1.5) });
  const onto = planAirBlink({ from: { x: 0, y: 1, z: 0 }, dir, heights: heights(1, 6), probe: stepUp.probe });
  assert.equal(onto.blocked, null);
  // falling, the rule holds for where the feet will be at the blink's END: the same ledge is a wall for feet that will
  // have sunk under its step
  const sinking = heights(1, -4);
  assert.ok(sinking.lowestY + JUMP.stepUp < 1.5, `the feet will be at ${sinking.lowestY.toFixed(2)} m`);
  const refused = planAirBlink({ from: { x: 0, y: 1, z: 0 }, dir, heights: sinking, probe: stepUp.probe });
  assert.equal(refused.blocked, 'wall');
  assert.ok(refused.x <= 1 + 1e-9);
});

// ---------------------------------------------------------------------------------------------- the real controller

const manifest = JSON.parse(read('public/models/animations/mocap/manifest.json'));
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];
const SLOTS = { Jump_Start: 'jumpStart', Jump_Loop: 'jumpLoop', Jump_Land: 'jumpLand', Fall_Loop: 'fallLoop', Hover_Loop: 'hoverLoop' };
const loader = new GLTFLoader();
loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
const parse = (path) => { const b = readFileSync(path); return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
async function loadBody(bodyName, rigId) {
  const gltf = await parse(`public/models/characters/fused/${bodyName}_Fused_v2.glb`);
  const model = gltf.scene;
  model.animations = gltf.animations;
  model.userData.rigId = rigId;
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
    const clip = gltf.animations[0].clone();
    clip.name = slot;
    clip.userData = { ...(gltf.parser.json.animations[0].extras || {}) };
    out[slot] = clip;
  }
  return (packCache[rigId] = out);
}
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
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: native('Stand'), walk: native('Walk'), run: native('Run'),
    ...(await packClips(rigId)) });
  createWeaponComboBinder({ model, controller: ctl });
  const hover = createHover();
  ctl.setHover(hover);
  let held = false;
  const cues = []; // the swing's presentation cues (pollComboEvents), as the world reads them every frame
  // as GameWorld3D a frame: the animation, the mixer, the late layers, then the hover and the body's height
  const step = (seconds, each = null) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      clock.seconds += 1 / 60;
      ctl.updateAnimation(1 / 60);
      mixer.update(1 / 60);
      ctl.lateUpdate(1 / 60);
      const air = ctl.getAirState();
      hover.update({ dt: 1 / 60, held, airborne: air.jumping, vy: air.vy ?? 0 });
      ctl.updateMotion(holder, 1 / 60, 0);
      ctl.updateActionState({ moving: false, running: false, direction: 'forward', aiming: ctl.getIsAiming(), strafe: true });
      cues.push(...ctl.pollComboEvents());
      each?.();
    }
  };
  return { ctl, model, holder, hover, step, hold: (v) => { held = v; }, clock, cues };
}
// the rest of a jump: its top, when it lands (seconds from `since`), and the poses seen
function fly({ ctl, holder, step, clock }, seconds, since) {
  let top = holder.position.y, landedAt = null; const seen = [];
  step(seconds, () => {
    top = Math.max(top, holder.position.y);
    const state = ctl.getCurrent();
    if (seen[seen.length - 1] !== state) seen.push(state);
    if (landedAt === null && holder.position.y === 0 && !ctl.getAirState().jumping) landedAt = clock.seconds - since;
  });
  return { top, landedAt, seen };
}

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: a blink while the jump rises: granted, the jump flies on to its full height and lands on time, in its own poses`, async () => {
    const live = await liveController(rigId, bodyName);
    const { ctl, holder, step, clock } = live;
    step(0.5);
    assert.ok(ctl.requestJump());
    const t0 = clock.seconds;
    step(0.3);
    const before = { y: holder.position.y, vy: ctl.getAirState().velocityY };
    assert.ok(before.vy > 3 && before.y > 1, `rising at ${before.vy.toFixed(1)} m/s, ${before.y.toFixed(2)} m up`);
    assert.equal(ctl.requestBlink(T), true, 'a blink in the jump');
    assert.equal(ctl.getAirState().jumping, true);
    assert.equal(ctl.requestBlink(T), false, 'not twice at once');
    step(1 / 60);
    assert.ok(holder.position.y > before.y, 'the height step goes on while the hero is unseen');
    const { top, landedAt, seen } = fly(live, 1.4, t0);
    console.log(`${bodyName}: blink at 0.3 s of a jump: top ${top.toFixed(3)} m, landed at ${landedAt?.toFixed(3)} s, poses ${seen.join(' > ')}`);
    assert.ok(close(top, JUMP.apexMeters, 0.06), `the top: ${top.toFixed(3)} m`);
    assert.ok(landedAt !== null && close(landedAt, jumpAirSeconds(), 0.06), `lands at ${landedAt} s`);
    assert.ok(seen.includes('jumpLoop') && seen.includes('fallLoop') && seen.includes('jumpLand'), `the jump's poses: ${seen.join(' > ')}`);
    step(1);
    const end = ctl.getDebugState();
    assert.equal(end.jumpPhase, null); assert.equal(end.isBusy, false); assert.equal(ctl.getJumpOffset(), 0);
  });

  test(`${bodyName}: a blink out of the take-off, while falling, and out of the landing: each granted, each ends standing and free`, async () => {
    // the take-off
    let live = await liveController(rigId, bodyName);
    live.step(0.5);
    assert.ok(live.ctl.requestJump());
    let t0 = live.clock.seconds;
    live.step(0.05);
    assert.equal(live.ctl.getCurrent(), 'jumpStart');
    assert.equal(live.ctl.requestBlink(T), true, 'out of the take-off');
    let flown = fly(live, 1.6, t0);
    assert.ok(close(flown.top, JUMP.apexMeters, 0.06) && close(flown.landedAt, jumpAirSeconds(), 0.06), JSON.stringify(flown));
    live.step(0.8);
    assert.equal(live.ctl.getDebugState().isBusy, false);
    // falling
    live = await liveController(rigId, bodyName);
    live.step(0.5);
    assert.ok(live.ctl.requestJump());
    t0 = live.clock.seconds;
    live.step(0.9);
    assert.ok(live.ctl.getAirState().velocityY < -3, 'falling');
    assert.equal(live.ctl.requestBlink(T), true, 'while falling');
    flown = fly(live, 1, t0);
    assert.ok(close(flown.landedAt, jumpAirSeconds(), 0.06), `lands on time: ${flown.landedAt}`);
    assert.ok(flown.seen.includes('jumpLand'), `the landing plays: ${flown.seen.join(' > ')}`);
    live.step(0.8);
    assert.equal(live.ctl.getDebugState().isBusy, false);
    assert.equal(live.ctl.getDebugState().jumpPhase, null);
    // the landing's recovery
    live = await liveController(rigId, bodyName);
    live.step(0.5);
    assert.ok(live.ctl.requestJump());
    live.step(jumpAirSeconds() + 0.08);
    assert.equal(live.ctl.getDebugState().jumpPhase, 'landing');
    assert.equal(live.ctl.getCurrent(), 'jumpLand');
    assert.equal(live.ctl.requestBlink(T), true, 'out of the landing');
    assert.equal(live.ctl.getDebugState().jumpPhase, null, 'the landing ends in the blink');
    live.step(T + 2 / 60);
    assert.equal(live.ctl.getDebugState().isBusy, false);
    assert.equal(live.ctl.getCurrent(), 'idle');
    assert.ok(live.ctl.requestJump(), 'and the next jump starts');
  });

  test(`${bodyName}: a blink while hovering keeps the hover; a strike in the air is not cut, as on the ground; the dodge hook is asked in the air`, async () => {
    const { ctl, holder, hover, step, hold } = await liveController(rigId, bodyName);
    let asked = 0;
    ctl.setDodgeCancel(() => { asked += 1; return false; });
    ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
    step(0.6);
    hold(true);
    assert.ok(ctl.requestJump());
    step(1);
    assert.equal(hover.isHovering(), true, 'hovering at the top');
    const y0 = holder.position.y;
    assert.equal(ctl.requestBlink(T), true, 'a blink in the hover');
    assert.equal(asked, 1, 'the dodge hook is asked in the air (the bow combo and the Phantom Blade end there)');
    step(T + 2 / 60);
    assert.equal(hover.isHovering(), true, 'the hover holds through the blink');
    assert.ok(close(y0 - holder.position.y, HOVER.descentSpeed * (T + 2 / 60), 0.05), `still sinking slowly: ${(y0 - holder.position.y).toFixed(3)} m`);
    assert.equal(ctl.getCurrent(), 'idleSword', 'back in the weapon\'s stance over the hover\'s legs');
    assert.equal(ctl.getDebugState().isBusy, false);
    // a strike under way in the air is not cut short, as on the ground
    assert.ok(ctl.HandleCombat('swordCombo', { speed: 1 }));
    step(0.1);
    assert.equal(ctl.requestBlink(T), false, 'not during the strike');
    step(0.9);
    assert.equal(ctl.requestBlink(T), true, 'after it');
    hold(false);
    let landed = false;
    step(3, () => { if (holder.position.y === 0) landed = true; });
    assert.ok(landed, 'lands');
    step(0.6);
    assert.equal(ctl.getJumpOffset(), 0); assert.equal(ctl.getDebugState().jumpPhase, null); assert.equal(ctl.getDebugState().isBusy, false);
  });

  test(`${bodyName}: a blink in a bow hop: granted, the hop rises to its full height; a ledge fall and a glide still refuse it`, async () => {
    const live = await liveController(rigId, bodyName);
    const { ctl, step, clock } = live;
    step(0.5);
    assert.equal(ctl.launchBowHop(), true);
    const t0 = clock.seconds;
    step(0.2);
    assert.equal(ctl.requestBlink(T), true, 'a blink in a hop');
    const flown = fly(live, 1.5, t0);
    assert.ok(close(flown.top, HOP.riseMeters, 0.06), `the hop's top: ${flown.top.toFixed(3)} m`);
    assert.ok(flown.landedAt !== null, 'lands');
    step(0.8);
    assert.equal(ctl.getDebugState().isBusy, false);
    // the world owns the height in a ledge fall and under the glider: the blink stays refused there
    ctl.setGliding('fall'); step(0.1);
    assert.equal(ctl.requestBlink(T), false, 'a ledge fall');
    ctl.setGliding('glide'); step(0.1);
    assert.equal(ctl.requestBlink(T), false, 'gliding');
    ctl.setGliding(null); step(1.2);
    assert.equal(ctl.requestBlink(T), true, 'standing again');
  });

  test(`${bodyName}: a dodge cuts a bow shot and a swing from the cancel point on, not before, in the air and on the ground; the hit lands first; the hook is asked first`, async () => {
    // steps the clip on screen to its cancel point (where a step may already cut it) and returns its time there
    const toCancel = ({ ctl, step }, state) => {
      const action = ctl.actions[state]; const clip = action.getClip(); const cancel = clip.userData.cancel;
      assert.ok(cancel > 0 && cancel < clip.duration - 2 / 60, `${state}: a cancel point inside the clip (${cancel} of ${clip.duration})`);
      for (let i = 0; i < 120 && action.time < cancel; i++) step(1 / 60);
      assert.equal(ctl.getCurrent(), state, 'still in the recovery');
      assert.equal(ctl.getDebugState().isBusy, true);
      return action.time;
    };
    for (const [weaponType, kind, state] of [['bow', 'bowQuick', 'bowQuick'], ['sword', 'swordCombo', null]]) {
      // in a hop (the bow's hop combo fires its shots there)
      const air = await liveController(rigId, bodyName);
      air.ctl.setEquipmentContext({ weaponType, equipped: true, summon: true });
      air.step(0.5);
      assert.equal(air.ctl.launchBowHop(), true);
      air.step(0.1);
      assert.equal(air.ctl.HandleCombat(kind, { speed: 1 }), true, `${kind} in the air`);
      air.step(2 / 60);
      const played = state || air.ctl.getCurrent();
      assert.equal(air.ctl.requestBlink(T), false, `${kind}: not before its cancel point`);
      const at = toCancel(air, played);
      assert.equal(air.ctl.getAirState().jumping, true, 'still in the air there');
      assert.equal(air.ctl.requestBlink(T), true, `${kind}: from its cancel point on (${at.toFixed(2)} s)`);
      assert.ok(air.cues.some((c) => c.type === 'hit'), `${kind}: its hit had landed before the cut`);
      air.step(T + 2 / 60);
      assert.equal(air.ctl.getDebugState().isBusy, false, 'free after the blink');
      assert.match(air.ctl.getCurrent(), /^(jumpLoop|fallLoop)$/, `in the jump's airborne pose (${air.ctl.getCurrent()})`);
      assert.equal(air.ctl.getComboState?.()?.queued ?? false, false, 'nothing queued behind the cut');
      let landed = false;
      air.step(2.5, () => { if (air.holder.position.y === 0) landed = true; });
      assert.ok(landed, 'lands');
      air.step(0.6);
      assert.equal(air.ctl.getDebugState().jumpPhase, null); assert.equal(air.ctl.getDebugState().isBusy, false);
      // the same strike on the ground, standing still (owner 2026-11-29: "Also on the ground"): the same rule
      const ground = await liveController(rigId, bodyName);
      // the world's hook (the Phantom Blade's, the bow combo's) is asked first: it still sees the strike on screen
      const asked = [];
      ground.ctl.setDodgeCancel(() => { asked.push({ busy: ground.ctl.getDebugState().isBusy, state: ground.ctl.getCurrent() }); return false; });
      ground.ctl.setEquipmentContext({ weaponType, equipped: true, summon: true });
      ground.step(0.5);
      assert.equal(ground.ctl.HandleCombat(kind, { speed: 1 }), true);
      ground.step(2 / 60);
      const onGround = state || ground.ctl.getCurrent();
      assert.equal(ground.ctl.requestBlink(T), false, `${kind}: on the ground, not before its cancel point`);
      assert.equal(ground.cues.some((c) => c.type === 'hit') && kind !== 'bowQuick', false, 'refused before the hit: the strike goes on');
      assert.equal(ground.ctl.getCurrent(), onGround, 'the strike plays on');
      toCancel(ground, onGround);
      assert.ok(ground.cues.some((c) => c.type === 'hit'), `${kind}: on the ground its hit lands before the cancel point`);
      asked.length = 0;
      assert.equal(ground.ctl.requestBlink(T), true, `${kind}: on the ground, from its cancel point on`);
      assert.deepEqual(asked, [{ busy: true, state: onGround }], 'the hook was asked once, first, with the strike still on screen');
      assert.equal(ground.ctl.requestBlink(T), false, 'not twice at once');
      ground.step(T + 2 / 60);
      assert.equal(ground.ctl.getDebugState().isBusy, false, 'free after the blink');
      assert.notEqual(ground.ctl.getCurrent(), onGround, `out of the strike's pose (${ground.ctl.getCurrent()})`);
      assert.equal(ground.ctl.HandleCombat(kind, { speed: 1 }), true, 'and the next strike starts');
    }
  });

  test(`${bodyName}: a queued follow-up does not outlive the dodge that cut its swing; riding and death still refuse`, async () => {
    const { ctl, step, cues } = await liveController(rigId, bodyName);
    ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
    step(0.5);
    assert.equal(ctl.HandleCombat('swordCombo', { speed: 1 }), true);
    step(4 / 60);
    const first = ctl.getCurrent();
    const action = ctl.actions[first]; const cancel = action.getClip().userData.cancel;
    for (let i = 0; i < 120 && action.time < cancel - 1 / 60; i++) step(1 / 60);
    // one frame before the cancel point: still refused
    assert.ok(action.time < cancel);
    assert.equal(ctl.requestBlink(T), false, 'one frame before the cancel point');
    step(1 / 60);
    assert.ok(action.time >= cancel);
    const hitsBefore = cues.filter((c) => c.type === 'hit').length;
    assert.equal(ctl.requestBlink(T), true, 'at the cancel point');
    step(T + 0.6);
    assert.equal(cues.filter((c) => c.type === 'hit').length, hitsBefore, 'the cut swing lands nothing more');
    assert.equal(ctl.getDebugState().isBusy, false);
    // riding or dead: refused whatever the swing
    ctl.setMounted(true);
    assert.equal(ctl.requestBlink(T), false, 'riding');
    ctl.setMounted(false);
    step(1.2);
    ctl.HandleDeath();
    step(0.2);
    assert.equal(ctl.requestBlink(T), false, 'dead');
  });
}

// ---------------------------------------------------------------------------------------------- every weapon's hit

test('every swing and shot lands its hit at or before its cancel point, so a dodge never cuts a strike before it lands', () => {
  // the baked definitions (weapons/weaponComboClips.js): every exported move with a hit
  const moves = [];
  const collect = (value, from) => {
    if (Array.isArray(value)) { value.forEach((v) => collect(v, from)); return; }
    if (!value || typeof value !== 'object') return;
    if (typeof value.name === 'string' && Number.isFinite(value.hit)) { moves.push({ ...value, from }); return; }
    if (Object.isFrozen(value) || Object.getPrototypeOf(value) === Object.prototype) Object.values(value).forEach((v) => collect(v, from));
  };
  for (const [name, value] of Object.entries(comboClips)) if (typeof value !== 'function') collect(value, name);
  const names = new Set(moves.map((m) => m.name));
  for (const expected of ['swordCombo1', 'swordCombo3', 'swordTwoHand1', 'swordCharge', 'swordTripleTier4Hit3', 'daggerLight1', 'daggerStab',
    'daggerCharge', 'bowCombo1', 'bowQuick', 'bowRelease']) {
    assert.ok(names.has(expected), `${expected} is among the checked moves (${moves.length} in all)`);
  }
  for (const move of moves) {
    if (!Number.isFinite(move.cancel)) continue; // no cancel point: the whole clip plays (the cut is at its end)
    assert.ok(move.cancel >= move.hit, `${move.from} ${move.name}: hit ${move.hit} s, cancel ${move.cancel} s`);
  }
  // the shipped clip pack (public/models/animations/weapons/manifest.json), both bodies
  const pack = JSON.parse(read('public/models/animations/weapons/manifest.json'));
  let checked = 0;
  for (const [rig, body] of Object.entries(pack.bodies)) {
    for (const [state, entry] of Object.entries(body.clips)) {
      if (!Number.isFinite(entry.hit) || !Number.isFinite(entry.cancel)) continue;
      checked += 1;
      assert.ok(entry.cancel >= entry.hit, `${rig} ${state}: hit ${entry.hit} s, cancel ${entry.cancel} s`);
    }
  }
  assert.ok(checked >= 40, `${checked} pack clips checked`);
});

// ---------------------------------------------------------------------------------------------- the wiring

test('the controller: the jump\'s own pose does not refuse a blink; the roll and the old dodge clips stay ground moves', () => {
  const source = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
  const blink = source.slice(source.indexOf('const requestBlink = (seconds = 0) => {'), source.indexOf('const requestJump='));
  assert.ok(blink.length > 400);
  assert.doesNotMatch(blink, /if \(jumpAir\(\)\) return false/, 'the blink is no longer refused in the jump\'s air');
  assert.match(blink, /const fromJump = isBusy && now\(\) >= blinkBusyUntil && \(jumpAir\(\) \|\| jumpPhase === 'landing'\) && JUMP_BUSY_POSES\.has\(currentState\);\s*if \(fromJump\) \{ isBusy = false; busyResetAt = 0; \}/);
  assert.match(blink, /if \(jumpPhase === 'landing'\) \{ jumpPhase = null; jumpPhaseSeconds = 0; \}/);
  assert.match(blink, /blinkBusyUntil = busyResetAt;/);
  // the recovery cut is every dodge's (owner 2026-11-29: "Also on the ground"): it lives in the hook's call, after the
  // world's hooks, so the blink's request keeps its two lines (tests/game3d-blink-dodge.test.mjs pins them)
  assert.doesNotMatch(blink, /cutsAirRecovery|jumpAir\(\) && !!swingNow/, 'no air-only recovery rule left');
  assert.match(source, /const dodgeCancel = \(\) => \{\s*const ended = worldDodgeCancel \? !!worldDodgeCancel\(\) : false;\s*const swing = comboAction\(\);\s*if \(isBusy && swing && swing\.time >= comboCancelAt\(currentState\)\) \{/,
    'the world\'s hook first, then the cut from the cancel point on');
  assert.match(source, /setDodgeCancel: \(fn\) => \{ worldDodgeCancel = typeof fn === 'function' \? fn : null; \},/);
  assert.match(blink, /if \(dodgeCancel && !isDead && !isMounted\) dodgeCancel\(\);\s*if \(isDead \|\| isMounted \|\| isSwimming \|\| isGliding \|\| isFalling \|\| isBusy\) return false;\s*if \(cutsHeldSwing \|\| dodgeCutRecovery\) handleMovement\(lastMovement\);/);
  assert.match(source, /const JUMP_BUSY_POSES=new Set\(\[\.\.\.JUMP_POSES,'airJump'\]\);/);
  const special = source.slice(source.indexOf('const startSpecialMove = ('), source.indexOf('const requestDodge'));
  assert.match(special, /if \(jumpAir\(\)\) return false;/, 'the roll and the eight-way clips: not in the air');
});

test('GameWorld3D: in the jump\'s air the blink is planned at the feet\'s height through the world\'s own mover', () => {
  const world3d = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world3d, /import \{ airBlinkFlight, planAirBlink \} from '\.\/player\/airBlinkDodge\.mjs';/);
  // the probe: the same mover as the ground's blink (walls, rails, bounds, and in the jump's air the reach rule)
  assert.match(world3d, /const blinkAirProbe = \(from, to\) => \{\s*blinkProbe\.position\.set\(from\.x, from\.y, from\.z\);\s*moveWorldActor\(blinkProbe, to\.x - from\.x, to\.z - from\.z, false\);\s*return \{ x: blinkProbe\.position\.x, z: blinkProbe\.position\.z,\s*ground: mapReady \? blinkGroundAt\(blinkProbe\.position\) : from\.y \};/);
  assert.match(world3d, /const model=actor;[\s\S]*const jumpReach=playerAnim\?\.getJumpReach\?\.\(\);[\s\S]{0,500}jumpMoveBlocked\(\{aheadGroundY:ahead,takeoffY:jumpReach\.takeoffY,feetY:model\.position\.y\}\)/,
    'the mover applies the reach rule to whatever it moves, the probe at its own height included');
  const start = world3d.slice(world3d.indexOf('const startBlinkDodge = (tap) => {'), world3d.indexOf('// Click-to-move: a Settings option'));
  // the flight is read after the dodge is granted (the dodge hook may have moved the hero) and from where they are
  assert.match(start, /requestBlink\?\.\(BLINK_DODGE\.vanishSeconds\)[\s\S]*const from = \{ x: model\.position\.x, y: model\.position\.y, z: model\.position\.z \};[\s\S]*const flight = airBlinkFlight\(playerAnim\?\.getAirState\?\.\(\), from, BLINK_DODGE\.vanishSeconds\);/);
  assert.match(start, /const landing = flight\s*\? planAirBlink\(\{ from, dir: blinkDirectionVector\(facingYaw, tap\.direction\),\s*distance: blinkTravelLocked \? 0 : BLINK_DODGE\.distance, heights: flight, probe: blinkAirProbe \}\)\s*: planBlinkDestination\(\{ from, dir: blinkDirectionVector\(facingYaw, tap\.direction\),/);
  // the same costs, effect and travel as the ground's blink: one path after the landing spot is known
  assert.equal(start.match(/spendCombatResource\('dodge'\);/g).length, 1);
  assert.equal(start.match(/blinkDodge\.start\(\{ from, to: landing \}\);/g).length, 1);
  // the blink in flight moves the hero as before; the jump's height step after it keeps the body's height
  assert.match(world3d, /const blinkStep = blinkDodge\.update\(delta\);\s*if \(blinkStep\) \{\s*model\.position\.set\(blinkStep\.x, blinkStep\.y, blinkStep\.z\);/);
  // unseen for the whole travel: the bow combo's sequence ends on a dodge, and its runtime then shows the body
  assert.match(world3d, /if \(blinkStep\.done\) model\.visible = true;\s*(?:\/\/[^\n]*\n\s*)*else model\.visible = false;/);
  assert.ok(world3d.indexOf('const blinkStep = blinkDodge.update(delta);') < world3d.indexOf('// Glue player feet to terrain, then let the manual controller add jump/roll offsets.'),
    'the blink moves the hero before the ground glue and the jump\'s height step');
});
