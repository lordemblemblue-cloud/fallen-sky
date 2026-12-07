// Volumetric clouds for the atlas sky (owner, 2026-12-06: "Here is new clouds", the volumetric storm-cloud studio
// page; "edit the code inside of it so that way it can work with the actual weather system as well", and its clouds
// are ones "where you can actually walk on it").
//
// From the owner's page (volumetric_fluffy_storm_clouds_walkable_weather_lightning_3d_studio.html):
//   - every cloud is a few dozen camera-facing puffs, each drawn as a sphere seen from the camera and eroded by a
//     boiling 4-octave 3D noise into cauliflower billows (no polygons), lit by the sun with self-shadowing and a
//     silver lining, sorted back to front;
//   - the page's two shapes: a fair-weather cumulus (flat base, domed body, turrets) and a towering storm cloud
//     (dark flat base with a lowered wall cloud, cauliflower body, an anvil sheared downwind);
//   - its colours: white sunlit cumulus to the blackened storm core (#07090E) with the bruised green-slate of a
//     tornado or hurricane cloud (#162926) and the slate rim (#496569), faint charge veins in storms, and lightning
//     lighting the cloud from inside.
// What the weather system (severeWeather.mjs) now decides for them:
//   - cover: few clouds on a clear day, a full deck in rain and storms;
//   - darkness: white in fair weather, grey in rain and snow, black in a thunderstorm, black-green when it breeds a
//     tornado, slate in a hurricane;
//   - motion: they drift with the wind aloft (faster than at the ground) and churn faster the harder it blows;
//   - lightning: every strike starts at the base of the cloud above it and lights that cloud from inside.
// Walkable: the cloud tops are a floor (walkHeightAt) for feet that come down onto them (a glide, an updraft, a sky
// land) and a cloud carries whoever stands on it (carryAt). Classic WebGL draws the GLSL; WebGPU draws its TSL twin.
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, attribute, reference, varying, vec3, vec4, float, floor, fract, dot, mix, abs, sin, exp, pow, sqrt, max,
  clamp, normalize, smoothstep, positionGeometry, cameraPosition, length,
} from 'three/tsl';
import { setNodeTwin, disposeNodeTwin } from '../../../lib/webgpuMaterialTwins.js';

