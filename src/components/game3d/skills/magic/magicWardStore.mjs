/* global performance */ // browser global, checked before use
// The Arcana ward: one damage-absorbing pool for Ward, Barkskin, Stoneskin, the cloaks and the other shield spells.
// A new cast replaces a weaker pool and refreshes the timer; it never stacks. buffCompat.absorbShield() drains it
// after Aegis and the Ascension shield, so every incoming hit that the game already routes through that shim is
// covered and nothing else in the damage path changes.
const listeners = new Set();
let ward = { amount: 0, max: 0, until: 0 };

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
function emit() { for (const fn of listeners) { try { fn(getMagicWard()); } catch { /* listener failed */ } } }

export function getMagicWard() {
  if (ward.amount > 0 && now() >= ward.until) ward = { amount: 0, max: 0, until: 0 };
  return { amount: ward.amount, max: ward.max, secondsLeft: Math.max(0, (ward.until - now()) / 1000) };
}

/** Raise the ward to `amount` for `seconds` (a weaker cast while a stronger ward is up only refreshes the timer). */
export function setMagicWard(amount, seconds) {
  const a = Math.max(0, Math.min(1e7, Math.round(Number(amount) || 0)));
  const s = Math.max(0, Math.min(600, Number(seconds) || 0));
  if (!(a > 0) || !(s > 0)) return getMagicWard();
  const current = getMagicWard();
  ward = { amount: Math.max(current.amount, a), max: Math.max(current.amount, a), until: now() + s * 1000 };
  emit();
  return getMagicWard();
}

/** Absorb up to `incoming` damage; returns how much the ward took. */
export function absorbMagicWard(incoming) {
  const hit = Math.max(0, Number(incoming) || 0);
  if (!(hit > 0) || getMagicWard().amount <= 0) return 0;
  const taken = Math.min(ward.amount, hit);
  ward = { ...ward, amount: ward.amount - taken };
  emit();
  return taken;
}

export function clearMagicWard() { ward = { amount: 0, max: 0, until: 0 }; emit(); }
export function subscribeMagicWard(fn) { listeners.add(fn); return () => listeners.delete(fn); }
