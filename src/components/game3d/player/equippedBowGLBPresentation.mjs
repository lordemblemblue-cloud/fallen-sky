import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COMBAT_STATES, solveFallbackGrip } from '../weapons/playerWeaponRuntime.js';

// Only a reviewed local GLB can enter the gameplay weapon presentation. The
// equipment store and weapon identity remain authoritative; visuals grant no stats.
const LOCAL_BOW = /^\/game3d\/test-gear\/[a-z0-9-]+\.glb$/i;
const norm = name => String(name || '').toLowerCase().replace(/^mixamorig/, '').replace(/[^a-z0-9]/g, '');

function findHand(player) {
  const names = ['LeftHand', 'hand_l', 'Bip01_L_Hand', 'LeftHandSocket'].map(norm);
  const found = [];
  player?.traverse(node => { if (names.includes(norm(node.name))) found.push(node); });
  return names.map(name => found.find(node => node.isBone && norm(node.name) === name)).find(Boolean)
    || names.map(name => found.find(node => norm(node.name) === name)).find(Boolean) || null;
}

function handAlreadyHasWeapon(hand) {
  let found = false;
  hand?.traverse(node => {
    if (found || node.isBone || node.isSkinnedMesh) return;
    for (let p = node; p && p !== hand; p = p.parent) {
      if (p.userData?.axeHeldBowGLB) return;
    }
    if (!node.userData?.isWeapon && !/weapon|sword|blade|bow|staff|rifle/i.test(node.name)) return;
    node.traverse(child => { if (child.isMesh && !child.isSkinnedMesh) found = true; });
  });
  return found;
}

function disposeRoot(root) {
  if (!root) return;
  root.removeFromParent();
  root.traverse(obj => {
    obj.geometry?.dispose?.();
    const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    materials.forEach(material => material.dispose?.());
  });
}

/**
 * Display the actual owned GLB training bow beside the left hand when drawn.
 * Safe for Adam/Eve rigs with or without a usable left-hand socket.
 * The GLB is not equipped by rendering it: switching and skill rules continue
 * through the canonical AXE inventory transaction and active weapon identity.
 */
export function createEquippedBowGLBPresentation({ player, bodyHeight = 1.7 } = {}) {
  const hand = findHand(player);
  // Use the same bow-frame grip solve as the pack weapon runtime. Keeping this
  // transform local to the animated hand makes the bow follow wrist roll/yaw in
  // each authored attack pose instead of forcing it back to the actor's facing.
  const solvedGrip = solveFallbackGrip(player, {
    hand: 'left', class: 'bow', handleRadius: 0.02,
  }, ['carry', 'combat'], bodyHeight);
  const gripTransforms = solvedGrip?.grips || null;
  // On rigs without a solved grip, calibrate the legacy wrist-centered pose
  // once. Retain that local matrix instead of cancelling the animated hand's
  // rotation every frame. The hand remains the sole parent transform.
  let fallbackLocal = null;
  if (hand && !gripTransforms) {
    player.updateWorldMatrix(true, true);
    if (Math.abs(hand.matrixWorld.determinant()) >= 1e-12) {
      const position = hand.getWorldPosition(new THREE.Vector3());
      const up = new THREE.Vector3(0, 1, 0);
      const forward = new THREE.Vector3(0, 0, 1)
        .applyQuaternion(player.getWorldQuaternion(new THREE.Quaternion())).setY(0);
      if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1);
      forward.normalize();
      const right = up.clone().cross(forward).normalize();
      const rotation = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(right, up, forward),
      );
      const world = new THREE.Matrix4().compose(position, rotation, new THREE.Vector3(1, 1, 1));
      fallbackLocal = hand.matrixWorld.clone().invert().multiply(world);
    }
  }
  let root = null, activeId = null, request = 0, disposed = false;
  const clear = () => {
    request += 1;
    if (root) disposeRoot(root);
    root = null;
    activeId = null;
  };
  const update = ({ item, mounted = false, state = null, aiming = false } = {}) => {
    const url = item?.modelUrl;
    const eligible = !disposed && !mounted && hand && item?.equipped === true
      && (item?.masteryWeaponId === 'bow' || /bow/i.test(item?.name || ''))
      && typeof url === 'string' && LOCAL_BOW.test(url);
    if (!eligible) {
      if (activeId || root) clear();
      return;
    }
    const id = item.instanceId || item.id;
    if (!id || handAlreadyHasWeapon(hand)) {
      if (activeId || root) clear();
      return;
    }
    if (id !== activeId) {
      clear();
      activeId = id;
      const token = ++request;
      new GLTFLoader().load(url, gltf => {
        const candidate = gltf.scene || gltf.scenes?.[0] || null;
        if (!candidate) { if (request === token) activeId = null; return; }
        if (disposed || request !== token || activeId !== id) {
          disposeRoot(candidate);
          return;
        }
        root = candidate;
        root.name = 'AXE_Equipped_Training_Bow';
        root.userData.axeHeldBowGLB = true;
        root.userData.isWeapon = true;
        root.matrixAutoUpdate = true;
        if (fallbackLocal) {
          root.matrixAutoUpdate = false;
          root.matrix.copy(fallbackLocal);
          root.matrixWorldNeedsUpdate = true;
        }
        root.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
        hand.add(root);
      }, undefined, () => {
        // Keep weapon stats and skill availability unchanged if only art fails.
        if (request === token) activeId = null;
      });
    }
    if (!root) return;
    const stance = aiming || COMBAT_STATES.has(state) ? 'combat' : 'carry';
    const grip = gripTransforms?.[stance] || gripTransforms?.combat;
    if (grip) {
      root.matrixAutoUpdate = true;
      root.position.fromArray(grip.position);
      root.quaternion.fromArray(grip.quaternion);
      root.scale.setScalar(grip.scale || 1);
      return;
    }

    // The calibrated fallback is hand-local and needs no per-frame orientation override.
  };
  return { supported: !!hand, update, dispose: () => { disposed = true; clear(); } };
}
