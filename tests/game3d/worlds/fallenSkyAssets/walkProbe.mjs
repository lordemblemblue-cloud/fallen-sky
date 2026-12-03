// Walk probe for the streamed Fallen Sky Play world: walks straight lines the way
// GameWorld3D moves the player (0.25 m steps, ground raycast, 1.1 m step-up,
// shape-true blockers) and reports the first stop on each route.
// Run: node tests/game3d/worlds/fallenSkyAssets/walkProbe.mjs "$PWD"   (not part of the suites; ~1 min)
import * as THREE from 'three';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.argv[2];
const mod = (p) => import(pathToFileURL(path.join(root, p)).href);
const { createFallenSkySceneRuntime } = await mod('src/components/game3d/worlds/fallenSkyAssets/sceneRuntime.mjs');
const play = await mod('src/components/game3d/worlds/fallenSkyAssets/playWorld.mjs');
const shapes = await mod('src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs');

const scene = new THREE.Scene();
const manifest = play.createFallenSkyPlayableWorldManifest();
console.log('manifest entries', manifest.entries.length);
const runtime = createFallenSkySceneRuntime(THREE, scene, manifest, { chunkSize: 64, chunkRadius: 4, initialFocus: play.FALLEN_SKY_PLAY_START });

const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);
let walkables = [], blockers = [], index = null, syncedKey = null;
function sync(x, z) {
  const key = Math.floor(x / 64) + ',' + Math.floor(z / 64);
  if (key === syncedKey) return;
  syncedKey = key;
  runtime.updateFocus({ x, z });
  scene.updateMatrixWorld(true);
  walkables = runtime.getWalkableSurfaces();
  index = play.collectFallenSkyPlayBlockers(runtime);
  blockers = index.shapes.map((b) => ({ ...b, name: b.label.split('/').slice(1).join('/'), inst: b.label.split('/')[0] }));
}
function ground(x, z, refY = null) {
  ray.set(new THREE.Vector3(x, 1500, z), down);
  const hits = ray.intersectObjects(walkables, true);
  if (!hits.length) return null;
  if (Number.isFinite(refY)) return (hits.find((h) => h.point.y <= refY + 1.1) ?? hits[hits.length - 1]).point.y;
  return hits[0].point.y;
}
function blockedBy(p, r = 0.62, h = 1.7) {
  return shapes.fallenSkyCapsuleContacts(p, r, index, { height: h }).map((b) => ({ ...b, name: b.label.split('/').slice(1).join('/'), inst: b.label.split('/')[0] }));
}
// Walk a straight line like the game does (step 0.25 m), reporting the first stop.
function walk(label, ax, az, bx, bz) {
  syncedKey = null; sync(ax, az);
  let y = ground(ax, az);
  const len = Math.hypot(bx - ax, bz - az), steps = Math.ceil(len / 0.25);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    sync(x, z);
    const g = ground(x, z, y);
    if (g === null) { console.log(`${label}: STOP no ground at (${x.toFixed(1)},${z.toFixed(1)}) after ${(t * len).toFixed(1)} m`); return; }
    const by = blockedBy({ x, y: g, z });
    if (by.length) { console.log(`${label}: STOP at (${x.toFixed(1)},${z.toFixed(1)}) after ${(t * len).toFixed(1)} m by ${by.slice(0, 3).map((b) => b.inst + '/' + b.name + ' y' + b.minY.toFixed(2) + '..' + b.maxY.toFixed(2)).join(', ')} (feet ${g.toFixed(2)})`); return; }
    if (g - y > 1.1) { console.log(`${label}: STOP step ${(g - y).toFixed(2)} m at (${x.toFixed(1)},${z.toFixed(1)})`); return; }
    y = g;
  }
  console.log(`${label}: clear ${len.toFixed(1)} m`);
}
const S = play.FALLEN_SKY_PLAY_START;
sync(S.x, S.z);
console.log('spawn', S, 'ground', ground(S.x, S.z)?.toFixed(2), 'blocked by', blockedBy({ x: S.x, y: ground(S.x, S.z), z: S.z }).map((b) => b.inst + '/' + b.name));
walk('spawn -> lunar clearing centre', 0, 13, 0, -26);
walk('spawn -> clearing west edge', 0, 13, -12, -26);
walk('clearing east -> ritual clue', 20, -26, 13, -26);
walk('spawn -> merchant staging', 0, 13, -18, 0);
walk('spawn east 40 m', 0, 13, 40, 13);
walk('spawn west 40 m', 0, 13, -40, 13);
walk('trade road 0,-42 -> 100,-60', 0, -42, 100, -60);
walk('trade road 100,-60 -> 260,15', 100, -60, 260, 15);
walk('trade road 260,15 -> 420,175', 260, 15, 420, 175);
walk('town gateway (south -> north through arch)', 560, 260 - 8, 560, 260 + 8);
walk('town square A55: up to the fountain inscription', 560, 344 + 12, 560, 344 + 3.6);
walk('town square A55: across the front of the fountain', 560 - 6.5, 344 + 3.7, 560 + 6.5, 344 + 3.7);
walk('town square A55: between the fountain and the well', 560 - 5.25, 344 + 1.2, 560 - 0.64, 344 - 5.35);
walk('city stone gateway A10 (through)', 1320 - 72, 1080 - 104 - 8, 1320 - 72, 1080 - 104 + 8);
walk('crypt entrance (east->west through A56)', -690, 260, -712, 260);
walk('crypt entrance (north->south down the crypt)', -700, 262, -700, 220);
walk('trade bridge A46 (along deck)', 1940 - 8 * Math.sin(22 * Math.PI / 180), -860 - 8 * Math.cos(22 * Math.PI / 180), 1940 + 8 * Math.sin(22 * Math.PI / 180), -860 + 8 * Math.cos(22 * Math.PI / 180));
walk('stone culvert A47 (through opening)', 2920 - 8, -1320, 2920 + 8, -1320);
walk('river crossing at 0,0 (north->south)', 0, 6, 0, -6);
walk('desert approach 1640,560 -> 1900,-120', 1640, 560, 1900, -120);

