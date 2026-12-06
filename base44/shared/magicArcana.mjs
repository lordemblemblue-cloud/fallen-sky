// Fallen Sky Arcana: the magic schools' shared rules (owner request 2026-12-04: a skill system of
// magic, physical and passive skills inspired by Fable and Skyrim, efficiency gained with use, and
// upgrades from the Universal Skills page). Shared by the browser store
// (src/components/game3d/skills/magic/magicArcanaStore.jsx) and the Character Vault save check
// (characterSaveRules.ts), so both read one budget and one set of costs. docs/game3d/magic/README.md
//
// Three progressions, three currencies, never mixed:
//   • Skill mastery (existing, axe_skill_mastery_v1): every cast that lands in combat earns the
//     spell use-XP. Mastery raises the spell's own damage percentage (scaleStat), as for every skill.
//   • School level 1–100 (new, derived, never stored): the summed mastery XP of a school's spells.
//     Skyrim-style learning by doing: casting a school's spells raises the school, the school level
//     unlocks higher tiers and perks and makes the whole school cheaper to cast.
//   • Arcane Points (new, budget derived, allocations stored here): earned from the hero level and
//     from school levels, spent to learn spells, upgrade their ranks (1–5) and buy school perks.
//     Like weaponSkillPoints.mjs, entitlement is recomputed from persisted levels, not a counter.
//
// All numbers below are balance proposals for owner review (docs/game3d/magic/README.md §Balance).
import { AXE_LEVEL_CAP } from './axePowerBudget.ts';
import { skillMasteryLevel } from './skillMastery.ts';

export const MAGIC_ARCANA_KEY = 'fs_magic_arcana_v1';

export const MAGIC_SCHOOLS = Object.freeze([
  Object.freeze({ id: 'fire', label: 'Pyromancy', group: 'Destruction', resource: 'will' }),
  Object.freeze({ id: 'frost', label: 'Cryomancy', group: 'Destruction', resource: 'will' }),
  Object.freeze({ id: 'storm', label: 'Stormcalling', group: 'Destruction', resource: 'will' }),
  Object.freeze({ id: 'restoration', label: 'Restoration', group: 'Light', resource: 'will' }),
  Object.freeze({ id: 'alteration', label: 'Alteration', group: 'Mysticism', resource: 'will' }),
  Object.freeze({ id: 'conjuration', label: 'Conjuration', group: 'Mysticism', resource: 'will' }),
  Object.freeze({ id: 'illusion', label: 'Illusion', group: 'Mysticism', resource: 'will' }),
  Object.freeze({ id: 'blood', label: 'Hemomancy', group: 'Vampirism', resource: 'will' }),
  Object.freeze({ id: 'strength', label: 'Strength', group: 'Martial', resource: 'stamina' }),
  Object.freeze({ id: 'skill', label: 'Swiftness', group: 'Martial', resource: 'stamina' }),
  Object.freeze({ id: 'spirit', label: 'Spirit Arts', group: 'AetherForge', resource: 'will' }),
]);
export const MAGIC_SCHOOL_IDS = Object.freeze(MAGIC_SCHOOLS.map(s => s.id));

// Skyrim's five spell tiers. schoolLevel is the school level a spell of the tier needs to be learned.
export const MAGIC_TIERS = Object.freeze([
  Object.freeze({ id: 'novice', label: 'Novice', index: 0, schoolLevel: 1, learnCost: 1 }),
  Object.freeze({ id: 'apprentice', label: 'Apprentice', index: 1, schoolLevel: 15, learnCost: 2 }),
  Object.freeze({ id: 'adept', label: 'Adept', index: 2, schoolLevel: 30, learnCost: 3 }),
  Object.freeze({ id: 'expert', label: 'Expert', index: 3, schoolLevel: 50, learnCost: 4 }),
  Object.freeze({ id: 'master', label: 'Master', index: 4, schoolLevel: 75, learnCost: 5 }),
]);
const TIER_BY_ID = new Map(MAGIC_TIERS.map(t => [t.id, t]));
export function magicTier(id) { return TIER_BY_ID.get(id) || null; }

