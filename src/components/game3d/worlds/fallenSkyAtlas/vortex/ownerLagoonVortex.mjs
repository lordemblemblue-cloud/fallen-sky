import { ATLAS_WHIRLPOOL } from "./atlasVortexTravel.mjs";

// The owner's 3d_webgpu_low_poly_water_vortex_lagoon_viewer.html (mode "1. Spinning Water Vortex") set into the atlas
// sea at the Eastern Sea Vortex. Ported from the page:
// - the polar low-poly water disc (44 rings, the page's 72 sectors, facets denser at the eye), its surface function
//   (funnel, three spiral arms, chop, shoreline lapping, wake ripples) and its depth / foam / swimmer-pocket colours;
// - the 340 swirling foam crystals; the scrolling Voronoi caustics on the sea floor;
// - wake ripples from the player's own swimming.
// Fitted to the atlas so it does not look out of place (owner 2026-12-03: "interact or replace some parts of the water
// that's there ... make sure that it all aligns and mix together"):
// - the atlas water plane's coarse cells under the vortex are cut out, and the gap from the square cut to the vortex rim
//   is filled with the atlas's own water material;
// - the disc uses the atlas water material's look (same opacity, roughness, flat facets), its waves die out at the rim
//   and its colours turn into the atlas teal there, so the seam is flat and the same colour;
// - the page's MeshPhysicalMaterial transmission is left out: it needs a second pass of the whole scene each frame,
//   and the atlas water round it is plain see-through;
// - the atlas's own ink ring at the foot of its ocean wind vortex is hidden (the whirlpool takes its place); the ink
//   ribbons above stay.
// Page units are scaled `scale` times across (16.8 → 25.2 m); heights are the page's metres.

const RADIAL_RINGS = 44;
const SECTOR_SEGS = 72;
const FOAM_PARTICLE_COUNT = 340;

function hash2D(ix, iy, seed = 1) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** The page's tileable Voronoi caustic network (lines 240-290), on a canvas from `createCanvas`. */
export function drawOwnerCaustics(createCanvas) {
  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const pts = [];
  const cellCount = 18;
  for (let i = 0; i < cellCount; i++) pts.push({ x: hash2D(i, 3, 91) * size, y: hash2D(i, 7, 91) * size });
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let d1 = 99999, d2 = 99999;
      for (let i = 0; i < cellCount; i++) {
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const d = Math.hypot(x - (pts[i].x + ox * size), y - (pts[i].y + oy * size));
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
          }
        }
      }
      const edge = Math.max(0, 1 - Math.abs(d2 - d1) / 14);
      const glow = Math.pow(edge, 2.4);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, Math.round(130 + glow * 125));
      img.data[idx + 1] = Math.min(255, Math.round(215 + glow * 40));
      img.data[idx + 2] = 255;
      img.data[idx + 3] = Math.round(glow * 210);
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * The page's surface function (lines 697-753), vortex mode, in page units: `x`, `z`, `r`, `theta` round the eye,
 * `waterDepth` in metres. Returns { y, foamFactor }.
 */
export function ownerVortexSurface(x, z, r, theta, timeSec, waterDepth, { spin, wave, ripples = [] }) {
  const depthAtten = Math.min(1, waterDepth / 1.4);
  const funnelDepth = (1.4 + spin * 3.8) * Math.exp(-(r * r) / (8.5 + spin * 7.5));
  const spiralPhase = theta * 3.0 + r * 1.15 - timeSec * (2.6 + spin * 5.8);
  const spiralRidge = Math.sin(spiralPhase) * (0.14 + wave * 0.28) * Math.exp(-r / 12.0) * (r / (r + 0.8));
  const chop = Math.sin(x * 0.85 + timeSec * 2.1) * Math.cos(z * 0.85 - timeSec * 1.8) * (0.06 + wave * 0.16);
  let y = (-funnelDepth + spiralRidge + chop) * depthAtten;
  const throatFoam = Math.exp(-Math.pow((r - (1.3 + spin * 1.4)) / 1.4, 2)) * (0.35 + spin * 0.65);
  const spiralCrestFoam = Math.max(0, Math.sin(spiralPhase) - 0.55) * 1.3 * Math.exp(-r / 9.0);
  let foamFactor = Math.max(throatFoam, spiralCrestFoam);
  if (waterDepth > 0.01 && waterDepth < 0.72) {
    const shoreRatio = 1 - waterDepth / 0.72;
    y += Math.sin(timeSec * 3.2 - r * 1.8) * 0.05 * shoreRatio;
    foamFactor = Math.max(foamFactor, shoreRatio * (0.65 + 0.35 * Math.sin(timeSec * 2.8 + theta * 5.0)));
  }
  for (let i = 0; i < ripples.length; i++) {
    const wk = ripples[i];
    const band = Math.hypot(x - wk.x, z - wk.z) - wk.age * 4.2;
    if (Math.abs(band) < 1.35) {
      const env = Math.exp(-(band * band) * 3.2) * (1 - wk.age / wk.maxAge) * wk.strength;
      y += Math.cos(band * 6.5) * 0.22 * env * depthAtten;
      foamFactor = Math.max(foamFactor, env * 0.85);
    }
  }
  return { y, foamFactor: Math.min(1, foamFactor) };
}

