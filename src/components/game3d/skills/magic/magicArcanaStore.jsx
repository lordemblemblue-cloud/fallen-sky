// Character-scoped Arcana: learned spells, their ranks (1–5) and bought school perks.
// Budget and school levels are derived from the persisted hero level and skill mastery XP
// (base44/shared/magicArcana.mjs), so the Upgrade button can never spend points the
// character has not earned, and the Character Vault checks the same rules.
import { characterScopedStorage, subscribeCharacterChange } from '../../characterStorage';
import { getPlayerHUD, subscribePlayerHUD } from '../../playerHUDStore';
import { getAllSkillMastery, getSkillMasteryLevel, subscribeSkillMastery } from '../skillMasteryStore';
import { getLoadout, subscribeLoadout } from '../loadoutStore';
import {
  MAGIC_ARCANA_KEY, blankMagicArcana, checkMagicArcana, magicArcanaState, magicSpellRank, magicPerkRank,
  advanceMagicSpell, checkMagicSpellAdvance, buyMagicPerk, checkMagicPerkPurchase, MAGIC_PERKS,
} from '../../../../../base44/shared/magicArcana.mjs';
import { getMagicSpell, MAGIC_SPELLS } from './magicSpellCatalog.mjs';
import { computeSpellStats } from './magicSpellMath.mjs';
import { preloadWorldSpellSounds } from './magicWorldAudio.mjs';

const storage = characterScopedStorage(MAGIC_ARCANA_KEY);
const listeners = new Set();
const heroLevel = () => Math.max(1, Math.floor(Number(getPlayerHUD().level) || 1));

function read() {
  try {
    const saved = JSON.parse(storage.get() || 'null');
    // Shape and id checks only: a stale level during a character switch or server restore must
    // not wipe allocations. The budget is enforced when spending (OVERSPENT blocks new spends).
    if (saved && checkMagicArcana(saved, { heroLevel: 155, masteryXp: everythingMastered() })
      .every(e => /Arcane Points spent/.test(e))) return { v: 1, ranks: { ...saved.ranks }, perks: { ...saved.perks } };
  } catch { /* no saved Arcana yet */ }
  return blankMagicArcana();
}
// Shape check helper: pretend every school is mastered so only structural errors remain.
function everythingMastered() {
  return Object.fromEntries(MAGIC_SPELLS.map(s => [s.skill_id, 90_000]));
}

let save = read();
let revision = 0;
// Casts per school since load, for Overcharge (every Nth cast). Not persisted.
const schoolCasts = new Map();

function snapshot() {
  const state = magicArcanaState(save, { heroLevel: heroLevel(), masteryXp: getAllSkillMastery() });
  return { ...state, heroLevel: heroLevel(), save, revision };
}
let cached = null;
function notify() {
  revision += 1;
  cached = null;
  const next = getMagicArcana();
  listeners.forEach(fn => fn(next));
}

export function getMagicArcana() {
  if (!cached) cached = snapshot();
  return cached;
}
export function subscribeMagicArcana(fn) {
  listeners.add(fn);
  fn(getMagicArcana());
  return () => listeners.delete(fn);
}

const ctx = () => ({ heroLevel: heroLevel(), masteryXp: getAllSkillMastery() });
export function getSpellRank(id) { return magicSpellRank(save, id); }
export function isSpellLearned(id) { return magicSpellRank(save, id) > 0; }
export function getPerkRank(id) { return magicPerkRank(save, id); }
export function getPerkRanks() {
  return Object.fromEntries(MAGIC_PERKS.map(p => [p.id, magicPerkRank(save, p.id)]));
}
export function checkSpellAdvance(id) { return checkMagicSpellAdvance(save, id, ctx()); }
export function checkPerkPurchase(id) { return checkMagicPerkPurchase(save, id, ctx()); }

