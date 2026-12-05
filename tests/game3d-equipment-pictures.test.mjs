// Equipment pictures (2026-12-05): every piece of gear shows a picture of itself.
// docs/game3d/EQUIPMENT_SYSTEM_20261205.md
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  GEAR_PICTURES, GEAR_LOOK_PICTURES, gearPicture, gearPictureForItem, gearPictureKind, withGearPicture,
} from '../src/components/game3d/axe/equipment/pictures/gearPictureCatalog.mjs';
import { GEAR_PICTURE_KINDS, GEAR_PICTURE_PALETTES } from '../src/components/game3d/axe/equipment/pictures/gearPictureModels.mjs';
import { listAXEGearLooks } from '../base44/shared/axeGearTiers.ts';
import { AXE_GEAR_LOOK_ASSETS, getAXEGearLookArt } from '../src/components/game3d/axe/loot/AXEGearTierLoot.mjs';

const RARITIES = ['common', 'uncommon', 'rare', 'elite', 'legendary', 'heroic'];
const SLOTS = ['helm', 'chest', 'gloves', 'legs', 'boots', 'cape', 'ring', 'necklace', 'wings', 'trinket', 'auxiliary', 'costume'];

test('every picture in the catalog is a rendered file in public/', () => {
  assert.equal(GEAR_PICTURES.length, 2377); // 271 pictures and 2,106 more versions (equipment codex)
  const ids = new Set();
  for (const p of GEAR_PICTURES) {
    assert.ok(!ids.has(p.id), `duplicate ${p.id}`);
    ids.add(p.id);
    assert.match(p.url, /^\/game3d\/gear-icons\/[a-z]+\/[a-z0-9_]+\.webp$/);
    assert.ok(fs.existsSync(`public${p.url}`), `missing ${p.url}`);
    assert.ok(GEAR_PICTURE_KINDS.includes(p.kind), `${p.id} kind ${p.kind}`);
    assert.ok(GEAR_PICTURE_PALETTES[p.rarity], `${p.id} rarity ${p.rarity}`);
  }
  assert.equal(gearPicture('look/rare_45_84_sword')?.url, '/game3d/gear-icons/look/rare_45_84_sword.webp');
});

test('every gear-ladder look has its picture, and ladder drops show it', () => {
  const looks = listAXEGearLooks();
  assert.equal(looks.length, 192);
  for (const look of looks) {
    const id = look.lookId || look.id;
    assert.ok(GEAR_LOOK_PICTURES[id]?.iconUrl, `no picture for ${id}`);
    assert.equal(AXE_GEAR_LOOK_ASSETS[id], GEAR_LOOK_PICTURES[id]);
    assert.equal(getAXEGearLookArt(id).iconUrl, GEAR_LOOK_PICTURES[id].iconUrl);
  }
});

test('every slot and rarity resolves to a picture; materials have none', () => {
  for (const slot of SLOTS) for (const rarity of RARITIES) {
    for (const level of [1, 40, 90, 155]) {
      assert.ok(gearPictureForItem({ slot, rarity, level }), `${slot} ${rarity} Lv ${level}`);
    }
  }
  for (const family of ['sword', 'dagger', 'bow', 'sky']) for (const rarity of RARITIES) {
    assert.ok(gearPictureForItem({ slot: 'weapon', weaponFamily: family, rarity, level: 60 }), `${family} ${rarity}`);
  }
  assert.equal(gearPictureKind({ slot: 'weapon' }), 'sword');
  assert.equal(gearPictureKind({ slot: 'weapon', weaponFamily: 'dagger' }), 'dual_blades');
  assert.equal(gearPictureForItem({ slot: 'chest', rarity: 'chosen' }), '/game3d/gear-icons/chosen/chest.webp');
  assert.equal(gearPictureForItem({ slot: 'helm', rarity: 'unique', level: 30 }),
    gearPictureForItem({ slot: 'helm', rarity: 'uncommon', level: 30 }));
  assert.equal(gearPictureForItem({ category: 'material', rarity: 'rare' }), null);
});

test('an item keeps its own picture', () => {
  const own = { slot: 'helm', rarity: 'rare', iconUrl: '/mine.png' };
  assert.equal(withGearPicture(own), own);
  assert.ok(withGearPicture({ slot: 'helm', rarity: 'rare', level: 50 }).iconUrl.endsWith('.webp'));
});

test('the inventory store and the Character inventory list show the pictures', () => {
  const store = fs.readFileSync('src/components/game3d/axe/equipment/AXEEquipmentInventoryStore.js', 'utf8');
  assert.match(store, /gearPictureForItem/);
  assert.match(store, /if \(item\.iconUrl \|\| item\.imageUrl/);
  const tab = fs.readFileSync('src/components/game3d/progression/hub/CharacterInventoryTab.jsx', 'utf8');
  assert.match(tab, /<img src=\{itemPicture\(item\)\}/);
});

test('the owner\'s picture renderer stays in the repository', () => {
  for (const f of ['catalog.mjs', 'render.html', 'render.py']) assert.ok(fs.existsSync(`tools/equipment-pictures/${f}`), f);
});
