// The sky lands' bosses (owner, 2026-12-05: "Aetherion's three-phase fight, the Ice Golem on Kazehana, the Sand Basilisk
// on Sirocco, the Dread Captain on Aethelgard"; 2026-12-07: "some of the floating islands are supposed to have bosses
// there which you're supposed to fight"). Each fights in the boss arena the owner's own page built for its land:
//   - Aethelgard: Sovereign's Crucible, the Grand North Boss Arena (page 0, -290): the Dread Captain, a giant.
//   - Kazehana: District 4, Sovereign's Halo Boss Crucible (page -215, -195): the Crystalline Ice Golem.
//   - Sirocco: Part 3, the Solar Ziggurat Citadel & Boss Crater (page -184, -152): the Sand Basilisk, a giant.
//   - Cloudborne: the Northern Citadel Arena (page 0, -475), where the page's sentinel hovers: Aetherion, in three phases.
// The arena centres are the flattest 26 m circle near each arena's middle (measured from the lands' own floors).
//
// Pure data in each land's PAGE coordinates (x, z); skylandBosses.mjs turns a definition into the game's metres for the
// boss runtime (encounters/dungeonBossEncounter.mjs, the moves' format is described in dungeonBossRoster.mjs).
import { SAND_BASILISK } from './dungeonBossRoster.mjs';

const freezeDeep = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(freezeDeep); Object.freeze(o); }
  return o;
};

/** Seconds before a beaten sky boss stands in its arena again. */
export const SKYLAND_BOSS_RESPAWN_SECONDS = 600;
/** The boss is brought in when the player is on its land within this distance of the arena (m), out beyond `release`. */
export const SKYLAND_BOSS_RANGE = Object.freeze({ bring: 170, release: 260, height: 70 });

export const DREAD_CAPTAIN = freezeDeep({
  id: 'skyland_dread_captain', land: 'aethelgard', kind: 'captain',
  name: 'The Dread Captain', title: "Giant · Sovereign's Crucible", level: 28, hpScale: 2.0, scale: 2.1,
  radius: 1.6,
  arena: { page: { x: -5, z: -290 }, radius: 30, bossRadius: 25, height: 8 }, floorLift: 0.1,
  speed: 4.6, reach: 4.2, leashSeconds: 5, wakeDelay: 1.0,
  opening: 'spectral_charge',
  attacks: [
    { id: 'cleave', name: 'Phantom Cleave', anim: 'attack', windup: 0.75, recover: 0.7, damage: 0.08,
      use: { maxDist: 6 }, shapes: [{ kind: 'cone', at: 'self', range: 6.5, arc: 120 }] },
    // the owner's Dread Captain effect: a radial shockwave ring with rising sparks
    { id: 'shockwave', name: 'Radial Shockwave', anim: 'attack', windup: 1.2, recover: 0.9, damage: 0.1,
      use: { maxDist: 9 }, shapes: [{ kind: 'circle', at: 'self', r: 8 }] },
    { id: 'spectral_charge', name: 'Spectral Charge', anim: 'attack', windup: 0.95, recover: 1.0, damage: 0.11,
      use: { minDist: 5, maxDist: 16 }, shapes: [{ kind: 'line', at: 'self', length: 15, width: 3 }], dash: { distance: 15, seconds: 0.5 } },
    // the Legion's marksmen answer their captain: ghost arrows rain where the player stands
    { id: 'legion_volley', name: 'Legion Volley', anim: 'attack', windup: 1.3, recover: 0.8, damage: 0.07, stagger: 0.22,
      use: { maxDist: 28 }, shapes: [{ kind: 'circle', at: 'player', r: 2.2, count: 5, spread: 5 }] },
    { id: 'phantom_ring', name: 'Phantom Ring', anim: 'attack', windup: 1.4, recover: 1.0, damage: 0.1,
      use: { maxDist: 14 }, shapes: [{ kind: 'ring', at: 'self', inner: 5, outer: 13 }] },
  ],
  phases: [
    { below: 1, attacks: ['cleave', 'shockwave', 'spectral_charge'], rest: [1.0, 1.6], speed: 1 },
    { below: 0.5, attacks: ['cleave', 'shockwave', 'spectral_charge', 'legion_volley', 'phantom_ring'], rest: [0.6, 1.1], speed: 1.25,
      opening: 'legion_volley', line: 'The Dread Captain raises his blade, and the Phantom Legion answers from the walls!' },
  ],
  intro: "The Dread Captain stands in Sovereign's Crucible, and the Legion's banners stir!",
  defeat: 'The Dread Captain falls. The Phantom Legion has lost its captain.',
});

