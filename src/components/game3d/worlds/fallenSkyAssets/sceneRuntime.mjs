import { createFallenSkyTerrainModule } from "./terrainModules.mjs";
import { getFallenSkyAssetRecord } from "./catalog.mjs";

export const FALLEN_SKY_WORLD_SCALE_PROPOSAL = Object.freeze({
  worldMeters: Object.freeze({ width: 8000, depth: 8000 }),
  openingRegionMeters: Object.freeze({ width: 2000, depth: 2000 }),
  planningCellMeters: 250,
  streamingChunkMeters: 64,
  editingSectionMeters: 16,
  terrainModuleMeters: 4,
  terrainSampleMeters: 0.5,
  status: "proposed-not-approved-canon",
});

const clone = (value) => JSON.parse(JSON.stringify(value));
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const chunkKey = (x, z, size) => Math.floor(x / size) + "," + Math.floor(z / size);

function normalizeEntry(raw) {
  if (!raw || typeof raw !== "object") throw new TypeError("Each world manifest entry must be an object.");
  const instanceId = String(raw.instanceId || "").trim();
  const uploadId = String(raw.uploadId || "").toUpperCase();
  if (!instanceId) throw new TypeError("World manifest entries require a stable instanceId.");
  getFallenSkyAssetRecord(uploadId);
  const state = raw.state && typeof raw.state === "object" ? clone(raw.state) : {};
  const stateTransform = state.transform && typeof state.transform === "object" ? state.transform : {};
  const position = {
    x: finite(raw.position?.x, finite(stateTransform.posX)),
    y: finite(raw.position?.y, finite(stateTransform.posY)),
    z: finite(raw.position?.z, finite(stateTransform.posZ)),
  };
  const transform = {
    ...stateTransform,
    posX: position.x,
    posY: position.y,
    posZ: position.z,
  };
  return {
    instanceId,
    uploadId,
    position,
    state: { ...state, transform },
  };
}

