import { FS2_SAND } from "../../fallenSky2/vortexTravel.mjs";
import { ATLAS_SAND_EXIT, ATLAS_SAND_PIT, orbitYawFacing } from "./atlasDungeonExits.mjs";

export { ATLAS_SAND_EXIT, ATLAS_SAND_PIT };

// The desert's sand pit on the owner's atlas: the way down into the Sand-Fall Cavern (the owner's
// subterranean sand-fall cavern page, region FS2_SAND, nativeDungeon.mjs), and the opening the player climbs out of.
//
// The owner (2026-12-05): "The desert will be different. It'll be an opening somewhere close to the dungeon where
// you'll be able to get out and resume your adventure. There should be a sand pit. The sand pit allows you to teleport
// to that particular area."
//
// The pit is Fallen Sky 2's sand pit (worlds/fallenSky2/atlasRuntime.mjs: the owner's sinkhole funnel profile scaled
// 2x across, its golden palette, the dark throat, 384 spiralling grains and the same suction), set into the atlas
// desert the way the lagoon whirlpool is set into the sea:
// - where: (716.67, -341.67), a vertex of the atlas terrain grid, on the flattest open desert near the Golden Dune
//   Vortex (103 m south-east of it, just outside MAP37), 1 m of relief over its 24 m, no road within 20 m;
// - the terrain's 4x4 grid cells round it (33.3 m square) are taken out and the pit fills exactly that square: its
//   edge samples the same grid triangles the terrain draws, so the seam is exact; the atlas water plane's cells under
//   it go too (the throat is below sea level, and no one swims in a sand pit);
// - the pit mesh hangs under the terrain mesh, so the game's ground rays find it with the terrain;
// - the opening: a sandstone cave mouth 34 m from the pit, facing away from it. Leaving the cavern by its sunlit exit
//   puts the player on its threshold, walking out into the desert.

/** The owner's sinkhole funnel (Fallen Sky 2's evaluateBaseFunnelHeight), in page units (r in 0..8.2). */
export function sandFunnelHeight(x, z, swirlPhase = 0) {
  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const t = Math.max(0, Math.min(1, (r - 1.05) / (8.2 - 1.05)));
  let y;
  if (r <= 1.05) {
    const holeT = r / 1.05;
    y = -3.8 - 1.4 * (1.0 - holeT * holeT);
  } else {
    const funnelCurve = Math.pow(t, 0.68);
    const outerDune = Math.sin(r * 0.85 + theta * 2.0) * 0.14 * Math.max(0, t - 0.35);
    y = -3.8 * (1.0 - funnelCurve) + outerDune;
  }
  const spiralTwist = 2.6 * Math.log(Math.max(0.35, r));
  const rippleAmp = 0.085 * Math.sin(Math.PI * Math.min(1, t * 1.15));
  return y + Math.sin(theta * 6.0 + spiralTwist + swirlPhase) * rippleAmp;
}

/** The pit's surface at (x, z) given the terrain under it (`base`), as Fallen Sky 2's pitSurface. */
export function sandPitSurface(x, z, base, t = 0, pit = ATLAS_SAND_PIT) {
  const dx = x - pit.x, dz = z - pit.z, r = Math.hypot(dx, dz);
  if (!(r < pit.radius)) return base;
  const q = Math.min(1, r / pit.radius);
  return base + sandFunnelHeight(dx / 2, dz / 2, t) * (1 - Math.pow(q, 12));
}

/**
 * One frame of the pit on a walker: a displacement, never a controller (Fallen Sky 2's stepFS2Vortex, sand branch).
 * `surfaceAt(x, z)` is the pit's surface; a player more than 1.3 m from it (in the air) or `blocked` (mounted,
 * gliding, jumping) is left alone. Returns null, { captured: true, target, dx: 0, dz: 0 } or { captured: false, dx, dz }.
 */
export function stepAtlasSandPit(position, dt, { surfaceAt, blocked = false, pit = ATLAS_SAND_PIT } = {}) {
  if (blocked || ![position?.x, position?.y, position?.z, dt].every(Number.isFinite) || dt <= 0) return null;
  dt = Math.min(dt, 0.1);
  const dx = position.x - pit.x, dz = position.z - pit.z, r = Math.hypot(dx, dz);
  if (r >= pit.radius) return null;
  const surface = surfaceAt?.(position.x, position.z);
  if (!Number.isFinite(surface) || Math.abs(position.y - surface) > 1.3) return null;
  if (r <= pit.throat) return { captured: true, target: FS2_SAND, dx: 0, dz: 0 };
  const slope = 1 - r / pit.radius, nx = dx / r, nz = dz / r;
  const radial = 0.65 * (0.35 + slope * 1.15) * 2;
  const swirl = 1.35 * 0.24 * (0.4 + slope) * r * 0.25;
  const distance = Math.min(r, radial * dt);
  return { captured: false, dx: -nx * distance - nz * swirl * dt, dz: -nz * distance + nx * swirl * dt };
}

