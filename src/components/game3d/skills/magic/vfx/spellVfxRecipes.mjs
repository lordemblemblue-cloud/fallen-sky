// Arcana spell effects: one recipe per vfx.recipe id in magicSpellCatalog.mjs. Each recipe builds a disposable
// effect { update(dt) → stillPlaying, dispose(), duration } from a context the Skill Book viewer
// (spellPreviewStage.mjs) and the world (magicWorldRuntime.mjs) both provide:
//
//   ctx.parent        Object3D the effect adds itself to          ctx.camera   for billboards and ribbons
//   ctx.caster        { feet(), hand(), forward }                  ctx.targets  [{ feet(), height }]
//   ctx.params        { element, style, radius, hits, chain, duration, ... } (spell vfx + live stats)
//   ctx.onImpact(i)   a hit landed: { index, target, pos }; the viewer shows numbers, the world applies damage
//   ctx.fx            optional presentation hooks: flash(hex, power, pos), shake(a), screen(css, alpha), invert(ms),
//                     casterOpacity(v), sfx(name, opts)
//   ctx.quality       'high' | 'low' (fewer particles)
//
// Recipes never read or write game state; hits are only reported through onImpact.
import * as THREE from 'three';
import {
  palette, ParticleField, Ribbon, LightningBolt, glowMaterial, inkMaterial, bodyMaterial,
  groundRing, sigilDecal, glowSprite, energyDome, lightColumn, crescentSlash, brushBar, spiritMesh,
  buildBeast, animateBeast, buildSilhouette, buildSword, buildArrow, setGroupOpacity, disposeObject,
  smokeTexture, sparkTexture, glowTexture, swirlTexture, clamp01, lerp, easeOut, easeIn, easeInOut, bell, seededRandom,
} from './spellVfxKit.mjs';

const UP = new THREE.Vector3(0, 1, 0);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

// ─── Base effect ─────────────────────────────────────────────────────────
export class SpellEffect {
  constructor(ctx, duration = 2) {
    this.ctx = ctx;
    this.pal = palette(ctx.params?.element);
    this.p = ctx.params || {};
    this.t = 0;
    this.duration = duration;
    this.root = new THREE.Group();
    this.root.name = 'ArcanaSpellEffect';
    ctx.parent.add(this.root);
    this.parts = [];
    this.events = [];
    this.hitIndex = 0;
    this.low = ctx.quality === 'low';
    this.rnd = seededRandom(Math.floor(Math.random() * 1e6) + 1);
  }
  n(count) { return Math.max(4, Math.round(count * (this.low ? 0.4 : 1))); }
  at(time, fn) { this.events.push({ at: time, fn, done: false }); }
  particles(opts = {}) {
    const field = new ParticleField({ capacity: this.n(opts.capacity || 120), texture: opts.texture || glowTexture(), blending: opts.blending });
    this.root.add(field.mesh);
    this.parts.push(field);
    return field;
  }
  ribbon(opts = {}) {
    const r = new Ribbon(opts);
    this.root.add(r.mesh);
    this.parts.push(r);
    return r;
  }
  add(obj) { this.root.add(obj); return obj; }
  get fx() { return this.ctx.fx || {}; }
  sfx(name, opts) { this.fx.sfx?.(name, opts); }
  flash(power = 1, pos = null, hex = this.pal.mid) { this.fx.flash?.(hex, power, pos); }
  shake(a) { this.fx.shake?.(a); }
  casterFeet() { return this.ctx.caster.feet(); }
  hand() { return this.ctx.caster.hand(); }
  forward() { return this.ctx.caster.forward; }
  targetCount() { return this.ctx.targets?.length || 0; }
  feetOf(i) { const t = this.ctx.targets?.[i]; return t ? t.feet() : this.fallbackPoint(); }
  chestOf(i) { const t = this.ctx.targets?.[i]; return t ? t.feet().add(new THREE.Vector3(0, (t.height || 2.2) * 0.58, 0)) : this.fallbackPoint().add(new THREE.Vector3(0, 1.3, 0)); }
  fallbackPoint() {
    const aimed = this.ctx.aimPoint?.(); // the world: where the centre dot points, within the spell's range
    if (aimed) return aimed;
    return this.casterFeet().addScaledVector(this.forward(), Math.max(6, Math.min(14, this.p.range || 10)));
  }
  /** Indices of targets within r (horizontal) of a point. */
  within(center, r) {
    const out = [];
    for (let i = 0; i < this.targetCount(); i++) {
      const f = this.feetOf(i);
      if (Math.hypot(f.x - center.x, f.z - center.z) <= r + 0.6) out.push(i);
    }
    return out;
  }
  inCone(range, halfAngle = 0.7) {
    const o = this.casterFeet(), fwd = this.forward(), out = [];
    for (let i = 0; i < this.targetCount(); i++) {
      const d = this.feetOf(i).sub(o); d.y = 0;
      const len = d.length();
      if (len <= range + 0.6 && (len < 0.5 || d.normalize().dot(fwd) >= Math.cos(halfAngle))) out.push(i);
    }
    return out;
  }
  inLine(range, width = 1.6) {
    const o = this.casterFeet(), dir = this.aimDir(), out = [];
    for (let i = 0; i < this.targetCount(); i++) {
      const d = this.feetOf(i).sub(o); d.y = 0;
      const along = d.dot(dir);
      if (along < -0.5 || along > range + 0.6) continue;
      const lateral = d.addScaledVector(dir, -along).length();
      if (lateral <= width) out.push(i);
    }
    return out.sort((a, b) => this.feetOf(a).distanceTo(o) - this.feetOf(b).distanceTo(o));
  }
  aimDir() {
    if (this.targetCount()) { const d = this.feetOf(0).sub(this.casterFeet()); d.y = 0; if (d.lengthSq() > 0.01) return d.normalize(); }
    return this.forward().clone();
  }
  impact(target, pos, extra = {}) {
    try { this.ctx.onImpact?.({ index: this.hitIndex++, target, pos: pos?.clone?.() || pos, ...extra }); } catch { /* presentation only */ }
  }
  burst(field, pos, { count = 40, speed = 6, life = 0.7, size = 0.35, hex = this.pal.mid, gravity = 4, up = 1, spread = 1 } = {}) {
    for (let i = 0; i < this.n(count); i++) {
      const a = this.rnd() * Math.PI * 2, e = (this.rnd() - 0.2) * Math.PI * 0.5 * spread;
      const sp = speed * (0.35 + this.rnd() * 0.75);
      field.emit({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * Math.cos(e) * sp, vy: (Math.sin(e) * sp + up * this.rnd() * speed * 0.4),
        vz: Math.sin(a) * Math.cos(e) * sp, life: life * (0.6 + this.rnd() * 0.6), size: size * (0.6 + this.rnd() * 0.8),
        sizeEnd: size * 0.15, color: this.rnd() > 0.65 ? this.pal.core : hex, gravity, drag: 1.2 });
    }
  }
  ring(pos, { radius = 4, hex = this.pal.mid, life = 0.6, width = 0.16, opacity = 0.72, y = 0.12 } = {}) {
    // big rings keep a thin band (about 0.75 m) instead of a wide, blinding one
    const band = Math.min(width, 0.75 / Math.max(1, radius));
    const ring = this.add(groundRing(hex, 1 - band, 1, opacity));
    ring.position.set(pos.x, (pos.y || 0) + y, pos.z);
    const born = this.t;
    this.parts.push({
      update: () => {
        const k = clamp01((this.t - born) / life);
        ring.scale.setScalar(0.2 + easeOut(k) * radius);
        ring.material.opacity = opacity * (1 - k);
        ring.visible = k < 1;
      }, dispose() {},
    });
    return ring;
  }
  sphereFlash(pos, { radius = 2.5, hex = this.pal.mid, life = 0.45, opacity = 0.45 } = {}) {
    const m = this.add(new THREE.Mesh(new THREE.SphereGeometry(1, 72, 42), glowMaterial(hex, opacity)));
    m.position.copy(pos);
    const core = this.add(glowSprite(this.pal.core, radius * 1.6, 1));
    core.position.copy(pos);
    const born = this.t;
    this.parts.push({
      update: () => {
        const k = clamp01((this.t - born) / life);
        m.scale.setScalar(0.2 + easeOut(k) * radius);
        m.material.opacity = opacity * (1 - k) ** 1.5;
        core.material.opacity = 0.6 * (1 - k) ** 2;
        core.scale.setScalar(radius * (1.6 + k));
        m.visible = core.visible = k < 1;
      }, dispose() {},
    });
  }
  update(dt) {
    this.t += dt;
    for (const ev of this.events) {
      if (!ev.done && this.t >= ev.at) { ev.done = true; try { ev.fn(); } catch (e) { globalThis.console?.warn?.('[Arcana VFX]', e); } }
    }
    this.tick?.(dt, this.t);
    const cam = this.ctx.camera;
    let particlesAlive = false;
    for (const part of this.parts) {
      if (part instanceof ParticleField) { part.update(dt, cam); if (part.alive) particlesAlive = true; }
      else if (part instanceof Ribbon) part.update(cam);
      else part.update?.(dt, cam);
    }
    const hitsPending = this.events.some(ev => !ev.done) && this.t < this.duration + 6;
    return this.t < this.duration || hitsPending || (particlesAlive && this.t < this.duration + 1.5);
  }
  dispose() {
    for (const part of this.parts) { try { part.dispose?.(); } catch { /* already gone */ } }
    this.parts = [];
    disposeObject(this.root);
  }
}

// A projectile flying from a to b over `time` with optional arc; calls onArrive once.
// follow(): the live destination (a moving target), so the projectile lands on it; maxTime: long shots fly faster.
// The effect is kept alive until the projectile lands, however far it goes.
function flyer(effect, { from, to, follow = null, time, maxTime = Infinity, arc = 0.6, mesh, trail, sparks, onArrive, spin = 0 }) {
  const born = effect.t;
  const flight = Math.max(0.12, Math.min(maxTime, time));
  effect.duration = Math.max(effect.duration, born + flight + 0.6);
  let arrived = false;
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  let dest = to;
  return {
    update: () => {
      if (follow && !arrived) { try { dest = follow() || dest; } catch { /* the target is gone: keep the last point */ } }
      const k = clamp01((effect.t - born) / flight);
      pos.lerpVectors(from, dest, k);
      pos.y += Math.sin(Math.PI * k) * arc;
      if (mesh) {
        mesh.visible = !arrived;
        mesh.position.copy(pos);
        look.lerpVectors(from, dest, Math.min(1, k + 0.02)); look.y += Math.sin(Math.PI * Math.min(1, k + 0.02)) * arc;
        if (look.distanceToSquared(pos) > 1e-6) mesh.lookAt(look);
        if (spin) mesh.rotateZ(spin * 0.016);
      }
      if (!arrived) {
        trail?.push(pos);
        if (sparks) sparks(pos);
      }
      if (k >= 1 && !arrived) { arrived = true; onArrive?.(pos.clone()); }
    }, dispose() {},
  };
}

// ─── Destruction: bolts, orbs, streams, beams, lightning ─────────────────
function boltMesh(effect, size, shape) {
  const pal = effect.pal;
  const g = new THREE.Group();
  if (shape === 'spike' || shape === 'lance') {
    const len = shape === 'lance' ? size * 4.2 : size * 3.2;
    const core = new THREE.Mesh(new THREE.ConeGeometry(size * 0.35, len, 6, 3), shape === 'lance'
      ? glowMaterial(pal.mid, 1) : bodyMaterial(pal.core, pal.mid, 1.2, { transparent: true, opacity: 0.95 }));
    core.rotation.x = Math.PI / 2; core.position.z = len * 0.2;
    const shell = new THREE.Mesh(new THREE.ConeGeometry(size * 0.6, len * 1.1, 6, 3), glowMaterial(pal.edge, 0.45));
    shell.rotation.x = Math.PI / 2; shell.position.z = len * 0.2;
    g.add(core, shell);
  } else {
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(size * 0.45, 2), glowMaterial(pal.core, 1)));
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(size * 0.75, 2), glowMaterial(pal.mid, 0.6)));
  }
  g.add(glowSprite(pal.mid, size * 3.2, 0.9));
  return g;
}

export function boltRecipe(ctx) {
  const e = new SpellEffect(ctx, 1.6);
  const pal = e.pal;
  const size = e.p.size || 0.5;
  const hits = Math.max(1, e.p.hits || 1);
  const fan = e.p.shape === 'spike' && hits > 1;
  const embers = e.particles({ capacity: 220 });
  const impactField = e.particles({ capacity: 160, texture: sparkTexture() });
  const smoke = ctx.params.element === 'fire' ? e.particles({ capacity: 60, texture: smokeTexture(), blending: THREE.NormalBlending }) : null;
  e.sfx('charge', { element: ctx.params.element });
  // a charge flare at the hand
  const flare = e.add(glowSprite(pal.mid, 0.2, 1));
  e.parts.push({ update: () => { const k = clamp01(e.t / 0.18); flare.position.copy(e.hand()); flare.scale.setScalar(0.2 + k * size * 3); flare.material.opacity = 1 - clamp01((e.t - 0.18) / 0.15); }, dispose() {} });
  const line = e.p.pierce ? e.inLine(e.p.range || 30, 1.4) : [];
  for (let h = 0; h < hits; h++) {
    e.at(0.16 + (fan ? 0 : h * 0.14), () => {
      const from = e.hand();
      const lateral = new THREE.Vector3().crossVectors(e.aimDir(), UP).multiplyScalar(fan ? (h - (hits - 1) / 2) * 1.6 : 0);
      const primary = e.targetCount() ? 0 : null;
      const to = (primary == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.3, 0)) : e.chestOf(primary)).add(lateral);
      const time = Math.max(0.18, from.distanceTo(to) / 30);
      e.sfx('whoosh', { pitch: 1 + h * 0.1 });
      const mesh = e.add(boltMesh(e, size, e.p.shape));
      const trail = e.ribbon({ points: 18, width: size * 0.7, hex: pal.mid, opacity: 0.9 });
      e.parts.push(flyer(e, {
        from, to, time, maxTime: 0.85, arc: 0.4, mesh, trail,
        follow: primary == null ? null : () => e.chestOf(primary).add(lateral),
        sparks: (pos) => {
          embers.emit({ x: pos.x, y: pos.y, z: pos.z, vx: (e.rnd() - 0.5) * 1.5, vy: e.rnd() * 1.4, vz: (e.rnd() - 0.5) * 1.5,
            life: 0.45, size: size * 0.9, sizeEnd: 0.05, color: e.rnd() > 0.5 ? pal.mid : pal.edge, gravity: ctx.params.element === 'fire' ? -1.5 : 2 });
          if (smoke && e.rnd() > 0.6) smoke.emit({ x: pos.x, y: pos.y, z: pos.z, vy: 0.8, life: 0.9, size: size * 1.4, sizeEnd: size * 2.8, color: pal.smoke });
        },
        onArrive: (pos) => {
          mesh.visible = false;
          e.burst(impactField, pos, { count: 44, speed: 7, size: size * 0.8 });
          e.sphereFlash(pos, { radius: size * 3.2 });
          e.flash(1.2, pos);
          e.sfx('impact', { element: ctx.params.element });
          if (primary != null) e.impact(primary, pos);
          if (e.p.pierce) for (const i of line.slice(1, 3)) e.at(e.t + 0.08, () => { e.impact(i, e.chestOf(i)); e.burst(impactField, e.chestOf(i), { count: 18, speed: 5, size: size * 0.6 }); });
        },
      }));
    });
  }
  return e;
}

