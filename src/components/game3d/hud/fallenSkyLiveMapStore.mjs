// Read-only map dots for what GameWorld3D is already simulating in a Fallen Sky place (the atlas, its sky lands and
// cave, the vortex dungeons and the raids): living monsters, quest NPCs, and the player's height (the map of a sky land
// or the cave is chosen by it). Not a spawner, not a reward, not server authority. Like WolfveilLiveMapStore.mjs.

let snapshot = Object.freeze({ region: null, player: null, enemies: [], npcs: [], updatedAt: 0 });
const listeners = new Set();

const finite = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const actor = (entry, fallbackName) => {
  const x = finite(entry?.x), z = finite(entry?.z);
  if (x === null || z === null || entry?.alive === false) return null;
  return Object.freeze({
    id: String(entry?.id ?? 'unknown').slice(0, 96),
    name: typeof entry?.name === 'string' ? entry.name.slice(0, 80) : fallbackName,
    x, z, y: finite(entry?.y),
    level: finite(entry?.level),
    tier: typeof entry?.tier === 'string' ? entry.tier.slice(0, 24) : 'normal',
  });
};

export function getFallenSkyLiveMap() { return snapshot; }

export function subscribeFallenSkyLiveMap(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  listener(snapshot);
  return () => listeners.delete(listener);
}

export function publishFallenSkyLiveMap({ region = null, player = null, enemies = [], npcs = [] } = {}) {
  const px = finite(player?.x), py = finite(player?.y), pz = finite(player?.z);
  snapshot = Object.freeze({
    region: typeof region === 'string' ? region : null,
    player: px === null || pz === null ? null : Object.freeze({ x: px, y: py, z: pz }),
    enemies: Object.freeze((Array.isArray(enemies) ? enemies : []).slice(0, 160).map((e) => actor(e, 'Monster')).filter(Boolean)),
    npcs: Object.freeze((Array.isArray(npcs) ? npcs : []).slice(0, 40).map((n) => actor(n, 'NPC')).filter(Boolean)),
    updatedAt: Date.now(),
  });
  listeners.forEach((fn) => fn(snapshot));
}

export function clearFallenSkyLiveMap() { publishFallenSkyLiveMap(); }
