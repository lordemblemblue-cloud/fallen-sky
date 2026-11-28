// TSL (WebGPURenderer) versions of the attack-ink shaders in sumiInkMaterials.js, line for line the same maths. Each
// is the node twin (lib/webgpuMaterialTwins.js) of a classic ShaderMaterial: it reads that material's own uniform
// objects, so the game changes one set of values for either renderer.
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, attribute, positionGeometry, modelViewMatrix, cameraProjectionMatrix, reference, texture, varying,
  vec2, vec3, vec4, float, floor, mix, smoothstep, clamp, max, min, length, step, select,
} from 'three/tsl';
import { sinValueNoise2 } from '../../../../lib/webgpuNodeKit.js';
import { SUMI_INK_ATLAS } from './sumiInkAtlas.mjs';

const uniformsOf = (classic) => {
  const u = classic.uniforms;
  const R = (name, type) => reference('value', type, u[name]);
  return {
    u, time: R('uTime', 'float'), inkBlack: R('uInkBlack', 'vec3'), sheenColor: R('uSheen', 'vec3'),
    look: R('uLook', 'vec4'), look2: R('uLook2', 'vec2'),
  };
};

// sumiInk() in the GLSL: black where the ink lies deep, the weapon's colour where it thins and in the bleed past its
// edge, a wet glass highlight; `dry` (0..1.15) dissolves the thinnest ink first. Premultiplied rgb + alpha.
function inkLook({ inkBlack, sheenColor, look, look2 }, c, color, dry, haloFade, n) {
  const a = c.a;
  const thin = c.r.div(max(a, 1e-3));
  const core = smoothstep(look.x, look.y, thin);
  const body = mix(color.mul(look.z), inkBlack, core);
  const keep = smoothstep(dry.sub(0.1), dry.add(0.05), thin.mul(0.85).add(0.15).add(n.sub(0.5).mul(0.3)));
  const aBody = a.mul(keep).toVar();
  const halo = c.g.mul(a.oneMinus()).mul(look.w).mul(haloFade).toVar();
  const rim = smoothstep(0.15, 0.5, a).mul(smoothstep(0.5, 0.95, a).oneMinus());
  const sheen = c.b.div(max(a, 1e-3));
  const rgb = body.mul(aBody).add(color.mul(halo)).add(sheenColor.mul(sheen.mul(look2.x).add(rim.mul(look2.y))).mul(aBody));
  return vec4(rgb, aBody.add(halo.mul(aBody.oneMinus())));
}

// (called inside a fragment Fn) bare paper is discarded; the colour leaves premultiplied for straight alpha blending
function finish(ink) {
  const out = ink.toVar();
  out.a.lessThan(0.004).discard();
  return vec4(out.rgb.div(max(out.a, 1e-4)), out.a);
}

const GRID = SUMI_INK_ATLAS.splash.grid;
const cellUv = (cell, local) => {
  const row = floor(cell.div(GRID));
  return vec2(cell.sub(row.mul(GRID)), float(GRID - 1).sub(row)).add(local).div(GRID);
};

