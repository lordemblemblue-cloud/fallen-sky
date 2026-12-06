// Shared machinery of the owner-monster upgrade (owner, 2026-12-06: "go to each and every last one of them and do a
// upgrade. I want to see a night and day difference ... 3 times the effort"): materials, glowing parts, a small
// world-space particle system per actor, slash arcs, and helpers to dress a rig part with extra pieces.
// Everything here uses plain three.js materials (MeshStandard/Physical/Basic) so it runs on the game's WebGPU
// renderer as well as WebGL; nothing writes GLSL.

const TAU = Math.PI * 2;

/** Materials of one actor's upgrade (made once per actor so a death fade or hit flash stays its own). */
export function createUpgradeMaterials(THREE) {
  const made = [];
  const keep = (m) => (made.push(m), m);
  return {
    list: made,
    // (the game's scene has no environment map, so metals stay half-metallic: fully metallic reads black there)
    /** a lit surface: kind sets the feel (bone, cloth, metal, chitin, crystal, fur, wood, gold, stone, ice) */
    surface(kind, color, extra = {}) {
      const p = {
        bone: { roughness: 0.78, metalness: 0.0 }, cloth: { roughness: 0.95, metalness: 0.0 },
        metal: { roughness: 0.42, metalness: 0.45 }, chitin: { roughness: 0.38, metalness: 0.15 },
        fur: { roughness: 1.0, metalness: 0.0 }, wood: { roughness: 0.88, metalness: 0.0 },
        gold: { roughness: 0.35, metalness: 0.55 }, stone: { roughness: 0.9, metalness: 0.05 },
        leather: { roughness: 0.7, metalness: 0.05 }, scale: { roughness: 0.45, metalness: 0.2 },
      }[kind] || { roughness: 0.7, metalness: 0.1 };
      return keep(new THREE.MeshStandardMaterial({ color, ...p, ...extra }));
    },
    /** see-through crystal or ice */
    crystal(color, { opacity = 0.78, emissive = color, emissiveIntensity = 0.35 } = {}) {
      return keep(new THREE.MeshPhysicalMaterial({ color, roughness: 0.08, metalness: 0.0, transmission: 0.0, transparent: true,
        opacity, emissive, emissiveIntensity, clearcoat: 1, clearcoatRoughness: 0.05, flatShading: true }));
    },
    /** a light source on the creature: brighter than white so the bloom catches it */
    glow(color, intensity = 2.2, { opacity = 1, additive = false } = {}) {
      const c = new THREE.Color(color).multiplyScalar(intensity);
      return keep(new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: opacity < 1 || additive, opacity,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !additive, fog: false }));
    },
    dispose() { made.forEach((m) => m.dispose()); made.length = 0; },
  };
}

/**
 * Dresses rig parts. add(part, geometry, material, { at, rot, scale, live }) parents a mesh to `part` in the part's
 * own frame. `live` marks a piece the upgrade moves itself (it must not be merged with the static parts).
 */
export function createDresser(THREE, geometries = []) {
  return {
    geometries,
    add(part, geo, mat, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], live = false, shadow = true, name = '' } = {}) {
      if (!part) return null;
      geometries.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(at[0], at[1], at[2]); m.rotation.set(rot[0], rot[1], rot[2]);
      if (typeof scale === 'number') m.scale.setScalar(scale); else m.scale.set(scale[0], scale[1], scale[2]);
      m.castShadow = shadow && !mat.transparent; m.receiveShadow = true;
      if (live) m.userData.keepUnmerged = true;
      m.userData.ownerUpgrade = true;
      if (name) m.name = name;
      part.add(m);
      return m;
    },
    dispose() { geometries.forEach((g) => g.dispose()); geometries.length = 0; },
  };
}

/** A row of spikes or thorns along a line in a part's frame: from `a` to `b`, `n` cones of length `len`, tipped `dir`. */
export function spikeRow(THREE, dress, part, mat, a, b, n, len, radius, tilt = [0, 0, 0], { jitter = 0.25, seed = 1 } = {}) {
  const geo = new THREE.ConeGeometry(radius, len, 5);
  geo.translate(0, len / 2, 0);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    const k = 1 + (rnd() - 0.5) * jitter;
    out.push(dress.add(part, i === 0 ? geo : geo, mat, {
      at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u],
      rot: [tilt[0] + (rnd() - 0.5) * jitter * 0.6, tilt[1], tilt[2] + (rnd() - 0.5) * jitter * 0.6], scale: [k, k * (0.8 + 0.4 * Math.sin(u * Math.PI)), k],
    }));
  }
  return out;
}

