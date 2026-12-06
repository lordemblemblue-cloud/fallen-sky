// The bosses of the vortex dungeons and the menu raids, and each one's way out by its entrance (owner, 2026-12-05:
// "Each boss should have their own attack patterns as well. They should be able to attack you ... and make sure that
// you're able to exit the dungeon as well. The same way you came in, it should be the same way you'll be able to
// leave"). The owner's picks: the Sand Basilisk as a giant in the Sand-Fall Cavern, the Leviathan Wyrm in the Whirlpool
// Grotto, the golden story dragon in the Golden Dragon Sanctum, the Lycanthrope in the Abyssal Dungeon; dungeons at
// level 20, raids at level 30; boss loot; no respawn.
//
// Pure data (no three.js): the runtime is dungeonBossEncounter.mjs, the moves' logic bossAttackPatterns.mjs.
// Places are the game's metres in each dungeon's own space, read from its geometry (groundAt / blocked) when chosen:
// - Sand-Fall Cavern: the Sunken Sun-Disc Pantheon court, a 20 m floor at 1.35 m round a monument, a ring of pillars.
// - Whirlpool Grotto: the Carved Rotunda Mosaic, a floor at 1.65 m, entered from its ceremonial portal at z -76.
// - Golden Dragon Sanctum: the 55 m dome (floor 0, z 122-230) behind the boss gate at z 118.
// - Abyssal Dungeon: the 100 m boss arena (floor -8 m, x 49-150, z 129-229) behind the South Vault Door.
//
// `floorLift` (m): how far the arena's drawn floor stands above its walkable height (measured by raycasting the dungeon's
// meshes), so the floor warnings are painted on what the player sees; an exit's `lift` does the same for its light.
//
// A move: { id, name, anim (the owner's animation for it), windup (s, the warning on the floor), recover (s),
//   damage (share of the player's max HP per hit, before the level-gap rule), use: { minDist, maxDist } (m),
//   shapes: [{ kind: circle | ring | cone | line, at: self | player, sizes (m; cone arc in degrees),
//   count, spread, fan: [degrees], delay }], stagger (s between drops), repeats: [s] (more hits of the same shapes),
//   dash: { distance, seconds } | leap: { seconds, height, stopShort } }.
import {FS2_SAND,FS2_WATER} from '../worlds/fallenSky2/vortexTravel.mjs';
import {RAID_ABYSSAL,RAID_GOLDEN_DRAGON} from '../worlds/raids/raidRegions.mjs';

const freezeDeep = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(freezeDeep); Object.freeze(o); }
  return o;
};

