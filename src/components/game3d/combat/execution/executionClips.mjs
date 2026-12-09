// The execution clips for a fused body (combat/execution/executionRules.mjs; docs/game3d/EXECUTIONS_20261205.md).
// For each move: every Execution candidate of its pack is fetched (one animation chunk, on demand), the one whose hips
// travel least over the ground is kept, cut as one in-place clip with the same tool as the pack combos
// (weapons/unrealComboSegments.mjs buildSegmentClip, root 'lock': the hero stays where the execution began), and its
// strongest blow is found: the measured time when there is one, else the moment the hands move fastest, measured here
// on a copy of the body's bones. Nothing in the approved bow and dagger combos is read or changed.
import * as THREE from 'three';
import { loadUnrealAnimation } from '../../player/unrealAnimationPack.mjs';
import { buildSegmentClip, hipsParentFrame } from '../../weapons/unrealComboSegments.mjs';
import { EXECUTION_MOVES, hipGroundTravel, strongestBlowTime } from './executionRules.mjs';

const HIPS_TRACK = /Hips\.position$/;

// A copy of the skeleton alone (bones, their rest transforms), to play a clip on without touching the hero.
function cloneBones(bone) {
  const copy = new THREE.Bone();
  copy.name = bone.name;
  copy.position.copy(bone.position);
  copy.quaternion.copy(bone.quaternion);
  copy.scale.copy(bone.scale);
  for (const child of bone.children) if (child.isBone) copy.add(cloneBones(child));
  return copy;
}

// The time of the strongest blow in a clip: the faster hand's speed relative to the hips, sampled at 60 fps.
export function measureStrikeSeconds(model, clip, { fps = 60 } = {}) {
  const hips = model?.getObjectByName?.('mixamorigHips');
  if (!hips || !clip) return null;
  const root = new THREE.Group();
  root.add(cloneBones(hips));
  const right = root.getObjectByName('mixamorigRightHand'), left = root.getObjectByName('mixamorigLeftHand');
  const rigHips = root.getObjectByName('mixamorigHips');
  if (!right || !left || !rigHips) return null;
  const mixer = new THREE.AnimationMixer(root);
  try {
    mixer.clipAction(clip).play();
    const times = [], speeds = [];
    const prev = [null, null];
    const p = new THREE.Vector3();
    const steps = Math.max(2, Math.round(clip.duration * fps));
    for (let i = 0; i <= steps; i++) {
      const t = (clip.duration * i) / steps;
      mixer.setTime(t);
      root.updateMatrixWorld(true);
      let speed = 0;
      [right, left].forEach((hand, h) => {
        hand.getWorldPosition(p);
        rigHips.worldToLocal(p);
        if (prev[h]) speed = Math.max(speed, p.distanceTo(prev[h]) * fps);
        prev[h] = p.clone();
      });
      if (i > 0) { times.push(t); speeds.push(speed); }
    }
    return strongestBlowTime(times, speeds);
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
  }
}

/**
 * { clips: { executionBow?, executionDagger? }, timing: { bow?: { duration, strike, source }, dagger?: … } } for a fused
 * body. A move whose clips cannot be had is left out (no execution with that move). Never throws.
 */
export async function loadExecutionClips(model, { load = loadUnrealAnimation, moves = EXECUTION_MOVES, measure = measureStrikeSeconds } = {}) {
  const clips = {}, timing = {};
  if (!model) return { clips, timing };
  const frame = hipsParentFrame(model);
  for (const [move, def] of Object.entries(moves)) {
    try {
      // Separate execution montage: both rigs contain the authored Archer
      // air-to-floor strike. Reuse its release marker without editing the
      // approved normal bow slam or combos. Fall back to the original
      // execution clip if this asset is absent.
      if(move==='bow'&&def.state==='executionBow'){
        const name='Archer_Animation_Sequence_02_Attack_11_Attack_Air_to_Floor_01_AS_Attack_Air_to_Floor_01_End_Seq';
        const aerial=await load(model,'Archer',name);
        if(aerial&&aerial.duration>.083){
          const seg={pack:'Archer',name,from:0,to:aerial.duration,hits:[.083],cancel:aerial.duration,chain:'execution',root:'lock',air:false,rootScale:1,slam:false};
          const clip=buildSegmentClip(aerial,def.state,seg,{frame});
          // Add a short held airborne anticipation pose before the authored
          // down-shot release. This makes the teleport/lift readable.
          const anticipation=.30;
          for(const track of clip.tracks){
            const size=track.getValueSize(),times=new Float32Array(track.times.length+1),values=new Float32Array(track.values.length+size);
            values.set(track.values.slice(0,size),0);values.set(track.values,size);
            for(let i=0;i<track.times.length;i++)times[i+1]=track.times[i]+anticipation;
            track.times=times;track.values=values;
          }
          clip.duration+=anticipation;
          const strike=anticipation+.083;
          clip.userData={...clip.userData,generated:'execution',execution:'bow',hit:strike,hits:[strike],cancel:clip.duration};
          clips[def.state]=clip;
          timing[move]={duration:clip.duration,strike,source:'authored bow slam release marker with execution anticipation',clip:name};
          continue;
        }
      }
      const sources = (await Promise.all(def.candidates.map(async (name) => {
        const clip = await load(model, def.pack, name);
        if (!clip) return null;
        const hips = clip.tracks.find((t) => HIPS_TRACK.test(t.name));
        return { name, clip, travel: hipGroundTravel(hips?.values) };
      }))).filter(Boolean);
      if (!sources.length) continue;
      // the least travel; on a tie the earlier candidate
      const chosen = sources.reduce((a, b) => (b.travel < a.travel - 1e-6 ? b : a));
      const seg = { pack: def.pack, name: chosen.name, from: 0, to: chosen.clip.duration, hits: [0], cancel: chosen.clip.duration,
        chain: 'execution', root: 'lock', air: false, rootScale: 1, slam: false };
      const clip = buildSegmentClip(chosen.clip, def.state, seg, { frame });
      const measured = def.measuredStrike?.[chosen.name];
      let strike = Number.isFinite(measured) ? measured : null, source = strike !== null ? 'measured offline' : null;
      if (strike === null) { strike = measure(model, clip); source = strike !== null ? 'hand speed in game' : 'fallback'; }
      clip.userData = { ...clip.userData, generated: 'execution', execution: move, hit: strike ?? undefined,
        hits: strike !== null ? [strike] : [], cancel: clip.duration };
      clips[def.state] = clip;
      timing[move] = { duration: clip.duration, strike, source, clip: chosen.name };
    } catch (error) {
      globalThis.console?.warn?.(`[executions] ${move} execution unavailable:`, error?.message || error);
    }
  }
  return { clips, timing };
}
