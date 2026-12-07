// The Spirit Arts effects, ported from the owner's six AetherForge previews (docs/game3d/aetherforge/source/ and
// the 2026-12-04 uploads): Speed Blitz, Twin Dagger X-Slash, Five Seeking Arrows, Charged Giant Arrow, Magical
// Swords, Shadow Wolf (summon and slashes), Sumi-e Reality Vortex, Spiritual Lightning Dragon, Aerial Dagger Vortex &
// Energy Wolf, and the Omni-Dimensional Judgment Cut. Same choreography and timings as the previews; the GLSL is
// replaced by three.js's own materials (brush canvas textures, additive layers, ribbons) so the effects also render
// under WebGPURenderer in the world. No demo cameras, keyboard bindings or dummy HP here.
import * as THREE from 'three';
import {
  SpellEffect, flyer, UP,
} from './spellVfxRecipes.mjs';
import {
  LightningBolt, glowMaterial, inkMaterial, bodyMaterial, groundRing, sigilDecal, energyDome,
  crescentSlash, brushBar, spiritMesh, buildBeast, animateBeast, buildSilhouette, buildSword, buildArrow, buildDagger,
  setGroupOpacity, portalTexture, swirlTexture, brushTexture, sparkTexture, clamp01, easeOut, bell, lerp,
} from './spellVfxKit.mjs';

// ─── Speed Blitz: inhale rings → dash through the target to a crouched stop behind it → delayed slash ──
export function blitzRecipe(ctx) {
  const e = new SpellEffect(ctx, 2.15);
  const pal = e.pal;
  const start = e.casterFeet();
  const target = e.targetCount() ? 0 : null;
  const targetPos = target == null ? e.fallbackPoint() : e.feetOf(target);
  const dir = targetPos.clone().sub(start).setY(0).normalize();
  const end = targetPos.clone().addScaledVector(dir, 6.2);
  const dashLen = start.distanceTo(end);
  const rings = [0, 1, 2].map((i) => { const r = e.add(groundRing(pal.mid, 0.9, 1, 0.75)); r.position.copy(start).setY(start.y + 0.25 + i * 0.45); r.scale.setScalar(2.6 + i * 0.9); return r; });
  // ground ribbon: a brush-textured strip revealed from start to end
  const strip = e.add(new THREE.Group());
  const glowStrip = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1), glowMaterial(pal.mid, 0.9, { map: brushTexture() }));
  const coreStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1), glowMaterial(pal.core, 0.95));
  glowStrip.rotation.x = coreStrip.rotation.x = -Math.PI / 2; glowStrip.rotation.z = coreStrip.rotation.z = Math.PI / 2;
  coreStrip.position.y = 0.01;
  strip.add(glowStrip, coreStrip);
  strip.position.copy(start).setY(start.y + 0.16);
  strip.rotation.y = Math.atan2(dir.x, dir.z) - Math.PI / 2;
  strip.visible = false;
  const cones = [1, 2, 3, 4].map((k) => {
    const cone = e.add(new THREE.Mesh(new THREE.ConeGeometry(1.65, 3.2, 72, 3, true), glowMaterial(0x7dd3fc, 0)));
    cone.position.lerpVectors(start, end, k / 5).setY(start.y + 1.6);
    cone.lookAt(end.x, start.y + 1.6, end.z); cone.rotateX(Math.PI / 2);
    return { cone, u: k / 5, on: false };
  });
  const ghosts = [0.25, 0.5, 0.75].map((u) => { const g = e.add(buildSilhouette(pal, { opacity: 0.55, crouched: true })); g.position.lerpVectors(start, end, u); g.lookAt(end.x, g.position.y, end.z); g.visible = false; return { g, u }; });
  const stop = e.add(buildSilhouette(pal, { opacity: 0.92, crouched: true }));
  stop.position.copy(end); stop.lookAt(end.clone().add(dir)); stop.visible = false;
  const sparks = e.particles({ capacity: 260, texture: sparkTexture() });
  const arcs = [0, 1, 2].map(() => new LightningBolt(e.root, { hex: pal.mid, width: 0.12, segments: 14 }));
  arcs.forEach((a) => { a.aim(start.clone().setY(start.y + 0.6), end.clone().setY(end.y + 0.6), 1.2); a.visible = false; });
  const slash = e.add(brushBar(pal, 7.2, 0.85, { ink: false }));
  slash.visible = false;
  e.sfx('inhale');
  e.at(0.38, () => {
    strip.visible = true; e.sfx('dash'); e.shake(0.85); e.flash(2.4, targetPos);
    for (let i = 0; i < e.n(200); i++) {
      const p = new THREE.Vector3().lerpVectors(start, end, e.rnd());
      sparks.emit({ x: p.x + (e.rnd() - 0.5) * 1.8, y: 0.2 + e.rnd() * 2.2 + p.y, z: p.z + (e.rnd() - 0.5) * 1.8, vx: (e.rnd() - 0.5) * 9, vy: 1.5 + e.rnd() * 7, vz: (e.rnd() - 0.5) * 9,
        life: 1.2, size: 0.32, sizeEnd: 0.05, color: i % 3 === 0 ? pal.mid : i % 3 === 1 ? pal.core : 0x1e293b, gravity: 14 });
    }
    arcs.forEach((a) => { a.visible = true; });
  });
  e.at(0.72, () => {
    slash.visible = true;
    e.sfx('razor'); e.shake(1.35); e.flash(3.2, targetPos, 0xffffff);
    e.fx.screen?.('rgba(224,242,254,0.85)', 0.78);
    if (target != null) e.impact(target, e.chestOf(target));
  });
  e.tick = (dt, t) => {
    if (t < 0.38) {
      const p = t / 0.38;
      rings.forEach((r, i) => { r.scale.setScalar(Math.max(0.05, (2.6 + i * 0.9) * (1 - p * 0.92))); r.rotation.z += dt * (4 + i * 2); r.material.opacity = (1 - p) * 0.85; });
      e.fx.casterOffset?.(null);
    } else {
      rings.forEach((r) => { r.visible = false; });
      const u = Math.min(1, (t - 0.38) / 0.27);
      e.fx.casterOpacity?.(t < 1.9 ? 0 : 1);
      glowStrip.scale.set(1, Math.max(0.01, dashLen * u), 1); coreStrip.scale.copy(glowStrip.scale);
      strip.position.copy(start).addScaledVector(dir, dashLen * u * 0.5).setY(start.y + 0.16);
      const fade = t < 1.1 ? 1 : Math.max(0, 1 - (t - 1.1) / 0.9);
      glowStrip.material.opacity = 0.9 * fade; coreStrip.material.opacity = 0.95 * fade;
      cones.forEach((c) => { if (u >= c.u && !c.on) { c.on = true; c.cone.material.opacity = 0.85; } if (c.on) { c.cone.scale.x += dt * 4.5; c.cone.scale.z += dt * 4.5; c.cone.material.opacity = Math.max(0, c.cone.material.opacity - dt * 2.2); } });
      ghosts.forEach((g) => { if (u >= g.u) g.g.visible = true; setGroupOpacity(g.g, fade * 0.9); });
      if (u >= 1) stop.visible = t < 1.9;
      arcs.forEach((a) => a.update(ctx.camera, Math.max(0, 1 - (t - 0.38) * 2.6)));
    }
    if (slash.visible) {
      const post = t - 0.72;
      slash.position.copy(e.chestOf(target ?? 0)); if (target == null) slash.position.copy(targetPos).setY(1.8);
      slash.lookAt(ctx.camera?.position || slash.position.clone().add(new THREE.Vector3(0, 0, 10)));
      slash.rotateZ(THREE.MathUtils.degToRad(36));
      slash.scale.set(1 + post * 2.2, Math.max(0.05, 1 - post * 1.4), 1);
      setGroupOpacity(slash, Math.max(0, 1 - post / 0.68));
    }
  };
  e.parts.push({ update() {}, dispose: () => { arcs.forEach(a => a.dispose()); e.fx.casterOpacity?.(1); } });
  return e;
}

