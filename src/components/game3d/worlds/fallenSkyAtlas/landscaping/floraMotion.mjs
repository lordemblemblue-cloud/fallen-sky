// Wind and touch for the owner's studio vegetation on the atlas (owner, 2026-12-06: "they have physics with them
// that were built into the actual code. They don't actually work ... they are affected by [the player's] touch.
// They move as well from the wind. So I want you to fix that").
//
// The owner's pages moved their plants on the CPU or through a WebGL shader hook (onBeforeCompile), which the game's
// WebGPU renderer ignores; the ports to the atlas left the plants standing still. Here the same motion runs on the GPU
// for every instance, in both of the game's renderers:
//   - WebGPURenderer (WebGPU, or its WebGL2 backend): TSL nodes attached to the classic material (lib/webgpuNodeKit.js
//     attachNodes; the renderer builds from the nodes);
//   - the classic WebGLRenderer (the fallback after a GPU failure): a GLSL patch on the same material.
//
// The motion is the owner's bush page's (layout/ownerBushStudio.mjs, BotanicalBushSystem.update and applyTouch):
//   - wind: every vertex turns rigidly about its plant's root (a horizontal shift of h sin(a) and a drop of
//     h (1 - cos(a)), so nothing stretches), by an angle that grows with height (the page's flex), on two slow sines,
//     plus a steady downwind lean where a gust front runs across the land (render/liveWind.mjs, the game's shared
//     wind: direction, strength, gusts and the travelling gust sheet), and a small leaf flutter;
//   - touch: contact points with a spring-damper angle each (the page's stiffness 44, damping 10.5, target decaying by
//     0.06 per second): the player's body pushes the parts of a plant within reach away, and they spring back
//     upright (in about a second) once the player has passed. Trees lean a touch and shake their leaves.
// Pure parts (the contact springs, the CPU mirror of the shader's offset) are exported for the tests.
import { Fn, vec2, vec3, vec4, float, sin, cos, pow, min, max, clamp, length, normalize, mix, abs, select, attribute,
  cross, dot, positionLocal, modelWorldMatrix, modelWorldMatrixInverse } from "three/tsl";
import { attachNodes, instanceMatrix, instanceRootWorld, materialValue, uniformOf } from "../../../../../lib/webgpuNodeKit.js";
import { createLiveWind, LIVE_WIND_SHEET_GLSL } from "../../../render/liveWind.mjs";
import { liveWindSheetNode } from "../../../render/liveWindNodes.mjs";

/** How many touch contacts the GPU reads (one follows the player; the rest spring back where the player passed). */
export const FLORA_CONTACTS = 8;

/** The owner's bush page's touch spring, and how the player's body becomes contact points. */
export const FLORA_TOUCH = Object.freeze({
  stiffness: 44, damping: 10.5,          // BotanicalBushSystem.update (forest species)
  decayPerSecond: 0.06,                  // the target angle decays by this factor each second once let go
  pushMoving: 0.34, pushStill: 0.16,     // the target angle of the contact at the body (the page: 0.26 on touch, up to 0.38)
  detach: 0.7,                           // a new contact every this many metres walked
  bodyHeight: 1.75,                      // the body is a vertical segment from the feet up this far
  rest: 0.002,                           // a contact this still is gone
});

/**
 * Per-material motion. params: [refHeight (m), sway (rad at refHeight, wind strength 1), flutter (m), touch scale];
 * params2: [mode (0: the parts within reach part around the body; 1: the whole plant leans, as a tree), touch reach (m),
 * gust lean (rad at refHeight), flex power]. `attribute`: the geometry carries the page's own flex per vertex (aFlora).
 */
export const FLORA_PROFILES = Object.freeze({
  tree: Object.freeze({ params: [6, 0.024, 0, 1], params2: [1, 1.5, 0.034, 1.5] }),
  treeCrown: Object.freeze({ params: [6, 0.024, 0.035, 1], params2: [1, 1.5, 0.034, 1.5] }),
  bush: Object.freeze({ params: [1, 0.09, 0.012, 1], params2: [0, 0.9, 0.06, 1.7], attribute: true }),
  bushStiff: Object.freeze({ params: [1, 0.09, 0.006, 0.4], params2: [0, 0.9, 0.04, 1.7], attribute: true }), // the page's agave
  flower: Object.freeze({ params: [0.55, 0.16, 0.012, 1], params2: [0, 0.75, 0.12, 1.4] }),
  grass: Object.freeze({ params: [0.55, 0.18, 0.01, 1], params2: [0, 0.8, 0.14, 1.3] }),
});

