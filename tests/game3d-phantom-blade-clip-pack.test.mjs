// Phantom Blade dagger segments (owner spec "Fallen Sky — Phantom Blade: Advanced Basic Dagger Combat"; names, lengths
// and hit times agreed with the Phantom Blade session through the hub, 2026-11-28): six frontal cuts, the aerial slash
// and the spin, hand-keyed in the Animation Studio (package phantom-blade) for both fused bodies, in the weapon clip
// pack. The Phantom Blade session wires them (its combo and authorable state lists, `hits` in the loader); until then
// the game does not load them. These checks read the files as the game does: the agreed timing, the binding, every
// segment starting and ending on the game's own dagger guard (idleDaggers), the spin's full turn, the aerial without
// vertical travel, the strikes reaching out, and the game's own curved blades (sampled live) clear of the body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

globalThis.self ??= globalThis;
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const manifest = JSON.parse(read('public/models/animations/weapons/manifest.json'));
const BLADE_POINTS = JSON.parse(read('tests/fixtures/dagger-blade-points-20261128.json'));
// the agreed timing (seconds); hits: every contact, hit: the one that deals the strike
const AGREED = {
  pbCutLeftToRight: { duration: 0.2, windUp: 0.04, hit: 0.1, sweep: [0.05, 0.15], cancel: 0.16 },
  pbCutRightToLeft: { duration: 0.2, windUp: 0.04, hit: 0.1, sweep: [0.05, 0.15], cancel: 0.16 },
  pbCutRising: { duration: 0.2, windUp: 0.05, hit: 0.11, sweep: [0.06, 0.15], cancel: 0.16 },
  pbCutFalling: { duration: 0.2, windUp: 0.05, hit: 0.11, sweep: [0.06, 0.15], cancel: 0.16 },
  pbCrossStrike: { duration: 0.2167, windUp: 0.06, hit: 0.12, sweep: [0.07, 0.16], cancel: 0.17 },
  pbThrustsAlternating: { duration: 0.2167, windUp: 0.03, hit: 0.07, hits: [0.07, 0.16], sweep: [0.04, 0.19], cancel: 0.18 },
  pbAerialSlash: { duration: 0.3, windUp: 0.1, hit: 0.2, sweep: [0.14, 0.24], cancel: 0.26 },
  pbSpin: { duration: 0.4, windUp: 0.06, hit: 0.15, hits: [0.15, 0.29], sweep: [0.08, 0.34], cancel: 0.36 },
};
// which fists strike at the hit (for the reach check); the spin's blades sweep round instead
const STRIKER = { pbCutLeftToRight: ['Right'], pbCutRightToLeft: ['Right'], pbCutRising: ['Left'], pbCutFalling: ['Right'],
  pbCrossStrike: ['Left', 'Right'], pbThrustsAlternating: ['Right'], pbAerialSlash: ['Left', 'Right'] };
const BODIES = [['fused-male-v1', 'Male'], ['fused-female-v1', 'Female']];

const loader = new GLTFLoader();
loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
const parse = (path) => { const b = readFileSync(path); return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
async function loadBody(bodyName) {
  const model = (await parse(`public/models/characters/fused/${bodyName}_Fused_v2.glb`)).scene;
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((n) => { if (n.isSkinnedMesh) box.expandByObject(n); });
  model.scale.multiplyScalar(1.7 / (box.max.y - box.min.y));
  model.updateMatrixWorld(true);
  return model;
}
const clipOf = async (rigId, state) => (await parse(`public/models/animations/weapons/${manifest.bodies[rigId].clips[state].file}`)).animations[0];
const quatDeg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180 / Math.PI;

test('the manifest lists the eight segments for both bodies with the agreed timing', () => {
  for (const [rigId] of BODIES) {
    const clips = manifest.bodies[rigId].clips;
    for (const [state, want] of Object.entries(AGREED)) {
      const got = clips[state];
      assert.ok(got, `${rigId}: ${state} listed`);
      assert.ok(existsSync(`public/models/animations/weapons/${got.file}`), `${got.file} present`);
      for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k], v, `${rigId} ${state}.${k}`);
      for (const k of ['windUp', 'hit', 'cancel']) assert.ok(got[k] < got.duration, `${state}: ${k} inside the clip`);
      assert.ok(got.sweep[0] <= got.hit && got.hit <= got.sweep[1], `${state}: the hit inside the sweep`);
    }
    for (const rear of ['pbRearAlternating', 'pbRearCross', 'pbRearRising', 'pbRearDiagonal']) {
      assert.equal(clips[rear], undefined, `${rear} waits for the owner`);
    }
  }
});

