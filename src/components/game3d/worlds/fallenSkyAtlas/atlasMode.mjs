// Which map the Fallen Sky play world uses. The owner's Unified 3D World Atlas is the play world,
// live and in preview (owner, 2026-12-03: "The one you are doing is going to be the one that
// replace it in the live and in the preview"). ?fallenSkyMap=fs2 in the address brings back the
// Fallen Sky 2 candidate (worlds/fallenSky2, PR #645), kept in the code for comparison and reversal.
export function isOwnerAtlasMapEnabled(search = globalThis.location?.search || "") {
  return !/(?:^|[?&])fallenSkyMap=fs2(?:&|$)/.test(String(search));
}