// ─── Twin Dagger X-Slash: +42° then −42° crimson sumi-e crescents that cross into a blazing X ──
export function xslashRecipe(ctx) {
  const e = new SpellEffect(ctx, 2.4);
  const pal = e.pal;
  const target = e.targetCount() ? 0 : null;
  const tp = target == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.8, 0)) : e.chestOf(target).setY(e.feetOf(target).y + 1.8);
  const sp = e.casterFeet().add(new THREE.Vector3(0, 1.8, 0)).addScaledVector(e.aimDir(), 1);
  const make = (deg) => { const s = e.add(crescentSlash(pal, { radius: 2.4, width: 0.9, arc: Math.PI * 0.62 })); s.position.copy(sp); s.lookAt(tp); s.rotateZ(THREE.MathUtils.degToRad(deg)); return s; };
  const s1 = make(42), s2 = make(-42);
  s2.visible = false;
  const x = e.add(new THREE.Group());
  [42, -42].forEach((deg) => { const bar = brushBar(pal, 6.8, 1.35); bar.rotation.z = THREE.MathUtils.degToRad(deg); x.add(bar); });
  x.visible = false;
  const shards = e.particles({ capacity: 220, texture: sparkTexture() });
  e.sfx('slash', { pitch: 1 });
  e.at(0.14, () => { s2.visible = true; e.sfx('slash', { pitch: 1.15 }); });
  e.at(0.56, () => {
    x.visible = true; x.position.copy(tp);
    for (let i = 0; i < e.n(190); i++) shards.emit({ x: tp.x, y: tp.y, z: tp.z, vx: (e.rnd() - 0.5) * 18, vy: (e.rnd() - 0.2) * 14, vz: (e.rnd() - 0.5) * 18, life: 1.4, size: 0.42, sizeEnd: 0.05,
      color: i % 3 === 0 ? 0x2a0a12 : i % 3 === 1 ? pal.mid : pal.core, gravity: 16 });
    e.sfx('impact', { element: 'crimson', big: true }); e.shake(1.15); e.flash(3, tp, pal.mid);
    e.fx.screen?.('rgba(255,228,230,0.75)', 0.7);
    if (target != null) e.impact(target, tp);
  });
  e.tick = (dt, t) => {
    s1.position.lerpVectors(sp, tp, Math.min(1, t / 0.42)); setGroupOpacity(s1, t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) * 4));
    if (s2.visible) { s2.position.lerpVectors(sp, tp, Math.min(1, (t - 0.14) / 0.42)); setGroupOpacity(s2, t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) * 4)); }
    if (x.visible) {
      const post = t - 0.56;
      x.lookAt(ctx.camera?.position || tp.clone().add(new THREE.Vector3(0, 0, 10)));
      x.scale.setScalar(0.85 + Math.min(1, post * 5) * 0.45);
      setGroupOpacity(x, Math.max(0, 1 - post / 1.84));
    }
  };
  return e;
}

// ─── Five Seeking Arrows along weaving Bézier curves ─────────────────────
export function arrowsRecipe(ctx) {
  const count = Math.max(1, ctx.params.hits || 5);
  const e = new SpellEffect(ctx, 1.6 + count * 0.11);
  const pal = e.pal;
  const sparks = e.particles({ capacity: 160, texture: sparkTexture() });
  const caster = e.casterFeet();
  const fwd = e.aimDir();
  const side = new THREE.Vector3().crossVectors(fwd, UP);
  const bow = e.add(new THREE.Group());
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.55, 0.35), new THREE.Vector3(0, 0.85, -0.45), new THREE.Vector3(0, 0, -0.65), new THREE.Vector3(0, -0.85, -0.45), new THREE.Vector3(0, -1.55, 0.35)]);
  bow.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 54, 0.065, 15, false), glowMaterial(pal.mid, 0.95)));
  bow.position.copy(caster).add(new THREE.Vector3(0, 2, 0)).addScaledVector(fwd, 0.95);
  bow.lookAt(bow.position.clone().add(side));
  for (let i = 0; i < count; i++) {
    const tIdx = e.targetCount() ? i % e.targetCount() : null;
    const end = tIdx == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.5 + (i % 2) * 0.4, 0)) : e.feetOf(tIdx).add(new THREE.Vector3(0, 1.5 + (i % 2) * 0.4, 0));
    const arcAng = ((i - (count - 1) / 2) / Math.max(1, (count - 1) / 2)) * 0.95;
    const startP = caster.clone().addScaledVector(side, Math.sin(arcAng) * 3.4).add(new THREE.Vector3(0, 3.6 + Math.cos(arcAng) * 1.1, 0)).addScaledVector(fwd, -0.8);
    const lateral = (i % 2 === 0 ? 1 : -1) * (4.5 + i * 1.1);
    const c1 = startP.clone().lerp(end, 0.35).addScaledVector(side, lateral).add(new THREE.Vector3(0, 3.8 + (i % 3) * 1.2, 0));
    const c2 = startP.clone().lerp(end, 0.72).addScaledVector(side, -lateral * 0.7).add(new THREE.Vector3(0, 1.8 + (i % 2) * 1.6, 0));
    const path = new THREE.CubicBezierCurve3(startP, c1, c2, end);
    const arrow = e.add(buildArrow(pal));
    arrow.position.copy(startP); arrow.visible = false;
    const trail = e.ribbon({ points: 20, width: 0.22, hex: pal.mid });
    const delay = 0.3 + i * 0.11;
    let hit = false;
    e.at(delay, () => { arrow.visible = true; e.sfx('bow', { pan: (i - 2) * 0.35 }); });
    e.parts.push({ update: () => {
      const lt = e.t - delay;
      if (lt < 0 || hit) return;
      if (tIdx != null) path.v3.copy(e.feetOf(tIdx)).add(new THREE.Vector3(0, 1.5 + (i % 2) * 0.4, 0)); // a moving target
      const u = Math.min(1, lt / 0.85);
      const p = path.getPoint(u);
      arrow.position.copy(p); arrow.lookAt(path.getPoint(Math.min(1, u + 0.03)));
      trail.push(p);
      if (u >= 1) {
        hit = true; arrow.visible = false;
        const ring = e.add(new THREE.Mesh(new THREE.RingGeometry(0.2, 0.8, 48, 3), glowMaterial(0x7dd3fc, 1)));
        ring.position.copy(path.v3); ring.lookAt(ctx.camera?.position || path.v3.clone().add(new THREE.Vector3(0, 0, 10)));
        const born = e.t;
        e.parts.push({ update: () => { const k = clamp01((e.t - born) / 0.55); ring.scale.setScalar(1 + k * 3); ring.material.opacity = 1 - k; ring.visible = k < 1; }, dispose() {} });
        e.burst(sparks, path.v3, { count: 20, speed: 6, size: 0.3 });
        e.sfx('chime', { short: true });
        if (tIdx != null) e.impact(tIdx, path.v3.clone());
      }
    }, dispose() {} });
  }
  e.tick = (dt, t) => { setGroupOpacity(bow, bell(t / e.duration, 0.1, 0.3)); };
  return e;
}

