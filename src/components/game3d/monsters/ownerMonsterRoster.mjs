// The owner's monsters on the atlas map (owner, 2026-12-05: "add monsters to the map ... throughout the map. Not too
// many. I say no more than about maybe 5 in a group ... Maybe these can be used for quests").
//
// Species come from the owner's pages (models and animations copied as written, tools/owner-monsters/):
//  - BestiaryForge: three per biome (forest, desert, winter);
//  - Phantom Legion: four armored troops, met as a squad led by the Dread Captain;
//  - mini-bosses (owner's picks): the Spirit Shadow Lycanthrope, the Abyssal Leviathan Wyrm and, from BestiaryForge,
//    the Crystalline Ice Golem as a giant. They are built for the dungeons (monsters/ownerMiniBosses.mjs).
// Pure data and placement: no THREE, so tests read it directly.
import { biomeWeights } from '../worlds/fallenSkyAtlas/landscaping/atlasBiomeLandscape.mjs';
import { ATLAS_ISOLATED_ZONES } from '../worlds/fallenSkyAtlas/isolatedZones/zonePolicy.mjs';

/** Every species: where it comes from, its look in the owner's page, how it fights and how its modes are named. */
export const OWNER_MONSTER_SPECIES = Object.freeze({
  // forest
  wolf: Object.freeze({ source: 'bestiary', name: 'Armored Dire Wolf', biome: 'forest', ai: 'aggressive', modes: { idle: 'idle', move: 'walk', attack: 'attack' } }),
  skeleton: Object.freeze({ source: 'bestiary', name: 'Ancient Bone Skeleton', biome: 'forest', ai: 'standard', modes: { idle: 'idle', move: 'walk', attack: 'attack' } }),
  briar: Object.freeze({ source: 'bestiary', name: 'Briarwood Stalker', biome: 'forest', ai: 'standard', modes: { idle: 'idle', move: 'walk', attack: 'attack' } }),
  // desert
  scorpion: Object.freeze({ source: 'bestiary', name: 'Dune-Stalker Scorpion', biome: 'desert', ai: 'aggressive', modes: { idle: 'idle', move: 'walk', attack: 'attack' } }),
  mummy: Object.freeze({ source: 'bestiary', name: 'Tomb Guardian Mummy', biome: 'desert', ai: 'standard', modes: { idle: 'idle', move: 'walk', attack: 'attack' } }),
  basilisk: Object.freeze({ source: 'bestiary', name: 'Sirocco Sand Basilisk', biome: 'desert', ai: 'aggressive', modes: { idle: 'idle', move: 'walk', attack: 'attack' } }),
  // winter
  yeti: Object.freeze({ source: 'bestiary', name: 'Frostfang Ice Yeti', biome: 'winter', ai: 'standard', modes: { idle: 'idle', move: 'walk', attack: 'attack' } }),
  wendigo: Object.freeze({ source: 'bestiary', name: 'Glacier Antler Stalker', biome: 'winter', ai: 'aggressive', modes: { idle: 'idle', move: 'walk', attack: 'attack' } }),
  // the Phantom Legion
  vanguard: Object.freeze({ source: 'legion', name: 'Phantom Vanguard', biome: 'meadow', ai: 'standard', modes: { idle: 'guard', move: 'march', attack: 'attack' } }),
  halberdier: Object.freeze({ source: 'legion', name: 'Spectral Halberdier', biome: 'meadow', ai: 'standard', modes: { idle: 'guard', move: 'march', attack: 'attack' } }),
  marksman: Object.freeze({ source: 'legion', name: 'Wraith Marksman', biome: 'meadow', ai: 'standard', modes: { idle: 'guard', move: 'march', attack: 'attack' } }),
  captain: Object.freeze({ source: 'legion', name: 'Dread Captain', biome: 'meadow', ai: 'standard', modes: { idle: 'guard', move: 'march', attack: 'attack' } }),
});

/**
 * The groups a biome can have: species by member (the first is the leader, one tier up). Five to seven (owner
 * 2026-12-05 17:15: "groups of 5 to 7"). A group's size is picked from its list's length range [min, list.length].
 */
