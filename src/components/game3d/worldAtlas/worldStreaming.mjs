// The streaming and reality loader (MAP01 owns it). Owner prompt book p.3 "Streaming and performance": only the active
// reality renders, except bounded scripted overlap; preload the destination shell/collider/navmesh on approach; retain
// the previous floor until the destination is ready and safe; dispose unused meshes/textures/listeners after commit,
// with ref counts for shared assets; no tiny around-character radius that pops floors or houses in. MAP45 p.51:
// "commit only after destination collider/navmesh ready, then release old scene resources when safe; never unload
// player floor".
//
// The streamer owns package lifecycles; the host owns THREE and the player. Each loaded package is an entry
// (one per package and reality): loading -> ready (built, not drawn) -> active (attached: drawn and collidable).
//   attach(entry)  host adds entry.instance.root / collisionRoot under the package placement, registers its ground
//   detach(entry)  host removes them again (the instance stays built until released)
// A transfer (a story migration between realities, an interior entrance, a test teleport) is a transaction: it builds
// every package the destination needs first, and only commit() switches, once all of them are ready and isSafe() holds.
// Nothing here is a player-selectable portal: the story decides when a transfer begins (R122 "never turn
// correspondence or progression dependency into portal access").
import { REALITIES, validatePackageInstance } from './mapPackageContract.mjs';

export const STREAMING_DEFAULTS = Object.freeze({
  activateMeters: 200, // attach within this distance of the package footprint (a town is drawn before it is close)
  prefetchMeters: 300, // build this far out; an attached package is detached again beyond this
  releaseMeters: 420, // dispose beyond this (hysteresis over prefetch, so walking a border does not thrash)
});

const keyOf = (id, reality) => `${id}|${reality}`;

