// Turns one of the owner's built specimens (hundreds to thousands of small meshes: every leaf is its
// own mesh on their page) into one geometry per material, in the specimen's own space, so the world
// can draw every copy of a species with one instanced mesh per material. Nothing is moved or resized:
// each part keeps the page's world transform. What the page animates per part is carried in vertex
// attributes for landscapeMotion.mjs (branch pivots and axes, snow mantle frames, flutter axes).
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const KEEP = new Set(["position", "normal", "uv"]);

function materialSignature(m) {
  // The page makes a new, identical snow material for every branch: same type and values = one material.
  return [m.type, m.color?.getHexString?.(), m.roughness, m.metalness, m.map?.uuid, m.side, m.alphaTest,
    m.transparent, m.opacity, m.normalMap?.uuid, m.bumpMap?.uuid, m.roughnessMap?.uuid, m.flatShading].join("|");
}

function partGeometry(THREE, mesh, matrix) {
  let g = mesh.geometry.clone();
  for (const name of Object.keys(g.attributes)) if (!KEEP.has(name)) g.deleteAttribute(name);
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.index) {
    const n = g.attributes.position.count, index = new Uint32Array(n);
    for (let i = 0; i < n; i++) index[i] = i;
    g.setIndex(new THREE.BufferAttribute(index, 1));
  }
  g.applyMatrix4(matrix);
  return g;
}

function fill(THREE, geometry, name, size, values) {
  const n = geometry.attributes.position.count, a = new Float32Array(n * size);
  for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) a[i * size + k] = values[k];
  geometry.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
}

function mergeByMaterial(THREE, parts) {
  const byKey = new Map();
  for (const p of parts) {
    const key = materialSignature(p.material);
    if (!byKey.has(key)) byKey.set(key, { material: p.material, geometries: [] });
    byKey.get(key).geometries.push(p.geometry);
  }
  const out = [];
  for (const { material, geometries } of byKey.values()) {
    const geometry = mergeGeometries(geometries, false);
    geometries.forEach((g) => g.dispose());
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    out.push({ material, geometry, triangles: geometry.index.count / 3 });
  }
  return out;
}

/**
 * A tree specimen (the page's treeData) -> { parts: [{material, geometry, triangles}], branches, triangles }.
 * branches[i]: the page's branch record values the runtime needs (pivot, phase, strength, snow, size).
 */
export function bakeOwnerTree(THREE, treeData) {
  const group = treeData.group;
  group.position.set(0, 0, 0);
  group.updateMatrixWorld(true);
  const branchOfPivot = new Map(), heartOf = new Map(), pillowOf = new Map();
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const branches = treeData.branches.map((b, id) => {
    branchOfPivot.set(b.pivot, id);
    heartOf.set(b.socketHeartMesh, id);
    for (const sp of b.snowPillows) pillowOf.set(sp.mesh, { id, pad: sp.basePad * 0.35 });
    b.pivot.matrixWorld.decompose(v, q, s);
    return {
      id, pivot: v.clone(), quaternion: q.clone(),
      axisX: new THREE.Vector3(1, 0, 0).applyQuaternion(q), axisZ: new THREE.Vector3(0, 0, 1).applyQuaternion(q),
      phase: b.phase, hasSnow: b.hasSnow, strength: b.strength, rBase: b.rBase, length: b.length,
    };
  });
  const parts = [];
  group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const heartId = heartOf.get(mesh);
    let hidden = false;
    for (let o = mesh; o && o !== group; o = o.parent) if (o.visible === false && o !== mesh) hidden = true;
    if (hidden || (!mesh.visible && heartId === undefined)) return;
    let id = heartId ?? -1;
    if (heartId === undefined) for (let o = mesh.parent; o && o !== group; o = o.parent) if (branchOfPivot.has(o)) { id = branchOfPivot.get(o); break; }
    const pillow = pillowOf.get(mesh);
    const kind = heartId !== undefined ? 1 : pillow ? 2 : 0;
    const geometry = partGeometry(THREE, mesh, mesh.matrixWorld);
    const b = id >= 0 ? branches[id] : null;
    fill(THREE, geometry, "aLsBranch", 4, [id, kind, pillow ? pillow.pad : 0, b?.hasSnow ? 1 : 0]);
    fill(THREE, geometry, "aLsPivot", 4, b ? [b.pivot.x, b.pivot.y, b.pivot.z, b.phase] : [0, 0, 0, 0]);
    fill(THREE, geometry, "aLsAxisX", 3, b ? b.axisX.toArray() : [1, 0, 0]);
    fill(THREE, geometry, "aLsAxisZ", 3, b ? b.axisZ.toArray() : [0, 0, 1]);
    if (pillow) {
      const parent = mesh.parent;
      const origin = new THREE.Vector3().setFromMatrixPosition(parent.matrixWorld);
      const axisY = new THREE.Vector3().setFromMatrixColumn(parent.matrixWorld, 1).normalize();
      fill(THREE, geometry, "aLsSnowO", 3, origin.toArray());
      fill(THREE, geometry, "aLsSnowY", 3, axisY.toArray());
    } else {
      fill(THREE, geometry, "aLsSnowO", 3, [0, 0, 0]);
      fill(THREE, geometry, "aLsSnowY", 3, [0, 1, 0]);
    }
    parts.push({ material: mesh.material, geometry });
  });
  const merged = mergeByMaterial(THREE, parts);
  return { parts: merged, branches, triangles: merged.reduce((n, p) => n + p.triangles, 0) };
}

