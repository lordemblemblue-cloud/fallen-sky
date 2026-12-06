# Hand-back: the desert vortex out of the town, the sandstorm as rare weather (Claude, 2026-12-05)

## Project / feature
Fallen Sky atlas, the eastern desert (MAP37, Sirocco Oasis Citadel). Owner request 2026-12-05 19:23 EST: "Inside the
desert, there is a vortex that's kind of in the center of town. It's not supposed to be inside the town. It's
supposed to be located a little bit further away from it. Also, the sandstorm is very irritating. It looks
unnatural ... it shouldn't always be there. It should go away and only appear every so often. It should be rare.
Kind of like how we got a time and date and a night cycle and a season cycle. It could rain." The same two points
as issue #676 (owner, 2026-12-03).

## Relation to PR #677
PR #677 (`fix/map37-owner-visual-676`, 2026-12-04, unmerged) proposed fixes for #676 on a main from before the
2026-12-04/05 re-landscaping and sky lands; four of its files are not on main any more. This branch starts again
from main `4ccc6d7` for the vortex and the sandstorm only. #677's other points (town terrain grading, the Sand
Dragon's site) are not done here.

## Completed
- **Vortex**: the Golden Dune Vortex (the wind column up to Sirocco Solis) stands at (560, -265) instead of the
  page's (645, -265), 21 m from the town's middle. Chosen on the built map: beside the town's blank west wall
  (the gates face the road), 67 m beyond the wall, 101 m from the middle, flat sand, 60 m and more from every
  road, 174 m from the sand pit; 110 m from Sirocco Solis's landing and 71 m from its rock (the sky land rules:
  under 130 m and at least 40 m). `vortex/goldenDuneVortexSite.mjs`; the importer (`tools/fallen-sky-atlas/
  import-owner-atlas.mjs`) patches the page's line, and the generated `ownerAtlasWorld.mjs` carries the same patch.
- **Sandstorm**: weather, not a 6-minute cycle. 30-minute slots of real time each roll once from their own number
  (same for every player and after a reload); chance by season (the world calendar) times the hour (the world
  clock: still nights, windy afternoons); never two slots running; about 3.4 min a storm; none in rain, thunder,
  snow or hail, and a blowing storm dies down in 15 s when rain starts. `SAND_WEATHER` (presets), `sandstormAt`,
  `sandstormInSlot`, `nextSandstormIn` (logic); the runtime reads `WorldEnvironmentSystem.getState()` once a second
  (`GameWorld3D.jsx` passes `{environment: envSystem}`). The winter storm keeps its cycle.

## Evidence
- Real three.js r171 (staged from the owner's local `node_modules`), the atlas built in Node:
  - terrain before/after: 1,074 of 345,600 terrain vertices move more than 5 cm, all within 110 m of the new
    column (the dune under it levelled, down to -6.3 m) or of the old site (under 1.1 m); nothing elsewhere;
  - `tests/game3d/worlds/fallenSkyAtlas/**`: 97 tests, the same 3 failures as on main (relief mounds, the runtime's
    "built as written" npc-marker assertion, solid pieces); `skylands.test.mjs` passes, including the glider riding
    the moved column up and landing on Sirocco Solis;
  - `storms/atlasStorms.test.mjs` 11/11 (four new tests: rarity by season and hour, one storm inside its slot and
    the same after a reload or a nudged clock, the runtime following the world clock, rain laying the storm, a
    forced storm handing back to the weather);
  - the whole `tests/**/*.test.mjs`: 3,835 tests, the same 233 failing tests as on main by name, none new.
- Measured over 60 days a season: storm 2.0 % of the time in spring and summer, 1.6 % autumn, 1.3 % winter (was
  35 %); afternoons one every 2 to 2.6 h, nights every 5.5 to 9 h; at least 33 min between two.
- `npm run lint` NOT RUN (no ESLint in the sandbox); TypeScript unused/undefined check on the changed files clean.
  NOT played live.

## Left incomplete / next step
Owner: walk to the desert town and look at the vortex from the town and from its gates; try the column up to
Sirocco Solis. Sandstorms are now rare: `window.__atlasStorms.force("sand")` calls one up, and
`window.__atlasStorms.state().sand.nextInSeconds` says when the next is due. Open: the Sand Dragon's site
(640, -300) is still inside the town (#676); the winter storm's cycle (same treatment?); the town terrain grading
of #676.

## Files changed
- New: `src/components/game3d/worlds/fallenSkyAtlas/vortex/goldenDuneVortexSite.mjs`, this note.
- Edited: `tools/fallen-sky-atlas/import-owner-atlas.mjs` (three patch lines), `ownerAtlasWorld.mjs` (the same
  three lines), `storms/atlasStormPresets.mjs`, `storms/atlasStormLogic.mjs`, `storms/atlasStormRuntime.mjs`,
  `GameWorld3D.jsx` (the storm runtime gets the environment; CRLF kept), `tests/.../storms/atlasStorms.test.mjs`,
  `docs/game3d/modular-map/STORMS_20261203.md`, `docs/project-record/FALLEN_SKY_RECORD.md` (one row).
- Not edited: `skylands/` (claimed by the layout correction; its header comment still names the page's (645, -265)),
  `landscaping/atlasBiomeLandscape.mjs` (its sky-island height caps follow the column; measured: no change),
  the sand pit files, the protected bow and dagger files.