export function createWorldStreamer({
  atlas,
  registry,
  makeContext = () => ({}),
  attach = () => {},
  detach = () => {},
  initialReality = 'preserved',
  defaults = STREAMING_DEFAULTS,
  onError = () => {},
  validate = validatePackageInstance,
} = {}) {
  if (!REALITIES.includes(initialReality) || initialReality === 'unplaced') throw new Error(`cannot start in reality ${initialReality}`);
  const entries = new Map();
  let activeReality = initialReality;
  let lastPosition = null;
  let floorKey = null;
  let transfer = null;
  let overlap = null; // { id, reality } the second reality's entry drawn during a bounded overlap
  let disposed = false;

  const radiiOf = (id) => ({ ...defaults, ...(atlas.streamingOf?.(id) || {}) });
  const distanceOf = (id) => (lastPosition && atlas.isPlaced(id) ? atlas.distanceTo(id, lastPosition.x, lastPosition.z) : Infinity);

  function setState(entry, state) { entry.state = state; }

  function activate(entry) {
    if (entry.state !== 'ready') return;
    attach(entry);
    setState(entry, 'active');
  }

  function deactivate(entry) {
    if (entry.state !== 'active') return;
    detach(entry);
    setState(entry, 'ready');
  }

  function release(entry) {
    if (entry.key === floorKey) return false; // never unload the player's floor
    if (entry.pins > 0) return false; // a pending transfer needs it
    entries.delete(entry.key);
    if (entry.state === 'active') detach(entry);
    if (entry.state === 'loading') entry.cancelled = true; // disposed when the build lands
    else if (entry.instance) {
      try { entry.instance.dispose(); } catch (error) { onError({ id: entry.id, reality: entry.reality, error, phase: 'dispose' }); }
      entry.instance = null;
    }
    setState(entry, 'disposed');
    return true;
  }

  function load(id, reality) {
    const key = keyOf(id, reality);
    let entry = entries.get(key);
    if (entry) return entry;
    entry = { key, id, reality, state: 'loading', instance: null, error: null, pins: 0, overlap: false, cancelled: false, promise: null };
    entries.set(key, entry);
    entry.promise = (async () => {
      try {
        const build = await registry.loadBuilder(id);
        const ctx = { ...makeContext(id, reality), id, reality, meta: registry.meta(id), placement: atlas.placementOf(id) };
        const instance = await build(ctx);
        const check = validate(instance);
        if (!check.ok) {
          try { instance?.dispose?.(); } catch { /* the error below is the one to report */ }
          throw new Error(`${id} (${reality}) build returned an invalid instance: ${check.errors.join('; ')}`);
        }
        if (entry.cancelled || disposed) { instance.dispose(); return; }
        entry.instance = instance;
        setState(entry, 'ready');
        reconcile();
      } catch (error) {
        if (entry.cancelled || disposed) return;
        entry.error = error;
        setState(entry, 'failed');
        onError({ id, reality, error, phase: 'build' });
      }
    })();
    return entry;
  }

  // Bring the loaded set in line with the last position and the active reality.
  function reconcile() {
    if (disposed) return;
    if (lastPosition) {
      for (const { id } of atlas.packagesAround(lastPosition.x, lastPosition.z, Infinity, activeReality)) {
        if (!registry.has(id)) continue;
        const d = distanceOf(id);
        if (d <= radiiOf(id).prefetchMeters) load(id, activeReality);
      }
    }
    for (const entry of [...entries.values()]) {
      const keepForOverlap = overlap && entry.id === overlap.id && entry.reality === overlap.reality;
      if (entry.reality !== activeReality && !keepForOverlap) {
        if (entry.pins === 0) release(entry); // only the active reality stays loaded
        continue;
      }
      if (entry.pins > 0 && entry.reality !== activeReality) continue;
      if (keepForOverlap) { activate(entry); continue; }
      if (entry.key === floorKey) { activate(entry); continue; }
      const d = distanceOf(entry.id);
      const r = radiiOf(entry.id);
      if (d > r.releaseMeters && entry.pins === 0) { release(entry); continue; }
      if (entry.state === 'ready' && d <= r.activateMeters) activate(entry);
      else if (entry.state === 'active' && d > r.prefetchMeters && entry.pins === 0) deactivate(entry);
    }
  }

  function snapshot() {
    return [...entries.values()].map((e) => ({ id: e.id, reality: e.reality, state: e.state, pinned: e.pins > 0, overlap: e.overlap, error: e.error ? String(e.error.message || e.error) : null }))
      .sort((a, b) => a.id.localeCompare(b.id) || a.reality.localeCompare(b.reality));
  }

  return {
    get activeReality() { return activeReality; },
    get pendingTransfer() { return transfer; },

    /** Every frame (or every few): the player's world x/z and the package whose ground they stand on (never released). */
    update({ x, z, floorPackageId = null } = {}) {
      if (disposed) return snapshot();
      if (Number.isFinite(x) && Number.isFinite(z)) lastPosition = { x, z };
      floorKey = floorPackageId ? keyOf(floorPackageId, activeReality) : null;
      reconcile();
      return snapshot();
    },

    /**
     * Start a transfer to `toReality` at world point `at` ({ x, z }). Builds every package of that reality whose
     * activation zone holds the point, plus `include` ids, without drawing them. Returns a handle:
     *   state  'preloading' | 'ready' | 'failed' | 'committed' | 'cancelled'
     *   ready  promise settling once every destination package is built (or one failed)
     *   commit()  switches only when ready and isSafe(): attaches the destination, sets the reality, calls
     *             onCommitted({ from, to, at }) (the host moves the player there), then releases the old reality
     *   cancel()  drops the preloaded packages again; nothing changed
     */
    beginTransfer({ toReality, at, include = [], isSafe = () => true, onCommitted = () => {} } = {}) {
      if (disposed) throw new Error('streamer disposed');
      if (transfer && (transfer.state === 'preloading' || transfer.state === 'ready')) throw new Error('a transfer is already pending');
      if (!REALITIES.includes(toReality) || toReality === 'unplaced') throw new Error(`cannot transfer to reality ${toReality}`);
      if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.z)) throw new Error('transfer needs a destination point { x, z }');
      const ids = new Set(include.filter((id) => registry.has(id)));
      for (const { id } of atlas.packagesAround(at.x, at.z, Infinity, toReality)) {
        if (registry.has(id) && atlas.distanceTo(id, at.x, at.z) <= radiiOf(id).activateMeters) ids.add(id);
      }
      const handle = { state: 'preloading', toReality, at: { ...at }, ids: [...ids].sort(), error: null, ready: null, commit: null, cancel: null };
      transfer = handle;
      const destination = handle.ids.map((id) => load(id, toReality));
      for (const entry of destination) entry.pins += 1;
      const unpin = () => { for (const entry of destination) entry.pins = Math.max(0, entry.pins - 1); };
      if (!destination.length) {
        handle.state = 'failed';
        handle.error = new Error(`nothing of ${toReality} to stand on at ${at.x}, ${at.z}`);
        handle.ready = Promise.resolve(handle);
      } else {
        handle.ready = Promise.all(destination.map((e) => e.promise)).then(() => {
          if (handle.state !== 'preloading') return handle;
          const failed = destination.find((e) => e.state !== 'ready' && e.state !== 'active');
          if (failed) { handle.state = 'failed'; handle.error = failed.error || new Error(`${failed.id} did not build`); }
          else handle.state = 'ready';
          return handle;
        });
      }
      handle.commit = () => {
        if (handle.state !== 'ready' || !isSafe()) return false;
        const from = activeReality;
        for (const entry of entries.values()) if (entry.state === 'active' && !destination.includes(entry)) deactivate(entry);
        activeReality = toReality;
        overlap = null;
        lastPosition = { x: at.x, z: at.z };
        floorKey = null;
        for (const entry of destination) activate(entry);
        unpin();
        handle.state = 'committed';
        transfer = null;
        try { onCommitted({ from, to: toReality, at: { ...at } }); } finally { reconcile(); }
        return true;
      };
      handle.cancel = () => {
        if (handle.state === 'committed' || handle.state === 'cancelled') return false;
        unpin();
        handle.state = 'cancelled';
        transfer = null;
        reconcile();
        return true;
      };
      return handle;
    },

    /** Bounded overlap (book p.3; MAP08 M10): draw `id` in a second reality too. Only where atlas and meta allow it. */
    enterOverlap(id, reality) {
      if (!atlas.allowsOverlap(id) || registry.meta(id)?.overlap !== true) throw new Error(`${id} does not allow a reality overlap`);
      if (!REALITIES.includes(reality) || reality === activeReality || reality === 'unplaced') throw new Error(`bad overlap reality ${reality}`);
      overlap = { id, reality };
      const entry = load(id, reality);
      entry.overlap = true;
      reconcile();
      return entry.promise;
    },
    exitOverlap() {
      if (!overlap) return false;
      const entry = entries.get(keyOf(overlap.id, overlap.reality));
      overlap = null;
      if (entry) { entry.overlap = false; release(entry); }
      reconcile();
      return true;
    },

    /** Try a failed package again. */
    retry(id, reality = activeReality) {
      const entry = entries.get(keyOf(id, reality));
      if (entry?.state === 'failed') entries.delete(entry.key);
      reconcile();
    },

    /** Resolves once no build is pending. */
    async settle() {
      for (let guard = 0; guard < 100; guard += 1) {
        const pending = [...entries.values()].filter((e) => e.state === 'loading').map((e) => e.promise);
        if (!pending.length) return snapshot();
        await Promise.all(pending);
      }
      return snapshot();
    },

    snapshot,
    /** The active entries (what is drawn now), for host-side capture and tests. */
    activeEntries: () => [...entries.values()].filter((e) => e.state === 'active'),

    dispose() {
      if (disposed) return;
      floorKey = null;
      for (const entry of [...entries.values()]) { entry.pins = 0; release(entry); }
      disposed = true;
      transfer = null;
    },
  };
}
