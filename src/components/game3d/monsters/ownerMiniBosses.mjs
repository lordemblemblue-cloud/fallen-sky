// The owner's mini-bosses, ready to drop into a dungeon (owner, 2026-12-05: "mini bosses ... inside those dungeons
// that people can fight"; picks: the Spirit Shadow Lycanthrope, the Abyssal Leviathan Wyrm and, from BestiaryForge,
// the Crystalline Ice Golem as a giant).
//
// A mini-boss is an entry of the game's enemy list at the game's `miniBoss` tier: the game's own AI, combat, XP and
// loot (gear 32 %, an armor-pack piece 15 %) apply. Its whole body is its hitbox (combat/bodyHitVolumes.mjs), it
// plays the owner's attack moves in turn while the AI attacks, and it does not respawn (a dungeon's boss stays beaten).
//
// For a dungeon (the dungeons are another session's work, OWNER-20261205-DUNGEONS-RAIDS; nothing here touches them):
//   const boss = spawnOwnerMiniBoss({ THREE, scene, enemies, kind: 'lycanthrope', position: { x, y, z }, level: 20,
//     enemyStatsFor: getAXEEnemyStats, createCanvas });
//   each frame: boss.update(delta, playerPosition);   leaving the dungeon: boss.dispose();
import { createOwnerMonsterActors, meshVolumeSpecs, volumesFromSpecs, OWNER_MINI_BOSS_LOOKS } from './ownerMonsterActors.mjs';
import { ownerMonsterState } from './ownerMonsterRuntime.mjs';
import { OWNER_MONSTER_SPECIES } from './ownerMonsterRoster.mjs';
import { AETHERION_LOOK, makeAetherionActor } from './aetherionSentinel.mjs';

export const OWNER_MINI_BOSSES = Object.freeze({
  lycanthrope: Object.freeze({ ...OWNER_MINI_BOSS_LOOKS.lycanthrope, title: 'Mini-boss', hpScale: 1.6, ai: 'aggressive',
    suits: 'forest and shadow dungeons (the Sand-Fall Cavern, the Abyssal Dungeon)' }),
  wyrm: Object.freeze({ ...OWNER_MINI_BOSS_LOOKS.wyrm, title: 'Mini-boss', hpScale: 1.8, ai: 'standard',
    suits: 'water dungeons (the Whirlpool Grotto)' }),
  golem: Object.freeze({ ...OWNER_MINI_BOSS_LOOKS.golem, title: 'Mini-boss', hpScale: 2.0, ai: 'standard',
    suits: 'ice and stone halls' }),
});

// Boss-only kinds (encounters/dungeonBossRoster.mjs): the owner's Sand Basilisk as a giant, the Sand-Fall Cavern's boss
// (owner 2026-12-05). Spawned like a mini-boss, at the size the boss asks for (`scale`).
export const OWNER_GIANT_BOSSES = Object.freeze({
  basilisk: Object.freeze({ ...OWNER_MONSTER_SPECIES.basilisk, title: 'Giant', hpScale: 1.6, ai: 'aggressive',
    suits: 'desert dungeons (the Sand-Fall Cavern)' }),
});

// The sky lands' bosses (encounters/skylandBossRoster.mjs; owner 2026-12-05 and 2026-12-07): the Dread Captain of the
// Phantom Legion as a giant on Aethelgard, and Aetherion, Cloudborne's Sky Ruin Sentinel (its own model,
// monsters/aetherionSentinel.mjs). The Ice Golem and the Sand Basilisk are the kinds above.
export const OWNER_SKY_BOSSES = Object.freeze({
  captain: Object.freeze({ ...OWNER_MONSTER_SPECIES.captain, title: 'Giant', hpScale: 1.8, ai: 'aggressive',
    suits: "Aethelgard's Sovereign's Crucible" }),
  aetherion: Object.freeze({ name: AETHERION_LOOK.name, title: 'Sky Ruin Sentinel', hpScale: 2.4, ai: 'aggressive',
    modes: AETHERION_LOOK.modes, makeActor: makeAetherionActor, suits: "Cloudborne's Northern Citadel Arena" }),
});

