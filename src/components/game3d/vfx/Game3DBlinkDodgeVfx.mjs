// The blink dodge's two effects (owner 2026-11-28; player/game3dBlinkDodge.mjs), in the world's sumi-e look with a
// glass finish and three mineral pigments (jade, azurite, a touch of cinnabar) over ink:
//
//   the afterimage   the body exactly as it was last drawn, left standing where the hero vanished: brush strokes of
//                    ink inside a glass-bright outline, dissolving like ink in water toward where they went;
//   the trail        a very light brush stroke from where they stood to where they arrive, laid as they travel,
//                    letting go from its start.
//
// Assets (made in Blender, tools/game3d-blink-dodge/build_blink_dodge_fx.py): the trail mesh and the ink mask.
//
// The afterimage costs no copy of the body: for each of its meshes a ghost mesh shares the geometry and is bound to
// a FROZEN copy of the skeleton's bone matrices (and the mesh's shape-key weights), taken when the blink starts.
// Ghosts live at the scene root and are hidden except while an afterimage fades, or for their first few draws (unseen,
// fully faded), which build their shaders at load instead of at the first blink. Both renderers: the classic
// WebGLRenderer runs the GLSL below, WebGPURenderer the node twins (Game3DBlinkDodgeVfxNodes.mjs).
// Nothing here touches movement, combat or the network; other players' blinks call the same two effects.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { setNodeTwin, disposeNodeTwin } from '../../../lib/webgpuMaterialTwins.js';
import { createBlinkAfterimageTwin, createBlinkTrailTwin } from './Game3DBlinkDodgeVfxNodes.mjs';

export const BLINK_DODGE_VFX = Object.freeze({
  trailUrl: '/game3d/vfx/blink-dodge/blink_dodge_fx.glb',
  inkUrl: '/game3d/vfx/blink-dodge/blink_ink.png',
  trailMesh: 'BlinkDodge_Trail',
  afterimageSeconds: 0.55,
  trailSeconds: 0.5, // the stroke's fade, once it is laid
  trailStrength: 0.5, // "very light"
  trails: 3, // strokes that can show at once (quick blinks in a row, other players')
  minTrailLength: 0.0762, // metres (3 inches): shorter blocked moves leave only the origin echo
  bodyHeight: 1.7,
  trailHeight: 0.56, // of the body's height: the stroke runs at the chest
  warmDraws: 6, // unseen draws a new ghost or stroke gets, so its shader is built before it is needed
  resyncSeconds: 1, // how often the hero's ghosts are matched to the meshes they wear now
  // sRGB: sumi ink, and the mineral pigments of ink painting under glass
  palette: Object.freeze({ ink: 0x0e1533, jade: 0x2fe0b5, azurite: 0x2b57e8, cinnabar: 0xff4b3a, glint: 0xf4fbff }),
});

const STRAND_ATTRIBUTE = 'blinkStrand'; // per strand: x its seed, y its kind (0 stroke, 0.5 thread, 1 dash)
const GLINT_LIGHT = 'vec3(-0.35, 0.75, 0.55)'; // over the viewer's left shoulder, in view space

const PALETTE_UNIFORMS = /* glsl */`
uniform vec3 uInkColor;
uniform vec3 uJade;
uniform vec3 uAzurite;
uniform vec3 uCinnabar;
uniform vec3 uGlint;`;

