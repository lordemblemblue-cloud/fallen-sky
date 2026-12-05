import {createGoldenDragonSanctum} from './goldenDragonSanctum.mjs';
import {createAbyssalDungeon} from './abyssalDungeon.mjs';
import {RAID_ABYSSAL,RAID_GOLDEN_DRAGON} from './raidRegions.mjs';

// Builds a raid's scene for its region's keyed GameWorld3D mount (nothing is built on import). Both raids answer the
// same calls as the vortex dungeons (entry, groundAt, blocked, interact, nearestUse, canExit, update, dispose, ground,
// roof, zoneName) plus `look` (their background and fog).
export function createRaidDungeon(THREE, scene, region) {
  if (region === RAID_GOLDEN_DRAGON) return createGoldenDragonSanctum(THREE, scene);
  if (region === RAID_ABYSSAL) return createAbyssalDungeon(THREE, scene);
  return null;
}
