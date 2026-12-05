// The owner's four fish in the atlas water (owner, 2026-12-05: "integrate these fishes ... in the body of water").
//
// Where: schools of 3-6 at points with at least FISH_SCHOOLS.minDepth of water (the water is 1.5 times as deep since
// the same day: atlasWaterDepth.mjs). Koi in the fresh water (rivers, lakes, the lagoon, the marsh); Emperor Angelfish
// and Regal Lionfish in the sea; Bluefin Tuna in the deep sea. The same places on every client.
// How: each school swims a slow loop at mid depth, each fish playing the owner's own swim (fish/owner/ownerFish.mjs:
// the spine wave and the fins). A swimmer coming close scatters them (the page's Burst Dart) for a few seconds.
// Cost: only schools within activeRadius exist; at most maxFish at once; a fish further than animateRadius from the
// player keeps its pose (it is under the water, far away); a species' materials are shared; the parts of a fish that
// never move on their own are merged (monsters/mergeStaticParts.mjs); no normals are rebuilt (flat shading).
import { createOwnerFish } from './owner/ownerFish.mjs';
import { findAnimatedMeshes, mergeStaticParts, meshesInOrder } from '../monsters/mergeStaticParts.mjs';
import { waterLevelAt } from '../worlds/fallenSkyAtlas/landscaping/atlasBiomeLandscape.mjs';

/** The atlas's water at a point: { surface, bed } where the ground is under its water line, else null. */
export function atlasWaterAt(world) {
  const waterY = Number.isFinite(world?.waterMesh?.position?.y) ? world.waterMesh.position.y : -0.35;
  return (x, z) => {
    const surface = waterLevelAt(x, z, waterY), bed = world?.getTerrainHeight?.(x, z);
    return Number.isFinite(bed) && bed < surface ? { surface, bed } : null;
  };
}

export const FISH_SPECIES = Object.freeze({
  koi: Object.freeze({ name: 'Emperor Kohaku Koi', water: 'fresh', scale: 0.24, minDepth: 2.2, school: [3, 5], speed: 0.9 }),
  angelfish: Object.freeze({ name: 'Emperor Angelfish', water: 'sea', scale: 0.2, minDepth: 2.5, school: [3, 6], speed: 0.8 }),
  lionfish: Object.freeze({ name: 'Regal Zebra Lionfish', water: 'sea', scale: 0.2, minDepth: 2.5, school: [2, 4], speed: 0.55 }),
  tuna: Object.freeze({ name: 'Pacific Bluefin Tuna', water: 'deep', scale: 0.42, minDepth: 6, school: [3, 5], speed: 2.2 }),
});

export const FISH_SCHOOLS = Object.freeze({
  seed: 0xf15b,
  step: 36, // candidate grid (m)
  spacing: 70, // between two schools
  maxSchools: 60,
  minDepth: 2.2,
  seaX: 740, // east of this is the sea
  activeRadius: 110,
  releaseRadius: 150,
  maxFish: 28,
  animateRadius: 45,
  checkInterval: 0.5,
  loopRadius: [5, 11], // a school's loop (m)
  scatterRadius: 6, // a swimmer this close scatters them
  scatterSeconds: 3.5,
});

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The schools, the same everywhere: [{ id, species, count, center:{x,z}, surface, bed, loop }]. `waterAt(x, z)`:
 * { surface, bed } or null where there is no water (the caller reads the atlas: its water level and ground).
 */
