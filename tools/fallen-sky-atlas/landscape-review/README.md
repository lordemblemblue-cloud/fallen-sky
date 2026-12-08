# Landscape review tools (owner atlas)

Written 2026-12-04 by Claude for the whole-map biome landscaping (PR #696, model `claude-opus-5-5`) and
extended the same day for the landscaping redo (model `claude-fable-5-2`,
`docs/project-record/handoffs/20261204-claude-atlas-relandscape.md`).

| File | Use |
|---|---|
| `landscapeStats.mjs` | `node tools/fallen-sky-atlas/landscape-review/landscapeStats.mjs` from the repo root. Builds the atlas runtime in Node and prints: build time; the terrain, surface and facet results; forest and prop counts; root contact for the forest and the props; the drawn ground against the height sampler; sky island clearance; triangles drawn at a few player positions. |
| `render.html` | Builds the atlas runtime in a browser with a plain sun and sky and exposes `window.shot(spec)`. Serve the repo root over HTTP; it loads `three` from `/node_modules/three/`. Classic `WebGLRenderer` by default. `?renderer=webgpu` draws with three's `WebGPURenderer`, the game's default renderer (node materials, which ignore `onBeforeCompile`); headless Chrome has no WebGPU adapter, so its WebGL2 backend is forced. |
| `shoot.py` | Headless renders of a views file through `render.html` (Python 3, Playwright, Chrome with SwiftShader). Set `CHROME` and `ATLAS_REVIEW_URL` if they differ from the defaults. `ATLAS_REVIEW_RENDERER=webgpu` uses the WebGPURenderer mode and prints the page's console warnings and errors. |
| `views.json` | The 21 camera views used for the before and after pictures. Top-down views put -z (south) at the top. |
| `views-tiles.json` | 24 top-down tiles (560 m wide) that cover the whole map. Use them to look for ruled lines, dark bands and other artefacts that a whole-map view hides. |
| `pairs.py` | Before/after sheet of two render folders (Pillow). Column headings: `PAIRS_BEFORE`, `PAIRS_AFTER`. |
| `sheet.py` | Contact sheet of renders (Pillow). |

Each view is `{"name", "top": true, "half": metres, "cx", "cz"}` for a top-down map, or
`{"name", "pos": [x, y, z], "look": [x, y, z]}` with optional `"ground": true` (y values are above the
terrain) and `"fog": [near, far]`.

`towns.html` (`ATLAS_REVIEW_PAGE=towns.html`) adds the towns' life (towns/townLife.mjs): the townspeople at the
hour a view asks for, the cutaway of the house the player stands in, and a plot bought and built on. Its view
format is described at the top of the page.

For a before and after sheet: add a worktree of main, serve it on another port, render the same views
from it with `ATLAS_REVIEW_URL` set, then run `pairs.py` on the two folders.

Limits to keep in mind:

- These pictures are for comparing layouts. They are not the game's look: the game has its own sky,
  fog and lights. For the real view, run `npm run dev` and open `/gameview`.
- Trees and props are drawn by distance from the camera's ground position, as if the player stood
  there. Top-down views do not move that focus, so they show only the planting near the last one.
- The WebGPURenderer mode runs on software GL here and can lose its context after a few views. Render
  a few views per run.
