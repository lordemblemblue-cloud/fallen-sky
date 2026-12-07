// The owner's monster groups on the atlas map (monsters/ownerMonsterRoster.mjs plans them). They are ordinary
// entries of the game's enemy list, so the game's own AI, combat, lock-on, XP, loot and quest kills apply to them
// as to every enemy; this runtime only brings groups in near the player (and out again far away), plays the owner's
// animation for what the AI is doing, and tells the game when a whole group is beaten (a hook for quests).
// Like the Wolfveil zombie camps (WolfveilZombieHordeRuntime.js): a group appears within ACTIVE_RADIUS and goes
// beyond RELEASE_RADIUS; a beaten group comes back after its members' respawn.
/* global performance, CustomEvent */
import { planOwnerMonsterGroups, OWNER_MONSTER_SPECIES } from './ownerMonsterRoster.mjs';
import { createOwnerMonsterActors } from './ownerMonsterActors.mjs';

export const OWNER_MONSTER_RUNTIME = Object.freeze({
  activeRadius: 160,
  releaseRadius: 240,
  checkInterval: 0.5,
  maxActive: 40, // monsters at once (2026-12-07, more groups: about six groups; was 28)
  groupsPerCheck: 1, // bring in at most one group per check (spreads the building over frames)
  respawnSeconds: 45, // a beaten group's members come back (the game's own respawn timer is set from this)
  minGround: 0.6, // never in water
});

/** What the game's AI is doing, as the owner's animation modes see it. */
export function ownerMonsterState(entry, moved) {
  if (entry.dying || entry.alive === false) return 'dying';
  if (entry.attacking || entry.attackWindupTimer > 0 || entry.attackPlan) return 'attack';
  if (moved) return 'move';
  return 'idle';
}

/**
 * `enemies`: the game's enemy list. `enemyStatsFor(level, tier)`: the game's enemy curve. `tierFor(name)`: the game's
 * tier table (xp). `sampleGroundY(x, z)`. `isSuppressed()`: true while a dragon fight has the map unloaded.
 */
