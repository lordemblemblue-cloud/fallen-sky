// The old buff skills are removed (owner, 2026-12-05: "Those old skills need to be removed. The ones that were there
// before we did any work on the actual system"): skills/retiredSkills.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { RETIRED_SKILL_IDS, isRetiredSkill } from '../src/components/game3d/skills/retiredSkills.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const quoted = (id) => new RegExp(`['"]${id}['"]`);

test('the retired list names the old buffs and only them', () => {
  assert.deepEqual([...RETIRED_SKILL_IDS].sort(), ['aegis_shield', 'axe_power_charge', 'barrier_aura', 'decisive_blow', 'focus',
    'gods_deflection', 'haste', 'heavens_destruction', 'heavens_riposte', 'power_charge', 'repulsion']);
  assert.equal(isRetiredSkill('aegis_shield'), true);
  assert.equal(isRetiredSkill({ id: 'focus', name: 'Focus' }), true);
  for (const kept of ['lightning_strike', 'frost_tornado', 'sword_heavy_strike', 'axe_anti_reflection', null, undefined, {}, 7])
    assert.equal(isRetiredSkill(kept), false, String(kept));
});

test('no old buff can be cast, dropped, learned or shown any more', () => {
  const registry = read('src/components/game3d/skills/skillRegistry.jsx');
  const divine = read('src/components/game3d/axe/skills/AXEDivineSkillSet.js');
  const catalogue = read('src/components/game3d/equipment/skillData.jsx');
  const loot = read('src/components/game3d/lootStore.jsx');
  const lootTable = loot.slice(loot.indexOf('export const LOOT_TABLE'), loot.indexOf('];', loot.indexOf('export const LOOT_TABLE')));
  for (const id of RETIRED_SKILL_IDS) {
    assert.doesNotMatch(registry, new RegExp(`skill_id: '${id}'`), `registry: ${id}`);
    assert.doesNotMatch(divine, new RegExp(`skill_id: '${id}'`), `AXE set: ${id}`);
    assert.doesNotMatch(catalogue, new RegExp(`\\n    id: '${id}',`), `catalogue: ${id}`);
    assert.doesNotMatch(lootTable, quoted(id), `loot table: ${id}`);
  }
  // the Arcana spells and the remaining AXE guards stay
  assert.match(registry, /SKILLS\.push\(\.\.\.MAGIC_SPELLS\);/);
  assert.match(divine, /skill_id: 'axe_anti_reflection'/);
  assert.match(divine, /skill_id: 'axe_control_protection'/);
});

test('their effects are gone: no buff logic, no damage terms, no 2D overlay', () => {
  const engine = read('src/components/game3d/skills/buffEngine.jsx');
  const compat = read('src/components/game3d/skills/buffCompat.jsx');
  const strike = read('src/components/game3d/axe/combat/AXEStrikeRuntime.js');
  for (const id of ['heavens_riposte', 'aegis_shield', 'decisive_blow', 'focus', 'gods_deflection', 'axe_power_charge']) {
    assert.doesNotMatch(engine, new RegExp(`case '${id}'`), `engine: ${id}`);
    assert.doesNotMatch(strike, quoted(id), `strike rules: ${id}`);
  }
  for (const gone of ['consumeFocusHit', 'consumeAXEPowerCharge', 'absorbAegis', 'getAegisShield'])
    assert.doesNotMatch(engine + compat + strike, new RegExp(gone), gone);
  assert.match(compat, /const ascension = rest > 0 \? absorbAXEAscensionShield\(rest\) : 0;/, 'the remaining shields still absorb');
  assert.ok(!existsSync(new URL('../src/components/game3d/PassiveSkillAuraEffects.jsx', import.meta.url)));
  assert.doesNotMatch(read('src/pages/GameView.jsx'), /PassiveSkillAuraEffects/);
});

test('saved skill bars, learned skills and bags drop them when they load', () => {
  const ability = read('src/components/game3d/abilityStore.jsx');
  const loot = read('src/components/game3d/lootStore.jsx');
  assert.match(ability, /if \(isRetiredSkill\(v\)\) continue;/);
  assert.match(ability, /const picks = \['lightning_strike', 'frost_tornado'\];/);
  assert.match(loot, /new Set\(JSON\.parse\(raw\)\.filter\(\(id\) => !isRetiredSkill\(id\)\)\)/);
  assert.match(loot, /bag\.skill = bag\.skill\.filter\(\(unit\) => !isRetiredSkill\(unit\)\)/);
});
