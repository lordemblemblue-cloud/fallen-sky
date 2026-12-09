// three's WebGLRenderer.compileAsync() keeps the materials it prepared in a Set and
// polls them every 10 ms until each one's program reports ready. When a material is
// disposed while that poll is pending (a streamed area unloading, an enemy or prop
// removed mid-warmup, the creator stage closing), three drops its properties entry;
// the timer then reads `currentProgram` of a fresh entry and throws
// "Cannot read properties of undefined (reading 'isReady')" from an uncaught timer.
// This builds the same programs with renderer.compile() and polls them here, treating
// a disposed material as ready, so an unload during compilation cannot throw.
export function compileAsyncSafe(renderer, scene, camera, targetScene = null) {
  const canPoll = renderer && typeof renderer.compile === 'function' && !renderer.isWebGPURenderer
    && typeof renderer.properties?.get === 'function';
  if (!canPoll) {
    if (typeof renderer?.compileAsync !== 'function') return Promise.resolve(false);
    return Promise.resolve(renderer.compileAsync(scene, camera, targetScene)).then(() => true, () => false);
  }
  let materials;
  try {
    materials = renderer.compile(scene, camera, targetScene);
  } catch {
    return Promise.resolve(false);
  }
  if (!materials || typeof materials.forEach !== 'function') return Promise.resolve(true);
  return new Promise((resolve) => {
    const check = () => {
      materials.forEach((material) => {
        const program = renderer.properties.get(material)?.currentProgram;
        if (!program || typeof program.isReady !== 'function' || program.isReady()) materials.delete(material);
      });
      if (materials.size === 0) { resolve(true); return; }
      setTimeout(check, 10);
    };
    check();
  });
}