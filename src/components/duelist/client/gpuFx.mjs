// GPU-animated effect pools for Duelist Adventure (owner, 2026-12-05: "Web GPU animations for all the skills effects").
// WebGPU only (client/webgpuOnlyRenderer.mjs). Each pool is one instanced mesh drawn with a TSL node material: the CPU
// writes a particle's start (where, when, how fast, how big, what colour) once, at spawn; every frame the shaders work
// out where it is, how big, how faded and what it looks like from one time uniform. Nothing is moved by the CPU frame
// by frame, and the shapes are drawn procedurally per pixel (no canvas textures):
//
//   createGpuSparks  the duel's shared particle pool (vfx.mjs): drag and fall in closed form, a hot round spark
//   createGpuSprites camera-facing billboards: 'glow' (a soft light), 'flame' (a flickering tongue of fire whose edge
//                    licks upward), 'mist' (a churning cloud puff), 'eye' (the dominating eye, its pupil breathing)
//   createGpuDecals  flat on the floor: 'ring' (a shock ring that shimmers round), 'crack' (a jagged crater), 'glyph'
//                    (a circle of runes whose lines pulse), 'mist' (the healing mist's churning floor)
//   createGpuTears   the Veil Breach's tears in space: jagged lines that run out from the struck point and crackle
//
// The motion is client/gpuFxCurves.mjs, line for line. The spawn interfaces are the old CPU pools', so the effects
// that use them (abilityFx.mjs, vfx.mjs) did not change.
import * as THREE from 'three';
import { NodeMaterial, LineBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, attribute, uniform, varying, uv, vec2, vec3, vec4, float, sin, cos, exp, abs, dot, length, fract, floor, step,
  max, min, mix, clamp, select, atan2, pow, positionGeometry, modelViewMatrix, cameraProjectionMatrix,
} from 'three/tsl';

