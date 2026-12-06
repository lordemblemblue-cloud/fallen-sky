// One of the owner's monsters as a game actor: its model (from the owner's page, as written), its animation driven by
// what the game's enemy AI is doing, a death fall, and (for the large ones) its whole body as hit volumes.
import { createOwnerBestiary } from './owner/ownerBestiary.mjs';
import { createOwnerLegionUnit } from './owner/ownerPhantomLegion.mjs';
import { createOwnerLycanthrope } from './owner/ownerLycanthrope.mjs';
import { createOwnerLeviathanWyrm } from './owner/ownerLeviathanWyrm.mjs';
import { findAnimatedMeshes, mergeStaticParts, ownMaterials, meshesInOrder } from './mergeStaticParts.mjs';
import { OWNER_MONSTER_SPECIES } from './ownerMonsterRoster.mjs';
import { upgradeOwnerMonster } from './upgrade/ownerMonsterUpgrade.mjs';

/** The mini-bosses' looks (their fights: ownerMiniBosses.mjs). */
export const OWNER_MINI_BOSS_LOOKS = Object.freeze({
  lycanthrope: Object.freeze({ source: 'lycanthrope', name: 'Spirit Shadow Lycanthrope', scale: 1.35,
    modes: { idle: 'idle', move: 'stalk', attack: ['rend', 'whip', 'howl'] } }),
  wyrm: Object.freeze({ source: 'wyrm', name: 'Abyssal Leviathan Wyrm', scale: 1.5,
    modes: { idle: 'idle', move: 'idle', attack: ['barrage', 'tempest', 'finisher'] } }),
  golem: Object.freeze({ source: 'bestiary', id: 'golem', name: 'Crystalline Ice Golem', scale: 1.8,
    modes: { idle: 'idle', move: 'walk', attack: ['attack', 'roar', 'attack'] } }),
});

const EXERCISE = { step: 1 / 20, seconds: 2.4 };
const look = (species) => OWNER_MONSTER_SPECIES[species] || OWNER_MINI_BOSS_LOOKS[species] || null;
const modeList = (modes) => [...new Set([modes.idle, modes.move, ...[].concat(modes.attack)])];

/** Body volumes from a model's meshes: spheres along each mesh's longest side (local), placed by its pose now. */
export function meshVolumeSpecs(THREE, root, { minRadius = 0.12, part = 'body' } = {}) {
  const specs = [];
  const box = new THREE.Box3(), size = new THREE.Vector3(), c = new THREE.Vector3();
  for (const m of meshesInOrder(root)) {
    if (!m.visible || m.isInstancedMesh || !m.geometry?.attributes?.position || m.userData?.ownerUpgrade) continue; // the upgrade's dressing is not body
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.copy(m.geometry.boundingBox);
    box.getSize(size); box.getCenter(c);
    const dims = [size.x, size.y, size.z];
    const long = Math.max(...dims);
    const short = [...dims].sort((a, b) => a - b)[1]; // the middle size: the thickness that matters
    const r = Math.max(minRadius, short / 2);
    if (long / 2 < minRadius) continue; // a fang, a rivet: inside a bigger part anyway
    const axis = dims.indexOf(long);
    const count = Math.max(1, Math.min(6, Math.round(long / (2 * r))));
    for (let i = 0; i < count; i++) {
      const p = c.clone();
      if (count > 1) p.setComponent(axis, box.min.getComponent(axis) + r + (i * (long - 2 * r)) / (count - 1));
      specs.push({ mesh: m, local: p, r, part });
    }
  }
  return specs;
}

/** World spheres from specs, in the pose of this moment. */
export function volumesFromSpecs(THREE, specs) {
  const v = new THREE.Vector3(), s = new THREE.Vector3();
  return specs.map((spec) => {
    spec.mesh.updateWorldMatrix(true, false);
    v.copy(spec.local).applyMatrix4(spec.mesh.matrixWorld);
    s.setFromMatrixScale(spec.mesh.matrixWorld);
    return { x: v.x, y: v.y, z: v.z, r: spec.r * Math.max(s.x, s.y, s.z), part: spec.part };
  });
}

/**
 * The actor factory. One per world: the BestiaryForge textures and materials are made once and shared (each actor
 * gets its own copies of the materials, so a death fade is its own); the meshes each species never moves are merged.
 */
