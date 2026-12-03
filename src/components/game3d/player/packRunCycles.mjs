// The bow's and daggers' slow walk and jog from the retargeted Archer and Dagger packs (owner 2026-12-02: "Use the new
// animation packs for slower movement and jogging, and retain the existing running animations at full speed").
// docs/game3d/UNREAL_COMBOS_20261201.md, slice 5.
//
// The packs' combat-ready walk and run loops, four ways, under their own states (bowPackWalk*, bowPackRun*,
// daggerPackWalk*, daggerPackRun*): the controller picks them, or the bow's and daggers' own walk and run, by the
// hero's measured speed (LunaDashboardPlayerController packGaitTier). Each loop is made to fit the game's gaits
// (player/fusedLocomotionSync.js):
// - in place: the hips' travel over the ground is taken out;
// - it starts on the left foot's touchdown, as every gait loop does, so a change of gait or direction carries the stride on;
// - it carries its planted feet's speed (userData.speed, the model's own units per second), so the game plays it at the
//   ground speed within a human cadence.
// They are the same packs as the combos', so the bow and the daggers sit in the hands as they do in every attack.
//
// loadPackRunCycles(model) -> { [state]: AnimationClip }, for the player controller (setPackGaitClips).
import * as THREE from 'three';
import { loadUnrealAnimation } from './unrealAnimationPack.mjs';

const DIRS = Object.freeze({ '': 'F_0', Back: 'B_180', Left: 'F_L_90', Right: 'F_R_90' });
const gaitStates = (prefix, pack, gait) => Object.fromEntries(Object.entries(DIRS)
  .map(([suffix, dir]) => [`${prefix}Pack${gait}${suffix}`, Object.freeze({ pack, dir, gait })]));

export const PACK_RUN_CYCLES = Object.freeze({
  enabled: true,
  // the rate each loop is resampled at
  fps: 60,
  // a foot is planted while it is within this height of its lowest (model units)
  plantedHeight: 0.025,
  // the loops, by the controller's states (the catalog names are looked up: see packRunClipName)
  states: Object.freeze({
    ...gaitStates('bow', 'Archer', 'Walk'), ...gaitStates('bow', 'Archer', 'Run'),
    ...gaitStates('dagger', 'Dagger', 'Walk'), ...gaitStates('dagger', 'Dagger', 'Run'),
  }),
});
export const PACK_GAIT_STATES = Object.freeze(Object.keys(PACK_RUN_CYCLES.states));

/**
 * The catalog name of a pack's combat walk or run loop in a direction (montage-map.json clips): the Archer pack's
 * "<Gait>_Combat_<dir>_Loop", the Dagger pack's in-place "<Gait>_Combat_Loop_<dir>".
 */
export function packRunClipName(catalog, pack, dir, gait = 'Run') {
  const clips = catalog?.clips || [];
  const want = pack === 'Archer' ? new RegExp(`_AS_${gait}_Combat_${dir}_Loop_Seq$`) : new RegExp(`_AS_${gait}_Combat_Loop_${dir}_Seq$`);
  const found = clips.filter((c) => c.pack === pack && want.test(c.name));
  // the Dagger pack has root-motion and in-place takes: the in-place one
  return (found.find((c) => /_02_IP_/.test(c.name)) || found[0])?.name || null;
}

const HIPS_TRACK = /Hips\.position$/;

/**
 * One pack loop fitted to the game's gaits: resampled, starting on the left touchdown, in place, with its planted feet's
 * speed. `model`: the body it plays on (the measurement is in its own units). Returns null when the loop cannot be read.
 */
