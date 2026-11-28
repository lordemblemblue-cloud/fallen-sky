// The blink dodge's afterimage and trail (vfx/Game3DBlinkDodgeVfx.mjs): the Blender-made assets as shipped, the
// frozen-pose afterimage on the real fused bodies, the stroke's placement, the effect's whole lifecycle with nothing
// left behind, both shader versions (GLSL source and the TSL twins built to WGSL without a GPU), and other players'
// blinks through RemotePlayersManager.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { URL } from 'node:url';
import { Buffer } from 'node:buffer';
import { setImmediate } from 'node:timers';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import * as THREE from 'three';
import * as WGPU from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  BLINK_DODGE_VFX, createBlinkDodgeVfx, prepareBlinkDodgeAssets,
} from '../src/components/game3d/vfx/Game3DBlinkDodgeVfx.mjs';
import { createBlinkAfterimageTwin, createBlinkTrailTwin } from '../src/components/game3d/vfx/Game3DBlinkDodgeVfxNodes.mjs';
import { resolveNodeTwin, hasNodeTwin } from '../src/lib/webgpuMaterialTwins.js';
import { BLINK_DODGE, BLINK_DODGE_ANIM } from '../src/components/game3d/player/game3dBlinkDodge.mjs';

globalThis.self ??= globalThis;
const read = (p) => readFileSync(new URL('../' + p, import.meta.url));
const text = (p) => read(p).toString('utf8').replace(/\r\n/g, '\n');
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const UP = new THREE.Vector3(0, 1, 0);

async function parseGlb(path) {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const bytes = read(path);
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}
const TRAIL_GLB = 'public' + BLINK_DODGE_VFX.trailUrl;
const INK_PNG = 'public' + BLINK_DODGE_VFX.inkUrl;
// the shipped trail mesh and a stand-in for the decoded ink mask (node has no image decoder)
async function shippedAssets() {
  const gltf = await parseGlb(TRAIL_GLB);
  const inkTexture = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1);
  inkTexture.minFilter = inkTexture.magFilter = THREE.LinearFilter; // filtered, like the loaded PNG
  return prepareBlinkDodgeAssets({ trailGeometry: gltf.scene.getObjectByName(BLINK_DODGE_VFX.trailMesh).geometry, inkTexture });
}
const BODIES = { Eve: 'public/models/characters/fused/Female_Fused_v2.glb', Adam: 'public/models/characters/fused/Male_Fused_v2.glb' };
async function loadBody(name) {
  const gltf = await parseGlb(BODIES[name]);
  const model = gltf.scene;
  model.animations = gltf.animations;
  model.updateMatrixWorld(true);
  return model;
}
const skinnedMeshes = (root) => { const out = []; root.traverse((o) => { if (o.isSkinnedMesh) out.push(o); }); return out; };
const ghostsOf = (scene) => scene.getObjectByName('AXE_BlinkDodgeVfx')?.children.filter((o) => o.name === 'AXE_BlinkAfterimage') || [];
const strokesOf = (scene) => scene.getObjectByName('AXE_BlinkDodgeVfx')?.children.filter((o) => o.name === 'AXE_BlinkTrail') || [];
// what a renderer does to a drawn object: its onBeforeRender hook, once per draw
const draw = (objects, times = 1) => { for (let i = 0; i < times; i++) for (const o of objects) if (o.visible) o.onBeforeRender(); };
// A vertex of a skinned mesh in world space as the shaders place it: shape keys, then the skeleton's boneMatrices
// (three's own CPU helper reads the live bones instead, which is exactly what a frozen skeleton must not follow).
const worldVertex = (mesh, index) => {
  mesh.updateMatrixWorld(true);
  const base = THREE.Mesh.prototype.getVertexPosition.call(mesh, index, new THREE.Vector3()).applyMatrix4(mesh.bindMatrix);
  const skinIndex = new THREE.Vector4().fromBufferAttribute(mesh.geometry.attributes.skinIndex, index);
  const skinWeight = new THREE.Vector4().fromBufferAttribute(mesh.geometry.attributes.skinWeight, index);
  const out = new THREE.Vector3(), bone = new THREE.Matrix4();
  for (let i = 0; i < 4; i++) {
    const weight = skinWeight.getComponent(i);
    if (!weight) continue;
    bone.fromArray(mesh.skeleton.boneMatrices, skinIndex.getComponent(i) * 16);
    out.addScaledVector(base.clone().applyMatrix4(bone), weight);
  }
  return out.applyMatrix4(mesh.bindMatrixInverse).applyMatrix4(mesh.matrixWorld);
};
let seeds = 0;
const seeded = () => ((seeds += 0.137) % 1);

// ------------------------------------------------------------------------------------------------- shipped assets

