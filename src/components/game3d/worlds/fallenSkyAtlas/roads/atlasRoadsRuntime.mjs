// The owner's RoadForge roads on the owner's atlas (owner, 2026-12-03: "the road system with the
// S shapes and stuff like that ... put those in their own individual session").
// withAtlasRoads() takes the atlas runtime (ownerAtlasRuntime.mjs, unchanged) and gives back the
// same world interface with:
//   - the RoadForge tiles laid along the atlas's four roads (atlasRoadLayout.mjs), in place of the
//     page's plain dirt ribbons (hidden, and no longer ground);
//   - ground on a road = the RoadForge deck (or a bridge's planks); nothing on a road is solid,
//     so there are no invisible walls, and every edge is far below the 1.1 m step;
//   - RoadForge bridges where a road crosses water. The hub's A47 "Stone Arch Bridge" stands
//     across road 2's river crossing (its piers on the road, its span 4 m up with no ramps), so
//     the RoadForge bridge replaces it there; ?atlasA47=keep brings it back. The other A47s
//     (Gate Fields, the gorge) are not on a road crossing and stay;
//   - the page's boot imprints, deck indentation and kick-up from the player's real position.
// ?atlasRoads=0 turns all of it off (the atlas as it was).
import { createRoadForgeMaterials, TERRITORIES, TERRITORY_KEYS } from "./roadForgeTiles.mjs";
import { planAtlasRoads, ATLAS_ROAD_HALF_WIDTH } from "./atlasRoadLayout.mjs";
import { buildRoadPathMeshes } from "./roadPathMeshes.mjs";

const NEAR_METERS = 64 * 2.5; // decks kept as ground around the focus (the atlas runtime's cells)
// Pebbles (8 cm) and curbstones (16 cm) are drawn only this close; decks, baseplates and bridge
// timber always. Saves most of the roads' triangles at the atlas's long view distance.
export const ROAD_DETAIL_METERS = 250;

const searchOf = (search) => search ?? globalThis.location?.search ?? "";
export function isAtlasRoadsEnabled(search) {
  return new URLSearchParams(searchOf(search)).get("atlasRoads") !== "0";
}
export function isA47KeptOnRoads(search) {
  return new URLSearchParams(searchOf(search)).get("atlasA47") === "keep";
}

/** A47 bridges (the page's 28 m span on two piers) that stand across a RoadForge bridge. */
export function findA47OnRoadBridges(THREE, world, plan) {
  const found = [];
  const box = new THREE.Box3();
  world.landmarksGroup.traverse((o) => {
    const p = o.isMesh && o.geometry?.type === "BoxGeometry" ? o.geometry.parameters : null;
    if (!p || p.width !== 28 || p.height !== 2.2 || p.depth !== 7.5) return;
    const module = o.parent;
    box.setFromObject(module);
    for (const route of plan.routes) for (const bridge of route.bridges) {
      for (let s = bridge.s0; s <= bridge.s1; s += 1) {
        const f = route.frameAt(s);
        if (f.x > box.min.x - ATLAS_ROAD_HALF_WIDTH && f.x < box.max.x + ATLAS_ROAD_HALF_WIDTH &&
          f.z > box.min.z - ATLAS_ROAD_HALF_WIDTH && f.z < box.max.z + ATLAS_ROAD_HALF_WIDTH) {
          if (!found.some((e) => e.module === module)) {
            let map = null; for (let g = module; g; g = g.parent) if (g.userData?.kind === "map") { map = g.userData.data.code; break; }
            found.push({ module, map, route: route.id, at: [Math.round(f.x * 10) / 10, Math.round(f.z * 10) / 10] });
          }
          return;
        }
      }
    }
  });
  return found;
}

/**
 * The page's surface imprints: deck indentation with a pushed-up rim, boot decals (120 at most)
 * and the granular kick-up (320 particles), in the territory's colours.
 */
