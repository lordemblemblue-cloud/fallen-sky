// The development map lab (route /fallen-sky-map-lab, development builds only): load any registered map package by
// itself or walk the atlas, switch realities through the real streamer's transfer, teleport to anchors, and read what
// is drawn. It renders with the game's own renderer choice (src/lib/webgpuSceneRenderer.js createSceneRenderer:
// native WebGPU where the browser offers it, its WebGL2 backend or classic WebGL otherwise) and walks with the live
// controller's numbers (playerScale.mjs). It is a test bench, not the game: no saves, quests, rewards or network.
import * as THREE from 'three';
import { createSceneRenderer, drawCallsOf } from '@/lib/webgpuSceneRenderer.js';
import { createBrowserMapRegistry } from '../mapPackages.glob.js';
import { createMaterialLibrary } from '../materialLibrary.mjs';
import { createWorldAtlas } from '../worldAtlas.mjs';
import { createWorldStreamer } from '../worldStreaming.mjs';
import { measureObject } from '../mapPackageContract.mjs';
import { anchorsForReality, anchorWorldPosition } from '../anchorManifest.mjs';
import { WORLD_ATLAS_DATA } from '../data/worldAtlasData.mjs';
import { PLAYER_SCALE } from '../playerScale.mjs';
import { ATLAS_FRAME, allCellIds, cellBounds, cellIdAt, yawToRotationY } from '../atlasFrame.mjs';
import { createFallenSkySceneRuntime } from '@/components/game3d/worlds/fallenSkyAssets/sceneRuntime.mjs';
import { createFallenSkyWorldFoundation } from '@/components/game3d/worlds/fallenSkyAssets/worldFoundation.mjs';
import { createFallenSkyPlayableWorldManifest, FALLEN_SKY_PLAY_START } from '@/components/game3d/worlds/fallenSkyAssets/playWorld.mjs';

const SKY = { preserved: 0xa9c3d6, original: 0x8a6f68, restored: 0xc4d6e0, fused: 0xa7a8b8, unplaced: 0x9a9a9a };
const GRAVITY = 18;

function makeLines(points, color) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const line = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color }));
  line.renderOrder = 10;
  return line;
}

