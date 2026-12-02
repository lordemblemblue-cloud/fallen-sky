// The shared biome atlas (MAP01 owns it; map packages only read it). One opaque 1024 px atlas for the whole world
// (512 px for mobile/low), 8 x 8 slots of 128 px with an 8 px gutter on each side (112 px usable; mip-safe because the
// gutter repeats the slot's own edge). Owner prompt book p.3 "One or two shared opaque atlases per region (512-1024 px
// mobile; 1024 px default) ... Reuse tiled stone, soil, wood, roof, metal and cloth; use vertex colors and texture-only
// cracks, chips, grain and moss" and p.7 (MAP01) "reserve atlas slots for every biome".
//
// Every slot lists the map packages whose prompt names that surface (`maps`), so no slot is invented decoration and no
// package needs a material the atlas lacks. Colours are MAP01's proposal (sRGB hex) for the owner's art review; the
// pattern is the texture-only detail painted into the slot (tools/world-atlas/bakeBiomeAtlas.mjs bakes the PNGs).
// A package that wants a new surface asks the MAP01 owner for a slot; it never ships its own region atlas without that.

export const BIOME_ATLAS = Object.freeze({
  id: 'fallen-sky-biome-atlas-v1',
  size: 1024,
  mobileSize: 512,
  columns: 8,
  rows: 8,
  slotPixels: 128,
  gutterPixels: 8,
  files: Object.freeze({
    1024: '/game3d/world-atlas/biome-atlas-1024.png',
    512: '/game3d/world-atlas/biome-atlas-512.png',
  }),
});