export function orbRecipe(ctx) {
  const drift = !!ctx.params.drift;
  const e = new SpellEffect(ctx, drift ? 3.4 : 2.4);
  const pal = e.pal;
  const size = e.p.size || 1;
  const hits = Math.max(1, e.p.hits || 1);
  const radius = e.p.radius || 4.5;
  const embers = e.particles({ capacity: 260 });
  const blast = e.particles({ capacity: 260, texture: sparkTexture() });
  const smoke = e.particles({ capacity: 80, texture: smokeTexture(), blending: THREE.NormalBlending });
  const bolts = [];
  e.sfx('charge', { element: ctx.params.element });
  const orbs = drift ? 1 : hits;
  for (let h = 0; h < orbs; h++) {
    e.at(0.25 + h * 0.06, () => {
      const from = e.hand();
      const spread = new THREE.Vector3().crossVectors(e.aimDir(), UP).multiplyScalar((h - (orbs - 1) / 2) * 2.4);
      const center = (e.targetCount() ? e.feetOf(0) : e.fallbackPoint()).add(spread);
      const to = center.clone().setY(center.y + 1.1);
      const g = e.add(new THREE.Group());
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(size * 0.42, 3), glowMaterial(pal.core, 1));
      const mid = new THREE.Mesh(new THREE.IcosahedronGeometry(size * 0.66, 2), glowMaterial(pal.mid, 0.7));
      const outer = new THREE.Mesh(new THREE.IcosahedronGeometry(size * 0.95, 2), glowMaterial(pal.edge, 0.3, { wireframe: true }));
      g.add(core, mid, outer, glowSprite(pal.mid, size * 4, 0.85));
      const trail = e.ribbon({ points: 22, width: size * 0.9, hex: pal.mid, opacity: 0.85 });
      const time = Math.max(0.35, from.distanceTo(to) / (drift ? 7 : 18));
      e.sfx('whoosh', { pitch: 0.7 });
      let zapTimer = 0;
      e.parts.push({ update: (dt) => { mid.rotation.y += dt * 4; outer.rotation.x += dt * 2.5; outer.rotation.y -= dt * 3; core.scale.setScalar(1 + Math.sin(e.t * 30) * 0.08);
        if (drift && g.visible) {
          zapTimer -= dt;
          if (zapTimer <= 0) {
            zapTimer = Math.max(0.2, (time / Math.max(1, hits)));
            const near = e.within(g.position, radius * 1.4);
            const i = near.length ? near[Math.floor(e.rnd() * near.length)] : null;
            const bolt = new LightningBolt(e.root, { hex: pal.mid, width: 0.18, segments: 8 });
            const end = i == null ? g.position.clone().add(new THREE.Vector3((e.rnd() - 0.5) * 4, -1, (e.rnd() - 0.5) * 4)) : e.chestOf(i);
            bolt.aim(g.position, end, 0.6);
            bolts.push({ bolt, life: 0.16 });
            e.sfx('zap');
            if (i != null && e.hitIndex < hits - 1) e.impact(i, end);
          }
        }
      }, dispose() {} });
      e.parts.push(flyer(e, {
        from, to, time, maxTime: drift ? 2.6 : 0.95, arc: drift ? 0.2 : 0.9, mesh: g, trail,
        follow: drift || !e.targetCount() ? null : () => e.feetOf(0).add(spread).add(new THREE.Vector3(0, 1.1, 0)),
        sparks: (pos) => {
          for (let k = 0; k < (e.low ? 1 : 2); k++) embers.emit({ x: pos.x + (e.rnd() - 0.5) * size, y: pos.y + (e.rnd() - 0.5) * size, z: pos.z + (e.rnd() - 0.5) * size,
            vx: (e.rnd() - 0.5) * 2, vy: e.rnd() * 2, vz: (e.rnd() - 0.5) * 2, life: 0.6, size: size * 0.7, sizeEnd: 0.05, color: e.rnd() > 0.4 ? pal.mid : pal.edge, gravity: -1 });
        },
        onArrive: (pos) => {
          g.visible = false;
          e.burst(blast, pos, { count: 120, speed: 11, life: 0.9, size: size * 0.9, gravity: 6 });
          for (let k = 0; k < e.n(30); k++) smoke.emit({ x: pos.x + (e.rnd() - 0.5) * radius * 0.6, y: pos.y - 0.5 + e.rnd(), z: pos.z + (e.rnd() - 0.5) * radius * 0.6,
            vx: (e.rnd() - 0.5) * 2, vy: 1 + e.rnd() * 1.5, vz: (e.rnd() - 0.5) * 2, life: 1.6, size: 1.2, sizeEnd: 3.4, color: pal.smoke, drag: 0.8 });
          e.sphereFlash(pos, { radius: radius * 0.75, life: 0.55 });
          const hit = drift || !e.targetCount() ? center : e.feetOf(0).add(spread); // where the target is now
          e.ring(hit, { radius, life: 0.7 });
          e.ring(hit, { radius: radius * 0.7, life: 0.5, hex: pal.core, width: 0.3 });
          e.flash(2.4, pos); e.shake(0.6);
          e.sfx('explosion', { element: ctx.params.element });
          for (const i of e.within(hit, radius)) e.impact(i, e.chestOf(i));
        },
      }));
    });
  }
  e.parts.push({ update: (dt) => { for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.life -= dt; b.bolt.update(ctx.camera, clamp01(b.life / 0.16)); if (b.life <= 0) { b.bolt.dispose(); bolts.splice(i, 1); } } },
    dispose: () => bolts.forEach(b => b.bolt.dispose()) });
  return e;
}

export function streamRecipe(ctx) {
  const e = new SpellEffect(ctx, 1.75);
  const pal = e.pal;
  const element = ctx.params.element;
  const range = e.p.range || 9;
  const spread = (e.p.radius || 3) / range;
  const hits = Math.max(1, e.p.hits || 5);
  const field = e.particles({ capacity: 420, texture: element === 'shock' ? sparkTexture() : glowTexture() });
  const smoke = element === 'fire' ? e.particles({ capacity: 90, texture: smokeTexture(), blending: THREE.NormalBlending })
    : element === 'frost' ? e.particles({ capacity: 90, texture: smokeTexture() }) : null;
  const arcs = [];
  e.sfx('stream', { element, seconds: 1.3 });
  const handGlow = e.add(glowSprite(pal.mid, 1, 1));
  const tickEvery = 1.2 / hits;
  for (let h = 0; h < hits; h++) {
    e.at(0.15 + h * tickEvery, () => {
      const victims = e.inCone(range, Math.atan(spread) + 0.12);
      for (const i of victims) e.impact(i, e.chestOf(i));
      if (element === 'shock') {
        const ends = victims.length ? victims.map(i => e.chestOf(i)) : [e.hand().addScaledVector(e.forward(), range * 0.7)];
        for (const end of ends) { const b = new LightningBolt(e.root, { hex: pal.mid, width: 0.15, segments: 9 }); b.aim(e.hand(), end, 0.5); arcs.push({ b, life: 0.12 }); }
        e.sfx('zap');
      }
    });
  }
  e.tick = (dt, t) => {
    const on = t > 0.08 && t < 1.38;
    const hand = e.hand();
    handGlow.position.copy(hand);
    handGlow.scale.setScalar(on ? 1.1 + Math.sin(t * 40) * 0.2 : Math.max(0.01, 1.1 - (t - 1.38) * 4));
    handGlow.material.opacity = on ? 0.75 : 0.75 * clamp01(1 - (t - 1.38) * 3);
    if (!on) return;
    const fwd = e.aimDir();
    const side = new THREE.Vector3().crossVectors(fwd, UP);
    const count = e.low ? 3 : 7;
    for (let k = 0; k < count; k++) {
      const sp = (element === 'shock' ? 18 : 12) * (0.75 + e.rnd() * 0.4);
      const a = (e.rnd() - 0.5) * 2 * spread, b = (e.rnd() - 0.4) * spread * 0.6;
      const dir = fwd.clone().addScaledVector(side, a).addScaledVector(UP, b).normalize();
      field.emit({ x: hand.x, y: hand.y, z: hand.z, vx: dir.x * sp, vy: dir.y * sp, vz: dir.z * sp,
        life: range / sp * (0.8 + e.rnd() * 0.3), size: element === 'frost' ? 0.26 : 0.34, sizeEnd: element === 'fire' ? 0.95 : 0.55,
        color: e.rnd() > 0.7 ? pal.core : e.rnd() > 0.4 ? pal.mid : pal.edge, gravity: element === 'fire' ? -2.5 : element === 'frost' ? 1.5 : 0, drag: 0.6 });
    }
    if (smoke && e.rnd() > 0.4) {
      const d = fwd.clone().multiplyScalar(range * (0.4 + e.rnd() * 0.5));
      smoke.emit({ x: hand.x + d.x, y: hand.y + d.y, z: hand.z + d.z, vy: 1.2, vx: (e.rnd() - 0.5), vz: (e.rnd() - 0.5),
        life: 1.2, size: 1, sizeEnd: 2.4, color: pal.smoke });
    }
  };
  e.parts.push({ update: (dt) => { for (let i = arcs.length - 1; i >= 0; i--) { const a = arcs[i]; a.life -= dt; a.b.update(ctx.camera, clamp01(a.life / 0.12)); if (a.life <= 0) { a.b.dispose(); arcs.splice(i, 1); } } },
    dispose: () => arcs.forEach(a => a.b.dispose()) });
  return e;
}

export function beamRecipe(ctx) {
  const e = new SpellEffect(ctx, 1.4);
  const pal = e.pal;
  const range = e.p.range || 30;
  const glow = e.ribbon({ points: 2, width: 0.7, hex: pal.mid, taper: false, opacity: 0.9 });
  const core = e.ribbon({ points: 2, width: 0.2, hex: pal.core, taper: false });
  const motes = e.particles({ capacity: 160 });
  const charge = e.add(glowSprite(pal.core, 0.3, 1));
  const victims = e.inLine(range, 1.2);
  e.sfx('charge', { element: ctx.params.element });
  e.at(0.32, () => {
    e.sfx('beam'); e.flash(1.8, e.hand());
    for (const i of (e.p.pierce ? victims : victims.slice(0, 1))) e.impact(i, e.chestOf(i));
    if (!victims.length) e.impact(null, e.fallbackPoint());
  });
  e.tick = (dt, t) => {
    const hand = e.hand();
    charge.position.copy(hand);
    charge.scale.setScalar(t < 0.32 ? 0.3 + t * 6 : Math.max(0.01, 2.2 - (t - 0.32) * 3));
    const end = victims.length ? (e.p.pierce ? hand.clone().addScaledVector(e.aimDir(), range) : e.chestOf(victims[0])) : hand.clone().addScaledVector(e.aimDir(), range);
    const k = t < 0.32 ? 0 : bell((t - 0.32) / 0.9, 0.08, 0.6);
    glow.setPoints([hand, end]); core.setPoints([hand, end]);
    glow.brightness = k; core.brightness = k;
    glow.width = 0.7 + Math.sin(t * 50) * 0.08;
    if (k > 0.2) for (let j = 0; j < (e.low ? 2 : 5); j++) {
      const p = new THREE.Vector3().lerpVectors(hand, end, e.rnd());
      motes.emit({ x: p.x, y: p.y, z: p.z, vx: (e.rnd() - 0.5) * 2, vy: e.rnd() * 2, vz: (e.rnd() - 0.5) * 2, life: 0.6, size: 0.35, sizeEnd: 0.05, color: e.rnd() > 0.5 ? pal.core : pal.mid });
    }
  };
  return e;
}

export function lightningRecipe(ctx) {
  const e = new SpellEffect(ctx, 1.1);
  const pal = e.pal;
  const sparks = e.particles({ capacity: 140, texture: sparkTexture() });
  const bolts = [];
  const chain = Math.max(0, e.p.chain || 0);
  e.at(0.08, () => {
    const order = [0];
    for (let c = 0; c < chain && order.length < e.targetCount(); c++) {
      const last = e.feetOf(order[order.length - 1]);
      let best = null, bd = Infinity;
      for (let i = 0; i < e.targetCount(); i++) if (!order.includes(i)) { const d = e.feetOf(i).distanceTo(last); if (d < bd) { bd = d; best = i; } }
      if (best != null) order.push(best);
    }
    let from = e.hand();
    order.forEach((i, k) => e.at(0.08 + k * 0.1, () => {
      const to = e.targetCount() ? e.chestOf(i) : e.fallbackPoint().add(new THREE.Vector3(0, 1.3, 0));
      for (let f = 0; f < 2; f++) { const b = new LightningBolt(e.root, { hex: pal.mid, width: f ? 0.12 : 0.32, segments: 14 }); b.aim(from, to, 1.1); bolts.push({ b, life: 0.3, from: from.clone(), to: to.clone() }); }
      e.burst(sparks, to, { count: 40, speed: 8, size: 0.3 });
      e.ring(to.clone().setY(e.targetCount() ? e.feetOf(i).y : e.fallbackPoint().y), { radius: 2.2, life: 0.35 });
      e.sphereFlash(to, { radius: 1.4, life: 0.3 });
      e.flash(2.2, to); e.shake(0.35); e.sfx(k ? 'zap' : 'thunder');
      if (e.targetCount()) e.impact(i, to);
      from = to;
    }));
  });
  e.parts.push({ update: (dt) => { for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.life -= dt; if (Math.floor(b.life * 40) % 2 === 0) b.b.aim(b.from, b.to, 1.1); b.b.update(ctx.camera, clamp01(b.life / 0.3) * (0.6 + e.rnd() * 0.4)); if (b.life <= 0) { b.b.dispose(); bolts.splice(i, 1); } } },
    dispose: () => bolts.forEach(b => b.b.dispose()) });
  return e;
}
export function chainRecipe(ctx) {
  return lightningRecipe({ ...ctx, params: { ...ctx.params, chain: Math.max(2, ctx.params.chain || 4) } });
}

// ─── Areas: nova, rune, storm, meteor, lance ─────────────────────────────
export function novaRecipe(ctx) {
  const e = new SpellEffect(ctx, 1.8);
  const pal = e.pal;
  const element = ctx.params.element;
  const radius = e.p.radius || 8;
  const waves = Math.max(1, e.p.hits || 1);
  const field = e.particles({ capacity: 360, texture: element === 'frost' ? sparkTexture() : glowTexture() });
  const spikes = [];
  e.sfx('charge', { element });
  const center = e.casterFeet();
  const sig = e.add(sigilDecal(pal.mid, 3, element === 'frost' ? 'star' : 'circle', 0.9));
  sig.position.set(center.x, center.y + 0.1, center.z);
  for (let w = 0; w < waves; w++) {
    e.at(0.3 + w * 0.55, () => {
      const r = radius * (w ? 1.15 : 1);
      e.ring(center, { radius: r, life: 0.65 });
      e.ring(center, { radius: r * 0.8, life: 0.5, hex: pal.core, width: 0.22, opacity: 0.55 });
      e.sphereFlash(center.clone().setY(center.y + 1), { radius: 1.8, life: 0.4 });
      e.flash(2.4, center); e.shake(0.55); e.sfx('nova', { element });
      const n = e.n(element === 'frost' ? 26 : 36);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + e.rnd() * 0.2;
        const dist = r * (0.35 + e.rnd() * 0.65);
        const p = new THREE.Vector3(center.x + Math.cos(a) * dist, center.y, center.z + Math.sin(a) * dist);
        if (element === 'frost') {
          const m = e.add(new THREE.Mesh(new THREE.ConeGeometry(0.22 + e.rnd() * 0.2, 1.2 + e.rnd() * 1.4, 5, 3), bodyMaterial(pal.core, pal.mid, 0.9, { transparent: true, opacity: 0.9 })));
          m.position.copy(p); m.rotation.set((e.rnd() - 0.5) * 0.6, e.rnd() * 3, (e.rnd() - 0.5) * 0.6);
          spikes.push({ m, born: e.t + dist / r * 0.25 });
        } else {
          for (let j = 0; j < 3; j++) field.emit({ x: p.x, y: p.y + 0.2, z: p.z, vx: Math.cos(a) * 3, vy: 3 + e.rnd() * 5, vz: Math.sin(a) * 3,
            life: 0.7 + e.rnd() * 0.4, size: 0.6, sizeEnd: 0.08, color: e.rnd() > 0.5 ? pal.mid : pal.edge, gravity: element === 'fire' ? -2 : 3, drag: 1 });
        }
      }
      for (const i of e.within(center, r)) {
        const d = e.feetOf(i).distanceTo(center);
        e.at(e.t + d / r * 0.3, () => e.impact(i, e.chestOf(i)));
      }
    });
  }
  e.tick = (dt, t) => {
    sig.rotation.z += dt * 2.5;
    sig.material.opacity = 0.9 * bell(t / 1.6, 0.1, 0.4);
    for (const s of spikes) {
      const k = clamp01((t - s.born) / 0.18);
      const fade = clamp01(1 - (t - s.born - 0.9) / 0.5);
      s.m.scale.set(1, Math.max(0.01, easeOut(k)), 1);
      s.m.material.opacity = 0.9 * fade;
      s.m.visible = t >= s.born && fade > 0;
    }
  };
  return e;
}

