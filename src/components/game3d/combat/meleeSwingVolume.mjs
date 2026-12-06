// The space a dagger or sword swing hits (owner, 2026-12-06 14:07: "when you're trying to fight with a dagger or a
// sword, the player doesn't always hit the target in front of them. So I want a radius that will be in front of the
// player by at least their arm length, anything in front of them, which is the height of the player, and the bottom
// of the player's foot. That will be the radius of which when they swing, they hit everything in that particular
// radius. The radius is big because it makes it a lot easier for players to land their attacks.").
//
// Before: one target per swing, the nearest within 2 m of the hero's centre in a 150-degree fan, with no regard to
// height (combat/FreeAimCombatTargets.mjs, which stays as it is for everything else that uses it).
// Now, for a dagger or sword swing: EVERY living enemy any part of whose body is
//  - within `radius` of the hero's centre, flat on the ground: the hero's body, an arm's length (a share of the
//    hero's height, so a taller hero reaches further), the weapon and a forgiving margin;
//  - in front of the hero: the whole front half, side to side (a body that reaches across the line through the hero's
//    shoulders counts);
//  - between the soles of the hero's feet and the top of the head (a little grace either way for slopes and steps).
// The locked-on enemy comes first, then the nearest; at most `maxTargets` (the AoE cap) take the swing.
// This file only measures. When the swing lands (the contact frame), the hit roll, damage and every effect stay
// where they are in GameWorld3D's landStrike; the protected Phantom Blade's timing, moves and passage pick are not
// touched (AGENTS.md: the owner asked for this change to dagger and sword hits).
import { targetBodyVolumes } from './bodyHitVolumes.mjs';

export const MELEE_SWING_VOLUME = Object.freeze({
  standingHeight: 1.7, // m: the hero at height_scale 1 (GameWorld3D's __gw3dPlayerHeight)
  armOfHeight: 0.44, // shoulder to fingertips, as a share of standing height (0.75 m at 1.7 m)
  bodyRadius: 0.35, // m: from the hero's centre to the shoulder's edge
  weaponReach: Object.freeze({ dagger: 0.45, sword: 1.05, longBlade: 1.3 }), // m past the hand
  margin: 0.9, // m: the forgiving part the owner asked for ("the radius is big")
  footGrace: 0.35, // m below the soles (a slope, a step down)
  headGrace: 0.25, // m over the head
  targetHeight: 1.7, // m: an enemy body without a measured height (its scale applies)
  maxTargets: 12,
});

/** Which swing a weapon family makes: 'dagger', 'sword', 'longBlade', or null (not a dagger or a sword). */
export function meleeSwingWeapon(family, { longBlade = false } = {}) {
  if (family === 'dual_blades') return 'dagger';
  if (family === 'sword') return longBlade ? 'longBlade' : 'sword';
  return null;
}

/**
 * The volume of a swing: { x, y, z (the hero's feet), forward: {x, z}, radius, armLength, bottom, top, weapon }.
 * `yaw`: the hero's facing (forward = sin yaw, cos yaw, as heroFacingYaw gives it). `heroHeight` in metres.
 */
export function meleeSwingVolume({ origin, yaw = 0, heroHeight = MELEE_SWING_VOLUME.standingHeight, weapon = 'sword' } = {}) {
  const cfg = MELEE_SWING_VOLUME;
  const height = Number.isFinite(heroHeight) && heroHeight > 0.5 ? heroHeight : cfg.standingHeight;
  const scale = height / cfg.standingHeight;
  const armLength = cfg.armOfHeight * height;
  const reach = cfg.weaponReach[weapon] ?? cfg.weaponReach.sword;
  const feet = Number(origin?.y) || 0;
  return {
    x: Number(origin?.x) || 0, y: feet, z: Number(origin?.z) || 0,
    forward: { x: Math.sin(yaw || 0), z: Math.cos(yaw || 0) },
    radius: (cfg.bodyRadius + reach + cfg.margin) * scale + armLength,
    armLength, weapon,
    bottom: feet - cfg.footGrace, top: feet + height + cfg.headGrace,
  };
}

/** The parts of a target's body as flat circles with a height span: [{ x, z, r, bottom, top }]. */
function bodyParts(target) {
  const volumes = targetBodyVolumes(target);
  if (volumes) {
    return volumes.filter((v) => Number.isFinite(v?.x) && Number.isFinite(v?.z) && v.r > 0)
      .map((v) => ({ x: v.x, z: v.z, r: v.r, bottom: (Number(v.y) || 0) - v.r, top: (Number(v.y) || 0) + v.r }));
  }
  const p = target.group.position;
  const scale = Math.abs(Number(target.group.scale?.y) || 1);
  const tall = Number(target.hitHeight) > 0 ? Number(target.hitHeight) : MELEE_SWING_VOLUME.targetHeight * scale;
  const feet = Number(p.y) || 0;
  return [{ x: p.x, z: p.z, r: Math.max(0, Number(target.hitRadius) || 0), bottom: feet, top: feet + tall }];
}

/**
 * Where a target meets the swing's volume: { distance } (flat, from the hero's centre to the nearest part's surface,
 * 0 when the hero stands inside it), or null when no part of it is in the volume.
 */
export function meleeSwingReaches(volume, target) {
  let best = null;
  for (const part of bodyParts(target)) {
    if (part.top < volume.bottom || part.bottom > volume.top) continue; // over the head or under the feet
    const dx = part.x - volume.x, dz = part.z - volume.z;
    const centre = Math.hypot(dx, dz);
    const edge = Math.max(0, centre - part.r);
    if (edge > volume.radius) continue;
    // in front: some of it reaches past the line through the hero's shoulders
    if (dx * volume.forward.x + dz * volume.forward.z + part.r < 0 && edge > 0) continue;
    if (best === null || edge < best.distance) best = { distance: edge };
  }
  return best;
}

/**
 * Every enemy a dagger or sword swing hits: [{ target, distance, locked }], locked first, then nearest, at most
 * `maxTargets`. The same living, visible, not-yet-defeated rule as the other melee picks.
 */
export function pickMeleeSwingTargets({
  enemies = [], bosses = [], origin, yaw = 0, heroHeight, weapon = 'sword', lockedEnemyId = null,
  maxTargets = MELEE_SWING_VOLUME.maxTargets,
} = {}) {
  if (!origin) return [];
  const volume = meleeSwingVolume({ origin, yaw, heroHeight, weapon });
  const result = [];
  const seen = new Set();
  for (const target of [...enemies, ...bosses]) {
    if (!target?.alive || target.dying || target.defeated || seen.has(target) ||
        target.group?.visible === false || !target.group?.position) continue;
    seen.add(target);
    const hit = meleeSwingReaches(volume, target);
    if (!hit) continue;
    result.push({ target, distance: hit.distance, locked: target.id === lockedEnemyId });
  }
  result.sort((a, b) => Number(b.locked) - Number(a.locked) || a.distance - b.distance);
  return result.slice(0, Math.max(1, maxTargets));
}
