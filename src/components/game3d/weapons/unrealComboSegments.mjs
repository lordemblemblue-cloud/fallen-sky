// The retargeted Unreal Archer and Dagger packs' attacks as combo segments (owner request 2026-12-01: "use those animations
// to make combos ... in-air combos, on the ground combos ... a montage of single animations mixed together"; dagger left
// click: "Phantom Blade, new clips"). docs/game3d/UNREAL_COMBOS_20261201.md.
//
// A segment is a stretch of one pack clip, played as one combo step:
// - its strike or release moments (`hits`) and its cancel point were measured from the motion itself on both fused bodies
//   (the hands' speed relative to the hips; the bow hand's draw and release) and checked on contact sheets;
// - it plays in place: the hips' travel is taken out of the clip and handed to the world as root motion
//   (userData.rootMotion), so a lunge, a roll or an aerial drift moves the body through its own collision.
//   Phantom Blade's cuts keep the hero where its own spacing rules put them (`root: 'lock'`).
//
// loadUnrealComboSegments(model) -> { [state]: AnimationClip }, for the weapon combo binder (setAuthoredClips).
import * as THREE from 'three';
import { loadUnrealAnimation } from '../player/unrealAnimationPack.mjs';

const A = (folder, part) => `Archer_Animation_Sequence_02_Attack_${folder}_AS_${part}_Seq`;
const D = (folder, part) => `Dagger_Animations_Sequence_02_Attack_${folder}_AS_${part}_Seq`;

// The presentation values, in one place. Defaults chosen for this build (not the owner's numbers yet): the packs' moves
// played a little faster than authored, the body's travel as authored, and a short lift on each air step so the hero
// hangs in the air while comboing.
export const UNREAL_COMBOS = Object.freeze({
  enabled: true,
  // time scale of each chain's segments (on top of the attack-speed stat); Phantom Blade fits its own
  speed: Object.freeze({ bowGround: 1.2, bowAir: 1.25, daggerAir: 1.2, phantom: 1 }),
  // share of each segment's own hip travel the body follows (0: in place)
  rootMotionScale: 1,
  // the hang of an air step: its start stops the fall with this upward speed (m/s), and gravity is this share of the jump's
  // while it plays, so a chain of air steps holds the hero up about where it began
  airHang: Object.freeze({ pop: 1.5, gravityScale: 0.2 }),
  // a dagger segment's cutting arc around its strike, for the ink stroke and the blade trail (seconds before, after)
  sweep: Object.freeze([0.06, 0.08]),
  // the rate each segment is resampled at
  fps: 60,
});

function segment(pack, name, { from = 0, to, hits, cancel, chain, root = 'displace', air = false }) {
  return Object.freeze({ pack, name, from, to, hits: Object.freeze(hits), cancel, chain, root, air });
}

