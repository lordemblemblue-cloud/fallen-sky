// Canonical AXE equipment inventory backend.
// This is the single runtime ownership/equip source used by Gear UI, Services,
// combat-stat recomputation, combine consumption and future loot/economy paths.
//
// inventoryData.jsx remains a template/seed catalog only. The player's actual
// owned item instances live here and are persisted per user + per character.

import { INVENTORY } from '../../equipment/inventoryData';
import { weaponPackPictureForItem } from '../../weapons/weaponPackPictures.mjs';
import { gearPictureForItem } from './pictures/gearPictureCatalog.mjs';
import { previewAXEWeaponLegacyForge } from './AXEWeaponLegacyForge';
import { characterScopedStorage, subscribeCharacterChange } from '../../characterStorage';
import {
  AXE_EQUIPMENT_SLOT_DEFS,
  migrateLegacyEquipmentItem,
  validateAXEEquip,
} from './AXEEquipmentSystem';
import {
  MAX_AXE_GEAR_PRESETS, normalizeAXEEquippedWeapons,
  equipOnlyAXEWeapon, applyAXEEquipmentPresetRules,
} from './AXEWeaponLoadoutRules.mjs';
import { applyAXEGearTierRecord, migrateAXEGearTierItem } from '../../../../../base44/shared/axeGearTiers.ts';
import { isGearTiersEnabled } from '../loot/AXEGearTierFlag.mjs';

import {grantAngelCloak} from '../progression/angelCloakItem.mjs';
const storage = characterScopedStorage('axe_equipment_inventory_v2');
const ascensionStorage=characterScopedStorage('axe_ascension_v1');
const hasAscended=()=>{try{return JSON.parse(ascensionStorage.get()||'null')?.ascended===true;}catch{return false;}};
const withAngelReward=inventory=>grantAngelCloak(inventory,hasAscended(),item=>normalizeItem(item,'cape'));
const CURRENT_STARTER_CATALOG_VERSION = 6; // V6: grant the bound beta cape once, without auto-equipping.

// An item with no picture of its own gets one, in the starting inventory and in one saved before the
// pictures existed: a ladder piece its look's picture; a sword, dagger pair or bow the weapon pack's
// picture of its model; any other piece its equipment picture (pictures/gearPictureCatalog.mjs).
const weaponPicture = (item) => {
  if (item.iconUrl || item.imageUrl || item.image || item.thumbnailUrl) return {};
  const ladder = item.lookId || item.gearTier?.lookId ? gearPictureForItem(item) : null;
  const iconUrl = ladder || weaponPackPictureForItem(item) || gearPictureForItem(item);
  return iconUrl ? { iconUrl } : {};
};

function seedItems() {
  return Object.entries(INVENTORY).flatMap(([category, items]) =>
    (items || []).map((raw) => {
      const item = migrateLegacyEquipmentItem(raw, category);
      return {
        ...raw,
        ...item,
        id: raw.id || item.templateId,
        instanceId: item.instanceId || raw.id,
        templateId: item.templateId || raw.id,
        category,
        equipped: !!raw.equipped,
        locked: !!raw.locked,
        acquiredAt: 0,
        source: raw.source || 'starter',
        ...weaponPicture({ ...raw, category }),
      };
    }),
  );
}

function normalizeItem(raw = {}, fallbackCategory = null) {
  const category = raw.category || fallbackCategory || raw.slot || 'misc';
  const migrated = migrateLegacyEquipmentItem(raw, category);
  const item = {
    ...raw,
    ...migrated,
    id: raw.id || migrated.templateId,
    instanceId: raw.instanceId || migrated.instanceId || raw.id,
    templateId: raw.templateId || migrated.templateId || raw.id,
    category,
    equipped: !!raw.equipped,
    locked: !!raw.locked,
    acquiredAt: Number(raw.acquiredAt || Date.now()),
    source: raw.source || 'owned',
    ...weaponPicture({ ...raw, category }),
  };
  // Gear tiers (setting): a saved item keeps its level, stats and model and only notes its step
  // on the level 1–155 ladders (docs/game3d/GEAR_TIERS_20261119.md).
  return isGearTiersEnabled() ? migrateAXEGearTierItem(item) : item;
}

