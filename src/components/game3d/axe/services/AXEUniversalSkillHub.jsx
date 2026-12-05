// Universal Skills (owner, 2026-12-04, after the Fable × Skyrim "Skill Progression" mockup):
//   left  — the Fable half: SKILL title and points badge, category tabs (All, Magic, Buffs, Healing, Combat, then
//           Summons and Passives behind the arrows), parchment cards with level, EXP bar and "Evolution Available";
//   right — the Skyrim half: a SKILL TREE plaque with a VIEW PREVIEW toggle between the star-alignment tree of the
//           selected skill and its live 3D preview, the unspent points, Upgrade Selected Node and Info & Level Stats.
// Dual loop: a skill's level rises by using it (skill mastery); Arcane Points from hero and school levels buy the
// stars (learn, ranks, the school's perks), and the top ranks also need that natural level.
// Equipping still goes through the Skill Book's canonical onEquip callback; ranks and perks through the
// character-scoped Arcana store, which checks the budget the hero has earned.
import { useEffect, useMemo, useState } from 'react';
import {
  Crown, Droplet, Dumbbell, Eye, Feather, Flame, Gem, Ghost, Heart, LayoutGrid, Lock, Search, Shield, Snowflake,
  Sparkles, Star, Sun, Swords, Zap,
} from 'lucide-react';
import { getAllSkills, scaleStat } from '../../skills/skillRegistry';
import {
  filterUniversalSkills, selectUniversalSkills, universalSkillSchool, UNIVERSAL_CATEGORIES, UNIVERSAL_SCHOOL_ORDER,
} from './AXEUniversalSkillModel.mjs';
import { getSkillMastery, subscribeSkillMastery } from '../../skills/skillMasteryStore';
import { isWeaponSkillUnlocked } from '../../skills/weaponSkillPointsStore';
import {
  advanceSpell, buyPerk, checkPerkPurchase, checkSpellAdvance, getPerkRanks, getSpellRank, getSpellStats,
  isMagicLiveCastingEnabled, setMagicLiveCastingEnabled, subscribeMagicArcana,
} from '../../skills/magic/magicArcanaStore';
import { describeSpellStats } from '../../skills/magic/magicSpellMath.mjs';
import { buildSkillConstellation } from '../../skills/magic/magicSkillTreeModel.mjs';
import SkillVfxViewer from '../../skills/magic/SkillVfxViewer';
import { MAGIC_RANK_MAX, MAGIC_SCHOOLS, magicTier } from '../../../../../base44/shared/magicArcana.mjs';
import './AXESkillCollections.css';
import './AXEUniversalSkillHub.css';

const SCHOOL_LOOK = {
  fire: { icon: Flame, accent: '#ff8a3d' }, frost: { icon: Snowflake, accent: '#7cc8ff' },
  storm: { icon: Zap, accent: '#9f8cff' }, restoration: { icon: Sun, accent: '#ffd36b' },
  alteration: { icon: Gem, accent: '#6fd59a' }, conjuration: { icon: Ghost, accent: '#b48cff' },
  illusion: { icon: Eye, accent: '#ff86c8' }, blood: { icon: Droplet, accent: '#ff4d6d' },
  strength: { icon: Dumbbell, accent: '#ffa95c' }, skill: { icon: Feather, accent: '#5fe3c4' },
  spirit: { icon: Sparkles, accent: '#6fd8ff' },
  buffs: { icon: Shield, accent: '#e8c46a' }, passives: { icon: Star, accent: '#e8c46a' },
};
const CATEGORY_ICON = { all: LayoutGrid, magic: Sparkles, buffs: Shield, healing: Heart, combat: Swords, summons: Ghost, passives: Star };
const NODE_ICON = { efficiency: Feather, empower: Zap, overcharge: Sun, signature: Star, capstone: Crown };
const SCHOOL_LABEL = Object.fromEntries([...MAGIC_SCHOOLS.map(s => [s.id, s.label]), ['buffs', 'Buffs'], ['passives', 'Passives']]);
const VISIBLE_TABS = 5;
const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

const fmt = (number, key) => /_pct$|^reflect_chance$|^crit_resist_pct$/.test(key)
  ? (Number(number) * 100).toFixed(1) + '%' : Number(number).toFixed(1);
