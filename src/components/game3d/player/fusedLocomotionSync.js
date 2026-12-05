import * as THREE from 'three';

// The fused bodies' Walk and Run are in-place clips whose planted feet move back at `clip.userData.speed`
// (GLB units per second; tools/avatar-motion/retarget-fused.mjs). Playing the clip at
// moveSpeed / (speed * body scale) keeps those feet still on the ground.
//
// Within a human cadence only: Game 3D moves faster than any of these clips (walk 4 m/s, Shift run 9 m/s,
// Ctrl sprint 12 m/s against a ~3.8 m/s motion-captured run), and matching that by playback rate alone spins the
// legs 2.5-3.7x too fast. Past LOCOMOTION_CADENCE.max the step rate stays natural and the extra ground speed
// shows as a longer glide, the same trade the Luna dashboard makes by playing its gaits at their own rate.
export const LOCOMOTION_CADENCE = Object.freeze({ min: 0.75, max: 1.45 });
// Sprint is the mobility pack's run cycle (tools/avatar-motion/mobility-clips.mjs), with its speed measured the same way;
// so are the bow's own walk and run four ways and the aim walks (the longbow pack, each measured along the direction
// it travels), and so are the daggers' and the combat-ready walks and runs; swimForward carries the owner clip's own stroke speed (its hips' travel), so the strokes keep pace with
// the water.
export const LOCOMOTION_STATES = new Set(['walk', 'run', 'sprint', 'swimForward',
  'bowWalk', 'bowWalkBack', 'bowWalkLeft', 'bowWalkRight', 'bowRun', 'bowRunBack', 'bowRunLeft', 'bowRunRight',
  'aimWalkForward', 'aimWalkBackward', 'aimWalkLeft', 'aimWalkRight',
  'daggerWalk', 'daggerWalkBack', 'daggerWalkLeft', 'daggerWalkRight', 'daggerRun', 'daggerRunBack', 'daggerRunLeft', 'daggerRunRight',
  'readyWalk', 'readyWalkBack', 'readyWalkLeft', 'readyWalkRight', 'readyRun', 'readyRunBack', 'readyRunLeft', 'readyRunRight',
  // the Archer and Dagger packs' walk and run loops, the bow's and daggers' slow walk and jog (player/packRunCycles.mjs)
  ...['bow', 'dagger'].flatMap((p) => ['Walk', 'Run'].flatMap((g) => ['', 'Back', 'Left', 'Right'].map((d) => `${p}Pack${g}${d}`)))]);
const scratch = new THREE.Vector3();

export function locomotionTimeScale(clipSpeed, bodyScale, moveSpeed, max = LOCOMOTION_CADENCE.max) {
  if (!(clipSpeed > 0) || !(bodyScale > 0) || !(moveSpeed > 0)) return null;
  return Math.max(LOCOMOTION_CADENCE.min, Math.min(max, moveSpeed / (clipSpeed * bodyScale)));
}
// Swimming strokes may quicken further (owner 2026-12-05: sprint swimming speeds up the swim animation): an arm stroke
// played fast still reads as a stroke, where legs spinning past a human cadence do not.
export const SWIM_STROKE_CADENCE_MAX = 2.2;

// The foot slide (m/s) of a gait clip played for a ground speed: the part of that speed its planted feet cannot cover
// inside LOCOMOTION_CADENCE (0 when they keep pace). The controller picks, of a walk and a run, the one that slides less.
export function strideSlide(clipSpeed, bodyScale, moveSpeed) {
  const scale = locomotionTimeScale(clipSpeed, bodyScale, moveSpeed);
  return scale === null ? null : Math.abs(moveSpeed - scale * clipSpeed * bodyScale);
}

// The walk / run on screen, and the gait the legs keep under a swing or a shot (getGait: those montages play
// over locomotion), step at the ground speed.
export function syncFusedLocomotion(playerAnim, model, moveSpeed) {
  if (!model?.userData?.fusedCharacter || !playerAnim) return null;
  const bodyScale = model.getWorldScale(scratch).y;
  // the ground speed for the controller (the lean into turns)
  playerAnim.setGroundSpeed?.(moveSpeed, bodyScale);
  const states = [...new Set([playerAnim.getCurrent?.(), playerAnim.getGait?.()])].filter((state) => LOCOMOTION_STATES.has(state));
  // the stride follows the speed the body really moves at, when the controller measures it (owner 2026-12-02: blending by
  // actual velocity); the speed asked for otherwise (standing up to speed, or an older controller)
  const measured = playerAnim.getMeasuredSpeed?.();
  const strideSpeed = Number.isFinite(measured) && measured > 0.05 ? measured : moveSpeed;
  let result = null;
  for (const state of states) {
    const action = playerAnim.actions?.[state];
    const scale = locomotionTimeScale(action?.getClip?.()?.userData?.speed, bodyScale, strideSpeed,
      state === 'swimForward' ? SWIM_STROKE_CADENCE_MAX : LOCOMOTION_CADENCE.max);
    if (scale !== null) action.setEffectiveTimeScale(scale);
    result ??= scale;
  }
  return result;
}