export const SAND_BASILISK = freezeDeep({
  id: 'dungeon_sand_basilisk', region: FS2_SAND, kind: 'basilisk',
  name: 'Sirocco Sand Basilisk', title: 'Giant · Sand-Fall Cavern', level: 20, hpScale: 1.2, scale: 2.2, xp: 30, // xp: the game's cave-boss tier
  radius: 2.2, // its body against walls and pillars
  arena: { x: 0, z: -44, radius: 19, bossRadius: 15.5, y: 1.35, height: 3.5 },
  floorLift: 0.3, // the court's drawn flagstones stand 0.22-0.26 m above its walkable height
  home: { x: 0, z: -33 }, homeYaw: 0,
  speed: 4.2, reach: 5.5, leashSeconds: 4, wakeDelay: 1.0,
  opening: 'tail_sweep',
  attacks: [
    { id: 'crested_bite', name: 'Crested Bite', anim: 'attack', windup: 0.8, recover: 0.7, damage: 0.09,
      use: { maxDist: 7 }, shapes: [{ kind: 'cone', at: 'self', range: 7.5, arc: 80 }] },
    { id: 'tail_sweep', name: 'Tail Sweep', anim: 'attack', windup: 1.1, recover: 0.9, damage: 0.08,
      use: { maxDist: 7.5 }, shapes: [{ kind: 'circle', at: 'self', r: 7.5 }] },
    { id: 'sand_spit', name: 'Sand Spit', anim: 'attack', windup: 1.3, recover: 0.8, damage: 0.07, stagger: 0.35,
      use: { minDist: 5, maxDist: 24 }, shapes: [{ kind: 'circle', at: 'player', r: 2.4, count: 3, spread: 3.4 }] },
    { id: 'burrow_charge', name: 'Burrowing Charge', anim: 'attack', windup: 1.0, recover: 1.0, damage: 0.12,
      use: { minDist: 5, maxDist: 17 }, shapes: [{ kind: 'line', at: 'self', length: 17, width: 3.6 }],
      dash: { distance: 17, seconds: 0.55 } },
    { id: 'sand_storm', name: 'Quicksand Storm', anim: 'attack', windup: 1.4, recover: 0.9, damage: 0.07, stagger: 0.25,
      use: { maxDist: 26 }, shapes: [{ kind: 'circle', at: 'player', r: 2.6, count: 5, spread: 4.2 }] },
  ],
  phases: [
    { below: 1, attacks: ['crested_bite', 'tail_sweep', 'sand_spit'], rest: [1.1, 1.8], speed: 1 },
    { below: 0.5, attacks: ['crested_bite', 'tail_sweep', 'burrow_charge', 'sand_storm'], rest: [0.7, 1.2], speed: 1.25,
      opening: 'burrow_charge', line: 'The Basilisk thrashes, and the sand boils under the court!' },
  ],
  intro: 'The Sirocco Sand Basilisk rises from the sand of the Pantheon court!',
  defeat: 'The Sand Basilisk is beaten. The way out is where you came in, under the sand-fall.',
});

export const LEVIATHAN_WYRM = freezeDeep({
  id: 'dungeon_leviathan_wyrm', region: FS2_WATER, kind: 'wyrm',
  name: 'Abyssal Leviathan Wyrm', title: 'Whirlpool Grotto', level: 20, hpScale: 1.3, scale: 1.0, xp: 30,
  radius: 2.0,
  arena: { x: 0, z: -104, radius: 18, bossRadius: 11, y: 1.65, height: 3.5 },
  floorLift: 0.06, // the rotunda's flagstones
  home: { x: 0, z: -113 }, homeYaw: 0, // facing north, toward the ceremonial portal the player comes in by
  speed: 1.8, reach: 7, leashSeconds: 4, wakeDelay: 1.2,
  opening: 'sword_barrage',
  attacks: [
    { id: 'sword_barrage', name: 'Water-Sword Barrage', anim: 'barrage', windup: 1.1, recover: 0.8, damage: 0.07,
      use: { maxDist: 21 }, shapes: [{ kind: 'line', at: 'self', length: 21, width: 1.9, fan: [-20, 0, 20] }] },
    { id: 'tempest_ring', name: 'Tempest Ring', anim: 'tempest', windup: 1.5, recover: 0.9, damage: 0.10,
      use: { maxDist: 12 }, shapes: [{ kind: 'ring', at: 'self', inner: 4.5, outer: 12 }] },
    { id: 'tidal_crash', name: 'Tidal Crash', anim: 'finisher', windup: 1.6, recover: 1.0, damage: 0.12,
      use: { maxDist: 28 }, shapes: [{ kind: 'circle', at: 'player', r: 4.2 }] },
    // stand clear of the eye, then step back in before the outer wave
    { id: 'maelstrom', name: 'Maelstrom', anim: 'tempest', windup: 1.4, recover: 1.0, damage: 0.10,
      use: { maxDist: 16 }, shapes: [
        { kind: 'circle', at: 'self', r: 6.5 },
        { kind: 'ring', at: 'self', inner: 6.5, outer: 14, delay: 0.9 },
      ] },
  ],
  phases: [
    { below: 1, attacks: ['sword_barrage', 'tempest_ring', 'tidal_crash'], rest: [1.3, 2.0], speed: 1 },
    { below: 0.5, attacks: ['sword_barrage', 'tempest_ring', 'tidal_crash', 'maelstrom'], rest: [0.8, 1.3], speed: 1.3,
      opening: 'maelstrom', line: 'The Leviathan Wyrm calls the whirlpool down into the rotunda!' },
  ],
  intro: 'The Abyssal Leviathan Wyrm surfaces in the Carved Rotunda!',
  defeat: 'The Leviathan Wyrm sinks. The way out is where you came in, up through the whirlpool.',
});