export function createRoadImprints(THREE, mats, decks, options = {}) {
  const group = new THREE.Group();
  group.name = "roadforge-imprints";
  const state = { imprintDepth: options.imprintDepth ?? 1.0, kickupMult: options.kickupMult ?? 1.0 };
  const MAX_IMPRINTS = 120, MAX_PARTICLES = 320;
  const imprintGeo = new THREE.PlaneGeometry(0.42, 0.56);
  imprintGeo.rotateX(-Math.PI / 2);
  const decals = {};
  for (const k of TERRITORY_KEYS) {
    const mesh = new THREE.InstancedMesh(imprintGeo, mats.territories[k].imprint, MAX_IMPRINTS);
    mesh.name = "roadforge-boot-imprints-" + k;
    mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 1;
    group.add(mesh);
    decals[k] = { mesh, free: Array.from({ length: MAX_IMPRINTS }, (_, i) => MAX_IMPRINTS - 1 - i) };
  }
  const queue = []; // oldest first: { k, slot }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  function stampImprintDecal(k, wx, wy, wz, rotY, scale = 1.0) {
    const d = decals[k];
    if (!d.free.length || queue.length >= MAX_IMPRINTS) {
      const old = queue.shift();
      decals[old.k].mesh.setMatrixAt(old.slot, hidden);
      decals[old.k].mesh.instanceMatrix.needsUpdate = true;
      decals[old.k].free.push(old.slot);
    }
    const slot = d.free.pop();
    m4.compose(v.set(wx, wy + 0.015, wz), q.setFromAxisAngle(up, rotY), s3.setScalar(scale));
    d.mesh.setMatrixAt(slot, m4);
    d.mesh.count = Math.max(d.mesh.count, slot + 1);
    d.mesh.instanceMatrix.needsUpdate = true;
    queue.push({ k, slot });
  }

  // Granular kick-up particle pool (dirt clods, snow flakes, sand grains), one instanced mesh.
  const partGeo = new THREE.DodecahedronGeometry(0.055, 0);
  const partMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true });
  partMat.name = "roadforge-kickup";
  const partMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
  partMesh.name = "roadforge-kickup";
  partMesh.frustumCulled = false;
  const color = new THREE.Color();
  const particles = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    partMesh.setMatrixAt(i, hidden);
    partMesh.setColorAt(i, color.setHex(0xffffff));
    particles.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), rotVel: new THREE.Vector3(), life: 0, maxLife: 1, floor: 0 });
  }
  group.add(partMesh);
  let partCursor = 0, alive = 0;
  function spawnKickUp(k, wx, wy, wz, dirX = 0, dirZ = 0, intensity = 1.0) {
    const cfg = TERRITORIES[k];
    const count = Math.round(7 * intensity * state.kickupMult);
    for (let i = 0; i < count; i++) {
      const p = particles[partCursor];
      partMesh.setColorAt(partCursor, color.setHex(cfg.particleColors[i % cfg.particleColors.length]));
      partCursor = (partCursor + 1) % MAX_PARTICLES;
      p.pos.set(wx + (Math.random() - 0.5) * 0.35, wy + 0.05, wz + (Math.random() - 0.5) * 0.35);
      const spread = 1.35 * intensity;
      p.vel.set(-dirX * 0.45 + (Math.random() - 0.5) * spread, 1.4 + Math.random() * 2.1 * intensity, -dirZ * 0.45 + (Math.random() - 0.5) * spread);
      p.rotVel.set(Math.random() * 9, Math.random() * 9, Math.random() * 9);
      p.maxLife = 0.45 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.floor = wy + 0.04;
    }
    if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
    alive = MAX_PARTICLES;
  }
  function updateParticles(dt) {
    if (!alive) return;
    let live = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vel.y -= 9.8 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotVel.x * dt; p.rot.y += p.rotVel.y * dt;
      if (p.pos.y < p.floor) { p.pos.y = p.floor; p.vel.y = -p.vel.y * 0.28; p.vel.x *= 0.65; p.vel.z *= 0.65; }
      if (p.life <= 0) { partMesh.setMatrixAt(i, hidden); continue; }
      live++;
      m4.compose(p.pos, q.setFromEuler(p.rot), s3.setScalar(Math.max(0.01, p.life / p.maxLife)));
      partMesh.setMatrixAt(i, m4);
    }
    partMesh.instanceMatrix.needsUpdate = true;
    alive = live;
  }

  /** The page's indentRoadAt, on the merged decks: world (wx, wz), radius and depth in metres. */
  function indentRoadAt(wx, wz, radius = 0.58, depthScale = 1.0, stampBoot = false, rotY = 0, vx = 0, vz = 0) {
    let hitY = Infinity, nearestY = null, nearest = Infinity, territory = null;
    const maxIndent = 0.11 * state.imprintDepth * depthScale;
    for (const deck of decks) {
      const bb = deck.mesh.geometry.boundingBox;
      if (wx < bb.min.x - radius || wx > bb.max.x + radius || wz < bb.min.z - radius || wz > bb.max.z + radius) continue;
      const pos = deck.mesh.geometry.attributes.position;
      let modified = false;
      for (const range of deck.ranges) {
        if (Math.hypot(range.centre[0] - wx, range.centre[1] - wz) > 4.5 + radius) continue;
        for (let i = range.start; i < range.start + range.count; i++) {
          const dist = Math.hypot(pos.getX(i) - wx, pos.getZ(i) - wz);
          const rest = deck.rest[i * 3 + 1];
          if (dist < nearest) { nearest = dist; nearestY = pos.getY(i); territory = range.tile.territory; }
          if (dist < radius) {
            const t = 1 - dist / radius;
            const targetY = rest - maxIndent * (t * t);
            if (pos.getY(i) > targetY) { pos.setY(i, targetY); modified = true; }
            if (dist < 0.25) hitY = Math.min(hitY, pos.getY(i));
          } else if (dist < radius * 1.45) {
            // Subtle pushed-up rim of displaced dirt / snow / sand around the imprint
            const rimT = 1 - Math.abs(dist - radius * 1.18) / (radius * 0.3);
            if (rimT > 0) {
              const rimY = rest + maxIndent * 0.22 * rimT;
              if (pos.getY(i) < rimY) { pos.setY(i, rimY); modified = true; }
            }
          }
        }
      }
      // The material is flat-shaded (normals come from the faces), so only positions change.
      if (modified) pos.needsUpdate = true;
    }
    if (nearest > radius || nearestY === null) return false;
    const y = Number.isFinite(hitY) ? hitY : nearestY;
    if (stampBoot) stampImprintDecal(territory, wx, y, wz, rotY, 0.95);
    spawnKickUp(territory, wx, y, wz, vx, vz, depthScale);
    return true;
  }

  /** The page's "Smooth Tracks": every deck back to its rest shape, decals cleared. */
  function smoothAllTracks() {
    for (const deck of decks) {
      const pos = deck.mesh.geometry.attributes.position;
      pos.array.set(deck.rest);
      pos.needsUpdate = true;
    }
    while (queue.length) { const o = queue.shift(); decals[o.k].mesh.setMatrixAt(o.slot, hidden); decals[o.k].free.push(o.slot); }
    for (const k of TERRITORY_KEYS) { decals[k].mesh.count = 0; decals[k].mesh.instanceMatrix.needsUpdate = true; }
  }

  return {
    group, state, indentRoadAt, smoothAllTracks, updateParticles,
    get imprintCount() { return queue.length; },
    get liveParticles() { return alive; },
    dispose() { imprintGeo.dispose(); partGeo.dispose(); partMat.dispose(); partMesh.dispose?.(); for (const k of TERRITORY_KEYS) decals[k].mesh.dispose?.(); },
  };
}

