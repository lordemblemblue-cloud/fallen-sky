// The chain check's page (build.mjs bundles it, check.py drives it): one fused body with the real player controller,
// weapon combo binder, weapon runtime, the authored weapon clips and the Archer pack's segments, stepped at 60 frames a
// second on its own clock and drawn with WebGL. '@game3d/...' is the game's src/components/game3d.
//
//   window.__chain.load('Male' | 'Female')            -> { states, weapons }
//   window.__chain.transition({ from, i, to, j })     -> one cut-in, frame by frame: { sheet (PNG data URL), frames, ... }
//   window.__chain.sequence(['sword', 'bow', ...])     -> basic clicks at the cancel points, the count left to the game
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createLunaDashboardPlayerController } from '@game3d/player/LunaDashboardPlayerController.jsx';
import { createPlayerMovementFallbackClips } from '@game3d/player/playerMovementFallbackClips.js';
import { createWeaponComboBinder } from '@game3d/weapons/weaponComboBinder.js';
import { WEAPON_COMBO_STATES } from '@game3d/weapons/weaponComboClips.js';
import { createPlayerWeaponRuntime } from '@game3d/weapons/playerWeaponRuntime.js';
import { loadWeaponClipPack } from '@game3d/weapons/weaponClipPack.mjs';
import { loadUnrealComboSegments, UNREAL_COMBO_SEGMENTS } from '@game3d/weapons/unrealComboSegments.mjs';
import { createPhantomBladeCombo } from '@game3d/combat/phantomBlade/phantomBladeCombo.mjs';
import { PHANTOM_BLADE, fitTimeScale, phantomPackClip } from '@game3d/combat/phantomBlade/phantomBladeConfig.mjs';

/* global __CHAIN_LABEL__, __CHAIN_HAS_RULE__ */
const DT = 1 / 60;
const W = 300, H = 340;
const BODIES = { Male: 'fused-male-v1', Female: 'fused-female-v1' };
// what the hero holds for each weapon: the family's default models (weapons/playerWeaponSummon.js) and the dagger pair
const WEAPONS = {
  sword: { context: 'sword', equip: (runtime) => runtime.equip('fantasy_sword') },
  bow: { context: 'bow', equip: (runtime) => runtime.equip('violet_bow') },
  daggers: { context: 'dual_blades', equip: (runtime) => runtime.equipDaggers() },
};
const KIND_WEAPON = { swordCombo: 'sword', swordTwoHand: 'sword', bowGround: 'bow', bowQuick: 'bow', bowAir: 'bow',
  daggerPhantom: 'daggers', daggerLight: 'daggers', daggerStab: 'daggers' };
const TRACKED = ['Hips', 'Head', 'RightHand', 'LeftHand', 'RightFoot', 'LeftFoot'];

