// Forests for the owner's atlas from the owner's "Interactive Procedural Foliage & Low-Poly Trees
// Studio" (LowPolyTreeSystem: wind-swept alpine pine, gnarled broadleaf oak, sculpted autumn maple).
// Owner, 2026-12-04: "Preferably ... use the interactable procedural foliage, low poly tree set";
// "make sure that the roots are in the ground ... don't stick out the terrain to where it looks like
// the tree is kind of like floating."
//
// The tree geometry below is the studio's own builder (_buildBranchTube, _buildFoliageCluster and the
// three archetypes, same curves, radii, palettes and faceted vertex shading), with:
//   - a seeded random source for its bark textures (the studio used Math.random);
//   - a lighter far version of each tree (fewer tube sides, no roots or twigs, 20-facet crowns) for
//     distance, merged into one vertex-coloured mesh;
//   - a frosted pine (the pine with a snow-dusted palette) for the snowlands.
// The studio's touch sway and falling leaves are not ported (the game's WebGPU renderer ignores the
// studio's WebGL shader hook; the trees stand still).
//
// Placement: woodland in the western and southern forests, conifer belts on the mountain flanks up to
// the tree line, frosted pines in the snowlands, groves in the meadows, a few lone trees on the steppe;
// none on sand, water, roads, map footprints, steep rock or near vortices. Each tree is lowered to the
// lowest ground under its root spread, so on a slope every root reaches into the ground.
import { biomeAt, biomeWeights, snowLine } from "./atlasBiomeLandscape.mjs";
import { atlasLandscapeProtection } from "./atlasSurfaceReview.mjs";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, z) => { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123; return n - Math.floor(n); };
function noise(x, z) {
  const a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  return (hash(a, b) * (1 - s) + hash(a + 1, b) * s) * (1 - t) + (hash(a, b + 1) * (1 - s) + hash(a + 1, b + 1) * s) * t;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const FOREST_SPECIES = Object.freeze(["pine", "oak", "maple", "frostPine"]);
const PALETTES = {
  pine: { shadow: "#132a1c", mid: "#21472c", highlight: "#437341" },
  frostPine: { shadow: "#24402f", mid: "#557364", highlight: "#eef4f8" },
  oak: { shadow: "#1f3b16", mid: "#3e6e24", highlight: "#76ab38" },
  maple: { shadow: "#5e1612", mid: "#b8321a", highlight: "#f28c28" },
};
const BARK = {
  pine: { base: "#3d281e", ridge: "#5e3f30", crevice: "#1b110c", moss: "#3f542d" },
  oak: { base: "#463d34", ridge: "#695d50", crevice: "#1f1b16", moss: "#4a6332" },
  maple: { base: "#57504a", ridge: "#7a726a", crevice: "#292522", moss: "#56693e" },
};
const barkKind = (species) => (species === "frostPine" ? "pine" : species);

// ---- the studio's tree builder ---------------------------------------------------------------------
function buildBranchTube(THREE, curve, radiusBottom, radiusTop, radialSegments, tubularSegments, twistAngle, data) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const start = data.positions.length / 3;
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments, pt = curve.getPointAt(t);
    const flare = t < 0.18 ? Math.pow(1.0 - t / 0.18, 2.0) * radiusBottom * 0.42 : 0.0;
    const r = THREE.MathUtils.lerp(radiusBottom, radiusTop, Math.pow(t, 0.85)) + flare;
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j < radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2 + t * twistAngle;
      const rib = 1.0 + Math.sin(theta * 5.0 + t * 3.0) * 0.08 * (1.0 - t);
      const sin = Math.sin(theta), cos = -Math.cos(theta);
      const nx = cos * N.x + sin * B.x, ny = cos * N.y + sin * B.y, nz = cos * N.z + sin * B.z;
      data.positions.push(pt.x + r * rib * nx, pt.y + r * rib * ny, pt.z + r * rib * nz);
      data.normals.push(nx, ny, nz);
      data.uvs.push(j / radialSegments, t * 2.5);
    }
  }
  for (let i = 0; i < tubularSegments; i++) for (let j = 0; j < radialSegments; j++) {
    const jn = (j + 1) % radialSegments;
    const a = start + i * radialSegments + j, b = start + (i + 1) * radialSegments + j;
    const c = start + (i + 1) * radialSegments + jn, d = start + i * radialSegments + jn;
    data.indices.push(a, b, d, b, c, d);
  }
}