// ─── Charged Giant Arrow: 1.4 s suction charge, release, detonation ─────
export function giantArrowRecipe(ctx) {
  const e = new SpellEffect(ctx, 3.8);
  const pal = e.pal;
  const radius = e.p.radius || 9.5;
  const target = e.targetCount() ? 0 : null;
  const tp = target == null ? e.fallbackPoint() : e.feetOf(target);
  const suck = e.particles({ capacity: 220 });
  const blast = e.particles({ capacity: 300, texture: sparkTexture() });
  const arrow = e.add(buildArrow(pal, 2.6));
  const trail = e.ribbon({ points: 24, width: 0.9, hex: pal.mid });
  e.sfx('charge', { seconds: 1.4 });
  let flight = null;
  e.at(1.4, () => {
    if (target != null) tp.copy(e.feetOf(target)); // the target may have moved during the charge
    const from = e.casterFeet().add(new THREE.Vector3(0, 2, 0)).addScaledVector(e.aimDir(), 1);
    const to = tp.clone().setY(tp.y + 1.5);
    e.sfx('bow'); e.shake(0.4);
    flight = flyer(e, { from, to, time: Math.max(0.25, from.distanceTo(to) / 45), maxTime: 0.8, arc: 0.4, mesh: arrow, trail,
      follow: target == null ? null : () => { tp.copy(e.feetOf(target)); return tp.clone().setY(tp.y + 1.5); },
      onArrive: (p) => {
        arrow.visible = false;
        const dome = e.add(energyDome(pal.mid, { hemisphere: false, opacity: 0.5 }));
        dome.position.copy(tp).setY(tp.y + 1.2);
        const born = e.t;
        e.parts.push({ update: () => { const k = clamp01((e.t - born) / 1.2); dome.scale.setScalar(1 + easeOut(k) * radius); setGroupOpacity(dome, 1 - k); dome.visible = k < 1; }, dispose() {} });
        e.ring(tp, { radius: radius * 1.2, life: 1, width: 0.1 });
        e.ring(tp, { radius: radius * 0.7, life: 0.7, hex: pal.core, width: 0.3 });
        e.burst(blast, p, { count: 180, speed: 15, life: 1.2, size: 0.5, gravity: 8 });
        e.sfx('explosion', { big: true }); e.shake(1.5); e.flash(4, p, 0xffffff); e.fx.screen?.('rgba(224,242,254,0.8)', 0.7);
        if (target != null) e.impact(target, p, { primary: true });
        for (const i of e.within(tp, radius)) if (i !== target) e.impact(i, e.chestOf(i), { splash: true });
      } });
    e.parts.push(flight);
  });
  e.tick = (dt, t) => {
    if (t < 1.4) {
      const hand = e.casterFeet().add(new THREE.Vector3(0, 2, 0)).addScaledVector(e.aimDir(), 1);
      arrow.position.copy(hand); arrow.lookAt(tp.clone().setY(tp.y + 1.5));
      arrow.scale.setScalar(0.3 + easeOut(t / 1.4) * 2.3);
      for (let k = 0; k < (e.low ? 2 : 5); k++) {
        const a = e.rnd() * Math.PI * 2, r = 3 + e.rnd() * 3;
        const p = hand.clone().add(new THREE.Vector3(Math.cos(a) * r, (e.rnd() - 0.5) * 3, Math.sin(a) * r));
        const v = hand.clone().sub(p).multiplyScalar(2.2);
        suck.emit({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, life: 0.45, size: 0.3, sizeEnd: 0.05, color: e.rnd() > 0.5 ? pal.core : pal.mid });
      }
    }
  };
  return e;
}

// ─── Magical Swords: 14 rotating portals, quaternion lock-on, staggered salvo ──
export function swordsRecipe(ctx) {
  const count = Math.max(1, ctx.params.hits || 14);
  const e = new SpellEffect(ctx, Math.max(4.2, 1.6 + count * 0.095 + 1.4));
  const pal = e.pal;
  const caster = e.casterFeet();
  const fwd = e.aimDir();
  const side = new THREE.Vector3().crossVectors(fwd, UP);
  const target = e.targetCount() ? 0 : null;
  const tp = target == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.5, 0)) : e.feetOf(target).add(new THREE.Vector3(0, 1.5, 0));
  const sparks = e.particles({ capacity: 200, texture: sparkTexture() });
  const swords = [];
  e.at(0.85, () => e.sfx('lockon'));
  for (let i = 0; i < count; i++) {
    const frac = count > 1 ? i / (count - 1) : 0.5;
    const ang = (frac - 0.5) * Math.PI * 1.08;
    const rad = 4.8 + (i % 2) * 1.1;
    const portalPos = caster.clone().addScaledVector(side, Math.sin(ang) * rad).add(new THREE.Vector3(0, 3.6 + Math.cos(ang) * 2.5 + (i % 2) * 0.6, 0)).addScaledVector(fwd, -1.2 + Math.cos(ang) * -0.4);
    const portal = e.add(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), glowMaterial(0xdff4ff, 0, { map: portalTexture() })));
    portal.position.copy(portalPos); portal.lookAt(tp); portal.scale.setScalar(0.01);
    const sword = e.add(buildSword(pal));
    sword.position.copy(portalPos); sword.rotation.set(-0.6, (frac - 0.5) * 0.8, 0); sword.visible = false;
    const dummy = new THREE.Object3D(); dummy.position.copy(portalPos); dummy.lookAt(tp);
    const sight = e.ribbon({ points: 2, width: 0.03, hex: pal.mid, taper: false, opacity: 0 });
    sight.setPoints([portalPos, tp]);
    swords.push({ i, portal, sword, sight, portalPos, targetQuat: dummy.quaternion.clone(), openTime: i * 0.055, fireTime: 1.45 + i * 0.095, opened: false, fired: false, hit: false });
  }
  e.tick = (dt, t) => {
    for (const s of swords) {
      if (t >= s.openTime) {
        if (!s.opened) { s.opened = true; s.sword.visible = true; if (s.i % 2 === 0) e.sfx('portal', { pitch: 0.9 + (s.i % 4) * 0.12 }); }
        const pOpen = Math.min(1, (t - s.openTime) / 0.35);
        s.portal.scale.setScalar(Math.max(0.01, pOpen));
        s.portal.rotateZ(dt * (s.i % 2 === 0 ? 1.8 : -1.8));
        s.portal.material.opacity = t < e.duration - 1.1 ? pOpen * 0.7 : 0.7 * Math.max(0, (e.duration - 0.2 - t) / 0.9);
      }
      if (t >= s.openTime + 0.25 && !s.fired) {
        s.sword.quaternion.slerp(s.targetQuat, Math.min(1, dt * 6.5));
        s.sight.brightness = t >= 0.85 ? Math.min(0.42, (t - 0.85) * 1.2) : 0;
      }
      if (t >= s.fireTime && !s.hit) {
        if (target != null) tp.copy(e.feetOf(target)).add(new THREE.Vector3(0, 1.5, 0)); // a moving target
        if (!s.fired) { s.fired = true; s.sight.brightness = 0; e.sfx('launch'); }
        const u = Math.min(1, (t - s.fireTime) / 0.26);
        s.sword.position.lerpVectors(s.portalPos, tp, u);
        if (u >= 1) {
          s.hit = true;
          const p = tp.clone().add(new THREE.Vector3((e.rnd() - 0.5) * 1.2, (e.rnd() - 0.5) * 1.2, (e.rnd() - 0.5) * 1.2));
          const ring = e.add(new THREE.Mesh(new THREE.RingGeometry(0.25, 0.85, 54, 3), glowMaterial(0x7dd3fc, 0.7)));
          ring.position.copy(p); ring.lookAt(ctx.camera?.position || p.clone().add(new THREE.Vector3(0, 0, 10)));
          const born = e.t;
          e.parts.push({ update: () => { const k = clamp01((e.t - born) / 0.45); ring.scale.setScalar(1 + k * 2.7); ring.material.opacity = 0.7 * (1 - k); ring.visible = k < 1; }, dispose() {} });
          e.burst(sparks, p, { count: 12, speed: 5, size: 0.28 });
          e.sfx('steel'); e.shake(0.42); e.flash(1.2, p);
          if (target != null) e.impact(target, p);
        }
      }
      if (s.hit && t > e.duration - 1) s.sword.scale.setScalar(Math.max(0.01, 1 - (t - (e.duration - 1)) / 0.8));
    }
  };
  return e;
}