const label = value => String(value || '').replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
export function buildUniversalSkills(allSkills = getAllSkills()) {
  return selectUniversalSkills(allSkills);
}
const lookOf = skill => SCHOOL_LOOK[universalSkillSchool(skill)] || SCHOOL_LOOK.buffs;
const xpPerUse = skill => Math.max(1, Number(skill?.cooldown) || 0); // skillMastery.ts skillMasteryXpPerUse

function failText(check, schoolName) {
  if (!check || check.ok) return '';
  if (check.reason === 'MAX_RANK') return 'Fully upgraded.';
  if (check.reason === 'SCHOOL_LEVEL') return 'Requires ' + schoolName + ' ' + check.needed + '.';
  if (check.reason === 'USAGE_LEVEL') return 'Use in battle: needs mastery ' + check.needed + ' (now ' + check.level + ').';
  if (check.reason === 'NOT_ENOUGH_POINTS') return 'Requires ' + check.cost + ' Arcane Point' + (check.cost === 1 ? '' : 's') + '.';
  if (check.reason === 'OVERSPENT') return 'More Arcane Points are spent than this character has earned.';
  if (check.reason === 'SAVE_FAILED') return 'The change could not be saved. Try again.';
  return 'Not available yet.';
}

// ── Left: one parchment card ──────────────────────────────────────────────
function SkillCard({ skill, index, selected, equipped, arcana, evolution, onSelect, onEquip }) {
  const look = lookOf(skill);
  const Icon = look.icon;
  const magic = skill.magic;
  const mastery = getSkillMastery(skill.skill_id);
  const rank = magic ? getSpellRank(skill.skill_id) : 0;
  const tier = magic ? magicTier(magic.tier) : null;
  const locked = magic && rank === 0 && (arcana?.schoolLevels?.[magic.school] || 1) < (tier?.schoolLevel || 1);
  const progress = Math.round((mastery?.progress ?? 0) * 100);
  const maxed = (mastery?.level || 1) >= (mastery?.maxLevel || 30);
  return <div role="listitem" className={'arcana-card' + (selected ? ' is-selected' : '') + (locked ? ' is-locked' : '')}
    style={{ '--school-accent': look.accent, '--i': Math.min(index, 12) }}>
    <button type="button" className="arcana-card-hit" aria-pressed={selected}
      title="Click for its skill tree; double-click or right-click to equip"
      onClick={() => onSelect(skill)}
      onDoubleClick={() => onEquip(skill)}
      onContextMenu={event => { event.preventDefault(); onEquip(skill); }}>
      <span className="arcana-card-icon"><Icon size={26} aria-hidden="true"/></span>
      <span className="arcana-card-body">
        <span className="arcana-card-name">{skill.skill_name}</span>
        <span className="arcana-card-level">Level {mastery?.level || 1}
          {magic && rank > 0 && <em> · Rank {rank}</em>}
          {locked && <em className="arcana-card-lock"> <Lock size={11} aria-hidden="true"/> {SCHOOL_LABEL[magic.school]} {tier.schoolLevel}</em>}
          {magic && !locked && rank === 0 && <em className="arcana-card-learn"> · Not learned</em>}</span>
        <span className="arcana-card-exp">{maxed ? 'Mastered' : 'EXP: ' + progress + '% to next level'}</span>
        <span className="arcana-exp-bar" aria-hidden="true"><i style={{ width: (maxed ? 100 : progress) + '%' }}/></span>
      </span>
    </button>
    {selected && evolution && <span className="arcana-evolution" role="status">Evolution Available</span>}
    {selected && <button type="button" className="arcana-card-equip" disabled={!!equipped} onClick={() => onEquip(skill)}>
      {equipped ? 'Equipped' : 'Equip'}</button>}
    {!selected && equipped && <span className="arcana-card-equipped">Equipped</span>}
  </div>;
}

// ── Right: the star-alignment tree ────────────────────────────────────────
function useStars(count = 90) {
  return useMemo(() => {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    return Array.from({ length: count }, (_, i) => ({ x: rnd() * 100, y: rnd() * 100, r: 0.12 + rnd() * 0.32, tw: i % 5 === 0, d: rnd() * 4 }));
  }, [count]);
}