test('the Blender assets ship as built: one light trail mesh along +Z and a 512 px ink mask', async () => {
  const gltf = await parseGlb(TRAIL_GLB);
  const meshes = [];
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  assert.equal(meshes.length, 1, 'one mesh, one draw');
  const trail = meshes[0];
  assert.equal(trail.name, BLINK_DODGE_VFX.trailMesh);
  const g = trail.geometry;
  for (const name of ['position', 'normal', 'uv', 'uv1']) assert.ok(g.getAttribute(name), name);
  const triangles = (g.index ? g.index.count : g.attributes.position.count) / 3;
  assert.ok(triangles > 300 && triangles <= 800, `${triangles} triangles: cheap`);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  assert.ok(near(min.z, 0, 1e-3) && near(max.z, 1, 1e-3), 'one unit long from the origin along +Z: the game stretches it to the reach');
  assert.ok(Math.max(-min.x, max.x, -min.y, max.y) < 0.5, 'a stroke, not a wall: within half a metre of its line');
  const uv = g.attributes.uv, strand = g.attributes.uv1, position = g.attributes.position;
  const kinds = new Set();
  for (let i = 0; i < uv.count; i++) {
    assert.ok(uv.getX(i) >= -1e-6 && uv.getX(i) <= 1 + 1e-6 && uv.getY(i) >= -1e-6 && uv.getY(i) <= 1 + 1e-6);
    assert.ok(near(uv.getX(i), position.getZ(i), 2e-3), 'u runs along the trail: 0 where the hero vanished, 1 where they arrive');
    kinds.add(Math.round(strand.getY(i) * 2) / 2);
    assert.ok(strand.getX(i) >= 0 && strand.getX(i) <= 1);
  }
  assert.deepEqual([...kinds].sort(), [0, 0.5, 1], 'the stroke, the threads and the dashes');
  assert.ok(read(TRAIL_GLB).length < 60 * 1024, 'a small file');
  assert.equal(gltf.parser.json.materials, undefined, 'geometry only: the game brings the material');
  // the ink mask: a PNG, 512 x 512, 8-bit RGB
  const png = read(INK_PNG);
  assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]], [512, 512, 8, 2]);
  assert.ok(png.length < 400 * 1024);
  // made by the script in the repository, headless
  const script = text('tools/game3d-blink-dodge/build_blink_dodge_fx.py');
  assert.match(script, /blender -b --factory-startup -P tools\/game3d-blink-dodge\/build_blink_dodge_fx\.py/);
  assert.match(script, /bpy\.ops\.object\.bake\(type='EMIT'\)/);
  assert.match(script, /bpy\.ops\.export_scene\.gltf\(/);
});

test('the effect prepares its assets: strand data under its own name, the mask a tiling data texture', async () => {
  const { trailGeometry, inkTexture } = await shippedAssets();
  assert.ok(trailGeometry.getAttribute('blinkStrand') && !trailGeometry.getAttribute('uv1'));
  assert.equal(inkTexture.wrapS, THREE.RepeatWrapping);
  assert.equal(inkTexture.wrapT, THREE.RepeatWrapping);
  assert.equal(inkTexture.colorSpace, THREE.NoColorSpace, 'a mask, not a colour');
});

// ------------------------------------------------------------------------------------------ the afterimage