// ─── Shadow Wolf: woven from magic thread, flanks the caster, crescent slashes ──
function weaveWolf(e, spot, facing) {
  const rig = buildBeast(e.pal, { kind: 'wolf', scale: 1.15 });
  rig.root.position.copy(spot);
  rig.root.lookAt(spot.clone().add(facing));
  e.add(rig.root);
  return rig;
}
function crescentWave(e, from, to, tilt, onHit) {
  const pal = e.pal;
  const g = e.add(new THREE.Group());
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.26, 18, 54, Math.PI * 0.9), glowMaterial(pal.mid, 0.92)));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.16, 15, 54, Math.PI * 0.88), inkMaterial(0x03060c, 1)));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.08, 12, 54, Math.PI * 0.82), glowMaterial(0xffffff, 0.95)));
  g.position.copy(from); g.lookAt(to); g.rotateZ(tilt);
  const born = e.t;
  const flight = Math.max(0.25, Math.min(0.9, from.distanceTo(to) / 26));
  e.duration = Math.max(e.duration, born + flight + 0.5);
  let hit = false;
  e.parts.push({ update: () => {
    const k = clamp01((e.t - born) / flight);
    g.position.lerpVectors(from, to, k);
    g.rotateZ(0.02);
    if (k >= 1 && !hit) { hit = true; onHit?.(to); }
    setGroupOpacity(g, hit ? Math.max(0, 1 - (e.t - born - flight) * 5) : 1);
  }, dispose() {} });
}
export function wolfRecipe(ctx) {
  const e = new SpellEffect(ctx, ctx.params.loopSeconds || 5.6);
  const pal = e.pal;
  const fwd = e.forward();
  const side = new THREE.Vector3().crossVectors(fwd, UP);
  const spot = e.casterFeet().addScaledVector(side, -3).addScaledVector(fwd, -0.4);
  const rig = weaveWolf(e, spot, fwd);
  const weave = ctx.params.weaveSeconds || 2.8;
  const sigil = e.add(sigilDecal(pal.mid, 5.6, 'star', 0));
  sigil.position.copy(spot).setY(spot.y + 0.1);
  const threads = e.particles({ capacity: 220 });
  const sparks = e.particles({ capacity: 160, texture: sparkTexture() });
  e.sfx('weave', { seconds: weave });
  e.at(weave - 0.95, () => e.sfx('howl'));
  const strike = () => {
    if (!e.targetCount()) return;
    const to = e.chestOf(0);
    crescentWave(e, rig.root.position.clone().add(new THREE.Vector3(0, 1.55, 0)), to, 0.25, (p) => { e.burst(sparks, p, { count: 20, speed: 6, size: 0.3 }); e.sfx('crystal'); e.impact(0, p); });
    e.sfx('slash', { pitch: 0.95 });
  };
  for (let tt = weave + 0.4; tt < e.duration - 0.6; tt += ctx.params.every || 1.2) e.at(tt, strike);
  e.tick = (dt, t) => {
    const w = clamp01(t / weave);
    rig.root.scale.setScalar(Math.max(0.01, 1.15 * easeOut(w)));
    setGroupOpacity(rig.root, w < 1 ? 0.25 + 0.75 * w : clamp01((e.duration - t) / 0.6));
    sigil.material.opacity = Math.sin(w * Math.PI) * 0.92; sigil.rotation.z += dt * 2.2;
    if (w < 1) for (let k = 0; k < (e.low ? 3 : 7); k++) {
      const a = e.rnd() * Math.PI * 2, r = (0.8 + e.rnd() * 2.2) * (1.15 - w * 0.45);
      threads.emit({ x: spot.x + Math.cos(a) * r, y: spot.y + w * 2.6 * e.rnd(), z: spot.z + Math.sin(a) * r, vx: -Math.sin(a) * 4, vy: 1.9, vz: Math.cos(a) * 4, life: 0.5, size: 0.24, sizeEnd: 0.05, color: pal.mid });
    }
    animateBeast(rig, t, 0);
    if (e.targetCount()) rig.root.lookAt(e.feetOf(0).x, rig.root.position.y, e.feetOf(0).z);
  };
  return e;
}
export function wolfSlashRecipe(ctx) {
  const count = Math.max(1, ctx.params.hits || ctx.params.count || 1);
  const e = new SpellEffect(ctx, 2.2 + count * 0.16);
  const fwd = e.forward();
  const side = new THREE.Vector3().crossVectors(fwd, UP);
  const spot = e.casterFeet().addScaledVector(side, -3).addScaledVector(fwd, -0.4);
  const rig = weaveWolf(e, spot, fwd);
  const sparks = e.particles({ capacity: 160, texture: sparkTexture() });
  const tilts = count === 1 ? [0.25] : Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * 0.55);
  tilts.forEach((tilt, i) => e.at(0.5 + i * 0.16, () => {
    const to = e.targetCount() ? e.chestOf(0) : e.fallbackPoint().add(new THREE.Vector3(0, 1.55, 0));
    crescentWave(e, rig.root.position.clone().add(new THREE.Vector3(0, 1.55, 0)), to, tilt, (p) => { e.burst(sparks, p, { count: 18, speed: 6, size: 0.3 }); e.sfx('crystal'); if (e.targetCount()) e.impact(0, p); });
    e.sfx('slash', { pitch: 0.9 + i * 0.1 });
    rig.lunge = e.t;
  }));
  e.tick = (dt, t) => {
    rig.root.scale.setScalar(Math.max(0.01, 1.15 * easeOut(clamp01(t / 0.35))));
    setGroupOpacity(rig.root, clamp01((e.duration - t) / 0.5));
    if (e.targetCount()) rig.root.lookAt(e.feetOf(0).x, rig.root.position.y, e.feetOf(0).z);
    const l = rig.lunge != null ? clamp01((t - rig.lunge) / 0.35) : 1;
    rig.root.position.copy(spot).addScaledVector(fwd, Math.sin(l * Math.PI) * 0.6);
    animateBeast(rig, t, l < 1 ? 3 : 0);
  };
  return e;
}

