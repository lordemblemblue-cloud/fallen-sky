// Texture size cap for models that are never seen up close at full screen (owner 2026-12-05: "if you look at some of
// the textures ... adjust it to where everything can run smoothly"). The story characters and the mounts ship 2048 x
// 2048 textures (about 21 MB each on the graphics card with mipmaps, uploaded the first frame the model is drawn: a
// hitch). Capped at 1024 they take a quarter of that and upload four times faster; at the size they are seen in the
// game the picture is the same. The player's own character, its gear and its weapons are not touched.
export const TEXTURE_CAP = Object.freeze({ max: 1024 });

const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'specularMap'];

/** The size a `w` x `h` image is drawn at under `max` (aspect kept), or null when it already fits. */
export function cappedSize(w, h, max = TEXTURE_CAP.max) {
  if (!(w > 0) || !(h > 0) || Math.max(w, h) <= max) return null;
  const k = max / Math.max(w, h);
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/**
 * Draw every texture image under `root` larger than `max` into a smaller canvas (each texture once). `createCanvas`
 * makes a 2D canvas (the browser's document by default). Returns how many textures were made smaller.
 */
export function capObjectTextures(root, {
  max = TEXTURE_CAP.max,
  createCanvas = (w, h) => Object.assign(globalThis.document.createElement('canvas'), { width: w, height: h }),
} = {}) {
  if (!root?.traverse || typeof globalThis.document === 'undefined' && !createCanvas) return 0;
  const done = new Set();
  let capped = 0;
  root.traverse((o) => {
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const slot of SLOTS) {
        const t = m[slot];
        if (!t?.isTexture || done.has(t)) continue;
        done.add(t);
        const img = t.image;
        const size = cappedSize(img?.width, img?.height, max);
        if (!size || t.isCompressedTexture || t.isDataTexture) continue;
        try {
          const canvas = createCanvas(size.width, size.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.drawImage(img, 0, 0, size.width, size.height);
          img.close?.(); // an ImageBitmap's memory goes back at once
          t.image = canvas;
          t.needsUpdate = true;
          capped++;
        } catch { /* a texture that cannot be redrawn keeps its size */ }
      }
    }
  });
  return capped;
}