export const ICE_GOLEM = freezeDeep({
  id: 'skyland_ice_golem', land: 'kazehana', kind: 'golem',
  name: 'The Crystalline Ice Golem', title: "Sovereign's Halo Boss Crucible", level: 36, hpScale: 2.4, scale: 1.35,
  radius: 2.4,
  arena: { page: { x: -175, z: -235 }, radius: 30, bossRadius: 25, height: 10 }, floorLift: 0.1,
  speed: 3.2, reach: 5.5, leashSeconds: 5, wakeDelay: 1.2,
  opening: 'glacial_slam',
  attacks: [
    { id: 'glacial_slam', name: 'Glacial Slam', anim: 'attack', windup: 1.1, recover: 0.9, damage: 0.1,
      use: { maxDist: 7 }, shapes: [{ kind: 'circle', at: 'self', r: 6.5 }] },
    { id: 'frost_breath', name: 'Frost Breath', anim: 'roar', windup: 1.0, recover: 0.8, damage: 0.08,
      use: { maxDist: 10 }, shapes: [{ kind: 'cone', at: 'self', range: 10, arc: 70 }] },
    { id: 'ice_spikes', name: 'Ice Spikes', anim: 'attack', windup: 1.3, recover: 0.8, damage: 0.07, stagger: 0.3,
      use: { minDist: 4, maxDist: 26 }, shapes: [{ kind: 'circle', at: 'player', r: 2.4, count: 4, spread: 3.8 }] },
    { id: 'avalanche_charge', name: 'Avalanche Charge', anim: 'attack', windup: 1.1, recover: 1.1, damage: 0.12,
      use: { minDist: 6, maxDist: 17 }, shapes: [{ kind: 'line', at: 'self', length: 16, width: 3.4 }], dash: { distance: 16, seconds: 0.6 } },
    { id: 'shatter_ring', name: 'Shatter Ring', anim: 'roar', windup: 1.5, recover: 1.0, damage: 0.1,
      use: { maxDist: 13 }, shapes: [{ kind: 'ring', at: 'self', inner: 5, outer: 12 }] },
  ],
  phases: [
    { below: 1, attacks: ['glacial_slam', 'frost_breath', 'ice_spikes'], rest: [1.2, 1.9], speed: 1 },
    { below: 0.5, attacks: ['glacial_slam', 'frost_breath', 'ice_spikes', 'avalanche_charge', 'shatter_ring'], rest: [0.8, 1.3], speed: 1.25,
      opening: 'shatter_ring', line: 'The Ice Golem cracks, and frost pours from its heart across the crucible!' },
  ],
  intro: 'The Crystalline Ice Golem wakes in the Halo Crucible!',
  defeat: 'The Ice Golem shatters into the wind over Kazehana.',
});

export const SKY_SAND_BASILISK = freezeDeep({
  ...SAND_BASILISK,
  id: 'skyland_sand_basilisk', land: 'sirocco', region: undefined,
  name: 'The Sirocco Sand Basilisk', title: 'Giant · the Solar Ziggurat Crater', level: 32, hpScale: 2.2, scale: 2.3,
  arena: { page: { x: -189, z: -147 }, radius: 30, bossRadius: 25, height: 10 }, floorLift: 0.1,
  home: undefined, homeYaw: undefined,
  phases: SAND_BASILISK.phases.map((phase) => (phase.line
    ? { ...phase, line: 'The Basilisk thrashes, and the sand of the crater boils around it!' } : phase)),
  intro: 'The Sirocco Sand Basilisk bursts from the floor of the Solar Crater!',
  defeat: 'The Sand Basilisk sinks into the crater. The sun-vault is quiet.',
});

