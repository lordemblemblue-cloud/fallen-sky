/* global performance */ // browser global, checked before use
// Arcana spells in the world (opt-in beta, see magicArcanaStore.isMagicLiveCastingEnabled).
// skillExecutor.castSkill → magicSpellCaster.castMagicSkill checks, pays and queues a cast; GameWorld3D calls
// processMagicCasts() once per frame (next to the companion abilities), which plays the spell's effect in the
// scene and resolves it:
//   • direct hits land when the effect says they do (its onImpact), so damage matches what the player sees;
//     an attack whose effect never reports a hit falls back to hitting its primary target once per hit;
//   • burns, heals over time, damage auras, summons and control are timed here, independent of the visuals;
//   • kills go through the companion abilities' existing kill path (XP, score, quests, death animation);
//   • the effect's sound cues play through the recordings-only world mixer (magicWorldAudio.mjs).
// PvE only: castMagicSkill refuses duels before anything is spent.
import * as THREE from 'three';
import { createSpellEffect, createSpellSpace, spellVfxParams } from './vfx/spellVfx.mjs';
import { getPlayerHUD, setHP } from '../../playerHUDStore';
import { updateTargetHP } from '../../abilityStore';
import { playActionSound } from '../../combatAudioStore';
import { noteCombatActivity, noteHitLanded } from '../skillMasteryStore';
import { setMagicWard } from './magicWardStore.mjs';
import { handleEnemyKill } from '../../companionAbilityHandler';
import { playWorldSpellSound } from './magicWorldAudio.mjs';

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
export function resetMagicWorld() { pending.length = 0; timed.length = 0; summons.clear(); ambush = null; }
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
  let dmg = Math.max(1, Math.round(amount));
  if (ambush && ambush.until > now()) { dmg = Math.round(dmg * (1 + ambush.pct / 100)); ambush = null; }
  enemy.hp = Math.max(0, (Number(enemy.hp) || 0) - dmg);
  ctx.spawnDamageFloat?.(enemy.id, dmg);
  updateTargetHP(enemy.id, enemy.hp);
  noteHitLanded();
  const t = now();
  if (t - lastHitSound > 90) { lastHitSound = t; playActionSound('enemy_hit'); }
  if (lifesteal && stats?.lifesteal > 0) healPlayer(ctx, dmg * stats.lifesteal);
  if (enemy.hp <= 0) handleEnemyKill({ ...ctx, en: enemy }); // the companion abilities' kill path, once
  return dmg;
}

// Control without new enemy AI: a controlled enemy starts no new attack until it wears off; fear and calm also
// make it drop its target. Movement is not slowed (no such enemy field exists yet).
function applyControl(enemy, control, seconds) {
  if (!alive(enemy) || !control || !(seconds > 0)) return;
  const existing = timed.find(t => t.kind === 'control' && t.enemy === enemy);
  const until = now() + seconds * 1000;
  if (existing) existing.until = Math.max(existing.until, until);
  else timed.push({ kind: 'control', enemy, control, until });
  if (control === 'fear' || control === 'calm' || control === 'confuse') enemy.target = null;
}

function addDot(enemy, stats, spellId) {
  const dot = stats.dot;
  if (!dot || !alive(enemy) || !(dot.perTick > 0)) return;
  const interval = Math.max(0.25, Number(dot.interval) || 1);
  const existing = timed.find(t => t.kind === 'dot' && t.enemy === enemy && t.spellId === spellId);
  if (existing) { existing.ticks = dot.ticks; existing.perTick = Math.max(existing.perTick, dot.perTick); return; }
  timed.push({ kind: 'dot', enemy, spellId, perTick: dot.perTick, ticks: dot.ticks || 1, interval, next: now() + interval * 1000, stats });
}

function gatherTargets(ctx, spell, stats) {
  const origin = ctx.model.position;
  const yaw = ctx.model.rotation.y || 0;
  const m = spell.magic;
  const radius = Number(stats.radius) || 0;
  const range = Number(stats.range) || 20;
  const selfCentred = m.target === 'self' || m.target === 'nova';
  const reach = selfCentred ? Math.max(radius, 3) + 1 : range + radius + 1;
  const near = (ctx.enemies || []).filter(alive)
    .map(e => ({ e, d: Math.max(0, flat(origin, e.group.position) - (Number(e.hitRadius) || 0)) }))
    .filter(x => x.d <= reach)
    .sort((a, b) => a.d - b.d);
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const ahead = x => { const d = Math.max(0.05, flat(origin, x.e.group.position)); return ((x.e.group.position.x - origin.x) * fx + (x.e.group.position.z - origin.z) * fz) / d >= Math.cos(75 * Math.PI / 180); };
  const primary = near.find(x => x.e.id === ctx.lockedTargetId) || (selfCentred ? near[0] : near.find(ahead));
  const ordered = primary ? [primary, ...near.filter(x => x !== primary)] : near;
  return ordered.slice(0, MAX_TARGETS).map(x => x.e);
}

function startCast(req, ctx) {
  const { spell, stats } = req;
  const m = spell.magic;
  const targets = m.target === 'self' && m.kind !== 'summon' && !m.control ? [] : gatherTargets(ctx, spell, stats);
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
    if (damageEnemy(ctx, enemy, amount, stats) > 0) {
      if (stats.dot) addDot(enemy, stats, spell.skill_id);
      if (stats.control) applyControl(enemy, stats.control, duration || (stats.control === 'stagger' ? 1.2 : 2.5));
    }
  };
  const fallbackHits = () => {
    if (impacts > 0 || !(m.kind === 'attack' || m.kind === 'channel') || !targets[0]) return;
    if (flat(ctx.model.position, targets[0].group.position) > (Number(stats.range) || 20) + (Number(stats.radius) || 0) + 1) return;
    for (let i = 0; i < Math.max(1, stats.hits || 1); i++) onImpact({ target: 0 });
  };
  const handle = spawnEffect(ctx, spell, stats, targets, onImpact, fallbackHits);
  if (!handle) fallbackHits();
}

function spawnEffect(ctx, spell, stats, targets, onImpact, onFinished) {
  try {
    const yaw = ctx.model.rotation.y || 0;
    const scale = MAGIC_WORLD_VFX_SCALE;
    const space = createSpellSpace({
      THREE, parent: ctx.scene, anchor: ctx.model.position.clone(), scale,
      getCasterWorld: () => ctx.model.position.clone(),
      forward: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)),
      targets: targets.map(en => ({ getWorld: () => en.group.position.clone(), height: Number(en.height) || 1.8 })),
    });
    // gameplay ranges are world metres; the effect measures in its own (scaled) space
    const params = spellVfxParams(spell, stats, {
      radius: (Number(stats.radius) || 0) / scale,
      range: (Number(stats.range) || 20) / scale,
      ...(stats.summon ? { loopSeconds: clamp(Number(stats.summon.seconds) || 8, 4, 24) } : {}),
    });
    const quiet = () => {};
    const effect = createSpellEffect(spell.magic.vfx.recipe, {
      parent: space.root, camera: ctx.camera, quality: 'low', caster: space.caster, targets: space.targets, params,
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
      if (t >= fx.until || !alive(fx.enemy)) done = true;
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