function buildFoliageCluster(THREE, center, scaleVec, detailLevel, palette, seed, data) {
  const ico = new THREE.IcosahedronGeometry(1.0, detailLevel), flat = ico.toNonIndexed(), pos = flat.attributes.position;
  const cShadow = new THREE.Color(palette.shadow), cMid = new THREE.Color(palette.mid), cHi = new THREE.Color(palette.highlight), tmp = new THREE.Color();
  const perturb = (vx, vy, vz) => {
    const h = Math.sin(vx * 12.9898 + vy * 78.233 + vz * 37.719 + seed) * 43758.5453;
    const n1 = (h - Math.floor(h)) * 2.0 - 1.0, wave = Math.sin(vx * 3.1 + seed) * Math.cos(vz * 3.1 - seed) * 0.16, disp = 1.0 + n1 * 0.16 + wave;
    return new THREE.Vector3(vx * scaleVec.x * disp + center.x, vy * scaleVec.y * disp + center.y, vz * scaleVec.z * disp + center.z);
  };
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    const p0 = perturb(pos.getX(i), pos.getY(i), pos.getZ(i)), p1 = perturb(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)), p2 = perturb(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    e1.subVectors(p1, p0); e2.subVectors(p2, p0); fn.crossVectors(e1, e2).normalize();
    for (const v of [p0, p1, p2]) {
      data.positions.push(v.x, v.y, v.z); data.normals.push(fn.x, fn.y, fn.z); data.uvs.push((v.x + v.z) * 0.65, v.y * 0.65);
      const localUp = clamp((v.y - (center.y - scaleVec.y)) / (scaleVec.y * 2.0)), sunDot = clamp(fn.y * 0.5 + 0.5);
      const light = localUp * 0.65 + sunDot * 0.35;
      if (light < 0.48) tmp.copy(cShadow).lerp(cMid, light / 0.48); else tmp.copy(cMid).lerp(cHi, (light - 0.48) / 0.52);
      data.colors.push(tmp.r, tmp.g, tmp.b);
    }
  }
  ico.dispose(); flat.dispose();
}

/**
 * One tree of the studio's three archetypes (plus the frosted pine) in local space, base at the origin.
 * lod "near": as authored. lod "far": 4-5 sided tubes, no roots or twigs, 20-facet crowns.
 * Returns { bark: {positions, normals, uvs, indices}, foliage: {positions, normals, uvs, colors} }.
 */
