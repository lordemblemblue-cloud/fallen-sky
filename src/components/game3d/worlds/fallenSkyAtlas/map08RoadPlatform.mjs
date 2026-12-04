// Owner road obstruction report, 2026-12-04. The MAP08 sanctuary is built
// on a 42 x .8 x 42 limestone slab directly across the regional road.
// Remove only that exact decorative base, not the ritual seal or archways.
export function removeMap08RoadPlatform(world) {
 const group = world.landmarksGroup.children.find(o => o.userData?.data?.code === "MAP08");
 if (!group) return { removed: 0, reason: "map08-not-found" };
 const platforms = group.children.filter(o => {
  const p = o.geometry?.parameters;
  return o.isMesh && o.geometry.type === "BoxGeometry" && p.width === 42 &&
   p.height === .8 && p.depth === 42 && o.position.x === 0 &&
   o.position.z === 0 && o.position.y === .4 && o.material === world.MAT.limestone;
 });
 // Fail closed if the authored model changes or has ambiguous duplicates.
 if (platforms.length !== 1) return { removed: 0, reason: "platform-not-unique" };
 const platform = platforms[0];
 // Retain the geometry for normal world disposal; hidden objects are skipped
 // by the existing collision/floor classifier. No invisible blocker remains.
 platform.visible = false;
 platform.userData.ownerRoadObstructionRemoved = true;
 return { removed: 1, platform };
}