const clock = (globalThis.__chainClock = { seconds: 0 });
const status = (text) => { const el = document.getElementById('status'); if (el) el.textContent = text; };

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x262b33);
scene.add(new THREE.HemisphereLight(0xffffff, 0x4a505c, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(2.5, 4, 3);
scene.add(sun);
scene.add(new THREE.GridHelper(60, 60, 0x66707e, 0x3a414c));
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 120);

let hero = null;

async function load(bodyName) {
  const rigId = BODIES[bodyName];
  if (!rigId) throw new Error(`unknown body ${bodyName}`);
  status(`loading ${bodyName}`);
  const gltf = await new GLTFLoader().loadAsync(`/models/characters/fused/${bodyName}_Fused_v2.glb`);
  const model = gltf.scene;
  model.animations = gltf.animations;
  model.userData.rigId = rigId;
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((node) => { if (node.isSkinnedMesh) { box.expandByObject(node); node.frustumCulled = false; } });
  model.scale.multiplyScalar(1.7 / (box.max.y - box.min.y));
  const holder = new THREE.Group();
  holder.add(model);
  scene.add(holder);
  holder.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(model);
  const ctl = createLunaDashboardPlayerController({ mixer });
  const native = (name) => model.animations.find((clip) => clip.name === name);
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: native('Stand'), walk: native('Walk'), run: native('Run') });
  const runtime = createPlayerWeaponRuntime({ model, scene, bodyHeight: 1.7 });
  const binder = createWeaponComboBinder({ model, controller: ctl, runtime, bodyHeight: 1.7 });
  // the clips the game plays: the weapon pack edited in Blender, then the Archer pack's segments over it (the Dagger
  // pack's attack clips are on the media host, not in the repository: Phantom Blade plays the weapon pack's cuts here)
  const pack = await loadWeaponClipPack(model);
  const archer = Object.fromEntries(Object.entries(UNREAL_COMBO_SEGMENTS).filter(([, seg]) => seg.pack === 'Archer'));
  const segments = await loadUnrealComboSegments(model, { segments: archer });
  const authored = { ...pack, ...segments };
  if (!binder.setAuthoredClips(authored)) throw new Error('the authored clips were not taken');
  const bones = {};
  model.traverse((node) => { if (node.isBone) for (const name of TRACKED) if (!bones[name] && node.name.endsWith(name)) bones[name] = node; });
  hero = { bodyName, model, holder, mixer, ctl, runtime, binder, bones, held: null, cues: [], frames: [], previous: {},
    input: { moving: false, running: false, direction: 'forward', aiming: false, strafe: true } };
  const weapons = [];
  for (const weapon of Object.keys(WEAPONS)) { if (await hold(weapon)) weapons.push(weapon); step(0.2); }
  await hold('sword');
  step(0.5);
  status(`${bodyName} ready (${__CHAIN_LABEL__})`);
  return { body: bodyName, label: __CHAIN_LABEL__, rule: __CHAIN_HAS_RULE__, weapons,
    authored: Object.keys(authored).length,
    kinds: Object.fromEntries(Object.entries(WEAPON_COMBO_STATES).map(([kind, states]) => [kind, ctl.hasPackCombo(kind) ? states : null])) };
}

// The weapon in the hand, at once (the game's summon melts the old weapon and forms the new one over about a second;
// its effect is not part of this check).
async function hold(weapon) {
  const { runtime, ctl } = hero;
  let ok = true;
  if (hero.held !== weapon) {
    runtime.unequip();
    ok = !!(await WEAPONS[weapon].equip(runtime));
    runtime.setHandClosed(true);
    hero.held = weapon;
  }
  ctl.setEquipmentContext({ weaponType: WEAPONS[weapon].context, equipped: true, summon: true, twoHand: false });
  return ok;
}

const point = new THREE.Vector3();
function step(seconds) {
  const { ctl, mixer, holder, runtime, binder, bones, input } = hero;
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    clock.seconds += DT;
    ctl.updateAnimation(DT);
    mixer.update(DT);
    ctl.lateUpdate(DT);
    runtime.update(DT, { state: ctl.getWeaponState?.() ?? ctl.getCurrent(), aiming: false, drawing: ctl.getBowDrawing?.() ?? null });
    binder.update();
    holder.updateMatrixWorld(true);
    const hits = [];
    for (const cue of ctl.pollComboEvents()) { hero.cues.push({ ...cue, at: clock.seconds }); if (cue.type === 'hit') hits.push(cue.state); }
    const travel = ctl.consumeRootMotion();
    if (travel) { holder.position.x += travel.x; holder.position.z += travel.z; }
    ctl.updateMotion(holder, DT, 0, (dx, dz) => { holder.position.x += dx; holder.position.z += dz; return 0; });
    ctl.updateActionState({ ...input });
    holder.updateMatrixWorld(true);
    const frame = { at: clock.seconds, state: ctl.getCurrent(), hits, speed: {} };
    for (const [name, bone] of Object.entries(bones)) {
      bone.getWorldPosition(point);
      holder.worldToLocal(point);
      if (hero.previous[name]) frame.speed[name] = point.distanceTo(hero.previous[name]) / DT;
      hero.previous[name] = point.clone();
    }
    hero.frames.push(frame);
  }
}

