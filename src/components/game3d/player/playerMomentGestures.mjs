import * as THREE from 'three';

// Short additive gestures on the local hero for gameplay moments: a power surge when a skill is cast, a cheer on
// a level-up. They are layered OVER the normal pose (locomotion, attack, dodge) after the mixers have run and
// restored before the next frame's mixers, like social/echoGestureRuntime.js, so they never lock input, never
// cancel an attack montage and never touch the gameplay root. Rotations are about the hero's own axes (left,
// up, forward), applied in world space, so they read the same on the Mixamo fused bodies and the v5 bodies.
export const PLAYER_MOMENT_GESTURES = Object.freeze({
  skillCast: Object.freeze({ seconds: 0.55 }),
  levelUp: Object.freeze({ seconds: 1.8 }),
  // Arcana spell casts (skills/magic/magicCastGestures.mjs picks one per spell; owner request 2026-12-05)
  spellThrow: Object.freeze({ seconds: 0.55 }),   // wind up, then one hand thrusts forward (bolts, orbs, lightning)
  spellChannel: Object.freeze({ seconds: 1.35 }), // both hands held forward (streams, beams, drains)
  spellRaise: Object.freeze({ seconds: 0.95 }),   // both arms lifted overhead (summons, storms, meteors)
  spellSelf: Object.freeze({ seconds: 0.85 }),    // hands gather at the chest, then open (heals, wards, cloaks)
  spellSlam: Object.freeze({ seconds: 0.7 }),     // arms up, then down with the body (novas, ground slams)
  spellSlash: Object.freeze({ seconds: 0.5 }),    // the right arm sweeps across (dashes, flurries, slashes)
});

const key = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const findBone = (root, test) => {
  let found = null;
  root.traverse((node) => { if (!found && node.isBone && test(key(node.name))) found = node; });
  return found;
};
const identifyRig = (root) => ({
  spine: findBone(root, (n) => /spine2$|spine02$|chest$/.test(n)) || findBone(root, (n) => /spine/.test(n)),
  head: findBone(root, (n) => /head$/.test(n) && !/headtop/.test(n)),
  leftArm: findBone(root, (n) => /(^|rig)leftarm$|^upperarml$/.test(n)),
  rightArm: findBone(root, (n) => /(^|rig)rightarm$|^upperarmr$/.test(n)),
  leftForeArm: findBone(root, (n) => /leftforearm$|^lowerarml$/.test(n)),
  rightForeArm: findBone(root, (n) => /rightforearm$|^lowerarmr$/.test(n)),
});

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const parentQ = new THREE.Quaternion(), worldQ = new THREE.Quaternion(), delta = new THREE.Quaternion();
const left = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), forward = new THREE.Vector3();