// Ranks are the Upgrade button: 1 when learned, 5 at most. Cost to go from rank r to r+1 is r.
export const MAGIC_RANK_MAX = 5;
export const MAGIC_RANK_POWER = Object.freeze([0, 1, 1.12, 1.26, 1.42, 1.6]);
// The dual loop (owner's Skill Tree mockup, 2026-12-04): ranks are bought with Arcane Points, but the top two also
// need the spell's own mastery level, which only rises by using it in battle (skillMastery.ts). Proposal values.
export const MAGIC_RANK_USAGE_LEVEL = Object.freeze([0, 0, 0, 0, 5, 10]);
/** The spell's mastery level from the stored mastery XP (every Arcana skill has max_level 30). */
export function magicSpellMasteryLevel(masteryXp, id) {
  return skillMasteryLevel(Number(masteryXp?.[id]) || 0, 30);
}
export function magicRankUpgradeCost(currentRank) {
  const r = Math.floor(Number(currentRank) || 0);
  return r >= 1 && r < MAGIC_RANK_MAX ? r : null;
}

// Every spell's identity: [school, tier, starter]. Stats, text and effects live in the client
// catalog (skills/magic/magicSpellCatalog.mjs), which must list exactly these ids. Starter
// spells are known from the first day for free, as Flames and Healing are in Skyrim.
// The eleven aetherforge_* ids are the stable ids of the AetherForge intake (PR #650).
export const MAGIC_SPELL_INDEX = Object.freeze({
  magic_fire_flames: ['fire', 'novice', true],
  magic_fire_firebolt: ['fire', 'novice'],
  magic_fire_flame_cloak: ['fire', 'apprentice'],
  magic_fire_fireball: ['fire', 'adept'],
  magic_fire_fire_rune: ['fire', 'adept'],
  magic_fire_inferno: ['fire', 'expert'],
  magic_fire_falling_star: ['fire', 'master'],

  magic_frost_frostbite: ['frost', 'novice'],
  magic_frost_ice_spike: ['frost', 'apprentice'],
  magic_frost_frost_cloak: ['frost', 'apprentice'],
  magic_frost_frost_nova: ['frost', 'adept'],
  magic_frost_glacial_lance: ['frost', 'expert'],
  magic_frost_blizzard: ['frost', 'master'],

  magic_storm_sparks: ['storm', 'novice'],
  magic_storm_lightning_bolt: ['storm', 'apprentice'],
  magic_storm_chain_lightning: ['storm', 'adept'],
  magic_storm_ball_lightning: ['storm', 'adept'],
  magic_storm_storm_cloak: ['storm', 'expert'],
  magic_storm_thunderstorm: ['storm', 'master'],

  magic_resto_healing: ['restoration', 'novice', true],
  magic_resto_ward: ['restoration', 'novice'],
  magic_resto_sun_lance: ['restoration', 'apprentice'],
  magic_resto_recovery: ['restoration', 'apprentice'],
  magic_resto_dawn_aura: ['restoration', 'adept'],
  magic_resto_grand_healing: ['restoration', 'expert'],
  magic_resto_sanctuary: ['restoration', 'master'],

  magic_alt_barkskin: ['alteration', 'novice'],
  // the Alteration self-heal the owner asked for is available from the start (novice)
  magic_alt_mending_flesh: ['alteration', 'novice'],
  magic_alt_pulse_of_life: ['alteration', 'apprentice'],
  magic_alt_stoneskin: ['alteration', 'adept'],
  magic_alt_telekinesis: ['alteration', 'adept'],
  magic_alt_paralyze: ['alteration', 'expert'],
  magic_alt_adamant_hide: ['alteration', 'master'],

  magic_conj_bound_blade: ['conjuration', 'novice'],
  magic_conj_familiar: ['conjuration', 'novice'],
  magic_conj_soul_snare: ['conjuration', 'apprentice'],
  magic_conj_bound_volley: ['conjuration', 'apprentice'],
  magic_conj_ember_sentinel: ['conjuration', 'adept'],
  magic_conj_frost_golem: ['conjuration', 'expert'],
  magic_conj_storm_colossus: ['conjuration', 'master'],

  magic_ill_dazzle: ['illusion', 'novice'],
  magic_ill_dread: ['illusion', 'apprentice'],
  magic_ill_pacify: ['illusion', 'adept'],
  magic_ill_mirror_host: ['illusion', 'adept'],
  magic_ill_veil: ['illusion', 'expert'],
  magic_ill_mind_twist: ['illusion', 'master'],

  magic_blood_vampiric_drain: ['blood', 'novice'],
  magic_blood_blood_lance: ['blood', 'apprentice'],
  magic_blood_thirst: ['blood', 'adept'],
  magic_blood_night_swarm: ['blood', 'adept'],
  magic_blood_crimson_mist: ['blood', 'expert'],
  magic_blood_sanguine_feast: ['blood', 'master'],

  magic_str_war_cry: ['strength', 'novice'],
  magic_str_berserk: ['strength', 'apprentice'],
  magic_str_earthshatter: ['strength', 'adept'],
  magic_str_whirlwind: ['strength', 'adept'],
  magic_str_iron_will: ['strength', 'expert'],
  magic_str_titans_fall: ['strength', 'master'],

  magic_skill_shadow_step: ['skill', 'novice'],
  magic_skill_shadow_rush: ['skill', 'apprentice'],
  magic_skill_keen_edge: ['skill', 'apprentice'],
  magic_skill_multi_strike: ['skill', 'adept'],
  magic_skill_slow_time: ['skill', 'expert'],
  magic_skill_tempest_dance: ['skill', 'master'],

  aetherforge_speed_blitz: ['spirit', 'adept'],
  aetherforge_twin_dagger_x_slash: ['spirit', 'adept'],
  aetherforge_five_seeking_arrows: ['spirit', 'adept'],
  aetherforge_wolf_ranged_slash: ['spirit', 'adept'],
  aetherforge_magical_swords: ['spirit', 'expert'],
  aetherforge_charged_giant_arrow: ['spirit', 'expert'],
  aetherforge_shadow_wolf_summon: ['spirit', 'expert'],
  aetherforge_wolf_triple_barrage: ['spirit', 'expert'],
  aetherforge_sumie_reality_vortex: ['spirit', 'master'],
  aetherforge_spiritual_lightning_dragon: ['spirit', 'master'],
  aetherforge_aerial_dagger_energy_wolf: ['spirit', 'master'],
  magic_spirit_judgment_cut: ['spirit', 'master'],
});
export const MAGIC_SPELL_IDS = Object.freeze(Object.keys(MAGIC_SPELL_INDEX));
export function magicSpellIdentity(id) {
  const row = MAGIC_SPELL_INDEX[id];
  return row ? { id, school: row[0], tier: row[1], starter: row[2] === true } : null;
}
export function isMagicSpellId(id) { return Object.prototype.hasOwnProperty.call(MAGIC_SPELL_INDEX, id); }
export function magicSpellsOfSchool(school) {
  return MAGIC_SPELL_IDS.filter(id => MAGIC_SPELL_INDEX[id][0] === school);
}

