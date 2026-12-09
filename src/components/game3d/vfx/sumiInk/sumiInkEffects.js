// Sumi-e ink on every weapon attack (owner, 2026-11-28; docs/game3d/SUMI_INK_ATTACKS_20261128.md):
//  - a sword or dagger swing leaves a brush stroke along the blade's cutting arc, and a landed hit splashes ink on
//    the one struck (enemies, bosses, rogues, and players hit in PvP once the duel server confirms the hit);
//  - a bow shot flicks ink off the bow at the release, and an arrow that hits splashes ink where it lands.
// Black sumi ink with the weapon's colour at its edges (sword and daggers crimson, bow jade: sumiInkPalette.mjs) and a
// glass sheen.
//
// Cost: two meshes, two draw calls while ink is on screen, none otherwise (an empty draw is skipped). Everything is
// allocated once: a ring of instanced quads (splashes, flicks, drops), a fixed set of stroke ribbons and their
// slots. The meshes are in the scene from the start, so the WebGPU precompile at load builds both pipelines.
// Presentation only: no damage, hit tests, timing or input here.
import * as THREE from 'three';
import { createSplashMaterial, createStrokeMaterial, createInkClock, disposeInkMaterial } from './sumiInkMaterials.js';
import { SUMI_INK_ATLAS, SUMI_INK_ASSET_BASE, SUMI_INK_QUAD_KIND } from './sumiInkAtlas.mjs';
import { SUMI_INK_COLORS, inkHexToLinear } from './sumiInkPalette.mjs';
import { SUMI_INK_TIMING, SUMI_INK_LIMITS, inkEffectForCue, strokeProgress, strokeStillRecording } from './sumiInkTiming.mjs';

const T = SUMI_INK_TIMING;
const { splash: SPLASH } = SUMI_INK_ATLAS;
const DEAD = -1e4; // the birth of an empty slot: long dissolved
// how big each weapon's splash is (m, the quad's side; the ink covers ~80% of it), and how many drops it throws
const SPLASH_SIZE = Object.freeze({ dagger: 0.85, sword: 1.15, bow: 0.95 });
const DROPS = Object.freeze({ dagger: 6, sword: 8, bow: 5 });
const STROKE_FROM = 0.5; // the ribbon spans the blade's outer half...
const STROKE_PAST = 0.1; // ...to 10% past its tip
// The bone a hit splashes on: the upper torso (Mixamo Spine2 / Chest), else any spine bone; without one, a height.
const TORSO_BONES = [/spine2|upperchest|chest/i, /spine1/i, /spine|torso|upperbody/i];

