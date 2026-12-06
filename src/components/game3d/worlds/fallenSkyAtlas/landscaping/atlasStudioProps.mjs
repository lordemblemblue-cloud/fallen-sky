// Rocks, bushes and wildflowers for the owner's atlas, from the owner's "Interactive Low-Poly
// Environment Assets Studio" (and the same three systems in the rolling-mound terrain viewer):
//   - CarvedRockSystem: the crag, monolith and mossy boulders (icosahedron carved by cleave planes,
//     Voronoi cavities and strata, coloured per facet with dent shading and moss on upward faces);
//   - FoliagePropSystem "wildflowers": golden marigolds, violet bellflowers and meadow sage spikes.
// Bushes (owner, 2026-12-05: "you replace all of them with the one I gave you"): the seven species of
// the owner's botanical bush studio, by the ground they stand on (layout/atlasBushes.mjs). This file
// decides where they stand; the studio's own "bush" prop that stood here before is gone.
// The geometry below is the studio's own (same seeds, proportions, palettes and facet shading). The
// studio's wind and touch sway (a WebGL shader hook the game's WebGPU renderer ignored) runs on both
// renderers through landscaping/floraMotion.mjs (owner 2026-12-06), on the flowers, the grass and the
// bushes; each flower cluster takes its near or far version by its own distance (floraDetail.mjs). Not
// ported: its stone sparks and drifting petals, and its texture maps (the facets carry their own colours).
// Grass tufts use the blade of the owner's foliage studio (GrassClusterSystem: tapered, V-folded,
// leaning at rest, the studio's four blade tints), with two segments in place of five and a tuft of
// blades baked into one piece: the studio's 9,600 separate blades with a wind shader do not carry
// across a 2 km map or onto WebGPU.
// Added here, and not the owner's: a sandstone and a snow-capped boulder (the crag and mossy shapes
// with other tones) for the desert and the snowlands, and a lighter far version of the plants.
//
// Placement follows issue #680 (owner, 2026-12-03): rocks in irregular clusters, bushes and flowers
// at woodland edges, in glades and round the towns, none on roads, map footprints or water. Every
// piece is set at the lowest ground under its footprint and sunk a little, as the studio sets its own
// (rocks by 8 % of their size), so nothing floats.
import { installFloraDetail, fixedInstanceCount } from "./floraDetail.mjs";
import { cellHash, gfbm } from "./atlasTerrainForms.mjs";
import { atlasLandscapeProtection } from "./atlasSurfaceReview.mjs";
import { createBushKit, installBushField, bushSpeciesAt } from "../layout/atlasBushes.mjs";
import { planRoadVerges } from "../layout/atlasRoadVerges.mjs";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- carved rocks (studio: CarvedRockSystem._buildCarvedRockMesh) ---------------------------------
const ROCK_SHAPES = {
  crag: { seed: 11, cavities: 11, moss: 0.82, mossBlend: 0.45, palette: { deepDent: "#2d3138", midStone: "#646b75", ridgeHighlight: "#9ca3af", moss: "#4d6b34" } },
  monolith: { seed: 37, cavities: 11, moss: 0.82, mossBlend: 0.45, palette: { deepDent: "#272932", midStone: "#525866", ridgeHighlight: "#8b93a4", moss: "#3f5c38" } },
  mossy: { seed: 73, cavities: 14, moss: 0.52, mossBlend: 0.88, palette: { deepDent: "#302d29", midStone: "#6e685f", ridgeHighlight: "#a39b8e", moss: "#4c7c2b" } },
  // Not from the studio: its crag in sandstone tones, and its mossy boulder with snow where the moss was.
  sandstone: { shape: "crag", seed: 11, cavities: 11, moss: 0.86, mossBlend: 0.5, palette: { deepDent: "#5b4630", midStone: "#a88355", ridgeHighlight: "#d8b783", moss: "#e2c391" } },
  snowy: { shape: "mossy", seed: 73, cavities: 14, moss: 0.42, mossBlend: 0.96, palette: { deepDent: "#343944", midStone: "#737b87", ridgeHighlight: "#aab2bf", moss: "#f1f6fb" } },
};
export const ROCK_KINDS = Object.freeze(Object.keys(ROCK_SHAPES));

