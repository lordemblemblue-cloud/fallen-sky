// The Universal page's star tree (owner's Skill Tree mockup, 2026-12-04), built from the progression that already
// exists so every star does something real:
//   A  Base <spell>      learn it (Arcane Points; the tier's school level)
//   B  <school word>     ranks 2–3 of the spell (+power, the rank-3 effect)
//   C  <school word>     ranks 4–5 (+power, the rank-5 effect); also needs the spell's mastery level, which only
//                        rises by using it in battle (the Skyrim half of the dual loop)
//   D–H  the school's five perks (Thrift, Empower, Overcharge, Signature, Capstone), shared by every spell of the
//        school; their only requirement is the school's level, the lines are the picture's paths
// Pure: the page passes the live numbers and the store's checks, so this file is testable without React.
import { MAGIC_RANK_MAX, MAGIC_RANK_POWER, MAGIC_RANK_USAGE_LEVEL, MAGIC_PERKS } from '../../../../../base44/shared/magicArcana.mjs';

export const RANK_NODE_NAMES = Object.freeze({
  fire: ['Searing', 'Blue Fire'], frost: ['Biting Cold', 'Deep Freeze'], storm: ['Charged', 'Thunderous'],
  restoration: ['Blessed', 'Radiant'], alteration: ['Hardened', 'Unbound'], conjuration: ['Bound Will', 'Sovereign'],
  illusion: ['Vivid', 'Dreamwoven'], blood: ['Thirsting', 'Sanguine'], strength: ['Brutal', 'Titanic'],
  skill: ['Swift', 'Tempest'], spirit: ['Ink-bound', 'Heaven-brushed'],
});

// Positions in a 100 × 100 box (y grows downward), after the mockup: base low, three branches, perks rising to a
// capstone at the top.
const LAYOUT = {
  base: [57, 79], potency: [24, 52], mastery: [50, 46], efficiency: [81, 52],
  empower: [27, 21], overcharge: [52, 25], signature: [80, 21], capstone: [53, 5],
};
export const SKILL_TREE_LINKS = Object.freeze([
  ['base', 'potency'], ['base', 'mastery'], ['base', 'efficiency'], ['potency', 'mastery'], ['mastery', 'efficiency'],
  ['potency', 'empower'], ['mastery', 'overcharge'], ['efficiency', 'signature'],
  ['empower', 'capstone'], ['overcharge', 'capstone'], ['signature', 'capstone'],
]);
const LETTER = { base: 'A', potency: 'B', mastery: 'C', efficiency: 'D', empower: 'E', overcharge: 'F', signature: 'G', capstone: 'H' };
const pct = (mult) => Math.round((mult - 1) * 100);

function stateOf(level, max, met, affordable) {
  if (level >= max) return 'maxed';
  if (level > 0) return met ? 'partial' : 'partial-locked';
  if (!met) return 'locked';
  return affordable ? 'available' : 'unaffordable';
}

/**
 * @param {object} input
 *   spell, rank, masteryLevel, schoolLevel, schoolLabel, perkRanks, available (Arcane Points),
 *   advance: the store's checkSpellAdvance result for the spell, perkCheck(perkId) → checkPerkPurchase result
 * @returns {{ nodes: object[], links: Array<[string,string,string]>, magic: boolean }}
 */