// School level: 1 + 99·(xp / xpToMax)^(1/curve). About an hour of a school's spells reaches 20,
// ten hours about 65, twenty-five hours 100 (the per-skill mastery pace: ~1 XP per second in use).
export const MAGIC_SCHOOL_LEVEL = Object.freeze({ max: 100, xpToMax: 90_000, curve: 1.8 });
export function magicSchoolLevel(xp) {
  const total = Math.max(0, Math.min(MAGIC_SCHOOL_LEVEL.xpToMax, Number(xp) || 0));
  return Math.max(1, Math.min(MAGIC_SCHOOL_LEVEL.max,
    1 + Math.floor(99 * (total / MAGIC_SCHOOL_LEVEL.xpToMax) ** (1 / MAGIC_SCHOOL_LEVEL.curve) + 1e-9)));
}
export function magicSchoolXpForLevel(level) {
  const l = Math.max(1, Math.min(MAGIC_SCHOOL_LEVEL.max, Math.floor(Number(level) || 1)));
  if (l <= 1) return 0;
  return Math.ceil(MAGIC_SCHOOL_LEVEL.xpToMax * ((l - 1) / 99) ** MAGIC_SCHOOL_LEVEL.curve);
}
/** School XP and levels from a mastery XP map ({ skillId: xp }, as axe_skill_mastery_v1 stores it). */
export function magicSchoolLevelsFromMastery(masteryXp = {}) {
  const xp = Object.fromEntries(MAGIC_SCHOOL_IDS.map(id => [id, 0]));
  for (const [id, value] of Object.entries(masteryXp || {})) {
    const row = MAGIC_SPELL_INDEX[id];
    const n = Number(value);
    if (row && Number.isFinite(n) && n > 0) xp[row[0]] += n;
  }
  const levels = Object.fromEntries(MAGIC_SCHOOL_IDS.map(id => [id, magicSchoolLevel(xp[id])]));
  return { xp, levels };
}

