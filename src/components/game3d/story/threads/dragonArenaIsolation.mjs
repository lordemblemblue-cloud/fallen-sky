// A dragon fight loads only its arena (owner, 2026-12-05: "When you're inside that quest, I want the entire map to
// unload, and the only thing that should be loaded is the altar ... put a shade or shadow around that entire altar
// area ... I also want you to do this for other types of quests that require you to fight this dragon").
//
// While the player is in a story dragon's arena during its fight, the whole atlas map stops drawing: its root is
// hidden (terrain, roads, towns, forests, sky lands, water). What draws instead, at the scene's top level:
//  - the ground and roads of the arena only (a slice of the atlas terrain, isolatedZones/zonePolicy.mjs),
//  - the altar: the Moon Sanctum when the arena is at it (moved out of the hidden root while the fight lasts),
//  - the shade: a dark wall around the arena, fading upward, and dark ground out to the horizon.
// Nothing is rebuilt or moved for good: the player walks on the same collision, the story's actors keep their
// places, and leaving the arena (or the fight ending) shows the map again exactly as it was.
import { sliceAtlasMesh } from '../../worlds/fallenSkyAtlas/isolatedZones/zonePolicy.mjs';

export const DRAGON_ARENA = Object.freeze({
  radius: 46, // the shade's wall: the fight's leash (40 m) and a little more
  groundMargin: 14, // arena ground kept beyond the wall
  enterWithin: 46, // the player this close to a fighting dragon's arena: the arena is all that loads
  leaveBeyond: 64, // and this far out again: the map comes back
  wallHeight: 70,
  shade: 0x05060a,
  wallOpacity: 0.92, // at the foot of the wall; it fades to nothing at the top
  groundOpacity: 0.97,
  altarWithin: 60, // an altar (the Moon Sanctum) this close to the arena's centre is kept
});

/** The shade's wall: an open cylinder whose colour carries its opacity (dark at the ground, clear at the top). */
function buildShade(THREE, radius, height, groundY) {
  const group = new THREE.Group();
  group.name = 'Dragon arena shade';
  const wallGeo = new THREE.CylinderGeometry(radius, radius, height, 72, 6, true);
  const pos = wallGeo.attributes.position;
  const rgba = new Float32Array(pos.count * 4);
  const c = new THREE.Color(DRAGON_ARENA.shade);
  for (let i = 0; i < pos.count; i++) {
    const up = (pos.getY(i) + height / 2) / height; // 0 at the foot, 1 at the top
    rgba.set([c.r, c.g, c.b, DRAGON_ARENA.wallOpacity * Math.pow(1 - up, 1.6)], i * 4);
  }
  wallGeo.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  const wallMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = groundY + height / 2 - 4;
  wall.renderOrder = 2;
  wall.raycast = () => {}; // never a camera or ground collider
  group.add(wall);
  // dark ground from the wall to the horizon, a little under the arena ground
  const floorGeo = new THREE.RingGeometry(radius - 2, radius + 900, 72, 1);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshBasicMaterial({ color: DRAGON_ARENA.shade, transparent: true, opacity: DRAGON_ARENA.groundOpacity, depthWrite: true, fog: false });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = groundY - 1.2;
  floor.raycast = () => {};
  group.add(floor);
  group.userData.dispose = () => { wallGeo.dispose(); wallMat.dispose(); floorGeo.dispose(); floorMat.dispose(); };
  return group;
}

/**
 * `world`: the atlas runtime's world (ownerAtlasWorld: root, terrainMesh, roadForge or compactedRoadSegments,
 * moonSanctum, getTerrainHeight). `scene`: where the arena is drawn while the map is hidden.
 */
