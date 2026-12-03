// A canvas that draws nothing, for building the owner's atlas in Node (its procedural textures
// are only looks). Also hides three's toNonIndexed() notice, which the page's code triggers on
// geometry that is already non-indexed.
const ctx = new Proxy({}, {
  get: (t, k) => {
    if (k in t) return t[k];
    if (k === "createImageData" || k === "getImageData") {
      return (w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w?.width ?? w) * (h ?? w?.height ?? 1) * 4)) });
    }
    if (k === "createLinearGradient" || k === "createRadialGradient") return () => ({ addColorStop() {} });
    if (k === "measureText") return () => ({ width: 10 });
    return () => {};
  },
  set: (t, k, v) => { t[k] = v; return true; },
});

export const atlasCanvasDocument = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }) };

const warn = console.warn;
console.warn = (...args) => { if (!String(args[0]).includes("toNonIndexed")) warn(...args); };
