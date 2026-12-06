/* global performance */ // browser global, checked before use
// Arcana spells in the world (on for everyone since 2026-12-05; ?magic=0 switches it off for testing).
// skillExecutor.castSkill → magicSpellCaster.castMagicSkill checks, pays and queues a cast; GameWorld3D calls
// processMagicCasts() once per frame (next to the companion abilities), which plays the spell's effect in the
// scene and resolves it:
//   • direct hits land when the effect says they do (its onImpact), so damage matches what the player sees;
//     an attack whose effect never reports a hit falls back to hitting its primary target once per hit;
//   • burns, heals over time, damage auras, summons and control are timed here, independent of the visuals;
//   • kills go through the hero's own kill path when the world gives it (ctx.defeatEnemy: XP, loot, quest credit,
//     death animation), else the companion abilities' kill path;
//   • the effect's sound cues play through the recordings-only world mixer (magicWorldAudio.mjs).
// PvE only: castMagicSkill refuses duels before anything is spent.
// The immortal training dummy (combat/bowPractice.mjs, ctx.getPracticeTargets) can be aimed at like the bow's practice
// arrows: a hit shows its number and changes nothing (no HP, mastery, XP, kill, burn, control or lifesteal).
import * as THREE from 'three';
import { createSpellEffect, createSpellSpace, spellVfxParams } from './vfx/spellVfx.mjs';
import { getPlayerHUD, setHP } from '../../playerHUDStore';
import { updateTargetHP } from '../../abilityStore';
import { playActionSound } from '../../combatAudioStore';
import { noteCombatActivity, noteHitLanded } from '../skillMasteryStore';
import { setMagicWard } from './magicWardStore.mjs';
import { cameraBowImpactPoint, selectCameraBowTarget } from '../../combat/BowCameraAim.mjs';
import { handleEnemyKill } from '../../companionAbilityHandler';
import { playWorldSpellSound } from './magicWorldAudio.mjs';
import { aimReach, magicAimDistance, pickMagicPrimary, withinAimCone } from './magicAim.mjs';
import { withPlayerDamageBonus } from '../../combat/targetDamageBonus.mjs';

/** The world's hero is about 1.7 m tall; the effects were authored around a 2.8 m dummy. */
export const MAGIC_WORLD_VFX_SCALE = 0.62;
const MAX_TARGETS = 12;
const SUMMON_REACH = 14;
const pending = [];
const timed = [];
const summons = new Map();
let ambush = null;
let lastHitSound = 0;

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const alive = (en) => !!en && en.alive && !en.dying && !en.defeated && !!en.group?.parent && en.group.visible !== false;
const flat = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

/** Queue a paid cast for the next world frame. { spell, stats, targetId, overcharged } */
export function queueMagicCast(request) {
  if (!request?.spell?.magic || !request.stats) return false;
  if (pending.length >= 8) return false; // a stalled world (paused tab) must not bank casts
  pending.push({ ...request, queuedAt: now() });
  return true;
}
export function isMagicSummonActive(spellId) { return (summons.get(spellId) || 0) > now(); }
export function resetMagicWorld() {
  for (const fx of timed) if (fx.kind === 'control' && fx.enemy) delete fx.enemy.magicMoveScale;
  pending.length = 0; timed.length = 0; summons.clear(); ambush = null;
}
export function magicWorldState() {
  return { pending: pending.length, timed: timed.map(t => t.kind), summons: [...summons.keys()].filter(isMagicSummonActive) };
}

function healPlayer(ctx, amount) {
  const hud = getPlayerHUD();
  const hp = Number(hud.hp) || 0, max = Number(hud.maxHP) || 0;
  if (hp <= 0 || !(amount > 0) || !(max > 0)) return 0; // never revive a defeated hero
  const next = Math.min(max, hp + Math.round(amount));
  const healed = next - hp;
  if (healed > 0) { setHP(next); ctx.spawnDamageFloat?.('player', -healed); }
  return healed;
}

