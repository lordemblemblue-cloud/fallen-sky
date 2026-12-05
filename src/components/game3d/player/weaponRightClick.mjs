// What the right mouse button does with each weapon (owner request 2026-11-18; numbers from the owner-approved
// audit, docs/game3d/BLACKSMITH_COMBAT_V2_AUDIT_20261118.md, decisions 11 and 12):
// - Bow: hold to aim (the over-the-shoulder zoom). Only the bow zooms. When the player binds the bow's block to the
//   right button (player/Game3DKeybinds.mjs bowBlock), the right button blocks instead (BLOCK).
// - Sword: a quick tap guards; held, it blocks (owner 2026-12-05, player/heldBlock.mjs). The two-hand stance (the off
//   hand on the hilt: attacks and sword skills hit harder, walking a little slower) is held on its own key now
//   (swordStance, H by default).
// - Daggers: the right button is the normal attack (a stab); held, it blocks. The left button chains the even faster
//   light slashes.
// - Empty hands and other weapons: a quick tap guards; held, it blocks.
// - Riding: the bow still aims; anything else taps to guard.
// Damage multipliers apply to PvE strikes; duels take their damage from the server's own table.

export const RIGHT_CLICK = Object.freeze({ AIM: 'aim', STANCE: 'stance', ATTACK: 'attack', GUARD: 'guard', BLOCK: 'block' });

export function resolveRightClickAction({ family = null, ranged = false, mounted = false, bowBlockOnRight = false } = {}) {
  if (ranged || family === 'bow') return bowBlockOnRight && !mounted ? RIGHT_CLICK.BLOCK : RIGHT_CLICK.AIM;
  if (mounted) return RIGHT_CLICK.GUARD;
  if (family === 'dual_blades') return RIGHT_CLICK.ATTACK;
  return RIGHT_CLICK.GUARD; // the sword too: its stance is its own key now
}
/** The right-button actions a hold turns into a block (player/heldBlock.mjs). */
export const blocksWhenHeld = (action, mounted = false) => !mounted &&
  (action === RIGHT_CLICK.GUARD || action === RIGHT_CLICK.ATTACK || action === RIGHT_CLICK.BLOCK);

// The two-hand sword stance: held this long it is on (a shorter press is the guard tap).
export const SWORD_STANCE = Object.freeze({ holdMs: 220, damageMultiplier: 1.2, moveSpeedMultiplier: 0.75 });
// Dagger basic attacks: the light chain swings faster, so each light hit carries a little less than the stab.
export const DAGGER_ATTACKS = Object.freeze({ lightMultiplier: 0.75, normalMultiplier: 1 });

export function createSwordStance({ holdMs = SWORD_STANCE.holdMs } = {}) {
  let pressedAt = null;
  let active = false;
  return {
    press(now = 0) { pressedAt = Number(now) || 0; active = false; },
    // call every frame; true while the stance is on
    update(now = 0) {
      if (pressedAt !== null && !active && now - pressedAt >= holdMs) active = true;
      return active;
    },
    // { heldMs, wasActive }: a release before holdMs is a tap
    release(now = 0) {
      const heldMs = pressedAt === null ? 0 : Math.max(0, now - pressedAt);
      const wasActive = active || (pressedAt !== null && heldMs >= holdMs);
      pressedAt = null;
      active = false;
      return { heldMs, wasActive };
    },
    cancel() { pressedAt = null; active = false; },
    isHeld: () => pressedAt !== null,
    isActive: () => active,
  };
}

// A long two-handed blade (the odachi, any katana) is always held in both hands and keeps its own combo.
const LONG_BLADE = /greatsword|odachi|katana|tachi/i;
export const isLongBlade = (held) => LONG_BLADE.test(`${held?.cls || held?.class || ''} ${held?.id || ''}`);

// Which combo a basic melee click swings: null = no weapon combo (empty hands punch and kick).
export function basicMeleeComboKind({ family = null, stance = false, variant = 'light', longBlade = false } = {}) {
  if (family === 'dual_blades') return variant === 'normal' ? 'daggerStab' : 'daggerLight';
  if (family === 'sword') return stance && !longBlade ? 'swordTwoHand' : 'swordCombo';
  return null;
}
// The swings whose contact frame lands a basic strike (skills land on their own schedule).
// The Phantom Blade's frontal cuts (daggerPhantom, combat/phantomBlade) are the dagger's basic left-click swings in its own
// segments: they land the same way.
export const BASIC_MELEE_COMBOS = Object.freeze(new Set(['swordCombo', 'swordTwoHand', 'daggerLight', 'daggerStab',
  'daggerPhantom',
  // the retargeted Dagger pack's air combo (weapons/unrealComboSegments.mjs), its launcher and slam (combat/airJuggle.mjs)
  'daggerAir', 'daggerLaunch', 'daggerSlam']));

// How the way the weapon is used scales a PvE strike.
export function weaponStyleMultiplier({ family = null, stance = false, variant = null, isSkill = false, skillWeaponType = null } = {}) {
  if (family === 'sword' && stance && (!isSkill || skillWeaponType === 'sword')) return SWORD_STANCE.damageMultiplier;
  if (family === 'dual_blades' && !isSkill) return variant === 'normal' ? DAGGER_ATTACKS.normalMultiplier : DAGGER_ATTACKS.lightMultiplier;
  return 1;
}