export function createPlayerMomentGestures({ getActor, now = () => globalThis.performance.now() } = {}) {
  const prior = new Map();
  let active = null;
  let rig = null, rigActor = null;

  // Before the mixers pose the frame: give every bone its own rotation back.
  const preUpdate = () => {
    for (const [bone, q] of prior) bone.quaternion.copy(q);
    prior.clear();
  };

  const play = (kind, options = {}) => {
    const spec = PLAYER_MOMENT_GESTURES[kind];
    if (!spec) return false;
    active = { kind, startedAt: now(), seconds: Math.max(0.2, Number(options.seconds) || spec.seconds) };
    return true;
  };

  const rotateAbout = (bone, axis, angle) => {
    if (!bone || !bone.parent || !angle) return;
    if (!prior.has(bone)) prior.set(bone, bone.quaternion.clone());
    bone.parent.getWorldQuaternion(parentQ);
    bone.getWorldQuaternion(worldQ);
    delta.setFromAxisAngle(axis, angle);
    worldQ.premultiply(delta);
    bone.quaternion.copy(parentQ.invert().multiply(worldQ)).normalize();
    bone.updateWorldMatrix(false, true);
  };

  // After the mixers (and before rendering): add the gesture on top of the posed skeleton.
  const update = () => {
    if (!active) return false;
    const actor = getActor?.();
    const age = (now() - active.startedAt) / 1000;
    if (age >= active.seconds) { active = null; return false; }
    if (!actor || actor.visible === false) return false;
    if (rigActor !== actor) { rig = identifyRig(actor); rigActor = actor; }
    actor.updateWorldMatrix(true, true);
    // The hero's planar axes: the body faces local +Z (GameWorld3D yaw convention), left is local +X.
    forward.set(0, 0, 1).applyQuaternion(actor.getWorldQuaternion(worldQ)).setY(0).normalize();
    left.crossVectors(up, forward).normalize();
    const u = age / active.seconds;
    const blend = Math.min(smooth(age / 0.14), smooth((active.seconds - age) / 0.28));
    if (active.kind === 'skillCast') {
      const pulse = blend * (0.75 + 0.25 * Math.sin(age * 22));
      rotateAbout(rig.spine, left, -0.16 * blend);
      rotateAbout(rig.head, left, -0.12 * blend);
      rotateAbout(rig.leftArm, forward, 0.55 * pulse);
      rotateAbout(rig.rightArm, forward, -0.55 * pulse);
      rotateAbout(rig.leftForeArm, left, -0.35 * pulse);
      rotateAbout(rig.rightForeArm, left, -0.35 * pulse);
    } else if (active.kind === 'spellThrow') {
      // wind-up over the first 30 %, then the right hand drives forward to shoulder height
      const wind = u < 0.3 ? Math.sin((u / 0.3) * Math.PI) * blend : 0;
      const thrust = smooth((u - 0.22) / 0.18) * blend;
      rotateAbout(rig.spine, up, -0.16 * wind + 0.2 * thrust);
      rotateAbout(rig.rightArm, left, 0.4 * wind - 1.3 * thrust);
      rotateAbout(rig.rightForeArm, left, -0.25 * wind + 0.12 * thrust);
      rotateAbout(rig.leftArm, left, 0.3 * thrust);
    } else if (active.kind === 'spellChannel') {
      const tremble = 0.05 * Math.sin(age * 38);
      rotateAbout(rig.spine, left, 0.06 * blend);
      rotateAbout(rig.leftArm, left, (-1.2 + tremble) * blend);
      rotateAbout(rig.rightArm, left, (-1.2 - tremble) * blend);
      rotateAbout(rig.leftForeArm, left, -0.2 * blend);
      rotateAbout(rig.rightForeArm, left, -0.2 * blend);
    } else if (active.kind === 'spellRaise') {
      const k = blend * (1 + 0.04 * Math.sin(age * 9));
      rotateAbout(rig.spine, left, -0.12 * k);
      rotateAbout(rig.head, left, -0.25 * k);
      rotateAbout(rig.leftArm, left, -2.3 * k);
      rotateAbout(rig.rightArm, left, -2.3 * k);
      rotateAbout(rig.leftArm, forward, 0.35 * k);
      rotateAbout(rig.rightArm, forward, -0.35 * k);
    } else if (active.kind === 'spellSelf') {
      const open = smooth((u - 0.4) / 0.25) * blend;
      const gather = blend - open;
      rotateAbout(rig.head, left, 0.15 * gather - 0.12 * open);
      rotateAbout(rig.spine, left, 0.05 * gather - 0.1 * open);
      rotateAbout(rig.leftArm, left, -0.7 * gather);
      rotateAbout(rig.rightArm, left, -0.7 * gather);
      rotateAbout(rig.leftForeArm, left, -1.1 * gather);
      rotateAbout(rig.rightForeArm, left, -1.1 * gather);
      rotateAbout(rig.leftArm, forward, 0.95 * open);
      rotateAbout(rig.rightArm, forward, -0.95 * open);
    } else if (active.kind === 'spellSlam') {
      const slam = smooth((u - 0.45) / 0.12) * blend;
      const lift = (u < 0.45 ? Math.sin((u / 0.45) * Math.PI / 2) : 1) * blend - slam;
      rotateAbout(rig.spine, left, -0.15 * lift + 0.35 * slam);
      rotateAbout(rig.head, left, -0.1 * lift + 0.15 * slam);
      rotateAbout(rig.leftArm, left, -2.4 * lift - 0.6 * slam);
      rotateAbout(rig.rightArm, left, -2.4 * lift - 0.6 * slam);
    } else if (active.kind === 'spellSlash') {
      const s = smooth((u - 0.15) / 0.3);
      rotateAbout(rig.rightArm, left, -1.15 * blend);
      rotateAbout(rig.rightArm, up, (-0.9 + 1.8 * s) * blend);
      rotateAbout(rig.spine, up, (-0.2 + 0.4 * s) * blend);
    } else if (active.kind === 'levelUp') {
      const beat = 1 + 0.05 * Math.sin(age * 11);
      const raise = (1.75 + 0.15 * Math.sin(u * Math.PI)) * blend * beat;
      rotateAbout(rig.spine, left, -0.12 * blend);
      rotateAbout(rig.head, left, -0.32 * blend);
      rotateAbout(rig.leftArm, forward, raise);
      rotateAbout(rig.rightArm, forward, -raise);
      rotateAbout(rig.leftForeArm, forward, 0.35 * blend);
      rotateAbout(rig.rightForeArm, forward, -0.35 * blend);
    }
    return true;
  };

  return {
    play, preUpdate, update,
    isActive: () => !!active,
    getActive: () => (active ? { ...active } : null),
    dispose() { preUpdate(); active = null; rig = null; rigActor = null; },
  };
}
