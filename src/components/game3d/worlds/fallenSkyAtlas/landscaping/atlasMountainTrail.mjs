// The mountain trail up Southwood Peak (owner, 2026-12-06: "There should be a mountain area that you should be able
// to explore, like how you have on Skyrim ... with the props in it that would signify each particular territory").
//
// The trail is laid out the way a trail builder lays one out: from the trailhead it keeps a steady climbing grade
// (about 1 in 7), so it follows the contours round the mountain's spurs and turns back on itself in switchbacks
// where the slope steepens, instead of running straight up the fall line. It is then cut into the slope as a bench
// (a level tread, a cut bank above and a fill bank below that blend into the hillside), worn bare, and marked:
//   - a signpost at the trailhead, stone cairns and wooden waymarker posts along the way,
//   - a summit with a great cairn, a ring of standing stones and a pennant on a pole that streams with the wind.
// Pure layout (planMountainTrail, carveTrail) for the tests; props are plain smooth meshes (no flat shading) under
// the landmarks group, so the atlas collision index treats the standing stones and the big cairn as solid.
import { EXPLORABLE_PEAK } from "./atlasBiomeLandscape.mjs";
import { vnoise } from "./atlasTerrainNoise.mjs";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export const MOUNTAIN_TRAIL = Object.freeze({
  peak: EXPLORABLE_PEAK,
  trailhead: Object.freeze({ x: -604, z: -452 }), // in the woods south of the Public Village (MAP44)
  grade: 0.135,            // the climb the layout seeks (rise over run)
  maxGrade: 0.24,          // the steepest the tread may get
  step: 4,                 // metres per layout step
  tread: 2.1,              // half width of the level tread (m)
  shoulder: 5.8,           // the cut and fill banks blend into the slope by this distance from the centre
  summitRadius: 16,        // the trail ends on the summit flat
  legGap: 14,              // switchback legs stay this far apart (m)
  cairnEvery: 64, postEvery: 150,
});

/**
 * Lay the trail out on a height function. Returns { points: [{ x, z, y, d }], length, climb } (y: the tread height,
 * d: distance along the trail).
 */
