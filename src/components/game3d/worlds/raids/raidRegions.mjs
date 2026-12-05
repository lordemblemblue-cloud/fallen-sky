// The owner's two boss raids, reached from the Escape menu's Raids tile (owner, 2026-12-05: "It is an actual dungeon,
// which is a boss raid. This was just simply something you teleport to that can be accessed from the menu, but for
// right now, it just need to be integrated"; both raids chosen as menu raids). Each raid is its own region: a keyed
// GameWorld3D remount builds it (raidDungeons.mjs) and tears it down again. Nothing heavy is imported here, so
// GameView and the menu can read the list without loading the raids.
import {FS2_OVERWORLD,isFS2Dungeon} from '../fallenSky2/vortexTravel.mjs';

export const RAID_GOLDEN_DRAGON = 'fallen-sky-raid-golden-dragon';
export const RAID_ABYSSAL = 'fallen-sky-raid-abyssal-dungeon';

/** The menu's list, in the pages' own words. */
export const RAIDS = Object.freeze([
  Object.freeze({
    id: RAID_GOLDEN_DRAGON,
    title: 'The Golden Dragon Sanctum',
    subtitle: 'Boss raid · eleven zones to the Dragon Throne',
    description: 'From the natural cave entrance down the Z-staircase, past the secret vault, the crystal cavern and the lunar shrine, to the 55 m sanctum and the dragon’s resting platform.',
  }),
  Object.freeze({
    id: RAID_ABYSSAL,
    title: 'The Abyssal Dungeon',
    subtitle: 'Boss raid · the Greco-Roman Ruined Complex',
    description: 'The Grand Ruined Hall, the sunken basement and the boss arena, the chasm causeway, the Hall of Pendulums, the Four-Way Rotunda, the catacombs and the hidden Rare Equipment Vault.',
  }),
]);

export const isRaidRegion = (region) => region === RAID_GOLDEN_DRAGON || region === RAID_ABYSSAL;
export const raidInfo = (region) => RAIDS.find((raid) => raid.id === region) || null;
/** The scenes that run local-only (no world server, duels or remote players): the vortex dungeons and the raids. */
export const isLocalDungeonRegion = (region) => isFS2Dungeon(region) || isRaidRegion(region);
/** The `source` of a raid's game3dPortalTravel event. */
export const RAID_TRAVEL_SOURCES = Object.freeze({menu: 'raid-menu', exit: 'raid-exit'});

/**
 * Travel the game accepts for raids: from the Fallen Sky world into a raid by the menu; out of a raid back to the
 * Fallen Sky world by the menu (Leave raid), the raid's own exit (the sanctum's post-battle exit) or falling in battle.
 * Nothing else: no raid to raid, no raid from another map.
 */
export function raidTravelAllowed(from, target, source) {
  return (from === FS2_OVERWORLD && isRaidRegion(target) && source === RAID_TRAVEL_SOURCES.menu) ||
    (isRaidRegion(from) && target === FS2_OVERWORLD &&
      [RAID_TRAVEL_SOURCES.menu, RAID_TRAVEL_SOURCES.exit, 'death-respawn'].includes(source));
}

/**
 * Where the player comes back to: where they stood when they left for the raid (GameView keeps it), if it is a real
 * point; null means the Fallen Sky world's own start.
 */
export function raidReturnLanding(origin) {
  if (!origin || ![origin.x, origin.y, origin.z].every(Number.isFinite)) return null;
  return {x: origin.x, y: origin.y, z: origin.z, yaw: Number.isFinite(origin.yaw) ? origin.yaw : 0, exit: 'raid-return'};
}