function commit(result) {
  if (!result.ok) return result;
  const raw = JSON.stringify(result.save);
  try {
    if (storage.setChecked) storage.setChecked(raw); else storage.set(raw);
  } catch {
    return { ok: false, reason: 'SAVE_FAILED' };
  }
  save = result.save;
  notify();
  return result;
}
/** Learn a spell (rank 0 → 1) or upgrade it one rank. */
export function advanceSpell(id) { return commit(advanceMagicSpell(save, id, ctx())); }
export function buyPerk(id) { return commit(buyMagicPerk(save, id, ctx())); }

// ─── Live numbers ───────────────────────────────────────────────────────
function equippedMagicPassives() {
  const panel = getLoadout().passivePanel || [];
  const out = [];
  for (const id of panel) {
    const spell = id ? getMagicSpell(id) : null;
    const rank = spell ? magicSpellRank(save, id) : 0;
    if (spell && spell.magic.kind === 'passive' && rank > 0) out.push({ spell, rank });
  }
  return out;
}
let rageBuff = null; // { spell, rank, until } — Berserk-style buffs act as temporary passives
export function setMagicRageBuff(spell, rank, seconds) {
  rageBuff = spell && seconds > 0 ? { spell, rank, until: performance.now() + seconds * 1000 } : null;
  notify();
}
function activePassives() {
  const list = equippedMagicPassives();
  if (rageBuff && rageBuff.until > performance.now()) list.push({ spell: rageBuff.spell, rank: rageBuff.rank });
  return list;
}

/** The spell's live numbers for this character (optionally at another rank, e.g. the next one). */
export function getSpellStats(id, overrides = {}) {
  const spell = getMagicSpell(id);
  if (!spell) return null;
  const arcana = getMagicArcana();
  const hud = getPlayerHUD();
  const derived = hud.derived || {};
  return computeSpellStats(spell, {
    rank: overrides.rank ?? Math.max(1, magicSpellRank(save, id)),
    masteryLevel: overrides.masteryLevel ?? getSkillMasteryLevel(id),
    schoolLevel: arcana.schoolLevels[spell.magic.school],
    perkRanks: getPerkRanks(),
    passives: activePassives(),
    overcharged: !!overrides.overcharged,
    hero: {
      maxHP: Number(hud.maxHP) || Number(derived.maxHP) || 100,
      damage: Number(derived.totalDamage ?? derived.damage) || 0,
      spellDamagePct: Number(derived.spellDamagePct) || 0,
    },
  });
}

/** Counts a cast of the spell's school; true when this cast is overcharged by the school's perk. */
export function noteSchoolCast(id) {
  const spell = getMagicSpell(id);
  if (!spell) return false;
  const school = spell.magic.school;
  const every = getSpellStats(id)?.overchargeEvery || 0;
  const count = (schoolCasts.get(school) || 0) + 1;
  schoolCasts.set(school, count);
  return every > 0 && count % every === 0;
}

// ─── Live casting flag ──────────────────────────────────────────────────
// In-world spellcasting is new combat code that has not had a live /gameview check yet, so it
// is opt-in: the toggle on the Universal Skills page, or ?magic=1 for QA. Off: equipped spells
// explain how to turn it on and spend nothing.
const LIVE_KEY = 'fs_magic_live_casting_v1';
export function isMagicLiveCastingEnabled() {
  try {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('magic') === '1') return true;
    return window.localStorage.getItem(LIVE_KEY) === '1';
  } catch { return false; }
}
export function setMagicLiveCastingEnabled(on) {
  try { window.localStorage.setItem(LIVE_KEY, on ? '1' : '0'); } catch { /* storage unavailable */ }
  if (on) preloadWorldSpellSounds(); // a click: the browser lets the spell sounds' audio start now
  notify();
}

subscribeCharacterChange(() => { save = read(); schoolCasts.clear(); rageBuff = null; notify(); });
subscribePlayerHUD((() => {
  let last = heroLevel();
  return () => { const level = heroLevel(); if (level !== last) { last = level; notify(); } };
})());
subscribeSkillMastery(() => { cached = null; listeners.forEach(fn => fn(getMagicArcana())); });
subscribeLoadout(() => { cached = null; });
