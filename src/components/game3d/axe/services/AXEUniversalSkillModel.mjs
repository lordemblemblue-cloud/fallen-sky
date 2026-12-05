// Weapon-independent abilities registered by Game 3D: buffs, passives and the Arcana spells
// (skills/magic/, owner 2026-12-04). A weapon-less attack without a `magic` block is not
// Universal; it stays out as before.
export function selectUniversalSkills(skills=[]) {
  return skills.filter(skill=>skill?.weapon_type===null
    &&(skill.skill_type==='ACTIVE_BUFF'||skill.skill_type==='PASSIVE'
      ||(skill.skill_type==='ACTIVE_ATTACK'&&!!skill.magic)));
}
export function selectUniversalKind(skills=[],kind='all') {
  return selectUniversalSkills(skills).filter(skill=>
    kind==='all'
    ||(kind==='buffs'&&skill.skill_type==='ACTIVE_BUFF')
    ||(kind==='passives'&&skill.skill_type==='PASSIVE')
    ||(kind==='attacks'&&skill.skill_type==='ACTIVE_ATTACK'));
}
// The Universal page's school list: the Arcana schools first, then the registry's own buffs and
// passives that belong to no school.
export function universalSkillSchool(skill) {
  if (skill?.magic?.school) return skill.magic.school;
  return skill?.skill_type==='PASSIVE' ? 'passives' : 'buffs';
}
export function universalSkillKind(skill) {
  if (skill?.magic?.kind) return skill.magic.kind;
  return skill?.skill_type==='PASSIVE' ? 'passive' : 'support';
}
// The page's category tabs (owner's Skill Tree mockup, 2026-12-04): All, Magic, Buffs, Healing, Combat, then
// Summons and Passives behind the arrows.
export const UNIVERSAL_CATEGORIES = Object.freeze([
  { id:'all', label:'All' }, { id:'magic', label:'Magic' }, { id:'buffs', label:'Buffs' }, { id:'healing', label:'Healing' },
  { id:'combat', label:'Combat' }, { id:'summons', label:'Summons' }, { id:'passives', label:'Passives' },
]);
const COMBAT_SCHOOLS = new Set(['strength','skill','spirit']);
export function universalSkillCategory(skill) {
  if (skill?.skill_type==='PASSIVE') return 'passives';
  const magic=skill?.magic;
  if (!magic) return 'buffs';
  if (magic.kind==='summon') return 'summons';
  if (magic.heal) return 'healing';
  if (COMBAT_SCHOOLS.has(magic.school)) return 'combat';
  if (magic.kind==='support') return 'buffs';
  return 'magic';
}
const TIER_ORDER = { novice:0, apprentice:1, adept:2, expert:3, master:4 };
// School chips in page order: the eleven Arcana schools, then the registry's own buffs and passives.
export const UNIVERSAL_SCHOOL_ORDER = Object.freeze(['fire','frost','storm','restoration','alteration','conjuration',
  'illusion','blood','strength','skill','spirit','buffs','passives']);
const schoolRank = skill => { const i=UNIVERSAL_SCHOOL_ORDER.indexOf(universalSkillSchool(skill)); return i<0?99:i; };
// Filter and sort for the Universal list. Pure, so the layout test can check it without React.
export function filterUniversalSkills(skills=[], {
  school='all', kind='all', tier='all', search='', learnedOnly=false, isLearned=()=>true, sort='school', category='all',
}={}) {
  const text=String(search||'').trim().toLowerCase();
  const out=skills.filter(skill=>
    (category==='all'||universalSkillCategory(skill)===category)
    &&(school==='all'||universalSkillSchool(skill)===school)
    &&(kind==='all'||universalSkillKind(skill)===kind)
    &&(tier==='all'||skill?.magic?.tier===tier)
    &&(!learnedOnly||isLearned(skill))
    &&(!text||[skill.skill_name,skill.description,skill.skill_id,skill?.magic?.school,skill?.magic?.element]
      .filter(Boolean).join(' ').toLowerCase().includes(text)));
  const tierOf=skill=>skill?.magic ? TIER_ORDER[skill.magic.tier] ?? 9 : -1;
  if (sort==='name') out.sort((a,b)=>a.skill_name.localeCompare(b.skill_name,'en'));
  else if (sort==='school') out.sort((a,b)=>schoolRank(a)-schoolRank(b)||tierOf(a)-tierOf(b)||a.skill_name.localeCompare(b.skill_name,'en'));
  else if (sort==='tier') out.sort((a,b)=>tierOf(a)-tierOf(b)||a.skill_name.localeCompare(b.skill_name,'en'));
  return out;
}