// What a school's gates read (2026-12-05, owner: "I have a character that's actually level 55, and there was some
// skills I couldn't learn"): the school level from practice, or the hero level (up to 100), whichever is higher. A
// hero who has fought to level 55 can learn every tier up to Expert (school 50) and the perks up to level 50 without
// first grinding each school; practice still raises the school past the hero level, adds Arcane Points and makes the
// school's spells cheaper (school efficiency reads the practised level only).
export function magicGateLevel(practisedLevel, heroLevel = 1) {
  const hero = Number.isFinite(Number(heroLevel)) ? Math.floor(Number(heroLevel)) : 1;
  return Math.max(1, Math.min(MAGIC_SCHOOL_LEVEL.max, Math.max(Math.floor(Number(practisedLevel) || 1), hero)));
}
export function magicGateLevels(schoolLevels = {}, heroLevel = 1) {
  return Object.fromEntries(MAGIC_SCHOOL_IDS.map(id => [id, magicGateLevel(schoolLevels?.[id], heroLevel)]));
}

// Arcane Points: 3 to start, +1 per hero level after the first, +1 per 5 levels in any school.
// At the hero cap (155) with no school practice that is 157; every school at 100 adds 220 more.
export function arcanePointBudget({ heroLevel = 1, schoolLevels = {} } = {}) {
  const level = Number.isInteger(heroLevel) ? Math.max(1, Math.min(AXE_LEVEL_CAP, heroLevel)) : 1;
  let fromSchools = 0;
  for (const id of MAGIC_SCHOOL_IDS) {
    const l = Math.max(1, Math.min(MAGIC_SCHOOL_LEVEL.max, Math.floor(Number(schoolLevels?.[id]) || 1)));
    fromSchools += Math.floor(l / 5);
  }
  return 3 + (level - 1) + fromSchools;
}

