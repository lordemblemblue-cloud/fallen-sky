/* global URL */ // node global (eslint.config.js gives node globals to .js/.jsx only)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLONE_SKILL_TREE_CATEGORIES } from '../src/components/game3d/axe/skills/AXECloneSkillTreeModel.mjs';
import { selectUniversalSkills, selectUniversalKind, filterUniversalSkills, UNIVERSAL_SCHOOL_ORDER, UNIVERSAL_CATEGORIES, universalSkillCategory } from '../src/components/game3d/axe/services/AXEUniversalSkillModel.mjs';

const read = path => readFileSync(new URL('../src/components/game3d/axe/services/'+path, import.meta.url), 'utf8');
const hub = read('AXEUniversalSkillHub.jsx');
const clone = read('AXECloneSkillTreeWorkspace.jsx');
const css = read('AXESkillCollections.css');
const universalCss = read('AXEUniversalSkillHub.css');
const bookModel = read('AXESkillBookModel.mjs');

test('character Skillbook has one Universal category and no duplicate Passive page', () => {
  assert.deepEqual(CLONE_SKILL_TREE_CATEGORIES.map(c => c.id),
    ['damage', 'range', 'defense', 'universal']);
  assert.match(clone, /category==='universal'/);
  assert.doesNotMatch(clone, /passiveOnly=/);
  assert.doesNotMatch(clone, /category==='passive'/);
});

test('universal model uses actual weapon-independent buffs, passives and Arcana spells', () => {
  const skills = [
    {skill_id:'buff',weapon_type:null,skill_type:'ACTIVE_BUFF'},
    {skill_id:'passive',weapon_type:null,skill_type:'PASSIVE'},
    {skill_id:'attack',weapon_type:'sword',skill_type:'ACTIVE_ATTACK'},
    {skill_id:'weaponbuff',weapon_type:'sword',skill_type:'ACTIVE_BUFF'},
    {skill_id:'loose_attack',weapon_type:null,skill_type:'ACTIVE_ATTACK'},
    {skill_id:'spell',weapon_type:null,skill_type:'ACTIVE_ATTACK',magic:{school:'fire',tier:'novice',kind:'attack'}},
  ];
  assert.deepEqual(selectUniversalSkills(skills).map(x=>x.skill_id), ['buff','passive','spell']);
  assert.deepEqual(selectUniversalKind(skills,'buffs').map(x=>x.skill_id), ['buff']);
  assert.deepEqual(selectUniversalKind(skills,'passives').map(x=>x.skill_id), ['passive']);
  assert.deepEqual(selectUniversalKind(skills,'attacks').map(x=>x.skill_id), ['spell']);
  assert.match(bookModel, /skill.skill_type==='ACTIVE_BUFF'\|\|skill.skill_type==='PASSIVE'\|\|!!skill.magic/);
});

