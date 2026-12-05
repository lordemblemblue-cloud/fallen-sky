/* global URL */ // node global (eslint.config.js gives node globals to .js/.jsx only)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectUniversalSkills,selectUniversalKind} from '../src/components/game3d/axe/services/AXEUniversalSkillModel.mjs';
const src=name=>readFileSync(new URL('../src/components/game3d/axe/services/'+name,import.meta.url),'utf8');
const universal=src('AXEUniversalSkillHub.jsx');
const css=src('AXESkillCollections.css');
const universalCss=src('AXEUniversalSkillHub.css');
const viewerCss=readFileSync(new URL('../src/components/game3d/skills/magic/SkillVfxViewer.css',import.meta.url),'utf8');
const companionCss=src('AXECompanionSkillTree.css');
const tree=src('AXECloneSkillTreeWorkspace.jsx');

test('Universal (owner 2026-12-04 mockup): one filterable list and a persistent star tree / preview pane',()=>{
  assert.match(universal,/data-universal-layout="skill-tree"/);
  assert.match(universal,/className="axe-sk-universal-hub arcana-hub"/);
  assert.match(universal,/className="arcana-split"/);
  assert.match(universal,/className="arcana-left"/);
  assert.match(universal,/<section className="arcana-right" aria-label="Selected universal skill details">/);
  assert.match(universal,/Choose a skill/);
  assert.doesNotMatch(universal,/detailOpen|setDetailOpen/);
  assert.match(universalCss,/\.arcana-right\{[\s\S]*?display:flex;flex-direction:column/);
  assert.match(universalCss,/\.arcana-infocard\{[^}]*overflow-y:auto/);
  assert.doesNotMatch(universalCss,/position:fixed/);
  // the old split-detail rules stay scoped to their own attribute and cannot leak into the new page
  assert.match(css,/\.axe-sk-universal-hub\[data-universal-layout="split-detail"\]/);
});

test('Universal retains actual registered search, selection, mastery and equipping',()=>{
  assert.match(universal,/selectUniversalSkills\(allSkills\)/);
  assert.match(universal,/getSkillMastery\(selected\.skill_id\)/);
  assert.match(universal,/subscribeSkillMastery\(/);
  assert.match(universal,/onSelected\?\.\(skill\)/);
  assert.match(universal,/onDoubleClick=\{\(\) => onEquip\(skill\)\}/);
  assert.match(universal,/onContextMenu=\{event => \{ event\.preventDefault\(\); onEquip\(skill\); \}\}/);
  assert.match(universal,/onClick=\{\(\) => onEquip\(skill\)\}/);
  assert.match(universal,/isWeaponSkillUnlocked\(skill\.skill_id\)/);
  assert.match(universal,/activeIds\.includes\(selected\.skill_id\) \|\| passiveIds\.includes\(selected\.skill_id\)/);
  assert.match(universal,/value=\{query\} onChange=\{event => setQuery\(event\.target\.value\)\}/);
  assert.match(tree,/onEquip=\{equipFromModernHub\}/);
  assert.match(tree,/AXEUniversalSkillHub/);
  const catalog=[
    {skill_id:'buff',weapon_type:null,skill_type:'ACTIVE_BUFF'},
    {skill_id:'passive',weapon_type:null,skill_type:'PASSIVE'},
    {skill_id:'sword',weapon_type:'sword',skill_type:'ACTIVE_ATTACK'},
  ];
  assert.deepEqual(selectUniversalSkills(catalog).map(x=>x.skill_id),['buff','passive']);
  assert.deepEqual(selectUniversalKind(catalog,'buffs').map(x=>x.skill_id),['buff']);
  assert.deepEqual(selectUniversalKind(catalog,'passives').map(x=>x.skill_id),['passive']);
});

test('Universal keeps the gold-glass treatment and its tokens',()=>{
  assert.match(css,/background:linear-gradient\(135deg,rgba\(18,37,54,\.17\),rgba\(30,46,61,\.12\)\)/);
  assert.match(universalCss,/--universal-gold:rgba\(242,210,147,\.76\)/);
  assert.match(universalCss,/--universal-ivory:#f5e9d7/);
  assert.match(universalCss,/border-right:1px solid rgba\(229,186,126,\.35\)/);
  assert.match(universalCss,/font-family:Georgia,serif/);
  assert.match(universalCss,/@media\(max-width:980px\)/);
  assert.match(universalCss,/prefers-reduced-motion:reduce/);
  assert.match(viewerCss,/prefers-reduced-motion:reduce/);
  assert.doesNotMatch(universalCss,/right:9px;bottom:8px/);
  assert.doesNotMatch(universalCss,/background:linear-gradient\(145deg,#183248f5,#0b1e31f5\)/);
});

test('Companion gains only a faint tinted surface behind its skill tree, preserving its current UI',()=>{
  assert.match(companionCss,/Companion skill tree soft tint/);
  assert.match(companionCss,/\.axe-comp-skillbook\[data-companion-skill-layout="compact-gold"\] \.axe-comp-tree-map\{\s*background:linear-gradient\(135deg,rgba\(18,36,52,\.29\),rgba\(27,43,57,\.19\)\)/);
  assert.match(companionCss,/\.axe-comp-skillbook\[data-companion-skill-layout="compact-gold"\] \.axe-sk-companion-tree\{\s*border-radius:9px/);
  assert.match(companionCss,/rgba\(11,27,41,\.22\),rgba\(24,42,57,\.13\)/);
  assert.match(companionCss,/\.axe-comp-tree-info-title h2/);
  assert.match(tree,/AXECompanionSkillHub/);
});

test('No new game logic: server authority, Companion Z/X/V/B, and Character categories are unchanged',()=>{
  assert.match(tree,/onEquip=\{equipFromModernHub\}/);
  assert.match(tree,/aria-label="Weapon Category"/);
  assert.match(tree,/AXESkillPathHorizontal category=\{category\}/);
  assert.match(tree,/COMPANION_SLOT_KEYS\[i\]/);
  assert.match(tree,/onSavePreset\?\.\(\)/);
  assert.doesNotMatch(universal,/grantSkillPoints|awardSkillXp|settleReceipt|writeLedger/);
  assert.doesNotMatch(companionCss,/position:fixed/);
});
