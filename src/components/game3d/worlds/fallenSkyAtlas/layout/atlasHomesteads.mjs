// The owner's three-biome homestead (three_biome_homesteads_2x_standalone_3_version_3d_viewer.html,
// sent 2026-12-05) as houses of the atlas map. Owner, 2026-12-05: "The one that has the houses, that
// one has 3 different types of versions of houses for each individual type of environment, interior
// design ... Make sure it's placed correctly. There's no problem like we have with the screenshot
// with the floating houses."
//
// The house itself is the owner's page code (ownerHomesteads.mjs, generated). This file only
//   - bakes each version into a few merged pieces (one per material), so a house is a handful of
//     draws instead of the page's 60 to 70 separate blocks;
//   - seats a house on the ground: its floor line goes to the highest ground under its plinth, and a
//     foundation in the plinth's own stone runs down to below the lowest, so no corner hangs in the
//     air and none is buried; the porch step gets as many treads as the ground in front needs;
//   - gives the game the page's own walk rules: the five wall boxes of its walk mode stop the player
//     (the 3.5 m doorway on +z stays open), the plinth, the step and the room floor are ground.
// Not carried over: the page's three flickering hearth point lights (the game's light budget); the
// fire, the lantern and the windows still glow, as they are emissive.
import { buildOwnerHomesteads } from "./ownerHomesteads.mjs";

export const HOMESTEAD_BIOMES = Object.freeze(["forest", "desert", "winter"]);
// Each version's plinth and step on the page (its createTaperedBlock sizes): bottom width and depth,
// centre z, and the step's centre z and depth. The plinth's stone is the foundation's material.
// `footings`: pieces the page stands beside the plinth at its own ground line (the forest log pile,
// the desert canopy's two poles, which end at floor height on the page): each gets a small base.
export const HOMESTEAD_PLINTHS = Object.freeze({
  forest: Object.freeze({ width: 19.8, depth: 19.8, z: 1.0, stepZ: 11.2, stepDepth: 1.6, stone: "mossyStone", stepMat: "forestFloor",
    footings: Object.freeze([Object.freeze({ x: 10.5, z: 2.2, w: 2.1, d: 1.9, top: 0.14 })]) }),
  desert: Object.freeze({ width: 19.8, depth: 19.4, z: 0.8, stepZ: 10.8, stepDepth: 1.7, stone: "adobeTrim", stepMat: "adobePlaster",
    footings: Object.freeze([Object.freeze({ x: -3.2, z: 11.2, w: 0.56, d: 0.56, top: 0.66 }), Object.freeze({ x: 3.2, z: 11.2, w: 0.56, d: 0.56, top: 0.66 })]) }),
  winter: Object.freeze({ width: 19.8, depth: 19.6, z: 0.9, stepZ: 11.0, stepDepth: 1.7, stone: "winterSlate", stepMat: "winterSlate", footings: Object.freeze([]) }),
});
/** Ground the house needs, in house space: x from -halfX to halfX, z from back to front (door side). */
export const HOMESTEAD_FOOTPRINT = Object.freeze({ halfX: 10.2, back: -9.2, front: 12.6 });
export const HOMESTEAD_STEP = Object.freeze({ width: 4.8, rise: 0.3, tread: 0.62, top: 0.34 });
const PLINTH_TOP = 0.675; // the page's plinth: 0.70 m tall, centred at floorY / 2
const INTERIOR_DISTANCE = 46; // the room is drawn within this distance of the house (m)

