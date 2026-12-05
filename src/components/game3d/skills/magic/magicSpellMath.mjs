// What a spell actually does right now: cost, damage, heal, shield, area and duration after the
// spell's rank, skill mastery, school level, school perks and equipped magic passives. Pure: the
// Universal Skills page shows these numbers and the in-world spell runtime applies the same ones.
//
// Efficiency (Skyrim): school level makes the whole school up to 25% cheaper at level 100; the
// school's Thrift perk up to 45% cheaper; the capstone halves Expert and Master spells again.
import {
  MAGIC_RANK_POWER, MAGIC_RANK_MAX, magicPerk, MAGIC_PERKS, magicSpellIdentity,
} from '../../../../../base44/shared/magicArcana.mjs';

export const SCHOOL_LEVEL_COST_REDUCTION = 0.25; // at school level 100
export const OVERCHARGE = Object.freeze({ power: 1.6, radius: 1.25 });
const MIN_COST_MULT = 0.15;

const clamp01 = n => Math.max(0, Math.min(1, n));
const num = (n, d = 0) => (Number.isFinite(Number(n)) ? Number(n) : d);

/** Mastery-scaled value of a { min, max } range at a level of a 30-level skill. */
export function masteryValue(range, level = 1, maxLevel = 30) {
  if (!range) return 0;
  const lvl = Math.max(1, Math.min(maxLevel, Math.floor(num(level, 1))));
  const t = (lvl - 1) / Math.max(1, maxLevel - 1);
  return range.min + (range.max - range.min) * t;
}

/** Sum of the school's bought perk effects (each perk contributes its current rank's effect). */
export function schoolPerkEffects(school, perkRanks = {}) {
  const total = {};
  for (const perk of MAGIC_PERKS) {
    if (perk.school !== school) continue;
    const rank = Math.max(0, Math.min(perk.ranks, Math.floor(num(perkRanks[perk.id]))));
    const effect = rank > 0 ? perk.effects[rank] : null;
    if (!effect) continue;
    for (const [key, value] of Object.entries(effect)) {
      if (key === 'overchargeEvery') total[key] = total[key] ? Math.min(total[key], value) : value;
      else total[key] = (total[key] || 0) + value;
    }
  }
  return total;
}
export function perkEffectSummary(perkId, rank) {
  const perk = magicPerk(perkId);
  return perk && rank > 0 ? perk.effects[Math.min(rank, perk.ranks)] : null;
}

/** Effects of equipped magic passives (and active rage-style buffs) that touch this spell. */
export function passiveEffectsFor(spell, passives = []) {
  const total = { costPct: 0, powerPct: 0, healPct: 0, lifestealPoints: 0 };
  for (const { spell: passive, rank } of passives) {
    const p = passive?.magic?.passive;
    if (!p || !(rank > 0)) continue;
    const scale = rank >= 5 ? num(passive.magic.ranks[5]?.passiveScale, 1)
      : rank >= 3 ? num(passive.magic.ranks[3]?.passiveScale, 1) : 1;
    const applies = p.school ? p.school === spell.magic.school
      : p.schools ? p.schools.includes(spell.magic.school) : true;
    if (!applies) continue;
    total.costPct += num(p.costPct) * scale;
    total.powerPct += num(p.powerPct) * scale;
    total.healPct += num(p.healPct) * scale;
    total.lifestealPoints += num(p.lifestealPct) * scale;
  }
  return total;
}

function rankBonuses(spell, rank) {
  const out = [];
  if (rank >= 3 && spell.magic.ranks[3]) out.push(spell.magic.ranks[3]);
  if (rank >= 5 && spell.magic.ranks[5]) out.push(spell.magic.ranks[5]);
  return out;
}

/**
 * The spell's live numbers.
 * @param spell catalog entry (magicSpellCatalog.mjs)
 * @param ctx { rank, masteryLevel, schoolLevel, perkRanks, passives:[{spell,rank}], overcharged,
 *              hero:{ maxHP, damage, spellDamagePct } }
 */