let sharedActors = null;
const actorsFor = (THREE, createCanvas) => (sharedActors ||= createOwnerMonsterActors(THREE, { createCanvas }));

/**
 * Put one mini-boss in `scene` and in the game's `enemies` list. Returns { entry, update(dt, player), dispose() }.
 * `enemyStatsFor(level, tier)`: the game's enemy curve (AXEPowerBudget.getAXEEnemyStats).
 */
export function spawnOwnerMiniBoss({
  THREE, scene, enemies, kind, position, level = 10, enemyStatsFor, createCanvas, id = null, onCountChange = () => {},
  scale = 1, hpScale = null, name = null, title = null,
} = {}) {
  const def = OWNER_MINI_BOSSES[kind] || OWNER_GIANT_BOSSES[kind] || OWNER_SKY_BOSSES[kind];
  if (!def) throw new Error('owner mini-boss: unknown kind ' + kind);
  // `scale`, `hpScale`, `name`, `title`: a dungeon boss's own size, health and name (encounters/dungeonBossEncounter.mjs)
  const actor = def.makeActor ? def.makeActor(THREE, { scale, name }) : actorsFor(THREE, createCanvas).makeActor(kind, { scale, name });
  const holder = actor.holder;
  holder.position.set(position.x, position.y ?? 0, position.z);
  scene.add(holder);
  const base = enemyStatsFor?.(level, 'miniBoss') || { maxHP: 1000 };
  const derived = { ...base, level, maxHP: Math.round((base.maxHP || 1000) * (Number(hpScale) > 0 ? Number(hpScale) : def.hpScale)) };
  const specs = meshVolumeSpecs(THREE, actor.model.root);
  const entry = {
    id: id || `owner_miniboss_${kind}`,
    name: name || def.name, bossName: name || def.name, title: title || def.title,
    group: holder, mixer: new THREE.AnimationMixer(holder),
    walkAction: null, runAction: null, idleAction: null,
    state: 'idle', stateTimer: 0, target: null, alive: true, dying: false, hitCooldown: 0,
    tintMaterials: actor.fadeMaterials,
    zoneCenter: [position.x, position.y ?? 0, position.z], zoneRadius: 18,
    home: [position.x, position.y ?? 0, position.z], respawnAt: null,
    isQuestSpawn: true, // beaten for good: no respawn
    tier: 'miniBoss', level, derived, hp: derived.maxHP, maxHp: derived.maxHP,
    xpReward: 12, authoritativeServerSpawnVerified: false,
    attackCooldown: 1.2, aiProfile: def.ai, attacking: false, attackWindupTimer: 0,
    thinkInterval: 0.3, thinkTimer: 0, speedJitter: 1, idleVariance: 1, walkVariance: 1,
    ownerMonster: { species: kind, groupId: null, miniBoss: true },
    ownerActor: actor,
    // the whole body is the hitbox, in the pose of the moment
    getBodyVolumes: () => (holder.visible ? volumesFromSpecs(THREE, specs) : []),
  };
  enemies.push(entry);
  onCountChange();
  const last = { x: position.x, z: position.z };
  let disposed = false;
  return {
    entry,
    actor,
    update(dt, player) {
      if (disposed) return;
      const p = holder.position;
      const moved = Math.hypot(p.x - last.x, p.z - last.z) > 0.004;
      last.x = p.x; last.z = p.z;
      // the wyrm's eight water swords fly at the player
      if (actor.model.target && player) {
        actor.model.target.set(player.x, (player.y ?? p.y) + 1.4, player.z);
        holder.updateWorldMatrix(true, false);
        holder.worldToLocal(actor.model.target); // the swords fly in the wyrm's own space (its holder)
      }
      actor.update(Math.max(0, Math.min(0.1, Number(dt) || 0)), ownerMonsterState(entry, moved), undefined, { hp: entry.hp });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const i = enemies.indexOf(entry);
      if (i !== -1) enemies.splice(i, 1);
      actor.dispose();
      onCountChange();
    },
  };
}