// ---- shared shader pieces
// smoothstep for either order of its edges (GLSL and WGSL leave smoothstep undefined when the first edge is the larger):
// 0 at e0, 1 at e1, Hermite between
const smooth = (e0, e1, x) => {
  const t = clamp(float(x).sub(e0).div(float(e1).sub(e0)), 0, 1);
  return t.mul(t).mul(float(3).sub(t.mul(2)));
};
// 1 while 0 <= age < ttl, else 0 (no boolean nodes)
const liveFor = (age, ttl) => step(0, age).mul(float(1).sub(step(ttl, age)));
const hash21 = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));
const valueNoise = Fn(([p]) => {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(float(3).sub(f.mul(2))).toVar();
  const a = hash21(i), b = hash21(i.add(vec2(1, 0))), c = hash21(i.add(vec2(0, 1))), d = hash21(i.add(vec2(1, 1)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
});
const fbm = Fn(([p]) => valueNoise(p).mul(0.5).add(valueNoise(p.mul(2.03)).mul(0.25)).add(valueNoise(p.mul(4.01)).mul(0.125)).div(0.875));
const rotate2 = (c, angle) => vec2(c.x.mul(cos(angle)).sub(c.y.mul(sin(angle))), c.x.mul(sin(angle)).add(c.y.mul(cos(angle))));
let varyingCount = 0;
const pass = (node) => varying(node, `v_duelGpuFx${varyingCount++}`);

function quadGeometry(capacity, attributes) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const arrays = {};
  for (const [name, size] of Object.entries(attributes)) {
    const array = new Float32Array(capacity * size);
    const attr = new THREE.InstancedBufferAttribute(array, size);
    attr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attr);
    arrays[name] = { array, attr, size };
  }
  // every slot starts long dead (spawned an hour before the pool's clock began)
  if (arrays.aSpawn) for (let i = 0; i < capacity; i++) arrays.aSpawn.array[i * 4 + 3] = -3600;
  geometry.instanceCount = capacity;
  return { geometry, arrays };
}
function effectMesh(geometry, material, renderOrder) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false; // the instances carry world positions; the mesh stays at the origin
  mesh.renderOrder = renderOrder;
  return mesh;
}
function effectMaterial({ additive, vertex, fragment, polygonOffset = false }) {
  const m = new NodeMaterial();
  m.lights = false;
  m.fog = false;
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
  if (polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
  m.vertexNode = vertex;
  m.fragmentNode = fragment;
  return m;
}
const color = new THREE.Color();
// a slot's values written once, at spawn; the next frame uploads them
function writer(arrays) {
  let dirty = false;
  return {
    set(name, i, ...values) { const a = arrays[name]; for (let k = 0; k < a.size; k++) a.array[i * a.size + k] = values[k] ?? 0; dirty = true; },
    flush() { if (!dirty) return; for (const a of Object.values(arrays)) a.attr.needsUpdate = true; dirty = false; },
  };
}

// ---- sparks: the drop-in for vfx.mjs's particle pool
/**
 * spawn(x, y, z, vx, vy, vz, { size, ttl, hex, damping, fall }) exactly as the old pool; update(dt) only moves the clock.
 * The size is the old point size made a world size (at 1080p the old dots measured about size × 0.29 m across).
 */
export function createGpuSparks(scene, capacity = 2600) {
  const { geometry, arrays } = quadGeometry(capacity, { aSpawn: 4, aVel: 4, aLook: 4, aMove: 4 });
  const time = uniform(0);
  const spawn = attribute('aSpawn', 'vec4'); // x y z, born
  const vel = attribute('aVel', 'vec4'); // vx vy vz, ttl
  const look = attribute('aLook', 'vec4'); // r g b, size
  const move = attribute('aMove', 'vec4'); // damping, fall
  const age = time.sub(spawn.w).toVar();
  const ttl = vel.w;
  const alive = liveFor(age, ttl).toVar();
  const d = move.x, g = move.y;
  const travel = select(d.greaterThan(1e-4), float(1).sub(exp(d.negate().mul(age))).div(max(d, 1e-4)), age).toVar();
  const drop = select(d.greaterThan(1e-4), g.div(max(d, 1e-4)).mul(age.sub(travel)), g.mul(0.5).mul(age).mul(age));
  const at = vec3(spawn.x.add(vel.x.mul(travel)), max(0.02, spawn.y.add(vel.y.mul(travel)).sub(drop)), spawn.z.add(vel.z.mul(travel)));
  const mv = modelViewMatrix.mul(vec4(at, 1)).toVar();
  const side = look.w.mul(0.29).mul(alive);
  const vertex = cameraProjectionMatrix.mul(vec4(mv.xy.add(positionGeometry.xy.mul(side)), mv.zw));
  const fade = pass(float(1).sub(age.div(max(ttl, 1e-3))).mul(alive));
  const tint = pass(look.xyz);
  const fragment = Fn(() => {
    const p = uv().sub(0.5);
    const r = dot(p, p).toVar();
    r.greaterThan(0.25).discard();
    const a = fade.mul(float(1).sub(r.mul(4))).toVar();
    // a white-hot centre in the colour's glow
    const hot = exp(r.mul(-60)).mul(0.6);
    return vec4(mix(tint, vec3(1, 1, 1), hot).mul(a).mul(1.8), a);
  })();
  const material = effectMaterial({ additive: true, vertex, fragment });
  const mesh = effectMesh(geometry, material, 4);
  scene.add(mesh);
  const w = writer(arrays);
  let cursor = 0;
  return {
    spawn(x, y, z, vx, vy, vz, { size = 0.06, ttl = 0.5, hex = 0xffffff, damping = 2, fall = 0 } = {}) {
      const i = cursor; cursor = (cursor + 1) % capacity;
      color.setHex(hex);
      w.set('aSpawn', i, x, y, z, time.value);
      w.set('aVel', i, vx, vy, vz, ttl);
      w.set('aLook', i, color.r, color.g, color.b, size);
      w.set('aMove', i, damping, fall);
    },
    update(dt) { time.value += dt; w.flush(); },
    dispose() { geometry.dispose(); material.dispose(); mesh.removeFromParent(); },
  };
}

// ---- billboards
// each kind's look: alpha shape and colour at uv (0..1 on the unrotated sprite), its age, its life share k and a seed
const SPRITE_LOOKS = {
  glow: ({ p }) => {
    const r = length(p);
    return { a: exp(r.mul(r).mul(-5)).mul(smooth(1, 0.6, r)), white: exp(r.mul(r).mul(-30)).mul(0.5) };
  },
  flame: ({ p, age, seed }) => {
    const y = p.y.mul(0.5).add(0.5).toVar(); // 0 at the foot, 1 at the tip
    // the edge licks upward: noise scrolling up the tongue, stronger toward the tip
    const lick = fbm(vec2(p.x.mul(2.2).add(seed.mul(13)), p.y.mul(2.5).sub(age.mul(9)))).sub(0.5).mul(0.55).mul(y.add(0.25));
    const x = abs(p.x.add(lick));
    const width = mix(0.62, 0.04, y.mul(y));
    const body = smooth(width, width.mul(0.35), x).mul(smooth(1.02, 0.55, y)).mul(smooth(0, 0.12, y));
    // a quick flicker of the whole tongue
    const flicker = valueNoise(vec2(age.mul(18), seed.mul(31))).mul(0.35).add(0.75);
    const core = smooth(width.mul(0.55), 0, x).mul(smooth(0.75, 0.05, y));
    return { a: body.mul(flicker), white: core.mul(0.7) };
  },
  mist: ({ p, age, seed }) => {
    const q = rotate2(p, age.mul(0.6).add(seed.mul(6.283))).toVar();
    const cloud = fbm(q.mul(1.8).add(vec2(seed.mul(17), age.mul(0.35))));
    const r = length(p);
    return { a: smooth(1, 0.15, r)
      .mul(max(cloud.mul(1.6).sub(0.25), 0)), white: float(0) };
  },
  eye: ({ p, age }) => {
    // an almond of light with a dark pupil that breathes and a bright point in it
    const lid = abs(p.y).lessThan(float(0.86).mul(float(1).sub(p.x.mul(p.x))));
    const almond = select(lid, float(1), float(0)).mul(smooth(1, 0.85, abs(p.x)));
    const r = length(p);
    const pupil = sin(age.mul(5)).mul(0.04).add(0.33);
    const hole = smooth(pupil.sub(0.05), pupil, r);
    const spark = exp(r.mul(r).mul(-90));
    return { a: almond.mul(hole).mul(0.85).add(spark), white: spark };
  },
};

/** spawn(at, { velocity, scale:[from,to], ttl, hex, opacity, fadeIn, stretch, spin, rotation }) as the old sprite pool. */
export function createGpuSprites(scene, kind, { size = 120, additive = true } = {}) {
  const look = SPRITE_LOOKS[kind];
  if (!look) throw new Error(`no sprite look "${kind}"`);
  const { geometry, arrays } = quadGeometry(size, { aSpawn: 4, aVel: 4, aSize: 4, aTint: 4, aTurn: 4 });
  const time = uniform(0);
  const spawn = attribute('aSpawn', 'vec4'); // x y z, born
  const vel = attribute('aVel', 'vec4'); // vx vy vz, ttl
  const sz = attribute('aSize', 'vec4'); // from, to, stretch, fadeIn
  const tintA = attribute('aTint', 'vec4'); // r g b, opacity
  const turn = attribute('aTurn', 'vec4'); // rotation, spin, seed
  const age = time.sub(spawn.w).toVar();
  const ttl = vel.w;
  const alive = liveFor(age, ttl).toVar();
  const k = clamp(age.div(max(ttl, 1e-3)), 0, 1).toVar();
  const s = mix(sz.x, sz.y, k).mul(alive);
  const corner = rotate2(positionGeometry.xy.mul(vec2(s, s.mul(sz.z))), turn.x.add(turn.y.mul(age)));
  const mv = modelViewMatrix.mul(vec4(spawn.xyz.add(vel.xyz.mul(age)), 1)).toVar();
  const vertex = cameraProjectionMatrix.mul(vec4(mv.xy.add(corner), mv.zw));
  const alpha = pass(tintA.w.mul(min(float(1), age.div(max(sz.w, 1e-3)))).mul(k.oneMinus()).mul(float(1).sub(k.mul(0.3))).mul(alive));
  const tint = pass(tintA.xyz);
  const vAge = pass(age);
  const vSeed = pass(turn.z);
  const fragment = Fn(() => {
    const p = uv().mul(2).sub(1).toVar();
    const shape = look({ p, age: vAge, seed: vSeed });
    const a = clamp(shape.a, 0, 1).mul(alpha).toVar();
    a.lessThan(0.003).discard();
    const c = mix(tint, vec3(1, 0.97, 0.88), clamp(shape.white, 0, 1));
    return additive ? vec4(c.mul(1.25), a) : vec4(c, a);
  })();
  const material = effectMaterial({ additive, vertex, fragment });
  const mesh = effectMesh(geometry, material, 3);
  scene.add(mesh);
  const w = writer(arrays);
  let cursor = 0;
  return {
    spawn(at, { velocity = null, scale = [0.4, 0.4], ttl = 0.5, hex = 0xffffff, opacity = 1, fadeIn = 0.1, stretch = 1, spin = 0,
      rotation = Math.random() * Math.PI * 2 } = {}) {
      const i = cursor; cursor = (cursor + 1) % size;
      color.setHex(hex);
      w.set('aSpawn', i, at.x, at.y, at.z, time.value);
      w.set('aVel', i, velocity?.x || 0, velocity?.y || 0, velocity?.z || 0, ttl);
      w.set('aSize', i, scale[0], scale[1], stretch, fadeIn);
      w.set('aTint', i, color.r, color.g, color.b, opacity);
      w.set('aTurn', i, rotation, spin, Math.random());
    },
    update(dt) { time.value += dt; w.flush(); },
    dispose() { geometry.dispose(); material.dispose(); mesh.removeFromParent(); },
  };
}

// ---- floor decals
const TAU = 6.2831853;
const DECAL_LOOKS = {
  ring: ({ p, age }) => {
    const r = length(p);
    const angle = atan2(p.y, p.x);
    const band = exp(r.sub(0.86).div(0.075).mul(r.sub(0.86).div(0.075)).negate());
    const inner = exp(r.sub(0.8).div(0.2).mul(r.sub(0.8).div(0.2)).negate()).mul(0.25);
    const shimmer = valueNoise(vec2(angle.mul(5).add(age.mul(4)), age.mul(2))).mul(0.45).add(0.7);
    return { a: band.add(inner).mul(shimmer), white: band.mul(0.4) };
  },
  crack: ({ p, seed }) => {
    const r = length(p).toVar();
    const angle = atan2(p.y, p.x).div(TAU).add(0.5);
    const rays = float(13);
    // each ray wanders as it runs out from the middle
    const wander = valueNoise(vec2(floor(angle.mul(rays)).add(seed.mul(40)), r.mul(7))).sub(0.5).mul(0.55);
    const across = abs(fract(angle.mul(rays).add(wander)).sub(0.5));
    const ray = smooth(float(0.09).mul(float(1).sub(r)), 0, across).mul(smooth(0.95, 0.15, r));
    const scorch = exp(r.mul(r).mul(-14)).mul(0.65).add(fbm(p.mul(5).add(seed.mul(9))).mul(0.35).mul(smooth(0.7, 0, r)));
    return { a: clamp(ray.add(scorch), 0, 1), white: float(0) };
  },
  glyph: ({ p, age }) => {
    const r = length(p).toVar();
    const angle = atan2(p.y, p.x).div(TAU).add(0.5).toVar();
    const line = (radius, width) => smooth(width, 0, abs(r.sub(radius)));
    const rings = line(0.88, 0.028).add(line(0.72, 0.028));
    // twelve rune ticks between the rings, every third one longer
    const tick = smooth(0.03, 0, abs(fract(angle.mul(12)).sub(0.5)).mul(0.5))
      .mul(smooth(0.73, 0.76, r)).mul(smooth(select(fract(angle.mul(4)).lessThan(0.25), float(0.95), float(0.86)), float(0.82), r));
    // a triangle inside
    const tri = smooth(0.025, 0, abs(max(abs(p.x).mul(0.866).add(p.y.mul(0.5)), p.y.negate()).sub(0.33)));
    // its lines pulse outward
    const pulse = sin(age.mul(6).sub(r.mul(9))).mul(0.25).add(0.85);
    const core = exp(r.mul(r).mul(-25)).mul(0.35);
    return { a: rings.add(tick).add(tri).mul(pulse).add(core), white: rings.mul(0.3) };
  },
  mist: ({ p, age, seed }) => {
    const q = rotate2(p, age.mul(0.25)).toVar();
    const cloud = fbm(q.mul(2.4).add(vec2(seed.mul(11), age.mul(0.2))));
    const r = length(p);
    return { a: smooth(1, 0.4, r)
      .mul(max(cloud.mul(1.5).sub(0.2), 0)), white: float(0) };
  },
};

/**
 * spawn(x, y, z, { from, to, ttl, hex, opacity, spin, hold, follow }) as the old decal pool; returns the slot. A decal
 * with `follow` (an Object3D) keeps under it: the one thing written per frame (its x and z), for the few that follow.
 */
export function createGpuDecals(scene, kind, { size = 14, additive = true } = {}) {
  const look = DECAL_LOOKS[kind];
  if (!look) throw new Error(`no decal look "${kind}"`);
  const { geometry, arrays } = quadGeometry(size, { aSpawn: 4, aGrow: 4, aTint: 4, aTurn: 4 });
  const time = uniform(0);
  const spawn = attribute('aSpawn', 'vec4'); // x y z, born
  const grow = attribute('aGrow', 'vec4'); // from, to, ttl, hold
  const tintA = attribute('aTint', 'vec4'); // r g b, opacity
  const turn = attribute('aTurn', 'vec4'); // rotation, spin, seed
  const age = time.sub(spawn.w).toVar();
  const ttl = grow.z, hold = grow.w;
  const alive = liveFor(age, ttl).toVar();
  const k = clamp(age.div(max(ttl, 1e-3)), 0, 1).toVar();
  const opened = float(1).sub(min(float(1), age.div(max(ttl.sub(hold), 1e-3)))).toVar();
  const radius = mix(grow.x, grow.y, float(1).sub(opened.mul(opened).mul(opened))).mul(alive);
  const corner = rotate2(positionGeometry.xy.mul(radius.mul(2)), turn.x.add(turn.y.mul(age)));
  const world = vec3(spawn.x.add(corner.x), spawn.y, spawn.z.add(corner.y));
  const vertex = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(world, 1)));
  const fade = select(age.lessThan(hold), float(1), float(1).sub(age.sub(hold).div(max(ttl.sub(hold), 1e-3))));
  const alpha = pass(tintA.w.mul(min(float(1), age.div(0.06))).mul(max(fade, 0)).mul(float(1).sub(k.mul(0.2))).mul(alive));
  const tint = pass(tintA.xyz);
  const vAge = pass(age);
  const vSeed = pass(turn.z);
  const fragment = Fn(() => {
    const p = uv().mul(2).sub(1).toVar();
    const shape = look({ p, age: vAge, seed: vSeed });
    // every decal is round: nothing reaches its square's edges
    const edge = smooth(1, 0.9, length(p));
    const a = clamp(shape.a, 0, 1).mul(alpha).mul(edge).toVar();
    a.lessThan(0.003).discard();
    const c = mix(tint, vec3(1, 0.97, 0.9), clamp(shape.white, 0, 1));
    return additive ? vec4(c.mul(1.25), a) : vec4(c, a);
  })();
  const material = effectMaterial({ additive, vertex, fragment, polygonOffset: true });
  const mesh = effectMesh(geometry, material, 2);
  scene.add(mesh);
  const w = writer(arrays);
  const slots = Array.from({ length: size }, (_, i) => ({ i, follow: null, until: -Infinity }));
  let cursor = 0;
  return {
    spawn(x, y, z, { from = 0.5, to = 2, ttl = 0.6, hex = 0xffffff, opacity = 1, spin = 0, hold = 0, follow = null } = {}) {
      const slot = slots[cursor]; cursor = (cursor + 1) % size;
      color.setHex(hex);
      w.set('aSpawn', slot.i, x, y, z, time.value);
      w.set('aGrow', slot.i, from, to, ttl, hold);
      w.set('aTint', slot.i, color.r, color.g, color.b, opacity);
      w.set('aTurn', slot.i, Math.random() * TAU, spin, Math.random());
      slot.follow = follow; slot.until = time.value + ttl;
      return slot;
    },
    update(dt) {
      time.value += dt;
      for (const slot of slots) {
        if (!slot.follow) continue;
        if (time.value >= slot.until || !slot.follow.parent) { slot.follow = null; continue; }
        const a = arrays.aSpawn;
        a.array[slot.i * 4] = slot.follow.position.x;
        a.array[slot.i * 4 + 2] = slot.follow.position.z;
        a.attr.needsUpdate = true;
      }
      w.flush();
    },
    dispose() { geometry.dispose(); material.dispose(); mesh.removeFromParent(); },
  };
}

