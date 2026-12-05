// The equipment codex (owner, 2026-12-05): the six rarities, ten versions of every piece, sets with bonuses by
// rarity (none for Common and Unique). base44/shared/axeEquipmentCodex.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AXE_CODEX_VARIANTS, axeCodexPiece, axeCodexSetDefinition, axeRarityDisplayName, listAXECodexSets,
} from '../base44/shared/axeEquipmentCodex.ts';
import {
  AXE_GEAR_ITEM_TYPES, AXE_GEAR_LADDERS, listAXEGearLooks, makeAXEGearTemplate, migrateAXEGearTierItem,
  previewAXEGearTierUp, readAXEGearTierRecord, applyAXEGearTierRecord,
} from '../base44/shared/axeGearTiers.ts';
import { buildAXEGearTierDrop } from '../src/components/game3d/axe/loot/AXEGearTierLoot.mjs';
import { evaluateAXESetBonuses, getAXESetDefinition } from '../src/components/game3d/axe/equipment/AXESetBonusSystem.js';
import { GEAR_PICTURES, gearPictureForItem } from '../src/components/game3d/axe/equipment/pictures/gearPictureCatalog.mjs';

const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('the owner\'s six rarities', () => {
  assert.deepEqual(['common', 'uncommon', 'rare', 'elite', 'legendary', 'heroic', 'chosen'].map(axeRarityDisplayName),
    ['Common', 'Unique', 'Epic', 'Epic', 'Legendary', 'Mythical', 'Chosen']);
  assert.equal(axeRarityDisplayName('mythic'), 'Mythical');
  assert.equal(axeRarityDisplayName(undefined), 'Common');
});

test('ten versions of every piece, each with its own name', () => {
  const names = new Set();
  let pieces = 0;
  const add = (rarity, typeId, band) => {
    for (let v = 0; v < AXE_CODEX_VARIANTS; v++) { const p = axeCodexPiece(rarity, typeId, band, v); assert.ok(p); names.add(`${rarity}|${band}|${p.name}`); pieces++; }
  };
  for (const look of listAXEGearLooks()) add(look.rarity, look.typeId, AXE_GEAR_LADDERS[look.rarity].bands.findIndex((b) => b.min === look.min));
  for (const type of AXE_GEAR_ITEM_TYPES) add('heroic', type.id, 0);
  for (const slot of ['helm', 'chest', 'gloves', 'legs', 'boots', 'cape']) add('chosen', slot, 0);
  for (const kind of ['wings', 'trinket', 'auxiliary', 'costume']) for (const r of ['common', 'uncommon', 'rare', 'elite', 'legendary', 'heroic']) add(r, kind, 0);
  assert.equal(pieces, 2340); // 1,920 ladder + 120 Mythical + 60 Chosen + 240 extra
  assert.equal(names.size, pieces);
});

test('sets: Epic and up only, bonuses grow with the rarity', () => {
  for (let v = 0; v < 10; v++) {
    assert.equal(axeCodexPiece('common', 'helm', 0, v).setId, null);
    assert.equal(axeCodexPiece('uncommon', 'sword', 1, v).setId, null);
    assert.ok(axeCodexPiece('rare', 'helm', 0, v).setId);
  }
  assert.equal(axeCodexPiece('chosen', 'helm', 0, 0).setId, 'AXE_Set_Chosen'); // the original Chosen set
  const sets = listAXECodexSets();
  assert.equal(sets.length, 60 + 50 + 10 + 10 + 9);
  assert.equal(new Set(sets.map((s) => s.name)).size, sets.length);
  for (const s of sets) assert.ok(getAXESetDefinition(s.id), s.id);
  const total = (def) => Object.values(def.thresholds).reduce((n, b) => n + Object.values(b).reduce((a, x) => a + x, 0), 0);
  const order = ['rare', 'elite', 'legendary', 'heroic', 'chosen'].map((r) => total(axeCodexSetDefinition(r, 0, 0)));
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], `rarity ${i} stronger`);
  assert.deepEqual(Object.keys(axeCodexSetDefinition('rare', 0, 1).thresholds).map(Number), [2, 4]);
});

