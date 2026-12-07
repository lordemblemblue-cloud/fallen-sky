// The game's weather, seen and heard (owner, 2026-12-06; the rules are in severeWeather.mjs).
//
//   rain        motion-blurred streaks slanted by the wind (falling at ~9 m/s and carried sideways by it, so a hurricane
//               drives the rain almost flat), splash crowns where drops hit the ground near you, distant rain sheets
//               round the view, and ground that turns dark and glossy while it is wet and dries afterwards;
//   snow        soft flakes that tumble and flutter as they fall at about 1 m/s and drift with the wind; in a blizzard
//               they race sideways through a white-out;
//   lightning   branching bolts from the cloud base to the ground (and flashes inside the cloud), flickering through
//               their return strokes, lighting the land; the thunder follows at the speed of sound;
//   wind        trees, bushes and grass bend the way it blows and as hard as it blows (the plants' shared wind,
//               landscaping/floraMotion.mjs); leaves, twigs and dust are blown along; in a gale streaks of wind race
//               past;
//   tornado     a rotating condensation funnel that sways like a rope, a churning dust and debris cloud at its foot,
//               debris whirled up and flung out; it travels with the storm, its winds push the player about and, at
//               the core, lift them off their feet;
//   earthquake  the ground and the camera shake (a P-wave jolt, then the S waves), dust rises, the plants tremble, a
//               low rumble.
// Plain materials (Basic/Standard) and instanced meshes updated on the CPU: the same on WebGPU and classic WebGL.
import { createWeatherDirector, tornadoWindAt } from "./severeWeather.mjs";
import { createCurtainTexture, createFlakeTexture, createFunnelTexture, createPuffTexture, createSplashTexture, createStreakTexture } from "./weatherTextures.mjs";
import { createWeatherAudio } from "./weatherAudio.mjs";
import { createVolumetricClouds } from "./volumetricClouds.mjs";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const MPH = 0.44704;

export const WEATHER_VISUALS = Object.freeze({
  rain: Object.freeze({ count: 5200, box: 30, top: 32, fall: [8.5, 10.5], width: 0.022, exposure: 1 / 24 }),
  splash: Object.freeze({ count: 360, life: 0.24, near: 20, share: 0.35 }),
  snow: Object.freeze({ count: 4200, box: 26, top: 20, fall: [0.7, 1.4], size: [0.05, 0.13] }),
  leaves: Object.freeze({ count: 520, box: 30 }),
  streaks: Object.freeze({ count: 90 }),
  bolts: 3,
  tornado: Object.freeze({ height: 320, debris: 380, chunks: 110 }),
  dust: Object.freeze({ count: 140 }),
});

