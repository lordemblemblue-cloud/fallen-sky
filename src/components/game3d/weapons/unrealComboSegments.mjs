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
  speed: Object.freeze({ bowGround: 1.2, bowAir: 1.25, daggerAir: 1.2, phantom: 1, bowSkill: 1.2, daggerSkill: 1.2, launch: 1.1, slam: 1 }),
  // share of each segment's own hip travel the body follows (0: in place); a segment may scale its own further
  // (`rootScale`: the long dashes of a few skill moves)
  rootMotionScale: 1,
  // the hang of an air step: its start sets the vertical speed to this pop (m/s), and gravity is this share of the jump's
  // while it plays, so a chain of air steps holds the hero up about where it began
  airHang: Object.freeze({ pop: 1.5, gravityScale: 0.2 }),
  // a slam's dive (owner 2026-12-02, "Back + click"): its start sets the hero's vertical speed to this (m/s, downward), so
  // the hero reaches the ground about when the slam strikes
  slamDive: 22,
  // a dagger segment's cutting arc around its strike, for the ink stroke and the blade trail (seconds before, after)
  sweep: Object.freeze([0.06, 0.08]),
  // the rate each segment is resampled at
  fps: 60,
});

function segment(pack, name, { from = 0, to, hits, cancel, chain, root = 'displace', air = false, rootScale = 1, slam = false }) {
  return Object.freeze({ pack, name, from, to, hits: Object.freeze(hits), cancel, chain, root, air, rootScale, slam });
}
const ULT_D_END = 'Dagger_Animations_Sequence_02_Attack_11_Ultimate_Attack_01_Ultimate_Attack_AS_Speed_Attack_End_Seq';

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

  // ---- skills (slice 2026-12-02; owner: "Rework first slots", the sword's numbers and mastery tiers 1-3, 4-6, 7-9, 10) ----
  // The bow's single-hit skill (Ranged Art 2) and 3-hit skill (Double Shot), and the daggers' (Crushing Blow, Twin Fang),
  // one move per mastery tier (weapons/weaponComboClips.js weaponSkillComboKind). A bow skill's arrow leaves on its
  // segment's release (the world waits for the cue, at most a moment); a dagger skill's cut lands when cast, like the
  // sword's, so its segments start close to their strike. A 3-hit step cancels just after its strike, so the next hit
  // (0.5 s later) cuts straight in.
  // bow, single hit: a planted power shot; a leaping shot; a lunge shot into a back flip; a leap into a diving shot
  bowSingleTier1: segment('Archer', A('07_Skill_Attack', 'Skill_03'), { from: 0.75, to: 1.9, hits: [1.083], cancel: 1.2, chain: 'bowSkill' }),
  bowSingleTier2: segment('Archer', A('07_Skill_Attack', 'Skill_01'), { from: 0.6, to: 1.6, hits: [0.883], cancel: 0.95, chain: 'bowSkill' }),
  bowSingleTier3: segment('Archer', A('07_Skill_Attack', 'Skill_04_Charge_LV3_End'), { to: 1.2, hits: [0.183], cancel: 0.633, chain: 'bowSkill', rootScale: 0.6 }),
  bowSingleTier4: segment('Archer', A('07_Skill_Attack', 'Skill_02'), { from: 0.5, to: 1.9, hits: [1.25], cancel: 1.45, chain: 'bowSkill' }),
  // bow, three hits: three steps of the pack's combos 1, 2, 5 and 4, one shot each
  bowTripleTier1Hit1: segment('Archer', A('01_Combo_Attack_01', 'Combo_Attack_01_02'), { to: 0.8, hits: [0.183], cancel: 0.3, chain: 'bowSkill' }),
  bowTripleTier1Hit2: segment('Archer', A('01_Combo_Attack_01', 'Combo_Attack_01_03'), { from: 0.1, to: 0.9, hits: [0.35], cancel: 0.47, chain: 'bowSkill' }),
  bowTripleTier1Hit3: segment('Archer', A('01_Combo_Attack_01', 'Combo_Attack_01_04'), { to: 1.3, hits: [0.167], cancel: 0.7, chain: 'bowSkill' }),
  bowTripleTier2Hit1: segment('Archer', A('02_Combo_Attack_02', 'Combo_Attack_02_01'), { from: 0.12, to: 0.9, hits: [0.367], cancel: 0.47, chain: 'bowSkill' }),
  bowTripleTier2Hit2: segment('Archer', A('02_Combo_Attack_02', 'Combo_Attack_02_02'), { from: 0.1, to: 1.0, hits: [0.383], cancel: 0.5, chain: 'bowSkill' }),
  bowTripleTier2Hit3: segment('Archer', A('02_Combo_Attack_02', 'Combo_Attack_02_04'), { to: 1.3, hits: [0.183], cancel: 0.567, chain: 'bowSkill' }),
  bowTripleTier3Hit1: segment('Archer', A('05_Combo_Attack_05', 'Combo_Attack_05_01'), { to: 0.8, hits: [0.233], cancel: 0.33, chain: 'bowSkill' }),
  bowTripleTier3Hit2: segment('Archer', A('05_Combo_Attack_05', 'Combo_Attack_05_02'), { from: 0.05, to: 0.9, hits: [0.25], cancel: 0.37, chain: 'bowSkill' }),
  bowTripleTier3Hit3: segment('Archer', A('05_Combo_Attack_05', 'Combo_Attack_05_03'), { to: 1.3, hits: [0.183], cancel: 0.5, chain: 'bowSkill' }),
  bowTripleTier4Hit1: segment('Archer', A('04_Combo_Attack_04', 'Combo_Attack_04_01'), { from: 0.12, to: 1.0, hits: [0.417], cancel: 0.53, chain: 'bowSkill' }),
  bowTripleTier4Hit2: segment('Archer', A('04_Combo_Attack_04', 'Combo_Attack_04_02'), { from: 0.2, to: 1.0, hits: [0.467], cancel: 0.58, chain: 'bowSkill' }),
  bowTripleTier4Hit3: segment('Archer', A('04_Combo_Attack_04', 'Combo_Attack_04_03'), { to: 1.6, hits: [0.25], cancel: 1.084, chain: 'bowSkill', rootScale: 0.6 }),
  // daggers, single hit: a planted double cut; a lunging flurry; a dive roll into a strike; the speed attack's finisher
  daggerSingleTier1: segment('Dagger', D('09_Skill_Attack', 'Skill_04_End'), { to: 0.767, hits: [0.1, 0.3], cancel: 0.517, chain: 'daggerSkill' }),
  daggerSingleTier2: segment('Dagger', D('09_Skill_Attack', 'Skill_02'), { from: 0.1, to: 1.2, hits: [0.217, 0.383, 0.55, 0.8], cancel: 0.884, chain: 'daggerSkill', rootScale: 0.5 }),
  daggerSingleTier3: segment('Dagger', D('09_Skill_Attack', 'Skill_03_End'), { from: 0.05, to: 0.9, hits: [0.217], cancel: 0.283, chain: 'daggerSkill' }),
  daggerSingleTier4: segment('Dagger', ULT_D_END, { from: 0.12, to: 1.183, hits: [0.3], cancel: 0.367, chain: 'daggerSkill' }),
  // daggers, three hits: the pack's slash waves, then three steps of its combos 3, 4 and 5
  daggerTripleTier1Hit1: segment('Dagger', D('06_Combo_Attack_Wave', 'Combo_Attack_Wave_01'), { to: 0.7, hits: [0.117], cancel: 0.2, chain: 'daggerSkill' }),
  daggerTripleTier1Hit2: segment('Dagger', D('06_Combo_Attack_Wave', 'Combo_Attack_Wave_02'), { to: 0.7, hits: [0.1], cancel: 0.2, chain: 'daggerSkill' }),
  daggerTripleTier1Hit3: segment('Dagger', D('06_Combo_Attack_Wave', 'Combo_Attack_Wave_03'), { to: 1.0, hits: [0.117], cancel: 0.2, chain: 'daggerSkill' }),
  daggerTripleTier2Hit1: segment('Dagger', D('03_Combo_Attack_03', 'Combo_Attack_03_01'), { from: 0.05, to: 0.8, hits: [0.217], cancel: 0.33, chain: 'daggerSkill' }),
  daggerTripleTier2Hit2: segment('Dagger', D('03_Combo_Attack_03', 'Combo_Attack_03_02'), { from: 0.28, to: 1.0, hits: [0.45], cancel: 0.55, chain: 'daggerSkill' }),
  daggerTripleTier2Hit3: segment('Dagger', D('03_Combo_Attack_03', 'Combo_Attack_03_04'), { from: 0.25, to: 1.3, hits: [0.433], cancel: 0.617, chain: 'daggerSkill', rootScale: 0.5 }),
  daggerTripleTier3Hit1: segment('Dagger', D('04_Combo_Attack_04', 'Combo_Attack_04_01'), { from: 0.02, to: 0.8, hits: [0.183], cancel: 0.267, chain: 'daggerSkill' }),
  daggerTripleTier3Hit2: segment('Dagger', D('04_Combo_Attack_04', 'Combo_Attack_04_02'), { from: 0.15, to: 0.9, hits: [0.35], cancel: 0.42, chain: 'daggerSkill' }),
  daggerTripleTier3Hit3: segment('Dagger', D('04_Combo_Attack_04', 'Combo_Attack_04_03'), { from: 0.05, to: 1.5, hits: [0.2, 0.45, 0.8], cancel: 0.934, chain: 'daggerSkill' }),
  daggerTripleTier4Hit1: segment('Dagger', D('05_Combo_Attack_05', 'Combo_Attack_05_02'), { from: 0.2, to: 0.9, hits: [0.383], cancel: 0.45, chain: 'daggerSkill' }),
  daggerTripleTier4Hit2: segment('Dagger', D('05_Combo_Attack_05', 'Combo_Attack_05_03'), { from: 0.1, to: 0.9, hits: [0.267], cancel: 0.38, chain: 'daggerSkill' }),
  daggerTripleTier4Hit3: segment('Dagger', D('05_Combo_Attack_05', 'Combo_Attack_05_04'), { from: 0.1, to: 1.4, hits: [0.267, 0.517], cancel: 0.6, chain: 'daggerSkill' }),

  // ---- launch and slam (slice 2026-12-02; owner "Back + click": hold S and left click on the ground to launch, in the
  // air to slam; combat/airJuggle.mjs moves the enemy) ----
  // the launchers: a grounded rising shot (bow) and an uppercut (daggers); the enemy goes up on the strike
  bowLaunch: segment('Archer', A('14_Attack_Up', 'Attack_Up_01'), { to: 1.2, hits: [0.183], cancel: 0.433, chain: 'launch' }),
  daggerLaunch: segment('Dagger', D('15_Attack_Up', 'Attack_Up_01'), { to: 1.2, hits: [0.3], cancel: 0.433, chain: 'launch' }),
  // the slams: the packs' air-to-floor impact; the hero dives (slamDive) and strikes about as the ground is reached
  bowSlam: segment('Archer', A('11_Attack_Air_to_Floor_01', 'Attack_Air_to_Floor_01_End'), { to: 1.1, hits: [0.083], cancel: 0.45, chain: 'slam', slam: true }),
  daggerSlam: segment('Dagger', D('12_Attack_Air_to_Floor_01', 'Attack_Air_to_Floor_01_End'), { to: 1.0, hits: [0.05], cancel: 0.4, chain: 'slam', slam: true }),
});