function damageEnemy(ctx, enemy, amount, stats, { lifesteal = true } = {}) {
  if (!alive(enemy) || !(amount > 0)) return 0;
  let dmg = Math.max(1, Math.round(withPlayerDamageBonus(enemy, amount))); // a story dragon takes more (combat/targetDamageBonus.mjs)
  if (ambush && ambush.until > now()) { dmg = Math.round(dmg * (1 + ambush.pct / 100)); ambush = null; }
  enemy.hp = Math.max(0, (Number(enemy.hp) || 0) - dmg);
  ctx.spawnDamageFloat?.(enemy.id, dmg);
  updateTargetHP(enemy.id, enemy.hp);
  noteHitLanded();
  const t = now();
  if (t - lastHitSound > 90) { lastHitSound = t; playActionSound('enemy_hit'); }
  if (lifesteal && stats?.lifesteal > 0) healPlayer(ctx, dmg * stats.lifesteal);
  if (enemy.hp <= 0) {
    // the hero's kill path (loot, quests, XP) when the world provides it, else the companion abilities' path; once
    if (typeof ctx.defeatEnemy === 'function') ctx.defeatEnemy(enemy);
    else handleEnemyKill({ ...ctx, en: enemy });
  }
  return dmg;
}

// The training dummy only shows the number, like the bow's practice arrows (no HP or reward of any kind).
function practiceHit(ctx, dummy, amount) {
  if (!alive(dummy) || !(amount > 0)) return 0;
  const dmg = Math.max(1, Math.round(amount));
  ctx.spawnDamageFloat?.(dummy.id, dmg);
  const t = now();
  if (t - lastHitSound > 90) { lastHitSound = t; playActionSound('enemy_hit'); }
  return dmg;
}

// Control: a controlled enemy starts no new attack until it wears off; fear, calm and confusion also make it drop
// its target. Its movement is scaled by MAGIC_CONTROL_MOVE (enemy.magicMoveScale, read by the world's enemy walk):
// frozen, paralysed, stunned and staggered enemies stand still, slowed ones walk at 45 %.
export const MAGIC_CONTROL_MOVE = Object.freeze({ freeze: 0, paralyze: 0, stun: 0, stagger: 0, calm: 0, slow: 0.45,
  slow_time: 0.35, fear: 0.6, confuse: 0.5 });
export function magicMoveScaleOf(enemy) {
  const v = Number(enemy?.magicMoveScale);
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
}
function applyControl(enemy, control, seconds) {
  if (!alive(enemy) || enemy.practiceDummy || !control || !(seconds > 0)) return;
  const existing = timed.find(t => t.kind === 'control' && t.enemy === enemy);
  const until = now() + seconds * 1000;
  if (existing) { existing.until = Math.max(existing.until, until); existing.control = slower(existing.control, control); }
  else timed.push({ kind: 'control', enemy, control, until });
  enemy.magicMoveScale = MAGIC_CONTROL_MOVE[slower(existing?.control, control)] ?? 0.5;
  if (control === 'fear' || control === 'calm' || control === 'confuse') enemy.target = null;
}

const slower = (a, b) => (a == null ? b : (MAGIC_CONTROL_MOVE[a] ?? 0.5) <= (MAGIC_CONTROL_MOVE[b] ?? 0.5) ? a : b);

function addDot(enemy, stats, spellId) {
  const dot = stats.dot;
  if (!dot || !alive(enemy) || enemy.practiceDummy || !(dot.perTick > 0)) return;
  const interval = Math.max(0.25, Number(dot.interval) || 1);
  const existing = timed.find(t => t.kind === 'dot' && t.enemy === enemy && t.spellId === spellId);
  if (existing) { existing.ticks = dot.ticks; existing.perTick = Math.max(existing.perTick, dot.perTick); return; }
  timed.push({ kind: 'dot', enemy, spellId, perTick: dot.perTick, ticks: dot.ticks || 1, interval, next: now() + interval * 1000, stats });
}

