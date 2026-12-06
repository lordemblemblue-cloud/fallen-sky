// An exit door for a dungeon that had none at its far end (owner, 2026-12-06: "some of the dungeons don't have an actual
// exit. Like an exit door. And if they do, they don't actually let you exit ... rectify them and fix them well").
//
// A stone archway with a doorway of light in it, a ring on the floor in front and a beacon over it, so it reads as the
// way out from across a room. Walking into the light leaves (canExit), and E beside it does too (near). Its parts are
// light and stone only to look at: they are not walls or floors (the dungeon's own collision is unchanged).
// Plain three.js materials (MeshStandard / MeshBasic): the game renders with WebGPU.

export const EXIT_DOOR_LOOK = Object.freeze({
  width: 3.4, height: 4.4, pillar: 0.8, depth: 0.9, light: 0xffe3a3, rim: 0xfff4d6, stone: 0x8f8574, trim: 0xc9a45c,
});

/**
 * `spec`: { x, y, z, yaw (the way the doorway faces, toward the room), label, color?, scale? } in the parent's units
 * (`scale`: the size of a metre there, e.g. 1 / the group's own scale).
 * Returns { group, at, label, near(p), canExit(p), update(dt), setVisible(v), dispose() } with p in the same units.
 */
export function createDungeonExitDoor(THREE, parent, spec) {
  const L = EXIT_DOOR_LOOK;
  const k = spec.scale ?? 1;
  const color = spec.color ?? L.light;
  const group = new THREE.Group();
  group.name = 'Dungeon exit door';
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = spec.yaw ?? 0;
  group.scale.setScalar(k);
  const geos = [], mats = [];
  const mat = (m) => (mats.push(m), m);
  const add = (geo, m, x, y, z, o = {}) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.raycast = () => {}; // to look at: not a wall, a floor or a target
    if (o.rotX) mesh.rotation.x = o.rotX;
    mesh.castShadow = !!o.shadow; mesh.receiveShadow = !!o.shadow;
    if (o.order) mesh.renderOrder = o.order;
    group.add(mesh);
    return mesh;
  };
  const stone = mat(new THREE.MeshStandardMaterial({ color: L.stone, roughness: 0.85, metalness: 0.05, flatShading: true }));
  const trim = mat(new THREE.MeshStandardMaterial({ color: L.trim, roughness: 0.4, metalness: 0.6, emissive: 0x3a2a08, emissiveIntensity: 0.4 }));
  const glow = (c, intensity, opacity, additive = true) => mat(new THREE.MeshBasicMaterial({
    color: new THREE.Color(c).multiplyScalar(intensity), toneMapped: false, transparent: true, opacity, depthWrite: false,
    side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
  }));
  const W = L.width, H = L.height, P = L.pillar;
  // the archway: two pillars on plinths, a lintel with a keystone, steps up to the threshold
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(P * 1.25, 0.4, P * 1.25), stone, s * (W / 2 + P / 2), 0.2, 0, { shadow: true });
    add(new THREE.BoxGeometry(P, H, P), stone, s * (W / 2 + P / 2), H / 2 + 0.2, 0, { shadow: true });
    add(new THREE.BoxGeometry(P * 1.1, 0.18, P * 1.1), trim, s * (W / 2 + P / 2), H + 0.1, 0);
  }
  add(new THREE.BoxGeometry(W + P * 2.6, 0.7, L.depth * 1.15), stone, 0, H + 0.55, 0, { shadow: true });
  add(new THREE.BoxGeometry(0.7, 0.9, L.depth * 1.25), trim, 0, H + 0.55, 0.05);
  add(new THREE.BoxGeometry(W + P * 2, 0.16, 1.4), stone, 0, 0.08, 0.55, { shadow: true });
  // the doorway of light, its brighter core and the rim round it
  const door = add(new THREE.PlaneGeometry(W, H), glow(color, 1.8, 0.55), 0, H / 2 + 0.2, 0, { order: 6 });
  const core = add(new THREE.PlaneGeometry(W * 0.55, H * 0.8), glow(L.rim, 2.4, 0.35), 0, H / 2 + 0.2, 0.02, { order: 7 });
  const rim = add(new THREE.PlaneGeometry(W + 0.2, H + 0.2), glow(color, 2.6, 0.25), 0, H / 2 + 0.2, -0.03, { order: 5 });
  // a ring on the floor in front, and a beacon over the lintel seen from across the room
  const ring = add(new THREE.RingGeometry(1.25, 1.55, 48), glow(color, 2.2, 0.75), 0, 0.06, 1.9, { rotX: -Math.PI / 2, order: 6 });
  const disc = add(new THREE.CircleGeometry(1.25, 40), glow(color, 1.4, 0.18), 0, 0.05, 1.9, { rotX: -Math.PI / 2, order: 6 });
  const beacon = add(new THREE.OctahedronGeometry(0.32, 0), glow(L.rim, 3, 0.95, false), 0, H + 1.6, 0);
  const column = add(new THREE.CylinderGeometry(0.06, 0.25, 6, 12, 1, true), glow(color, 1.6, 0.25), 0, H + 4.2, 0, { order: 5 });
  parent.add(group);

  // the doorway's centre and the floor ring's, in the parent's units
  const yaw = spec.yaw ?? 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
  const at = { x: spec.x, y: spec.y, z: spec.z };
  const front = { x: spec.x + fx * 1.9 * k, z: spec.z + fz * 1.9 * k };
  const level = (p) => !Number.isFinite(p?.y) || Math.abs(p.y - at.y) <= 3.5 * k;
  const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  let time = 0, visible = true;
  return {
    group, at, front, label: spec.label || 'Leave the dungeon',
    /** On the floor ring or in the doorway itself: out. */
    canExit: (p) => visible && !!p && level(p) && (flat(p, front) <= 1.4 * k || flat(p, at) <= (W / 2) * k),
    /** Close enough for E (and its hint). */
    near: (p) => visible && !!p && level(p) && (flat(p, front) <= 3.6 * k || flat(p, at) <= 3.2 * k),
    setVisible(v) { visible = !!v; group.visible = visible; },
    get visible() { return visible; },
    update(dt) {
      time += Math.max(0, Math.min(0.1, Number(dt) || 0));
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.3);
      door.material.opacity = 0.45 + pulse * 0.2;
      core.material.opacity = 0.25 + pulse * 0.2;
      rim.material.opacity = 0.18 + pulse * 0.12;
      ring.rotation.z = time * 0.5; ring.material.opacity = 0.55 + pulse * 0.3;
      disc.material.opacity = 0.12 + pulse * 0.1;
      beacon.rotation.y = time * 1.4; beacon.position.y = H + 1.6 + Math.sin(time * 1.8) * 0.15;
      column.material.opacity = 0.15 + pulse * 0.15;
    },
    dispose() { group.removeFromParent(); geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); },
  };
}