/**
 * Sets the pit and the opening into the atlas world (`world`: terrainMesh, waterMesh, getTerrainHeight).
 * Returns { pit, exit, mesh, solids, surfaceAt, step, update(dt, timeSec, playerPosition), dispose }.
 * `solids` are the opening's rock and pillars, for the play world's blocker index.
 */
export function createOwnerSandPit({ THREE, world, pit = ATLAS_SAND_PIT, exit = ATLAS_SAND_EXIT } = {}) {
  const terrain = world.terrainMesh;
  const baseAt = (x, z) => world.getTerrainHeight(x, z);
  const x0 = pit.x - pit.patchHalf, x1 = pit.x + pit.patchHalf, z0 = pit.z - pit.patchHalf, z1 = pit.z + pit.patchHalf;
  const eps = 0.01;

  // 1. Take the terrain's triangles in the square out (collapsed to a point: no area, never drawn, never hit).
  const tg = terrain.geometry, tp = tg.attributes.position, tc = tg.attributes.color;
  const index = tg.index;
  const triCount = index ? index.count / 3 : tp.count / 3;
  const removed = [];
  let rimColor = [0.84, 0.66, 0.4], rimSamples = 0;
  for (let t = 0; t < triCount; t++) {
    const ids = [0, 1, 2].map((k) => (index ? index.getX(t * 3 + k) : t * 3 + k));
    if (!ids.every((i) => tp.getX(i) > x0 - eps && tp.getX(i) < x1 + eps && tp.getZ(i) > z0 - eps && tp.getZ(i) < z1 + eps)) continue;
    if (tc && !index) {
      if (!rimSamples) rimColor = [0, 0, 0];
      rimColor[0] += tc.getX(ids[0]); rimColor[1] += tc.getY(ids[0]); rimColor[2] += tc.getZ(ids[0]); rimSamples++;
    }
    const saved = ids.map((i) => [tp.getX(i), tp.getY(i), tp.getZ(i)]);
    removed.push({ ids, saved });
    if (!index) for (const i of ids) tp.setXYZ(i, saved[0][0], saved[0][1], saved[0][2]);
  }
  if (rimSamples) rimColor = rimColor.map((c) => c / rimSamples);
  let keptIndex = null, originalIndex = null;
  if (index) {
    // An indexed terrain: drop the triangles from the index instead.
    originalIndex = index;
    const drop = new Set(removed.map((r) => r.ids.join(",")));
    const kept = [];
    for (let t = 0; t < triCount; t++) {
      const ids = [index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2)];
      if (!drop.has(ids.join(","))) kept.push(...ids);
    }
    keptIndex = kept;
    tg.setIndex(kept);
  }
  tp.needsUpdate = true;

  // 2. The atlas water plane's cells under the square (hidden under the sand; the throat is below sea level).
  const waterMesh = world.waterMesh;
  let waterOriginalIndex = null;
  if (waterMesh?.geometry?.index) {
    const wg = waterMesh.geometry, wp = wg.attributes.position, wi = wg.index;
    waterMesh.updateWorldMatrix(true, false);
    const v = new THREE.Vector3(), kept = [];
    const pad = 32; // one water cell
    for (let t = 0; t < wi.count; t += 3) {
      let sx = 0, sz = 0;
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(wp, wi.getX(t + k)).applyMatrix4(waterMesh.matrixWorld); sx += v.x; sz += v.z; }
      sx /= 3; sz /= 3;
      if (sx > x0 - pad && sx < x1 + pad && sz > z0 - pad && sz < z1 + pad) continue;
      kept.push(wi.getX(t), wi.getX(t + 1), wi.getX(t + 2));
    }
    if (kept.length !== wi.count) { waterOriginalIndex = wi; wg.setIndex(kept); }
  }

  // 3. The pit: a fine grid over exactly that square, the funnel added to the terrain under it.
  const segs = 72;
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3);
  geo.setAttribute("color", colors);
  const baseY = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) baseY[i] = baseAt(pos.getX(i) + pit.x, pos.getZ(i) + pit.z);
  const mid = [0.76, 0.54, 0.27], deep = [0.28, 0.17, 0.08], abyss = [0.03, 0.02, 0.02];
  const shape = (t) => {
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), lz = pos.getZ(i), r = Math.hypot(lx, lz);
      pos.setY(i, sandPitSurface(lx + pit.x, lz + pit.z, baseY[i], t, pit));
      // Fallen Sky 2's palette inside, the desert's own facet colour at the rim
      const q = Math.max(0, Math.min(1, (r - pit.hole) / (pit.radius - pit.hole)));
      const a = r <= pit.hole * 1.05 ? abyss : q < 0.45 ? deep : mid;
      const b = r <= pit.hole * 1.05 ? abyss : q < 0.45 ? mid : rimColor;
      const k = q < 0.45 ? q / 0.45 : (q - 0.45) / 0.55;
      const outside = r >= pit.radius ? 1 : 0;
      colors.setXYZ(i,
        outside ? rimColor[0] : a[0] + (b[0] - a[0]) * k,
        outside ? rimColor[1] : a[1] + (b[1] - a[1]) * k,
        outside ? rimColor[2] : a[2] + (b[2] - a[2]) * k);
    }
    pos.needsUpdate = true; colors.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  };
  shape(0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.03, flatShading: true }));
  mesh.name = "atlas-sand-pit";
  mesh.userData.role = "walkable-surface";
  mesh.position.set(pit.x, 0, pit.z);
  mesh.receiveShadow = true;
  // Under the terrain mesh: the ground rays that find the terrain find the pit (the terrain sits at the origin).
  terrain.add(mesh);

  const group = new THREE.Group();
  group.name = "atlas-sand-pit-effects";
  (world.root || terrain.parent).add(group);
  const throatY = baseAt(pit.x, pit.z);
  const abyssCore = new THREE.Mesh(new THREE.CylinderGeometry(pit.hole * 0.96, pit.hole * 0.55, 6, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x040508, side: THREE.DoubleSide }));
  abyssCore.position.set(pit.x, throatY - 5.6, pit.z);
  group.add(abyssCore);
  // 384 grains spiralling down the funnel (one instanced draw), as Fallen Sky 2.
  const grainCount = 384;
  const grains = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0xf3c677, roughness: 0.55, metalness: 0.1 }), grainCount);
  grains.name = "atlas-sand-pit-grains";
  grains.frustumCulled = false;
  group.add(grains);
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const grainState = Array.from({ length: grainCount }, (_, i) => ({
    r: pit.hole + hash(i + 7, 54) * (pit.radius - pit.hole - 0.3), theta: hash(i + 13, 27) * Math.PI * 2,
    speed: 0.6 + hash(i + 19, 82) * 0.8, size: 0.025 + hash(i + 8, 19) * 0.045,
  }));
  const dummy = new THREE.Object3D();
  let phase = 0;
  const surfaceAt = (x, z) => {
    const dx = x - pit.x, dz = z - pit.z;
    if (Math.abs(dx) > pit.patchHalf || Math.abs(dz) > pit.patchHalf) return baseAt(x, z);
    return sandPitSurface(x, z, baseAt(x, z), phase, pit);
  };
  const updateGrains = (dt) => {
    for (let i = 0; i < grainCount; i++) {
      const g = grainState[i], slope = 1 - (g.r - pit.hole) / (pit.radius - pit.hole);
      g.theta += 1.35 * g.speed * (0.65 + slope * 1.45) * dt;
      g.r -= (0.45 + 0.65 * 0.95) * 2 * g.speed * (0.5 + slope) * dt;
      if (g.r <= pit.hole * 0.85) { g.r = pit.radius - 0.3; g.theta += 2.4; }
      const x = Math.cos(g.theta) * g.r, z = Math.sin(g.theta) * g.r;
      dummy.position.set(pit.x + x, surfaceAt(pit.x + x, pit.z + z) + 0.08, pit.z + z);
      dummy.scale.setScalar(g.size * 4);
      dummy.updateMatrix();
      grains.setMatrixAt(i, dummy.matrix);
    }
    grains.instanceMatrix.needsUpdate = true;
  };
  updateGrains(0);

  // 4. The opening: a sandstone cave mouth in a low rock outcrop, its dark passage going down, steps out.
  const opening = new THREE.Group();
  opening.name = "atlas-sand-cavern-opening";
  const ox = exit.openingX, oz = exit.openingZ;
  const faceYaw = Math.atan2(exit.x - ox, exit.z - oz); // the mouth looks at the landing
  const oy = Math.min(baseAt(ox, oz), baseAt(exit.x, exit.z));
  opening.position.set(ox, oy, oz);
  opening.rotation.y = faceYaw;
  const sandstone = new THREE.MeshStandardMaterial({ color: 0xc89a5e, roughness: 0.93, metalness: 0.02, flatShading: true });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0x8a6438, roughness: 0.95, metalness: 0.02, flatShading: true });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a744, roughness: 0.45, metalness: 0.55, flatShading: true });
  const passage = new THREE.MeshBasicMaterial({ color: 0x07060a });
  const solids = [];
  const part = (geometry, material, x, y, z, { rx = 0, ry = 0, rz = 0, solid = false, name = "opening" } = {}) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.name = name;
    m.castShadow = true; m.receiveShadow = true;
    opening.add(m);
    if (solid) { m.userData.role = "collider"; m.userData.ownerInstanceId = "atlas:sand-cavern-opening"; solids.push(m); }
    return m;
  };
  // the outcrop behind the mouth: three weathered blocks
  part(new THREE.IcosahedronGeometry(1, 0), darkStone, 0, 1.6, -4.2, { ry: 0.4, solid: true, name: "opening-rock" }).scale.set(7.2, 3.6, 4.4);
  part(new THREE.IcosahedronGeometry(1, 0), sandstone, -5.6, 1.1, -3.0, { ry: 1.1, solid: true, name: "opening-rock" }).scale.set(3.4, 2.4, 3.2);
  part(new THREE.IcosahedronGeometry(1, 0), sandstone, 5.4, 1.2, -3.2, { ry: -0.6, solid: true, name: "opening-rock" }).scale.set(3.2, 2.6, 3.0);
  // lotus pillars and lintel (the cavern's own exit arch, smaller), the passage dark behind them
  for (const side of [-1, 1]) {
    part(new THREE.CylinderGeometry(0.62, 0.78, 4.6, 8), sandstone, side * 2.4, 2.3, -0.6, { solid: true, name: "opening-pillar" });
    part(new THREE.CylinderGeometry(0.95, 0.62, 0.55, 8), gold, side * 2.4, 4.85, -0.6);
    part(new THREE.CylinderGeometry(0.92, 0.92, 0.3, 8), darkStone, side * 2.4, 0.15, -0.6);
  }
  part(new THREE.BoxGeometry(6.6, 0.9, 1.5), sandstone, 0, 5.4, -0.6, { name: "opening-lintel" });
  part(new THREE.BoxGeometry(3.6, 0.25, 0.6), gold, 0, 5.4, 0.18);
  part(new THREE.PlaneGeometry(3.9, 4.4), passage, 0, 2.2, -1.2, { name: "opening-passage" });
  // two steps down into the dark, and two rising out onto the sand
  for (let s = 0; s < 3; s++) part(new THREE.BoxGeometry(4.2, 0.22, 0.8), darkStone, 0, 0.11 - s * 0.22, -1.2 - s * 0.8);
  part(new THREE.BoxGeometry(4.6, 0.18, 1.0), sandstone, 0, 0.09, 0.55, { name: "opening-threshold" });
  group.add(opening);
  group.updateMatrixWorld(true);

  let disposed = false, accum = 0;
  function update(dt, timeSec, playerPosition) {
    if (disposed) return;
    const near = !playerPosition || Math.hypot(playerPosition.x - pit.x, playerPosition.z - pit.z) < 220;
    grains.visible = near;
    if (!near) return;
    phase = (timeSec || 0) * 1.1;
    accum += Math.min(0.1, Math.max(0, dt || 0));
    if (accum >= 1 / 20) { shape(phase); accum = 0; } // the ripples turn at 20 Hz; the grains every frame
    updateGrains(Math.min(0.1, Math.max(0, dt || 0)));
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    terrain.remove(mesh);
    group.parent?.remove(group);
    geo.dispose(); mesh.material.dispose();
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of [abyssCore.material, grains.material, sandstone, darkStone, gold, passage]) m.dispose();
    // the terrain and the water as they were
    if (index && originalIndex) tg.setIndex(originalIndex);
    else for (const r of removed) r.ids.forEach((i, k) => tp.setXYZ(i, r.saved[k][0], r.saved[k][1], r.saved[k][2]));
    tp.needsUpdate = true;
    if (waterOriginalIndex) waterMesh.geometry.setIndex(waterOriginalIndex);
  }
  return {
    pit, exit, mesh, opening, solids, removedTriangles: removed.length, keptIndex,
    surfaceAt,
    step: (position, dt, { blocked = false } = {}) => stepAtlasSandPit(position, dt, { surfaceAt, blocked, pit }),
    // facing away from the mouth: the camera sits between the player and the opening
    exitLanding: () => ({ x: exit.x, z: exit.z, y: baseAt(exit.x, exit.z), yaw: orbitYawFacing(exit.x, exit.z, 2 * exit.x - exit.openingX, 2 * exit.z - exit.openingZ) }),
    update, dispose,
  };
}
