// On-demand access to the retargeted Unreal Archer and Dagger libraries. Each skeleton-only GLB chunk contains
// up to 50 clips; this module fetches a chunk only when a caller selects one of its clips.
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clipBindsToActor } from './mobilityClipPack.mjs';

export const UNREAL_ANIMATION_PACK_DIR = '/models/animations/unreal-retargeted/';
export const UNREAL_ANIMATION_MANIFEST_URL = `${UNREAL_ANIMATION_PACK_DIR}manifest.json`;

const chunkPromises = new Map();
let manifestPromise = null;

async function fetchManifest() {
  if (!manifestPromise) {
    manifestPromise = globalThis.fetch(UNREAL_ANIMATION_MANIFEST_URL).then((response) => {
      if (!response.ok) throw new Error(`Unreal animation manifest request failed (${response.status})`);
      return response.json();
    }).catch((error) => { manifestPromise = null; throw error; });
  }
  return manifestPromise;
}

async function loadChunk(url) {
  if (!chunkPromises.has(url)) {
    const pending = new GLTFLoader().loadAsync(url).then((gltf) => gltf.animations || []).catch((error) => {
      chunkPromises.delete(url);
      throw error;
    });
    chunkPromises.set(url, pending);
  }
  return chunkPromises.get(url);
}

/** Returns the manifest entries for a fused body and source pack without downloading animation chunks. */
export function unrealAnimationPackEntries(manifest, rigId, pack) {
  const body = manifest?.version === 1 ? manifest.bodies?.[rigId] : null;
  const source = body?.packs?.[pack];
  if (!source || !Array.isArray(source.chunks)) return [];
  return source.chunks.flatMap((chunk) => Array.isArray(chunk.clips)
    ? chunk.clips.map((clip) => ({ ...clip, file: chunk.file,
      url: typeof chunk.url === 'string' && chunk.url ? chunk.url : `${UNREAL_ANIMATION_PACK_DIR}${chunk.file}` }))
    : []);
}

/** Loads one retargeted clip by its manifest name and verifies every track binds to the target actor. */
export async function loadUnrealAnimation(target, pack, name, { readManifest = fetchManifest, loadAnimations = loadChunk } = {}) {
  const rigId = target?.userData?.rigId;
  if (!rigId || !['Archer', 'Dagger'].includes(pack) || typeof name !== 'string') return null;
  try {
    const manifest = await readManifest();
    const entry = unrealAnimationPackEntries(manifest, rigId, pack).find((item) => item.name === name);
    if (!entry) return null;
    const animations = await loadAnimations(entry.url);
    const clip = animations.find((item) => item.name === entry.name);
    if (!clip || !clipBindsToActor(clip, target)) return null;
    clip.userData = { ...(clip.userData || {}), unrealAnimationPack: pack, sourcePath: entry.sourcePath, url: entry.url };
    return clip;
  } catch (error) {
    globalThis.console.warn(`Unreal ${pack} animation ${name} unavailable:`, error?.message || error);
    return null;
  }
}

/** Lists available animation names and timing; no GLB chunks are downloaded. */
export async function listUnrealAnimations(target, pack, { readManifest = fetchManifest } = {}) {
  const rigId = target?.userData?.rigId;
  if (!rigId || !['Archer', 'Dagger'].includes(pack)) return [];
  try {
    return unrealAnimationPackEntries(await readManifest(), rigId, pack);
  } catch (error) {
    globalThis.console.warn(`Unreal ${pack} animation manifest unavailable:`, error?.message || error);
    return [];
  }
}
