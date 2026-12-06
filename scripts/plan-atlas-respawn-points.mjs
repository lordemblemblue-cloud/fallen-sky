#!/usr/bin/env node
/* global process, console, URL */
// Places the atlas's respawn points (owner, 2026-12-06 16:01 EST: "there should be respawn points throughout the actual
// map. Basically, if you're close to one, you should be [respawning at] it, and if they're not there, they need to be
// put there") and writes src/components/game3d/death/atlasRespawnPoints.mjs.
//
// The atlas is built in Node exactly as the game builds it (createOwnerAtlasRuntime, three r171, a canvas that draws
// nothing). A point goes at every named place of the in-game map (hud/fallenSkyMapManifest.mjs: the main and side
// places; the aerial ones are sky) and at the Wolfveil Town gate, the game's start. Where open land is still more than
// MAX_GAP metres from every point, a wayshrine is added at the farthest such land, again and again, until none is.
// Each landing is the open ground nearest its place that the game itself would accept:
//  - a floor the game's ground probe finds (the highest surface under a ray from 1500 m), on the terrain or a road or
//    town floor (within 2.5 m of the terrain), level (four feet 0.8 m out within 0.45 m), in the atlas bounds;
//  - no blocker within 1 m (the game's own footprint test, fallenSkyAssets/playWorld.mjs), nothing overhead (no house
//    floor, roof or bridge within 30 m above the head), out of the water (game3dWaterSurface.mjs);
//  - away from the planned monster groups and ogre camps (their radius + 25 m) and from the vortex columns, dungeon
//    mouths and the dragon arena (35 m).
// The shrine marker stands on the first open patch beside the landing (the same rule as death/WorldRespawnShrines.js).
//
// Usage: node scripts/plan-atlas-respawn-points.mjs   (about a minute)
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const G3 = '../src/components/game3d/';
export const MAX_GAP = 200;

const ctx = new Proxy({}, {
  get: (t, k) => {
    if (k in t) return t[k];
    if (k === 'createImageData' || k === 'getImageData') return (w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w?.width ?? w) * (h ?? w?.height ?? 1) * 4)) });
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop() {} });
    if (k === 'measureText') return () => ({ width: 10 });
    return () => {};
  },
  set: (t, k, v) => { t[k] = v; return true; },
});
const stubDocument = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx, toDataURL: () => '' }), body: { appendChild() {} } };
globalThis.document ??= stubDocument;
const warn = console.warn;
console.warn = (...a) => { if (!String(a[0]).includes('toNonIndexed')) warn(...a); };

/** The atlas as the game builds it, and the game's own tests for a landing. */
export async function buildAtlasProbe() {
  const { createOwnerAtlasRuntime, isInsideOwnerAtlasBounds, ownerAtlasStart } = await import(G3 + 'worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs');
  const { collectFallenSkyPlayBlockers, isFallenSkyPlayFootprintBlocked } = await import(G3 + 'worlds/fallenSkyAssets/playWorld.mjs');
  const { createWaterSurfaceIndex } = await import(G3 + 'axe/world/game3dWaterSurface.mjs');
  const scene = new THREE.Scene();
  const runtime = createOwnerAtlasRuntime(THREE, scene, { document: stubDocument });
  const world = runtime.world;
  scene.updateMatrixWorld(true);
  const water = createWaterSurfaceIndex();
  water.addMesh(world.waterMesh);
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0), up = new THREE.Vector3(0, 1, 0);
  let blockers = null, focus = null;
  const focusAt = (x, z) => {
    const key = Math.floor(x / 64) + ',' + Math.floor(z / 64);
    if (key === focus) return;
    focus = key;
    runtime.updateFocus({ x, y: 0, z });
    scene.updateMatrixWorld(true);
    blockers = collectFallenSkyPlayBlockers(runtime);
  };
  const ground = (x, z) => {
    focusAt(x, z);
    ray.set(new THREE.Vector3(x, 1500, z), down);
    ray.far = Infinity;
    const hits = ray.intersectObjects(runtime.getWalkableSurfaces(), true);
    return hits.length ? hits[0].point.y : null;
  };
  const covered = (x, y, z) => {
    ray.set(new THREE.Vector3(x, y + 2.1, z), up);
    ray.far = 30;
    const hit = ray.intersectObjects([...runtime.getWalkableSurfaces(), ...runtime.getBlockingColliders().filter((o) => o?.isObject3D)], true)
      .find((h) => h.object !== world.terrainMesh);
    ray.far = Infinity;
    return !!hit;
  };
  /** Why the game would refuse this landing, or null when it would take it. */
  const refuse = (x, z, { radius = 1 } = {}) => {
    if (!isInsideOwnerAtlasBounds(x, z, 25)) return 'bounds';
    const y = ground(x, z);
    if (!Number.isFinite(y)) return 'no floor';
    const terrain = world.getTerrainHeight(x, z);
    if (Number.isFinite(terrain) && Math.abs(y - terrain) > 2.5) return 'not ground level';
    for (const [dx, dz] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) {
      const f = ground(x + dx, z + dz);
      if (!Number.isFinite(f) || Math.abs(f - y) > 0.45) return 'not level';
    }
    focusAt(x, z);
    if (isFallenSkyPlayFootprintBlocked({ x, y, z }, radius, blockers)) return 'blocked';
    const surface = water.surfaceAt(x, z, y + 1);
    if (Number.isFinite(surface) && surface > y - 0.05) return 'water';
    if (covered(x, y, z)) return 'covered';
    return null;
  };
  return { runtime, world, ground, refuse, start: ownerAtlasStart(world), dispose: () => runtime.dispose() };
}

