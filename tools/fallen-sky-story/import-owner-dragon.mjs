// Copies the owner's Sumi-e Energy Dragon (docs/game3d/story/source/sumi_e_energy_dragon_seamless_animation_3d_viewer.html.txt,
// the owner's "sumi_e_energy_dragon_seamless_animation_3d_viewer.html", sent 2026-12-05: "I had to do an upgraded version
// of the dragon because the animations were very choppy ... replace the dragon with this one") into the game as written:
// the four palettes, the damping and easing helpers, the procedural textures, the ribbon trail, the LowPolySumieDragon
// rig, the target dummy, the VFX manager, the six move splines and the flight-bridge transitions between them.
// Left out: the page's renderer, camera, orbit controls, lights, arena floor, HUD and buttons (its section 10).
// It replaces the 2026-12-03 page ("sumi_e_energy_dragon_3d_viewer (2).html"), which git history keeps.
//
//   node tools/fallen-sky-story/import-owner-dragon.mjs           writes the module
//   node tools/fallen-sky-story/import-owner-dragon.mjs --check   exits 1 when the module is out of date
//
// Re-run it when the owner sends a new version of the page.
/* global process, console */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OWNER_DRAGON_SOURCE = join(root, 'docs', 'game3d', 'story', 'source', 'sumi_e_energy_dragon_seamless_animation_3d_viewer.html.txt');
export const OWNER_DRAGON_MODULE = join(root, 'src', 'components', 'game3d', 'story', 'threads', 'ownerSumieDragon.mjs');

const START_MARKER = '1. REAL-TIME COLOR PALETTES';
const END_MARKER = '10. ENGINE BOOTSTRAP & MAIN 60FPS LOOP';

// The only changes to the copied lines:
//  - the page's HUD elements and move buttons become stand-ins (the game draws its own boss bar);
//  - canvases come from the caller, so tests can run without a DOM;
//  - four places that read an anchor's world position use it inside the page's scene (the wingtip trails, the fire
//    beam's mouth, the grab and the nostril vapour). In the page the scene IS the world; in the game the dragon
//    lives in a scaled, moving frame (`dragonFrame`), so the same point is taken in that frame. Without this the
//    trails and the beam were drawn away from the dragon.
export const OWNER_DRAGON_SUBSTITUTIONS = [
  {
    from: "    const phaseEl = document.getElementById('phase-readout');\n" +
      "    const phaseBadgeEl = document.getElementById('phase-badge');\n" +
      "    const fpsEl = document.getElementById('fps-readout');\n" +
      "    const statusDotEl = document.getElementById('status-dot');",
    to: "    const phaseEl = { textContent: '' }; // game: no page HUD\n" +
      "    const phaseBadgeEl = { textContent: '', className: '' };\n" +
      "    const fpsEl = null;\n" +
      "    const statusDotEl = { style: {} };",
    count: 1,
  },
  { from: "document.querySelectorAll('.btn-move')", to: '[] /* game: no page buttons */', count: 1 },
  { from: "document.createElement('canvas')", to: 'createCanvas()', count: 6 },
  {
    from: 'return this.mouthAnchor.getWorldPosition(out);',
    to: 'return dragonFrame.worldToLocal(this.mouthAnchor.getWorldPosition(out)); // game: in the dragon\'s frame',
    count: 1,
  },
  {
    from: 'return this.grabAnchor.getWorldPosition(out);',
    to: 'return dragonFrame.worldToLocal(this.grabAnchor.getWorldPosition(out)); // game: in the dragon\'s frame',
    count: 1,
  },
  {
    from: 'w.fingerTips[0].getWorldPosition(_v1);',
    to: 'dragonFrame.worldToLocal(w.fingerTips[0].getWorldPosition(_v1)); // game: in the dragon\'s frame',
    count: 1,
  },
  {
    from: 'dragon.nostrilAnchors[Math.random() < 0.5 ? 0 : 1].getWorldPosition(_v5);',
    to: 'dragonFrame.worldToLocal(dragon.nostrilAnchors[Math.random() < 0.5 ? 0 : 1].getWorldPosition(_v5)); // game: in the dragon\'s frame',
    count: 1,
  },
];

/** The owner's lines between the two banner comments (the banner line above each marker). */
export function extractOwnerDragonSection(html) {
  const lines = String(html).replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => l.includes(START_MARKER)) - 1;
  const end = lines.findIndex((l) => l.includes(END_MARKER)) - 1;
  if (start < 0 || end <= start) throw new Error('owner dragon page: section markers not found');
  return { text: lines.slice(start, end).join('\n'), firstLine: start + 1, lastLine: end };
}

