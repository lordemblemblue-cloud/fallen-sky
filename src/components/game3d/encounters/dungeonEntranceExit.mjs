// The way out of a dungeon by its entrance (owner, 2026-12-05: "make sure that you're able to exit the dungeon as well.
// The same way you came in, it should be the same way you'll be able to leave"). Where the player arrives in a vortex
// dungeon or a raid stands a pillar of light: walk back into it, or press E beside it, and the game takes the player
// out exactly as the dungeon's own exit does (GameWorld3D's game3dPortalTravel). The dungeons' other exits stay.
//
// It arms only once the player has walked `arm` metres away from it, so arriving on it never sends them straight back;
// E works at any time.
import { entranceExitFor } from './dungeonBossRoster.mjs';

export const ENTRANCE_EXIT_LOOK = Object.freeze({
  color: 0x7fe6ff, core: 0xffffff, columnHeight: 7, height: 3.5,
});

/**
 * `spec`: { x, z, radius, arm, height?, label, y?, lift? } (`lift`: the drawn floor above the walkable one). `groundAt(x, z, feet)` places it on the floor (`y` overrides).
 * Returns { at, spec, armed, canExit(p), near(p), label, update(dt, p), dispose() }.
 */
export function createDungeonEntranceExit(THREE, scene, spec, { groundAt = () => null } = {}) {
  if (!spec || !THREE || !scene) return null;
  const g = Number.isFinite(spec.y) ? spec.y : groundAt(spec.x, spec.z);
  const at = { x: spec.x, y: Number.isFinite(g) ? g : 0, z: spec.z };
  const radius = spec.radius ?? 2;
  const reachY = spec.height ?? ENTRANCE_EXIT_LOOK.height;
  let armed = false;
  let time = 0;

  const root = new THREE.Group();
  root.name = 'Dungeon entrance exit';
  root.position.set(at.x, at.y + (Number(spec.lift) || 0), at.z); // drawn on the floor the player sees
  const geos = [], mats = [];
  const part = (geo, opts) => {
    const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...opts });
    const mesh = new THREE.Mesh(geo, m);
    mesh.raycast = () => {}; // light, not a wall or a floor
    mesh.renderOrder = 5; // after the dungeon's own see-through parts (the sand-fall it stands in)
    geos.push(geo); mats.push(m);
    root.add(mesh);
    return mesh;
  };
  const ring = part(new THREE.RingGeometry(radius - 0.12, radius, 64).rotateX(-Math.PI / 2), { color: ENTRANCE_EXIT_LOOK.color, opacity: 0.9 });
  ring.position.y = 0.06;
  const disc = part(new THREE.CircleGeometry(radius - 0.12, 48).rotateX(-Math.PI / 2), { color: ENTRANCE_EXIT_LOOK.color, opacity: 0.22 });
  disc.position.y = 0.05;
  const column = part(new THREE.CylinderGeometry(radius * 0.92, radius, ENTRANCE_EXIT_LOOK.columnHeight, 40, 1, true),
    { color: ENTRANCE_EXIT_LOOK.color, opacity: 0.16 });
  column.position.y = ENTRANCE_EXIT_LOOK.columnHeight / 2;
  const core = part(new THREE.CylinderGeometry(radius * 0.25, radius * 0.4, ENTRANCE_EXIT_LOOK.columnHeight, 24, 1, true),
    { color: ENTRANCE_EXIT_LOOK.core, opacity: 0.12 });
  core.position.y = ENTRANCE_EXIT_LOOK.columnHeight / 2;
  const runes = part(new THREE.RingGeometry(radius * 0.55, radius * 0.62, 6).rotateX(-Math.PI / 2), { color: ENTRANCE_EXIT_LOOK.core, opacity: 0.6 });
  runes.position.y = 0.07;
  scene.add(root);

  const flat = (p) => (p && Number.isFinite(p.x) && Number.isFinite(p.z) ? Math.hypot(p.x - at.x, p.z - at.z) : Infinity);
  const level = (p) => !Number.isFinite(p?.y) || Math.abs(p.y - at.y) <= reachY;

  return {
    at, spec, label: spec.label || 'Leave the way you came in',
    get armed() { return armed; },
    /** Walked back into the light, after having walked away from it. */
    canExit: (p) => armed && flat(p) <= radius && level(p),
    /** Close enough for E (and its hint). */
    near: (p) => flat(p) <= radius + 1.5 && level(p),
    update(dt, p) {
      time += Math.max(0, Math.min(0.1, Number(dt) || 0));
      if (!armed && flat(p) >= (spec.arm ?? radius + 3)) armed = true;
      runes.rotation.y = time * 0.6;
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
      column.material.opacity = (armed ? 0.2 : 0.12) + pulse * 0.1;
      disc.material.opacity = (armed ? 0.3 : 0.18) + pulse * 0.12;
    },
    dispose() {
      scene.remove(root);
      geos.forEach((geo) => geo.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

/** The region's entrance exit (dungeonBossRoster DUNGEON_ENTRANCE_EXITS), or null where there is none. */
export function createEntranceExitFor(THREE, scene, region, dungeon) {
  const spec = entranceExitFor(region);
  if (!spec || !dungeon) return null;
  // the grotto's pool: on its water, not its bed
  const withWater = Number.isFinite(dungeon.waterLevel) && !Number.isFinite(spec.y)
    ? { ...spec, y: Math.max(dungeon.waterLevel, dungeon.groundAt?.(spec.x, spec.z, dungeon.entry?.y ?? 999) ?? -Infinity) } : spec;
  // the floor at the height the player arrives at (a cave entrance 3.6 m up is not the floor under it)
  const arrival = Number.isFinite(dungeon.entry?.y) ? dungeon.entry.y + 1 : 999;
  return createDungeonEntranceExit(THREE, scene, withWater, { groundAt: (x, z) => dungeon.groundAt?.(x, z, arrival) });
}