// the action playing a state, read from the mixer (the controller keeps its actions to itself), and its blend weight
const actionOf = (state) => hero.mixer._actions.find((item) => item.getClip().name === state && item.isRunning()) || null;
const weightOf = (state) => actionOf(state)?.getEffectiveWeight() ?? 0;
// on to the cancel point of the swing on screen, where the next press cuts in at once (its clip plays at its own rate)
function toCancel() {
  const swing = hero.ctl.getComboState();
  if (swing) step(Math.max(0, swing.cancel - swing.time) / (actionOf(swing.state)?.getEffectiveTimeScale() || 1) + 1e-3);
}

function draw(sheet, column, row, lines, accent) {
  const { holder } = hero;
  camera.position.set(holder.position.x + 2.5, 1.45, holder.position.z + 3.7);
  camera.lookAt(holder.position.x, 0.98, holder.position.z);
  renderer.render(scene, camera);
  const x = column * W, y = row * H;
  sheet.drawImage(canvas, x, y);
  sheet.fillStyle = 'rgba(16,18,22,0.72)';
  sheet.fillRect(x, y, W, 16 * lines.length + 8);
  sheet.font = '13px system-ui, sans-serif';
  lines.forEach((line, index) => { sheet.fillStyle = index === 0 && accent ? accent : '#efe6d2'; sheet.fillText(line, x + 6, y + 17 + 16 * index); });
  sheet.strokeStyle = '#11141a';
  sheet.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
}

/**
 * One cut-in: `from`'s step i up to its cancel point, the other weapon in the hand, then `to`'s step j.
 * frames: how many frames after the cut are drawn (every `every`-th, each 1/60 s).
 */
async function transition({ from, i = 0, to, j = 0, frames = 12, every = 1, settle = 0.6 } = {}) {
  const { ctl } = hero;
  await hold(KIND_WEAPON[from]);
  step(settle);
  if (!ctl.HandleCombat(from, { speed: 1, combo: false, hitIndex: i })) return { refused: 'outgoing' };
  step(DT);
  toCancel();
  await hold(KIND_WEAPON[to]);
  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = W * (frames + 1);
  sheetCanvas.height = H;
  const sheet = sheetCanvas.getContext('2d');
  const outgoing = WEAPON_COMBO_STATES[from][i], incoming = WEAPON_COMBO_STATES[to][j];
  draw(sheet, 0, 0, [`${outgoing} at its cancel point`, 'the press with the other weapon']);
  const cut = clock.seconds;
  const last = hero.frames.at(-1);
  if (!ctl.HandleCombat(to, { speed: 1, combo: false, hitIndex: j })) return { refused: 'incoming' };
  const timing = ctl.getComboState();
  const rows = [];
  let contactAt = null;
  for (let k = 1; k <= frames * every; k++) {
    step(DT);
    const frame = hero.frames.at(-1);
    const weight = weightOf(incoming);
    if (frame.hits.includes(incoming) && contactAt === null) contactAt = clock.seconds - cut;
    rows.push({ t: +(clock.seconds - cut).toFixed(4), state: frame.state, weight: +weight.toFixed(4), contact: frame.hits.includes(incoming),
      rightHand: +(frame.speed.RightHand || 0).toFixed(2), leftHand: +(frame.speed.LeftHand || 0).toFixed(2),
      hips: +(frame.speed.Hips || 0).toFixed(2), feet: +Math.max(frame.speed.LeftFoot || 0, frame.speed.RightFoot || 0).toFixed(2) });
    if (k % every === 0) {
      const hand = Math.max(frame.speed.RightHand || 0, frame.speed.LeftHand || 0);
      draw(sheet, k / every, 0, [`+${(clock.seconds - cut).toFixed(3)} s  ${frame.hits.includes(incoming) ? 'CONTACT' : ''}`,
        `${incoming} ${(weight * 100).toFixed(0)}%  hand ${hand.toFixed(1)} m/s`], frame.hits.includes(incoming) ? '#ffcf5a' : null);
    }
  }
  // the rest of the swing, for the contact time of a late one
  for (let guard = 0; contactAt === null && guard < 120 && ctl.getComboState()?.state === incoming; guard++) {
    step(DT);
    if (hero.frames.at(-1).hits.includes(incoming)) contactAt = clock.seconds - cut;
  }
  step(1.2);
  const blendEnd = rows.find((row) => row.weight >= 0.999);
  return { label: __CHAIN_LABEL__, body: hero.bodyName, outgoing, incoming, contactAt: contactAt === null ? null : +contactAt.toFixed(4),
    clipHit: timing ? +Number(timing.hit).toFixed(4) : null, blendSeconds: blendEnd ? blendEnd.t : null,
    weightAtContact: rows.find((row) => row.contact)?.weight ?? null,
    peakHand: Math.max(...rows.map((row) => Math.max(row.rightHand, row.leftHand))),
    // the hands' speed on the last frame before the click, then every frame after it
    atCut: { rightHand: +(last.speed.RightHand || 0).toFixed(2), leftHand: +(last.speed.LeftHand || 0).toFixed(2) },
    frames: rows, sheet: sheetCanvas.toDataURL('image/png') };
}

