// A source-only GitHub sync can omit public/*.glb. These app assets are byte-for-byte
// copies of the light world models. Saved URLs never select a host or a fallback rig.
import {
  FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, FUSED_MALE_LOW_CHARACTER_MODEL_URL,
  KNIGHT_COSTUME_MODEL_URLS,
} from './characterModelDetail.mjs';

const media = 'https://media.base44.com/files/public/6af625cd654fa5b8954442ce/';
const copies = new Map([
  [FUSED_FEMALE_LOW_CHARACTER_MODEL_URL, '5938cdd29a20114b248bd4ce6aaca1f1_Female_Fused_v2_low.glb'],
  [FUSED_MALE_LOW_CHARACTER_MODEL_URL, 'af01a9394d2ad460440ddb5b8815b271_Male_Fused_v2_low.glb'],
  [KNIGHT_COSTUME_MODEL_URLS.female, 'faa4e38db3c765d3f868a7b4d98ab956_Knight_Female_low.glb'],
  [KNIGHT_COSTUME_MODEL_URLS.male, 'bb33bb67f5a6ba42dd90b113e82fde49_Knight_Male_low.glb'],
]);

export function lightBodySources(url, hostname = globalThis.location?.hostname) {
  const copy = copies.get(url);
  if (!copy) return null;
  const hosted = media + copy;
  return hostname?.endsWith('.base44.app') ? [hosted, url] : [url, hosted];
}

// Keep the canonical path as the identity for entry, live swaps, armor and clips.
// A failed or invalid mirror cannot silently upgrade Low to a full-detail body.
export async function loadLightWorldBody(sources, rigId, load, dispose) {
  let failure;
  for (const source of sources) {
    try {
      const gltf = await load(source);
      if (!gltf?.scene || gltf.parser?.json?.extras?.rigId !== rigId ||
          !gltf.animations?.some(clip => clip.name === 'Idle')) {
        if (gltf?.scene) dispose(gltf.scene);
        throw new Error('Invalid player rig or missing Idle clip.');
      }
      return gltf;
    } catch (error) {
      failure = error;
    }
  }
  throw new Error('Could not load the lightweight character. Retry or check Graphics.', {cause:failure});
}