for (const bodyName of Object.keys(BODIES)) {
  test(`${bodyName}: the afterimage is the body as last drawn, frozen where it stood while the hero moves on`, async () => {
    const scene = new THREE.Scene();
    const body = await loadBody(bodyName);
    scene.add(body);
    const vfx = createBlinkDodgeVfx({ scene, loadAssets: shippedAssets, random: seeded });
    assert.equal(await vfx.ready, true);
    vfx.bind(body);
    const sources = skinnedMeshes(body);
    const ghosts = ghostsOf(scene);
    assert.equal(ghosts.length, sources.length, 'a ghost for each mesh of the body');
    assert.equal(ghosts.length, 4);
    for (const ghost of ghosts) {
      const src = sources.find((s) => s.geometry === ghost.geometry);
      assert.ok(src, 'the ghost shares its geometry: no copy of the body');
      assert.ok(ghost.isSkinnedMesh && ghost.skeleton !== src.skeleton, 'bound to its own frozen matrices');
      assert.equal(ghost.skeleton.bones.length, src.skeleton.bones.length);
      assert.equal(ghost.castShadow, false);
      assert.equal(ghost.frustumCulled, false);
      assert.equal(ghost.material.name, 'AXE_BlinkAfterimage');
      assert.equal(ghost.material.uniforms.uFade.value, 1, 'unseen until a blink');
      assert.equal(ghost.visible, true, 'drawn unseen at first, so its shader is built before the first blink');
    }
    assert.equal(new Set(ghosts.map((g) => g.skeleton)).size, 1, 'one frozen skeleton for the body');
    assert.equal(new Set(ghosts.map((g) => g.material)).size, 1, 'one material');
    draw(ghosts, BLINK_DODGE_VFX.warmDraws);
    assert.ok(ghosts.every((g) => !g.visible), 'hidden after their first few draws');
    assert.deepEqual(vfx.describe(), { ready: true, bodies: 1, ghosts: 4, ghostsShown: 0, warming: 0, afterimages: 0,
      trails: 0, trailPool: BLINK_DODGE_VFX.trails, objects: 4 + BLINK_DODGE_VFX.trails });

    // a pose, a place and a body shape
    const arm = body.getObjectByName('mixamorigLeftArm'), spine = body.getObjectByName('mixamorigSpine');
    assert.ok(arm && spine);
    arm.rotateZ(0.9); spine.rotateX(0.35);
    body.position.set(4, 0.5, -3);
    body.quaternion.setFromAxisAngle(UP, 1.1);
    const shaped = sources.find((s) => s.morphTargetInfluences?.length);
    shaped.morphTargetInfluences[3] = 0.7;
    body.updateMatrixWorld(true);
    for (const s of sources) s.skeleton.update();
    const probes = sources.map((s) => [0, Math.floor(s.geometry.attributes.position.count / 2), s.geometry.attributes.position.count - 1]);
    const before = sources.map((s, i) => probes[i].map((index) => worldVertex(s, index)));

    assert.equal(vfx.afterimage({ source: body, at: { x: 4, y: 0.5, z: -3 }, toward: { x: 7.5, y: 0.5, z: -3 }, height: 1.7 }), true);
    const u = ghosts[0].material.uniforms;
    assert.deepEqual([u.uFade.value, u.uOrigin.value.toArray(), u.uTravel.value.toArray(), u.uHeight.value],
      [0, [4, 0.5, -3], [1, 0], 1.7]);
    assert.ok(ghosts.every((g) => g.visible));
    assert.equal(vfx.describe().afterimages, 1);
    assert.equal(ghosts.find((g) => g.geometry === shaped.geometry).morphTargetInfluences[3], 0.7, 'the same body shape');

    // the hero blinks away, turns and takes another pose: the afterimage does not follow
    body.visible = false;
    body.position.set(7.5, 0.5, -3);
    body.quaternion.setFromAxisAngle(UP, -2);
    arm.rotateZ(-1.6); spine.rotateX(-0.6);
    shaped.morphTargetInfluences[3] = 0;
    body.updateMatrixWorld(true);
    for (const s of sources) s.skeleton.update();
    scene.updateMatrixWorld(true);
    for (const ghost of ghosts) ghost.skeleton.update(); // what the renderer calls every frame: frozen, it changes nothing
    sources.forEach((src, i) => {
      const ghost = ghosts.find((g) => g.geometry === src.geometry);
      probes[i].forEach((index, k) => {
        const frozen = worldVertex(ghost, index);
        assert.ok(frozen.distanceTo(before[i][k]) < 1e-4, `${src.name} vertex ${index} stays where it was drawn`);
        assert.ok(worldVertex(src, index).distanceTo(before[i][k]) > 0.5, 'while the hero has moved on');
      });
    });

    // it fades over its time, then every ghost is hidden again
    let last = 0;
    for (let t = 0; t < BLINK_DODGE_VFX.afterimageSeconds - 1e-9; t += 1 / 60) {
      vfx.update(1 / 60);
      assert.ok(u.uFade.value >= last && u.uFade.value <= 1);
      last = u.uFade.value;
    }
    assert.equal(u.uFade.value, 1);
    assert.ok(ghosts.every((g) => !g.visible));
    assert.equal(vfx.describe().afterimages, 0);

    // a blink that went nowhere (held against a wall) has no side to be drawn toward
    vfx.afterimage({ source: body, at: { x: 7.5, y: 0.5, z: -3 }, toward: { x: 7.5, y: 0.5, z: -3 } });
    assert.deepEqual(u.uTravel.value.toArray(), [0, 0]);

    // A body placed in the same tick as its blink (a dodge that starts from another spot: nothing has drawn it there
    // yet, its world matrices are a frame behind): the afterimage is left where it stands now.
    const lastFrozen = worldVertex(ghosts.find((g) => g.geometry === sources[0].geometry), probes[0][0]);
    body.position.set(-2, 0.5, 6); // placed; no matrix refresh, as a hook inside the dodge request would leave it
    vfx.afterimage({ source: body, at: { x: -2, y: 0.5, z: 6 } });
    for (const s of sources) s.skeleton.update();
    sources.forEach((src, i) => {
      const ghost = ghosts.find((g) => g.geometry === src.geometry);
      for (const index of probes[i]) assert.ok(worldVertex(ghost, index).distanceTo(worldVertex(src, index)) < 1e-4, `${src.name} is where the body stands now`);
    });
    assert.ok(worldVertex(ghosts.find((g) => g.geometry === sources[0].geometry), probes[0][0]).distanceTo(lastFrozen) > 5, 'not where its matrices were a frame ago');
    vfx.dispose();
    assert.equal(scene.getObjectByName('AXE_BlinkDodgeVfx'), undefined);
  });
}

