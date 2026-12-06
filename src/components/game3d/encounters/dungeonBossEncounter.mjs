// A dungeon or raid boss in the game (owner, 2026-12-05: "Each boss should have their own attack patterns as well.
// They should be able to attack you, so make sure that works"). One per dungeon region (dungeonBossRoster.mjs).
//
// - The Basilisk, the Wyrm and the Lycanthrope are the owner's monsters (monsters/ownerMiniBosses.mjs) at a boss's size,
//   level and health, entries of the game's enemy list as bosses (`isBoss`, `dungeonBoss`): the player's melee, bow,
//   skills and spells hit them on their whole body; their HP bar shows; killing one pays the game's boss rewards (XP,
//   gold, boss loot) through the same kill as any enemy; it does not respawn.
// - Their fight is this runtime's, not the game's generic enemy AI (`encounterDriven`: GameWorld3D's AI leaves them
//   alone, and its generic strike needs '=' toggled on outside Wolfveil): a brain (bossAttackPatterns.mjs) picks each
//   boss's own moves, every move is painted on the floor before it lands, and a player still inside the shape when it
//   fills is hit for a share of their max HP (the game's level-gap rule applies), through `applyPlayerDamage`, which
//   in the game honours the blink dodge, shields and executions.
// - The golden dragon is the story dragon fight (story/threads/storyDragonEncounter.mjs) with its own three stages.
/* global CustomEvent */
import { spawnOwnerMiniBoss } from '../monsters/ownerMiniBosses.mjs';
import { createStoryDragonEncounter } from '../story/threads/storyDragonEncounter.mjs';
import { getAXELevelGapMultiplier } from '../axe/balance/AXEPowerBudget.js';
import { bossStrikeDamage, createBossBrain, shapeContains } from './bossAttackPatterns.mjs';
import { dungeonBossFor } from './dungeonBossRoster.mjs';

export const BOSS_TELEGRAPH = Object.freeze({
  color: 0xff4a1c, // the warning
  flashColor: 0xffd27a, // the moment it lands
  lift: 0.07, // above the floor
  outline: 0.85, fillFrom: 0.16, fillTo: 0.5, flashSeconds: 0.2,
});