/**
 * The steady downwind lean (a multiple of each profile's gust lean) for a wind speed in mph: nothing in a breeze,
 * plainly bent in a gale (~2 at 40 mph), laid over in a hurricane (~8 at 90 mph).
 */
export function floraSteadyLean(mph) { return Math.pow(Math.max(0, (Number(mph) || 0) - 8) / 22, 1.6); }

// ---- the contact springs (pure) ---------------------------------------------------------------------------------
/** A fresh set of contacts: { x, y, z, dirX, dirZ, angle, vel, target, live, active } each. */
export function createFloraContacts(count = FLORA_CONTACTS) {
  return Array.from({ length: count }, () => ({ x: 0, y: -1e5, z: 0, dirX: 1, dirZ: 0, angle: 0, vel: 0, target: 0, live: false, active: false }));
}

/**
 * Advance the contacts by `dt` with the player at `player` ({ x, y, z } or null). One contact follows the body; when
 * the body has moved `detach` metres from it, it is let go (its target decays, the spring brings the plants back) and
 * a new one starts at the body. A slot is reused from the stillest contact. Returns the contacts.
 */
export function stepFloraContacts(contacts, dt, player, state = {}, touch = FLORA_TOUCH) {
  const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
  const here = player && Number.isFinite(player.x) && Number.isFinite(player.z) ? player : null;
  // the body's heading (the push leans with it), from its movement
  if (here && state.last && step > 0) {
    const dx = here.x - state.last.x, dz = here.z - state.last.z, d = Math.hypot(dx, dz);
    const speed = d / step;
    state.speed = (state.speed ?? 0) + (Math.min(speed, 20) - (state.speed ?? 0)) * Math.min(1, step * 8);
    if (d > 1e-4 && d < 5) { state.dirX = dx / d; state.dirZ = dz / d; }
    if (d >= 5) { for (const c of contacts) if (c.live) c.live = false; } // a teleport: let the old contact go
  }
  state.last = here ? { x: here.x, y: here.y ?? 0, z: here.z } : null;
  let live = contacts.find((c) => c.live && c.active) || null;
  if (live && (!here || Math.hypot(here.x - live.x, here.z - live.z) > touch.detach || Math.abs((here.y ?? 0) - live.y) > 2)) {
    live.live = false; live = null;
  }
  if (!live && here) {
    // the stillest slot
    let best = contacts[0], score = Infinity;
    for (const c of contacts) {
      const s = c.active ? Math.abs(c.angle) + Math.abs(c.vel) * 0.1 + Math.abs(c.target) : -1;
      if (!c.live && s < score) { score = s; best = c; }
    }
    Object.assign(best, { x: here.x, y: here.y ?? 0, z: here.z, angle: 0, vel: 0, target: 0, live: true, active: true });
  }
  const moving = (state.speed ?? 0) > 0.6;
  for (const c of contacts) {
    if (!c.active) continue;
    if (c.live) {
      c.target = moving ? touch.pushMoving : touch.pushStill;
      c.dirX = state.dirX ?? c.dirX; c.dirZ = state.dirZ ?? c.dirZ;
    } else {
      c.target *= Math.pow(touch.decayPerSecond, step);
    }
    const accel = touch.stiffness * (c.target - c.angle) - touch.damping * c.vel;
    c.vel += accel * step;
    c.angle += c.vel * step;
    if (!c.live && Math.abs(c.target) < touch.rest && Math.abs(c.angle) < touch.rest && Math.abs(c.vel) < 0.01) {
      c.active = false; c.angle = 0; c.vel = 0; c.target = 0; c.y = -1e5;
    }
  }
  return contacts;
}

