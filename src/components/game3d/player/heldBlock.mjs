// Holding to block (owner, 2026-12-05: "When the person holds the right click, they will block. If they are with the
// bow ... they would have to use another key to block. Put a hotkey for it ... They can change it to the right click if
// they wanted to"; the sword's two-hand stance moves to its own key).
//
// - The right button, held: a block with the sword, the daggers, empty hands and every other melee weapon. A quick tap
//   keeps what it did before (the sword's short guard, the daggers' stab), so nothing a player knows is taken away.
// - The bow: its own block key (player/Game3DKeybinds.mjs bowBlock, Y by default; any key, or the right button,
//   which then blocks instead of aiming).
// - While blocking: a hit from the front loses most of its damage, at a stamina cost per blocked hit; with too little
//   stamina the guard breaks and the hit lands in full. Walking is slower; nothing else changes (the attacks, combos
//   and animations of every weapon are the game's own: the bow and dagger systems are not touched).
export const HELD_BLOCK = Object.freeze({
  holdMs: 180, // a press held this long is a block (a shorter one is the old tap)
  reduction: 0.7, // of a blocked hit's damage
  bossReduction: 0.5, // of a boss's blocked hit (bosses push through more)
  staminaAction: 'guard', // combat/CombatResourceLedger.mjs: the stamina one blocked hit costs
  frontArcDegrees: 150, // hits from inside this arc in front are blocked
  moveSpeedMultiplier: 0.55,
});

/** True when a hit coming from `source` meets the front of a hero at `hero` facing `facingYaw`. */
export function hitFromFront({ hero, source, facingYaw, arcDegrees = HELD_BLOCK.frontArcDegrees }) {
  if (!hero || !source || !Number.isFinite(facingYaw)) return true;
  const dx = source.x - hero.x, dz = source.z - hero.z;
  if (Math.hypot(dx, dz) < 1e-6) return true;
  const toSource = Math.atan2(dx, dz);
  let diff = Math.abs(((toSource - facingYaw) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  return diff <= (arcDegrees * Math.PI / 180) / 2;
}

/**
 * The damage a blocking hero takes. `spendStamina()` -> { ok }: pays for a blocked hit. Returns
 * { damage, blocked, broke }: broke = the guard had no stamina (the hit lands in full).
 */
export function blockedHit({ damage, blocking, hero, source, facingYaw, boss = false, spendStamina = () => ({ ok: true }), cfg = HELD_BLOCK }) {
  const dmg = Math.max(0, Number(damage) || 0);
  if (!blocking || dmg <= 0 || !hitFromFront({ hero, source, facingYaw, arcDegrees: cfg.frontArcDegrees })) {
    return { damage: dmg, blocked: false, broke: false };
  }
  if (!spendStamina()?.ok) return { damage: dmg, blocked: false, broke: true };
  const kept = 1 - (boss ? cfg.bossReduction : cfg.reduction);
  return { damage: Math.max(0, Math.round(dmg * kept)), blocked: true, broke: false };
}

/**
 * The block's input: the right button held (melee), the bow's own key held, or the right button when the bow's block is
 * bound to it. One per hero; `update(now)` each frame returns whether the hero is blocking.
 */
export function createHeldBlock({ holdMs = HELD_BLOCK.holdMs } = {}) {
  let rightAt = null, keyHeld = false;
  return {
    /** The right button went down for a block-able press (melee, or the bow when its block is the right button). */
    pressRight(now = 0) { rightAt = Number(now) || 0; },
    /** { heldMs, wasBlock }: a release before holdMs was a tap. */
    releaseRight(now = 0) {
      const heldMs = rightAt === null ? 0 : Math.max(0, now - rightAt);
      rightAt = null;
      return { heldMs, wasBlock: heldMs >= holdMs };
    },
    setKey(held) { keyHeld = !!held; },
    cancel() { rightAt = null; keyHeld = false; },
    /** True while blocking: the bow's key held, or the right button held past holdMs. */
    update(now = 0) { return keyHeld || (rightAt !== null && now - rightAt >= holdMs); },
    isRightHeld: () => rightAt !== null,
  };
}
