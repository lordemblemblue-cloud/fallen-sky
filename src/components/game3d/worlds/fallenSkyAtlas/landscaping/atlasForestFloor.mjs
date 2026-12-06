// The forest floor (owner, 2026-12-06: "be very detailed with the actual structure, with the props in it that would
// signify each particular territory. We mainly want to focus on the forest").
//
// What a walk through an old wood shows underfoot, between the trees the forest pass already planted:
//   - fallen logs, lying along the slope's contour (a log on a hillside rolls until it lies across it), sunk a little
//     into the ground, mossy on top, the bark darker below;
//   - stumps with flared roots and pale cut tops;
//   - clusters of mushrooms (fly agaric red, bracket brown, pale woodland caps) at the foot of trees and on logs;
//   - ferns in the shade of the canopy, thickest in damp hollows, swaying in the wind (the plants' shared wind,
//     landscaping/floraMotion.mjs).
// Smooth geometry (no flat shading), instanced: one draw per kind. Placement keeps off roads, the mountain trail,
// map sites and water (the same guards the other plants use) and is deterministic.
import { cellHash } from "./atlasTerrainForms.mjs";
import { atlasLandscapeProtection } from "./atlasSurfaceReview.mjs";

// Hand-picked colours are sRGB; vertex colours are linear (three's colour management).
const lin = (v) => Math.pow(Math.max(0, v), 2.2);
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export const FOREST_FLOOR = Object.freeze({
  cell: 6.5,                 // one candidate spot per cell
  minForest: 0.55,           // forest weight needed
  share: Object.freeze({ fern: 0.2, mushrooms: 0.07, log: 0.045, stump: 0.05 }),
  fernCluster: [3, 7],      // ferns grow in clumps
  nearTreeFern: 7,           // ferns gather within this of a tree (the canopy's shade)
  maxSlope: Object.freeze({ fern: 0.75, mushrooms: 0.6, log: 0.42, stump: 0.5 }),
});

// ---- geometry ------------------------------------------------------------------------------------------------------
function merge(THREE, parts) {
  const list = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  let count = 0; for (const g of list) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.color) col.set(g.attributes.color.array, o * 3); else col.fill(1, o * 3, (o + g.attributes.position.count) * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
const noise3 = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };

/** A fallen log 1 m long, radius 1, along +x, centred; mossy on top, bark below, pale broken ends. */
function logGeometry(THREE) {
  const g = new THREE.CylinderGeometry(1, 0.94, 1, 18, 6, false); g.rotateZ(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // bark ridges and a little irregularity
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(y, z);
    if (r < 0.5) continue;
    const a = Math.atan2(z, y), k = 1 + 0.06 * Math.sin(a * 9 + x * 3) + 0.04 * (noise3(x * 4, a, 1) - 0.5);
    p.setXYZ(i, x, y * k, z * k);
  }
  g.computeVertexNormals();
  const c = new Float32Array(p.count * 3), n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getY(i), p.getZ(i)), end = r < 0.97 && Math.abs(n.getX(i)) > 0.7;
    const up = n.getY(i), moss = clamp((up - 0.25) * 1.6) * (0.75 + 0.25 * noise3(p.getX(i) * 3, p.getZ(i), 2));
    let rr = 0.29, gg = 0.22, bb = 0.16;                                  // bark
    rr = lerp(rr, 0.26, moss); gg = lerp(gg, 0.38, moss); bb = lerp(bb, 0.15, moss); // moss
    if (end) { rr = 0.62; gg = 0.5; bb = 0.36; }                          // pale broken wood
    const v = 0.85 + 0.3 * noise3(p.getX(i) * 7, p.getY(i) * 5, p.getZ(i) * 5);
    c[i * 3] = lin(rr * v); c[i * 3 + 1] = lin(gg * v); c[i * 3 + 2] = lin(bb * v);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
