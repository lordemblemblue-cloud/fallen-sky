// Character-scoped, portable last-world-location record. This is a browser
// checkpoint, NOT movement authority. Live servers must still validate a spawn.
// 'fallen-sky-world' is the owner's atlas (worlds/fallenSkyAssets/playWorld.mjs FALLEN_SKY_PLAY_REGION; owner,
// 2026-12-06: log back in where you logged out). A vortex dungeon or a raid is not saved: logging out there brings the
// player back where they last stood on the atlas.
export const WORLD_CHECKPOINT_REGIONS = Object.freeze([
  'wolfveil', 'forest', 'fallen-sky-world',
]);
const REGION_SET = new Set(WORLD_CHECKPOINT_REGIONS);
const MAX_XZ = 20000;
const finite = value => typeof value === 'number' && Number.isFinite(value);

export function normalizeWorldCheckpoint(raw) {
  if (!raw || raw.version !== 1 || !REGION_SET.has(raw.region)) return null;
  const { x, y, z, yaw } = raw;
  if (![x, y, z, yaw].every(finite) ||
      Math.abs(x) > MAX_XZ || Math.abs(z) > MAX_XZ ||
      y < -1000 || y > 10000 || Math.abs(yaw) > 1e6) return null;
  const savedAt = Number(raw.savedAt);
  if (!Number.isSafeInteger(savedAt) || savedAt < 0) return null;
  return { version: 1, region: raw.region, x, y, z, yaw, savedAt };
}

export function createWorldCheckpointStore(storage, now = () => Date.now()) {
  return {
    read() {
      try {
        const raw = storage.get();
        return raw === null ? null : normalizeWorldCheckpoint(JSON.parse(raw));
      } catch { return null; }
    },
    save(location) {
      const checkpoint = normalizeWorldCheckpoint({ ...location, version: 1, savedAt: now() });
      if (!checkpoint) return false;
      return storage.setChecked(JSON.stringify(checkpoint)) === true;
    },
  };
}