function chooseActiveWeaponInstanceId(items = [], preferred = null) {
  const equippedWeapons = items.filter((item) => item.category === 'weapon' && item.equipped);
  if (preferred && equippedWeapons.some((item) => item.instanceId === preferred)) return preferred;
  return equippedWeapons[0]?.instanceId || null;
}

function buildDefault() {
  const normalized = normalizeAXEEquippedWeapons(seedItems());
  return {
    items: normalized.items,
    activeWeaponInstanceId: normalized.activeWeaponInstanceId,
    gearPresets: Array(MAX_AXE_GEAR_PRESETS).fill(null),
    starterCatalogVersion: CURRENT_STARTER_CATALOG_VERSION,
    capeSelectionVersion: 1,
  };
}

function load() {
  try {
    const raw = storage.get();
    if (!raw) {const initial=buildDefault(),next=withAngelReward(initial);if(next!==initial)storage.setChecked(JSON.stringify(next));return next;}
    const parsed = JSON.parse(raw);
    const owned = Array.isArray(parsed.items)
      ? parsed.items.map((item) => normalizeItem(item, item.category)).filter((item) => item.instanceId)
      : [];

    // Starter content is migrated ONCE per catalog version. Previously a consumed
    // starter item was silently re-created on every reload, which made combine /
    // destruction non-persistent. Existing starter instances still receive safe
    // metadata updates, but missing/consumed instances stay missing after the
    // catalog migration has been recorded.
    const byId = new Map(owned.map((item) => [item.instanceId, item]));
    const starters = seedItems();
    const previousCatalogVersion = Number(parsed.starterCatalogVersion || 0);

    for (const starter of starters) {
      const existing = byId.get(starter.instanceId);
      if (!existing) {
        // Introduce ONLY new catalog versions; V1 consumed or discarded props
        // must not resurrect when the V2 test bow is issued.
        if (previousCatalogVersion < Number(starter.introducedVersion || 1))
          byId.set(starter.instanceId, starter);
        continue;
      }

      byId.set(starter.instanceId, {
        ...starter,
        ...existing,
        masteryWeaponId: existing.masteryWeaponId || starter.masteryWeaponId || null,
        axeWeaponRole: existing.axeWeaponRole || starter.axeWeaponRole || null,
        templateId: existing.templateId || starter.templateId,
        modelUrl: existing.modelUrl || starter.modelUrl || null,
        modelFormat: existing.modelFormat || starter.modelFormat || null,
      });
    }

    // Keep up to three previously equipped weapons when migrating older saves;
    // do not manufacture missing weapons or destroy owned items.
    // Older HUD builds automatically equipped the default Training Bow when an
    // empty ranged slot was clicked. Return that exact starter instance to the
    // bag once, preserving its ownership, upgrades, and other equipped weapons.
    // V5 saves may deliberately equip it again; never repeat the migration.
    const starterBow = byId.get('test_training_bow');
    if (previousCatalogVersion < 5 && starterBow?.category === 'weapon' && starterBow.equipped) {
      byId.set(starterBow.instanceId, { ...starterBow, equipped: false });
    }
    // Repair duplicate equipped capes from old saves without deleting either item.
    // In an ambiguous save keep the non-gift cape instead of silently equipping the gift.
    const ownedItems=[...byId.values()];
    const wornCapes=ownedItems.filter(i=>i.slot==='cape'&&i.equipped);
    // One-time repair of ambiguous legacy beta-gift equip flags.
    const capeSelectionMigrated=parsed.capeSelectionVersion===1;
    const isGift=i=>i.templateId==='cape_seraphic_beta'||i.id==='cape_seraphic_beta'||i.appearance?.assetId==='axe_cape_seraphic_beta';
    const keepCape=wornCapes.find(i=>!isGift(i))||(capeSelectionMigrated?wornCapes[0]:null);
    const normalized = normalizeAXEEquippedWeapons(
      ownedItems.map(i=>i.slot==='cape'&&i.equipped&&i!==keepCape?{...i,equipped:false}:i), parsed.activeWeaponInstanceId || null,
    );
    const gearPresets = Array.from({ length: MAX_AXE_GEAR_PRESETS }, (_, index) => {
      const saved = Array.isArray(parsed.gearPresets) ? parsed.gearPresets[index] : null;
      if (!saved || !Array.isArray(saved.itemIds)) return null;
      return {
        name: typeof saved.name === 'string' ? saved.name.slice(0, 32) : 'Gear Set ' + (index + 1),
        itemIds: saved.itemIds.filter(id => typeof id === 'string').slice(0, 100),
      };
    });
    const loaded = {
      items: normalized.items,
      activeWeaponInstanceId: normalized.activeWeaponInstanceId,
      gearPresets,
      // Undefined preserves the old affinity-store history until the first draw.
      previousWeaponInstanceId: typeof parsed.previousWeaponInstanceId === 'string'
        ? parsed.previousWeaponInstanceId : parsed.previousWeaponInstanceId === null ? null : undefined,
      starterCatalogVersion: CURRENT_STARTER_CATALOG_VERSION,
      capeSelectionVersion: 1,
      angelCloakGranted:parsed.angelCloakGranted===true,
    };
    const rewarded=withAngelReward(loaded);
    // Persist the one-time version immediately, even if the player does not
    // perform another inventory action before leaving the character.
    if (previousCatalogVersion < CURRENT_STARTER_CATALOG_VERSION || wornCapes.length>1 || !capeSelectionMigrated || rewarded!==loaded) {
      storage.setChecked(JSON.stringify(rewarded));
    }
    return rewarded;
  } catch {
    return buildDefault();
  }
}