test('the afterimage copies the solid body and what it wears or holds, never effects, and follows gear changes', async () => {
  const scene = new THREE.Scene();
  const body = await loadBody('Eve');
  scene.add(body);
  const vfx = createBlinkDodgeVfx({ scene, loadAssets: shippedAssets, random: seeded });
  await vfx.ready;
  vfx.bind(body);
  assert.equal(ghostsOf(scene).length, 4);
  const hand = body.getObjectByName('mixamorigRightHand');
  const sword = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), new THREE.MeshStandardMaterial());
  sword.name = 'sword';
  sword.position.set(0, 0.4, 0);
  const aura = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), new THREE.ShaderMaterial());
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending }));
  const veil = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4 }));
  const halo = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  // solid cloth whose material is only flagged transparent (the remote archer's clothes): part of the body
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshPhongMaterial({ transparent: true }));
  const sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)), new THREE.PointsMaterial());
  const optedOut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial());
  optedOut.userData.blinkDodgeGhost = false;
  const sheathed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.05), new THREE.MeshStandardMaterial());
  sheathed.visible = false;
  hand.add(sword, aura, glow, veil, halo, sparks, optedOut, sheathed, cloth);
  body.updateMatrixWorld(true);
  // within a second the hero's ghosts are matched to what they wear (and the new piece's shader is built)
  vfx.update(BLINK_DODGE_VFX.resyncSeconds);
  let ghosts = ghostsOf(scene);
  assert.equal(ghosts.length, 6, 'the sword and the cloth joined; the aura, glow, veil, halo, sparks, opted-out and hidden meshes did not');
  assert.ok(ghosts.some((g) => g.geometry === cloth.geometry));
  hand.remove(cloth);
  vfx.update(BLINK_DODGE_VFX.resyncSeconds);
  ghosts = ghostsOf(scene);
  assert.equal(ghosts.length, 5, 'a piece taken off loses its ghost at the next match');
  const swordGhost = ghosts.find((g) => g.geometry === sword.geometry);
  assert.ok(swordGhost && !swordGhost.isSkinnedMesh && swordGhost.visible, 'a rigid piece, warming');
  vfx.afterimage({ source: body, at: { x: 0, y: 0, z: 0 } });
  assert.ok(swordGhost.matrix.equals(sword.matrixWorld), 'left where the hand held it');
  hand.position.x += 2;
  body.updateMatrixWorld(true);
  scene.updateMatrixWorld(true);
  assert.ok(!swordGhost.matrixWorld.equals(sword.matrixWorld), 'and it stays there');
  for (let t = 0; t < 1; t += 1 / 60) vfx.update(1 / 60);
  // the sword is put away (hidden): its ghost is kept but not shown; drawn again, it shows again
  draw(ghosts, BLINK_DODGE_VFX.warmDraws);
  sword.visible = false;
  vfx.afterimage({ source: body, at: { x: 0, y: 0, z: 0 } });
  assert.equal(swordGhost.visible, false);
  assert.equal(ghostsOf(scene).filter((g) => g.visible).length, 4);
  // taken off altogether: its ghost goes at the next blink
  hand.remove(sword);
  vfx.afterimage({ source: body, at: { x: 0, y: 0, z: 0 } });
  ghosts = ghostsOf(scene);
  assert.equal(ghosts.length, 4);
  assert.ok(!ghosts.includes(swordGhost));
  // a body swapped for another: release drops every ghost and the material
  let disposedMaterials = 0;
  ghosts[0].material.addEventListener('dispose', () => { disposedMaterials++; });
  vfx.release(body);
  assert.equal(ghostsOf(scene).length, 0);
  assert.equal(disposedMaterials, 1);
  assert.equal(vfx.describe().bodies, 0);
  assert.equal(vfx.afterimage({ source: null, at: { x: 0, y: 0, z: 0 } }), false);
  vfx.dispose();
});

// --------------------------------------------------------------------------------------------------- the trail

test('the trail is laid from where the hero stood to where they arrive, then lets go; short blinks leave none', async () => {
  const scene = new THREE.Scene();
  const vfx = createBlinkDodgeVfx({ scene, loadAssets: shippedAssets, random: seeded });
  await vfx.ready;
  const strokes = strokesOf(scene);
  assert.equal(strokes.length, BLINK_DODGE_VFX.trails);
  assert.equal(new Set(strokes.map((s) => s.geometry)).size, 1, 'one shared mesh');
  assert.equal(new Set(strokes.map((s) => s.material)).size, BLINK_DODGE_VFX.trails, 'each its own fade');
  assert.ok(strokes.every((s) => s.visible && s.material.uniforms.uFade.value === 1), 'drawn unseen at first');
  draw(strokes, BLINK_DODGE_VFX.warmDraws);
  assert.ok(strokes.every((s) => !s.visible));

  const from = { x: 2, y: 1, z: 5 }, to = { x: 2 + 2.1, y: 1.4, z: 5 - 2.8 };
  assert.equal(vfx.trail({ from, to, seconds: BLINK_DODGE.vanishSeconds, height: 1.7 }), true);
  const shown = strokes.filter((s) => s.visible);
  assert.equal(shown.length, 1);
  const stroke = shown[0];
  const lift = 1.7 * BLINK_DODGE_VFX.trailHeight;
  assert.deepEqual(stroke.position.toArray(), [2, 1 + lift, 5], 'starts at the chest of where the hero stood');
  scene.updateMatrixWorld(true);
  const end = new THREE.Vector3(0, 0, 1).applyMatrix4(stroke.matrixWorld);
  assert.ok(end.distanceTo(new THREE.Vector3(to.x, to.y + lift, to.z)) < 1e-6, 'its far end is the landing spot');
  const reach = Math.hypot(2.1, 0.4, 2.8);
  assert.ok(near(stroke.scale.z, reach) && stroke.scale.x === 1 && stroke.scale.y === 1);
  const u = stroke.material.uniforms;
  assert.deepEqual([u.uHead.value, u.uFade.value, u.uStrength.value], [0, 0, BLINK_DODGE_VFX.trailStrength]);
  assert.ok(near(u.uLength.value, reach));
  // laid while the hero travels...
  let head = 0;
  const frames = Math.floor(BLINK_DODGE.vanishSeconds * 120 + 1e-9);
  for (let i = 0; i < frames; i++) {
    vfx.update(1 / 120);
    assert.ok(u.uHead.value >= head);
    head = u.uHead.value;
    assert.equal(u.uFade.value, 0, 'no fade before the hero has arrived');
  }
  vfx.update(BLINK_DODGE.vanishSeconds - frames / 120);
  assert.ok(u.uHead.value > 1, 'laid to its tip when the hero reappears');
  // ...then it lets go, and the stroke is hidden
  for (let t = 0; t < BLINK_DODGE_VFX.trailSeconds + 1e-9; t += 1 / 60) vfx.update(1 / 60);
  assert.equal(u.uFade.value, 1);
  assert.equal(stroke.visible, false);
  assert.equal(vfx.describe().trails, 0);

  // a taller body: the stroke is scaled and carried higher
  vfx.trail({ from, to, seconds: 0.1, height: 2.04 });
  const tall = strokes.find((s) => s.visible);
  assert.ok(near(tall.scale.x, 1.2) && near(tall.position.y, 1 + 2.04 * BLINK_DODGE_VFX.trailHeight));
  for (let t = 0; t < 1; t += 1 / 60) vfx.update(1 / 60);

  // held against a wall: no stroke
  assert.equal(vfx.trail({ from, to: { x: 2.3, y: 1, z: 5 }, seconds: 0.14 }), false);
  assert.equal(vfx.trail({ from, to: from }), false);
  assert.ok(strokes.every((s) => !s.visible));
  // more blinks at once than strokes: the oldest is laid again
  const first = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < BLINK_DODGE_VFX.trails; i++) { vfx.trail({ from: first, to: { x: 3.5, y: 0, z: i } }); vfx.update(0.01); }
  assert.equal(vfx.describe().trails, BLINK_DODGE_VFX.trails);
  const oldest = strokes.find((s) => s.material.uniforms.uHead.value === Math.max(...strokes.map((x) => x.material.uniforms.uHead.value)));
  vfx.trail({ from: first, to: { x: 0, y: 0, z: 3.5 } });
  assert.equal(oldest.material.uniforms.uHead.value, 0, 'the oldest stroke starts over');
  assert.equal(vfx.describe().trails, BLINK_DODGE_VFX.trails);
  vfx.dispose();
});

