// The atlas's point lights as a fixed pool (owner 2026-12-05: "double down on the optimization ... 60 FPS, the 120 as
// well"). The built atlas has 27 point lights (20 at map sites, 3 at the Moon Sanctum, 4 garden lanterns). In three's
// forward renderer every lit surface evaluates EVERY point light for every pixel, and the garden's lanterns were
// switched on and off by hiding them, which changes the light count and recompiles every lit material's shader (a
// hitch each time).
//
// Here the original lights leave the scene graph (their owners still set their colour, intensity, position and
// visibility: nothing in the page or the landscaping changes), and a fixed pool of POOL_SIZE real lights, always
// present, takes the place of the nearest ones each frame: their colour, intensity, reach, decay and world position are
// copied over. Unused pool lights sit at intensity 0. The light count never changes again, so nothing recompiles, and a
// pixel evaluates POOL_SIZE point lights instead of 27. A light whose own parents are hidden (a far site, the Moon
// Sanctum away from the player, the map in the cave or a dragon fight) is not lit.
export const ATLAS_LIGHT_POOL = Object.freeze({ size: 8, margin: 40 });

const visibleChain = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; };

export function installAtlasLightPool(THREE, world, holder, cfg = ATLAS_LIGHT_POOL) {
  const root = world?.root;
  if (!root || !holder) return null;
  root.updateMatrixWorld(true);
  const sources = [];
  root.traverse((o) => { if (o.isPointLight && !o.castShadow) sources.push(o); });
  if (!sources.length) return null;
  const entries = sources.map((light) => ({ light, home: light.parent }));
  for (const e of entries) e.light.removeFromParent();
  const pool = Array.from({ length: cfg.size }, (_, i) => {
    const l = new THREE.PointLight(0xffffff, 0, 10, 2);
    l.name = `atlas-light-pool-${i}`;
    l.castShadow = false;
    holder.add(l);
    return l;
  });
  const at = new THREE.Vector3();
  const lit = [];
  return {
    pool, sources: entries.length,
    /** Each frame: the nearest lit sources to `eye` (the camera) drive the pool. Returns how many are lit. */
    update(eye) {
      if (!eye) return 0;
      lit.length = 0;
      for (const e of entries) {
        const l = e.light;
        if (!l.visible || !(l.intensity > 0) || !e.home || !visibleChain(e.home)) continue;
        at.copy(l.position).applyMatrix4(e.home.matrixWorld);
        const reach = l.distance > 0 ? l.distance : 60;
        const d = at.distanceTo(eye) - reach;
        if (d > cfg.margin + reach * 2) continue;
        lit.push({ e, d, x: at.x, y: at.y, z: at.z });
      }
      lit.sort((a, b) => a.d - b.d);
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i], s = lit[i];
        if (!s) { p.intensity = 0; continue; }
        const l = s.e.light;
        p.position.set(s.x, s.y, s.z);
        if (holder.parent) holder.worldToLocal(p.position); // (the holder is the map's parent: normally at the origin)
        p.color.copy(l.color);
        p.intensity = l.intensity;
        p.distance = l.distance;
        p.decay = l.decay;
      }
      return Math.min(lit.length, pool.length);
    },
    dispose() { for (const p of pool) { p.removeFromParent(); p.dispose?.(); } },
  };
}
