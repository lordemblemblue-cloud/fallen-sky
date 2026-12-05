// Where the two vortex dungeons lead on the owner's atlas, and where their exits put the player back (no imports:
// read by the travel rules, the sand pit and the tests alike).
//
// The owner (2026-12-05): from the Whirlpool Grotto, "a door or a step case ... should teleport you or send you inside
// the water, away from the vortex, where you'll be able to actually swim to the surface, leave the water, and also get
// out"; from the Sand-Fall Cavern, "an opening somewhere close to the dungeon where you'll be able to get out and
// resume your adventure."

const CELL = 2000 / 240; // the atlas terrain grid (PlaneGeometry 2000 m, 240 segments)

/** The desert sand pit: on a vertex of the terrain grid, on the flattest open desert near the Golden Dune Vortex. */
export const ATLAS_SAND_PIT = Object.freeze({
  x: -1000 + 206 * CELL, // 716.67
  z: -1000 + 79 * CELL, // -341.67
  radius: 16.4, // the funnel (the owner's sinkhole page, 8.2 units, 2x across)
  patchHalf: 2 * CELL, // the replaced terrain square: two grid cells each way
  throat: 1.85, // inside this the player is taken down
  hole: 2.1, // the dark abyss
});

/** The cave mouth near the pit and the threshold in front of it where the player comes out of the cavern. */
export const ATLAS_SAND_EXIT = Object.freeze({
  x: ATLAS_SAND_PIT.x + 28.0, z: ATLAS_SAND_PIT.z - 20.0, // 34.4 m from the pit's eye
  openingX: ATLAS_SAND_PIT.x + 30.6, openingZ: ATLAS_SAND_PIT.z - 21.9,
});

/**
 * Out of the grotto into the sea: 49 m from the whirlpool's eye (x 935 z 165, its pull reaches 19.5 m), 5.7 m deep,
 * 18 m from the beach to the west. The player starts swimming `depth` m under the water, facing the beach, and swims
 * up (Jump) or floats up (player/playerSwimState.mjs startUnder: the dive's own rise), then swims to the sand.
 */
export const ATLAS_SEA_RETURN = Object.freeze({ x: 920, z: 118, faceX: 898, faceZ: 118, depth: 2.5 });

/** The orbit camera's yaw that faces the player from (x, z) toward (faceX, faceZ) (GameWorld3D teleportPlayer). */
export const orbitYawFacing = (x, z, faceX, faceZ) => Math.atan2(x - faceX, z - faceZ);
