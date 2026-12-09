// Ogre camps on the atlas map (owner, 2026-12-05: "We also have some ogres that are crazy there. You can use some of
// those as well ... one of the maps that was unloaded, I believe it was the first map ... it had models, like a mob
// that was already there, and it had animations as well. You can reuse those.").
//
// The first map's mob is Wolfveil's crazed horde (wolfveil/WolfveilZombieOwnerAssets.mjs: the owner's mesh, rig and
// six clips: idle, idle variant, run, attack, dying, death), run by its own runtime (WolfveilZombieHordeRuntime.js) and
// the game's own enemy AI. Here they are planned as ogre camps on the atlas, drawn larger (OGRE_HEIGHT), spread over
// the map apart from the owner's monster groups (monsters/ownerMonsterRoster.mjs) and kept out of towns, the Moon
// Sanctum, the start, the dragon arena and the cave mouth, as those groups are.
//
// Owner, 2026-12-05 21:03: "bring those back so that way they can spawn. I say groups of 5 should be enough. Different
// levels, etc." Every camp is five ogres, and no two ogres of a camp are the same level: a chief two levels over the
// camp (one tier up, an elite) and four around the camp's level (LEVEL_SPREAD). Camps are spaced closer than before,
// so there are more of them over the green country. 21:17: "reduce their poly count": the horde's mesh is simplified
// once on load (monsters/lowPolySkinned.mjs, OGRE_MESH_DETAIL).
import {
  planOwnerMonsterGroups, monsterBiomeAt, monsterLevelAt, monsterRegionAt, OWNER_MONSTER_PLACEMENT,
} from './ownerMonsterRoster.mjs';
import { zombieXPForKill } from '../wolfveil/WolfveilZombieCamps.mjs';
import { ATLAS_ISOLATED_ZONES } from '../worlds/fallenSkyAtlas/isolatedZones/zonePolicy.mjs';

export const ATLAS_OGRE_CAMPS = Object.freeze({
  seed: 0x0613e5,
  camps: 20,
  sizeMin: 5, sizeMax: 5, // owner 21:03: "groups of 5 should be enough"
  // each ogre's level against its camp's: the chief (first) is two over and one tier up, the others around it
  levelSpread: Object.freeze([2, 1, 0, -1, -2]),
  chiefTier: 'elite',
  height: 2.35, // m: an ogre, not a man (the horde's own figure is drawn 1.7 m on its first map)
  awayFromGroups: 75, // m from any of the owner's monster groups
  spacing: 140, // m between two ogre camps
  step: 50,
  biomes: Object.freeze(['meadow', 'forest']), // green country: the horde's own home
});

/** How much of the horde mesh's triangles the ogres keep (owner 21:17: "reduce their poly count"). */
export const OGRE_MESH_DETAIL = Object.freeze({ ratio: 0.4, minTriangles: 2500 });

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

const inZone = (x, z, margin) => ATLAS_ISOLATED_ZONES.some((zone) => (zone.kind === 'sanctum'
  ? Math.hypot(x - zone.x, z - zone.z) <= zone.radius + margin
  : Math.abs(x - zone.x) <= zone.halfX + margin && Math.abs(z - zone.z) <= zone.halfZ + margin));

const GOLDEN_ANGLE = 2.399963229728653;

/**
 * The ogre camps, the same on every client: { camps: [{ id, label, x, z, level, levels:[min,max], size }], spawns }
 * where spawns are the horde runtime's spawn records (one per ogre, each with its own level, tier and name).
 */
