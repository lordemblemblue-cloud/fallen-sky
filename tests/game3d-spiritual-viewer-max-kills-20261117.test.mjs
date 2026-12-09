import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allowsSpiritualPreviewMax, nextSpiritualTestLevel, validSpiritualTestPreset, SPIRITUAL_TEST_CAPS } from '../src/components/game3d/progression/previewMaxRules.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const workspace = read('src/components/game3d/axe/services/AXESpiritualWorkspace.jsx');
const css = read('src/components/game3d/axe/services/AXESpiritualWorkspace.css');
const viewer = read('src/components/game3d/axe/services/AXESpiritualCharacterViewer.jsx');
const preview = read('src/components/game3d/progression/previewMaxMode.jsx');
const controls = read('src/components/game3d/progression/hub/DevSpiritualMaxControls.jsx');
const halo = read('src/components/game3d/progression/haloStore.jsx');
const wings = read('src/components/game3d/progression/wingsStore.jsx');
const kills = read('src/components/game3d/killCountStore.jsx');

test('spirituality displays the real character stage at left and a single larger details pane at right', () => {
  assert.match(workspace, /<CharacterViewer halo=\{halo\} wings=\{wings\}/);
  assert.match(workspace, /<section className="axe-spiritual-details">/);
  assert.match(workspace, /<nav className="axe-spiritual-choices" aria-label="Spiritual disciplines">/);
  assert.equal((workspace.match(/className="axe-spiritual-sidebar"/g) || []).length, 0);
  assert.match(css, /SPIRITUALITY TWO-PANE CHARACTER VIEWER/);
  assert.match(css, /grid-template-columns:minmax\(255px,42%\) minmax\(0,1fr\)/);
  assert.match(css, /grid-template-rows:minmax\(175px,34%\) minmax\(0,1fr\)/);
  assert.match(css, /height:50%/);
  assert.match(css, /background:linear-gradient\(180deg,transparent,rgba\(255,227,166,.7\) 50%,transparent\)/);
});
test('3D preview loads the same equipment-aware model and renders three-dimensional spiritual ornaments', () => {
  assert.match(viewer, /useGameAvatar\(\)/);
  assert.match(viewer, /createAvatarScene\(mount.current/);
  assert.match(viewer, /createAuthoredSpiritualWearables\(\{model,scene:model.parent/);
  assert.match(viewer, /wearables\?\.update\(delta/);
  assert.match(viewer, /selectedWing \|\| wings\?\.equippedWing/);
  assert.match(viewer, /stage\.current\?\.setAppearance\(config\)/);
});
test('typo corrected and live stats/other subpages remain wired', () => {
  assert.equal((workspace.match(/Player Kill Count \(spendable\)/g) || []).length, 2);
  assert.doesNotMatch(workspace, /Banked player kills/);
  assert.match(workspace, /<HaloDetails halo=\{halo\} preview\/>/);
  assert.match(workspace, /<WingDetails wing=\{wing\} preview\/>/);
  assert.match(workspace, /<TitleSubTab \/>/);
  assert.match(workspace, /<AscensionSubTab \/>/);
  assert.match(workspace, /<DevSpiritualMaxControls \/>/);
});
test('preview-only max kills are ephemeral, non-spendable and never touch the canonical count', () => {
  assert.match(controls, /Max Kills \(Preview\)/);
  assert.match(controls, /setPreviewKills\(!active\.kills\)/);
  assert.match(preview, /export const SPIRITUAL_PREVIEW_MAX_KILLS = 999999/);
  assert.match(preview, /isSpiritualPreviewMode\(\) && maxed\.kills/);
  assert.match(preview, /maxed\.kills = false/);
  assert.match(halo, /getPreviewKillCount\(getKillCount\(\)\)/);
  assert.match(wings, /getPreviewKillCount\(getKillCount\(\)\)/);
  assert.match(halo, /isPreviewLevelActive\('halo'\) \|\| isPreviewKillsActive\(\)/);
  assert.match(wings, /isPreviewLevelActive\('wings'\) \|\| isPreviewKillsActive\(\)/);
  assert.match(workspace, /disabled=\{level >= cap \|\| kills < cost \|\| isPreviewKillsActive\(\) \|\| \(isHalo \? halo\.previewActive : wings\.previewActive\)\}/);
  assert.doesNotMatch(preview, /\bincrementKillCount\s*\(|\bresetKillCount\s*\(|\bcharacterScopedStorage\s*\(|\blocalStorage\s*\.|\bfetch\s*\(/);
  assert.match(kills, /persist\(\)/); // Real canonical count still persists as before.
});
test('test-only preview requires explicit opt-in plus test server and exact host', () => {
  assert.equal(allowsSpiritualPreviewMax({hostname:'game.example.com',enabled:'true',serverEnv:'production',previewHost:'game.example.com'}),false);
  assert.equal(allowsSpiritualPreviewMax({hostname:'game.example.com',enabled:'true',serverEnv:'test',previewHost:'preview.example.com'}),false);
  assert.equal(allowsSpiritualPreviewMax({hostname:'preview.example.com',enabled:'true',serverEnv:'test',previewHost:'preview.example.com'}),true);
  assert.equal(allowsSpiritualPreviewMax({hostname:'localhost',enabled:'true',serverEnv:'test',dev:false}),false);
  assert.equal(allowsSpiritualPreviewMax({hostname:'localhost',enabled:'true',serverEnv:'test',dev:true}),true);
});

test('all spiritual systems have capped test presets and temporary bonus paths', () => {
  const titles = read('src/components/game3d/progression/titleStore.jsx');
  assert.match(preview, /halo: Object.freeze\(\[1, 5, 20, 30, 'max'\]\)/);
  assert.match(preview, /wings: Object.freeze\(\[1, 5, 20, 30, 'max'\]\)/);
  assert.match(preview, /titles: Object.freeze\(\[1, 5, 10, 'max'\]\)/);
  assert.ok(preview.includes("essenceLevel = 'max'"));
  assert.ok(preview.includes('systems.some(isPreviewLevelActive)'));
  assert.ok(halo.includes("getSpiritualPreviewLevel('halo', state.level, MAX_HALO_LEVEL)"));
  assert.ok(wings.includes("getSpiritualPreviewLevel('wings', p.level, MAX_WING_LEVEL)"));
  assert.ok(titles.includes("getSpiritualPreviewLevel('titles', state.paths[id].level, MAX_TITLE_LEVEL)"));
  assert.ok(workspace.includes('Current Essence Statistics'));
  assert.ok(workspace.includes('AXE_ELIXIR_TYPES[id].valuePerUse'));
  assert.ok(workspace.includes('STAT_RATES.vitalityHP'));
  assert.ok(workspace.includes('SECONDARY_RATES.critPerAgility'));
});

test('quick test progression advances by a quarter of the level cap or one title stage',()=>{
  assert.deepEqual(SPIRITUAL_TEST_CAPS,{halo:200,wings:200,titles:15});
  for(const system of ['halo','wings']){
    let level=0;
    for(const expected of [50,100,150,'max']){
      level=nextSpiritualTestLevel(system,level,'step');
      assert.equal(level,expected);
    }
    assert.equal(nextSpiritualTestLevel(system,190,'step'),'max');
    assert.equal(nextSpiritualTestLevel(system,0,'max'),'max');
  }
  assert.equal(nextSpiritualTestLevel('titles',0,'step'),1);
  assert.equal(nextSpiritualTestLevel('titles',13,'step'),14);
  assert.equal(nextSpiritualTestLevel('titles',14,'step'),'max');
  assert.equal(validSpiritualTestPreset('titles',16),false);
  assert.equal(validSpiritualTestPreset('halo',50),true);
  assert.equal(validSpiritualTestPreset('wings',201),false);
  assert.equal(validSpiritualTestPreset('unknown','max'),false);
});
test('quick actions are before the scroll content and use the actual test equip paths',()=>{
  assert.ok(workspace.indexOf('<SpiritualQuickTestControls')<workspace.indexOf('<div className="axe-spiritual-detail-scroll">'));
  assert.match(workspace,/onEquip=\{isWings\?\(\)=>equipWings\(selectedWingId\)/);
  assert.match(controls,/if\(!isSpiritualPreviewMode\(\)\)return null/);
  assert.match(controls,/advanceSpiritualTestLevel\(system,level,action\)/);
  assert.match(read('src/components/game3d/progression/hub/TitleSubTab.jsx'),/onEquip=\{\(\)=>equipTitle\(path.id\)\}/);
  const hud=read('src/components/game3d/playerHUDStore.jsx');
  for(const system of ['Halo','Wings','Titles'])assert.ok(hud.includes('subscribe'+system+'(recomputeFromBonuses)'));
});

test('Base44 unpublished previews expose test tools even without custom flags, not production hosts',()=>{
  for(const hostname of ['preview--adam-x-eve-games.base44.app','preview-sandbox--6b0906968a99e39a0b03c6bc.base44.app']){
    assert.equal(allowsSpiritualPreviewMax({hostname}),true);
    assert.equal(allowsSpiritualPreviewMax({hostname,serverEnv:'production'}),false);
    assert.equal(allowsSpiritualPreviewMax({hostname,enabled:'false'}),false);
  }
  for(const hostname of ['adam-x-eve-games.base44.app','example.org','preview--app.base44.app.example.org','preview--app.example.org']){
    assert.equal(allowsSpiritualPreviewMax({hostname}),false);
  }
  assert.match(controls,/Max Halo \+ Wings/);
  assert.match(preview,/function maxHaloAndWingsPreview\(\)/);
  assert.match(workspace,/onEquipBoth=\{\(\)=>equipWings\(selectedWingId\)\}/);
});
