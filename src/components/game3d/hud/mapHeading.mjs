// The way the player is heading, for the arrow on the minimap and the world map (owner, 2026-12-07: "The map, it
// doesn't show the correct direction you're traveling in").
//
// Both maps are drawn north-up with +z at the top and +x to the right, so an arrow at angle a (degrees clockwise from
// up) points along the world direction (sin a, cos a). The world publishes `heading`, the body's facing:
// atan2(facing.x, facing.z) of its local +z (the way it walks and runs). Before that is known, the camera's own forward
// is used: the camera looks along (sin(yaw + PI), cos(yaw + PI)) (player/Game3DGame2Camera.mjs), which is why
// rotating by the bare camera yaw drew the arrow backwards.
export function mapHeadingRadians(position) {
  if (Number.isFinite(position?.heading)) return position.heading;
  if (Number.isFinite(position?.yaw)) return position.yaw + Math.PI;
  return 0;
}
export function mapArrowDegrees(position) {
  const deg = (mapHeadingRadians(position) * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}