test('Universal page (owner 2026-12-04 mockup): parchment list left; star tree with a 3D preview toggle right', () => {
  assert.match(hub, /data-universal-layout="skill-tree"/);
  assert.match(hub, /<section className="arcana-left" aria-label="Universal skill library">/);
  assert.match(hub, /<section className="arcana-right" aria-label="Selected universal skill details">/);
  assert.match(hub, /<h2 className="arcana-skill-title">Skill<\/h2>/);
  assert.match(hub, /role="tablist"/);
  assert.match(hub, /UNIVERSAL_CATEGORIES\.slice\(tabStart, tabStart \+ VISIBLE_TABS\)/);
  assert.match(hub, /className="arcana-preview-toggle"/);
  assert.match(hub, /setView\(v => \(v === 'tree' \? 'preview' : 'tree'\)\)/);
  assert.match(hub, /'View Preview' : 'View Tree'/);
  assert.match(hub, /<Constellation tree=\{tree\}/);
  assert.match(hub, /<SkillVfxViewer skill=\{selected\} stats=\{stats\}\/>/);
  assert.match(hub, /Evolution Available/);
  assert.match(hub, /Unspent<br\/>Skill Points:/);
  assert.match(hub, /Upgrade<br\/>Selected Node/);
  assert.match(hub, /Info &amp; Level Stats/);
  assert.match(hub, /actionNode\.action === 'perk' \? buyPerk\(actionNode\.perkId\) : advanceSpell\(selected\.skill_id\)/);
  assert.match(universalCss, /\.arcana-split\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.match(universalCss, /\.arcana-cards\{[^}]*overflow-x:hidden;overflow-y:auto/);
  assert.doesNotMatch(hub, /Universal Mastery/);
  assert.doesNotMatch(hub, /axe-sk-hero/);
  assert.doesNotMatch(hub, /passiveOnly/);
});

test('the tabs and filters keep both registry groups and every Arcana school reachable', () => {
  assert.deepEqual(UNIVERSAL_CATEGORIES.map(c => c.label), ['All','Magic','Buffs','Healing','Combat','Summons','Passives']);
  assert.deepEqual(UNIVERSAL_SCHOOL_ORDER.slice(-2), ['buffs','passives']);
  const skills = [
    {skill_id:'b',skill_name:'Ward',weapon_type:null,skill_type:'ACTIVE_BUFF'},
    {skill_id:'p',skill_name:'Calm',weapon_type:null,skill_type:'PASSIVE'},
    {skill_id:'f2',skill_name:'Fireball',weapon_type:null,skill_type:'ACTIVE_ATTACK',magic:{school:'fire',tier:'adept',kind:'attack',element:'fire'}},
    {skill_id:'f1',skill_name:'Flames',weapon_type:null,skill_type:'ACTIVE_ATTACK',magic:{school:'fire',tier:'novice',kind:'attack',element:'fire'}},
    {skill_id:'h',skill_name:'Healing',weapon_type:null,skill_type:'ACTIVE_BUFF',magic:{school:'restoration',tier:'novice',kind:'support',element:'holy',heal:{pctMaxHp:0.2}}},
    {skill_id:'w',skill_name:'War Cry',weapon_type:null,skill_type:'ACTIVE_ATTACK',magic:{school:'strength',tier:'novice',kind:'attack'}},
    {skill_id:'s',skill_name:'Familiar',weapon_type:null,skill_type:'ACTIVE_BUFF',magic:{school:'conjuration',tier:'novice',kind:'summon'}},
  ];
  assert.deepEqual(skills.map(universalSkillCategory), ['buffs','passives','magic','magic','healing','combat','summons']);
  assert.deepEqual(filterUniversalSkills(skills,{sort:'school'}).map(s=>s.skill_id), ['f1','f2','h','s','w','b','p']);
  assert.deepEqual(filterUniversalSkills(skills,{category:'magic'}).map(s=>s.skill_id), ['f1','f2']);
  assert.deepEqual(filterUniversalSkills(skills,{category:'healing'}).map(s=>s.skill_id), ['h']);
  assert.deepEqual(filterUniversalSkills(skills,{school:'passives'}).map(s=>s.skill_id), ['p']);
  assert.deepEqual(filterUniversalSkills(skills,{tier:'adept'}).map(s=>s.skill_id), ['f2']);
  assert.deepEqual(filterUniversalSkills(skills,{search:'fire'}).map(s=>s.skill_id), ['f1','f2']);
  assert.deepEqual(filterUniversalSkills(skills,{learnedOnly:true,isLearned:s=>s.skill_id!=='f2',sort:'name'}).map(s=>s.skill_id), ['p','s','f1','h','w','b']);
});

test('equipping still goes through the canonical Skillbook callback, behind the learned check', () => {
  assert.match(hub, /onDoubleClick=\{\(\) => onEquip\(skill\)\}/);
  assert.match(hub, /onSelect=\{select\} onEquip=\{tryEquip\}/);
  assert.match(hub, /if \(skill\.magic && getSpellRank\(skill\.skill_id\) < 1\) \{ setNotice\('Learn '/);
  assert.match(hub, /if \(!skill\.magic && !isWeaponSkillUnlocked\(skill\.skill_id\)\) return;/);
  assert.match(hub, /onEquip\?\.\(skill\);/);
  assert.match(hub, /className="arcana-card-equip" disabled=\{!!equipped\} onClick=\{\(\) => onEquip\(skill\)\}/);
  assert.match(clone, /onEquip=\{equipFromModernHub\}/);
  assert.match(clone, /skill.skill_type===SKILL_TYPE.PASSIVE\?null:targetEquipSlot/);
});

test('small viewports stack the list above the star tree', () => {
  assert.match(universalCss, /@media\(max-width:980px\)\{\s*\.arcana-split\{grid-template-columns:minmax\(0,1fr\);grid-template-rows:minmax\(260px,42%\) minmax\(0,1fr\)\}/);
  assert.match(css, /@media\(max-width:680px\)/);
});
