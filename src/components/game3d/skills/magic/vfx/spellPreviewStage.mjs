/* global window, document, requestAnimationFrame, cancelAnimationFrame, ResizeObserver, IntersectionObserver */ // browser globals (eslint.config.js gives them to .js/.jsx only)
// The Skill Book's live 3D spell viewer: a small lunar-slate arena (the AetherForge previews' hex floor and
// monoliths), a caster and three target dummies, bloom, an orbit camera and the selected spell playing on a loop.
// One WebGL renderer per open viewer; it stops drawing while hidden and frees everything on dispose().
// Viewer only: the dummies' health and numbers are presentation, nothing reaches the game.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createSpellEffect, createSpellSpace } from './spellVfx.mjs';
import { createSpellAudio } from './spellAudio.mjs';
import { palette, disposeObject, glowMaterial } from './spellVfxKit.mjs';

const CAMERA_HOME = new THREE.Vector3(10, 10, 19.5);
const CAMERA_TARGET = new THREE.Vector3(0, 1.6, 0);
// Effects are authored at the AetherForge previews' scale; the viewer shows them a little smaller so the
// caster-centred ones (Inferno, Sanctuary, the Energy Wolf vortex) stay in frame.
const PREVIEW_SCALE = 0.78;
const CASTER_HOME = new THREE.Vector3(0, 0, 6.5);
const DUMMY_HOMES = [new THREE.Vector3(0, 0, -5), new THREE.Vector3(-6.2, 0, -2.2), new THREE.Vector3(6.2, 0, -2.2)];

function buildArena(scene) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(19, 20, 1, 40),
    new THREE.MeshStandardMaterial({ color: 0x090d18, roughness: 0.9, metalness: 0.14, flatShading: true }));
  base.position.y = -0.55;
  scene.add(base);
  const hexGeo = new THREE.CylinderGeometry(1.42, 1.48, 0.2, 6);
  const hexMat = new THREE.MeshStandardMaterial({ color: 0x131b2c, roughness: 0.8, metalness: 0.22, flatShading: true });
  const coords = [];
  for (let q = -8; q <= 8; q++) for (let r = -8; r <= 8; r++) {
    const x = 2.65 * (q + r * 0.5), z = 2.3 * r;
    if (Math.hypot(x, z) < 18) coords.push([x, z]);
  }
  const tiles = new THREE.InstancedMesh(hexGeo, hexMat, coords.length);
  const dummy = new THREE.Object3D();
  coords.forEach(([x, z], i) => { dummy.position.set(x, -0.1 + ((i * 37) % 7) * 0.008, z); dummy.rotation.y = (i % 6) * (Math.PI / 3); dummy.updateMatrix(); tiles.setMatrixAt(i, dummy.matrix); });
  scene.add(tiles);
  const monoMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88, metalness: 0.18, flatShading: true });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2, h = 4 + (i % 3) * 2;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, h, 5), monoMat);
    m.position.set(Math.cos(a) * 18, h * 0.45 - 0.3, Math.sin(a) * 18);
    m.rotation.z = (i % 2 ? 1 : -1) * 0.07;
    scene.add(m);
  }
}

function buildCaster(accent) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x0b1120, roughness: 0.6, metalness: 0.35, flatShading: true, transparent: true });
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.25, 6), mat); cloak.position.y = 1.12;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, 0.8, 6), mat); torso.position.y = 1.85;
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mat); head.position.y = 2.48;
  const visorMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, toneMapped: false });
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.22), visorMat); visor.position.set(0, 2.5, -0.22);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.035, 6, 24), visorMat); sash.position.y = 1.55; sash.rotation.x = Math.PI / 2;
  g.add(cloak, torso, head, visor, sash);
  g.userData = { visorMat, mats: [mat, visorMat] };
  return g;
}

function buildDummy() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65, flatShading: true, emissive: 0x000000 });
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.85, flatShading: true });
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.08, 0.36, 6), bodyMat); ped.position.y = 0.18;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.46, 1.6, 6), bodyMat); torso.position.y = 1.24;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), coreMat); core.position.set(0, 1.4, 0.42);
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), bodyMat); head.position.y = 2.42;
  g.add(ped, torso, core, head);
  return { group: g, bodyMat, coreMat };
}

