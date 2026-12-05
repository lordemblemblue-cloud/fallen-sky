// Landscape review numbers for the owner atlas (2026-12-04, Claude; second pass the same day).
// Run from the repository root:  node tools/fallen-sky-atlas/landscape-review/landscapeStats.mjs
// Prints: build time, the terrain, surface and facet results, forest and prop counts, root contact for
// the forest and the props, sky island clearance, the drawn ground against the height sampler, and the
// triangles drawn at a few player positions (no frustum culling).
/* global console, process, performance */
import * as THREE from "three";
import path from "node:path";
import { pathToFileURL } from "node:url";
const root = process.cwd();
const mod = (p) => import(pathToFileURL(path.join(root, p)).href);
const { atlasCanvasDocument: document } = await mod("tests/game3d/worlds/fallenSkyAtlas/canvasStub.mjs");
globalThis.document ??= document;
const { createOwnerAtlasRuntime } = await mod("src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs");
const { createAtlasWindGlider } = await mod("src/components/game3d/worlds/fallenSkyAtlas/vortex/windGlider.mjs");

const scene = new THREE.Scene();
const t0 = performance.now();
const rt = createOwnerAtlasRuntime(THREE, scene, { document });
const w = rt.world;
console.log("build ms", Math.round(performance.now() - t0));
const dunes = w.biomeTerrain.dunes;
console.log("terrain", JSON.stringify({ ...w.biomeTerrain, deltaAt: undefined, dunes: undefined, towns: w.biomeTerrain.towns?.map((t) => `${t.code}@${t.target.toFixed(2)}`) }));
console.log("dunes", dunes.length, "tallest", Math.max(...dunes.map((d) => d.height)).toFixed(1), "m; over 12 m:", dunes.filter((d) => d.height >= 12).length);
console.log("surface (grid vertices)", JSON.stringify(w.biomeSurface));
console.log("facets", JSON.stringify({ triangles: w.terrainFacets.triangles, facets: w.terrainFacets.facets }));
const grid = w.terrainGrid; let low = Infinity, high = -Infinity;
for (let i = 0; i < grid.p.count; i++) { const y = grid.p.getY(i); low = Math.min(low, y); high = Math.max(high, y); }
console.log("ground height m", low.toFixed(1), "to", high.toFixed(1));
const f = w.lowPolyForest, props = w.studioProps;
console.log("low-poly forest", f.skipped || "", "trees", f.trees?.length, JSON.stringify(f.counts), "cells", f.groupCount);
console.log("studio props", props.skipped || "", JSON.stringify(props.counts), "groups", props.groupCount, "triangles each", JSON.stringify(props.triangles));
console.log("botanical trees", w.botanicalReview.trees, "flowers", w.botanicalReview.flowers, "grass blades", JSON.stringify(w.naturalGrass));

// Root contact: every root tip of every low-poly tree, and the footprint of every prop, on or below the ground.
const spreads = { pine: 0.48, frostPine: 0.48, oak: 0.62, maple: 0.52, palm: 0.3 };
const contact = (list, radius, sink) => {
  let worst = 0, floating = 0;
  for (const t of list) {
    const r = radius(t); let gap = -Infinity;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; gap = Math.max(gap, (t.y + sink(t)) - w.getTerrainHeight(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r)); }
    worst = Math.max(worst, gap); if (gap > 0.02) floating++;
  }
  return `floating ${floating} of ${list.length}, worst gap ${worst.toFixed(3)} m`;
};
console.log("forest root tips:", contact(f.trees || [], (t) => spreads[t.species] * t.s, (t) => -0.04 * t.s));
// Each piece is set at the lowest ground under its footprint; this checks its centre is never above the ground there.
const centred = (list) => { let worst = -Infinity; for (const p of list) worst = Math.max(worst, p.y - w.getTerrainHeight(p.x, p.z)); return `${list.length} pieces, highest base above ground ${worst.toFixed(3)} m`; };
for (const kind of ["rocks", "bushes", "flowers", "grass"]) console.log(kind + ":", centred(props.plan?.[kind] || []));

// The drawn ground against the height sampler.
const ray = new THREE.Raycaster(); let gap = 0, misses = 0;
for (let k = 0; k < 600; k++) {
  const x = (((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1 * 2 - 1) * 960, z = (((Math.sin(k * 78.233) * 12345.678) % 1 + 1) % 1 * 2 - 1) * 960;
  ray.set(new THREE.Vector3(x, 2000, z), new THREE.Vector3(0, -1, 0));
  const hit = ray.intersectObject(w.terrainMesh, false)[0];
  if (!hit) { misses++; continue; }
  gap = Math.max(gap, Math.abs(hit.point.y - w.getTerrainHeight(x, z)));
}
console.log("drawn ground vs height sampler: worst gap m", gap.toFixed(5), "misses", misses);

// Sky islands: underside versus the highest ground beneath each.
const glider = createAtlasWindGlider(THREE, w);
for (const v of w.activeVortices.filter((x) => x.id !== "ocean")) {
  glider.updateFocus({ x: v.group.position.x, y: v.group.position.y, z: v.group.position.z });
  const island = w.worldRoot.children.find((c) => c.name === "owner-atlas-sky-destinations")?.children[0];
  if (!island) { console.log("island", v.id, "not loaded"); continue; }
  const b = new THREE.Box3().setFromObject(island); let ground = -Infinity;
  for (let x = b.min.x; x <= b.max.x; x += 10) for (let z = b.min.z; z <= b.max.z; z += 10) ground = Math.max(ground, w.getTerrainHeight(x, z));
  console.log("island", island.name, "underside", b.min.y.toFixed(1), "highest ground under it", ground.toFixed(1), "clear", (b.min.y - ground).toFixed(1));
  glider.updateFocus({ x: 5000, y: 0, z: 5000 });
}
glider.dispose();

// Triangles drawn (no frustum culling) at a few player positions.
const tris = (m) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1);
for (const p of [{ x: -300, y: 6, z: -100, at: "west woods" }, { x: 0, y: 3, z: -14, at: "hub" }, { x: 720, y: 9, z: -100, at: "oasis" }, { x: 560, y: 12, z: -600, at: "dunes" }, { x: -600, y: 60, z: 500, at: "snowlands" }, { x: 0, y: 300, z: 0, at: "300 m up" }]) {
  p.y = Math.max(p.y, w.getTerrainHeight(p.x, p.z) + 1.7);
  rt.updateFocus(p);
  let near = 0, far = 0, prop = 0;
  f.root?.children.forEach((g) => { if (g.visible) g.children.forEach((m) => { if (m.material.name === "lowpoly-tree-far") far += tris(m); else near += tris(m); }); });
  props.root?.children.forEach((m) => { if (m.visible) prop += tris(m); });
  console.log("at", p.at, `(${p.x}, ${p.z})`, "forest near", Math.round(near), "far", Math.round(far), "props", Math.round(prop), "ground", tris(w.terrainMesh));
}
const t1 = performance.now(); for (let k = 0; k < 200; k++) rt.updateFocus({ x: -300 + k, y: 6, z: -100 });
console.log("updateFocus ms per call", ((performance.now() - t1) / 200).toFixed(3));
rt.dispose();