/**
 * A FloraForge plant (buildPlantSpecies result) -> { parts, triangles }. The page's flutter sets each
 * flutter part's rotation.z every frame (overwriting the tilt it was built with), so the bake takes the
 * parts as the page shows them while they move: built tilt about z replaced by the flutter angle.
 */
export function bakeOwnerPlant(THREE, plant) {
  const { root, upperPivot, flutterParts } = plant;
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.setScalar(1);
  flutterParts.forEach((m) => { m.rotation.z = 0; });
  root.updateMatrixWorld(true);
  const flutterSign = new Map(flutterParts.map((m, f) => [m, f % 2 === 0 ? 1 : -1]));
  const upperY = upperPivot.position.y;
  const parts = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    let upper = 0;
    for (let o = mesh.parent; o && o !== root; o = o.parent) if (o === upperPivot) upper = 1;
    const sign = flutterSign.get(mesh) ?? 0;
    const geometry = partGeometry(THREE, mesh, mesh.matrixWorld);
    fill(THREE, geometry, "aLsPlant", 4, [upper, sign, upperY, 0]);
    const origin = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
    const axis = new THREE.Vector3().setFromMatrixColumn(mesh.matrixWorld, 2).normalize();
    fill(THREE, geometry, "aLsFlutO", 3, origin.toArray());
    fill(THREE, geometry, "aLsFlutAxis", 3, axis.toArray());
    parts.push({ material: mesh.material, geometry });
  });
  const merged = mergeByMaterial(THREE, parts);
  return { parts: merged, triangles: merged.reduce((n, p) => n + p.triangles, 0) };
}

/** The owner's stone pavement tile (createBeveledStoneTile group) -> { parts, triangles }. */
export function bakeOwnerTile(THREE, tileGroup) {
  tileGroup.position.set(0, 0, 0); tileGroup.rotation.set(0, 0, 0); tileGroup.scale.setScalar(1);
  tileGroup.updateMatrixWorld(true);
  const parts = [];
  tileGroup.traverse((mesh) => { if (mesh.isMesh) parts.push({ material: mesh.material, geometry: partGeometry(THREE, mesh, mesh.matrixWorld) }); });
  const merged = mergeByMaterial(THREE, parts);
  return { parts: merged, triangles: merged.reduce((n, p) => n + p.triangles, 0) };
}

/** The triangles of one branch of a baked tree part (for the falling debris of a snapped branch). */
export function branchSubset(THREE, geometry, branchId) {
  const info = geometry.attributes.aLsBranch, index = geometry.index.array;
  const picked = [];
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t];
    if (info.getX(a) === branchId && info.getY(a) !== 1) picked.push(index[t], index[t + 1], index[t + 2]);
  }
  if (!picked.length) return null;
  const g = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "uv"]) g.setAttribute(name, geometry.attributes[name]);
  g.setIndex(picked);
  return g;
}