function Constellation({ tree, selectedNode, hoverNode, onSelectNode, onHoverNode, burst, schoolIcon: SchoolIcon }) {
  const stars = useStars();
  const byId = Object.fromEntries(tree.nodes.map(n => [n.id, n]));
  return <div className="arcana-constellation">
    <svg className="arcana-sky-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} className={s.tw ? 'twinkle' : ''} style={{ animationDelay: s.d + 's' }}/>)}
      {tree.links.map(([a, b, tone]) => <line key={a + b} x1={byId[a].x} y1={byId[a].y} x2={byId[b].x} y2={byId[b].y}
        className={'arcana-link arcana-link--' + tone + (hoverNode && (a === hoverNode || b === hoverNode) ? ' is-hot' : '')}
        vectorEffect="non-scaling-stroke"/>)}
    </svg>
    <svg className="arcana-rune-ring" viewBox="0 0 200 200" aria-hidden="true">
      <defs><path id="arcana-ring-path" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0"/></defs>
      <circle cx="100" cy="100" r="86" className="ring-line"/><circle cx="100" cy="100" r="70" className="ring-line"/>
      <text><textPath href="#arcana-ring-path">{(RUNES + ' ' + RUNES + ' ' + RUNES).split('').join(' ')}</textPath></text>
    </svg>
    {tree.nodes.map(node => {
      const Icon = node.state === 'locked' ? Lock : node.kind === 'perk' ? NODE_ICON[node.id] || Star : SchoolIcon;
      const side = node.id === 'capstone' ? 'right' : 'below';
      return <button key={node.id} type="button"
        className={'arcana-node arcana-node--' + node.state + (selectedNode === node.id ? ' is-selected' : '') + ' label-' + side}
        style={{ left: node.x + '%', top: node.y + '%' }}
        aria-label={node.label + ', level ' + node.level + ' of ' + node.max + '. ' + node.status}
        aria-pressed={selectedNode === node.id}
        onClick={() => onSelectNode(node.id)} onMouseEnter={() => onHoverNode(node.id)} onMouseLeave={() => onHoverNode(null)}
        onFocus={() => onHoverNode(node.id)} onBlur={() => onHoverNode(null)}>
        <span className="arcana-node-orbwrap">
          <span className="arcana-node-letter" aria-hidden="true">{node.letter}</span>
          <span className="arcana-node-orb"><Icon size={17} aria-hidden="true"/></span>
          {burst?.id === node.id && <span key={burst.key} className="arcana-burst" aria-hidden="true"/>}
        </span>
        <span className="arcana-node-label">
          <strong>{node.label}</strong>
          {tree.magic && <small>Level {node.level}/{node.max}</small>}
          <em className={'tone-' + node.statusTone}>{node.status}</em>
        </span>
      </button>;
    })}
  </div>;
}