/**
 * World-space particles for one actor: one instanced mesh (a few dozen sparks, embers, dust, snow or mist puffs).
 * spawn({ x, y, z, vx, vy, vz, life, size, grow, color, gravity, drag, spin }).
 */
export function createParticles(THREE, { max = 72, additive = true } = {}) {
  const geo = new THREE.OctahedronGeometry(1, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.userData.keepUnmerged = true; mesh.userData.ownerUpgrade = true;
  mesh.name = 'owner-monster-particles';
  const P = [];
  for (let i = 0; i < max; i++) P.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, size: 0.05, grow: 0, gravity: 0, drag: 0, spin: 0, rot: 0, color: new THREE.Color() });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < max; i++) { mesh.setMatrixAt(i, zero); mesh.setColorAt(i, new THREE.Color(0)); }
  let cursor = 0, live = 0;
  return {
    mesh,
    get live() { return live; },
    spawn(o) {
      const k = P[cursor]; cursor = (cursor + 1) % max;
      Object.assign(k, { alive: true, x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, age: 0, life: o.life || 0.6,
        size: o.size || 0.05, grow: o.grow || 0, gravity: o.gravity || 0, drag: o.drag ?? 1.2, spin: o.spin ?? 6, rot: Math.random() * TAU });
      k.color.set(o.color ?? 0xffffff).multiplyScalar(o.bright ?? 1.6);
    },
    update(dt) {
      live = 0;
      for (let i = 0; i < max; i++) {
        const k = P[i];
        if (!k.alive) continue;
        k.age += dt;
        if (k.age >= k.life) { k.alive = false; mesh.setMatrixAt(i, zero); continue; }
        live++;
        const f = Math.exp(-k.drag * dt);
        k.vx *= f; k.vz *= f; k.vy = k.vy * f - k.gravity * dt;
        k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.rot += k.spin * dt;
        const u = k.age / k.life, fade = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
        const sz = Math.max(0.0001, (k.size + k.grow * k.age) * fade);
        q.setFromEuler(e.set(k.rot, k.rot * 0.7, 0)); m4.compose(p.set(k.x, k.y, k.z), q, s.set(sz, sz, sz));
        mesh.setMatrixAt(i, m4); mesh.setColorAt(i, k.color);
      }
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); mesh.removeFromParent(); },
  };
}

/** A crescent slash in front of the creature: shown on contact, sweeps and fades in ~0.28 s. */
export function createSlashArc(THREE, color, { radius = 1.1, width = 0.22 } = {}) {
  const geo = new THREE.RingGeometry(radius - width, radius, 40, 1, -1.3, 2.6);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.4), transparent: true, opacity: 0, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(2.2), transparent: true, opacity: 0, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const coreGeo = new THREE.RingGeometry(radius - width * 0.35, radius - width * 0.1, 40, 1, -1.3, 2.6);
  const g = new THREE.Group(); g.name = 'owner-monster-slash';
  const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(coreGeo, core);
  for (const m of [a, b]) { m.userData.keepUnmerged = true; m.userData.ownerUpgrade = true; m.frustumCulled = false; g.add(m); }
  g.visible = false;
  let t = 1, dir = 1;
  return {
    group: g,
    fire({ at = [0, 1, 0.8], tilt = 0.35, flip = false } = {}) {
      t = 0; dir = flip ? -1 : 1; g.visible = true;
      g.position.set(at[0], at[1], at[2]); g.rotation.set(Math.PI / 2 - 0.15, 0, tilt * dir);
    },
    update(dt) {
      if (t >= 1) return;
      t = Math.min(1, t + dt / 0.28);
      const sweep = (t - 0.5) * 1.6 * dir;
      g.rotation.y = sweep; g.scale.setScalar(0.85 + t * 0.35);
      const o = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      mat.opacity = 0.85 * o; core.opacity = 0.95 * o;
      if (t >= 1) g.visible = false;
    },
    dispose() { geo.dispose(); coreGeo.dispose(); mat.dispose(); core.dispose(); },
  };
}

/** World position of a point given in a part's frame. */
export function worldOf(THREE, part, x = 0, y = 0, z = 0, out = new THREE.Vector3()) {
  part.updateWorldMatrix(true, false);
  return out.set(x, y, z).applyMatrix4(part.matrixWorld);
}

/** The scene an object is in (particles live in world space, beside the creature). */
export function sceneOf(o) { let p = o; while (p?.parent) p = p.parent; return p?.isScene ? p : null; }