// --------------------------------------------------------------------------------- lifecycle: nothing left behind

test('a whole blink, then teardown: every mesh leaves the scene and every material, texture and geometry is disposed', async () => {
  const scene = new THREE.Scene();
  const body = await loadBody('Adam');
  scene.add(body);
  const assets = await shippedAssets();
  const counts = { material: 0, geometry: 0, texture: 0 };
  assets.trailGeometry.addEventListener('dispose', () => { counts.geometry++; });
  assets.inkTexture.addEventListener('dispose', () => { counts.texture++; });
  const bodyGeometries = skinnedMeshes(body).map((m) => m.geometry);
  let bodyDisposed = 0;
  for (const g of bodyGeometries) g.addEventListener('dispose', () => { bodyDisposed++; });
  const vfx = createBlinkDodgeVfx({ scene, loadAssets: async () => assets, random: seeded });
  // before the assets are in, a blink has no effect and throws nothing
  assert.equal(vfx.play({ source: body, from: { x: 0, y: 0, z: 0 }, to: { x: 3.5, y: 0, z: 0 } }), false);
  vfx.bind(body);
  assert.equal(await vfx.ready, true);
  const rootGroup = scene.getObjectByName('AXE_BlinkDodgeVfx');
  assert.equal(rootGroup.parent, scene);
  assert.equal(ghostsOf(scene).length, 4, 'bound before the assets arrived: its ghosts are made when they do');
  const materials = new Set([...ghostsOf(scene), ...strokesOf(scene)].map((o) => o.material));
  assert.equal(materials.size, 1 + BLINK_DODGE_VFX.trails);
  for (const m of materials) {
    m.addEventListener('dispose', () => { counts.material++; });
    assert.ok(m.isShaderMaterial && hasNodeTwin(m), 'GLSL for the classic renderer, a node twin for WebGPU');
    assert.equal(m.transparent, true);
    assert.equal(m.depthWrite, false);
    assert.equal(m.premultipliedAlpha, true);
    assert.equal(m.fog, false);
  }
  const lights = () => { let n = 0; scene.traverse((o) => { if (o.isLight) n++; }); return n; };
  assert.equal(lights(), 0, 'the effect adds no light (a light changes every lit shader in the scene)');

  // the blink: afterimage and stroke together
  assert.equal(vfx.play({ source: body, from: { x: 0, y: 0, z: 0 }, to: { x: 3.5, y: 0, z: 0 }, seconds: BLINK_DODGE.vanishSeconds }), true);
  assert.deepEqual([vfx.describe().afterimages, vfx.describe().trails, vfx.describe().ghostsShown], [1, 1, 4]);
  const objects = rootGroup.children.length;
  for (let i = 0; i < 4; i++) { // blinks in a row reuse what is there
    for (let t = 0; t < BLINK_DODGE.lockSeconds; t += 1 / 60) vfx.update(1 / 60);
    vfx.play({ source: body, from: { x: i, y: 0, z: 0 }, to: { x: i + 3.5, y: 0, z: 0 }, seconds: BLINK_DODGE.vanishSeconds });
    assert.equal(rootGroup.children.length, objects, 'no new object per blink');
  }
  assert.equal(lights(), 0);
  for (let t = 0; t < 2; t += 1 / 60) vfx.update(1 / 60);
  draw(rootGroup.children, BLINK_DODGE_VFX.warmDraws);
  assert.ok(rootGroup.children.every((o) => !o.visible), 'everything hidden once the effects have run');
  assert.deepEqual([vfx.describe().afterimages, vfx.describe().trails, vfx.describe().warming], [0, 0, 0]);

  // teardown in the middle of a blink
  vfx.play({ source: body, from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 3.5 } });
  vfx.dispose();
  assert.equal(scene.getObjectByName('AXE_BlinkDodgeVfx'), undefined, 'the group leaves the scene');
  assert.equal(rootGroup.children.length, 0);
  assert.deepEqual(counts, { material: 1 + BLINK_DODGE_VFX.trails, geometry: 1, texture: 1 });
  assert.equal(bodyDisposed, 0, "the body's own geometry is the body's: never disposed by the effect");
  assert.deepEqual(scene.children, [body]);
  // after teardown everything is a quiet no-op
  vfx.dispose();
  vfx.update(1 / 60);
  vfx.bind(body);
  assert.equal(vfx.play({ source: body, from: { x: 0, y: 0, z: 0 }, to: { x: 3.5, y: 0, z: 0 } }), false);
  assert.equal(vfx.describe().objects, 0);
});