// ── Aiming (owner 2026-12-05: "make sure each ranged skill can be cast and aimed at the target") ──
// magicAim.pickMagicPrimary decides who: the locked target; the enemy under the screen's centre dot, traced exactly
// like the bow (BowCameraAim.selectCameraBowTarget); the nearest within 30° of where the camera looks; the nearest
// within 75° of the hero's facing (never behind). With none, the spell flies where the centre dot points, to its full
// range. The training dummy is only ever picked where the player aims, after any real enemy.
const LINE_WIDTH = 1.6;
const CONE_HALF_ANGLE_DEG = 0.8 * 180 / Math.PI;
const euler = new THREE.Euler();
const heroYaw = (model) => euler.setFromQuaternion(model.quaternion, 'YXZ').y; // as GameWorld3D heroFacingYaw
function cameraFlatForward(camera) {
  if (!camera?.isCamera) return null;
  const v = new THREE.Vector3();
  camera.getWorldDirection(v);
  v.y = 0;
  return v.lengthSq() > 1e-6 ? v.normalize() : null;
}

function practiceTargetsOf(ctx) {
  try { return (ctx.getPracticeTargets?.() || []).filter(en => en?.practiceDummy && alive(en)); } catch { return []; }
}

/** { primary, dir (flat unit vector), aimPoint (world, when nothing is targeted), reach, how } */
export function resolveMagicAim(ctx, spell, stats, targetId = null) {
  const origin = ctx.model.position;
  const m = spell.magic;
  const radius = Number(stats.radius) || 0;
  const range = Number(stats.range) || 20;
  const selfCentred = m.target === 'self' || m.target === 'nova';
  const reach = selfCentred ? Math.max(radius, 3) + 1 : range + 1;
  const enemies = (ctx.enemies || []).filter(alive);
  const practice = practiceTargetsOf(ctx);
  const yaw = heroYaw(ctx.model);
  const facing = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const camFwd = cameraFlatForward(ctx.camera);
  const lockedId = ctx.lockedTargetId || targetId;
  const colliders = () => ctx.getAimColliders?.() || [];
  const { primary, how } = pickMagicPrimary({
    origin, reach, selfCentred, lockedId, cameraDir: camFwd, facingDir: facing, enemies, practice,
    reticleTarget: ctx.camera ? () => selectCameraBowTarget({ camera: ctx.camera, origin, enemies: [...enemies, ...practice],
      maxRange: reach, lockedEnemyId: lockedId, groundMeshes: colliders() })?.target || null : null,
  });
  let dir = primary ? new THREE.Vector3(primary.group.position.x - origin.x, 0, primary.group.position.z - origin.z) : (camFwd || facing).clone();
  if (dir.lengthSq() < 1e-6) dir = facing.clone();
  dir.normalize();
  let aimPoint = null;
  if (!primary && !selfCentred) {
    // where the centre dot meets the world, kept within the spell's range and set on the ground
    let p = null;
    try {
      if (ctx.camera?.isCamera) p = cameraBowImpactPoint(ctx.camera, colliders(), range + ctx.camera.position.distanceTo(origin));
    } catch { p = null; }
    const along = magicAimDistance(origin, dir, p, range);
    aimPoint = new THREE.Vector3(origin.x + dir.x * along, origin.y, origin.z + dir.z * along);
    const ground = ctx.getGroundY?.(aimPoint.x, aimPoint.z, origin.y);
    if (Number.isFinite(ground)) aimPoint.y = ground;
  }
  return { primary, dir, aimPoint, reach, how };
}

