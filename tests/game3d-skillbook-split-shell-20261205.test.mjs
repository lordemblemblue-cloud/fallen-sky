import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => readFileSync(new URL('../src/components/game3d/axe/services/'+name, import.meta.url),'utf8');
const view = read('AXECloneSkillTreeWorkspace.jsx');
const css = read('AXECloneSkillTree.css');
test('Skill Book uses a left title and tabs rail, not a full-width header', () => {
  const rail = view.slice(view.indexOf('<aside className="axe-ct-navigation"'),view.indexOf('</aside>',view.indexOf('<aside className="axe-ct-navigation"')));
  for (const item of ['<h1>Skill Book</h1>', 'Skill owner', 'skills_character', 'skills_companion', 'Weapon Category', 'displayCategories.map']) assert.ok(rail.includes(item),item);
  assert.doesNotMatch(view,/AXEAcquiredSkillsPanel|Learn, equip and master your combat skills\.|aria-label="Close Skill Book"/);
  assert.match(view,/event.key==='Escape'&&onClose/);
});
test('every existing content branch shares the expanded right workspace and equipment bar', () => {
  const workspace = view.slice(view.indexOf("className={'axe-ct-workspace'"),view.indexOf('<footer className="axe-ct-footer"'));
  for (const item of ['<AXESkillPathHorizontal','<AXEUniversalSkillHub','<AXECompanionSkillHub','<AXEWeaponSkillPointsPanel','<FlatSkillCatalog','<SkillDetails','aria-label="Equipped skills"','onRemoveActive?.(i)','onSavePreset?.()']) assert.ok(workspace.includes(item),item);
  assert.ok(workspace.indexOf('</main>') < workspace.indexOf('aria-label="Equipped skills"'));
  assert.match(view,/\['damage','range','defense'\]\.includes\(category\)/);
});
test('desktop layout removes the divider and allows all right content to grow, mobile stacks safely', () => {
  const split = css.slice(css.indexOf('/* Owner-approved 2026-12-05'));
  assert.match(split,/grid-template-columns:clamp\(190px,17%,276px\) minmax\(0,1fr\)/);
  assert.match(split,/\.axe-ct-header\s*\{[^}]*border:0/);
  assert.match(split,/\.axe-ct-actor\s*\{[^}]*border:0/);
  assert.match(split,/grid-template-rows:minmax\(0,1fr\) auto/);
  assert.match(split,/\.axe-ct-equipped\s*\{[^}]*grid-column:1\/-1/);
  assert.match(split,/@media\(max-width:760px\)/);
});
