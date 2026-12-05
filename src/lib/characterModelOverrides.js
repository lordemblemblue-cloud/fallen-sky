import * as THREE from 'three';
import { FUSED_CHARACTERS_ENABLED } from './fusedCharacterFlag';
import { FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, FUSED_MALE_LOW_CHARACTER_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS } from './characterModelDetail.mjs';

// The user's current character bodies. Both GLBs keep the same skeletons as
// the originals, so every older card animation still plays on them, and they
// add the authored Chidori clips:
//   male   (Getsuga_Tensho_Character_v3.glb, Oct 2026): Idle (48 s living loop
//          with facial animation; the stretch, neck roll, yawn and look-around
//          are part of the loop), Combat_Idle, Dodge_Left/Right, GetsugaTensho,
//          Chidori_Attack_01, Chidori_Ultimate, Chidori_Hit_Stun_Fall. Adds eye,
//          mouth and jaw rigs plus 31 facial shape keys on SK_Character.
//   female (Artemis_Character_v3.glb, Oct 2026): Idle (24 s living loop with
//          facial animation), Combat_Idle, Bow_Draw/Sheathe, Call_Of_The_Husky,
//          Rain_Of_Arrows, Lunar_Beam (full-body flow animation: hips, spine,
//          legs and neck follow the arms), Chidori_Ultimate, Chidori_Hit_Stun_Fall.
//          Adds eye, mouth and jaw rigs plus 30 facial shape keys on Artemis_Body.
// v5 (Oct 2026) is v3 plus in-place Walk, Run and Stand clips authored on each
// body by tools/avatar-motion/locomotion.mjs (the clips carry their speed in the
// animation extras), the creator's CC_* shape keys (tools/avatar-shapes) and,
// on Artemis, her right upper arm re-skinned to the arm bone.
// They ship with the app (public/models/characters) so a GitHub sync is enough
// to update them — no re-upload through the Base44 editor.
// Versioned file name: a new body must never be served from a cached copy of
// the previous one.
export const V5_MALE_CHARACTER_MODEL_URL = '/models/characters/Getsuga_Tensho_Character_v5.glb';
export const V5_FEMALE_CHARACTER_MODEL_URL = '/models/characters/Artemis_Character_v5.glb';
// Fused Mixamo bodies (tools/avatar-fuse) with the v5 clips baked onto them by
// tools/avatar-motion/retarget-fused.mjs: Idle, Stand, Combat_Idle, Walk, Run,
// Dodge_Left/Right and each body's ability clips. Their ability VFX meshes are
// not part of these files yet, so they stay behind src/lib/fusedCharacterFlag.js.
export const FUSED_MALE_CHARACTER_MODEL_URL = '/models/characters/fused/Male_Fused_v2.glb';
export const FUSED_FEMALE_CHARACTER_MODEL_URL = '/models/characters/fused/Female_Fused_v2.glb';
// Low-poly Eve and Adam (Graphics Low) and the Knight costume bodies: see characterModelDetail.mjs.
export {
  FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, FUSED_MALE_LOW_CHARACTER_MODEL_URL, KNIGHT_COSTUME_MODEL_URLS, characterModelUrlForDetail,
  isCharacterDetailVariant, knightCostumeModelUrl, rigFamilyUrls,
} from './characterModelDetail.mjs';
export { FUSED_CHARACTERS_ENABLED };
export const MALE_CHARACTER_MODEL_URL = FUSED_CHARACTERS_ENABLED ? FUSED_MALE_CHARACTER_MODEL_URL : V5_MALE_CHARACTER_MODEL_URL;
export const FEMALE_CHARACTER_MODEL_URL = FUSED_CHARACTERS_ENABLED ? FUSED_FEMALE_CHARACTER_MODEL_URL : V5_FEMALE_CHARACTER_MODEL_URL;