export function runeRecipe(ctx) {
  const e = new SpellEffect(ctx, 2.6);
  const pal = e.pal;
  const radius = e.p.radius || 4;
  const eruptions = Math.max(1, e.p.hits || 1);
  const center = e.targetCount() ? e.feetOf(0) : e.fallbackPoint();
  const sigil = e.add(sigilDecal(pal.mid, radius * 2.2, 'tri', 0.95));
  sigil.position.set(center.x, center.y + 0.08, center.z);
  const inner = e.add(sigilDecal(pal.core, radius * 1.2, 'circle', 0.8));
  inner.position.set(center.x, center.y + 0.09, center.z);
  const field = e.particles({ capacity: 320 });
  const smoke = e.particles({ capacity: 60, texture: smokeTexture(), blending: THREE.NormalBlending });
  const column = e.add(lightColumn(pal.mid, radius * 0.45, 9, 0));
  column.position.copy(center);
  e.sfx('rune');
  for (let k = 0; k < eruptions; k++) {
    e.at(0.85 + k * 0.6, () => {
      e.flash(2.6, center); e.shake(0.6); e.sfx('explosion', { element: ctx.params.element });
      e.ring(center, { radius: radius * 1.3, life: 0.6 });
      e.sphereFlash(center.clone().setY(center.y + 1.5), { radius: radius * 0.5, life: 0.5 });
      for (let j = 0; j < e.n(90); j++) {
        const a = e.rnd() * Math.PI * 2, r = e.rnd() * radius * 0.5;
        field.emit({ x: center.x + Math.cos(a) * r, y: center.y + 0.2, z: center.z + Math.sin(a) * r, vx: Math.cos(a) * 1.5, vy: 6 + e.rnd() * 9, vz: Math.sin(a) * 1.5,
          life: 0.9 + e.rnd() * 0.5, size: 0.8, sizeEnd: 0.1, color: e.rnd() > 0.6 ? pal.core : pal.mid, gravity: 2, drag: 0.6 });
      }
      for (let j = 0; j < e.n(16); j++) smoke.emit({ x: center.x + (e.rnd() - 0.5) * radius, y: center.y + 1 + e.rnd() * 3, z: center.z + (e.rnd() - 0.5) * radius, vy: 2, life: 1.5, size: 1.5, sizeEnd: 3.5, color: pal.smoke });
      for (const i of e.within(center, radius)) e.impact(i, e.chestOf(i));
    });
  }
  e.tick = (dt, t) => {
    sigil.rotation.z += dt * (1 + t * 2);
    inner.rotation.z -= dt * 3;
    const charge = clamp01(t / 0.85);
    sigil.scale.setScalar(0.4 + easeOut(charge) * 0.6);
    sigil.material.opacity = 0.95 * bell(t / 2.5, 0.05, 0.3);
    inner.material.opacity = 0.8 * bell(t / 2.5, 0.2, 0.3) * (0.6 + Math.sin(t * 18) * 0.4);
    const erupt = t > 0.85 ? bell((t - 0.85) / (0.6 * eruptions + 0.6), 0.05, 0.5) : 0;
    column.material.opacity = 0.5 * erupt;
    column.scale.set(1 + Math.sin(t * 25) * 0.05, 0.3 + erupt * 0.9, 1 + Math.cos(t * 23) * 0.05);
    column.material.map.offset.y -= dt * 2;
  };
  return e;
}

export function stormRecipe(ctx) {
  const element = ctx.params.element;
  const volleys = Math.max(1, ctx.params.hits || 6);
  const e = new SpellEffect(ctx, 1.2 + volleys * (element === 'frost' ? 0.42 : 0.36));
  const pal = e.pal;
  const radius = e.p.radius || 9;
  const center = e.targetCount() ? e.feetOf(0) : e.fallbackPoint();
  const cloudY = center.y + 8.5;
  const cloud = e.particles({ capacity: 130, texture: smokeTexture(), blending: element === 'frost' ? THREE.AdditiveBlending : THREE.NormalBlending });
  const fall = e.particles({ capacity: 380, texture: element === 'frost' ? sparkTexture() : glowTexture() });
  const shards = [];
  const bolts = [];
  const area = e.add(sigilDecal(pal.mid, radius * 2, element === 'frost' ? 'star' : 'swirl', 0.5));
  area.position.set(center.x, center.y + 0.07, center.z);
  e.sfx(element === 'frost' ? 'wind' : 'thunder', { seconds: e.duration });
  for (let v = 0; v < volleys; v++) {
    e.at(0.7 + v * (element === 'frost' ? 0.42 : 0.36), () => {
      const near = e.within(center, radius);
      if (element === 'shock') {
        const strikes = near.length ? near : [null];
        for (const i of strikes.slice(0, 3)) {
          const ground = i == null ? center.clone().add(new THREE.Vector3((e.rnd() - 0.5) * radius, 0, (e.rnd() - 0.5) * radius)) : e.feetOf(i);
          const top = ground.clone().setY(cloudY);
          const b = new LightningBolt(e.root, { hex: pal.mid, width: 0.4, segments: 16 });
          b.aim(top, ground.clone().setY(ground.y + 0.2), 1.6);
          bolts.push({ b, life: 0.26, top, ground });
          e.ring(ground, { radius: 2.4, life: 0.4 });
          e.burst(fall, ground.clone().setY(ground.y + 0.4), { count: 30, speed: 7, size: 0.35 });
          if (i != null) e.impact(i, e.chestOf(i));
        }
        e.flash(3, center); e.shake(0.5); e.sfx('thunder');
      } else {
        for (let k = 0; k < e.n(10); k++) {
          const target = near.length && k < near.length ? e.feetOf(near[k]) : center.clone().add(new THREE.Vector3((e.rnd() - 0.5) * radius * 1.6, 0, (e.rnd() - 0.5) * radius * 1.6));
          const m = e.add(new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.4, 5, 3), bodyMaterial(pal.core, pal.mid, 1, { transparent: true, opacity: 0.95 })));
          const from = target.clone().add(new THREE.Vector3(2, 10, 1.5));
          m.position.copy(from);
          shards.push({ m, from, to: target.clone().setY(target.y + 0.2), born: e.t + e.rnd() * 0.2, life: 0.32, hit: false });
        }
        for (const i of near) e.at(e.t + 0.4, () => e.impact(i, e.chestOf(i)));
        e.sfx('ice');
      }
    });
  }
  e.tick = (dt, t) => {
    area.rotation.z += dt * 0.6;
    area.material.opacity = 0.5 * bell(t / e.duration, 0.1, 0.25);
    if (t < e.duration - 0.6 && e.rnd() > (e.low ? 0.6 : 0.2)) {
      const a = e.rnd() * Math.PI * 2, r = Math.sqrt(e.rnd()) * radius * 1.1;
      cloud.emit({ x: center.x + Math.cos(a) * r, y: cloudY + (e.rnd() - 0.5) * 1.5, z: center.z + Math.sin(a) * r, vx: -Math.sin(a) * 1.2, vz: Math.cos(a) * 1.2,
        life: 2.2, size: 3.5, sizeEnd: 5, color: element === 'frost' ? 0x4a6c80 : 0x1a1d33 });
      if (element === 'frost') for (let k = 0; k < 3; k++) {
        fall.emit({ x: center.x + (e.rnd() - 0.5) * radius * 2, y: cloudY - 1, z: center.z + (e.rnd() - 0.5) * radius * 2, vx: 2.5, vy: -9, vz: 1.2, life: 1.2, size: 0.18, sizeEnd: 0.12, color: pal.core });
      }
    }
    for (const s of shards) {
      const k = clamp01((t - s.born) / s.life);
      s.m.visible = t >= s.born && !s.hit;
      s.m.position.lerpVectors(s.from, s.to, easeIn(k));
      s.m.lookAt(s.to); s.m.rotateX(Math.PI / 2);
      if (k >= 1 && !s.hit) { s.hit = true; e.burst(fall, s.to, { count: 10, speed: 4, size: 0.25, gravity: 8 }); }
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.life -= dt;
      if (Math.floor(b.life * 50) % 2 === 0) b.b.aim(b.top, b.ground, 1.6);
      b.b.update(ctx.camera, clamp01(b.life / 0.26));
      if (b.life <= 0) { b.b.dispose(); bolts.splice(i, 1); }
    }
  };
  e.parts.push({ update() {}, dispose: () => bolts.forEach(b => b.b.dispose()) });
  return e;
}

export function meteorRecipe(ctx) {
  const extra = Math.max(0, (ctx.params.hits || 1) - 1);
  const e = new SpellEffect(ctx, 3.2 + extra * 0.5);
  const pal = e.pal;
  const radius = e.p.radius || 7;
  const center = e.targetCount() ? e.feetOf(0) : e.fallbackPoint();
  const embers = e.particles({ capacity: 420 });
  const smoke = e.particles({ capacity: 140, texture: smokeTexture(), blending: THREE.NormalBlending });
  const rocks = [];
  // the sky tears open
  const rift = e.add(new THREE.Group());
  rift.position.set(center.x - 9, center.y + 26, center.z - 14);
  rift.add(glowSprite(pal.mid, 10, 0.8), glowSprite(pal.core, 4, 1));
  const riftRing = new THREE.Mesh(new THREE.RingGeometry(2.5, 3.2, 144, 3), glowMaterial(pal.edge, 0.8));
  rift.add(riftRing);
  const warn = e.add(sigilDecal(pal.edge, radius * 2.1, 'circle', 0.0));
  warn.position.set(center.x, center.y + 0.07, center.z);
  e.sfx('rumble', { seconds: 1.4 });
  const drop = (delay, scale, offset) => e.at(delay, () => {
    const land = center.clone().add(offset);
    const from = rift.position.clone().add(new THREE.Vector3((e.rnd() - 0.5) * 3, 0, (e.rnd() - 0.5) * 3));
    const rock = e.add(new THREE.Group());
    rock.add(new THREE.Mesh(new THREE.DodecahedronGeometry(1.2 * scale, 1), bodyMaterial(0x2a1408, pal.edge, 1.4)));
    rock.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.7 * scale, 2), glowMaterial(pal.mid, 0.45)));
    rock.add(glowSprite(pal.mid, 7 * scale, 0.9));
    const trail = e.ribbon({ points: 26, width: 1.6 * scale, hex: pal.mid, opacity: 0.95 });
    e.sfx('whoosh', { pitch: 0.5 });
    e.parts.push(flyer(e, {
      from, to: land.clone().setY(land.y + 0.6), time: 1.05, arc: 0, mesh: rock, trail, spin: 4,
      sparks: (p) => { for (let k = 0; k < (e.low ? 2 : 5); k++) embers.emit({ x: p.x + (e.rnd() - 0.5), y: p.y + (e.rnd() - 0.5), z: p.z + (e.rnd() - 0.5), vx: (e.rnd() - 0.5) * 3, vy: e.rnd() * 3, vz: (e.rnd() - 0.5) * 3, life: 0.8, size: 1.1 * scale, sizeEnd: 0.1, color: e.rnd() > 0.5 ? pal.mid : pal.core, gravity: -1 });
        if (e.rnd() > 0.5) smoke.emit({ x: p.x, y: p.y, z: p.z, vy: 0.5, life: 1.4, size: 1.6 * scale, sizeEnd: 3.4 * scale, color: pal.smoke }); },
      onArrive: (p) => {
        rock.visible = false;
        const r = radius * scale;
        e.sphereFlash(p, { radius: r * 0.9, life: 0.7, opacity: 0.85 });
        e.ring(land, { radius: r * 1.4, life: 0.9, width: 0.12 });
        e.ring(land, { radius: r, life: 0.6, hex: pal.core, width: 0.35 });
        e.burst(embers, p, { count: 160, speed: 16, life: 1.2, size: 0.9, gravity: 9 });
        for (let k = 0; k < e.n(40); k++) smoke.emit({ x: land.x + (e.rnd() - 0.5) * r, y: land.y + e.rnd() * 2, z: land.z + (e.rnd() - 0.5) * r,
          vx: (e.rnd() - 0.5) * 4, vy: 2 + e.rnd() * 4, vz: (e.rnd() - 0.5) * 4, life: 2.4, size: 2, sizeEnd: 6, color: pal.smoke, drag: 0.9 });
        for (let k = 0; k < e.n(14); k++) {
          const m = e.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 + e.rnd() * 0.35, 1), bodyMaterial(0x3b2412, pal.edge, 0.6)));
          m.position.copy(p);
          const a = e.rnd() * Math.PI * 2, sp = 5 + e.rnd() * 8;
          rocks.push({ m, v: new THREE.Vector3(Math.cos(a) * sp, 6 + e.rnd() * 8, Math.sin(a) * sp) });
        }
        e.flash(4, p); e.shake(1.6); e.fx.screen?.('rgba(255,200,150,0.6)', 0.5);
        e.sfx('explosion', { element: 'fire', big: true });
        for (const i of e.within(land, r)) e.impact(i, e.chestOf(i));
      },
    }));
  });
  drop(1.1, 1, new THREE.Vector3());
  for (let k = 0; k < extra; k++) drop(1.7 + k * 0.45, 0.55, new THREE.Vector3((k ? 1 : -1) * radius * 0.6, 0, (e.rnd() - 0.5) * radius * 0.6));
  const crater = e.add(sigilDecal(pal.edge, radius * 1.6, 'circle', 0));
  crater.position.set(center.x, center.y + 0.06, center.z);
  e.tick = (dt, t) => {
    riftRing.rotation.z += dt * 3; rift.lookAt(center);
    setGroupOpacity(rift, bell(t / 2.2, 0.2, 0.4));
    warn.material.opacity = t < 2.15 ? 0.7 * clamp01(t / 0.6) * (0.6 + 0.4 * Math.sin(t * 16)) : 0;
    warn.rotation.z += dt;
    crater.material.opacity = t > 2.15 ? 0.8 * clamp01(1 - (t - 2.4) / 1.2) : 0;
    for (const r of rocks) { r.v.y -= 22 * dt; r.m.position.addScaledVector(r.v, dt); r.m.rotation.x += dt * 6; if (r.m.position.y < center.y + 0.2) { r.m.position.y = center.y + 0.2; r.v.multiplyScalar(0.3); } }
  };
  return e;
}