export function buildCarvedRockGeometry(THREE, kind = "crag") {
  const spec = ROCK_SHAPES[kind]; if (!spec) throw new Error(`Unknown rock ${kind}`);
  const archetype = spec.shape || kind, seedOffset = spec.seed;
  const base = new THREE.IcosahedronGeometry(1.0, 2), flat = base.index ? base.toNonIndexed() : base, pos = flat.attributes.position, count = pos.count;
  const cavities = [];
  for (let i = 0; i < spec.cavities; i++) {
    const a1 = ((i * 137.5 + seedOffset) % 360) * (Math.PI / 180), yDir = -0.35 + ((i * 0.29 + seedOffset * 0.03) % 1.15);
    cavities.push({ dir: new THREE.Vector3(Math.cos(a1), yDir, Math.sin(a1)).normalize(), radius: 0.42 + (i % 4) * 0.12, depth: 0.24 + (i % 3) * 0.09 });
  }
  const cleave = [
    { n: new THREE.Vector3(0.75, 0.45, 0.48).normalize(), dist: 0.76 }, { n: new THREE.Vector3(-0.68, 0.35, -0.62).normalize(), dist: 0.74 },
    { n: new THREE.Vector3(0.15, -0.88, 0.44).normalize(), dist: 0.58 }, { n: new THREE.Vector3(-0.42, 0.78, 0.46).normalize(), dist: 0.78 },
  ];
  const carve = (vx, vy, vz) => {
    const p = new THREE.Vector3(vx, vy, vz), dir = p.clone().normalize();
    if (archetype === "monolith") { p.x *= 0.78 + Math.sin(dir.y * 3.2) * 0.14; p.y *= 1.65; p.z *= 0.72 + Math.cos(dir.y * 2.8) * 0.14; }
    else if (archetype === "mossy") { p.x *= 1.38; p.y *= 0.82; p.z *= 1.24; }
    else { p.x *= 1.18; p.y *= 1.05; p.z *= 1.08; }
    for (const c of cleave) { const d = p.dot(c.n); if (d > c.dist) p.addScaledVector(c.n, -(d - c.dist) * 0.82); }
    let dent = 0;
    for (const c of cavities) { const a = dir.distanceTo(c.dir); if (a < c.radius) dent += Math.pow(1 - a / c.radius, 1.45) * c.depth; }
    p.addScaledVector(dir, -dent);
    p.addScaledVector(dir, Math.sin(p.y * 7.5 + p.x * 3.2 + seedOffset) * 0.055 + Math.cos(dir.x * 9.0 + dir.z * 8.0 + seedOffset) * 0.045);
    if (p.y < -0.55) p.y = -0.55 + (p.y + 0.55) * 0.25;
    p.y += 0.58;
    return { pos: p, dent };
  };
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), colors = new Float32Array(count * 3);
  const pal = {}; for (const [k, v] of Object.entries(spec.palette)) pal[k] = new THREE.Color(v);
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3(), tmp = new THREE.Color();
  for (let i = 0; i < count; i += 3) {
    const verts = [0, 1, 2].map((k) => carve(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)));
    e1.subVectors(verts[1].pos, verts[0].pos); e2.subVectors(verts[2].pos, verts[0].pos); fn.crossVectors(e1, e2).normalize();
    for (let k = 0; k < 3; k++) {
      const o = (i + k) * 3, v = verts[k];
      positions[o] = v.pos.x; positions[o + 1] = v.pos.y; positions[o + 2] = v.pos.z;
      normals[o] = fn.x; normals[o + 1] = fn.y; normals[o + 2] = fn.z;
      const dentAO = clamp(v.dent / 0.34), ridge = clamp(fn.y * 0.4 + 0.5);
      tmp.copy(pal.midStone).lerp(pal.ridgeHighlight, ridge * 0.55).lerp(pal.deepDent, dentAO * 0.85);
      if (fn.y > spec.moss && dentAO < 0.55) tmp.lerp(pal.moss, clamp((fn.y - spec.moss) / (1 - spec.moss)) * spec.mossBlend);
      colors[o] = tmp.r; colors[o + 1] = tmp.g; colors[o + 2] = tmp.b;
    }
  }
  base.dispose(); if (flat !== base) flat.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