export function planMountainTrail(heightAt, { spec = MOUNTAIN_TRAIL, open = () => true } = {}) {
  const P0 = spec.peak, ds = spec.step;
  // The true summit: the highest ground within 45 m of the peak's centre (spurs and erosion move it a little).
  let top = { x: P0.x, z: P0.z, y: heightAt(P0.x, P0.z) };
  for (let r = 3; r <= 45; r += 3) for (let a = 0; a < 24; a++) {
    const qx = P0.x + Math.cos(a / 24 * Math.PI * 2) * r, qz = P0.z + Math.sin(a / 24 * Math.PI * 2) * r, y = heightAt(qx, qz);
    if (y > top.y) top = { x: qx, z: qz, y };
  }
  const P = { ...P0, x: top.x, z: top.z };
  let x = spec.trailhead.x, z = spec.trailhead.z;
  const raw = [{ x, z }];
  let heading = Math.atan2(P.z - z, P.x - x);
  for (let k = 0; k < 1400; k++) {
    const toX = P.x - x, toZ = P.z - z, dist = Math.hypot(toX, toZ);
    if (dist < spec.summitRadius) break;
    const inward = Math.atan2(toZ, toX);
    // Wind round the mountain anticlockwise, drawn inward ever more firmly near the top.
    const pull = 0.35 + 0.65 * smooth(1 - dist / P.radius, 0.55, 0.97);
    const prefer = inward + (Math.PI / 2) * (1 - pull);
    const e = heightAt(x, z);
    let best = null;
    for (let a = -120; a <= 120; a += 5) {
      const h = prefer + a * Math.PI / 180, qx = x + Math.cos(h) * ds, qz = z + Math.sin(h) * ds;
      if (!open(qx, qz)) continue;
      const rise = (heightAt(qx, qz) - e) / ds;
      let turn = Math.abs(((h - heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI); // radians from the current heading
      // keep each leg of a switchback well clear of the legs before it (they are cut as benches and must not merge)
      let crowd = 0;
      for (let j = 0; j < raw.length - 6; j++) { const dd = Math.hypot(raw[j].x - qx, raw[j].z - qz); if (dd < spec.legGap) crowd = Math.max(crowd, spec.legGap - dd); }
      const cost = (rise - spec.grade) ** 2 * 60 + (rise < 0 ? rise * rise * 120 : 0) + (a / 120) ** 2 * 0.35
        + turn * turn * 0.08 + (Math.hypot(P.x - qx, P.z - qz) > dist + ds * 0.2 ? 0.12 : 0) + crowd * crowd * 0.06 * smooth(dist, spec.summitRadius * 1.5, spec.summitRadius * 3);
      if (!best || cost < best.cost) best = { cost, h, qx, qz };
    }
    if (!best) break;
    heading = best.h; x = best.qx; z = best.qz;
    raw.push({ x, z });
  }
  raw.push({ x: P.x, z: P.z });
  // Smooth the line (Chaikin, twice), then resample every 2 m.
  let line = raw;
  for (let it = 0; it < 2; it++) {
    const next = [line[0]];
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1];
      next.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    next.push(line[line.length - 1]); line = next;
  }
  const points = [];
  let d = 0;
  for (let i = 0; i < line.length; i++) {
    if (i) d += Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z);
    if (!points.length || d - points[points.length - 1].d >= 2 || i === line.length - 1) points.push({ x: line[i].x, z: line[i].z, d, y: 0 });
  }
  // The tread: the ground along the line, averaged over ~14 m, never steeper than maxGrade either way.
  const ground = points.map((q) => heightAt(q.x, q.z));
  for (let i = 0; i < points.length; i++) {
    let sum = 0, n = 0;
    for (let j = Math.max(0, i - 3); j <= Math.min(points.length - 1, i + 3); j++) { sum += ground[j]; n++; }
    points[i].y = sum / n;
  }
  points[0].y = ground[0];
  // The layout already keeps to the grade; the tread follows the averaged ground, easing only real spikes, so it is
  // cut into the slope as a bench and never sunk into a trench.
  for (let i = 1; i < points.length; i++) {
    const run = points[i].d - points[i - 1].d, lim = spec.maxGrade * 1.6 * run;
    points[i].y = clamp(points[i].y, points[i - 1].y - lim, points[i - 1].y + lim);
  }
  const length = points[points.length - 1].d;
  // The last stretch rises onto the summit flat (levelled a metre under the top by carveTrail).
  const flat = top.y - 1;
  for (let i = points.length - 1; i >= 0; i--) {
    const away = Math.hypot(points[i].x - top.x, points[i].z - top.z);
    if (away > spec.summitRadius * 2.2) break;
    points[i].y = Math.max(points[i].y, flat - smooth(away, spec.summitRadius * 0.6, spec.summitRadius * 2.2) * (flat - points[i].y));
  }
  return { points, length, climb: points[points.length - 1].y - points[0].y, summit: { x: top.x, z: top.z, y: flat } };
}

/** Road-style sections of the trail ({ a, b, halfWidth }), for the planting guards. */
export function trailSections(trail, halfWidth = MOUNTAIN_TRAIL.tread + 0.6) {
  const out = [];
  for (let i = 0; i < trail.points.length - 1; i += 2) {
    const a = trail.points[i], b = trail.points[Math.min(trail.points.length - 1, i + 2)];
    out.push({ a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, halfWidth });
  }
  return out;
}

/**
 * Cut the trail into a height grid (in place): a level tread with a slight outward fall, banks blending into the
 * slope. Returns a mask (1 on the tread, 0 off it) per grid vertex, for the colours.
 */