export function lanceRecipe(ctx) {
  const e = new SpellEffect(ctx, 2.1);
  const pal = e.pal;
  const range = e.p.range || 30;
  const lances = Math.max(1, e.p.hits || 1);
  const shardsField = e.particles({ capacity: 260, texture: sparkTexture() });
  const victims = e.inLine(range, 1.8);
  e.sfx('charge', { element: 'frost' });
  for (let l = 0; l < lances; l++) {
    const lance = e.add(new THREE.Group());
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.5, 6.2, 6, 3), bodyMaterial(pal.core, pal.mid, 1.1, { transparent: true, opacity: 0.95 }));
    body.rotation.x = Math.PI / 2;
    const shell = new THREE.Mesh(new THREE.ConeGeometry(0.85, 6.8, 6, 3), glowMaterial(pal.edge, 0.4));
    shell.rotation.x = Math.PI / 2;
    lance.add(body, shell, glowSprite(pal.mid, 4, 0.7));
    lance.visible = false;
    const born = 0.1 + l * 0.5;
    let fired = false, start, end, speed = 40;
    e.parts.push({ update: () => {
      const t = e.t - born;
      if (t < 0) return;
      const dir = e.aimDir();
      if (t < 0.55) {
        lance.visible = true;
        start = e.casterFeet().add(new THREE.Vector3(0, 3.6, 0)).addScaledVector(dir, -0.6);
        lance.position.copy(start);
        lance.lookAt(start.clone().addScaledVector(dir, 5));
        lance.scale.setScalar(0.2 + easeOut(t / 0.55) * 0.8);
        if (e.rnd() > 0.5) shardsField.emit({ x: start.x + (e.rnd() - 0.5) * 3, y: start.y + (e.rnd() - 0.5) * 2, z: start.z + (e.rnd() - 0.5) * 3, vx: (start.x - lance.position.x), vy: 0, vz: 0, life: 0.4, size: 0.3, color: pal.core });
        return;
      }
      if (!fired) {
        fired = true;
        end = (victims.length ? e.chestOf(victims[victims.length - 1]) : start.clone().addScaledVector(dir, range)).addScaledVector(dir, 3);
        speed = Math.max(40, start.distanceTo(end) / 0.7); // a far target is reached within 0.7 s
        e.duration = Math.max(e.duration, e.t + start.distanceTo(end) / speed + 0.6);
        e.sfx('whoosh', { pitch: 0.6 }); e.shake(0.4);
        victims.forEach((i) => {
          const d = e.feetOf(i).distanceTo(e.casterFeet());
          e.at(e.t + d / speed, () => { e.impact(i, e.chestOf(i)); e.burst(shardsField, e.chestOf(i), { count: 40, speed: 9, size: 0.35, gravity: 9 }); e.flash(1.6, e.chestOf(i)); e.sfx('ice'); });
        });
      }
      const k = clamp01((t - 0.55) / Math.max(0.2, start.distanceTo(end) / speed));
      lance.position.lerpVectors(start, end, k);
      lance.visible = k < 1;
      if (k >= 1 && lance.userData.burst !== true) { lance.userData.burst = true; e.burst(shardsField, end, { count: 60, speed: 10, size: 0.4, gravity: 9 }); }
    }, dispose() {} });
  }
  return e;
}

// ─── Self: auras, wards, flesh, heals ────────────────────────────────────
export function auraRecipe(ctx) {
  const style = ctx.params.style || 'cloak';
  const e = new SpellEffect(ctx, ctx.params.loopSeconds || 3.6);
  const pal = e.pal;
  const element = ctx.params.element;
  const radius = Math.max(1.4, Math.min(5, e.p.radius || 1.8));
  const field = e.particles({ capacity: 320, texture: element === 'shock' ? sparkTexture() : glowTexture() });
  const smoke = style === 'mist' || style === 'berserk' ? e.particles({ capacity: 140, texture: smokeTexture(), blending: THREE.NormalBlending }) : null;
  const group = e.add(new THREE.Group());
  const plates = [];
  const arcs = [];
  e.sfx(style === 'ward' || style === 'halo' ? 'chime' : style === 'mist' ? 'drain' : 'charge', { element });
  let dome = null;
  if (style === 'ward' || style === 'iron' || style === 'crystal') {
    dome = energyDome(style === 'iron' ? 0xffd28a : pal.mid, { hemisphere: false, opacity: style === 'crystal' ? 0.22 : 0.18 });
    dome.position.y = 1.2; dome.scale.set(1.6, 1.8, 1.6);
    group.add(dome);
  }
  if (style === 'flesh' || style === 'crystal' || style === 'iron') {
    const n = e.n(style === 'iron' ? 16 : 26);
    for (let k = 0; k < n; k++) {
      const geo = style === 'crystal' ? new THREE.OctahedronGeometry(0.18 + e.rnd() * 0.12, 1) : new THREE.BoxGeometry(0.34, 0.08 + e.rnd() * 0.1, 0.24);
      const mat = style === 'crystal' ? glowMaterial(pal.mid, 0.85) : bodyMaterial(element === 'earth' ? 0x6b5a48 : style === 'iron' ? 0x9aa3ad : 0x5b3f22,
        style === 'iron' ? 0x553300 : pal.edge, 0.35, { metalness: style === 'iron' ? 0.9 : 0.1 });
      const m = new THREE.Mesh(geo, mat);
      const a = (k / n) * Math.PI * 2, h = 0.4 + (k % 7) * 0.3;
      const final = new THREE.Vector3(Math.cos(a) * 0.62, h, Math.sin(a) * 0.62);
      const from = final.clone().multiplyScalar(4.5).add(new THREE.Vector3(0, 1.5 + e.rnd() * 2, 0));
      m.lookAt(0, h, 0);
      group.add(m);
      plates.push({ m, from, final, delay: e.rnd() * 0.35 });
    }
  }
  let halo = null;
  if (style === 'halo') {
    halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 24, 144), glowMaterial(pal.core, 1));
    halo.rotation.x = Math.PI / 2; halo.position.y = 2.9;
    group.add(halo, sigilDecal(pal.mid, radius * 2.2, 'star', 0.5));
  }
  const ring = groundRing(pal.mid, 0.9, 1, 0.8);
  ring.scale.setScalar(radius);
  group.add(ring);
  e.tick = (dt, t) => {
    const feet = e.casterFeet();
    group.position.copy(feet);
    const life = bell(t / e.duration, 0.12, 0.25);
    ring.material.opacity = 0.65 * life * (0.7 + Math.sin(t * 6) * 0.3);
    ring.rotation.z += dt;
    if (dome) { dome.rotation.y += dt * 0.6; setGroupOpacity(dome, life); dome.scale.setScalar(1.5 + Math.sin(t * 3) * 0.04); dome.scale.y *= 1.15; }
    if (halo) { halo.rotation.z += dt * 2; halo.material.opacity = life; }
    for (const p of plates) {
      const k = easeOut(clamp01((t - p.delay) / 0.55));
      p.m.position.lerpVectors(p.from, p.final, k);
      p.m.rotation.y += dt * (1 - k) * 8;
      p.m.material.transparent = true; p.m.material.opacity = life;
    }
    // particles by style
    const emit = (count, fn) => { for (let k = 0; k < (e.low ? Math.ceil(count / 2) : count); k++) fn(); };
    if (life > 0.05) {
      if (style === 'cloak') emit(element === 'shock' ? 2 : 6, () => {
        const a = e.rnd() * Math.PI * 2, h = e.rnd() * 2.6, r = 0.7 + e.rnd() * 0.4;
        field.emit({ x: feet.x + Math.cos(a) * r, y: feet.y + h, z: feet.z + Math.sin(a) * r, vx: -Math.sin(a) * 2.5, vy: element === 'fire' ? 2.5 : element === 'frost' ? -0.3 : 0.5, vz: Math.cos(a) * 2.5,
          life: 0.6, size: element === 'frost' ? 0.3 : 0.55, sizeEnd: element === 'fire' ? 0.05 : 0.15, color: e.rnd() > 0.5 ? pal.mid : pal.core, gravity: element === 'fire' ? -2 : 0.4 });
      });
      if (style === 'ward' || style === 'halo' || style === 'iron') emit(2, () => {
        const a = e.rnd() * Math.PI * 2;
        field.emit({ x: feet.x + Math.cos(a) * 1.4, y: feet.y + 0.1, z: feet.z + Math.sin(a) * 1.4, vy: 1.6 + e.rnd(), life: 1.2, size: 0.25, sizeEnd: 0.05, color: pal.core });
      });
      if (style === 'flesh' || style === 'crystal') emit(1, () => {
        const a = e.rnd() * Math.PI * 2;
        field.emit({ x: feet.x + Math.cos(a) * 0.8, y: feet.y + e.rnd() * 2.4, z: feet.z + Math.sin(a) * 0.8, vy: 0.4, life: 0.8, size: 0.3, sizeEnd: 0.02, color: pal.mid });
      });
      if (style === 'mist' && smoke) {
        emit(3, () => { const a = e.rnd() * Math.PI * 2, r = e.rnd() * 1.4;
          smoke.emit({ x: feet.x + Math.cos(a) * r, y: feet.y + e.rnd() * 2.2, z: feet.z + Math.sin(a) * r, vx: -Math.sin(a) * 1.4, vy: 0.6, vz: Math.cos(a) * 1.4, life: 1.1, size: 0.9, sizeEnd: 1.8, color: pal.edge }); });
      }
      if (style === 'berserk') {
        emit(6, () => { const a = e.rnd() * Math.PI * 2, r = 0.5 + e.rnd() * 0.5;
          field.emit({ x: feet.x + Math.cos(a) * r, y: feet.y + e.rnd() * 0.6, z: feet.z + Math.sin(a) * r, vy: 4 + e.rnd() * 3, life: 0.6, size: 0.7, sizeEnd: 0.05, color: e.rnd() > 0.5 ? 0xff5a1f : pal.mid, gravity: -1 }); });
        if (smoke && e.rnd() > 0.6) smoke.emit({ x: feet.x, y: feet.y + 0.3, z: feet.z, vx: (e.rnd() - 0.5) * 2, vy: 0.8, vz: (e.rnd() - 0.5) * 2, life: 1, size: 1, sizeEnd: 2.5, color: 0x3a1a0a });
      }
    }
    if (style === 'cloak' && element === 'shock' && e.rnd() > 0.82 && life > 0.2) {
      const b = new LightningBolt(e.root, { hex: pal.mid, width: 0.1, segments: 7 });
      const a = e.rnd() * Math.PI * 2;
      const nearTargets = e.within(feet, radius);
      const end = nearTargets.length ? e.chestOf(nearTargets[0]) : feet.clone().add(new THREE.Vector3(Math.cos(a) * radius, 0.3 + e.rnd(), Math.sin(a) * radius));
      b.aim(feet.clone().add(new THREE.Vector3(0, 1.2 + e.rnd(), 0)), end, 0.5);
      arcs.push({ b, life: 0.12 });
    }
    for (let i = arcs.length - 1; i >= 0; i--) { const a = arcs[i]; a.life -= dt; a.b.update(ctx.camera, clamp01(a.life / 0.12)); if (a.life <= 0) { a.b.dispose(); arcs.splice(i, 1); } }
    if (style === 'mist') e.fx.casterOpacity?.(1 - 0.85 * life);
  };
  // aura ticks against nearby targets (viewer numbers; the world ticks its own aura from the buff)
  if (ctx.params.auraTicks) {
    const every = ctx.params.auraInterval || 1;
    for (let tt = 0.6; tt < e.duration - 0.3; tt += every) e.at(tt, () => { for (const i of e.within(e.casterFeet(), radius + 1)) { e.impact(i, e.chestOf(i), { aura: true }); e.burst(field, e.chestOf(i), { count: 10, speed: 3, size: 0.3 }); } });
  }
  e.parts.push({ update() {}, dispose: () => { arcs.forEach(a => a.b.dispose()); e.fx.casterOpacity?.(1); } });
  return e;
}

export function healRecipe(ctx) {
  const grand = !!ctx.params.grand;
  const hot = !!ctx.params.hot;
  const e = new SpellEffect(ctx, grand ? 2.6 : hot ? 3.4 : 2);
  const pal = e.pal;
  const motes = e.particles({ capacity: 300 });
  const leaves = hot ? e.particles({ capacity: 160, texture: sparkTexture() }) : null;
  const group = e.add(new THREE.Group());
  const rings = [0, 1, 2].map((i) => { const r = groundRing(i ? pal.mid : pal.core, 0.9, 1, 0.8); r.position.y = 0.1 + i * 0.6; group.add(r); return r; });
  const sigil = sigilDecal(pal.mid, grand ? 5 : 3.4, grand ? 'star' : 'circle', 0.8);
  sigil.position.y = 0.09; group.add(sigil);
  const column = grand ? lightColumn(pal.mid, 1, 10, 0) : null;
  if (column) group.add(column);
  e.sfx('heal', { grand });
  e.at(grand ? 0.5 : 0.25, () => { e.flash(grand ? 2.2 : 1.2, e.casterFeet().add(new THREE.Vector3(0, 1.4, 0))); e.impact('self', e.casterFeet()); });
  if (hot) for (let tt = 0.8; tt < e.duration - 0.4; tt += 0.7) e.at(tt, () => e.impact('self', e.casterFeet(), { hot: true }));
  e.tick = (dt, t) => {
    const feet = e.casterFeet();
    group.position.copy(feet);
    const life = bell(t / e.duration, 0.1, 0.35);
    rings.forEach((r, i) => { r.scale.setScalar((1.2 + i * 0.25) * (1 + Math.sin(t * 3 + i) * 0.06)); r.material.opacity = 0.75 * life; r.position.y = 0.1 + ((t * 0.9 + i * 0.6) % 2.4); });
    sigil.rotation.z += dt * 1.2; sigil.material.opacity = 0.75 * life;
    if (column) { const k = bell((t - 0.3) / 1.8, 0.1, 0.5); column.material.opacity = 0.42 * k; column.scale.set(1 + Math.sin(t * 20) * 0.04, 1, 1); column.material.map.offset.y -= dt; }
    if (life > 0.05) for (let k = 0; k < (e.low ? 2 : 6); k++) {
      const a = e.rnd() * Math.PI * 2, r = 0.3 + e.rnd() * 1.1;
      motes.emit({ x: feet.x + Math.cos(a) * r, y: feet.y + e.rnd() * 0.5, z: feet.z + Math.sin(a) * r, vx: -Math.sin(a) * 0.4, vy: 1.6 + e.rnd() * 2, vz: Math.cos(a) * 0.4,
        life: 1.2, size: 0.3, sizeEnd: 0.05, color: e.rnd() > 0.5 ? pal.core : pal.mid, gravity: -0.3 });
    }
    if (leaves && life > 0.1) {
      const a = t * 5, h = (t * 1.3) % 2.6;
      for (let s = 0; s < 2; s++) leaves.emit({ x: feet.x + Math.cos(a + s * Math.PI) * 0.75, y: feet.y + h, z: feet.z + Math.sin(a + s * Math.PI) * 0.75, vy: 0.3, life: 0.9, size: 0.32, sizeEnd: 0.05, color: s ? pal.mid : pal.core });
    }
  };
  return e;
}

