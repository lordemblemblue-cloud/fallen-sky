# Fallen Sky dungeons: review harness

Headless pictures and walking probes for the dungeon scenes of the vortex-dungeons-and-raids work (hand-back:
`docs/project-record/handoffs/20261205-claude-dungeons-raids.md`). It renders the game's own modules with three.js
r171 WebGL in headless Chromium; it is not the game (no WebGPU, no character, no HUD) and nothing in `src/` imports it.

## Scenes

- `view-entry.mjs` → `site/view.html`: one dungeon at a time, `sand` and `water` (the vortex dungeons,
  `fallenSky2/nativeDungeon.mjs`), `golden` and `abyssal` (the raids, `worlds/raids/`).
- `pit-entry.mjs` → `site/pit.html`: the owner's atlas with the desert sand pit, the cave mouth and the sea exit.

## Build and run

```
THREE_ROOT=/path/to/three@0.171 ESBUILD=/path/to/esbuild/lib/main.js \
  node tools/fallen-sky-dungeons/build.mjs tools/fallen-sky-dungeons/view-entry.mjs tools/fallen-sky-dungeons/site/view.js
python3 tools/fallen-sky-dungeons/run_view.py water tools/fallen-sky-dungeons/plan_water.json

node tools/fallen-sky-dungeons/build.mjs tools/fallen-sky-dungeons/pit-entry.mjs tools/fallen-sky-dungeons/site/pit.js
python3 tools/fallen-sky-dungeons/run_pit.py tools/fallen-sky-dungeons/plan_pit.json
```

- `build.mjs` bundles an entry with esbuild. `THREE_ROOT` defaults to the repo's `node_modules/three`, `ESBUILD` to the
  `esbuild` package. Packages the scenes do not need resolve to `stub-any.cjs`; `three-mesh-bvh` to `bvh-shim.mjs`
  (three's plain raycast: the same answers, slower); three's `BufferGeometryUtils` to `buffer-geometry-utils.mjs` when
  the three package lacks it.
- `run_view.py` / `run_pit.py` serve `site/` on 127.0.0.1 (ports 8772 / 8773), open it in Chromium through Python
  Playwright (software WebGL; `CHROME` may point at a browser binary), run the plan, print the results and write
  pictures to `shots/`. The bundles (`site/*.js`) and `shots/` are not committed (`.gitignore`).

## Plans

JSON, one per scene (`plan_*.json`); every key is optional.

| Key | What the page runs |
|---|---|
| `shots` | `[{eye, target, player?}]`: a picture from `eye` toward `target` (the pit page: `eye`, `target`) |
| `probe` | `[[x, z, y], ...]`: the ground, the blockers and the zone at each point |
| `walks` | `[{name, start, path}]`: walks the path with the game's step rules (1.45 m step up, the blockers) |
| `uses` | `[[x, z, y], ...]`: presses E there (`interact`) |
| `seq` | steps in order: `{walk, start}`, `{use}`, `{hint}` (the "Press E" text), `{tick}` (seconds of `update`) |
| `reach` | `[{name, start, goal, cell?}]`: a breadth-first search on a grid of `cell` m with the step rules |
| `rays` | `[[origin, direction, 'ground' or 'roof'], ...]`: the distance to the scene's `ground` or `roof` group (the groups the game's camera, aim and ceiling rays use), or null |

The pit page's `__checks()` reports the funnel profile, the capture from outside the rim, the cave mouth's landing
against the game's blocker index and the sea exit.

## The two extract scripts

`extract_gds.py` and `extract_abyssal.py` show how `goldenDragonSanctum.mjs` and `abyssalDungeon.mjs` were first cut
from the owner's pages (the stored copies in `docs/game3d/fallen-sky-2/source-previews/`), by checked line ranges. The
modules have been edited since (each module's header lists every change), so the modules are the source of truth.