// ---- the offset (CPU mirror of the shaders, for the tests) --------------------------------------------------------
const sheetCPU = (px, pz, dx, dz, phase) => {
  const along = px * dx + pz * dz;
  const warp = Math.sin(px * 0.031 + pz * 0.027) * 2.4 + Math.sin(px * 0.071 - pz * 0.053) * 1.2;
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const broad = ss(0.3, 1, 0.5 + 0.5 * Math.sin((along - phase) * 0.34 + warp));
  const fine = ss(0.45, 1, 0.5 + 0.5 * Math.sin((along - phase * 1.25) * 0.95 + warp * 1.7));
  return Math.max(0, Math.min(1, broad * 0.75 + fine * 0.35));
};

/**
 * The world-space offset of a vertex at rest position `W` ({x,y,z}) of a plant rooted at `R`, as the shaders compute
 * it. `wind`: { time, dirX, dirZ, strength, gust, sheet }; `contacts`: as stepFloraContacts; `profile`: FLORA_PROFILES
 * entry; `aFlora`: [flex, phase, leaf] or null.
 */
export function floraOffset(W, R, { wind, contacts = [], profile, aFlora = null }) {
  const [H, sway, flutter, touchScale] = profile.params;
  const [mode, reach, lean, power] = profile.params2;
  const h = Math.max(W.y - R.y, 0);
  const flex = aFlora ? aFlora[0] : Math.min(Math.pow(h / Math.max(H, 0.01), power), 2.5);
  const phase = R.x * 0.21 + R.z * 0.17 + (aFlora ? aFlora[1] : 0);
  let dx = wind.dirX + 1e-4, dz = wind.dirZ + 1e-4; const dl = Math.hypot(dx, dz); dx /= dl; dz /= dl;
  const t = wind.time;
  const osc = Math.sin(t * 1.65 + phase) * 0.65 + Math.sin(t * 2.83 + phase * 1.31) * 0.35;
  const front = sheetCPU(R.x, R.z, dx, dz, wind.sheet) * (0.35 + 0.65 * wind.gust);
  const windAngle = (osc * sway * (0.55 + 0.45 * wind.gust) + front * lean) * wind.strength * flex + lean * (wind.lean || 0) * (0.8 + 0.2 * osc) * flex;
  let bx = dx * windAngle, bz = dz * windAngle, shake = 0;
  for (const c of contacts) {
    if (!c.active) continue;
    const dxz = Math.hypot(W.x - c.x, W.z - c.z);
    const dy = Math.max(c.y - W.y, W.y - (c.y + FLORA_TOUCH.bodyHeight), 0);
    const dLocal = Math.hypot(dxz, dy);
    const dyRoot = Math.max(c.y - R.y - 3, R.y - c.y - FLORA_TOUCH.bodyHeight, 0);
    const dWhole = Math.hypot(Math.max(Math.hypot(R.x - c.x, R.z - c.z) - 0.45, 0), dyRoot);
    const d = dLocal + (dWhole - dLocal) * mode;
    let f = Math.cos(Math.min(Math.max(d / Math.max(reach, 0.05), 0), 1) * Math.PI / 2); f *= f;
    let ax = R.x - c.x, az = R.z - c.z; const al = Math.hypot(ax, az);
    if (al > 1e-3) { ax /= al; az /= al; } else { ax = c.dirX; az = c.dirZ; }
    let px = ax * 0.6 + c.dirX * 0.4 + 1e-4, pz = az * 0.6 + c.dirZ * 0.4 + 1e-4; const pl = Math.hypot(px, pz); px /= pl; pz /= pl;
    const a = c.angle * f * touchScale * (1 + (0.12 - 1) * mode);
    bx += px * a; bz += pz * a; shake += Math.abs(c.angle) * f;
  }
  const bl = Math.hypot(bx, bz), angle = Math.min(bl, 0.6);
  const ux = bl > 1e-5 ? bx / bl : dx, uz = bl > 1e-5 ? bz / bl : dz;
  const off = { x: ux * h * Math.sin(angle), y: -h * (1 - Math.cos(angle)), z: uz * h * Math.sin(angle) };
  const fl = flutter * flex * (0.35 + wind.gust + shake * 4) * (aFlora ? aFlora[2] : 1);
  off.x += fl * Math.sin(t * 8.2 + W.x * 3.1 + W.y * 5.3 + phase);
  off.y += fl * 0.6 * Math.sin(t * 7.1 + W.z * 2.7 + W.y * 4.1);
  off.z += fl * Math.sin(t * 9.3 + W.x * 2.3 + W.z * 1.9 + phase * 1.7);
  return off;
}