export function sanctuaryRecipe(ctx) {
  const e = new SpellEffect(ctx, 4);
  const pal = e.pal;
  const radius = e.p.radius || 7;
  const center = e.casterFeet();
  const sig = e.add(sigilDecal(pal.mid, radius * 2.1, 'star', 0));
  sig.position.set(center.x, center.y + 0.08, center.z);
  const pillars = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const col = e.add(lightColumn(pal.mid, 0.22, 5.5, 0));
    col.position.set(center.x + Math.cos(a) * radius * 0.92, center.y, center.z + Math.sin(a) * radius * 0.92);
    pillars.push(col);
  }
  const motes = e.particles({ capacity: 260 });
  const sparks = e.particles({ capacity: 120, texture: sparkTexture() });
  e.sfx('chime', { seconds: 3 });
  e.at(0.4, () => { e.flash(2, center); e.ring(center, { radius: radius * 1.05, life: 0.8 }); e.impact('self', center); });
  for (let tt = 1; tt < 3.6; tt += 0.8) e.at(tt, () => {
    for (const i of e.within(center, radius)) { e.impact(i, e.chestOf(i), { aura: true }); e.burst(sparks, e.chestOf(i), { count: 14, speed: 4, size: 0.35 }); }
    e.impact('self', center, { hot: true });
  });
  e.tick = (dt, t) => {
    const life = bell(t / e.duration, 0.1, 0.25);
    sig.material.opacity = 0.55 * life; sig.rotation.z += dt * 0.5;
    pillars.forEach((p, i) => { p.material.opacity = 0.38 * life * (0.75 + 0.25 * Math.sin(t * 4 + i)); p.material.map.offset.y -= dt * 0.8; });
    if (life > 0.1) for (let k = 0; k < (e.low ? 2 : 5); k++) {
      const a = e.rnd() * Math.PI * 2, r = Math.sqrt(e.rnd()) * radius;
      motes.emit({ x: center.x + Math.cos(a) * r, y: center.y + 0.1, z: center.z + Math.sin(a) * r, vy: 1 + e.rnd() * 1.6, life: 1.6, size: 0.26, sizeEnd: 0.05, color: e.rnd() > 0.5 ? pal.core : pal.mid });
    }
  };
  return e;
}

export function pulseRecipe(ctx) {
  const e = new SpellEffect(ctx, 3);
  const pal = e.pal;
  const center = e.casterFeet();
  const beacons = [];
  e.sfx('pulse');
  for (let k = 0; k < 3; k++) e.at(0.1 + k * 0.35, () => e.ring(center, { radius: Math.min(12, (e.p.radius || 30) * 0.5), life: 1.4, width: 0.05, opacity: 0.55 }));
  e.at(0.7, () => {
    for (let i = 0; i < e.targetCount(); i++) {
      const col = e.add(lightColumn(pal.mid, 0.35, 6, 0));
      col.position.copy(e.feetOf(i));
      const heart = e.add(glowSprite(pal.core, 0.9, 0));
      heart.position.copy(e.chestOf(i));
      beacons.push({ col, heart, born: e.t + i * 0.1 });
    }
  });
  e.tick = (dt, t) => {
    for (const b of beacons) {
      const k = bell((t - b.born) / 2.1, 0.1, 0.4);
      b.col.material.opacity = 0.45 * k; b.col.material.map.offset.y -= dt;
      b.heart.material.opacity = k * (0.6 + 0.4 * Math.sin(t * 9));
    }
  };
  return e;
}

// ─── Telekinesis, control, bound weapons, summons ────────────────────────
export function telekinesisRecipe(ctx) {
  const stones = Math.max(1, ctx.params.hits || 3);
  const e = new SpellEffect(ctx, 1.6 + stones * 0.3);
  const pal = e.pal;
  const dust = e.particles({ capacity: 200, texture: smokeTexture(), blending: THREE.NormalBlending });
  const glints = e.particles({ capacity: 160 });
  const rocks = [];
  const feet = e.casterFeet();
  e.sfx('rumble', { seconds: 0.6 });
  for (let k = 0; k < stones; k++) {
    const a = (k / stones) * Math.PI * 2;
    const m = e.add(new THREE.Group());
    m.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 + e.rnd() * 0.15, 1), bodyMaterial(0x6d5a48, pal.edge, 0.25)));
    m.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 1), glowMaterial(pal.mid, 0.12, { wireframe: true })));
    const ground = feet.clone().add(new THREE.Vector3(Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8));
    m.position.copy(ground);
    rocks.push({ m, ground, a, thrown: false, from: null, to: null, born: 0.6 + k * 0.3 });
    for (let j = 0; j < e.n(8); j++) dust.emit({ x: ground.x, y: ground.y + 0.2, z: ground.z, vx: (e.rnd() - 0.5) * 2, vy: 0.8 + e.rnd(), vz: (e.rnd() - 0.5) * 2, life: 1, size: 0.6, sizeEnd: 1.6, color: 0x5a4a3a });
  }
  e.tick = (dt, t) => {
    const center = e.casterFeet();
    rocks.forEach((r, k) => {
      if (!r.thrown && t < r.born) {
        const lift = easeOut(clamp01(t / 0.45));
        const orbit = r.a + t * 2.2;
        r.m.position.set(center.x + Math.cos(orbit) * 1.6, center.y + 0.3 + lift * (2.2 + Math.sin(t * 3 + k) * 0.2), center.z + Math.sin(orbit) * 1.6);
        r.m.rotation.x += dt * 2; r.m.rotation.y += dt * 3;
        if (e.rnd() > 0.7) glints.emit({ x: r.m.position.x, y: r.m.position.y, z: r.m.position.z, vy: -0.3, life: 0.4, size: 0.25, color: pal.mid });
      } else if (!r.thrown) {
        r.thrown = true;
        r.from = r.m.position.clone();
        r.to = e.targetCount() ? e.chestOf(0) : e.fallbackPoint().add(new THREE.Vector3(0, 1.3, 0));
        r.t0 = t;
        r.flight = Math.max(0.2, Math.min(0.7, r.from.distanceTo(r.to) / 24));
        e.duration = Math.max(e.duration, t + r.flight + 0.6);
        r.trail = e.ribbon({ points: 14, width: 0.35, hex: pal.mid, opacity: 0.8 });
        e.sfx('whoosh', { pitch: 0.8 + k * 0.1 });
      } else if (r.m.visible) {
        if (e.targetCount()) r.to = e.chestOf(0); // the stone lands where the target is now
        const kk = clamp01((t - r.t0) / r.flight);
        r.m.position.lerpVectors(r.from, r.to, kk); r.m.position.y += Math.sin(Math.PI * kk) * 1.2;
        r.trail.push(r.m.position);
        r.m.rotation.x += dt * 12;
        if (kk >= 1) {
          r.m.visible = false;
          e.burst(glints, r.to, { count: 26, speed: 6, size: 0.35 });
          for (let j = 0; j < e.n(10); j++) dust.emit({ x: r.to.x, y: r.to.y, z: r.to.z, vx: (e.rnd() - 0.5) * 4, vy: e.rnd() * 3, vz: (e.rnd() - 0.5) * 4, life: 1, size: 0.6, sizeEnd: 1.8, color: 0x5a4a3a });
          e.flash(1, r.to); e.shake(0.3); e.sfx('impact', { element: 'earth' });
          if (e.targetCount()) e.impact(0, r.to);
          for (const i of (e.p.radius ? e.within(e.feetOf(0), e.p.radius) : []).filter(i => i !== 0)) e.impact(i, e.chestOf(i));
        }
      }
    });
  };
  return e;
}

export function controlRecipe(ctx) {
  const style = ctx.params.style || 'chains';
  const e = new SpellEffect(ctx, style === 'calm' ? 3 : 2.6);
  const pal = e.pal;
  const field = e.particles({ capacity: 320, texture: style === 'flash' ? sparkTexture() : glowTexture() });
  const smoke = style === 'dread' || style === 'twist' ? e.particles({ capacity: 140, texture: smokeTexture(), blending: THREE.NormalBlending }) : null;
  const objects = [];
  const radius = e.p.radius || 6;
  if (style === 'chains') {
    e.sfx('chains');
    const target = e.targetCount() ? 0 : null;
    const center = target == null ? e.fallbackPoint() : e.feetOf(target);
    const glyph = e.add(sigilDecal(pal.mid, 2.6, 'square', 0));
    glyph.rotation.x = 0; glyph.position.copy(center).add(new THREE.Vector3(0, 3.4, 0));
    const ground = e.add(sigilDecal(pal.mid, 3.2, 'square', 0));
    ground.position.copy(center).setY(center.y + 0.08);
    const chainLinks = [];
    for (let c = 0; c < 4; c++) {
      const g = e.add(new THREE.Group());
      for (let l = 0; l < 9; l++) {
        const link = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 18, 36), glowMaterial(l % 2 ? pal.core : pal.mid, 0.95));
        link.position.y = l * 0.24; link.rotation.y = l % 2 ? Math.PI / 2 : 0;
        g.add(link);
      }
      chainLinks.push(g);
    }
    const victims = target == null ? [] : [target, ...(e.p.radius ? e.within(center, e.p.radius).filter(i => i !== target) : [])];
    e.at(0.75, () => { e.flash(2, center); e.shake(0.4); e.sfx('impact', { element: 'arcane' }); for (const i of victims) { e.impact(i, e.chestOf(i)); e.burst(field, e.chestOf(i), { count: 30, speed: 5, size: 0.35 }); } });
    e.tick = (dt, t) => {
      const life = bell(t / e.duration, 0.08, 0.3);
      glyph.material.opacity = 0.9 * life; glyph.lookAt(ctx.camera?.position || new THREE.Vector3(0, 8, 20)); glyph.rotateZ(t);
      ground.material.opacity = 0.8 * life; ground.rotation.z -= dt * 1.5;
      chainLinks.forEach((g, c) => {
        const a = (c / 4) * Math.PI * 2 + t * 0.4;
        const k = easeOut(clamp01((t - 0.15) / 0.6));
        const anchor = center.clone().add(new THREE.Vector3(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2));
        g.position.lerpVectors(anchor, center.clone().add(new THREE.Vector3(Math.cos(a) * 0.55, 0.2, Math.sin(a) * 0.55)), k);
        g.lookAt(center.clone().add(new THREE.Vector3(0, 1.6, 0))); g.rotateX(Math.PI / 2);
        setGroupOpacity(g, life);
      });
    };
  } else if (style === 'flash') {
    e.sfx('flash');
    e.at(0.12, () => {
      const p = e.hand().addScaledVector(e.aimDir(), 1.2);
      e.sphereFlash(p, { radius: 2.8, hex: 0xffffff, life: 0.4 });
      e.fx.screen?.('rgba(255,255,255,0.85)', 0.6);
      for (let k = 0; k < e.n(80); k++) {
        const hue = new THREE.Color().setHSL(e.rnd(), 0.9, 0.65);
        const dir = e.aimDir().clone().add(new THREE.Vector3((e.rnd() - 0.5) * 1.4, (e.rnd() - 0.3) * 0.8, (e.rnd() - 0.5) * 1.4)).normalize();
        const sp = 6 + e.rnd() * 9;
        field.emit({ x: p.x, y: p.y, z: p.z, vx: dir.x * sp, vy: dir.y * sp, vz: dir.z * sp, life: 0.6, size: 0.45, sizeEnd: 0.05, color: hue, drag: 2 });
      }
      for (const i of e.inCone(e.p.range || 7, 0.8)) e.impact(i, e.chestOf(i));
    });
  } else if (style === 'dread' || style === 'calm' || style === 'twist') {
    const center = style === 'twist' && e.targetCount() ? e.feetOf(0) : e.casterFeet();
    e.sfx(style === 'calm' ? 'chime' : 'dread');
    const sig = e.add(sigilDecal(pal.mid, radius * 2, style === 'twist' ? 'swirl' : 'circle', 0));
    sig.position.copy(center).setY(center.y + 0.08);
    const spirals = [];
    if (style === 'twist') for (let k = 0; k < 3; k++) {
      const torus = e.add(new THREE.Mesh(new THREE.TorusGeometry(radius * (0.35 + k * 0.2), 0.06, 18, 192), glowMaterial(k % 2 ? pal.mid : pal.edge, 0)));
      torus.position.copy(center).setY(center.y + 1 + k * 0.6); torus.rotation.x = Math.PI / 2;
      spirals.push(torus);
    }
    e.at(0.5, () => {
      e.ring(center, { radius, life: 0.8 });
      e.flash(1.6, center);
      if (style !== 'calm') for (const i of e.within(center, radius)) { e.impact(i, e.chestOf(i)); }
      for (const i of e.within(center, radius)) {
        const glyph = e.add(glowSprite(style === 'calm' ? 0xffd6f5 : pal.mid, 0.9, 0));
        glyph.position.copy(e.chestOf(i)).add(new THREE.Vector3(0, 1.4, 0));
        objects.push({ glyph, i });
      }
    });
    e.tick = (dt, t) => {
      const life = bell(t / e.duration, 0.1, 0.3);
      sig.material.opacity = 0.42 * life; sig.rotation.z += dt * (style === 'twist' ? 3 : 0.8);
      spirals.forEach((s, k) => { s.rotation.z += dt * (k % 2 ? -3 : 3); s.material.opacity = 0.8 * life; s.scale.setScalar(1 + Math.sin(t * 4 + k) * 0.1); });
      objects.forEach((o) => { o.glyph.material.opacity = life * (0.6 + 0.4 * Math.sin(t * 8)); o.glyph.position.y += Math.sin(t * 3) * 0.004; });
      if (life > 0.1) for (let k = 0; k < (e.low ? 2 : 5); k++) {
        const a = e.rnd() * Math.PI * 2;
        if (style === 'calm') field.emit({ x: center.x + Math.cos(a) * 0.5, y: center.y + 1.6, z: center.z + Math.sin(a) * 0.5, vx: Math.cos(a) * 3, vy: 0.6, vz: Math.sin(a) * 3, life: 1.4, size: 0.32, sizeEnd: 0.1, color: e.rnd() > 0.5 ? 0xffd6f5 : pal.core, drag: 0.6 });
        else if (smoke) smoke.emit({ x: center.x + Math.cos(a) * radius * 0.2, y: center.y + 0.5, z: center.z + Math.sin(a) * radius * 0.2, vx: Math.cos(a) * radius * 0.9, vy: 0.4, vz: Math.sin(a) * radius * 0.9, life: 1, size: 1, sizeEnd: 2.4, color: style === 'twist' ? 0x3a1a4a : 0x150a1c, drag: 0.7 });
        if (style !== 'calm') field.emit({ x: center.x + Math.cos(a) * radius * 0.3, y: center.y + 1 + e.rnd() * 1.5, z: center.z + Math.sin(a) * radius * 0.3, vx: Math.cos(a) * 5, vy: 0.5, vz: Math.sin(a) * 5, life: 0.8, size: 0.4, sizeEnd: 0.05, color: e.rnd() > 0.5 ? pal.mid : pal.edge, drag: 0.5 });
      }
    };
  }
  return e;
}