/** Node twin of the splash / flick / drop quads (instanced; see SPLASH_VERTEX in sumiInkMaterials.js). */
export function createSplashTwin(classic) {
  const U = uniformsOf(classic);
  const gravity = reference('value', 'float', U.u.uGravity);
  const atlas = U.u.uAtlas.value;
  const iA = attribute('iA', 'vec4'); // origin.xyz, birth
  const iB = attribute('iB', 'vec4'); // velocity.xyz, life
  const iC = attribute('iC', 'vec4'); // spray direction.xyz, size
  const iD = attribute('iD', 'vec4'); // colour.rgb (linear), seed
  const iE = attribute('iE', 'vec4'); // kind, first cell, frames, grow

  const age = U.time.sub(iA.w);
  const life = iB.w;
  const kind = iE.x;
  const isDrop = step(1.5, kind);
  const isFlick = step(0.5, kind).mul(step(kind, 1.5));
  const frames = max(1, iE.z);
  const f = clamp(age.div(max(1e-3, iE.w)), 0, 1).mul(frames.sub(1));
  const f0 = floor(f);
  const local = positionGeometry.xy.add(0.5).mul(0.992).add(0.004);
  const vUv0 = varying(cellUv(iE.y.add(f0), local), 'v_inkUv0');
  const vUv1 = varying(cellUv(iE.y.add(min(f0.add(1), frames.sub(1))), local), 'v_inkUv1');
  const vBlend = varying(f.sub(f0), 'v_inkBlend');
  const vColor = varying(iD.rgb, 'v_inkColor');
  const vSeed = varying(iD.w, 'v_inkSeed');
  const vAge = varying(clamp(age.div(max(1e-3, life)), 0, 1), 'v_inkAge');
  const vLocal = varying(local, 'v_inkLocal');

  const m = new NodeMaterial();
  m.lights = false;
  m.vertexNode = Fn(() => {
    const fallTime = gravity.mul(isDrop).mul(age);
    const p = iA.xyz.add(iB.xyz.mul(age)).add(vec3(0, fallTime.mul(age).mul(-0.5), 0));
    const curVel = iB.xyz.add(vec3(0, fallTime.negate(), 0)).toVar();
    const viewP = modelViewMatrix.mul(vec4(p, 1)).toVar();
    const dirW = mix(iC.xyz, curVel, isDrop);
    const dirV = modelViewMatrix.mul(vec4(dirW, 0)).xy.toVar();
    const dl = length(dirV);
    const dir = select(dl.greaterThan(1e-5), dirV.div(max(dl, 1e-5)), vec2(1, 0)).toVar();
    const side = vec2(dir.y.negate(), dir.x);
    const size = iC.w;
    const pop = mix(float(1), smoothstep(0, 0.06, age), isDrop);
    const stretch = mix(float(1), clamp(length(curVel).mul(0.12), 0, 1.6).add(1), isDrop);
    const anchor = isFlick.mul(0.5 - SUMI_INK_ATLAS.splash.flick.originU);
    const corner = positionGeometry.xy;
    const offset = dir.mul(corner.x.add(anchor).mul(size).mul(stretch)).add(side.mul(corner.y.mul(size)));
    // pulled towards the camera so a splash lies over the body it hit instead of cutting into it
    const pull = size.mul(select(isDrop.greaterThan(0.5), float(0), select(isFlick.greaterThan(0.5), float(0.15), float(0.45))));
    const shifted = vec4(viewP.xy.add(offset.mul(pop)), min(viewP.z.add(pull), -0.05), viewP.w);
    const clip = cameraProjectionMatrix.mul(shifted);
    const alive = step(0, age).mul(step(age, life));
    return select(alive.greaterThan(0.5), clip, vec4(2, 2, 2, 1));
  })();
  m.fragmentNode = Fn(() => {
    const c = mix(texture(atlas, vUv0), texture(atlas, vUv1), vBlend);
    const n = sinValueNoise2(vLocal.mul(23).add(vSeed.mul(17)));
    const dry = smoothstep(0.3, 1.0, vAge).mul(1.15);
    return finish(inkLook(U, c, vColor, dry, smoothstep(0.15, 0.7, vAge).oneMinus(), n));
  })();
  return m;
}

/** Node twin of the brush strokes left along a blade's arc (see STROKE_VERTEX in sumiInkMaterials.js). */
export function createStrokeTwin(classic) {
  const U = uniformsOf(classic);
  const dryHold = reference('value', 'float', U.u.uDryHold);
  const dryTime = reference('value', 'float', U.u.uDry);
  const atlas = U.u.uAtlas.value;
  const inkA = attribute('inkA', 'vec4'); // u along the swing, v across (0 inner, 1 outer), birth, stroke variant
  const inkB = attribute('inkB', 'vec4'); // colour.rgb (linear), seed
  const { strokes, u0, u1 } = SUMI_INK_ATLAS.brush;
  const vUv = varying(vec2(float(u0).add(inkA.x.mul(u1 - u0)),
    float(strokes - 1).sub(inkA.w).add(clamp(inkA.y, 0.004, 0.996)).div(strokes)), 'v_inkUv');
  const vAge = varying(U.time.sub(inkA.z), 'v_inkAge');
  const vColor = varying(inkB.rgb, 'v_inkColor');
  const vSeed = varying(inkB.w, 'v_inkSeed');
  const vU = varying(inkA.x, 'v_inkU');
  const vV = varying(inkA.y, 'v_inkV');

  const m = new NodeMaterial();
  m.lights = false;
  m.vertexNode = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(positionGeometry, 1)));
  m.fragmentNode = Fn(() => {
    const c = texture(atlas, vUv);
    const t = clamp(vAge.sub(dryHold).div(max(dryTime, 1e-3)), 0, 1);
    const n = sinValueNoise2(vec2(vU.mul(40), vV.mul(6)).add(vSeed.mul(13)));
    return finish(inkLook(U, c, vColor, smoothstep(0, 1, t).mul(1.15), smoothstep(0, 0.5, t).oneMinus(), n));
  })();
  return m;
}