let state = load();
const listeners = new Set();

function snapshot() {
  return {
    items: state.items.map((item) => ({
      ...item,
      baseStats: { ...(item.baseStats || {}) },
      rolledStats: { ...(item.rolledStats || {}) },
      sockets: Array.isArray(item.sockets) ? item.sockets.map((s) => ({ ...s })) : [],
    })),
    activeWeaponInstanceId: state.activeWeaponInstanceId || null,
    previousWeaponInstanceId: state.previousWeaponInstanceId,
    gearPresets: (state.gearPresets || Array(MAX_AXE_GEAR_PRESETS).fill(null))
      .map(entry => entry ? { name: entry.name, itemIds: [...entry.itemIds] } : null),
    starterCatalogVersion: Number(state.starterCatalogVersion || CURRENT_STARTER_CATALOG_VERSION),
  };
}

function publish() {
  const snap = snapshot();
  listeners.forEach((fn) => fn(snap));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('axeEquipmentInventoryChanged', { detail: snap }));
  }
}

function emit() {
  storage.set(JSON.stringify(state));
  publish();
}

// Read-only compatibility bridge for saves created before switch history moved
// into the same document as the equipped and active weapon.
export function getPreviousAXEWeaponInstanceId() {
  return state.previousWeaponInstanceId;
}

// Drawing one of three equipped weapons changes the combat-active instance
// atomically; the other two REMAIN equipped and available for HUD switching.
export function switchAXEInventoryWeapon(instanceId, context = {}) {
  const target = state.items.find(item => item.instanceId === instanceId || item.id === instanceId);
  if (!target || target.category !== 'weapon') return { ok: false, reason: 'WEAPON_NOT_OWNED' };
  const validation = validateAXEEquip(target, context);
  if (!validation.ok) return validation;
  if (target.slot !== 'weapon') return { ok: false, reason: 'INVALID_SLOT' };
  if (!target.equipped) return { ok: false, reason: 'WEAPON_NOT_EQUIPPED' };
  const current = getActiveEquippedAXEWeapon();
  if (current?.instanceId === target.instanceId)
    return { ok: true, reason: 'ALREADY_ACTIVE', item: structuredClone(current), autoUnequippedIds: [] };
  const next = { ...state, activeWeaponInstanceId: target.instanceId,
    previousWeaponInstanceId: current?.instanceId || null };
  if (!storage.setChecked(JSON.stringify(next)))
    return { ok: false, reason: 'SAVE_FAILED', message: 'Could not save the weapon switch. Your equipment is unchanged. Free device storage and retry.' };
  state = next;
  publish();
  return { ok: true, item: structuredClone(getActiveEquippedAXEWeapon()), autoUnequippedIds: [] };
}

// Preserve main's explicit save entrypoint for server-side upgrade requests.
// It serializes the same state as the atomic weapon transaction.
export function persistAXEEquipmentInventory() {
  storage.set(JSON.stringify(state));
}