function mergeByMaterial(THREE, root, skip = () => false) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert(), local = new THREE.Matrix4(), byMaterial = new Map();
  root.traverse((o) => {
    if (!o.isMesh || skip(o)) return;
    const geometry = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(local.multiplyMatrices(inverse, o.matrixWorld));
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, { position: [], normal: [], uv: [], shadow: false });
    const bucket = byMaterial.get(o.material), p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      bucket.position.push(p.getX(i), p.getY(i), p.getZ(i));
      bucket.normal.push(n.getX(i), n.getY(i), n.getZ(i));
      bucket.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    bucket.shadow ||= o.castShadow;
    geometry.dispose();
  });
  return [...byMaterial].map(([material, b]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(b.position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(b.normal, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    return { geometry, material, castShadow: b.shadow };
  });
}

/** Build the owner's page once and bake its three versions. Shared by every house on the map. */
export function createHomesteadKit(THREE, { document } = {}) {
  const page = buildOwnerHomesteads(THREE, { document });
  const lights = new Set(page.hearthLights.map((h) => h.light));
  for (const light of lights) light.removeFromParent();
  const names = new Map(Object.entries(page.mats).map(([name, material]) => [material, name]));
  for (const [material, name] of names) material.name = "homestead-" + name;
  const versions = {};
  for (const biome of HOMESTEAD_BIOMES) {
    const exterior = mergeByMaterial(THREE, page.exteriorGroups[biome]); // the roof group is its child
    const interior = mergeByMaterial(THREE, page.interiorGroups[biome]);
    const count = (parts) => parts.reduce((sum, part) => sum + part.geometry.attributes.position.count / 3, 0);
    versions[biome] = { exterior, interior, triangles: { exterior: count(exterior), interior: count(interior) } };
  }
  return {
    versions, materials: page.mats,
    dims: { W: page.W, D: page.D, wallH: page.wallH, floorY: page.floorY, doorHalfW: page.doorHalfW },
    wallColliders: page.wallColliders.map((c) => ({ ...c })),
    hearthLightsLeftOut: lights.size,
    dispose() {
      const textures = new Set();
      for (const version of Object.values(versions)) for (const part of [...version.exterior, ...version.interior]) part.geometry.dispose();
      for (const material of Object.values(page.mats)) { for (const v of Object.values(material)) if (v?.isTexture) textures.add(v); material.dispose(); }
      textures.forEach((t) => t.dispose());
    },
  };
}

/** A house-space point (x, z) of a house at `site` ({ x, z, yaw }) in world x, z. */
export function homesteadPoint(site, x, z) {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
  return { x: site.x + x * c + z * s, z: site.z - x * s + z * c };
}

/**
 * How a house would sit at (x, z) facing `yaw` (its door looks along +z turned by yaw). heightAt is
 * the terrain sampler. Returns the floor line `y`, the drop to the lowest ground under the plinth,
 * the ground in front of the step and how many extra treads the porch needs.
 */
export function seatHomestead(heightAt, site, biome = "forest") {
  const f = HOMESTEAD_FOOTPRINT, plinth = HOMESTEAD_PLINTHS[biome];
  let high = -Infinity, low = Infinity;
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const p = homesteadPoint(site, -f.halfX + (2 * f.halfX * i) / 6, f.back + ((plinth.z + plinth.depth / 2 - f.back) * j) / 6);
    const h = heightAt(p.x, p.z); high = Math.max(high, h); low = Math.min(low, h);
  }
  const y = high - 0.02; // the plinth's underside (0.025 below the floor line) is in the ground at the highest corner
  // The ground the porch steps come down onto: the lowest under the step and the two treads' run beyond it.
  let front = Infinity;
  for (const dx of [-HOMESTEAD_STEP.width / 2, 0, HOMESTEAD_STEP.width / 2]) for (const dz of [-plinth.stepDepth / 2, plinth.stepDepth / 2, plinth.stepDepth / 2 + 1.4]) {
    const p = homesteadPoint(site, dx, plinth.stepZ + dz); front = Math.min(front, heightAt(p.x, p.z));
  }
  const gap = Math.max(0, y - front); // floor line above the ground in front of the step
  return { y, high, low, drop: y - low, front, gap, treads: Math.ceil(Math.max(0, gap - 0.04) / HOMESTEAD_STEP.rise) };
}

/**
 * One house. `site` = { x, z, yaw }, `seat` from seatHomestead. Returns the group to add to the
 * world, the pieces the player walks on, the pieces that stop the player, and update(position).
 */
