import { FS2_OVERWORLD, FS2_WATER } from "../../fallenSky2/vortexTravel.mjs";

// The atlas's Eastern Sea Vortex (MAP31, x 915 z 165) as the way down into the owner's Whirlpool Grotto.
//
// The owner (2026-12-03): "When you get pulled into this vortex, it's supposed to teleport you to that other map that we
// had for the vortex ... the underground vortex map, which was supposed to act like a dungeon." That map is the owner's
// subterranean_whirlpool_grotto_forgotten_brick_ruins.html as main's Fallen Sky 2 already plays it (region FS2_WATER,
// nativeDungeon.mjs). GameView's travel rules for it (fs2TravelAllowed: down only by a capture, up only by its exit or
// death) are used as they are, and so is its way back (fs2ReturnLanding: x 899 z 165, on the atlas the wet sand at the
// shore, 36 m west of the eye). This file adds the atlas's own whirlpool.
//
// Where: the atlas's ink wind vortex stands on the slope of its ocean shelf (the shore is at x ≈ 898, its base reaches
// x 881-943, and the sea is a flat 6.5 m deep only from x 930 east). The page's funnel is 4.1 m deep, so the whirlpool's
// eye is at x 935, under the sea-side half of the ink vortex, where the whole disc is water and the funnel clears the
// floor; its rim to the west runs into the shallows the page's own shore lapping and foam are made for.

export const ATLAS_OVERWORLD = FS2_OVERWORLD; // "fallen-sky-world", FALLEN_SKY_PLAY_REGION
export const ATLAS_WATER_GROTTO = FS2_WATER;
export const ATLAS_VORTEX_SOURCE = "fallen-sky-2-capture"; // the source GameView's fs2TravelAllowed takes down

/**
 * The whirlpool: under the atlas's ocean vortex, the owner's page scaled `scale` times across (its 16.8-unit water
 * disc becomes 25.2 m), the pull out to the page's 13-unit swim limit, the throat where the player is taken.
 */
export const ATLAS_WHIRLPOOL = Object.freeze({
  x: 935, z: 165, waterY: -0.35, // the atlas water plane
  scale: 1.5,
  discRadius: 25.2, // 16.8 page units
  pullRadius: 19.5, // 13 page units: the page keeps its swimmer inside 12.2 and swirls it from 1.2 to 13
  throat: 1.6, // inside this the player is taken down
  spin: 0.72, // the page's default Vortex Spin & Suction
  wave: 0.55, // the page's default Surface Wave Chop
});

/**
 * One frame of the whirlpool on a swimmer: a displacement, never a controller. The swirl is the page's own tangential
 * drag ((1.6 + spin·3.2)·e^(−r/9.5) page units a second, page lines 884-893); the inward pull is the page's foam drift
 * ((0.12 + spin·0.35) units a second, lines 980-981), growing to four times that at the throat (our choice: the page's
 * swimmer is only swirled, never taken). `waterAt(x, z)` is the swim surface; a player more than 1.8 m from it (in the
 * air, or far below) is left alone, as is anyone `blocked` (mounted, gliding, jumping).
 * Returns null, { captured: true, target, dx: 0, dz: 0 } or { captured: false, dx, dz }.
 */
export function stepAtlasWhirlpool(position, dt, { waterAt, blocked = false, w = ATLAS_WHIRLPOOL } = {}) {
  if (blocked || ![position?.x, position?.y, position?.z, dt].every(Number.isFinite) || dt <= 0) return null;
  dt = Math.min(dt, 0.1);
  const dx = position.x - w.x, dz = position.z - w.z, r = Math.hypot(dx, dz);
  if (r >= w.pullRadius) return null;
  const surface = waterAt?.(position.x, position.z);
  if (!Number.isFinite(surface) || Math.abs(position.y - surface) > 1.8) return null;
  if (r <= w.throat) return { captured: true, target: ATLAS_WATER_GROTTO, dx: 0, dz: 0 };
  const rp = r / w.scale; // page units
  const slope = 1 - r / w.pullRadius;
  const tangential = (1.6 + w.spin * 3.2) * Math.exp(-rp / 9.5) * w.scale;
  const inward = (0.12 + w.spin * 0.35) * w.scale * (1 + 3 * slope);
  const nx = dx / r, nz = dz / r;
  const pull = Math.min(r - w.throat * 0.5, inward * dt);
  // the page turns its swimmer with (−z, x): counter-clockwise seen from above
  return { captured: false, dx: -nx * pull - nz * tangential * dt, dz: -nz * pull + nx * tangential * dt };
}
