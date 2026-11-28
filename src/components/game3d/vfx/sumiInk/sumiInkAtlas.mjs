// Layout of the Blender-made ink atlases (public/game3d/vfx/sumi-ink/manifest.json, made by
// tools/game3d-sumi-ink/bake_sumi_ink.py). tests/game3d-sumi-ink-assets.test.mjs keeps the two in step.
// Channels: r = ink depth, g = bleed past the edge, b = wet glass highlight (r and b premultiplied), a = coverage;
// linear data, uv origin bottom left.

export const SUMI_INK_ASSET_BASE = '/game3d/vfx/sumi-ink/';

export const SUMI_INK_ATLAS = Object.freeze({
  splash: Object.freeze({
    file: 'sumi_ink_splash.png',
    grid: 4, // 4 x 4 cells, left to right, top row first
    splash: Object.freeze({ firstCell: 0, frames: 8 }), // the spray thrown towards +x, the hit point in the middle
    flick: Object.freeze({ firstCell: 8, frames: 4, originU: 0.2391 }), // thrown along +x from (originU, 0.5)
    drops: Object.freeze({ round: 12, streak: 13, splatter: 14, specks: 15 }), // the streak's head is at +x
  }),
  brush: Object.freeze({
    file: 'sumi_ink_brush.png',
    strokes: 4, // stroke 0 in the top row
    u0: 0.0125, u1: 0.9875, // where each stroke starts and ends along the row
  }),
});

/** Effect kinds as the splash shader reads them (iE.x). */
export const SUMI_INK_QUAD_KIND = Object.freeze({ splash: 0, flick: 1, drop: 2 });

/** uv of `local` (0..1 in the cell) in cell `cell` of the splash atlas (as the shaders compute it). */
export function splashCellUv(cell, local = [0, 0], grid = SUMI_INK_ATLAS.splash.grid) {
  const col = cell % grid;
  const rowFromTop = Math.floor(cell / grid);
  return [(col + local[0]) / grid, (grid - 1 - rowFromTop + local[1]) / grid];
}