// Avatar records, Skill Book cards and backend defaults still store the old
// hosted URLs (they are validated identifiers on the server). Every load of
// one of those files is redirected to the new body instead.
const LEGACY_MODEL_FILES = [
  { pattern: /d646be928_Getsuga_Tensho_Character\.glb(?:[?#].*)?$/i, url: MALE_CHARACTER_MODEL_URL },
  { pattern: /96bb872db_Artemis_Character(?:_v2)?\.glb(?:[?#].*)?$/i, url: FEMALE_CHARACTER_MODEL_URL },
  { pattern: /^(?:https?:\/\/[^/]+)?\/getsuga\/Getsuga_Character\.glb(?:[?#].*)?$/i, url: MALE_CHARACTER_MODEL_URL },
  // Previous in-app female body (Sep / early Oct 2026).
  { pattern: /^(?:https?:\/\/[^/]+)?\/models\/characters\/Artemis_Character(?:_v[234])?\.glb(?:[?#].*)?$/i, url: FEMALE_CHARACTER_MODEL_URL },
  // Previous in-app male bodies (Sep / early Oct 2026).
  { pattern: /^(?:https?:\/\/[^/]+)?\/models\/characters\/Getsuga_Tensho_Character(?:_v[234])?\.glb(?:[?#].*)?$/i, url: MALE_CHARACTER_MODEL_URL },
  // The v5 bodies themselves, when the fused bodies replace them.
  ...(FUSED_CHARACTERS_ENABLED ? [
    { pattern: /^(?:https?:\/\/[^/]+)?\/models\/characters\/Artemis_Character_v5\.glb(?:[?#].*)?$/i, url: FEMALE_CHARACTER_MODEL_URL },
    { pattern: /^(?:https?:\/\/[^/]+)?\/models\/characters\/Getsuga_Tensho_Character_v5\.glb(?:[?#].*)?$/i, url: MALE_CHARACTER_MODEL_URL },
  ] : []),
];

export function isFusedCharacterModelUrl(url) {
  const resolved = resolveCharacterModelUrl(url);
  return resolved === FUSED_MALE_CHARACTER_MODEL_URL || resolved === FUSED_FEMALE_CHARACTER_MODEL_URL ||
    resolved === FUSED_MALE_LOW_CHARACTER_MODEL_URL || resolved === FUSED_FEMALE_LOW_CHARACTER_MODEL_URL || Object.values(KNIGHT_COSTUME_MODEL_URLS).includes(resolved);
}

export function resolveCharacterModelUrl(url) {
  const value = String(url || '');
  if (!value) return value;
  const match = LEGACY_MODEL_FILES.find((entry) => entry.pattern.test(value));
  return match ? match.url : value;
}

export function isCharacterModelUrl(url) {
  const resolved = resolveCharacterModelUrl(url);
  return resolved === MALE_CHARACTER_MODEL_URL || resolved === FEMALE_CHARACTER_MODEL_URL;
}

let installed = false;

/**
 * Route every three.js loader that uses the default LoadingManager (GLTFLoader,
 * FBXLoader, TextureLoader… created without a custom manager) through the
 * redirect above. Loaders built with their own manager keep their own
 * modifier; the avatar, dashboard and PvP loaders all use the default one.
 */
export function installCharacterModelOverrides() {
  if (installed) return;
  installed = true;
  const manager = THREE.DefaultLoadingManager;
  const previous = manager.urlModifier;
  manager.setURLModifier((url) => {
    const next = resolveCharacterModelUrl(url);
    return typeof previous === 'function' ? previous(next) : next;
  });
}

installCharacterModelOverrides();

/**
 * Bounds of the character body only. The character GLBs also carry their
 * ability VFX meshes (Artemis' husky, arrows and lunar beam sit metres in front
 * of her at rest, scaled to ~0), which must not affect scaling or centring.
 * Falls back to the whole object when there is no skinned mesh.
 */
export function characterBodyBounds(root) {
  const box = new THREE.Box3();
  if (!root) return box;
  root.updateMatrixWorld(true);
  let skinned = 0;
  root.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    box.expandByObject(node);
    skinned += 1;
  });
  return skinned && !box.isEmpty() ? box : box.setFromObject(root);
}