/**
 * @param container HTMLElement the canvas and overlays go into (position: relative)
 * @param options { onStatus(text), quality }
 */
export function createSpellPreviewStage(container, { onStatus, quality = 'high' } = {}) {
  const width = () => Math.max(1, container.clientWidth);
  const height = () => Math.max(1, container.clientHeight);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 1.5));
  renderer.setSize(width(), height());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'arcana-viewer-canvas';
  container.appendChild(renderer.domElement);

  const overlay = document.createElement('div');
  overlay.className = 'arcana-viewer-overlay';
  container.appendChild(overlay);
  const flashEl = document.createElement('div');
  flashEl.className = 'arcana-viewer-flash';
  container.appendChild(flashEl);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060910);
  scene.fog = new THREE.FogExp2(0x060910, 0.022);
  const camera = new THREE.PerspectiveCamera(44, width() / height(), 0.1, 160);
  camera.position.copy(CAMERA_HOME);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(CAMERA_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 7;
  controls.maxDistance = 38;
  controls.enablePan = false;
  controls.update();

  scene.add(new THREE.AmbientLight(0x334155, 1.15));
  const moon = new THREE.DirectionalLight(0xbae6fd, 1.45); moon.position.set(14, 24, 16); scene.add(moon);
  const rim = new THREE.DirectionalLight(0x1d4ed8, 0.85); rim.position.set(-16, 10, -18); scene.add(rim);
  const vfxLight = new THREE.PointLight(0x00d4ff, 0, 30, 1.6); vfxLight.position.set(0, 3, 0); scene.add(vfxLight);
  let vfxLightPower = 0;

  buildArena(scene);
  const caster = buildCaster(0x38bdf8);
  caster.position.copy(CASTER_HOME); // faces −Z, toward the dummies (visor on its −Z side)
  scene.add(caster);
  const dummies = DUMMY_HOMES.map((home) => {
    const d = buildDummy();
    d.group.position.copy(home);
    d.group.lookAt(CASTER_HOME.x, 0, CASTER_HOME.z);
    scene.add(d.group);
    const bar = document.createElement('div');
    bar.className = 'arcana-viewer-hp';
    bar.innerHTML = '<span></span>';
    overlay.appendChild(bar);
    return { ...d, home: home.clone(), vel: new THREE.Vector3(), flash: 0, hp: 1, bar, fill: bar.firstChild };
  });
  const effectRoot = new THREE.Group();
  scene.add(effectRoot);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(width(), height()), 0.72, 0.42, 0.3);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const audio = createSpellAudio();
  const clock = new THREE.Clock();
  const floats = [];
  let effect = null;
  let space = null;
  let screenAlpha = 0;
  let current = null; // { spell, params, numberFor }
  let speed = 1;
  let shake = 0;
  let casterOffset = null;
  let casterAlpha = 1;
  let zoom = 0;
  let restartIn = 0;
  let disposed = false;
  let visible = true;
  let frame = 0;
  let lost = false;
  let invertFor = 0;

  const ctxFor = () => {
    space = createSpellSpace({
      THREE, parent: effectRoot, anchor: CASTER_HOME.clone(), scale: PREVIEW_SCALE,
      getCasterWorld: () => CASTER_HOME.clone(), forward: new THREE.Vector3(0, 0, -1),
      targets: dummies.map((d) => ({ getWorld: () => d.group.position.clone(), height: 2.8 })),
    });
    return {
      parent: space.root,
      camera,
      quality,
      caster: space.caster,
      targets: space.targets,
      params: current.params,
      onImpact: handleImpact,
      fx: {
        flash: (hex, power = 1, pos = null) => { vfxLight.color.setHex(hex); vfxLightPower = Math.max(vfxLightPower, 10 * power); if (pos && space) vfxLight.position.copy(space.toWorld(pos)).add(new THREE.Vector3(0, 1, 0)); },
        shake: (a) => { shake = Math.max(shake, a); },
        screen: (css, alpha = 0.6) => { flashEl.style.background = `radial-gradient(circle, ${css}, transparent 75%)`; screenAlpha = Math.max(screenAlpha, alpha); },
        invert: (ms = 240) => { invertFor = ms / 1000; },
        casterOpacity: (v) => { casterAlpha = v; },
        casterOffset: (v) => { casterOffset = v ? v.clone().multiplyScalar(PREVIEW_SCALE) : null; },
        zoom: (k) => { zoom = k; },
        sfx: (name, opts) => audio.play(name, opts),
      },
    };
  };

  function handleImpact(info) {
    const accent = current?.params ? palette(current.params.element) : palette('arcane');
    if (info.target === 'self') {
      const label = current?.numberFor?.(info);
      if (label) spawnFloat(caster.position.clone().add(new THREE.Vector3(0, 3, 0)), label.text, label.color || '#86efac', label.big);
      return;
    }
    const d = typeof info.target === 'number' ? dummies[info.target] : null;
    if (!d) return;
    d.flash = 1;
    const push = d.group.position.clone().sub(caster.position).setY(0).normalize();
    d.vel.addScaledVector(push, info.aura || info.tick ? 0.12 : 0.5);
    d.hp -= info.aura || info.tick ? 0.015 : 0.06;
    if (d.hp <= 0.05) d.hp = 1;
    d.coreMat.emissive.setHex(accent.mid);
    const label = current?.numberFor?.(info);
    if (label) spawnFloat(d.group.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 3.2, 0)), label.text, label.color || '#e0f2fe', label.big);
  }

  function spawnFloat(pos, text, colorCss, big = false) {
    const el = document.createElement('div');
    el.className = 'arcana-viewer-float' + (big ? ' arcana-viewer-float--big' : '');
    el.style.color = colorCss;
    el.textContent = text;
    overlay.appendChild(el);
    floats.push({ el, pos, life: 0.95 });
  }

  function clearEffect() {
    if (effect) { try { effect.dispose(); } catch { /* already gone */ } }
    effect = null;
    space?.dispose();
    space = null;
    casterOffset = null; casterAlpha = 1; zoom = 0;
  }

  function startEffect() {
    clearEffect();
    if (!current) return;
    dummies.forEach((d) => { d.hp = 1; });
    effect = createSpellEffect(current.params.recipe, ctxFor());
    restartIn = 0;
  }

  function project(pos, el) {
    const v = pos.clone().project(camera);
    if (v.z > 1) { el.style.opacity = '0'; return; }
    el.style.left = ((v.x * 0.5 + 0.5) * width()) + 'px';
    el.style.top = ((-v.y * 0.5 + 0.5) * height()) + 'px';
  }

  let manual = false; // the browser harness drives frames itself (_debug.simulate)
  function tick() {
    frame = 0;
    if (disposed || lost || manual) return;
    if (visible) frame = requestAnimationFrame(tick);
    step(Math.min(0.05, clock.getDelta()), true);
  }
  function step(raw, render) {
    const dt = raw * speed;
    if (effect) {
      let alive;
      try { alive = effect.update(dt); } catch (error) { globalThis.console?.warn?.('[Arcana viewer]', error); alive = false; }
      if (!alive) { clearEffect(); restartIn = 0.9; }
    } else if (current && restartIn > 0) {
      restartIn -= raw;
      if (restartIn <= 0) startEffect();
    }
    // caster presentation hooks
    caster.position.copy(CASTER_HOME);
    if (casterOffset) caster.position.add(casterOffset);
    caster.userData.mats.forEach((m) => { m.opacity = casterAlpha; });
    caster.visible = casterAlpha > 0.02;
    // dummies: recoil, flash, health bars
    for (const d of dummies) {
      d.group.position.addScaledVector(d.vel, raw * 8);
      d.vel.multiplyScalar(Math.exp(-raw * 8));
      d.group.position.lerp(d.home, Math.min(1, raw * 5));
      if (d.flash > 0) { d.flash = Math.max(0, d.flash - raw * 3.5); d.coreMat.emissiveIntensity = 0.85 + d.flash * 3; d.bodyMat.emissive.setRGB(d.flash * 0.25, d.flash * 0.35, d.flash * 0.5); }
      d.fill.style.width = Math.round(d.hp * 100) + '%';
      project(d.group.position.clone().add(new THREE.Vector3(0, 3.3, 0)), d.bar);
      d.bar.style.opacity = '1';
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= raw;
      f.pos.y += raw * 2;
      project(f.pos, f.el);
      f.el.style.opacity = String(Math.max(0, f.life / 0.95));
      if (f.life <= 0) { f.el.remove(); floats.splice(i, 1); }
    }
    screenAlpha = Math.max(0, screenAlpha - raw * 7);
    flashEl.style.opacity = screenAlpha.toFixed(3);
    if (invertFor > 0) { invertFor -= raw; renderer.domElement.classList.toggle('arcana-viewer-invert', invertFor > 0); }
    vfxLightPower = THREE.MathUtils.lerp(vfxLightPower, 0, Math.min(1, raw * 4.5));
    vfxLight.intensity = vfxLightPower;
    const fov = 44 - zoom * 4.5;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = THREE.MathUtils.lerp(camera.fov, fov, Math.min(1, raw * 6)); camera.updateProjectionMatrix(); }
    controls.update();
    if (!render) { shake *= Math.exp(-raw * 7); return; }
    const savedPos = camera.position.clone();
    if (shake > 0.005) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.35;
      camera.position.y += (Math.random() - 0.5) * shake * 0.35;
      shake *= Math.exp(-raw * 7);
    }
    composer.render();
    camera.position.copy(savedPos);
  }

  const resize = () => {
    if (disposed) return;
    camera.aspect = width() / height();
    camera.updateProjectionMatrix();
    renderer.setSize(width(), height());
    composer.setSize(width(), height());
    bloom.setSize(width(), height());
  };
  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(container);
  const setVisible = (v) => {
    if (v === visible) return;
    visible = v;
    if (visible && !frame && !disposed) { clock.getDelta(); frame = requestAnimationFrame(tick); }
  };
  const intersection = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver((entries) => setVisible(entries.some(e => e.isIntersecting))) : null;
  intersection?.observe(container);
  const onVisibility = () => setVisible(!document.hidden);
  document.addEventListener('visibilitychange', onVisibility);
  const onLost = (event) => { event.preventDefault(); lost = true; onStatus?.('The 3D viewer lost its graphics context. Close and reopen the Skill Book to restore it.'); };
  renderer.domElement.addEventListener('webglcontextlost', onLost);

  frame = requestAnimationFrame(tick);

  return {
    /** Shows a spell. params: spellVfxParams(); numberFor(impact) → { text, color, big } for the floating numbers. */
    play(spell, params, numberFor) {
      current = { spell, params, numberFor };
      caster.userData.visorMat.color.setHex(palette(params.element).mid);
      startEffect();
    },
    replay() { if (current) startEffect(); },
    stop() { current = null; clearEffect(); },
    setSpeed(s) { speed = Math.max(0.05, Math.min(2, Number(s) || 1)); },
    setSound(on) { audio.setEnabled(on); },
    get soundOn() { return audio.enabled; },
    resetCamera() { camera.position.copy(CAMERA_HOME); controls.target.copy(CAMERA_TARGET); controls.update(); },
    resize,
    dispose() {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      clearEffect();
      resizeObserver?.disconnect();
      intersection?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      audio.dispose();
      controls.dispose();
      composer.dispose?.();
      bloom.dispose?.();
      disposeObject(scene);
      renderer.dispose();
      renderer.forceContextLoss?.();
      renderer.domElement.remove();
      overlay.remove();
      flashEl.remove();
    },
    // exposed for the browser harness and tests
    _debug: {
      scene, camera, renderer, effectRoot, dummies, glowMaterial,
      /** Stops the animation loop and advances the current effect by `seconds` at 60 Hz, then draws one frame. */
      simulate(seconds) {
        manual = true;
        if (frame) { cancelAnimationFrame(frame); frame = 0; }
        const steps = Math.max(0, Math.round(seconds * 60));
        for (let i = 0; i < steps; i++) step(1 / 60, false);
        step(0, true);
        return { effectAlive: !!effect, children: effectRoot.children.length };
      },
    },
  };
}