// ---- wildflowers (studio: FoliagePropSystem) -------------------------------------------------------
function leafBuilder(THREE) {
  const quat = new THREE.Quaternion(), euler = new THREE.Euler(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  const TRIS = [[0, 1, 2], [0, 2, 3], [1, 4, 2], [2, 4, 3]];
  /** The studio's serrated, V-folded 4-triangle leaf (also its petals and berries). */
  return function appendLeaf(data, base, yaw, pitch, roll, length, width, cBase, cTip) {
    quat.setFromEuler(euler.set(pitch, yaw, roll, "YXZ"));
    const halfW = width * 0.5, midY = length * 0.48, crease = width * 0.16;
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(-halfW, midY, -crease * 0.4), new THREE.Vector3(0, midY * 1.04, crease), new THREE.Vector3(halfW, midY, -crease * 0.4), new THREE.Vector3(0, length, -length * 0.16)]
      .map((v) => v.applyQuaternion(quat).add(base));
    const cols = [cBase, cBase.clone().lerp(cTip, 0.55), cBase.clone().lerp(cTip, 0.65), cBase.clone().lerp(cTip, 0.55), cTip];
    for (const [a, b, c] of TRIS) {
      e1.subVectors(pts[b], pts[a]); e2.subVectors(pts[c], pts[a]); fn.crossVectors(e1, e2).normalize();
      for (const i of [a, b, c]) { data.positions.push(pts[i].x, pts[i].y, pts[i].z); data.normals.push(fn.x, fn.y, fn.z); data.colors.push(cols[i].r, cols[i].g, cols[i].b); }
    }
  };
}
function toGeometry(THREE, data) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(data.positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(data.normals, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(data.colors, 3));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** The studio's wildflower cluster (26 flowers: marigold, bellflower, sage). lod "far": every third flower, blossoms only. */
export function buildWildflowerGeometry(THREE, lod = "near") {
  const far = lod === "far", data = { positions: [], normals: [], colors: [] }, leaf = leafBuilder(THREE);
  const stemBot = new THREE.Color("#23471b"), stemTop = new THREE.Color("#4c852c"), leafA = new THREE.Color("#1f4218"), leafB = new THREE.Color("#538f30");
  const species = ["marigold", "bellflower", "sage"], n = new THREE.Vector3();
  for (let i = 0; i < 26; i++) {
    if (far && i % 3 !== 0) continue;
    const ang = i * 2.39996 + 0.4, rad = Math.pow((i + 0.5) / 26, 0.58) * 1.15, root = new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
    const kind = species[i % 3], height = 0.44 + ((i * 19) % 10) * 0.042, lean = 0.12 + (rad / 1.15) * 0.36, big = far ? 1.9 : 1;
    const top = new THREE.Vector3(root.x + Math.sin(lean) * Math.cos(ang) * height * 0.45, root.y + Math.cos(lean) * height, root.z + Math.sin(lean) * Math.sin(ang) * height * 0.45);
    for (let s = 0; s < 3; s++) {
      const a0 = (s / 3) * Math.PI * 2, a1 = ((s + 1) / 3) * Math.PI * 2, rb = 0.018 * big, rt = 0.011 * big;
      const b0 = new THREE.Vector3(root.x + Math.cos(a0) * rb, root.y, root.z + Math.sin(a0) * rb), b1 = new THREE.Vector3(root.x + Math.cos(a1) * rb, root.y, root.z + Math.sin(a1) * rb);
      const t0 = new THREE.Vector3(top.x + Math.cos(a0) * rt, top.y, top.z + Math.sin(a0) * rt), t1 = new THREE.Vector3(top.x + Math.cos(a1) * rt, top.y, top.z + Math.sin(a1) * rt);
      for (const [tri, cols] of [[[b0, b1, t0], [stemBot, stemBot, stemTop]], [[b1, t1, t0], [stemBot, stemTop, stemTop]]]) {
        n.subVectors(tri[1], tri[0]).cross(new THREE.Vector3().subVectors(tri[2], tri[0])).normalize();
        tri.forEach((p, k) => { data.positions.push(p.x, p.y, p.z); data.normals.push(n.x, n.y, n.z); data.colors.push(cols[k].r, cols[k].g, cols[k].b); });
      }
    }
    if (!far) for (let l = 0; l < 3; l++) leaf(data, root.clone().add(new THREE.Vector3(0, 0.02, 0)), ang + (l * Math.PI * 2) / 3, 0.78, 0, 0.24, 0.11, leafA, leafB);
    if (kind === "marigold") {
      const a = new THREE.Color("#d97706"), b = new THREE.Color("#fde047");
      for (let ring = 0; ring < 2; ring++) for (let p = 0; p < 6; p++) leaf(data, top, ang + (p / 6) * Math.PI * 2 + ring * 0.52, ring === 0 ? 1.15 : 0.65, 0, (ring === 0 ? 0.14 : 0.11) * big, 0.085 * big, a, b);
    } else if (kind === "bellflower") {
      const a = new THREE.Color("#4c1d95"), b = new THREE.Color("#c084fc");
      for (let p = 0; p < 5; p++) leaf(data, top, ang + (p / 5) * Math.PI * 2, 2.25, 0, 0.15 * big, 0.09 * big, a, b);
    } else {
      const a = new THREE.Color("#3730a3"), b = new THREE.Color("#93c5fd");
      for (let tier = 0; tier < 4; tier++) for (let p = 0; p < 4; p++) leaf(data, top.clone().add(new THREE.Vector3(0, -tier * 0.065, 0)), ang + (p / 4) * Math.PI * 2 + tier * 0.75, 1.05, 0, (0.095 - tier * 0.008) * big, 0.065 * big, a, b);
    }
  }
  return toGeometry(THREE, data);
}

/** A patch of grass tufts from the foliage studio's V-fold blade (two segments), tints baked per blade. */
export function buildGrassTuftGeometry(THREE, { blades = 30, radius = 0.75, bladeHeight = 0.62, bladeWidth = 0.075, seed = 5151 } = {}) {
  const data = { positions: [], normals: [], colors: [] };
  const healthy = new THREE.Color("#68b836"), deep = new THREE.Color("#2d661e"), sunlit = new THREE.Color("#a4d448"), dry = new THREE.Color("#c7b852"), tint = new THREE.Color(), dark = new THREE.Color();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const tufts = 5, centres = [];
  for (let t = 0; t < tufts; t++) { const a = cellHash(t, 1, seed) * Math.PI * 2, r = Math.pow(cellHash(t, 2, seed), 0.62) * radius * 0.8; centres.push([Math.cos(a) * r, Math.sin(a) * r]); }
  for (let i = 0; i < blades; i++) {
    const [cx, cz] = centres[i % tufts], spread = 0.05 + cellHash(i, 3, seed) * 0.26, a = cellHash(i, 4, seed) * Math.PI * 2;
    const x = cx + Math.cos(a) * spread, z = cz + Math.sin(a) * spread, yaw = cellHash(i, 5, seed) * Math.PI * 2;
    const h = bladeHeight * (0.55 + cellHash(i, 6, seed) * 0.78), w = bladeWidth * (0.75 + cellHash(i, 7, seed) * 0.65), rnd = cellHash(i, 8, seed), k = cellHash(i, 9, seed);
    if (rnd < 0.45) tint.copy(healthy).lerp(deep, k * 0.55); else if (rnd < 0.88) tint.copy(healthy).lerp(sunlit, k * 0.65); else tint.copy(sunlit).lerp(dry, k * 0.6);
    dark.copy(tint).multiplyScalar(0.42); // the studio's root ambient occlusion
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const at = (lx, ly, lz) => new THREE.Vector3(x + lx * c - lz * sn, ly, z + lx * sn + lz * c);
    // Rows at the root and at 45 % of the height (left, V-ridge, right), then the tip; the blade leans as it rises.
    const lean = (t) => Math.pow(t, 2.2) * 0.14 * (h / 0.62) + t * 0.1;
    const r0 = [at(-w / 2, 0, 0), at(0, 0, w * 0.19), at(w / 2, 0, 0)], hw = w * 0.42, r1 = [at(-hw, h * 0.45, lean(0.45)), at(0, h * 0.45, lean(0.45) + hw * 0.38), at(hw, h * 0.45, lean(0.45))], tip = at(0, h, lean(1));
    const tris = [[r0[0], r0[1], r1[0], 0, 0, 0.45], [r0[1], r1[1], r1[0], 0, 0.45, 0.45], [r0[1], r0[2], r1[1], 0, 0, 0.45], [r0[2], r1[2], r1[1], 0, 0.45, 0.45], [r1[0], r1[1], tip, 0.45, 0.45, 1], [r1[1], r1[2], tip, 0.45, 0.45, 1]];
    for (const [p0, p1, p2, t0, t1, t2] of tris) {
      e1.subVectors(p1, p0); e2.subVectors(p2, p0); fn.crossVectors(e1, e2).normalize().lerp(up, 0.45).normalize(); // lit mostly from above, as the studio softens its blade normals
      [[p0, t0], [p1, t1], [p2, t2]].forEach(([p, t]) => { data.positions.push(p.x, p.y, p.z); data.normals.push(fn.x, fn.y, fn.z); const q = Math.pow(t, 0.65); data.colors.push(dark.r + (tint.r - dark.r) * q, dark.g + (tint.g - dark.g) * q, dark.b + (tint.b - dark.b) * q); });
    }
  }
  return toGeometry(THREE, data);
}

// ---- placement ------------------------------------------------------------------------------------
export const PROP_LAYOUT = Object.freeze({
  cell: 9.5,              // candidate grid spacing (m)
  sanctumClearing: 180,   // m around the lunar sanctum kept open, as the forest keeps
  vortexClearing: 45,
  rockSolidScale: 1.25,   // rocks this size or larger stop the player (smaller ones are stepped through)
  // draw distances (m): full pieces within `near`, the lighter version out to `far`
  // (flowers: each cluster's own distance, the full version until near + 14 m; the far one to the cell's centre)
  rock: { near: 420 }, pebble: { near: 70 }, flowers: { near: 38, far: 96 }, grass: { near: 62 }, // bushes: BUSH_FIELD in layout/atlasBushes.mjs
  grassCell: 4.6,         // candidate spacing for grass tufts (m)
});

/**
 * Decide where the rocks, bushes and flower clusters go. `fields(x, z)` gives the landscape's own
 * biome fields at a point (atlasBiomeLandscape's painter). Returns { rocks, pebbles, bushes, flowers,
 * grass }, each a list of { x, y, z, s, rot } (rocks and pebbles also `kind`, bushes `species`).
 * `verges`: also plant the strip along the roads (layout/atlasRoadVerges.mjs).
 */
export function planStudioProps(world, { fields, sanctum = null, trees = [], towns = [], layout = PROP_LAYOUT, verges = true } = {}) {
  const blocked = atlasLandscapeProtection(world, { released: true });
  const vortices = (world.activeVortices || []).map((v) => ({ x: v.group?.position?.x ?? v.x, z: v.group?.position?.z ?? v.z }));
  const treeBins = new Map(), bin = 10, key = (x, z) => Math.floor(x / bin) + "," + Math.floor(z / bin);
  for (const t of trees) { const k = key(t.x, t.z); if (!treeBins.has(k)) treeBins.set(k, []); treeBins.get(k).push(t); }
  const nearTree = (x, z, r) => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++)
      for (const t of treeBins.get((Math.floor(x / bin) + dx) + "," + (Math.floor(z / bin) + dz)) || []) if (Math.hypot(t.x - x, t.z - z) < r) return true;
    return false;
  };
  const open = (x, z, radius) => Math.abs(x) < 972 && Math.abs(z) < 972 && !blocked(x, z) && !world.roadClearance?.(x, z, radius + 0.8) &&
    !(sanctum && Math.hypot(x - sanctum.x, z - sanctum.z) < layout.sanctumClearing) &&
    !vortices.some((v) => Math.hypot(x - v.x, z - v.z) < layout.vortexClearing);
  const ground = (x, z, spread) => {
    let low = world.getTerrainHeight(x, z), high = low;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6, h = world.getTerrainHeight(x + Math.cos(a) * spread, z + Math.sin(a) * spread); low = Math.min(low, h); high = Math.max(high, h); }
    return { low, slope: (high - low) / (2 * spread) };
  };
  // Town edges: a planted ring just outside each town's built area (issue #680: "town-edge landscaping").
  const townEdge = (x, z) => {
    let best = 0, theme = null;
    for (const t of towns) {
      const d = Math.hypot(Math.max(Math.abs(x - t.x) - t.halfX, 0), Math.max(Math.abs(z - t.z) - t.halfZ, 0));
      const w = smooth(d, 3, 9) * (1 - smooth(d, 22, 44)); if (w > best) { best = w; theme = t.theme; }
    }
    return { w: best, theme };
  };
  const rocks = [], bushes = [], flowers = [];
  let i = 0;
  for (let gz = -968; gz < 968; gz += layout.cell) for (let gx = -968; gx < 968; gx += layout.cell) {
    i++;
    const roll = cellHash(i, 3, 9001); if (roll > 0.42) continue; // most cells stay empty
    const x = gx + (cellHash(i, 1, 9001) - 0.5) * layout.cell * 0.92, z = gz + (cellHash(i, 2, 9001) - 0.5) * layout.cell * 0.92;
    const f = fields(x, z); if (!f) continue;
    const y0 = f.y; if (!(y0 > f.water + 0.35)) continue;
    const edge = towns.length ? townEdge(x, z) : { w: 0 };
    const clump = gfbm(x * 0.021 + 13, z * 0.021 - 6, 2, 8101), patch = gfbm(x * 0.0085 - 3, z * 0.0085 + 11, 2, 8103), pick = cellHash(i, 4, 9001);
    const grassy = (1 - f.desert) * (1 - f.snow) * (1 - smooth(y0, 30, 42)) * smooth(y0 - f.water, 0.6, 0.9); // plants start above the beach
    const snowy = Math.max(f.snow, smooth(y0, f.line - 4, f.line + 6)) * (1 - f.desert);
    // Densities (chance per candidate cell that passed the first roll)
    const high = smooth(y0, 34, 60) * (1 - f.desert);
    let rock = 0.03 + 0.5 * smooth(clump, 0.66, 0.84) * (0.35 + 0.65 * Math.max(high, f.steppe * 0.7, f.desert * 0.55, f.forest * 0.5, snowy * 0.6)) + 0.2 * high;
    rock *= 1 - smooth(f.dune, 1.5, 5);            // boulders stay off the dunes themselves
    let bush = grassy * (0.1 + 0.7 * smooth(patch, 0.5, 0.66) * (0.35 + 0.65 * Math.max(f.forest, f.oasis)) + 0.6 * f.oasis * smooth(clump, 0.42, 0.66)) * (1 - f.steppe * 0.7);
    // The bush studio's winter and desert species: frostberry in clumps on the snow below the high
    // peaks, agave and sage in the sand and the dry scrub, off the dunes themselves.
    bush += snowy * (1 - smooth(y0, 105, 135)) * (0.05 + 0.3 * smooth(clump, 0.5, 0.7));
    bush += Math.max(f.desert, f.steppe * 0.9) * (1 - snowy) * (1 - smooth(f.dune, 1.5, 5)) * (0.04 + 0.26 * smooth(clump, 0.52, 0.74));
    let flower = grassy * (1 - f.forest * 0.6) * (1 - f.steppe * 0.85) * (0.12 + 0.9 * smooth(1 - patch, 0.44, 0.62) * smooth(clump, 0.42, 0.66) + 0.5 * f.oasis * smooth(clump, 0.4, 0.6));
    if (edge.w > 0) {
      if (edge.theme === "forest") { bush += 0.5 * edge.w; flower += 0.9 * edge.w; }
      else if (edge.theme === "winter") rock += 0.3 * edge.w;
      else rock += 0.22 * edge.w;
    }
    const total = rock + bush + flower; if (roll > total * 0.42) continue; // (the first roll already kept 42 %)
    const r = pick * total;
    if (r < rock) {
      const big = Math.pow(cellHash(i, 5, 9001), 2.2), s = (0.5 + big * 2.3) * (1 + 0.9 * high);
      const kind = snowy > 0.5 ? "snowy" : Math.max(f.desert, f.steppe * 0.9) > 0.5 ? "sandstone" : f.forest > 0.5 || f.oasis > 0.5 ? "mossy" : cellHash(i, 6, 9001) < 0.3 ? "monolith" : "crag";
      if (!open(x, z, s * 1.3) || nearTree(x, z, s * 1.2 + 1)) continue;
      const g = ground(x, z, s * 0.9); if (g.slope > 0.95) continue;
      rocks.push({ x, z, y: g.low - 0.08 * s, s, rot: cellHash(i, 7, 9001) * Math.PI * 2, kind });
    } else if (r < rock + bush) {
      const s = 0.8 + cellHash(i, 5, 9001) * 0.5; // the bush studio's plants are about 2 m across at scale 1
      if (!open(x, z, s * 1.2) || nearTree(x, z, 1.6)) continue;
      const g = ground(x, z, s); if (g.slope > 0.45) continue;
      bushes.push({ x, z, y: g.low - 0.03, s, rot: cellHash(i, 7, 9001) * Math.PI * 2, species: bushSpeciesAt(x, z, f, cellHash(i, 8, 9001)) });
    } else {
      const s = 0.9 + cellHash(i, 5, 9001) * 0.6;
      if (!open(x, z, s * 1.2) || nearTree(x, z, 1.2)) continue;
      const g = ground(x, z, s); if (g.slope > 0.4) continue;
      flowers.push({ x, z, y: g.low - 0.02, s, rot: cellHash(i, 7, 9001) * Math.PI * 2 });
    }
  }
  // Grass tufts on a finer grid: thick in meadows, glades and the oasis, thin under trees, none on
  // sand, snow, rock, dirt-dry scrub or steep ground.
  const grass = [];
  let g = 0;
  for (let gz = -968; gz < 968; gz += layout.grassCell) for (let gx = -968; gx < 968; gx += layout.grassCell) {
    g++;
    const roll = cellHash(g, 3, 9107); if (roll > 0.92) continue;
    const x = gx + (cellHash(g, 1, 9107) - 0.5) * layout.grassCell, z = gz + (cellHash(g, 2, 9107) - 0.5) * layout.grassCell;
    const f = fields(x, z); if (!f || !(f.y > f.water + 0.75) || f.y > 34) continue; // above the beach
    const density = (1 - f.desert) * (1 - f.snow) * (1 - f.steppe * 0.9) * (0.45 + 0.55 * smooth(gfbm(x * 0.03 + 2, z * 0.03 - 9, 2, 8207), 0.35, 0.65)) * (1 - 0.45 * f.forest) * (1 - f.town);
    if (roll > density * 0.92 || !open(x, z, 0.8)) continue;
    const base = ground(x, z, 0.6); if (base.slope > 0.4) continue;
    grass.push({ x, z, y: base.low - 0.02, s: 1.0 + cellHash(g, 5, 9107) * 0.8, rot: cellHash(g, 7, 9107) * Math.PI * 2 });
  }
  // The strip along the roads, which the passes above leave bare (layout correction, 2026-12-05).
  const pebbles = [];
  if (verges) {
    const verge = planRoadVerges(world, { fields, towns, sanctum });
    for (const b of verge.bushes) if (!nearTree(b.x, b.z, 1.6)) bushes.push(b);
    flowers.push(...verge.flowers); grass.push(...verge.grass); pebbles.push(...verge.pebbles);
  }
  return { rocks, pebbles, bushes, flowers, grass };
}