// A basic click with the weapon in hand, as the world sends it: the sword's chain and the bow's quick shot carry no hit
// index (the controller picks the step); a dagger click is a Phantom Blade cut, planned by the game's own combination
// with the carry the controller reports, on the studio's segment at its fitted speed (combat/phantomBlade, no enemy here).
function basicPress(weapon, phantom) {
  const { ctl } = hero;
  if (weapon === 'sword') return ctl.HandleCombat('swordCombo', { speed: 1, combo: false });
  if (weapon === 'bow') return ctl.HandleCombat('bowQuick', { speed: 1, combo: false });
  const at = clock.seconds * 1000;
  const plan = phantom.plan({ at, canPass: false, replacesQueued: !!ctl.getComboState()?.queued, carry: ctl.comboCarryFor('daggerPhantom') ?? null });
  if (plan.action !== 'cut') return false;
  const pack = phantomPackClip(plan.stage, plan.index);
  const cut = pack && ctl.hasPackCombo(pack.kind) ? { ...plan, ...pack } : plan;
  const timing = ctl.getWeaponComboTiming(cut.kind, cut.hitIndex);
  const speed = timing ? fitTimeScale(timing.cancel, PHANTOM_BLADE.timingMs.frontalCut) : 1;
  const accepted = ctl.HandleCombat(cut.kind, { combo: false, hitIndex: cut.hitIndex, speed });
  if (accepted) phantom.commit(plan, at);
  return accepted;
}

/**
 * Basic clicks at the cancel points with the weapon named for each: the game decides the step.
 * Draws each swing at its contact frame.
 */
async function sequence(plan = [], { settle = 1.2 } = {}) {
  const { ctl } = hero;
  const phantom = createPhantomBladeCombo();
  await hold(plan[0]);
  step(settle);
  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = W * plan.length;
  sheetCanvas.height = H;
  const sheet = sheetCanvas.getContext('2d');
  const presses = [];
  for (const [index, weapon] of plan.entries()) {
    await hold(weapon);
    const cuesBefore = hero.cues.length;
    const accepted = basicPress(weapon, phantom);
    step(DT);
    const chain = ctl.getComboChain();
    const combo = ctl.getComboState();
    const state = combo?.state || ctl.getCurrent();
    presses.push({ weapon, accepted, state, chainKind: chain.kind, index: chain.index, step: chain.step });
    // on to the contact frame for the picture, then to the cancel point for the next press
    for (let guard = 0; guard < 200 && ctl.getComboState()?.state === state && !hero.frames.at(-1).hits.includes(state); guard++) step(DT);
    if (weapon === 'daggers' && hero.cues.slice(cuesBefore).some((cue) => cue.type === 'hit')) phantom.noteEvent(clock.seconds * 1000);
    draw(sheet, index, 0, [`click ${index + 1}: ${weapon}`, `${state}  (count ${chain.step})`], '#ffcf5a');
    if (ctl.getComboState()?.state === state) toCancel();
  }
  step(2);
  return { label: __CHAIN_LABEL__, body: hero.bodyName, presses, sheet: sheetCanvas.toDataURL('image/png') };
}

globalThis.__chain = { load, transition, sequence, step: (seconds) => step(seconds), state: () => hero?.ctl.getCurrent() };
status(`chain check page (${__CHAIN_LABEL__}): call __chain.load('Male')`);