export function buildLowPolyTreeData(THREE, species, lod = "near") {
  const far = lod === "far";
  const bark = { positions: [], normals: [], uvs: [], indices: [] };
  const foliage = { positions: [], normals: [], uvs: [], colors: [] };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), Curve = (pts) => new THREE.CatmullRomCurve3(pts);
  const tube = (curve, rb, rt, radial, tubular, twist, minor = false) => {
    if (far && minor) return;
    buildBranchTube(THREE, curve, rb, rt, far ? Math.min(radial, minor ? 3 : 5) : radial, far ? Math.max(2, Math.ceil(tubular / 3)) : tubular, twist, bark);
  };
  const cluster = (c, s, palette, seed) => buildFoliageCluster(THREE, c, s, far ? 0 : 1, palette, seed, foliage);
  if (species === "pine" || species === "frostPine") {
    const palette = PALETTES[species];
    tube(Curve([V(0, 0, 0), V(0.08, 0.9, 0.04), V(-0.12, 1.9, -0.05), V(0.06, 2.9, 0.08), V(0.14, 3.85, 0.12)]), 0.22, 0.035, 7, 12, 0.55);
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2 + 0.3;
      tube(Curve([V(Math.cos(a) * 0.08, 0.28, Math.sin(a) * 0.08), V(Math.cos(a) * 0.28, 0.06, Math.sin(a) * 0.28), V(Math.cos(a) * 0.48, -0.04, Math.sin(a) * 0.48)]), 0.09, 0.018, 5, 5, 0.2, true);
    }
    const tiers = 6;
    for (let t = 0; t < tiers; t++) {
      const pct = t / (tiers - 1), yBase = 1.25 + pct * 2.35, tierRadius = THREE.MathUtils.lerp(1.25, 0.28, Math.pow(pct, 0.85));
      const count = t < 4 ? 4 : 3;
      for (let b = 0; b < count; b++) {
        const a = (b / count) * Math.PI * 2 + t * 1.15, bx = Math.cos(a) * tierRadius, bz = Math.sin(a) * tierRadius;
        tube(Curve([V(0, yBase, 0), V(bx * 0.55, yBase - 0.14, bz * 0.55), V(bx, yBase - 0.04, bz)]), 0.065 * (1 - pct * 0.5), 0.015, 5, 4, 0.15, true);
        if (!far) cluster(V(bx * 0.92, yBase + 0.06, bz * 0.92), V(tierRadius * 0.58, 0.24 * (1.1 - pct * 0.35), tierRadius * 0.58), palette, t * 17 + b * 31);
      }
      // Far: one wide needle pad per tier in place of its 3-4 branch pads.
      if (far) cluster(V(0.04, yBase + 0.04, 0.04), V(tierRadius * 1.25, 0.26 * (1.1 - pct * 0.35), tierRadius * 1.25), palette, t * 17);
    }
    cluster(V(0.14, 3.95, 0.12), V(0.34, 0.52, 0.34), palette, 99);
  } else if (species === "oak") {
    tube(Curve([V(0, 0, 0), V(-0.07, 0.65, 0.05), V(0.05, 1.35, -0.04), V(0.0, 1.95, 0.02)]), 0.31, 0.14, 8, 9, 0.4);
    for (let r = 0; r < 6; r++) {
      const a = (r / 6) * Math.PI * 2 + 0.15;
      tube(Curve([V(Math.cos(a) * 0.14, 0.36, Math.sin(a) * 0.14), V(Math.cos(a) * 0.38, 0.08, Math.sin(a) * 0.38), V(Math.cos(a) * 0.62, -0.05, Math.sin(a) * 0.62)]), 0.13, 0.022, 5, 5, 0.25, true);
    }
    const limbs = [
      { dir: V(0.95, 0.85, 0.35), len: 1.35, rad: 0.11 }, { dir: V(-0.88, 0.92, 0.48), len: 1.32, rad: 0.11 },
      { dir: V(0.15, 0.88, -0.98), len: 1.28, rad: 0.105 }, { dir: V(-0.25, 1.15, -0.15), len: 1.15, rad: 0.10 },
      { dir: V(0.45, 0.72, 0.88), len: 1.18, rad: 0.095 },
    ];
    limbs.forEach((limb, idx) => {
      const d = limb.dir.clone().normalize(), start = V(0, 1.65 + (idx % 2) * 0.22, 0);
      const mid = start.clone().addScaledVector(d, limb.len * 0.55).add(V(0, 0.15, 0)), end = start.clone().addScaledVector(d, limb.len);
      tube(Curve([start, mid, end]), limb.rad, 0.032, 6, 6, 0.3);
      const forkEnd = mid.clone().addScaledVector(d.clone().applyAxisAngle(V(0, 1, 0), 0.65), limb.len * 0.62);
      tube(Curve([mid, forkEnd]), limb.rad * 0.65, 0.02, 5, 3, 0.1, true);
      cluster(end.clone().add(V(0, 0.12, 0)), far ? V(1.05, 0.72, 1.05) : V(0.88, 0.62, 0.88), PALETTES.oak, idx * 23 + 7);
      if (!far) cluster(forkEnd.clone().add(V(0, 0.08, 0)), V(0.68, 0.52, 0.68), PALETTES.oak, idx * 41 + 19);
    });
    cluster(V(0.0, 3.05, 0.05), V(1.12, 0.78, 1.05), PALETTES.oak, 303);
  } else if (species === "maple") {
    tube(Curve([V(0, 0, 0), V(0.14, 0.65, -0.06), V(-0.12, 1.35, 0.08), V(0.06, 2.05, 0.04)]), 0.21, 0.085, 7, 10, 0.65);
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2 + 0.5;
      tube(Curve([V(Math.cos(a) * 0.09, 0.26, Math.sin(a) * 0.09), V(Math.cos(a) * 0.34, 0.05, Math.sin(a) * 0.34), V(Math.cos(a) * 0.52, -0.04, Math.sin(a) * 0.52)]), 0.08, 0.015, 5, 4, 0.2, true);
    }
    const arms = [
      { pos: V(-0.85, 2.25, 0.42), scale: V(0.86, 0.36, 0.78) }, { pos: V(0.92, 2.45, -0.32), scale: V(0.88, 0.38, 0.82) },
      { pos: V(0.18, 2.75, 0.82), scale: V(0.82, 0.36, 0.76) }, { pos: V(-0.22, 2.95, -0.76), scale: V(0.78, 0.35, 0.74) },
      { pos: V(0.08, 3.35, 0.06), scale: V(0.94, 0.44, 0.92) },
    ];
    arms.forEach((arm, idx) => {
      tube(Curve([V(0.04, 1.55 + idx * 0.14, 0.03), V(arm.pos.x * 0.55, arm.pos.y - 0.18, arm.pos.z * 0.55), arm.pos.clone().add(V(0, -0.06, 0))]), 0.068, 0.018, 5, 6, 0.25);
      cluster(arm.pos, arm.scale, PALETTES.maple, idx * 53 + 11);
    });
  } else throw new Error(`Unknown tree species ${species}`);
  return { bark, foliage };
}