// ---- install --------------------------------------------------------------------------------------
function batch(THREE, geometry, material, points, parent, name) {
  // at least 2 instances: a batch of one shares its built shader, and its matrices, with another (WebGPU, floraDetail.mjs)
  const mesh = new THREE.InstancedMesh(geometry, material, fixedInstanceCount(points.length)), dummy = new THREE.Object3D();
  points.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.rot, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
  if (points.length < 2) mesh.setMatrixAt(1, dummy.matrix); // the spare slot repeats the plant (bounds), then is emptied
  mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingBox(); mesh.computeBoundingSphere();
  if (points.length < 2) { mesh.setMatrixAt(1, new THREE.Matrix4().makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; }
  mesh.name = name; mesh.castShadow = false; mesh.receiveShadow = true; mesh.raycast = () => {};
  mesh.userData.ownerBotanicalVisual = true; // scenery, never a floor or a collider by itself
  parent.add(mesh);
  return mesh;
}

/**
 * Plant the studio props. Adds a hidden collider batch for the larger rocks to world.scatterGroup (the
 * runtime indexes it with the tree trunks) and returns { counts, update(position), dispose() }.
 */
export function installAtlasStudioProps(THREE, world, { fields, sanctum = null, trees = [], towns = [], layout = PROP_LAYOUT, document = globalThis.document, verges = true, motion = world.floraMotion } = {}) {
  if (typeof fields !== "function") return { skipped: "biome-fields-missing" };
  const plan = planStudioProps(world, { fields, sanctum, trees, towns, layout, verges });
  const root = new THREE.Group(); root.name = "atlas-studio-props";
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.03, flatShading: true }); stone.name = "studio-carved-rock";
  const leafy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.02, flatShading: true, side: THREE.DoubleSide }); leafy.name = "studio-foliage";
  motion?.apply(leafy, "flower"); // the flowers and the grass tufts: the studio's wind and the player's touch
  const geometries = { flowersNear: buildWildflowerGeometry(THREE, "near"), flowersFar: buildWildflowerGeometry(THREE, "far"), grass: buildGrassTuftGeometry(THREE) };
  for (const kind of ROCK_KINDS) geometries[kind] = buildCarvedRockGeometry(THREE, kind);
  const cell = 120, groups = [];
  const byCell = (points, tag) => { const m = new Map(); for (const p of points) { const k = Math.floor(p.x / cell) + "," + Math.floor(p.z / cell) + (tag ? "," + p[tag] : ""); if (!m.has(k)) m.set(k, []); m.get(k).push(p); } return [...m.values()]; };
  const centre = (points) => ({ x: points.reduce((s, p) => s + p.x, 0) / points.length, z: points.reduce((s, p) => s + p.z, 0) / points.length });
  for (const points of byCell(plan.rocks, "kind")) {
    const mesh = batch(THREE, geometries[points[0].kind], stone, points, root, "studio-rock-" + points[0].kind); mesh.visible = false;
    groups.push({ ...centre(points), near: mesh, far: null, range: layout.rock });
  }
  // Flowers: each cluster in its full or far version by its own distance (the batches keep their names).
  const flowerDetail = installFloraDetail(THREE, {
    parent: root, points: plan.flowers, near: [{ geo: geometries.flowersNear, material: leafy }], far: [{ geo: geometries.flowersFar, material: leafy }],
    cell, nearRange: layout.flowers.near, nearKeep: layout.flowers.near + 14, farRange: layout.flowers.far + cell * 0.5, farKeep: layout.flowers.far + cell * 0.5 + 14,
    setup: (mesh, lod) => { mesh.name = lod === "near" ? "studio-wildflowers" : "studio-wildflowers-far"; },
  });
  // Bushes: the bush studio's species, each bush in the species of its ground (layout/atlasBushes.mjs).
  const bushKit = createBushKit(THREE, { document, motion }), bushField = installBushField(THREE, world, bushKit, { parent: root });
  bushField.add(plan.bushes);
  // Grass in smaller cells, so only the patches round the player are drawn.
  const grassCell = 60, grassGroups = new Map();
  for (const p of plan.grass) { const k = Math.floor(p.x / grassCell) + "," + Math.floor(p.z / grassCell); if (!grassGroups.has(k)) grassGroups.set(k, []); grassGroups.get(k).push(p); }
  for (const part of grassGroups.values()) {
    const mesh = batch(THREE, geometries.grass, leafy, part, root, "studio-grass-tufts"); mesh.visible = false;
    groups.push({ ...centre(part), near: mesh, far: null, range: layout.grass, half: grassCell * 0.5, ground: true });
  }
  // Roadside pebbles: the rocks' own shapes, a hand to a forearm across, drawn only near the viewer.
  const pebbleGroups = new Map();
  for (const p of plan.pebbles) { const k = Math.floor(p.x / grassCell) + "," + Math.floor(p.z / grassCell) + "," + p.kind; if (!pebbleGroups.has(k)) pebbleGroups.set(k, []); pebbleGroups.get(k).push(p); }
  for (const part of pebbleGroups.values()) {
    const mesh = batch(THREE, geometries[part[0].kind], stone, part, root, "studio-pebbles-" + part[0].kind); mesh.visible = false;
    groups.push({ ...centre(part), near: mesh, far: null, range: layout.pebble, half: grassCell * 0.5, ground: true });
  }
  // Colliders for the larger rocks: the runtime turns 4-9 m CylinderGeometry scatter into "atlas-tree-trunk" blockers.
  const solid = plan.rocks.filter((r) => r.s >= layout.rockSolidScale);
  const proxyGeo = new THREE.CylinderGeometry(0.5, 0.5, 4.2, 6);
  const proxy = new THREE.InstancedMesh(proxyGeo, new THREE.MeshBasicMaterial({ visible: false }), solid.length), dummy = new THREE.Object3D();
  solid.forEach((r, i) => { const w = r.s * (r.kind === "monolith" ? 0.72 : 1.0) / 0.5; dummy.position.set(r.x, r.y + 2.1, r.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(w, 1, w); dummy.updateMatrix(); proxy.setMatrixAt(i, dummy.matrix); });
  proxy.name = "atlas-rock-proxies"; proxy.visible = false; proxy.userData.keepPlacement = true; proxy.instanceMatrix.needsUpdate = true; proxy.computeBoundingSphere();
  world.scatterGroup.add(proxy);
  world.root.add(root); root.updateMatrixWorld(true);
  const within = (d, was, limit) => d < (was ? limit + 14 : limit);
  return {
    plan, root, proxy, groupCount: groups.length + flowerDetail.cells.length, bushField, bushKit, flowerDetail,
    get counts() { return { rocks: plan.rocks.length, solidRocks: solid.length, pebbles: plan.pebbles.length, bushes: bushField.count, flowers: plan.flowers.length, grass: plan.grass.length }; },
    triangles: { ...Object.fromEntries(Object.entries(geometries).map(([k, g]) => [k, g.attributes.position.count / 3])), bushes: bushKit.triangles },
    update(position) {
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return;
      bushField.update(position);
      const lift = Number.isFinite(position.y) ? Math.max(0, position.y - world.getTerrainHeight(position.x, position.z)) : 0;
      flowerDetail.update(position, { near: lift < 60, farExtra: lift });
      for (const g of groups) {
        const d = Math.hypot(position.x - g.x, position.z - g.z) - (g.half ?? cell * 0.5);
        // From the air (glider, sky islands): grass is dropped above 30 m and plants switch to their far
        // version above 60 m. Rocks have no far version, so they stay, and are seen from further away.
        const near = g.ground ? lift < 30 && within(d, g.near.visible, g.range.near)
          : g.far ? lift < 60 && within(d, g.near.visible, g.range.near)
          : within(d, g.near.visible, g.range.near + lift);
        g.near.visible = near;
        if (g.far) g.far.visible = !near && within(d, g.far.visible, g.range.far + lift);
      }
    },
    dispose() {
      world.root.remove(root); world.scatterGroup.remove(proxy);
      for (const g of Object.values(geometries)) g.dispose();
      bushField.dispose(); bushKit.dispose(); flowerDetail.dispose();
      root.traverse((o) => o.dispose?.());
      stone.dispose(); leafy.dispose(); proxyGeo.dispose(); proxy.material.dispose(); proxy.dispose?.();
    },
  };
}