/** A stump 1 m tall, radius 1 at the cut, with a root flare. */
function stumpGeometry(THREE) {
  const prof = [[0, 1.02], [0.86, 1.02], [0.97, 0.98], [1, 0.9], [1.02, 0.45], [1.1, 0.18], [1.35, 0.05], [1.55, -0.04], [1.5, -0.12]].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(prof, 20); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const roots = y < 0.35 ? 1 + 0.22 * Math.pow(Math.max(0, Math.cos(a * 5)), 3) * (1 - y / 0.35) : 1;
    const k = roots * (1 + 0.05 * Math.sin(a * 11 + y * 4));
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  const c = new Float32Array(p.count * 3), n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const top = n.getY(i) > 0.8 && p.getY(i) > 0.95, rr = Math.hypot(p.getX(i), p.getZ(i));
    let col = top ? [0.66 - rr * 0.12, 0.52 - rr * 0.1, 0.34 - rr * 0.06] : [0.3, 0.23, 0.17];
    if (!top && p.getY(i) < 0.25) col = [0.27, 0.31, 0.17]; // moss at the foot
    const v = 0.86 + 0.28 * noise3(p.getX(i) * 6, p.getY(i) * 6, p.getZ(i) * 6);
    c[i * 3] = lin(col[0] * v); c[i * 3 + 1] = lin(col[1] * v); c[i * 3 + 2] = lin(col[2] * v);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
/** A mushroom cluster about 0.35 m across: 5 caps of one species ({ cap, spots, gill }). */
function mushroomGeometry(THREE, species, seed) {
  const parts = [];
  for (let k = 0; k < 5; k++) {
    const h = 0.07 + cellHash(k, seed, 6601) * 0.13, r = 0.03 + cellHash(k, seed, 6603) * 0.05 + h * 0.15;
    const a = k * 2.4 + seed, d = k ? 0.05 + 0.1 * cellHash(k, seed, 6607) : 0, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const stem = new THREE.CylinderGeometry(r * 0.22, r * 0.3, h, 10, 1); stem.translate(x, h / 2, z);
    paint2(THREE, stem, () => [0.9, 0.86, 0.76]);
    const capProf = [[0, r * 0.62], [r * 0.55, r * 0.55], [r * 0.92, r * 0.28], [r, 0.02], [r * 0.6, -0.01], [0, 0]].map(([rr, y]) => new THREE.Vector2(rr, y));
    const cap = new THREE.LatheGeometry(capProf, 16); cap.translate(x, h, z);
    paint2(THREE, cap, (px, py, pz, up) => {
      if (up < 0.1) return species.gill;
      const spot = species.spots && noise3(Math.round(px * 90), Math.round(pz * 90), seed) > 0.82;
      return spot ? species.spots : species.cap;
    });
    parts.push(stem, cap);
  }
  return merge(THREE, parts);
}
function paint2(THREE, g, f) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = f(p.getX(i), p.getY(i), p.getZ(i), n.getY(i)); c[i * 3] = lin(v[0]); c[i * 3 + 1] = lin(v[1]); c[i * 3 + 2] = lin(v[2]); }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
/** A fern about 0.9 m tall: nine arching fronds of paired leaflets, dark at the heart, fresh at the tips. */
function fernGeometry(THREE) {
  const pos = [], col = [];
  const push = (x, y, z, t) => { pos.push(x, y, z); col.push(lin(lerp(0.16, 0.36, t)), lin(lerp(0.32, 0.56, t)), lin(lerp(0.1, 0.17, t))); };
  const fronds = 8, segs = 8;
  for (let f = 0; f < fronds; f++) {
    const yaw = (f / fronds) * Math.PI * 2 + cellHash(f, 1, 6611) * 0.5, len = 0.75 + cellHash(f, 2, 6613) * 0.35, rise = 0.95 + cellHash(f, 3, 6617) * 0.35;
    const cx = Math.cos(yaw), cz = Math.sin(yaw), sx = -cz, sz = cx;
    const at = (t) => { const out = t * len, up = Math.sin(t * Math.PI * 0.8) * rise * 0.62 - t * t * 0.28; return [cx * out, up, cz * out]; };
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs, a = at(t0), b = at(t1), w = Math.sin((1 - t0) * Math.PI * 0.55) * 0.17 * (1 - t0 * 0.4);
      for (const side of [-1, 1]) { // a leaflet: a narrow blade from the rachis, angled forward and drooping
        const tipX = a[0] + sx * side * w + cx * 0.05, tipY = a[1] - w * 0.35, tipZ = a[2] + sz * side * w + cz * 0.05;
        push(a[0], a[1], a[2], t0); push(b[0], b[1], b[2], t1); push(tipX, tipY, tipZ, Math.min(1, t0 + 0.25));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // leaves are lit from above more than by their own tilt
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const y = Math.abs(n.getY(i)) * 0.5 + 0.5; n.setXYZ(i, n.getX(i) * 0.5, y, n.getZ(i) * 0.5); }
  return g;
}

const MUSHROOMS = Object.freeze([
  Object.freeze({ name: "fly agaric", cap: [0.72, 0.1, 0.07], spots: [0.95, 0.93, 0.86], gill: [0.92, 0.9, 0.82] }),
  Object.freeze({ name: "brown cap", cap: [0.45, 0.3, 0.18], spots: null, gill: [0.82, 0.74, 0.6] }),
  Object.freeze({ name: "pale cap", cap: [0.86, 0.8, 0.68], spots: null, gill: [0.7, 0.64, 0.55] }),
]);

/** Plan the floor. `fields(x, z)` (the surface painter's fieldsAt); `trees`: [{ x, z }]. Pure: the tests read it. */
export function planForestFloor(world, { fields, trees = [], layout = FOREST_FLOOR } = {}) {
  const blocked = atlasLandscapeProtection(world, { released: true });
  const bins = new Map(), bin = 10, key = (x, z) => Math.floor(x / bin) + "," + Math.floor(z / bin);
  for (const t of trees) { const k = key(t.x, t.z); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(t); }
  const nearestTree = (x, z) => {
    let best = Infinity;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++)
      for (const t of bins.get((Math.floor(x / bin) + dx) + "," + (Math.floor(z / bin) + dz)) || []) best = Math.min(best, Math.hypot(t.x - x, t.z - z));
    return best;
  };
  const slopeAt = (x, z, r) => {
    const a = world.getTerrainHeight(x + r, z), b = world.getTerrainHeight(x - r, z), c = world.getTerrainHeight(x, z + r), d = world.getTerrainHeight(x, z - r);
    return { gx: (a - b) / (2 * r), gz: (c - d) / (2 * r), slope: Math.hypot(a - b, c - d) / (2 * r) };
  };
  const out = { fern: [], mushrooms: [], log: [], stump: [] };
  let i = 0;
  for (let gz = -968; gz < 968; gz += layout.cell) for (let gx = -968; gx < 968; gx += layout.cell) {
    i++;
    const x = gx + cellHash(i, 1, 6621) * layout.cell, z = gz + cellHash(i, 2, 6623) * layout.cell;
    const f = fields(x, z); if (!f || f.forest < layout.minForest || f.snow > 0.3 || f.desert > 0.2) continue;
    if (f.y < f.water + 0.6 || f.y > f.line - 6) continue;
    const roll = cellHash(i, 3, 6627), S = layout.share;
    const kind = roll < S.fern ? "fern" : roll < S.fern + S.mushrooms ? "mushrooms" : roll < S.fern + S.mushrooms + S.log ? "log" : roll < S.fern + S.mushrooms + S.log + S.stump ? "stump" : null;
    if (!kind) continue;
    const radius = kind === "log" ? 5 : kind === "stump" ? 1 : 0.6;
    if (blocked(x, z) || world.roadClearance?.(x, z, radius + 0.6)) continue;
    const near = nearestTree(x, z);
    if (near < (kind === "log" ? 2.2 : 0.9)) continue; // not through a trunk
    if (kind === "fern" && near > layout.nearTreeFern && cellHash(i, 4, 6629) > 0.3) continue; // ferns like the shade
    if (kind === "mushrooms" && near > 4.5 && cellHash(i, 5, 6631) > 0.25) continue; // and mushrooms the roots
    const g = slopeAt(x, z, kind === "log" ? 2 : 0.8);
    if (g.slope > layout.maxSlope[kind]) continue;
    const s = cellHash(i, 6, 6633), rot = cellHash(i, 7, 6637) * Math.PI * 2;
    if (kind === "log") {
      // along the contour: perpendicular to the downhill direction (any way on the flat)
      const yaw = g.slope > 0.05 ? Math.atan2(g.gx, -g.gz) : rot;
      const len = 3.5 + s * 5.5, r = 0.2 + cellHash(i, 8, 6641) * 0.22;
      const ex = Math.cos(yaw) * len / 2, ez = -Math.sin(yaw) * len / 2;
      if (world.roadClearance?.(x + ex, z + ez, 1) || world.roadClearance?.(x - ex, z - ez, 1) || blocked(x + ex, z + ez) || blocked(x - ex, z - ez)) continue;
      const ya = world.getTerrainHeight(x + ex, z + ez), yb = world.getTerrainHeight(x - ex, z - ez);
      out.log.push({ x, z, y: (ya + yb) / 2 + r * 0.62, yaw, pitch: Math.atan2(ya - yb, len), len, r });
    } else if (kind === "fern") {
      const clump = layout.fernCluster[0] + Math.floor(cellHash(i, 10, 6647) * (layout.fernCluster[1] - layout.fernCluster[0] + 1));
      for (let c = 0; c < clump; c++) {
        const a = cellHash(i, 20 + c, 6649) * Math.PI * 2, d = c ? 0.7 + cellHash(i, 40 + c, 6653) * 1.9 : 0, fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d;
        if (c && (world.roadClearance?.(fx, fz, 0.8) || blocked(fx, fz))) continue;
        out.fern.push({ x: fx, z: fz, y: world.getTerrainHeight(fx, fz), s: cellHash(i, 60 + c, 6659), rot: cellHash(i, 80 + c, 6661) * Math.PI * 2, tilt: [g.gx, g.gz] });
      }
    } else {
      out[kind].push({ x, z, y: world.getTerrainHeight(x, z), s, rot, tilt: [g.gx, g.gz], species: Math.floor(cellHash(i, 9, 6643) * MUSHROOMS.length) });
    }
  }
  return out;
}