export const SHADOW_LYCANTHROPE = freezeDeep({
  id: 'raid_shadow_lycanthrope', region: RAID_ABYSSAL, kind: 'lycanthrope',
  name: 'Spirit Shadow Lycanthrope', title: 'Raid boss · the Abyssal arena', level: 30, hpScale: 1.3, scale: 1.5, xp: 50, // the gate-boss tier
  radius: 1.4,
  arena: { x: 99.5, z: 179, radius: 47, bossRadius: 44, y: -8, height: 4 },
  floorLift: 0.1, // the arena's slabs
  home: { x: 99.5, z: 190 }, homeYaw: Math.PI, // facing south-west toward the arena's way in
  speed: 5.6, reach: 3.6, leashSeconds: 5, wakeDelay: 0.9,
  opening: 'shadow_pounce',
  attacks: [
    { id: 'rending_claws', name: 'Rending Claws', anim: 'rend', windup: 0.65, recover: 0.6, damage: 0.07,
      use: { maxDist: 5 }, repeats: [0.45], shapes: [{ kind: 'cone', at: 'self', range: 5.5, arc: 110 }] },
    { id: 'whip_lash', name: 'Shadow Whip', anim: 'whip', windup: 0.9, recover: 0.7, damage: 0.09,
      use: { maxDist: 11 }, shapes: [{ kind: 'line', at: 'self', length: 12, width: 2.4 }] },
    { id: 'shadow_pounce', name: 'Shadow Pounce', anim: 'rend', windup: 1.0, recover: 0.9, damage: 0.11,
      use: { minDist: 5, maxDist: 24 }, shapes: [{ kind: 'circle', at: 'player', r: 3.6 }],
      leap: { seconds: 0.6, height: 4, stopShort: 2.4 } }, // lands beside the player, its claws on them
    { id: 'shadow_sweep', name: 'Shadow Sweep', anim: 'whip', windup: 0.85, recover: 0.7, damage: 0.08,
      use: { maxDist: 5 }, shapes: [{ kind: 'circle', at: 'self', r: 5.5 }] },
    { id: 'blood_moon_howl', name: 'Blood-Moon Howl', anim: 'howl', windup: 1.6, recover: 1.1, damage: 0.13,
      use: { maxDist: 9 }, shapes: [{ kind: 'circle', at: 'self', r: 8.5 }] },
  ],
  phases: [
    { below: 1, attacks: ['rending_claws', 'whip_lash', 'shadow_pounce', 'shadow_sweep'], rest: [0.9, 1.5], speed: 1 },
    { below: 0.5, attacks: ['rending_claws', 'whip_lash', 'shadow_pounce', 'shadow_sweep', 'blood_moon_howl'], rest: [0.5, 1.0],
      speed: 1.3, opening: 'blood_moon_howl', line: 'The Lycanthrope howls at a moon it cannot see, and its shadow grows!' },
  ],
  intro: 'The Spirit Shadow Lycanthrope stalks out of the dark of the arena!',
  defeat: 'The Shadow Lycanthrope falls. The way out is back at the Grand Ruined Hall, where you came in.',
});

