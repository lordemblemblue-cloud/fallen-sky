// Eight-direction locomotion with the body facing forward (owner 2026-11-28, priority): "The character must maintain
// its forward-facing orientation during combat while independently moving in any of the eight directions." "Pressing S
// must NOT cause the character to turn sideways or rotate 180 degrees and walk forward."
//
// The world (GameWorld3D) keeps these apart:
// - movement: the keys are camera-relative and the vector is normalised, so a diagonal is no faster;
// - facing: while the body holds its facing (holdsFacing) it faces the lock-on target, or the camera's forward
//   (the bow: otsAim.mjs applyOTSAimFacing; everything else: faceYaw); it never turns toward the travel;
// - animation: the travel's angle from the body's actual facing (travelAngle) picks the nearest of four directional
//   gaits (createStrafeDirection) and the player controller blends the next one round by that angle (DIAGONAL_BLEND).
// Out of combat with empty hands, not locked on (exploration), the body still turns toward its travel.
import * as THREE from 'three';

export const STRAFE_LOCOMOTION = Object.freeze({
  // how fast the body turns to its facing (per second, frame-rate independent): the same as the bow's camera facing
  // and the lock-on facing
  facingRate: 14,
  // a direction holds this far past the 45 deg line before the next one takes over, so a diagonal held on the line
  // does not flicker between two gaits (the diagonal blend makes both sides of the line the same pose)
  directionHoldRadians: 10 * Math.PI / 180,
});

/**
 * Does the body keep its facing while it moves (strafing), rather than turn toward its travel?
 * Yes while locked on, aiming or drawing the bow, with the bow equipped, with any weapon in hand, or in combat; no while
 * riding, swimming, gliding, in an air move, or walking to a skill's target (the approach faces its target).
 */
export function holdsFacing({ lockedOn = false, aiming = false, bowEquipped = false, weaponInHand = false, inCombat = false,
  mounted = false, swimming = false, gliding = false, airTravel = false, approaching = false } = {}) {
  if (mounted || swimming || gliding || airTravel || approaching) return false;
  return !!(lockedOn || aiming || bowEquipped || weaponInHand || inCombat);
}

/** The travel's angle from the body's facing (both horizontal x/z): 0 straight ahead, + to the body's left (-pi..pi). */
export function travelAngle(move, facing) {
  return Math.atan2(move.x * facing.z - move.z * facing.x, move.x * facing.x + move.z * facing.z);
}

const DIRECTIONS = Object.freeze([['forward', 0], ['left', Math.PI / 2], ['backward', Math.PI], ['right', -Math.PI / 2]]);
const offFrom = (angle, centre) => Math.abs(Math.atan2(Math.sin(angle - centre), Math.cos(angle - centre)));
// An exact diagonal is as near a strafe as forward or backward: it goes to forward / backward (the strafe blended in),
// decided here rather than by rounding.
const TIE = 1e-6;
const score = (angle, [name, centre]) => offFrom(angle, centre) + (name === 'left' || name === 'right' ? TIE : 0);

/**
 * The nearest of the four body-relative directions for a travel angle, held directionHoldRadians past the 45 deg line.
 * W alone is forward, S backward (walked backward, facing kept), A and D the strafes; W+A is the forward gait with the
 * left strafe blended in at half (S+A: backward with the left strafe), the same pose either side of the line.
 */
export function createStrafeDirection({ holdRadians = STRAFE_LOCOMOTION.directionHoldRadians } = {}) {
  let current = 'forward';
  return {
    next(angle) {
      if (!Number.isFinite(angle)) return current;
      const own = DIRECTIONS.find(([name]) => name === current)[1];
      if (offFrom(angle, own) <= Math.PI / 4 + holdRadians) return current;
      current = DIRECTIONS.reduce((best, d) => (score(angle, d) < score(angle, best) ? d : best))[0];
      return current;
    },
    reset() { current = 'forward'; },
    get current() { return current; },
  };
}

const UP = new THREE.Vector3(0, 1, 0);
const _facing = new THREE.Quaternion();
/** Turn the body toward a yaw (model +Z forward; yaw = atan2(x, z)) at STRAFE_LOCOMOTION.facingRate. */
export function faceYaw(model, yaw, delta = 0, rate = STRAFE_LOCOMOTION.facingRate) {
  if (!model || !Number.isFinite(yaw)) return false;
  _facing.setFromAxisAngle(UP, yaw);
  model.quaternion.slerp(_facing, 1 - Math.exp(-rate * Math.min(0.05, Math.max(0, Number(delta) || 0))));
  return true;
}

/** The yaw that faces the camera's forward for the Game 3D orbit yaw (orbit yaw 0 looks along -Z). */
export const cameraForwardYaw = (orbitYaw) => (Number.isFinite(orbitYaw) ? orbitYaw : 0) + Math.PI;
