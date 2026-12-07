// Homes and land in the gated towns (owner 2026-12-07: "the player also needs to be able to buy a house or buy a
// part of the town where they can build a house"). Pure state: which houses are for sale, the building plots
// outside each town's walls, prices in Silver (the shop's currency), what a character owns, and a house raised on a
// plot over a few minutes. Storage and the purse are given by the caller (townPropertyStore.js wires the game's).

/** The three gated towns of the atlas, by map code. */
export const TOWN_SITES = Object.freeze([
  Object.freeze({ id: 'MAP05', theme: 'forest', name: 'Sylvan Hollow Sanctuary' }),
  Object.freeze({ id: 'MAP38', theme: 'winter', name: 'Frostgate Timber Town' }),
  Object.freeze({ id: 'MAP37', theme: 'desert', name: 'Sirocco Oasis Citadel' }),
]);

/** Each town's six houses, by slot: residents live in four, two stand empty and are for sale. */
export const HOUSES_FOR_SALE = Object.freeze([1, 4]);
/** House prices by slot (the bigger interiors cost more). */
export const HOUSE_PRICES = Object.freeze([9000, 8500, 11000, 9500, 12000, 10500]);

/**
 * Building plots outside each town's walls, in town-local metres (the walls stand at +-33 m): three along the east
 * wall and three along the west, on the town's level ground, each facing away from the wall.
 */
export const PLOT_LAYOUT = Object.freeze([
  Object.freeze({ slot: 0, x: 41.5, z: -17, rotY: Math.PI / 2 }),
  Object.freeze({ slot: 1, x: 41.5, z: 0, rotY: Math.PI / 2 }),
  Object.freeze({ slot: 2, x: 41.5, z: 17, rotY: Math.PI / 2 }),
  Object.freeze({ slot: 3, x: -41.5, z: -17, rotY: -Math.PI / 2 }),
  Object.freeze({ slot: 4, x: -41.5, z: 0, rotY: -Math.PI / 2 }),
  Object.freeze({ slot: 5, x: -41.5, z: 17, rotY: -Math.PI / 2 }),
]);
/**
 * A plot's ground (half extents, metres; across: the plot's local x, along the wall; deep: its local z, from the wall
 * outwards): room for every town's house design (the forest manor is 12.1 m by 7.6 m).
 */
export const PLOT_HALF = Object.freeze({ across: 7.5, deep: 5.5 });
export const PLOT_PRICE = 2500;
/** Raising a house on a plot: the cost by design (the six interiors) and how long the builders take. */
export const BUILD_PRICES = Object.freeze([4000, 4200, 4800, 4400, 5200, 4600]);
export const BUILD_SECONDS = 180;
/** The stages the builders show, by fraction of the build done. */
export const BUILD_STAGES = Object.freeze([
  Object.freeze({ at: 0, id: 'foundation', label: 'Laying the foundation' }),
  Object.freeze({ at: 0.3, id: 'walls', label: 'Raising the walls' }),
  Object.freeze({ at: 0.65, id: 'loft', label: 'Framing the loft' }),
  Object.freeze({ at: 0.85, id: 'roof', label: 'Roofing' }),
  Object.freeze({ at: 1, id: 'done', label: 'Finished' }),
]);

export const houseId = (townId, slot) => `${townId}:house:${slot}`;
export const plotId = (townId, slot) => `${townId}:plot:${slot}`;

/** What a property id names: { kind: 'house'|'plot', townId, slot } or null. */
export function parsePropertyId(id) {
  const m = /^(MAP\d+):(house|plot):(\d+)$/.exec(String(id || ''));
  if (!m) return null;
  const town = TOWN_SITES.find((t) => t.id === m[1]);
  const slot = Number(m[3]);
  if (!town) return null;
  if (m[2] === 'house' && (slot < 0 || slot >= HOUSE_PRICES.length)) return null;
  if (m[2] === 'plot' && (slot < 0 || slot >= PLOT_LAYOUT.length)) return null;
  return { kind: m[2], townId: town.id, town, slot };
}

/** The price of a house or plot, or null when it is not for sale at all. */
export function propertyPrice(id) {
  const p = parsePropertyId(id);
  if (!p) return null;
  if (p.kind === 'plot') return PLOT_PRICE;
  return HOUSES_FOR_SALE.includes(p.slot) ? HOUSE_PRICES[p.slot] : null;
}

