/* global window, document, performance, console */
// Renders a dungeon module with the game's standard materials (three r171 WebGL) and probes its walking API.
import * as THREE from 'three';
import { createGoldenDragonSanctum } from '../../src/components/game3d/worlds/raids/goldenDragonSanctum.mjs';
import { createFS2NativeDungeon } from '../../src/components/game3d/worlds/fallenSky2/nativeDungeon.mjs';
import { FS2_SAND, FS2_WATER } from '../../src/components/game3d/worlds/fallenSky2/vortexTravel.mjs';
let abyssalFactory = null;
try { abyssalFactory = (await import('../../src/components/game3d/worlds/raids/abyssalDungeon.mjs')).createAbyssalDungeon; } catch (e) { console.warn('no abyssal yet', String(e)); }

const W = 1280, H = 720;
const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const camera = new THREE.PerspectiveCamera(55, W / H, 0.1, 900);
let scene = null, dungeon = null;

window.__build = (which) => {
  if (dungeon) { dungeon.dispose(); dungeon = null; }
  scene = new THREE.Scene();
  const t0 = performance.now();
  if (which === 'golden') dungeon = createGoldenDragonSanctum(THREE, scene);
  else if (which === 'abyssal') dungeon = abyssalFactory(THREE, scene);
  else dungeon = createFS2NativeDungeon(THREE, scene, which === 'sand' ? FS2_SAND : FS2_WATER);
  const ms = performance.now() - t0;
  const look = dungeon.look;
  scene.background = new THREE.Color(look?.background ?? 0x100f12);
  if (look?.fog?.density) scene.fog = new THREE.FogExp2(look.fog.color, look.fog.density);
  else scene.fog = new THREE.Fog(0x100f12, 35, 190);
  let meshes = 0, tris = 0, lights = 0;
  scene.traverse((o) => { if (o.isMesh) { meshes++; const g = o.geometry; const n = g.index ? g.index.count : g.attributes.position.count; tris += (n / 3) * (o.isInstancedMesh ? o.count : 1); } if (o.isLight) lights++; });
  return { ms: Math.round(ms), meshes, tris: Math.round(tris), lights, stats: dungeon.stats || null, entry: dungeon.entry, exit: dungeon.exit };
};
window.__shot = (eye, target, playerAt) => {
  camera.position.set(...eye); camera.lookAt(...target);
  for (let i = 0; i < 3; i++) dungeon.update(1 / 30, playerAt ? new THREE.Vector3(...playerAt) : new THREE.Vector3(...target));
  renderer.render(scene, camera);
  return canvas.toDataURL('image/jpeg', 0.85);
};
window.__probe = (points) => points.map(([x, z, y]) => {
  const g = dungeon.groundAt(x, z, y ?? 999);
  return { x, z, ground: g === null ? null : +g.toFixed(2), blocked: g === null ? null : dungeon.blocked({ x, y: g, z }, 0.55), zone: dungeon.zoneName?.(x, z, g ?? 0) ?? null };
});
// Walk a polyline like the game does: step 0.5 m, refuse a step with no floor, a floor 1.45 m above the feet, or a blocker.
window.__walk = (path, start) => {
  let p = { x: start[0], z: start[1], y: dungeon.groundAt(start[0], start[1], start[2] ?? 999) };
  const log = [];
  for (const [tx, tz] of path) {
    for (let guard = 0; guard < 4000; guard++) {
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < 0.3) break;
      const nx = p.x + dx / d * Math.min(0.5, d), nz = p.z + dz / d * Math.min(0.5, d);
      const g = dungeon.groundAt(nx, nz, p.y);
      if (g === null || g > p.y + 1.45 || dungeon.blocked({ x: nx, y: g, z: nz }, 0.55)) { log.push({ stuck: [+p.x.toFixed(1), +p.z.toFixed(1), +p.y.toFixed(2)], toward: [tx, tz], g }); return { ok: false, log, at: p }; }
      p = { x: nx, z: nz, y: g };
    }
  }
  return { ok: true, at: { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y: +p.y.toFixed(2) }, canExit: dungeon.canExit({ ...p }) };
};
window.__use = (x, z, y) => dungeon.interact({ x, y, z });
window.__tick = (seconds, at) => { for (let t = 0; t < seconds; t += 1 / 30) dungeon.update(1 / 30, at ? new THREE.Vector3(...at) : null); return true; };
window.__hint = (x, z, y) => dungeon.nearestUse({ x, y, z });
const rc = new THREE.Raycaster();
window.__ray = (origin, dir, which) => {
  const target = which === 'ground' ? dungeon.ground : dungeon.roof;
  if (!target) return null;
  rc.set(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize());
  rc.far = 200;
  const hit = rc.intersectObject(target, true)[0];
  return hit ? +hit.distance.toFixed(3) : null;
};
window.__tally = () => {
  const tally = new Map();
  class CountingMesh extends THREE.Mesh {
    constructor(geometry, material) {
      super(geometry, material);
      if (geometry && geometry.attributes?.position && geometry.type !== 'BufferGeometry') {
        const n = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
        const key = geometry.type === 'ExtrudeGeometry'
          ? 'Extrude ' + JSON.stringify(geometry.parameters.options) + ' pts=' + [].concat(geometry.parameters.shapes).map((sh) => sh.getPoints().length).join(',') + ' tris=' + n
          : geometry.type + ' ' + JSON.stringify(geometry.parameters || {}).slice(0, 90);
        const k2 = geometry.type === 'ExtrudeGeometry' ? key.replace(/pts=\d+/, 'pts=' + (+key.match(/pts=(\d+)/)[1] > 30 ? '>30' : key.match(/pts=(\d+)/)[1])).replace(/tris=[\d.]+/, '') : key;
        const t = tally.get(k2) || { tris: 0, count: 0 };
        t.tris += n; t.count += 1; tally.set(k2, t);
      }
    }
  }
  const T = { ...THREE, Mesh: CountingMesh };
  const s2 = new THREE.Scene();
  const d = createGoldenDragonSanctum(T, s2);
  d.dispose();
  const byType = new Map();
  for (const [k, v] of tally) { const ty = k.split(' ')[0]; const b = byType.get(ty) || { tris: 0, count: 0 }; b.tris += v.tris; b.count += v.count; byType.set(ty, b); }
  return { byType: [...byType].sort((a, b) => b[1].tris - a[1].tris).slice(0, 15), top: [...tally].sort((a, b) => b[1].tris - a[1].tris).slice(0, 25) };
};
// Can the player walk from start to goal? Breadth-first over a grid with the game's step rules (no floor, a floor more
// than 1.45 m up, or a blocker refuses a step; any drop is allowed). Levels are told apart by height.
window.__reach = (start, goal, cell = 1, maxNodes = 600000) => {
  const y0 = dungeon.groundAt(start[0], start[1], start[2] ?? 999);
  if (y0 === null) return { ok: false, reason: 'no floor at start' };
  const key = (i, j, y) => i + ',' + j + ',' + Math.round(y / 1.5);
  const q = [[Math.round(start[0] / cell), Math.round(start[1] / cell), y0, 0]];
  const seen = new Set([key(q[0][0], q[0][1], y0)]);
  let best = Infinity, bestAt = null;
  for (let h = 0; h < q.length && q.length < maxNodes; h++) {
    const [i, j, y, d] = q[h];
    const wx = i * cell, wz = j * cell, dist = Math.hypot(wx - goal[0], wz - goal[1]);
    if (dist < best) { best = dist; bestAt = [wx, wz, +y.toFixed(2), d]; }
    if (dist <= (goal[2] ?? 2)) return { ok: true, steps: d, at: [wx, wz, +y.toFixed(2)], visited: q.length };
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = i + di, nj = j + dj, nx = ni * cell, nz = nj * cell;
      // half step first, so a step never skips a thin wall
      const mx = (wx + nx) / 2, mz = (wz + nz) / 2, gm = dungeon.groundAt(mx, mz, y);
      if (gm === null || gm > y + 1.45 || dungeon.blocked({ x: mx, y: gm, z: mz }, 0.55)) continue;
      const g = dungeon.groundAt(nx, nz, gm);
      if (g === null || g > gm + 1.45 || dungeon.blocked({ x: nx, y: g, z: nz }, 0.55)) continue;
      const k = key(ni, nj, g);
      if (seen.has(k)) continue;
      seen.add(k); q.push([ni, nj, g, d + 1]);
    }
  }
  return { ok: false, closest: +best.toFixed(1), bestAt, visited: q.length };
};
window.__ready = true;