/** The effect's targets: the primary first, then whoever the spell's shape can reach. */
function targetsFor(ctx, spell, stats, aim) {
  const origin = ctx.model.position;
  const m = spell.magic;
  const radius = Number(stats.radius) || 0;
  const live = [...(ctx.enemies || []).filter(alive), ...practiceTargetsOf(ctx)]; // a dummy in the blast shows its number
  const byDistance = (from) => (a, b) => flat(from, a.group.position) - flat(from, b.group.position);
  if (m.target === 'self' || m.target === 'nova') {
    const near = live.filter(en => aimReach(origin, en) <= aim.reach).sort(byDistance(origin));
    return (aim.primary ? [aim.primary, ...near.filter(en => en !== aim.primary)] : near).slice(0, MAX_TARGETS);
  }
  if (aim.primary) {
    const around = aim.primary.group.position;
    const rest = live.filter(en => en !== aim.primary && aimReach(origin, en) <= aim.reach + radius).sort(byDistance(around));
    return [aim.primary, ...rest].slice(0, MAX_TARGETS);
  }
  // nothing targeted: only who stands in the spell's footprint where the player aims
  if (m.target === 'area' && aim.aimPoint) {
    return live.filter(en => flat(aim.aimPoint, en.group.position) <= radius + 1 + (Number(en.hitRadius) || 0))
      .sort(byDistance(aim.aimPoint)).slice(0, MAX_TARGETS);
  }
  if (m.target === 'line') {
    return live.filter(en => {
      const dx = en.group.position.x - origin.x, dz = en.group.position.z - origin.z;
      const along = dx * aim.dir.x + dz * aim.dir.z;
      return along > -0.5 && along <= aim.reach && Math.abs(dx * aim.dir.z - dz * aim.dir.x) <= LINE_WIDTH + (Number(en.hitRadius) || 0);
    }).sort(byDistance(origin)).slice(0, MAX_TARGETS);
  }
  if (m.target === 'cone') {
    return live.filter(en => aimReach(origin, en) <= aim.reach && withinAimCone(origin, aim.dir, en, CONE_HALF_ANGLE_DEG))
      .sort(byDistance(origin)).slice(0, MAX_TARGETS);
  }
  return []; // single and chain: a miss, flown to the aim point
}