export function computeSpellStats(spell, ctx = {}) {
  const m = spell.magic;
  const identity = magicSpellIdentity(spell.skill_id);
  const rank = Math.max(1, Math.min(MAGIC_RANK_MAX, Math.floor(num(ctx.rank, 1))));
  const masteryLevel = Math.max(1, Math.floor(num(ctx.masteryLevel, 1)));
  const schoolLevel = Math.max(1, Math.min(100, Math.floor(num(ctx.schoolLevel, 1))));
  const perks = schoolPerkEffects(m.school, ctx.perkRanks || {});
  const passive = passiveEffectsFor(spell, ctx.passives || []);
  const bonuses = rankBonuses(spell, rank);
  const sumBonus = key => bonuses.reduce((a, b) => a + num(b[key]), 0);
  const anyBonus = key => bonuses.some(b => !!b[key]);
  const overcharged = !!ctx.overcharged;

  // ── cost ──
  let costMult = 1 - SCHOOL_LEVEL_COST_REDUCTION * clamp01((schoolLevel - 1) / 99);
  costMult *= 1 + num(perks.costPct) / 100;
  costMult *= 1 + num(passive.costPct) / 100;
  if (identity && (identity.tier === 'expert' || identity.tier === 'master')) costMult *= 1 + num(perks.tierCostPct) / 100;
  costMult = Math.max(MIN_COST_MULT, costMult);
  const cost = m.kind === 'passive' ? 0 : Math.max(1, Math.round(m.cost * costMult));
  const hpCostPct = anyBonus('noHpCost') ? 0 : num(m.hpCostPct);

  // ── power ──
  const powerPct = num(perks.powerPct) + sumBonus('powerPct') + num(passive.powerPct);
  let power = MAGIC_RANK_POWER[rank] * (1 + powerPct / 100);
  if (overcharged) power *= OVERCHARGE.power;

  // ── shape ──
  const baseRadius = m.radius || bonuses.reduce((r, b) => Math.max(r, num(b.radius)), 0);
  const radiusPct = num(perks.radiusPct) + sumBonus('radiusPct');
  let radius = baseRadius * (1 + radiusPct / 100);
  if (overcharged) radius *= OVERCHARGE.radius;
  const range = m.range * (m.target === 'cone' ? 1 + sumBonus('radiusPct') / 100 : 1);
  const hits = Math.max(m.kind === 'attack' || m.kind === 'channel' ? 1 : 0, spell.hit_count + sumBonus('extraHits'));
  const chain = m.chain ? m.chain + sumBonus('extraChain') + num(perks.extraChain) : sumBonus('extraChain');
  const durationPct = num(perks.durationPct) + sumBonus('durationPct');
  const duration = spell.duration * (1 + durationPct / 100);
  const cooldown = Math.max(0.5, spell.cooldown * (1 + num(perks.cooldownPct) / 100));

  // ── damage: percent of hero damage per hit, or the authored fixed number ──
  const pctPerHit = spell.scaling?.damage_pct ? masteryValue(spell.scaling.damage_pct, masteryLevel) * power : 0;
  const fixedPerHit = m.fixed?.perHit ? m.fixed.perHit * power : 0;
  const heroDamage = Math.max(0, num(ctx.hero?.damage));
  const spellDamageMult = 1 + Math.max(0, num(ctx.hero?.spellDamagePct)) / 100;
  const damagePerHit = fixedPerHit > 0 ? Math.round(fixedPerHit)
    : heroDamage > 0 && pctPerHit > 0 ? Math.max(1, Math.round(heroDamage * pctPerHit * spellDamageMult)) : 0;
  const splashPerTarget = m.fixed?.splashPerTarget ? Math.round(m.fixed.splashPerTarget * power) : 0;

  // damage over time (burn, bleed)
  let dot = null;
  if (m.dot || anyBonus('dot')) {
    const base = m.dot || { pct: 0.12, ticks: 3, interval: 1 };
    const dotMult = (1 + (num(perks.dotPct) + sumBonus('dotPct')) / 100) * power;
    const ticks = Math.max(1, Math.round(base.ticks * (1 + durationPct / 100)));
    dot = { pctPerTick: base.pct * dotMult, ticks, interval: base.interval,
      perTick: heroDamage > 0 ? Math.max(1, Math.round(heroDamage * base.pct * dotMult * spellDamageMult))
        : fixedPerHit > 0 ? Math.max(1, Math.round(fixedPerHit * 0.1 * dotMult / power)) : 0 };
  }

  // ── healing and shields: percent of max health ──
  const maxHP = Math.max(1, num(ctx.hero?.maxHP, 100));
  const healMult = power * (1 + (num(perks.healPct) + sumBonus('healPct') + num(passive.healPct)) / 100);
  let heal = null;
  if (m.heal && !m.heal.hot) {
    const pct = (spell.scaling?.heal_pct_max_hp ? masteryValue(spell.scaling.heal_pct_max_hp, masteryLevel) : m.heal.pctMaxHp) * healMult;
    heal = { pct, amount: Math.round(maxHP * pct) };
  }
  let hot = null;
  if (m.heal?.hot) {
    const perPct = masteryValue({ min: m.heal.pctMaxHp, max: m.heal.maxPctMaxHp ?? m.heal.pctMaxHp }, masteryLevel) * healMult;
    const seconds = Math.max(m.heal.interval, duration || 1);
    hot = { pctPerTick: perPct, interval: m.heal.interval, ticks: Math.round(seconds / m.heal.interval),
      perTick: Math.max(1, Math.round(maxHP * perPct)) };
  }
  const bonusHot = bonuses.find(b => b.hot)?.hot;
  if (bonusHot) {
    const ticks = Math.max(1, Math.round(bonusHot.seconds));
    const extra = { pctPerTick: (bonusHot.pctMaxHp * healMult) / ticks, interval: 1, ticks,
      perTick: Math.max(1, Math.round(maxHP * bonusHot.pctMaxHp * healMult / ticks)) };
    hot = hot ? { ...hot, perTick: hot.perTick + extra.perTick, pctPerTick: hot.pctPerTick + extra.pctPerTick,
      ticks: Math.max(hot.ticks, extra.ticks) } : extra;
  }
  const shieldMult = power * (1 + (num(perks.shieldPct) + sumBonus('shieldPct')) / 100);
  let shield = null;
  if (m.shield) {
    const pct = (spell.scaling?.shield_pct_max_hp ? masteryValue(spell.scaling.shield_pct_max_hp, masteryLevel) : m.shield.pctMaxHp) * shieldMult;
    shield = { pct, amount: Math.round(maxHP * pct), seconds: duration || 6 };
  }
  const grant = bonuses.reduce((g, b) => g + num(b.grantShield), 0);
  if (grant > 0) {
    const amount = Math.round(maxHP * grant * shieldMult);
    shield = shield ? { ...shield, amount: shield.amount + amount, pct: shield.pct + grant * shieldMult }
      : { pct: grant * shieldMult, amount, seconds: 6 };
  }

  // aura ticks (cloaks, dawn, sanctuary)
  const aura = m.aura || bonuses.find(b => b.aura)?.aura || null;
  const auraTick = aura ? {
    pct: aura.pct * power, interval: aura.interval,
    perTick: heroDamage > 0 ? Math.max(1, Math.round(heroDamage * aura.pct * power * spellDamageMult)) : 0,
  } : null;

  // summons
  let summon = null;
  if (m.summon) {
    const seconds = m.summon.seconds * (1 + (num(perks.summonDurationPct) + sumBonus('summonDurationPct')) / 100);
    summon = { ...m.summon, seconds, pct: m.summon.pct * power,
      perStrike: heroDamage > 0 ? Math.max(1, Math.round(heroDamage * m.summon.pct * power * spellDamageMult)) : 0,
      chain: (m.summon.chain || 0) + sumBonus('extraChain'),
      radius: (m.summon.radius || 0) * (1 + radiusPct / 100) || baseRadius };
  }

  // life steal: spell and rank points, passive points, then the school's relative boost
  const lifesteal = (num(m.lifestealPct) + sumBonus('lifestealPct') + num(passive.lifestealPoints))
    * (1 + num(perks.lifestealPct) / 100) / 100;

  return {
    id: spell.skill_id, rank, masteryLevel, schoolLevel, overcharged,
    resource: m.resource, cost, costMult, hpCostPct,
    power, powerPct, cooldown, duration, radius, range, hits, chain,
    pierce: m.pierce || anyBonus('pierce'),
    pctPerHit, damagePerHit, splashPerTarget, dot, heal, hot, shield, aura: auraTick, summon, lifesteal,
    control: m.control, cleanse: anyBonus('cleanse'), ambushPct: sumBonus('ambushPct') + (m.control === 'invisible' ? 50 : 0),
    chargeMult: 1 + sumBonus('chargePct') / 100,
    overchargeEvery: perks.overchargeEvery || 0,
  };
}