// ---- GLSL (the classic WebGLRenderer) ------------------------------------------------------------------------------
const FLORA_GLSL_PARS = `
uniform float uFloraTime;
uniform vec4 uFloraWind;
uniform float uFloraSheet;
uniform float uFloraLean;
uniform vec4 uFloraA[${FLORA_CONTACTS}];
uniform vec4 uFloraB[${FLORA_CONTACTS}];
uniform vec4 uFloraParams;
uniform vec4 uFloraParams2;
#ifdef FLORA_ATTRIBUTE
attribute vec3 aFlora;
#endif
${LIVE_WIND_SHEET_GLSL}
vec3 floraOffset(vec3 W, vec3 R, vec3 aF) {
  float h = max(W.y - R.y, 0.0);
  float flex = aF.x >= 0.0 ? aF.x : min(pow(h / max(uFloraParams.x, 0.01), uFloraParams2.w), 2.5);
  float phase = R.x * 0.21 + R.z * 0.17 + aF.y;
  vec2 dir = normalize(uFloraWind.xy + vec2(1e-4));
  float t = uFloraTime;
  float osc = sin(t * 1.65 + phase) * 0.65 + sin(t * 2.83 + phase * 1.31) * 0.35;
  float front = liveWindSheet(R.xz, dir, uFloraSheet) * (0.35 + 0.65 * uFloraWind.w);
  float windAngle = (osc * uFloraParams.y * (0.55 + 0.45 * uFloraWind.w) + front * uFloraParams2.z) * uFloraWind.z * flex
    + uFloraParams2.z * uFloraLean * (0.8 + 0.2 * osc) * flex; // the steady downwind lean of a strong wind
  vec2 bend = dir * windAngle;
  float shake = 0.0;
  for (int k = 0; k < ${FLORA_CONTACTS}; k++) {
    vec4 c = uFloraA[k];
    vec4 m = uFloraB[k];
    if (c.w <= 0.0) continue;
    float dxz = length(W.xz - c.xz);
    float dy = max(max(c.y - W.y, W.y - (c.y + m.w)), 0.0);
    float dLocal = length(vec2(dxz, dy));
    float dyRoot = max(max(c.y - R.y - 3.0, R.y - c.y - m.w), 0.0);
    float dWhole = length(vec2(max(length(R.xz - c.xz) - 0.45, 0.0), dyRoot));
    float d = mix(dLocal, dWhole, uFloraParams2.x);
    float f = cos(clamp(d / max(uFloraParams2.y, 0.05), 0.0, 1.0) * 1.5707963);
    f *= f;
    vec2 away = R.xz - c.xz;
    float al = length(away);
    vec2 a0 = al > 1e-3 ? away / al : m.xy;
    vec2 push = normalize(a0 * 0.6 + m.xy * 0.4 + vec2(1e-4));
    bend += push * (m.z * f * uFloraParams.w * mix(1.0, 0.12, uFloraParams2.x));
    shake += abs(m.z) * f;
  }
  float bl = length(bend);
  float angle = min(bl, 0.6);
  vec2 bdir = bl > 1e-5 ? bend / bl : dir;
  vec3 off = vec3(bdir.x * h * sin(angle), -h * (1.0 - cos(angle)), bdir.y * h * sin(angle));
  float fl = uFloraParams.z * flex * (0.35 + uFloraWind.w + shake * 4.0) * (aF.z >= 0.0 ? aF.z : 1.0);
  off += fl * vec3(sin(t * 8.2 + W.x * 3.1 + W.y * 5.3 + phase), 0.6 * sin(t * 7.1 + W.z * 2.7 + W.y * 4.1),
    sin(t * 9.3 + W.x * 2.3 + W.z * 1.9 + phase * 1.7));
  return off;
}
`;
const FLORA_GLSL_PROJECT = `
  vec4 mvPosition = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    vec3 floraRoot = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  #else
    vec3 floraRoot = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  #endif
  vec4 floraWorld = modelMatrix * mvPosition;
  #ifdef FLORA_ATTRIBUTE
    vec3 floraAttr = aFlora;
  #else
    vec3 floraAttr = vec3( -1.0, 0.0, -1.0 );
  #endif
  floraWorld.xyz += floraOffset( floraWorld.xyz, floraRoot, floraAttr );
  mvPosition = viewMatrix * floraWorld;
  gl_Position = projectionMatrix * mvPosition;
`;