// Walk a polyline (world [x, z] points) the same way, step by step along it.
function walkPath(label, pts) {
  syncedKey = null; sync(pts[0][0], pts[0][1]);
  let y = ground(pts[0][0], pts[0][1]), walked = 0;
  for (let j = 1; j < pts.length; j++) {
    const [ax, az] = pts[j - 1], [bx, bz] = pts[j];
    const len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(len / 0.25));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      sync(x, z);
      const g = ground(x, z, y);
      if (g === null) { console.log(`${label}: STOP no ground at (${x.toFixed(1)},${z.toFixed(1)}) after ${(walked + t * len).toFixed(1)} m`); return; }
      const by = blockedBy({ x, y: g, z });
      if (by.length) { console.log(`${label}: STOP at (${x.toFixed(1)},${z.toFixed(1)}) after ${(walked + t * len).toFixed(1)} m by ${by.slice(0, 3).map((b) => b.inst + '/' + b.name).join(', ')} (feet ${g.toFixed(2)})`); return; }
      if (g - y > 1.1) { console.log(`${label}: STOP step ${(g - y).toFixed(2)} m at (${x.toFixed(1)},${z.toFixed(1)})`); return; }
      y = g;
    }
    walked += len;
  }
  console.log(`${label}: clear ${walked.toFixed(1)} m, climbed to ${y.toFixed(2)}`);
}
{
  // The owner's A38 switchback trail, trailhead (south apron) to summit pass (north apron).
  const entry = manifest.entries.find((e) => e.instanceId === 'map38:snow-switchback');
  const { buildA38RidgeSwitchback } = await mod('src/components/game3d/worlds/fallenSkyAssets/owner/a38RidgeSwitchback.mjs');
  syncedKey = null; sync(entry.position.x, entry.position.z); scene.updateMatrixWorld(true);
  const placed = scene.getObjectByName('A38_RIDGE_SWITCHBACK_01');
  const local = buildA38RidgeSwitchback(THREE, { seed: entry.state.seed }, { render: new THREE.Group(), collision: null, sockets: null }, {}).trailSamples;
  const world = local.map((p) => new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(placed.matrixWorld));
  walkPath('A38 switchback trail (trailhead -> summit pass)', world.map((p) => [p.x, p.z]));
  walkPath('A38 switchback trail (summit pass -> trailhead)', world.slice().reverse().map((p) => [p.x, p.z]));
}
{
  // The owner's A39 landing shelf: from the south lip up the approach, across the pad, to the north rim.
  const entry = manifest.entries.find((e) => e.instanceId === 'map38:plateau-shelf');
  syncedKey = null; sync(entry.position.x, entry.position.z); scene.updateMatrixWorld(true);
  const placed = scene.getObjectByName('A39_HIGH_PLATEAU_01');
  const at = (x, z) => { const p = new THREE.Vector3(x, 16, z).applyMatrix4(placed.matrixWorld); return [p.x, p.z]; };
  walkPath('A39 deck: south lip -> pad -> north rim', [at(0, -8.4), at(0, 0), at(0, 8.4)]);
  walkPath('A39 deck: across the landing pad, west -> east', [at(-4.4, 0), at(0, 0), at(4.4, 0)]);
}
// Count blockers whose top is within a step of the ground under them (low invisible ledges).
const lowLedges = new Map();
for (const [x, z] of [[0, 0], [0, -26], [560, 360], [1320, 1080], [-700, 240], [1940, -860]]) {
  syncedKey = null; sync(x, z);
  for (const b of blockers) {
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const g = ground(cx, cz);
    if (g === null) continue;
    if (b.maxY - g < 0.5 && b.maxY > g + 0.02) {
      const k = (b.inst || '?').split(':').slice(0, 2).join(':') + ' / ' + b.name;
      lowLedges.set(k, (lowLedges.get(k) || 0) + 1);
    }
  }
}
console.log('\nLow blockers (top < 0.5 m above the ground; with the new rule anything under 0.4 m is ignored):');
for (const [k, n] of [...lowLedges.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log('  ', n, k);
runtime.dispose();
