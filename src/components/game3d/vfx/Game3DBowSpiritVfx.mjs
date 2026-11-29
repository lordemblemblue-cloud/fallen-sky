// The bow's spirit manifestations (owner 2026-11-28; docs/game3d/BOW_SPIRIT_20261128.md): "a spiritual version of
// yourself" appearing on a new side for each shot. A spirit is the hero's own body drawn again at its spot, posed as the
// hero is posed now (or as at the last arrow's release) and turned to face the target, in the blink dodge's ink-and-glass
// afterimage material (vfx/Game3DBlinkDodgeVfx.mjs): jade and azurite over ink with a glass glint, the owner's Jade with
// the blue and white of the cutting wind.
//
// Like the blink's afterimage it costs no copy of the body: each ghost shares its mesh's geometry and is bound to a
// skeleton of its own, whose bone matrices are the hero's moved to the spirit's spot. A spirit has `slots` places (the
// finisher shows them all at once). Ghosts are made when the hero is bound and drawn unseen a few times then, so their
// shaders exist before the first shot. Nothing here touches movement, combat or the network.
import * as THREE from 'three';
import {
  BLINK_DODGE_VFX, loadBlinkDodgeAssets, createBlinkAfterimageMaterial, isBlinkGhostable,
} from './Game3DBlinkDodgeVfx.mjs';
import { disposeNodeTwin } from '../../../lib/webgpuMaterialTwins.js';

export const BOW_SPIRIT_VFX = Object.freeze({
  slots: 3, // the standard sequence's three spirits, all shown by the finisher
  warmDraws: 6, // unseen draws a new ghost gets, so its shader is built before it is needed
  resyncSeconds: 1, // how often the ghosts are matched to what the hero wears now (while none shows)
  bodyHeight: 1.7,
  strength: 0.9,
});

const noRaycast = () => {};
const UP = new THREE.Vector3(0, 1, 0);
// drawn now: every node from the mesh up to (not counting) the hero is visible; the hero's own `visible` is the world's
const isShown = (o, root) => { for (let p = o; p && p !== root; p = p.parent) if (p.visible === false) return false; return true; };
const isUnder = (o, root) => { for (let p = o; p; p = p.parent) if (p === root) return true; return false; };

/**
 * createBowSpiritVfx({ scene }) ->
 *   ready                         resolves true once the ink assets are in (false: no spirits, the attack still works)
 *   bind(source) / release(source)    the hero's body: its spirits' ghosts are made, or dropped
 *   show(slot, { at, face, travel, seconds, pose })   spirit `slot` appears at `at` (its feet), facing `face`, fading
 *                                 in over `seconds`; pose 'live' (as the hero moves now) or 'captured' (capturePose())
 *   dissolve(slot, seconds)       it lets go; dissolveAll(seconds)
 *   capturePose()                 keeps the hero's pose now (an arrow's release) for 'captured' spirits
 *   hideAll(), update(dt), describe(), dispose()
 * options.loadAssets (tests), options.random (the ink's seeds).
 */