const AFTERIMAGE_VERTEX = /* glsl */`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
varying vec3 vBlinkWorld;
varying vec3 vBlinkNormal;
varying vec3 vBlinkView;
void main() {
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 blinkWorld = modelMatrix * vec4(transformed, 1.0);
  vec4 blinkView = viewMatrix * blinkWorld;
  vBlinkWorld = blinkWorld.xyz;
  vBlinkNormal = transformedNormal;
  vBlinkView = -blinkView.xyz;
  gl_Position = projectionMatrix * blinkView;
}`;
const AFTERIMAGE_FRAGMENT = /* glsl */`
uniform sampler2D uInk;
uniform vec3 uOrigin;
uniform vec2 uTravel;
uniform float uHeight;
uniform float uFade;
uniform float uSeed;
uniform float uStrength;
${PALETTE_UNIFORMS}
varying vec3 vBlinkWorld;
varying vec3 vBlinkNormal;
varying vec3 vBlinkView;
void main() {
  vec3 n = normalize(vBlinkNormal);
  vec3 v = normalize(vBlinkView);
  float grazing = 1.0 - abs(dot(n, v));
  float line = smoothstep(0.6, 0.86, grazing); // the contour, drawn in ink
  float band = smoothstep(0.1, 0.62, grazing); // glass, brightening toward the contour
  vec3 local = vBlinkWorld - uOrigin;
  float h = clamp(local.y / uHeight, 0.0, 1.0);
  float side = local.x * 0.8 + local.z * 0.6;
  // long brush strokes down the body (the mask's streaks run along U), sliding as the ink runs
  float streak = texture2D(uInk, vec2(local.y * 0.3 + uFade * 0.22 + uSeed, side * 0.34 + uSeed * 3.1)).r;
  // the wash it dissolves in, read on two planes so no side of the body smears
  float wash = 0.5 * (texture2D(uInk, vec2(local.x, local.y) * 0.42 + uSeed).g
    + texture2D(uInk, vec2(local.z, local.y) * 0.42 + uSeed * 1.7).g);
  // drawn toward the landing spot: the far side lets go first, the feet last
  float pull = clamp(0.5 + dot(local.xz, uTravel) / 0.8, 0.0, 1.0);
  float gone = uFade * 1.45 - 0.3 * pull - 0.12 * (1.0 - h);
  float keep = smoothstep(gone - 0.05, gone + 0.1, wash);
  // a thin line right where the wash is eating it
  float bleed = smoothstep(gone - 0.04, gone + 0.02, wash) * (1.0 - smoothstep(gone + 0.02, gone + 0.075, wash))
    * smoothstep(0.12, 0.4, uFade);
  // glass: one hard glint and a faint sheen
  vec3 hv = normalize(${GLINT_LIGHT} + v);
  float ndh = max(dot(n * (dot(n, v) < 0.0 ? -1.0 : 1.0), hv), 0.0);
  float glint = 0.8 * pow(ndh, 64.0) + 0.03 * pow(ndh, 8.0);
  vec3 pigment = mix(uAzurite, uJade, smoothstep(0.15, 0.95, h));
  vec3 col = mix(pigment, uInkColor, line * 0.92);
  col = mix(col, uCinnabar, bleed * 0.85);
  // inside the contour: a pale wash, laid in brush strokes with the paper showing between them
  float body = 0.06 + 0.34 * streak * streak;
  float alpha = clamp(body + band * 0.5 + line * 0.42, 0.0, 1.0) * keep * (1.0 - uFade * uFade) * uStrength;
  gl_FragColor = vec4(col * alpha + uGlint * glint * keep * (1.0 - uFade) * uStrength, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const TRAIL_VERTEX = /* glsl */`
