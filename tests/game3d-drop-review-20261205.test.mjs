// Equipment, enchant and drop review (owner 2026-12-05: "make sure that there's enough pieces of common rare, make sure
// that we have a good drop system. It drops at a % chance"). docs/game3d/QUEST_MONSTERS_20261205.md, section 3.
/* global URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAXESeededRng, axeKillLootSeed } from '../src/components/game3d/axe/loot/AXELootQuality.js';
import { buildAXEGearTierDrop } from '../src/components/game3d/axe/loot/AXEGearTierLoot.mjs';
import { listAXEGearLooks, getAXEGearRarityWeights } from '../base44/shared/axeGearTiers.ts';
import { AXE_REINFORCEMENT_CONFIG } from '../base44/shared/axeItemEnhancement.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
// the owner-facing drop tables, read from their files (the loot modules import the browser inventory)
const chances = (file) => {
  const block = read(file).match(/chanceByTier: Object\.freeze\(\{([^}]*)\}\)/)[1];
  return Object.fromEntries([...block.matchAll(/(\w+): ([0-9.]+)/g)].map((m) => [m[1], Number(m[2])]));
};
const GEAR = chances('src/components/game3d/axe/loot/AXEEquipmentLootSystem.js');
const ARMOR = chances('src/components/game3d/axe/loot/AXEArmorLootSystem.js');

test('a respawned enemy (same id) gets new dice every kill: drops really come at their % chance', () => {
  assert.equal(axeKillLootSeed('enemy_7', 'normal', false, 1), 'enemy_7:normal:mob', 'the first kill keeps its old dice');
  assert.notEqual(axeKillLootSeed('enemy_7', 'normal', false, 2), axeKillLootSeed('enemy_7', 'normal', false, 1));
  let drops = 0;
  const kills = 4000;
  for (let k = 1; k <= kills; k++) {
    const rng = createAXESeededRng(axeKillLootSeed('enemy_7', 'normal', false, k));
    // rollAXEEquipmentDrop's own order: the chance first, then the item from the ladder
    if (rng() < GEAR.normal && buildAXEGearTierDrop({ rng, monsterLevel: 20, sourceId: 'enemy_7' })) drops++;
  }
  const rate = drops / kills;
  assert.ok(Math.abs(rate - GEAR.normal) < 0.012, `about 3.5 % (got ${(rate * 100).toFixed(2)} %)`);
  const layer = read('src/components/game3d/GameWorldLootLayer.jsx');
  assert.match(layer, /createAXESeededRng\(axeKillLootSeed\(enemyId, tier, isBoss, killIndex\)\)/);
});

test('every rarity has all 12 kinds of gear (4 weapons, 6 armor, ring and necklace) at every level band', () => {
  const looks = listAXEGearLooks();
  for (const rarity of ['common', 'uncommon', 'rare', 'elite', 'legendary']) {
    const bands = new Map();
    for (const l of looks.filter((x) => x.rarity === rarity)) (bands.get(l.bandId) || bands.set(l.bandId, new Set()).get(l.bandId)).add(l.typeId);
    assert.ok(bands.size >= 1, rarity);
    for (const [band, types] of bands) assert.equal(types.size, 12, `${band}: 12 kinds`);
  }
});

test('drop chances rise with the enemy tier, and rarer gear comes with level', () => {
  const g = GEAR, a = ARMOR;
  assert.ok(g.normal < g.elite && g.elite < g.miniBoss && g.miniBoss < g.boss);
  assert.ok(a.normal < a.elite && a.elite < a.miniBoss && a.miniBoss < a.boss);
  assert.deepEqual(Object.keys(getAXEGearRarityWeights(5)), ['common']);
  assert.ok(getAXEGearRarityWeights(50).rare > 0, 'Rare from level 45');
  assert.ok(getAXEGearRarityWeights(100).elite > 0, 'Elite from level 85');
  assert.ok(getAXEGearRarityWeights(155).legendary > 0, 'Legendary at 155');
});

test('every rarity can enchant to 200 %, and the Blacksmith no longer says only Rare and up can ascend', () => {
  assert.equal(AXE_REINFORCEMENT_CONFIG.maxPercent, 200);
  assert.deepEqual(Object.keys(AXE_REINFORCEMENT_CONFIG.rarityCaps).sort(), ['mystical', 'mythic'], 'only the future Mythic has a lower cap');
  for (const f of ['src/components/game3d/axe/services/AXEBlacksmithImageWorkspace.jsx', 'src/components/game3d/axe/services/AXEServiceRegistry.js',
    'src/components/game3d/axe/services/AXEServiceWorkspaceModel.js']) {
    assert.ok(!/Ascension is for Rare|Ascension \+0–4 for Rare/.test(read(f)), f);
  }
});

test('a defeated story dragon drops boss loot through the loot layer', () => {
  const src = read('src/components/game3d/story/threads/threadsStoryRuntime.mjs');
  assert.match(src, /dropDragonLoot\(entry, boss\);/);
  assert.match(src, /new CustomEvent\('enemyLootDrop', \{ detail: \{\s*enemyId: `story_dragon_\$\{entry\.def\.id\}`, tier: 'boss', isBoss: true,/);
});