/** Patch a classic material's vertex shader (keeps any earlier onBeforeCompile and program key). */
function patchGLSL(material, uniforms, useAttribute) {
  const previous = material.onBeforeCompile;
  const inherited = Object.getPrototypeOf(material)?.onBeforeCompile;
  // three's default program key is the onBeforeCompile source: keep an earlier hook's (or its own key) in ours
  const previousKey = Object.prototype.hasOwnProperty.call(material, "customProgramCacheKey") ? material.customProgramCacheKey : null;
  const previousSource = previous && previous !== inherited ? String(previous) : "";
  material.onBeforeCompile = function floraMotionCompile(shader, renderer) {
    previous?.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms, {
      uFloraParams: { value: material.__flora.params }, uFloraParams2: { value: material.__flora.params2 },
    });
    if (useAttribute) shader.defines = { ...(shader.defines || {}), FLORA_ATTRIBUTE: "" };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + FLORA_GLSL_PARS)
      .replace("#include <project_vertex>", FLORA_GLSL_PROJECT);
  };
  material.customProgramCacheKey = function floraMotionKey() {
    return (previousKey ? previousKey.call(this) : previousSource) + "|flora-motion-2" + (useAttribute ? "a" : "");
  };
}

// ---- TSL (WebGPURenderer) ---------------------------------------------------------------------------------------------
// r171 runs a material's positionNode BEFORE the instance matrix: InstanceNode's own assignment to positionLocal
// lands later in the vertex stack (it is added while the stack is being built), so positionLocal here is the
// geometry's own position and whatever this node returns is then moved by the instance matrix. (The node kit's
// header and offsetBeforeInstancing() assume the opposite order.) So the world position is model * instance * local,
// and the world offset goes back through both matrices. tests/game3d-flora-motion-20261206.test.mjs checks the order
// in the generated shader, so a three upgrade that changes it fails there.
const instanceInverse3 = (M, v) => { // inverse(mat3(M)) * v, by cross products (a zero-scale slot gives 0)
  const c0 = M.element(0).xyz, c1 = M.element(1).xyz, c2 = M.element(2).xyz;
  const r0 = cross(c1, c2), r1 = cross(c2, c0), r2 = cross(c0, c1);
  const det = dot(c0, r0);
  const ok = abs(det).greaterThan(1e-12);
  return select(ok, vec3(dot(r0, v), dot(r1, v), dot(r2, v)).div(select(ok, det, float(1))), vec3(0));
};

