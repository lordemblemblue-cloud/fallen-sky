// The owner's storm page's procedural textures, as written: the domain-warped FBM smoke-plume
// texture (three seeds) and the soft round mote. `doc` is the canvas factory (the browser's
// document by default; tests pass a stub).

export function hash2D(ix, iy, seed = 1) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2D(x, y, seed = 1) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2D(x, y, octaves = 4, seed = 1) {
  let val = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, y * freq, seed + i * 37);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return val / norm;
}

/** The page's createSandSmokeTexture(seed): 256 px, domain-warped FBM cloud in a soft radial mask. */
export function createSandSmokeTexture(THREE, seed = 17, doc = globalThis.document) {
  const size = 256;
  const canvas = doc.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const dx = (u - 0.5) * 2;
      const dy = (v - 0.5) * 2;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Domain-warped FBM for billowing smoke-like clouds
      const warpX = fbm2D(u * 4.5, v * 4.5, 3, seed) * 0.45;
      const warpY = fbm2D(u * 4.5 + 5.2, v * 4.5 + 1.3, 3, seed + 11) * 0.45;
      const cloud = fbm2D((u + warpX) * 5.0, (v + warpY) * 5.0, 4, seed + 29);

      const radialMask = Math.max(0, 1 - Math.pow(dist, 1.85));
      const alpha = Math.max(0, Math.min(1, radialMask * (0.35 + cloud * 0.85)));

      const shade = Math.round(215 + cloud * 40);
      const idx = (y * size + x) * 4;
      img.data[idx] = shade;
      img.data[idx + 1] = shade;
      img.data[idx + 2] = shade;
      img.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The page's createSandMoteTexture(): 64 px soft white dot. */
export function createSandMoteTexture(THREE, doc = globalThis.document) {
  const size = 64;
  const canvas = doc.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.45, "rgba(255, 255, 255, 0.72)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
