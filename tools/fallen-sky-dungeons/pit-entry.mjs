/* global window, document, performance */
// The atlas side of the vortex dungeons: the desert sand pit (render, capture, the cave opening and its landing) and
// the sea return point by the lagoon whirlpool (depth, distance from the eye), with the game's own modules.
import * as THREE from 'three';
import { createOwnerAtlasRuntime } from '../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs';
import { createOwnerSandPit } from '../../src/components/game3d/worlds/fallenSkyAtlas/vortex/ownerSandPit.mjs';
import { createOwnerLagoonVortex } from '../../src/components/game3d/worlds/fallenSkyAtlas/vortex/ownerLagoonVortex.mjs';
import { ATLAS_SEA_RETURN } from '../../src/components/game3d/worlds/fallenSkyAtlas/vortex/atlasDungeonExits.mjs';
import { fs2ReturnLanding, FS2_SAND, FS2_WATER } from '../../src/components/game3d/worlds/fallenSky2/vortexTravel.mjs';
import { collectFallenSkyBlockerShapes, createFallenSkyBlockerIndex } from '../../src/components/game3d/worlds/fallenSkyAssets/collisionShapes.mjs';
import { isFallenSkyPlayFootprintBlocked } from '../../src/components/game3d/worlds/fallenSkyAssets/playWorld.mjs';

const W = 1280, H = 720;
const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const camera = new THREE.PerspectiveCamera(55, W / H, 0.1, 3000);
let scene, rt, pit, lagoon;
const ray = new THREE.Raycaster();
const groundY = (x, z) => {
  ray.set(new THREE.Vector3(x, 1500, z), new THREE.Vector3(0, -1, 0)); ray.far = 3000;
  const hit = ray.intersectObject(rt.world.terrainMesh, true)[0];
  return hit ? hit.point.y : null;
};
window.__build = () => {
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fc4e6);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a5a, 1.6));
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.4); sun.position.set(200, 400, 120); scene.add(sun);
  const t0 = performance.now();
  rt = createOwnerAtlasRuntime(THREE, scene, { document });
  pit = createOwnerSandPit({ THREE, world: rt.world });
  lagoon = createOwnerLagoonVortex({ THREE, world: rt.world, createCanvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }) });
  for (let i = 0; i < 6; i++) { pit.update(1 / 20, i / 20, { x: pit.pit.x, y: 0, z: pit.pit.z }); lagoon?.update?.(1 / 20, i / 20, null); }
  scene.updateMatrixWorld(true);
  return { ms: Math.round(performance.now() - t0), removedTriangles: pit.removedTriangles, solids: pit.solids.length, pit: pit.pit, exit: pit.exit };
};
window.__shot = (eye, target) => {
  camera.position.set(...eye); camera.lookAt(...target);
  renderer.render(scene, camera);
  return canvas.toDataURL('image/jpeg', 0.85);
};
window.__checks = () => {
  const p = pit.pit;
  // ground across the pit: rim, mid-funnel, near the eye, and the terrain just outside the patch (seam)
  const profile = [0, 2, 5, 9, 13, 16, 18, 22, 30].map((r) => ({ r, y: groundY(p.x + r, p.z), y2: groundY(p.x, p.z - r) }));
  // the capture: an actor walking in from the rim, carried by the pit's own step
  const actor = { x: p.x + 14, y: 0, z: p.z };
  actor.y = pit.surfaceAt(actor.x, actor.z) ?? groundY(actor.x, actor.z);
  let captured = null, steps = 0;
  for (; steps < 900 && !captured; steps++) {
    const s = pit.step(actor, 1 / 30, { blocked: false });
    if (!s) break;
    if (s.captured) { captured = s.target; break; }
    actor.x += s.dx; actor.z += s.dz; actor.y = pit.surfaceAt(actor.x, actor.z) ?? actor.y;
  }
  const blockedNoPull = pit.step({ x: p.x + 10, y: 0, z: p.z }, 1 / 30, { blocked: true });
  const outside = pit.step({ x: p.x + 40, y: groundY(p.x + 40, p.z), z: p.z }, 1 / 30, { blocked: false });
  // the way out: the landing in front of the opening, its ground, and the opening's rocks around it
  const landing = fs2ReturnLanding(FS2_SAND, { atlas: true });
  const landY = groundY(landing.x, landing.z);
  // the game's own blocker shapes (oriented boxes and upright cylinders) and footprint test
  scene.updateMatrixWorld(true);
  const index = createFallenSkyBlockerIndex(collectFallenSkyBlockerShapes(pit.solids));
  const footprint = (x, z, y, r = 0.62) => isFallenSkyPlayFootprintBlocked({ x, y, z }, r, index);
  const landingBlocked = footprint(landing.x, landing.z, landY);
  const pitDist = Math.hypot(landing.x - p.x, landing.z - p.z);
  // a short walk away from the opening along the landing's facing: is the desert open?
  const fwd = { x: Math.sin(landing.yaw + Math.PI), z: Math.cos(landing.yaw + Math.PI) };
  const walk = [];
  for (let d = 1; d <= 12; d += 1) { const x = landing.x + fwd.x * d, z = landing.z + fwd.z * d, y = groundY(x, z); walk.push({ d, y: y === null ? null : +y.toFixed(2), blocked: y !== null && footprint(x, z, y) }); }
  // the sea return
  const sea = fs2ReturnLanding(FS2_WATER, { atlas: true });
  const bed = groundY(sea.x, sea.z);
  const shore = [];
  for (let s = 0; s <= 40; s += 2) { const y = groundY(sea.x - s, sea.z); shore.push({ s, y: y === null ? null : +y.toFixed(2) }); }
  const eye = lagoon?.w || lagoon?.whirlpool || null;
  return {
    profile, captured, steps, endR: +Math.hypot(actor.x - p.x, actor.z - p.z).toFixed(2), blockedNoPull, outside,
    landing: { ...landing, y: landY, blocked: landingBlocked, fromPit: +pitDist.toFixed(1) }, walk,
    sea: { ...sea, bed: bed === null ? null : +bed.toFixed(2), depth: bed === null ? null : +(-0.35 - bed).toFixed(2), eyeDist: +Math.hypot(sea.x - 935, sea.z - 165).toFixed(1), ret: ATLAS_SEA_RETURN, lagoonKeys: lagoon ? Object.keys(lagoon) : null, eye },
    shore,
  };
};
window.__ready = true;