// ─── Sumi-e Reality Vortex (5.2 s): funnel, spiral pull, reality inversion, X finisher ──
export function vortexRecipe(ctx) {
  const e = new SpellEffect(ctx, 5.2);
  const pal = e.pal;
  const origin = e.targetCount() ? e.feetOf(0) : e.fallbackPoint();
  // the AetherForge preview's funnel is a set piece for an empty stage; here it shares the arena with the dummies
  const scale = 0.6 * Math.max(0.6, Math.min(1.4, (e.p.radius || 6) / 6));
  const group = e.add(new THREE.Group());
  group.position.copy(origin); group.scale.setScalar(scale);
  const funnels = [
    { rTop: 5.2, rBot: 0.85, h: 15, layer: 0.35, spin: 1.6 },
    { rTop: 7.4, rBot: 1.55, h: 15.5, layer: 0.75, spin: -1.25 },
    { rTop: 9.6, rBot: 2.35, h: 16, layer: 1, spin: 1 },
  ].map((cfg, idx) => {
    const tex = swirlTexture().clone(); tex.needsUpdate = true; tex.repeat.set(2 + idx, 1.6);
    const ink = new THREE.Mesh(new THREE.CylinderGeometry(cfg.rTop * 0.985, cfg.rBot * 0.985, cfg.h, 108, 3, true), inkMaterial(pal.dark, 0, { map: tex }));
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(cfg.rTop, cfg.rBot, cfg.h, 108, 3, true), glowMaterial(idx === 2 ? 0x9fdcf0 : pal.mid, 0, { map: tex }));
    ink.position.y = glow.position.y = cfg.h * 0.5;
    group.add(ink, glow);
    return { ink, glow, tex, cfg };
  });
  const particles = e.particles({ capacity: 320 });
  const pData = Array.from({ length: e.n(320) }, () => ({ a: e.rnd() * Math.PI * 2, r: 1.4 + e.rnd() * 10.5, y: e.rnd() * 14, sp: 2.8 + e.rnd() * 3.8, c: e.rnd() }));
  const debris = Array.from({ length: e.low ? 10 : 22 }, () => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + e.rnd() * 0.28, 1), bodyMaterial(0x1e293b, 0x000000, 0));
    group.add(m);
    return { m, a: e.rnd() * Math.PI * 2, r: 3 + e.rnd() * 7.5, y: 0.4 + e.rnd() * 8, sp: 2.2 + e.rnd() * 2.5 };
  });
  const x = e.add(new THREE.Group());
  [Math.PI * 0.25, -Math.PI * 0.25].forEach((rot) => { const bar = brushBar(pal, 11.5, 1.35); bar.rotation.z = rot; x.add(bar); });
  x.position.copy(origin).setY(origin.y + 3.6 * scale); x.scale.setScalar(scale); x.visible = false;
  e.sfx('vortex', { seconds: 3.2 });
  e.at(2.9, () => { e.sfx('vacuum'); e.fx.invert?.(240); });
  e.at(3.35, () => {
    x.visible = true; e.shake(1.35); e.flash(3.8, origin, 0xffffff); e.sfx('xslash');
    e.fx.screen?.('rgba(224,242,254,0.7)', 0.5);
    for (const i of e.within(origin, (e.p.radius || 6))) e.impact(i, e.chestOf(i));
  });
  e.tick = (dt, t) => {
    const p = Math.min(1, t / 0.9);
    const pull = Math.min(1, t / 2.8);
    const fade = t >= 3.35 ? Math.max(0, 1 - (t - 3.35) / 1.85) : 1;
    funnels.forEach((f, idx) => {
      f.tex.offset.x += dt * f.cfg.spin * (1 + pull * 2);
      f.tex.offset.y -= dt * 0.35;
      const o = (t < 3.35 ? p * (0.85 - idx * 0.16) : fade * 0.65);
      f.ink.material.opacity = o * 0.9; f.glow.material.opacity = o * (0.12 + f.cfg.layer * 0.2);
      const s = t < 2.9 ? [0.6 + p * 0.4, 0.2 + p * 0.8] : [1, 1];
      f.ink.scale.set(s[0], s[1], s[0]); f.glow.scale.copy(f.ink.scale);
      f.ink.position.y = f.glow.position.y = f.cfg.h * 0.5 * s[1];
    });
    if (t < 3.35) {
      for (const d of pData) {
        d.a += dt * (d.sp + pull * 6); d.r = Math.max(0.55, d.r - dt * (1.8 + pull * 2.4)); d.y = (d.y + dt * 4.5) % 14.5;
        if (e.rnd() > 0.9) particles.emit({ x: origin.x + Math.cos(d.a) * d.r * scale, y: origin.y + d.y * scale, z: origin.z + Math.sin(d.a) * d.r * scale,
          vx: -Math.sin(d.a) * 3, vy: 1, vz: Math.cos(d.a) * 3, life: 0.5, size: 0.42, sizeEnd: 0.1, color: d.c < 0.33 ? pal.mid : d.c < 0.66 ? 0xe0f2fe : 0x0b1120 });
      }
      for (const d of debris) { d.a += dt * (d.sp + pull * 4.5); d.r = Math.max(1.2, d.r - dt * 1.4); d.m.position.set(Math.cos(d.a) * d.r, d.y + Math.sin(t * 4 + d.a) * 0.5, Math.sin(d.a) * d.r); d.m.rotation.x += dt * 3; }
      e.shake(0.15 + pull * 0.25);
    } else debris.forEach(d => { d.m.visible = false; });
    if (x.visible) {
      x.scale.setScalar(scale * (0.75 + Math.min(1, (t - 3.35) * 4.5) * 0.55));
      x.lookAt(ctx.camera?.position || x.position.clone().add(new THREE.Vector3(0, 0, 10)));
      setGroupOpacity(x, fade);
    }
  };
  return e;
}