export function boundRecipe(ctx) {
  const style = ctx.params.style || 'blade';
  const hits = Math.max(1, ctx.params.hits || 3);
  const e = new SpellEffect(ctx, style === 'bow' ? 1.8 + hits * 0.16 : 1.4 + hits * 0.25);
  const pal = e.pal;
  const sparks = e.particles({ capacity: 220, texture: sparkTexture() });
  const motes = e.particles({ capacity: 140 });
  e.sfx('summon', { element: 'arcane' });
  if (style === 'bow') {
    const bow = e.add(new THREE.Group());
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.4, 0.3), new THREE.Vector3(0, 0.75, -0.4), new THREE.Vector3(0, 0, -0.6), new THREE.Vector3(0, -0.75, -0.4), new THREE.Vector3(0, -1.4, 0.3)]);
    bow.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 54, 0.06, 15, false), glowMaterial(pal.mid, 0.95)));
    bow.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.8, 4, 3), glowMaterial(pal.core, 0.9)));
    bow.children[1].position.z = 0.3;
    for (let h = 0; h < hits; h++) {
      e.at(0.55 + h * 0.16, () => {
        const from = e.hand().addScaledVector(e.aimDir(), 0.8);
        const target = e.targetCount() ? h % e.targetCount() === 0 || !e.p.radius ? 0 : h % e.targetCount() : null;
        const to = target == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.3, 0)) : e.chestOf(target).add(new THREE.Vector3((e.rnd() - 0.5) * 0.6, (e.rnd() - 0.5) * 0.6, 0));
        const arrow = e.add(buildArrow(pal, 0.75));
        const trail = e.ribbon({ points: 16, width: 0.18, hex: pal.mid });
        e.sfx('bow');
        e.parts.push(flyer(e, { from, to, time: Math.max(0.2, from.distanceTo(to) / 34), maxTime: 0.8, arc: 0.6, mesh: arrow, trail,
          follow: target == null ? null : () => e.chestOf(target),
          onArrive: (p) => { arrow.visible = false; e.burst(sparks, p, { count: 22, speed: 6, size: 0.3 }); e.ring(p.clone().setY((target == null ? e.fallbackPoint().y : e.feetOf(target).y) + 0.1), { radius: 1.2, life: 0.3 }); e.sfx('impact', { element: 'arcane' }); if (target != null) e.impact(target, p); } }));
      });
    }
    e.tick = (dt, t) => {
      const life = bell(t / (0.75 + hits * 0.16), 0.2, 0.3);
      bow.position.copy(e.hand()).addScaledVector(e.aimDir(), 0.9);
      bow.lookAt(bow.position.clone().add(new THREE.Vector3().crossVectors(e.aimDir(), UP)));
      setGroupOpacity(bow, life);
      if (life > 0.1 && e.rnd() > 0.5) motes.emit({ x: bow.position.x, y: bow.position.y + (e.rnd() - 0.5) * 2.6, z: bow.position.z, vy: 0.6, life: 0.6, size: 0.22, color: pal.core });
    };
  } else {
    const blade = e.add(buildSword(pal, 0.7));
    const trail = e.ribbon({ points: 20, width: 0.4, hex: pal.mid, opacity: 0.85 });
    const slashes = [];
    const target = e.targetCount() ? 0 : null;
    for (let h = 0; h < hits; h++) {
      e.at(0.7 + h * 0.25, () => {
        const c = target == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.4, 0)) : e.chestOf(target);
        const s = e.add(crescentSlash(pal, { radius: 1.4, width: 0.4 }));
        s.position.copy(c); s.lookAt(ctx.camera?.position || c.clone().add(new THREE.Vector3(0, 0, 10)));
        s.rotateZ(h * 2.1 + e.rnd());
        slashes.push({ s, born: e.t });
        e.burst(sparks, c, { count: 20, speed: 6, size: 0.28 });
        e.sfx('slash', { pitch: 1 + h * 0.12 }); e.flash(1, c);
        if (target != null) e.impact(target, c);
      });
    }
    e.tick = (dt, t) => {
      const c = target == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.4, 0)) : e.chestOf(target);
      let pos;
      if (t < 0.45) { pos = e.casterFeet().add(new THREE.Vector3(0, 2.2 + Math.sin(t * 10) * 0.1, 0)).addScaledVector(new THREE.Vector3().crossVectors(e.aimDir(), UP), 1.1); blade.scale.setScalar(0.1 + easeOut(t / 0.45) * 0.6); }
      else if (t < 0.7) { const start = e.casterFeet().add(new THREE.Vector3(0, 2.2, 0)).addScaledVector(new THREE.Vector3().crossVectors(e.aimDir(), UP), 1.1); pos = new THREE.Vector3().lerpVectors(start, c, easeInOut((t - 0.45) / 0.25)); }
      else { const a = (t - 0.7) * 14; pos = c.clone().add(new THREE.Vector3(Math.cos(a) * 1.3, Math.sin(a * 0.5) * 0.6, Math.sin(a) * 1.3)); }
      blade.position.copy(pos);
      blade.lookAt(t < 0.7 ? c : pos.clone().add(new THREE.Vector3(-Math.sin((t - 0.7) * 14), 0, Math.cos((t - 0.7) * 14))));
      setGroupOpacity(blade, bell(t / e.duration, 0.1, 0.2));
      trail.push(pos);
      for (const s of slashes) { const k = clamp01((e.t - s.born) / 0.4); s.s.scale.setScalar(0.6 + k * 0.7); setGroupOpacity(s.s, 1 - k); s.s.visible = k < 1; }
    };
  }
  return e;
}

function buildCreature(kind, pal) {
  if (kind === 'fox' || kind === 'wolf') { const rig = buildBeast(pal, { kind }); return { root: rig.root, rig, height: 1.8 }; }
  const root = new THREE.Group();
  if (kind === 'sentinel') {
    const core = spiritMesh(new THREE.OctahedronGeometry(0.55, 1), pal); core.position.y = 2.2; core.scale.set(1, 1.5, 1);
    const head = spiritMesh(new THREE.OctahedronGeometry(0.35, 1), pal); head.position.y = 3.2;
    root.add(core, head, glowSprite(pal.mid, 4, 0.6));
    root.children[2].position.y = 2.4;
    const shards = [];
    for (let k = 0; k < 8; k++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.7, 4, 3), glowMaterial(k % 2 ? pal.mid : pal.core, 0.9)); root.add(s); shards.push(s); }
    return { root, shards, height: 3.4, hover: true };
  }
  if (kind === 'golem') {
    const mat = bodyMaterial(0x9fd8f0, pal.mid, 0.25, { transparent: true, opacity: 0.92 });
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 1), mat); torso.position.y = 2.6; torso.scale.set(1.2, 1, 0.9);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), mat); head.position.y = 3.8;
    const armL = new THREE.Group(), armR = new THREE.Group();
    armL.position.set(-1.45, 3, 0); armR.position.set(1.45, 3, 0);
    for (const arm of [armL, armR]) { const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6, 1), mat); fist.position.y = -1.3; const limb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.5), mat); limb.position.y = -0.6; arm.add(limb, fist); }
    const legs = [-0.6, 0.6].map(x => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), mat); l.position.set(x, 0.8, 0); return l; });
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.1), glowMaterial(pal.core, 1)); eyes.position.set(0, 3.85, 0.38);
    root.add(torso, head, armL, armR, ...legs, eyes);
    return { root, arms: [armL, armR], height: 4.2 };
  }
  // colossus: a towering storm spirit: broad shoulders, hanging arms, a body that thins into a mist tail
  const chest = spiritMesh(new THREE.CylinderGeometry(1.55, 0.95, 2.6, 7, 3), pal, { inner: 0.5, rim: 0.6 }); chest.position.y = 4.9;
  const tail = spiritMesh(new THREE.ConeGeometry(0.95, 3.2, 7, 3), pal, { inner: 0.3, rim: 0.45 }); tail.position.y = 2.2; tail.rotation.x = Math.PI;
  const head = spiritMesh(new THREE.OctahedronGeometry(0.62, 1), pal, { inner: 0.5, rim: 0.7 }); head.position.y = 6.85;
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Group(); arm.position.set(side * 1.85, 5.85, 0);
    const shoulder = spiritMesh(new THREE.OctahedronGeometry(0.6, 1), pal, { inner: 0.5, rim: 0.65 });
    const upper = spiritMesh(new THREE.CylinderGeometry(0.34, 0.26, 1.7, 6, 3), pal, { inner: 0.45, rim: 0.6 }); upper.position.y = -1.05;
    const fist = spiritMesh(new THREE.OctahedronGeometry(0.42, 1), pal, { inner: 0.5, rim: 0.75 }); fist.position.y = -2.15;
    arm.add(shoulder, upper, fist); arm.rotation.z = side * 0.18;
    return arm;
  });
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.06, 18, 96), glowMaterial(pal.core, 0.9)); crown.position.y = 7.45; crown.rotation.x = Math.PI / 2;
  const aura = glowSprite(pal.mid, 8, 0.28); aura.position.y = 5;
  root.add(chest, tail, head, ...arms, crown, aura);
  return { root, crown, arms, height: 8, hover: true };
}

export function summonRecipe(ctx) {
  const kind = ctx.params.creature || 'fox';
  const e = new SpellEffect(ctx, ctx.params.loopSeconds || 5.2);
  const pal = e.pal;
  const motes = e.particles({ capacity: 260 });
  const sparks = e.particles({ capacity: 200, texture: sparkTexture() });
  const fwd = e.forward();
  const side = new THREE.Vector3().crossVectors(fwd, UP);
  const spot = e.casterFeet().addScaledVector(side, kind === 'colossus' ? -2.5 : -2.2).addScaledVector(fwd, kind === 'colossus' ? -2.5 : 1);
  const circle = e.add(sigilDecal(pal.mid, kind === 'colossus' ? 7 : 4, 'star', 0));
  circle.position.copy(spot).setY(spot.y + 0.08);
  const creature = buildCreature(kind, pal);
  creature.root.position.copy(spot);
  creature.root.lookAt(spot.clone().add(fwd));
  creature.root.scale.setScalar(0.01);
  e.add(creature.root);
  const bolts = [];
  e.sfx('summon', { element: ctx.params.element });
  const every = Math.max(0.5, Math.min(1.6, ctx.params.every || 1.2));
  for (let tt = 1.4; tt < e.duration - 0.8; tt += every) e.at(tt, () => {
    const targets = e.targetCount() ? [...Array(e.targetCount()).keys()].sort((a, b) => e.feetOf(a).distanceTo(creature.root.position) - e.feetOf(b).distanceTo(creature.root.position)) : [];
    const i = targets.length ? targets[0] : null;
    const to = i == null ? creature.root.position.clone().addScaledVector(fwd, 6).setY(1.2) : e.chestOf(i);
    const from = creature.root.position.clone().add(new THREE.Vector3(0, creature.height * 0.7, 0));
    if (kind === 'fox' || kind === 'wolf') {
      creature.lunge = { from: creature.root.position.clone(), to: (i == null ? to : e.feetOf(i)).clone().addScaledVector(fwd, -1), born: e.t };
      e.at(e.t + 0.22, () => { e.burst(sparks, to, { count: 22, speed: 5, size: 0.3 }); e.sfx('bite'); if (i != null) e.impact(i, to); });
    } else if (kind === 'sentinel') {
      const orb = e.add(new THREE.Group()); orb.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 2), glowMaterial(pal.core, 1)), glowSprite(pal.mid, 1.6, 0.9));
      const trail = e.ribbon({ points: 14, width: 0.3, hex: pal.mid });
      e.parts.push(flyer(e, { from, to, time: Math.max(0.2, from.distanceTo(to) / 24), maxTime: 0.9, arc: 0.8, mesh: orb, trail,
        follow: i == null ? null : () => e.chestOf(i),
        onArrive: (p) => { orb.visible = false; e.burst(sparks, p, { count: 30, speed: 6, size: 0.4 }); e.sphereFlash(p, { radius: 1.2 }); e.sfx('impact', { element: 'fire' }); if (i != null) e.impact(i, p); for (const j of (ctx.params.radius ? e.within(p, ctx.params.radius) : []).filter(j => j !== i)) e.impact(j, e.chestOf(j)); } }));
      e.sfx('whoosh');
    } else if (kind === 'golem') {
      creature.slam = e.t;
      e.at(e.t + 0.35, () => {
        const c = creature.root.position.clone().addScaledVector(fwd, 1.5);
        e.ring(c, { radius: ctx.params.radius || 4, life: 0.5 });
        e.burst(sparks, c.clone().setY(c.y + 0.3), { count: 40, speed: 7, size: 0.35, gravity: 9 });
        e.shake(0.5); e.flash(1.4, c); e.sfx('impact', { element: 'earth' });
        const hitList = e.within(c, (ctx.params.radius || 4) + 2.5);
        for (const j of hitList) e.impact(j, e.chestOf(j));
      });
    } else {
      const chain = Math.max(1, (ctx.params.chain || 0) + 1);
      let fromP = from.clone().setY(from.y + 2);
      targets.slice(0, chain).forEach((j, k) => e.at(e.t + k * 0.1, () => {
        const end = e.chestOf(j);
        const b = new LightningBolt(e.root, { hex: pal.mid, width: 0.3, segments: 14 }); b.aim(fromP, end, 1.2);
        bolts.push({ b, life: 0.25, a: fromP.clone(), z: end.clone() });
        e.burst(sparks, end, { count: 26, speed: 7, size: 0.3 }); e.flash(2, end); e.sfx(k ? 'zap' : 'thunder');
        e.impact(j, end); fromP = end;
      }));
      if (!targets.length) { const b = new LightningBolt(e.root, { hex: pal.mid, width: 0.3, segments: 14 }); b.aim(fromP, to, 1.2); bolts.push({ b, life: 0.25, a: fromP.clone(), z: to.clone() }); }
    }
  });
  e.tick = (dt, t) => {
    const form = easeOut(clamp01((t - 0.2) / 0.9));
    const fade = clamp01((e.duration - t) / 0.6);
    circle.material.opacity = 0.85 * bell(t / 1.6, 0.15, 0.4);
    circle.rotation.z += dt * 2;
    creature.root.scale.setScalar(Math.max(0.01, form) * (kind === 'colossus' ? 0.9 : 1));
    setGroupOpacity(creature.root, fade);
    if (creature.rig) {
      let speed = 0;
      if (creature.lunge) {
        const k = clamp01((t - creature.lunge.born) / 0.5);
        const p = k < 0.5 ? new THREE.Vector3().lerpVectors(creature.lunge.from, creature.lunge.to, easeOut(k * 2)) : new THREE.Vector3().lerpVectors(creature.lunge.to, spot, easeInOut((k - 0.5) * 2));
        creature.root.position.copy(p); speed = 8 * (1 - Math.abs(k - 0.5) * 2) + 1;
        creature.root.lookAt(k < 0.5 ? creature.lunge.to : spot);
        if (k >= 1) { creature.lunge = null; creature.root.lookAt(spot.clone().add(fwd)); }
      }
      animateBeast(creature.rig, t, speed);
    }
    if (creature.hover) creature.root.position.y = spot.y + Math.sin(t * 2) * 0.2 + (kind === 'colossus' ? 0.5 : 0);
    if (creature.shards) creature.shards.forEach((s, k) => { const a = t * 2.5 + (k / 8) * Math.PI * 2; s.position.set(Math.cos(a) * 1.1, 2.3 + Math.sin(a * 2) * 0.5, Math.sin(a) * 1.1); s.rotation.z = a; });
    if (creature.crown) creature.crown.rotation.z += dt * 2;
    if (creature.arms) {
      const slamK = creature.slam != null ? clamp01((t - creature.slam) / 0.55) : 1;
      const raise = slamK < 0.6 ? Math.sin((slamK / 0.6) * Math.PI / 2) : 1 - (slamK - 0.6) / 0.4;
      creature.arms.forEach((arm) => { arm.rotation.x = -raise * 2.6; });
    }
    if (form < 1 || e.rnd() > 0.7) {
      const a = e.rnd() * Math.PI * 2, r = 0.4 + e.rnd() * (kind === 'colossus' ? 3 : 1.4);
      motes.emit({ x: spot.x + Math.cos(a) * r, y: spot.y + e.rnd() * creature.height * form, z: spot.z + Math.sin(a) * r, vx: -Math.sin(a), vy: 1.2, vz: Math.cos(a), life: 0.9, size: 0.3, sizeEnd: 0.05, color: e.rnd() > 0.5 ? pal.mid : pal.core });
    }
    for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.life -= dt; if (Math.floor(b.life * 40) % 2 === 0) b.b.aim(b.a, b.z, 1.2); b.b.update(ctx.camera, clamp01(b.life / 0.25)); if (b.life <= 0) { b.b.dispose(); bolts.splice(i, 1); } }
  };
  e.parts.push({ update() {}, dispose: () => bolts.forEach(b => b.b.dispose()) });
  return e;
}