function buildPositionNode(u, useAttribute, fallback) {
  return Fn((builder) => {
    // the drawn material's own values (a material without them, as the shadow pass's, stands still)
    const P = materialValue("__flora.params", "vec4", fallback.params).toVar();
    const Q = materialValue("__flora.params2", "vec4", fallback.params2).toVar();
    const IM = instanceMatrix(); // identity for a mesh that is not instanced
    const W = modelWorldMatrix.mul(IM.mul(vec4(positionLocal, 1))).xyz.toVar();
    const R = instanceRootWorld().toVar();
    const h = max(W.y.sub(R.y), 0).toVar();
    const hasAttr = useAttribute && builder?.geometry?.getAttribute?.("aFlora");
    const aF = hasAttr ? attribute("aFlora", "vec3").toVar() : vec3(-1, 0, -1).toVar();
    const flex = (hasAttr ? aF.x : min(pow(h.div(max(P.x, 0.01)), Q.w), 2.5)).toVar();
    const phase = R.x.mul(0.21).add(R.z.mul(0.17)).add(aF.y).toVar();
    const wind = uniformOf(u.uFloraWind, "vec4");
    const t = uniformOf(u.uFloraTime, "float");
    const dir = normalize(wind.xy.add(vec2(1e-4))).toVar();
    const gust = wind.w;
    const osc = sin(t.mul(1.65).add(phase)).mul(0.65).add(sin(t.mul(2.83).add(phase.mul(1.31))).mul(0.35));
    const front = liveWindSheetNode(R.xz, dir, uniformOf(u.uFloraSheet, "float")).mul(gust.mul(0.65).add(0.35));
    const windAngle = osc.mul(P.y).mul(gust.mul(0.45).add(0.55)).add(front.mul(Q.z)).mul(wind.z).mul(flex)
      .add(Q.z.mul(uniformOf(u.uFloraLean, "float")).mul(osc.mul(0.2).add(0.8)).mul(flex)); // the steady downwind lean
    const bend = dir.mul(windAngle).toVar();
    const shake = float(0).toVar();
    for (let k = 0; k < FLORA_CONTACTS; k++) {
      const c = uniformOf(u.contactA[k], "vec4");
      const m = uniformOf(u.contactB[k], "vec4");
      const on = select(c.w.greaterThan(0), float(1), float(0));
      const dxz = length(W.xz.sub(c.xz));
      const dy = max(max(c.y.sub(W.y), W.y.sub(c.y.add(m.w))), 0);
      const dLocal = length(vec2(dxz, dy));
      const dyRoot = max(max(c.y.sub(R.y).sub(3), R.y.sub(c.y).sub(m.w)), 0);
      const dWhole = length(vec2(max(length(R.xz.sub(c.xz)).sub(0.45), 0), dyRoot));
      const d = mix(dLocal, dWhole, Q.x);
      const fc = cos(clamp(d.div(max(Q.y, 0.05)), 0, 1).mul(Math.PI / 2));
      const f = fc.mul(fc).mul(on);
      const away = R.xz.sub(c.xz);
      const al = length(away);
      const a0 = select(al.greaterThan(1e-3), away.div(max(al, 1e-3)), m.xy);
      const push = normalize(a0.mul(0.6).add(m.xy.mul(0.4)).add(vec2(1e-4)));
      bend.addAssign(push.mul(m.z.mul(f).mul(P.w).mul(mix(float(1), float(0.12), Q.x))));
      shake.addAssign(abs(m.z).mul(f));
    }
    const bl = length(bend);
    const angle = min(bl, 0.6);
    const bdir = select(bl.greaterThan(1e-5), bend.div(max(bl, 1e-5)), dir);
    const off = vec3(bdir.x.mul(h).mul(sin(angle)), h.mul(cos(angle).oneMinus()).negate(), bdir.y.mul(h).mul(sin(angle))).toVar();
    const leafMask = hasAttr ? aF.z : float(1);
    const fl = P.z.mul(flex).mul(gust.add(0.35).add(shake.mul(4))).mul(leafMask);
    off.addAssign(fl.mul(vec3(
      sin(t.mul(8.2).add(W.x.mul(3.1)).add(W.y.mul(5.3)).add(phase)),
      sin(t.mul(7.1).add(W.z.mul(2.7)).add(W.y.mul(4.1))).mul(0.6),
      sin(t.mul(9.3).add(W.x.mul(2.3)).add(W.z.mul(1.9)).add(phase.mul(1.7))))));
    return positionLocal.add(instanceInverse3(IM, modelWorldMatrixInverse.mul(vec4(off, 0)).xyz));
  })();
}

// ---- the system ---------------------------------------------------------------------------------------------------------
/**
 * One wind and one set of touch contacts for all the atlas plants. `apply(material, profile)` gives a material the
 * motion (both renderers); `update(dt, weather)` advances the wind and the springs (call once a frame);
 * `touch(position)` gives the player's feet each frame.
 */
