// The motion of the owner's trees and plants, moved onto the GPU so each species can be drawn as one
// instanced mesh per material. The math is the owner's, from their two pages:
//
// Trees ("3d_botanical_wood_structure_biome_viewer (1).html", animate(), "Branch Physics"):
//   sway      = sin(t * 1.8 + phase) * 0.045 * windStrength          -> pivot.rotation.z
//   snowDroop = snowLoad * 0.28 (winter trees only)                   -> added to pivot.rotation.z
//   pivot.rotation.x = cos(t * 1.4 + phase) * 0.03 * windStrength
//   snow mantles: visible when snowLoad > 0.06, scale (0.88 + L*0.26, 1, 0.88 + L*0.26) in their parent's
//   frame, lifted by localUp * basePad * 0.35 * (thick - 0.5), thick = 0.32 + L*0.92
//   a snapped branch disappears and its heartwood socket shows; a regrown one scales up from 0.05
// Plants ("floraforge_translucent_landscaping_kit_webgpu_directx_12.html", animate(), "Apply Multi-Stage Bend"):
//   root.rotation.x/z = bend * 0.42, upperPivot.rotation.x/z = bend * 0.65,
//   flutter parts: rotation.z = sin(t * 14 + i * 1.7) * flutterAmp * (+1 / -1 alternating)
//
// Each is written twice, line for line: a GLSL patch for the classic WebGLRenderer and a node graph for
// WebGPURenderer (either backend), on the same material (see src/lib/webgpuNodeKit.js).
import { Fn, attribute, vec3, float, sin, cos, cross, dot, floor, mod, exp2, step, mix, abs, positionGeometry } from "three/tsl";
import { attachNodes, uniformOf, offsetBeforeInstancing } from "../../../../../lib/webgpuNodeKit.js";

/** Shared, live values: the per-frame update writes them, every landscaping material reads them. */
export const LANDSCAPE_UNIFORMS = Object.freeze({
  uLsTime: { value: 0 },     // tree clock, seconds (the page's timeSec)
  uLsWind: { value: 0.35 },  // the tree page's windStrength (default 0.35)
  uLsSnow: { value: 0.65 },  // the winter trees' snow load (moves toward the snow rate, page default 0.65)
  uLsPlantTime: { value: 0 }, // plant clock, seconds (the FloraForge page's t)
});

const GLSL_ROT = `
vec3 lsRot(vec3 v, vec3 k, float a) { float c = cos(a); float s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }`;

const TREE_GLSL_HEAD = `#include <common>
attribute vec4 aLsBranch; // branch id (-1 none), kind (0 wood/leaf, 1 heartwood socket, 2 snow mantle), snow lift, has snow
attribute vec4 aLsPivot;  // branch pivot (tree space), branch phase
attribute vec3 aLsAxisX;  // pivot's own x axis
attribute vec3 aLsAxisZ;  // pivot's own z axis
attribute vec3 aLsSnowO;  // snow mantle's parent origin
attribute vec3 aLsSnowY;  // snow mantle's parent y axis
attribute vec4 aLsTree;   // per tree: phase offset, snapped-branch mask, regrowing branch, its scale
uniform float uLsTime;
uniform float uLsWind;
uniform float uLsSnow;${GLSL_ROT}`;