export const AETHERION = freezeDeep({
  id: 'skyland_aetherion', land: 'cloudborne', kind: 'aetherion',
  name: 'Aetherion, Sky Ruin Sentinel', title: 'The Northern Citadel Arena', level: 40, hpScale: 3.0, scale: 1,
  radius: 2.2,
  arena: { page: { x: 0, z: -475 }, radius: 34, bossRadius: 28, height: 8 }, floorLift: 0.06,
  speed: 3.6, reach: 6, leashSeconds: 6, wakeDelay: 1.4,
  opening: 'ruin_beam',
  attacks: [
    { id: 'aether_slam', name: 'Aether Slam', anim: 'slam', windup: 1.1, recover: 0.9, damage: 0.1,
      use: { maxDist: 8 }, shapes: [{ kind: 'circle', at: 'self', r: 7 }] },
    { id: 'ruin_beam', name: 'Ruin Beam', anim: 'beam', windup: 1.2, recover: 0.9, damage: 0.1,
      use: { maxDist: 26 }, shapes: [{ kind: 'line', at: 'self', length: 26, width: 2.6 }] },
    { id: 'falling_stars', name: 'Falling Stars', anim: 'storm', windup: 1.3, recover: 0.8, damage: 0.08, stagger: 0.3,
      use: { maxDist: 30 }, shapes: [{ kind: 'circle', at: 'player', r: 2.8, count: 4, spread: 4.5 }] },
    { id: 'blade_halo', name: 'Blade Halo', anim: 'slam', windup: 1.4, recover: 1.0, damage: 0.11,
      use: { maxDist: 13 }, shapes: [{ kind: 'ring', at: 'self', inner: 4, outer: 11 }] },
    { id: 'sky_breaker', name: 'Sky Breaker', anim: 'storm', windup: 1.1, recover: 1.1, damage: 0.12,
      use: { minDist: 6, maxDist: 26 }, shapes: [{ kind: 'circle', at: 'player', r: 5 }], leap: { seconds: 0.8, height: 7, stopShort: 0 } },
    { id: 'ruin_fan', name: 'Ruin Fan', anim: 'beam', windup: 1.3, recover: 1.0, damage: 0.1,
      use: { maxDist: 26 }, shapes: [{ kind: 'line', at: 'self', length: 26, width: 2.4, fan: [-28, 0, 28] }] },
    // stand clear of the core, then step back in before the outer wave
    { id: 'cataclysm', name: 'Cataclysm', anim: 'storm', windup: 1.5, recover: 1.2, damage: 0.12,
      use: { maxDist: 16 }, shapes: [{ kind: 'circle', at: 'self', r: 6.5 }, { kind: 'ring', at: 'self', inner: 6.5, outer: 15, delay: 0.9 }] },
  ],
  phases: [
    { below: 1, attacks: ['aether_slam', 'ruin_beam', 'falling_stars'], rest: [1.2, 1.8], speed: 1 },
    { below: 0.66, attacks: ['aether_slam', 'ruin_beam', 'falling_stars', 'blade_halo', 'sky_breaker'], rest: [0.9, 1.4], speed: 1.2,
      opening: 'blade_halo', line: 'Aetherion\'s blades draw in. The Sentinel is waking fully!' },
    { below: 0.33, attacks: ['aether_slam', 'ruin_fan', 'falling_stars', 'blade_halo', 'sky_breaker', 'cataclysm'], rest: [0.5, 1.0], speed: 1.4,
      opening: 'cataclysm', line: 'Aetherion\'s shell breaks open. The ruin\'s heart burns!' },
  ],
  intro: 'Aetherion, the Sky Ruin Sentinel, turns its burning core toward you!',
  defeat: 'Aetherion falls silent. Cloudborne\'s sky is still.',
});

/** The bosses by the land's key (aethelgard, kazehana, sirocco, cloudborne). */
export const SKYLAND_BOSSES = freezeDeep({ aethelgard: DREAD_CAPTAIN, kazehana: ICE_GOLEM, sirocco: SKY_SAND_BASILISK, cloudborne: AETHERION });

/**
 * A boss's definition in the game's metres: the arena's page centre through `toWorld(x, z)` -> { x, z }, its floor
 * through `floorAt(x, z)` -> y. The boss starts at the arena's centre, facing south.
 */
export function skylandBossInWorld(def, { toWorld, floorAt }) {
  const c = toWorld(def.arena.page.x, def.arena.page.z);
  const y = floorAt(c.x, c.z);
  if (!Number.isFinite(y)) return null;
  return freezeDeep({
    ...def,
    xpTier: 'gateBoss',
    arena: { x: c.x, z: c.z, y, radius: def.arena.radius, bossRadius: def.arena.bossRadius, height: def.arena.height },
    home: { x: c.x, z: c.z }, homeYaw: Math.PI,
  });
}
