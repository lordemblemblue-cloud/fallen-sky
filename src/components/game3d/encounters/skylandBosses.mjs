// The sky lands' bosses in the game (encounters/skylandBossRoster.mjs): each is brought into its land's boss arena when
// the player is on that land near it, with its own moves warned on the floor and its phases
// (encounters/dungeonBossEncounter.mjs, the dungeon bosses' runtime), walking on the land's own floors. Out of range or
// with the land unloaded it is taken out (and comes back fresh); beaten, it stands again after
// SKYLAND_BOSS_RESPAWN_SECONDS. A kill counts as a gate boss for its experience (killExperience.mjs). On Cloudborne the
// page's hovering sentinel steps aside while Aetherion itself is there to fight.
/* global performance */
import { createDungeonBossEncounter } from './dungeonBossEncounter.mjs';
import { SKYLAND_BOSSES, SKYLAND_BOSS_RANGE, SKYLAND_BOSS_RESPAWN_SECONDS, skylandBossInWorld } from './skylandBossRoster.mjs';

/** The atlas's sky land ids (vortex/windGlider.getSkyland) by land key. */
export const SKYLAND_IDS = Object.freeze({ aethelgard: 'grass', kazehana: 'snow', sirocco: 'sand', cloudborne: 'ocean' });

export function createSkylandBosses({
  THREE, scene, enemies, getLand, enemyStatsFor, createCanvas, getPlayer, applyPlayerDamage,
  isBlocked = () => false, notify = () => {}, onCountChange = () => {},
  now = () => performance.now() / 1000, createEncounter = createDungeonBossEncounter, roster = SKYLAND_BOSSES,
} = {}) {
  const live = new Map(); // land key -> { encounter, land, def }
  const beatenAt = new Map(); // land key -> when it was beaten (s)
  const centres = new WeakMap(); // land -> { [key]: { x, y, z } }
  const v = new THREE.Vector3();

  const innerOf = (land) => land.group.children[0] || land.group;
  const floorOf = (land, x, z, probe = 1e5) => { const h = land.sample(x, probe, z); return Number.isFinite(h) ? h : null; };
  function centreOf(key, land) {
    let byKey = centres.get(land);
    if (!byKey) { byKey = {}; centres.set(land, byKey); }
    if (!byKey[key]) {
      const inner = innerOf(land); inner.updateWorldMatrix(true, false);
      const p = roster[key].arena.page;
      v.set(p.x, 0, p.z).applyMatrix4(inner.matrixWorld);
      byKey[key] = { x: v.x, z: v.z, y: floorOf(land, v.x, v.z) };
    }
    return byKey[key];
  }
  // Cloudborne's page sentinel: hidden while Aetherion is out or beaten
  const sentinel = (land, key, show) => {
    if (key !== 'cloudborne') return;
    const mesh = land?.group?.getObjectByName?.('cloudborne-sentinel');
    if (mesh) mesh.visible = show;
  };

  function bring(key, land) {
    const inner = innerOf(land); inner.updateWorldMatrix(true, false);
    const def = skylandBossInWorld(roster[key], {
      toWorld: (x, z) => { v.set(x, 0, z).applyMatrix4(inner.matrixWorld); return { x: v.x, z: v.z }; },
      floorAt: (x, z) => floorOf(land, x, z) ?? NaN,
    });
    if (!def) return null;
    let encounter;
    try {
      encounter = createEncounter({
        THREE, scene, def, enemies, enemyStatsFor, createCanvas, getPlayer, applyPlayerDamage, notify, onCountChange,
        // the land's own floors (a step up or down the boss can take) and the world's footprint test
        dungeon: { groundAt: (x, z, feet) => floorOf(land, x, z, Number.isFinite(feet) ? feet + 0.6 : def.arena.y + 3), blocked: (p, r) => isBlocked(p, r) },
        onDefeat: () => { beatenAt.set(key, now()); },
      });
    } catch (error) {
      globalThis.console?.warn?.('Sky land boss unavailable:', key, error);
      return null;
    }
    if (!encounter) return null;
    Object.assign(encounter.entry, { xpTier: 'gateBoss', skylandBoss: key });
    sentinel(land, key, false);
    return { encounter, land, def };
  }
  function drop(key) {
    const rec = live.get(key);
    if (!rec) return;
    live.delete(key);
    rec.encounter.dispose();
    if (!beatenAt.has(key)) sentinel(rec.land, key, true);
  }

  return {
    /** The bosses out now: { [land key]: { name, state, hp, maxHp } }. */
    get live() {
      return Object.fromEntries([...live].map(([k, r]) => [k, { name: r.def.name, state: r.encounter.state, hp: r.encounter.entry.hp, maxHp: r.encounter.entry.maxHp }]));
    },
    beaten: (key) => beatenAt.has(key),
    /** One frame. player: the hero's position (world). */
    update(dt, player) {
      const t = now();
      for (const key of Object.keys(roster)) {
        const land = getLand(SKYLAND_IDS[key]);
        if (!land?.group?.parent) { drop(key); continue; }
        const rec = live.get(key);
        if (rec) {
          rec.encounter.update(dt);
          if (rec.encounter.state === 'defeated') { live.delete(key); continue; }
          const d = player ? Math.hypot(player.x - rec.def.arena.x, player.z - rec.def.arena.z) : Infinity;
          if (d > SKYLAND_BOSS_RANGE.release && rec.encounter.state === 'alive') drop(key);
          continue;
        }
        if (beatenAt.has(key)) {
          if (t - beatenAt.get(key) < SKYLAND_BOSS_RESPAWN_SECONDS) { sentinel(land, key, false); continue; }
          beatenAt.delete(key);
          sentinel(land, key, true);
        }
        if (!player) continue;
        const c = centreOf(key, land);
        if (!Number.isFinite(c.y)) continue;
        if (Math.hypot(player.x - c.x, player.z - c.z) > SKYLAND_BOSS_RANGE.bring || Math.abs(player.y - c.y) > SKYLAND_BOSS_RANGE.height) continue;
        const made = bring(key, land);
        if (made) live.set(key, made);
      }
    },
    dispose() { for (const key of [...live.keys()]) drop(key); },
  };
}