// The studio's bark texture (vertical plates, fissures, lenticels, lichen), seeded, at 256 px.
function createBarkTexture(THREE, document, species) {
  const size = 256, pal = BARK[barkKind(species)], rnd = mulberry32(species.length * 7919 + 17);
  const canvas = document.createElement("canvas"); canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = pal.base; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const width = 2 + rnd() * 5, crevice = rnd() < 0.42;
    let x = rnd() * size; ctx.beginPath(); ctx.moveTo(x, 0);
    for (let y = 0; y <= size; y += 8) { x += Math.sin(y * 0.075 + i) * 1.7 + (rnd() - 0.5) * 1.4; ctx.lineTo(x, y); }
    ctx.lineWidth = width; ctx.strokeStyle = crevice ? pal.crevice : pal.ridge; ctx.globalAlpha = crevice ? 0.65 : 0.45; ctx.stroke();
  }
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 600; i++) { ctx.fillStyle = rnd() > 0.5 ? pal.crevice : pal.ridge; ctx.fillRect(rnd() * size, rnd() * size, 2 + rnd() * 6, 1); }
  ctx.globalAlpha = 0.28; ctx.fillStyle = pal.moss;
  for (let i = 0; i < 15; i++) { ctx.beginPath(); ctx.arc(rnd() * size, rnd() * size, 3 + rnd() * 7, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 4);
  return tex;
}