export const OWNER_MONSTER_GROUPS = Object.freeze({
  forest: Object.freeze([
    Object.freeze({ name: 'Dire Wolf Pack', members: ['wolf', 'wolf', 'wolf', 'wolf', 'wolf', 'wolf', 'wolf'], min: 5 }),
    Object.freeze({ name: 'Bone Wardens', members: ['skeleton', 'skeleton', 'briar', 'skeleton', 'skeleton', 'briar', 'skeleton'], min: 5 }),
    Object.freeze({ name: 'Briarwood Thicket', members: ['briar', 'briar', 'wolf', 'briar', 'wolf', 'briar', 'wolf'], min: 5 }),
  ]),
  meadow: Object.freeze([
    Object.freeze({ name: 'Phantom Legion Squad', members: ['captain', 'vanguard', 'halberdier', 'marksman', 'vanguard', 'halberdier', 'marksman'], min: 5 }),
    Object.freeze({ name: 'Dire Wolf Pack', members: ['wolf', 'wolf', 'wolf', 'wolf', 'wolf', 'wolf'], min: 5 }),
    Object.freeze({ name: 'Bone Wardens', members: ['skeleton', 'skeleton', 'skeleton', 'skeleton', 'skeleton', 'skeleton', 'skeleton'], min: 5 }),
  ]),
  desert: Object.freeze([
    Object.freeze({ name: 'Dune-Stalker Nest', members: ['scorpion', 'scorpion', 'scorpion', 'scorpion', 'scorpion', 'scorpion'], min: 5 }),
    Object.freeze({ name: 'Tomb Guardians', members: ['mummy', 'mummy', 'mummy', 'scorpion', 'mummy', 'scorpion', 'mummy'], min: 5 }),
    Object.freeze({ name: 'Basilisk Brood', members: ['basilisk', 'basilisk', 'scorpion', 'basilisk', 'scorpion', 'basilisk'], min: 5 }),
  ]),
  winter: Object.freeze([
    Object.freeze({ name: 'Frostfang Troop', members: ['yeti', 'yeti', 'yeti', 'wendigo', 'yeti', 'wendigo', 'yeti'], min: 5 }),
    Object.freeze({ name: 'Antler Stalkers', members: ['wendigo', 'wendigo', 'wendigo', 'wendigo', 'wendigo', 'wendigo'], min: 5 }),
  ]),
});

export const OWNER_MONSTER_PLACEMENT = Object.freeze({
  seed: 0x5eed05,
  half: 820, // the atlas is 2000 m across; keep off its rim
  oceanX: 740, // east of this is the sea
  step: 70, // candidate grid
  // between two groups (owner 17:15: "place the monsters throughout the map. Kind of space them out"); 2026-12-07: "we
  // need to have more monsters on the map ... more groups ... a lot easier for players to come across a group": 150 -> 105
  spacing: 90,
  maxGroups: 88, // more encounter locations; runtime active budget unchanged
  zoneMargin: 45, // away from towns and the Moon Sanctum (isolatedZones/zonePolicy.mjs)
  avoid: Object.freeze([
    Object.freeze({ x: 0, z: 0, r: 150, why: 'the start (MAP05) and its roads' }),
    Object.freeze({ x: 640, z: -300, r: 90, why: 'the Sand Dragon\'s arena' }),
    Object.freeze({ x: -120, z: -194, r: 45, why: 'the Mossburn cave mouth (worlds/caves/mossburnCave.mjs)' }),
  ]),
  memberRing: 7.5, // members stand around the group's centre at about this radius (room for seven)
  zoneRadius: 16, // how far a member wanders from its post
  levelBase: 3, levelPerMetres: 16, levelMax: 200,
  starterRadius: 190, // low-level ring just outside the protected 150m starter area
});

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The biome family a group site belongs to (forest, meadow, desert, winter). */
export function monsterBiomeAt(x, z) {
  const w = biomeWeights(x, z);
  if (w.ocean > 0.3) return 'water';
  if (w.desert > 0.5 || w.steppe > 0.5 || w.oasis > 0.5) return 'desert';
  if (w.snow > 0.5) return 'winter';
  if (w.forest > 0.5) return 'forest';
  return 'meadow';
}

/** One connected geographic territory per difficulty band, independent of player level.
 * Central beginner square, then south, east, north and west (in atlas coordinates).
 * Boundaries are exclusive on one side; every point has exactly one region.
 */
export function monsterRegionAt(x, z, p = OWNER_MONSTER_PLACEMENT) {
  const edge = 300;
  const make = (id, min, max, depth, span) => ({
    id, min, max, progress: Math.max(0, Math.min(1, depth / span)),
  });
  if (Math.abs(x) <= edge && Math.abs(z) <= edge)
    return make('central', 3, 29, Math.hypot(x,z) - 190, 175);
  if (z < -edge) return make('south', 30, 69, -z - edge, 440);
  if (x > edge) return make('east', 70, 110, x - edge, 370);
  if (z > edge) return make('north', 111, 150, z - edge, 440);
  return make('west', 151, 200, -x - edge, 440);
}