export function createOwnerMonsterRuntime({
  THREE, scene, enemies, enemyStatsFor, tierFor = () => ({ xp: 1, scale: 1 }), sampleGroundY, createCanvas,
  onCountChange = () => {}, isSuppressed = () => false, avoid = [], groups = null, dispatch = null,
} = {}) {
  const cfg = OWNER_MONSTER_RUNTIME;
  const plan = groups || planOwnerMonsterGroups({ avoid });
  const actors = createOwnerMonsterActors(THREE, { createCanvas });
  const active = new Map(); // groupId -> { group, entries: [] }
  const cooldown = new Map(); // groupId -> time it may come back
  const unusable = new Set(); // groups whose ground is water
  const cleared = new Set();
  let elapsed = cfg.checkInterval;
  let disposed = false;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const ground = (x, z) => { const y = sampleGroundY?.(x, z); return Number.isFinite(y) ? y : null; };
  const send = (name, detail) => {
    const target = dispatch || globalThis.window;
    if (target?.dispatchEvent && typeof CustomEvent === 'function') target.dispatchEvent(new CustomEvent(name, { detail }));
  };

  function activate(group) {
    const entries = [];
    for (const member of group.members) {
      const x = group.center.x + member.offset.x, z = group.center.z + member.offset.z;
      const y = ground(x, z);
      if (y == null || y < cfg.minGround) continue;
      const species = OWNER_MONSTER_SPECIES[member.species];
      const tier = tierFor(member.tier) || { xp: 1, scale: 1 };
      const actor = actors.makeActor(member.species, { scale: member.tier === 'normal' ? 1 : Math.min(1.25, tier.scale || 1.15) });
      const holder = actor.holder;
      // ordinary monsters cast no shadows: many small parts, drawn twice each, for little (the lag the owner asked to cut)
      holder.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      holder.position.set(x, y, z);
      holder.rotation.y = Math.atan2(group.center.x - x, group.center.z - z) + Math.PI; // facing out of the camp
      // the hostile ring under its feet, as every enemy has
      const ringGeo = new THREE.RingGeometry(0.75, 0.95, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3030, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      ring.raycast = () => {};
      holder.add(ring);
      scene.add(holder);
      const derived = { ...(enemyStatsFor?.(group.level, member.tier) || { maxHP: 100 }), level: group.level };
      const leader = member.tier !== 'normal';
      const entry = {
        id: member.id,
        name: `${leader ? 'Leader · ' : ''}${species.name}`, bossName: species.name,
        group: holder, mixer: new THREE.AnimationMixer(holder),
        walkAction: null, runAction: null, idleAction: null, attackClip: null, deathClip: null, hitClip: null,
        state: 'idle', stateTimer: Math.random() * 2, target: null, alive: true, dying: false, hitCooldown: 0,
        tintMaterials: actor.fadeMaterials,
        zoneCenter: [group.center.x, y, group.center.z], zoneRadius: 16,
        home: [x, y, z], respawnAt: null,
        tier: member.tier, level: group.level, derived, hp: derived.maxHP, maxHp: derived.maxHP,
        xpReward: tier.xp || 1,
        authoritativeServerSpawnVerified: false,
        attackCooldown: 0.5 + Math.random() * 1.5,
        aiProfile: species.ai, attacking: false, attackWindupTimer: 0,
        thinkInterval: 0.25 + Math.random() * 0.9, thinkTimer: Math.random() * 0.6,
        speedJitter: 0.85 + Math.random() * 0.3, idleVariance: 0.7 + Math.random() * 0.8, walkVariance: 0.7 + Math.random() * 0.8,
        // the owner's monster: always drawn (the '=' toggle hides only the old stand-in creatures), its species and group
        ownerMonster: { species: member.species, groupId: group.id, groupName: group.name, leader },
        ownerActor: actor, ringGeo, ringMat,
        lastPos: { x, z },
      };
      enemies.push(entry);
      entries.push(entry);
    }
    if (!entries.length) { unusable.add(group.id); return null; }
    const rec = { group, entries };
    active.set(group.id, rec);
    cleared.delete(group.id);
    onCountChange();
    return rec;
  }

  function release(rec) {
    for (const entry of rec.entries) {
      const i = enemies.indexOf(entry);
      if (i !== -1) enemies.splice(i, 1);
      entry.ownerActor.dispose();
      entry.ringGeo.dispose();
      entry.ringMat.dispose();
      entry.mixer?.uncacheRoot?.(entry.group);
    }
    active.delete(rec.group.id);
    onCountChange();
  }

  function releaseAll() { for (const rec of [...active.values()]) release(rec); }

  function update(dt, player) {
    if (disposed) return;
    const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
    // every frame: the owner's animation for what each member is doing
    for (const rec of active.values()) {
      let beaten = 0;
      for (const entry of rec.entries) {
        const p = entry.group.position;
        const moved = Math.hypot(p.x - entry.lastPos.x, p.z - entry.lastPos.z) > 0.004;
        entry.lastPos.x = p.x; entry.lastPos.z = p.z;
        const state = ownerMonsterState(entry, moved);
        if (state === 'dying') beaten++;
        if (entry.wasDying && state !== 'dying') entry.ownerActor.revive(); // the game respawned it
        entry.wasDying = state === 'dying';
        // a beaten member comes back with its group (after respawnSeconds), not alone after the game's 10 s
        if (entry.dying && entry.respawnAt && !entry.ownerRespawnSet) {
          entry.ownerRespawnSet = true;
          entry.respawnAt = now() + cfg.respawnSeconds * 1000;
        }
        if (!entry.dying) entry.ownerRespawnSet = false;
        entry.ownerActor.update(step, state, undefined, { hp: entry.hp });
      }
      if (beaten === rec.entries.length && !cleared.has(rec.group.id)) {
        cleared.add(rec.group.id);
        send('ownerMonsterGroupCleared', { groupId: rec.group.id, name: rec.group.name, biome: rec.group.biome,
          level: rec.group.level, center: { ...rec.group.center }, species: rec.group.members.map((m) => m.species) });
      } else if (beaten < rec.entries.length) cleared.delete(rec.group.id);
    }
    elapsed += step;
    if (elapsed < cfg.checkInterval) return;
    elapsed = 0;
    if (isSuppressed()) { releaseAll(); return; }
    if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return;
    const t = now();
    for (const rec of [...active.values()]) {
      const d = Math.hypot(rec.group.center.x - player.x, rec.group.center.z - player.z);
      if (d > cfg.releaseRadius) {
        // a group left while beaten waits for its respawn before it can come back
        const back = Math.max(0, ...rec.entries.map((e) => (e.dying && e.respawnAt ? e.respawnAt : 0)));
        if (back > t) cooldown.set(rec.group.id, back);
        release(rec);
      }
    }
    let count = [...active.values()].reduce((n, r) => n + r.entries.length, 0);
    let added = 0;
    const near = plan
      .filter((g) => !active.has(g.id) && !unusable.has(g.id) && (cooldown.get(g.id) || 0) <= t)
      .map((g) => ({ g, d: Math.hypot(g.center.x - player.x, g.center.z - player.z) }))
      .filter(({ d }) => d <= cfg.activeRadius)
      .sort((a, b) => a.d - b.d);
    for (const { g } of near) {
      if (added >= cfg.groupsPerCheck || count + g.members.length > cfg.maxActive) break;
      cooldown.delete(g.id);
      const rec = activate(g);
      if (rec) { added++; count += rec.entries.length; }
    }
  }

  return {
    plan, update,
    get active() { return [...active.values()].map((r) => ({ id: r.group.id, name: r.group.name, members: r.entries.length })); },
    entriesOf: (groupId) => active.get(groupId)?.entries || [],
    releaseAll,
    dispose() { if (disposed) return; releaseAll(); disposed = true; },
  };
}