/** The golden story dragon (story/threads/storyDragonEncounter.mjs): its own three-stage move set. */
export const GOLDEN_DRAGON = freezeDeep({
  id: 'raid_golden_dragon', region: RAID_GOLDEN_DRAGON, kind: 'dragon',
  name: 'The Sovereign Golden Dragon', title: 'Raid boss · the Dragon Sanctum', level: 30,
  palette: 'sand', // the owner's dragon in its golden desert palette
  hpScale: 1.2, damageScale: 1.1, xp: 50,
  arena: { x: 0, z: 175, radius: 46, y: 0, height: 3, minZ: 121 }, // the dome, past the boss gate at z 118
  intro: 'SOVEREIGN DRAGON AWAKENED: the Golden Dragon rises over the sanctum seal!',
  defeat: 'SANCTUM RESTORED: the Golden Dragon is beaten. Leave by the post-battle exit on the dais, or back the way you came.',
});

export const DUNGEON_BOSSES = freezeDeep({
  [FS2_SAND]: SAND_BASILISK,
  [FS2_WATER]: LEVIATHAN_WYRM,
  [RAID_ABYSSAL]: SHADOW_LYCANTHROPE,
  [RAID_GOLDEN_DRAGON]: GOLDEN_DRAGON,
});

/**
 * The way out by the entrance: where the player arrives, a pillar of light to walk back into (or press E at).
 * It arms once the player has walked `arm` metres from it, so arriving never sends them straight back.
 * Leaving by it is the dungeon's own exit: a vortex dungeon puts the player on the atlas by its pit or whirlpool
 * (vortexTravel fs2ReturnLanding), a raid where they stood when they opened it (raidRegions raidReturnLanding).
 */
export const DUNGEON_ENTRANCE_EXITS = freezeDeep({
  // under the sand-fall the player drops through (the cavern's entry, 0, 56; floor 1.57 m)
  [FS2_SAND]: { x: 0, z: 56, radius: 2.4, arm: 5.5, lift: 0.65, label: 'Climb the sand-fall back out' }, // on the sand heap
  // in the plunge pool under the whirlpool's mouth (the grotto's entry, 0, 148)
  [FS2_WATER]: { x: 0, z: 148, radius: 3.2, arm: 6.5, height: 4, label: 'Rise back up through the whirlpool' },
  // the natural cave entrance, 2.9 m behind where the raid puts the player (its back wall is at z -39)
  [RAID_GOLDEN_DRAGON]: { x: 2.4, z: -37.4, radius: 1.3, arm: 4.4, lift: 0.1, label: 'Leave the sanctum the way you came in' },
  // the Grand Ruined Hall, 6 m behind where the raid puts the player
  [RAID_ABYSSAL]: { x: 0, z: -84, radius: 2.2, arm: 5.5, lift: 0.1, label: 'Leave the dungeon the way you came in' },
});

export const dungeonBossFor = (region) => DUNGEON_BOSSES[region] || null;
export const entranceExitFor = (region) => DUNGEON_ENTRANCE_EXITS[region] || null;

/**
 * The Mossburn cave's guardian (worlds/caves/mossburnCave.mjs, the atlas): the Lycanthrope's moves in the cave's boss
 * sanctum (about 18 x 15 m), at the player's level as before, as a mini-boss (its own size and health). Its arena is a
 * circle round where the cave puts it; the cave keeps its own notices and its way back out.
 */
export function mossburnGuardianDef({ x, y, z }, level) {
  return freezeDeep({
    ...SHADOW_LYCANTHROPE,
    id: 'mossburn_lycanthrope', region: 'fallen-sky-world', title: 'Mossburn cave', level: Math.max(1, Math.round(level || 1)),
    hpScale: 1.6, scale: 1, xp: 12,
    arena: { x, z, radius: 13, bossRadius: 10.5, y, height: 4 }, floorLift: 0.12,
    home: { x, z }, homeYaw: 0,
    intro: "The Spirit Shadow Lycanthrope guards Sovereign's Maw!",
    defeat: null,
  });
}
