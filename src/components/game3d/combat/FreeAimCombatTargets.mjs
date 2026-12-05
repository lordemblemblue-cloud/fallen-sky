// Targeting and player movement are separate. No position snapping/teleports.
import { targetBodyVolumes } from './bodyHitVolumes.mjs';
// The ~150° frontal area is forgiving; explicit lock-on is optional in PvE.
export const DEFAULT_FRONTAL_ARC_DEGREES = 150;
export const TARGET_EDGE_GRACE_METERS = 0.65;
export function targetDistance(a, b) {
  if (!a || !b) return Infinity;
  const dx = Number(b.x) - Number(a.x), dz = Number(b.z) - Number(a.z);
  return Number.isFinite(dx) && Number.isFinite(dz) ? Math.hypot(dx, dz) : Infinity;
}
export function isInFacingArc(origin, yaw, target, arcDegrees = DEFAULT_FRONTAL_ARC_DEGREES) {
  const dist = targetDistance(origin, target);
  if (!Number.isFinite(dist)) return false;
  if (dist < 0.05) return true;
  const dx = (target.x - origin.x) / dist, dz = (target.z - origin.z) / dist;
  return dx * Math.sin(yaw || 0) + dz * Math.cos(yaw || 0) >=
    Math.cos((Math.min(180, Math.max(1, arcDegrees)) * Math.PI) / 360);
}
export function pickForwardCombatTargets({
  enemies = [], bosses = [], origin, yaw = 0, maxRange = 3,
  radius = 0, lockedEnemyId = null, allowEdgeGrace = false, arcDegrees = DEFAULT_FRONTAL_ARC_DEGREES,
} = {}) {
  if (!origin || !(maxRange > 0)) return [];
  const cap = Math.max(maxRange, Number(radius) || 0);
  const result = [];
  for (const target of [...enemies, ...bosses]) {
    if (!target?.alive || target.dying || target.defeated ||
        target.group?.visible === false || !target.group?.position) continue;
    const locked = target.id === lockedEnemyId;
    const limit = cap + (allowEdgeGrace && locked ? TARGET_EDGE_GRACE_METERS : 0);
    const arc = locked ? 180 : arcDegrees;
    // A large target: the WHOLE body as it is now (owner 2026-12-05; combat/bodyHitVolumes.mjs). The strike lands
    // when any body part in reach is in front of the hero (or the hero stands inside one); reach = to its surface.
    const volumes = targetBodyVolumes(target);
    let distance;
    if (volumes) {
      distance = Infinity;
      for (const v of volumes) {
        const edge = Math.max(0, Math.hypot(origin.x - v.x, origin.z - v.z) - v.r);
        if (edge > limit || edge >= distance) continue;
        if (edge > 0 && !isInFacingArc(origin, yaw, v, arc)) continue;
        distance = edge;
      }
      if (!Number.isFinite(distance)) continue;
    } else {
      // A target with a hitRadius: reach is measured to its body's edge.
      distance = Math.max(0, targetDistance(origin, target.group.position) - (Number(target.hitRadius) || 0));
      if (distance > limit) continue;
      // An explicit live lock helps acquire a sidestepping opponent inside range,
      // but never targets someone behind the hero, nor teleports the player.
      if (!isInFacingArc(origin, yaw, target.group.position, arc)) continue;
    }
    result.push({ target, distance, locked });
  }
  result.sort((a, b) => Number(b.locked) - Number(a.locked) || a.distance - b.distance);
  // AoE hits all eligible PvE enemies in a bounded area; ordinary skill hits
  // consume only the foremost target. PvP targeting stays exclusively in duel logic.
  return radius > 0 ? result.slice(0, 12) : result.slice(0, 1);
}