// Perks: five per school, Skyrim-style. Each rank needs a school level and costs one Arcane Point.
// effects[r] holds the rank's whole effect (ranks replace, they do not stack). The runtime reads:
//   costPct      Will/stamina cost change for the school's spells (−45 = 45% cheaper)
//   powerPct     damage, heal and shield change
//   tierCostPct  extra cost change for expert and master spells
//   overchargeEvery  every Nth cast of the school is overcharged (+60% power, +25% area)
//   dotPct, radiusPct, durationPct, healPct, shieldPct, lifestealPct, cooldownPct,
//   extraChain, summonDurationPct
const PERK_STYLE = Object.freeze({
  fire: ['Pyromancer\'s Thrift', 'Augmented Flames', 'Kindling', { dotPct: 50, durationPct: 25 }, 'Heart of the Sun'],
  frost: ['Cryomancer\'s Thrift', 'Augmented Frost', 'Hoarfrost Reach', { radiusPct: 30, durationPct: 25 }, 'Heart of Winter'],
  storm: ['Stormcaller\'s Thrift', 'Augmented Shock', 'Overload', { extraChain: 2 }, 'Eye of the Storm'],
  restoration: ['Healer\'s Thrift', 'Blessed Light', 'Regeneration', { healPct: 50 }, 'Avatar of Dawn'],
  alteration: ['Alterer\'s Thrift', 'Steady Hands', 'Mage Armor', { shieldPct: 60, durationPct: 25 }, 'Unbound Form'],
  conjuration: ['Conjurer\'s Thrift', 'Spectral Might', 'Twin Souls', { summonDurationPct: 50, powerPct: 10 }, 'Lord of the Veil'],
  illusion: ['Illusionist\'s Thrift', 'Vivid Dreams', 'Master of the Mind', { durationPct: 50, radiusPct: 20 }, 'Thousand Masks'],
  blood: ['Bloodletter\'s Thrift', 'Crimson Hunger', 'Sanguine Pact', { lifestealPct: 50 }, 'Night Sovereign'],
  strength: ['Conditioning', 'Mighty Blows', 'Juggernaut', { radiusPct: 25, powerPct: 10 }, 'Unbreakable'],
  skill: ['Light Feet', 'Precision', 'Flow', { cooldownPct: -20 }, 'Wind Walker'],
  spirit: ['Ink Discipline', 'Ink Resonance', 'Sumi-e Flow', { cooldownPct: -20 }, 'Brush of Heaven'],
});
function schoolPerks(school) {
  const [efficiency, empower, signature, signatureEffect, capstone] = PERK_STYLE[school];
  const resource = MAGIC_SCHOOLS.find(s => s.id === school).resource === 'stamina' ? 'stamina' : 'Will';
  return [
    { id: `${school}_efficiency`, school, label: efficiency, levels: [1, 25, 50],
      effects: [null, { costPct: -15 }, { costPct: -30 }, { costPct: -45 }],
      text: `The school's spells cost 15% / 30% / 45% less ${resource}.` },
    { id: `${school}_empower`, school, label: empower, levels: [20, 50],
      effects: [null, { powerPct: 20 }, { powerPct: 40 }],
      text: 'The school\'s damage, healing and shields are 20% / 40% stronger.' },
    { id: `${school}_overcharge`, school, label: school === 'strength' || school === 'skill' ? 'Momentum' : 'Overcharge',
      levels: [30], effects: [null, { overchargeEvery: school === 'spirit' ? 3 : 4 }],
      text: `Every ${school === 'spirit' ? 'third' : 'fourth'} cast of the school is overcharged: +60% power and +25% area.` },
    { id: `${school}_signature`, school, label: signature, levels: [60], effects: [null, signatureEffect],
      text: signatureText(signatureEffect) },
    { id: `${school}_capstone`, school, label: capstone, levels: [85], effects: [null, { tierCostPct: -50, powerPct: 10 }],
      text: `Expert and Master spells of the school cost half as much ${resource} and hit 10% harder.` },
  ].map(p => Object.freeze({ ...p, ranks: p.levels.length, levels: Object.freeze(p.levels), effects: Object.freeze(p.effects) }));
}
function signatureText(effect) {
  const parts = [];
  if (effect.dotPct) parts.push(`burns deal ${effect.dotPct}% more damage`);
  if (effect.radiusPct) parts.push(`areas are ${effect.radiusPct}% wider`);
  if (effect.durationPct) parts.push(`effects last ${effect.durationPct}% longer`);
  if (effect.extraChain) parts.push(`chains jump to ${effect.extraChain} more targets`);
  if (effect.healPct) parts.push(`healing is ${effect.healPct}% stronger`);
  if (effect.shieldPct) parts.push(`armor and shields are ${effect.shieldPct}% stronger`);
  if (effect.summonDurationPct) parts.push(`summons last ${effect.summonDurationPct}% longer`);
  if (effect.powerPct) parts.push(`power +${effect.powerPct}%`);
  if (effect.lifestealPct) parts.push(`drains return ${effect.lifestealPct}% more life`);
  if (effect.cooldownPct) parts.push(`cooldowns are ${-effect.cooldownPct}% shorter`);
  const text = parts.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1) + '.';
}
export const MAGIC_PERKS = Object.freeze(MAGIC_SCHOOL_IDS.flatMap(schoolPerks));
const PERK_BY_ID = new Map(MAGIC_PERKS.map(p => [p.id, p]));
export function magicPerk(id) { return PERK_BY_ID.get(id) || null; }

