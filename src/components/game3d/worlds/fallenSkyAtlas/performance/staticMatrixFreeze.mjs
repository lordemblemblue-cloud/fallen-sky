// Static matrices for the atlas (owner 2026-12-05, optimization, speed first). three (0.171) recomposes the matrix of
// every object with matrixAutoUpdate on every render (scene.updateMatrixWorld), and multiplies its world matrix: on
// the atlas that is ~11,000 objects that never move, every frame (~2 ms in Node, more in a browser).
//
// Here every object under the atlas root is frozen (matrixAutoUpdate = false, its matrix as built), except what the
// page's own animate() moves (rotators, seals, clouds, vortex ribbons and motes, the water) and the Moon Sanctum
// (the dragon arena moves it). A frozen object's children still follow a moving parent (three passes the parent's
// change down). And because other code may move something later, a watchdog compares a slice of the frozen objects'
// position, rotation and scale each frame with what they were frozen at: one that has moved is unfrozen for good
// (within about half a second at 60 fps), so nothing can be left stuck where it was.
export const STATIC_FREEZE = Object.freeze({ watchPerFrame: 320 });

export function freezeStaticMatrices(THREE, world, { cfg = STATIC_FREEZE } = {}) {
  const root = world?.root;
  if (!root) return { stats: { frozen: 0 }, watch: () => 0, unfreezeAll() {} };
  const live = new Set();
  const keepLive = (o) => { if (o) live.add(o); };
  (world.animatedRotators || []).forEach((r) => keepLive(r.mesh));
  (world.animatedSeals || []).forEach(keepLive);
  (world.skyClouds || []).forEach((c) => keepLive(c.mesh));
  for (const v of world.activeVortices || []) {
    (v.ribbons || []).forEach((r) => keepLive(r.mesh));
    keepLive(v.baseRing);
    (v.motes || []).forEach((m) => keepLive(m.mesh));
  }
  keepLive(world.waterMesh);
  keepLive(world.moonSanctum?.root);
  const liveSubtree = new Set();
  world.moonSanctum?.root?.traverse?.((o) => liveSubtree.add(o)); // the sanctum's own update moves its parts
  root.updateMatrixWorld(true);
  const frozen = [];
  root.traverse((o) => {
    // (the root too: an object that recomposes its matrix marks its whole subtree for new world matrices)
    if (live.has(o) || liveSubtree.has(o) || !o.matrixAutoUpdate) return;
    o.updateMatrix();
    o.matrixAutoUpdate = false;
    frozen.push(o);
  });
  // what each was frozen at: position (3), quaternion (4), scale (3)
  const snap = new Float64Array(frozen.length * 10);
  const store = (o, i) => {
    const k = i * 10, p = o.position, q = o.quaternion, s = o.scale;
    snap[k] = p.x; snap[k + 1] = p.y; snap[k + 2] = p.z;
    snap[k + 3] = q.x; snap[k + 4] = q.y; snap[k + 5] = q.z; snap[k + 6] = q.w;
    snap[k + 7] = s.x; snap[k + 8] = s.y; snap[k + 9] = s.z;
  };
  frozen.forEach(store);
  const thawed = new Uint8Array(frozen.length);
  let cursor = 0, unfrozen = 0;
  const stats = { frozen: frozen.length, live: live.size + liveSubtree.size };
  return {
    stats,
    get unfrozen() { return unfrozen; },
    /** Check the next slice of frozen objects; returns how many were unfrozen now. Call once a frame. */
    watch() {
      if (!frozen.length) return 0;
      let count = 0;
      for (let n = Math.min(cfg.watchPerFrame, frozen.length); n > 0; n--) {
        const i = cursor;
        cursor = (cursor + 1) % frozen.length;
        if (thawed[i]) continue;
        const o = frozen[i], k = i * 10, p = o.position, q = o.quaternion, s = o.scale;
        if (snap[k] !== p.x || snap[k + 1] !== p.y || snap[k + 2] !== p.z ||
            snap[k + 3] !== q.x || snap[k + 4] !== q.y || snap[k + 5] !== q.z || snap[k + 6] !== q.w ||
            snap[k + 7] !== s.x || snap[k + 8] !== s.y || snap[k + 9] !== s.z || o.matrixAutoUpdate) {
          thawed[i] = 1; o.matrixAutoUpdate = true; o.matrixWorldNeedsUpdate = true;
          unfrozen++; count++;
        }
      }
      return count;
    },
    /** Every frozen object back to three's default (the atlas's dispose, a debugging switch). */
    unfreezeAll() {
      frozen.forEach((o, i) => { if (!thawed[i]) { thawed[i] = 1; o.matrixAutoUpdate = true; o.matrixWorldNeedsUpdate = true; } });
    },
  };
}