export function createDragonArenaIsolation({ THREE, scene, world, groundAt = null } = {}) {
  let active = null; // { id, center, kit, moved: [[object, parent]], rootWasVisible }
  const heightAt = (x, z) => {
    const y = groundAt?.(x, z) ?? world?.getTerrainHeight?.(x, z);
    return Number.isFinite(y) ? y : 0;
  };

  function sliceGround(center) {
    const r = DRAGON_ARENA.radius + DRAGON_ARENA.groundMargin;
    const bounds = { minX: center.x - r, maxX: center.x + r, minZ: center.z - r, maxZ: center.z + r };
    const sources = [world?.terrainMesh, ...(world?.roadForge?.floors ?? world?.compactedRoadSegments ?? [])].filter(Boolean);
    const out = [];
    for (const source of sources) {
      try {
        source.updateWorldMatrix?.(true, false);
        const mesh = sliceAtlasMesh(THREE, source, bounds);
        if (!mesh.geometry.index?.count) { mesh.geometry.dispose(); continue; }
        // the slice is drawn at the top of the scene: give it the source's full world placement
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(source.matrixWorld);
        mesh.raycast = () => {}; // the walking surface stays the atlas's own collision
        if (source.onBeforeRender && source === world.terrainMesh) mesh.onBeforeRender = source.onBeforeRender;
        out.push(mesh);
      } catch { /* a surface that cannot be sliced is simply not drawn */ }
    }
    return out;
  }

  function enter(id, center) {
    if (active?.id === id) return false;
    if (active) leave();
    const root = world?.root;
    if (!root || !scene) return false;
    const kit = new THREE.Group();
    kit.name = `Dragon arena ${id}`;
    const groundY = heightAt(center.x, center.z);
    for (const mesh of sliceGround(center)) kit.add(mesh);
    // the shade, centred on the arena (its parts carry their own heights)
    const shade = buildShade(THREE, DRAGON_ARENA.radius, DRAGON_ARENA.wallHeight, groundY);
    shade.position.set(center.x, 0, center.z);
    kit.add(shade);
    const moved = [];
    const sanctum = world.moonSanctum?.root;
    const site = world.moonSanctum?.site;
    if (sanctum?.parent && site && Math.hypot(site.x - center.x, site.z - center.z) <= DRAGON_ARENA.altarWithin) {
      moved.push([sanctum, sanctum.parent]);
      kit.attach(sanctum); // keeps its place in the world
    }
    scene.add(kit);
    const rootWasVisible = root.visible;
    root.visible = false;
    active = { id, center: { x: center.x, z: center.z }, kit, moved, rootWasVisible };
    return true;
  }

  function leave() {
    if (!active) return false;
    const { kit, moved, rootWasVisible } = active;
    for (const [object, parent] of moved) parent.attach(object);
    if (world?.root) world.root.visible = rootWasVisible;
    kit.removeFromParent();
    kit.traverse((o) => {
      if (o.userData?.dispose) o.userData.dispose();
      else if (o.isMesh && o.geometry && !o.userData?.keep) o.geometry.dispose(); // the slices' own geometry only
    });
    active = null;
    return true;
  }

  /**
   * Each frame: `arenas` = the fighting dragons' arenas [{ id, center:{x,z} }], `player` = {x,z}.
   * The nearest arena the player is in loads alone; outside every arena (with a margin) the map is back.
   */
  function update(arenas, player) {
    if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return active?.id ?? null;
    const list = Array.isArray(arenas) ? arenas : [];
    if (active) {
      const still = list.find((a) => a.id === active.id);
      if (still && Math.hypot(player.x - active.center.x, player.z - active.center.z) <= DRAGON_ARENA.leaveBeyond) return active.id;
      leave();
    }
    let best = null;
    for (const a of list) {
      const d = Math.hypot(player.x - a.center.x, player.z - a.center.z);
      if (d <= DRAGON_ARENA.enterWithin && (!best || d < best.d)) best = { a, d };
    }
    if (best) enter(best.a.id, best.a.center);
    return active?.id ?? null;
  }

  return {
    update, enter, leave,
    get active() { return active ? { id: active.id, center: { ...active.center } } : null; },
    dispose: leave,
  };
}

/**
 * What still collides while a dragon fight has the map hidden (owner, 2026-12-06: "even though the map is gone, it still
 * holds the objects that were on the map, making them invisible, but still have a collision ... they get trapped"). In
 * the hidden map's part of the world (within `leaveBeyond` of the arena: everything the shade hides), only what is drawn
 * collides: the arena's ground and roads, and the altar when it is kept. The map's houses, rocks, trees, bridges and
 * decks are not there to walk into or stand on, until the player walks out and the map comes back.
 * `getArena()`: the isolation's `active` ({ id, center }) or null. Returns { active(p), ignoresBlockersAt(p), keepsHit(object) }.
 */
export function createArenaCollisionRules({ world, getArena }) {
  const ground = new Set([world?.terrainMesh, ...(world?.roadForge?.floors ?? world?.compactedRoadSegments ?? [])].filter(Boolean));
  const inside = (p, a) => !!a && !!p && Math.hypot(p.x - a.center.x, p.z - a.center.z) <= DRAGON_ARENA.leaveBeyond;
  const altarKept = (a) => {
    const site = world?.moonSanctum?.site;
    return !!site && Math.hypot(site.x - a.center.x, site.z - a.center.z) <= DRAGON_ARENA.altarWithin ? site : null;
  };
  const shown = (object) => { for (let o = object; o; o = o.parent) if (o.visible === false) return false; return true; };
  return {
    /** The arena that hides the map around p, or null. */
    active(p) { const a = getArena?.() || null; return inside(p, a) ? a : null; },
    /** The map's own blockers are hidden here (the kept altar's, within its own grounds, still stand). */
    ignoresBlockersAt(p) {
      const a = getArena?.() || null;
      if (!inside(p, a)) return false;
      const site = altarKept(a);
      return !(site && Math.hypot(p.x - site.x, p.z - site.z) <= 36);
    },
    /** A ground hit still counts: the arena's ground and roads, or anything that is drawn. */
    keepsHit(object) { return ground.has(object) || shown(object); },
  };
}