export default function AXEUniversalSkillHub({
  activeIds = [], passiveIds = [], onEquip, onSelected,
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [tabStart, setTabStart] = useState(0);
  const [school, setSchool] = useState('all');
  const [learnedOnly, setLearnedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [hoverNode, setHoverNode] = useState(null);
  const [view, setView] = useState('tree');
  const [burst, setBurst] = useState(null);
  const [notice, setNotice] = useState('');
  const [arcana, setArcana] = useState(null);
  const [, setMasteryRevision] = useState(0);
  const catalog = useMemo(() => buildUniversalSkills(), []);
  useEffect(() => subscribeSkillMastery(() => setMasteryRevision(n => n + 1)), []);
  useEffect(() => subscribeMagicArcana(setArcana), []);
  useEffect(() => { if (!burst) return undefined; const t = setTimeout(() => setBurst(null), 950); return () => clearTimeout(t); }, [burst]);

  const isLearned = skill => (skill.magic ? getSpellRank(skill.skill_id) > 0 : isWeaponSkillUnlocked(skill.skill_id));
  const list = filterUniversalSkills(catalog, { category, school, search: query, learnedOnly, isLearned, sort: 'school' });
  // the visible list wins: switching tabs shows the first card's tree unless the chosen skill is still listed
  const selected = list.find(skill => skill.skill_id === selectedId) || list[0] || catalog.find(skill => skill.skill_id === selectedId) || null;
  const magic = selected?.magic || null;
  const mastery = selected ? getSkillMastery(selected.skill_id) : null;
  const equipped = selected && (activeIds.includes(selected.skill_id) || passiveIds.includes(selected.skill_id));
  const rank = magic ? getSpellRank(selected.skill_id) : 0;
  const stats = magic ? getSpellStats(selected.skill_id) : null;
  const advance = magic ? checkSpellAdvance(selected.skill_id) : null;
  const schoolName = magic ? SCHOOL_LABEL[magic.school] : '';
  const available = arcana ? Math.max(0, arcana.available) : 0;
  const live = arcana ? isMagicLiveCastingEnabled() : false;
  const tree = buildSkillConstellation({
    spell: selected, rank, masteryLevel: mastery?.level || 1, schoolLevel: magic ? arcana?.schoolLevels?.[magic.school] || 1 : 1,
    schoolLabel: schoolName, perkRanks: arcana ? getPerkRanks() : {}, available, advance, perkCheck: checkPerkPurchase,
  });
  const defaultNode = !magic ? 'base' : rank === 0 ? 'base' : rank < 3 ? 'potency' : rank < MAGIC_RANK_MAX ? 'mastery' : 'base';
  const activeNodeId = tree.nodes.some(n => n.id === selectedNode) ? selectedNode : defaultNode;
  const shownNode = tree.nodes.find(n => n.id === (hoverNode || activeNodeId)) || tree.nodes[0] || null;
  const actionNode = tree.nodes.find(n => n.id === activeNodeId) || null;
  const nodeCheck = !actionNode?.action ? null : actionNode.action === 'perk' ? checkPerkPurchase(actionNode.perkId) : advance;
  const canUpgrade = !!nodeCheck?.ok;
  const evolution = magic && (advance?.ok || tree.nodes.some(n => n.action === 'perk' && checkPerkPurchase(n.perkId)?.ok));
  const visibleTabs = UNIVERSAL_CATEGORIES.slice(tabStart, tabStart + VISIBLE_TABS);
  const schoolOptions = useMemo(() => UNIVERSAL_SCHOOL_ORDER.filter(id => catalog.some(s => universalSkillSchool(s) === id)), [catalog]);

  const select = skill => { setSelectedId(skill.skill_id); setSelectedNode(null); setNotice(''); onSelected?.(skill); };
  // Arcana skills must be learned first; registry buffs and passives keep the weapon-point gate.
  const tryEquip = skill => {
    if (skill.magic && getSpellRank(skill.skill_id) < 1) { setNotice('Learn ' + skill.skill_name + ' (its base star) before equipping it.'); return; }
    if (!skill.magic && !isWeaponSkillUnlocked(skill.skill_id)) return;
    onEquip?.(skill);
  };
  const upgrade = () => {
    if (!actionNode?.action) return;
    const result = actionNode.action === 'perk' ? buyPerk(actionNode.perkId) : advanceSpell(selected.skill_id);
    if (result.ok) {
      setBurst({ id: actionNode.id, key: Date.now() });
      setNotice(actionNode.label + ' is now level ' + Math.min(actionNode.max, actionNode.level + 1) + '.');
    } else setNotice(failText(result, schoolName));
  };

  // Info & Level Stats for the shown star
  const casts = mastery && mastery.nextLevelXp != null ? Math.ceil((mastery.nextLevelXp - mastery.xp) / xpPerUse(selected)) : 0;
  const statRows = (() => {
    if (!magic || !shownNode || !(shownNode.kind === 'rank' || shownNode.kind === 'learn')) return [];
    const nextRank = shownNode.kind === 'learn' ? 1 : shownNode.id === 'potency' ? Math.min(3, Math.max(2, rank + 1)) : Math.min(5, Math.max(4, rank + 1));
    const now = getSpellStats(selected.skill_id, { rank: Math.max(1, Math.min(rank, nextRank - 1)) });
    const next = shownNode.level < shownNode.max && shownNode.kind !== 'learn' ? getSpellStats(selected.skill_id, { rank: nextRank }) : null;
    return describeSpellStats(now, next).filter(([, a, b]) => !next || (b && b !== a)).slice(0, 3);
  })();
  const footnote = notice || (canUpgrade
    ? 'Costs ' + actionNode.cost + ' Arcane Point' + (actionNode.cost === 1 ? '' : 's') + '.'
    : actionNode?.requirement || failText(nodeCheck, schoolName) || 'Use in battle to unlock further tree paths');

  return <section className="axe-sk-universal-hub arcana-hub" data-skill-hub="universal" data-universal-layout="skill-tree"
    aria-label="Universal skills — spells, abilities, buffs and passives">
    <div className="arcana-frame">
      <span className="arcana-corner arcana-corner--tl" aria-hidden="true"/><span className="arcana-corner arcana-corner--tr" aria-hidden="true"/>
      <span className="arcana-corner arcana-corner--bl" aria-hidden="true"/><span className="arcana-corner arcana-corner--br" aria-hidden="true"/>
      <span className="arcana-runes arcana-runes--left" aria-hidden="true">{RUNES}</span>
      <span className="arcana-runes arcana-runes--right" aria-hidden="true">{RUNES}</span>
      <div className="arcana-split">
        {/* ── the Fable half ── */}
        <section className="arcana-left" aria-label="Universal skill library">
          <header className="arcana-left-head">
            <h2 className="arcana-skill-title">Skill</h2>
            <div className="arcana-points-badge" title="Arcane Points: earned from your hero level and school levels">
              <Gem size={14} aria-hidden="true"/><strong>{available}</strong><span>Unspent Point{available === 1 ? '' : 's'}</span>
            </div>
          </header>
          <nav className="arcana-tabs" aria-label="Category">
            <button type="button" className="arcana-tab-arrow" aria-label="Previous categories" disabled={tabStart === 0}
              onClick={() => setTabStart(n => Math.max(0, n - 1))}>‹</button>
            <div className="arcana-tabs-track" role="tablist">
              {visibleTabs.map(cat => {
                const Icon = CATEGORY_ICON[cat.id];
                return <button key={cat.id} type="button" role="tab" aria-selected={category === cat.id}
                  className={'arcana-tab' + (category === cat.id ? ' is-active' : '')} onClick={() => setCategory(cat.id)}>
                  <span className="arcana-tab-icon"><Icon size={26} aria-hidden="true"/></span><span>{cat.label}</span></button>;
              })}
            </div>
            <button type="button" className="arcana-tab-arrow" aria-label="More categories"
              disabled={tabStart + VISIBLE_TABS >= UNIVERSAL_CATEGORIES.length}
              onClick={() => setTabStart(n => Math.min(UNIVERSAL_CATEGORIES.length - VISIBLE_TABS, n + 1))}>›</button>
          </nav>
          <div className="arcana-tools">
            <label className="arcana-search"><Search size={14} aria-hidden="true"/>
              <input aria-label="Search universal skills" placeholder="Search skills" type="search"
                value={query} onChange={event => setQuery(event.target.value)}/></label>
            <select aria-label="School" value={school} onChange={event => setSchool(event.target.value)}>
              <option value="all">All schools</option>
              {schoolOptions.map(id => <option key={id} value={id}>{SCHOOL_LABEL[id]}</option>)}
            </select>
            <label className="arcana-check"><input type="checkbox" checked={learnedOnly}
              onChange={event => setLearnedOnly(event.target.checked)}/>Learned</label>
            <label className="arcana-check arcana-live" title="Equipped spells cast in the world with their slot keys. New combat code: off by default.">
              <input type="checkbox" checked={live} onChange={event => setMagicLiveCastingEnabled(event.target.checked)}/>Cast in world <em>beta</em></label>
          </div>
          <div className="arcana-cards" role="list" aria-label={list.length + ' universal skills'} key={category + '|' + school + '|' + learnedOnly}>
            {list.map((skill, index) => <SkillCard key={skill.skill_id} skill={skill} index={index} arcana={arcana}
              selected={skill.skill_id === selected?.skill_id}
              equipped={activeIds.includes(skill.skill_id) || passiveIds.includes(skill.skill_id)}
              evolution={skill.skill_id === selected?.skill_id && evolution}
              onSelect={select} onEquip={tryEquip}/>)}
            {!list.length && <p className="arcana-empty">No skills match. <button type="button" onClick={() => { setCategory('all'); setSchool('all'); setQuery(''); setLearnedOnly(false); }}>Show all</button></p>}
          </div>
        </section>

        {/* ── the Skyrim half ── */}
        <section className="arcana-right" aria-label="Selected universal skill details">
          <header className="arcana-right-head">
            <div className="arcana-plaque"><h3>{view === 'tree' ? 'Skill Tree' : 'Skill Preview'}</h3></div>
            <button type="button" className="arcana-preview-toggle" aria-pressed={view === 'preview'}
              onClick={() => setView(v => (v === 'tree' ? 'preview' : 'tree'))}>
              {view === 'tree' ? 'View Preview' : 'View Tree'}<span className="arcana-toggle-dot" aria-hidden="true"/></button>
          </header>
          <p className="arcana-tree-subtitle">{selected ? selected.skill_name + ' - Level ' + (mastery?.level || 1) + (view === 'tree' ? ' Progression Tree' : ' Preview') : 'Choose a skill'}</p>
          <div className={'arcana-stage arcana-stage--' + view} style={{ '--school-accent': selected ? lookOf(selected).accent : '#e8c46a' }}>
            {view === 'tree'
              ? (selected ? <div className="arcana-tree-wrap" key={selected.skill_id}>
                <Constellation tree={tree} selectedNode={activeNodeId} hoverNode={hoverNode} burst={burst} schoolIcon={lookOf(selected).icon}
                  onSelectNode={id => { setSelectedNode(id); setNotice(''); }} onHoverNode={setHoverNode}/>
                {!tree.magic && <p className="arcana-tree-note">This ability has no star tree: it grows only by using it.</p>}
              </div> : <p className="arcana-tree-note">Choose a skill on the left.</p>)
              : <div className="arcana-portal"><span className="arcana-portal-ring" aria-hidden="true"/><SkillVfxViewer skill={selected} stats={stats}/></div>}
          </div>
          <footer className="arcana-footer">
            <div className="arcana-unspent"><span>Unspent<br/>Skill Points:</span><b className="arcana-unspent-orb">{available}</b></div>
            <div className="arcana-upgrade">
              <button type="button" className="arcana-upgrade-btn" disabled={!canUpgrade} onClick={upgrade}>Upgrade<br/>Selected Node</button>
              <strong>{actionNode && actionNode.level >= actionNode.max ? 'Fully upgraded' : 'Unlock next level'}</strong>
              <small className={canUpgrade ? 'tone-good' : 'tone-bad'}>{footnote}</small>
            </div>
            <div className="arcana-infocard" aria-live="polite">
              <h4>Info &amp; Level Stats</h4>
              {selected && shownNode ? <>
                <p><b>Selected: {shownNode.label} (Lvl {tree.magic ? shownNode.level : mastery?.level || 1})</b> – {shownNode.description}</p>
                {statRows.length > 0 && <dl>{statRows.map(([name, now, next]) => <div key={name}><dt>{name}</dt>
                  <dd>{now}{next && next !== now ? <em> → {next}</em> : null}</dd></div>)}</dl>}
                {!magic && <dl>{Object.keys(selected.scaling || {}).slice(0, 2).map(stat => {
                  const level = mastery?.level || 1;
                  return <div key={stat}><dt>{label(stat)}</dt><dd>{fmt(scaleStat(selected, stat, level), stat)}
                    <em> → {fmt(scaleStat(selected, stat, Math.min(selected.max_level || level, level + 1)), stat)}</em></dd></div>;
                })}</dl>}
                <p className="arcana-info-progress">{mastery?.nextLevelXp == null ? 'Mastered by use.'
                  : 'Progression requires ' + Math.floor(mastery.xp - mastery.levelStartXp) + '/' + (mastery.nextLevelXp - mastery.levelStartXp)
                    + ' XP (about ' + casts + ' more use' + (casts === 1 ? '' : 's') + '; Lvl up by usage)'
                    + (tree.magic && shownNode.level < shownNode.max && shownNode.cost ? ' and ' + shownNode.cost + ' Skill Point' + (shownNode.cost === 1 ? '' : 's') + '.' : '.')}</p>
              </> : <p>Choose a skill on the left to see its stars.</p>}
            </div>
          </footer>
        </section>
      </div>
    </div>
  </section>;
}