function toGeometry(THREE, part, withColor) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(part.positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(part.normals, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(part.uvs, 2));
  if (withColor) g.setAttribute("color", new THREE.Float32BufferAttribute(part.colors, 3));
  if (part.indices) { g.setIndex(part.indices); g.computeVertexNormals(); }
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** Far version as a single vertex-coloured, non-indexed mesh: bark in its bark tone plus the crown. */
function farGeometry(THREE, data, species) {
  const barkColor = new THREE.Color(BARK[barkKind(species)].ridge);
  const out = { positions: [], normals: [], uvs: [], colors: [] };
  const { bark, foliage } = data;
  for (const idx of bark.indices) {
    out.positions.push(bark.positions[idx * 3], bark.positions[idx * 3 + 1], bark.positions[idx * 3 + 2]);
    out.normals.push(bark.normals[idx * 3], bark.normals[idx * 3 + 1], bark.normals[idx * 3 + 2]);
    out.uvs.push(0, 0); out.colors.push(barkColor.r, barkColor.g, barkColor.b);
  }
  out.positions.push(...foliage.positions); out.normals.push(...foliage.normals); out.uvs.push(...foliage.uvs); out.colors.push(...foliage.colors);
  return toGeometry(THREE, out, true);
}

/** Templates per species: near bark + near crown (two materials), far merged mesh. */
export function createLowPolyTreeTemplates(THREE, document = globalThis.document) {
  const crownMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 });
  crownMat.name = "lowpoly-tree-crown";
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.0, flatShading: true });
  farMat.name = "lowpoly-tree-far";
  const templates = {};
  for (const species of FOREST_SPECIES) {
    const near = buildLowPolyTreeData(THREE, species, "near"), far = buildLowPolyTreeData(THREE, species, "far");
    const barkMat = new THREE.MeshStandardMaterial({ map: createBarkTexture(THREE, document, species), roughness: 0.88, metalness: 0.02 });
    barkMat.name = "lowpoly-tree-bark-" + species;
    templates[species] = {
      near: [{ geo: toGeometry(THREE, near.bark, false), material: barkMat }, { geo: toGeometry(THREE, near.foliage, true), material: crownMat }],
      far: [{ geo: farGeometry(THREE, far, species), material: farMat }],
      height: species === "oak" ? 3.95 : species === "maple" ? 3.8 : 4.5,
      trunkRadius: species === "oak" ? 0.31 : species === "maple" ? 0.21 : 0.22,
      rootSpread: species === "oak" ? 0.62 : species === "maple" ? 0.52 : 0.48,
    };
  }
  return templates;
}

// ---- placement ---------------------------------------------------------------------------------------
export const FOREST_LAYOUT = Object.freeze({
  cell: 8.5,               // candidate grid spacing (m)
  maxTrees: 9000,
  sanctumClearing: 180,    // m around the lunar sanctum kept open (the sanctum shows within 180 m)
  vortexClearing: 55,      // m around each wind vortex
  maxSlope: 0.62,          // rise over run under the root spread
  nearDistance: 120,       // full studio trees within this distance
  farDistance: 640,        // simplified trees out to this distance (further when flying)
});

/** Tree density (0-1) and species for a site, from its biome, height and slope. */
export function forestDensity(x, z, y, slope) {
  const b = biomeAt(x, z, y);
  if (b === "water" || b === "desert" || y < 0.9) return { density: 0 };
  const w = biomeWeights(x, z);
  const grove = noise(x * 0.012 + 3, z * 0.012 - 8), clearing = noise(x * 0.035 - 11, z * 0.035 + 5), h = hash(Math.round(x * 3), Math.round(z * 3));
  if (slope > 0.5) return { density: 0 };
  // Snowlands: frosted pine woods up to a high tree line (the land itself is snow there).
  if (w.snow > 0.5) {
    const snowTreeLine = 150 + (noise(x * 0.01, z * 0.01) - 0.5) * 30;
    return { density: (0.14 + 0.3 * grove) * smooth(snowTreeLine - y, 0, 20) * (clearing > 0.8 ? 0.2 : 1), species: "frostPine" };
  }
  const treeLine = snowLine(x, z) - 8;
  if (y > treeLine) return { density: 0 };
  if (b === "snow") return { density: (0.12 + 0.2 * grove) * smooth(treeLine + 30 - y, 0, 12), species: "frostPine" };
  if (b === "alpine" || y > 30) {
    const belt = smooth(treeLine - y, 0, 18) * (0.22 + 0.38 * grove) * (clearing > 0.78 ? 0.2 : 1);
    return { density: belt, species: h < 0.86 ? "pine" : "oak" };
  }
  if (b === "steppe") return { density: grove > 0.72 ? 0.05 : 0.006, species: h < 0.5 ? "oak" : "maple" };
  if (b === "forest") {
    const d = (0.3 + 0.42 * grove) * (clearing > 0.8 ? 0.12 : 1);
    const species = noise(x * 0.02 + 40, z * 0.02) > 0.68 ? "maple" : h < 0.38 ? "pine" : "oak";
    return { density: d * smooth(w.forest, 0.35, 0.8) + 0.05, species };
  }
  // Meadow: open fields with groves.
  return { density: grove > 0.66 ? 0.22 * smooth(grove, 0.66, 0.8) : 0.008, species: h < 0.62 ? "oak" : h < 0.8 ? "maple" : "pine" };
}