export function createMapLab({ canvas, onState = () => {} }) {
  const registry = createBrowserMapRegistry();
  const worldAtlas = createWorldAtlas({ packages: WORLD_ATLAS_DATA.packages });
  const choice = createSceneRenderer('fallen-sky', { canvas, antialias: true, powerPreference: 'high-performance' });
  const { renderer } = choice;
  let backend = choice.kind === 'webgl' ? 'WebGL (classic)' : 'starting';
  choice.ready.then((r) => { backend = r?.api || backend; }, (e) => { backend = `failed: ${e?.message || e}`; });
  renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY.preserved);
  scene.fog = new THREE.Fog(SKY.preserved, 400, 1800);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4000);
  const hemi = new THREE.HemisphereLight(0xdfe9f2, 0x5b5145, 1.25);
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.1);
  sun.position.set(-300, 500, 200); // high, from the north-west of the +X-east frame
  scene.add(hemi, sun, sun.target);

  const materials = createMaterialLibrary(THREE, {
    loadTexture: (url) => new THREE.TextureLoader().loadAsync(url),
    atlasSize: (globalThis.innerWidth || 1280) < 900 ? 512 : 1024,
  });

  // what the active packages put in the world
  const placed = new Map(); // entry key -> { group, entry }
  const groundMeshes = [];
  const colliderMeshes = [];
  const anchorCache = new Map(); // package id -> rows

  // the walker: the controller's body height and collision radius, as a capsule and a ground ring
  const walker = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, PLAYER_SCALE.bodyHeight - 0.5, 4, 8), new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.7 }));
  body.position.y = PLAYER_SCALE.bodyHeight / 2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(PLAYER_SCALE.radius - 0.04, PLAYER_SCALE.radius, 32), new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.4), new THREE.MeshBasicMaterial({ color: 0x223344 }));
  nose.position.set(0, 1.5, 0.3);
  walker.add(body, ring, nose);
  scene.add(walker);

  const overlays = { cells: new THREE.Group(), footprints: new THREE.Group(), anchors: new THREE.Group() };
  for (const g of Object.values(overlays)) scene.add(g);
  const overlayOn = { cells: true, footprints: true, anchors: true, colliders: false };

  // ---------------------------------------------------------------------------------------------------------------
  let mode = registry.ids().length ? 'package' : 'play-world'; // preview the streamed world GameView uses when no MAP01 packages are registered
  let packageId = registry.ids()[0] || null;
  let streamer = null;
  let playManifest = null;
  let playEntriesById = null;
  let playRuntime = null;
  let playWorldRoot = null;
  let playFoundation = null;
  let playStreamChunkKey = null;
  let transfer = null;
  let pendingNote = '';
  let lastError = '';
  const state = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, airborne: false, floorId: null, enforceSlope: true };
  const view = { yaw: Math.PI, pitch: 0.35, distance: PLAYER_SCALE.cameraDistance, overhead: false };

  function atlasForMode() {
    if (mode === 'atlas') return worldAtlas;
    if (!packageId) return createWorldAtlas({ packages: {} });
    const meta = registry.meta(packageId);
    const half = Math.max(meta.extentMeters.x, meta.extentMeters.z) * 1.5 + 50;
    const realities = meta.realities.filter((r) => r !== 'unplaced');
    return createWorldAtlas({ packages: realities.length ? { [packageId]: {
      status: 'PROPOSED', realities, space: meta.space, placement: { origin: [0, 0, 0], yawDeg: 0 },
      footprint: { kind: 'rect', minX: -half, maxX: half, minZ: -half, maxZ: half }, overlapAllowed: meta.overlap === true,
    } } : {} });
  }

  function attach(entry) {
    const placement = entry.instance && (mode === 'atlas' ? worldAtlas.placementOf(entry.id) : { origin: [0, 0, 0], yawDeg: 0 });
    const group = new THREE.Group();
    group.name = `map-package-${entry.id}-${entry.reality}`;
    group.position.set(...placement.origin);
    group.rotation.y = yawToRotationY(placement.yawDeg);
    group.add(entry.instance.root, entry.instance.collisionRoot);
    scene.add(group);
    group.updateMatrixWorld(true);
    groundMeshes.push(...entry.instance.ground);
    colliderMeshes.push(...entry.instance.colliders);
    placed.set(entry.key, { group, entry, placement });
    loadAnchors(entry.id);
  }
  function detach(entry) {
    const p = placed.get(entry.key);
    if (!p) return;
    scene.remove(p.group);
    p.group.remove(entry.instance.root, entry.instance.collisionRoot);
    for (const m of entry.instance.ground) { const i = groundMeshes.indexOf(m); if (i >= 0) groundMeshes.splice(i, 1); }
    for (const m of entry.instance.colliders) { const i = colliderMeshes.indexOf(m); if (i >= 0) colliderMeshes.splice(i, 1); }
    placed.delete(entry.key);
  }

  async function loadAnchors(id) {
    if (anchorCache.has(id)) return;
    anchorCache.set(id, []);
    try { anchorCache.set(id, await registry.loadAnchors(id)); } catch (error) { lastError = String(error?.message || error); }
    drawAnchors();
  }

  function disposePlayWorld() {
    playRuntime?.dispose();
    playRuntime = null;
    playFoundation?.dispose?.();
    playFoundation = null;
    if (playWorldRoot?.parent) scene.remove(playWorldRoot);
    playWorldRoot = null;
    playStreamChunkKey = null;
    groundMeshes.length = 0;
    colliderMeshes.length = 0;
  }

  function startPlayWorld() {
    streamer?.dispose();
    streamer = null;
    disposePlayWorld();
    if (!playManifest) {
      playManifest = createFallenSkyPlayableWorldManifest();
      playEntriesById = new Map(playManifest.entries.map((entry) => [entry.instanceId, entry]));
    }
    Object.assign(state, { x: FALLEN_SKY_PLAY_START.x, y: FALLEN_SKY_PLAY_START.y, z: FALLEN_SKY_PLAY_START.z, vy: 0, airborne: false, floorId: null });
    playWorldRoot = new THREE.Group();
    playWorldRoot.name = 'FallenSky_PlayWorldPreviewRoot';
    scene.add(playWorldRoot);
    playFoundation = createFallenSkyWorldFoundation(THREE);
    playWorldRoot.add(playFoundation);
    playRuntime = createFallenSkySceneRuntime(THREE, playWorldRoot, playManifest, {
      initialFocus: { x: state.x, z: state.z }, chunkRadius: 4, historyLimit: 1,
    });
    playRuntime.updateFocus({ x: state.x, z: state.z });
    scene.updateMatrixWorld(true);
    groundMeshes.splice(0, groundMeshes.length, ...playRuntime.getWalkableSurfaces());
    colliderMeshes.splice(0, colliderMeshes.length, ...playRuntime.getBlockingColliders());
    playStreamChunkKey = Math.floor(state.x / 64) + ',' + Math.floor(state.z / 64);
    scene.background.set(SKY.preserved);
    scene.fog.color.set(SKY.preserved);
    view.yaw = Math.PI;
    view.pitch = 0.35;
    view.distance = 340;
    view.overhead = false;
    for (const name of ['cells', 'footprints', 'anchors']) {
      overlayOn[name] = false;
      overlays[name].visible = false;
    }
    pendingNote = 'Preview only · same 8 km streamed Play-world draft. No save data is written.';
    drawFootprints();
  }

  function startStreamer(reality) {
    disposePlayWorld();
    streamer?.dispose();
    transfer = null;
    streamer = createWorldStreamer({
      atlas: atlasForMode(), registry, initialReality: reality,
      makeContext: (id, r) => ({ THREE, materials, quality: 'low', reality: r }),
      attach, detach,
      onError: ({ id, reality: r, error }) => { lastError = `${id} (${r}): ${error?.message || error}`; },
    });
    streamer.update({ x: state.x, z: state.z });
    scene.background.set(SKY[reality] || SKY.preserved);
    scene.fog.color.set(SKY[reality] || SKY.preserved);
    drawFootprints();
  }

  // --- overlays ----------------------------------------------------------------------------------------------------
  function clear(group) { for (const c of [...group.children]) { group.remove(c); c.geometry?.dispose(); c.material?.dispose(); } }
  function drawCells() {
    clear(overlays.cells);
    const pts = [];
    const y = 0.15;
    for (const id of allCellIds()) {
      const b = cellBounds(id);
      pts.push([b.minX, y, b.minZ], [b.maxX, y, b.minZ], [b.minX, y, b.minZ], [b.minX, y, b.maxZ]);
    }
    const p = ATLAS_FRAME.pilot;
    pts.push([p.maxX, y, p.minZ], [p.maxX, y, p.maxZ], [p.minX, y, p.maxZ], [p.maxX, y, p.maxZ]);
    overlays.cells.add(makeLines(pts, 0x335577));
  }
  function rectPts(b, y) {
    return [[b.minX, y, b.minZ], [b.maxX, y, b.minZ], [b.maxX, y, b.minZ], [b.maxX, y, b.maxZ],
      [b.maxX, y, b.maxZ], [b.minX, y, b.maxZ], [b.minX, y, b.maxZ], [b.minX, y, b.minZ]];
  }
  function drawFootprints() {
    clear(overlays.footprints);
    if (mode !== 'atlas') return;
    const pts = [], buffers = [];
    for (const id of worldAtlas.ids()) {
      const f = worldAtlas.footprintOf(id);
      if (!f) continue;
      const poly = f.kind === 'rect' ? [[f.minX, f.minZ], [f.maxX, f.minZ], [f.maxX, f.maxZ], [f.minX, f.maxZ]] : f.points;
      for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        pts.push([a[0], 0.3, a[1]], [b[0], 0.3, b[1]]);
      }
      if (f.kind === 'rect') {
        const buf = ATLAS_FRAME.bufferMeters;
        buffers.push(...rectPts({ minX: f.minX - buf, maxX: f.maxX + buf, minZ: f.minZ - buf, maxZ: f.maxZ + buf }, 0.25));
      }
    }
    if (pts.length) overlays.footprints.add(makeLines(pts, 0xffaa33));
    if (buffers.length) overlays.footprints.add(makeLines(buffers, 0x996633));
  }
  function drawAnchors() {
    clear(overlays.anchors);
    const pts = [];
    for (const { entry, placement } of placed.values()) {
      for (const row of anchorsForReality(anchorCache.get(entry.id) || [], entry.reality)) {
        const w = anchorWorldPosition(row, placement);
        if (w) pts.push([w[0], w[1], w[2]], [w[0], w[1] + 6, w[2]]);
      }
    }
    if (pts.length) overlays.anchors.add(makeLines(pts, 0x66ffcc));
  }

  // --- the walker ----------------------------------------------------------------------------------------------------
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  function groundAt(x, z, feetY) {
    if (!groundMeshes.length) return null;
    ray.set(new THREE.Vector3(x, feetY + 400, z), down);
    ray.far = 2000;
    const hits = ray.intersectObjects(groundMeshes, false);
    // the live rule (GameWorld3D sampleGroundY): the highest floor at most stepUp above the feet, else the lowest hit
    const ok = hits.find((h) => h.point.y <= feetY + PLAYER_SCALE.stepUp);
    const hit = ok || null;
    if (!hit) return null;
    let id = null;
    for (let o = hit.object; o && !id; o = o.parent) if (o.name?.startsWith('map-package-')) id = o.name.split('-')[2];
    return { y: hit.point.y, packageId: id };
  }
  function blockedByCollider(x, z, nx, nz) {
    if (!colliderMeshes.length) return false;
    const dir = new THREE.Vector3(nx - x, 0, nz - z);
    const len = dir.length();
    if (len < 1e-6) return false;
    dir.normalize();
    for (const h of [0.4, 1.2]) {
      ray.set(new THREE.Vector3(x, state.y + h, z), dir);
      ray.far = len + PLAYER_SCALE.radius;
      if (ray.intersectObjects(colliderMeshes, false).length) return true;
    }
    return false;
  }

  const keys = new Set();
  const onKey = (down) => (e) => {
    if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'SELECT') return;
    const k = e.code;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space'].includes(k)) {
      e.preventDefault();
      if (down) keys.add(k); else keys.delete(k);
      if (down && k === 'Space' && !state.airborne) { state.vy = Math.sqrt(2 * GRAVITY * PLAYER_SCALE.jumpApex); state.airborne = true; state.takeoffY = state.y; }
    }
  };
  const keyDown = onKey(true), keyUp = onKey(false);
  globalThis.addEventListener('keydown', keyDown);
  globalThis.addEventListener('keyup', keyUp);
  let drag = null;
  const pointerDown = (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); };
  const pointerMove = (e) => {
    if (!drag) return;
    view.yaw -= (e.clientX - drag.x) * 0.005;
    view.pitch = Math.max(-0.2, Math.min(1.45, view.pitch + (e.clientY - drag.y) * 0.004));
    drag = { x: e.clientX, y: e.clientY };
  };
  const pointerUp = () => { drag = null; };
  const wheel = (e) => { e.preventDefault(); view.distance = Math.max(2, Math.min(1500, view.distance * (e.deltaY > 0 ? 1.15 : 1 / 1.15))); };
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('wheel', wheel, { passive: false });

  function step(dt) {
    const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const side = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? PLAYER_SCALE.runSpeed : PLAYER_SCALE.walkSpeed;
    if (fwd || side) {
      // camera-relative: forward is away from the camera
      const cy = view.yaw + Math.PI;
      const dx = Math.sin(cy) * fwd - Math.cos(cy) * side;
      const dz = Math.cos(cy) * fwd + Math.sin(cy) * side;
      const len = Math.hypot(dx, dz) || 1;
      const nx = state.x + (dx / len) * speed * dt, nz = state.z + (dz / len) * speed * dt;
      state.yaw = Math.atan2(dx, dz);
      const g = groundAt(nx, nz, state.y);
      const rise = g ? g.y - state.y : 0;
      const run = Math.hypot(nx - state.x, nz - state.z);
      const tooSteep = state.enforceSlope && !state.airborne && g && rise > 0 && Math.atan2(rise, run) * 180 / Math.PI > PLAYER_SCALE.declaredMaxWalkableSlopeDeg;
      if (g && !tooSteep && !blockedByCollider(state.x, state.z, nx, nz)) { state.x = nx; state.z = nz; }
    }
    const g = groundAt(state.x, state.z, state.y);
    if (state.airborne || (g && g.y < state.y - 0.05)) {
      state.airborne = true;
      state.vy -= GRAVITY * dt;
      state.y += state.vy * dt;
      if (g && state.y <= g.y) { state.y = g.y; state.vy = 0; state.airborne = false; }
    } else if (g) state.y = g.y;
    state.floorId = g?.packageId || null;
    walker.position.set(state.x, state.y, state.z);
    walker.rotation.y = state.yaw;
  }

  function placeCamera() {
    const target = new THREE.Vector3(state.x, state.y + 1.55, state.z);
    const cp = Math.cos(view.pitch);
    camera.position.set(target.x + Math.sin(view.yaw) * cp * view.distance, target.y + Math.sin(view.pitch) * view.distance, target.z + Math.cos(view.yaw) * cp * view.distance);
    camera.lookAt(target);
  }

  // --- loop -------------------------------------------------------------------------------------------------------
  let last = globalThis.performance.now();
  let frames = 0, frameMsSum = 0, lastReport = last, streamTimer = 0;
  function resize() {
    const w = canvas.clientWidth || 1280, h = canvas.clientHeight || 720;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize();
  const ro = new globalThis.ResizeObserver(resize);
  ro.observe(canvas);

  function report(now) {
    const info = renderer.info?.render || {};
    const drawn = measureObject(scene);
    const snap = mode === 'play-world'
      ? (playRuntime?.loadedInstanceIds || []).map((id) => {
        const entry = playEntriesById?.get(id);
        return entry ? { id, reality: 'preserved', state: entry.uploadId, pinned: false } : null;
      }).filter(Boolean)
      : streamer?.snapshot() || [];
    onState({
      backend, rendererKind: choice.kind, rendererReason: choice.reason,
      fps: frames ? Math.round(1000 / (frameMsSum / frames)) : 0, frameMs: frames ? +(frameMsSum / frames).toFixed(2) : 0,
      triangles: info.triangles ?? drawn.triangles, drawCalls: drawCallsOf(renderer),
      sceneTriangles: drawn.triangles, sceneMaterials: drawn.materials,
      mode, packageId, packages: registry.ids(), problems: registry.problems(),
      reality: mode === 'play-world' ? 'preserved' : streamer?.activeReality, realities: packageId ? registry.meta(packageId)?.realities || [] : [],
      entries: snap.slice(0, mode === 'play-world' ? 32 : snap.length), totalLoadedEntries: snap.length,
      transfer: transfer ? { state: transfer.state, toReality: transfer.toReality, ids: transfer.ids, error: transfer.error ? String(transfer.error.message || transfer.error) : null } : null,
      position: [+state.x.toFixed(2), +state.y.toFixed(2), +state.z.toFixed(2)], cell: cellIdAt(state.x, state.z), floorId: state.floorId,
      anchors: [...placed.values()].flatMap(({ entry, placement }) => anchorsForReality(anchorCache.get(entry.id) || [], entry.reality)
        .map((r) => ({ id: r.anchorId, mapId: entry.id, reality: r.reality, variant: r.variant || 'base', world: anchorWorldPosition(r, placement), proposed: r.existingOrProposed === 'PROPOSED' }))),
      materials: materials.stats(), atlasPackages: worldAtlas.ids().length, error: lastError, note: pendingNote, enforceSlope: state.enforceSlope,
      overlays: { ...overlayOn }, view: { overhead: view.overhead, distance: Math.round(view.distance) },
    });
    frames = 0; frameMsSum = 0; lastReport = now;
  }

  renderer.setAnimationLoop((t) => {
    const now = t || globalThis.performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    step(dt);
    streamTimer += dt;
    if (mode === 'play-world' && playRuntime) {
      const nextChunkKey = Math.floor(state.x / 64) + ',' + Math.floor(state.z / 64);
      if (nextChunkKey !== playStreamChunkKey) {
        playRuntime.updateFocus({ x: state.x, z: state.z });
        playStreamChunkKey = nextChunkKey;
        groundMeshes.splice(0, groundMeshes.length, ...playRuntime.getWalkableSurfaces());
        colliderMeshes.splice(0, colliderMeshes.length, ...playRuntime.getBlockingColliders());
      }
    } else if (streamer && streamTimer > 0.25) {
      streamTimer = 0;
      streamer.update({ x: state.x, z: state.z, floorPackageId: state.floorId });
    }
    for (const { entry } of placed.values()) entry.instance.update?.({ x: state.x, y: state.y, z: state.z });
    placeCamera();
    for (const c of colliderMeshes) c.visible = overlayOn.colliders;
    renderer.render(scene, camera);
    frames += 1; frameMsSum += dt * 1000;
    if (now - lastReport > 500) report(now);
  });

  drawCells();
  if (mode === 'play-world') startPlayWorld();
  else startStreamer(packageId ? registry.meta(packageId).realities.find((r) => r !== 'unplaced') || 'preserved' : 'preserved');

  const api = {
    setMode(next) {
      mode = next === 'atlas' ? 'atlas' : next === 'play-world' ? 'play-world' : 'package';
      if (mode === 'play-world') {
        startPlayWorld();
      } else {
        Object.assign(state, { x: 0, z: 0, y: 0, vy: 0, airborne: false });
        startStreamer(streamer?.activeReality || 'preserved');
      }
      drawCells();
    },
    selectPackage(id) {
      if (!registry.has(id)) return false;
      packageId = id;
      if (mode === 'package') {
        Object.assign(state, { x: 0, z: 0, y: 0, vy: 0, airborne: false });
        startStreamer(registry.meta(id).realities.find((r) => r !== 'unplaced') || 'preserved');
      }
      return true;
    },
    /** A reality transfer through the streamer: builds the destination first, commits when ready. */
    async transferTo(reality, at = { x: state.x, z: state.z }) {
      if (!streamer) return null;
      pendingNote = '';
      transfer = streamer.beginTransfer({
        toReality: reality, at, isSafe: () => !state.airborne,
        onCommitted: ({ to }) => {
          state.x = at.x; state.z = at.z;
          const g = groundAt(at.x, at.z, 1e4);
          if (g) state.y = g.y;
          scene.background.set(SKY[to] || SKY.preserved);
          scene.fog.color.set(SKY[to] || SKY.preserved);
          drawAnchors();
        },
      });
      await transfer.ready;
      if (transfer.state === 'ready') transfer.commit();
      if (transfer.state !== 'committed') pendingNote = `transfer ${transfer.state}${transfer.error ? `: ${transfer.error.message}` : ''}`;
      return transfer.state;
    },
    teleport(x, z) {
      state.x = x; state.z = z;
      const g = groundAt(x, z, 1e4);
      state.y = g ? g.y : state.y;
      state.vy = 0; state.airborne = false;
      streamer?.update({ x, z });
    },
    setOverlay(name, on) {
      overlayOn[name] = !!on;
      if (overlays[name]) overlays[name].visible = !!on;
    },
    setEnforceSlope(on) { state.enforceSlope = !!on; },
    setOverhead(on) {
      view.overhead = !!on;
      if (on) { view.pitch = 1.45; view.distance = 1400; } else { view.pitch = 0.35; view.distance = mode === 'play-world' ? 340 : PLAYER_SCALE.cameraDistance; }
    },
    snapshot: () => streamer?.snapshot() || [],
    groundAt: (x, z) => groundAt(x, z, 1e4),
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      globalThis.removeEventListener('keydown', keyDown);
      globalThis.removeEventListener('keyup', keyUp);
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp);
      canvas.removeEventListener('wheel', wheel);
      streamer?.dispose();
      disposePlayWorld();
      for (const g of Object.values(overlays)) clear(g);
      materials.dispose();
      renderer.dispose();
    },
  };
  return api;
}
