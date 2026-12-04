# Landscape review tools (owner atlas)

Written 2026-12-04 by Claude (model `claude-opus-5-5`) for the whole-map biome landscaping
(PR #696, `docs/project-record/handoffs/20261204-claude-atlas-biome-landscape.md`).

| File | Use |
|---|---|
| `landscapeStats.mjs` | `node tools/fallen-sky-atlas/landscape-review/landscapeStats.mjs` from the repo root. Builds the atlas runtime in Node and prints: build time; the terrain, surface, grass and forest results; root contact; sky island clearance; forest triangles at a few spots. |
| `render.html` | Builds the atlas runtime in a browser with a plain sun and sky (WebGL) and exposes `window.shot(spec)`. Serve the repo root over HTTP; it loads `three` from `/node_modules/three/`. |
| `shoot.py` | Headless renders of `views.json` through `render.html` (Python 3, Playwright, Chrome with SwiftShader). Set `CHROME` and `ATLAS_REVIEW_URL` if they differ from the defaults. |
| `views.json` | The camera views used for the before/after picture. Top-down views put −z (south) at the top. |
| `sheet.py` | Contact sheet of renders (Pillow). |

These pictures are for comparing layouts. They are not the game's look: the game renders with WebGPU, its own
sky, fog and lights. For the real view, run `npm run dev` and open `/gameview`.
