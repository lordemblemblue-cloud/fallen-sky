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

function mergeState(current, patch) {
  return {
    ...current,
    ...patch,
    transform: { ...(current.transform || {}), ...(patch.transform || {}) },
  };
}

export function createFallenSkySceneRuntime(THREE, scene, manifest, options = {}) {
  if (!scene?.add || !scene?.remove) throw new TypeError("Pass the existing Three.js scene.");
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.entries)) {
    throw new TypeError("World manifest must use schemaVersion 1 and contain an entries array.");
  }
  const chunkSize = finite(options.chunkSize, 64);
  if (chunkSize <= 0) throw new RangeError("chunkSize must be greater than zero meters.");
  const chunkRadius = Math.max(0, Math.min(8, Math.trunc(finite(options.chunkRadius, 1))));
  const historyLimit = Math.max(1, Math.min(500, Math.trunc(finite(options.historyLimit, 100))));
  const entries = new Map();
  const entriesByChunk = new Map();
  const loaded = new Map();
  const undoStack = [];
  const redoStack = [];
  let focus = { x: finite(options.initialFocus?.x), z: finite(options.initialFocus?.z) };
  let selectedId = null;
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
  function updateModule(instanceId, patch = {}) {
    assertLive();
    const entry = getEntry(instanceId);
    const record = loaded.get(entry.instanceId) || loadEntry(entry);
    const before = clone(record.module.state);
    record.module.update(patch);
    const after = record.module.state;
    syncEntryState(entry, after);
    undoStack.push({ instanceId: entry.instanceId, before, after: clone(after) });
    if (undoStack.length > historyLimit) undoStack.shift();
    redoStack.length = 0;
    return clone(after);
  }
  function undo() {
    assertLive();
    const change = undoStack.pop();
    if (!change) return false;
    applyState(change.instanceId, change.before);
    redoStack.push(change);
    return true;
  }
  function redo() {
    assertLive();
    const change = redoStack.pop();
    if (!change) return false;
    applyState(change.instanceId, change.after);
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
    chunkRadius,
    get disposed() { return disposed; },
    get selectedId() { return selectedId; },
    get focus() { return clone(focus); },
    get loadedInstanceIds() { return [...loaded.keys()].sort(); },
    get loadedChunkIds() { return [...new Set([...loaded.values()].map(({ entry }) => entry.chunkId))].sort(); },
    updateFocus,
    selectModule,
    updateModule,
    getState,
    getBounds,
    getAnchors,
    getColliderRoots,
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