function makeSiteGuard(world, { sanctum, layout }) {
  const blocked = atlasLandscapeProtection(world);
  const vortices = (world.activeVortices || []).map((v) => ({ x: v.group?.position?.x ?? v.x, z: v.group?.position?.z ?? v.z }));
  return (x, z, radius) =>
    Math.abs(x) < 975 && Math.abs(z) < 975 && !blocked(x, z) && !world.roadClearance?.(x, z, radius) &&
    !(sanctum && Math.hypot(x - sanctum.x, z - sanctum.z) < layout.sanctumClearing) &&
    !(z < 470 && Math.abs(x - world.getRiverCenterX(z)) < 30) &&
    !vortices.some((v) => Math.hypot(x - v.x, z - v.z) < layout.vortexClearing);
}

/**
 * Lowest ground under the root spread, and the slope across it. The tree stands at that height
 * (minus a little sink), so every root tip touches or enters the ground.
 */
export function rootedBase(heightAt, x, z, spread) {
  let low = heightAt(x, z), high = low;
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2, h = heightAt(x + Math.cos(a) * spread, z + Math.sin(a) * spread);
    if (!Number.isFinite(h)) return null;
    low = Math.min(low, h); high = Math.max(high, h);
  }
  return { y: low, slope: (high - low) / (2 * spread) };
}

export function planForest(world, { layout = FOREST_LAYOUT, sanctum = null, avoid = [] } = {}) {
  const safe = makeSiteGuard(world, { sanctum, layout });
  const avoidBins = new Map(), bin = 12, key = (x, z) => Math.floor(x / bin) + "," + Math.floor(z / bin);
  for (const p of avoid) { const k = key(p.x, p.z); if (!avoidBins.has(k)) avoidBins.set(k, []); avoidBins.get(k).push(p); }
  const near = (x, z, r) => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++)
      for (const p of avoidBins.get((Math.floor(x / bin) + dx) + "," + (Math.floor(z / bin) + dz)) || []) if (Math.hypot(p.x - x, p.z - z) < r) return true;
    return false;
  };
  const trees = [];
  let i = 0;
  for (let z = -970; z < 970; z += layout.cell) for (let x = -970; x < 970; x += layout.cell) {
    i++;
    const px = x + (hash(i, 7101) - 0.5) * layout.cell * 0.9, pz = z + (hash(i, 7102) - 0.5) * layout.cell * 0.9;
    const y0 = world.getTerrainHeight(px, pz);
    if (!Number.isFinite(y0) || y0 < 0.9) continue;
    const probe = rootedBase(world.getTerrainHeight, px, pz, 2.2);
    if (!probe) continue;
    const { density, species } = forestDensity(px, pz, y0, probe.slope);
    if (!density || hash(i, 7103) > density) continue;
    const s = (species === "oak" ? 2.0 : species === "maple" ? 2.1 : 2.4) * (0.78 + hash(i, 7104) * 0.55);
    const t = TEMPLATE_SHAPE[species], spread = t.rootSpread * s;
    if (!safe(px, pz, spread + 1.5) || near(px, pz, 4.5)) continue;
    const base = rootedBase(world.getTerrainHeight, px, pz, spread);
    if (!base || base.slope > layout.maxSlope) continue;
    const tree = { x: px, z: pz, y: base.y - 0.06 * s, s, rot: hash(i, 7105) * Math.PI * 2, species };
    trees.push(tree);
    const k = key(px, pz); if (!avoidBins.has(k)) avoidBins.set(k, []); avoidBins.get(k).push(tree);
    if (trees.length >= layout.maxTrees) return trees;
  }
  return trees;
}
const TEMPLATE_SHAPE = {
  pine: { rootSpread: 0.48 }, frostPine: { rootSpread: 0.48 }, oak: { rootSpread: 0.62 }, maple: { rootSpread: 0.52 },
};