/** The floor warnings of a boss's moves: one group per shape, filling up until the moment it strikes. */
export function createBossTelegraphs(THREE, scene, { groundAt = () => null, color = BOSS_TELEGRAPH.color, floorLift = 0 } = {}) {
  const root = new THREE.Group();
  root.name = 'Boss telegraphs';
  scene.add(root);
  const live = []; // { group, fill, outline, mats, geos, strikeAt, kind, flashUntil }
  const flat = (geo) => { geo.rotateX(-Math.PI / 2); return geo; }; // XY -> the floor; geometry -Y becomes forward (+Z)
  const material = (opacity) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });

  function build(shape) {
    const geos = [], mats = [];
    const group = new THREE.Group();
    group.name = `Telegraph ${shape.kind}`;
    const add = (geo, opacity) => {
      const m = material(opacity);
      const mesh = new THREE.Mesh(geo, m);
      mesh.raycast = () => {}; // never a camera, ground or aim collider
      mesh.renderOrder = 3;
      geos.push(geo); mats.push(m);
      group.add(mesh);
      return mesh;
    };
    let outline, fill;
    if (shape.kind === 'circle') {
      outline = add(flat(new THREE.RingGeometry(Math.max(0.05, shape.r - 0.16), shape.r, 56)), BOSS_TELEGRAPH.outline);
      fill = add(flat(new THREE.CircleGeometry(shape.r, 56)), BOSS_TELEGRAPH.fillFrom);
    } else if (shape.kind === 'ring') {
      outline = add(flat(new THREE.RingGeometry(shape.inner, shape.inner + 0.16, 64)), BOSS_TELEGRAPH.outline);
      add(flat(new THREE.RingGeometry(shape.outer - 0.16, shape.outer, 64)), BOSS_TELEGRAPH.outline);
      fill = add(flat(new THREE.RingGeometry(shape.inner, shape.outer, 64)), BOSS_TELEGRAPH.fillFrom);
    } else if (shape.kind === 'cone') {
      // a sector centred on forward: geometry angle -PI/2 is -Y, which the floor turn makes +Z
      const start = -Math.PI / 2 - shape.arc / 2;
      outline = add(flat(new THREE.RingGeometry(Math.max(0.05, shape.range - 0.16), shape.range, 32, 1, start, shape.arc)), BOSS_TELEGRAPH.outline);
      fill = add(flat(new THREE.CircleGeometry(shape.range, 32, start, shape.arc)), BOSS_TELEGRAPH.fillFrom);
    } else {
      // a strip from the boss forward: geometry y in [-length, 0] becomes z in [0, length]
      const edge = new THREE.PlaneGeometry(shape.width, shape.length);
      edge.translate(0, -shape.length / 2, 0);
      outline = add(flat(edge), BOSS_TELEGRAPH.outline * 0.35);
      const strip = new THREE.PlaneGeometry(shape.width, shape.length);
      strip.translate(0, -shape.length / 2, 0);
      fill = add(flat(strip), BOSS_TELEGRAPH.fillFrom);
    }
    group.rotation.y = shape.kind === 'circle' || shape.kind === 'ring' ? 0 : shape.yaw;
    return { group, outline, fill, geos, mats };
  }

  function show(plan, floorY) {
    plan.shapes.forEach((shape) => {
      const built = build(shape);
      const g = groundAt(shape.x, shape.z, floorY + 1.5);
      built.group.position.set(shape.x, (Number.isFinite(g) ? g : floorY) + floorLift + BOSS_TELEGRAPH.lift, shape.z);
      root.add(built.group);
      live.push({ ...built, shape, strikeAt: plan.windup + (shape.delay || 0), windupFrom: shape.delay ? shape.delay * 0.5 : 0, kind: shape.kind, flashUntil: null, plan });
    });
  }

  function drop(item) {
    root.remove(item.group);
    item.geos.forEach((g) => g.dispose());
    item.mats.forEach((m) => m.dispose());
  }

  /** `planTime`: seconds since the move began (the brain's clock). */
  function update(planTime, plan) {
    for (let i = live.length - 1; i >= 0; i--) {
      const item = live[i];
      if (item.plan !== plan && item.flashUntil === null) { drop(item); live.splice(i, 1); continue; }
      const p = Math.max(0, Math.min(1, (planTime - item.windupFrom) / Math.max(0.01, item.strikeAt - item.windupFrom)));
      if (item.flashUntil !== null) {
        if (planTime >= item.flashUntil || item.plan !== plan) { drop(item); live.splice(i, 1); }
        continue;
      }
      // the warning fills as the moment comes: circles and cones grow out, strips run forward, rings brighten
      if (item.kind === 'circle' || item.kind === 'cone') item.fill.scale.set(Math.max(0.02, p), 1, Math.max(0.02, p));
      else if (item.kind === 'line') item.fill.scale.set(1, 1, Math.max(0.02, p));
      item.fill.material.opacity = BOSS_TELEGRAPH.fillFrom + (BOSS_TELEGRAPH.fillTo - BOSS_TELEGRAPH.fillFrom) * p;
    }
  }

  /** The shapes that just struck: a short bright flash, then gone. */
  function flash(shapes, planTime) {
    for (const item of live) {
      if (!shapes.includes(item.shape)) continue;
      item.flashUntil = planTime + BOSS_TELEGRAPH.flashSeconds;
      item.fill.scale.set(1, 1, 1);
      item.fill.material.color.setHex(BOSS_TELEGRAPH.flashColor);
      item.fill.material.opacity = 0.75;
    }
  }

  function clear() { while (live.length) drop(live.pop()); }

  return {
    root, show, update, flash, clear,
    get count() { return live.length; },
    get shapes() { return live.map((l) => l.shape); },
    dispose() { clear(); scene.remove(root); },
  };
}

const turnToward = (current, target, maxStep) => {
  let d = (target - current) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return current + Math.max(-maxStep, Math.min(maxStep, d));
};

/**
 * A boss with its own moves (Basilisk, Wyrm, Lycanthrope). `dungeon`: the region's scene ({ groundAt(x, z, feetY),
 * blocked(p, r) }). `getPlayer()`: { x, y, z, alive, maxHp, level }. `applyPlayerDamage(amount, info)`.
 */
