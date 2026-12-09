import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const jsx = read('../src/components/game3d/CharacterLoginScreen.jsx');
const css = read('../src/components/game3d/CharacterCelestialSelection.css');

test('post-server selection retains owner-approved celestial theme wiring', () => {
  assert.match(jsx, /import '\.\/CharacterCelestialSelection\.css'/);
  assert.ok(jsx.includes("data-selection-theme={step==='select'?'celestial-v2':undefined}"));
  assert.ok(jsx.includes('axe-chronicle-intro axe-celestial-identity'));
  assert.ok(jsx.includes('axe-celestial-medallion'));
  assert.ok(jsx.includes('SelectedCharacterArmorPreview'));
  assert.ok(jsx.includes('ENTER WORLD'));
});

test('celestial scene and transparent information rail are scoped to selection', () => {
  const scope = '[data-entry-step="select"][data-selection-theme="celestial-v2"]';
  assert.ok(css.includes(scope + ' .axe-login-scene {'));
  assert.ok(css.includes('6441dedadbf552e1a9782302a29003db'));
  assert.ok(css.includes(scope + ' .axe-login-stats-panel.axe-login-info-rail'));
  assert.ok(css.includes('background:none;box-shadow:none;border:0;backdrop-filter:none'));
  assert.ok(css.includes('prefers-reduced-motion:reduce'));
});

test('creation and faction retain the same celestial art while using existing controls', () => {
  assert.ok(css.includes('[data-entry-step="creator"] .axe-login-scene'));
  assert.ok(css.includes('[data-entry-step="faction"] .axe-login-scene'));
  assert.ok(css.includes('[data-entry-step="creator"] .axe-login-creator-inworld .creator-save'));
  assert.ok(jsx.includes('<CharacterCreationModal embedded factionId={selectedFaction}'));
  assert.ok(jsx.includes('setStep(\'select\')'));
});
test('vital meter uses recorded maximum and never fabricates missing values', () => {
  assert.ok(jsx.includes('Number.isFinite(maximum) && maximum > 0'));
  assert.ok(jsx.includes('celestialFraction(selected.chi ?? selected.currentChi,selected.maxChi)'));
  assert.ok(css.includes('.axe-celestial-meter-row'));
});

test('left crescent uses portrait medallions and independent live character identity',()=>{
  assert.ok(jsx.includes('axe-celestial-rail-art'));
  assert.ok(jsx.includes('rosterPortraits[character.id]'));
  assert.ok(jsx.includes('readRosterPortrait(stage?.querySelector(\'canvas\'))'));
  assert.ok(jsx.includes('window.cancelAnimationFrame(frame)'));
  assert.ok(!jsx.includes('Array.from(character.name || "?")'));
  assert.ok(css.includes('left:16.4%;top:12.5%;width:18%'));
  assert.ok(css.includes('left:0;right:auto;top:8%;bottom:24%;width:15.1%'));
  assert.ok(css.includes('.axe-crossline-slot[data-offset="-2"]'));
  assert.ok(css.includes('@media(orientation:landscape) and (min-width:700px) and (min-height:480px)'));
  assert.ok(css.includes('position:fixed;z-index:12;right:2.5%;bottom:8%;width:31%'));
  assert.ok(css.includes('left:50%;right:auto;bottom:8%;width:clamp(220px,20.5vw,345px);transform:translateX(-50%)'));
  assert.ok(jsx.includes('aria-pressed={offset===0}'));
  assert.ok(jsx.includes('cycleCharacter(-1)'));
  assert.ok(jsx.includes('cycleCharacter(1)'));
});

test('owner layout guard loads last and anchors readable controls beside Enter World',()=>{
  const lock=read('../src/components/game3d/CharacterEntryOwnerLock.css');
  const row=jsx.slice(jsx.indexOf('className="axe-owner-entry-row"'),jsx.indexOf("      {worldError && step==='select'"));
  assert.ok(jsx.indexOf("import './CharacterEntryOwnerLock.css'")>jsx.indexOf("import './CharacterCelestialSelection.css'"));
  assert.ok(row.indexOf('ENTER WORLD')<row.indexOf('axe-owner-character-controls'));
  for(const label of ['Select Character','Create Character','Delete Character'])assert.ok(row.includes(label));
  assert.match(lock,/grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.match(lock,/backdrop-filter:none!important/);
  assert.match(lock,/content:none!important;display:none!important/);
  assert.match(lock,/\.creator-panel,\.creator-rail/);
  assert.match(jsx,/step==='servers'&&roomConnected/);
  assert.match(jsx,/!selected\|\|!roomConnected/);
});
