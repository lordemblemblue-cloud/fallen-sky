// Which map the Fallen Sky play world uses. The owner's Unified 3D World Atlas is the base map
// (owner, 2026-12-03); ?fallenSkyMap=draft in the address brings back the earlier streamed
// 8 km draft map (worlds/fallenSkyAssets), kept for comparison and reversal.
export function isOwnerAtlasMapEnabled(search = globalThis.location?.search || "") {
  return !/(?:^|[?&])fallenSkyMap=draft(?:&|$)/.test(String(search));
}
