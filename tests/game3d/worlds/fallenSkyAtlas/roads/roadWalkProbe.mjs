// Walk probe for the RoadForge roads on the owner's atlas: walks every road along its own spline
// (centre line and 1.6 m either side), both ways, the way GameWorld3D moves the player (0.25 m
// steps, ground raycast with the 1.1 m step, shape-true blockers, the 0.62 m body). A stop is a
// step over 1.1 m or no ground; visible pieces standing on the road (the owner's map pieces,
// scatter) are listed and walked past, since they are the atlas's, not the road's. Reports the
// biggest rise between two steps and the lowest bridge floor above the water. Run (not part of the suites, ~1.5 min):
//   node tests/game3d/worlds/fallenSkyAtlas/roads/roadWalkProbe.mjs "$PWD"
import * as THREE from 'three';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.argv[2];
const mod = (p) => import(pathToFileURL(path.join(root, p)).href);
const { createOwnerAtlasRuntime } = await mod('src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs');
const { withAtlasRoads } = await mod('src/components/game3d/worlds/fallenSkyAtlas/roads/atlasRoadsRuntime.mjs');
const { ATLAS_WATER_Y } = await mod('src/components/game3d/worlds/fallenSkyAtlas/roads/atlasRoadLayout.mjs');
const shapes = await mod('src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs');
const { atlasCanvasDocument: document } = await mod('tests/game3d/worlds/fallenSkyAtlas/canvasStub.mjs');

const scene = new THREE.Scene();
const runtime = withAtlasRoads(THREE, createOwnerAtlasRuntime(THREE, scene, { document }), { document, search: process.argv[3] || '' });
scene.updateMatrixWorld(true);
console.log('A47 replaced on road crossings:', JSON.stringify(runtime.roads.a47Replaced));
const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
let walkables = [], index = null;
function sync(x, z, force = false) {
  if (!runtime.updateFocus({ x, z }) && !force && index) return;
  walkables = runtime.getWalkableSurfaces();
  index = shapes.createFallenSkyBlockerIndex(shapes.collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
}
function ground(x, z, refY = null) {
  ray.set(new THREE.Vector3(x, 1500, z), down);
  const hits = ray.intersectObjects(walkables, true);
  if (!hits.length) return null;
  if (Number.isFinite(refY)) return (hits.find((h) => h.point.y <= refY + 1.1) ?? hits[hits.length - 1]);
  return hits[0];
}
const blockedBy = (p) => shapes.fallenSkyCapsuleContacts(p, 0.62, index, { height: 1.7 });
const results = [];
const blockers = new Map();
for (const route of runtime.roads.plan.routes) {
  for (const offset of [0, -1.6, 1.6]) for (const back of [false, true]) {
    const label = `${route.id}${offset ? (offset > 0 ? ' +1.6 m' : ' -1.6 m') : ' centre'}${back ? ' back' : ''}`;
    const s0 = route.tiles[0].s0, s1 = route.tiles.at(-1).s1;
    const at = (s) => route.localToWorld(s, offset / 1.6);
    let p = at(back ? s1 : s0);
    sync(p.x, p.z, true);
    let y = ground(p.x, p.z, route.deckY(route.tiles[back ? route.tiles.length - 1 : 0], back ? s1 : s0, 0))?.point.y;
    let maxRise = 0, lowBridge = Infinity, offRoad = 0, stop = null;
    const steps = Math.ceil((s1 - s0) / 0.25);
    for (let i = 1; i <= steps && !stop; i++) {
      const s = back ? s1 - (i / steps) * (s1 - s0) : s0 + (i / steps) * (s1 - s0);
      p = at(s);
      sync(p.x, p.z);
      const hit = ground(p.x, p.z, y);
      if (!hit) { stop = `no ground at (${p.x.toFixed(1)},${p.z.toFixed(1)})`; break; }
      const g = hit.point.y;
      if (!hit.object.name.startsWith('roadforge')) offRoad++;
      const tile = route.tiles.find((t) => s >= t.s0 && s <= t.s1);
      if (tile?.bridge) lowBridge = Math.min(lowBridge, g - ATLAS_WATER_Y);
      const by = blockedBy({ x: p.x, y: g, z: p.z });
      for (const b of by) if (!blockers.has(b.label)) blockers.set(b.label, `${route.id} (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`);
      if (by.some((b) => b.label.startsWith('roadforge'))) { stop = `a road piece is solid at (${p.x.toFixed(1)},${p.z.toFixed(1)})`; break; }
      if (g - y > 1.1) { stop = `step ${(g - y).toFixed(2)} m at (${p.x.toFixed(1)},${p.z.toFixed(1)})`; break; }
      maxRise = Math.max(maxRise, g - y);
      y = g;
    }
    results.push([label, stop ? 'STOP ' + stop : `clear ${(s1 - s0).toFixed(1)} m, biggest rise ${maxRise.toFixed(3)} m, off the deck ${offRoad} steps${Number.isFinite(lowBridge) ? `, bridge feet >= ${lowBridge.toFixed(2)} m above water` : ''}`]);
  }
}
for (const [label, r] of results) console.log(label.padEnd(22), r);
console.log('\nVisible pieces standing on the roads (walked past):');
for (const [label, where] of blockers) console.log('  ' + label.padEnd(44), where);
const stops = results.filter(([, r]) => r.startsWith('STOP')).length;
console.log(`\n${results.length - stops}/${results.length} clear`);
runtime.dispose();
