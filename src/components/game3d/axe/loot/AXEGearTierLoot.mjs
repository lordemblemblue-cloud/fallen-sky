// Monster gear on the level 1–155 ladders (docs/game3d/GEAR_TIERS_20261119.md). Used by
// AXEEquipmentLootSystem.js only while the gear-tier setting is on (AXEGearTierFlag.mjs).
// A drop is: a rarity from the monster level's weights, the rarity's step at or below the monster
// level, one of the 12 item types, a random quality band and the existing random affixes, on the
// step's template (its look, placeholder model and icon). Pure: node tests import it directly.
import {
  AXE_GEAR_ITEM_TYPES, axeGearCodexPiece, axeGearRarityLabel, computeAXEGearBaseStats, getAXEGearDropLevel,
  getAXEGearRarityWeights, makeAXEGearTemplate,
} from '../../../../../base44/shared/axeGearTiers.ts';
import { AXE_CODEX_VARIANTS } from '../../../../../base44/shared/axeEquipmentCodex.ts';
import { rollAXELevelAffixes } from './AXELevelGearProgression.mjs';
import { makeAXEFarmingItemPerks } from '../equipment/AXEFarmingItemPerks.mjs';
import { GEAR_LOOK_PICTURES, gearPictureForItem } from '../equipment/pictures/gearPictureCatalog.mjs';

// The art of a look: { [lookId]: { modelUrl, modelFormat, iconUrl } }. Every step of the look shows it.
// Since 2026-12-05 every look has its picture (equipment/pictures/); the 3D models are still to come
// (the owner will make them), so items keep their placeholder model keys.
export const AXE_GEAR_LOOK_ASSETS = GEAR_LOOK_PICTURES;

export const AXE_GEAR_TIER_QUALITY_BANDS = Object.freeze([0, 5, 10, 15, 20]);
const unit = (rng) => Math.max(0, Math.min(0.999999999, Number(rng()) || 0));

function pickWeighted(weights, rng) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  if (!total) return null;
  let roll = unit(rng) * total;
  for (const [key, w] of entries) { roll -= w; if (roll < 0) return key; }
  return entries[entries.length - 1][0];
}

// The art a look shows (placeholder keys until AXE_GEAR_LOOK_ASSETS has the real files).
export function getAXEGearLookArt(lookId, assets = AXE_GEAR_LOOK_ASSETS) {
  const art = assets?.[lookId] || null;
  return { modelUrl: art?.modelUrl || null, modelFormat: art?.modelFormat || (art?.modelUrl ? 'glb' : null), iconUrl: art?.iconUrl || null };
}

// One equipment drop from a monster of `monsterLevel` (the caller has already rolled the drop chance).
export function buildAXEGearTierDrop({
  rng = Math.random, monsterLevel = 1, enemyTier = 'normal', isBoss = false, sourceId = 'enemy', assets = AXE_GEAR_LOOK_ASSETS,
} = {}) {
  const level = Math.max(1, Math.floor(Number(monsterLevel) || 1));
  const rarity = pickWeighted(getAXEGearRarityWeights(level, { enemyTier, isBoss }), rng);
  const step = rarity ? getAXEGearDropLevel(rarity, level) : null;
  if (!rarity || step == null) return null;
  const type = AXE_GEAR_ITEM_TYPES[Math.floor(unit(rng) * AXE_GEAR_ITEM_TYPES.length)];
  const template = makeAXEGearTemplate(rarity, type.id, step);
  const qualityBand = AXE_GEAR_TIER_QUALITY_BANDS[Math.floor(unit(rng) * AXE_GEAR_TIER_QUALITY_BANDS.length)];
  const baseStats = computeAXEGearBaseStats(type.id, rarity, step, qualityBand);
  const rolledStats = rollAXELevelAffixes({ slot: type.slot, rarity, level: step, qualityBand, rng, baseStats });
  // one of the ten versions of the piece (equipment codex): its name, and for Epic and up its set
  const variant = Math.floor(unit(rng) * AXE_CODEX_VARIANTS);
  const piece = axeGearCodexPiece(rarity, type.id, step, variant);
  const name = piece?.name || template.name;
  const art = getAXEGearLookArt(template.lookId, assets);
  const iconUrl = gearPictureForItem({ lookId: template.lookId, codex: { variant }, slot: type.slot, rarity, level: step }) || art.iconUrl;
  const sourceTag = String(sourceId).replace(/[^a-zA-Z0-9_-]/g, '_');
  return {
    dropId: `axe_gear_drop_${sourceTag}`,
    id: template.id, templateId: template.templateId, name,
    category: 'equipment', equipmentCategory: template.slot,
    rarity, qualityBand, icon: type.slot === 'weapon' ? '⚔️' : '🛡️',
    equipmentItem: {
      id: template.id, templateId: template.templateId, name,
      type: type.label, slot: type.slot, category: type.slot,
      ...(type.family ? { masteryWeaponId: type.family, weaponFamily: type.family } : {}),
      rarity, rarityLabel: axeGearRarityLabel(rarity), qualityBand,
      level: step, itemLevel: step, requiredLevel: template.requiredLevel, monsterLevelAtDrop: level,
      baseStats, rolledStats,
      setId: piece?.setId || null,
      codex: piece ? { codexId: piece.codexId, variant } : null,
      abilityPerks: makeAXEFarmingItemPerks({ slot: type.slot, rarity }),
      gearTier: { ...template.gearTier, variant },
      lookId: template.lookId, modelKey: template.modelKey, iconKey: template.iconKey, placeholderArt: !art.modelUrl,
      iconUrl, modelUrl: art.modelUrl, modelFormat: art.modelFormat,
      appearance: null, visualPending: !art.modelUrl,
      equipped: false, locked: false, sockets: [], aura: null,
      bindState: 'unbound', tradeable: true,
    },
  };
}
