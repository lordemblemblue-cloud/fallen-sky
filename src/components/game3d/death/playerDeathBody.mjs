// The player's body when they die (owner, 2026-12-06 16:01 EST: "When the player dies, they need to fall on the ground
// and they need to lay sideways as a body"). It replaces the old ash dissolve: the body stays where it fell, on its side,
// until the player respawns.
//
// The live avatar itself is posed, after the animation mixer each frame (the mixer rewrites the bones every frame, so
// nothing here leaks into the next frame or into the controller's state):
//  - the knees give and the arms go limp (the limbs ease into a side-lying pose within about half a second);
//  - the whole body topples sideways about the feet like a falling rod (it speeds up as it goes), hits the ground with a
//    small bounce and settles on its side, the slope under it taken into account;
//  - the lowest joint rests on the ground under it (the game's own ground probe), so the body neither floats nor sinks.
// The pose is rig-agnostic: each limb is aimed at a direction in the body's own frame (up, forward, the side it fell
// to), whatever the bones' local axes are, so Adam, Eve and the other rigs all lie the same way.
//
// createPlayerDeathBody({ THREE, model, sampleGroundY }) -> { begin({ side }), update(dt), reset(), dispose(),
// state() }. `side` is the horizontal world direction the body falls toward (the world picks it: away from the nearest
// enemy, not into a wall). Pure three.js; no DOM.

const ALIASES = Object.freeze({
  hips: ['Hips', 'pelvis'],
  spine: ['Spine', 'spine_01'], spine1: ['Spine1', 'spine_02'], spine2: ['Spine2', 'spine_03'],
  neck: ['Neck', 'neck_01'], head: ['Head', 'head'], headTop: ['HeadTop_End', 'head_end'],
  leftUpLeg: ['LeftUpLeg', 'thigh_l'], leftLeg: ['LeftLeg', 'calf_l'], leftFoot: ['LeftFoot', 'foot_l'],
  rightUpLeg: ['RightUpLeg', 'thigh_r'], rightLeg: ['RightLeg', 'calf_r'], rightFoot: ['RightFoot', 'foot_r'],
  leftArm: ['LeftArm', 'upperarm_l'], leftForeArm: ['LeftForeArm', 'lowerarm_l'], leftHand: ['LeftHand', 'hand_l'],
  rightArm: ['RightArm', 'upperarm_r'], rightForeArm: ['RightForeArm', 'lowerarm_r'], rightHand: ['RightHand', 'hand_r'],
});
const canonical = (name) => String(name || '').replace(/^mixamorig\d*:?/i, '');

/** The pose, in the body's frame: U up the spine, F the way it faces, S the side it lies on (toward the ground). */
const LYING = Object.freeze({
  spine: [1, 0.12, 0], spine1: [1, 0.2, 0], spine2: [1, 0.28, 0],
  neck: [1, 0.25, 0.25], head: [1, 0.2, 0.35],
  // [up, forward, side]: the leg underneath a little bent, the one on top drawn up over it
  lowerThigh: [-1, 0.5, 0], lowerShin: [-1, -0.45, 0],
  upperThigh: [-1, 0.95, 0.12], upperShin: [-1, -0.35, 0.15],
  // the arm underneath reaches forward along the ground, bent up toward the face; the one on top drapes over the front
  lowerArm: [0.35, 1, 0.2], lowerForeArm: [0.8, 0.4, 0],
  upperArm: [-0.6, 0.55, 0.55], upperForeArm: [-0.2, 0.7, 0.7],
});
// How far the skin is from each joint, below it, when that joint is the lowest part (metres).
const CLEARANCE = Object.freeze({ hips: 0.13, spine2: 0.14, head: 0.1, headTop: 0.06, neck: 0.08, leftArm: 0.07,
  rightArm: 0.07, leftLeg: 0.06, rightLeg: 0.06, leftFoot: 0.07, rightFoot: 0.07, leftHand: 0.03, rightHand: 0.03,
  leftForeArm: 0.04, rightForeArm: 0.04, leftUpLeg: 0.1, rightUpLeg: 0.1 });

export const DEATH_BODY = Object.freeze({
  limbSeconds: 0.55,       // the knees give and the arms go limp
  hipsBlendSeconds: 0.12,  // from the last animated pose to the body's own
  startAngle: 0.06,        // radians: already off balance
  startSpeed: 0.5,         // rad/s
  topple: 9,               // 3g / 2L for a 1.6 m body toppling about its feet
  bounce: 0.22,            // the share of the speed it keeps, back up, when it hits the ground
  settleStiffness: 70, settleDamping: 13,
  settledSeconds: 2.2,     // after this the pose is kept as it is (no more ground probes)
  maxSlope: 0.45,          // radians of extra (or less) lean for the ground under the head
});

