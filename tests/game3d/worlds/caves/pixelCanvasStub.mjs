// A 2D canvas stand-in that keeps pixel data (createImageData / putImageData), for the owner's pixel-synthesized
// textures in Node. Drawing calls do nothing.
export function createPixelCanvasStub() {
  const canvas = { width: 0, height: 0, style: {} };
  const ctx = new Proxy({
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (target, key) => (key in target ? target[key] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  canvas.getContext = () => ctx;
  return canvas;
}