const TREE_GLSL_BODY = `#include <begin_vertex>
{
  float lsId = aLsBranch.x;
  float lsKind = aLsBranch.y;
  float lsBit = mod(floor(aLsTree.y / floor(exp2(max(lsId, 0.0)) + 0.5)), 2.0);
  float lsHeart = step(0.5, lsKind) * step(lsKind, 1.5);
  float lsSnowKind = step(1.5, lsKind);
  float lsShow = mix(1.0 - lsBit, lsBit, lsHeart) * mix(1.0, step(0.0600001, uLsSnow), lsSnowKind);
  vec3 lsP = transformed;
  float lsScale = 0.88 + uLsSnow * 0.26;
  float lsThick = 0.32 + uLsSnow * 0.92;
  vec3 lsR = lsP - aLsSnowO;
  float lsAlong = dot(lsR, aLsSnowY);
  vec3 lsSnowed = aLsSnowO + aLsSnowY * lsAlong + (lsR - aLsSnowY * lsAlong) * lsScale + vec3(0.0, aLsBranch.z * (lsThick - 0.5), 0.0);
  lsP = mix(lsP, lsSnowed, lsSnowKind);
  float lsPhase = aLsPivot.w + aLsTree.x;
  float lsAz = sin(uLsTime * 1.8 + lsPhase) * 0.045 * uLsWind + aLsBranch.w * uLsSnow * 0.28;
  float lsAx = cos(uLsTime * 1.4 + lsPhase) * 0.03 * uLsWind;
  float lsGrow = mix(1.0, aLsTree.w, step(abs(lsId - aLsTree.z), 0.5));
  vec3 lsV = (lsP - aLsPivot.xyz) * lsGrow;
  lsV = lsRot(lsRot(lsV, aLsAxisZ, lsAz), aLsAxisX, lsAx);
  lsP = mix(aLsPivot.xyz + lsV, lsP, lsHeart);
  lsP = mix(aLsPivot.xyz, lsP, lsShow);
  transformed = mix(transformed, lsP, step(-0.5, lsId));
}`;

const PLANT_GLSL_HEAD = `#include <common>
attribute vec4 aLsPlant;     // under the upper pivot, flutter sign (+1 / -1 / 0), upper pivot height
attribute vec3 aLsFlutO;     // flutter part origin (plant space)
attribute vec3 aLsFlutAxis;  // flutter part z axis (plant space)
attribute vec4 aLsPlantInst; // per plant: bendX, bendZ, flutter amplitude, flutter phase
attribute vec2 aLsPlantYaw;  // per plant: cos / sin of its turn (the page's root.rotation.y)
uniform float uLsPlantTime;${GLSL_ROT}`;

const PLANT_GLSL_BODY = `#include <begin_vertex>
{
  vec3 lsP = transformed;
  float lsWave = sin(uLsPlantTime * 14.0 + aLsPlantInst.w) * aLsPlantInst.z * aLsPlant.y;
  lsP = aLsFlutO + lsRot(lsP - aLsFlutO, aLsFlutAxis, lsWave);
  vec3 lsUp = vec3(0.0, aLsPlant.z, 0.0);
  vec3 lsU = lsUp + lsRot(lsRot(lsP - lsUp, vec3(0.0, 0.0, 1.0), aLsPlantInst.y * 0.65), vec3(1.0, 0.0, 0.0), aLsPlantInst.x * 0.65);
  lsP = mix(lsP, lsU, aLsPlant.x);
  vec3 lsAxisX = vec3(aLsPlantYaw.x, 0.0, aLsPlantYaw.y);
  lsP = lsRot(lsRot(lsP, vec3(0.0, 0.0, 1.0), aLsPlantInst.y * 0.42), lsAxisX, aLsPlantInst.x * 0.42);
  transformed = lsP;
}`;

function treeBeforeCompile(shader) {
  for (const k of ["uLsTime", "uLsWind", "uLsSnow"]) shader.uniforms[k] = LANDSCAPE_UNIFORMS[k];
  shader.vertexShader = shader.vertexShader.replace("#include <common>", TREE_GLSL_HEAD).replace("#include <begin_vertex>", TREE_GLSL_BODY);
}
function plantBeforeCompile(shader) {
  shader.uniforms.uLsPlantTime = LANDSCAPE_UNIFORMS.uLsPlantTime;
  shader.vertexShader = shader.vertexShader.replace("#include <common>", PLANT_GLSL_HEAD).replace("#include <begin_vertex>", PLANT_GLSL_BODY);
}

const rot = Fn(([v, k, a]) => {
  const c = cos(a), s = sin(a);
  return v.mul(c).add(cross(k, v).mul(s)).add(k.mul(dot(k, v)).mul(float(1).sub(c)));
});