test('a set bonus turns on with two pieces of the same set', () => {
  const pieces = ['helm', 'chest'].map((typeId, i) => {
    const p = axeCodexPiece('legendary', typeId, 0, 0);
    return { id: `p${i}`, equipped: true, rarity: 'legendary', setId: p.setId, slot: typeId };
  });
  const { activeSets, stats } = evaluateAXESetBonuses(pieces);
  assert.equal(activeSets.length, 1);
  assert.deepEqual(activeSets[0].activeThresholds, [2]);
  assert.ok(stats.attackPct > 0);
});

test('drops are one of the ten versions: name, set, picture', () => {
  const drop = buildAXEGearTierDrop({ rng: seq(0.99, 0.2, 0.5, 0.35, 0.1), monsterLevel: 100 });
  const item = drop.equipmentItem;
  assert.ok(Number.isInteger(item.codex.variant));
  const piece = axeCodexPiece(item.rarity, item.gearTier.typeId, item.rarity === 'rare' ? 1 : 0, item.codex.variant);
  assert.equal(item.name, piece.name);
  assert.equal(item.setId, piece.setId);
  assert.ok(item.rarityLabel === 'Epic');
  if (item.codex.variant > 0) assert.match(item.iconUrl, /\/codex\//);
  const low = buildAXEGearTierDrop({ rng: seq(0.1, 0.3, 0.5, 0.75), monsterLevel: 5 }).equipmentItem;
  assert.equal(low.setId, null);
});

test('tier-up keeps the version; the name and set follow the new band', () => {
  const t = makeAXEGearTemplate('rare', 'helm', 75);
  const piece = axeCodexPiece('rare', 'helm', 0, 4);
  const item = { ...t, gearTier: { ...t.gearTier, variant: 4 }, codex: { codexId: piece.codexId, variant: 4 }, name: piece.name, setId: piece.setId };
  const up = previewAXEGearTierUp(item);
  assert.ok(up.ok);
  assert.equal(up.record.variant, 4);
  assert.equal(up.record.name, axeCodexPiece('rare', 'helm', 1, 4).name);
  const after = applyAXEGearTierRecord(item, up.record);
  assert.equal(after.codex.variant, 4);
  assert.equal(after.setId, axeCodexPiece('rare', 'helm', 1, 4).setId);
  assert.equal(readAXEGearTierRecord(after).variant, 4);
});

test('older items are renamed to the six rarities, once', () => {
  const t = makeAXEGearTemplate('elite', 'chest', 95);
  const old = { ...t, name: 'Elite Chest Armor I' };
  const once = migrateAXEGearTierItem(old);
  assert.equal(once.name, 'Epic Chest Armor I');
  assert.equal(migrateAXEGearTierItem(once), once);
});

test('every version has a picture', () => {
  assert.equal(GEAR_PICTURES.filter((p) => p.group === 'codex').length, 2106);
  const a = gearPictureForItem({ slot: 'helm', rarity: 'rare', level: 60, codex: { variant: 3 } });
  const b = gearPictureForItem({ slot: 'helm', rarity: 'rare', level: 60 });
  assert.equal(a, '/game3d/gear-icons/codex/rare_45_84_helm_v3.webp');
  assert.equal(b, '/game3d/gear-icons/look/rare_45_84_helm.webp');
  assert.equal(gearPictureForItem({ slot: 'chest', rarity: 'chosen', codex: { variant: 7 } }), '/game3d/gear-icons/codex/chosen_chest_v7.webp');
  assert.equal(gearPictureForItem({ slot: 'wings', rarity: 'heroic', codex: { variant: 2 } }), '/game3d/gear-icons/codex/wings_heroic_v2.webp');
});