// [id, sRGB hex, pattern, roughness, metalness, maps that name the surface]
const SLOT_ROWS = [
  // row 0 (top of the image): bare ground
  ['soil_ochre', '#a8834e', 'noise', 0.96, 0, ['MAP02']],
  ['soil_clay', '#9c6a48', 'noise', 0.95, 0, ['MAP24', 'MAP44']],
  ['soil_loam_dark', '#5b4632', 'noise', 0.97, 0, ['MAP43', 'MAP40']],
  ['mud', '#5f5040', 'noise', 0.9, 0, ['MAP21', 'MAP29', 'MAP37']],
  ['ash', '#77726c', 'noise', 0.98, 0, ['MAP04', 'MAP01']],
  ['sand_desert', '#d2b47e', 'streaks', 0.96, 0, ['MAP37', 'MAP40']],
  ['snow', '#e9eef2', 'noise', 0.85, 0, ['MAP38']],
  ['gravel_dust', '#a59a88', 'noise', 0.97, 0, ['MAP13', 'MAP35', 'MAP41']],
  // row 1: grass and ground cover (tufts take their colour from here, hue varied +-8% per instance)
  ['grass_meadow', '#6f9a4a', 'streaks', 0.95, 0, ['MAP24', 'MAP44', 'MAP18', 'MAP01']],
  ['grass_dry', '#a49a5a', 'streaks', 0.95, 0, ['MAP13', 'MAP29']],
  ['grass_alpine', '#7e9468', 'streaks', 0.95, 0, ['MAP11', 'MAP15', 'MAP26', 'MAP27']],
  ['grass_scorched', '#6c5f45', 'streaks', 0.97, 0, ['MAP04']],
  ['moss', '#5d7a3e', 'noise', 0.98, 0, ['MAP05', 'MAP06', 'MAP21', 'MAP22', 'MAP25', 'MAP32']],
  ['reed_marsh', '#8a8a52', 'streaks', 0.92, 0, ['MAP23', 'MAP29', 'MAP37', 'MAP28']],
  ['flowers_verge', '#b98fae', 'noise', 0.9, 0, ['MAP05', 'MAP24']],
  ['bamboo_ground', '#8b9a56', 'streaks', 0.94, 0, ['MAP39']],
  // row 2: rock
  ['rock_gray_mossy', '#7d817a', 'noise', 0.95, 0, ['MAP02', 'MAP21', 'MAP01']],
  ['granite_pale', '#b7b4ad', 'noise', 0.9, 0, ['MAP03', 'MAP25']],
  ['basalt_faceted', '#4b4c50', 'noise', 0.93, 0, ['MAP06', 'MAP26']],
  ['shale_layered', '#5d5f63', 'strata', 0.9, 0, ['MAP06', 'MAP31']],
  ['slate_dark', '#4a5058', 'strata', 0.88, 0, ['MAP03', 'MAP09', 'MAP11', 'MAP32', 'MAP38', 'MAP39']],
  ['rock_ice_gray', '#9aa4ab', 'noise', 0.9, 0, ['MAP15', 'MAP38', 'MAP42']],
  ['rock_layered', '#8b7f72', 'strata', 0.94, 0, ['MAP34', 'MAP26']],
  ['rock_dark_stone', '#3c3d42', 'noise', 0.9, 0, ['MAP17']],
  // row 3: masonry
  ['limestone_warm', '#cdb995', 'blocks', 0.9, 0, ['MAP05', 'MAP44', 'MAP24']],
  ['limestone_pale', '#c9c4b8', 'blocks', 0.9, 0, ['MAP07', 'MAP08', 'MAP16', 'MAP22', 'MAP23', 'MAP30', 'MAP32']],
  ['limestone_chipped', '#b3aa98', 'blocks', 0.93, 0, ['MAP04', 'MAP11', 'MAP14']],
  ['sandstone', '#c59a68', 'blocks', 0.94, 0, ['MAP28', 'MAP37', 'MAP40']],
  ['cobble', '#9a948a', 'cobble', 0.92, 0, ['MAP05']],
  ['plaster', '#d6cdbb', 'noise', 0.95, 0, ['MAP04', 'MAP07', 'MAP10', 'MAP14', 'MAP41']],
  ['stone_repaired', '#aea89c', 'blocks', 0.9, 0, ['MAP18', 'MAP19', 'MAP27', 'MAP35']],
  ['chalk_pale', '#e4e0d4', 'noise', 0.97, 0, ['MAP09']],
  // row 4: wood
  ['timber_warm', '#8f6a45', 'grain', 0.85, 0, ['MAP05', 'MAP13', 'MAP27', 'MAP36', 'MAP44']],
  ['timber_dark', '#5a4330', 'grain', 0.85, 0, ['MAP07', 'MAP16', 'MAP19']],
  ['timber_rough', '#7a5e44', 'grain', 0.9, 0, ['MAP09', 'MAP11', 'MAP26', 'MAP34', 'MAP35']],
  ['wood_charred', '#3b3330', 'grain', 0.95, 0, ['MAP04', 'MAP05']],
  ['bark', '#6a5440', 'grain', 0.95, 0, ['MAP02', 'MAP06', 'MAP18', 'MAP40']],
  ['bamboo_stalk', '#a8a85e', 'grain', 0.8, 0, ['MAP39']],
  ['timber_salt_worn', '#a29a8a', 'grain', 0.9, 0, ['MAP39', 'MAP23']],
  ['roots', '#5e4a38', 'grain', 0.95, 0, ['MAP06', 'MAP02']],
  // row 5: roofs, cloth, paper
  ['roof_clay', '#a8573e', 'tiles', 0.88, 0, ['MAP05']],
  ['roof_slate', '#525b66', 'tiles', 0.86, 0, ['MAP05']],
  ['roof_tile_muted', '#8c7466', 'tiles', 0.88, 0, ['MAP14']],
  ['cloth_linen', '#d9cfb8', 'weave', 0.95, 0, ['MAP12', 'MAP13', 'MAP33']],
  ['cloth_wool', '#9b8670', 'weave', 0.97, 0, ['MAP27', 'MAP10']],
  ['canvas', '#bfb193', 'weave', 0.95, 0, ['MAP09', 'MAP30', 'MAP35']],
  ['cloth_sunbleached', '#e2d6bc', 'weave', 0.95, 0, ['MAP37']],
  ['paper_ink', '#e8dfc8', 'noise', 0.95, 0, ['MAP07', 'MAP36']],
  // row 6: metal and small props
  ['iron', '#55575b', 'noise', 0.6, 0.8, ['MAP26', 'MAP28', 'MAP34', 'MAP12']],
  ['bronze_weathered', '#6f8a73', 'noise', 0.55, 0.7, ['MAP15', 'MAP16', 'MAP23']],
  ['brass', '#b89a52', 'noise', 0.45, 0.85, ['MAP40']],
  ['silver_inlay', '#c8ccd2', 'noise', 0.35, 0.9, ['MAP03', 'MAP11', 'MAP15', 'MAP32']],
  ['debug_missing', '#ff00ff', 'flat', 1, 0, []],
  ['ceramic', '#c9a98a', 'noise', 0.7, 0, ['MAP10']],
  ['wax_seal', '#8e2f2a', 'noise', 0.6, 0, ['MAP12']],
  ['mural_mineral', '#8f7a9a', 'noise', 0.95, 0, ['MAP30']],
  // row 7 (bottom of the image): foliage, water, emissive
  ['leaf_pine', '#3f5a3a', 'noise', 0.95, 0, ['MAP02', 'MAP06']],
  ['leaf_deciduous', '#5e7d3f', 'noise', 0.95, 0, ['MAP02', 'MAP24', 'MAP43']],
  ['leaf_garden', '#6c9150', 'noise', 0.95, 0, ['MAP43', 'MAP16', 'MAP18']],
  ['water_clear', '#4f7f8f', 'flat', 0.15, 0, ['MAP21', 'MAP22', 'MAP23', 'MAP33', 'MAP18', 'MAP01']],
  ['water_contaminated', '#5d6b4e', 'flat', 0.25, 0, ['MAP28', 'MAP21']],
  ['emissive_lunar_silver', '#cfe3ff', 'flat', 1, 0, ['MAP03', 'MAP08', 'MAP15', 'MAP17', 'MAP32', 'MAP40']],
  ['emissive_warm_amber', '#ffb45a', 'flat', 1, 0, ['MAP04', 'MAP06', 'MAP09', 'MAP25', 'MAP26', 'MAP33', 'MAP36']],
  ['emissive_red_fracture', '#e0503c', 'flat', 1, 0, ['MAP08', 'MAP17']],
];