// ─── Spiritual Lightning Dragon (5.6 s): storm rift, S-curve dive, ground shockwave ──
export function dragonRecipe(ctx) {
  const e = new SpellEffect(ctx, 5.6);
  const pal = e.pal;
  const o = e.targetCount() ? e.feetOf(0) : e.fallbackPoint();
  const rift = e.add(new THREE.Group());
  rift.position.set(o.x - 3, o.y + 12.5, o.z - 4);
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.95, flatShading: true, transparent: true, opacity: 0.88 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const cl = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7 + e.rnd() * 1.2, 1), cloudMat);
    cl.position.set(Math.cos(a) * 3.8, (e.rnd() - 0.5) * 1.4, Math.sin(a) * 5.2); cl.scale.set(1.4, 0.55, 1.4);
    rift.add(cl);
  }
  const riftCore = new THREE.Mesh(new THREE.RingGeometry(0.4, 3.6, 72, 3), glowMaterial(0x00d4ff, 0.7));
  riftCore.rotation.x = Math.PI / 2; rift.add(riftCore);
  const spline = new THREE.CatmullRomCurve3([
    new THREE.Vector3(o.x - 3, o.y + 13, o.z - 4), new THREE.Vector3(o.x + 4.5, o.y + 9.5, o.z - 1.5),
    new THREE.Vector3(o.x - 3.8, o.y + 6.2, o.z + 3), new THREE.Vector3(o.x + 1.8, o.y + 4.2, o.z - 1.2), new THREE.Vector3(o.x, o.y + 1.3, o.z),
  ]);
  const spirit = { ...pal, dark: 0x0b2545, mid: 0x00e5ff };
  const head = e.add(new THREE.Group());
  const skull = spiritMesh(new THREE.OctahedronGeometry(0.95, 1), spirit, { inner: 0.55, rim: 0.7 }); skull.scale.set(0.88, 0.78, 1.35);
  const snout = spiritMesh(new THREE.ConeGeometry(0.62, 1.9, 5, 3), spirit, { inner: 0.55, rim: 0.7 }); snout.rotation.x = Math.PI / 2; snout.position.set(0, 0.05, 1.35);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.35, 0.25);
  const jawMesh = spiritMesh(new THREE.ConeGeometry(0.48, 1.55, 4, 3), spirit, { inner: 0.55, rim: 0.7 }); jawMesh.rotation.x = Math.PI / 2; jawMesh.position.set(0, -0.05, 0.78);
  jaw.add(jawMesh);
  const accent = glowMaterial(0xe0f2fe, 0.95), horn = glowMaterial(0x7dd3fc, 0.92);
  [-1, 1].forEach((sd) => {
    const hMain = new THREE.Mesh(new THREE.ConeGeometry(0.11, 2.2, 4, 3), horn); hMain.position.set(sd * 0.48, 0.85, -0.65); hMain.rotation.set(-0.68, 0, sd * -0.28);
    const hBranch = new THREE.Mesh(new THREE.ConeGeometry(0.07, 1.05, 4, 3), horn); hBranch.position.set(sd * 0.72, 1.25, -0.95); hBranch.rotation.set(-0.2, 0, sd * -0.65);
    const wCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(sd * 0.42, -0.08, 1.65), new THREE.Vector3(sd * 1.35, -0.45, 0.85), new THREE.Vector3(sd * 1.95, -0.2, -0.65)]);
    const whisker = new THREE.Mesh(new THREE.TubeGeometry(wCurve, 30, 0.04, 12, false), accent);
    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 1), accent); eye.position.set(sd * 0.56, 0.25, 0.55);
    head.add(hMain, hBranch, whisker, eye);
  });
  head.add(skull, snout, jaw);
  const segments = [];
  for (let i = 0; i < (e.low ? 24 : 40); i++) {
    const frac = i / 39;
    const rad = 0.82 * Math.sin((1 - frac) ** 0.65 * Math.PI * 0.85) + 0.14;
    const seg = e.add(new THREE.Group());
    const body = spiritMesh(new THREE.OctahedronGeometry(rad, 1), spirit, { inner: 0.5, rim: 0.65 }); body.scale.set(1, 0.9, 1.45);
    seg.add(body);
    if (i % 2 === 0) { const spike = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.3, rad * 1.35, 3, 3), horn); spike.position.set(0, rad * 0.95, 0); spike.rotation.x = -0.35; seg.add(spike); }
    if (i === 8 || i === 24) [-1, 1].forEach((sd) => {
      const leg = new THREE.Group(); leg.position.set(sd * rad * 0.85, -rad * 0.35, 0);
      const upper = spiritMesh(new THREE.CylinderGeometry(0.18, 0.13, 1.2, 4, 3), spirit, { inner: 0.5, rim: 0.6 }); upper.position.set(sd * 0.35, -0.45, 0.2); upper.rotation.z = sd * 0.55;
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65, 3, 3), accent); claw.position.set(sd * 0.72, -1.02, 0.42); claw.rotation.x = 0.6;
      leg.add(upper, claw); seg.add(leg);
    });
    segments.push(seg);
  }
  const shock = e.add(groundRing(0x00e5ff, 0.4, 1, 0));
  shock.position.copy(o).setY(o.y + 0.15);
  const arcs = [];
  let arcTimer = 0, impacted = false;
  e.sfx('thunder');
  e.at(0.35, () => e.sfx('roar'));
  e.at(2.6, () => {
    impacted = true;
    e.sfx('thunder'); e.shake(1.45); e.flash(4.2, o, 0xe0f2fe); e.fx.screen?.('rgba(240,249,255,0.88)', 0.82);
    for (const i of e.within(o, e.p.radius || 7)) e.impact(i, e.chestOf(i));
  });
  e.tick = (dt, t) => {
    rift.rotation.y += dt * 1.2;
    const headU = Math.min(1, t / 2.6);
    const hp = spline.getPointAt(headU);
    head.position.copy(hp);
    if (headU < 0.99) head.lookAt(spline.getPointAt(Math.min(1, headU + 0.02)));
    jaw.rotation.x = 0.25 + Math.sin(t * 10) * 0.22;
    segments.forEach((seg, i) => {
      const step = 0.017 * (40 / segments.length);
      const u = Math.max(0, headU - (i + 1) * step);
      seg.visible = headU > (i + 1) * step;
      if (seg.visible) { seg.position.copy(spline.getPointAt(u)); seg.lookAt(spline.getPointAt(Math.min(1, u + 0.01))); }
    });
    arcTimer += dt;
    if (arcTimer > 0.11 && t < 3.4) {
      arcTimer = 0;
      const b = new LightningBolt(e.root, { hex: 0xe0f2fe, width: 0.12, segments: 6 });
      b.aim(hp, hp.clone().add(new THREE.Vector3((e.rnd() - 0.5) * 7.6, -3 - e.rnd() * 6, (e.rnd() - 0.5) * 7.6)), 1.6);
      arcs.push({ b, life: 0.18 });
    }
    for (let i = arcs.length - 1; i >= 0; i--) { const a = arcs[i]; a.life -= dt; a.b.update(ctx.camera, Math.max(0, a.life * 5.5)); if (a.life <= 0) { a.b.dispose(); arcs.splice(i, 1); } }
    if (impacted) {
      const post = t - 2.6, fade = Math.max(0, 1 - post / 3);
      setGroupOpacity(head, fade); segments.forEach(s => setGroupOpacity(s, fade));
      shock.scale.setScalar(1 + post * 10.5); shock.material.opacity = Math.max(0, 1 - post * 0.9);
    }
    setGroupOpacity(rift, bell(t / e.duration, 0.08, 0.3));
  };
  e.parts.push({ update() {}, dispose: () => arcs.forEach(a => a.b.dispose()) });
  return e;
}