attribute vec2 ${STRAND_ATTRIBUTE};
varying vec2 vBlinkUv;
varying vec2 vBlinkStrand;
varying vec3 vBlinkNormal;
varying vec3 vBlinkView;
void main() {
  vBlinkUv = uv;
  vBlinkStrand = ${STRAND_ATTRIBUTE};
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vBlinkNormal = normalMatrix * normal;
  vBlinkView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const TRAIL_FRAGMENT = /* glsl */`
uniform sampler2D uInk;
uniform float uHead;
uniform float uFade;
uniform float uSeed;
uniform float uLength;
uniform float uStrength;
${PALETTE_UNIFORMS}
varying vec2 vBlinkUv;
varying vec2 vBlinkStrand;
varying vec3 vBlinkNormal;
varying vec3 vBlinkView;
void main() {
  float along = vBlinkUv.x;
  float across = vBlinkUv.y;
  float seed = vBlinkStrand.x + uSeed;
  float isStroke = 1.0 - step(0.25, vBlinkStrand.y);
  // laid from where the hero stood toward where they arrive
  float laid = smoothstep(uHead + 0.015, uHead - 0.09, along);
  float metres = along * uLength; // the bristles keep their size whatever the blink's reach
  vec4 mask = texture2D(uInk, vec2(metres * 0.21 + seed, across * 0.13 + seed * 3.7));
  float wash = texture2D(uInk, vec2(metres * 0.3 + seed * 1.3, across * 0.4 + uFade * 0.12 + seed)).g;
  float centre = 1.0 - abs(across * 2.0 - 1.0);
  float soft = smoothstep(0.0, mix(0.9, 0.3 + 0.45 * (1.0 - mask.r), isStroke), centre);
  // the stroke is dry-brushed: the bristles' gaps show through it
  float bristle = mix(1.0, 0.12 + 0.88 * mask.r * mask.r, isStroke);
  // it lets go from its start: the far end is the last to fade
  float gone = uFade * 1.4 - 0.4 * along;
  float keep = smoothstep(gone - 0.06, gone + 0.12, wash);
  vec3 col = mix(uJade, uAzurite, smoothstep(0.05, 0.62, along));
  col = mix(col, uCinnabar, smoothstep(0.86, 0.96, along)); // the tip: a touch of cinnabar
  col = mix(col, uInkColor, isStroke * (1.0 - mask.r) * 0.55);
  vec3 n = normalize(vBlinkNormal);
  vec3 v = normalize(vBlinkView);
  float glint = pow(abs(dot(n, normalize(${GLINT_LIGHT} + v))), 64.0) * mix(1.0, mask.r, isStroke);
  float wet = smoothstep(uHead - 0.16, uHead - 0.03, along) * laid; // the wet tip of the stroke as it is laid
  float alpha = laid * soft * bristle * keep * (1.0 - uFade * uFade) * uStrength * mix(0.9, 0.7, isStroke);
  float light = glint * 0.3 + wet * 0.22 + mask.b * 0.4;
  gl_FragColor = vec4(col * alpha + uGlint * light * alpha, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function paletteUniforms(palette) {
  return {
    uInkColor: { value: new THREE.Color(palette.ink) }, uJade: { value: new THREE.Color(palette.jade) },
    uAzurite: { value: new THREE.Color(palette.azurite) }, uCinnabar: { value: new THREE.Color(palette.cinnabar) },
    uGlint: { value: new THREE.Color(palette.glint) },
  };
}

function afterimageMaterial(ink, palette) {
  const material = new THREE.ShaderMaterial({
    name: 'AXE_BlinkAfterimage',
    vertexShader: AFTERIMAGE_VERTEX,
    fragmentShader: AFTERIMAGE_FRAGMENT,
    uniforms: {
      uInk: { value: ink }, uOrigin: { value: new THREE.Vector3() }, uTravel: { value: new THREE.Vector2() },
      uHeight: { value: BLINK_DODGE_VFX.bodyHeight }, uFade: { value: 1 }, uSeed: { value: 0 }, uStrength: { value: 1 },
      ...paletteUniforms(palette),
    },
    transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.FrontSide, fog: false,
  });
  setNodeTwin(material, createBlinkAfterimageTwin); // WebGPURenderer
  return material;
}

function trailMaterial(ink, palette) {
  const material = new THREE.ShaderMaterial({
    name: 'AXE_BlinkTrail',
    vertexShader: TRAIL_VERTEX,
    fragmentShader: TRAIL_FRAGMENT,
    uniforms: {
      uInk: { value: ink }, uHead: { value: 0 }, uFade: { value: 1 }, uSeed: { value: 0 }, uLength: { value: 1 },
      uStrength: { value: BLINK_DODGE_VFX.trailStrength }, ...paletteUniforms(palette),
    },
    transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  setNodeTwin(material, (classic) => createBlinkTrailTwin(classic, STRAND_ATTRIBUTE)); // WebGPURenderer
  return material;
}

/** The trail mesh's geometry and the ink mask as the effect uses them (the strand data renamed, the mask a tiling data texture). */
export function prepareBlinkDodgeAssets({ trailGeometry, inkTexture }) {
  if (trailGeometry && !trailGeometry.getAttribute(STRAND_ATTRIBUTE) && trailGeometry.getAttribute('uv1')) {
    trailGeometry.setAttribute(STRAND_ATTRIBUTE, trailGeometry.getAttribute('uv1'));
    trailGeometry.deleteAttribute('uv1');
  }
  if (inkTexture) {
    inkTexture.wrapS = inkTexture.wrapT = THREE.RepeatWrapping;
    inkTexture.colorSpace = THREE.NoColorSpace;
    inkTexture.needsUpdate = true;
  }
  return { trailGeometry, inkTexture };
}

/** Loads the Blender-made assets. Each effect owns (and disposes) what it loads. */
export async function loadBlinkDodgeAssets({ trailUrl = BLINK_DODGE_VFX.trailUrl, inkUrl = BLINK_DODGE_VFX.inkUrl } = {}) {
  const [gltf, inkTexture] = await Promise.all([
    new GLTFLoader().loadAsync(trailUrl), new THREE.TextureLoader().loadAsync(inkUrl)]);
  let mesh = gltf.scene.getObjectByName(BLINK_DODGE_VFX.trailMesh);
  if (!mesh?.isMesh) gltf.scene.traverse((o) => { if (!mesh?.isMesh && o.isMesh) mesh = o; });
  if (!mesh?.isMesh) throw new Error('blink dodge: the trail mesh is missing from ' + trailUrl);
  return prepareBlinkDodgeAssets({ trailGeometry: mesh.geometry, inkTexture });
}

// A mesh the afterimage copies: solid parts of the body and what it wears or holds. Effects riding on the body
// (auras, sparks, veils: shader materials, anything additive, faint or not written to depth) are left out. A solid
// piece whose material is only flagged transparent (the archer avatar's clothes) still counts.
function ghostable(o) {
  if (!o?.isMesh || o.isInstancedMesh || o.userData?.blinkDodgeGhost === false) return false;
  const material = Array.isArray(o.material) ? o.material[0] : o.material;
  if (!material || material.visible === false || material.isShaderMaterial || material.blending !== THREE.NormalBlending
    || material.depthWrite === false || !(material.opacity >= 0.6)) return false;
  return !!o.geometry?.attributes?.position;
}
// For other effects that draw the hero's own meshes in this same ink and glass (the bow's spirit manifestations,
// vfx/Game3DBowSpiritVfx.mjs): the afterimage's material (with its WebGPU twin; uniforms as above) and the meshes it copies.
export const createBlinkAfterimageMaterial = (ink, palette = BLINK_DODGE_VFX.palette) => afterimageMaterial(ink, palette);
export const isBlinkGhostable = (o) => ghostable(o);
const isUnder = (o, root) => { for (let p = o; p; p = p.parent) if (p === root) return true; return false; };
// drawn now: every node from the mesh up to (not counting) the source is visible; the source's own `visible` is the
// blink's to switch
const isShown = (o, root) => { for (let p = o; p && p !== root; p = p.parent) if (p.visible === false) return false; return true; };
const noRaycast = () => {};

/**
 * createBlinkDodgeVfx({ scene }) ->
 *   ready                                   resolves true once the assets are in (false if they failed: no effect)
 *   bind(source)                            the hero's body: its ghosts are made and kept matched to what it wears
 *   prepare(source)                         any other body (another player's avatar): its ghosts are made now
 *   release(source)                         before that body is disposed or leaves
 *   afterimage({ source, at, toward, height })   the body as last drawn, left at `at` (its feet), fading
 *   trail({ from, to, seconds, height })         the stroke between two spots (feet), laid over `seconds`
 *   play({ source, from, to, seconds, height })  both, for a blink from `from` to `to`
 *   update(dt), dispose(), describe()
 * options.loadAssets: () => Promise<{ trailGeometry, inkTexture }> (tests); options.random: the seeds' source.
 */
export function createBlinkDodgeVfx({ scene, loadAssets = loadBlinkDodgeAssets, random = Math.random,
  palette = BLINK_DODGE_VFX.palette } = {}) {
  const root = new THREE.Group();
  root.name = 'AXE_BlinkDodgeVfx';
  scene?.add(root);
  const sets = new Map(); // source -> { source, material, entries: Map(mesh -> ghost), skeletons: Map(skeleton -> frozen), age, height }
  const trails = []; // { mesh, material, active, age, lay, order }
  const target = new THREE.Vector3();
  let assets = null;
  let disposed = false;
  let bound = null;
  let resync = 0;
  let order = 0;

  // -------------------------------------------------------------------------------------------- ghosts
  const fading = (set) => set.age < BLINK_DODGE_VFX.afterimageSeconds;
  const warmUp = (object, owner = null) => {
    object.userData.blinkWarm = BLINK_DODGE_VFX.warmDraws;
    object.visible = true;
    // counted in draws, not frames: behind the menus the world's loop does not tick the effect, but it draws
    object.onBeforeRender = () => {
      if (!(object.userData.blinkWarm > 0)) return;
      object.userData.blinkWarm -= 1;
      if (object.userData.blinkWarm === 0 && !(owner ? fading(owner) : object.userData.blinkActive)) object.visible = false;
    };
  };
  const addGhost = (set, src) => {
    let ghost;
    if (src.isSkinnedMesh && src.skeleton) {
      ghost = new THREE.SkinnedMesh(src.geometry, set.material);
      let frozen = set.skeletons.get(src.skeleton);
      if (!frozen) {
        // the same bones (for their count) and bind matrices; its matrices only change when a blink copies them in
        frozen = new THREE.Skeleton(src.skeleton.bones, src.skeleton.boneInverses);
        frozen.update = () => {};
        set.skeletons.set(src.skeleton, frozen);
      }
      ghost.bindMode = src.bindMode;
      ghost.bind(frozen, src.bindMatrix);
      ghost.userData.blinkSkeleton = src.skeleton;
    } else {
      ghost = new THREE.Mesh(src.geometry, set.material);
    }
    ghost.name = 'AXE_BlinkAfterimage';
    ghost.matrixAutoUpdate = false;
    ghost.frustumCulled = false; // a frozen pose: its bounds are not the skeleton's
    ghost.castShadow = false;
    ghost.receiveShadow = false;
    ghost.raycast = noRaycast;
    warmUp(ghost, set);
    root.add(ghost);
    set.entries.set(src, ghost);
  };
  const removeGhost = (set, src) => {
    const ghost = set.entries.get(src);
    if (!ghost) return;
    root.remove(ghost);
    ghost.onBeforeRender = noRaycast;
    set.entries.delete(src);
    const skeleton = ghost.userData.blinkSkeleton;
    if (skeleton && ![...set.entries.values()].some((other) => other.userData.blinkSkeleton === skeleton)) {
      set.skeletons.get(skeleton)?.dispose();
      set.skeletons.delete(skeleton);
    }
  };
  // match the ghosts to the meshes the body shows now (armour put on or taken off, a weapon drawn, hair changed)
  const sync = (set) => {
    const walk = (o) => {
      if (o.visible === false) return;
      if (ghostable(o)) {
        const ghost = set.entries.get(o);
        if (!ghost) addGhost(set, o);
        else if (ghost.geometry !== o.geometry || !!ghost.isSkinnedMesh !== !!(o.isSkinnedMesh && o.skeleton)
          || (ghost.isSkinnedMesh && ghost.userData.blinkSkeleton !== o.skeleton)) { removeGhost(set, o); addGhost(set, o); }
      }
      for (const child of o.children) walk(child);
    };
    if (ghostable(set.source)) walk(set.source); else for (const child of set.source.children) walk(child);
    for (const src of [...set.entries.keys()]) if (!isUnder(src, set.source)) removeGhost(set, src);
  };
  // Freeze the body's pose where it stands now. For a plain blink that is the pose it was last drawn in. Its world
  // matrices are refreshed first, so a body that something placed in this same tick (a dodge that starts from another
  // spot: a Phantom Blade passage, a bow manifestation) leaves its afterimage there and not a frame behind.
  const capture = (set) => {
    set.source.updateMatrixWorld(true);
    for (const [skeleton, frozen] of set.skeletons) {
      skeleton.update(); // from the bones' world matrices just refreshed
      frozen.boneMatrices.set(skeleton.boneMatrices.subarray(0, frozen.bones.length * 16));
      if (frozen.boneTexture) frozen.boneTexture.needsUpdate = true;
    }
    for (const [src, ghost] of set.entries) {
      const shown = isShown(src, set.source) && ghostable(src);
      ghost.visible = shown || ghost.userData.blinkWarm > 0;
      ghost.userData.blinkShown = shown;
      if (!shown) continue;
      if (ghost.isSkinnedMesh) {
        ghost.bindMatrix.copy(src.bindMatrix);
        // attached (the usual): the frozen bone matrices are the world pose, so the ghost stays at the origin
        if (src.bindMode === THREE.DetachedBindMode) ghost.matrix.copy(src.matrixWorld); else ghost.matrix.identity();
      } else {
        ghost.matrix.copy(src.matrixWorld);
      }
      ghost.matrixWorldNeedsUpdate = true;
      const weights = src.morphTargetInfluences;
      if (weights && ghost.morphTargetInfluences) for (let i = 0; i < weights.length; i++) ghost.morphTargetInfluences[i] = weights[i];
    }
  };
  const setFor = (source) => {
    let set = sets.get(source);
    if (!set && assets && !disposed) {
      set = { source, material: afterimageMaterial(assets.inkTexture, palette), entries: new Map(), skeletons: new Map(),
        age: Infinity, height: BLINK_DODGE_VFX.bodyHeight };
      sets.set(source, set);
      sync(set);
    }
    return set || null;
  };
  const dropSet = (source) => {
    const set = sets.get(source);
    if (!set) return;
    for (const src of [...set.entries.keys()]) removeGhost(set, src);
    for (const frozen of set.skeletons.values()) frozen.dispose();
    set.skeletons.clear();
    disposeNodeTwin(set.material);
    set.material.dispose();
    sets.delete(source);
  };

  // -------------------------------------------------------------------------------------------- strokes
  const makeTrails = () => {
    for (let i = 0; i < BLINK_DODGE_VFX.trails; i++) {
      const material = trailMaterial(assets.inkTexture, palette);
      const mesh = new THREE.Mesh(assets.trailGeometry, material);
      mesh.name = 'AXE_BlinkTrail';
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.raycast = noRaycast;
      warmUp(mesh);
      root.add(mesh);
      trails.push({ mesh, material, active: false, age: 0, lay: 0.1, order: 0 });
    }
  };

  const ready = Promise.resolve().then(() => loadAssets()).then((loaded) => {
    if (disposed) { loaded?.trailGeometry?.dispose?.(); loaded?.inkTexture?.dispose?.(); return false; }
    assets = loaded;
    makeTrails();
    if (bound) setFor(bound);
    return true;
  }).catch((error) => {
    if (!disposed) globalThis.console?.warn('[blink dodge] effect assets unavailable; the dodge works without them', error);
    return false;
  });

  const afterimage = ({ source, at, toward = null, height = BLINK_DODGE_VFX.bodyHeight } = {}) => {
    const set = source && at ? setFor(source) : null;
    if (!set) return false;
    sync(set);
    capture(set);
    const u = set.material.uniforms;
    u.uOrigin.value.set(at.x, at.y, at.z);
    const dx = toward ? toward.x - at.x : 0, dz = toward ? toward.z - at.z : 0;
    const reach = Math.hypot(dx, dz);
    if (reach > 0.05) u.uTravel.value.set(dx / reach, dz / reach); else u.uTravel.value.set(0, 0);
    u.uHeight.value = height > 0 ? height : BLINK_DODGE_VFX.bodyHeight;
    u.uSeed.value = random();
    u.uFade.value = 0;
    set.material.uniformsNeedUpdate = true;
    set.age = 0;
    return true;
  };

  const trail = ({ from, to, seconds = 0.14, height = BLINK_DODGE_VFX.bodyHeight } = {}) => {
    if (!assets || disposed || !from || !to) return false;
    const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    if (!(length >= BLINK_DODGE_VFX.minTrailLength)) return false;
    // a free stroke, or the oldest one
    const slot = trails.find((t) => !t.active) || trails.reduce((a, b) => (a.order <= b.order ? a : b));
    const tall = height > 0 ? height : BLINK_DODGE_VFX.bodyHeight;
    const lift = tall * BLINK_DODGE_VFX.trailHeight;
    const scale = tall / BLINK_DODGE_VFX.bodyHeight;
    slot.mesh.position.set(from.x, from.y + lift, from.z);
    slot.mesh.lookAt(target.set(to.x, to.y + lift, to.z)); // the mesh runs along its +Z
    slot.mesh.scale.set(scale, scale, length);
    slot.mesh.visible = true;
    slot.mesh.userData.blinkActive = true;
    const u = slot.material.uniforms;
    u.uHead.value = 0;
    u.uFade.value = 0;
    u.uSeed.value = random();
    u.uLength.value = length;
    slot.material.uniformsNeedUpdate = true;
    slot.active = true;
    slot.age = 0;
    slot.lay = Math.max(0.05, Number(seconds) || 0);
    slot.order = ++order;
    return true;
  };

  const update = (dt) => {
    if (disposed) return;
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    for (const set of sets.values()) {
      if (!fading(set)) continue;
      set.age += step;
      const fade = Math.min(1, set.age / BLINK_DODGE_VFX.afterimageSeconds);
      set.material.uniforms.uFade.value = fade;
      set.material.uniformsNeedUpdate = true;
      if (fade >= 1) for (const ghost of set.entries.values()) ghost.visible = ghost.userData.blinkWarm > 0;
    }
    for (const slot of trails) {
      if (!slot.active) continue;
      slot.age += step;
      const laid = Math.min(1, slot.age / slot.lay);
      const u = slot.material.uniforms;
      u.uHead.value = (1 - (1 - laid) * (1 - laid)) * 1.12; // past the end, so the stroke's tip is fully laid
      const fade = Math.min(1, Math.max(0, (slot.age - slot.lay) / BLINK_DODGE_VFX.trailSeconds));
      u.uFade.value = fade;
      slot.material.uniformsNeedUpdate = true;
      if (fade >= 1) {
        slot.active = false;
        slot.mesh.userData.blinkActive = false;
        slot.mesh.visible = slot.mesh.userData.blinkWarm > 0;
      }
    }
    // the hero's ghosts follow what they wear (a new piece's shader is then built before the next blink)
    resync += step;
    if (resync >= BLINK_DODGE_VFX.resyncSeconds) {
      resync = 0;
      const set = bound ? sets.get(bound) : null;
      if (set && !fading(set)) sync(set);
    }
  };

  return {
    ready,
    bind(source) { bound = source || null; if (bound) setFor(bound); },
    prepare(source) { return !!(source && setFor(source)); },
    release(source) { if (bound === source) bound = null; dropSet(source); },
    afterimage,
    trail,
    play({ source, from, to, seconds, height } = {}) {
      const left = afterimage({ source, at: from, toward: to, height });
      const drawn = trail({ from, to, seconds, height });
      return left || drawn;
    },
    update,
    describe() {
      let ghosts = 0, shown = 0, warming = 0;
      for (const set of sets.values()) for (const ghost of set.entries.values()) {
        ghosts++;
        if (ghost.visible && fading(set)) shown++;
        if (ghost.userData.blinkWarm > 0) warming++;
      }
      return { ready: !!assets, bodies: sets.size, ghosts, ghostsShown: shown, warming,
        afterimages: [...sets.values()].filter(fading).length, trails: trails.filter((t) => t.active).length,
        trailPool: trails.length, objects: root.children.length };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      bound = null;
      for (const source of [...sets.keys()]) dropSet(source);
      for (const slot of trails) {
        root.remove(slot.mesh);
        slot.mesh.onBeforeRender = noRaycast;
        disposeNodeTwin(slot.material);
        slot.material.dispose();
      }
      trails.length = 0;
      assets?.trailGeometry?.dispose?.();
      assets?.inkTexture?.dispose?.();
      assets = null;
      root.parent?.remove(root);
    },
  };
}