const spiral = function* (cx, cz, maxR, step = 2.5) {
  yield [cx, cz, 0];
  for (let r = step; r <= maxR; r += step) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / step));
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; yield [cx + Math.cos(a) * r, cz + Math.sin(a) * r, r]; }
  }
};

const SHRINE_OFFSETS = [[1.7, 0], [1.2, 1.2], [0, 1.7], [-1.2, 1.2], [-1.7, 0], [-1.2, -1.2], [0, -1.7], [1.2, -1.2],
  [2.3, 0], [1.7, 1.7], [0, 2.3], [-1.7, 1.7], [-2.3, 0], [-1.7, -1.7], [0, -2.3], [1.7, -1.7]];

async function main() {
  const probe = await buildAtlasProbe();
  const { FALLEN_SKY_MAP_PICTURES } = await import(G3 + 'hud/fallenSkyMapManifest.mjs');
  const { atlasMonsterPlan, fallenSkyZoneAt } = await import(G3 + 'hud/fallenSkyMapLayouts.mjs');
  const map = FALLEN_SKY_MAP_PICTURES.atlas;
  const danger = [
    ...atlasMonsterPlan().map((g) => ({ x: g.x, z: g.z, r: g.radius + 25 })),
    ...(map.sites || []).filter((s) => s.kind !== 'start').map((s) => ({ x: s.x, z: s.z, r: 35 })),
  ];
  const dangerous = (x, z) => danger.some((d) => Math.hypot(x - d.x, z - d.z) < d.r);
  const land = (cx, cz, maxR) => {
    for (const [x, z] of spiral(cx, cz, maxR)) {
      if (dangerous(x, z) || probe.refuse(x, z)) continue;
      const y = probe.ground(x, z);
      let marker = null;
      for (const [ox, oz] of SHRINE_OFFSETS) {
        const mx = x + ox, mz = z + oz, my = probe.ground(mx, mz);
        if (!Number.isFinite(my) || Math.abs(my - y) > 0.6 || probe.refuse(mx, mz, { radius: 0.6 })) continue;
        marker = { x: mx, y: my, z: mz };
        break;
      }
      if (marker) return { x, y, z, marker };
    }
    return null;
  };
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
  const points = [];
  const add = (p) => {
    if (points.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 60)) return false;
    points.push(p);
    return true;
  };
  const skipped = [];
  // The start first: the default, always the place a lost player can return to.
  const startSpot = land(probe.start.x, probe.start.z, 20);
  if (!startSpot) throw new Error('No landing at the Wolfveil Town gate');
  add({ id: 'atlas-start', label: 'Wolfveil Town Gate', kind: 'start', default: true, ...startSpot });
  const places = (map.labels || []).filter((l) => l.kind !== 'aerial').sort((a, b) => a.code.localeCompare(b.code));
  for (const l of places) {
    const spot = land(l.x, l.z, Math.max(30, Math.min(70, Math.max(l.w, l.d) / 2 + 25)));
    if (!spot) { skipped.push(l.code + ' ' + l.name); continue; }
    if (!add({ id: 'atlas-' + l.code.toLowerCase(), label: l.name, kind: 'place', code: l.code, ...spot })) skipped.push(l.code + ' (within 60 m of another point)');
  }
  // Wayshrines where open land is still far from every point.
  const grid = [];
  for (let x = -950; x <= 950; x += 40) for (let z = -950; z <= 950; z += 40) {
    const y = probe.ground(x, z);
    if (!Number.isFinite(y)) continue;
    const s = probe.refuse(x, z);
    if (s === 'water' || s === 'bounds' || s === 'no floor') continue;
    grid.push({ x, z });
  }
  const nearest = (p) => Math.min(...points.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
  const tried = new Set();
  for (;;) {
    const far = grid.filter((g) => !tried.has(g.x + ',' + g.z)).map((g) => ({ g, d: nearest(g) })).sort((a, b) => b.d - a.d)[0];
    if (!far || far.d <= MAX_GAP) break;
    tried.add(far.g.x + ',' + far.g.z);
    const spot = land(far.g.x, far.g.z, 45);
    if (!spot) continue;
    const zone = fallenSkyZoneAt(map, spot);
    const place = places.map((l) => ({ l, d: Math.hypot(l.x - spot.x, l.z - spot.z) })).sort((a, b) => a.d - b.d)[0];
    const biome = /open water/i.test(zone) ? 'Coast' : /forest|meadow|desert|snow/i.test(zone) ? zone : 'Wild';
    add({ id: `atlas-wayshrine-${points.filter((p) => p.kind === 'wayshrine').length + 1}`, label: `${biome} Wayshrine`, kind: 'wayshrine',
      near: place ? place.l.name : null, ...spot });
  }
  const worst = grid.map((g) => ({ g, d: nearest(g) })).sort((a, b) => b.d - a.d).slice(0, 5);
  const out = points.map((p) => ({ id: p.id, label: p.label, kind: p.kind, ...(p.default ? { default: true } : {}), ...(p.code ? { code: p.code } : {}),
    ...(p.near ? { near: p.near } : {}), x: r1(p.x), y: r2(p.y), z: r1(p.z), marker: { x: r1(p.marker.x), y: r2(p.marker.y), z: r1(p.marker.z) } }));
  const file = path.join(root, 'src/components/game3d/death/atlasRespawnPoints.mjs');
  fs.writeFileSync(file, `// GENERATED by scripts/plan-atlas-respawn-points.mjs: do not edit by hand, run the script again.
// The atlas's respawn points (owner, 2026-12-06: "respawn points throughout the actual map ... if you're close to one,
// you should be [respawning at] it"): one at the Wolfveil Town gate (the start), one at each named place of the map,
// and wayshrines wherever open land was more than ${MAX_GAP} m from every point. x/y/z: the landing (open, level ground
// the game accepts); marker: where the shrine stands beside it. Land checked: ${grid.length} samples 40 m apart; the
// farthest from a point: ${Math.round(worst[0]?.d ?? 0)} m.
export const ATLAS_RESPAWN_MAX_GAP = ${MAX_GAP};
export const ATLAS_RESPAWN_POINTS = Object.freeze([
${out.map((p) => '  Object.freeze(' + JSON.stringify(p).replace(/"(\w+)":/g, '$1: ').replace(/,(?=\S)/g, ', ') + '),').join('\n')}
]);
`);
  console.log(`${out.length} points (${out.filter((p) => p.kind === 'place').length} places, ${out.filter((p) => p.kind === 'wayshrine').length} wayshrines); skipped: ${skipped.join('; ') || 'none'}`);
  console.log('farthest land from a point:', worst.map((w) => `${Math.round(w.d)} m at ${w.g.x},${w.g.z}`).join('; '));
  console.log('wrote', path.relative(root, file));
  probe.dispose();
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