/** How far a build has come (0..1) and its stage, at `now` (ms). A plot with nothing ordered: null. */
export function buildProgress(plot, now) {
  if (!plot || !Number.isFinite(plot.buildStartedAt) || !Number.isInteger(plot.design)) return null;
  const seconds = Number.isFinite(plot.buildSeconds) && plot.buildSeconds > 0 ? plot.buildSeconds : BUILD_SECONDS;
  const done = Math.max(0, Math.min(1, (now - plot.buildStartedAt) / (seconds * 1000)));
  let stage = BUILD_STAGES[0];
  for (const s of BUILD_STAGES) if (done >= s.at) stage = s;
  return { done, stage, finished: done >= 1, secondsLeft: Math.max(0, Math.ceil(seconds * (1 - done))) };
}

function clean(raw) {
  const out = { houses: [], plots: {} };
  if (!raw || typeof raw !== 'object') return out;
  for (const id of Array.isArray(raw.houses) ? raw.houses : []) {
    if (propertyPrice(id) !== null && parsePropertyId(id)?.kind === 'house' && !out.houses.includes(id)) out.houses.push(id);
  }
  for (const [id, plot] of Object.entries(raw.plots && typeof raw.plots === 'object' ? raw.plots : {})) {
    if (parsePropertyId(id)?.kind !== 'plot' || !plot || typeof plot !== 'object') continue;
    const design = Number.isInteger(plot.design) && plot.design >= 0 && plot.design < BUILD_PRICES.length ? plot.design : null;
    out.plots[id] = {
      boughtAt: Number.isFinite(plot.boughtAt) ? plot.boughtAt : 0,
      design,
      buildStartedAt: design !== null && Number.isFinite(plot.buildStartedAt) ? plot.buildStartedAt : null,
      buildSeconds: design !== null && Number.isFinite(plot.buildSeconds) ? plot.buildSeconds : null,
    };
  }
  return out;
}

/**
 * A character's homes and land.
 * storage: { get(): string|null, set(string) } (a character's own); wallet: { balance(): number, spend(n): {ok, reason} };
 * now(): ms. Every change is saved and told to subscribers.
 */
export function createTownPropertyStore({ storage, wallet, now = () => Date.now() } = {}) {
  let state = load();
  const listeners = new Set();
  function load() {
    try { return clean(JSON.parse(storage?.get?.() || 'null')); } catch { return clean(null); }
  }
  function commit(next) {
    state = clean(next);
    try { storage?.set?.(JSON.stringify(state)); } catch { /* storage full or blocked: the session keeps it */ }
    listeners.forEach((fn) => fn(state));
    return state;
  }
  const owns = (id) => state.houses.includes(id) || Boolean(state.plots[id]);
  function pay(amount) {
    const result = wallet?.spend?.(amount);
    return result?.ok ? { ok: true } : { ok: false, reason: result?.reason || 'Not enough Silver' };
  }

  function buyHouse(id) {
    const p = parsePropertyId(id), price = propertyPrice(id);
    if (!p || p.kind !== 'house' || price === null) return { ok: false, reason: 'That house is not for sale.' };
    if (owns(id)) return { ok: false, reason: 'You already own this house.' };
    const paid = pay(price);
    if (!paid.ok) return paid;
    commit({ ...state, houses: [...state.houses, id] });
    return { ok: true, price };
  }
  function buyPlot(id) {
    const p = parsePropertyId(id);
    if (!p || p.kind !== 'plot') return { ok: false, reason: 'That land is not for sale.' };
    if (owns(id)) return { ok: false, reason: 'You already own this plot.' };
    const paid = pay(PLOT_PRICE);
    if (!paid.ok) return paid;
    commit({ ...state, plots: { ...state.plots, [id]: { boughtAt: now(), design: null, buildStartedAt: null, buildSeconds: null } } });
    return { ok: true, price: PLOT_PRICE };
  }
  function build(id, design) {
    const plot = state.plots[id];
    if (!plot) return { ok: false, reason: 'Buy the plot before you build on it.' };
    if (plot.design !== null) return { ok: false, reason: 'A house is already going up here.' };
    if (!Number.isInteger(design) || design < 0 || design >= BUILD_PRICES.length) return { ok: false, reason: 'Choose a house design.' };
    const paid = pay(BUILD_PRICES[design]);
    if (!paid.ok) return paid;
    commit({ ...state, plots: { ...state.plots, [id]: { ...plot, design, buildStartedAt: now(), buildSeconds: BUILD_SECONDS } } });
    return { ok: true, price: BUILD_PRICES[design] };
  }

  return {
    get state() { return state; },
    owns,
    plot: (id) => state.plots[id] || null,
    progress: (id) => buildProgress(state.plots[id], now()),
    buyHouse, buyPlot, build,
    balance: () => wallet?.balance?.() ?? 0,
    /** Reload from storage (another character became active). */
    reload() { state = load(); listeners.forEach((fn) => fn(state)); return state; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