/** The still funnel (no arms, chop or ripples): the shape the swim surface follows. Page units in, metres out. */
export function ownerFunnelDepth(r, waterDepth, spin = ATLAS_WHIRLPOOL.spin) {
  return (1.4 + spin * 3.8) * Math.exp(-(r * r) / (8.5 + spin * 7.5)) * Math.min(1, waterDepth / 1.4);
}

const smooth = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** The square of atlas water cells the vortex disc touches: { x0, x1, z0, z1 } in world metres. */
export function whirlpoolCutRect(waterGeometry, w = ATLAS_WHIRLPOOL) {
  const p = waterGeometry?.parameters || {};
  const size = Number(p.width) || 2000, segs = Number(p.widthSegments) || 64, cell = size / segs, half = size / 2;
  const lo = (v) => Math.floor((v - w.discRadius + half) / cell) * cell - half;
  const hi = (v) => Math.ceil((v + w.discRadius + half) / cell) * cell - half;
  return { x0: lo(w.x), x1: hi(w.x), z0: lo(w.z), z1: hi(w.z), cell };
}

/** The ray from the eye at angle `a` to the edge of the cut. */
function rayToRect(cx, cz, a, rect) {
  const dx = Math.cos(a), dz = Math.sin(a);
  let t = Infinity;
  if (dx > 1e-9) t = Math.min(t, (rect.x1 - cx) / dx);
  if (dx < -1e-9) t = Math.min(t, (rect.x0 - cx) / dx);
  if (dz > 1e-9) t = Math.min(t, (rect.z1 - cz) / dz);
  if (dz < -1e-9) t = Math.min(t, (rect.z0 - cz) / dz);
  return { x: cx + dx * t, z: cz + dz * t };
}

/** The disc's sector angles: the page's 72 plus the four corners of the cut (so the fill has no cracks). */
export function whirlpoolSectorAngles(rect, w = ATLAS_WHIRLPOOL) {
  const twoPi = Math.PI * 2;
  const norm = (a) => ((a % twoPi) + twoPi) % twoPi;
  const list = [];
  for (let s = 0; s < SECTOR_SEGS; s++) list.push((s / SECTOR_SEGS) * twoPi);
  for (const [x, z] of [[rect.x0, rect.z0], [rect.x1, rect.z0], [rect.x1, rect.z1], [rect.x0, rect.z1]]) {
    const a = norm(Math.atan2(z - w.z, x - w.x));
    if (!list.some((b) => Math.abs(b - a) < 1e-6)) list.push(a);
  }
  return list.sort((a, b) => a - b);
}

/**
 * Sets the whirlpool into the atlas world. `world` is the atlas world object (waterMesh, waterMat, getTerrainHeight,
 * activeVortices). Call `update(dt, timeSec, playerPosition)` each frame; add `swimMeshes` to the swim index (after the
 * cut, which this does at once); `dispose()` puts the atlas water back as it was.
 */
