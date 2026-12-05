// The measuring half of the chain check (measure.mjs bundles and runs it under Node): the real player controller and
// weapon combo binder on a fused body with the clips the game plays, stepped at 60 frames a second on its own clock.
// It plays every cut-in between two chains at the outgoing swing's cancel point and records how the hands move.
// '@game3d/...' is the game's src/components/game3d of the checkout being measured.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createLunaDashboardPlayerController } from '@game3d/player/LunaDashboardPlayerController.jsx';
import { createPlayerMovementFallbackClips } from '@game3d/player/playerMovementFallbackClips.js';
import { createWeaponComboBinder } from '@game3d/weapons/weaponComboBinder.js';
import { WEAPON_COMBO_STATES } from '@game3d/weapons/weaponComboClips.js';
import { loadWeaponClipPack } from '@game3d/weapons/weaponClipPack.mjs';
import { loadUnrealComboSegments, UNREAL_COMBO_SEGMENTS } from '@game3d/weapons/unrealComboSegments.mjs';

const DT = 1 / 60;
const BODIES = { Male: 'fused-male-v1', Female: 'fused-female-v1' };
// the chains measured, and the weapon each is swung with (the equipment context the world sends)
const WEAPON = { swordCombo: 'sword', bowGround: 'bow', daggerPhantom: 'dual_blades', daggerLight: 'dual_blades' };
const TRACKED = ['Hips', 'RightHand', 'LeftHand', 'RightFoot', 'LeftFoot'];
const clock = (globalThis.__chainClock = { seconds: 0 });