test('assets that fail to load leave the dodge without an effect, quietly; a teardown before they arrive frees them', async () => {
  const scene = new THREE.Scene();
  const warned = [];
  const original = globalThis.console.warn;
  globalThis.console.warn = (...args) => { warned.push(args); };
  try {
    const failing = createBlinkDodgeVfx({ scene, loadAssets: () => Promise.reject(new Error('offline')) });
    assert.equal(await failing.ready, false);
    assert.equal(warned.length, 1);
    assert.equal(failing.play({ source: new THREE.Group(), from: { x: 0, y: 0, z: 0 }, to: { x: 3, y: 0, z: 0 } }), false);
    failing.update(1 / 60);
    failing.dispose();
  } finally {
    globalThis.console.warn = original;
  }
  const assets = await shippedAssets();
  let freed = 0;
  assets.trailGeometry.addEventListener('dispose', () => { freed++; });
  assets.inkTexture.addEventListener('dispose', () => { freed++; });
  let deliver;
  const late = createBlinkDodgeVfx({ scene, loadAssets: () => new Promise((resolve) => { deliver = resolve; }) });
  await Promise.resolve();
  late.dispose();
  deliver(assets);
  assert.equal(await late.ready, false);
  assert.equal(freed, 2, 'assets that arrive after the teardown are disposed at once');
  assert.deepEqual(scene.children, []);
});

// ------------------------------------------------------------------------------------------- both shader versions

test('the GLSL (classic renderer) skins and morphs the afterimage and finishes like the game\'s other effects', () => {
  const source = text('src/components/game3d/vfx/Game3DBlinkDodgeVfx.mjs');
  for (const chunk of ['morphtarget_pars_vertex', 'skinning_pars_vertex', 'morphnormal_vertex', 'skinbase_vertex',
    'skinnormal_vertex', 'morphtarget_vertex', 'skinning_vertex']) assert.match(source, new RegExp(`#include <${chunk}>`), chunk);
  assert.equal((source.match(/#include <tonemapping_fragment>\s*#include <colorspace_fragment>/g) || []).length, 2);
  assert.doesNotMatch(source, /PointLight|SpotLight|DirectionalLight/, 'no lights');
  assert.match(source, /setNodeTwin\(material, createBlinkAfterimageTwin\)/);
  assert.match(source, /setNodeTwin\(material, \(classic\) => createBlinkTrailTwin\(classic, STRAND_ATTRIBUTE\)\)/);
});

// three r171 writes a material's WGSL without a GPU: a WebGPURenderer that is never initialised, with a device stub
function shadersOf(material, mesh) {
  const renderer = new WGPU.WebGPURenderer({ canvas: {} });
  renderer.backend.device = { features: new Set(), limits: {} };
  const scene = new WGPU.Scene(), camera = new WGPU.PerspectiveCamera();
  scene.add(mesh);
  const builder = renderer.backend.createNodeBuilder(mesh, renderer);
  Object.assign(builder, { scene, camera, material, lightsNode: renderer.lighting.getNode(scene, camera) });
  builder.context.material = material;
  builder.build();
  return { vertex: builder.vertexShader, fragment: builder.fragmentShader };
}
const FRAGMENT_ONLY = /\b(dpdx|dpdy|fwidth|textureSample)\s*\(/;

test('the node twins (WebGPU) build to valid-looking WGSL: the stroke, and the afterimage skinned with shape keys', async () => {
  const assets = await shippedAssets();
  const scene = new THREE.Scene();
  const body = await loadBody('Eve');
  scene.add(body);
  const vfx = createBlinkDodgeVfx({ scene, loadAssets: async () => assets, random: seeded });
  await vfx.ready;
  vfx.bind(body);
  // the stroke
  const strokeMaterial = strokesOf(scene)[0].material;
  const strokeTwin = resolveNodeTwin(strokeMaterial);
  assert.ok(strokeTwin?.isNodeMaterial);
  assert.deepEqual([strokeTwin.transparent, strokeTwin.depthWrite, strokeTwin.premultipliedAlpha, strokeTwin.side],
    [true, false, true, THREE.DoubleSide], 'the render state follows the classic material');
  const stroke = shadersOf(strokeTwin, new WGPU.Mesh(assets.trailGeometry, strokeTwin));
  assert.doesNotMatch(stroke.vertex, FRAGMENT_ONLY);
  assert.match(stroke.vertex, /blinkStrand/);
  assert.equal((stroke.fragment.match(/textureSample\s*\(/g) || []).length, 2, 'two reads of the ink mask');
  // the afterimage, on the body mesh that has shape keys
  const ghost = ghostsOf(scene).find((g) => g.geometry.morphAttributes.position?.length);
  const ghostTwin = resolveNodeTwin(ghost.material);
  assert.ok(ghostTwin?.isNodeMaterial);
  assert.deepEqual([ghostTwin.transparent, ghostTwin.depthWrite, ghostTwin.premultipliedAlpha, ghostTwin.side],
    [true, false, true, THREE.FrontSide]);
  const skinned = new WGPU.SkinnedMesh(ghost.geometry, ghostTwin);
  skinned.bind(ghost.skeleton, ghost.bindMatrix);
  const afterimage = shadersOf(ghostTwin, skinned);
  assert.doesNotMatch(afterimage.vertex, FRAGMENT_ONLY);
  assert.match(afterimage.vertex, /skinIndex/, 'skinned by three');
  assert.match(afterimage.vertex, /texture_2d_array/, 'with the shape keys (their texture)');
  assert.equal((afterimage.fragment.match(/textureSample\s*\(/g) || []).length, 3, 'three reads of the ink mask');
  // the twins read the classic material's own uniform objects: one set of values drives both renderers
  ghost.material.uniforms.uFade.value = 0.25;
  assert.equal(ghostTwin.uniforms, ghost.material.uniforms);
  // direct factory calls work on a bare material too
  assert.ok(createBlinkAfterimageTwin(ghost.material).isNodeMaterial);
  assert.ok(createBlinkTrailTwin(strokeMaterial, 'blinkStrand').isNodeMaterial);
  vfx.dispose();
});

// ------------------------------------------------------------------------------------------------- other players

// The real manager, bundled as tests/game3d-remote-weapon-combos.test.mjs does; the archer FBX loader is never
// called (the avatar comes through options.loadAssets: a fused body, freshly loaded).
const bundled = await build({
  entryPoints: ['src/components/game3d/RemotePlayersManager.jsx'],
  bundle: true, write: false, format: 'esm', platform: 'node',
  plugins: [{ name: 'remote-players-fixtures', setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: import.meta.resolve('three'), external: true }));
    b.onResolve({ filter: /^three\/examples\/jsm\// }, (args) => ({
      path: import.meta.resolve(args.path.endsWith('.js') ? args.path : `${args.path}.js`), external: true }));
    b.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'fixture' }));
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const useEffect=()=>{};export const useRef=()=>({});', loader: 'js' }));
  } }],
});
const { createRemotePlayersManager } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
const previousWindow = globalThis.window;
after(() => { globalThis.window = previousWindow; });
const flush = async () => { for (let i = 0; i < 24; i++) await Promise.resolve(); await new Promise((resolve) => { setImmediate(resolve); }); };

