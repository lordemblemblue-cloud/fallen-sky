// Landscape review numbers for the owner atlas (2026-12-04, Claude). Run from the repository root:
//   node tools/fallen-sky-atlas/landscape-review/landscapeStats.mjs
// Prints: build time, the biome terrain and surface results, forest counts and triangles, root contact for
// the low-poly forest and the botanical trees, sky island clearance, and visible triangles at a few spots.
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
const { deltaAt, ...terrain } = w.biomeTerrain;
console.log("biome terrain", JSON.stringify({ ...terrain, towns: terrain.towns?.map((t) => `${t.code}@${t.target.toFixed(2)}`) }));
console.log("biome surface (vertices)", JSON.stringify(w.biomeSurface));
console.log("grass", JSON.stringify(w.naturalGrass));
const f = w.lowPolyForest;
console.log("low-poly forest", f.skipped || "", "trees", f.trees?.length, JSON.stringify(f.counts), "cells", f.groupCount);
console.log("botanical trees", w.botanicalReview.trees, "flowers", w.botanicalReview.flowers);

// Root contact: every root tip of every low-poly tree on or below the ground.
const spreads = { pine: 0.48, frostPine: 0.48, oak: 0.62, maple: 0.52 };
let worst = 0, floating = 0;
for (const t of f.trees || []) {
  const r = spreads[t.species] * t.s; let g = -Infinity;
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g = Math.max(g, (t.y - 0.04 * t.s) - w.getTerrainHeight(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r)); }
  worst = Math.max(worst, g); if (g > 0.02) floating++;
}
console.log("forest root tips above ground: trees", floating, "worst gap m", worst.toFixed(3));

// Sky islands: underside versus the highest ground beneath each.
const glider = createAtlasWindGlider(THREE, w);
for (const v of w.activeVortices.filter((x) => x.id !== "ocean")) {
  glider.updateFocus({ x: v.group.position.x, y: v.group.position.y, z: v.group.position.z });
  const island = w.worldRoot.children.find((c) => c.name === "owner-atlas-sky-destinations")?.children[0];
  if (!island) { console.log("island", v.id, "not loaded"); continue; }
  const b = new THREE.Box3().setFromObject(island); let ground = -Infinity;
  for (let x = b.min.x; x <= b.max.x; x += 10) for (let z = b.min.z; z <= b.max.z; z += 10) ground = Math.max(ground, w.getTerrainHeight(x, z));
  console.log("island", island.name, "underside", b.min.y.toFixed(1), "highest ground under it", ground.toFixed(1));
  glider.updateFocus({ x: 5000, y: 0, z: 5000 });
}
glider.dispose();

// Visible triangles (no frustum culling) at a few player positions.
for (const p of [{ x: -300, y: 6, z: -100 }, { x: 0, y: 3, z: -14 }, { x: -600, y: 60, z: 500 }, { x: 0, y: 300, z: 0 }]) {
  rt.updateFocus(p);
  let near = 0, far = 0;
  f.root?.children.forEach((g) => { if (!g.visible) return; g.children.forEach((m) => { const t = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * m.count; if (m.material.name === "lowpoly-tree-far") far += t; else near += t; }); });
  console.log("at", JSON.stringify(p), "forest triangles near", Math.round(near), "far", Math.round(far));
}
rt.dispose();
