// The atlas page's own bushes and bamboo, replaced (owner, 2026-12-05, with screenshots: "You'll see
// green rocks that are moving. They might be bushes. You can replace those with the bushes I'll give
// you"; "the area where it shows, I believe that's supposed to be bamboo").
//
//   - The "green rocks": the page scatters 850 bushes that are plain 20-sided balls (an icosahedron,
//     radius 1.15 m) with its wind hook, which pushes the whole ball about. 316 of them are still on
//     the map (the rest stood round the sanctum, in a town or on a road and were cleared earlier).
//     Each one left becomes a bush of the owner's bush studio at the same spot, in the species of its
//     ground, and the balls are drawn no more.
//   - The "bamboo": bare 9.5 m sticks without nodes or leaves, 160 of them on the Bamboo Slope
//     (MAP39). Each becomes a clump of jointed culms with leaves (atlasStandIns.mjs: a stand-in, the
//     owner's files have no bamboo). The sticks are no longer drawn; each stays as the thin solid
//     post the runtime already made of it, in the middle of its clump.
// Run after the runtime has cleared the page's scatter from roads, towns and the sanctum's surroundings.
import { bushSpeciesAt } from "./atlasBushes.mjs";
import { buildBambooClumpGeometry } from "./atlasStandIns.mjs";

export const isPageBush = (mesh) => !!mesh?.isInstancedMesh && mesh.geometry?.type === "IcosahedronGeometry" && mesh.geometry.parameters?.radius === 1.15 && mesh.geometry.parameters?.detail === 1;
export const isPageBamboo = (mesh) => !!mesh?.isInstancedMesh && mesh.geometry?.type === "CylinderGeometry" && mesh.geometry.parameters?.height === 9.5;

export const BAMBOO_FIELD = Object.freeze({ cell: 48, near: 42, far: 280 });

const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123; return v - Math.floor(v); };

export function replacePageScatter(THREE, world, { bushField = null, fields = null, parent = world.root, layout = BAMBOO_FIELD } = {}) {
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3();
  const each = (mesh, visit) => { for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, matrix); position.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld); visit(position.x, position.z, i); } };
  const lowest = (x, z, spread) => { let low = world.getTerrainHeight(x, z); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6; low = Math.min(low, world.getTerrainHeight(x + Math.cos(a) * spread, z + Math.sin(a) * spread)); } return low; };
  const result = { bushes: 0, bamboo: 0, bushMeshes: 0, bambooMeshes: 0 };
  const meshes = []; world.scatterGroup.traverse((o) => { if (o.isInstancedMesh) meshes.push(o); });

  // Bushes.
  if (bushField) for (const mesh of meshes.filter(isPageBush)) {
    const points = [];
    each(mesh, (x, z, i) => {
      const f = fields?.(x, z) || {}, s = 0.8 + hash(i, 3) * 0.5;
      points.push({ x, z, y: lowest(x, z, s) - 0.03, s, rot: hash(i, 7) * Math.PI * 2, species: bushSpeciesAt(x, z, f, hash(i, 11)) });
    });
    bushField.add(points); result.bushes += points.length; result.bushMeshes++;
    mesh.userData.pageBushesReplaced = mesh.count; mesh.count = 0; mesh.visible = false;
  }

  // Bamboo.
  const root = new THREE.Group(); root.name = "atlas-bamboo-clumps";
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.02, flatShading: true, side: THREE.DoubleSide }); material.name = "stand-in-bamboo";
  const near = buildBambooClumpGeometry(THREE), far = buildBambooClumpGeometry(THREE, { far: true }), groups = [], dummy = new THREE.Object3D();
  for (const mesh of meshes.filter(isPageBamboo)) {
    const cells = new Map();
    each(mesh, (x, z, i) => {
      const key = Math.floor(x / layout.cell) + "," + Math.floor(z / layout.cell); if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push({ x, z, y: lowest(x, z, 0.6) - 0.04, s: 0.82 + hash(i, 5) * 0.36, rot: hash(i, 9) * Math.PI * 2 });
    });
    for (const points of cells.values()) {
      const make = (geometry, name) => {
        const batch = new THREE.InstancedMesh(geometry, material, points.length);
        points.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.rot, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); batch.setMatrixAt(i, dummy.matrix); });
        batch.instanceMatrix.needsUpdate = true; batch.computeBoundingBox(); batch.computeBoundingSphere();
        batch.name = name; batch.castShadow = false; batch.receiveShadow = true; batch.raycast = () => {}; batch.matrixAutoUpdate = false; batch.visible = false;
        batch.userData.ownerBotanicalVisual = true; batch.userData.standIn = true; root.add(batch); return batch;
      };
      const x = points.reduce((s, p) => s + p.x, 0) / points.length, z = points.reduce((s, p) => s + p.z, 0) / points.length;
      groups.push({ x, z, half: Math.max(...points.map((p) => Math.hypot(p.x - x, p.z - z))), near: make(near, "bamboo-clumps"), far: make(far, "bamboo-clumps-far") });
      result.bamboo += points.length;
    }
    mesh.userData.pageBambooReplaced = mesh.count; mesh.visible = false; result.bambooMeshes++;
  }
  parent.add(root); root.updateMatrixWorld(true);
  const within = (d, was, limit) => d < (was ? limit + 14 : limit);
  return {
    ...result, root, triangles: { bambooNear: near.attributes.position.count / 3, bambooFar: far.attributes.position.count / 3 },
    update(p) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return;
      for (const g of groups) {
        const d = Math.hypot(p.x - g.x, p.z - g.z) - g.half;
        g.near.visible = within(d, g.near.visible, layout.near);
        g.far.visible = !g.near.visible && within(d, g.far.visible, layout.far);
      }
    },
    dispose() { root.removeFromParent(); near.dispose(); far.dispose(); material.dispose(); for (const g of groups) { g.near.dispose?.(); g.far.dispose?.(); } },
  };
}