test("another player's blink: their avatar leaves an afterimage, is unseen, and reappears at the far end of a stroke", async () => {
  globalThis.window = Object.assign(new globalThis.EventTarget(), { location: { search: '' } });
  const send = (type, detail) => globalThis.window.dispatchEvent(new globalThis.CustomEvent(type, { detail }));
  const avatar = await loadBody('Eve');
  const clip = (name) => avatar.animations.find((c) => c.name === name);
  const scene = new THREE.Scene();
  const calls = [];
  const real = createBlinkDodgeVfx({ scene, loadAssets: shippedAssets, random: seeded });
  await real.ready;
  const blinkDodgeVfx = { ...real,
    prepare: (source) => { calls.push(['prepare']); return real.prepare(source); },
    release: (source) => { calls.push(['release']); return real.release(source); },
    afterimage: (o) => { calls.push(['afterimage', [o.at.x, o.at.y, o.at.z]]); return real.afterimage(o); },
    trail: (o) => { calls.push(['trail', [o.from.x, o.from.y, o.from.z], [o.to.x, o.to.y, o.to.z]]); return real.trail(o); } };
  const manager = createRemotePlayersManager(scene, { loadAssets: async () => ({ model: avatar, idleClip: clip('Idle'), runClip: clip('Run') }) });
  manager.setBlinkDodgeVfx(blinkDodgeVfx); // as the world does, right after making the manager
  const packet = (over) => ({ player_id: 'p1', display_name: 'Rin', x: 0, y: 1, z: 0, yaw: 0, anim: 'idle', last_update: 1000, ...over });
  await flush();
  send('multiplayerPlayersUpdate', { players: [packet()] });
  const remote = manager.getRemotes().get('p1');
  assert.ok(remote, 'the avatar is in the world');
  assert.deepEqual(calls, [['prepare']], 'its ghosts are made when it arrives');
  assert.equal(ghostsOf(scene).length, 4);
  const shownParts = () => remote.group.children.filter((c) => c.visible).length;
  const parts = shownParts();
  assert.ok(parts >= 2, 'the body and the ring under it');
  manager.update(1 / 60);
  scene.updateMatrixWorld(true);

  // the blink's first packet is already partway along; the avatar is still drawn at the start
  send('webrtcMovementUpdate', packet({ x: 1.5, anim: BLINK_DODGE_ANIM, last_update: 1100 }));
  assert.deepEqual(calls.at(-1), ['afterimage', [0, 1, 0]], 'the afterimage is left where the avatar is drawn');
  assert.equal(real.describe().afterimages, 1);
  assert.equal(shownParts(), 0, 'the avatar is unseen');
  assert.equal(remote.group.visible, true, 'by its parts: the group flag belongs to the remotes toggle');
  for (let i = 0; i < 6; i++) { manager.update(1 / 60); assert.equal(remote.group.position.x, 0, 'unseen, it is not slid along'); }
  send('webrtcMovementUpdate', packet({ x: 3.5, anim: BLINK_DODGE_ANIM, last_update: 1150 }));
  assert.equal(calls.filter((c) => c[0] === 'afterimage').length, 1, 'one afterimage per blink');
  // its time is up: it reappears at the newest position, the stroke between the two spots
  let frames = 6;
  while (shownParts() === 0 && frames < 60) { manager.update(1 / 60); frames++; }
  assert.ok(frames / 60 >= BLINK_DODGE.vanishSeconds && frames / 60 <= BLINK_DODGE.signalSeconds, `${frames} frames unseen`);
  assert.equal(shownParts(), parts, 'every part is back');
  assert.equal(remote.group.position.x, 3.5, 'at the landing spot, not sliding there');
  assert.deepEqual(calls.at(-1), ['trail', [0, 1, 0], [3.5, 1, 0]]);
  assert.equal(real.describe().trails, 1);
  // late packets of the same blink, then walking on
  send('webrtcMovementUpdate', packet({ x: 3.5, anim: BLINK_DODGE_ANIM, last_update: 1250 }));
  send('webrtcMovementUpdate', packet({ x: 3.6, anim: 'walk', last_update: 1400 }));
  manager.update(1 / 60);
  assert.equal(calls.filter((c) => c[0] === 'afterimage').length, 1);
  assert.equal(shownParts(), parts);
  // a packet from before the blink, arriving late, starts nothing
  send('webrtcMovementUpdate', packet({ anim: BLINK_DODGE_ANIM, last_update: 1300 }));
  assert.equal(calls.filter((c) => c[0] === 'afterimage').length, 1);
  // an avatar switched off by the legacy-remotes toggle blinks without effects
  remote.group.visible = false;
  send('webrtcMovementUpdate', packet({ x: 3.6, z: 1, anim: BLINK_DODGE_ANIM, last_update: 2000 }));
  for (let i = 0; i < 30; i++) manager.update(1 / 60);
  assert.equal(calls.filter((c) => c[0] === 'afterimage' || c[0] === 'trail').length, 2, 'no effect for an avatar nobody sees');
  assert.equal(shownParts(), parts);
  remote.group.visible = true;
  send('webrtcMovementUpdate', packet({ x: 3.6, z: 1, anim: 'idle', last_update: 2400 }));
  // the next blink is its own; the player leaves in the middle of it and the ghosts go with the avatar
  send('webrtcMovementUpdate', packet({ x: 3.6, z: 3, anim: BLINK_DODGE_ANIM, last_update: 3000 }));
  assert.equal(calls.filter((c) => c[0] === 'afterimage').length, 2);
  send('multiplayerPlayersUpdate', { players: [] });
  assert.equal(manager.getRemotes().size, 0);
  assert.deepEqual(calls.at(-1), ['release']);
  assert.equal(ghostsOf(scene).length, 0);
  manager.dispose();
  real.dispose();
  assert.equal(scene.getObjectByName('AXE_BlinkDodgeVfx'), undefined);
});