/** A short line per stat for the details pane: [label, now, next]. */
export function describeSpellStats(stats, next = null) {
  const pct = n => (n * 100).toFixed(n * 100 >= 100 ? 0 : 1) + '%';
  const rows = [];
  const pair = (label, fn) => {
    const now = fn(stats);
    if (now == null) return;
    rows.push([label, now, next ? fn(next) : null]);
  };
  pair(stats.resource === 'stamina' ? 'Stamina cost' : 'Will cost', s => (s.cost > 0 ? String(s.cost) : null));
  pair('Blood cost', s => (s.hpCostPct > 0 ? pct(s.hpCostPct) + ' health' : null));
  pair('Damage per hit', s => (s.damagePerHit > 0 ? s.damagePerHit.toLocaleString('en-US')
    : s.pctPerHit > 0 ? pct(s.pctPerHit) + ' of your damage' : null));
  pair('Hits', s => (s.hits > 1 ? String(s.hits) : null));
  pair('Splash per target', s => (s.splashPerTarget > 0 ? String(s.splashPerTarget) : null));
  pair('Burn / bleed', s => (s.dot ? (s.dot.perTick > 0 ? s.dot.perTick : pct(s.dot.pctPerTick)) + ' × ' + s.dot.ticks : null));
  pair('Heal', s => (s.heal ? s.heal.amount + ' (' + pct(s.heal.pct) + ' health)' : null));
  pair('Heal over time', s => (s.hot ? s.hot.perTick + ' × ' + s.hot.ticks : null));
  pair('Absorbs', s => (s.shield ? s.shield.amount + ' (' + pct(s.shield.pct) + ' health)' : null));
  pair('Aura damage', s => (s.aura ? (s.aura.perTick > 0 ? s.aura.perTick : pct(s.aura.pct)) + ' / ' + s.aura.interval + 's' : null));
  pair('Summon strike', s => (s.summon ? (s.summon.perStrike > 0 ? s.summon.perStrike : pct(s.summon.pct)) + ' every ' + s.summon.every + 's' : null));
  pair('Summon lasts', s => (s.summon ? Math.round(s.summon.seconds) + 's' : null));
  pair('Chain jumps', s => (s.chain > 0 ? String(s.chain) : null));
  pair('Life drain', s => (s.lifesteal > 0 ? pct(s.lifesteal) + ' of damage' : null));
  pair('Area', s => (s.radius > 0 ? s.radius.toFixed(1) + ' m' : null));
  pair('Range', s => (s.range > 0 ? Math.round(s.range) + ' m' : null));
  pair('Duration', s => (s.duration > 0 ? (Math.round(s.duration * 10) / 10) + 's' : null));
  pair('Cooldown', s => (Math.round(s.cooldown * 10) / 10) + 's');
  return rows;
}