export function createBowSpiritVfx({ scene, slots = BOW_SPIRIT_VFX.slots, loadAssets = loadBlinkDodgeAssets,
  palette = BLINK_DODGE_VFX.palette, random = Math.random } = {}) {
  const root = new THREE.Group();
  root.name = 'AXE_BowSpiritVfx';
  scene?.add(root);
  let assets = null;
  let disposed = false;
  let source = null; // the bound hero
  let spirits = []; // per slot: { material, ghosts: Map(src -> ghost), skeletons: Map(src skeleton -> own), state }
  let captured = null; // { matrices: Map(src skeleton -> Float32Array), world: Map(src mesh -> Matrix4), position, yaw }
  let resync = 0;
  const offset = new THREE.Matrix4();
  const rot = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const undo = new THREE.Matrix4();
  const forward = new THREE.Vector3();

  const warmUp = (ghost, spirit) => {
    ghost.userData.spiritWarm = BOW_SPIRIT_VFX.warmDraws;
    ghost.visible = true;
    ghost.onBeforeRender = () => {
      if (!(ghost.userData.spiritWarm > 0)) return;
      ghost.userData.spiritWarm -= 1;
      if (ghost.userData.spiritWarm === 0 && !spirit.state.shown) ghost.visible = false;
    };
  };
  const addGhost = (spirit, src) => {
    let ghost;
    if (src.isSkinnedMesh && src.skeleton) {
      ghost = new THREE.SkinnedMesh(src.geometry, spirit.material);
      let own = spirit.skeletons.get(src.skeleton);
      if (!own) {
        // the same bones (for their count) and inverses; its matrices are written by update(), never by the renderer
        own = new THREE.Skeleton(src.skeleton.bones, src.skeleton.boneInverses);
        own.update = () => {};
        spirit.skeletons.set(src.skeleton, own);
      }
      ghost.bindMode = src.bindMode;
      ghost.bind(own, src.bindMatrix);
      ghost.userData.spiritSkeleton = src.skeleton;
    } else {
      ghost = new THREE.Mesh(src.geometry, spirit.material);
    }
    ghost.name = 'AXE_BowSpirit';
    ghost.matrixAutoUpdate = false;
    ghost.frustumCulled = false; // a moved pose: its bounds are not the skeleton's
    ghost.castShadow = false;
    ghost.receiveShadow = false;
    ghost.raycast = noRaycast; // never a target, a collider or a camera blocker
    warmUp(ghost, spirit);
    root.add(ghost);
    spirit.ghosts.set(src, ghost);
  };
  const removeGhost = (spirit, src) => {
    const ghost = spirit.ghosts.get(src);
    if (!ghost) return;
    root.remove(ghost);
    ghost.onBeforeRender = noRaycast;
    spirit.ghosts.delete(src);
    const skeleton = ghost.userData.spiritSkeleton;
    if (skeleton && ![...spirit.ghosts.values()].some((g) => g.userData.spiritSkeleton === skeleton)) {
      spirit.skeletons.get(skeleton)?.dispose();
      spirit.skeletons.delete(skeleton);
    }
  };
  // the ghosts follow the meshes the body shows now (armour, a weapon drawn, hair changed)
  const sync = (spirit) => {
    if (!source) return;
    const walk = (o) => {
      if (o !== source && o.visible === false) return;
      if (isBlinkGhostable(o)) {
        const ghost = spirit.ghosts.get(o);
        if (!ghost) addGhost(spirit, o);
        else if (ghost.geometry !== o.geometry || !!ghost.isSkinnedMesh !== !!(o.isSkinnedMesh && o.skeleton)
          || (ghost.isSkinnedMesh && ghost.userData.spiritSkeleton !== o.skeleton)) { removeGhost(spirit, o); addGhost(spirit, o); }
      }
      for (const child of o.children) walk(child);
    };
    walk(source);
    for (const src of [...spirit.ghosts.keys()]) if (!isUnder(src, source)) removeGhost(spirit, src);
  };
  const makeSlot = () => {
    if (!assets || !source || disposed) return null;
      const material = createBlinkAfterimageMaterial(assets.inkTexture, palette);
      material.uniforms.uStrength.value = BOW_SPIRIT_VFX.strength;
      const spirit = { material, ghosts: new Map(), skeletons: new Map(),
        state: { shown: false, live: true, at: new THREE.Vector3(), yaw: 0, fade: 1, from: 1, to: 1, seconds: 0, age: 0 } };
      spirits.push(spirit);
      sync(spirit);
      return spirit;
  };
  const makeSpirits = () => { for (let i = 0; i < slots; i++) makeSlot(); };
  const dropSpirits = () => {
    for (const spirit of spirits) {
      for (const src of [...spirit.ghosts.keys()]) removeGhost(spirit, src);
      for (const own of spirit.skeletons.values()) own.dispose();
      spirit.skeletons.clear();
      disposeNodeTwin(spirit.material);
      spirit.material.dispose();
    }
    spirits = [];
  };

  const ready = Promise.resolve().then(() => loadAssets()).then((loaded) => {
    if (disposed) { loaded?.trailGeometry?.dispose?.(); loaded?.inkTexture?.dispose?.(); return false; }
    assets = loaded;
    makeSpirits();
    return true;
  }).catch((error) => {
    if (!disposed) globalThis.console?.warn('[bow spirits] effect assets unavailable; the attack works without them', error);
    return false;
  });

  const sourceYaw = () => {
    source.getWorldDirection(forward);
    return Math.atan2(forward.x, forward.z);
  };
  // the hero's pose, moved: the hero's feet to `at`, turned by (spirit yaw - hero yaw) about them
  const placeMatrix = (state, fromPosition, fromYaw) => {
    rot.makeRotationAxis(UP, state.yaw - fromYaw);
    offset.makeTranslation(state.at.x, state.at.y, state.at.z).multiply(rot)
      .multiply(tmp.makeTranslation(-fromPosition.x, -fromPosition.y, -fromPosition.z));
    return offset;
  };
  const poseSpirit = (spirit) => {
    const { state } = spirit;
    const live = state.live || !captured;
    const from = live ? source.position : captured.position;
    const m = placeMatrix(state, from, live ? sourceYaw() : captured.yaw);
    for (const [src, own] of spirit.skeletons) {
      const matrices = live ? src.boneMatrices : captured.matrices.get(src);
      if (!matrices) continue;
      const count = Math.min(own.bones.length, matrices.length / 16);
      for (let b = 0; b < count; b++) {
        tmp.fromArray(matrices, b * 16).premultiply(m);
        tmp.toArray(own.boneMatrices, b * 16);
      }
      if (own.boneTexture) own.boneTexture.needsUpdate = true;
    }
    for (const [src, ghost] of spirit.ghosts) {
      const shown = isShown(src, source) && isBlinkGhostable(src);
      ghost.visible = shown || ghost.userData.spiritWarm > 0;
      if (!shown) continue;
      if (ghost.isSkinnedMesh) {
        ghost.bindMatrix.copy(src.bindMatrix);
        // attached (the usual): the moved bone matrices are the world pose, so the ghost itself stays at the origin.
        // detached: the shader applies the mesh's own matrix after the bones (world = matrix · bindInverse · bones ·
        // bind), and the bones are moved already, so the matrix is m · source · bindInverse · m⁻¹ · bind: m once.
        if (src.bindMode === THREE.DetachedBindMode) {
          undo.copy(m).invert();
          ghost.matrix.multiplyMatrices(m, live ? src.matrixWorld : (captured.world.get(src) || src.matrixWorld))
            .multiply(tmp.copy(src.bindMatrix).invert()).multiply(undo).multiply(src.bindMatrix);
        } else ghost.matrix.identity();
      } else {
        ghost.matrix.multiplyMatrices(m, live ? src.matrixWorld : (captured.world.get(src) || src.matrixWorld));
      }
      ghost.matrixWorldNeedsUpdate = true;
      const weights = src.morphTargetInfluences;
      if (weights && ghost.morphTargetInfluences) for (let i = 0; i < weights.length; i++) ghost.morphTargetInfluences[i] = weights[i];
    }
  };

  const show = (slot, { at, face = null, travel = null, seconds = 0.15, pose = 'live' } = {}) => {
    const spirit = spirits[slot];
    if (!spirit || !source || !at) return false;
    const { state } = spirit;
    state.at.set(Number(at.x) || 0, Number(at.y) || 0, Number(at.z) || 0);
    state.yaw = face ? Math.atan2((face.x ?? 0) - state.at.x, (face.z ?? 0) - state.at.z) : sourceYaw();
    state.live = pose !== 'captured';
    state.avatar = false;
    state.shown = true;
    state.from = state.fade;
    state.to = 0;
    state.seconds = Math.max(0, Number(seconds) || 0);
    state.age = 0;
    const u = spirit.material.uniforms;
    u.uOrigin.value.copy(state.at);
    const dx = travel?.x ?? 0, dz = travel?.z ?? 0, reach = Math.hypot(dx, dz);
    if (reach > 1e-6) u.uTravel.value.set(dx / reach, dz / reach); else u.uTravel.value.set(0, 0);
    u.uHeight.value = BOW_SPIRIT_VFX.bodyHeight;
    u.uSeed.value = random();
    spirit.material.uniformsNeedUpdate = true;
    source.updateMatrixWorld(true);
    for (const src of spirit.skeletons.keys()) src.update();
    poseSpirit(spirit);
    return true;
  };
  const dissolve = (slot, seconds = 0.08) => {
    const spirit = spirits[slot];
    if (!spirit || !spirit.state.shown) return false;
    const { state } = spirit;
    state.from = state.fade;
    state.to = 1;
    state.seconds = Math.max(0, Number(seconds) || 0);
    state.age = 0;
    return true;
  };
  const hide = (spirit) => {
    spirit.state.shown = false;
    spirit.state.fade = 1;
    spirit.material.uniforms.uFade.value = 1;
    for (const ghost of spirit.ghosts.values()) ghost.visible = ghost.userData.spiritWarm > 0;
  };

  const capturePose = () => {
    if (!source || !spirits.length) return false;
    source.updateMatrixWorld(true);
    const matrices = new Map();
    const world = new Map();
    for (const src of spirits[0].skeletons.keys()) { src.update(); matrices.set(src, src.boneMatrices.slice()); }
    for (const src of spirits[0].ghosts.keys()) world.set(src, src.matrixWorld.clone());
    captured = { matrices, world, position: source.position.clone(), yaw: sourceYaw() };
    return true;
  };

  const update = (dt) => {
    if (disposed || !source) return;
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    const showing = spirits.filter((s) => s.state.shown);
    if (showing.length) {
      source.updateMatrixWorld(true);
      if (showing.some((s) => s.state.live) && spirits[0]) for (const src of spirits[0].skeletons.keys()) src.update();
    }
    for (const spirit of showing) {
      const { state } = spirit;
      state.age += step;
      const t = state.seconds > 0 ? Math.min(1, state.age / state.seconds) : 1;
      state.fade = state.from + (state.to - state.from) * t;
      spirit.material.uniforms.uFade.value = state.fade;
      // Subtle deterministic pulse; never flash the entire screen or fully lose the silhouette.
      spirit.material.uniforms.uStrength.value = state.avatar ? BOW_SPIRIT_VFX.strength * (0.84 + 0.16 * Math.sin(state.age * 16) ** 2) : BOW_SPIRIT_VFX.strength;
      spirit.material.uniformsNeedUpdate = true;
      if (state.to === 1 && t >= 1) { hide(spirit); continue; }
      poseSpirit(spirit);
    }
    resync += step;
    if (resync >= BOW_SPIRIT_VFX.resyncSeconds) {
      resync = 0;
      if (!showing.length) for (const spirit of spirits) sync(spirit);
    }
  };

  return {
    ready,
    bind(next) {
      if (next === source) return;
      dropSpirits();
      captured = null;
      source = next || null;
      makeSpirits();
    },
    release(old) { if (old && old === source) { dropSpirits(); source = null; captured = null; } },
    show,
    // A reserved extra slot is allocated only when requested, never replaces the three volley spirits.
    showAvatar({ at, seconds = 0.08 } = {}) {
      const spirit = spirits[slots] || (spirits.length === slots ? makeSlot() : null);
      if (!spirit) return false;
      sync(spirit);
      if (!spirit.ghosts.size) return false;
      if (!spirit.state.shown || spirit.state.to === 1) {
        if (!show(slots, { at, seconds, pose: 'live' })) return false;
        spirit.state.avatar = true;
      }
      return true;
    },
    moveAvatar(at, face = null) {
      const spirit = spirits[slots];
      if (!spirit?.state.shown || !source || !at) return false;
      spirit.state.at.set(at.x, at.y, at.z);
      // Match the live root yaw to preserve the spin; stationary avatar can face its own target.
      spirit.state.yaw = face ? Math.atan2(face.x-at.x, face.z-at.z) : sourceYaw();
      spirit.material.uniforms.uOrigin.value.copy(spirit.state.at);
      return true;
    },
    endAvatar(seconds = 0) {
      const spirit = spirits[slots];
      if (!spirit) return;
      if (seconds > 0) dissolve(slots, seconds); else hide(spirit);
    },
    dissolve,
    dissolveAll(seconds = 0.08) { spirits.forEach((_, i) => dissolve(i, seconds)); },
    capturePose,
    hideAll() { spirits.forEach(hide); },
    update,
    describe() {
      const shown = spirits.filter((s) => s.state.shown);
      return { ready: !!assets, bound: !!source, slots: spirits.length, shown: shown.length,
        ghosts: spirits.reduce((n, s) => n + s.ghosts.size, 0),
        spirits: shown.map((s) => ({ at: { x: s.state.at.x, y: s.state.at.y, z: s.state.at.z }, fade: s.state.fade, live: s.state.live })) };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      dropSpirits();
      source = null;
      captured = null;
      assets?.trailGeometry?.dispose?.();
      assets?.inkTexture?.dispose?.();
      assets = null;
      root.parent?.remove(root);
    },
  };
}