export function buildRunCycle(source, state, model, { config = PACK_RUN_CYCLES } = {}) {
  const hips = model.getObjectByName('mixamorigHips');
  const leftFoot = model.getObjectByName('mixamorigLeftFoot');
  const rightFoot = model.getObjectByName('mixamorigRightFoot');
  if (!source || !hips || !leftFoot || !rightFoot || !(source.duration > 0)) return null;
  const duration = source.duration;
  const n = Math.max(8, Math.round(duration * config.fps));
  const dt = duration / n;
  // sample the source once: hips and feet in the model's own space
  const mixer = new THREE.AnimationMixer(model);
  const action = mixer.clipAction(source);
  action.play();
  const inv = new THREE.Matrix4();
  const at = (bone) => bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  const H = [], L = [], R = [];
  for (let i = 0; i <= n; i++) {
    mixer.setTime(Math.min(duration - 1e-5, i * dt));
    model.updateMatrixWorld(true);
    inv.copy(model.matrixWorld).invert();
    H.push(at(hips)); L.push(at(leftFoot)); R.push(at(rightFoot));
  }
  action.stop(); mixer.uncacheRoot(model);
  // the hips' drift over the loop (a root-motion take): taken out along the loop
  const drift = new THREE.Vector3(H[n].x - H[0].x, 0, H[n].z - H[0].z);
  const lowL = Math.min(...L.map((p) => p.y)), lowR = Math.min(...R.map((p) => p.y));
  const plantedL = L.map((p) => p.y <= lowL + config.plantedHeight);
  const plantedR = R.map((p) => p.y <= lowR + config.plantedHeight);
  // the left touchdown: the first planted frame after an unplanted one
  let touch = plantedL.findIndex((p, i) => p && !plantedL[(i - 1 + n) % n]);
  if (touch < 0) touch = 0;
  // the planted feet's speed against the hips along the ground: the ground speed the loop walks at (a root-motion take's
  // hips carry it, an in-place take's feet slide back at it; either way the foot moves against the hips at that speed)
  const speeds = [];
  for (const [P, planted] of [[L, plantedL], [R, plantedR]]) {
    for (let i = 1; i <= n; i++) {
      if (!planted[i] || !planted[i - 1]) continue;
      const a = P[i - 1].clone().sub(H[i - 1]);
      const b = P[i].clone().sub(H[i]);
      speeds.push(Math.hypot(b.x - a.x, b.z - a.z) / dt);
    }
  }
  speeds.sort((x, y) => x - y);
  const speed = speeds.length ? speeds[Math.floor(speeds.length / 2)] : null;
  // the loop again, from the touchdown, in place
  const t0 = touch * dt;
  const times = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) times[i] = i * dt;
  const hipsName = source.tracks.find((t) => HIPS_TRACK.test(t.name))?.name;
  const parentInv = new THREE.Matrix4();
  if (hips.parent) { model.updateMatrixWorld(true); parentInv.copy(hips.parent.matrixWorld).invert().multiply(model.matrixWorld); }
  const parentFwd = parentInv.clone().invert();
  const tracks = source.tracks.map((track) => {
    const size = track.getValueSize();
    const interpolant = track.createInterpolant();
    const values = new Float32Array((n + 1) * size);
    for (let i = 0; i <= n; i++) {
      const t = (t0 + i * dt) % duration;
      const v = interpolant.evaluate(t);
      if (track.name === hipsName) {
        // in place: the drift up to that moment taken out, in the hips' parent space
        const p = new THREE.Vector3(v[0], v[1], v[2]).applyMatrix4(parentFwd);
        const share = t / duration;
        p.x -= drift.x * share; p.z -= drift.z * share;
        p.applyMatrix4(parentInv).toArray(values, i * size);
      } else for (let k = 0; k < size; k++) values[i * size + k] = v[k];
    }
    return new track.constructor(track.name, times.slice(), values);
  });
  const clip = new THREE.AnimationClip(state, duration, tracks);
  clip.userData = { generated: 'packRunCycle', sourcePack: `Unreal ${source.userData?.pack || ''} pack run (the weapon in its own arms, as the longbow pack's)`.replace('  ', ' '),
    packRun: true, speed, startsOn: 'leftTouchdown', touchdown: +t0.toFixed(3) };
  return clip;
}

/**
 * Every run loop for a body ({ [state]: AnimationClip }); a loop that cannot be had is left out (that state keeps its
 * current clip). Never throws.
 */
export async function loadPackRunCycles(model, { load = loadUnrealAnimation, catalog = null, config = PACK_RUN_CYCLES } = {}) {
  if (!model || !config.enabled) return {};
  let cat = catalog;
  try { if (!cat) cat = await (await globalThis.fetch('/models/animations/unreal-retargeted/montage-map.json')).json(); }
  catch { return {}; }
  const out = {};
  for (const [state, { pack, dir, gait }] of Object.entries(config.states)) {
    try {
      const name = packRunClipName(cat, pack, dir, gait);
      const source = name ? await load(model, pack, name) : null;
      if (source) source.userData = { ...(source.userData || {}), pack };
      const clip = source ? buildRunCycle(source, state, model, { config }) : null;
      if (clip && clip.userData.speed > 0) out[state] = clip;
    } catch (error) {
      globalThis.console?.warn?.(`[runs] ${state} unavailable:`, error?.message || error);
    }
  }
  return out;
}