/** Plant the floor. Returns { group, counts, dispose }. */
export function installForestFloor(THREE, world, { fields, trees = [], motion = world.floraMotion, layout = FOREST_FLOOR } = {}) {
  if (typeof fields !== "function") return { skipped: "biome-fields-missing" };
  const plan = planForestFloor(world, { fields, trees, layout });
  const group = new THREE.Group(); group.name = "atlas-forest-floor";
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const meshes = [];
  const make = (geometry, material, items, place, name) => {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach((it, k) => { place(it); m4.compose(v, q, sc); mesh.setMatrixAt(k, m4); });
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.computeBoundingBox?.();
    mesh.name = name; mesh.castShadow = name !== "forest-ferns"; mesh.receiveShadow = true; mesh.raycast = () => {};
    group.add(mesh); meshes.push(mesh); return mesh;
  };
  const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  make(logGeometry(THREE), bark, plan.log, (it) => { v.set(it.x, it.y, it.z); e.set(0, it.yaw, it.pitch, "YZX"); q.setFromEuler(e); sc.set(it.len, it.r, it.r); }, "forest-fallen-logs");
  make(stumpGeometry(THREE), bark, plan.stump, (it) => { const r = 0.28 + it.s * 0.3, h = 0.35 + it.s * 0.6; v.set(it.x, it.y - 0.06, it.z); e.set(it.tilt[1] * 0.3, it.rot, -it.tilt[0] * 0.3); q.setFromEuler(e); sc.set(r, h, r); }, "forest-stumps");
  const fungus = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
  MUSHROOMS.forEach((species, k) => {
    make(mushroomGeometry(THREE, species, 3 + k), fungus, plan.mushrooms.filter((m) => m.species === k),
      (it) => { const s = 0.8 + it.s * 0.9; v.set(it.x, it.y - 0.01, it.z); e.set(0, it.rot, 0); q.setFromEuler(e); sc.set(s, s, s); }, "forest-mushrooms-" + species.name.replace(/\s+/g, "-"));
  });
  const fernMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  motion?.apply?.(fernMat, "flower");
  make(fernGeometry(THREE), fernMat, plan.fern, (it) => { const s = 0.85 + it.s * 0.8; v.set(it.x, it.y - 0.03, it.z); e.set(0, it.rot, 0); q.setFromEuler(e); sc.set(s, s * (0.85 + it.s * 0.3), s); }, "forest-ferns");
  world.root.add(group);
  const counts = { logs: plan.log.length, stumps: plan.stump.length, mushrooms: plan.mushrooms.length, ferns: plan.fern.length };
  return { group, counts, plan, dispose() { for (const m of meshes) m.geometry.dispose(); bark.dispose(); fungus.dispose(); fernMat.dispose(); group.removeFromParent(); } };
}