export function carveTrail({ heights, side, size, cell }, trail, spec = MOUNTAIN_TRAIL) {
  const n = side - 1, mask = new Float32Array(side * side), best = new Float32Array(side * side).fill(Infinity), level = new Float32Array(side * side), weight = new Float32Array(side * side);
  const reach = spec.shoulder + cell;
  const pts = trail.points;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach + size / 2) / cell)), x1 = Math.min(n, Math.ceil((Math.max(a.x, b.x) + reach + size / 2) / cell));
    const z0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach + size / 2) / cell)), z1 = Math.min(n, Math.ceil((Math.max(a.z, b.z) + reach + size / 2) / cell));
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
      const x = -size / 2 + ix * cell, z = -size / 2 + iz * cell, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2);
      const d = Math.hypot(x - a.x - t * dx, z - a.z - t * dz), k = iz * side + ix;
      if (d < best[k]) best[k] = d;
      // the tread's height: a blend of the legs nearby (where a hairpin's legs meet, the turn is graded between them)
      const w = Math.exp(-(d / 1.6) * (d / 1.6)) + 1e-9;
      level[k] += (a.y + (b.y - a.y) * t) * w; weight[k] += w;
    }
  }
  // The summit flat: a level disc a metre under the top, its edge rolling into the slopes.
  if (trail.summit) {
    const S = trail.summit, R = spec.summitRadius * 0.75, edge = spec.summitRadius * 1.6;
    const i0 = Math.max(0, Math.floor((S.x - edge + size / 2) / cell)), i1 = Math.min(n, Math.ceil((S.x + edge + size / 2) / cell));
    const j0 = Math.max(0, Math.floor((S.z - edge + size / 2) / cell)), j1 = Math.min(n, Math.ceil((S.z + edge + size / 2) / cell));
    for (let iz = j0; iz <= j1; iz++) for (let ix = i0; ix <= i1; ix++) {
      const x = -size / 2 + ix * cell, z = -size / 2 + iz * cell, d = Math.hypot(x - S.x, z - S.z), k = iz * side + ix;
      if (d >= edge) continue;
      const crown = S.y + 0.25 * (1 - d / R), keep = smooth(d, R, edge);
      heights[k] = crown + (heights[k] - crown) * keep;
    }
  }
  let cut = 0, fill = 0;
  for (let k = 0; k < best.length; k++) {
    const d = best[k]; if (!(d < reach)) continue;
    const tread = level[k] / weight[k] - Math.max(0, d - 0.6) * 0.035; // a slight fall to the edges: water runs off the tread
    const keep = smooth(d, spec.tread, spec.shoulder);
    const h = heights[k], next = tread + (h - tread) * keep;
    if (next < h) cut = Math.max(cut, h - next); else fill = Math.max(fill, next - h);
    heights[k] = next;
    mask[k] = 1 - smooth(d, spec.tread * 0.75, spec.tread + 0.9);
  }
  return { mask, maxCut: cut, maxFill: fill };
}

// ---- props --------------------------------------------------------------------------------------------------------
function stoneGeometry(THREE, r, seed, squash = 0.62) {
  const g = new THREE.IcosahedronGeometry(r, 3), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const len = v.length() || 1;
    const bump = 0.82 + 0.3 * vnoise(v.x * 2.2 / r + seed, v.z * 2.2 / r - seed, 7301 + seed) + 0.08 * vnoise(v.y * 6 / r, v.x * 6 / r, 7303 + seed);
    v.multiplyScalar(bump); v.y *= squash; p.setXYZ(i, v.x, v.y, v.z);
  }
  // shared vertices, so the stone is lit smooth (an icosahedron comes unindexed: one flat normal per face)
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  const merged = mergeVertices(g, 1e-4); g.dispose();
  merged.computeVertexNormals();
  return merged;
}

/**
 * The trail's markers and the summit. Returns { group, update(dt, wind), colliders }. `heightAt` is the final ground.
 */
