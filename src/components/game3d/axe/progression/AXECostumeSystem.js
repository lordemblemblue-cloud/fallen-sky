// AXE Prompt 026 — Vanity / Costume overlay with optional stats.
// Costumes are appearance overlays. They never replace the underlying combat
// equipment or its stats. A costume definition may be cosmetic-only or carry
// a separate, explicit stat package.

export const AXE_COSTUME_SERVICE_DESCRIPTOR = Object.freeze({
  id: 'costume',
  label: 'Wardrobe',
  category: 'appearance',
  remoteAccessible: true,
});

export const AXE_COSTUME_DEFINITIONS = Object.freeze({
  axe_costume_wanderer: Object.freeze({
    id: 'axe_costume_wanderer',
    name: 'Wanderer Outfit',
    rarity: 'common',
    cosmeticOnly: true,
    appearanceAssetId: 'axe_costume_wanderer',
    statPackage: Object.freeze({}),
    source: 'starter',
    seasonalTag: null,
    dyeChannels: Object.freeze(['primary', 'secondary', 'accent']),
  }),
  axe_costume_skyguard: Object.freeze({
    id: 'axe_costume_skyguard',
    name: 'Skyguard Ceremonial Set',
    rarity: 'rare',
    cosmeticOnly: false,
    appearanceAssetId: 'axe_costume_skyguard',
    statPackage: Object.freeze({
      strength: 1,
      dexterity: 1,
      constitution: 1,
      focus: 1,
    }),
    source: 'prestige',
    seasonalTag: null,
    dyeChannels: Object.freeze(['primary', 'secondary', 'accent']),
  }),
  axe_costume_summer_festival: Object.freeze({
    id: 'axe_costume_summer_festival',
    name: 'Summer Festival Attire',
    rarity: 'elite',
    cosmeticOnly: false,
    appearanceAssetId: 'axe_costume_summer_festival',
    statPackage: Object.freeze({ maxHP: 25, critDefense: 0.75 }),
    source: 'event',
    seasonalTag: 'summer',
    dyeChannels: Object.freeze(['primary', 'secondary']),
  }),
  axe_costume_winter_guardian: Object.freeze({
    id: 'axe_costume_winter_guardian',
    name: 'Winter Guardian Attire',
    rarity: 'heroic',
    cosmeticOnly: false,
    appearanceAssetId: 'axe_costume_winter_guardian',
    statPackage: Object.freeze({ defense: 5, maxHP: 40 }),
    source: 'event',
    seasonalTag: 'winter',
    dyeChannels: Object.freeze(['primary', 'secondary', 'accent']),
  }),
  // Low-poly Knight (docs/GAME3D_LOW_POLY_CHARACTER_20261204.md): a whole-body costume. While worn in Graphics
  // Low/Medium, the player IS the knight: lib/characterModelDetail.mjs swaps Eve/Adam for the Knight body built
  // on their own rig, so weapons and every animation work unchanged. Put on automatically the first time a
  // character enters the world in low-poly mode; removable at will in the Vanity panel (Costumes).
  axe_costume_knight: Object.freeze({
    id: 'axe_costume_knight',
    name: 'Knight Armor',
    rarity: 'common',
    cosmeticOnly: true,
    appearanceAssetId: 'axe_costume_knight',
    // Shown in the Vanity tiles, the Customs slot beside the character and the Outfits rail.
    appearanceImage: '/models/characters/fused/costumes/Knight_Costume.jpg',
    statPackage: Object.freeze({}),
    source: 'low-poly mode',
    seasonalTag: null,
    dyeChannels: Object.freeze([]),
    bodyCostume: 'knight',
    lowPolyOnly: true,
  }),
});

export const AXE_LOW_POLY_KNIGHT_COSTUME_ID = 'axe_costume_knight';

export function getAXECostumeDefinition(costumeId) {
  return AXE_COSTUME_DEFINITIONS[costumeId] || null;
}

export function getAXECostumeBonuses(costumeId) {
  const def = getAXECostumeDefinition(costumeId);
  return def ? { ...(def.statPackage || {}) } : {};
}

export function normalizeAXECostumeAppearance(state = {}) {
  const def = getAXECostumeDefinition(state.equippedCostumeId);
  return {
    costumeId: def?.id || null,
    hidden: !!state.hidden,
    appearanceAssetId: state.hidden ? null : def?.appearanceAssetId || null,
    dyes: { ...(state.dyes?.[def?.id] || {}) },
  };
}