export function soulRecipe(ctx) {
  const e = new SpellEffect(ctx, 2.6);
  const pal = e.pal;
  const target = e.targetCount() ? 0 : null;
  const tether = e.ribbon({ points: 24, width: 0.18, hex: pal.mid, taper: false, opacity: 0.9 });
  const motes = e.particles({ capacity: 200 });
  const mark = e.add(sigilDecal(pal.mid, 2.2, 'star', 0));
  const wisp = e.add(glowSprite(pal.core, 0.8, 0));
  e.sfx('soul');
  e.at(0.35, () => { if (target != null) e.impact(target, e.chestOf(target)); e.flash(1.4, target == null ? null : e.chestOf(target)); });
  e.tick = (dt, t) => {
    const end = target == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.4, 0)) : e.chestOf(target);
    const start = e.hand();
    const k = clamp01(t / 0.35);
    const pts = [];
    for (let i = 0; i < 24; i++) { const u = (i / 23) * k; const p = new THREE.Vector3().lerpVectors(start, end, u); p.y += Math.sin(u * Math.PI) * 0.8 + Math.sin(u * 20 - t * 12) * 0.08; pts.push(p); }
    tether.setPoints(pts);
    tether.brightness = bell(t / 1.6, 0.1, 0.4);
    mark.position.copy(target == null ? e.fallbackPoint() : e.feetOf(target)).setY((target == null ? e.fallbackPoint().y : e.feetOf(target).y) + 0.08);
    mark.material.opacity = 0.85 * bell(t / e.duration, 0.15, 0.3); mark.rotation.z += dt * 2;
    // the soul is drawn out and flies to the caster
    const w = clamp01((t - 1.4) / 0.9);
    wisp.material.opacity = t > 1.3 ? bell(w, 0.1, 0.2) : 0;
    wisp.position.lerpVectors(end, start, easeInOut(w)); wisp.position.y += Math.sin(w * Math.PI) * 1.5;
    if (wisp.material.opacity > 0.2) motes.emit({ x: wisp.position.x, y: wisp.position.y, z: wisp.position.z, vy: 0.3, life: 0.5, size: 0.35, sizeEnd: 0.05, color: pal.mid });
  };
  return e;
}

export function mirrorRecipe(ctx) {
  const copies = Math.max(1, ctx.params.hits || 3);
  const e = new SpellEffect(ctx, 1.9 + copies * 0.12);
  const pal = e.pal;
  const shards = e.particles({ capacity: 320, texture: sparkTexture() });
  const ghosts = [];
  const radius = e.p.radius || 3;
  e.sfx('mirror');
  for (let k = 0; k < copies; k++) {
    const g = e.add(buildSilhouette(pal, { opacity: 0.7 }));
    const a = ((k + 0.5) / copies - 0.5) * Math.PI * 0.9;
    const offset = new THREE.Vector3(Math.sin(a) * 2.2, 0, -Math.cos(a) * 0.8);
    ghosts.push({ g, offset, born: 0.15 + k * 0.08, hit: false });
  }
  e.tick = (dt, t) => {
    const feet = e.casterFeet();
    const fwd = e.aimDir();
    const side = new THREE.Vector3().crossVectors(fwd, UP);
    const target = e.targetCount() ? e.feetOf(0) : e.fallbackPoint();
    ghosts.forEach((gh, k) => {
      const start = feet.clone().addScaledVector(side, gh.offset.x).addScaledVector(fwd, gh.offset.z + 0.4);
      const appear = clamp01((t - gh.born) / 0.25);
      const dash = clamp01((t - gh.born - 0.45) / 0.3);
      gh.g.position.lerpVectors(start, target.clone().addScaledVector(side, (k - (copies - 1) / 2) * 0.5), easeIn(dash));
      gh.g.lookAt(target.x, gh.g.position.y, target.z);
      setGroupOpacity(gh.g, appear * (dash >= 1 ? 0 : 1));
      if (dash >= 1 && !gh.hit) {
        gh.hit = true;
        const p = gh.g.position.clone().setY(gh.g.position.y + 1.4);
        for (let j = 0; j < e.n(40); j++) shards.emit({ x: p.x, y: p.y, z: p.z, vx: (e.rnd() - 0.5) * 9, vy: (e.rnd() - 0.2) * 7, vz: (e.rnd() - 0.5) * 9, life: 0.8, size: 0.32, sizeEnd: 0.05, color: e.rnd() > 0.5 ? pal.core : pal.mid, gravity: 9 });
        e.flash(1.3, p); e.sfx('glass');
        for (const i of e.within(target, radius)) e.impact(i, e.chestOf(i));
      }
    });
  };
  return e;
}

export function veilRecipe(ctx) {
  const e = new SpellEffect(ctx, 3);
  const pal = e.pal;
  const motes = e.particles({ capacity: 260 });
  e.sfx('veil');
  const ring = e.add(groundRing(pal.mid, 0.9, 1, 0));
  e.tick = (dt, t) => {
    const feet = e.casterFeet();
    ring.position.copy(feet).setY(feet.y + 0.1);
    const fadeOut = clamp01(t / 0.6), back = clamp01((t - 2.3) / 0.5);
    const visible = 1 - fadeOut + back;
    e.fx.casterOpacity?.(Math.max(0.08, visible));
    ring.scale.setScalar(1 + fadeOut * 1.4); ring.material.opacity = 0.7 * (1 - fadeOut) + 0.7 * back * (1 - back);
    if (t < 0.8 || (t > 2.2 && t < 2.8)) for (let k = 0; k < (e.low ? 3 : 8); k++) {
      const a = e.rnd() * Math.PI * 2, r = 0.3 + e.rnd() * 0.6;
      motes.emit({ x: feet.x + Math.cos(a) * r, y: feet.y + e.rnd() * 2.6, z: feet.z + Math.sin(a) * r, vx: Math.cos(a) * 1.5, vy: 0.4, vz: Math.sin(a) * 1.5, life: 0.8, size: 0.3, sizeEnd: 0.02, color: e.rnd() > 0.5 ? pal.mid : pal.core });
    }
    if (t > 0.8 && t < 2.2 && e.rnd() > 0.6) motes.emit({ x: feet.x + (e.rnd() - 0.5), y: feet.y + e.rnd() * 2.4, z: feet.z + (e.rnd() - 0.5), vy: 0.2, life: 0.6, size: 0.18, sizeEnd: 0.02, color: pal.mid });
  };
  e.parts.push({ update() {}, dispose: () => e.fx.casterOpacity?.(1) });
  return e;
}

// ─── Hemomancy: drain, swarm ─────────────────────────────────────────────
export function drainRecipe(ctx) {
  const feast = ctx.params.style === 'feast';
  const hits = Math.max(1, ctx.params.hits || 1);
  const e = new SpellEffect(ctx, feast ? 2.4 : 1.9);
  const pal = e.pal;
  const flow = e.particles({ capacity: 360 });
  const tendrils = [];
  const victims = feast ? e.within(e.casterFeet(), e.p.radius || 9) : (e.targetCount() ? [0] : []);
  e.sfx('drain', { seconds: 1.5 });
  if (feast) {
    e.at(0.2, () => { e.ring(e.casterFeet(), { radius: e.p.radius || 9, life: 0.7 }); e.flash(2, e.casterFeet()); });
  }
  for (const i of victims) tendrils.push({ i, ribbon: e.ribbon({ points: 22, width: 0.22, hex: pal.mid, taper: false, opacity: 0.9 }), phase: e.rnd() * 6 });
  const strikes = feast ? 1 : hits;
  for (let h = 0; h < strikes; h++) e.at(0.35 + h * (1.2 / strikes), () => { for (const i of victims) e.impact(i, e.chestOf(i)); e.flash(0.8, e.hand(), pal.edge); });
  const glow = e.add(glowSprite(pal.mid, 1.2, 0));
  e.tick = (dt, t) => {
    const hand = feast ? e.casterFeet().add(new THREE.Vector3(0, 1.4, 0)) : e.hand();
    const life = bell(t / (feast ? 2.1 : 1.7), 0.1, 0.25);
    glow.position.copy(hand); glow.material.opacity = life; glow.scale.setScalar(1.2 + Math.sin(t * 20) * 0.2);
    for (const td of tendrils) {
      const from = e.chestOf(td.i);
      const pts = [];
      for (let k = 0; k < 22; k++) {
        const u = k / 21;
        const p = new THREE.Vector3().lerpVectors(from, hand, u);
        p.y += Math.sin(u * Math.PI) * (feast ? 1.6 : 0.7);
        p.x += Math.sin(u * 9 + t * 8 + td.phase) * 0.18 * Math.sin(u * Math.PI);
        p.z += Math.cos(u * 7 + t * 7 + td.phase) * 0.18 * Math.sin(u * Math.PI);
        pts.push(p);
      }
      td.ribbon.setPoints(pts); td.ribbon.brightness = life;
      if (life > 0.2) for (let k = 0; k < (e.low ? 1 : 3); k++) {
        const u = e.rnd();
        const p = pts[Math.floor(u * 21)];
        const v = hand.clone().sub(p).normalize().multiplyScalar(6);
        flow.emit({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, life: 0.35, size: 0.3, sizeEnd: 0.05, color: e.rnd() > 0.5 ? pal.mid : pal.core });
      }
    }
  };
  return e;
}

function buildBat(pal) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 1), new THREE.MeshBasicMaterial({ color: pal.dark }));
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.5, 0.05, -0.15, 0.32, -0.02, 0.18], 3));
  wingGeo.computeVertexNormals();
  const wingMat = new THREE.MeshBasicMaterial({ color: 0x1a0207, side: THREE.DoubleSide });
  const wl = new THREE.Mesh(wingGeo, wingMat), wr = new THREE.Mesh(wingGeo, wingMat);
  wr.scale.x = -1;
  const eye = glowSprite(pal.mid, 0.12, 1); eye.position.set(0, 0.04, 0.1);
  g.add(body, wl, wr, eye);
  return { g, wl, wr };
}
export function swarmRecipe(ctx) {
  const passes = Math.max(1, ctx.params.hits || 6);
  const e = new SpellEffect(ctx, 1.2 + passes * 0.42);
  const pal = e.pal;
  const radius = e.p.radius || 5;
  const center = e.targetCount() ? e.feetOf(0) : e.fallbackPoint();
  const mist = e.particles({ capacity: 160, texture: smokeTexture() });
  const bats = [];
  for (let k = 0; k < (e.low ? 10 : 26); k++) { const b = buildBat(pal); e.add(b.g); bats.push({ ...b, a: e.rnd() * Math.PI * 2, r: radius * (0.3 + e.rnd() * 0.7), h: 1 + e.rnd() * 2.5, sp: 2.5 + e.rnd() * 2, ph: e.rnd() * 6 }); }
  e.sfx('swarm', { seconds: e.duration });
  for (let p = 0; p < passes; p++) e.at(0.6 + p * 0.42, () => { for (const i of e.within(center, radius)) e.impact(i, e.chestOf(i)); });
  e.tick = (dt, t) => {
    const hand = e.hand();
    const life = bell(t / e.duration, 0.12, 0.2);
    const gather = clamp01(t / 0.5);
    for (const b of bats) {
      b.a += dt * b.sp;
      const orbit = new THREE.Vector3(center.x + Math.cos(b.a) * b.r, center.y + b.h + Math.sin(t * 3 + b.ph) * 0.4, center.z + Math.sin(b.a) * b.r);
      const pos = new THREE.Vector3().lerpVectors(hand, orbit, easeOut(gather));
      b.g.lookAt(pos.clone().add(new THREE.Vector3(-Math.sin(b.a), 0, Math.cos(b.a))));
      b.g.position.copy(pos);
      const flap = Math.sin(t * 28 + b.ph) * 0.9;
      b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
      b.g.visible = life > 0.05;
      b.g.scale.setScalar(life);
    }
    if (life > 0.2 && e.rnd() > 0.5) { const a = e.rnd() * Math.PI * 2, r = e.rnd() * radius; mist.emit({ x: center.x + Math.cos(a) * r, y: center.y + 0.6 + e.rnd() * 2, z: center.z + Math.sin(a) * r, vy: 0.4, life: 1.2, size: 1.4, sizeEnd: 2.6, color: pal.edge }); }
  };
  return e;
}

// ─── Martial: slams, flurries, dashes ────────────────────────────────────
export function slamRecipe(ctx) {
  const style = ctx.params.style || 'shatter';
  const extra = Math.max(0, (ctx.params.hits || 1) - 1);
  const e = new SpellEffect(ctx, style === 'titan' ? 2.6 + extra * 0.4 : 1.8 + extra * 0.5);
  const pal = e.pal;
  const dust = e.particles({ capacity: 220, texture: smokeTexture(), blending: THREE.NormalBlending });
  const sparks = e.particles({ capacity: 240, texture: sparkTexture() });
  const radius = e.p.radius || 5;
  const range = e.p.range || 8;
  const spikes = [];
  const cracks = [];
  const fwd = e.aimDir();
  const feet0 = e.casterFeet();
  let center = style === 'titan' ? (e.targetCount() ? e.feetOf(0) : e.fallbackPoint()) : feet0;
  const impactAt = style === 'titan' ? 1.1 : style === 'shout' ? 0.25 : 0.35;
  if (style === 'titan') {
    e.sfx('whoosh', { pitch: 0.6 });
    e.tick0 = (t) => {
      const k = clamp01(t / impactAt);
      const p = new THREE.Vector3().lerpVectors(feet0, center, easeInOut(k));
      p.y += Math.sin(Math.PI * k) * 7;
      e.fx.casterOffset?.(p.sub(feet0));
    };
  }
  const shock = (w) => {
    const c = center;
    e.flash(style === 'titan' ? 3.4 : 2, c); e.shake(style === 'titan' ? 1.4 : 0.8);
    e.sfx(style === 'shout' ? 'shout' : 'slam');
    e.ring(c, { radius: radius * (1 + w * 0.3), life: 0.6 });
    if (style !== 'shout') e.ring(c, { radius: radius * 0.6, life: 0.4, hex: pal.core, width: 0.35 });
    if (style === 'shout') {
      for (let k = 0; k < 3; k++) e.at(e.t + k * 0.09, () => {
        const ring = e.add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 18, 144), glowMaterial(pal.mid, 0.8)));
        ring.position.copy(e.casterFeet()).add(new THREE.Vector3(0, 2.4, 0)).addScaledVector(fwd, 0.5);
        ring.lookAt(ring.position.clone().add(fwd));
        const born = e.t;
        e.parts.push({ update: () => { const kk = clamp01((e.t - born) / 0.5); ring.scale.setScalar(0.5 + kk * radius * 0.8); ring.material.opacity = 0.8 * (1 - kk); ring.position.addScaledVector(fwd, 0.05); }, dispose() {} });
      });
    }
    for (let k = 0; k < e.n(style === 'titan' ? 40 : 24); k++) {
      const a = style === 'shatter' ? Math.atan2(fwd.z, fwd.x) + (e.rnd() - 0.5) * 1.1 : e.rnd() * Math.PI * 2;
      const d = (style === 'shatter' ? range : radius) * (0.2 + e.rnd() * 0.8);
      const p = new THREE.Vector3(c.x + Math.cos(a) * d, c.y, c.z + Math.sin(a) * d);
      dust.emit({ x: p.x, y: p.y + 0.3, z: p.z, vx: Math.cos(a) * 2, vy: 1.5 + e.rnd() * 2, vz: Math.sin(a) * 2, life: 1.3, size: 1.2, sizeEnd: 3, color: 0x6b5644, drag: 0.8 });
      if (style !== 'shout' && k % 2 === 0) {
        const m = e.add(new THREE.Mesh(new THREE.ConeGeometry(0.3 + e.rnd() * 0.3, 1 + e.rnd() * 1.8, 5, 3), bodyMaterial(0x5b4a3a, pal.edge, 0.35)));
        m.position.copy(p); m.rotation.set((e.rnd() - 0.5) * 0.5, e.rnd() * 3, (e.rnd() - 0.5) * 0.5);
        spikes.push({ m, born: e.t + d / ((style === 'shatter' ? range : radius) || 1) * 0.25 });
      }
    }
    e.burst(sparks, c.clone().setY(c.y + 0.5), { count: 50, speed: 9, size: 0.35, gravity: 8 });
    const victims = style === 'shatter' ? e.inCone(range, 0.62) : e.within(c, radius);
    for (const i of victims) e.at(e.t + 0.05, () => e.impact(i, e.chestOf(i)));
  };
  e.at(impactAt, () => {
    shock(0);
    if (style === 'shatter') for (let k = 0; k < 5; k++) {
      const pts = [];
      let p = center.clone();
      const a = Math.atan2(fwd.z, fwd.x) + (k - 2) * 0.22;
      for (let s = 0; s < 8; s++) { p = p.clone().add(new THREE.Vector3(Math.cos(a + (e.rnd() - 0.5) * 0.6) * range / 8, 0, Math.sin(a + (e.rnd() - 0.5) * 0.6) * range / 8)); pts.push(p.clone().setY(center.y + 0.06)); }
      const crack = e.ribbon({ points: 8, width: 0.12, hex: pal.mid, taper: true });
      crack.setPoints(pts); cracks.push(crack);
    }
  });
  for (let k = 0; k < extra; k++) e.at(impactAt + 0.45 * (k + 1), () => shock(k + 1));
  e.tick = (dt, t) => {
    if (e.tick0 && t <= impactAt + 0.05) e.tick0(t); else if (e.tick0) e.fx.casterOffset?.(null);
    for (const s of spikes) { const k = clamp01((t - s.born) / 0.15); const f = clamp01(1 - (t - s.born - 0.7) / 0.5); s.m.scale.set(1, Math.max(0.01, easeOut(k) * f), 1); s.m.visible = t >= s.born && f > 0; }
    for (const c of cracks) c.brightness = clamp01(1 - (t - impactAt) / 1.2);
  };
  e.parts.push({ update() {}, dispose: () => e.fx.casterOffset?.(null) });
  return e;
}