export function createOwnerLagoonVortex({ THREE, world, createCanvas = null, w = ATLAS_WHIRLPOOL } = {}) {
  const S = w.scale;
  const R = w.discRadius;
  const waterMesh = world.waterMesh;
  const parent = waterMesh.parent || world.root;
  const terrainAt = (x, z) => world.getTerrainHeight(x, z);
  const depthAt = (x, z) => Math.max(0, w.waterY - terrainAt(x, z));

  // 1. Cut the atlas water's cells under the vortex (the triangles whose centre lies in the square).
  const waterGeo = waterMesh.geometry;
  const rect = whirlpoolCutRect(waterGeo, w);
  waterMesh.updateWorldMatrix(true, false);
  const originalIndex = waterGeo.index;
  const pos = waterGeo.attributes.position;
  const v = new THREE.Vector3();
  const kept = [];
  for (let t = 0; t < originalIndex.count; t += 3) {
    let sx = 0, sz = 0;
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, originalIndex.getX(t + k)).applyMatrix4(waterMesh.matrixWorld); sx += v.x; sz += v.z; }
    sx /= 3; sz /= 3;
    if (sx > rect.x0 && sx < rect.x1 && sz > rect.z0 && sz < rect.z1) continue;
    kept.push(originalIndex.getX(t), originalIndex.getX(t + 1), originalIndex.getX(t + 2));
  }
  const cutTriangles = (originalIndex.count - kept.length) / 3;
  waterGeo.setIndex(kept);

  const angles = whirlpoolSectorAngles(rect, w);
  const stride = angles.length + 1; // the seam column repeats the first angle

  // 2. The fill from the cut's square edge to the disc rim, flat, in the atlas's own water material.
  const fillPos = [], fillIdx = [];
  for (let s = 0; s <= angles.length; s++) {
    const a = angles[s % angles.length];
    const outer = rayToRect(w.x, w.z, a, rect);
    fillPos.push(w.x + Math.cos(a) * R, w.waterY, w.z + Math.sin(a) * R, outer.x, w.waterY, outer.z);
  }
  for (let s = 0; s < angles.length; s++) {
    const i0 = s * 2, o0 = i0 + 1, i1 = i0 + 2, o1 = i0 + 3;
    fillIdx.push(i0, i1, o0, o0, i1, o1);
  }
  const fillGeo = new THREE.BufferGeometry();
  fillGeo.setAttribute("position", new THREE.Float32BufferAttribute(fillPos, 3));
  fillGeo.setIndex(fillIdx);
  fillGeo.computeVertexNormals();
  const fill = new THREE.Mesh(fillGeo, world.waterMat || waterMesh.material);
  fill.name = "atlas-whirlpool-fill";
  parent.add(fill);

  // 3. The page's polar disc (lines 430-495), with the cut's corner angles added to its sectors.
  const base = []; // per vertex: page x, page z, page r, theta, world x, world z, depth, rim fade, colour blend
  const discPos = [], discCol = [], discIdx = [];
  for (let rIdx = 0; rIdx <= RADIAL_RINGS; rIdx++) {
    const frac = rIdx / RADIAL_RINGS;
    const radius = Math.pow(frac, 1.18) * R;
    for (let s = 0; s <= angles.length; s++) {
      const theta = angles[s % angles.length];
      const wx = w.x + Math.cos(theta) * radius, wz = w.z + Math.sin(theta) * radius;
      discPos.push(wx, w.waterY, wz);
      discCol.push(0.05, 0.55, 0.78);
      const rp = radius / S;
      base.push({ px: Math.cos(theta) * rp, pz: Math.sin(theta) * rp, rp, theta, wx, wz, depth: depthAt(wx, wz),
        fade: 1 - smooth(0.72 * R, R, radius), blend: smooth(0.55 * R, R, radius) });
    }
  }
  for (let rIdx = 0; rIdx < RADIAL_RINGS; rIdx++) {
    for (let s = 0; s < angles.length; s++) {
      const a = rIdx * stride + s, b = (rIdx + 1) * stride + s, c = (rIdx + 1) * stride + s + 1, d = rIdx * stride + s + 1;
      discIdx.push(a, b, d, b, c, d);
    }
  }
  const discGeo = new THREE.BufferGeometry();
  discGeo.setAttribute("position", new THREE.Float32BufferAttribute(discPos, 3));
  discGeo.setAttribute("color", new THREE.Float32BufferAttribute(discCol, 3));
  discGeo.setIndex(discIdx);
  discGeo.computeVertexNormals();
  const atlasMat = world.waterMat || waterMesh.material;
  const discMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: atlasMat?.roughness ?? 0.18, metalness: atlasMat?.metalness ?? 0.25,
    transparent: true, opacity: atlasMat?.opacity ?? 0.78, depthWrite: false, flatShading: true, side: THREE.DoubleSide,
  });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.name = "atlas-whirlpool";
  disc.renderOrder = 2;
  disc.frustumCulled = false; // its vertices move every frame
  parent.add(disc);

  // The swim surface: the disc's still funnel, built once (the moving arms and chop stay within ±0.45 m of it).
  const swimPos = new Float32Array(discPos.length);
  for (let i = 0; i < base.length; i++) {
    const b = base[i];
    swimPos[i * 3] = b.wx;
    swimPos[i * 3 + 1] = w.waterY - ownerFunnelDepth(b.rp, b.depth, w.spin) * b.fade;
    swimPos[i * 3 + 2] = b.wz;
  }
  const swimGeo = new THREE.BufferGeometry();
  swimGeo.setAttribute("position", new THREE.BufferAttribute(swimPos, 3));
  swimGeo.setIndex(discIdx);
  const swimSurface = new THREE.Mesh(swimGeo); // never drawn
  swimSurface.name = "atlas-whirlpool-swim-surface";

  // 4. The page's foam crystals (lines 500-522), scaled across.
  const foamGeo = new THREE.OctahedronGeometry(0.11 * S, 0);
  const foamMat = new THREE.MeshStandardMaterial({ color: "#f0f9ff", roughness: 0.35, transparent: true, opacity: 0.85, flatShading: true });
  const foam = new THREE.InstancedMesh(foamGeo, foamMat, FOAM_PARTICLE_COUNT);
  foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  foam.name = "atlas-whirlpool-foam";
  foam.frustumCulled = false;
  parent.add(foam);
  let seed = 0x5eed;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const foamParticles = [];
  for (let i = 0; i < FOAM_PARTICLE_COUNT; i++) {
    foamParticles.push({ radius: 0.45 + rand() * 13.5, angle: rand() * Math.PI * 2, speedOffset: 0.8 + rand() * 0.45,
      scale: 0.45 + rand() * 1.15, bobPhase: rand() * Math.PI * 2 });
  }

  // 5. The page's caustics on the sea floor under the disc (lines 373-385, 404).
  let caustics = null, causticsTex = null;
  if (createCanvas) {
    causticsTex = new THREE.CanvasTexture(drawOwnerCaustics(createCanvas));
    causticsTex.wrapS = causticsTex.wrapT = THREE.RepeatWrapping;
    causticsTex.colorSpace = THREE.SRGBColorSpace;
    const tile = (2.1 * 18.5 * S) / 6; // the page repeats it 6 times over its 38.85-unit floor
    const cPos = [], cUv = [], cIdx = [];
    const rings = 14, secs = 48;
    for (let ri = 0; ri <= rings; ri++) {
      const radius = (ri / rings) * R;
      for (let s = 0; s <= secs; s++) {
        const a = (s / secs) * Math.PI * 2;
        const x = w.x + Math.cos(a) * radius, z = w.z + Math.sin(a) * radius;
        const h = terrainAt(x, z);
        cPos.push(x, h < w.waterY - 0.05 ? h + 0.04 : h - 2, z);
        cUv.push(x / tile, z / tile);
      }
    }
    for (let ri = 0; ri < rings; ri++) for (let s = 0; s < secs; s++) {
      const a = ri * (secs + 1) + s, b = (ri + 1) * (secs + 1) + s;
      cIdx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute("position", new THREE.Float32BufferAttribute(cPos, 3));
    cGeo.setAttribute("uv", new THREE.Float32BufferAttribute(cUv, 2));
    cGeo.setIndex(cIdx);
    caustics = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ map: causticsTex, transparent: true, opacity: 0.48,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    caustics.name = "atlas-whirlpool-caustics";
    parent.add(caustics);
  }

  // 6. The atlas's own ink ring at the foot of its ocean vortex gives way to the whirlpool.
  const oceanVortex = (world.activeVortices || []).find((o) => o.id === "ocean");
  const ringWasVisible = oceanVortex?.baseRing?.visible;
  if (oceanVortex?.baseRing) oceanVortex.baseRing.visible = false;

  // The page's colours (lines 814-819) and the atlas water's teal at the rim.
  const cAbyssal = new THREE.Color("#0284c7"), cMid = new THREE.Color("#38bdf8"), cShallow = new THREE.Color("#e0f2fe");
  const cClear = new THREE.Color("#f0f9ff"), cFoam = new THREE.Color("#ffffff");
  const cAtlas = new THREE.Color(atlasMat?.color ?? 0x14b8a6);
  const tmp = new THREE.Color();
  const dummy = new THREE.Object3D();
  const ripples = [];
  let wakeTimer = 0, lastPlayer = null, disposed = false;

  function spawnRipple(px, pz, strength) {
    ripples.push({ x: px, z: pz, age: 0, maxAge: 2.4, strength });
    if (ripples.length > 26) ripples.shift();
  }

  /** One frame. `player` = the player's position (world). Far away, only the clock runs. */
  function update(dt, timeSec, player = null) {
    if (disposed) return;
    dt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    if (causticsTex) { causticsTex.offset.x = (timeSec * 0.04) % 1; causticsTex.offset.y = (timeSec * 0.03) % 1; }
    const far = player && Math.hypot(player.x - w.x, player.z - w.z) > 420;
    if (far) return;
    // the player's wake (page lines 908-932): only while in the disc's water
    let spx = 1e9, spz = 1e9;
    if (player) {
      spx = (player.x - w.x) / S; spz = (player.z - w.z) / S;
      const inDisc = Math.hypot(spx, spz) < R / S && Math.abs(player.y - w.waterY) < 6;
      const moving = lastPlayer && Math.hypot(player.x - lastPlayer.x, player.z - lastPlayer.z) > 0.5 * dt;
      lastPlayer = { x: player.x, z: player.z };
      wakeTimer += dt;
      if (inDisc && wakeTimer > (moving ? 0.16 : 0.48)) { wakeTimer = 0; spawnRipple(spx, spz, moving ? 0.95 : 0.35); }
      if (!inDisc) { spx = 1e9; spz = 1e9; }
    }
    for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].age += dt; if (ripples[i].age >= ripples[i].maxAge) ripples.splice(i, 1); }
    const opts = { spin: w.spin, wave: w.wave, ripples };
    const wPos = discGeo.attributes.position, wCol = discGeo.attributes.color;
    for (let i = 0; i < base.length; i++) {
      const b = base[i];
      const surf = ownerVortexSurface(b.px, b.pz, b.rp, b.theta, timeSec, b.depth, opts);
      wPos.setY(i, w.waterY + surf.y * b.fade);
      const depthNorm = Math.min(1, b.depth / 4.2);
      tmp.copy(cShallow).lerp(cMid, Math.min(1, depthNorm * 1.3));
      tmp.lerp(cAbyssal, Math.max(0, (depthNorm - 0.35) / 0.65));
      const dSw = Math.hypot(b.px - spx, b.pz - spz);
      if (dSw < 4.2) {
        const clearFactor = Math.pow(1 - dSw / 4.2, 1.4);
        tmp.lerp(cClear, clearFactor * 0.78);
        tmp.lerp(cMid, Math.min(0.45, Math.max(0, surf.y * 2.4) * clearFactor));
      }
      if (surf.foamFactor > 0.02) tmp.lerp(cFoam, surf.foamFactor * 0.85 * b.fade);
      tmp.lerp(cAtlas, b.blend);
      wCol.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    wPos.needsUpdate = true;
    wCol.needsUpdate = true;
    for (let i = 0; i < FOAM_PARTICLE_COUNT; i++) {
      const fp = foamParticles[i];
      fp.angle += ((1.2 + w.spin * 4.5) / (0.65 + fp.radius * 0.35)) * fp.speedOffset * dt;
      fp.radius -= (0.12 + w.spin * 0.35) * dt;
      if (fp.radius < 0.45) fp.radius = 8.5 + rand() * 5.2;
      const fx = Math.cos(fp.angle) * fp.radius, fz = Math.sin(fp.angle) * fp.radius;
      const wx = w.x + fx * S, wz = w.z + fz * S;
      const depth = depthAt(wx, wz);
      const surf = ownerVortexSurface(fx, fz, fp.radius, fp.angle, timeSec, depth, opts);
      dummy.position.set(wx, w.waterY + surf.y * (1 - smooth(0.72 * R, R, fp.radius * S)) + 0.03, wz);
      dummy.rotation.set(timeSec + fp.bobPhase, fp.angle, 0);
      dummy.scale.setScalar(depth > 0.08 ? fp.scale : 0);
      dummy.updateMatrix();
      foam.setMatrixAt(i, dummy.matrix);
    }
    foam.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    waterGeo.setIndex(originalIndex);
    if (oceanVortex?.baseRing) oceanVortex.baseRing.visible = ringWasVisible;
    for (const o of [fill, disc, foam, caustics]) if (o) parent.remove(o);
    fillGeo.dispose(); discGeo.dispose(); discMat.dispose(); swimGeo.dispose(); foamGeo.dispose(); foamMat.dispose();
    if (caustics) { caustics.geometry.dispose(); caustics.material.dispose(); causticsTex.dispose(); }
  }

  return { rect, cutTriangles, disc, fill, foam, caustics, swimMeshes: [swimSurface, fill], update, dispose,
    get rippleCount() { return ripples.length; } };
}
