// TSL twins of the blink dodge's afterimage and trail ShaderMaterials (Game3DBlinkDodgeVfx.mjs), for WebGPURenderer.
// The same maths as the GLSL, line for line; the output (tone mapping, sRGB) follows the GLSL's includes
// (webgpuClassicOutput.js). The afterimage twin keeps the default vertex stage, so three skins and morphs it.
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, attribute, reference, texture, uv, vec2, vec3, vec4, float, abs, clamp, dot, max, mix, normalize, pow, select,
  smoothstep, step, normalView, positionView, positionWorld,
} from 'three/tsl';

// the light the glass glints under: over the viewer's left shoulder, in view space
const GLINT_LIGHT = [-0.35, 0.75, 0.55];

export function createBlinkAfterimageTwin(classic) {
  const u = classic.uniforms;
  const R = (name, type) => reference('value', type, u[name]);
  const ink = u.uInk.value;
  const origin = R('uOrigin', 'vec3'); const travel = R('uTravel', 'vec2'); const height = R('uHeight', 'float');
  const fade = R('uFade', 'float'); const seed = R('uSeed', 'float'); const strength = R('uStrength', 'float');
  const inkColor = R('uInkColor', 'color'); const jade = R('uJade', 'color'); const azurite = R('uAzurite', 'color');
  const cinnabar = R('uCinnabar', 'color'); const glintColor = R('uGlint', 'color');
  const shade = Fn(() => {
    const n = normalize(normalView).toVar();
    const v = normalize(positionView.negate()).toVar();
    const grazing = float(1).sub(abs(dot(n, v))).toVar();
    const line = smoothstep(0.6, 0.86, grazing).toVar();
    const band = smoothstep(0.1, 0.62, grazing);
    const local = positionWorld.sub(origin).toVar();
    const h = clamp(local.y.div(height), 0, 1).toVar();
    const side = local.x.mul(0.8).add(local.z.mul(0.6));
    const streak = texture(ink, vec2(local.y.mul(0.3).add(fade.mul(0.22)).add(seed), side.mul(0.34).add(seed.mul(3.1)))).r;
    const wash = texture(ink, vec2(local.x, local.y).mul(0.42).add(seed)).g
      .add(texture(ink, vec2(local.z, local.y).mul(0.42).add(seed.mul(1.7))).g).mul(0.5).toVar();
    const pull = clamp(dot(local.xz, travel).div(0.8).add(0.5), 0, 1);
    const gone = fade.mul(1.45).sub(pull.mul(0.3)).sub(float(1).sub(h).mul(0.12)).toVar();
    const keep = smoothstep(gone.sub(0.05), gone.add(0.1), wash).toVar();
    const bleed = smoothstep(gone.sub(0.04), gone.add(0.02), wash).mul(float(1).sub(smoothstep(gone.add(0.02), gone.add(0.075), wash)))
      .mul(smoothstep(0.12, 0.4, fade)).toVar();
    const hv = normalize(vec3(...GLINT_LIGHT).add(v));
    const facingNormal = n.mul(select(dot(n, v).lessThan(0), float(-1), float(1)));
    const ndh = max(dot(facingNormal, hv), 0).toVar();
    const glint = pow(ndh, 64).mul(0.8).add(pow(ndh, 8).mul(0.03));
    const pigment = mix(azurite, jade, smoothstep(0.15, 0.95, h));
    const col = mix(pigment, inkColor, line.mul(0.92)).toVar();
    col.assign(mix(col, cinnabar, bleed.mul(0.85)));
    const body = streak.mul(streak).mul(0.34).add(0.06);
    const alpha = clamp(body.add(band.mul(0.5)).add(line.mul(0.42)), 0, 1).mul(keep)
      .mul(float(1).sub(fade.mul(fade))).mul(strength).toVar();
    return vec4(col.mul(alpha).add(glintColor.mul(glint).mul(keep).mul(float(1).sub(fade)).mul(strength)), alpha);
  });
  const material = new NodeMaterial();
  material.fragmentNode = shade();
  return material;
}

export function createBlinkTrailTwin(classic, strandAttribute) {
  const u = classic.uniforms;
  const R = (name, type) => reference('value', type, u[name]);
  const ink = u.uInk.value;
  const head = R('uHead', 'float'); const fade = R('uFade', 'float'); const seedU = R('uSeed', 'float');
  const length = R('uLength', 'float'); const strength = R('uStrength', 'float');
  const inkColor = R('uInkColor', 'color'); const jade = R('uJade', 'color'); const azurite = R('uAzurite', 'color');
  const cinnabar = R('uCinnabar', 'color'); const glintColor = R('uGlint', 'color');
  const strand = attribute(strandAttribute, 'vec2');
  const shade = Fn(() => {
    const along = uv().x.toVar();
    const across = uv().y.toVar();
    const seed = strand.x.add(seedU).toVar();
    const isStroke = float(1).sub(step(0.25, strand.y)).toVar();
    const laid = smoothstep(head.add(0.015), head.sub(0.09), along).toVar();
    const metres = along.mul(length).toVar();
    const mask = texture(ink, vec2(metres.mul(0.21).add(seed), across.mul(0.13).add(seed.mul(3.7)))).toVar();
    const wash = texture(ink, vec2(metres.mul(0.3).add(seed.mul(1.3)), across.mul(0.4).add(fade.mul(0.12)).add(seed))).g;
    const centre = float(1).sub(abs(across.mul(2).sub(1)));
    const soft = smoothstep(0, mix(0.9, float(1).sub(mask.r).mul(0.45).add(0.3), isStroke), centre);
    const bristle = mix(1, mask.r.mul(mask.r).mul(0.88).add(0.12), isStroke);
    const gone = fade.mul(1.4).sub(along.mul(0.4)).toVar();
    const keep = smoothstep(gone.sub(0.06), gone.add(0.12), wash);
    const col = mix(jade, azurite, smoothstep(0.05, 0.62, along)).toVar();
    col.assign(mix(col, cinnabar, smoothstep(0.86, 0.96, along)));
    col.assign(mix(col, inkColor, isStroke.mul(float(1).sub(mask.r)).mul(0.55)));
    const n = normalize(normalView);
    const v = normalize(positionView.negate());
    const glint = pow(abs(dot(n, normalize(vec3(...GLINT_LIGHT).add(v)))), 64).mul(mix(1, mask.r, isStroke));
    const wet = smoothstep(head.sub(0.16), head.sub(0.03), along).mul(laid);
    const alpha = laid.mul(soft).mul(bristle).mul(keep).mul(float(1).sub(fade.mul(fade))).mul(strength)
      .mul(mix(0.9, 0.7, isStroke)).toVar();
    const light = glint.mul(0.3).add(wet.mul(0.22)).add(mask.b.mul(0.4));
    return vec4(col.mul(alpha).add(glintColor.mul(light).mul(alpha)), alpha);
  });
  const material = new NodeMaterial();
  material.fragmentNode = shade();
  return material;
}
