// ─── Buff Compat Shim ─────────────────────────────────────────────────
// Bridges the new buffEngine to the old function-call surface used by
// GameWorld3D's combat math (absorbShield, rollReflect, etc.).
// This file is the ONLY place the old call-sites get rewired — combat
// code stays untouched.

import {
  tickBuffEngine,
  getBuffs,
  subscribeBuffs as subscribeBuffEngine,
  applyAXEReflectionProtection,
  getAXEControlResistance,
  rollAXEControlProtection,
} from './buffEngine';
import { absorbAXEAscensionShield, getAXEAscensionShield } from '../axe/progression/AXEAscensionStore';
import { absorbMagicWard, getMagicWard } from './magic/magicWardStore.mjs';

// Damage absorption — old name: absorbShield. The Defensive Nature's shield (Ascension) first, then the Arcana ward
// (skills/magic/magicWardStore.mjs). (The old AEGIS Shield is removed, owner 2026-12-05.)
export function absorbShield(incoming) {
  const shieldBefore = getAXEAscensionShield() + getMagicWard().amount;
  const rest = Math.max(0, Number(incoming) || 0);
  const ascension = rest > 0 ? absorbAXEAscensionShield(rest) : 0;
  const left = Math.max(0, rest - ascension);
  const absorbed = ascension + (left > 0 ? absorbMagicWard(left) : 0);
  // Presentation hook (armor-break sound): this hit emptied the last shield.
  if (shieldBefore > 0 && absorbed > 0 && getAXEAscensionShield() + getMagicWard().amount <= 0 &&
      typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('axeShieldBroken', { detail: { target: 'player', absorbed } }));
  }
  return absorbed;
}


// Per-frame tick — replaces the old tickBuffs export.
export function tickBuffs() { tickBuffEngine(); }

// Subscribe — kept for HUDSkillSlots' existing buff-timer renderer.
// Re-shaped to match the new state so HUD can read new buff records.
export const subscribeBuffs = subscribeBuffEngine;
export { getBuffs };
// AXE Prompt 015 divine-protection compatibility hooks.
export function applyReflectionProtection(incomingReflectedDamage) {
  return applyAXEReflectionProtection(incomingReflectedDamage);
}
export function getControlResistance() { return getAXEControlResistance(); }
export function rollControlProtection() { return rollAXEControlProtection(); }