function seeded(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

/**
 * createWeatherSystem(THREE, { scene, camera, env, groundAt, terrainMaterial, budget }) ->
 *   { update(dt, envState, player), playerEffect(dt, player, groundY), floraWeather(), force(kind), state, dispose() }
 */
export function createWeatherSystem(THREE, { scene, camera, env = null, groundAt = () => 0, terrainMaterial = null, budget = globalThis.__gw3dGraphicsBudget, audio = true, seed, clouds: withClouds = false, sunLight = null } = {}) {
  const V = WEATHER_VISUALS, scale = clamp(Number(budget?.particleScale) || 1, 0.2, 1);
  const director = createWeatherDirector(seed ? { seed } : {});
  const sound = audio ? createWeatherAudio() : null;
  const root = new THREE.Group(); root.name = "weather"; scene.add(root);
  // The owner's volumetric clouds (volumetricClouds.mjs), driven by this weather: cover, darkness, drift, lightning.
  const clouds = withClouds ? createVolumetricClouds(THREE, { scene: root, budget }) : null;
  const sunDir = new THREE.Vector3();
  const rand = seeded(9917);
  const disposables = [];
  const keep = (...things) => { disposables.push(...things); return things[0]; };
  const camPos = new THREE.Vector3(), camRight = new THREE.Vector3(), camUp = new THREE.Vector3();
  const tex = { streak: keep(createStreakTexture(THREE)), flake: keep(createFlakeTexture(THREE)), splash: keep(createSplashTexture(THREE)),
    curtain: keep(createCurtainTexture(THREE)), snowCurtain: keep(createCurtainTexture(THREE, { snow: true })), puff: keep(createPuffTexture(THREE)), funnel: keep(createFunnelTexture(THREE)) };
  const quad = keep(new THREE.PlaneGeometry(1, 1));
  const instanced = (geometry, material, count, name) => {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(1, count)); m.name = name; m.frustumCulled = false; m.count = 0;
    m.instanceMatrix.setUsage?.(THREE.DynamicDrawUsage); root.add(m); keep(material); return m;
  };
  const setM = (arr, o, xx, xy, xz, yx, yy, yz, zx, zy, zz, px, py, pz) => {
    arr[o] = xx; arr[o + 1] = xy; arr[o + 2] = xz; arr[o + 3] = 0; arr[o + 4] = yx; arr[o + 5] = yy; arr[o + 6] = yz; arr[o + 7] = 0;
    arr[o + 8] = zx; arr[o + 9] = zy; arr[o + 10] = zz; arr[o + 11] = 0; arr[o + 12] = px; arr[o + 13] = py; arr[o + 14] = pz; arr[o + 15] = 1;
  };

  // ---- rain ------------------------------------------------------------------------------------------------------
  const R = V.rain, rainN = Math.round(R.count * scale);
  const rainMesh = instanced(quad, new THREE.MeshBasicMaterial({ map: tex.streak, color: 0xb9c8d8, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, fog: true }), rainN, "weather-rain");
  const drops = new Float32Array(rainN * 4); // x, y, z, speed factor
  for (let i = 0; i < rainN; i++) { drops[i * 4] = (rand() - 0.5) * 2 * R.box; drops[i * 4 + 1] = rand() * R.top; drops[i * 4 + 2] = (rand() - 0.5) * 2 * R.box; drops[i * 4 + 3] = lerp(R.fall[0], R.fall[1], rand()); }
  let rainSeeded = false;
  const S = V.splash, splashN = Math.round(S.count * scale);
  const splashMesh = instanced(quad, new THREE.MeshBasicMaterial({ map: tex.splash, color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }), splashN, "weather-splashes");
  splashMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(splashN * 3), 3);
  const splashes = new Float32Array(splashN * 4).fill(-1); // x, y, z, age (-1 free)
  let splashNext = 0;
  // distant rain sheets: two open cylinders round the camera, tilted with the fall
  const curtainGeo = keep(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true));
  // the sheets fade out toward their top and bottom edges (an alpha map on the cylinder's own v, not scrolled)
  const fadeData = new Uint8Array(4 * 64);
  for (let y = 0; y < 64; y++) { const v = y / 63, a = Math.round(255 * smooth(v, 0, 0.3) * (1 - smooth(v, 0.6, 1))); fadeData.set([a, a, a, 255], y * 4); }
  const fade = keep(new THREE.DataTexture(fadeData, 1, 64, THREE.RGBAFormat)); fade.needsUpdate = true; fade.magFilter = fade.minFilter = THREE.LinearFilter;
  const curtainMat = (map, color) => new THREE.MeshBasicMaterial({ map, alphaMap: fade, color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const curtains = [[24, 60, 9, 2.2], [52, 80, 16, 2.6]].map(([radius, height, rx, ry], k) => {
    const m = new THREE.Mesh(curtainGeo, keep(curtainMat(k ? tex.curtain.clone() : tex.curtain, 0xc3ccd6)));
    m.material.map.repeat.set(rx, ry); m.material.map.wrapS = m.material.map.wrapT = THREE.RepeatWrapping; m.material.map.needsUpdate = true;
    m.scale.set(radius, height, radius); m.name = "weather-rain-sheet"; m.frustumCulled = false; m.renderOrder = 2; root.add(m); return m;
  });
  const snowCurtain = new THREE.Mesh(curtainGeo, keep(curtainMat(tex.snowCurtain, 0xffffff)));
  snowCurtain.material.map.repeat.set(10, 3); snowCurtain.scale.set(20, 46, 20); snowCurtain.frustumCulled = false; snowCurtain.name = "weather-snow-sheet"; root.add(snowCurtain);

  // ---- snow ------------------------------------------------------------------------------------------------------
  const SN = V.snow, snowN = Math.round(SN.count * scale);
  const snowMesh = instanced(quad, new THREE.MeshBasicMaterial({ map: tex.flake, color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, fog: true }), snowN, "weather-snow");
  const flakes = new Float32Array(snowN * 6); // x, y, z, fall, size, phase
  for (let i = 0; i < snowN; i++) { const o = i * 6; flakes[o] = (rand() - 0.5) * 2 * SN.box; flakes[o + 1] = rand() * SN.top; flakes[o + 2] = (rand() - 0.5) * 2 * SN.box; flakes[o + 3] = lerp(SN.fall[0], SN.fall[1], rand()); flakes[o + 4] = lerp(SN.size[0], SN.size[1], rand() * rand()); flakes[o + 5] = rand() * 100; }

  // ---- wind-blown leaves and wind streaks ------------------------------------------------------------------------
  const L = V.leaves, leafN = Math.round(L.count * scale);
  const leafGeo = keep(new THREE.PlaneGeometry(0.1, 0.065));
  const leafMesh = instanced(leafGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), leafN, "weather-leaves");
  const leafColors = new Float32Array(leafN * 3), palette = [[0.33, 0.42, 0.12], [0.55, 0.36, 0.08], [0.6, 0.22, 0.06], [0.42, 0.3, 0.12], [0.24, 0.32, 0.1]];
  for (let i = 0; i < leafN; i++) { const c = palette[Math.floor(rand() * palette.length)]; leafColors.set(c.map((v) => Math.pow(v, 2.2) * (0.8 + rand() * 0.4)), i * 3); }
  leafMesh.instanceColor = new THREE.InstancedBufferAttribute(leafColors, 3);
  const leaves = new Float32Array(leafN * 8); // x, y, z, spin a, spin b, phase, speed, height
  for (let i = 0; i < leafN; i++) { const o = i * 8; leaves[o] = (rand() - 0.5) * 2 * L.box; leaves[o + 1] = rand() * 6; leaves[o + 2] = (rand() - 0.5) * 2 * L.box; leaves[o + 3] = rand() * 9; leaves[o + 4] = rand() * 9; leaves[o + 5] = rand() * 50; leaves[o + 6] = 0.6 + rand() * 0.5; leaves[o + 7] = 0.2 + rand() * rand() * 9; }
  const streakN = Math.round(V.streaks.count * scale);
  const streakMesh = instanced(quad, new THREE.MeshBasicMaterial({ map: tex.streak, color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true }), streakN, "weather-wind-streaks");
  const windStreaks = new Float32Array(streakN * 4);
  for (let i = 0; i < streakN; i++) { windStreaks[i * 4] = (rand() - 0.5) * 70; windStreaks[i * 4 + 1] = 0.8 + rand() * 12; windStreaks[i * 4 + 2] = (rand() - 0.5) * 70; windStreaks[i * 4 + 3] = 3 + rand() * 6; }

  // ---- lightning -------------------------------------------------------------------------------------------------
  const flash = new THREE.DirectionalLight(0xd6e4ff, 0); flash.name = "weather-lightning-flash"; root.add(flash); root.add(flash.target);
  const groundGlow = new THREE.PointLight(0xc9dcff, 0, 160, 2); groundGlow.name = "weather-strike-glow"; root.add(groundGlow);
  const boltCore = keep(new THREE.MeshBasicMaterial({ color: 0xf4f7ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  const boltGlow = keep(new THREE.MeshBasicMaterial({ color: 0x7d9cff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  const bolts = [];
  const pendingThunder = [];
  function boltPath(x0, y0, z0, x1, y1, z1, rnd) {
    // midpoint displacement down the channel, with branches that fork off and die out
    const segs = [];
    const walk = (ax, ay, az, bx, by, bz, width, depth) => {
      const len = Math.hypot(bx - ax, by - ay, bz - az);
      if (depth <= 0 || len < 6) { segs.push([ax, ay, az, bx, by, bz, width]); return; }
      const j = len * 0.16, mx = (ax + bx) / 2 + (rnd() - 0.5) * j, my = (ay + by) / 2 + (rnd() - 0.5) * j * 0.4, mz = (az + bz) / 2 + (rnd() - 0.5) * j;
      walk(ax, ay, az, mx, my, mz, width, depth - 1); walk(mx, my, mz, bx, by, bz, width, depth - 1);
      if (depth > 2 && width > 0.25 && rnd() < 0.3) { // a branch
        const bl = len * (0.35 + rnd() * 0.4);
        walk(mx, my, mz, mx + (rnd() - 0.5) * bl, my - bl * (0.5 + rnd() * 0.4), mz + (rnd() - 0.5) * bl, width * 0.45, depth - 2);
      }
    };
    walk(x0, y0, z0, x1, y1, z1, 1, 8);
    return segs;
  }
  function boltMesh(segs, eye, scaleW, material) {
    const pos = new Float32Array(segs.length * 18), a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Vector3(), side = new THREE.Vector3(), dir = new THREE.Vector3(), view = new THREE.Vector3();
    segs.forEach((s, k) => {
      a.set(s[0], s[1], s[2]); b.set(s[3], s[4], s[5]); m.addVectors(a, b).multiplyScalar(0.5);
      dir.subVectors(b, a).normalize(); view.subVectors(eye, m).normalize(); side.crossVectors(dir, view).normalize().multiplyScalar(s[6] * scaleW * 0.5);
      const q = [a.x - side.x, a.y - side.y, a.z - side.z, a.x + side.x, a.y + side.y, a.z + side.z, b.x + side.x, b.y + side.y, b.z + side.z, b.x - side.x, b.y - side.y, b.z - side.z];
      pos.set([q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], q[0], q[1], q[2], q[6], q[7], q[8], q[9], q[10], q[11]], k * 18);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material.clone()); mesh.frustumCulled = false; mesh.renderOrder = 5; return mesh;
  }
  function strike(s) {
    camera.getWorldPosition(camPos);
    const rnd = seeded(s.seed), gy = s.ground ? groundAt(s.x, s.z) : 0;
    // the bolt leaves the base of the cloud overhead (the storm cloud nearest the strike) and lights it from inside
    const over = clouds?.cloudOver(s.x, s.z);
    const top = over ? over.baseY + 4 : 230 + rnd() * 60;
    if (over) clouds.flash(s.x + (over.x - s.x) * 0.3, top + 30, s.z + (over.z - s.z) * 0.3, (s.ground ? 3.4 : 2.6) * (0.6 + s.loudness * 0.6), rnd() < 0.55 ? 0xc4b5fd : 0xbae6fd);
    if (s.ground && bolts.length < V.bolts) {
      const segs = boltPath(over ? lerp(s.x, over.x, 0.3) + (rnd() - 0.5) * 30 : s.x + (rnd() - 0.5) * 80, top, over ? lerp(s.z, over.z, 0.3) + (rnd() - 0.5) * 30 : s.z + (rnd() - 0.5) * 80, s.x, gy, s.z, rnd);
      const w = 0.9 + s.distance / 320;
      const core = boltMesh(segs, camPos, w, boltCore), glow = boltMesh(segs, camPos, w * 7, boltGlow);
      root.add(core, glow);
      const strokes = [0, 0.05 + rnd() * 0.04, 0.12 + rnd() * 0.06, rnd() < 0.5 ? 0.22 + rnd() * 0.1 : -1].filter((t) => t >= 0);
      bolts.push({ core, glow, t: 0, strokes, life: 0.55, x: s.x, y: gy, z: s.z, loud: s.loudness });
    } else bolts.push({ core: null, glow: null, t: 0, strokes: [0, 0.09 + rnd() * 0.1], life: 0.4, x: s.x, y: top - 40, z: s.z, loud: s.loudness * 0.6, cloud: true });
    pendingThunder.push({ at: s.thunderDelay, loud: s.loudness * (s.ground ? 1 : 0.7), distance: s.distance });
  }
  function updateBolts(dt) {
    let light = 0, gx = 0, gy = 0, gz = 0;
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.t += dt;
      let f = 0; for (const t0 of b.strokes) if (b.t >= t0) f = Math.max(f, Math.exp(-(b.t - t0) * 26));
      if (b.core) { b.core.material.opacity = f; b.glow.material.opacity = f * 0.32; }
      const bright = f * (0.4 + b.loud * 0.8) * (b.cloud ? 0.55 : 1);
      if (bright > light) { light = bright; gx = b.x; gy = b.y; gz = b.z; }
      if (b.t > b.life) { if (b.core) { for (const m of [b.core, b.glow]) { root.remove(m); m.geometry.dispose(); m.material.dispose(); } } bolts.splice(i, 1); }
    }
    flash.intensity = light * 5.5;
    if (light > 0) { flash.position.set(gx, gy + 300, gz); flash.target.position.set(camPos.x, camPos.y, camPos.z); groundGlow.position.set(gx, gy + 25, gz); }
    groundGlow.intensity = light * 900;
    env?.triggerLightningFlash?.(light);
    for (let i = pendingThunder.length - 1; i >= 0; i--) { const p = pendingThunder[i]; p.at -= dt; if (p.at <= 0) { sound?.thunder(p.loud, p.distance); pendingThunder.splice(i, 1); } }
  }

  // ---- tornado ---------------------------------------------------------------------------------------------------
  const T = V.tornado;
  const tornadoGroup = new THREE.Group(); tornadoGroup.name = "weather-tornado"; tornadoGroup.visible = false; root.add(tornadoGroup);
  const RINGS = 44, SEGS = 40;
  function funnelGeometry() {
    const g = new THREE.CylinderGeometry(1, 1, 1, SEGS, RINGS, true); g.translate(0, 0.5, 0);
    const c = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) { const h = g.attributes.position.getY(i), dust = 1 - smooth(h, 0, 0.12); c.set([lerp(0.46, 0.34, dust), lerp(0.45, 0.28, dust), lerp(0.44, 0.2, dust)].map((v) => Math.pow(v, 2.2) * 1.6), i * 3); }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    return g;
  }
  const funnelGeo = keep(funnelGeometry()), sheathGeo = keep(funnelGeometry());
  const funnelBase = Float32Array.from(funnelGeo.attributes.position.array), sheathBase = Float32Array.from(sheathGeo.attributes.position.array);
  const funnelMat = keep(new THREE.MeshStandardMaterial({ map: tex.funnel, vertexColors: true, color: 0xffffff, roughness: 1, metalness: 0, transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide }));
  const sheathMap = keep(tex.funnel.clone()); sheathMap.wrapS = sheathMap.wrapT = THREE.RepeatWrapping; sheathMap.needsUpdate = true;
  const sheathMat = keep(new THREE.MeshStandardMaterial({ map: sheathMap, vertexColors: true, roughness: 1, metalness: 0, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
  funnelMat.map.repeat.set(3, 2); sheathMap.repeat.set(2, 1.5);
  const funnel = new THREE.Mesh(funnelGeo, funnelMat), sheath = new THREE.Mesh(sheathGeo, sheathMat);
  funnel.frustumCulled = sheath.frustumCulled = false; funnel.renderOrder = 3; sheath.renderOrder = 4;
  tornadoGroup.add(funnel, sheath);
  const debrisN = Math.round(T.debris * scale), chunkN = Math.round(T.chunks * scale);
  const debrisMesh = instanced(quad, new THREE.MeshStandardMaterial({ map: tex.puff, color: 0x7a6650, roughness: 1, transparent: true, opacity: 0.62, depthWrite: false }), debrisN, "weather-tornado-dust");
  tornadoGroup.attach(debrisMesh);
  const chunkMesh = instanced(keep(new THREE.BoxGeometry(1, 0.18, 0.35)), new THREE.MeshStandardMaterial({ color: 0x5b4a38, roughness: 0.9 }), chunkN, "weather-tornado-debris");
  tornadoGroup.attach(chunkMesh);
  const debris = new Float32Array(debrisN * 5); // angle, radius factor, height, rise, size
  for (let i = 0; i < debrisN; i++) { const o = i * 5; debris[o] = rand() * Math.PI * 2; debris[o + 1] = 0.8 + rand() * 2.6; debris[o + 2] = rand() * rand() * 30; debris[o + 3] = 1.5 + rand() * 4; debris[o + 4] = 7 + rand() * 12; }
  // the lowered wall cloud the funnel hangs from: big dark puffs turning slowly round it
  const wallN = 36;
  const wallMesh = instanced(quad, new THREE.MeshStandardMaterial({ map: tex.puff, color: 0x4a4e55, roughness: 1, transparent: true, opacity: 0.9, depthWrite: false }), wallN, "weather-wall-cloud");
  tornadoGroup.attach(wallMesh);
  const wall = new Float32Array(wallN * 4);
  for (let i = 0; i < wallN; i++) { wall[i * 4] = rand() * Math.PI * 2; wall[i * 4 + 1] = rand(); wall[i * 4 + 2] = rand() * 30; wall[i * 4 + 3] = 70 + rand() * 90; }
  const chunks = new Float32Array(chunkN * 7); // angle, radius factor, height, rise, size, spin, state
  for (let i = 0; i < chunkN; i++) { const o = i * 7; chunks[o] = rand() * Math.PI * 2; chunks[o + 1] = 0.6 + rand() * 1.6; chunks[o + 2] = rand() * 70; chunks[o + 3] = 5 + rand() * 14; chunks[o + 4] = 0.3 + rand() * 1.1; chunks[o + 5] = rand() * 10; }
  let tornadoTime = 0;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  function updateTornado(dt, t, wind) {
    if (!t) { tornadoGroup.visible = false; debrisMesh.count = chunkMesh.count = 0; return; }
    tornadoTime += dt;
    const gy = groundAt(t.x, t.z), core = t.core, H = T.height, k = t.strength;
    tornadoGroup.visible = k > 0.01; tornadoGroup.position.set(t.x, gy - 1, t.z);
    // the funnel: narrow at the ground, flaring to the cloud base; it sways like a rope and leans downwind
    const lean = 0.1 + wind.mph / 900;
    const shape = (base, target, rBottom, rTop, wob) => {
      const p = target.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2], h = by * H;
        const r = (rBottom + (rTop - rBottom) * Math.pow(by, 1.75)) * (0.9 + 0.1 * k) * (1 + wob * Math.sin(by * 23 + tornadoTime * 3 + Math.atan2(bz, bx) * 2));
        const sway = (Math.sin(by * 4.2 + tornadoTime * 0.45) * 0.045 + Math.sin(by * 9 - tornadoTime * 0.8) * 0.015) * h * (1 - by * 0.6);
        p.setXYZ(i, bx * r + wind.dirX * lean * h * by + sway * 0.7, h, bz * r + wind.dirZ * lean * h * by + sway * 0.5);
      }
      p.needsUpdate = true; target.computeVertexNormals();
    };
    shape(funnelBase, funnelGeo, core * 0.38, core * 5.2, 0.05);
    shape(sheathBase, sheathGeo, core * 1.35, core * 6.6, 0.12);
    funnelMat.opacity = 0.86 * k; sheathMat.opacity = 0.38 * k;
    funnelMat.map.offset.x -= dt * (0.35 + t.ef * 0.12); funnelMat.map.offset.y -= dt * 0.08; sheathMap.offset.x -= dt * (0.22 + t.ef * 0.08);
    {
      const wa = wallMesh.instanceMatrix.array, cx = wind.dirX * lean * H, cz = wind.dirZ * lean * H;
      for (let i = 0; i < wallN; i++) {
        const o = i * 4; wall[o] += dt * 0.03;
        const r = core * 6 + wall[o + 1] * core * 16, x = cx + Math.cos(wall[o]) * r, z = cz + Math.sin(wall[o]) * r, y = H - 10 + wall[o + 2] - wall[o + 1] * 25, s = wall[o + 3] * k;
        setM(wa, i * 16, camRight.x * s, camRight.y * s, camRight.z * s, camUp.x * s * 0.55, camUp.y * s * 0.55, camUp.z * s * 0.55, 0, 0, 1, x, y, z);
      }
      wallMesh.count = wallN; wallMesh.instanceMatrix.needsUpdate = true;
    }
    // the dust cloud at its foot and the debris it whirls up
    camera.getWorldPosition(camPos);
    camRight.setFromMatrixColumn(camera.matrixWorld, 0); camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    const vmax = t.mph * MPH * k, arr = debrisMesh.instanceMatrix.array;
    for (let i = 0; i < debrisN; i++) {
      const o = i * 5, r = core * debris[o + 1], omega = (r < core ? vmax / core : vmax * Math.pow(core / r, 0.6) / r) * 0.6;
      debris[o] += omega * dt; debris[o + 2] += debris[o + 3] * dt * k; if (debris[o + 2] > 32) { debris[o + 2] = rand() * 3; debris[o + 1] = 0.8 + rand() * 2.6; }
      const x = Math.cos(debris[o]) * r, z = Math.sin(debris[o]) * r, y = debris[o + 2], s = debris[o + 4] * (1.15 - y / 50) * k; // a churning skirt of dust at the foot
      setM(arr, i * 16, camRight.x * s, camRight.y * s, camRight.z * s, camUp.x * s, camUp.y * s, camUp.z * s, 0, 0, 1, x, y, z);
    }
    debrisMesh.count = debrisN; debrisMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < chunkN; i++) {
      const o = i * 7;
      let r = core * chunks[o + 1];
      chunks[o] += (vmax / Math.max(r, core)) * dt * 0.8; chunks[o + 2] += chunks[o + 3] * dt * k;
      if (chunks[o + 2] > 90) { chunks[o + 1] += dt * 1.5; r = core * chunks[o + 1]; } // flung out at the top
      if (chunks[o + 1] > 4.5 || chunks[o + 2] > 160) { chunks[o + 1] = 0.6 + rand() * 1.4; chunks[o + 2] = 0; }
      chunks[o + 5] += dt * 6;
      e.set(chunks[o + 5], chunks[o + 5] * 0.7, chunks[o + 5] * 1.3); q.setFromEuler(e);
      v3.set(Math.cos(chunks[o]) * r, chunks[o + 2], Math.sin(chunks[o]) * r); s3.setScalar(chunks[o + 4] * k);
      m4.compose(v3, q, s3); chunkMesh.setMatrixAt(i, m4);
    }
    chunkMesh.count = chunkN; chunkMesh.instanceMatrix.needsUpdate = true;
  }

  // ---- earthquake dust -------------------------------------------------------------------------------------------
  const dustN = Math.round(V.dust.count * scale);
  const dustMesh = instanced(quad, new THREE.MeshStandardMaterial({ map: tex.puff, color: 0x9b8a72, roughness: 1, transparent: true, opacity: 0.5, depthWrite: false }), dustN, "weather-quake-dust");
  const dust = new Float32Array(dustN * 5).fill(-1); // x, y, z, age, size
  let dustNext = 0;

  // ---- ground wetness --------------------------------------------------------------------------------------------
  let wet = 0;
  const dry = terrainMaterial ? { roughness: terrainMaterial.roughness, color: terrainMaterial.color?.clone?.() } : null;

  // ---- per frame -------------------------------------------------------------------------------------------------
  let state = null, lastSevereSky = null, time = 0;
  function update(dt, envState = {}, player = { x: 0, z: 0 }) {
    const step = clamp(Number(dt) || 0, 0, 0.1);
    time += step;
    state = director.update(step, envState, player);
    // the sky of a severe episode (darker, foggier) without touching the forecast or the player's own pick
    const sky = state.episode && state.episode.rise > 0.15 ? state.episode.skyWeather : null;
    if (sky !== lastSevereSky) { env?.setSevereSky?.(sky); lastSevereSky = sky; }
    for (const alert of state.alerts) {
      try { globalThis.dispatchEvent?.(new CustomEvent("fallensky:weather-alert", { detail: alert })); } catch { /* no DOM */ }
      globalThis.__weatherAlert = { ...alert, at: Date.now() };
    }
    camera.getWorldPosition(camPos);
    camRight.setFromMatrixColumn(camera.matrixWorld, 0); camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    const w = state.wind, ws = w.mph * MPH, wx = w.dirX * ws, wz = w.dirZ * ws;
    for (const s of state.strikes) strike(s);
    updateBolts(step);
    updateRain(step, state, wx, wz);
    updateSnow(step, state, wx, wz);
    updateWind(step, state, wx, wz);
    updateTornado(step, state.tornado, w);
    updateDust(step, state, player);
    if (clouds) {
      if (sunLight) sunDir.copy(sunLight.position).sub(sunLight.target?.position || v3.set(0, 0, 0)).normalize();
      const t = Number(envState?.time), daylight = Number.isFinite(t) ? smooth(t, 5.2, 7.4) * (1 - smooth(t, 17.4, 19.6)) : 1;
      clouds.update(step, { camera, weather: state, sunDirection: sunLight ? sunDir : null, fog: scene.fog, daylight: Math.max(0.08, daylight) });
    }
    // the ground darkens and turns glossy in the rain, and dries over a few minutes
    const raining = state.precip === "rain" ? state.intensity : 0;
    wet = clamp(wet + (raining > 0.05 ? raining * step / 30 : -step / 200));
    if (terrainMaterial && dry) {
      terrainMaterial.roughness = lerp(dry.roughness, 0.42, wet);
      if (dry.color) terrainMaterial.color.copy(dry.color).multiplyScalar(lerp(1, 0.74, wet));
    }
    const tornadoNear = state.tornado ? clamp(1 - (state.tornado.local?.r ?? 1e4) / 700) * state.tornado.strength : 0;
    // player.hearing (audio/atlasNatureSounds.mjs altitudeHearing): the wind as heard at the player's height
    const hearing = player?.hearing;
    sound?.update({ precip: state.precip, intensity: state.intensity, mph: w.mph * (hearing?.mphScale ?? 1), gust: w.gust, tornado: tornadoNear,
      shake: state.shake, exposure: hearing?.exposure ?? 1, precipHeard: hearing?.precip ?? 1 });
    return state;
  }

  function updateRain(dt, st, wx, wz) {
    const amount = st.precip === "rain" ? st.intensity : 0;
    const n = Math.round(rainN * amount);
    rainMesh.count = n;
    for (const c of curtains) { c.visible = amount > 0.02; c.material.opacity = amount * (c === curtains[0] ? 0.22 : 0.3); }
    if (!n) { splashMesh.count = 0; return; }
    if (!rainSeeded) { rainSeeded = true; for (let i = 0; i < rainN; i++) { drops[i * 4] += camPos.x; drops[i * 4 + 1] += camPos.y; drops[i * 4 + 2] += camPos.z; } }
    const arr = rainMesh.instanceMatrix.array, box = R.box;
    let fallMean = 9.4;
    for (let i = 0; i < n; i++) {
      const o = i * 4, speed = drops[o + 3];
      const vx = wx * 0.92, vz = wz * 0.92, vy = -speed;
      let x = drops[o] + vx * dt, y = drops[o + 1] + vy * dt, z = drops[o + 2] + vz * dt;
      if (x < camPos.x - box) x += 2 * box; else if (x > camPos.x + box) x -= 2 * box;
      if (z < camPos.z - box) z += 2 * box; else if (z > camPos.z + box) z -= 2 * box;
      const gy = groundAt(x, z);
      if (y < gy || y < camPos.y - 18) {
        if (y < gy + 0.5 && rand() < S.share && Math.hypot(x - camPos.x, z - camPos.z) < S.near) spawnSplash(x, gy + 0.03, z);
        y = Math.max(gy, camPos.y - 6) + 6 + rand() * R.top; x = camPos.x + (rand() - 0.5) * 2 * box; z = camPos.z + (rand() - 0.5) * 2 * box;
      }
      drops[o] = x; drops[o + 1] = y; drops[o + 2] = z;
      // a streak along the drop's motion, turned about that axis to face the camera
      const vl = Math.hypot(vx, vy, vz), ax = vx / vl, ay = vy / vl, az = vz / vl, len = vl * R.exposure * (1 + amount * 0.3);
      let tx = camPos.x - x, ty = camPos.y - y, tz = camPos.z - z;
      let sx = ay * tz - az * ty, sy = az * tx - ax * tz, sz = ax * ty - ay * tx; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
      const wdt = R.width * (1 + Math.min(2.5, Math.hypot(tx, ty, tz) / 18)); // wider far off, so they do not vanish into single pixels
      setM(arr, i * 16, sx * wdt, sy * wdt, sz * wdt, -ax * len, -ay * len, -az * len, ay * sz - az * sy, az * sx - ax * sz, ax * sy - ay * sx, x - ax * len * 0.5, y - ay * len * 0.5, z - az * len * 0.5);
      fallMean = speed;
    }
    rainMesh.instanceMatrix.needsUpdate = true;
    rainMesh.material.opacity = 0.42 + amount * 0.38;
    // rain sheets: tilted with the fall, their streaks running down
    const tilt = Math.atan2(Math.hypot(wx, wz) * 0.92, fallMean);
    for (const c of curtains) {
      c.position.set(camPos.x, camPos.y + 8, camPos.z);
      // the sheet's top leans upwind: the rain comes down out of the wind
      if (wx || wz) c.quaternion.setFromAxisAngle(v3.set(wz, 0, -wx).normalize(), -tilt); else c.quaternion.identity();
      c.material.map.offset.y += dt * fallMean / (c.scale.y / c.material.map.repeat.y) * 0.9;
    }
    // splashes: a crown that opens and fades in a quarter of a second
    let live = 0; const sa = splashMesh.instanceMatrix.array, sc = splashMesh.instanceColor.array;
    for (let i = 0; i < splashN; i++) {
      const o = i * 4; if (splashes[o + 3] < 0) continue;
      splashes[o + 3] += dt; const a = splashes[o + 3] / S.life;
      if (a >= 1) { splashes[o + 3] = -1; continue; }
      const r = 0.06 + a * 0.26, f = (1 - a) * (1 - a);
      setM(sa, live * 16, r, 0, 0, 0, 0, -r, 0, 1, 0, splashes[o], splashes[o + 1], splashes[o + 2]);
      sc[live * 3] = sc[live * 3 + 1] = sc[live * 3 + 2] = f * 0.8; live++;
    }
    splashMesh.count = live; splashMesh.instanceMatrix.needsUpdate = true; splashMesh.instanceColor.needsUpdate = true;
  }
  function spawnSplash(x, y, z) { const o = splashNext * 4; splashes[o] = x; splashes[o + 1] = y; splashes[o + 2] = z; splashes[o + 3] = 0; splashNext = (splashNext + 1) % splashN; }

  let snowSeeded = false;
  function updateSnow(dt, st, wx, wz) {
    const amount = st.precip === "snow" ? st.intensity : 0, blizzard = st.episode?.kind === "blizzard" ? st.episode.rise : 0;
    const n = Math.round(snowN * amount);
    snowMesh.count = n;
    snowCurtain.visible = amount > 0.02; snowCurtain.material.opacity = amount * (0.1 + blizzard * 0.3);
    if (!n) return;
    if (!snowSeeded) { snowSeeded = true; for (let i = 0; i < snowN; i++) { flakes[i * 6] += camPos.x; flakes[i * 6 + 1] += camPos.y; flakes[i * 6 + 2] += camPos.z; } }
    const arr = snowMesh.instanceMatrix.array, box = SN.box;
    for (let i = 0; i < n; i++) {
      const o = i * 6, ph = flakes[o + 5] + time;
      // flakes ride the wind almost fully, flutter in little loops and fall slowly
      const fx = Math.sin(ph * 1.3) * 0.45 + Math.sin(ph * 2.9) * 0.18, fz = Math.cos(ph * 1.1) * 0.45;
      let x = flakes[o] + (wx * 0.95 + fx) * dt, y = flakes[o + 1] - flakes[o + 3] * (1 + blizzard * 0.6) * dt + Math.sin(ph * 2.1) * 0.25 * dt, z = flakes[o + 2] + (wz * 0.95 + fz) * dt;
      if (x < camPos.x - box) x += 2 * box; else if (x > camPos.x + box) x -= 2 * box;
      if (z < camPos.z - box) z += 2 * box; else if (z > camPos.z + box) z -= 2 * box;
      const gy = groundAt(x, z);
      if (y < gy || y < camPos.y - 10) { y = Math.max(gy, camPos.y - 4) + 2 + rand() * SN.top; x = camPos.x + (rand() - 0.5) * 2 * box; z = camPos.z + (rand() - 0.5) * 2 * box; }
      flakes[o] = x; flakes[o + 1] = y; flakes[o + 2] = z;
      const s = flakes[o + 4] * (1 + blizzard * 0.3);
      // in a strong wind the flakes race past as short blurred streaks (what the eye sees in a blizzard)
      const mvx = wx * 0.95 + fx, mvy = -flakes[o + 3] * (1 + blizzard * 0.6), mvz = wz * 0.95 + fz, sp = Math.hypot(mvx, mvy, mvz);
      if (sp > 5) {
        const ax = mvx / sp, ay = mvy / sp, az = mvz / sp, len = Math.max(s, sp * 0.03);
        const tx = camPos.x - x, ty = camPos.y - y, tz = camPos.z - z;
        let sx = ay * tz - az * ty, sy = az * tx - ax * tz, sz = ax * ty - ay * tx; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
        setM(arr, i * 16, sx * s, sy * s, sz * s, ax * len, ay * len, az * len, ay * sz - az * sy, az * sx - ax * sz, ax * sy - ay * sx, x, y, z);
        continue;
      }
      const turn = Math.sin(ph * 3) * 0.5, c = Math.cos(turn), sn = Math.sin(turn);
      const rx = camRight.x * c + camUp.x * sn, ry = camRight.y * c + camUp.y * sn, rz = camRight.z * c + camUp.z * sn;
      const ux = camUp.x * c - camRight.x * sn, uy = camUp.y * c - camRight.y * sn, uz = camUp.z * c - camRight.z * sn;
      setM(arr, i * 16, rx * s, ry * s, rz * s, ux * s, uy * s, uz * s, 0, 0, 1, x, y, z);
    }
    snowMesh.instanceMatrix.needsUpdate = true;
    snowCurtain.position.set(camPos.x, camPos.y + 5, camPos.z);
    const tilt = Math.atan2(Math.hypot(wx, wz), 1.1);
    if (wx || wz) snowCurtain.quaternion.setFromAxisAngle(v3.set(wz, 0, -wx).normalize(), -Math.min(1.3, tilt)); else snowCurtain.quaternion.identity();
    snowCurtain.material.map.offset.y += dt * 0.05; snowCurtain.material.map.offset.x += dt * 0.02 * (1 + blizzard * 4);
  }

  function updateWind(dt, st, wx, wz) {
    const mph = st.wind.mph, gust = st.wind.gust, snowy = st.precip === "snow";
    // leaves, twigs and grit: more of them and faster the harder it blows
    const n = Math.round(leafN * smooth(mph, 12, 48) * (snowy ? 0.3 : 1));
    leafMesh.count = n;
    if (n) {
      const box = L.box, ws = Math.hypot(wx, wz) || 1;
      for (let i = 0; i < n; i++) {
        const o = i * 8, ph = leaves[o + 5] + time;
        let x = leaves[o] + wx * leaves[o + 6] * (0.7 + gust * 0.5) * dt + Math.sin(ph * 2.3) * 0.6 * dt;
        let z = leaves[o + 2] + wz * leaves[o + 6] * (0.7 + gust * 0.5) * dt + Math.cos(ph * 1.9) * 0.6 * dt;
        const gy = groundAt(x, z);
        let y = gy + leaves[o + 7] * (0.6 + 0.4 * Math.sin(ph * 0.7)) + Math.sin(ph * 3.1) * 0.3;
        if (Math.hypot(x - camPos.x, z - camPos.z) > box) { // came in from the upwind edge
          const a = rand() * Math.PI - Math.PI / 2, ux = -wx / ws, uz = -wz / ws, c = Math.cos(a), s = Math.sin(a);
          x = camPos.x + (ux * c - uz * s) * box * 0.95; z = camPos.z + (ux * s + uz * c) * box * 0.95;
        }
        leaves[o] = x; leaves[o + 2] = z; leaves[o + 1] = y;
        e.set(ph * leaves[o + 3] * 0.4, ph * leaves[o + 4] * 0.3, ph * 0.9); q.setFromEuler(e);
        v3.set(x, y, z); s3.setScalar(0.8 + (i % 7) * 0.12); m4.compose(v3, q, s3); leafMesh.setMatrixAt(i, m4);
      }
      leafMesh.instanceMatrix.needsUpdate = true;
    }
    // streaks of wind racing past in a gale
    const m = Math.round(streakN * smooth(mph, 30, 70));
    streakMesh.count = m;
    if (m) {
      const arr = streakMesh.instanceMatrix.array, ws = Math.hypot(wx, wz) || 1, ax = wx / ws, az = wz / ws;
      for (let i = 0; i < m; i++) {
        const o = i * 4;
        let x = windStreaks[o] + wx * 1.25 * dt, z = windStreaks[o + 2] + wz * 1.25 * dt;
        if (Math.hypot(x, z) > 36) { const a = rand() * 2 * Math.PI; x = -ax * 34 + Math.cos(a) * 18; z = -az * 34 + Math.sin(a) * 18; }
        windStreaks[o] = x; windStreaks[o + 2] = z;
        const px = camPos.x + x, pz = camPos.z + z, py = groundAt(px, pz) + windStreaks[o + 1], len = windStreaks[o + 3];
        // lie along the wind, facing up a little toward the camera
        setM(arr, i * 16, 0, 0.05, 0, -ax * len, 0, -az * len, az, 0, -ax, px, py, pz); // bright head downwind
      }
      streakMesh.instanceMatrix.needsUpdate = true;
    }
  }

  function updateDust(dt, st, player) {
    const shake = st.shake || 0;
    if (shake > 0.12) for (let k = 0; k < Math.ceil(shake * 4); k++) {
      if (rand() > shake * 0.9) continue;
      const a = rand() * Math.PI * 2, d = 2 + rand() * 22, x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d, o = dustNext * 5;
      dust[o] = x; dust[o + 1] = groundAt(x, z); dust[o + 2] = z; dust[o + 3] = 0; dust[o + 4] = 1 + rand() * 2.5; dustNext = (dustNext + 1) % dustN;
    }
    let live = 0; const arr = dustMesh.instanceMatrix.array;
    for (let i = 0; i < dustN; i++) {
      const o = i * 5; if (dust[o + 3] < 0) continue;
      dust[o + 3] += dt; const a = dust[o + 3] / 3; if (a >= 1) { dust[o + 3] = -1; continue; }
      const s = dust[o + 4] * (0.5 + a) * (1 - a * 0.6), y = dust[o + 1] + a * 2.2;
      setM(arr, live * 16, camRight.x * s, camRight.y * s, camRight.z * s, camUp.x * s, camUp.y * s, camUp.z * s, 0, 0, 1, dust[o], y, dust[o + 2]); live++;
    }
    dustMesh.count = live; dustMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * The weather's hold on the player, in the shape the game's tornado hook expects: { liftY, shake, lockMovement,
   * allowLookUp }. A tornado's winds shove the player sideways (and lift them at the core); an earthquake shakes the
   * camera. `player` is the hero's object (its position is moved here).
   */
  function playerEffect(dt, player, groundY = 0) {
    const out = { allowLookUp: false, lockMovement: false, liftY: 0, shake: state?.shake || 0 };
    // standing on a cloud: it carries you along with the wind
    if (clouds && player?.position) {
      const carry = clouds.carryAt(player.position.x, player.position.z, player.position.y), step = clamp(Number(dt) || 0, 0, 0.1);
      if (carry) { player.position.x += carry.x * step; player.position.z += carry.z * step; out.onCloud = true; }
    }
    const t = state?.tornado;
    if (!t || !player?.position || !(t.strength > 0)) return out;
    const p = player.position, wind = tornadoWindAt(t, p.x, p.z), step = clamp(Number(dt) || 0, 0, 0.1);
    const reach = clamp(1 - wind.r / (t.core * 6));
    if (reach <= 0) return out;
    const push = 0.11 * reach; // a fraction of the wind becomes the player's drift
    p.x += wind.x * push * step; p.z += wind.z * push * step;
    if (wind.r < t.core * 0.9 && p.y < groundY + 9) out.liftY = wind.up * 0.08 * step;
    out.shake = Math.max(out.shake, reach * 0.9 * t.strength);
    return out;
  }
  /** For the plants' wind (landscaping/floraMotion.mjs setWeather). */
  function floraWeather() {
    if (!state) return null;
    let mph = state.wind.mph;
    if (state.tornado?.local) mph = Math.max(mph, Math.min(160, state.tornado.local.mph * state.tornado.strength)); // near a funnel the trees thrash
    return { windMph: mph, windDirectionDeg: state.wind.fromDeg, shake: state.shake };
  }
  function force(kind, player) { return director.force(kind, player); }
  function dispose() {
    env?.setSevereSky?.(null); env?.triggerLightningFlash?.(0);
    if (terrainMaterial && dry) { terrainMaterial.roughness = dry.roughness; if (dry.color) terrainMaterial.color.copy(dry.color); }
    for (const b of bolts) for (const m of [b.core, b.glow]) if (m) { m.geometry.dispose(); m.material.dispose(); }
    root.traverse((o) => { if (o.isInstancedMesh) o.dispose?.(); });
    for (const d of disposables) d?.dispose?.();
    clouds?.dispose(); sound?.dispose(); root.removeFromParent();
  }
  /** The cloud floor under feet (volumetricClouds.mjs walkHeightAt), or null. */
  const cloudFloorAt = (x, z, feetY) => clouds ? clouds.walkHeightAt(x, z, feetY) : null;
  return { update, playerEffect, floraWeather, force, dispose, root, clouds, cloudFloorAt, get state() { return state; }, get wetness() { return wet; } };
}