function defaultLoadTexture(url) {
  const texture = new THREE.TextureLoader().load(url);
  texture.colorSpace = THREE.NoColorSpace; // data, not colour
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

export function createSumiInkEffects({ scene, loadTexture = defaultLoadTexture, limits = SUMI_INK_LIMITS,
  random = Math.random, assetBase = SUMI_INK_ASSET_BASE } = {}) {
  const clock = createInkClock();
  const colors = {};
  for (const [weapon, hex] of Object.entries(SUMI_INK_COLORS)) colors[weapon] = inkHexToLinear(hex);
  const splashAtlas = loadTexture(assetBase + SPLASH.file);
  const brushAtlas = loadTexture(assetBase + SUMI_INK_ATLAS.brush.file);
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpC = new THREE.Vector3();
  const tmpD = new THREE.Vector3();
  const tmpE = new THREE.Vector3();
  const torsos = new WeakMap(); // target -> its torso bone (or null), looked up once per target
  const torsoOf = (target) => {
    if (torsos.has(target)) return torsos.get(target);
    let found = null;
    for (const pattern of TORSO_BONES) {
      target.traverse?.((n) => { if (!found && n.isBone && pattern.test(n.name || '')) found = n; });
      if (found) break;
    }
    torsos.set(target, found);
    return found;
  };
  const dropOrigin = new THREE.Vector3(); // throwDrops' own: its callers pass tmpC / tmpD in
  const dropDir = new THREE.Vector3();
  const dropVel = new THREE.Vector3();

  // ---- splash quads (instanced) ------------------------------------------------------------------------------
  const Q = Math.max(8, limits.quads | 0);
  const quadGeometry = new THREE.InstancedBufferGeometry();
  quadGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  quadGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  const quadAttr = {};
  for (const name of ['iA', 'iB', 'iC', 'iD', 'iE']) {
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(Q * 4), 4);
    attr.setUsage(THREE.DynamicDrawUsage);
    quadGeometry.setAttribute(name, attr);
    quadAttr[name] = attr;
  }
  const quadAttrList = Object.values(quadAttr);
  for (let i = 0; i < Q; i++) quadAttr.iA.array[i * 4 + 3] = DEAD;
  quadGeometry.instanceCount = Q; // drawn (empty) until the first update: the WebGPU precompile sees a real draw
  const splashMaterial = createSplashMaterial(splashAtlas, clock);
  const splashMesh = new THREE.Mesh(quadGeometry, splashMaterial);
  splashMesh.name = 'SumiInkSplashes';
  const quadEnds = new Float32Array(Q); // clock time each quad dies
  const follows = Array.from({ length: Q }, () => ({ target: null, offset: new THREE.Vector3() }));
  let nextQuad = 0;
  let quadsDirty = false;
  let followCount = 0;

  // ---- brush strokes (ribbons) -------------------------------------------------------------------------------
  const N = Math.max(1, limits.strokes | 0);
  const S = Math.max(4, limits.strokeSamples | 0);
  const verts = N * S * 2;
  // drawn as one instance while a stroke shows, none when idle (three.js skips a zero-instance draw)
  const strokeGeometry = new THREE.InstancedBufferGeometry();
  strokeGeometry.instanceCount = 1;
  const posAttr = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const inkAAttr = new THREE.BufferAttribute(new Float32Array(verts * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const inkBAttr = new THREE.BufferAttribute(new Float32Array(verts * 4), 4).setUsage(THREE.DynamicDrawUsage);
  for (let v = 0; v < verts; v++) inkAAttr.array[v * 4 + 2] = DEAD;
  strokeGeometry.setAttribute('position', posAttr);
  strokeGeometry.setAttribute('inkA', inkAAttr);
  strokeGeometry.setAttribute('inkB', inkBAttr);
  const index = new Uint16Array(N * (S - 1) * 6);
  for (let s = 0, k = 0; s < N; s++) {
    for (let i = 0; i < S - 1; i++) {
      const a = (s * S + i) * 2;
      index[k++] = a; index[k++] = a + 1; index[k++] = a + 2;
      index[k++] = a + 1; index[k++] = a + 3; index[k++] = a + 2;
    }
  }
  strokeGeometry.setIndex(new THREE.BufferAttribute(index, 1));
  const strokeMaterial = createStrokeMaterial(brushAtlas, clock);
  const strokeMesh = new THREE.Mesh(strokeGeometry, strokeMaterial);
  strokeMesh.name = 'SumiInkStrokes';
  const strokes = Array.from({ length: N }, (_, slot) => ({
    slot, active: false, recording: false, state: null, sweep: [0, 1], lastTime: NaN, lastU: null, samples: 0,
    endsAt: 0, weapon: null, color: [0, 0, 0], seed: 0, variant: 0, root: null, tipLocal: new THREE.Vector3(),
    baseLocal: new THREE.Vector3(), anchors: null, getCombo: null, partner: null, path: 0,
    lastTip: new THREE.Vector3(), cut: new THREE.Vector3(),
    prevInner: new THREE.Vector3(), prevOuter: new THREE.Vector3(), prev2Inner: new THREE.Vector3(),
    prev2Outer: new THREE.Vector3(), prevBirth: 0,
  }));
  const SUB = 2; // samples laid on a curve between two frames' blade positions
  const extInner = new THREE.Vector3(); const extOuter = new THREE.Vector3();
  const subInner = new THREE.Vector3(); const subOuter = new THREE.Vector3();
  // uniform Catmull-Rom between p1 and p2
  const cr = (a, b, c, d, t, t2, t3) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
  const catmullRom = (out, p0, p1, p2, p3, t) => {
    const t2 = t * t; const t3 = t2 * t;
    out.x = cr(p0.x, p1.x, p2.x, p3.x, t, t2, t3);
    out.y = cr(p0.y, p1.y, p2.y, p3.y, t, t2, t3);
    out.z = cr(p0.z, p1.z, p2.z, p3.z, t, t2, t3);
    return out;
  };
  let strokesDirty = false;
  const lastCut = { dir: new THREE.Vector3(1, 0, 0), at: -Infinity };

  for (const mesh of [strokeMesh, splashMesh]) {
    mesh.frustumCulled = false; // world-space geometry, anywhere
    mesh.matrixAutoUpdate = false; // identity: the shaders take world positions
    mesh.renderOrder = 10; // over other see-through effects (the older blade ribbon and hit sparks)
    mesh.userData.sumiInk = true;
    scene?.add(mesh);
  }
  let disposed = false;

  // ---- quads -------------------------------------------------------------------------------------------------
  const spawnQuad = (kind, cell, frames, grow, origin, velocity, life, dir, size, color, seed) => {
    const i = nextQuad;
    nextQuad = (nextQuad + 1) % Q;
    const o = i * 4;
    const { iA, iB, iC, iD, iE } = quadAttr;
    iA.array[o] = origin.x; iA.array[o + 1] = origin.y; iA.array[o + 2] = origin.z; iA.array[o + 3] = clock.value;
    iB.array[o] = velocity ? velocity.x : 0; iB.array[o + 1] = velocity ? velocity.y : 0;
    iB.array[o + 2] = velocity ? velocity.z : 0; iB.array[o + 3] = life;
    iC.array[o] = dir.x; iC.array[o + 1] = dir.y; iC.array[o + 2] = dir.z; iC.array[o + 3] = size;
    iD.array[o] = color[0]; iD.array[o + 1] = color[1]; iD.array[o + 2] = color[2]; iD.array[o + 3] = seed;
    iE.array[o] = kind; iE.array[o + 1] = cell; iE.array[o + 2] = frames; iE.array[o + 3] = grow;
    quadEnds[i] = clock.value + life;
    if (follows[i].target) { follows[i].target = null; followCount--; }
    quadsDirty = true;
    return i;
  };

  const throwDrops = (count, origin, dir, color, speed, size) => {
    dropOrigin.copy(origin);
    dropDir.copy(dir);
    for (let k = 0; k < count; k++) {
      // flung along the spray, spread out, a little upward; mostly streaks, a few round drops
      dropVel.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.9).add(dropDir).normalize()
        .multiplyScalar(speed * (0.55 + random() * 0.65));
      dropVel.y += 0.6 + random() * 1.4;
      const cell = random() < 0.7 ? SPLASH.drops.streak : random() < 0.5 ? SPLASH.drops.round : SPLASH.drops.splatter;
      spawnQuad(SUMI_INK_QUAD_KIND.drop, cell, 1, 0, dropOrigin, dropVel, T.dropLife * (0.75 + random() * 0.5),
        dropVel, size * (0.6 + random() * 0.7), color, random());
    }
  };

  // ---- strokes -----------------------------------------------------------------------------------------------
  const writeStrokeVertex = (v, x, y, z, u, side, birth, stroke) => {
    posAttr.array[v * 3] = x; posAttr.array[v * 3 + 1] = y; posAttr.array[v * 3 + 2] = z;
    const a = v * 4;
    inkAAttr.array[a] = u; inkAAttr.array[a + 1] = side; inkAAttr.array[a + 2] = birth; inkAAttr.array[a + 3] = stroke.variant;
    inkBAttr.array[a] = stroke.color[0]; inkBAttr.array[a + 1] = stroke.color[1]; inkBAttr.array[a + 2] = stroke.color[2];
    inkBAttr.array[a + 3] = stroke.seed;
  };
  const clearStroke = (stroke) => {
    const first = stroke.slot * S * 2;
    for (let v = first; v < first + S * 2; v++) {
      posAttr.array[v * 3] = 0; posAttr.array[v * 3 + 1] = 0; posAttr.array[v * 3 + 2] = 0;
      inkAAttr.array[v * 4 + 2] = DEAD;
    }
    stroke.active = false;
    stroke.recording = false;
    stroke.root = null;
    stroke.anchors = null;
    stroke.getCombo = null;
    stroke.partner = null;
    strokesDirty = true;
  };
  // the blade's base and tip (world) for this stroke: its own blade root, or the runtime's anchors
  const bladeEnds = (stroke, base, tip) => {
    if (stroke.root) {
      stroke.root.updateWorldMatrix(true, false);
      base.copy(stroke.baseLocal).applyMatrix4(stroke.root.matrixWorld);
      tip.copy(stroke.tipLocal).applyMatrix4(stroke.root.matrixWorld);
      return true;
    }
    const anchors = stroke.anchors;
    if (!anchors?.tip?.parent || !anchors?.base?.parent) return false;
    anchors.tip.updateWorldMatrix(true, false);
    anchors.base.updateWorldMatrix(true, false);
    anchors.base.getWorldPosition(base);
    anchors.tip.getWorldPosition(tip);
    return true;
  };
  const writeSample = (stroke, i, inner, outer, u, birth) => {
    const v = (stroke.slot * S + i) * 2;
    writeStrokeVertex(v, inner.x, inner.y, inner.z, u, 0, birth, stroke);
    writeStrokeVertex(v + 1, outer.x, outer.y, outer.z, u, 1, birth, stroke);
  };
  const appendSample = (stroke, u) => {
    if (!bladeEnds(stroke, tmpA, tmpB)) return false;
    // the ribbon across the blade: from STROKE_FROM of its length to STROKE_PAST beyond its tip
    tmpC.copy(tmpA).lerp(tmpB, STROKE_FROM);
    tmpD.copy(tmpB).sub(tmpA).multiplyScalar(STROKE_PAST).add(tmpB);
    if (stroke.samples > 0) {
      const moved = tmpB.distanceTo(stroke.lastTip);
      stroke.path += moved;
      if (moved > 1e-4) stroke.cut.copy(tmpB).sub(stroke.lastTip).multiplyScalar(1 / moved);
    }
    stroke.lastTip.copy(tmpB);
    let i = stroke.samples;
    // a fast swing moves the blade far in one frame: lay SUB samples on a Catmull-Rom curve between the last sample
    // and this one (the next position extrapolated), so the stroke stays a curve
    if (i >= 1 && i + SUB < S) {
      extInner.copy(tmpC).multiplyScalar(2).sub(stroke.prevInner);
      extOuter.copy(tmpD).multiplyScalar(2).sub(stroke.prevOuter);
      for (let k = 1; k <= SUB; k++) {
        const t = k / (SUB + 1);
        catmullRom(subInner, stroke.prev2Inner, stroke.prevInner, tmpC, extInner, t);
        catmullRom(subOuter, stroke.prev2Outer, stroke.prevOuter, tmpD, extOuter, t);
        writeSample(stroke, i++, subInner, subOuter, stroke.lastU + (u - stroke.lastU) * t,
          stroke.prevBirth + (clock.value - stroke.prevBirth) * t);
      }
    }
    i = Math.min(i, S - 1);
    // this sample, and every later vertex collapsed onto it (the strip ends at the blade)
    for (let j = i; j < S; j++) writeSample(stroke, j, tmpC, tmpD, u, clock.value);
    if (stroke.samples === 0) { stroke.prev2Inner.copy(tmpC); stroke.prev2Outer.copy(tmpD); }
    else { stroke.prev2Inner.copy(stroke.prevInner); stroke.prev2Outer.copy(stroke.prevOuter); }
    stroke.prevInner.copy(tmpC); stroke.prevOuter.copy(tmpD);
    stroke.prevBirth = clock.value;
    stroke.samples = Math.min(S, i + 1);
    stroke.lastU = u;
    stroke.endsAt = clock.value + T.strokeHold + T.strokeDry + 0.05;
    strokesDirty = true;
    return true;
  };
  const freeStroke = () => {
    let pick = strokes.find((s) => !s.active);
    if (!pick) pick = strokes.reduce((a, b) => (a.endsAt <= b.endsAt ? a : b));
    if (pick.active) clearStroke(pick);
    return pick;
  };
  // source: a blade root with the anchors' local offsets (each of two daggers), or the runtime's anchors (a sword)
  const beginStroke = (weapon, cue, combo, getCombo, root, anchors) => {
    const stroke = freeStroke();
    stroke.active = true;
    stroke.recording = true;
    stroke.state = cue.state;
    stroke.sweep[0] = combo.sweep[0];
    stroke.sweep[1] = combo.sweep[1];
    stroke.lastU = null;
    stroke.samples = 0;
    stroke.weapon = weapon;
    stroke.seed = random();
    stroke.variant = Math.floor(random() * SUMI_INK_ATLAS.brush.strokes) % SUMI_INK_ATLAS.brush.strokes;
    stroke.getCombo = getCombo;
    stroke.partner = null;
    stroke.path = 0;
    stroke.root = root || null;
    stroke.anchors = root ? null : anchors;
    if (root) { stroke.tipLocal.copy(anchors.tip.position); stroke.baseLocal.copy(anchors.base.position); }
    const c = colors[weapon];
    stroke.color[0] = c[0]; stroke.color[1] = c[1]; stroke.color[2] = c[2];
    const u = strokeProgress(combo.time, stroke.sweep) ?? 0;
    stroke.lastTime = combo.time;
    if (!appendSample(stroke, u)) { clearStroke(stroke); return null; }
    return stroke;
  };

  /**
   * A cue from the player controller (pollComboEvents): a sword / dagger 'sweep' starts a brush stroke that follows
   * the blade over its cutting arc; a bow shot's 'hit' (its release) flicks ink off the bow.
   * ctx: { actor, weaponRuntime, getComboState }.
   */
  const onCue = (cue, { actor = null, weaponRuntime = null, getComboState = null } = {}) => {
    if (disposed) return null;
    const plan = inkEffectForCue(cue);
    if (!plan) return null;
    if (plan.effect === 'flick') {
      const root = weaponRuntime?.getRoot?.() || null;
      if (root) { root.updateWorldMatrix(true, false); root.getWorldPosition(tmpA); }
      else if (actor?.position) tmpA.copy(actor.position).add(tmpB.set(0, 1.3, 0));
      else return null;
      if (actor?.getWorldDirection) actor.getWorldDirection(tmpB); else tmpB.set(0, 0, 1);
      return flickAt({ weapon: plan.weapon, origin: tmpA, direction: tmpB }) ? plan : null;
    }
    const combo = typeof getComboState === 'function' ? getComboState() : null;
    if (!combo || combo.state !== cue.state || !Array.isArray(combo.sweep)) return null;
    const anchors = weaponRuntime?.getBladeAnchors?.();
    if (!anchors?.tip || !anchors?.base) return null;
    const roots = plan.weapon === 'dagger' ? (weaponRuntime.getRoots?.() || []) : [];
    if (roots.length >= 2) {
      // a dagger in each hand (each in the same blade frame): follow both blades for a few frames, then keep the
      // one that cuts (or both, when both do)
      const a = beginStroke('dagger', cue, combo, getComboState, roots[0], anchors);
      const b = beginStroke('dagger', cue, combo, getComboState, roots[1], anchors);
      if (a && b) { a.partner = b; b.partner = a; }
      return a || b ? plan : null;
    }
    return beginStroke(plan.weapon, cue, combo, getComboState, null, anchors) ? plan : null;
  };

  const recordStrokes = () => {
    for (const stroke of strokes) {
      if (!stroke.recording) continue;
      const combo = stroke.getCombo?.() || null;
      if (!strokeStillRecording(stroke, combo)) { stroke.recording = false; continue; }
      const u = strokeProgress(combo.time, combo.sweep);
      stroke.lastTime = combo.time;
      if (u === null) continue;
      // spaced along the arc so a long (charged) sweep still fits the ribbon; the arc's end is always kept
      if (u - stroke.lastU >= (SUB + 1) / (S - 2) || (u >= 1 && stroke.lastU < 1)) {
        if (stroke.samples >= S && u < 1) continue;
        appendSample(stroke, u);
      }
      if (u >= 1) stroke.recording = false;
      // dual daggers: after three samples drop the blade that hardly moves (a one-handed hook)
      const p = stroke.partner;
      if (p && (!p.active || p.partner !== stroke)) stroke.partner = null; // its partner's slot was taken
      else if (p && stroke.samples >= 3 && p.samples >= 3 && stroke.slot < p.slot) {
        const [fast, slow] = stroke.path >= p.path ? [stroke, p] : [p, stroke];
        if (slow.path < fast.path * 0.6) clearStroke(slow);
        fast.partner = null;
        if (slow.active) slow.partner = null;
      }
      if (stroke.samples >= 2) { lastCut.dir.copy(stroke.cut); lastCut.at = clock.value; }
    }
  };

  // ---- splashes ----------------------------------------------------------------------------------------------
  /**
   * Ink thrown onto `target` (an Object3D: an enemy's group, a remote player's avatar) by a landed melee hit. The
   * splash sits on the body (its torso bone, or heightAboveFeet when it has none), on the side facing the attacker
   * (radius), sprayed away from them and along the blade's last cut; it follows the target while it plays.
   */
  const strike = ({ weapon, target, attacker = null, heightAboveFeet = 1.15, radius = 0.35, critical = false } = {}) => {
    if (disposed || !colors[weapon] || !target) return false;
    target.updateWorldMatrix?.(true, false);
    target.getWorldPosition ? target.getWorldPosition(tmpA) : tmpA.copy(target.position || tmpA.set(0, 0, 0));
    if (attacker?.position) tmpB.copy(attacker.position).sub(tmpA).setY(0);
    else tmpB.set(0, 0, 1);
    if (tmpB.lengthSq() < 1e-6) tmpB.set(0, 0, 1);
    tmpB.normalize(); // towards the attacker
    const torso = torsoOf(target);
    if (torso) { torso.updateWorldMatrix(true, false); torso.getWorldPosition(tmpE); }
    else tmpE.set(tmpA.x, tmpA.y + heightAboveFeet, tmpA.z);
    const point = tmpC.copy(tmpE).addScaledVector(tmpB, radius * 0.9);
    // the spray: away from the attacker, bent along the blade's last cut when there was one just now
    const spray = tmpD.copy(tmpB).negate();
    if (clock.value - lastCut.at < 0.35) spray.addScaledVector(lastCut.dir, 0.9);
    spray.normalize();
    const size = SPLASH_SIZE[weapon] * (critical ? 1.25 : 1);
    const q = spawnQuad(SUMI_INK_QUAD_KIND.splash, SPLASH.splash.firstCell, SPLASH.splash.frames, T.splashGrow,
      point, null, T.splashLife, spray, size, colors[weapon], random());
    const follow = follows[q];
    follow.target = target;
    follow.offset.copy(point).sub(tmpA);
    followCount++;
    throwDrops(DROPS[weapon] + (critical ? 3 : 0), point, spray, colors[weapon], 4.2, size * 0.085);
    return true;
  };

  /** Ink splashed where an arrow (or any shot) landed on a hit: `direction` is the shot's flight. */
  const splashAt = ({ weapon = 'bow', point, direction = null, critical = false } = {}) => {
    if (disposed || !colors[weapon] || !point) return false;
    const spray = tmpD.copy(direction || tmpD.set(0, 0, 1));
    if (spray.lengthSq() < 1e-8) spray.set(0, 0, 1);
    spray.normalize();
    const at = tmpC.copy(point).addScaledVector(spray, -0.08);
    const size = SPLASH_SIZE[weapon] * (critical ? 1.25 : 1);
    spawnQuad(SUMI_INK_QUAD_KIND.splash, SPLASH.splash.firstCell, SPLASH.splash.frames, T.arrowGrow,
      at, null, T.arrowLife, spray, size, colors[weapon], random());
    throwDrops(DROPS[weapon], at, spray, colors[weapon], 3.6, size * 0.08);
    return true;
  };

  /** Ink flicked off the bow as an arrow leaves: from `origin` along `direction`. */
  const flickAt = ({ weapon = 'bow', origin, direction } = {}) => {
    if (disposed || !colors[weapon] || !origin || !direction) return false;
    const dir = tmpD.copy(direction);
    if (dir.lengthSq() < 1e-8) return false;
    dir.normalize();
    spawnQuad(SUMI_INK_QUAD_KIND.flick, SPLASH.flick.firstCell, SPLASH.flick.frames, T.flickGrow,
      origin, null, T.flickLife, dir, 0.75, colors[weapon], random());
    throwDrops(3, origin, dir, colors[weapon], 3.0, 0.05);
    return true;
  };

  // ---- frame -------------------------------------------------------------------------------------------------
  let idle = false;
  const update = (delta) => {
    if (disposed) return;
    const dt = Math.max(0, Math.min(0.1, Number(delta) || 0));
    clock.value += dt;
    recordStrokes();
    let liveQuads = 0;
    for (let i = 0; i < Q; i++) if (quadEnds[i] > clock.value) liveQuads++;
    if (followCount > 0) {
      const iA = quadAttr.iA.array;
      for (let i = 0; i < Q; i++) {
        const f = follows[i];
        if (!f.target) continue;
        if (quadEnds[i] <= clock.value || !f.target.parent) { f.target = null; followCount--; continue; }
        f.target.getWorldPosition ? f.target.getWorldPosition(tmpA) : tmpA.copy(f.target.position);
        iA[i * 4] = tmpA.x + f.offset.x; iA[i * 4 + 1] = tmpA.y + f.offset.y; iA[i * 4 + 2] = tmpA.z + f.offset.z;
        quadsDirty = true;
      }
    }
    let liveStrokes = 0;
    for (const stroke of strokes) {
      if (!stroke.active) continue;
      if (!stroke.recording && clock.value > stroke.endsAt) clearStroke(stroke);
      else liveStrokes++;
    }
    if (quadsDirty) {
      for (const attr of quadAttrList) attr.needsUpdate = true;
      quadsDirty = false;
    }
    if (strokesDirty) {
      posAttr.needsUpdate = true; inkAAttr.needsUpdate = true; inkBAttr.needsUpdate = true;
      strokesDirty = false;
    }
    // nothing on screen: both draws are skipped (count 0) and the clock starts over (float precision)
    quadGeometry.instanceCount = liveQuads > 0 ? Q : 0;
    strokeGeometry.instanceCount = liveStrokes > 0 ? 1 : 0;
    idle = liveQuads === 0 && liveStrokes === 0;
    if (idle && clock.value > 600) { clock.value = 0; quadEnds.fill(0); } // every stored birth is long dead
  };

  const stats = () => {
    let quads = 0;
    for (let i = 0; i < Q; i++) if (quadEnds[i] > clock.value) quads++;
    return { quads, strokes: strokes.filter((s) => s.active).length, recording: strokes.filter((s) => s.recording).length,
      follows: followCount, clock: clock.value, idle, drawCalls: (quadGeometry.instanceCount > 0 ? 1 : 0)
        + (strokeGeometry.instanceCount > 0 ? 1 : 0) };
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const mesh of [strokeMesh, splashMesh]) mesh.removeFromParent();
    strokeGeometry.dispose();
    quadGeometry.dispose();
    disposeInkMaterial(strokeMaterial);
    disposeInkMaterial(splashMaterial);
    splashAtlas?.dispose?.();
    brushAtlas?.dispose?.();
    for (const f of follows) f.target = null;
    for (const s of strokes) { s.root = null; s.anchors = null; s.getCombo = null; s.partner = null; }
    followCount = 0;
  };

  return { onCue, strike, splashAt, flickAt, update, stats, dispose,
    getLastCutDirection:()=>clock.value-lastCut.at<.20?lastCut.dir.clone():null, meshes: [strokeMesh, splashMesh], clock,
    colors };
}
