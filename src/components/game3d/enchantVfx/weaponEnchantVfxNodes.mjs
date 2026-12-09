// TSL twins of the weapon enchant aura shell and spark ShaderMaterials (weaponEnchantVfx.js), for WebGPURenderer.
// Output (tone mapping, sRGB) follows the GLSL's includes (webgpuClassicOutput.js).
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, attribute, reference, vec3, vec4, float, sin, pow, abs, dot, mix, smoothstep, step, fract, clamp,
  normalize, length, max, varying, positionGeometry, normalGeometry, modelViewMatrix, modelNormalMatrix,
  cameraProjectionMatrix, modelWorldMatrix,
} from 'three/tsl';
import { pointCoord, pointSpriteClip } from '../../../lib/webgpuPointSprites.js';

export function createWeaponAuraTwin(classic, flowAttribute) {
  const u = classic.uniforms;
  const U = (name, type) => reference('value', type, u[name]);
  const width = U('uWidth', 'float');
  const time = U('uTime','float'), motion=U('uMotion','float'), detail=U('uDetail','float');
  const flow=attribute(flowAttribute,'float');
  const local=positionGeometry.mul(vec3(length(modelWorldMatrix.element(0).xyz),length(modelWorldMatrix.element(1).xyz),length(modelWorldMatrix.element(2).xyz)));
  const mv = modelViewMatrix.mul(vec4(positionGeometry, 1)).xyz;
  const n = normalize(modelNormalMatrix.mul(normalGeometry));
  const ripple=sin(flow.mul(21).sub(time.mul(motion.add(.8))).add(sin(local.x.mul(34).add(local.z.mul(29))).mul(detail.add(1)))).mul(.28).add(.72);
  const inflated = mv.add(n.mul(width.mul(ripple)));
  const vNormal = varying(n, 'v_auraNormal');
  const vView = varying(normalize(inflated.negate()), 'v_auraView');
  const vFlow = varying(flow, 'v_auraFlow');
  const vLocal=varying(local,'v_weaponLocal');
  const colA=U('uColA','color'),colB=U('uColB','color'),colC=U('uColC','color');
  const deep=U('uDeep','color'),shift=U('uPrism','color'),spread=U('uPrismSpread','float'),crimson=U('uCrimson','float');
  const strength=U('uStrength','float'),layer=U('uLayer','float');
  const shade=Fn(()=>{
    const fres=pow(float(1).sub(abs(dot(normalize(vNormal),normalize(vView)))),1.5).toVar();
    const phase=vFlow.mul(19).sub(time.mul(motion.add(.8))).add(layer.mul(1.7)).toVar();
    const warp=sin(vLocal.x.mul(38).add(vLocal.z.mul(31)).add(phase.mul(.41))).toVar();
    const liquid=sin(phase.add(warp.mul(1.8))).mul(.5).add(.5).toVar();
    const lattice=pow(float(1).sub(abs(sin(phase.mul(detail.add(1.4)).add(warp.mul(2))))),6).toVar();
    const facet=fract(vFlow.mul(3).add(liquid.mul(.85)).sub(time.mul(.17))).toVar();
    const prism=mix(deep,colA,smoothstep(0,.28,facet)).toVar();
    prism.assign(mix(prism,colB,smoothstep(.25,.55,facet)));
    prism.assign(mix(prism,shift,smoothstep(.52,.80,facet)));
    prism.assign(mix(prism,colC,smoothstep(.76,1,facet)));
    const col=mix(mix(deep,colA,liquid),prism,clamp(spread.mul(.75),0,1)).toVar();
    col.assign(mix(col,colC,clamp(fres.mul(.65).add(lattice.mul(detail).mul(.32)),0,1)));
    col.assign(mix(col,mix(vec3(.18,.01,.03),vec3(.96,.09,.20),liquid),smoothstep(.72,.97,lattice).mul(crimson)));
    const alpha=clamp(strength.mul(fres.mul(.84).add(.16)).mul(liquid.mul(.55).add(.45).add(lattice.mul(detail).mul(.25))),0,.88);
    return vec4(col,alpha);
  });
  const m = new NodeMaterial();
  m.vertexNode = cameraProjectionMatrix.mul(vec4(inflated, 1));
  m.fragmentNode = shade();
  return m;
}

export function createWeaponSparkTwin(classic) {
  const u = classic.uniforms;
  const scale = reference('value', 'float', u.uScale);
  const colA = reference('value', 'color', u.uColA); const colB = reference('value', 'color', u.uColB);
  const center = attribute('instancePosition', 'vec3');
  const life = attribute('aLife', 'float');
  const mv = modelViewMatrix.mul(vec4(center, 1));
  const sizePixels = clamp(attribute('aSize', 'float').mul(scale).div(max(0.05, mv.z.negate())), 1.5, 9).mul(step(0.001, life));
  const vLife = varying(life, 'v_sparkLife');
  const shade = Fn(() => {
    const d = pointCoord().sub(0.5);
    const r = length(d).toVar();
    r.greaterThan(0.5).discard();
    const core = smoothstep(0.5, 0, r).toVar();
    const a = core.mul(core).mul(vLife);
    return vec4(mix(colB, colA, core).mul(a), a);
  });
  const m = new NodeMaterial();
  m.vertexNode = pointSpriteClip(center, sizePixels);
  m.fragmentNode = shade();
  m.isPointSpriteTwin = true;
  return m;
}

