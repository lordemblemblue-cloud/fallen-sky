// Walk probe for the owner's atlas as the Fallen Sky play world: walks routes the way GameWorld3D
// moves the player (0.25 m steps, ground raycast with the 1.1 m step, shape-true blockers, the
// 0.62 m body) and reports the first stop on each. Run (not part of the suites, ~1 min):
//   node tests/game3d/worlds/fallenSkyAtlas/atlasWalkProbe.mjs "$PWD"
import * as THREE from 'three';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.argv[2];
const mod = (p) => import(pathToFileURL(path.join(root, p)).href);
const { createOwnerAtlasRuntime, ownerAtlasStart } = await mod('src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs');
const shapes = await mod('src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs');

const { atlasCanvasDocument: document } = await mod('tests/game3d/worlds/fallenSkyAtlas/canvasStub.mjs');

const scene = new THREE.Scene();
const runtime = createOwnerAtlasRuntime(THREE, scene, { document });
const world = runtime.world;
scene.updateMatrixWorld(true);
console.log('solid pieces', runtime.solidCount);
const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
let walkables = [], index = null;
function sync(x, z, force = false) {
  if (!runtime.updateFocus({ x, z }) && !force && index) return;
  walkables = runtime.getWalkableSurfaces();
  index = shapes.createFallenSkyBlockerIndex(shapes.collectFallenSkyBlockerShapes(runtime.getBlockingColliders()));
}
export function ground(x, z, refY = null) {
  ray.set(new THREE.Vector3(x, 1500, z), down);
  const hits = ray.intersectObjects(walkables, true);
  if (!hits.length) return null;
  if (Number.isFinite(refY)) return (hits.find((h) => h.point.y <= refY + 1.1) ?? hits[hits.length - 1]).point.y;
  return hits[0].point.y;
}
const blockedBy = (p) => shapes.fallenSkyCapsuleContacts(p, 0.62, index, { height: 1.7 });
const results = [];
function walkPath(label, pts) {
  sync(pts[0][0], pts[0][1], true);
  let y = ground(pts[0][0], pts[0][1], world.getTerrainHeight(pts[0][0], pts[0][1])), walked = 0;
  for (let j = 1; j < pts.length; j++) {
    const [ax, az] = pts[j - 1], [bx, bz] = pts[j];
    const len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(len / 0.25));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      sync(x, z);
      const g = ground(x, z, y);
      if (g === null) { results.push([label, `STOP no ground at (${x.toFixed(1)},${z.toFixed(1)})`]); return; }
      const by = blockedBy({ x, y: g, z });
      if (by.length) { results.push([label, `STOP at (${x.toFixed(1)},${z.toFixed(1)}) after ${(walked + t * len).toFixed(1)} m by ${by.slice(0, 3).map((b) => b.label + ' y' + b.minY.toFixed(1) + '..' + b.maxY.toFixed(1)).join(', ')} (feet ${g.toFixed(2)})`]); return; }
      if (g - y > 1.1) { results.push([label, `STOP step ${(g - y).toFixed(2)} m at (${x.toFixed(1)},${z.toFixed(1)})`]); return; }
      y = g;
    }
    walked += len;
  }
  results.push([label, `clear ${walked.toFixed(1)} m`]);
}
const S = ownerAtlasStart(world);
sync(S.x, S.z, true);
console.log('spawn', S.x, S.y.toFixed(2), S.z, 'blocked by', JSON.stringify(blockedBy({ x: S.x, y: ground(S.x, S.z), z: S.z }).map((b) => b.label)));
// The owner's road routes (the page's roadRoutes, its dirt road network).
const routes = [
  [[-75, -330], [15, -210], [0, -75], [0, 75], [0, 275], [185, 295], [265, 385], [355, 455]],
  [[75, 0], [235, 55], [380, -70], [560, -35], [660, -280]],
  [[-75, 0], [-290, -35], [-210, 95], [-355, 175], [-450, 85]],
  [[-290, -35], [-480, -160], [-540, -340]],
];
routes.forEach((r, i) => { walkPath(`road ${i + 1}`, r); walkPath(`road ${i + 1} back`, r.slice().reverse()); });
// From the spawn out towards each map in a straight line (what a player tries first), ending
// 30 m short of its centre, where most maps stand their centrepiece.
for (const m of world.MAPS_DATA) {
  if (m.code === 'MAP01' || m.code === 'MAP45') continue;
  const d = Math.hypot(m.x - S.x, m.z - S.z), k = Math.max(0, d - 30) / d;
  walkPath(`spawn -> ${m.code} ${m.type}`, [[S.x, S.z], [S.x + (m.x - S.x) * k, S.z + (m.z - S.z) * k]]);
}
for (const [label, r] of results) console.log(label.padEnd(36), r);
const stops = results.filter(([, r]) => r.startsWith('STOP')).length;
console.log(`\n${results.length - stops}/${results.length} clear`);
runtime.dispose();