// Blacksmith tier-up (gear tiers): the item's new level, stats and look, from the shared rules or
// the server's record (itemUpgrade). Same instance id, so its Combine, Enchant, Ascension, sockets
// and aura carry over.
export function applyAXEGearTierRecordToItem(instanceId, record) {
  const index = state.items.findIndex((item) => item.instanceId === instanceId);
  if (index < 0 || !record) return { ok: false, reason: 'ITEM_MISSING' };
  const next = applyAXEGearTierRecord(state.items[index], record);
  state = { ...state, items: state.items.map((item, i) => (i === index ? next : item)) };
  emit();
  return { ok: true, item: { ...next } };
}

function emitItemRemoved(item, reason) {
  if (typeof window === 'undefined' || !item?.instanceId) return;
  window.dispatchEvent(new CustomEvent('axeEquipmentItemRemoved', {
    detail: {
      instanceId: item.instanceId,
      templateId: item.templateId || item.id || null,
      reason: reason || 'removed',
    },
  }));
}

subscribeCharacterChange(() => {
  state = load();
  const snap = snapshot();
  listeners.forEach((fn) => fn(snap));
});

// Used after the confirmed ritual. The saved character ascension flag is required.
export function grantAXEAngelCloakReward(){
  const next=withAngelReward(state);if(next===state)return {ok:true,reason:'NO_NEW_REWARD'};
  if(!storage.setChecked(JSON.stringify(next)))return {ok:false,reason:'SAVE_FAILED'};
  state=next;publish();return {ok:true};
}

export function getAXEEquipmentInventoryState() {
  return snapshot();
}

export function subscribeAXEEquipmentInventory(fn) {
  listeners.add(fn);
  fn(snapshot());
  return () => listeners.delete(fn);
}

export function getAllAXEEquipmentItems() {
  return state.items.map((item) => ({ ...item }));
}

export function getAXEEquipmentItem(instanceId) {
  const item = state.items.find((entry) => entry.instanceId === instanceId || entry.id === instanceId);
  return item ? { ...item } : null;
}

export function getAXEInventoryItemsByCategory(categoryId) {
  return state.items
    .filter((item) => item.category === categoryId)
    .map((item) => ({ ...item }));
}

export function getEquippedAXEItems() {
  return state.items.filter((item) => item.equipped).map((item) => ({ ...item }));
}

export function getEquippedAXEItemsByCategory(categoryId) {
  return state.items
    .filter((item) => item.category === categoryId && item.equipped)
    .map((item) => ({ ...item }));
}

export function getEquippedAXEItemInCategory(categoryId) {
  return getEquippedAXEItemsByCategory(categoryId)[0] || null;
}

export function getActiveEquippedAXEWeapon() {
  const activeId = state.activeWeaponInstanceId;
  const active = state.items.find(
    (item) =>
      item.instanceId === activeId &&
      item.category === 'weapon' &&
      item.equipped,
  );
  if (active) return { ...active };

  const fallback = state.items.find((item) => item.category === 'weapon' && item.equipped) || null;
  return fallback ? { ...fallback } : null;
}

export function setActiveAXEWeapon(instanceId) {
  const target = state.items.find(
    (item) =>
      (item.instanceId === instanceId || item.id === instanceId) &&
      item.category === 'weapon',
  );
  if (!target) return { ok: false, reason: 'WEAPON_NOT_OWNED' };
  if (!target.equipped) return { ok: false, reason: 'WEAPON_NOT_EQUIPPED' };

  if (state.activeWeaponInstanceId === target.instanceId) {
    return { ok: true, reason: 'ALREADY_ACTIVE', item: { ...target } };
  }

  state = { ...state, activeWeaponInstanceId: target.instanceId };
  emit();
  return { ok: true, item: getActiveEquippedAXEWeapon() };
}