export function flurryRecipe(ctx) {
  const style = ctx.params.style || 'multi';
  const hits = Math.max(1, ctx.params.hits || 5);
  const e = new SpellEffect(ctx, 1.1 + hits * (style === 'tempest' ? 0.2 : 0.14));
  const pal = e.pal;
  const sparks = e.particles({ capacity: 260, texture: sparkTexture() });
  const wind = e.particles({ capacity: 160 });
  const slashes = [];
  const after = [];
  const feet0 = e.casterFeet();
  const order = style === 'tempest' ? [...Array(e.targetCount()).keys()] : [];
  const step = style === 'tempest' ? 0.2 : style === 'whirl' ? 0.16 : 0.1;
  e.sfx(style === 'whirl' ? 'wind' : 'whoosh', { seconds: hits * step });
  for (let h = 0; h < hits; h++) e.at(0.2 + h * step, () => {
    let target = null, center;
    if (style === 'whirl') { center = e.casterFeet().add(new THREE.Vector3(0, 1.2, 0)); }
    else if (style === 'tempest') {
      target = order.length ? order[h % order.length] : null;
      center = target == null ? feet0.clone().add(new THREE.Vector3(Math.cos(h * 2) * 4, 1.3, Math.sin(h * 2) * 4)) : e.chestOf(target);
      const ghost = e.add(buildSilhouette(pal, { opacity: 0.6 }));
      ghost.position.copy(center).setY(center.y - 1.3).add(new THREE.Vector3(Math.cos(h * 2.3) * 1.2, 0, Math.sin(h * 2.3) * 1.2));
      ghost.lookAt(center.x, ghost.position.y, center.z);
      after.push({ g: ghost, born: e.t });
    } else { target = e.targetCount() ? 0 : null; center = target == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.3, 0)) : e.chestOf(target); }
    const s = e.add(crescentSlash(pal, { radius: style === 'whirl' ? (e.p.radius || 4) * 0.7 : 1.3, width: style === 'whirl' ? 0.5 : 0.35, arc: style === 'whirl' ? Math.PI * 1.3 : Math.PI * 0.8, ink: style !== 'whirl' }));
    s.position.copy(center);
    if (style === 'whirl') { s.rotation.x = -Math.PI / 2; s.rotation.z = h * 1.9; }
    else { s.lookAt(ctx.camera?.position || center.clone().add(new THREE.Vector3(0, 0, 10))); s.rotateZ(h * 2.39 + e.rnd()); }
    slashes.push({ s, born: e.t });
    e.burst(sparks, center, { count: 16, speed: 7, size: 0.28 });
    e.sfx('slash', { pitch: 0.9 + (h % 4) * 0.12 });
    e.flash(0.8, center);
    if (style === 'whirl') { for (const i of e.within(e.casterFeet(), (e.p.radius || 4.2))) e.impact(i, e.chestOf(i)); }
    else if (target != null) e.impact(target, center);
  });
  e.tick = (dt, t) => {
    const busy = t > 0.15 && t < 0.25 + hits * step;
    if (style === 'tempest') e.fx.casterOpacity?.(busy ? 0.1 : 1);
    if (style === 'multi' && e.targetCount()) {
      const tgt = e.feetOf(0), dir = tgt.clone().sub(feet0); dir.y = 0;
      const k = busy ? 1 : t <= 0.15 ? t / 0.15 : clamp01(1 - (t - 0.25 - hits * step) / 0.25);
      e.fx.casterOffset?.(dir.multiplyScalar(Math.max(0, (dir.length() - 1.6) / Math.max(1e-3, dir.length())) * easeInOut(k)));
    }
    if (style === 'whirl' && busy) for (let k = 0; k < (e.low ? 2 : 5); k++) {
      const a = e.rnd() * Math.PI * 2, f = e.casterFeet();
      wind.emit({ x: f.x + Math.cos(a) * 1.2, y: f.y + 0.3 + e.rnd() * 2, z: f.z + Math.sin(a) * 1.2, vx: -Math.sin(a) * 8, vy: 0.4, vz: Math.cos(a) * 8, life: 0.4, size: 0.3, sizeEnd: 0.05, color: pal.mid });
    }
    for (const s of slashes) { const k = clamp01((t - s.born) / 0.35); s.s.scale.setScalar(0.7 + k * 0.6); setGroupOpacity(s.s, 1 - k); s.s.visible = k < 1; if (style === 'whirl') s.s.rotation.z += dt * 12; }
    for (const a of after) { const k = clamp01((t - a.born) / 0.5); setGroupOpacity(a.g, 1 - k); a.g.visible = k < 1; }
  };
  e.parts.push({ update() {}, dispose: () => { e.fx.casterOpacity?.(1); e.fx.casterOffset?.(null); } });
  return e;
}

export function dashRecipe(ctx) {
  const style = ctx.params.style || 'rush';
  const e = new SpellEffect(ctx, style === 'step' ? 1.3 : 1.6);
  const pal = e.pal;
  const smoke = e.particles({ capacity: 140, texture: smokeTexture() });
  const sparks = e.particles({ capacity: 200, texture: sparkTexture() });
  const trail = e.ribbon({ points: 26, width: 0.9, hex: pal.mid, opacity: 0.85 });
  const ghosts = [];
  const start = e.casterFeet();
  const dir = e.aimDir();
  const target = style === 'step' ? null : (e.targetCount() ? 0 : null);
  const end = style === 'step' ? start.clone().addScaledVector(dir, (e.p.range || 8)) : (target == null ? e.fallbackPoint() : e.feetOf(target).addScaledVector(dir, -1.4));
  const t0 = 0.18, t1 = t0 + 0.18;
  e.sfx('dash');
  e.at(t0, () => { e.burst(smoke, start.clone().setY(start.y + 1), { count: 24, speed: 3, size: 1, gravity: -0.5 }); e.sfx('whoosh'); });
  for (let k = 0; k < 3; k++) e.at(t0 + 0.04 + k * 0.045, () => { const g = e.add(buildSilhouette(pal, { opacity: 0.55, crouched: true })); g.position.lerpVectors(start, end, (k + 1) / 4); g.lookAt(end.x, g.position.y, end.z); ghosts.push({ g, born: e.t }); });
  e.at(t1, () => {
    e.burst(smoke, end.clone().setY(end.y + 1), { count: 20, speed: 3, size: 1 });
    if (style === 'step') { for (const i of e.inLine(e.p.range || 8, 1.2)) e.impact(i, e.chestOf(i)); return; }
    const c = target == null ? end.clone().setY(1.4) : e.chestOf(target);
    const s = e.add(crescentSlash(pal, { radius: 1.6, width: 0.45 }));
    s.position.copy(c); s.lookAt(ctx.camera?.position || c.clone().add(new THREE.Vector3(0, 0, 10))); s.rotateZ(0.7);
    const born = e.t;
    e.parts.push({ update: () => { const k = clamp01((e.t - born) / 0.4); s.scale.setScalar(0.7 + k * 0.8); setGroupOpacity(s, 1 - k); s.visible = k < 1; }, dispose() {} });
    e.burst(sparks, c, { count: 50, speed: 9, size: 0.35 });
    e.flash(2, c); e.shake(0.5); e.sfx('slash');
    if (target != null) e.impact(target, c);
    for (let k = 1; k < (e.p.hits || 1); k++) e.at(e.t + k * 0.15, () => { e.burst(sparks, c, { count: 24, speed: 7, size: 0.3 }); e.sfx('slash', { pitch: 1.2 }); if (target != null) e.impact(target, c); });
  });
  e.tick = (dt, t) => {
    const k = clamp01((t - t0) / (t1 - t0));
    const p = new THREE.Vector3().lerpVectors(start, end, easeInOut(k));
    if (t >= t0 && t <= t1 + 0.02) trail.push(p.clone().setY(p.y + 1.1));
    trail.brightness = clamp01(1 - (t - t1) / 0.6);
    e.fx.casterOffset?.(t < t0 ? null : p.clone().sub(start));
    e.fx.casterOpacity?.(t >= t0 && t <= t1 ? 0.15 : 1);
    for (const g of ghosts) { const kk = clamp01((e.t - g.born) / 0.6); setGroupOpacity(g.g, 1 - kk); g.g.visible = kk < 1; }
  };
  e.parts.push({ update() {}, dispose: () => { e.fx.casterOffset?.(null); e.fx.casterOpacity?.(1); } });
  return e;
}

export function timeRecipe(ctx) {
  const e = new SpellEffect(ctx, 3.6);
  const pal = e.pal;
  const radius = Math.min(9, e.p.radius || 9);
  const center = e.casterFeet();
  const clock = e.add(sigilDecal(pal.mid, radius * 1.4, 'clock', 0));
  clock.position.copy(center).setY(center.y + 0.08);
  const hands = [0.75, 0.5].map((len, k) => { const m = e.add(new THREE.Mesh(new THREE.PlaneGeometry(0.12, radius * 0.7 * len), glowMaterial(k ? pal.core : pal.mid, 0))); m.rotation.x = -Math.PI / 2; m.position.copy(center).setY(center.y + 0.1); m.geometry.translate(0, radius * 0.35 * len, 0); return m; });
  const dome = e.add(energyDome(pal.mid, { opacity: 0.05 }));
  dome.position.copy(center); dome.scale.setScalar(0.1);
  const rings = [0, 1, 2].map((k) => { const r = e.add(new THREE.Mesh(new THREE.TorusGeometry(1.2 + k * 0.45, 0.03, 18, 192), glowMaterial(pal.core, 0))); r.position.copy(center).setY(center.y + 1.4); return r; });
  const motes = e.particles({ capacity: 200 });
  e.sfx('time');
  e.at(0.3, () => { e.ring(center, { radius, life: 0.9 }); e.flash(1.6, center); e.fx.screen?.('rgba(160,220,255,0.35)', 0.4); });
  e.tick = (dt, t) => {
    const life = bell(t / e.duration, 0.12, 0.25);
    clock.material.opacity = 0.5 * life;
    hands.forEach((h, k) => { h.material.opacity = 0.9 * life; h.rotation.z = -t * (k ? 0.3 : 2.2); h.rotation.x = -Math.PI / 2; });
    dome.scale.setScalar(Math.max(0.1, easeOut(clamp01(t / 0.5)) * radius * 0.8));
    setGroupOpacity(dome, life);
    rings.forEach((r, k) => { r.material.opacity = 0.7 * life; r.rotation.set(t * (0.4 + k * 0.3), t * (0.6 - k * 0.2), 0); });
    if (life > 0.1 && e.rnd() > 0.4) { const a = e.rnd() * Math.PI * 2, r = Math.sqrt(e.rnd()) * radius; motes.emit({ x: center.x + Math.cos(a) * r, y: center.y + e.rnd() * 3, z: center.z + Math.sin(a) * r, vy: 0.08, life: 2.4, size: 0.2, sizeEnd: 0.05, color: pal.core }); }
  };
  return e;
}

export function passiveRecipe(ctx) {
  const e = new SpellEffect(ctx, 3.2);
  const pal = e.pal;
  const ring = e.add(groundRing(pal.mid, 0.92, 1, 0));
  const sig = e.add(sigilDecal(pal.mid, 3, 'circle', 0));
  const glyphs = [0, 1, 2, 3, 4].map(() => e.add(glowSprite(pal.core, 0.35, 0)));
  const motes = e.particles({ capacity: 120 });
  e.sfx('chime');
  e.tick = (dt, t) => {
    const feet = e.casterFeet();
    const life = bell(t / e.duration, 0.15, 0.3);
    ring.position.copy(feet).setY(feet.y + 0.1); ring.scale.setScalar(1.4 + Math.sin(t * 2) * 0.1); ring.material.opacity = 0.6 * life;
    sig.position.copy(feet).setY(feet.y + 0.09); sig.rotation.z += dt * 0.6; sig.material.opacity = 0.55 * life;
    glyphs.forEach((g, k) => { const a = t * 1.4 + (k / 5) * Math.PI * 2; g.position.set(feet.x + Math.cos(a) * 1.1, feet.y + 1.2 + Math.sin(t * 2 + k) * 0.4, feet.z + Math.sin(a) * 1.1); g.material.opacity = life; });
    if (life > 0.2 && e.rnd() > 0.6) { const a = e.rnd() * Math.PI * 2; motes.emit({ x: feet.x + Math.cos(a) * 0.8, y: feet.y, z: feet.z + Math.sin(a) * 0.8, vy: 1.2, life: 1.2, size: 0.2, sizeEnd: 0.05, color: pal.mid }); }
  };
  return e;
}

export const CORE_RECIPES = Object.freeze({
  bolt: boltRecipe, orb: orbRecipe, stream: streamRecipe, beam: beamRecipe, lightning: lightningRecipe, chain: chainRecipe,
  nova: novaRecipe, rune: runeRecipe, storm: stormRecipe, meteor: meteorRecipe, lance: lanceRecipe,
  aura: auraRecipe, heal: healRecipe, sanctuary: sanctuaryRecipe, pulse: pulseRecipe, telekinesis: telekinesisRecipe,
  control: controlRecipe, bound: boundRecipe, summon: summonRecipe, soul: soulRecipe, mirror: mirrorRecipe, veil: veilRecipe,
  drain: drainRecipe, swarm: swarmRecipe, slam: slamRecipe, flurry: flurryRecipe, dash: dashRecipe, time: timeRecipe,
  passive: passiveRecipe,
});

// Shared with spellVfxForged.mjs.
export { flyer, buildCreature, tmpA, tmpB, UP, swirlTexture, brushBar, inkMaterial, lerp };
