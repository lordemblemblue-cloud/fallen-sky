// Which body file Game 3D draws for a creator body (docs/GAME3D_LOW_POLY_CHARACTER_20261204.md).
// Pure, importable from node tests; characterModelOverrides.js re-exports it.
//
// - Low-poly Eve, for Graphics quality Low / Medium (tools/avatar-lowpoly): the same skeleton, rig id, clips,
//   materials and creator shape keys as Female_Fused_v2.glb on a ~4k-triangle body (v2 is ~29k). No low-poly
//   Adam exists yet, so Adam keeps his body at every quality.
// - Knight costume bodies (Wardrobe costume `axe_costume_knight`): the knight armor as a whole player body on
//   Eve's or Adam's own rig. Same joint names, order, inverse binds, rig id and animation clips as the body it
//   replaces, so weapons, abilities and locomotion play exactly as they do on Eve or Adam.
export const FUSED_FEMALE_HIGH_MODEL_URL = '/models/characters/fused/Female_Fused_v2.glb';
export const FUSED_MALE_HIGH_MODEL_URL = '/models/characters/fused/Male_Fused_v2.glb';
export const FUSED_FEMALE_LOW_CHARACTER_MODEL_URL = '/models/characters/fused/Female_Fused_v2_low.glb';
export const KNIGHT_COSTUME_MODEL_URLS = Object.freeze({
  female: '/models/characters/fused/costumes/Knight_Female.glb',
  male: '/models/characters/fused/costumes/Knight_Male.glb',
});

const LOW_DETAIL = Object.freeze({ [FUSED_FEMALE_HIGH_MODEL_URL]: FUSED_FEMALE_LOW_CHARACTER_MODEL_URL });
// Every file that shares one rig: swapping between them is the same character, never a new body.
const RIG_FAMILIES = Object.freeze([
  Object.freeze([FUSED_FEMALE_HIGH_MODEL_URL, FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS.female]),
  Object.freeze([FUSED_MALE_HIGH_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS.male]),
]);

/** The body file to draw at a model detail ('low' | 'high'); bodies without a low-poly file stay as they are. */
export function characterModelUrlForDetail(url, detail = 'high') {
  if (detail !== 'low') return url;
  return LOW_DETAIL[url] || url;
}

/** The Knight costume body for a body file, or null when that body has none. */
export function knightCostumeModelUrl(url) {
  if (url === FUSED_FEMALE_HIGH_MODEL_URL || url === FUSED_FEMALE_LOW_CHARACTER_MODEL_URL) return KNIGHT_COSTUME_MODEL_URLS.female;
  if (url === FUSED_MALE_HIGH_MODEL_URL) return KNIGHT_COSTUME_MODEL_URLS.male;
  return null;
}

/** All world body files allowed for a creator body's gender (its own body, low-poly twin, costume bodies). */
export function rigFamilyUrls(gender) {
  return [...(RIG_FAMILIES[gender === 'female' ? 0 : 1])];
}

/**
 * True when two files are the same character on the same rig (full / low-poly / costume body): a Graphics or
 * costume change that the running world swaps in place instead of rebuilding.
 */
export function isCharacterDetailVariant(a, b) {
  if (!a || !b || a === b) return false;
  return RIG_FAMILIES.some((family) => family.includes(a) && family.includes(b));
}