export function equipAXEInventoryItem(instanceId, context = {}) {
  const index = state.items.findIndex((item) => item.instanceId === instanceId || item.id === instanceId);
  if (index < 0) return { ok: false, reason: 'ITEM_MISSING' };

  const target = state.items[index];
  const validation = validateAXEEquip(target, context);
  if (!validation.ok) return validation;
  // A weapon equip fills one of THREE persistent slots. An explicit viewer
  // slot can replace its old item without touching the other two weapons.
  if (target.slot === 'weapon' && target.category === 'weapon') {
    const current = getActiveEquippedAXEWeapon();
    const change = equipOnlyAXEWeapon(state.items, target.instanceId, {
      replaceInstanceId: context.replaceWeaponInstanceId || null,
      activeInstanceId: current?.instanceId || null,
      activate: context.activate !== false,
    });
    if (!change.ok) return change;
    const next = { ...state, items: change.items,
      activeWeaponInstanceId: change.activeWeaponInstanceId,
      previousWeaponInstanceId: current?.instanceId !== change.activeWeaponInstanceId
        ? (current?.instanceId || null) : state.previousWeaponInstanceId };
    if (!storage.setChecked(JSON.stringify(next)))
      return { ok: false, reason: 'SAVE_FAILED', message: 'Could not save the weapon equip. Free device storage and retry.' };
    state = next;
    publish();
    return { ok: true, item: getAXEEquipmentItem(target.instanceId),
      autoUnequippedIds: change.autoUnequippedIds };
  }
  if (target.equipped && !(target.slot==='cape'&&state.items.some(i=>i.slot==='cape'&&i.equipped&&i.instanceId!==target.instanceId))) {
    if (target.category === 'weapon' && state.activeWeaponInstanceId !== target.instanceId) {
      state = { ...state, activeWeaponInstanceId: target.instanceId };
      emit();
      return { ok: true, reason: 'ALREADY_EQUIPPED_NOW_ACTIVE', item: getActiveEquippedAXEWeapon() };
    }
    return { ok: true, reason: 'ALREADY_EQUIPPED', item: { ...target } };
  }

  const slotDef = AXE_EQUIPMENT_SLOT_DEFS[target.slot];
  if (!slotDef) return { ok: false, reason: 'INVALID_SLOT' };

  const sameSlotEquipped = state.items.filter(
    (item) => item.equipped && item.slot === target.slot && item.instanceId !== target.instanceId,
  );

  const removeIds = new Set(
    sameSlotEquipped
      .slice(0, Math.max(0, sameSlotEquipped.length - slotDef.maxEquipped + 1))
      .map((item) => item.instanceId),
  );

  const nextItems = state.items.map((item) => {
    if (removeIds.has(item.instanceId)) return { ...item, equipped: false };
    if (item.instanceId === target.instanceId) return { ...item, equipped: true };
    return item;
  });
  state = {
    ...state,
    items: nextItems,
    activeWeaponInstanceId: target.category === 'weapon'
      ? target.instanceId
      : chooseActiveWeaponInstanceId(nextItems, state.activeWeaponInstanceId),
  };
  emit();
  return { ok: true, item: getAXEEquipmentItem(target.instanceId), autoUnequippedIds: [...removeIds] };
}

export function unequipAXEInventoryItem(instanceId) {
  const index = state.items.findIndex((item) => item.instanceId === instanceId || item.id === instanceId);
  if (index < 0) return { ok: false, reason: 'ITEM_MISSING' };
  if (!state.items[index].equipped) return { ok: true, reason: 'ALREADY_UNEQUIPPED' };

  const nextItems = state.items.map((item, i) => i === index ? { ...item, equipped: false } : item);
  state = {
    ...state,
    items: nextItems,
    activeWeaponInstanceId: chooseActiveWeaponInstanceId(nextItems, state.activeWeaponInstanceId),
  };
  emit();
  return { ok: true };
}

// Three character-scoped preference slots. Saving copies IDs only and leaves
// the active equipment unchanged; a preset never grants a second owned item.
export function saveAXEEquipmentPreset(index) {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_AXE_GEAR_PRESETS)
    return { ok: false, reason: 'INVALID_PRESET_SLOT' };
  const gearPresets = [...(state.gearPresets || Array(MAX_AXE_GEAR_PRESETS).fill(null))];
  gearPresets[index] = {
    name: 'Gear Set ' + (index + 1),
    itemIds: state.items.filter(item => item.equipped && AXE_EQUIPMENT_SLOT_DEFS[item.slot])
      .map(item => item.instanceId),
  };
  const next = { ...state, gearPresets };
  if (!storage.setChecked(JSON.stringify(next))) return { ok: false, reason: 'SAVE_FAILED' };
  state = next;
  publish();
  return { ok: true, preset: { ...gearPresets[index], itemIds: [...gearPresets[index].itemIds] } };
}

