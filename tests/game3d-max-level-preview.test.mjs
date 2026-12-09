import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/game3d/playerHUDStore.jsx', import.meta.url), 'utf8');
const ui = readFileSync(new URL('../src/components/game3d/axe/services/AXECharacterWorkspace.jsx', import.meta.url), 'utf8');
const legacy = readFileSync(new URL('../src/components/game3d/progression/hub/AttributesTab.jsx', import.meta.url), 'utf8');
const ascension = readFileSync(new URL('../src/components/game3d/axe/progression/AXEAscensionStore.js', import.meta.url), 'utf8');

test('max level preview operates on the actual store transition and restores the original progression', () => {
  const start = source.indexOf('export function setPlayerMaxLevelPreview(');
  const end = source.indexOf('// Used by GameWorld3D', start);
  assert.ok(start >= 0 && end > start);
  const code = source.slice(start, end).replace('export function', 'function');
  const harness = new Function('assert', `
    let allowed = true, owner = 'a', stateOwner = 'a', marker = false, levelPreviewBefore = null;
    const AXE_LEVEL_CAP = 200, STAT_POINTS_PER_LEVEL = 3;
    let state = {level:57,xp:400,xpForNext:2228,unspentPoints:12,baseStats:{strength:5},hp:70,maxHP:100,derived:{maxHP:100}};
    const isSpiritualPreviewMode=()=>allowed, characterIdentity=()=>owner;
    const setCharacterLevelPreviewActive=x=>marker=x, computeDerivedWithVanity=()=>({maxHP:100}), getBonuses=()=>({}), emit=()=>{};
    ${code}
    allowed=false; assert.equal(setPlayerMaxLevelPreview(),false);
    allowed=true; owner='b'; assert.equal(setPlayerMaxLevelPreview(),false); owner='a';
    assert.equal(setPlayerMaxLevelPreview(),true);
    assert.equal(state.level,200); assert.equal(state.xp,0); assert.equal(state.xpForNext,Infinity);
    assert.equal(state.unspentPoints,441); assert.equal(marker,true);
    assert.equal(setPlayerMaxLevelPreview(),false);
    state={...state,unspentPoints:0,baseStats:{strength:446},hp:1};
    assert.equal(setPlayerMaxLevelPreview(false),true);
    assert.equal(state.level,57); assert.equal(state.xp,400); assert.equal(state.xpForNext,2228);
    assert.equal(state.unspentPoints,12); assert.equal(state.baseStats.strength,5); assert.equal(state.hp,70);
    assert.equal(marker,false); assert.equal(setPlayerMaxLevelPreview(false),false);
  `);
  harness(assert);
});

test('preview controls retain access, persistence, reward and character switch guards', () => {
  assert.match(ui, /isSpiritualPreviewMode\(\) \?/);
  assert.match(ui, /setPlayerMaxLevelPreview\(!restoring\)/);
  assert.match(ui, /<h3>Character Stats<\/h3>\s*\{isSpiritualPreviewMode\(\) \? \(\s*<button[^>]+data-testid="game3d-character-stats-max-level"/);
  assert.match(ui, /'Restore Level '\+hud\.levelPreviewOriginal : 'Max Level \('\+AXE_LEVEL_CAP\+'\)'/);
  assert.doesNotMatch(legacy, /setPlayerMaxLevelPreview/);
  assert.match(source, /if \(levelPreviewBefore \|\| isAnyPreviewMaxActive\(\)/);
  assert.match(source, /if \(levelPreviewBefore\) return 0;/);
  assert.match(source, /function reloadFromSave\(\) \{\s*levelPreviewBefore = null;\s*setCharacterLevelPreviewActive\(false\)/);
  assert.match(ascension, /if \(isCharacterLevelPreviewActive\(\)\) return \{ ok: false/);
});