// ─── Aerial Dagger Vortex & Energy Wolf: ignite (1.4 s), hold (charge to 2.5×), release blast ──
export function energyWolfRecipe(ctx) {
  const hold = Math.max(1.6, Math.min(6, ctx.params.holdSeconds || 3.2));
  const e = new SpellEffect(ctx, hold + 1.95);
  const pal = e.pal;
  const center = e.casterFeet();
  const sigil = e.add(sigilDecal(pal.mid, 11, 'swirl', 0));
  sigil.position.copy(center).setY(center.y + 0.08);
  const daggers = Array.from({ length: 10 }, (_, i) => {
    const d = e.add(buildDagger(pal, 1.15)); d.scale.setScalar(0.01);
    return { d, base: (i / 10) * Math.PI * 2, h: 0.95 + (i % 5) * 0.6, tilt: (i % 2 ? -1 : 1) * 0.42 };
  });
  const tex = swirlTexture().clone(); tex.needsUpdate = true; tex.repeat.set(3, 1);
  const funnel = e.add(new THREE.Group());
  const fInk = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 1.85, 9, 72, 3, true), inkMaterial(pal.dark, 0, { map: tex }));
  const fGlow = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 1.9, 9, 72, 3, true), glowMaterial(pal.mid, 0, { map: tex }));
  funnel.add(fInk, fGlow); funnel.position.copy(center).setY(center.y + 4.5); funnel.scale.set(1, 0.01, 1);
  const ribbons = Array.from({ length: e.low ? 4 : 8 }, (_, i) => {
    const pts = [];
    const startA = (i / 8) * Math.PI * 2;
    for (let s = 0; s <= 18; s++) { const u = s / 18; const r = lerp(9, 1.2, u); const a = startA + u * Math.PI * 2.2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0.25 + u ** 1.55 * 8.2, Math.sin(a) * r)); }
    const tube = e.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 72, 0.08, 12, false), glowMaterial(i % 3 === 0 ? 0xbfefff : i % 3 === 1 ? 0x00d4ff : 0x1d4ed8, 0)));
    tube.position.copy(center); // built around the caster, so spinning it swirls around them
    return tube;
  });
  const wolf = e.add(new THREE.Group());
  const wolfPal = { ...pal, dark: 0x03060e, mid: 0x00d4ff };
  const cranium = spiritMesh(new THREE.OctahedronGeometry(1.45, 2), wolfPal, { inner: 0.5, rim: 0.65 }); cranium.scale.set(1, 0.95, 1.25);
  const snout = spiritMesh(new THREE.ConeGeometry(0.78, 2, 5, 3), wolfPal, { inner: 0.5, rim: 0.65 }); snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.1, 1.75);
  const jawPivot = new THREE.Group(); jawPivot.position.set(0, -0.55, 0.65);
  const jawM = spiritMesh(new THREE.ConeGeometry(0.58, 1.65, 5, 3), wolfPal, { inner: 0.5, rim: 0.65 }); jawM.rotation.x = Math.PI / 2; jawM.scale.set(1, 1, 0.55); jawM.position.set(0, -0.12, 0.95);
  jawPivot.add(jawM);
  const ears = [-1, 1].map((sd) => { const ear = spiritMesh(new THREE.ConeGeometry(0.42, 1.55, 4, 3), wolfPal, { inner: 0.5, rim: 0.65 }); ear.position.set(sd * 0.88, 1.35, -0.35); ear.rotation.set(-0.45, 0, -sd * 0.32); return ear; });
  const eyeMat = glowMaterial(0xffffff, 1);
  const eyes = [-1, 1].map((sd) => { const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), eyeMat); eye.scale.set(1.4, 0.55, 0.7); eye.position.set(sd * 0.62, 0.25, 1.12); return eye; });
  const mane = Array.from({ length: e.low ? 10 : 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2;
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.85 + (i % 3) * 0.55, 4, 3), glowMaterial(pal.mid, 0.45));
    const r = 1.45 + (i % 2) * 0.35;
    const base = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.85, -0.8 - (i % 3) * 0.45);
    shard.position.copy(base); shard.rotation.x = -Math.PI / 2 - 0.35; shard.rotation.z = a - Math.PI / 2;
    return { shard, base, phase: i * 0.65 };
  });
  wolf.add(cranium, snout, jawPivot, ...ears, ...eyes, ...mane.map(m => m.shard));
  wolf.position.copy(center).setY(center.y + 8.5); wolf.scale.setScalar(0.01); wolf.visible = false;
  wolf.lookAt(wolf.position.clone().add(e.forward()));
  const dome = e.add(energyDome(pal.mid, { hemisphere: false, opacity: 0.4 }));
  dome.position.copy(center).setY(center.y + 2.2); dome.visible = false;
  const ring = e.add(groundRing(0x00d4ff, 0.84, 1, 0)); ring.position.copy(center).setY(center.y + 0.14); ring.visible = false;
  const slashes = Array.from({ length: 10 }, (_, i) => {
    const s = e.add(new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.15), glowMaterial(i % 2 ? 0xffffff : 0x00d4ff, 0, { map: brushTexture() })));
    const a = (i / 10) * Math.PI * 2;
    s.position.set(center.x + Math.cos(a) * 2.5, center.y + 2 + (i % 3) * 0.5, center.z + Math.sin(a) * 2.5);
    s.rotation.y = -a + Math.PI / 2; s.rotation.x = i % 2 ? -0.35 : 0.35; s.visible = false;
    return { s, a };
  });
  const parts = e.particles({ capacity: 380 });
  let mult = 1, released = false, nextTick = 1.55, nextWhoosh = 0;
  e.sfx('ignite');
  e.tick = (dt, t) => {
    const stage = t < 1.4 ? 1 : t < hold ? 2 : 3;
    if (stage === 1) {
      const p = t / 1.4;
      mult = 1 + p * 0.2;
      sigil.material.opacity = Math.min(0.75, p * 1.25); sigil.rotation.z += dt * (2.8 + p * 4.5);
      daggers.forEach((d, i) => { const a = d.base + t * (4.2 + p * 7); const r = lerp(2.2, 4.5, p); d.d.scale.setScalar(Math.min(1.15, p * 2.6)); d.d.position.set(center.x + Math.cos(a) * r, center.y + d.h + Math.sin(t * 5 + i) * 0.2, center.z + Math.sin(a) * r); d.d.rotation.set(d.tilt, -a, Math.PI / 2); });
      funnel.scale.set(0.65 + p * 0.35, 0.15 + p * 0.45, 0.65 + p * 0.35);
      fInk.material.opacity = p * 0.5; fGlow.material.opacity = p * 0.25;
    } else if (stage === 2) {
      const s2 = t - 1.4;
      const charge = Math.min(1, s2 / 4.5);
      mult = 1.2 + charge * 1.3;
      wolf.visible = true;
      sigil.rotation.z += dt * (8.5 + charge * 4.5); sigil.material.opacity = 0.6;
      const spin = 12.5 + charge * 5;
      daggers.forEach((d, i) => { const a = d.base + t * spin; const r = 3.8 + Math.sin(s2 * 2.5) * 0.55 + charge * 0.9; d.d.scale.setScalar(1.15 * (1 + charge * 0.15)); d.d.position.set(center.x + Math.cos(a) * r, center.y + d.h + 1.4 + Math.sin(t * 8 + i) * 0.25, center.z + Math.sin(a) * r); d.d.rotation.set(d.tilt * 0.6, -a, Math.PI / 2); });
      const rise = Math.min(1, s2 / 0.8);
      funnel.scale.set(1 + charge * 0.22, 0.6 + rise * 0.45, 1 + charge * 0.22);
      fInk.material.opacity = 0.62; fGlow.material.opacity = 0.3;
      ribbons.forEach((r, i) => { r.rotation.y += dt * (5.2 + (i % 3) + charge * 2.5); r.material.opacity = Math.min(0.42, rise * 0.42) * (0.75 + 0.25 * Math.sin(t * 6 + i)); });
      const wRamp = Math.min(1, s2 / 0.9);
      wolf.scale.setScalar(lerp(0.35, 1.32 + charge * 0.28, wRamp ** 0.6) * (1 + Math.sin(t * (6 + charge * 6)) * 0.05));
      wolf.position.y = center.y + 8.5 + Math.sin(t * 2.8) * 0.28;
      jawPivot.rotation.x = 0.16 + Math.sin(t * 4.5) * 0.12 + charge * 0.18;
      setGroupOpacity(wolf, Math.min(1, wRamp * 1.4));
      mane.forEach((m) => { m.shard.position.y = m.base.y + Math.sin(t * (6 + charge * 4) + m.phase) * (0.18 + charge * 0.12); });
      if (t >= nextTick) { nextTick = t + 0.44; for (const i of e.within(center, 9)) e.impact(i, e.chestOf(i), { tick: true, multiplier: mult }); e.shake(0.14 + charge * 0.12); }
      if (t >= nextWhoosh) { nextWhoosh = t + Math.max(0.11, 0.18 - charge * 0.06); e.sfx('whoosh', { pitch: 1.2 + charge * 0.3, quiet: true }); }
      e.fx.zoom?.(charge);
    } else {
      if (!released) {
        released = true;
        wolf.visible = true; dome.visible = ring.visible = true;
        slashes.forEach(s => { s.s.visible = true; });
        e.sfx('howl'); e.sfx('explosion', { big: true });
        e.shake(Math.min(1.8, 0.85 + mult * 0.42)); e.flash(4.4, center, 0xffffff); e.fx.screen?.('rgba(224,242,254,0.68)', Math.min(0.42, 0.2 + mult * 0.08));
        e.fx.zoom?.(0);
        for (const i of e.within(center, (e.p.radius || 10))) e.impact(i, e.chestOf(i), { release: true, multiplier: mult });
      }
      const p = Math.min(1, (t - hold) / 1.85);
      const fade = Math.max(0, 1 - p);
      wolf.rotation.x = lerp(0, -0.62, Math.min(1, p * 4.2)); jawPivot.rotation.x = lerp(0.35, 0.88, Math.min(1, p * 4.6));
      setGroupOpacity(wolf, fade);
      fInk.material.opacity = fade * 0.4; fGlow.material.opacity = fade * 0.4; sigil.material.opacity = fade * 0.7;
      ribbons.forEach((r) => { r.material.opacity = Math.max(0, r.material.opacity - dt * 3.5); });
      daggers.forEach((d) => d.d.scale.setScalar(Math.max(0.01, fade)));
      const blast = 0.8 + mult * 0.35;
      dome.scale.setScalar((1.5 + p ** 0.55 * 10) * blast); setGroupOpacity(dome, fade * 0.8);
      ring.scale.setScalar((1 + p * 23) * blast); ring.material.opacity = Math.max(0, 0.95 * (1 - p * 1.15));
      slashes.forEach((s) => { const dist = 2.5 + p * 15.5 * blast; s.s.position.x = center.x + Math.cos(s.a) * dist; s.s.position.z = center.z + Math.sin(s.a) * dist; s.s.scale.set(1 + p * 1.5, 1 - p * 0.5, 1); s.s.material.opacity = Math.max(0, 0.92 * (1 - p * 1.25)); });
    }
    fInk.material.map.offset.x += dt * 1.8; fGlow.material.map.offset.x += dt * 1.8;
    if (stage < 3) for (let k = 0; k < (e.low ? 2 : 6); k++) {
      const a = e.rnd() * Math.PI * 2, r = 8 + e.rnd() * 2;
      const pos = new THREE.Vector3(center.x + Math.cos(a) * r, center.y + e.rnd() * 1.5, center.z + Math.sin(a) * r);
      const v = center.clone().add(new THREE.Vector3(0, 6, 0)).sub(pos).multiplyScalar(stage === 2 ? 0.9 : 0.45);
      parts.emit({ x: pos.x, y: pos.y, z: pos.z, vx: v.x - Math.sin(a) * 4, vy: v.y, vz: v.z + Math.cos(a) * 4, life: 1.1, size: 0.42, sizeEnd: 0.1, color: k % 3 === 0 ? 0x00d4ff : k % 3 === 1 ? 0xffffff : 0x1e3a8a, drag: 0.4 });
    }
  };
  e.parts.push({ update() {}, dispose: () => e.fx.zoom?.(0) });
  return e;
}