const clampN = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothN = (v, a, b) => { const t = clampN((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const MPH = 0.44704;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const CLOUD_FIELD = Object.freeze({
  count: 44,                 // clouds over the 2 km atlas (the low-poly clouds were 68 smaller ones)
  storms: 7,                 // of which towering storm clouds (they show in rain and storms)
  span: 1900,                // metres the field covers (it wraps as the wind carries it)
  height: [150, 215],        // cloud base heights
  scale: 6.5,                // the page's units to metres (a fair-weather cloud 50-110 m across)
  aloft: 1.25,               // wind aloft over the wind at the ground
  walkTop: 0.9,              // the walkable top: this share of each puff's radius (the feet sink a little into the fluff)
  stepUp: 1.2,               // a cloud top is a floor for feet up to this far below it
});

/** The page's colour presets, with the weather that uses them. */
export const CLOUD_LOOKS = Object.freeze({
  fair: Object.freeze({ blackness: 0, green: 0, charge: 0, core: 0x07090e, tint: 0x162926, rim: 0x496569, plasma: 0x8b5cf6 }),
  overcast: Object.freeze({ blackness: 0.22, green: 0.05, charge: 0, core: 0x2a3038, tint: 0x3a4652, rim: 0x8896a4, plasma: 0x8b5cf6 }),
  rain: Object.freeze({ blackness: 0.5, green: 0.2, charge: 0, core: 0x141a22, tint: 0x24323a, rim: 0x5d6d78, plasma: 0x8b5cf6 }),
  snow: Object.freeze({ blackness: 0.3, green: 0, charge: 0, core: 0x3a4250, tint: 0x56606e, rim: 0xb4bcc8, plasma: 0x8b5cf6 }),
  storm: Object.freeze({ blackness: 0.9, green: 0.45, charge: 0.35, core: 0x07090e, tint: 0x162926, rim: 0x496569, plasma: 0x8b5cf6 }),
  tornado: Object.freeze({ blackness: 0.9, green: 0.85, charge: 0.45, core: 0x07090e, tint: 0x162926, rim: 0x496569, plasma: 0x8b5cf6 }),
  hurricane: Object.freeze({ blackness: 0.84, green: 0.68, charge: 0.3, core: 0x0a0f17, tint: 0x172830, rim: 0x526875, plasma: 0x38bdf8 }),
});
/** Share of the field shown for each sky. */
export const CLOUD_COVER = Object.freeze({ clear: 0.38, cloudy: 0.85, rain: 1, storm: 1, snow: 1, fog: 0.9, hail: 1 });

/** The look for the weather system's state (severeWeather.mjs update()). */
export function cloudLookFor(state) {
  const sky = state?.episode?.skyWeather || state?.sky || 'clear';
  if (state?.tornado) return 'tornado';
  if (state?.episode?.kind === 'hurricane') return 'hurricane';
  if (state?.episode?.kind === 'thunderstorm' || sky === 'storm' || sky === 'hail') return 'storm';
  if (state?.precip === 'snow' || sky === 'snow') return 'snow';
  if (state?.precip === 'rain' || sky === 'rain') return 'rain';
  if (sky === 'cloudy' || sky === 'fog' || state?.episode?.kind === 'windstorm') return 'overcast';
  return 'fair';
}

/**
 * One cloud's puffs in its own metres (the page's sculpting, scaled): { kind, puffs: [{ x, y, z, r, seed, height,
 * depth }], top, radius }. kind: 'cumulus' (the page's small cloud) or 'storm' (its hero storm cloud).
 */
export function sculptCloud(kind, rng, S = CLOUD_FIELD.scale) {
  const puffs = [];
  const add = (x, y, z, r, height, depth) => puffs.push({ x: x * S, y: y * S, z: z * S, r: r * S, seed: rng() * 100, height, depth });
  if (kind === 'storm') {
    const c = { rx: 10.2, rz: 8.6, baseY: -3.2, topY: 4.8, anvilH: 4.2 }, total = c.topY + c.anvilH - c.baseY;
    for (let i = 0; i < 42; i++) { // flat dark base and the lowered wall cloud
      const f = Math.sqrt(rng()) * 0.94, a = rng() * Math.PI * 2, dip = f < 0.48 ? -0.85 * (1 - f / 0.48) : 0, y = c.baseY + dip + rng() * 1.15;
      add(Math.cos(a) * c.rx * f, y, Math.sin(a) * c.rz * f, lerp(4.5, 2.8, f) * (0.88 + rng() * 0.28), clampN((y - c.baseY) / total, 0.01, 0.25), 1 - f * 0.72);
    }
    for (let i = 0; i < 76; i++) { // the boiling cauliflower body
      const f = Math.pow(rng(), 0.64) * 0.96, a = rng() * Math.PI * 2, lobe = 1 + 0.18 * Math.sin(a * 3 + 0.7);
      const y = lerp(c.baseY + 0.9, c.topY, Math.cos(f * Math.PI * 0.46) * (0.35 + rng() * 0.65));
      add(Math.cos(a) * c.rx * f * lobe, y, Math.sin(a) * c.rz * f * lobe, lerp(5.2, 2.7, f) * (0.86 + rng() * 0.3), clampN((y - c.baseY) / total, 0.16, 0.76), clampN(1 - f * 0.85, 0.12, 1));
    }
    for (let i = 0; i < 40; i++) { // the crown and the anvil, sheared downwind (+x; the cloud turns to face the wind)
      const t = i / 39, a = rng() * Math.PI * 2, shear = Math.pow(t, 1.8) * 3.2, spread = lerp(5.4, 3.6, Math.sin(t * Math.PI * 0.75)) * Math.sqrt(rng());
      add(-1.2 + shear + Math.cos(a) * spread, c.topY - 1 + t * c.anvilH + (rng() - 0.5) * 0.6, -0.6 + Math.sin(a) * spread * 0.88, lerp(4.4, 2.6, t) * (0.88 + rng() * 0.26), clampN(0.66 + t * 0.34, 0.66, 1), clampN(0.82 - spread * 0.09, 0.18, 0.9));
    }
  } else {
    const s = { rx: 4.2 * (0.8 + rng() * 0.7), rz: 3.6 * (0.8 + rng() * 0.6), baseY: -2.8, topY: 1.2 + rng() * 1.2 }, span = s.topY - s.baseY + 1.4;
    const n = 36 + Math.floor(rng() * 16);
    for (let i = 0; i < n; i++) {
      const turret = i >= n * 0.75, f = turret ? rng() * 0.48 : Math.pow(rng(), 0.62) * 0.95, a = rng() * Math.PI * 2, asym = 1 + 0.2 * Math.cos(a * 2 - 0.5);
      const y = turret ? s.topY - 0.4 + rng() * 1.45 : lerp(s.baseY, s.topY - 0.2, Math.cos(f * Math.PI * 0.46) * (0.25 + rng() * 0.75));
      add(Math.cos(a) * s.rx * f * asym, y, Math.sin(a) * s.rz * f * asym, (turret ? 2.15 : lerp(2.85, 1.65, f)) * (0.86 + rng() * 0.28), clampN((y - s.baseY) / span, 0.04, 1), clampN(1 - f * 0.82, 0.15, 0.95));
    }
  }
  let top = -Infinity, radius = 0;
  for (const p of puffs) { top = Math.max(top, p.y + p.r); radius = Math.max(radius, Math.hypot(p.x, p.z) + p.r); }
  return { kind, puffs, top, radius };
}

/** The walkable top of a cloud's puffs at a point (cloud-local metres), or -Infinity. */
export function cloudTopAt(cloud, lx, lz, share = CLOUD_FIELD.walkTop) {
  let best = -Infinity;
  for (const p of cloud.puffs) {
    const R = p.r * share, d2 = (lx - p.x) ** 2 + (lz - p.z) ** 2;
    if (d2 < R * R) best = Math.max(best, p.y + Math.sqrt(R * R - d2));
  }
  return best;
}

// ---- the page's shader, with the sky's fog, day and night, and the weather's look --------------------------------
const VERTEX = /* glsl */`
attribute vec3 aCenter; attribute vec3 aMacro; attribute float aScale; attribute vec3 aMeta;
uniform vec3 uCamRight; uniform vec3 uCamUp;
varying vec2 vQuad; varying vec3 vCenter; varying vec3 vMacro; varying float vRadius; varying float vSeed; varying float vHeightNorm; varying float vCoreDepth; varying float vViewDist;
void main() {
  vQuad = position.xy * 1.14; vCenter = aCenter; vMacro = aMacro; vRadius = aScale; vSeed = aMeta.x; vHeightNorm = aMeta.y; vCoreDepth = aMeta.z;
  vec3 worldPos = aCenter + (uCamRight * position.x + uCamUp * position.y) * (aScale * 1.14);
  vec4 mv = viewMatrix * vec4(worldPos, 1.0);
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAGMENT = /* glsl */`
precision highp float;
uniform float uTime; uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uCamBack; uniform vec3 uSunDir;
uniform float uBlackness; uniform float uTornadoGreen; uniform float uNegEnergy; uniform float uSwirl; uniform float uDay; uniform float uDetail;
uniform vec3 uCoreBlack; uniform vec3 uTornadoTint; uniform vec3 uRimSlate; uniform vec3 uPlasmaCol; uniform vec3 uNight;
uniform vec4 uFlash0; uniform vec4 uFlash1; uniform vec4 uFlash2; uniform vec4 uFlash3;
uniform vec3 uFlashCol0; uniform vec3 uFlashCol1; uniform vec3 uFlashCol2; uniform vec3 uFlashCol3;
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
varying vec2 vQuad; varying vec3 vCenter; varying vec3 vMacro; varying float vRadius; varying float vSeed; varying float vHeightNorm; varying float vCoreDepth; varying float vViewDist;
float hash31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise3D(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float stormVaporFBM(vec3 p) {
  float n1 = noise3D(p);
  float b2 = 1.0 - abs(noise3D(p * 2.15 + 7.3) * 2.0 - 1.0);
  float b3 = 1.0 - abs(noise3D(p * 4.55 - 3.7) * 2.0 - 1.0);
  float n4 = noise3D(p * 9.2 + 1.9);
  return n1 * 0.44 + b2 * 0.32 + b3 * 0.16 + n4 * 0.08;
}
vec3 flashAt(vec4 F, vec3 C, vec3 p, float fbm, float wisps) {
  if (F.w <= 0.005) return vec3(0.0);
  vec3 d = F.xyz - p;
  return C * (F.w / (1.0 + dot(d, d) * 0.0009)) * (0.38 + 1.05 * (1.0 - fbm) + 0.55 * wisps);
}
void main() {
  float r2 = dot(vQuad, vQuad);
  if (r2 >= 1.0 || vRadius <= 0.01) discard;
  float zSphere = sqrt(1.0 - r2);
  vec3 localNorm = normalize(vQuad.x * uCamRight + vQuad.y * uCamUp + zSphere * uCamBack);
  vec3 worldSurf = vCenter + localNorm * vRadius;
  vec3 turbDrift = vec3(uTime * 0.24 * uSwirl, -uTime * 0.18 * (0.4 + uSwirl * 0.6), uTime * 0.14 * uSwirl);
  float freq = 0.30 / max(0.32, pow(vRadius * 0.24, 0.45));
  vec3 np = worldSurf * freq + turbDrift + vSeed * 0.31;
  float fbm = stormVaporFBM(np);
  float vaporThick = zSphere - (1.0 - fbm) * 0.72;
  if (vaporThick <= 0.004) discard;
  float alpha = (1.0 - exp(-vaporThick * (4.2 + uBlackness * 1.4))) * smoothstep(0.0, 0.10, vaporThick);
  if (alpha < 0.01) discard;
  vec3 macroNorm = normalize(worldSurf - vMacro);
  vec3 cloudNorm = normalize(mix(localNorm, macroNorm, 0.58));
  vec3 sunDir = normalize(uSunDir);
  float fbmSun = uDetail > 0.5 ? stormVaporFBM(np + sunDir * 0.55) : fbm + 0.05;
  float microOcc = clamp(0.50 + (fbmSun - fbm) * 2.45, 0.08, 1.15);
  float ndl = dot(cloudNorm, sunDir) * 0.5 + 0.5;
  float sunLit = pow(ndl, 1.45) * microOcc * mix(0.28, 1.05, vHeightNorm);
  float edgeWisps = exp(-vaporThick * 2.35);
  float fresnelRim = pow(1.0 - zSphere, 1.85);
  vec3 fairCloud = mix(vec3(0.60, 0.71, 0.85), vec3(0.99, 0.99, 1.00), clamp(sunLit * 1.15, 0.0, 1.0)) + vec3(1.0, 0.98, 0.94) * edgeWisps * 0.25;
  float deepMass = clamp(vCoreDepth * 0.65 + (1.0 - vHeightNorm) * 0.55 + (1.0 - fbm) * 0.25, 0.0, 1.0);
  vec3 stormBody = mix(mix(vec3(0.14, 0.16, 0.22), uTornadoTint * 1.35, uTornadoGreen), uCoreBlack, smoothstep(0.22, 0.85, deepMass));
  float stormRimAmt = clamp(sunLit * 0.55 + edgeWisps * 0.48 + fresnelRim * 0.28, 0.0, 1.0);
  stormBody = mix(stormBody, mix(vec3(0.32, 0.36, 0.44), uRimSlate, uTornadoGreen), stormRimAmt * (1.0 - deepMass * 0.52));
  vec3 col = mix(fairCloud, stormBody, clamp(uBlackness, 0.0, 1.0));
  // night: the clouds take the night sky's colour, lit only a little
  col = mix(uNight * (0.6 + 0.4 * sunLit), col, uDay);
  if (uNegEnergy > 0.02) {
    float crevice = smoothstep(0.56, 0.20, fbm) * smoothstep(0.12, 0.55, vaporThick);
    float pulse = 0.5 + 0.5 * sin(uTime * 3.8 - worldSurf.x * 0.09 + worldSurf.y * 0.13 + vSeed);
    col += mix(uPlasmaCol, vec3(0.35, 0.85, 1.0), 0.42 * sin(vSeed + uTime * 2.0) + 0.42) * crevice * pow(pulse, 2.2) * uNegEnergy * (0.35 + 0.65 * uBlackness) * 0.92;
  }
  col += flashAt(uFlash0, uFlashCol0, worldSurf, fbm, edgeWisps) + flashAt(uFlash1, uFlashCol1, worldSurf, fbm, edgeWisps)
       + flashAt(uFlash2, uFlashCol2, worldSurf, fbm, edgeWisps) + flashAt(uFlash3, uFlashCol3, worldSurf, fbm, edgeWisps);
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  float fogF = smoothstep(uFogNear, uFogFar, vViewDist);
  col = mix(col, uFogColor, fogF);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(alpha, 0.0, 0.98) * (1.0 - fogF * fogF * 0.6));
}`;

function createUniforms(THREE) {
  return {
    uTime: { value: 0 }, uCamRight: { value: new THREE.Vector3(1, 0, 0) }, uCamUp: { value: new THREE.Vector3(0, 1, 0) }, uCamBack: { value: new THREE.Vector3(0, 0, 1) },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    uBlackness: { value: 0 }, uTornadoGreen: { value: 0 }, uNegEnergy: { value: 0 }, uSwirl: { value: 0.4 }, uDay: { value: 1 }, uDetail: { value: 1 },
    uCoreBlack: { value: new THREE.Color(0x07090e) }, uTornadoTint: { value: new THREE.Color(0x162926) }, uRimSlate: { value: new THREE.Color(0x496569) },
    uPlasmaCol: { value: new THREE.Color(0x8b5cf6) }, uNight: { value: new THREE.Color(0x10151f) },
    uFlash0: { value: new THREE.Vector4() }, uFlash1: { value: new THREE.Vector4() }, uFlash2: { value: new THREE.Vector4() }, uFlash3: { value: new THREE.Vector4() },
    uFlashCol0: { value: new THREE.Color(0xc7d7ff) }, uFlashCol1: { value: new THREE.Color(0xc7d7ff) }, uFlashCol2: { value: new THREE.Color(0xc7d7ff) }, uFlashCol3: { value: new THREE.Color(0xc7d7ff) },
    uFogColor: { value: new THREE.Color(0x9fc6e8) }, uFogNear: { value: 600 }, uFogFar: { value: 4000 },
  };
}

/** The TSL twin of the GLSL above (WebGPURenderer). Reads the same uniform objects. */
function cloudNodeMaterial(classic) {
  const U = classic.uniforms, u = (name, type) => reference('value', type, U[name]);
  const camRight = u('uCamRight', 'vec3'), camUp = u('uCamUp', 'vec3'), camBack = u('uCamBack', 'vec3');
  const aCenter = attribute('aCenter', 'vec3'), aMacro = attribute('aMacro', 'vec3'), aScale = attribute('aScale', 'float'), aMeta = attribute('aMeta', 'vec3');
  const worldPos = aCenter.add(camRight.mul(positionGeometry.x).add(camUp.mul(positionGeometry.y)).mul(aScale.mul(1.14)));
  const vQuad = varying(positionGeometry.xy.mul(1.14), 'v_vcQuad');
  const vCenter = varying(aCenter, 'v_vcCenter'), vMacro = varying(aMacro, 'v_vcMacro'), vRadius = varying(aScale, 'v_vcRadius');
  const vSeed = varying(aMeta.x, 'v_vcSeed'), vHeight = varying(aMeta.y, 'v_vcHeight'), vCore = varying(aMeta.z, 'v_vcCore');
  const vDist = varying(length(worldPos.sub(cameraPosition)), 'v_vcDist');
  const hash31 = Fn(([p0]) => {
    const p = fract(p0.mul(0.1031)).toVar();
    p.addAssign(dot(p, p.yzx.add(33.33)));
    return fract(p.x.add(p.y).mul(p.z));
  });
  const noise3 = Fn(([x]) => {
    const i = floor(x).toVar(), f = fract(x).toVar();
    f.assign(f.mul(f).mul(float(3).sub(f.mul(2))));
    const h = (a, b, c) => hash31(i.add(vec3(a, b, c)));
    return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), f.x), mix(h(0, 1, 0), h(1, 1, 0), f.x), f.y),
      mix(mix(h(0, 0, 1), h(1, 0, 1), f.x), mix(h(0, 1, 1), h(1, 1, 1), f.x), f.y), f.z);
  });
  const fbm = Fn(([p]) => {
    const n1 = noise3(p), b2 = float(1).sub(abs(noise3(p.mul(2.15).add(7.3)).mul(2).sub(1)));
    const b3 = float(1).sub(abs(noise3(p.mul(4.55).sub(3.7)).mul(2).sub(1))), n4 = noise3(p.mul(9.2).add(1.9));
    return n1.mul(0.44).add(b2.mul(0.32)).add(b3.mul(0.16)).add(n4.mul(0.08));
  });
  const time = u('uTime', 'float'), swirl = u('uSwirl', 'float'), black = u('uBlackness', 'float'), green = u('uTornadoGreen', 'float'), charge = u('uNegEnergy', 'float');
  const shade = Fn(() => {
    const r2 = dot(vQuad, vQuad).toVar();
    r2.greaterThanEqual(1).or(vRadius.lessThanEqual(0.01)).discard();
    const zS = sqrt(float(1).sub(r2)).toVar();
    const localNorm = normalize(vQuad.x.mul(camRight).add(vQuad.y.mul(camUp)).add(zS.mul(camBack))).toVar();
    const surf = vCenter.add(localNorm.mul(vRadius)).toVar();
    const drift = vec3(time.mul(0.24).mul(swirl), time.mul(-0.18).mul(swirl.mul(0.6).add(0.4)), time.mul(0.14).mul(swirl));
    const freq = float(0.3).div(max(0.32, pow(vRadius.mul(0.24), 0.45)));
    const np = surf.mul(freq).add(drift).add(vSeed.mul(0.31)).toVar();
    const f = fbm(np).toVar();
    const thick = zS.sub(float(1).sub(f).mul(0.72)).toVar();
    thick.lessThanEqual(0.004).discard();
    const alpha = float(1).sub(exp(thick.negate().mul(black.mul(1.4).add(4.2)))).mul(smoothstep(0, 0.1, thick)).toVar();
    alpha.lessThan(0.01).discard();
    const cloudNorm = normalize(mix(localNorm, normalize(surf.sub(vMacro)), 0.58));
    const sunDir = normalize(u('uSunDir', 'vec3'));
    const fSun = fbm(np.add(sunDir.mul(0.55)));
    const occ = clamp(fSun.sub(f).mul(2.45).add(0.5), 0.08, 1.15);
    const ndl = dot(cloudNorm, sunDir).mul(0.5).add(0.5);
    const sunLit = pow(ndl, 1.45).mul(occ).mul(mix(0.28, 1.05, vHeight)).toVar();
    const wisps = exp(thick.negate().mul(2.35)).toVar();
    const rim = pow(float(1).sub(zS), 1.85);
    const fair = mix(vec3(0.6, 0.71, 0.85), vec3(0.99, 0.99, 1), clamp(sunLit.mul(1.15), 0, 1)).add(vec3(1, 0.98, 0.94).mul(wisps).mul(0.25));
    const deep = clamp(vCore.mul(0.65).add(float(1).sub(vHeight).mul(0.55)).add(float(1).sub(f).mul(0.25)), 0, 1);
    const body0 = mix(mix(vec3(0.14, 0.16, 0.22), u('uTornadoTint', 'color').mul(1.35), green), u('uCoreBlack', 'color'), smoothstep(0.22, 0.85, deep));
    const rimAmt = clamp(sunLit.mul(0.55).add(wisps.mul(0.48)).add(rim.mul(0.28)), 0, 1);
    const body = mix(body0, mix(vec3(0.32, 0.36, 0.44), u('uRimSlate', 'color'), green), rimAmt.mul(float(1).sub(deep.mul(0.52))));
    const col = mix(fair, body, clamp(black, 0, 1)).toVar();
    col.assign(mix(u('uNight', 'color').mul(sunLit.mul(0.4).add(0.6)), col, u('uDay', 'float')));
    const crevice = smoothstep(0.56, 0.2, f).mul(smoothstep(0.12, 0.55, thick));
    const pulse = sin(time.mul(3.8).sub(surf.x.mul(0.09)).add(surf.y.mul(0.13)).add(vSeed)).mul(0.5).add(0.5);
    const plasma = mix(u('uPlasmaCol', 'color'), vec3(0.35, 0.85, 1), sin(vSeed.add(time.mul(2))).mul(0.42).add(0.42));
    col.addAssign(plasma.mul(crevice).mul(pow(pulse, 2.2)).mul(charge).mul(black.mul(0.65).add(0.35)).mul(0.92));
    for (let k = 0; k < 4; k++) {
      const F = u(`uFlash${k}`, 'vec4'), C = u(`uFlashCol${k}`, 'color'), d = F.xyz.sub(surf);
      col.addAssign(C.mul(F.w.div(dot(d, d).mul(0.0009).add(1))).mul(float(1).sub(f).mul(1.05).add(0.38).add(wisps.mul(0.55))));
    }
    const mapped = col.mul(col.mul(2.51).add(0.03)).div(col.mul(col.mul(2.43).add(0.59)).add(0.14));
    const fogF = smoothstep(u('uFogNear', 'float'), u('uFogFar', 'float'), vDist);
    return vec4(clamp(mix(mapped, u('uFogColor', 'color'), fogF), 0, 1), clamp(alpha, 0, 0.98).mul(float(1).sub(fogF.mul(fogF).mul(0.6))));
  });
  const m = new NodeMaterial();
  m.positionNode = worldPos;
  m.fragmentNode = shade();
  m.transparent = true; m.depthWrite = false;
  return m;
}

/**
 * The cloud field. update(dt, { camera, weather (severeWeather state), sunDirection, fog, daylight }) each frame;
 * flash(x, y, z, strength, color) lights a cloud from inside; cloudOver(x, z) the cloud above a point (for a bolt's
 * start); walkHeightAt(x, z, feetY) the cloud floor under feet; carryAt(x, z, feetY) the drift of a cloud the feet
 * stand on (m/s) or null.
 */
export function createVolumetricClouds(THREE, { scene, budget = globalThis.__gw3dGraphicsBudget, seed = 7042026, field = CLOUD_FIELD } = {}) {
  const rng = mulberry32(seed);
  const low = budget && (budget.quality === 'low' || budget.tighten === 'performance');
  const count = low ? Math.round(field.count * 0.6) : field.count;
  const clouds = [];
  for (let c = 0; c < count; c++) {
    const storm = c < field.storms;
    const shape = sculptCloud(storm ? 'storm' : 'cumulus', rng, field.scale * (storm ? 1.15 : 0.85 + rng() * 0.55));
    clouds.push({
      ...shape, index: c,
      x: (rng() - 0.5) * field.span, z: (rng() - 0.5) * field.span,
      baseY: lerp(field.height[0], field.height[1], rng()) + (storm ? -12 : 0),
      yaw: rng() * Math.PI * 2, bob: rng() * Math.PI * 2, shown: storm ? 0 : 1, order: storm ? 1.5 : rng(), // order: who shows first as cover rises
    });
  }
  const total = clouds.reduce((n, c) => n + c.puffs.length, 0);
  const uniforms = createUniforms(THREE);
  uniforms.uDetail.value = low ? 0 : 1;
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: true });
  material.name = 'volumetric-clouds';
  setNodeTwin(material, (classic) => cloudNodeMaterial(classic));
  const quad = new THREE.PlaneGeometry(2, 2, 1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index; geometry.setAttribute('position', quad.attributes.position);
  const attr = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(total * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const aCenter = attr(3), aMacro = attr(3), aScale = attr(1), aMeta = attr(3);
  geometry.setAttribute('aCenter', aCenter); geometry.setAttribute('aMacro', aMacro); geometry.setAttribute('aScale', aScale); geometry.setAttribute('aMeta', aMeta);
  geometry.instanceCount = total;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'volumetric-clouds'; mesh.frustumCulled = false; mesh.renderOrder = 2;
  const group = new THREE.Group(); group.name = 'volumetric-cloud-field'; group.add(mesh);
  scene?.add(group);

  const flat = []; // every puff: { cloud, p }
  for (const cloud of clouds) for (const p of cloud.puffs) flat.push({ cloud, p, wx: 0, wy: 0, wz: 0, d: 0 });
  const order = new Int32Array(total); for (let i = 0; i < total; i++) order[i] = i;
  const look = { blackness: 0, green: 0, charge: 0 };
  const target = new THREE.Color(), tmp = new THREE.Color();
  let time = 0, swirlAngle = 0, flashSlot = 0, cover = CLOUD_COVER.clear, drift = { x: 0, z: 0 };
  const camPos = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3();
  const half = field.span / 2;

  const placePuff = (e) => {
    const c = e.cloud, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), p = e.p;
    const twist = swirlAngle * (c.kind === 'storm' ? 1.15 - p.height * 0.45 : 0.3);
    const ct = Math.cos(twist), st = Math.sin(twist);
    const lx = p.x * ct - p.z * st, lz = p.x * st + p.z * ct;
    e.wx = c.x + lx * cs - lz * sn; e.wz = c.z + lx * sn + lz * cs;
    e.wy = c.baseY + p.y + Math.sin(time * 0.5 + p.seed) * 0.5 + Math.sin(time * 0.2 + c.bob) * 1.5;
  };

  function update(dt, { camera, weather = null, sunDirection = null, fog = null, daylight = 1 } = {}) {
    const step = clampN(Number(dt) || 0, 0, 0.1);
    time += step;
    // the weather: wind aloft, cover, look
    const w = weather?.wind, ws = (w?.mph ?? 8) * MPH * field.aloft;
    drift = { x: (w?.dirX ?? 1) * ws, z: (w?.dirZ ?? 0) * ws };
    const lookName = cloudLookFor(weather), L = CLOUD_LOOKS[lookName];
    const sky = weather?.episode?.skyWeather || weather?.sky || 'clear';
    const coverTarget = Math.max(CLOUD_COVER[sky] ?? 0.5, lookName === 'storm' || lookName === 'tornado' || lookName === 'hurricane' ? 1 : 0);
    const k = Math.min(1, step * 0.6);
    cover = lerp(cover, coverTarget, k);
    look.blackness = lerp(look.blackness, L.blackness, k); look.green = lerp(look.green, L.green, k); look.charge = lerp(look.charge, L.charge, k);
    uniforms.uBlackness.value = look.blackness; uniforms.uTornadoGreen.value = look.green; uniforms.uNegEnergy.value = look.charge;
    for (const [name, hex] of [['uCoreBlack', L.core], ['uTornadoTint', L.tint], ['uRimSlate', L.rim], ['uPlasmaCol', L.plasma]]) uniforms[name].value.lerp(target.setHex(hex), k);
    uniforms.uSwirl.value = 0.3 + Math.min(2, (w?.mph ?? 8) / 40);
    swirlAngle += step * 0.02 * uniforms.uSwirl.value;
    uniforms.uTime.value = time;
    uniforms.uDay.value = clampN(daylight);
    if (sunDirection) uniforms.uSunDir.value.copy(sunDirection).normalize();
    if (fog) {
      uniforms.uFogColor.value.copy(fog.color);
      if (fog.isFog) { uniforms.uFogNear.value = Math.max(fog.near, 0); uniforms.uFogFar.value = Math.max(fog.far, fog.near + 1); }
      else { const d = fog.density || 0.00025; uniforms.uFogNear.value = 0; uniforms.uFogFar.value = 2.2 / d; }
    }
    for (let s = 0; s < 4; s++) { const F = uniforms[`uFlash${s}`].value; F.w *= Math.pow(0.002, step); if (F.w < 0.01) F.w = 0; }
    // each cloud drifts with the wind (wrapping round the field) and shows or melts away with the cover
    for (const c of clouds) {
      c.x += drift.x * step; c.z += drift.z * step;
      if (c.x > half) c.x -= field.span; else if (c.x < -half) c.x += field.span;
      if (c.z > half) c.z -= field.span; else if (c.z < -half) c.z += field.span;
      // storm clouds turn their anvil downwind
      if (c.kind === 'storm' && (drift.x || drift.z)) { const want = Math.atan2(drift.z, drift.x); c.yaw += Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)) * Math.min(1, step * 0.05); }
      const want = c.kind === 'storm' ? (lookName === 'storm' || lookName === 'tornado' || lookName === 'hurricane' || lookName === 'rain' ? 1 : 0) : c.order < cover ? 1 : 0;
      c.shown = lerp(c.shown, want, Math.min(1, step * 0.25));
    }
    if (!camera) return;
    camera.updateMatrixWorld?.();
    camera.getWorldPosition(camPos);
    right.setFromMatrixColumn(camera.matrixWorld, 0).normalize(); up.setFromMatrixColumn(camera.matrixWorld, 1).normalize(); back.setFromMatrixColumn(camera.matrixWorld, 2).normalize();
    uniforms.uCamRight.value.copy(right); uniforms.uCamUp.value.copy(up); uniforms.uCamBack.value.copy(back);
    for (const e of flat) { placePuff(e); const dx = e.wx - camPos.x, dy = e.wy - camPos.y, dz = e.wz - camPos.z; e.d = dx * dx + dy * dy + dz * dz; }
    order.sort((a, b) => flat[b].d - flat[a].d); // back to front, as on the page
    const C = aCenter.array, M = aMacro.array, S = aScale.array, X = aMeta.array;
    for (let i = 0; i < total; i++) {
      const e = flat[order[i]], c = e.cloud, p = e.p;
      C[i * 3] = e.wx; C[i * 3 + 1] = e.wy; C[i * 3 + 2] = e.wz;
      M[i * 3] = c.x; M[i * 3 + 1] = c.baseY + (c.kind === 'storm' ? 2 * field.scale : 0); M[i * 3 + 2] = c.z;
      S[i] = c.shown < 0.02 ? 0 : p.r * (0.35 + 0.65 * c.shown);
      X[i * 3] = p.seed; X[i * 3 + 1] = p.height; X[i * 3 + 2] = p.depth;
    }
    aCenter.needsUpdate = aMacro.needsUpdate = aScale.needsUpdate = aMeta.needsUpdate = true;
  }

  const toLocal = (c, x, z) => { const dx = x - c.x, dz = z - c.z, cs = Math.cos(-c.yaw), sn = Math.sin(-c.yaw); return [dx * cs - dz * sn, dx * sn + dz * cs]; };
  /** The cloud overhead at (x, z) (shown clouds only), or the nearest shown storm cloud within `reach`. */
  function cloudOver(x, z, reach = 400) {
    let best = null, bestD = Infinity;
    for (const c of clouds) {
      if (c.shown < 0.5) continue;
      const d = Math.hypot(x - c.x, z - c.z) - (c.kind === 'storm' ? c.radius * 0.6 : 0);
      if (d < bestD && d < reach) { bestD = d; best = c; }
    }
    return best ? { x: best.x, z: best.z, baseY: best.baseY + best.puffs.reduce((m, p) => Math.min(m, p.y), Infinity), kind: best.kind, distance: bestD } : null;
  }
  /** Light the clouds from inside at a point (a lightning strike); strength ~1-4. */
  function flash(x, y, z, strength = 3.4, color = 0xc7d7ff) {
    const s = flashSlot++ % 4;
    uniforms[`uFlash${s}`].value.set(x, y, z, strength);
    uniforms[`uFlashCol${s}`].value.setHex(color);
  }
  /** The cloud floor under feet at y (a cloud top within a step up, or below the feet), or null. */
  function walkHeightAt(x, z, feetY) {
    let best = -Infinity;
    for (const c of clouds) {
      if (c.shown < 0.6) continue;
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz > c.radius * c.radius || feetY < c.baseY - 30 || feetY > c.baseY + c.top + 200) continue;
      const [lx, lz] = toLocal(c, x, z), top = c.baseY + cloudTopAt(c, lx, lz);
      if (Number.isFinite(top) && top <= feetY + field.stepUp && top > best) best = top;
    }
    return Number.isFinite(best) ? best : null;
  }
  /** The drift (m/s) of the cloud whose top the feet stand on, or null. */
  function carryAt(x, z, feetY) {
    const h = walkHeightAt(x, z, feetY);
    return h !== null && Math.abs(feetY - h) < 0.35 ? { x: drift.x, z: drift.z } : null;
  }
  function dispose() { group.removeFromParent(); geometry.dispose(); quad.dispose(); disposeNodeTwin(material); material.dispose(); }
  return { group, mesh, material, uniforms, clouds, update, flash, cloudOver, walkHeightAt, carryAt, dispose, get cover() { return cover; }, get look() { return { ...look }; } };
}