// Times are in the source clip's seconds. Measured 2026-12-01 on both bodies (the cancel: the later of the two).
export const UNREAL_COMBO_SEGMENTS = Object.freeze({
  // the bow on the ground: the pack's combo 3 in order (a lunge shot, a jumping shot, a dive roll, a flip into a jump shot)
  bowGround1: segment('Archer', A('03_Combo_Attack_03', 'Combo_Attack_03_01'), { to: 1.0, hits: [0.25], cancel: 0.567, chain: 'bowGround' }),
  bowGround2: segment('Archer', A('03_Combo_Attack_03', 'Combo_Attack_03_02'), { to: 1.3, hits: [0.083, 0.3, 0.717], cancel: 0.9, chain: 'bowGround' }),
  bowGround3: segment('Archer', A('03_Combo_Attack_03', 'Combo_Attack_03_03'), { to: 1.2, hits: [0.167], cancel: 0.717, chain: 'bowGround' }),
  bowGround4: segment('Archer', A('03_Combo_Attack_03', 'Combo_Attack_03_04'), { to: 1.6, hits: [0.167, 1.25], cancel: 1.35, chain: 'bowGround' }),
  // the bow in the air: the pack's air combo, four aerial spin shots
  bowAir1: segment('Archer', A('08_Combo_Attack_Air', 'Combo_Attack_Air_01'), { to: 1.15, hits: [0.467], cancel: 0.817, chain: 'bowAir', air: true }),
  bowAir2: segment('Archer', A('08_Combo_Attack_Air', 'Combo_Attack_Air_02'), { to: 1.4, hits: [0.633], cancel: 1.05, chain: 'bowAir', air: true }),
  bowAir3: segment('Archer', A('08_Combo_Attack_Air', 'Combo_Attack_Air_03'), { to: 1.267, hits: [0.55, 0.683], cancel: 0.95, chain: 'bowAir', air: true }),
  bowAir4: segment('Archer', A('08_Combo_Attack_Air', 'Combo_Attack_Air_04'), { to: 1.683, hits: [0.733], cancel: 1.317, chain: 'bowAir', air: true }),
  // daggers in the air: the pack's air combo, aerial slashes into the somersault finisher
  daggerAir1: segment('Dagger', D('07_Combo_Attack_Air', 'Combo_Attack_Air_01'), { to: 0.933, hits: [0.3], cancel: 0.367, chain: 'daggerAir', air: true }),
  daggerAir2: segment('Dagger', D('07_Combo_Attack_Air', 'Combo_Attack_Air_02'), { to: 0.933, hits: [0.283], cancel: 0.35, chain: 'daggerAir', air: true }),
  daggerAir3: segment('Dagger', D('07_Combo_Attack_Air', 'Combo_Attack_Air_03'), { to: 1.017, hits: [0.233, 0.467, 0.633], cancel: 0.85, chain: 'daggerAir', air: true }),
  daggerAir4: segment('Dagger', D('07_Combo_Attack_Air', 'Combo_Attack_Air_04'), { to: 1.3, hits: [0.283, 0.55, 0.85], cancel: 1.3, chain: 'daggerAir', air: true }),
  // Phantom Blade's six frontal cuts (combat/phantomBlade: WEAPON_COMBO_STATES.daggerPhantom) as single strikes cut from the
  // pack's dagger combos 1 and 2; Phantom Blade fits each to its own cadence and keeps its spacing rules
  pbCutLeftToRight: segment('Dagger', D('01_Combo_Attack_01', 'Combo_Attack_01_01'), { to: 0.3, hits: [0.067], cancel: 0.3, chain: 'phantom', root: 'lock' }),
  pbCutRightToLeft: segment('Dagger', D('01_Combo_Attack_01', 'Combo_Attack_01_01'), { from: 0.25, to: 0.65, hits: [0.417], cancel: 0.483, chain: 'phantom', root: 'lock' }),
  pbCutRising: segment('Dagger', D('01_Combo_Attack_01', 'Combo_Attack_01_02'), { to: 0.4, hits: [0.167], cancel: 0.333, chain: 'phantom', root: 'lock' }),
  pbCutFalling: segment('Dagger', D('02_Combo_Attack_02', 'Combo_Attack_02_01'), { from: 0.15, to: 0.5, hits: [0.267], cancel: 0.383, chain: 'phantom', root: 'lock' }),
  pbCrossStrike: segment('Dagger', D('02_Combo_Attack_02', 'Combo_Attack_02_02'), { from: 0.1, to: 0.45, hits: [0.2, 0.35], cancel: 0.45, chain: 'phantom', root: 'lock' }),
  pbThrustsAlternating: segment('Dagger', D('02_Combo_Attack_02', 'Combo_Attack_02_02'), { from: 0.42, to: 0.75, hits: [0.533], cancel: 0.617, chain: 'phantom', root: 'lock' }),
});

// The chains a left click walks through, step by step (the player controller's combo kinds).
export const UNREAL_COMBO_CHAINS = Object.freeze({
  bowGround: Object.freeze(['bowGround1', 'bowGround2', 'bowGround3', 'bowGround4']),
  bowAir: Object.freeze(['bowAir1', 'bowAir2', 'bowAir3', 'bowAir4']),
  daggerAir: Object.freeze(['daggerAir1', 'daggerAir2', 'daggerAir3', 'daggerAir4']),
});

const HIPS_TRACK = /Hips\.position$/;

// The hips' parent frame in the model's own space (a rigid transform for the fused bodies' armature), and its inverse.
export function hipsParentFrame(model) {
  const hips = model?.getObjectByName?.('mixamorigHips') || null;
  const parent = hips?.parent || null;
  if (!parent) return null;
  model.updateMatrixWorld(true);
  const m = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(parent.matrixWorld);
  return { m, mInv: m.clone().invert() };
}