export function planFishSchools({ waterAt, half = 960, cfg = FISH_SCHOOLS } = {}) {
  if (typeof waterAt !== 'function') return [];
  const rand = rng(cfg.seed);
  const candidates = [];
  for (let x = -half; x <= half; x += cfg.step) {
    for (let z = -half; z <= half; z += cfg.step) {
      const cx = x + (rand() - 0.5) * cfg.step * 0.7, cz = z + (rand() - 0.5) * cfg.step * 0.7;
      const w = waterAt(cx, cz);
      if (!w || !(w.surface - w.bed >= cfg.minDepth)) continue;
      const depth = w.surface - w.bed;
      const sea = cx > cfg.seaX;
      const kinds = sea ? (depth >= FISH_SPECIES.tuna.minDepth ? ['tuna', 'angelfish', 'lionfish'] : ['angelfish', 'lionfish']) : ['koi'];
      candidates.push({ x: cx, z: cz, ...w, depth, kinds, key: rand() });
    }
  }
  candidates.sort((a, b) => a.key - b.key);
  const picked = [];
  for (const c of candidates) {
    if (picked.length >= cfg.maxSchools) break;
    if (picked.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < cfg.spacing)) continue;
    picked.push(c);
  }
  return picked.map((c, i) => {
    const species = c.kinds[Math.floor(rand() * c.kinds.length)];
    const def = FISH_SPECIES[species];
    const count = def.school[0] + Math.floor(rand() * (def.school[1] - def.school[0] + 1));
    const loop = cfg.loopRadius[0] + rand() * (cfg.loopRadius[1] - cfg.loopRadius[0]);
    return Object.freeze({ id: `fish_school_${String(i + 1).padStart(2, '0')}`, species, count,
      center: Object.freeze({ x: Math.round(c.x * 10) / 10, z: Math.round(c.z * 10) / 10 }),
      surface: c.surface, bed: c.bed, loop, phase: rand() * Math.PI * 2, turn: rand() < 0.5 ? 1 : -1 });
  });
}

/**
 * `scene`: where the fish swim. `waterAt(x, z)`: see planFishSchools. update(dt, player) each frame, player = {x, y, z}.
 */