function createPatternBoss({
  THREE, scene, def, dungeon, enemies, enemyStatsFor, createCanvas, getPlayer, applyPlayerDamage,
  notify = () => {}, onCountChange = () => {}, onDefeat = () => {}, onEngage = () => {}, rng = Math.random,
}) {
  const groundAt = (x, z, feet) => {
    const g = dungeon?.groundAt?.(x, z, feet);
    return Number.isFinite(g) ? g : null;
  };
  const blocked = (p, r) => !!dungeon?.blocked?.(p, r);
  const homeY = groundAt(def.home.x, def.home.z, def.arena.y + 1) ?? def.arena.y;
  const handle = spawnOwnerMiniBoss({
    THREE, scene, enemies, kind: def.kind, position: { x: def.home.x, y: homeY, z: def.home.z },
    level: def.level, enemyStatsFor, createCanvas, id: def.id, onCountChange,
    scale: def.scale, hpScale: def.hpScale, name: def.name, title: def.title,
  });
  const entry = handle.entry;
  // a boss of the game (its HP bar shows; no launch or execution; boss rewards), driven by this runtime
  Object.assign(entry, {
    isBoss: true, dungeonBoss: true, encounterDriven: true, bossDefinitionId: def.id,
    xpReward: def.xp ?? 30, zoneRadius: def.arena.radius,
  });
  const holder = entry.group;
  holder.rotation.y = def.homeYaw ?? 0;
  const brain = createBossBrain(def, { rng });
  const telegraphs = createBossTelegraphs(THREE, scene, { groundAt, floorLift: def.floorLift ?? 0 });
  const attackModes = new Set([].concat(handle.actor?.info?.modes?.attack || []));
  let state = 'alive'; // alive | dying | defeated
  let introShown = false;
  let yaw = holder.rotation.y;
  let floorY = homeY;
  let disposed = false;

  // one step with the dungeon's floors and walls; slides along a wall when the straight step is blocked
  function tryMove(dx, dz) {
    const p = holder.position;
    const attempt = (nx, nz) => {
      const g = groundAt(nx, nz, floorY + 1.45);
      if (g === null || Math.abs(g - floorY) > 1.6) return false;
      if (blocked({ x: nx, y: g, z: nz }, def.radius ?? 1)) return false;
      p.x = nx; p.z = nz; floorY = g;
      return true;
    };
    return attempt(p.x + dx, p.z + dz) || attempt(p.x + dx, p.z) || attempt(p.x, p.z + dz);
  }

  function strike(s, player) {
    telegraphs.flash(s.shapes, brain.planTime);
    if (!player || player.alive === false) return false;
    if (Number.isFinite(player.y) && Math.abs(player.y - floorY) > 3.5) return false; // a floor above or below
    if (!s.shapes.some((shape) => shapeContains(shape, player.x, player.z))) return false;
    const gap = getAXELevelGapMultiplier(def.level, Math.max(1, Math.round(Number(player.level) || 1)));
    const amount = bossStrikeDamage({ maxHp: player.maxHp, share: s.damage, gapMultiplier: gap, scale: def.damageScale ?? 1 });
    applyPlayerDamage(amount, { bossId: def.id, source: def.name, attack: s.plan.id, attackName: s.plan.name });
    return true;
  }

  function update(dt) {
    if (disposed || state === 'defeated') return;
    const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const player = getPlayer?.() || null;
    if (state === 'alive' && (entry.dying || entry.alive === false || entry.hp <= 0)) {
      state = 'dying';
      telegraphs.clear();
      entry.attacking = false;
      entry.attackWindupTimer = 0;
      entry.attackPlan = null;
      holder.position.y = floorY;
      notify(def.defeat);
      onDefeat(entry);
    }
    if (state === 'dying') {
      handle.update(step, player); // the death fall
      // the game's death fade ran and took it out of the scene (no respawn): out of the enemy list as well
      if (entry.alive === false && !entry.dying) {
        state = 'defeated';
        handle.dispose();
      }
      return;
    }
    const p = holder.position;
    const out = brain.tick(step, {
      boss: { x: p.x, z: p.z, y: floorY, hp: entry.hp, maxHp: entry.maxHp },
      player: player ? { x: player.x, z: player.z, y: player.y, alive: player.alive !== false } : null,
    });
    if (out.engaged === true) {
      if (!introShown) { introShown = true; notify(def.intro); }
      onEngage(entry);
    }
    if (out.reset) { entry.hp = entry.maxHp; telegraphs.clear(); }
    if (out.phase !== null && def.phases[out.phase]?.line) notify(def.phases[out.phase].line);
    if (out.started) {
      telegraphs.show(out.started, floorY);
      if (out.started.anim && attackModes.has(out.started.anim)) handle.actor.setMode(out.started.anim);
      entry.attacking = true;
      entry.attackWindupTimer = out.started.windup;
      yaw = out.started.facing; // the move's direction is fixed when its warning appears
    }
    if (out.step) tryMove(out.step.dx, out.step.dz);
    if (out.place) {
      // a charge stops at a wall; a leap clears the floor and lands where it was aimed (or stays if that is no floor)
      if (out.place.motion === 'dash') tryMove(out.place.x - p.x, out.place.z - p.z);
      else {
        const g = groundAt(out.place.x, out.place.z, floorY + 1.5);
        if (g !== null && !blocked({ x: out.place.x, y: g, z: out.place.z }, def.radius ?? 1)) { p.x = out.place.x; p.z = out.place.z; floorY = g; }
      }
    }
    p.y = floorY + (out.place?.lift || 0);
    if (out.facing !== null && !out.started) yaw = turnToward(yaw, out.facing, 5 * step);
    holder.rotation.y = yaw;
    for (const s of out.strikes) strike(s, player);
    telegraphs.update(brain.planTime, brain.plan);
    if (out.ended) {
      entry.attacking = false;
      entry.attackWindupTimer = 0;
      if (!brain.plan) telegraphs.update(Infinity, null);
    }
    handle.update(step, player);
  }

  return {
    def, entry, brain, telegraphs, handle,
    get state() { return state; },
    get kind() { return def.kind; },
    update,
    /** E near the boss: nothing to use (the dragon's sanctum has its challenge). */
    useLabel: () => null,
    interact: () => null,
    dispose() {
      if (disposed) return;
      disposed = true;
      telegraphs.dispose();
      handle.dispose();
    },
  };
}

