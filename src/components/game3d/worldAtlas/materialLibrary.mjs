// The shared material library (MAP01 owns it). Map packages acquire materials by kind and release them in dispose();
// the last release frees the material, and the atlas textures go with the last material that uses them.
// Materials are plain MeshStandardMaterial / MeshBasicMaterial: three r171's WebGPURenderer turns them into node
// materials itself (the game's own renderer path, src/lib/webgpuSceneRenderer.js), and the classic WebGL renderer draws
// them as they are, so the WebGL fallback needs nothing else. No custom shaders, no displacement or parallax (book p.3).
//
// Never black (book p.3): the atlas kinds start on an 8 x 8 palette texture (one pixel per slot, made in memory) and swap
// to the baked atlas PNG once it has loaded; if the PNG never loads the palette stays, so every surface keeps its colour.
import { BIOME_ATLAS, BIOME_SLOTS, hexToRgb, biomeSlot } from './biomeAtlas.mjs';
import { createRefCache } from './refCache.mjs';

export const MATERIAL_KINDS = Object.freeze({
  terrain: 'faceted ground with per-vertex biome colour (soil, grass, rock, ash); no texture',
  atlas: 'opaque faceted surfaces UV-mapped into atlas slots',
  'atlas-double': 'atlas, both sides drawn (opaque tuft blades and foliage clumps; no blending)',
  'atlas-metal': 'atlas with metal response (iron, bronze, brass, silver slots)',
  water: 'sparse translucent water surface (its collision is separate)',
  'water-contaminated': 'the contaminated water variant',
  'emissive-lunar': 'restrained silver-blue lunar marks',
  'emissive-amber': 'lanterns, embers, forge glow',
  'emissive-red': 'red fracture strips',
  collision: 'never drawn: collision and navigation proxies',
});

/** The 8 x 8 palette (RGBA bytes, row 0 at the top as in the atlas image). */
export function paletteBytes() {
  const data = new Uint8Array(BIOME_ATLAS.columns * BIOME_ATLAS.rows * 4);
  for (const slot of BIOME_SLOTS) {
    const [r, g, b] = hexToRgb(slot.hex);
    // DataTexture rows run bottom-up (flipY does not apply to DataTexture): row 0 of the atlas is the last row here
    const y = BIOME_ATLAS.rows - 1 - slot.row;
    const o = (y * BIOME_ATLAS.columns + slot.column) * 4;
    data[o] = Math.round(r * 255); data[o + 1] = Math.round(g * 255); data[o + 2] = Math.round(b * 255); data[o + 3] = 255;
  }
  return data;
}

/**
 * @param THREE the three module (scene objects; the same instance the host renders with)
 * @param options.loadTexture (url) => Promise<THREE.Texture>, the browser's loader; omit to stay on the palette
 * @param options.atlasSize 1024 (default) or 512 (mobile/low)
 * @param options.anisotropy texture anisotropy (default 4, the Lunar Vault appendix's modest target)
 */
export function createMaterialLibrary(THREE, { loadTexture = null, atlasSize = BIOME_ATLAS.size, anisotropy = 4 } = {}) {
  let atlasState = { status: 'palette', error: null, url: BIOME_ATLAS.files[atlasSize] || BIOME_ATLAS.files[1024] };
  const atlasUsers = new Set();

  const textures = createRefCache({
    create(key) {
      if (key === 'palette') {
        const t = new THREE.DataTexture(paletteBytes(), BIOME_ATLAS.columns, BIOME_ATLAS.rows, THREE.RGBAFormat);
        t.colorSpace = THREE.SRGBColorSpace;
        t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        t.name = 'fallen-sky-biome-palette';
        t.needsUpdate = true;
        return t;
      }
      return null;
    },
    destroy(texture) { texture?.dispose?.(); },
  });
  let atlasTexture = null; // the loaded PNG, shared by every atlas material

  function startAtlasLoad() {
    if (!loadTexture || atlasState.status !== 'palette') return;
    atlasState = { ...atlasState, status: 'loading' };
    Promise.resolve().then(() => loadTexture(atlasState.url)).then((texture) => {
      if (!atlasUsers.size) { texture?.dispose?.(); atlasState = { ...atlasState, status: 'palette' }; return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = anisotropy;
      texture.name = 'fallen-sky-biome-atlas';
      texture.needsUpdate = true;
      atlasTexture = texture;
      for (const material of atlasUsers) { material.map = texture; material.needsUpdate = true; }
      atlasState = { ...atlasState, status: 'loaded' };
    }, (error) => {
      atlasState = { ...atlasState, status: 'failed', error: String(error?.message || error) };
    });
  }

  const color = (slotId) => new THREE.Color(biomeSlot(slotId).hex); // THREE.Color(hex) converts sRGB to linear

  const materials = createRefCache({
    create(kind) {
      let m;
      switch (kind) {
        case 'terrain':
          m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.96, metalness: 0 });
          break;
        case 'atlas':
        case 'atlas-double':
        case 'atlas-metal': {
          const map = atlasTexture || textures.acquire('palette');
          m = new THREE.MeshStandardMaterial({
            map, flatShading: true, roughness: kind === 'atlas-metal' ? 0.5 : 0.9, metalness: kind === 'atlas-metal' ? 0.6 : 0,
            side: kind === 'atlas-double' ? THREE.DoubleSide : THREE.FrontSide,
          });
          m.userData.usesPalette = !atlasTexture;
          atlasUsers.add(m);
          startAtlasLoad();
          break;
        }
        case 'water':
        case 'water-contaminated':
          m = new THREE.MeshStandardMaterial({
            color: color(kind === 'water' ? 'water_clear' : 'water_contaminated'), roughness: 0.18, metalness: 0,
            transparent: true, opacity: 0.8, depthWrite: false,
          });
          break;
        case 'emissive-lunar':
        case 'emissive-amber':
        case 'emissive-red': {
          const slot = { 'emissive-lunar': 'emissive_lunar_silver', 'emissive-amber': 'emissive_warm_amber', 'emissive-red': 'emissive_red_fracture' }[kind];
          m = new THREE.MeshStandardMaterial({ color: color(slot), emissive: color(slot), emissiveIntensity: 1.1, roughness: 0.6, metalness: 0 });
          break;
        }
        case 'collision':
          m = new THREE.MeshBasicMaterial({ visible: false });
          break;
        default:
          throw new Error(`material library has no kind ${kind}; kinds: ${Object.keys(MATERIAL_KINDS).join(', ')}`);
      }
      m.name = `fallen-sky-${kind}`;
      m.userData.libraryKind = kind;
      return m;
    },
    destroy(m) {
      if (atlasUsers.delete(m)) {
        if (m.userData.usesPalette) textures.release('palette');
        if (!atlasUsers.size) {
          // the last atlas material is gone: free the PNG (a load still in flight is dropped when it lands)
          atlasTexture?.dispose?.();
          atlasTexture = null;
          if (atlasState.status === 'loaded') atlasState = { ...atlasState, status: 'palette' };
        }
      }
      m.dispose();
    },
  });

  return {
    acquire: (kind) => materials.acquire(kind),
    release: (kind) => materials.release(kind),
    refs: (kind) => materials.refs(kind),
    kinds: () => materials.keys(),
    atlasStatus: () => ({ ...atlasState }),
    stats() {
      const out = {};
      for (const kind of materials.keys()) out[kind] = materials.refs(kind);
      return { materials: out, textures: (atlasTexture ? 1 : 0) + textures.size, atlas: atlasState.status };
    },
    dispose() { materials.clear(); textures.clear(); atlasTexture?.dispose?.(); atlasTexture = null; },
  };
}