export function planAtlasOgreCamps({ groups = planOwnerMonsterGroups(), cfg = ATLAS_OGRE_CAMPS, placement = OWNER_MONSTER_PLACEMENT } = {}) {
  const rand = rng(cfg.seed);
  const p = placement;
  const candidates = [];
  for (let x = -p.half; x <= p.half; x += cfg.step) {
    for (let z = -p.half; z <= p.half; z += cfg.step) {
      const cx = x + (rand() - 0.5) * cfg.step * 0.8, cz = z + (rand() - 0.5) * cfg.step * 0.8;
      if (cx > p.oceanX || Math.abs(cx) > p.half || Math.abs(cz) > p.half) continue;
      if (inZone(cx, cz, p.zoneMargin)) continue;
      if (p.avoid.some((b) => Math.hypot(cx - b.x, cz - b.z) < (b.r || 0))) continue;
      if (!cfg.biomes.includes(monsterBiomeAt(cx, cz))) continue;
      const fromGroups = Math.min(Infinity, ...groups.map((g) => Math.hypot(cx - g.center.x, cz - g.center.z)));
      if (fromGroups < cfg.awayFromGroups) continue;
      candidates.push({ x: cx, z: cz, fromGroups, key: rand() });
    }
  }
  // spread out: each next camp is the candidate farthest from the camps (and groups) so far
  const picked = [];
  candidates.sort((a, b) => a.key - b.key);
  while (picked.length < cfg.camps && candidates.length) {
    let best = null, bestD = -1;
    for (const c of candidates) {
      const d = Math.min(c.fromGroups * 1.6, ...picked.map((q) => Math.hypot(c.x - q.x, c.z - q.z)));
      if (d > bestD) { bestD = d; best = c; }
    }
    if (!best || (picked.length && bestD < cfg.spacing)) break;
    picked.push(best);
  }
  const spread = cfg.levelSpread;
  const camps = picked.map((c, i) => {
    const level = monsterLevelAt(c.x, c.z, p);
    const size = cfg.sizeMin + Math.floor(rand() * (cfg.sizeMax - cfg.sizeMin + 1));
    // Shift the five-level spread at the boundaries, instead of clamping
    // individual ogres into duplicate levels or cross their territory's level range.
    const offsets = Array.from({ length: size }, (_, k) => spread[k] ?? 0);
    const region = p.levelMax === 200 ? monsterRegionAt(c.x, c.z, p) : { min: p.levelBase, max: p.levelMax };
    const { min, max } = region;
    const center = Math.max(min - Math.min(...offsets), Math.min(max - Math.max(...offsets), level));
    const levels = offsets.map(offset => Math.max(min, Math.min(max, center + offset)));
    return Object.freeze({
      id: `atlas_ogres_${String(i + 1).padStart(2, '0')}`, label: `Ogre Camp ${i + 1}`, number: i + 1,
      x: Math.round(c.x * 10) / 10, z: Math.round(c.z * 10) / 10,
      level: center, levels: Object.freeze([Math.min(...levels), Math.max(...levels)]), size,
      memberLevels: Object.freeze(levels),
    });
  });
  const spawns = camps.flatMap((camp) => Array.from({ length: camp.size }, (_, i) => {
    // the horde's own Fibonacci layout, a little wider for bigger bodies; the chief stands in the middle
    const radius = i === 0 ? 0 : 5.2 + 7.5 * Math.sqrt((i + 0.5) / camp.size);
    const theta = GOLDEN_ANGLE * i + camp.number * 0.31;
    const x = camp.x + Math.cos(theta) * radius, z = camp.z + Math.sin(theta) * radius;
    const chief = i === 0;
    const level = camp.memberLevels[i];
    return Object.freeze({
      id: `${camp.id}_${String(i + 1).padStart(2, '0')}`,
      campId: camp.id, campLabel: camp.label, campNumber: camp.number,
      index: i, groupSize: camp.size, level, xpReward: zombieXPForKill(level) + (chief ? zombieXPForKill(level) >> 1 : 0),
      tier: chief ? cfg.chiefTier : 'normal',
      name: `${chief ? 'Crazed Ogre Chief' : 'Crazed Ogre'} · ${camp.label}`,
      x, z, viewerZ: z, sourceXZ: [x, z], zoneCenter: [camp.x, 0, camp.z], zoneRadius: 22,
      isSafeSource: true,
    });
  }));
  return { camps, spawns };
}
