import {
  FALLEN_SKY_WORLD_ATLAS_DRAFT_INFO,
  createFallenSkyWorldAtlasDraftManifest,
  sampleFallenSkyWorldDraftHeight,
} from "./worldAtlasDraft.mjs";
import { createFallenSkyOpeningPilotManifest } from "./openingPilot.mjs";
import {
  FALLEN_SKY_ACTOR_HEIGHT,
  collectFallenSkyBlockerShapes,
  createFallenSkyBlockerIndex,
  isFallenSkyCapsuleBlocked,
} from "./collisionShapes.mjs";

/** The blocker index for everything a scene runtime has loaded (call after updateMatrixWorld). */
export function collectFallenSkyPlayBlockers(runtime) {
  return createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
}

export const FALLEN_SKY_PLAY_REGION = "fallen-sky-world";
export const FALLEN_SKY_PLAY_CHUNK_METERS = 64;
export const FALLEN_SKY_PLAY_WORLD_HALF_METERS = FALLEN_SKY_WORLD_ATLAS_DRAFT_INFO.extentMeters.width / 2;
export const FALLEN_SKY_PLAY_START = Object.freeze({
  x: 0,
  y: sampleFallenSkyWorldDraftHeight(0, 13) + 0.23,
  z: 13,
});

const OPENING_SCENERY_PREFIXES = Object.freeze([
  "map02:road:",
  "map02:pine:",
  "map02:broadleaf:",
  "map02:canopy:",
  "map02:canopy-cluster:",
  "map02:forest-detail:",
  "map02:understory:",
  "map02:merchant-staging",
  "map02:merchant-lantern",
  "map02:road-sign",
  "map02:split-boulder",
  "map02:east-cliff",
  "map02:west-cliff",
]);

export function isFallenSkyPlayRegion(region) {
  return region === FALLEN_SKY_PLAY_REGION;
}

export function isInsideFallenSkyPlayBounds(x, z, margin = 0) {
  const half = FALLEN_SKY_PLAY_WORLD_HALF_METERS - Math.max(0, Number(margin) || 0);
  return Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= half && Math.abs(z) <= half;
}

/**
 * Is a standing actor blocked here? `blockers` is the shape index from
 * `collectFallenSkyPlayBlockers` (shape-true boxes, step height ignored) or,
 * for older callers, a list of world boxes. Bad input fails closed.
 */
export function isFallenSkyPlayFootprintBlocked(position, radius, blockers, actorHeight = FALLEN_SKY_ACTOR_HEIGHT) {
  if (![position?.x, position?.y, position?.z, radius, actorHeight].every(Number.isFinite) ||
      radius < 0 || actorHeight <= 0) return true;
  if (blockers?.kind === "fallen-sky-blocker-index") {
    return isFallenSkyCapsuleBlocked(position, radius, blockers, { height: actorHeight });
  }
  if (!Array.isArray(blockers)) return true;
  if (blockers.length && blockers.every((shape) => shape?.kind === "obb" || shape?.kind === "cylinder")) {
    return isFallenSkyCapsuleBlocked(position, radius, blockers, { height: actorHeight });
  }
  return blockers.some((box) =>
    position.x + radius > box.minX && position.x - radius < box.maxX &&
    position.z + radius > box.minZ && position.z - radius < box.maxZ &&
    position.y + actorHeight > box.minY && position.y < box.maxY);
}

export function createFallenSkyPlayableWorldManifest() {
  const atlas = createFallenSkyWorldAtlasDraftManifest();
  const pilot = createFallenSkyOpeningPilotManifest();
  const ids = new Set(atlas.entries.map((entry) => entry.instanceId));
  const openingScenery = pilot.entries
    .filter((entry) => !ids.has(entry.instanceId) && OPENING_SCENERY_PREFIXES.some((prefix) => entry.instanceId.startsWith(prefix)))
    .map((entry) => {
      const y = sampleFallenSkyWorldDraftHeight(entry.position.x, entry.position.z);
      return {
        ...entry,
        position: { ...entry.position, y },
        state: {
          ...entry.state,
          transform: { ...entry.state.transform, posY: y },
        },
      };
    });

  for (const entry of openingScenery) {
    if (ids.has(entry.instanceId)) throw new RangeError("Duplicate world instanceId: " + entry.instanceId);
    ids.add(entry.instanceId);
  }

  return { ...atlas, entries: [...atlas.entries, ...openingScenery] };
}