function startCast(req, ctx) {
  const { spell, stats } = req;
  const m = spell.magic;
  const aim = resolveMagicAim(ctx, spell, stats, req.targetId);
  const targets = m.target === 'self' && m.kind !== 'summon' && !m.control ? [] : targetsFor(ctx, spell, stats, aim);
  const duration = Math.max(0, Number(stats.duration) || 0);

  // ── self effects (owned here, not by the visuals) ──
  if (stats.heal?.amount > 0) healPlayer(ctx, stats.heal.amount);
  if (stats.hot?.perTick > 0) {
    const interval = Math.max(0.25, Number(stats.hot.interval) || 1);
    timed.push({ kind: 'hot', perTick: stats.hot.perTick, ticks: stats.hot.ticks || 1, interval, next: now() + interval * 1000 });
  }
  if (stats.shield?.amount > 0) setMagicWard(stats.shield.amount, duration || 12);
  if (stats.aura && m.kind !== 'attack') {
    const interval = Math.max(0.25, Number(stats.aura.interval) || 1);
    timed.push({ kind: 'aura', perTick: Number(stats.aura.perTick) || 0, interval, radius: Math.max(2.5, Number(stats.radius) || 3.5),
      until: now() + Math.max(1, duration) * 1000, next: now() + interval * 1000, stats });
  }
  if (stats.summon) {
    const seconds = Math.max(3, Number(stats.summon.seconds) || duration || 20);
    summons.set(spell.skill_id, now() + seconds * 1000);
    const every = Math.max(0.5, Number(stats.summon.every) || 2);
    timed.push({ kind: 'summon', spellId: spell.skill_id, perStrike: Number(stats.summon.perStrike) || 0, every,
      until: now() + seconds * 1000, next: now() + every * 1000, stats });
  }
  if (m.kind !== 'attack' && m.control) {
    // self-centred control: Pacify, Slow Time; Veil hides the hero and arms an ambush instead
    if (stats.control === 'invisible') {
      ambush = { pct: Number(stats.ambushPct) || 50, until: now() + Math.max(1, duration) * 1000 };
      for (const en of ctx.enemies || []) if (alive(en) && flat(ctx.model.position, en.group.position) < 30) en.target = null;
    } else {
      for (const en of targets) if (flat(ctx.model.position, en.group.position) <= (Number(stats.radius) || 8) + 0.5) applyControl(en, stats.control, duration || 3);
    }
  }
  if (m.kind !== 'attack' && m.kind !== 'channel') noteCombatActivity();

  // ── the visuals, and direct hits through them ──
  let impacts = 0;
  const onImpact = (info) => {
    if (typeof info?.target !== 'number' || info.aura || info.tick) return; // timed effects are owned above
    const enemy = targets[info.target];
    if (!enemy || !(m.kind === 'attack' || m.kind === 'channel')) return;
    impacts += 1;
    const base = info.splash ? stats.splashPerTarget || stats.damagePerHit : stats.damagePerHit;
    const amount = (Number(base) || 0) * (info.release ? clamp(Number(info.multiplier) || 1, 1, 3) : 1);
    if (enemy.practiceDummy) { practiceHit(ctx, enemy, amount); return; }
    if (damageEnemy(ctx, enemy, amount, stats) > 0) {
      if (stats.dot) addDot(enemy, stats, spell.skill_id);
      if (stats.control) applyControl(enemy, stats.control, duration || (stats.control === 'stagger' ? 1.2 : 2.5));
    }
  };
  const fallbackHits = () => {
    if (impacts > 0 || !(m.kind === 'attack' || m.kind === 'channel') || !targets[0] || !alive(targets[0])) return;
    if (flat(ctx.model.position, targets[0].group.position) > (Number(stats.range) || 20) + (Number(stats.radius) || 0) + 2) return;
    for (let i = 0; i < Math.max(1, stats.hits || 1); i++) onImpact({ target: 0 });
  };
  const handle = spawnEffect(ctx, spell, stats, targets, onImpact, fallbackHits, aim);
  if (!handle) fallbackHits();
}

function spawnEffect(ctx, spell, stats, targets, onImpact, onFinished, aim) {
  try {
    const scale = MAGIC_WORLD_VFX_SCALE;
    const space = createSpellSpace({
      THREE, parent: ctx.scene, anchor: ctx.model.position.clone(), scale,
      getCasterWorld: () => ctx.model.position.clone(),
      forward: aim.dir.clone(), // the spell leaves toward where the player aims, not where the body happens to face
      targets: targets.map(en => ({ getWorld: () => en.group.position.clone(), height: Number(en.height) || 1.8 })),
    });
    // gameplay ranges are world metres; the effect measures in its own (scaled) space
    const params = spellVfxParams(spell, stats, {
      radius: (Number(stats.radius) || 0) / scale,
      range: (Number(stats.range) || 20) / scale,
      ...(stats.summon ? { loopSeconds: clamp(Number(stats.summon.seconds) || 8, 4, 120) } : {}),
    });
    const quiet = () => {};
    const effect = createSpellEffect(spell.magic.vfx.recipe, {
      parent: space.root, camera: ctx.camera, quality: 'low', caster: space.caster, targets: space.targets, params,
      aimPoint: aim.aimPoint ? () => space.toLocal(aim.aimPoint) : null,
      onImpact, fx: { flash: quiet, shake: quiet, screen: quiet, invert: quiet, casterOpacity: quiet, casterOffset: quiet, zoom: quiet,
        sfx: (name, opts) => playWorldSpellSound(name, opts) }, // the spell's recorded sound cues
    });
    if (!effect) { space.dispose(); return null; }
    let running = true, disposed = false, finished = false;
    const finish = () => { if (!finished) { finished = true; try { onFinished(); } catch { /* the world keeps running */ } } };
    const wrapper = {
      update(delta) {
        if (!running) return;
        try { running = effect.update(clamp(Number(delta) || 0, 0, 0.1)) !== false; } catch (error) {
          running = false; globalThis.console?.warn?.('[Arcana] effect failed', error);
        }
        if (!running) finish();
      },
      alive() { return running && !disposed; },
      dispose() {
        if (disposed) return;
        disposed = true; finish();
        try { effect.dispose(); } catch { /* already gone */ }
        space.dispose();
      },
    };
    ctx.activeEffectsRef?.current?.push(wrapper);
    return wrapper;
  } catch (error) {
    globalThis.console?.warn?.('[Arcana] could not start effect', error);
    return null;
  }
}

