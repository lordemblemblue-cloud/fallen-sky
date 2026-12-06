// Stage 02 review port: replace only legacy scatter grass geometry on the existing atlas.
// No new world, terrain mesh, heightfield, quest, road or town is constructed.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { readAtlasRoadSections, createLandscapeGuard } from "./landscapeGeometry.mjs";

export function makeNaturalGrassGeometry(THREE) {
  const parts = [];
  for (let k = 0; k < 5; k++) {
    const a = k * 2.39996323, h = .22 + (k % 3) * .075;
    const w = .065 + (k % 2) * .015, arch = .095 + (k % 3) * .045;
    const g = new THREE.PlaneGeometry(w, h, 1, 3);
    g.translate(0, h / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / h;
      const x = p.getX(i) * Math.max(.06, Math.sin(t * Math.PI) * (1 - t * .25));
      p.setX(i, x);
      p.setZ(i, Math.sin(t * Math.PI * .85) * arch + Math.abs(x) * .18);
    }
    g.rotateX(.24 + (k % 3) * .13);
    g.rotateY(a);
    g.translate(Math.sin(a) * .045, 0, Math.cos(a) * .045);
    g.computeVertexNormals();
    parts.push(g);
  }
  const geometry = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function legacyGrassKind(mesh) {
  if (!mesh.isInstancedMesh || mesh.geometry?.type !== "ConeGeometry") return null;
  const p = mesh.geometry.parameters;
  if (p.radius === .18 && p.height === 1.15 && p.radialSegments === 3) return "meadow";
  if (p.radius === .28 && p.height === 1.35 && p.radialSegments === 4) return "lunar";
  return null; // Never replace flowers, trees, or landmark cones.
}

export function installNaturalAtlasGrass(THREE, world) {
  const old = world.scatterGroup.children.filter(mesh => legacyGrassKind(mesh));
  if (!old.length) return { replaced: 0, kept: 0, excluded: 0, batches: 0 };
  // Use real road geometry, not a review-map coordinate list. Abort this pass if its
  // format changed; preserve the current atlas rather than risking its gameplay.
  let guard;
  try {
    guard = createLandscapeGuard({
      roadSections: [...readAtlasRoadSections(world.compactedRoadSegments), ...(world.trailSections || [])], // and the mountain trail
      terrainCellSize: world.WORLD_SIZE / 240, roadClearance: 2
    });
  } catch {
    return { replaced: 0, kept: 0, excluded: 0, batches: 0, skipped: "road-guard-unavailable" };
  }
  const geo = makeNaturalGrassGeometry(THREE);
  const matrix = new THREE.Matrix4(), pos = new THREE.Vector3(), color = new THREE.Color();
  let kept = 0, excluded = 0, batches = 0;
  for (const mesh of old) {
    const kind = legacyGrassKind(mesh), material = mesh.material.clone();
    material.name = "Stage02-" + kind;
    material.side = THREE.DoubleSide;
    material.normalMap = null;
    material.roughnessMap = null;
    material.roughness = .95;
    material.metalness = 0;
    // Three's material.clone does not copy an instance's shader callback.
    material.onBeforeCompile = mesh.material.onBeforeCompile;
    material.customProgramCacheKey = () => "owner-atlas-stage02-grass-" + kind;
    const groups = new Map();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      pos.setFromMatrixPosition(matrix);
      const h = world.getTerrainHeight(pos.x, pos.z);
      if (!Number.isFinite(h) || h < .8 || !guard.allowsProp(pos.x, pos.z, .5) || (world.landscapeSurface?.dirtAt?.(pos.x, pos.z) ?? 0) > .48) {
        excluded++; continue;
      }
      // Preserve original world coordinates and rotations; root blades at the current
      // authoritative height, never at an elevation copied from the preview.
      matrix.elements[13] = h - .025;
      const key = Math.floor(pos.x / 128) + "," + Math.floor(pos.z / 128);
      if (!groups.has(key)) groups.set(key, []);
      if (mesh.instanceColor) mesh.getColorAt(i, color);
      groups.get(key).push({ matrix: matrix.clone(), color: mesh.instanceColor ? color.clone() : null });
      kept++;
    }
    for (const [key, entries] of groups) {
      const batch = new THREE.InstancedMesh(geo, material, entries.length);
      batch.name = "atlas-natural-grass-" + kind + "-" + key;
      batch.castShadow = false;
      batch.receiveShadow = true;
      batch.frustumCulled = true;
      for (let i = 0; i < entries.length; i++) {
        batch.setMatrixAt(i, entries[i].matrix);
        if (entries[i].color) batch.setColorAt(i, entries[i].color);
      }
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
      batch.computeBoundingBox();
      batch.computeBoundingSphere();
      world.scatterGroup.add(batch);
      batches++;
    }
    world.scatterGroup.remove(mesh);
    mesh.dispose();
    mesh.geometry.dispose(); // generated uniquely for this legacy scatter mesh
    // Original material is shared with other atlas flora; do not dispose it.
    if (!groups.size) material.dispose();
  }
  if (!batches) geo.dispose();
  return { replaced: old.length, kept, excluded, batches };
}
