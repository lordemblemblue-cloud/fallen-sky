import * as THREE from 'three';
import { createAetherWingVisual } from './aetherWingVisual.mjs';

// Aether-Wing is the sole glider appearance for local and remote heroes. Presentation only.
// No old mesh is allocated, even when the detailed visual is unavailable.
export const gliderTriangleCount = (root) => {
  let n = 0;
  root.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return n;
};

const hands = new WeakMap();
function handBones(model) {
  if (!hands.has(model)) {
    let left = null, right = null;
    model.traverse((o) => {
      if (!o.isBone) return;
      if (!left && /LeftHand$/.test(o.name)) left = o;
      if (!right && /RightHand$/.test(o.name)) right = o;
    });
    hands.set(model, left && right ? [left, right] : null);
  }
  return hands.get(model);
}

/**
 * A glider for one actor. update({ open, model, bank, dt }) each frame after the actor's animation: it unfolds while
 * open, sits between the actor's hands (or above the head if the rig has none), turns with the actor and banks.
 */
export function createGliderProp(scene, { unfoldSeconds = 0.25, visualFactory = createAetherWingVisual } = {}) {
  const root = new THREE.Group();
  root.name = 'Game3D_GliderProp';
  root.userData = { decorativeOnly: true, nonCollider: true };
  root.visible = false;
  scene?.add(root);
  let unfold = 0;
  // Lazy creation keeps idle actors cheap. Retry only on the next deployment.
  let visual = null, attempted = false;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), yaw = new THREE.Quaternion(), roll = new THREE.Quaternion();
  const headOffset = new THREE.Vector3(0, 2.1, 0);
  const forward = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), fwdAxis = new THREE.Vector3(0, 0, 1);
  return {
    root,
    update({ open = false, model = null, bank = 0, dt = 0 } = {}) {
      const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
      unfold = open ? Math.min(1, unfold + step / unfoldSeconds) : Math.max(0, unfold - step / (unfoldSeconds * 0.8));
      if (!open) attempted = false;
      if (open && model && !visual && !attempted) {
        attempted = true;
        try {
          const candidate = visualFactory();
          root.add(candidate.root);
          visual = candidate;
        } catch {
          // Never show the retired glider. Flight mechanics continue independently.
          visual = null;
        }
      }
      root.visible = unfold > 0.001 && !!model && !!visual;
      if (!root.visible) return;
      model.updateWorldMatrix(true, true);
      const bones = handBones(model);
      if (bones) {
        bones[0].getWorldPosition(a); bones[1].getWorldPosition(b);
        root.position.copy(a).add(b).multiplyScalar(0.5);
      } else {
        root.position.copy(model.getWorldPosition(a)).add(headOffset);
      }
      // The actor's facing on the ground plane, then the bank about the flight direction.
      forward.set(0, 0, 1).applyQuaternion(model.getWorldQuaternion(yaw));
      yaw.setFromAxisAngle(up, Math.atan2(forward.x, forward.z));
      roll.setFromAxisAngle(fwdAxis, bank);
      root.quaternion.copy(yaw).multiply(roll);
      visual.update(step, unfold);
    },
    dispose() {
      scene?.remove(root);
      visual?.dispose();
      visual = null;
      root.visible = false;
    },
  };
}