function tickTimed(ctx) {
  const t = now();
  for (let i = timed.length - 1; i >= 0; i--) {
    const fx = timed[i];
    let done = false;
    if (fx.kind === 'dot') {
      if (!alive(fx.enemy)) done = true;
      else if (t >= fx.next) { damageEnemy(ctx, fx.enemy, fx.perTick, fx.stats, { lifesteal: false }); fx.ticks -= 1; fx.next += fx.interval * 1000; done = fx.ticks <= 0; }
    } else if (fx.kind === 'hot') {
      if (t >= fx.next) { healPlayer(ctx, fx.perTick); fx.ticks -= 1; fx.next += fx.interval * 1000; done = fx.ticks <= 0 || (Number(getPlayerHUD().hp) || 0) <= 0; }
    } else if (fx.kind === 'aura') {
      if (t >= fx.until) done = true;
      else if (t >= fx.next) {
        fx.next += fx.interval * 1000;
        if (fx.perTick > 0) for (const en of ctx.enemies || []) {
          if (alive(en) && flat(ctx.model.position, en.group.position) <= fx.radius + (Number(en.hitRadius) || 0)) damageEnemy(ctx, en, fx.perTick, fx.stats, { lifesteal: false });
        }
      }
    } else if (fx.kind === 'summon') {
      if (t >= fx.until || !isMagicSummonActive(fx.spellId)) done = true;
      else if (t >= fx.next) {
        fx.next += fx.every * 1000;
        const prey = (ctx.enemies || []).filter(alive)
          .map(e => ({ e, d: flat(ctx.model.position, e.group.position) })).filter(x => x.d <= SUMMON_REACH)
          .sort((a, b) => (a.e.id === ctx.lockedTargetId ? -1 : 0) - (b.e.id === ctx.lockedTargetId ? -1 : 0) || a.d - b.d)[0];
        if (prey && fx.perStrike > 0) damageEnemy(ctx, prey.e, fx.perStrike, fx.stats, { lifesteal: false });
      }
    } else if (fx.kind === 'control') {
      if (t >= fx.until || !alive(fx.enemy)) { done = true; if (fx.enemy) delete fx.enemy.magicMoveScale; }
      else fx.enemy.attackCooldown = Math.max(Number(fx.enemy.attackCooldown) || 0, (fx.until - t) / 1000);
    }
    if (done) timed.splice(i, 1);
  }
  for (const [id, until] of summons) if (until <= t) summons.delete(id);
}

/** Once per world frame. ctx: the companion abilities' world context plus { camera, delta, lockedTargetId }. */
export function processMagicCasts(ctx) {
  if (!pending.length && !timed.length) return;
  if (!ctx?.model || !ctx.scene) return;
  while (pending.length) {
    const req = pending.shift();
    if (now() - req.queuedAt > 2000) continue; // the world was paused; a stale cast is dropped, not replayed
    try { startCast(req, ctx); } catch (error) { globalThis.console?.warn?.('[Arcana] cast failed', error); }
  }
  try { tickTimed(ctx); } catch (error) { globalThis.console?.warn?.('[Arcana] timed effects failed', error); timed.length = 0; }
}