/** A group's level is fixed by its territory and depth within it. */
export function monsterLevelAt(x, z, p = OWNER_MONSTER_PLACEMENT) {
  // Explicit non-production placement overrides retain the older test/sandbox contract.
  if (p.levelMax !== 200) {
    const distance = Math.max(0, Math.hypot(x, z) - (p.starterRadius ?? 0));
    return Math.max(p.levelBase, Math.min(p.levelMax, Math.round(p.levelBase + distance / p.levelPerMetres)));
  }
  const region = monsterRegionAt(x, z, p);
  return Math.round(region.min + (region.max - region.min) * region.progress);
}

const inZone = (x, z, margin) => ATLAS_ISOLATED_ZONES.some((zone) => (zone.kind === 'sanctum'
  ? Math.hypot(x - zone.x, z - zone.z) <= zone.radius + margin
  : Math.abs(x - zone.x) <= zone.halfX + margin && Math.abs(z - zone.z) <= zone.halfZ + margin));

/**
 * The monster groups of the atlas, the same on every client: [{ id, name, biome, center:{x,z}, level,
 * members: [{ id, species, tier, offset:{x,z} }] }]. `avoid`: more circles {x,z,r} to keep clear (the map's sites).
 */
export function planOwnerMonsterGroups({ avoid = [], placement = OWNER_MONSTER_PLACEMENT } = {}) {
  const p = placement;
  const rand = rng(p.seed);
  const blocked = [...p.avoid, ...avoid];
  const candidates = [];
  for (let x = -p.half; x <= p.half; x += p.step) {
    for (let z = -p.half; z <= p.half; z += p.step) {
      const cx = x + (rand() - 0.5) * p.step * 0.8, cz = z + (rand() - 0.5) * p.step * 0.8;
      if (cx > p.oceanX || Math.abs(cx) > p.half || Math.abs(cz) > p.half) continue;
      if (inZone(cx, cz, p.zoneMargin)) continue;
      if (blocked.some((b) => Math.hypot(cx - b.x, cz - b.z) < (b.r || 0))) continue;
      const biome = monsterBiomeAt(cx, cz);
      if (biome === 'water') continue;
      candidates.push({ x: cx, z: cz, biome, key: rand() });
    }
  }
  // spread them out: take the candidate farthest from every group so far, until the map is covered
  const picked = [];
  candidates.sort((a, b) => a.key - b.key);
  if (candidates.length) picked.push(candidates[0]);
  while (picked.length < p.maxGroups) {
    let best = null, bestD = -1;
    for (const c of candidates) {
      const d = Math.min(...picked.map((g) => Math.hypot(c.x - g.x, c.z - g.z)));
      if (d > bestD) { bestD = d; best = c; }
    }
    if (!best || bestD < p.spacing) break;
    picked.push(best);
  }
  // each biome's kinds of group in turn, so every kind is met (the first meadow group is a Phantom Legion squad)
  const turnOf = {};
  return picked.map((site, gi) => {
    const options = OWNER_MONSTER_GROUPS[site.biome];
    turnOf[site.biome] = (turnOf[site.biome] ?? -1) + 1;
    const kind = options[turnOf[site.biome] % options.length];
    const size = Math.min(7, kind.min + Math.floor(rand() * (kind.members.length - kind.min + 1)));
    const id = `owner_group_${String(gi + 1).padStart(2, '0')}`;
    const turn = rand() * Math.PI * 2;
    const members = kind.members.slice(0, size).map((species, i) => {
      const a = turn + (i / size) * Math.PI * 2;
      const r = i === 0 ? 0 : p.memberRing * (0.75 + rand() * 0.5);
      // the leader is one tier up: the Dread Captain a champion, every other leader an elite
      const tier = i === 0 ? (species === 'captain' ? 'champion' : 'elite') : 'normal';
      return Object.freeze({ id: `${id}_${i + 1}`, species, tier, offset: Object.freeze({ x: Math.cos(a) * r, z: Math.sin(a) * r }) });
    });
    return Object.freeze({
      id, name: kind.name, biome: site.biome, center: Object.freeze({ x: Math.round(site.x * 10) / 10, z: Math.round(site.z * 10) / 10 }),
      level: monsterLevelAt(site.x, site.z, p), members: Object.freeze(members),
    });
  });
}
