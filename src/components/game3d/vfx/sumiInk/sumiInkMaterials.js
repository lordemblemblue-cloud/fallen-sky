// The attack ink's two materials (docs/game3d/SUMI_INK_ATTACKS_20261128.md). Each is a classic ShaderMaterial (GLSL,
// drawn by the WebGL fallback) with a node twin in TSL (sumiInkNodes.mjs, drawn by WebGPURenderer in its place); both
// read the same uniform objects. Unlit, no lights, no fog; straight-alpha blending over the scene, no depth writes.
import * as THREE from 'three';
import { setNodeTwin, disposeNodeTwin } from '../../../../lib/webgpuMaterialTwins.js';
import { createSplashTwin, createStrokeTwin } from './sumiInkNodes.mjs';
import { SUMI_INK_BLACK, SUMI_INK_SHEEN, SUMI_INK_LOOK, inkSrgbToLinear } from './sumiInkPalette.mjs';
import { SUMI_INK_ATLAS } from './sumiInkAtlas.mjs';
import { SUMI_INK_TIMING } from './sumiInkTiming.mjs';

const INK_COMMON = /* glsl */`
uniform vec3 uInkBlack;
uniform vec3 uSheen;
uniform vec4 uLook;
uniform vec2 uLook2;
float sumiHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sumiNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sumiHash(i), sumiHash(i + vec2(1.0, 0.0)), u.x), mix(sumiHash(i + vec2(0.0, 1.0)), sumiHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// black where the ink lies deep, the weapon's colour where it thins and in the bleed past its edge, a wet glass
// highlight; dry (0..1.15) dissolves the thinnest ink first. Premultiplied rgb + alpha.
vec4 sumiInk(vec4 c, vec3 color, float dry, float haloFade, float n) {
  float a = c.a;
  float thin = c.r / max(a, 1e-3);
  float core = smoothstep(uLook.x, uLook.y, thin);
  vec3 body = mix(color * uLook.z, uInkBlack, core);
  float keep = smoothstep(dry - 0.1, dry + 0.05, thin * 0.85 + 0.15 + (n - 0.5) * 0.3);
  float aBody = a * keep;
  float halo = c.g * (1.0 - a) * uLook.w * haloFade;
  float rim = smoothstep(0.15, 0.5, a) * (1.0 - smoothstep(0.5, 0.95, a));
  float sheen = c.b / max(a, 1e-3);
  vec3 rgb = body * aBody + color * halo + uSheen * (sheen * uLook2.x + rim * uLook2.y) * aBody;
  return vec4(rgb, aBody + halo * (1.0 - aBody));
}
`;
const INK_FINISH = /* glsl */`
  if (ink.a < 0.004) discard;
  gl_FragColor = vec4(ink.rgb / max(ink.a, 1e-4), ink.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const { splash: SPLASH, brush: BRUSH } = SUMI_INK_ATLAS;
const f1 = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));

// Instanced quads: the hit splashes, the bow's release flicks and the drops flung off them. One quad per instance;
// position.xy is the quad's corner (-0.5..0.5). Billboards in view space, their +x along the spray (a drop: along its
// current speed); a dead instance is moved out of the clip volume.
export const SPLASH_VERTEX = /* glsl */`
attribute vec4 iA; // origin.xyz (world), birth (s, effect clock)
attribute vec4 iB; // velocity.xyz (m/s), life (s)
attribute vec4 iC; // spray direction.xyz (world), size (m)
attribute vec4 iD; // colour.rgb (linear), seed
attribute vec4 iE; // kind (0 splash, 1 flick, 2 drop), first cell, frames, grow (s)
uniform float uTime;
uniform float uGravity;
varying vec2 vUv0;
varying vec2 vUv1;
varying float vBlend;
varying vec3 vColor;
varying float vSeed;
varying float vAge;
varying vec2 vLocal;
vec2 cellUv(float cell, vec2 local) {
  float row = floor(cell / ${f1(SPLASH.grid)});
  return (vec2(cell - row * ${f1(SPLASH.grid)}, ${f1(SPLASH.grid - 1)} - row) + local) / ${f1(SPLASH.grid)};
}
void main() {
  float age = uTime - iA.w;
  float life = iB.w;
  float kind = iE.x;
  float isDrop = step(1.5, kind);
  float isFlick = step(0.5, kind) * step(kind, 1.5);
  float fallTime = uGravity * isDrop * age;
  vec3 p = iA.xyz + iB.xyz * age + vec3(0.0, -0.5 * fallTime * age, 0.0);
  vec3 curVel = iB.xyz + vec3(0.0, -fallTime, 0.0);
  vec4 viewP = modelViewMatrix * vec4(p, 1.0);
  vec3 dirW = mix(iC.xyz, curVel, isDrop);
  vec2 dirV = (modelViewMatrix * vec4(dirW, 0.0)).xy;
  float dl = length(dirV);
  vec2 dir = dl > 1e-5 ? dirV / max(dl, 1e-5) : vec2(1.0, 0.0);
  vec2 side = vec2(-dir.y, dir.x);
  float size = iC.w;
  float pop = mix(1.0, smoothstep(0.0, 0.06, age), isDrop);
  float stretch = mix(1.0, clamp(length(curVel) * 0.12, 0.0, 1.6) + 1.0, isDrop);
  float anchor = isFlick * ${f1(0.5 - SPLASH.flick.originU)};
  vec2 corner = position.xy;
  vec2 offset = dir * ((corner.x + anchor) * size * stretch) + side * (corner.y * size);
  // pulled towards the camera so a splash lies over the body it hit instead of cutting into it
  float pull = size * (isDrop > 0.5 ? 0.0 : (isFlick > 0.5 ? 0.15 : 0.45));
  vec4 shifted = vec4(viewP.xy + offset * pop, min(viewP.z + pull, -0.05), viewP.w);
  float alive = step(0.0, age) * step(age, life);
  gl_Position = alive > 0.5 ? projectionMatrix * shifted : vec4(2.0, 2.0, 2.0, 1.0);
  float frames = max(1.0, iE.z);
  float f = clamp(age / max(1e-3, iE.w), 0.0, 1.0) * (frames - 1.0);
  float f0 = floor(f);
  vec2 local = (corner + 0.5) * 0.992 + 0.004;
  vUv0 = cellUv(iE.y + f0, local);
  vUv1 = cellUv(iE.y + min(f0 + 1.0, frames - 1.0), local);
  vBlend = f - f0;
  vColor = iD.rgb;
  vSeed = iD.w;
  vAge = clamp(age / max(1e-3, life), 0.0, 1.0);
  vLocal = local;
}
`;
export const SPLASH_FRAGMENT = /* glsl */`
uniform sampler2D uAtlas;
varying vec2 vUv0;
varying vec2 vUv1;
varying float vBlend;
varying vec3 vColor;
varying float vSeed;
varying float vAge;
varying vec2 vLocal;
${INK_COMMON}
void main() {
  vec4 c = mix(texture2D(uAtlas, vUv0), texture2D(uAtlas, vUv1), vBlend);
  float n = sumiNoise(vLocal * 23.0 + vSeed * 17.0);
  float dry = smoothstep(0.3, 1.0, vAge) * 1.15;
  vec4 ink = sumiInk(c, vColor, dry, 1.0 - smoothstep(0.15, 0.7, vAge), n);
${INK_FINISH}
}
`;

// Brush strokes: ribbons in world space laid along a blade's arc. inkA = (u along the swing 0..1, v across 0 inner
// .. 1 outer, birth, stroke variant 0..3), inkB = (colour.rgb linear, seed).
export const STROKE_VERTEX = /* glsl */`
attribute vec4 inkA;
attribute vec4 inkB;
uniform float uTime;
varying vec2 vUv;
varying float vAge;
varying vec3 vColor;
varying float vSeed;
varying float vU;
varying float vV;
void main() {
  gl_Position = projectionMatrix * (modelViewMatrix * vec4(position, 1.0));
  vUv = vec2(${f1(BRUSH.u0)} + inkA.x * ${f1(BRUSH.u1 - BRUSH.u0)},
    (${f1(BRUSH.strokes - 1)} - inkA.w + clamp(inkA.y, 0.004, 0.996)) / ${f1(BRUSH.strokes)});
  vAge = uTime - inkA.z;
  vColor = inkB.rgb;
  vSeed = inkB.w;
  vU = inkA.x;
  vV = inkA.y;
}
`;
export const STROKE_FRAGMENT = /* glsl */`
uniform sampler2D uAtlas;
uniform float uDryHold;
uniform float uDry;
varying vec2 vUv;
varying float vAge;
varying vec3 vColor;
varying float vSeed;
varying float vU;
varying float vV;
${INK_COMMON}
void main() {
  vec4 c = texture2D(uAtlas, vUv);
  float t = clamp((vAge - uDryHold) / max(uDry, 1e-3), 0.0, 1.0);
  float n = sumiNoise(vec2(vU * 40.0, vV * 6.0) + vSeed * 13.0);
  vec4 ink = sumiInk(c, vColor, smoothstep(0.0, 1.0, t) * 1.15, 1.0 - smoothstep(0.0, 0.5, t), n);
${INK_FINISH}
}
`;

/** The effect clock every ink material reads (seconds; sumiInkEffects.js advances it). */
export function createInkClock() {
  return { value: 0 };
}

function lookUniforms(clock, atlas) {
  const black = inkSrgbToLinear(SUMI_INK_BLACK);
  const sheen = inkSrgbToLinear(SUMI_INK_SHEEN);
  return {
    uTime: clock,
    uAtlas: { value: atlas },
    uInkBlack: { value: new THREE.Vector3(...black) },
    uSheen: { value: new THREE.Vector3(...sheen) },
    uLook: { value: new THREE.Vector4(SUMI_INK_LOOK.coreFrom, SUMI_INK_LOOK.coreTo, SUMI_INK_LOOK.colorKeep, SUMI_INK_LOOK.haloAlpha) },
    uLook2: { value: new THREE.Vector2(SUMI_INK_LOOK.sheen, SUMI_INK_LOOK.rim) },
  };
}

function inkMaterial(name, vertexShader, fragmentShader, uniforms) {
  const material = new THREE.ShaderMaterial({
    name, uniforms, vertexShader, fragmentShader,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, blending: THREE.NormalBlending,
    fog: false, lights: false, toneMapped: true,
  });
  return material;
}

/** The splash / flick / drop quads' material over the splash atlas. */
export function createSplashMaterial(atlas, clock = createInkClock()) {
  const material = inkMaterial('SumiInkSplash', SPLASH_VERTEX, SPLASH_FRAGMENT,
    { ...lookUniforms(clock, atlas), uGravity: { value: 9.8 } });
  setNodeTwin(material, createSplashTwin);
  return material;
}

/** The brush strokes' material over the brush atlas. */
export function createStrokeMaterial(atlas, clock = createInkClock()) {
  const material = inkMaterial('SumiInkStroke', STROKE_VERTEX, STROKE_FRAGMENT,
    { ...lookUniforms(clock, atlas), uDryHold: { value: SUMI_INK_TIMING.strokeHold }, uDry: { value: SUMI_INK_TIMING.strokeDry } });
  setNodeTwin(material, createStrokeTwin);
  return material;
}

/** Dispose a material made here together with its node twin. */
export function disposeInkMaterial(material) {
  if (!material) return;
  disposeNodeTwin(material);
  material.dispose();
}