// ─── Saves ───────────────────────────────────────────────────────────────
// { v: 1, ranks: { spellId: 1..5 }, perks: { perkId: 1..ranks } }. A starter spell counts as rank 1
// without being stored; storing it (rank ≥ 1) only records upgrades.
export function blankMagicArcana() { return { v: 1, ranks: {}, perks: {} }; }

export function magicSpellRank(save, id) {
  const stored = Number(save?.ranks?.[id]) || 0;
  const identity = magicSpellIdentity(id);
  if (!identity) return 0;
  return Math.max(identity.starter ? 1 : 0, Math.min(MAGIC_RANK_MAX, Math.floor(stored)));
}
export function magicPerkRank(save, id) {
  const perk = magicPerk(id);
  return perk ? Math.max(0, Math.min(perk.ranks, Math.floor(Number(save?.perks?.[id]) || 0))) : 0;
}

/** Arcane Points a save has spent: learning (free for starters), rank upgrades and perk ranks. */
export function arcanePointsSpent(save) {
  let spent = 0;
  for (const id of MAGIC_SPELL_IDS) {
    const rank = magicSpellRank(save, id);
    if (rank <= 0) continue;
    const identity = magicSpellIdentity(id);
    if (!identity.starter) spent += magicTier(identity.tier).learnCost;
    for (let r = 1; r < rank; r++) spent += r;
  }
  for (const perk of MAGIC_PERKS) spent += magicPerkRank(save, perk.id);
  return spent;
}

export function magicArcanaState(save, { heroLevel = 1, masteryXp = {} } = {}) {
  const { xp: schoolXp, levels: schoolLevels } = magicSchoolLevelsFromMastery(masteryXp);
  const budget = arcanePointBudget({ heroLevel, schoolLevels });
  const spent = arcanePointsSpent(save);
  // schoolLevels: practised (efficiency, points); gateLevels: what learning and perks check
  const gateLevels = magicGateLevels(schoolLevels, heroLevel);
  return { schoolXp, schoolLevels, gateLevels, budget, spent, available: budget - spent, overspent: spent > budget };
}

function fail(reason, extra = {}) { return { ok: false, reason, ...extra }; }
function copySave(save) {
  return { v: 1, ranks: { ...(save?.ranks || {}) }, perks: { ...(save?.perks || {}) } };
}

/** Can this spell be learned (rank 0 → 1) or upgraded (rank r → r+1) now? */
export function checkMagicSpellAdvance(save, id, ctx = {}) {
  const identity = magicSpellIdentity(id);
  if (!identity) return fail('UNKNOWN_SPELL');
  const state = magicArcanaState(save, ctx);
  const rank = magicSpellRank(save, id);
  if (rank >= MAGIC_RANK_MAX) return fail('MAX_RANK', { rank });
  const tier = magicTier(identity.tier);
  const cost = rank === 0 ? tier.learnCost : magicRankUpgradeCost(rank);
  if (rank === 0 && state.gateLevels[identity.school] < tier.schoolLevel) {
    return fail('SCHOOL_LEVEL', { needed: tier.schoolLevel, cost, rank });
  }
  const usage = MAGIC_RANK_USAGE_LEVEL[rank + 1] || 0;
  const usageLevel = magicSpellMasteryLevel(ctx.masteryXp, id);
  if (usage > 0 && usageLevel < usage) return fail('USAGE_LEVEL', { needed: usage, level: usageLevel, cost, rank });
  if (state.overspent) return fail('OVERSPENT', { cost, rank });
  if (state.available < cost) return fail('NOT_ENOUGH_POINTS', { cost, rank, available: state.available });
  return { ok: true, cost, rank, nextRank: rank + 1, learning: rank === 0 };
}
export function advanceMagicSpell(save, id, ctx = {}) {
  const check = checkMagicSpellAdvance(save, id, ctx);
  if (!check.ok) return check;
  const next = copySave(save);
  next.ranks[id] = check.nextRank;
  return { ...check, save: next };
}