export function createPlayerDeathBody({ THREE, model, sampleGroundY = null } = {}) {
  const bones = {};
  model?.traverse?.((node) => {
    if (!node.isBone) return;
    const name = canonical(node.name);
    for (const [key, names] of Object.entries(ALIASES)) if (!bones[key] && names.includes(name)) bones[key] = node;
  });
  const rest = new Map(); // the rig's own pose (the avatar is created in it), per bone: local quaternion and position
  model?.traverse?.((node) => { if (node.isBone) rest.set(node, { q: node.quaternion.clone(), p: node.position.clone() }); });
  const skinned = [];
  model?.traverse?.((node) => { if (node.isSkinnedMesh) skinned.push(node); });

  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
  const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);

  let active = null;

  const worldDir = (bone, child, out) => {
    bone.getWorldPosition(v1); child.getWorldPosition(out);
    return out.sub(v1).normalize();
  };
  const aimLocal = (bone, desired) => {
    // the bone's new world rotation turns its current direction (to its child) onto `desired`; back to local
    bone.getWorldQuaternion(q1);
    q2.setFromUnitVectors(worldDir(bone, bone.userData.__deathChild, v2), desired).multiply(q1);
    bone.parent.getWorldQuaternion(q3).invert();
    bone.quaternion.copy(q3.multiply(q2));
    bone.updateMatrixWorld(true);
  };
  const childOf = (bone, key) => (bone ? (bones[key] && bones[key].parent === bone ? bones[key]
    : bone.children.find((c) => c.isBone)) : null);

  /** The limbs' lying rotations (local, so the same whatever the body's roll), computed once on the rig's own pose. */
  const lyingLocals = (U, F, S) => {
    const saved = [...rest.keys()].map((b) => [b, b.quaternion.clone(), b.position.clone()]);
    for (const [b, r] of rest) { b.quaternion.copy(r.q); b.position.copy(r.p); }
    model.updateMatrixWorld(true);
    const hipsAt = bones.hips.getWorldPosition(new THREE.Vector3());
    const lowSide = (bone) => bone && bone.getWorldPosition(v3).sub(hipsAt).dot(S) > 0;
    const [lowLeg, highLeg] = lowSide(bones.leftUpLeg) ? ['left', 'right'] : ['right', 'left'];
    const [lowArm, highArm] = lowSide(bones.leftArm) ? ['left', 'right'] : ['right', 'left'];
    const plan = [
      ['spine', 'spine1', LYING.spine], ['spine1', 'spine2', LYING.spine1], ['spine2', 'neck', LYING.spine2],
      ['neck', 'head', LYING.neck], ['head', 'headTop', LYING.head],
      [lowLeg + 'UpLeg', lowLeg + 'Leg', LYING.lowerThigh], [lowLeg + 'Leg', lowLeg + 'Foot', LYING.lowerShin],
      [highLeg + 'UpLeg', highLeg + 'Leg', LYING.upperThigh], [highLeg + 'Leg', highLeg + 'Foot', LYING.upperShin],
      [lowArm + 'Arm', lowArm + 'ForeArm', LYING.lowerArm], [lowArm + 'ForeArm', lowArm + 'Hand', LYING.lowerForeArm],
      [highArm + 'Arm', highArm + 'ForeArm', LYING.upperArm], [highArm + 'ForeArm', highArm + 'Hand', LYING.upperForeArm],
    ];
    const targets = [];
    for (const [key, childKey, [u, f, s]] of plan) {
      const bone = bones[key], child = bones[childKey] || childOf(bone, childKey);
      if (!bone || !child || !bone.parent) continue;
      bone.userData.__deathChild = child;
      aimLocal(bone, new THREE.Vector3().addScaledVector(U, u).addScaledVector(F, f).addScaledVector(S, s).normalize());
      targets.push([bone, bone.quaternion.clone()]);
    }
    for (const [b, q, p] of saved) { b.quaternion.copy(q); b.position.copy(p); }
    model.updateMatrixWorld(true);
    return targets;
  };

  const groundAt = (x, z, refY) => {
    const g = sampleGroundY?.(x, z, refY);
    return Number.isFinite(g) ? g : null;
  };

  return {
    /** The body starts to fall toward `side` (a horizontal world vector). */
    begin({ side } = {}) {
      if (!model || !bones.hips?.parent) { active = null; return false; }
      model.updateMatrixWorld(true);
      const F = new THREE.Vector3(0, 0, 1).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion())).setY(0);
      if (F.lengthSq() < 1e-6) F.set(0, 0, 1);
      F.normalize();
      let S = side?.isVector3 ? side.clone().setY(0) : new THREE.Vector3().crossVectors(F, up);
      if (S.lengthSq() < 1e-6) S = new THREE.Vector3().crossVectors(F, up);
      S.normalize();
      const axis = new THREE.Vector3().crossVectors(up, S).normalize(); // turning about it takes up toward S
      // the ground where the head will be: lie down the slope, not into it
      const feet = model.getWorldPosition(new THREE.Vector3());
      const gFeet = groundAt(feet.x, feet.z, feet.y), gHead = groundAt(feet.x + S.x * 1.4, feet.z + S.z * 1.4, feet.y + 0.5);
      const slope = gFeet !== null && gHead !== null ? Math.atan2(gHead - gFeet, 1.4) : 0;
      const finalAngle = Math.PI / 2 - Math.max(-DEATH_BODY.maxSlope, Math.min(DEATH_BODY.maxSlope, slope));
      for (const mesh of skinned) { mesh.userData.__deathCulled ??= mesh.frustumCulled; mesh.frustumCulled = false; }
      active = { t: 0, angle: DEATH_BODY.startAngle, speed: DEATH_BODY.startSpeed, landed: false, finalAngle, axis,
        targets: lyingLocals(up, F, S), lift: null, frozen: null };
      return true;
    },
    /** After the mixer, every frame while dead: pose the body. */
    update(dt) {
      if (!active) return;
      const step = Math.max(0, Math.min(0.05, Number(dt) || 0));
      const a = active;
      if (a.frozen) {
        for (const [bone, q, p] of a.frozen) { bone.quaternion.copy(q); if (p) bone.position.copy(p); }
        model.updateMatrixWorld(true);
        return;
      }
      a.t += step;
      // the topple: a rod falling about its feet until it meets the ground, a small bounce, then it settles
      for (let n = 0, h = step / 4; n < 4; n++) {
        if (!a.landed) {
          a.speed += DEATH_BODY.topple * Math.sin(Math.max(0.02, a.angle)) * h;
          a.angle += a.speed * h;
          if (a.angle >= a.finalAngle) { a.angle = a.finalAngle; a.speed = -a.speed * DEATH_BODY.bounce; a.landed = true; }
        } else {
          a.speed += (-(a.angle - a.finalAngle) * DEATH_BODY.settleStiffness - a.speed * DEATH_BODY.settleDamping) * h;
          a.angle = Math.min(a.finalAngle + 0.02, a.angle + a.speed * h);
        }
      }
      const w = Math.min(1, a.t / DEATH_BODY.limbSeconds), ease = w * w * (3 - 2 * w);
      for (const [bone, q] of a.targets) bone.quaternion.slerp(q, ease);
      // the hips: the rig's own pose, turned about the feet by the fall
      const hips = bones.hips, r = rest.get(hips);
      const parent = hips.parent;
      parent.updateMatrixWorld(true);
      const feet = model.getWorldPosition(new THREE.Vector3());
      m1.compose(r.p, r.q, hips.scale);
      m2.multiplyMatrices(parent.matrixWorld, m1); // the hips' world matrix, standing in the rig's pose
      const turn = new THREE.Matrix4().makeTranslation(feet.x, feet.y, feet.z)
        .multiply(new THREE.Matrix4().makeRotationAxis(a.axis, a.angle))
        .multiply(new THREE.Matrix4().makeTranslation(-feet.x, -feet.y, -feet.z));
      m2.premultiply(turn);
      const local = new THREE.Matrix4().copy(parent.matrixWorld).invert().multiply(m2);
      local.decompose(v1, q1, v2);
      const hb = Math.min(1, a.t / DEATH_BODY.hipsBlendSeconds);
      hips.quaternion.slerp(q1, hb);
      hips.position.lerp(v1, hb);
      model.updateMatrixWorld(true);
      // rest the lowest joint on the ground under it (only near the ground: a body still falling through the air falls)
      const gFeet = groundAt(feet.x, feet.z, feet.y);
      if (gFeet !== null && Math.abs(feet.y - gFeet) < 0.6) {
        let need = -Infinity;
        for (const [key, clearance] of Object.entries(CLEARANCE)) {
          const bone = bones[key];
          if (!bone) continue;
          bone.getWorldPosition(v3);
          const g = groundAt(v3.x, v3.z, feet.y + 1);
          if (g !== null) need = Math.max(need, g + clearance - v3.y);
        }
        if (Number.isFinite(need)) {
          const target = Math.max(-0.7, Math.min(0.7, need));
          a.lift = a.lift === null ? target : a.lift + (target - a.lift) * Math.min(1, step / 0.06);
          // a world-space lift of the hips, in the hips' parent's space
          v1.set(0, a.lift, 0).applyMatrix4(new THREE.Matrix4().extractRotation(new THREE.Matrix4().copy(parent.matrixWorld).invert()));
          const s = parent.getWorldScale(v2);
          hips.position.add(v1.set(v1.x / s.x, v1.y / s.y, v1.z / s.z));
          model.updateMatrixWorld(true);
        }
      }
      if (a.t >= DEATH_BODY.settledSeconds && a.landed && Math.abs(a.speed) < 0.02) {
        a.frozen = [[hips, hips.quaternion.clone(), hips.position.clone()], ...a.targets.map(([b]) => [b, b.quaternion.clone(), null])];
      }
    },
    /** Alive again: the rig's own pose (the animations take it from there) and the usual culling. */
    reset() {
      if (!active) return;
      active = null;
      for (const [b, r] of rest) { b.quaternion.copy(r.q); b.position.copy(r.p); }
      for (const mesh of skinned) if (mesh.userData.__deathCulled !== undefined) { mesh.frustumCulled = mesh.userData.__deathCulled; delete mesh.userData.__deathCulled; }
      model?.updateMatrixWorld?.(true);
    },
    dispose() { this.reset(); },
    state: () => (active ? { t: active.t, angle: active.angle, finalAngle: active.finalAngle, landed: active.landed, settled: !!active.frozen, lift: active.lift } : null),
    bones,
  };
}