test('without the effect a remote blink still hides the avatar and puts it down at the landing spot', async () => {
  globalThis.window = Object.assign(new globalThis.EventTarget(), { location: { search: '' } });
  const send = (type, detail) => globalThis.window.dispatchEvent(new globalThis.CustomEvent(type, { detail }));
  const avatar = await loadBody('Adam');
  const clip = (name) => avatar.animations.find((c) => c.name === name);
  const scene = new THREE.Scene();
  const manager = createRemotePlayersManager(scene, { loadAssets: async () => ({ model: avatar, idleClip: clip('Idle'), runClip: clip('Run') }) });
  await flush();
  const packet = (over) => ({ player_id: 'p2', x: 0, y: 1, z: 0, yaw: 0, anim: 'idle', last_update: 10, ...over });
  send('multiplayerPlayersUpdate', { players: [packet()] });
  const remote = manager.getRemotes().get('p2');
  // the guest transport's path: the presence list itself carries the blink
  send('multiplayerPlayersUpdate', { players: [packet({ z: -3.5, anim: BLINK_DODGE_ANIM, last_update: 20 })] });
  assert.ok(remote.group.children.every((c) => !c.visible));
  for (let i = 0; i < 20; i++) manager.update(1 / 60);
  assert.ok(remote.group.children.some((c) => c.visible));
  assert.equal(remote.group.position.z, -3.5);
  manager.dispose();
});

test('the manager and the world hand the blink to other players through the packets they already send', () => {
  const manager = text('src/components/game3d/RemotePlayersManager.jsx');
  assert.match(manager, /if \(r\.blink\.note\(anim\)\) startBlink\(r\);/);
  assert.match(manager, /if \(r\.blink\.isHidden\(\)\) \{\s*if \(!r\.blink\.update\(delta\)\) return;\s*endBlink\(r\);/);
  assert.match(manager, /blinkVfx\?\.release\?\.\(r\.group\);/);
  // the three transports carry `anim` as it is: the data channel, the guests' socket, the presence rows
  assert.match(text('src/components/game/MultiplayerSystem.jsx'), /x: s\.x, y: s\.y, z: s\.z, yaw: s\.yaw, anim: s\.anim,/);
  const guests = text('src/components/game3d/network/guestWorldPresence.mjs');
  assert.match(guests, /\/\^\[A-Za-z0-9_-\]\{1,48\}\$\/\.test\(pose\.anim\)\?pose\.anim:'idle'/);
  assert.match(BLINK_DODGE_ANIM, /^[A-Za-z0-9_-]{1,48}$/);
});