export function createOwnerMonsterActors(THREE, { createCanvas, upgrade: upgradeAll = true } = {}) {
  let bestiary = null;
  const getBestiary = () => (bestiary ||= createOwnerBestiary(THREE, { createCanvas }));
  const animatedBySpecies = new Map();

  // the model and a function playing one frame of one of its modes at its own clock
  function buildModel(species, holder) {
    const info = look(species);
    if (!info) throw new Error('owner monsters: unknown species ' + species);
    if (info.source === 'bestiary') {
      const b = getBestiary();
      const id = info.id || species;
      const m = b.build(id);
      holder.add(m.root);
      return { root: m.root, rig: m, play: (mode, t, onContact) => b.animate(id, m, 0, mode, t, onContact) };
    }
    if (info.source === 'legion') {
      const u = createOwnerLegionUnit(THREE, species, { scene: holder });
      return { root: u.root, rig: u, play: (mode, t) => u.frame(mode, t), effects: u.effects };
    }
    if (info.source === 'lycanthrope') {
      const ly = createOwnerLycanthrope(THREE, { scene: holder, createCanvas });
      let current = null;
      return { root: ly.root, rig: ly, play: (mode, t, _c, dt = 1 / 60) => {
        if (mode !== current) { current = mode; ly.play(mode, t); }
        ly.step(t, dt);
      } };
    }
    if (info.source === 'wyrm') {
      const wy = createOwnerLeviathanWyrm(THREE, { scene: holder });
      return { root: wy.root, rig: wy, target: wy.target, play: (mode, _t, _c, dt = 1 / 60) => { wy.play(mode); wy.step(dt); } };
    }
    throw new Error('owner monsters: no builder for ' + info.source);
  }

  /**
   * A new actor of `species` (a roster species or a mini-boss look). Returns { holder, model, materials, setMode, update,
   * die, revive, volumes() }: the holder is what the game moves and turns (the enemy's group).
   */
  function makeActor(species, { scale = 1, name = null, upgrade = upgradeAll } = {}) {
    const info = look(species);
    const holder = new THREE.Group();
    holder.name = `Owner monster ${name || info?.name || species}`;
    const model = buildModel(species, holder);
    // the upgrade (upgrade/ownerMonsterUpgrade.mjs): its dressing goes on before the static parts are merged
    const up = upgrade ? upgradeOwnerMonster(THREE, species, model, info) : null;
    const s = (info?.scale || 1) * scale;
    if (s !== 1) model.root.scale.multiplyScalar(s);
    // merge what never moves (found once per species, and per look, by playing every mode)
    const key = `${species}|${up ? 1 : 0}`;
    if (!animatedBySpecies.has(key)) {
      animatedBySpecies.set(key, findAnimatedMeshes(holder, (check) => {
        let t = 0;
        for (const mode of modeList(info.modes)) {
          for (let k = 0; k < EXERCISE.seconds / EXERCISE.step; k++) { t += EXERCISE.step; model.play(mode, t, () => {}, EXERCISE.step); if (k % 4 === 0) check(); }
        }
      }, () => model.play(info.modes.idle, EXERCISE.step, () => {}, EXERCISE.step)));
    }
    const drawCalls = mergeStaticParts(THREE, holder, animatedBySpecies.get(key));
    const materials = info.source === 'bestiary' ? ownMaterials(holder) : [...new Set(meshesInOrder(holder).flatMap((m) => [].concat(m.material)))];
    // a death fade must not touch what is see-through by design (ice crystal, glow, effects)
    const fadeMaterials = materials.filter((m) => !m.transparent);
    const baseY = model.root.position.y;
    const attackModes = [].concat(info.modes.attack);
    let mode = null, clock = 0, attackTurn = 0, deathT = 0;

    function setMode(next) {
      if (next === mode) return false;
      mode = next;
      clock = 0;
      return true;
    }
    return {
      species, info, holder, model, materials, fadeMaterials, drawCalls, upgrade: up,
      get mode() { return mode; },
      /** Play this mode now (a boss picks the attack animation for its move; encounters/dungeonBossEncounter.mjs). */
      setMode,
      /**
       * idle | move | attack | dying (the game's AI state); plays the owner's animation for it. `extra.hp`: the
       * enemy's health now (a drop is a hit the upgrade shows).
       */
      update(dt, state, onContact = () => {}, extra = null) {
        up?.pre();
        if (state === 'dying') {
          deathT = Math.min(1, deathT + dt / 0.9);
          model.root.rotation.z = deathT * 1.35;
          model.root.position.y = baseY - deathT * 0.35;
          up?.update(dt, state, extra);
          return;
        }
        if (state === 'attack' && mode !== null && !attackModes.includes(mode)) {
          setMode(attackModes[attackTurn++ % attackModes.length]);
        } else if (state !== 'attack') {
          setMode(info.modes[state] || info.modes.idle);
        } else if (mode === null) setMode(attackModes[0]);
        clock += dt;
        model.play(mode, clock, up ? () => { onContact(); up.onContact(); } : onContact, dt);
        up?.update(dt, state, extra);
      },
      /** Struck (shown by the upgrade: a recoil, sparks, its lights flare). */
      hit() { up?.hit(); },
      /** Back to life (a respawn): standing again. */
      revive() { up?.pre(); deathT = 0; model.root.rotation.z = 0; model.root.position.y = baseY; mode = null; up?.revive(); },
      dispose() {
        up?.dispose();
        holder.removeFromParent();
        // BestiaryForge shares some geometry and every texture between monsters: only this actor's own pieces go
        const own = info.source !== 'bestiary';
        holder.traverse((o) => {
          if (!o.isMesh && !o.isPoints) return;
          if (own || o.userData?.mergedParts) o.geometry?.dispose?.();
          if (own) [].concat(o.material).forEach((m) => m?.dispose?.());
        });
        if (!own) materials.forEach((m) => m.dispose());
      },
    };
  }

  return { makeActor, get bestiary() { return getBestiary(); } };
}