export function createFishSchools({ THREE, scene, waterAt, schools = null, cfg = FISH_SCHOOLS, isSuppressed = () => false } = {}) {
  const plan = schools || planFishSchools({ waterAt, cfg });
  const owner = createOwnerFish(THREE);
  const animatedBySpecies = new Map();
  const sharedMaterials = new Map(); // species -> materials of the first fish, in traversal order
  const active = new Map(); // id -> { school, fish: [{ fish, holder, offset, depthFrac, lane }], scatter, mode }
  let elapsed = 0, check = cfg.checkInterval, disposed = false;

  function makeFish(species) {
    const def = FISH_SPECIES[species];
    const fish = owner.build(species);
    const holder = new THREE.Group();
    holder.name = `Fish ${def.name}`;
    fish.root.scale.setScalar(def.scale);
    holder.add(fish.root);
    if (!animatedBySpecies.has(species)) {
      animatedBySpecies.set(species, findAnimatedMeshes(holder, (check) => {
        let t = 0;
        for (const mode of ['cruise', 'dart', 'hover']) for (let k = 0; k < 24; k++) { t += 0.05; owner.swim(fish, 0.05, t, mode); if (k % 4 === 0) check(); }
      }, () => owner.swim(fish, 0.05, 0.05, 'cruise')));
    }
    mergeStaticParts(THREE, holder, animatedBySpecies.get(species));
    // the species' materials, shared by every fish of it (the page makes new ones for each fish)
    const meshes = meshesInOrder(holder);
    if (!sharedMaterials.has(species)) sharedMaterials.set(species, meshes.map((m) => m.material));
    else {
      const mats = sharedMaterials.get(species);
      meshes.forEach((m, i) => { if (mats[i] && mats[i] !== m.material) { m.material.dispose?.(); m.material = mats[i]; } });
    }
    holder.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return { fish, holder };
  }

  function activate(school) {
    const rand = rng(Number.parseInt(school.id.slice(-2), 10) * 7919 + 13);
    const entries = [];
    for (let i = 0; i < school.count; i++) {
      const { fish, holder } = makeFish(school.species);
      scene.add(holder);
      entries.push({ fish, holder, lane: (i / school.count) * Math.PI * 2, offset: (rand() - 0.5) * 2.2,
        depthFrac: 0.3 + rand() * 0.4, clock: rand() * 10 });
    }
    const rec = { school, fish: entries, scatter: 0, away: { x: 0, z: 0 } };
    active.set(school.id, rec);
    return rec;
  }

  function release(rec) {
    for (const e of rec.fish) {
      e.holder.removeFromParent();
      e.holder.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); }); // each fish's own geometry; the materials are shared
    }
    active.delete(rec.school.id);
  }

  function update(dt, player) {
    if (disposed) return;
    const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
    elapsed += step;
    check += step;
    if (player && check >= cfg.checkInterval) {
      check = 0;
      // none while only a dragon's arena or a cave is loaded
      if (isSuppressed()) { for (const rec of [...active.values()]) release(rec); return; }
      for (const rec of [...active.values()]) {
        if (Math.hypot(rec.school.center.x - player.x, rec.school.center.z - player.z) > cfg.releaseRadius) release(rec);
      }
      let count = [...active.values()].reduce((n, r) => n + r.fish.length, 0);
      const near = plan.filter((s) => !active.has(s.id))
        .map((s) => ({ s, d: Math.hypot(s.center.x - player.x, s.center.z - player.z) }))
        .filter(({ d }) => d <= cfg.activeRadius).sort((a, b) => a.d - b.d);
      for (const { s } of near) {
        if (count + s.count > cfg.maxFish) break;
        activate(s); count += s.count;
        break; // one school per check: the building is spread over frames
      }
    }
    for (const rec of active.values()) {
      const { school } = rec;
      const def = FISH_SPECIES[school.species];
      // a swimmer close by scatters the school away from them for a while
      if (player) {
        const d = Math.hypot(school.center.x + rec.away.x - player.x, school.center.z + rec.away.z - player.z);
        if (d < cfg.scatterRadius + school.loop && Number.isFinite(player.y) && player.y < school.surface + 0.5 && rec.scatter <= 0) {
          rec.scatter = cfg.scatterSeconds;
          const ax = school.center.x - player.x, az = school.center.z - player.z, len = Math.hypot(ax, az) || 1;
          rec.away = { x: (ax / len) * 9, z: (az / len) * 9 };
        }
      }
      rec.scatter = Math.max(0, rec.scatter - step);
      const darting = rec.scatter > 0;
      if (!darting) { rec.away.x *= 1 - Math.min(1, step * 0.4); rec.away.z *= 1 - Math.min(1, step * 0.4); }
      const speed = def.speed * (darting ? 2.6 : 1);
      const cx = school.center.x + rec.away.x, cz = school.center.z + rec.away.z;
      const farFromPlayer = !player || Math.hypot(cx - player.x, cz - player.z) > cfg.animateRadius;
      for (const e of rec.fish) {
        e.clock += step;
        const a = school.phase + school.turn * (elapsed * speed) / school.loop + e.lane;
        const r = school.loop + e.offset;
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        const top = school.surface - 1.0, bottom = school.bed + 0.8;
        const y = bottom + (top - bottom) * e.depthFrac + Math.sin(e.clock * 0.7) * 0.25;
        e.holder.position.set(x, y, z);
        // facing along the loop (the fish's nose is +Z)
        const tx = -Math.sin(a) * school.turn, tz = Math.cos(a) * school.turn;
        e.holder.rotation.y = Math.atan2(tx, tz);
        if (!farFromPlayer) owner.swim(e.fish, step, e.clock, darting ? 'dart' : 'cruise');
      }
    }
  }

  return {
    plan, update,
    get active() { return [...active.values()].map((r) => ({ id: r.school.id, species: r.school.species, fish: r.fish.length })); },
    releaseAll() { for (const rec of [...active.values()]) release(rec); },
    dispose() {
      if (disposed) return;
      for (const rec of [...active.values()]) release(rec);
      for (const mats of sharedMaterials.values()) mats.forEach((m) => m?.dispose?.());
      disposed = true;
    },
  };
}