let treeNode = null, plantNode = null;
function treeOffsetNode() {
  if (treeNode) return treeNode;
  const time = uniformOf(LANDSCAPE_UNIFORMS.uLsTime, "float");
  const wind = uniformOf(LANDSCAPE_UNIFORMS.uLsWind, "float");
  const snow = uniformOf(LANDSCAPE_UNIFORMS.uLsSnow, "float");
  const branch = attribute("aLsBranch", "vec4"), pivot = attribute("aLsPivot", "vec4");
  const axisX = attribute("aLsAxisX", "vec3"), axisZ = attribute("aLsAxisZ", "vec3");
  const snowO = attribute("aLsSnowO", "vec3"), snowY = attribute("aLsSnowY", "vec3");
  const tree = attribute("aLsTree", "vec4");
  const p0 = positionGeometry;
  const id = branch.x, kind = branch.y;
  const bit = mod(floor(tree.y.div(floor(exp2(id.max(0)).add(0.5)))), 2);
  const heart = step(0.5, kind).mul(step(kind, 1.5));
  const snowKind = step(1.5, kind);
  const show = mix(float(1).sub(bit), bit, heart).mul(mix(1, step(0.0600001, snow), snowKind));
  const scale = snow.mul(0.26).add(0.88), thick = snow.mul(0.92).add(0.32);
  const r = p0.sub(snowO);
  const along = dot(r, snowY);
  const snowed = snowO.add(snowY.mul(along)).add(r.sub(snowY.mul(along)).mul(scale))
    .add(vec3(0, branch.z.mul(thick.sub(0.5)), 0));
  const p1 = mix(p0, snowed, snowKind);
  const phase = pivot.w.add(tree.x);
  const az = sin(time.mul(1.8).add(phase)).mul(0.045).mul(wind).add(branch.w.mul(snow).mul(0.28));
  const ax = cos(time.mul(1.4).add(phase)).mul(0.03).mul(wind);
  const grow = mix(1, tree.w, step(abs(id.sub(tree.z)), 0.5));
  const v = rot(rot(p1.sub(pivot.xyz).mul(grow), axisZ, az), axisX, ax);
  const p2 = mix(pivot.xyz.add(v), p1, heart);
  const p3 = mix(pivot.xyz, p2, show);
  const moved = mix(p0, p3, step(-0.5, id));
  treeNode = offsetBeforeInstancing(moved.sub(p0));
  return treeNode;
}
function plantOffsetNode() {
  if (plantNode) return plantNode;
  const time = uniformOf(LANDSCAPE_UNIFORMS.uLsPlantTime, "float");
  const part = attribute("aLsPlant", "vec4"), flutO = attribute("aLsFlutO", "vec3"), flutAxis = attribute("aLsFlutAxis", "vec3");
  const inst = attribute("aLsPlantInst", "vec4"), yaw = attribute("aLsPlantYaw", "vec2");
  const p0 = positionGeometry;
  const wave = sin(time.mul(14).add(inst.w)).mul(inst.z).mul(part.y);
  const p1 = flutO.add(rot(p0.sub(flutO), flutAxis, wave));
  const up = vec3(0, part.z, 0);
  const upper = up.add(rot(rot(p1.sub(up), vec3(0, 0, 1), inst.y.mul(0.65)), vec3(1, 0, 0), inst.x.mul(0.65)));
  const p2 = mix(p1, upper, part.x);
  const p3 = rot(rot(p2, vec3(0, 0, 1), inst.y.mul(0.42)), vec3(yaw.x, 0, yaw.y), inst.x.mul(0.42));
  plantNode = offsetBeforeInstancing(p3.sub(p0));
  return plantNode;
}

/** A copy of `material` whose vertices follow the tree motion (both renderers). */
export function treeMotionMaterial(material) {
  const m = material.clone();
  m.onBeforeCompile = treeBeforeCompile;
  m.customProgramCacheKey = () => "atlas-landscape-tree";
  return attachNodes(m, { positionNode: treeOffsetNode() });
}

/** A copy of `material` whose vertices follow the plant bend and flutter (both renderers). */
export function plantMotionMaterial(material) {
  const m = material.clone();
  m.onBeforeCompile = plantBeforeCompile;
  m.customProgramCacheKey = () => "atlas-landscape-plant";
  return attachNodes(m, { positionNode: plantOffsetNode() });
}
