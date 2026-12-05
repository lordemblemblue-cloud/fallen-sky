/* global window, CustomEvent, performance */ // browser globals (eslint.config.js gives them to .js/.jsx only)
// skillExecutor.castSkill hands every Arcana skill (a registry skill with a `magic` block) to castMagicSkill.
// Order matters: every check that can refuse runs before anything is spent, the cost is the spell's live cost
// (school level and Thrift perks applied) through the world's own combat ledger, and only a paid cast reaches
// the world queue and the mastery tracker.
import { getMagicSpell } from './magicSpellCatalog.mjs';
import {
  getSpellRank, getSpellStats, isMagicLiveCastingEnabled, noteSchoolCast, setMagicRageBuff,
} from './magicArcanaStore';
import { isMagicSummonActive, queueMagicCast } from './magicWorldRuntime.mjs';
import { magicCastGesture } from './magicCastGestures.mjs';
import { preloadWorldSpellSounds } from './magicWorldAudio.mjs';
import { getPlayerHUD, setHP } from '../../playerHUDStore';
import { noteBuffCast, noteSkillStrike } from '../skillMasteryStore';

const defaultToast = (text) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('skillActivatedToast', { detail: { text } }));
};

/** @returns {{ ok: boolean, reason?: string, magic?: true, overcharged?: boolean }} */
export function castMagicSkill(skill, ctx = {}, { toast = defaultToast, markCasting = () => {} } = {}) {
  const spell = getMagicSpell(skill?.skill_id);
  if (!spell) return { ok: false, reason: 'unknown_skill' };
  const m = spell.magic;
  if (m.kind === 'passive') { toast('Passive skills activate automatically'); return { ok: false, reason: 'passive_cannot_cast' }; }
  const rank = getSpellRank(spell.skill_id);
  if (rank < 1) { toast(`Learn ${spell.skill_name} on the Universal Skills page first`); return { ok: false, reason: 'spell_not_learned' }; }
  if (!isMagicLiveCastingEnabled()) {
    toast('Arcana casting is in beta: turn on “Cast in world” on the Universal Skills page');
    return { ok: false, reason: 'magic_live_casting_off' };
  }
  if (ctx.isPvp) { toast('Arcana spells are not available in duels yet'); return { ok: false, reason: 'magic_pvp_unsupported' }; }
  if (m.requiresSummon && !isMagicSummonActive(m.requiresSummon)) {
    const summon = getMagicSpell(m.requiresSummon);
    toast(`Cast ${summon?.skill_name || 'the summon'} first`);
    return { ok: false, reason: 'summon_required' };
  }
  const stats = getSpellStats(spell.skill_id);
  if (!stats) return { ok: false, reason: 'unknown_skill' };
  const hud = getPlayerHUD();
  if ((Number(hud.hp) || 0) <= 0) return { ok: false, reason: 'player_defeated' };
  const bloodCost = stats.hpCostPct > 0 ? Math.ceil((Number(hud.maxHP) || 0) * stats.hpCostPct) : 0;
  if (bloodCost > 0 && (Number(hud.hp) || 0) - bloodCost < 1) { toast('Not enough health'); return { ok: false, reason: 'not_enough_health' }; }

  // the ledger reads the explicit live cost (CombatResourceLedger.combatActionCost)
  const costed = { ...skill, [stats.resource === 'stamina' ? 'stamina_cost' : 'will_cost']: stats.cost };
  const afford = ctx.canSpendCombatResource?.('skill', costed) || { ok: true };
  if (!afford.ok) { toast(afford.reason === 'not_enough_stamina' ? 'Not enough stamina' : 'Not enough Will'); return afford; }
  const paid = ctx.spendCombatResource?.('skill', costed) || { ok: true };
  if (!paid.ok) { toast(paid.reason === 'not_enough_stamina' ? 'Not enough stamina' : 'Not enough Will'); return paid; }
  if (bloodCost > 0) setHP(Math.max(1, (Number(getPlayerHUD().hp) || 0) - bloodCost));

  const overcharged = noteSchoolCast(spell.skill_id);
  const live = overcharged ? getSpellStats(spell.skill_id, { overcharged: true }) : stats;
  if (!queueMagicCast({ spell, stats: live, targetId: ctx.targetId || null, overcharged })) return { ok: false, reason: 'busy' };
  markCasting(m.kind === 'attack' || m.kind === 'channel' ? 450 : 220);
  // the hero's cast gesture (GameWorld3D plays it on the moment-gesture layer instead of the weapon beam and burst)
  const { gesture, seconds } = magicCastGesture(spell);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('playerSkillCastStart', {
      detail: { skillId: spell.skill_id, castType: spell.cast_type, duration: seconds, gesture, magic: true },
    }));
  }
  preloadWorldSpellSounds();
  if (m.kind === 'attack' || m.kind === 'channel') noteSkillStrike(spell.skill_id, 1); // XP when a hit lands
  else noteBuffCast(spell.skill_id, performance.now() + Math.max(1, Number(live.duration) || 1) * 1000);
  if (m.passive && m.kind === 'support') setMagicRageBuff(spell, rank, Number(live.duration) || 10); // Berserk-style
  if (overcharged) toast(`${spell.skill_name} — overcharged!`);
  return { ok: true, magic: true, overcharged };
}