export function buildSkillConstellation({
  spell, rank = 0, masteryLevel = 1, schoolLevel = 1, schoolLabel = 'School', perkRanks = {}, available = 0,
  advance = null, perkCheck = () => null,
} = {}) {
  if (!spell) return { nodes: [], links: [], magic: false };
  const name = spell.skill_name;
  if (!spell.magic) {
    // registry buffs and passives have no tree: they grow by use only
    const node = { id: 'base', letter: 'A', label: 'Base ' + name, x: 50, y: 62, kind: 'base', level: 1, max: 1,
      state: 'maxed', status: 'Grows by use', statusTone: 'good', description: spell.description || '',
      action: null, requirement: '' };
    return { nodes: [node], links: [], magic: false };
  }
  const m = spell.magic;
  const [potencyName, masteryName] = RANK_NODE_NAMES[m.school] || ['Empowered', 'Mastered'];
  const nodes = [];
  const add = (node) => { nodes.push({ ...node, letter: LETTER[node.id], x: LAYOUT[node.id][0], y: LAYOUT[node.id][1] }); };
  const reason = advance && !advance.ok ? advance.reason : null;
  const pointsText = (cost) => 'Requires ' + cost + ' Arcane Point' + (cost === 1 ? '' : 's');

  // A — learn
  const learned = rank > 0;
  {
    const blocked = !learned && reason === 'SCHOOL_LEVEL';
    const cost = !learned ? advance?.cost ?? 1 : 0;
    const affordable = learned || (advance?.ok ?? false);
    add({
      id: 'base', kind: 'learn', label: 'Base ' + name, level: learned ? 1 : 0, max: 1,
      state: learned ? 'maxed' : stateOf(0, 1, !blocked, affordable),
      sub: 'Level ' + masteryLevel,
      status: learned ? (rank >= MAGIC_RANK_MAX ? 'Fully Upgraded' : 'Learned') : blocked
        ? 'Requires ' + schoolLabel + ' ' + advance.needed : pointsText(cost),
      statusTone: learned ? 'good' : 'bad',
      description: spell.description,
      action: learned ? null : 'spell',
      requirement: learned ? '' : blocked ? 'Reach hero level ' + advance.needed + ', or raise ' + schoolLabel + ' to ' + advance.needed + ' by casting its spells.' : pointsText(cost) + '.',
      cost,
    });
  }
  // B — ranks 2–3
  {
    const level = Math.max(0, Math.min(2, rank - 1));
    const current = rank >= 1 && rank < 3;
    const met = learned;
    const cost = current ? advance?.cost ?? rank : rank < 1 ? 1 : 0;
    const affordable = current && (advance?.ok ?? false);
    const r3 = m.ranks?.[3]?.text;
    add({
      id: 'potency', kind: 'rank', label: potencyName, level, max: 2,
      state: stateOf(level, 2, met, affordable),
      status: level >= 2 ? 'Fully Upgraded' : !met ? 'Requires Base ' + name : level > 0 ? level + ' point' + (level === 1 ? '' : 's') + ' spent' : pointsText(cost),
      statusTone: level >= 2 || level > 0 ? 'good' : 'bad',
      description: '+' + pct(MAGIC_RANK_POWER[2]) + '% then +' + pct(MAGIC_RANK_POWER[3]) + '% power.' + (r3 ? ' At level 2: ' + r3 : ''),
      action: current ? 'spell' : null,
      requirement: !met ? 'Learn Base ' + name + ' first.' : level >= 2 ? '' : pointsText(cost) + '.',
      cost,
    });
  }
  // C — ranks 4–5, usage-gated
  {
    const level = Math.max(0, Math.min(2, rank - 3));
    const current = rank >= 3 && rank < MAGIC_RANK_MAX;
    const needUsage = MAGIC_RANK_USAGE_LEVEL[Math.min(MAGIC_RANK_MAX, Math.max(4, rank + 1))] || 0;
    const usageOk = masteryLevel >= needUsage;
    const met = rank >= 3 && usageOk;
    const cost = current ? advance?.cost ?? rank : 3;
    const affordable = current && (advance?.ok ?? false);
    const r5 = m.ranks?.[5]?.text;
    add({
      id: 'mastery', kind: 'rank', label: masteryName, level, max: 2,
      state: stateOf(level, 2, met, affordable),
      status: level >= 2 ? 'Fully Upgraded' : level > 0 ? level + ' point' + (level === 1 ? '' : 's') + ' spent'
        : rank < 3 ? 'Requires ' + potencyName + ' level 2' : !usageOk ? 'Use in battle: mastery ' + needUsage : pointsText(cost),
      statusTone: level > 0 ? 'good' : 'bad',
      description: '+' + pct(MAGIC_RANK_POWER[4]) + '% then +' + pct(MAGIC_RANK_POWER[5]) + '% power.' + (r5 ? ' At level 2: ' + r5 : ''),
      action: current ? 'spell' : null,
      requirement: level >= 2 ? '' : rank < 3 ? 'Raise ' + potencyName + ' to level 2 first.'
        : !usageOk ? 'Needs mastery level ' + needUsage + ' (now ' + masteryLevel + '). Use ' + name + ' in battle to level it.'
          : pointsText(cost) + '.',
      usage: { needed: needUsage, level: masteryLevel },
      cost,
    });
  }
  // D–H — the school's perks
  const perks = MAGIC_PERKS.filter(p => p.school === m.school);
  const slot = { efficiency: 'efficiency', empower: 'empower', overcharge: 'overcharge', signature: 'signature', capstone: 'capstone' };
  for (const perk of perks) {
    const id = slot[perk.id.slice(m.school.length + 1)];
    if (!id) continue;
    const level = Math.max(0, Math.min(perk.ranks, Number(perkRanks[perk.id]) || 0));
    const check = level < perk.ranks ? perkCheck(perk.id) : null;
    const needed = level < perk.ranks ? perk.levels[level] : null;
    const met = needed == null || schoolLevel >= needed;
    add({
      id, kind: 'perk', perkId: perk.id, label: perk.label, level, max: perk.ranks,
      state: stateOf(level, perk.ranks, met, !!check?.ok),
      status: level >= perk.ranks ? 'Fully Upgraded' : level > 0 ? level + ' point' + (level === 1 ? '' : 's') + ' spent'
        : !met ? 'Unlock at ' + schoolLabel + ' ' + needed : pointsText(1),
      statusTone: level > 0 ? 'good' : 'bad',
      description: perk.text + ' Shared by every ' + schoolLabel + ' skill.',
      action: level < perk.ranks ? 'perk' : null,
      requirement: level >= perk.ranks ? '' : !met ? 'Reach hero level ' + needed + ', or raise ' + schoolLabel + ' to ' + needed + ' (now ' + schoolLevel + ').' : pointsText(1) + '.',
      cost: 1,
    });
  }
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  const lit = (n) => n && n.level > 0;
  const links = SKILL_TREE_LINKS.filter(([a, b]) => byId[a] && byId[b]).map(([a, b]) => {
    const tone = lit(byId[a]) && lit(byId[b]) ? 'lit' : lit(byId[a]) || lit(byId[b]) ? 'warm' : 'dust';
    return [a, b, tone];
  });
  return { nodes, links, magic: true, available };
}