/** The golden dragon: the story dragon fight in the sanctum's dome, woken when the player walks in. */
function createDragonBoss({
  THREE, scene, def, dungeon, bossEntities, setBosses, enemyStatsFor, createCanvas, getPlayer, applyPlayerDamage,
  notify = () => {}, onDefeat = () => {}, onEngage = () => {},
}) {
  const ground = (x, z) => {
    const g = dungeon?.groundAt?.(x, z, def.arena.y + 0.5);
    return Number.isFinite(g) ? g : def.arena.y;
  };
  let state = 'dormant'; // dormant | fight | defeated
  const stageLines = {
    2: 'The Golden Dragon takes to the air: watch the ground blast and its crossing dashes!',
    3: 'The Golden Dragon is enraged: it charges!',
  };
  const fight = createStoryDragonEncounter({
    THREE, scene,
    def: { id: def.id, name: def.name, title: def.title, palette: def.palette, hpScale: def.hpScale,
      damageScale: def.damageScale, level: def.level },
    arenaCenter: { x: def.arena.x, z: def.arena.z },
    sampleGroundY: ground, getPlayer, bossEntities, setBosses, enemyStatsFor, createCanvas,
    applyPlayerDamage: (amount, info) => applyPlayerDamage(amount, { ...info, source: def.name }),
    onStage: (stage) => { if (stageLines[stage]) notify(stageLines[stage]); },
    onDefeat: () => {
      state = 'defeated';
      dungeon?.app?.setSealState?.('restored', true);
      notify(def.defeat);
      onDefeat(fight.getBoss());
    },
  });
  fight.showIdle(); // it circles the dome until the player comes in
  const inArena = (p) => p && p.alive !== false && Math.hypot(p.x - def.arena.x, p.z - def.arena.z) <= def.arena.radius &&
    p.z >= (def.arena.minZ ?? -Infinity) && Math.abs((p.y ?? def.arena.y) - def.arena.y) <= (def.arena.height ?? 3);

  function start() {
    if (state !== 'dormant') return false;
    fight.start();
    const boss = fight.getBoss();
    if (boss) Object.assign(boss, { xpReward: def.xp ?? 50, dungeonBoss: true, bossDefinitionId: def.id });
    state = 'fight';
    dungeon?.app?.setSealState?.('awakened', true);
    notify(def.intro);
    onEngage(boss);
    return true;
  }

  return {
    def,
    get entry() { return fight.getBoss(); },
    get state() { return state === 'fight' ? 'alive' : state; },
    get kind() { return 'dragon'; },
    fight,
    update(dt) {
      if (state === 'dormant' && inArena(getPlayer?.())) start();
      fight.update(dt);
    },
    // the sanctum page's "Challenge the Golden Dragon (Boss Test)" at z 152 starts the real fight instead
    useLabel(p) {
      if (!p || Math.hypot(p.x, p.z - 152) > 9) return null;
      return state === 'dormant' ? 'Challenge the Golden Dragon' : null;
    },
    interact(p) {
      if (!p || Math.hypot(p.x, p.z - 152) > 9) return null;
      if (state === 'dormant') { start(); return { kind: 'boss', message: def.intro }; }
      return { kind: 'boss', message: state === 'fight' ? 'The Golden Dragon is upon you!' : 'The Golden Dragon is beaten.' };
    },
    dispose() { fight.dispose(); },
  };
}

/**
 * The boss of a dungeon region, or null if it has none. Returns { def, entry, state, kind, update(dt), useLabel(p),
 * interact(p), dispose() }. `bossEntities` / `setBosses`: the game's boss list (the dragon); `enemies`: its enemy list.
 */
export function createDungeonBossEncounter(options = {}) {
  const def = options.def || dungeonBossFor(options.region);
  if (!def || !options.THREE || !options.scene) return null;
  if (def.kind === 'dragon') return createDragonBoss({ ...options, def });
  return createPatternBoss({ ...options, def });
}

/** The boss's loot and victory: the game's kill already rolled them; this only says where a boss fell (QA). */
export function dungeonBossDefeatedEvent(def, entry) {
  if (typeof CustomEvent !== 'function') return null;
  const at = entry?.group?.position;
  return new CustomEvent('dungeonBossDefeated', { detail: { bossId: def.id, name: def.name, region: def.region,
    x: at?.x ?? null, y: at?.y ?? null, z: at?.z ?? null } });
}