export const BIOME_SLOTS = Object.freeze(SLOT_ROWS.map(([id, hex, pattern, roughness, metalness, maps], index) => Object.freeze({
  id, index, column: index % 8, row: Math.floor(index / 8), hex, pattern, roughness, metalness,
  emissive: id.startsWith('emissive_'), maps: Object.freeze([...maps]),
})));

const SLOT_BY_ID = new Map(BIOME_SLOTS.map((s) => [s.id, s]));

export function biomeSlot(id) {
  const slot = SLOT_BY_ID.get(id);
  if (!slot) throw new Error(`biome atlas has no slot ${id}; ask the MAP01 owner for one`);
  return slot;
}

/** sRGB hex to [r, g, b] 0-1 (still sRGB). */
export function hexToRgb(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** sRGB 0-1 to linear 0-1 (vertex colours in three.js are linear). */
export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/** A slot's base colour as linear [r, g, b], optionally scaled by a brightness factor (for vertex colours). */
export function slotLinearColor(id, scale = 1) {
  return hexToRgb(biomeSlot(id).hex).map((c) => Math.min(1, srgbToLinear(c) * scale));
}

/**
 * The usable UV rectangle of a slot (inside its gutter), with v up as three.js samples textures (flipY true):
 * { u0, v0, u1, v1 }. Row 0 is at the top of the image.
 */
export function slotUV(id, { size = BIOME_ATLAS.size } = {}) {
  const slot = biomeSlot(id);
  const scale = size / BIOME_ATLAS.size;
  const px = BIOME_ATLAS.slotPixels * scale, gutter = BIOME_ATLAS.gutterPixels * scale;
  const x0 = slot.column * px + gutter, x1 = (slot.column + 1) * px - gutter;
  const yTop = slot.row * px + gutter, yBottom = (slot.row + 1) * px - gutter;
  return Object.freeze({ u0: x0 / size, u1: x1 / size, v0: 1 - yBottom / size, v1: 1 - yTop / size });
}

/** The slot centre UV: for faceted low-poly faces that take a slot's flat colour. */
export function slotCenterUV(id) {
  const r = slotUV(id);
  return [(r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2];
}

/** Every slot each map package can use (by the book's material lists). */
export function slotsForMap(mapId) {
  return BIOME_SLOTS.filter((s) => s.maps.includes(mapId)).map((s) => s.id);
}