// Switch a complete set in ONE checked save, or do nothing if any piece was
// destroyed, consumed, out of level range, or conflicts with slot limits.
export function activateAXEEquipmentPreset(index, context = {}) {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_AXE_GEAR_PRESETS)
    return { ok: false, reason: 'INVALID_PRESET_SLOT' };
  const saved = state.gearPresets?.[index];
  if (!saved) return { ok: false, reason: 'EMPTY_PRESET' };
  const change = applyAXEEquipmentPresetRules(state.items, saved.itemIds, AXE_EQUIPMENT_SLOT_DEFS);
  if (!change.ok) return change;
  for (const item of change.items) {
    if (!item.equipped) continue;
    const validation = validateAXEEquip(item, context);
    if (!validation.ok) return { ...validation, itemId: item.instanceId };
  }
  const oldActive = state.activeWeaponInstanceId;
  const autoUnequippedIds = state.items.filter(item => item.equipped &&
    !change.items.find(next => next.instanceId === item.instanceId)?.equipped)
    .map(item => item.instanceId);
  const next = {
    ...state,
    items: change.items,
    activeWeaponInstanceId: change.activeWeaponInstanceId,
    previousWeaponInstanceId: oldActive !== change.activeWeaponInstanceId
      ? (oldActive || null) : state.previousWeaponInstanceId,
  };
  if (!storage.setChecked(JSON.stringify(next))) return { ok: false, reason: 'SAVE_FAILED' };
  state = next;
  publish();
  return { ok: true, presetIndex: index, autoUnequippedIds,
    equippedItemIds: saved.itemIds.slice(), activeWeaponInstanceId: change.activeWeaponInstanceId };
}

export function setAXEInventoryItemLocked(instanceId, locked) {
  const index = state.items.findIndex((item) => item.instanceId === instanceId || item.id === instanceId);
  if (index < 0) return { ok: false, reason: 'ITEM_MISSING' };
  state = {
    ...state,
    items: state.items.map((item, i) => i === index ? { ...item, locked: !!locked } : item),
  };
  emit();
  return { ok: true };
}