// ─── Omni-Dimensional Judgment Cut: razor cuts through one point from every angle ──
export function judgmentRecipe(ctx) {
  const count = Math.max(6, Math.round((ctx.params.hits || 8) * 3));
  const e = new SpellEffect(ctx, 0.25 + count * 0.032 + 1.4);
  const pal = { ...e.pal, mid: 0x3b82f6, edge: 0x1d4ed8, core: 0xffffff, dark: 0x02030a };
  const target = e.targetCount() ? 0 : null;
  const focus = target == null ? e.fallbackPoint().add(new THREE.Vector3(0, 1.5, 0)) : e.chestOf(target);
  const group = e.add(new THREE.Group());
  group.position.copy(focus);
  const golden = (1 + Math.sqrt(5)) / 2;
  const cuts = [];
  for (let i = 0; i < count; i++) {
    const hero = i < 4;
    const length = hero ? 8.8 + (i % 2) * 0.95 : 6.2 + (i % 7) * 0.55;
    const width = hero ? 0.32 : 0.16 + (i % 3) * 0.04;
    const bar = new THREE.Group();
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(length, width * 2.4, 36, 3), glowMaterial(pal.mid, 0.95, { map: brushTexture() }));
    const spine = new THREE.Mesh(new THREE.PlaneGeometry(length * 0.96, width * 0.8, 36, 3), inkMaterial(pal.dark, 0.97, { map: brushTexture() }));
    const vein = new THREE.Mesh(new THREE.PlaneGeometry(length * 0.9, width * 0.18, 36, 1), glowMaterial(0xff1a2e, 1));
    spine.position.z = 0.005; vein.position.z = 0.01;
    bar.add(glow, spine, vein);
    if (hero) {
      bar.rotation.set([0.16, -0.15, 0.28, -0.26][i], [0.2, -0.22, -0.32, 0.29][i], [Math.PI * 0.25, -Math.PI * 0.24, Math.PI * 0.27, -Math.PI * 0.26][i]);
    } else {
      const theta = (2 * Math.PI * i) / golden;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi));
      bar.lookAt(dir); bar.rotateZ((i * 2.39996) % (Math.PI * 2));
      bar.position.copy(dir).multiplyScalar(((i % 4) / 4) * 0.42);
    }
    bar.scale.set(0.001, 1, 1);
    group.add(bar);
    cuts.push({ bar, fire: (i * 7919) % count });
  }
  const sparks = e.particles({ capacity: 240, texture: sparkTexture() });
  const interval = 0.032;
  let landed = 0;
  const hitsPlanned = Math.max(1, ctx.params.hits || 8);
  e.tick = (dt, t) => {
    const span = count * interval;
    for (const c of cuts) {
      const fireT = 0.2 + c.fire * interval;
      const k = clamp01((t - fireT) / 0.055);
      if (k > 0 && !c.on) {
        c.on = true;
        e.shake(0.14); e.sfx('razor', { quiet: true, pitch: 1 + e.rnd() * 0.4 });
        e.burst(sparks, focus, { count: 6, speed: 9, size: 0.25 });
        const due = Math.floor(((c.fire + 1) / count) * hitsPlanned);
        while (landed < due) { landed++; if (target != null) e.impact(target, focus); }
      }
      c.bar.scale.x = Math.max(0.001, easeOut(k));
      const fade = t > 0.2 + span + 0.85 ? Math.max(0, 1 - (t - 0.2 - span - 0.85) / 0.55) : 1;
      setGroupOpacity(c.bar, fade);
    }
    group.rotation.y = Math.sin(t * 0.35) * 0.14; group.rotation.x = Math.cos(t * 0.28) * 0.09;
  };
  return e;
}

export const FORGED_RECIPES = Object.freeze({
  xslash: xslashRecipe, arrows: arrowsRecipe, giant_arrow: giantArrowRecipe, swords: swordsRecipe,
  wolf: wolfRecipe, wolf_slash: wolfSlashRecipe, vortex: vortexRecipe, dragon: dragonRecipe,
  energy_wolf: energyWolfRecipe, judgment: judgmentRecipe, blitz: blitzRecipe,
});
