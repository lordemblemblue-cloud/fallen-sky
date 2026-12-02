// When the attack ink happens and how long it stays (docs/game3d/SUMI_INK_ATTACKS_20261128.md). No move's timing is
// written here: the player controller cues each swing's cutting arc ('sweep') and each shot's release ('hit') from the
// clip's own data (clip.userData.sweep / .hit, from weaponComboClips.js or the weapon clip pack's manifest), and a
// brush stroke measures its progress in that clip's time, so new or retimed clips move the ink with them.
// Plain logic, no three.js import.
import { inkWeaponFor } from './sumiInkPalette.mjs';

/** Seconds. The effects' own life after the moment that starts them (presentation only). */
export const SUMI_INK_TIMING = Object.freeze({
  strokeHold: 0.1, // a stroke's ink stays whole this long after the brush passed...
  strokeDry: 0.5, // ...then dries away over this long, its thinnest ink first
  splashGrow: 0.16, // a hit's splash plays its 8 frames over this long...
  splashLife: 0.95, // ...and is gone after this long
  arrowGrow: 0.2,
  arrowLife: 1.0,
  flickGrow: 0.12, // the bow's release flick
  flickLife: 0.55,
  dropLife: 0.5, // drops flung off a hit or a release
});

/** Pool sizes: nothing is allocated per attack. */
export const SUMI_INK_LIMITS = Object.freeze({ strokes: 8, strokeSamples: 48, quads: 192 });

// (the bow hop combo's shot in the air and its spin shot loose an arrow too: weapons/weaponComboClips.js)
const BOW_RELEASE_KINDS = new Set(['bowRelease', 'bowQuick', 'bowCombo', 'bowAirRelease', 'bowSpinShot', 'bowGround', 'bowAir',
  ...[1, 2, 3, 4].flatMap((tier) => ['bowSingleTier' + tier, 'bowTripleTier' + tier]), 'bowLaunch', 'bowSlam']);

/**
 * What a cue from the player controller's pollComboEvents() starts, or null:
 *  - 'sweep' of a sword or dagger move -> { effect: 'stroke', weapon }: a brush stroke along the blade's arc;
 *  - 'hit' of a bow shot (the arrow's release) -> { effect: 'flick', weapon: 'bow' }: ink flicked off the bow.
 * Hit splashes come from the strike's resolution instead (only a landed hit splashes).
 */
export function inkEffectForCue(cue) {
  if (!cue || typeof cue !== 'object') return null;
  const kind = String(cue.kind || '');
  if (cue.type === 'sweep') {
    const weapon = inkWeaponFor({ kind });
    return weapon === 'sword' || weapon === 'dagger' ? { effect: 'stroke', weapon } : null;
  }
  if (cue.type === 'hit' && BOW_RELEASE_KINDS.has(kind)) return { effect: 'flick', weapon: 'bow' };
  return null;
}

/**
 * How far along its cutting arc a swing is, in the clip's own time: 0 at sweep[0], 1 at sweep[1]. null when the
 * clip has no usable sweep. (A held charge slows the clip; the stroke slows with it.)
 */
export function strokeProgress(time, sweep) {
  if (!Array.isArray(sweep) || sweep.length < 2 || !Number.isFinite(time)) return null;
  const a = Number(sweep[0]);
  const b = Number(sweep[1]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
  return Math.min(1, Math.max(0, (time - a) / (b - a)));
}

/**
 * Whether a stroke still follows the swing on screen: the same clip state, its clip time not gone backwards (a new
 * swing of the same move restarts it) and not past the arc's end. `combo` is the controller's getComboState().
 */
export function strokeStillRecording(stroke, combo) {
  if (!stroke || !combo || combo.state !== stroke.state) return false;
  if (Number.isFinite(stroke.lastTime) && combo.time + 1e-4 < stroke.lastTime) return false;
  const u = strokeProgress(combo.time, combo.sweep || stroke.sweep);
  return u !== null && (stroke.lastU === null || stroke.lastU < 1);
}

/** The flipbook frames shown `age` seconds into an effect that grows over `grow` seconds: { a, b, t } (blend). */
export function flipbookFrame(age, grow, frames, out = { a: 0, b: 0, t: 0 }) {
  const n = Math.max(1, Math.floor(frames));
  const f = Math.min(1, Math.max(0, age / Math.max(1e-3, grow))) * (n - 1);
  out.a = Math.floor(f);
  out.b = Math.min(out.a + 1, n - 1);
  out.t = f - out.a;
  return out;
}

/** The drying threshold the shaders use: 0 (all ink kept) .. 1.15 (all gone), from the age's share of the life. */
export function dryThreshold(age01) {
  const t = Math.min(1, Math.max(0, (age01 - 0.3) / 0.7));
  return t * t * (3 - 2 * t) * 1.15;
}
