// Where the Golden Dune Vortex (the desert's wind column up to Sirocco Solis) stands on the owner's atlas.
//
// The owner (2026-12-05): "Inside the desert, there is a vortex that's kind of in the center of town. It's not
// supposed to be inside the town. It's supposed to be located a little bit further away from it." (Also issue #676.)
// The atlas page stands it at (645, -265), 21 m from the middle of the Sirocco Oasis Citadel (MAP37, 660, -280),
// inside its walls. It now stands west of the town, beside its blank west wall (the gates face the road, north and
// south), chosen on the built map (tools/fallen-sky-atlas/import-owner-atlas.mjs patches the page's line):
//   - 67 m beyond the west wall, 45 m beyond the town's ground sheet, 101 m from the town's middle;
//   - flat open sand (1.4 m from lowest to highest within 18 m), 60 m and more from every road, 49 m from any other
//     map site, 174 m from the sand pit to the Sand-Fall Cavern;
//   - for its sky land (skylands/atlasSkylands.mjs rules): 110 m from Sirocco Solis's landing (under 130), 71 m
//     from its rock (at least 40), far from the other lands.
export const GOLDEN_DUNE_VORTEX = Object.freeze({ x: 560, z: -265 });
/** Where the page had it, for the record and the tests. */
export const GOLDEN_DUNE_VORTEX_PAGE = Object.freeze({ x: 645, z: -265 });