/**
 * One segment as its own clip: every track resampled from `from` to `to` (so none loses its keys), the hips' travel over
 * the ground taken out (the height kept) and returned as root motion in the model's own space, the timing shifted to the
 * segment's start. `frame`: hipsParentFrame(model); without it the clip keeps its travel and has no root motion.
 */
export function buildSegmentClip(source, state, seg, { frame = null, config = UNREAL_COMBOS } = {}) {
  const from = Math.max(0, seg.from || 0);
  const to = Math.min(Number(source.duration) || seg.to, seg.to);
  const n = Math.max(2, Math.round((to - from) * config.fps) + 1);
  const times = new Float32Array(n);
  for (let i = 0; i < n; i++) times[i] = ((to - from) * i) / (n - 1);
  const tracks = source.tracks.map((track) => {
    const size = track.getValueSize();
    const interpolant = track.createInterpolant();
    const values = new Float32Array(n * size);
    for (let i = 0; i < n; i++) {
      const v = interpolant.evaluate(from + times[i]);
      for (let k = 0; k < size; k++) values[i * size + k] = v[k];
    }
    return new track.constructor(track.name, times.slice(), values);
  });
  let rootMotion = null;
  const hips = tracks.find((t) => HIPS_TRACK.test(t.name));
  if (hips && frame && seg.root !== 'keep') {
    const p = new THREE.Vector3();
    const x = new Float32Array(n), z = new Float32Array(n);
    let x0 = 0, z0 = 0;
    for (let i = 0; i < n; i++) {
      p.fromArray(hips.values, i * 3).applyMatrix4(frame.m);
      if (i === 0) { x0 = p.x; z0 = p.z; }
      x[i] = (p.x - x0) * config.rootMotionScale;
      z[i] = (p.z - z0) * config.rootMotionScale;
      p.x = x0; p.z = z0; // in place over the segment's first ground spot, the height as authored
      p.applyMatrix4(frame.mInv).toArray(hips.values, i * 3);
    }
    if (seg.root === 'displace') rootMotion = { times: times.slice(), x, z };
  }
  const clip = new THREE.AnimationClip(state, to - from, tracks);
  const hits = seg.hits.map((h) => Math.max(0, h - from));
  const isDagger = seg.pack === 'Dagger';
  const speedKey = seg.chain in config.speed ? seg.chain : null;
  clip.userData = {
    generated: 'unrealComboSegment', authored: true, variant: 'standard', pack: seg.pack, source: seg.name,
    hit: hits[0], hits, cancel: Math.min(clip.duration, Math.max(hits.at(-1), seg.cancel - from)),
    ...(isDagger ? { sweep: [Math.max(0, hits[0] - config.sweep[0]), Math.min(clip.duration, hits[0] + config.sweep[1])] } : {}),
    ...(seg.air ? { airborne: true, airHang: { ...config.airHang } } : {}),
    ...(speedKey ? { speedScale: config.speed[speedKey] } : {}),
    rootMotion,
  };
  return clip;
}

/**
 * Every segment for a fused body ({ [state]: AnimationClip }), each source clip fetched once (the pack's chunks load on
 * demand: player/unrealAnimationPack.mjs). A segment whose clip cannot be had is left out: its chain then keeps the game's
 * own moves (the player controller asks for whole chains). Never throws.
 */
export async function loadUnrealComboSegments(model, { load = loadUnrealAnimation, segments = UNREAL_COMBO_SEGMENTS,
  config = UNREAL_COMBOS } = {}) {
  if (!model || !config.enabled) return {};
  const frame = hipsParentFrame(model);
  const sources = new Map();
  const out = {};
  for (const [state, seg] of Object.entries(segments)) {
    try {
      const key = `${seg.pack}|${seg.name}`;
      if (!sources.has(key)) sources.set(key, Promise.resolve(load(model, seg.pack, seg.name)));
      const source = await sources.get(key);
      if (source) out[state] = buildSegmentClip(source, state, seg, { frame, config });
    } catch (error) {
      globalThis.console?.warn?.(`[combos] segment ${state} unavailable:`, error?.message || error);
    }
  }
  return out;
}