/**
 * Wrap the atlas runtime with the RoadForge roads. options.document: canvas factory (tests);
 * options.search: the address's query (tests).
 */
export function withAtlasRoads(THREE, runtime, options = {}) {
  if (!runtime || runtime.kind !== "owner-atlas" || !isAtlasRoadsEnabled(options.search)) return runtime;
  const world = runtime.world;
  const plan = planAtlasRoads(THREE, world);
  const mats = createRoadForgeMaterials(THREE, { document: options.document });
  const built = buildRoadPathMeshes(THREE, plan, mats);
  world.root.add(built.group);

  // The page's dirt ribbons are replaced by the RoadForge tiles.
  const ribbons = new Set(world.compactedRoadSegments || []);
  for (const r of ribbons) r.visible = false;

  // The hub's A47 across road 2's river crossing: replaced by the RoadForge bridge.
  const a47 = isA47KeptOnRoads(options.search) ? [] : findA47OnRoadBridges(THREE, world, plan);
  const removed = new Set();
  for (const entry of a47) {
    entry.module.visible = false;
    entry.module.traverse((o) => removed.add(o));
  }

  const imprints = createRoadImprints(THREE, mats, built.decks);
  world.root.add(imprints.group);
  world.root.updateMatrixWorld(true);

  const surfaces = [...built.decks.map((d) => d.mesh), ...built.planks];
  const centreOf = new Map(surfaces.map((m) => {
    const b = m.geometry.boundingBox;
    return [m, { min: b.min, max: b.max }];
  }));
  let near = [];
  const refreshNear = (p) => {
    near = surfaces.filter((m) => {
      const b = centreOf.get(m);
      const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z);
      return Math.hypot(dx, dz) <= NEAR_METERS;
    });
  };
  const details = [];
  built.group.traverse((o) => { if (o.isMesh && (o.name === "roadforge-pebbles" || o.name === "roadforge-curbs")) details.push(o); });
  const refreshDetails = (p) => {
    for (const m of details) {
      const b = m.geometry.boundingBox;
      const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z);
      m.visible = Math.hypot(dx, dz) <= ROAD_DETAIL_METERS;
    }
  };
  refreshNear(options.initialFocus || { x: 0, z: -14 });
  refreshDetails(options.initialFocus || { x: 0, z: -14 });

  // Footsteps from the player's real position: every 0.62 m on a road, alternately left and right
  // of the walking line, the page's imprint + kick-up.
  const STEP = 0.62;
  let last = null, walkStepDist = 0, walkLeftNext = true;
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
  function roadSurfaceY(x, y, z) {
    from.set(x, y + 1.2, z);
    ray.set(from, down); ray.far = 3;
    const hit = ray.intersectObjects(near, false)[0];
    return hit ? hit.point.y : null;
  }
  function update(dt, position) {
    imprints.updateParticles(Math.min(0.045, Math.max(0, dt || 0)));
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return;
    if (!last) { last = { x: position.x, z: position.z }; return; }
    const dx = position.x - last.x, dz = position.z - last.z, d = Math.hypot(dx, dz);
    last.x = position.x; last.z = position.z;
    if (d > 3) { walkStepDist = 0; return; } // a teleport, not a step
    if (d < 1e-4) return;
    walkStepDist += d;
    if (walkStepDist <= STEP) return;
    walkStepDist = 0;
    // Only feet on the road surface leave prints (not a jump, a glide or a swim beside it).
    const surface = roadSurfaceY(position.x, position.y, position.z);
    if (surface === null || Math.abs(position.y - surface) > 0.3) return;
    const heading = Math.atan2(dx, dz);
    const side = walkLeftNext ? -0.18 : 0.18;
    walkLeftNext = !walkLeftNext;
    const bx = position.x + Math.cos(heading) * side, bz = position.z - Math.sin(heading) * side;
    imprints.indentRoadAt(bx, bz, 0.48, 1.0, true, heading, (dx / d) * 2.5, (dz / d) * 2.5);
  }

  const wrapped = Object.defineProperties({}, Object.getOwnPropertyDescriptors(runtime));
  Object.assign(wrapped, {
    roads: { plan, built, mats, imprints, a47Replaced: a47.map(({ map, route, at }) => ({ map, route, at })), ribbons },
    updateFocus(position) {
      const changed = runtime.updateFocus(position);
      if (changed) { refreshNear(position); refreshDetails(position); }
      return changed;
    },
    getWalkableSurfaces: () => [...runtime.getWalkableSurfaces().filter((m) => !ribbons.has(m) && !removed.has(m)), ...near],
    getBlockingColliders: () => runtime.getBlockingColliders().filter((m) => !removed.has(m)),
    update,
    dispose() {
      imprints.dispose();
      runtime.dispose(); // also disposes the road meshes and materials under the atlas root
      mats.bootTex.dispose();
    },
  });
  return wrapped;
}