export function applyOwnerDragonSubstitutions(text) {
  let out = text;
  for (const { from, to, count } of OWNER_DRAGON_SUBSTITUTIONS) {
    const found = out.split(from).length - 1;
    if (found !== count) throw new Error(`owner dragon page: expected ${count} of ${JSON.stringify(from.slice(0, 40))}, found ${found}`);
    out = out.split(from).join(to);
  }
  return out;
}

export function buildOwnerDragonModule(html) {
  const { text, firstLine, lastLine } = extractOwnerDragonSection(html);
  const body = applyOwnerDragonSubstitutions(text);
  return `// GENERATED by tools/fallen-sky-story/import-owner-dragon.mjs from the owner's
// sumi_e_energy_dragon_seamless_animation_3d_viewer.html (lines ${firstLine}-${lastLine}, copied as written). Do not edit by hand.
// The owner's Sumi-e Energy Dragon: palettes, procedural textures, ribbon trails, the 24-node rig, the VFX manager,
// the six move splines and the flight-bridge between them. buildOwnerSumieDragon(THREE, { scene }) builds one dragon
// into \`scene\` (a group the game places and scales) and returns its controls.
/* eslint-disable */
export function buildOwnerSumieDragon(THREE, { scene: dragonFrame, createCanvas = () => document.createElement('canvas'), palette = 'sand' } = {}) {
${body}

    // ---- game bootstrap (in place of the page's init(): no renderer, camera, lights, floor, HUD or buttons) ----
    scene = dragonFrame;
    // The page's fire point light: a stand-in, so the game's light count (and its compiled shaders) stay as they are.
    firePointLight = { intensity: 0, position: new THREE.Vector3() };
    buildAllMoveCurves();
    dragon = new LowPolySumieDragon(scene);
    targetDummy = new TargetDummy(scene);
    targetDummy.group.visible = false; // the player is the target in the game
    vfx = new ModernVFXManager(scene);
    MOVE_SPECS.flight.curve.getPointAt(0, _v1);
    MOVE_SPECS.flight.curve.getTangentAt(0, _v2);
    dragon.resetSpineBehindHead(_v1, _v2);
    animeMontageOn = false; // the game picks each move; the page's montage would chain all six on its own
    activePaletteKey = PALETTES[palette] ? palette : 'sand';
    dragon.applyPalette(activePaletteKey);

    return {
      PALETTES, MOVE_SPECS, animState, targetDummy, vfx,
      /** The page's steering: (targetPos, lookAtPos, bank, dt, posLambda, dirLambda), frame-rate independent. */
      steerDragon: steerDragonSmooth,
      get dragon() { return dragon; },
      get lastTrigger() { return lastTrigger; },
      get paletteKey() { return activePaletteKey; },
      setPalette(key) { if (PALETTES[key]) { activePaletteKey = key; dragon.applyPalette(key); } },
      /**
       * Flies into a move (or the patrol, 'flight') along the page's own bridge curve, from where the dragon is now.
       * The page skips a move it is already flying; the game re-aims the move's frame first, so it always bridges.
       */
      setMode(mode) {
        if (!MOVE_SPECS[mode]) return;
        if (animState.mode === mode && !animState.transitioning) animState.mode = '';
        requestSmoothModeTransition(mode);
      },
      /** The move the page is in (or flying into) and the seconds since that move's cycle began (0 on the bridge). */
      moveClock() {
        return animState.transitioning
          ? { mode: animState.transNextMode, bridging: true, time: 0 }
          : { mode: animState.mode, bridging: false, time: animState.time };
      },
      /** One frame of the page's animate() world part: choreography, rig, dummy, effects. */
      step(dt, elapsed, { choreograph = true } = {}) {
        if (!(dt > 0)) return;
        if (choreograph) updateChoreography(dt, elapsed);
        dragon.update(dt, elapsed);
        targetDummy.update(dt);
        vfx.update(dt);
      },
    };
}
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildOwnerDragonModule(readFileSync(OWNER_DRAGON_SOURCE, 'utf8'));
  if (process.argv.includes('--check')) {
    const current = readFileSync(OWNER_DRAGON_MODULE, 'utf8').replace(/\r\n/g, '\n');
    if (current !== out) { console.error('ownerSumieDragon.mjs is out of date: run node tools/fallen-sky-story/import-owner-dragon.mjs'); process.exit(1); }
    console.log('ownerSumieDragon.mjs matches the owner page');
  } else {
    writeFileSync(OWNER_DRAGON_MODULE, out);
    console.log(`wrote ${OWNER_DRAGON_MODULE}`);
  }
}