export function buildHomestead(THREE, kit, biome, site, seat, { name = "homestead" } = {}) {
  const version = kit.versions[biome], plinth = HOMESTEAD_PLINTHS[biome], { W, D, wallH, floorY } = kit.dims;
  if (!version) throw new Error("Unknown homestead version: " + biome);
  const group = new THREE.Group();
  group.name = name; group.position.set(site.x, seat.y, site.z); group.rotation.y = site.yaw;
  group.userData = { role: "owner-homestead", biome, site: { ...site }, seat: { ...seat } };
  const add = (parent, parts, label) => parts.map((part) => {
    const mesh = new THREE.Mesh(part.geometry, part.material);
    mesh.name = `${name}-${label}-${part.material.name || "piece"}`; mesh.castShadow = part.castShadow; mesh.receiveShadow = true;
    parent.add(mesh); return mesh; // drawn only: the boxes below are what the game walks on and into
  });
  add(group, version.exterior, "exterior");
  const interior = new THREE.Group(); interior.name = name + "-interior"; group.add(interior);
  add(interior, version.interior, "interior");

  // Foundation and porch treads: this house's own, from the ground it stands on.
  const stone = kit.materials[plinth.stone], floors = [], colliders = [];
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const block = (material, w, h, d, x, y, z, label) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z); mesh.name = `${name}-${label}`; mesh.castShadow = mesh.receiveShadow = material !== hidden;
    group.add(mesh); return mesh;
  };
  const depth = seat.drop + 0.45; // from just inside the plinth down to 0.4 m below the lowest ground
  block(stone, plinth.width - 0.5, depth + 0.05, plinth.depth - 0.5, 0, 0.05 - (depth + 0.05) / 2, plinth.z, "foundation");
  for (const [i, f] of plinth.footings.entries()) block(stone, f.w, f.top + depth + 0.3, f.d, f.x, f.top - (f.top + depth + 0.3) / 2, f.z, "footing-" + i);
  // Under the page's own step: a solid block to the ground, then one tread per 0.3 m still to go.
  const stepMat = kit.materials[plinth.stepMat];
  const underStep = seat.gap + 0.45;
  block(stepMat, HOMESTEAD_STEP.width - 0.3, underStep, plinth.stepDepth - 0.2, 0, 0.02 - underStep / 2, plinth.stepZ, "step-base");
  let treadZ = plinth.stepZ + plinth.stepDepth / 2 + HOMESTEAD_STEP.tread / 2 - 0.04;
  for (let k = 1; k <= seat.treads; k++) {
    const top = HOMESTEAD_STEP.top - k * HOMESTEAD_STEP.rise, height = top + seat.gap + 0.45;
    floors.push(block(stepMat, HOMESTEAD_STEP.width, height, HOMESTEAD_STEP.tread, 0, top - height / 2, treadZ, "tread-" + k));
    treadZ += HOMESTEAD_STEP.tread - 0.02;
  }
  // Ground: the plinth, the page's step and the room floor (flat boxes, quicker to walk on than the drawn pieces).
  floors.push(
    block(hidden, plinth.width - 0.6, PLINTH_TOP, plinth.depth - 0.6, 0, PLINTH_TOP / 2, plinth.z, "plinth-floor"),
    block(hidden, HOMESTEAD_STEP.width - 0.4, HOMESTEAD_STEP.top, plinth.stepDepth - 0.2, 0, HOMESTEAD_STEP.top / 2, plinth.stepZ, "step-floor"),
    block(hidden, W - 0.65, 0.16, D - 0.65, 0, floorY + 0.04, 0, "room-floor"),
  );
  // Walls: the five boxes of the page's own walk mode, floor to wall top.
  kit.wallColliders.forEach((c, i) => colliders.push(block(hidden, c.maxX - c.minX, wallH, c.maxZ - c.minZ, (c.minX + c.maxX) / 2, floorY + wallH / 2, (c.minZ + c.maxZ) / 2, "wall-" + i)));
  for (const piece of [...floors, ...colliders]) piece.userData.ownerInstanceId = "atlas:homestead";
  group.updateMatrixWorld(true);
  return {
    group, interior, floors, colliders, biome, site, seat,
    update(position) {
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return;
      const d = Math.hypot(position.x - site.x, position.z - site.z);
      interior.visible = d < (interior.visible ? INTERIOR_DISTANCE + 8 : INTERIOR_DISTANCE);
    },
    dispose() {
      group.removeFromParent();
      for (const piece of group.children) if (piece.geometry?.type === "BoxGeometry") piece.geometry.dispose();
      hidden.dispose();
    },
  };
}