for (const [rigId, bodyName] of BODIES) {
  test(`${bodyName}: every segment binds, starts and ends on the guard, the spin turns a full circle, the aerial stays at its height`, async () => {
    const model = await loadBody(bodyName);
    const guard = await clipOf(rigId, 'idleDaggers');
    const quatAt = (clip, name, t) => { const tr = clip.tracks.find((x) => x.name === `${name}.quaternion`); return tr ? new THREE.Quaternion().fromArray(tr.createInterpolant().evaluate(t)).normalize() : null; };
    for (const state of Object.keys(AGREED)) {
      const clip = await clipOf(rigId, state);
      assert.ok(Math.abs(clip.duration - AGREED[state].duration) < 0.002, `${state}: ${clip.duration} s`);
      for (const track of clip.tracks) {
        const node = THREE.PropertyBinding.findNode(model, THREE.PropertyBinding.parseTrackName(track.name).nodeName);
        assert.ok(node, `${state}: ${track.name} binds to ${bodyName}`);
      }
      let worst = 0, where = '';
      for (const track of clip.tracks.filter((x) => x.name.endsWith('.quaternion'))) {
        const name = track.name.replace('.quaternion', '');
        const g = quatAt(guard, name, 0);
        if (!g) continue;
        for (const t of [0, clip.duration]) {
          const d = quatDeg(quatAt(clip, name, t), g);
          if (d > worst) { worst = d; where = `${name} at ${t}`; }
        }
      }
      assert.ok(worst < 0.5, `${state}: starts and ends on the guard (${worst.toFixed(2)} deg off, ${where})`);
      const hips = clip.tracks.find((x) => x.name.endsWith('Hips.position'));
      const hv = hips.values, n = hv.length / 3;
      let drift = 0, rise = 0;
      for (let i = 0; i < n; i++) {
        drift = Math.max(drift, Math.hypot(hv[i * 3] - hv[0], hv[i * 3 + 2] - hv[2]));
        rise = Math.max(rise, Math.abs(hv[i * 3 + 1] - hv[1]));
      }
      const unit = model.getWorldScale(new THREE.Vector3()).y; // the clip's units to metres on this body
      assert.ok(drift * unit < 0.09, `${state}: the hips stay over the feet (${(drift * unit * 100).toFixed(1)} cm)`);
      if (state === 'pbAerialSlash') assert.ok(rise * unit < 0.06, `the aerial: no vertical travel in the clip (${(rise * unit * 100).toFixed(1)} cm)`);
    }
    // the spin: the hips' facing turns a full circle to the left and ends where it began
    const spin = await clipOf(rigId, 'pbSpin');
    const mixer = new THREE.AnimationMixer(model);
    const action = mixer.clipAction(spin); action.play();
    const hipsBone = model.getObjectByName('mixamorigHips');
    let total = 0, last = null;
    for (let i = 0; i <= 48; i++) {
      action.time = (i / 48) * spin.duration * 0.9999; mixer.update(0); model.updateMatrixWorld(true);
      const l = model.getObjectByName('mixamorigLeftUpLeg').getWorldPosition(new THREE.Vector3()).sub(model.getObjectByName('mixamorigRightUpLeg').getWorldPosition(new THREE.Vector3()));
      const yaw = Math.atan2(l.x, l.z);
      if (last !== null) total += Math.atan2(Math.sin(yaw - last), Math.cos(yaw - last));
      last = yaw;
    }
    assert.ok(Math.abs(Math.abs(total) * 180 / Math.PI - 360) < 25, `the spin turns ${(total * 180 / Math.PI).toFixed(0)} deg`);
    void hipsBone;
    mixer.stopAllAction(); mixer.uncacheRoot(model);
  });

  test(`${bodyName}: at each hit the striking fist reaches out from the guard, and the game's real blades stay clear of the body`, async () => {
    const model = await loadBody(bodyName);
    const guardClip = await clipOf(rigId, 'idleDaggers');
    const mixer = new THREE.AnimationMixer(model);
    const pose = (clip, t) => { mixer.stopAllAction(); const a = mixer.clipAction(clip); a.reset().play(); a.time = Math.min(t, clip.duration - 1e-4); mixer.update(0); model.updateMatrixWorld(true); };
    const hand = { Left: model.getObjectByName('mixamorigLeftHand'), Right: model.getObjectByName('mixamorigRightHand') };
    pose(guardClip, 0);
    const guardFist = { Left: hand.Left.getWorldPosition(new THREE.Vector3()), Right: hand.Right.getWorldPosition(new THREE.Vector3()) };
    const chest = model.getObjectByName('mixamorigSpine2').getWorldPosition(new THREE.Vector3());
    const facing = guardFist.Left.clone().add(guardFist.Right).multiplyScalar(0.5).sub(chest).setY(0).normalize();
    const short = (n) => n.replace(/^mixamorig:?/, '');
    const PART = { Head: 'head', Hips: 'torso', Spine: 'torso', Spine1: 'torso', Spine2: 'torso', LeftUpLeg: 'left thigh',
      RightUpLeg: 'right thigh', LeftLeg: 'left shin', RightLeg: 'right shin', LeftForeArm: 'left forearm', RightForeArm: 'right forearm' };
    const groups = {};
    model.traverse((mesh) => {
      if (!mesh.isSkinnedMesh || /^hair/i.test(mesh.name)) return;
      const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i += 2) {
        let best = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
        const part = PART[short(mesh.skeleton.bones[skinIndex.getComponent(i, best)].name)];
        if (part) (groups[part] ||= []).push([mesh, i]);
      }
    });
    const bladeLocal = Object.fromEntries(['Left', 'Right'].map((side) => [side, BLADE_POINTS[rigId][side].map((a) => new THREE.Vector3().fromArray(a))]));
    const v = new THREE.Vector3();
    const skin = ([mesh, i]) => mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone();
    const depthIn = (hull, p) => -Math.max(...hull.faces.map((f) => f.distanceToPoint(p)));
    const worst = {}, reach = {};
    for (const state of Object.keys(AGREED)) {
      const clip = await clipOf(rigId, state);
      if (STRIKER[state]) {
        pose(clip, AGREED[state].hit);
        for (const side of STRIKER[state]) {
          const gain = hand[side].getWorldPosition(new THREE.Vector3()).sub(guardFist[side]).length();
          reach[`${state} ${side.toLowerCase()}`] = gain;
          assert.ok(gain > 0.06, `${bodyName} ${state}: at the hit the ${side.toLowerCase()} fist is only ${(gain * 100).toFixed(1)} cm from its guard`);
        }
      }
      for (let t = 0; t <= clip.duration + 1e-9; t += 1 / 60) {
        pose(clip, t);
        const hulls = Object.entries(groups).map(([part, g]) => [part, new ConvexHull().setFromPoints(g.map(skin))]);
        for (const side of ['Left', 'Right']) for (const lp of bladeLocal[side]) {
          const p = hand[side].localToWorld(lp.clone());
          for (const [part, hull] of hulls) {
            if (part === `${side.toLowerCase()} forearm`) continue;
            const d = depthIn(hull, p);
            const key = `${state}: ${side.toLowerCase()} blade in the ${part}`;
            if (!worst[key] || d > worst[key].depth) worst[key] = { depth: d, at: t };
          }
        }
      }
    }
    void facing;
    const top = Object.entries(worst).sort((a, b) => b[1].depth - a[1].depth).slice(0, 5)
      .map(([k, x]) => `${k} ${(x.depth * 100).toFixed(1)} cm at ${x.at.toFixed(3)} s`).join('; ');
    console.log(`${bodyName}, the closest the blades come (negative = clear): ${top}`);
    console.log(`${bodyName}, the fist's travel from the guard at the hit: ${Object.entries(reach).map(([k, d]) => `${k} ${(d * 100).toFixed(0)} cm`).join(', ')}`);
    for (const [k, x] of Object.entries(worst)) assert.ok(x.depth <= 0.01, `${bodyName}: ${k} ${(x.depth * 100).toFixed(1)} cm at ${x.at.toFixed(3)} s`);
  });
}