export function createFloraMotion(THREE, { wind: windOptions = {} } = {}) {
  const liveWind = createLiveWind({ fromDeg: 225, mph: 8, ...windOptions });
  const contacts = createFloraContacts();
  const contactState = {};
  const contactA = Array.from({ length: FLORA_CONTACTS }, () => new THREE.Vector4(0, -1e5, 0, 0));
  const contactB = Array.from({ length: FLORA_CONTACTS }, () => new THREE.Vector4(1, 0, 0, FLORA_TOUCH.bodyHeight));
  // classic uniform objects (GLSL) and the same objects read by the TSL graph
  const uniforms = {
    uFloraTime: { value: 0 },
    uFloraWind: { value: new THREE.Vector4(0.7, 0.7, 0.8, 0.3) },
    uFloraSheet: { value: 0 },
    uFloraLean: { value: 0 },
    uFloraA: { value: contactA },
    uFloraB: { value: contactB },
  };
  const nodeUniforms = {
    uFloraTime: uniforms.uFloraTime, uFloraWind: uniforms.uFloraWind, uFloraSheet: uniforms.uFloraSheet, uFloraLean: uniforms.uFloraLean,
    contactA: contactA.map((v) => ({ value: v })), contactB: contactB.map((v) => ({ value: v })),
  };
  const still = { params: new THREE.Vector4(1, 0, 0, 0), params2: new THREE.Vector4(0, 1, 0, 1) };
  const graphs = new Map(); // one TSL graph per variant: one pipeline per variant, as GLSL shares one program
  const graphFor = (useAttribute) => {
    if (!graphs.has(useAttribute)) graphs.set(useAttribute, buildPositionNode(nodeUniforms, useAttribute, still));
    return graphs.get(useAttribute);
  };
  const applied = new Set();
  let player = null;
  let time = 0;

  function apply(material, profile) {
    const p = typeof profile === "string" ? FLORA_PROFILES[profile] : profile;
    if (!material || !p) return material;
    if (applied.has(material)) { // a material shared by several plants: the first profile stays
      return material;
    }
    material.__flora = { params: new THREE.Vector4(...p.params), params2: new THREE.Vector4(...p.params2), profile: p };
    const useAttribute = !!p.attribute;
    patchGLSL(material, uniforms, useAttribute);
    attachNodes(material, { positionNode: graphFor(useAttribute) });
    applied.add(material);
    return material;
  }

  function touch(position) {
    player = position && Number.isFinite(position.x) && Number.isFinite(position.z)
      ? { x: position.x, y: Number.isFinite(position.y) ? position.y : 0, z: position.z } : null;
  }

  let weatherNow = null;
  /** The world's weather (weather/weatherSystem.mjs): { windMph, windDirectionDeg (from), shake (0-1, an earthquake) }. */
  function setWeather(weather) { weatherNow = weather || null; }
  function update(dt, weather = weatherNow || {}) {
    const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
    time += step;
    const w = liveWind.update(step, weather);
    uniforms.uFloraTime.value = time;
    // Stronger than a breeze: the sway grows past the breeze's cap and the plants lean downwind and stay leaning,
    // more the harder it blows (a gale bends the trees, a hurricane lays the grass down). An earthquake shakes them.
    const quake = Math.max(0, Math.min(1, Number(weather?.shake) || 0));
    uniforms.uFloraWind.value.set(w.dir[0], w.dir[1], w.strength + Math.max(0, w.mph - 25) / 30 + quake * 2.5, Math.min(1, w.gust + quake));
    uniforms.uFloraLean.value = floraSteadyLean(w.mph);
    uniforms.uFloraSheet.value = w.sheet;
    stepFloraContacts(contacts, step, player, contactState);
    contacts.forEach((c, i) => {
      contactA[i].set(c.x, c.y, c.z, c.active ? 1 : 0);
      contactB[i].set(c.dirX, c.dirZ, c.angle, FLORA_TOUCH.bodyHeight);
    });
  }

  return {
    apply, touch, update, setWeather, uniforms, contacts,
    get wind() { return { time, mph: liveWind.state.mph, lean: uniforms.uFloraLean.value, dirX: uniforms.uFloraWind.value.x, dirZ: uniforms.uFloraWind.value.y,
      strength: uniforms.uFloraWind.value.z, gust: uniforms.uFloraWind.value.w, sheet: uniforms.uFloraSheet.value }; },
    get materials() { return [...applied]; },
    dispose() { applied.clear(); graphs.clear(); },
  };
}