// ---- tears in space (Veil Breach): open(at, facing) as vfx.mjs's old pool; the shader opens and closes them
/**
 * Each tear is a set of jagged branches from its centre. Every vertex carries how far along its branch it lies; the
 * shader shows a branch up to the opening front (the crack runs out over the first 15% of its life), crackles its
 * brightness, and fades it out as the old opacity curve did. The CPU writes the branches once per tear and the age.
 */
export function createGpuTears(scene, size = 3, hex = 0xb06bff) {
  const tears = [];
  for (let i = 0; i < size; i++) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6), 3));
    geometry.setAttribute('aAlong', new THREE.BufferAttribute(new Float32Array(64 * 2), 1));
    const age = uniform(1); // 0..1 of its life
    const seed = uniform(0);
    const along = attribute('aAlong', 'float');
    const material = new LineBasicNodeMaterial();
    material.lights = false; material.fog = false;
    material.transparent = true; material.depthWrite = false; material.blending = THREE.AdditiveBlending;
    const tint = new THREE.Color(hex);
    const open = clamp(age.div(0.15), 0, 1).mul(0.62); // the longest branch is about 0.6 m
    const shown = float(1).sub(step(open, along));
    const fade = select(age.lessThan(0.15), age.div(0.15), pow(max(float(1).sub(age.sub(0.15).div(0.85)), 0), 1.5));
    const crackle = valueNoise(vec2(along.mul(30).add(seed.mul(50)), age.mul(40))).mul(0.6).add(0.6);
    // the opening front burns white-hot
    const front = exp(abs(along.sub(open)).mul(-40)).mul(select(age.lessThan(0.15), float(1), float(0)));
    material.colorNode = mix(vec3(tint.r, tint.g, tint.b), vec3(1, 1, 1), clamp(front, 0, 1)).mul(crackle).mul(1.4);
    material.opacityNode = clamp(fade, 0, 1).mul(shown);
    const lines = new THREE.LineSegments(geometry, material);
    lines.frustumCulled = false;
    lines.visible = false;
    scene.add(lines);
    tears.push({ lines, geometry, material, age, seed });
  }
  let cursor = 0;
  const up = new THREE.Vector3(0, 1, 0);
  return {
    // at: centre; facing: unit vector the tear faces (towards the attacker)
    open(at, facing) {
      const t = tears[cursor];
      cursor = (cursor + 1) % tears.length;
      const right = new THREE.Vector3().crossVectors(facing, up).normalize();
      const upward = new THREE.Vector3().crossVectors(right, facing).normalize();
      const arr = t.geometry.attributes.position.array;
      const dist = t.geometry.attributes.aAlong.array;
      let n = 0;
      for (let branch = 0; branch < 7; branch++) {
        const ang = (branch / 7) * Math.PI * 2 + Math.random() * 0.5;
        let x = 0, y = 0, run = 0;
        const steps = 4 + Math.floor(Math.random() * 4);
        for (let k = 0; k < steps && n < 64; k++) {
          const len = 0.06 + Math.random() * 0.08;
          const a = ang + (Math.random() - 0.5) * 1.1;
          const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
          const p0 = at.clone().addScaledVector(right, x).addScaledVector(upward, y);
          const p1 = at.clone().addScaledVector(right, nx).addScaledVector(upward, ny);
          arr.set([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z], n * 6);
          dist[n * 2] = run; dist[n * 2 + 1] = run + len;
          run += len; n += 1; x = nx; y = ny;
        }
      }
      t.geometry.setDrawRange(0, n * 2);
      t.geometry.attributes.position.needsUpdate = true;
      t.geometry.attributes.aAlong.needsUpdate = true;
      t.age.value = 0;
      t.seed.value = Math.random();
      t.lines.visible = true;
    },
    // the one value per tear the CPU moves: its age (0..1 over 0.6 s)
    update(dt) {
      for (const t of tears) {
        if (!t.lines.visible) continue;
        t.age.value += dt / 0.6;
        if (t.age.value >= 1) t.lines.visible = false;
      }
    },
    dispose() { for (const t of tears) { t.geometry.dispose(); t.material.dispose(); t.lines.removeFromParent(); } },
  };
}