// The chains a left click walks through, step by step (the player controller's combo kinds).
export const UNREAL_COMBO_CHAINS = Object.freeze({
  bowGround: Object.freeze(['bowGround1', 'bowGround2', 'bowGround3', 'bowGround4']),
  bowAir: Object.freeze(['bowAir1', 'bowAir2', 'bowAir3', 'bowAir4']),
  daggerAir: Object.freeze(['daggerAir1', 'daggerAir2', 'daggerAir3', 'daggerAir4']),
  // launch and slam, one step each
  bowLaunch: Object.freeze(['bowLaunch']),
  daggerLaunch: Object.freeze(['daggerLaunch']),
  bowSlam: Object.freeze(['bowSlam']),
  daggerSlam: Object.freeze(['daggerSlam']),
  // the skills: one kind per weapon, skill and mastery tier (a single hit is one step; a 3-hit skill's hits are its steps)
  ...Object.fromEntries([1, 2, 3, 4].flatMap((tier) => [
    [`bowSingleTier${tier}`, Object.freeze([`bowSingleTier${tier}`])],
    [`bowTripleTier${tier}`, Object.freeze([1, 2, 3].map((hit) => `bowTripleTier${tier}Hit${hit}`))],
    [`daggerSingleTier${tier}`, Object.freeze([`daggerSingleTier${tier}`])],
    [`daggerTripleTier${tier}`, Object.freeze([1, 2, 3].map((hit) => `daggerTripleTier${tier}Hit${hit}`))],
  ])),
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
      x[i] = (p.x - x0) * config.rootMotionScale * (seg.rootScale ?? 1);
      z[i] = (p.z - z0) * config.rootMotionScale * (seg.rootScale ?? 1);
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
    ...(seg.slam ? { airSlam: { speed: config.slamDive } } : {}),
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
