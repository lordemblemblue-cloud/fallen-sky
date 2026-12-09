// Owner 2026-12-03: blend attacks into jump / launcher and continue the same
// combo in the air. Presentation policy only; existing contact and physics own gameplay.
export const COMBAT_JUMP = Object.freeze({
  takeoffBlend: .075, minAirHeight: .025, bufferSeconds: .85, carrySeconds: .85,
});
const GROUND = new Set(['swordCombo','swordTwoHand','bowCombo','bowGround','bowQuick','bowRelease','bowHeavy','daggerPhantom','daggerLight','daggerStab','daggerHeavy','bowLaunch','daggerLaunch']);
export const isCombatLauncher = kind => kind === 'bowLaunch' || kind === 'daggerLaunch';
export const canBridgeGroundSwing = ({kind, noContact, then, charging} = {}) =>
  GROUND.has(kind) && !noContact && !then && !charging;
export function combatJumpDecision(request, swing, at) {
  if (!request || !swing || request.serial !== swing.serial || !Number.isFinite(at) ||
      at > request.until) return 'discard';
  // Manual Space is an interrupt, not an automatic launcher. A cut before contact grants no hit.
  if (request.manual && canManualCombatJump(swing.kind)) return 'jump';
  if (!canBridgeGroundSwing(swing)) return 'discard';
  if (!swing.hitSent || !Number.isFinite(swing.time) || !Number.isFinite(swing.cancel) ||
      swing.time + 1e-5 < swing.cancel) return 'wait';
  return 'jump';
}
export function canManualCombatJump(kind) { return GROUND.has(kind) || ['swordCharge','swordTwoHandCharge','daggerCharge'].includes(kind); }
export function aerialFollowupKind(kind) {
  if (['swordCombo','swordTwoHand'].includes(kind)) return kind;
  if (['bowHeavy','bowAirHeavy'].includes(kind)) return 'bowAirHeavy';
  if (['bowGround','bowCombo','bowQuick','bowRelease','bowAir'].includes(kind)) return 'bowAir';
  if (['daggerHeavy','daggerAirHeavy','daggerStab'].includes(kind)) return 'daggerAirHeavy';
  if (['daggerLight','daggerPhantom','daggerAir'].includes(kind)) return 'daggerAir';
  return null;
}
export function aerialCarryIndex(carry, kind, at, count) {
  if (!carry || !['bowAir','bowAirHeavy','daggerAir','daggerAirHeavy','swordCombo','swordTwoHand'].includes(kind) || at > carry.until ||
      !Number.isInteger(count) || count < 1 || !Number.isInteger(carry.step) || carry.step < 0) return null;
  return carry.step % count;
}

// One additional impulse per airborne cycle; land/reset re-arms it.
export const DOUBLE_JUMP = Object.freeze({speedScale: .8, blend: .075});
export function canDoubleJump({phase,used,blocked}={}) {
  return !blocked && !used && (phase==='takeoff'||phase==='airborne');
}