// ---- install ----------------------------------------------------------------------------------------
function instanced(THREE, parts, points, root) {
  const dummy = new THREE.Object3D(), meshes = [];
  for (const { geo, material } of parts) {
    const mesh = new THREE.InstancedMesh(geo, material, points.length);
    points.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.rot, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingBox(); mesh.computeBoundingSphere();
    mesh.castShadow = false; mesh.receiveShadow = true; mesh.raycast = () => {};
    mesh.userData.ownerBotanicalVisual = true; root.add(mesh); meshes.push(mesh);
  }
  return meshes;
}
const visibleWithin = (distance, wasVisible, enter, exit) => Number.isFinite(distance) && distance < (wasVisible ? exit : enter);

/**
 * Plant the forests. Adds a hidden trunk collider batch to world.scatterGroup (the runtime indexes it
 * like the owner's tree trunks) and returns { trees, counts, update(position), dispose() }.
 */
export function installAtlasLowPolyForest(THREE, world, { document = globalThis.document, sanctum = null, layout = FOREST_LAYOUT } = {}) {
  const avoid = (world.botanicalReview?.treePoints || []).map((p) => ({ x: p.x, z: p.z }));
  const trees = planForest(world, { layout, sanctum, avoid });
  if (!trees.length) return { skipped: "no-forest-sites", trees: [] };
  const templates = createLowPolyTreeTemplates(THREE, document);
  const root = new THREE.Group(); root.name = "atlas-lowpoly-forest";
  // One cell grid for both levels, so a cell is drawn either full (near) or simplified (far), never both.
  const cell = 160, groups = [], byCell = new Map();
  for (const t of trees) { const k = Math.floor(t.x / cell) + "," + Math.floor(t.z / cell) + "," + t.species; if (!byCell.has(k)) byCell.set(k, []); byCell.get(k).push(t); }
  for (const points of byCell.values()) {
    const near = new THREE.Group(), far = new THREE.Group(); near.visible = false; far.visible = false; root.add(near, far);
    instanced(THREE, templates[points[0].species].near, points, near); instanced(THREE, templates[points[0].species].far, points, far);
    groups.push({ near, far, x: points.reduce((s, p) => s + p.x, 0) / points.length, z: points.reduce((s, p) => s + p.z, 0) / points.length, count: points.length });
  }
  // Trunk colliders: the runtime makes CylinderGeometry scatter 4-9 m tall into "atlas-tree-trunk".
  const proxyGeo = new THREE.CylinderGeometry(0.5, 0.5, 4.2, 6);
  const proxy = new THREE.InstancedMesh(proxyGeo, new THREE.MeshBasicMaterial({ visible: false }), trees.length);
  const dummy = new THREE.Object3D();
  trees.forEach((t, i) => {
    const r = templates[t.species].trunkRadius * t.s * 1.1 / 0.5;
    dummy.position.set(t.x, t.y + 2.1, t.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(r, 1, r); dummy.updateMatrix(); proxy.setMatrixAt(i, dummy.matrix);
  });
  proxy.name = "atlas-forest-trunk-proxies"; proxy.visible = false; proxy.instanceMatrix.needsUpdate = true; proxy.computeBoundingSphere();
  world.scatterGroup.add(proxy);
  world.root.add(root); root.updateMatrixWorld(true);
  const counts = {}; for (const t of trees) counts[t.species] = (counts[t.species] || 0) + 1;
  const nearRange = layout.nearDistance, farRange = layout.farDistance;
  return {
    trees, counts, root, proxy, groupCount: groups.length,
    update(position) {
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return;
      const lift = Number.isFinite(position.y) ? Math.max(0, position.y - world.getTerrainHeight(position.x, position.z)) : 0;
      for (const g of groups) {
        const d = Math.hypot(position.x - g.x, position.z - g.z);
        const near = lift < 90 && visibleWithin(d, g.near.visible, nearRange + 70, nearRange + 90);
        g.near.visible = near;
        g.far.visible = !near && visibleWithin(d, g.far.visible, farRange + lift * 2, farRange + lift * 2 + 40);
      }
    },
    dispose() {
      world.root.remove(root); world.scatterGroup.remove(proxy);
      const seen = new Set();
      root.traverse((o) => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } });
      for (const t of Object.values(templates)) for (const p of [...t.near, ...t.far]) { p.material.map?.dispose(); p.material.dispose(); }
      proxyGeo.dispose(); proxy.material.dispose(); proxy.dispose?.();
    },
  };
}