async function liveHero(publicDir, bodyName) {
  const rigId = BODIES[bodyName];
  const loader = new GLTFLoader();
  // skeleton and clips only: no image decoding under Node
  loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const parse = (path) => {
    const bytes = readFileSync(join(publicDir, path));
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  };
  const gltf = await parse(`models/characters/fused/${bodyName}_Fused_v2.glb`);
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
  const ctl = createLunaDashboardPlayerController({ mixer });
  const native = (name) => model.animations.find((clip) => clip.name === name);
  ctl.bindClips({ ...createPlayerMovementFallbackClips(model), idle: native('Stand'), walk: native('Walk'), run: native('Run') });
  const binder = createWeaponComboBinder({ model, controller: ctl });
  // the weapon pack edited in Blender, then the Archer pack's segments over it, as the world merges them (the Dagger
  // pack's attack clips are on the media host: Phantom Blade plays the weapon pack's cuts here)
  const weaponManifest = JSON.parse(readFileSync(join(publicDir, 'models/animations/weapons/manifest.json'), 'utf8'));
  const pack = await loadWeaponClipPack(model, { readManifest: async () => weaponManifest,
    loadClip: async (url) => (await parse(url.replace(/^\//, ''))).animations?.[0] || null });
  const catalog = JSON.parse(readFileSync(join(publicDir, 'models/animations/unreal-retargeted/montage-map.json'), 'utf8'));
  const chunks = new Map();
  const packClip = async (target, packName, name) => {
    const entry = catalog.clips.find((clip) => clip.name === name && clip.pack === packName);
    const file = `models/animations/unreal-retargeted/${entry.targets[target.userData.rigId].chunk}`;
    if (!chunks.has(file)) chunks.set(file, parse(file).then((data) => data.animations).catch(() => []));
    return (await chunks.get(file)).find((clip) => clip.name === name) || null;
  };
  const archer = Object.fromEntries(Object.entries(UNREAL_COMBO_SEGMENTS).filter(([, seg]) => seg.pack === 'Archer'));
  const segments = await loadUnrealComboSegments(model, { load: packClip, segments: archer });
  if (!binder.setAuthoredClips({ ...pack, ...segments })) throw new Error('the authored clips were not taken');
  const bones = {};
  model.traverse((node) => { if (node.isBone) for (const name of TRACKED) if (!bones[name] && node.name.endsWith(name)) bones[name] = node; });
  const cues = [], frames = [], previous = {};
  const point = new THREE.Vector3();
  const step = (seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      clock.seconds += DT;
      ctl.updateAnimation(DT); mixer.update(DT); ctl.lateUpdate(DT);
      holder.updateMatrixWorld(true);
      for (const cue of ctl.pollComboEvents()) cues.push({ ...cue, at: clock.seconds });
      const travel = ctl.consumeRootMotion();
      if (travel) { holder.position.x += travel.x; holder.position.z += travel.z; }
      ctl.updateMotion(holder, DT, 0, (dx, dz) => { holder.position.x += dx; holder.position.z += dz; return 0; });
      ctl.updateActionState({ moving: false, running: false, direction: 'forward', aiming: false, strafe: true });
      const frame = { at: clock.seconds, speed: {} };
      for (const [name, bone] of Object.entries(bones)) {
        bone.getWorldPosition(point);
        holder.worldToLocal(point);
        if (previous[name]) frame.speed[name] = point.distanceTo(previous[name]) / DT;
        previous[name] = point.clone();
      }
      frames.push(frame);
    }
  };
  const rateOf = (state) => mixer._actions.find((action) => action.getClip().name === state && action.isRunning())?.getEffectiveTimeScale() || 1;
  ctl.setEquipmentContext({ weaponType: 'sword', equipped: true, summon: true });
  step(0.5);
  return { ctl, step, cues, frames, rateOf };
}

/** Every cut-in between the measured chains on one body: [{ body, from, i, to, j, sameWeapon, jump, peak, hips, feet, contact }]. */
async function measureBody(publicDir, bodyName) {
  const { ctl, step, cues, frames, rateOf } = await liveHero(publicDir, bodyName);
  const hold = (weaponType) => ctl.setEquipmentContext({ weaponType, equipped: true, summon: true, twoHand: false });
  const kinds = Object.keys(WEAPON).filter((kind) => ctl.hasPackCombo(kind));
  const rows = [];
  const one = (from, i, to, j) => {
    const row = { body: bodyName, from, i, to, j, out: WEAPON_COMBO_STATES[from][i], in: WEAPON_COMBO_STATES[to][j], sameWeapon: WEAPON[from] === WEAPON[to] };
    hold(WEAPON[from]);
    step(0.5);
    if (!ctl.HandleCombat(from, { speed: 1, combo: false, hitIndex: i })) return rows.push({ ...row, refused: 'outgoing' });
    step(DT);
    const swing = ctl.getComboState();
    step(Math.max(0, swing.cancel - swing.time) / rateOf(swing.state) + 1e-3);
    hold(WEAPON[to]);
    const cut = clock.seconds;
    const cuesBefore = cues.length;
    let last = frames.at(-1);
    if (!ctl.HandleCombat(to, { speed: 1, combo: false, hitIndex: j })) { step(1); return rows.push({ ...row, refused: 'incoming' }); }
    step(0.3);
    const contact = cues.slice(cuesBefore).find((cue) => cue.type === 'hit' && cue.state === row.in);
    let jump = 0, peak = 0, hips = 0, feet = 0;
    for (const frame of frames) {
      if (frame.at <= cut + 1e-6) continue;
      if (frame.at > cut + 0.2 + 1e-6) break;
      for (const hand of ['RightHand', 'LeftHand']) {
        peak = Math.max(peak, frame.speed[hand] || 0);
        jump = Math.max(jump, Math.abs((frame.speed[hand] || 0) - (last.speed[hand] || 0)));
      }
      hips = Math.max(hips, frame.speed.Hips || 0);
      feet = Math.max(feet, frame.speed.LeftFoot || 0, frame.speed.RightFoot || 0);
      last = frame;
    }
    rows.push({ ...row, jump: +jump.toFixed(2), peak: +peak.toFixed(2), hips: +hips.toFixed(2), feet: +feet.toFixed(2),
      contact: contact ? +(contact.at - cut).toFixed(4) : null });
    step(1.2);
  };
  // another weapon: every step into every step; the same weapon: each step into the one after it
  for (const from of kinds) for (const to of kinds) {
    if (WEAPON[from] === WEAPON[to]) continue;
    for (let i = 0; i < WEAPON_COMBO_STATES[from].length; i++) for (let j = 0; j < WEAPON_COMBO_STATES[to].length; j++) one(from, i, to, j);
  }
  for (const kind of kinds) for (let i = 0; i < WEAPON_COMBO_STATES[kind].length; i++) one(kind, i, kind, (i + 1) % WEAPON_COMBO_STATES[kind].length);
  return rows;
}

export async function measure({ publicDir, bodies = Object.keys(BODIES) }) {
  const rows = [];
  for (const body of bodies) rows.push(...await measureBody(publicDir, body));
  return rows;
}