export function buildTrailProps(THREE, trail, heightAt, { spec = MOUNTAIN_TRAIL } = {}) {
  const group = new THREE.Group(); group.name = "southwood-peak-trail";
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b8a84, roughness: 0.93, metalness: 0 });
  const mossStone = new THREE.MeshStandardMaterial({ color: 0x6f7a62, roughness: 0.95, metalness: 0 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.88, metalness: 0 });
  const signMat = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.82, metalness: 0 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xa3342b, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  const pts = trail.points;
  const at = (d) => { let i = 0; while (i < pts.length - 2 && pts[i + 1].d < d) i++; const a = pts[i], b = pts[i + 1], t = clamp((d - a.d) / Math.max(1e-6, b.d - a.d)); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, fx: (b.x - a.x), fz: (b.z - a.z) }; };
  let cairns = 0, posts = 0;
  const cairn = (x, z, scale, seed, mat = stoneMat) => {
    const root = new THREE.Group(); root.name = "trail-cairn";
    let y = heightAt(x, z) - 0.08 * scale;
    const layers = 4 + Math.floor(vnoise(seed, 1.5, 7311) * 3);
    for (let k = 0; k < layers; k++) {
      const r = (0.42 - k * 0.055) * scale, g = stoneGeometry(THREE, r, seed * 7 + k, 0.55);
      const m = new THREE.Mesh(g, k === 0 ? mossStone : mat);
      m.position.set(x + (vnoise(seed + k, 3.1, 7313) - 0.5) * 0.12 * scale, y + r * 0.5, z + (vnoise(seed - k, 4.7, 7317) - 0.5) * 0.12 * scale);
      m.rotation.y = vnoise(seed + k, 9.9, 7319) * Math.PI * 2;
      m.castShadow = true; m.receiveShadow = true; root.add(m);
      y += r * 0.98;
    }
    group.add(root); cairns++; return root;
  };
  const post = (x, z, fx, fz, seed) => {
    const root = new THREE.Group(); root.name = "trail-waymarker";
    const y = heightAt(x, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 1.55, 12), woodMat);
    pole.position.set(x, y + 0.72, z); pole.rotation.z = (vnoise(seed, 2, 7321) - 0.5) * 0.08;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.15, 0.04, 1, 1, 1), signMat);
    const yaw = Math.atan2(-fz, fx);
    arm.position.set(x + Math.cos(yaw) * 0.24, y + 1.34, z - Math.sin(yaw) * 0.24); arm.rotation.y = yaw;
    for (const m of [pole, arm]) { m.castShadow = true; m.receiveShadow = true; root.add(m); }
    group.add(root); posts++;
  };
  // Trailhead signpost: two boards, one up the mountain, one back toward the village.
  {
    const h = pts[0], f = at(6), yaw = Math.atan2(-(f.z - h.z), f.x - h.x), y = heightAt(h.x + 2.6, h.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.4, 14), woodMat);
    pole.position.set(h.x + 2.6, y + 1.15, h.z);
    const up = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.05), signMat); up.position.set(h.x + 2.6, y + 2.0, h.z); up.rotation.y = yaw;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 0.05), signMat); back.position.set(h.x + 2.6, y + 1.66, h.z); back.rotation.y = yaw + Math.PI * 0.85;
    const sign = new THREE.Group(); sign.name = "trailhead-signpost";
    for (const m of [pole, up, back]) { m.castShadow = true; m.receiveShadow = true; sign.add(m); }
    group.add(sign);
  }
  for (let d = spec.cairnEvery * 0.6, k = 0; d < trail.length - 30; d += spec.cairnEvery, k++) {
    const p = at(d), l = Math.hypot(p.fx, p.fz) || 1, side = k % 2 ? 1 : -1, off = spec.tread + 1.3;
    cairn(p.x - (p.fz / l) * off * side, p.z + (p.fx / l) * off * side, 0.9 + 0.35 * vnoise(k, 0.5, 7331), 11 + k);
  }
  for (let d = spec.postEvery, k = 0; d < trail.length - 40; d += spec.postEvery, k++) {
    const p = at(d), l = Math.hypot(p.fx, p.fz) || 1, off = spec.tread + 0.8;
    post(p.x + (p.fz / l) * off, p.z - (p.fx / l) * off, p.fx / l, p.fz / l, 41 + k);
  }
  // The summit: a great cairn, a ring of standing stones, a pennant streaming downwind.
  const P = spec.peak, top = trail.summit || pts[pts.length - 1];
  const summit = new THREE.Group(); summit.name = "southwood-summit";
  const big = cairn(top.x + 2.2, top.z - 1.6, 2.4, 97);
  summit.attach?.(big);
  const ring = 7, ringR = 8.5;
  for (let k = 0; k < ring; k++) {
    const a = (k / ring) * Math.PI * 2 + 0.3, x = top.x + Math.cos(a) * ringR, z = top.z + Math.sin(a) * ringR;
    const hgt = 1.6 + vnoise(k, 7.7, 7341) * 1.3;
    // a weathered standing slab: broad, thin, its top worn round
    const g = stoneGeometry(THREE, 0.62, 200 + k, 1); g.scale(1.05, hgt / 1.24, 0.42);
    { const sp = g.attributes.position; for (let i = 0; i < sp.count; i++) { const y = sp.getY(i), cap = hgt * 0.38; if (y > cap) sp.setY(i, cap + (y - cap) * 0.35); } }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, k % 3 ? stoneMat : mossStone);
    m.position.set(x, heightAt(x, z) + hgt * 0.42, z); m.rotation.y = a + Math.PI / 2; m.rotation.z = (vnoise(k, 3, 7343) - 0.5) * 0.12;
    m.castShadow = true; m.receiveShadow = true; m.name = "summit-standing-stone"; summit.add(m);
  }
  const poleY = heightAt(top.x - 1.5, top.z + 1.2);
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.6, 12), woodMat);
  flagPole.position.set(top.x - 1.5, poleY + 2.25, top.z + 1.2); flagPole.castShadow = true; summit.add(flagPole);
  const clothGeo = new THREE.PlaneGeometry(1.8, 0.7, 18, 6); clothGeo.translate(0.9, 0, 0);
  const cloth = new THREE.Mesh(clothGeo, clothMat); cloth.name = "summit-pennant";
  cloth.position.set(top.x - 1.5, poleY + 4.15, top.z + 1.2); cloth.castShadow = true; summit.add(cloth);
  group.add(summit);
  const rest = Float32Array.from(clothGeo.attributes.position.array);
  let time = 0;
  /** The pennant streams downwind and ripples harder in a strong wind. wind: { dirX, dirZ, mph }. */
  function update(dt, wind = {}) {
    time += Math.min(0.1, Math.max(0, dt || 0));
    const mph = Number.isFinite(wind.mph) ? wind.mph : 8, dx = Number.isFinite(wind.dirX) ? wind.dirX : 1, dz = Number.isFinite(wind.dirZ) ? wind.dirZ : 0;
    cloth.rotation.y = Math.atan2(-dz, dx);
    const amp = 0.05 + Math.min(0.32, mph / 120), speed = 4 + mph * 0.18, droop = Math.max(0, 0.45 - mph / 40);
    const pos = clothGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = rest[i * 3] / 1.8;
      pos.setXYZ(i, rest[i * 3] * (1 - droop * 0.35), rest[i * 3 + 1] - droop * u * 0.9, Math.sin(u * 7 - time * speed) * amp * u + Math.sin(u * 13 - time * speed * 1.7) * amp * 0.3 * u);
    }
    pos.needsUpdate = true; clothGeo.computeVertexNormals();
  }
  update(0);
  return { group, update, cairns, posts, summit: { x: top.x, z: top.z, y: heightAt(top.x, top.z) }, peak: P,
    dispose() { group.traverse((o) => o.geometry?.dispose?.()); for (const m of [stoneMat, mossStone, woodMat, signMat, clothMat]) m.dispose(); } };
}
