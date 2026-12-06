import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { horizontalSkillWheelOffset } from '../src/components/game3d/axe/services/AXESkillWheel.mjs';
import { WEAPON_SKILL_TIERS } from '../base44/shared/weaponSkillPoints.mjs';

const read = name => readFileSync('src/components/game3d/axe/services/'+name,'utf8');

test('the tree scrolls up and down with the mouse wheel, with no visible scrollbar (owner 2026-12-06)',()=>{
  const tree=read('AXESkillPathHorizontal.jsx');
  const css=read('AXESkillPathHorizontal.css');
  assert.match(tree,/const sharedScrollRef=useRef\(null\)/);
  assert.match(tree,/ref=\{sharedScrollRef\} className="axe-hp-tree-branches axe-hp-tree-vertical"/);
  assert.doesNotMatch(tree,/addEventListener\('wheel'/,'the wheel is not turned sideways');
  assert.doesNotMatch(tree,/scrollLeft/);
  assert.match(css,/\.axe-hp-tree-branches\.axe-hp-tree-vertical \{[\s\S]*?overflow-x:hidden;overflow-y:auto;[\s\S]*?scrollbar-width:none/);
  assert.match(css,/\.axe-hp-tree-vertical::-webkit-scrollbar \{display:none/);
  // cards keep their size and wrap to the next line instead of being squeezed or cut off
  assert.match(css,/grid-template-columns:repeat\(auto-fill,minmax\(154px,1fr\)\)/);
  void horizontalSkillWheelOffset;
});

test('every path shows all its active skills; the passive section shows five free staged passives',()=>{
  const tree=read('AXESkillPathHorizontal.jsx');
  assert.match(tree,/'Skills · '\+entry\.label/);
  assert.match(tree,/'Passives · '\+WEAPON_LABELS\[category\]\+' \(automatic\)'/);
  assert.match(tree,/const cards=entry\.active\.map/);
  assert.doesNotMatch(tree,/\{passive:path\.passives\[0\]/);
  assert.match(tree,/WEAPON_SKILL_TIERS\.map\(\(cost,i\)=>/);
  assert.match(tree,/title=\{'Charge Focus '\+ROMAN\[i\]\}/);
  assert.equal(WEAPON_SKILL_TIERS.length,5);
  assert.match(tree,/investWeaponSkillPoint\(category,stageIndex,1\)/);
});

test('right-click and double-click equip only real skill icons into a selected or next free skill slot',()=>{
  const tree=read('AXESkillPathHorizontal.jsx');
  const book=read('AXECloneSkillTreeWorkspace.jsx');
  const controller=read('AXESkillBookWorkspace.jsx');
  assert.match(tree,/onDoubleClick=\{onDoubleClick\} onContextMenu=\{onContextMenu\}/);
  assert.match(tree,/onDoubleClick=\{\(\)=>onEquipSkill\?\.\(path\.active\[0\]\)\}/);
  assert.match(tree,/onContextMenu=\{event=>\{event\.preventDefault\(\);onEquipSkill\?\.\(path\.active\[0\]\);\}\}/);
  assert.match(tree,/onDoubleClick=\{skill\?\(\)=>onEquipSkill\?\.\(skill\.skill_id\):undefined\}/);
  assert.match(tree,/onContextMenu=\{skill\?event=>\{event\.preventDefault\(\);onEquipSkill\?\.\(skill\.skill_id\);\}:undefined\}/);
  assert.match(book,/onEquipSkill=\{equipFromTree\}/);
  assert.match(book,/equipSkill\(skill,targetEquipSlot\)/);
  assert.match(book,/if\(index===null\) onQuickEquip\?\.\(skill\)/);
  assert.match(book,/else onEquipActive\?\.\(index,skill\)/);
  assert.match(book,/targetEquipSlot===i\?'axe-ct-equipped-target'/);
  assert.match(book,/onEquipSkill=\{equipFromCatalog\}/);
  assert.match(book,/onDoubleClick=\{\(\)=>onEquipSkill\?\.\(skill\.skill_id\)\}/);
  assert.match(book,/onContextMenu=\{event=>\{event\.preventDefault\(\);onEquipSkill\?\.\(skill\.skill_id\);\}\}/);
  assert.match(book,/skill\.skill_type===SKILL_TYPE\.PASSIVE\?null:targetEquipSlot/);
  assert.match(book,/onClick=\{\(\)=>clickEquipSlot\(i\)\}/);
  assert.match(book,/if\(id\)onRemoveActive\?\.\(i\)/);
  assert.doesNotMatch(book,/onDoubleClick=\{\(\)=>\{if\(id\)onRemoveActive/,
    'double-clicking a target slot must not undo the new equip');
  assert.match(controller,/onQuickEquip=\{quickEquip\} onEquipActive=\{placeActive\}/);
  assert.match(controller,/const slot = activeIds\.indexOf\(null\)/);
  assert.doesNotMatch(tree,/equipActive\(|equipPassive\(|awardSkillXp\(/);
});