export function checkMagicPerkPurchase(save, id, ctx = {}) {
  const perk = magicPerk(id);
  if (!perk) return fail('UNKNOWN_PERK');
  const rank = magicPerkRank(save, id);
  if (rank >= perk.ranks) return fail('MAX_RANK', { rank });
  const state = magicArcanaState(save, ctx);
  const needed = perk.levels[rank];
  if (state.gateLevels[perk.school] < needed) return fail('SCHOOL_LEVEL', { needed, rank, cost: 1 });
  if (state.overspent) return fail('OVERSPENT', { cost: 1, rank });
  if (state.available < 1) return fail('NOT_ENOUGH_POINTS', { cost: 1, rank, available: state.available });
  return { ok: true, cost: 1, rank, nextRank: rank + 1 };
}
export function buyMagicPerk(save, id, ctx = {}) {
  const check = checkMagicPerkPurchase(save, id, ctx);
  if (!check.ok) return check;
  const next = copySave(save);
  next.perks[id] = check.nextRank;
  return { ...check, save: next };
}

/** Hard errors in a stored Arcana save (the parsed fs_magic_arcana_v1), checked against the hero
 * level and the stored skill mastery the same save carries. */
export function checkMagicArcana(save, { heroLevel = 1, masteryXp = {} } = {}) {
  const errors = [];
  if (!save || typeof save !== 'object' || Array.isArray(save) || save.v !== 1 ||
      !save.ranks || typeof save.ranks !== 'object' || Array.isArray(save.ranks) ||
      !save.perks || typeof save.perks !== 'object' || Array.isArray(save.perks)) {
    return ['magic arcana must be { v: 1, ranks: { spellId: rank }, perks: { perkId: rank } }'];
  }
  const levels = magicGateLevels(magicSchoolLevelsFromMastery(masteryXp).levels, heroLevel);
  for (const [id, rank] of Object.entries(save.ranks)) {
    const identity = magicSpellIdentity(id);
    if (!identity) { errors.push(`unknown spell ${String(id).slice(0, 40)}`); continue; }
    if (!Number.isInteger(rank) || rank < 0 || rank > MAGIC_RANK_MAX) errors.push(`spell ${id} rank outside 0–${MAGIC_RANK_MAX}`);
    else if (rank > 0 && !identity.starter && levels[identity.school] < magicTier(identity.tier).schoolLevel) {
      errors.push(`spell ${id} needs ${identity.school} level ${magicTier(identity.tier).schoolLevel}`);
    } else if (rank > 0 && magicSpellMasteryLevel(masteryXp, id) < (MAGIC_RANK_USAGE_LEVEL[rank] || 0)) {
      errors.push(`spell ${id} rank ${rank} needs mastery level ${MAGIC_RANK_USAGE_LEVEL[rank]}`);
    }
    if (errors.length >= 10) return errors;
  }
  for (const [id, rank] of Object.entries(save.perks)) {
    const perk = magicPerk(id);
    if (!perk) { errors.push(`unknown perk ${String(id).slice(0, 40)}`); continue; }
    if (!Number.isInteger(rank) || rank < 0 || rank > perk.ranks) errors.push(`perk ${id} rank outside 0–${perk.ranks}`);
    else if (rank > 0 && levels[perk.school] < perk.levels[rank - 1]) errors.push(`perk ${id} rank ${rank} needs ${perk.school} level ${perk.levels[rank - 1]}`);
    if (errors.length >= 10) return errors;
  }
  if (!errors.length) {
    const state = magicArcanaState(save, { heroLevel, masteryXp });
    if (state.overspent) errors.push(`${state.spent} Arcane Points spent at hero level ${heroLevel} (at most ${state.budget})`);
  }
  return errors;
}
