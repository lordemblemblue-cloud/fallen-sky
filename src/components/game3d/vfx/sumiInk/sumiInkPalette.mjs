// The ink of Fallen Sky's weapon attacks (owner, 2026-11-28; docs/game3d/SUMI_INK_ATTACKS_20261128.md):
// black sumi ink with the weapon's own colour bleeding through its edges, finished with a glass sheen. One colour
// per weapon. Plain data with no three.js import: the blink-dodge afterimage may read the same ink from here.

/** The weapons that leave ink, and the colour of their cutting ink (sRGB hex), as the owner chose them. */
export const SUMI_INK_COLORS = Object.freeze({
  // crimson: the owner's dagger spec ("Fallen Sky — Phantom Blade", section 12: deep black and charcoal ink, vibrant
  // crimson cutting effects), which came after the first answer (azure, now the daggers' spirit blue below)
  dagger: '#DC143C',
  sword: '#DC143C', // crimson
  bow: '#00A86B', // jade green
});
export const SUMI_INK_WEAPONS = Object.freeze(Object.keys(SUMI_INK_COLORS));

/** The daggers' celestial blue spiritual energy (Phantom Blade spec section 12), for their phantom / spirit effects. */
export const SUMI_INK_SPIRIT_BLUE = '#007FFF';

/** sRGB 0..1: the black of the ink, and the cool white of its wet glass highlight. */
export const SUMI_INK_BLACK = Object.freeze([0.035, 0.04, 0.05]);
export const SUMI_INK_SHEEN = Object.freeze([0.92, 0.96, 1.0]);

/**
 * How the atlases' channels become the look, shared by the GLSL, the TSL twin and the bake's previews:
 * where the ink lies deep it is black; where it thins out (and in the bleed past its edge) it is the weapon's colour.
 */
export const SUMI_INK_LOOK = Object.freeze({
  coreFrom: 0.2, coreTo: 0.62, // ink depth (relative to coverage) from which the black takes over
  colorKeep: 0.85, // the weapon colour's strength in the thin ink
  haloAlpha: 0.55, // how opaque the bleed past the edge is
  sheen: 0.5, rim: 0.22, // the glass highlight on the wet ink, and its bright edge
});

const KIND_TO_WEAPON = [[/^dagger/i, 'dagger'], [/^sword/i, 'sword'], [/^bow/i, 'bow']];
const FAMILY_TO_WEAPON = Object.freeze({
  dagger: 'dagger', daggers: 'dagger', dual_blades: 'dagger', dual_blade: 'dagger',
  sword: 'sword', katana: 'sword', bow: 'bow',
});

/**
 * Which weapon's ink an attack leaves: from the swing's combo kind or state (`daggerLight`, `swordCombo`,
 * `swordTripleTier2`, `bowQuick`...), else from the equipped weapon's family (`dual_blades`, `sword`, `bow`).
 * null for anything else (fists, kicks, other weapons): no ink.
 */
export function inkWeaponFor({ kind = null, family = null } = {}) {
  const k = String(kind || '');
  for (const [pattern, weapon] of KIND_TO_WEAPON) if (pattern.test(k)) return weapon;
  return FAMILY_TO_WEAPON[String(family || '').toLowerCase()] || null;
}

/** sRGB hex -> linear 0..1 [r, g, b] (into `out` when given). */
export function inkHexToLinear(hex, out = [0, 0, 0]) {
  const h = String(hex || '#000000').replace('#', '');
  for (let i = 0; i < 3; i++) {
    const c = parseInt(h.slice(i * 2, i * 2 + 2), 16) / 255;
    out[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return out;
}

/** sRGB 0..1 -> linear 0..1. */
export function inkSrgbToLinear(rgb, out = [0, 0, 0]) {
  for (let i = 0; i < 3; i++) {
    const c = rgb[i];
    out[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return out;
}