export function createFallenSkySceneRuntime(THREE, scene, manifest, options = {}) {
  if (!scene?.add || !scene?.remove) throw new TypeError("Pass the existing Three.js scene.");
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.entries)) {
    throw new TypeError("World manifest must use schemaVersion 1 and contain an entries array.");
  }
  const chunkSize = finite(options.chunkSize, 64);
  if (chunkSize <= 0) throw new RangeError("chunkSize must be greater than zero meters.");
  let chunkRadius = Math.max(0, Math.min(32, Math.trunc(finite(options.chunkRadius, 1))));
  const historyLimit = Math.max(1, Math.min(500, Math.trunc(finite(options.historyLimit, 100))));
  const entries = new Map();
  const entriesByChunk = new Map();
  const loaded = new Map();
  const undoStack = [];
  const redoStack = [];
  let focus = { x: finite(options.initialFocus?.x), z: finite(options.initialFocus?.z) };
  let selectedId = null;
  let generatedInstanceId = 1;
  let disposed = false;

  function assertLive() {
    if (disposed) throw new Error("Cannot use a disposed Fallen Sky scene runtime.");
  }
  function registerEntry(raw) {
    const entry = normalizeEntry(raw);
    if (entries.has(entry.instanceId)) throw new RangeError("Duplicate world instanceId: " + entry.instanceId);
    entry.chunkId = chunkKey(entry.position.x, entry.position.z, chunkSize);
    entries.set(entry.instanceId, entry);
    if (!entriesByChunk.has(entry.chunkId)) entriesByChunk.set(entry.chunkId, new Set());
    entriesByChunk.get(entry.chunkId).add(entry.instanceId);
    return entry;
  }
  function snapshotEntry(entry) {
    return {
      instanceId: entry.instanceId,
      uploadId: entry.uploadId,
      position: clone(entry.position),
      state: clone(loaded.get(entry.instanceId)?.module.state || entry.state),
    };
  }
  function pushHistory(change) {
    undoStack.push(change);
    if (undoStack.length > historyLimit) undoStack.shift();
    redoStack.length = 0;
  }
  function removeEntry(instanceId) {
    const entry = entries.get(String(instanceId));
    if (!entry) return null;
    const snapshot = snapshotEntry(entry);
    unloadEntry(entry.instanceId);
    entries.delete(entry.instanceId);
    const chunkEntries = entriesByChunk.get(entry.chunkId);
    chunkEntries?.delete(entry.instanceId);
    if (chunkEntries?.size === 0) entriesByChunk.delete(entry.chunkId);
    if (selectedId === entry.instanceId) selectedId = null;
    return snapshot;
  }
  function createInstanceId(uploadId) {
    let instanceId;
    do {
      instanceId = String(uploadId).toLowerCase() + "-" + generatedInstanceId++;
    } while (entries.has(instanceId));
    return instanceId;
  }
  function loadEntry(entry) {
    if (loaded.has(entry.instanceId)) return loaded.get(entry.instanceId);
    const module = createFallenSkyTerrainModule(THREE, entry.uploadId, entry.state);
    module.root.userData.instanceId = entry.instanceId;
    module.root.userData.chunkId = entry.chunkId;
    module.root.userData.worldPositionMeters = clone(entry.position);
    scene.add(module.root);
    const record = { entry, module };
    loaded.set(entry.instanceId, record);
    syncEntryState(entry, module.state);
    options.onModuleLoad?.({ instanceId: entry.instanceId, uploadId: entry.uploadId, chunkId: entry.chunkId });
    return record;
  }
  function unloadEntry(instanceId) {
    const record = loaded.get(instanceId);
    if (!record) return false;
    record.entry.state = record.module.state;
    record.module.dispose();
    loaded.delete(instanceId);
    options.onModuleUnload?.({
      instanceId,
      uploadId: record.entry.uploadId,
      chunkId: record.entry.chunkId,
    });
    return true;
  }
  function reindexFromState(entry, state) {
    const transform = state?.transform || {};
    const nextPosition = {
      x: finite(transform.posX, entry.position.x),
      y: finite(transform.posY, entry.position.y),
      z: finite(transform.posZ, entry.position.z),
    };
    const nextChunkId = chunkKey(nextPosition.x, nextPosition.z, chunkSize);
    if (nextChunkId !== entry.chunkId) {
      const previousIds = entriesByChunk.get(entry.chunkId);
      previousIds?.delete(entry.instanceId);
      if (previousIds?.size === 0) entriesByChunk.delete(entry.chunkId);
      if (!entriesByChunk.has(nextChunkId)) entriesByChunk.set(nextChunkId, new Set());
      entriesByChunk.get(nextChunkId).add(entry.instanceId);
      entry.chunkId = nextChunkId;
    }
    entry.position = nextPosition;
    const record = loaded.get(entry.instanceId);
    if (record) {
      record.module.root.userData.chunkId = entry.chunkId;
      record.module.root.userData.worldPositionMeters = clone(entry.position);
    }
  }
  function syncEntryState(entry, state) {
    entry.state = clone(state);
    reindexFromState(entry, entry.state);
  }
  function buildChunkWindow(x, z) {
    const centerX = Math.floor(x / chunkSize), centerZ = Math.floor(z / chunkSize);
    const ids = new Set();
    for (let dz = -chunkRadius; dz <= chunkRadius; dz++) {
      for (let dx = -chunkRadius; dx <= chunkRadius; dx++) {
        ids.add((centerX + dx) + "," + (centerZ + dz));
      }
    }
    return ids;
  }
  function updateFocus(position = {}) {
    assertLive();
    focus = { x: finite(position.x, focus.x), z: finite(position.z, focus.z) };
    const activeChunks = buildChunkWindow(focus.x, focus.z);
    for (const instanceId of [...loaded.keys()]) {
      if (!activeChunks.has(entries.get(instanceId)?.chunkId)) unloadEntry(instanceId);
    }
    for (const chunkId of activeChunks) {
      for (const instanceId of entriesByChunk.get(chunkId) || []) {
        loadEntry(entries.get(instanceId));
      }
    }
    return {
      focus: clone(focus),
      activeChunkIds: [...activeChunks].sort(),
      loadedInstanceIds: [...loaded.keys()].sort(),
    };
  }
  function setChunkRadius(value) {
    assertLive();
    chunkRadius = Math.max(0, Math.min(32, Math.trunc(finite(value, chunkRadius))));
    return updateFocus(focus);
  }
  function getEntry(instanceId) {
    const entry = entries.get(String(instanceId));
    if (!entry) throw new RangeError("Unknown world instanceId: " + instanceId);
    return entry;
  }
  function getState(instanceId) {
    const entry = getEntry(instanceId);
    return clone(loaded.get(entry.instanceId)?.module.state || entry.state);
  }
  function applyState(instanceId, state) {
    const entry = getEntry(instanceId);
    const record = loaded.get(entry.instanceId) || loadEntry(entry);
    record.module.restore({ schemaVersion: 1, uploadId: entry.uploadId, state });
    syncEntryState(entry, record.module.state);
    return clone(entry.state);
  }
  function addModule(raw = {}) {
    assertLive();
    const stateTransform = raw.state?.transform || {};
    const position = raw.position || {
      x: finite(stateTransform.posX, focus.x),
      y: finite(stateTransform.posY, 0),
      z: finite(stateTransform.posZ, focus.z),
    };
    const uploadId = String(raw.uploadId || "").toUpperCase();
    if (!uploadId) throw new TypeError("Adding a world module requires an uploadId.");
    const entry = registerEntry({
      instanceId: raw.instanceId || createInstanceId(uploadId),
      uploadId,
      position,
      state: raw.state || {},
    });
    updateFocus(focus);
    loadEntry(entry);
    selectedId = entry.instanceId;
    pushHistory({ type: "add", entry: snapshotEntry(entry) });
    return { instanceId: entry.instanceId, uploadId: entry.uploadId, chunkId: entry.chunkId };
  }
  function removeModule(instanceId) {
    assertLive();
    const removed = removeEntry(instanceId);
    if (!removed) return false;
    pushHistory({ type: "remove", entry: removed });
    return true;
  }
  function duplicateModule(instanceId, options = {}) {
    assertLive();
    const entry = getEntry(instanceId);
    const offset = options.offset || {};
    return addModule({
      uploadId: entry.uploadId,
      position: {
        x: entry.position.x + finite(offset.x, 4),
        y: entry.position.y + finite(offset.y, 0),
        z: entry.position.z + finite(offset.z, 0),
      },
      state: getState(instanceId),
    });
  }
  function updateModule(instanceId, patch = {}) {
    assertLive();
    const entry = getEntry(instanceId);
    const record = loaded.get(entry.instanceId) || loadEntry(entry);
    const before = clone(record.module.state);
    record.module.update(patch);
    const after = record.module.state;
    syncEntryState(entry, after);
    pushHistory({ type: "update", instanceId: entry.instanceId, before, after: clone(after) });
    return clone(after);
  }
  function resetModule(instanceId) {
    assertLive();
    const entry = getEntry(instanceId);
    const record = loaded.get(entry.instanceId) || loadEntry(entry);
    const before = clone(record.module.state);
    record.module.reset();
    const after = record.module.state;
    syncEntryState(entry, after);
    pushHistory({ type: "update", instanceId: entry.instanceId, before, after: clone(after) });
    return clone(after);
  }
  function getEditorControls(instanceId) {
    assertLive();
    const entry = getEntry(instanceId);
    return (loaded.get(entry.instanceId) || loadEntry(entry)).module.getEditorControls();
  }
  function validateModuleUpdate(instanceId, patch = {}) {
    assertLive();
    const entry = getEntry(instanceId);
    return (loaded.get(entry.instanceId) || loadEntry(entry)).module.getValidation(patch);
  }
  function undo() {
    assertLive();
    const change = undoStack.pop();
    if (!change) return false;
    if (change.type === "update") applyState(change.instanceId, change.before);
    else if (change.type === "add") removeEntry(change.entry.instanceId);
    else if (change.type === "remove") {
      const entry = registerEntry(change.entry);
      updateFocus(focus);
      loadEntry(entry);
      selectedId = entry.instanceId;
    }
    redoStack.push(change);
    return true;
  }
  function redo() {
    assertLive();
    const change = redoStack.pop();
    if (!change) return false;
    if (change.type === "update") applyState(change.instanceId, change.after);
    else if (change.type === "add") {
      const entry = registerEntry(change.entry);
      updateFocus(focus);
      loadEntry(entry);
      selectedId = entry.instanceId;
    }
    else if (change.type === "remove") removeEntry(change.entry.instanceId);
    undoStack.push(change);
    return true;
  }
  function selectModule(instanceId) {
    assertLive();
    const entry = getEntry(instanceId);
    loadEntry(entry);
    selectedId = entry.instanceId;
    return { instanceId: selectedId, uploadId: entry.uploadId, chunkId: entry.chunkId };
  }
  function getBounds(instanceId) {
    assertLive();
    const entry = getEntry(instanceId);
    return (loaded.get(entry.instanceId) || loadEntry(entry)).module.getBounds();
  }
  function getSculptTargets(instanceId) {
    assertLive();
    const entry = getEntry(instanceId);
    const module = (loaded.get(entry.instanceId) || loadEntry(entry)).module;
    module.root.updateWorldMatrix(true, true);
    const targets = [];
    module.renderRoot.traverse((object) => {
      if (object.isMesh && object.userData?.sculptableSurface) targets.push(object);
    });
    return targets;
  }
  function worldToModuleLocal(instanceId, worldPoint) {
    assertLive();
    const entry = getEntry(instanceId);
    const module = (loaded.get(entry.instanceId) || loadEntry(entry)).module;
    module.root.updateWorldMatrix(true, false);
    return module.root.worldToLocal(worldPoint.clone());
  }
  function previewModuleUpdate(instanceId, patch = {}) {
    assertLive();
    const entry = getEntry(instanceId);
    const record = loaded.get(entry.instanceId) || loadEntry(entry);
    record.module.update(patch);
    syncEntryState(entry, record.module.state);
    return clone(entry.state);
  }
  function commitModulePreview(instanceId, beforeState) {
    assertLive();
    const entry = getEntry(instanceId);
    const after = getState(entry.instanceId);
    if (JSON.stringify(beforeState) === JSON.stringify(after)) return false;
    pushHistory({ type: "update", instanceId: entry.instanceId, before: clone(beforeState), after: clone(after) });
    return true;
  }
  function cancelModulePreview(instanceId, beforeState) {
    assertLive();
    applyState(instanceId, beforeState);
    return true;
  }
  function serialize() {
    assertLive();
    const serializedEntries = [...entries.values()]
      .sort((a, b) => a.instanceId.localeCompare(b.instanceId))
      .map((entry) => ({
        instanceId: entry.instanceId,
        uploadId: entry.uploadId,
        position: clone(entry.position),
        state: clone(loaded.get(entry.instanceId)?.module.state || entry.state),
      }));
    return { schemaVersion: 1, units: "meters", chunkSize, entries: serializedEntries };
  }
  function restore(snapshot) {
    assertLive();
    if (!snapshot || snapshot.schemaVersion !== 1 || snapshot.units !== "meters" || !Array.isArray(snapshot.entries)) {
      throw new TypeError("Scene snapshot must be a version 1 meter-based world manifest.");
    }
    if (Number(snapshot.chunkSize) !== chunkSize) {
      throw new RangeError("Scene snapshot chunkSize does not match this runtime.");
    }
    const staged = snapshot.entries.map(normalizeEntry);
    const unique = new Set(staged.map((entry) => entry.instanceId));
    if (unique.size !== staged.length) throw new RangeError("Scene snapshot contains duplicate instance IDs.");
    for (const instanceId of [...loaded.keys()]) unloadEntry(instanceId);
    entries.clear();
    entriesByChunk.clear();
    for (const entry of staged) registerEntry(entry);
    undoStack.length = 0;
    redoStack.length = 0;
    selectedId = null;
    updateFocus(focus);
    return runtime;
  }
  function getAnchors() {
    assertLive();
    return [...loaded.values()].flatMap(({ module, entry }) =>
      module.getAnchors().map((anchor) => ({ ...anchor, instanceId: entry.instanceId, uploadId: entry.uploadId })));
  }
  function getColliderRoots() {
    assertLive();
    return [...loaded.values()].map(({ module, entry }) => ({
      instanceId: entry.instanceId,
      colliderRoot: module.getCollider(),
    }));
  }

  // Ground the feet can stand on: drawn floors of every kind, plus invisible
  // walkable proxies a module adds where its drawn floor is too detailed to
  // stand on (smooth stair ramps, for example).
  function getWalkableSurfaces() {
    assertLive();
    const surfaces = [];
    for (const { module } of loaded.values()) {
      module.renderRoot.traverse((object) => {
        const role = object.userData?.role;
        if (object.isMesh && (role === "walkable-surface" || role === "walkable")) surfaces.push(object);
      });
      module.getCollider().traverse((object) => {
        if (object.isMesh && object.userData?.role === "walkable-collider" && object.userData?.groundProxy) {
          surfaces.push(object);
        }
      });
    }
    return surfaces;
  }

  // Solid pieces only. Walkable proxies ("walkable-collider") are ground, not
  // walls, and are never returned here.
  function getBlockingColliders() {
    assertLive();
    const colliders = [];
    for (const { module, entry } of loaded.values()) {
      module.getCollider().traverse((object) => {
        if (object.isMesh && object.userData?.role === "collider") {
          object.userData.ownerInstanceId = entry.instanceId;
          colliders.push(object);
        }
      });
    }
    return colliders;
  }

  function getLoadedChunkIds() {
    assertLive();
    return [...new Set([...loaded.values()].map(({ entry }) => entry.chunkId))].sort();
  }
  function dispose() {
    if (disposed) return;
    for (const instanceId of [...loaded.keys()]) unloadEntry(instanceId);
    entries.clear();
    entriesByChunk.clear();
    undoStack.length = 0;
    redoStack.length = 0;
    selectedId = null;
    disposed = true;
  }
  const runtime = {
    chunkSize,
    get chunkRadius() { return chunkRadius; },
    get disposed() { return disposed; },
    get selectedId() { return selectedId; },
    get focus() { return clone(focus); },
    get loadedInstanceIds() { return [...loaded.keys()].sort(); },
    get loadedChunkIds() { return [...new Set([...loaded.values()].map(({ entry }) => entry.chunkId))].sort(); },
    updateFocus,
    setChunkRadius,
    selectModule,
    addModule,
    removeModule,
    duplicateModule,
    updateModule,
    resetModule,
    getEditorControls,
    validateModuleUpdate,
    getState,
    getBounds,
    getSculptTargets,
    worldToModuleLocal,
    previewModuleUpdate,
    commitModulePreview,
    cancelModulePreview,
    getAnchors,
    getColliderRoots,
    getWalkableSurfaces,
    getBlockingColliders,
    getLoadedChunkIds,
    serialize,
    restore,
    undo,
    redo,
    dispose,
  };
  for (const raw of manifest.entries) registerEntry(raw);
  updateFocus(focus);
  return runtime;
}