export function addAXEEquipmentItem(rawItem, {
  source = 'loot',
  equipped = false,
} = {}) {
  if (!rawItem) return { ok: false, reason: 'ITEM_MISSING' };
  const category = rawItem.category || rawItem.slot;
  const uniqueInstanceId =
    rawItem.instanceId ||
    rawItem.instance_id ||
    `${rawItem.id || rawItem.templateId || 'axe_item'}_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;

  if (state.items.some((item) => item.instanceId === uniqueInstanceId)) {
    return { ok: false, reason: 'DUPLICATE_INSTANCE' };
  }

  const item = normalizeItem({
    ...rawItem,
    instanceId: uniqueInstanceId,
    category,
    source,
    equipped: false,
    acquiredAt: Date.now(),
  }, category);

  state = { ...state, items: [...state.items, item] };
  emit();

  if (equipped) return equipAXEInventoryItem(item.instanceId);
  return { ok: true, item: getAXEEquipmentItem(item.instanceId) };
}

export function canConsumeAXEEquipmentItem(instanceId, {
  allowEquipped = false,
  allowLocked = false,
} = {}) {
  const item = state.items.find((entry) => entry.instanceId === instanceId || entry.id === instanceId);
  if (!item) return { ok: false, reason: 'ITEM_MISSING' };
  if (item.equipped && !allowEquipped) return { ok: false, reason: 'ITEM_EQUIPPED', item: { ...item } };
  if (item.locked && !allowLocked) return { ok: false, reason: 'ITEM_LOCKED', item: { ...item } };
  return { ok: true, item: { ...item } };
}

export function consumeAXEEquipmentItem(instanceId, options = {}) {
  const check = canConsumeAXEEquipmentItem(instanceId, options);
  if (!check.ok) return check;
  const nextItems = state.items.filter((item) => item.instanceId !== check.item.instanceId);
  state = {
    ...state,
    items: nextItems,
    activeWeaponInstanceId: chooseActiveWeaponInstanceId(nextItems, state.activeWeaponInstanceId),
  };
  emit();
  emitItemRemoved(check.item, 'consumed');
  return { ok: true, consumed: check.item };
}

export function destroyAXEEquipmentItem(instanceId, reason = 'destroyed') {
  const item = state.items.find((entry) => entry.instanceId === instanceId || entry.id === instanceId);
  if (!item) return { ok: false, reason: 'ITEM_MISSING' };
  const nextItems = state.items.filter((entry) => entry.instanceId !== item.instanceId);
  state = {
    ...state,
    items: nextItems,
    activeWeaponInstanceId: chooseActiveWeaponInstanceId(nextItems, state.activeWeaponInstanceId),
  };
  emit();
  emitItemRemoved(item, reason || 'destroyed');
  return { ok: true, destroyed: { ...item }, destroyReason: reason };
}

export function resetAXEEquipmentInventoryToStarter() {
  const granted=state.angelCloakGranted;
  const reward=state.items.find(i=>i.instanceId==='axe_angel_cloak'&&i.templateId==='axe_angel_cloak');
  state = withAngelReward({...buildDefault(),angelCloakGranted:granted});
  if(reward&&!state.items.some(i=>i.instanceId===reward.instanceId))state.items.push({...reward,equipped:false});
  emit();
}

// Consume a complete legacy-forge recipe and update the selected instance in
// one checked inventory save. Individual donor removals could otherwise
// partially debit a twelve-piece recipe if a later save failed.
export function applyAXEWeaponLegacyInventoryTransaction({
  itemId, donorIds = [], operation = 'prepare',
  combineCount = 0, reinforcementPercent = 0, playerLevel = 1,
} = {}) {
  const item = state.items.find(entry => entry.instanceId === itemId);
  if (!item) return { ok: false, reason: 'ITEM_NOT_OWNED' };
  const ids = Array.isArray(donorIds) ? donorIds : [];
  if (ids.some(id => typeof id !== 'string' || id === itemId)) {
    return { ok: false, reason: 'INVALID_DONOR_IDS' };
  }
  const donorMap = new Map(state.items.map(entry => [entry.instanceId, entry]));
  const donors = ids.map(id => donorMap.get(id));
  if (donors.some(donor => !donor)) return { ok: false, reason: 'DONOR_NOT_OWNED' };
  const preview = previewAXEWeaponLegacyForge({
    item, donors, operation, combineCount, reinforcementPercent, playerLevel,
  });
  if (!preview.ok) return preview;
  const legacy = item.legacyForge || {};
  const updatedLegacy = operation === 'claim'
    ? { ...legacy, pendingLevel: null, rank: Math.max(0, Number(legacy.rank) || 0) + 1 }
    : preview.mode === 'set_echo'
      ? { ...legacy, echoPct: preview.projectedEchoDamagePct, echoSetId: String(item.setId || item.set_id || item.setBonusId || '').trim().toLowerCase(), echoPieces: ids.length }
      : { ...legacy, pendingLevel: preview.nextLevel, damageBonusPct: preview.projectedDamageBonusPct,
        preparations: Math.max(0, Number(legacy.preparations) || 0) + 1 };
  const nextTarget = {
    ...item,
    ...(operation === 'claim' ? { itemLevel: preview.pendingLevel, level: preview.pendingLevel } : {}),
    legacyForge: updatedLegacy,
  };
  const removeIds = new Set(operation === 'prepare' ? ids : []);
  const next = {
    ...state,
    items: state.items.filter(entry => !removeIds.has(entry.instanceId))
      .map(entry => entry.instanceId === itemId ? nextTarget : entry),
  };
  // No inventory mutation and no free reward when checked persistence fails.
  if (!storage.setChecked(JSON.stringify(next))) {
    return { ok: false, reason: 'SAVE_FAILED' };
  }
  state = next;
  publish();
  donors.forEach(donor => emitItemRemoved(donor, 'weapon_legacy_forge'));
  return {
    ok: true, outcome: operation === 'claim' ? 'level_claimed' :
      preview.mode === 'set_echo' ? 'echo_unlocked' : 'level_prepared',
    itemId, itemLevel: nextTarget.itemLevel, legacyForge: { ...updatedLegacy },
    donorConsumed: removeIds.size, mode: preview.mode,
  };
}
