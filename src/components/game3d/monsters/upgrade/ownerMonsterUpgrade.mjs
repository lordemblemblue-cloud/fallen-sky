// The owner-monster upgrade (owner, 2026-12-06: "I want to see a night and day difference 3 times. The better effort
// that's included in the animation design, that's included in the design of the particular model").
//
// The owner's monster code stays as written (generated from the owner's pages: owner/*.mjs). This layer works on the
// model each page builds:
//   - the model: every BestiaryForge species is dressed with its own pieces (spines, carapace plates, crest sails,
//     bandages, soul fire, icicles, orbiting shards, ...), placed by probing the owner's own surfaces, and the
//     owner's glowing parts get halos the bloom can catch;
//   - the animation: breathing, a head that looks about, live cloth and tails, an anticipation lean and a slash arc in
//     the species' own colour on every strike, a recoil and white flash when hit, footfall dust, and a death that
//     breaks into the species' element (embers, sand, snow, spores, soul light) instead of a stiff fall;
//   - the world: each terrain's air (spores and fireflies, sand wisps, frost breath and snow glints).
// Mini-bosses (Lycanthrope, Leviathan Wyrm) and the Phantom Legion get the same behaviour layer and their own aura.

import { createDresser, createParticles, createSlashArc, createUpgradeMaterials, sceneOf, spikeRow, worldOf } from './monsterFx.mjs';

const TAU = Math.PI * 2;
const TERRAIN = { wolf: 'forest', skeleton: 'forest', briar: 'forest', scorpion: 'desert', mummy: 'desert', basilisk: 'desert',
  yeti: 'winter', wendigo: 'winter', golem: 'winter' };
const ELEMENT = { forest: 0x9be870, desert: 0xf2b45a, winter: 0xbfefff };

/**
 * Surface probe: the first hit of a ray (given in a part's frame) against that part's own meshes (not those of the
 * parts hanging from it: a scorpion's tail curls over its back), returned in the part's frame.
 */
function createProbe(THREE, root, rig) {
  const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), inv = new THREE.Matrix4();
  const parts = new Set(Object.values(rig).flatMap((v) => [].concat(v)).filter((v) => v?.isObject3D && v !== root));
  const own = new Map();
  root.updateMatrixWorld(true);
  const targetsOf = (part) => {
    if (own.has(part)) return own.get(part);
    const out = [];
    const walk = (o) => { for (const c of o.children) { if (parts.has(c)) continue;
      if (c.isMesh && !c.userData.ownerUpgrade && c.visible && !c.material?.transparent) out.push(c); walk(c); } };
    walk(part); own.set(part, out); return out;
  };
  return function probe(part, from, dir, fallback) {
    part.updateWorldMatrix(true, false);
    o.set(...from).applyMatrix4(part.matrixWorld);
    d.set(...dir).transformDirection(part.matrixWorld);
    ray.set(o, d); ray.far = 20;
    // both faces count: some of the owner's lofts are wound inside out, and the nearest surface is the one wanted
    const targets = targetsOf(part), sides = targets.map((m) => m.material.side);
    targets.forEach((m) => { m.material.side = THREE.DoubleSide; });
    const hit = ray.intersectObjects(targets, false)[0];
    targets.forEach((m, i) => { m.material.side = sides[i]; });
    if (!hit) return fallback ? new THREE.Vector3(...fallback) : null;
    return inv.copy(part.matrixWorld).invert(), hit.point.clone().applyMatrix4(inv);
  };
}

// ------------------------------------------------------------------------------------------------ species kits
// Each kit dresses the rig (parts named by the owner's page) and returns { live: [fn(t, dt, state)], glows: [mesh],
// emit: { breath, ambient } } pieces the behaviour layer drives.

function halo(THREE, D, M, part, at, color, r = 0.06, k = 2.6) {
  const geo = new THREE.SphereGeometry(r, 12, 8);
  return D.add(part, geo, M.glow(color, k, { opacity: 0.28, additive: true }), { at, live: true, shadow: false, name: 'eye-halo' });
}

/** The owner's own glowing parts (eyes, cores): halos around them, and they pulse. */
function haloOwnerGlows(THREE, D, M, root, color) {
  const out = [];
  const v = new THREE.Vector3();
  const found = [];
  root.traverse((m) => { if (m.isMesh && m.material?.isMeshBasicMaterial && !m.userData.ownerUpgrade) found.push(m); });
  for (const m of found.slice(0, 6)) {
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const r = Math.max(0.03, Math.min(0.1, m.geometry.boundingSphere.radius * Math.max(m.scale.x, m.scale.y, m.scale.z) * 1.35));
    v.copy(m.position);
    out.push(halo(THREE, D, M, m.parent, [v.x, v.y, v.z], m.material.color.getHex() || color, r, 2.8));
  }
  return out;
}

const KITS = {
  wolf(THREE, rig, D, M, probe) {
    const fur = M.surface('fur', 0x16181f), furTip = M.surface('fur', 0x3a4a63, { emissive: 0x0b3a52, emissiveIntensity: 0.6 });
    const metal = M.surface('metal', 0x6b7380), rune = M.glow(0x38f2ff, 2.4);
    const live = [];
    // the hackles: a ridge of dark fur shards along the spine, longest over the shoulders
    for (let i = 0; i < 11; i++) {
      const z = 0.78 - i * 0.15;
      const top = probe(rig.body, [0, 3, z], [0, -1, 0], [0, 0.3, z]);
      const k = 1.25 - Math.abs(i - 2.5) * 0.08;
      const geo = new THREE.ConeGeometry(0.06 * k, 0.32 * k, 4); geo.translate(0, 0.16 * k, 0);
      D.add(rig.body, geo, i % 3 === 1 ? furTip : fur, { at: [top.x, top.y - 0.02, top.z], rot: [-0.75, 0, 0] });
      for (const s of [-1, 1]) {
        const g2 = new THREE.ConeGeometry(0.045 * k, 0.22 * k, 4); g2.translate(0, 0.11 * k, 0);
        D.add(rig.body, g2, fur, { at: [top.x + s * 0.09, top.y - 0.05, top.z + 0.03], rot: [-0.9, 0, s * 0.55] });
      }
    }
    // a spiked iron collar where the neck meets the shoulders
    // (the head joins the body at (0, 0.32, 0.92) in the body's frame; the ring's axis runs up the neck)
    const collar = D.add(rig.body, new THREE.TorusGeometry(0.25, 0.045, 6, 18), metal, { at: [0, 0.2, 0.8], rot: [-0.55, 0, 0] });
    if (collar) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU; const g = new THREE.ConeGeometry(0.03, 0.12, 4); g.translate(0, 0.06, 0);
      D.add(collar, g, metal, { at: [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], rot: [0, 0, a - Math.PI / 2] });
    }
    // glowing rune lines down the armoured flanks
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const p = probe(rig.body, [s * 2, 0.05 - i * 0.02, 0.35 - i * 0.32], [-s, 0, 0], [s * 0.38, 0, 0]);
      D.add(rig.body, new THREE.BoxGeometry(0.012, 0.035, 0.2), rune, { at: [p.x + s * 0.008, p.y, p.z], rot: [0.35, 0, 0], shadow: false });
    }
    // a heavy brush at the tail's end, swinging behind it
    const brush = D.add(rig.tail, new THREE.ConeGeometry(0.12, 0.42, 6), fur, { at: [0, -0.32, -0.78], rot: [-2.2, 0, 0], live: true });
    live.push((t, dt, st) => { if (brush) brush.rotation.z = Math.sin(t * (st === 'move' ? 7 : 2.2)) * 0.25; });
    return { live, breathColor: 0x9fe8ff };
  },

  skeleton(THREE, rig, D, M, probe) {
    const iron = M.surface('metal', 0x9aa0a8, { roughness: 0.5 }), rust = M.surface('metal', 0x7a4a2c, { roughness: 0.8, metalness: 0.4 });
    const cloth = M.surface('cloth', 0x6b2a30, { side: THREE.DoubleSide }), bone = M.surface('bone', 0xd9cfb6);
    const soul = M.glow(0x4ade80, 2.8), soulSoft = M.glow(0x86efac, 1.6, { opacity: 0.25, additive: true });
    const live = [];
    // a dented iron helm with a ragged crest
    // (the skull is a box: x ±0.17, y -0.05..0.31, z ±0.19 in the head's frame)
    const helm = D.add(rig.head, new THREE.SphereGeometry(0.25, 14, 8, 0, TAU, 0, Math.PI * 0.5), iron, { at: [0, 0.17, -0.01], scale: [1, 0.72, 1.02] });
    D.add(rig.head, new THREE.CylinderGeometry(0.255, 0.255, 0.05, 14, 1, true), rust, { at: [0, 0.18, -0.01], scale: [1, 1, 1.02] }); // the brim
    for (let i = 0; i < 6; i++) { const g = new THREE.ConeGeometry(0.02, 0.17 - Math.abs(i - 2.5) * 0.03, 4); g.translate(0, 0.085, 0);
      D.add(rig.head, g, rust, { at: [0, 0.33 - Math.abs(i - 2.5) * 0.012, 0.15 - i * 0.065], rot: [-0.35, 0, 0] }); }
    D.add(rig.head, new THREE.BoxGeometry(0.035, 0.13, 0.025), iron, { at: [0, 0.14, 0.205] }); // nasal guard
    // soul fire in the sockets (flickering flames) and a soul light caged in the ribs
    const flames = [];
    for (const s of [-1, 1]) { const g = new THREE.ConeGeometry(0.028, 0.13, 5); g.translate(0, 0.05, 0);
      flames.push(D.add(rig.head, g, soul, { at: [s * 0.07, 0.15, 0.17], live: true, shadow: false })); }
    const heart = D.add(rig.torso, new THREE.IcosahedronGeometry(0.075, 1), soul, { at: [0, 0.42, 0.02], live: true, shadow: false });
    const heartHalo = D.add(rig.torso, new THREE.SphereGeometry(0.11, 12, 8), soulSoft, { at: [0, 0.42, 0.02], live: true, shadow: false });
    live.push((t) => {
      flames.forEach((f, i) => { if (f) { f.scale.set(1, 0.8 + 0.35 * Math.abs(Math.sin(t * 11 + i * 2)), 1); f.rotation.z = Math.sin(t * 7 + i) * 0.2; } });
      const b = 1 + 0.18 * Math.sin(t * 3.1); heart?.scale.setScalar(b); heartHalo?.scale.setScalar(0.9 + 0.25 * Math.sin(t * 3.1 + 0.4));
    });
    // a pauldron on the shield arm, spurs down the spine
    const pd = D.add(rig.lArm, new THREE.SphereGeometry(0.13, 10, 6, 0, TAU, 0, Math.PI * 0.5), rust, { at: [-0.04, 0.02, 0.02], scale: [1.1, 0.8, 1.1] });
    if (pd) spikeRow(THREE, D, pd, iron, [-0.08, 0.06, -0.05], [-0.08, 0.06, 0.07], 3, 0.1, 0.02, [0, 0, 0.6]);
    spikeRow(THREE, D, rig.torso, bone, [0, 0.15, -0.16], [0, 0.85, -0.16], 6, 0.09, 0.022, [-1.3, 0, 0], { seed: 5 });
    // tattered cloth hanging from the belt, front and back, moving with the stride
    const strips = [];
    for (let i = 0; i < 6; i++) {
      const front = i < 3, x = (i % 3 - 1) * 0.12, len = 0.34 + ((i * 37) % 5) * 0.04;
      const g = new THREE.PlaneGeometry(0.11, len, 1, 3); g.translate(0, -len / 2, 0);
      strips.push(D.add(rig.pelvis, g, cloth, { at: [x, 0.05, front ? 0.13 : -0.13], rot: [front ? 0.12 : -0.12, 0, 0], live: true }));
    }
    live.push((t, dt, st) => strips.forEach((s, i) => { if (s) s.rotation.x = (i < 3 ? 0.12 : -0.12) + Math.sin(t * (st === 'move' ? 8 : 1.8) + i) * (st === 'move' ? 0.35 : 0.08); }));
    return { live, ambient: 'soul' };
  },

  briar(THREE, rig, D, M, probe) {
    const thorn = M.surface('wood', 0x3c2a1a), leaf = M.surface('fur', 0x2f7a3a, { flatShading: true }), leaf2 = M.surface('fur', 0x5c9e2e, { flatShading: true });
    const sap = M.glow(0x4ade80, 2.2), bloom = M.surface('cloth', 0xe06aa8, { emissive: 0x7a1f4a, emissiveIntensity: 0.5 });
    const live = [];
    // thorns raking down both arms and the back
    for (const [arm, s] of [[rig.lArm, -1], [rig.rArm, 1]]) {
      spikeRow(THREE, D, arm, thorn, [s * 0.09, -0.1, 0], [s * 0.07, -1.2, 0.05], 7, 0.16, 0.03, [0, 0, -s * 1.3], { seed: s > 0 ? 3 : 9 });
      spikeRow(THREE, D, arm, thorn, [0, -0.15, -0.08], [0, -1.15, -0.06], 5, 0.12, 0.025, [-1.4, 0, 0], { seed: s > 0 ? 11 : 13 });
    }
    spikeRow(THREE, D, rig.torso, thorn, [0, 0.2, -0.36], [0, 1.6, -0.3], 9, 0.24, 0.04, [-1.25, 0, 0], { seed: 21 });
    // leaf crowns on the shoulders and head, a few blooms
    const clusters = [];
    // (each crown is one swaying group: its leaves are merged into a single piece under it)
    for (const [part, at, n] of [[rig.torso, [-0.42, 0.78, 0], 7], [rig.torso, [0.42, 0.78, 0], 7], [rig.head, [0, 0.75, -0.05], 9]]) {
      if (!part) continue;
      const crown = new THREE.Group(); crown.position.set(at[0], at[1], at[2]); crown.userData.ownerUpgrade = true; crown.userData.keepUnmerged = true; part.add(crown);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const g = new THREE.IcosahedronGeometry(0.11, 0); g.scale(1.4, 0.35, 0.8);
        D.add(crown, g, i % 2 ? leaf : leaf2, { at: [Math.cos(a) * 0.13, (i % 3) * 0.04, Math.sin(a) * 0.13], rot: [0.4 * Math.sin(a), a, 0.5] });
      }
      D.add(crown, new THREE.ConeGeometry(0.06, 0.12, 6, 1, true), bloom, { at: [0, 0.12, 0.05], rot: [0.3, 0, 0] });
      clusters.push(crown);
    }
    live.push((t) => clusters.forEach((c, i) => { c.rotation.z = Math.sin(t * 1.7 + i * 1.3) * 0.08; c.rotation.x = Math.sin(t * 1.3 + i) * 0.06; }));
    // glowing sap veins on the chest, pulsing like a heartbeat
    const veins = [];
    // (the owner's glowing heart sits at (0, 0.52, 0.22) in the torso's frame: the veins run out from it)
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1, y = 0.2 + Math.floor(i / 2) * 0.26, x = s * 0.17, p = probe(rig.torso, [x, y, 3], [0, 0, -1], [x, y, 0.3]);
      veins.push(D.add(rig.torso, new THREE.BoxGeometry(0.26, 0.022, 0.02), sap, { at: [p.x, p.y, p.z + 0.01], rot: [0, 0, s * (0.5 - Math.floor(i / 2) * 0.35)], live: true, shadow: false }));
    }
    live.push((t) => { const k = 0.7 + 0.5 * Math.max(0, Math.sin(t * 4.2)) ** 3; veins.forEach((v) => v?.scale.set(1, 0.8 + k * 0.5, 1)); });
    return { live, ambient: 'spores' };
  },

  scorpion(THREE, rig, D, M, probe) {
    const plate = M.surface('chitin', 0x7a2414, { roughness: 0.3, metalness: 0.25 }), edge = M.surface('chitin', 0x2a0e08, { roughness: 0.35 });
    const venom = M.glow(0xa3ff3a, 2.8), eye = M.glow(0xff5a2a, 3.0);
    const live = [];
    // overlapping carapace plates down the back, each with a ridge spike
    for (let i = 0; i < 7; i++) {
      const z = 0.5 - i * 0.2, top = probe(rig.body, [0, 3, z], [0, -1, 0], [0, 0.25, z]);
      const w = 0.62 - Math.abs(i - 2) * 0.05;
      const g = new THREE.CylinderGeometry(w * 0.5, w * 0.5, 0.2, 14, 1, false, -Math.PI / 2, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2);
      D.add(rig.body, g, i % 2 ? plate : edge, { at: [0, top.y - 0.08, z], scale: [1, 0.55, 1], rot: [0.15, 0, 0] });
      const sg = new THREE.ConeGeometry(0.035, 0.15, 4); sg.translate(0, 0.075, 0);
      D.add(rig.body, sg, edge, { at: [0, top.y + 0.04, z - 0.02], rot: [-0.5, 0, 0] });
    }
    // an eye cluster on the head plate, and mandibles that work when idle
    const head = probe(rig.body, [0, 3, 0.62], [0, -1, 0], [0, 0.22, 0.62]);
    for (let i = 0; i < 6; i++) D.add(rig.body, new THREE.SphereGeometry(0.028, 8, 6), eye, { at: [(i % 3 - 1) * 0.07, head.y + 0.02 + (i < 3 ? 0 : 0.04), head.z + 0.04 - (i < 3 ? 0 : 0.06)], shadow: false });
    const mands = [];
    for (const s of [-1, 1]) { const g = new THREE.ConeGeometry(0.035, 0.22, 4); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.11);
      mands.push(D.add(rig.body, g, edge, { at: [s * 0.1, head.y - 0.12, head.z + 0.12], rot: [0, s * 0.35, 0], live: true })); }
    live.push((t) => mands.forEach((m, i) => { if (m) m.rotation.y = (i ? 0.35 : -0.35) + Math.sin(t * 9) * 0.18 * (i ? -1 : 1); }));
    // the stinger's venom sac: a glowing bulb that throbs and drips
    let sac = null;
    rig.root.updateMatrixWorld(true);
    rig.tail.traverse((m) => { if (!sac && m.isMesh && m.material?.isMeshBasicMaterial) sac = m; });
    const bulb = sac ? D.add(sac.parent, new THREE.SphereGeometry(0.06, 12, 8), venom, { at: [sac.position.x, sac.position.y - 0.02, sac.position.z], live: true, shadow: false }) : null;
    live.push((t) => bulb?.scale.setScalar(1 + 0.25 * Math.sin(t * 5)));
    return { live, drip: bulb, dripColor: 0xa3ff3a, ambient: 'sand' };
  },

  mummy(THREE, rig, D, M, probe) {
    const linen = M.surface('cloth', 0xcdbb8f, { side: THREE.DoubleSide }), linenDark = M.surface('cloth', 0x8f7d58, { side: THREE.DoubleSide });
    const gold = M.surface('gold', 0xd4a017), lapis = M.surface('scale', 0x1d3fa8, { emissive: 0x0a1d66, emissiveIntensity: 0.6 }), glow = M.glow(0x5ef1ff, 2.6);
    const live = [];
    // a gold and lapis collar (usekh) across the chest, a scarab with a glowing gem
    // (the head joins the torso at y 0.86 in the torso's frame)
    const chest = probe(rig.torso, [0, 0.5, 3], [0, 0, -1], [0, 0.5, 0.22]);
    // a half ring round the front of the neck (the torus's upper half, turned to lie forward and sloping down)
    const usekh = D.add(rig.torso, new THREE.TorusGeometry(0.25, 0.05, 6, 20, Math.PI), gold, { at: [0, 0.76, 0.0], rot: [Math.PI / 2 + 0.3, 0, 0], scale: [1, 1.15, 1] });
    if (usekh) D.add(rig.torso, new THREE.TorusGeometry(0.3, 0.032, 6, 20, Math.PI), lapis, { at: [0, 0.7, 0.0], rot: [Math.PI / 2 + 0.3, 0, 0], scale: [1, 1.05, 1] });
    const scarab = D.add(rig.torso, new THREE.SphereGeometry(0.07, 10, 8), gold, { at: [chest.x, chest.y - 0.05, chest.z + 0.02], scale: [1, 1.25, 0.55] });
    const gem = D.add(rig.torso, new THREE.OctahedronGeometry(0.035, 0), glow, { at: [chest.x, chest.y - 0.05, chest.z + 0.06], live: true, shadow: false });
    if (scarab) for (const s of [-1, 1]) D.add(rig.torso, new THREE.BoxGeometry(0.12, 0.05, 0.01), gold, { at: [chest.x + s * 0.09, chest.y - 0.02, chest.z + 0.01], rot: [0, 0, s * 0.5] });
    // a gold circlet with a rearing cobra (uraeus)
    D.add(rig.head, new THREE.TorusGeometry(0.215, 0.025, 6, 22), gold, { at: [0, 0.29, 0.02], rot: [Math.PI / 2, 0, 0] });
    const cobra = new THREE.ConeGeometry(0.03, 0.14, 6); cobra.translate(0, 0.07, 0);
    D.add(rig.head, cobra, gold, { at: [0, 0.29, 0.23], rot: [0.3, 0, 0] });
    D.add(rig.head, new THREE.SphereGeometry(0.035, 8, 6), gold, { at: [0, 0.43, 0.27] }); // the hood
    // loose bandages trailing from both arms, the belt and the head, moving with every step
    const trails = [];
    const trail = (part, at, len, rotX = 0, dark = false) => { const g = new THREE.PlaneGeometry(0.1, len, 1, 4); g.translate(0, -len / 2, 0);
      trails.push(D.add(part, g, dark ? linenDark : linen, { at, rot: [rotX, Math.random() * 0.6, 0], live: true })); };
    trail(rig.lArm, [0, -0.45, -0.06], 0.42); trail(rig.lArm, [0.04, -0.65, 0.02], 0.3, 0, true);
    trail(rig.rArm, [0, -0.5, -0.06], 0.46, 0, true); trail(rig.rArm, [-0.04, -0.7, 0.03], 0.28);
    trail(rig.pelvis, [0.18, -0.02, 0.12], 0.5); trail(rig.pelvis, [-0.14, -0.04, -0.14], 0.56, 0, true); trail(rig.pelvis, [0.05, -0.03, 0.15], 0.38);
    trail(rig.head, [0.12, 0.08, -0.16], 0.45, 0.4); trail(rig.head, [-0.08, 0.1, -0.17], 0.35, 0.5, true);
    live.push((t, dt, st) => { const k = st === 'move' ? 0.45 : 0.12, f = st === 'move' ? 6 : 1.4;
      trails.forEach((m, i) => { if (m) { m.rotation.x = Math.sin(t * f + i * 1.3) * k - (st === 'move' ? 0.3 : 0); m.rotation.z = Math.sin(t * f * 0.7 + i) * k * 0.5; } });
      gem?.scale.setScalar(1 + 0.3 * Math.sin(t * 3)); });
    return { live, ambient: 'sand', trickle: true };
  },

  basilisk(THREE, rig, D, M, probe) {
    const sail = M.surface('leather', 0xb3361e, { side: THREE.DoubleSide, emissive: 0x3a0a04, emissiveIntensity: 0.7, transparent: true, opacity: 0.8 });
    const spine = M.surface('scale', 0x2b1a12), horn = M.surface('bone', 0xe8d6a8), tongue = M.surface('leather', 0xc2185b);
    const live = [];
    // a crest sail along the spine: one membrane between spines, tallest over the shoulders, dipping between them
    // (the body runs z 0.75 .. -0.85 in its frame; the tail is its own part behind it)
    const N = 9, pts = [];
    for (let i = 0; i < N; i++) { const z = 0.7 - i * 0.19; const top = probe(rig.body, [0, 3, z], [0, -1, 0], [0, 0.2, z]);
      pts.push([top.y - 0.03, z, 0.1 + 0.26 * Math.sin(Math.PI * Math.min(1, (i + 1.2) / (N * 0.8)))]); }
    const shape = new THREE.Shape(); shape.moveTo(pts[0][1], pts[0][0]);
    pts.forEach(([y, z, h], i) => { shape.lineTo(z, y + h); const n = pts[i + 1]; if (n) shape.lineTo((z + n[1]) / 2, (y + n[0]) / 2 + Math.min(h, n[2]) * 0.55); });
    for (let i = N - 1; i >= 0; i--) shape.lineTo(pts[i][1], pts[i][0]);
    const sg = new THREE.ShapeGeometry(shape); sg.rotateY(-Math.PI / 2);
    const membrane = D.add(rig.body, sg, sail, { live: true });
    pts.forEach(([y, z, h]) => { const g = new THREE.CylinderGeometry(0.006, 0.016, h + 0.05, 4); g.translate(0, (h + 0.05) / 2, 0); D.add(rig.body, g, spine, { at: [0, y, z], rot: [-0.12, 0, 0] }); });
    live.push((t, dt, st) => { if (membrane) membrane.scale.y = 1 + (st === 'attack' ? 0.12 : 0.03) * (0.5 + 0.5 * Math.sin(t * (st === 'attack' ? 12 : 1.4))); });
    // a crown of swept-back horns
    for (let i = 0; i < 4; i++) { const s = i - 1.5; const L = 0.16 - Math.abs(s) * 0.025; const g = new THREE.ConeGeometry(0.018, L, 5); g.translate(0, L / 2, 0);
      D.add(rig.head, g, horn, { at: [s * 0.09, 0.3, -0.08], rot: [-1.25, 0, s * -0.3] }); }
    // a forked tongue that flicks out when it is idle
    const tg = new THREE.BoxGeometry(0.02, 0.01, 0.26); tg.translate(0, 0, 0.13);
    const tng = rig.jaw ? D.add(rig.jaw, tg, tongue, { at: [0, 0.03, 0.2], live: true, shadow: false }) : null;
    live.push((t, dt, st) => { if (tng) { const f = st === 'idle' ? Math.max(0, Math.sin(t * 2.3)) ** 8 : 0; tng.scale.set(1, 1, 0.05 + f); tng.visible = f > 0.02; } });
    // fin at the tail's end
    const fin = D.add(rig.tail, new THREE.ConeGeometry(0.12, 0.38, 3), sail, { at: [0, 0.08, -1.3], rot: [-Math.PI / 2, 0, 0], scale: [0.25, 1, 1], live: true });
    live.push((t) => { if (fin) fin.rotation.z = Math.sin(t * 3) * 0.3; });
    return { live, ambient: 'sand' };
  },

  yeti(THREE, rig, D, M) {
    const ice = M.crystal(0xbfefff, { opacity: 0.82, emissive: 0x5ad7ff, emissiveIntensity: 0.4 }), core = M.glow(0x38f2ff, 2.4);
    const live = [];
    // icicles hanging under both forearms and the jaw
    for (const [arm, s] of [[rig.lElbow, -1], [rig.rElbow, 1]]) for (let i = 0; i < 5; i++) {
      const g = new THREE.ConeGeometry(0.035, 0.16 + (i % 3) * 0.06, 5); g.rotateX(Math.PI); g.translate(0, -0.08, 0);
      D.add(arm, g, ice, { at: [s * (0.05 + (i % 2) * 0.06), -0.25 - i * 0.13, 0.12 - (i % 2) * 0.16] });
    }
    // ice crystal clusters breaking out of the shoulders and back, glowing from inside
    const shards = [];
    for (const [x, y, z, k] of [[-0.55, 0.8, -0.12, 1.15], [0.55, 0.8, -0.12, 1.15], [-0.26, 0.62, -0.5, 0.95], [0.26, 0.62, -0.5, 0.95], [0, 0.3, -0.56, 1.2]]) {
      for (let i = 0; i < 3; i++) { const g = new THREE.OctahedronGeometry(0.09 * k, 0); g.scale(0.6, 2.2, 0.6);
        shards.push(D.add(rig.torso, g, ice, { at: [x + (i - 1) * 0.06, y + (i % 2) * 0.05, z], rot: [-0.5 + i * 0.2, 0, (i - 1) * 0.4] })); }
      D.add(rig.torso, new THREE.SphereGeometry(0.05 * k, 8, 6), core, { at: [x, y - 0.05, z + 0.02], live: true, shadow: false });
    }
    // a mane of ice spikes over the back of the head and neck (the head sits at (0, 0.96, 0.34) in the torso's frame)
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.2, L = 0.32 - Math.abs(i - 4) * 0.025; const g = new THREE.ConeGeometry(0.05, L, 5); g.translate(0, L / 2, 0);
      D.add(rig.torso, g, ice, { at: [Math.sin(a) * 0.42, 0.9 - Math.abs(Math.sin(a)) * 0.1, -0.05 - Math.cos(a) * 0.22], rot: [-0.75, 0, -Math.sin(a) * 0.6] }); }
    // frost runes glowing on the forearms, brighter when it swings
    const runes = [];
    for (const [arm, s] of [[rig.lElbow, -1], [rig.rElbow, 1]]) for (let i = 0; i < 3; i++)
      runes.push(D.add(arm, new THREE.BoxGeometry(0.02, 0.1, 0.02), core, { at: [s * 0.2, -0.2 - i * 0.16, 0.1], rot: [0, 0, s * 0.3], live: true, shadow: false }));
    live.push((t, dt, st) => runes.forEach((r, i) => r?.scale.set(1, 0.8 + (st === 'attack' ? 0.8 : 0.25) * (0.5 + 0.5 * Math.sin(t * 4 + i)), 1)));
    return { live, breathColor: 0xe6fbff, ambient: 'snow' };
  },

  wendigo(THREE, rig, D, M) {
    const ember = M.glow(0x38bdf8, 3.0), boneM = M.surface('bone', 0xcfc6b0), cord = M.surface('leather', 0x3a2a20), ribGlow = M.glow(0x7dd3fc, 2.2, { opacity: 0.7, additive: true });
    const live = [];
    // cold fire at the antler tips (found as the highest points of the head)
    const tips = [], v = new THREE.Vector3(), inv = new THREE.Matrix4();
    rig.root.updateMatrixWorld(true); inv.copy(rig.head.matrixWorld).invert();
    const verts = [];
    rig.head.traverse((m) => { if (m.isMesh && m.geometry?.attributes?.position && !m.userData.ownerUpgrade) { const pa = m.geometry.attributes.position;
      for (let i = 0; i < pa.count; i += 3) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); verts.push(v.clone()); } } });
    verts.sort((a, b) => b.y - a.y);
    for (const p of verts) { if (tips.length >= 6) break; if (tips.every((q) => q.distanceTo(p) > 0.18)) tips.push(p); }
    const flames = tips.map((p) => D.add(rig.head, new THREE.ConeGeometry(0.03, 0.14, 5), ember, { at: [p.x, p.y + 0.05, p.z], live: true, shadow: false }));
    live.push((t) => flames.forEach((f, i) => { if (f) { f.scale.set(1, 0.7 + 0.5 * Math.abs(Math.sin(t * 9 + i * 1.7)), 1); f.rotation.x = Math.sin(t * 5 + i) * 0.25; } }));
    // a cold light through the ribs
    for (let i = 0; i < 4; i++) D.add(rig.torso, new THREE.BoxGeometry(0.3 - Math.abs(i - 1.5) * 0.04, 0.025, 0.05), ribGlow, { at: [0, 0.28 + i * 0.11, 0.2], live: true, shadow: false });
    // bone charms on cords across the chest, swinging
    const charms = [];
    for (let i = 0; i < 5; i++) { const g = new THREE.CylinderGeometry(0.006, 0.006, 0.22, 3); g.translate(0, -0.11, 0);
      const c = D.add(rig.torso, g, cord, { at: [(i - 2) * 0.09, 0.78 - Math.abs(i - 2) * 0.05, 0.24], live: true });
      if (c) D.add(c, new THREE.CylinderGeometry(0.018, 0.012, 0.09, 5), boneM, { at: [0, -0.24, 0] });
      charms.push(c); }
    live.push((t, dt, st) => charms.forEach((c, i) => { if (c) c.rotation.x = Math.sin(t * (st === 'move' ? 7 : 2) + i) * (st === 'move' ? 0.5 : 0.12); }));
    return { live, breathColor: 0xd6f4ff, ambient: 'snow' };
  },

  golem(THREE, rig, D, M) {
    const ice = M.crystal(0x9ee9ff, { opacity: 0.7, emissive: 0x38f2ff, emissiveIntensity: 0.5 }), crack = M.glow(0x38f2ff, 2.6), coreM = M.glow(0x67e8f9, 3.2);
    const ringM = M.glow(0x38f2ff, 1.6, { opacity: 0.4, additive: true });
    const live = [];
    // a heart of light behind the chest plates, beating slowly
    const heart = D.add(rig.torso, new THREE.IcosahedronGeometry(0.16, 1), coreM, { at: [0, 0.6, 0.12], live: true, shadow: false });
    // glowing seams across the chest and arms
    for (const [part, at, r, l] of [[rig.torso, [0.2, 0.7, 0.43], 0.6, 0.36], [rig.torso, [-0.22, 0.3, 0.43], -0.5, 0.32], [rig.torso, [0.18, 0.2, 0.42], 0.25, 0.26],
      [rig.lArm, [-0.05, -0.4, 0.3], 0.3, 0.3], [rig.rArm, [0.05, -0.45, 0.3], -0.3, 0.3]]) D.add(part, new THREE.BoxGeometry(l, 0.025, 0.02), crack, { at, rot: [0, 0, r], shadow: false });
    // six ice shards orbiting the shoulders
    const orbit = D.add(rig.torso, new THREE.BoxGeometry(0.001, 0.001, 0.001), crack, { at: [0, 0.95, 0], live: true, shadow: false });
    const shards = [];
    for (let i = 0; i < 6; i++) { const g = new THREE.OctahedronGeometry(0.1, 0); g.scale(0.55, 1.8, 0.55);
      shards.push(D.add(orbit, g, ice, { at: [Math.cos((i / 6) * TAU) * 1.45, (i % 2) * 0.18, Math.sin((i / 6) * TAU) * 0.85], live: true })); }
    // a frost ring on the ground where it stands
    const ring = D.add(rig.root, new THREE.RingGeometry(0.9, 1.35, 48), ringM, { at: [0, 0.03, 0], rot: [-Math.PI / 2, 0, 0], live: true, shadow: false });
    live.push((t, dt, st) => {
      heart?.scale.setScalar(1 + 0.15 * Math.sin(t * 2.2) + (st === 'attack' ? 0.15 : 0));
      if (orbit) orbit.rotation.y = t * (st === 'attack' ? 2.4 : 0.6);
      shards.forEach((s, i) => { if (s) { s.rotation.y = t * 2 + i; s.position.y = (i % 2) * 0.18 + Math.sin(t * 1.5 + i) * 0.08; } });
      if (ring) { ring.rotation.z = t * 0.3; ring.scale.setScalar(1 + 0.05 * Math.sin(t * 2.2)); }
    });
    return { live, ambient: 'snow' };
  },
};

// the legion, the lycanthrope and the wyrm build their own models (no BestiaryForge rig) and bring their own slashes
// and spell effects: they get a presence instead (a sigil or pool under them, their own air, a ghost fire on the helm)
const AURAS = {
  legion: { color: 0x60a5fa, ambient: 'ghost' },
  lycanthrope: { color: 0x8b5cf6, ambient: 'shadow' },
  wyrm: { color: 0x22d3ee, ambient: 'abyss' },
};

/** The box of a part's own meshes (not of the parts hanging from it), in the part's frame. */
function ownBox(THREE, part, stop = new Set()) {
  const box = new THREE.Box3(), tmp = new THREE.Box3(), inv = new THREE.Matrix4(), m4 = new THREE.Matrix4();
  part.updateWorldMatrix(true, true); inv.copy(part.matrixWorld).invert();
  const walk = (o) => { for (const c of o.children) { if (stop.has(c)) continue;
    if (c.isMesh && c.geometry?.attributes?.position && !c.userData.ownerUpgrade) { if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
      tmp.copy(c.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, c.matrixWorld)); box.union(tmp); }
    walk(c); } };
  walk(part);
  return box;
}

const PRESENCE = {
  legion(THREE, model, D, M, { color }) {
    const u = model.rig?.unit || {};
    const live = [];
    const parts = new Set([u.pelvis, u.torso, u.head, u.leftArm, u.rightArm, u.leftLeg, u.rightLeg].filter(Boolean));
    // a rune sigil turning under each soldier of the legion
    const ringM = M.glow(color, 1.5, { opacity: 0.35, additive: true }), runeM = M.glow(0xbfdbfe, 1.8, { opacity: 0.45, additive: true });
    const sigil = D.add(model.root, new THREE.RingGeometry(0.62, 0.7, 48), ringM, { at: [0, 0.03, 0], rot: [-Math.PI / 2, 0, 0], live: true, shadow: false });
    if (sigil) { D.add(sigil, new THREE.RingGeometry(0.42, 0.45, 6), runeM, { live: true, shadow: false });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; D.add(sigil, new THREE.PlaneGeometry(0.05, 0.12), runeM, { at: [Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0], rot: [0, 0, a], shadow: false }); } }
    live.push((t, dt, st) => { if (sigil) { sigil.rotation.z = t * (st === 'attack' ? 1.8 : 0.4); sigil.scale.setScalar(1 + 0.04 * Math.sin(t * 2)); } });
    // ghost fire streaming up from the helm
    if (u.head) {
      const b = ownBox(THREE, u.head, parts), top = b.isEmpty() ? 0.3 : b.max.y, cz = b.isEmpty() ? 0 : (b.min.z + b.max.z) / 2;
      const fire = M.glow(0x93c5fd, 2.6, { opacity: 0.8, additive: true }), core = M.glow(0xe0f2fe, 3);
      const flames = [];
      for (let i = 0; i < 3; i++) { const g = new THREE.ConeGeometry(0.05 - i * 0.012, 0.3 - i * 0.06, 6); g.translate(0, (0.3 - i * 0.06) / 2, 0);
        flames.push(D.add(u.head, g, i ? fire : core, { at: [0, top - 0.02, cz - 0.04 - i * 0.06], rot: [-0.5 - i * 0.2, 0, 0], live: true, shadow: false })); }
      live.push((t) => flames.forEach((f, i) => { if (f) { f.scale.set(1, 0.75 + 0.4 * Math.abs(Math.sin(t * (9 + i * 2) + i)), 1); f.rotation.z = Math.sin(t * 6 + i) * 0.15; } }));
    }
    const obj = (o) => (o?.isObject3D ? o : null);
    return { live, head: obj(u.head), torso: obj(u.torso), legs: [u.leftLeg, u.rightLeg].filter(Boolean) };
  },
  lycanthrope(THREE, model, D, M, { color }) {
    const live = [];
    // a pool of shadow it stands in, breathing in and out, and a ring of violet light at its edge
    const pool = D.add(model.root, new THREE.CircleGeometry(1.5, 48), M.surface('cloth', 0x0a0614, { transparent: true, opacity: 0.55, depthWrite: false }),
      { at: [0, 0.025, 0], rot: [-Math.PI / 2, 0, 0], live: true, shadow: false });
    const edge = D.add(model.root, new THREE.RingGeometry(1.42, 1.55, 64), M.glow(color, 1.6, { opacity: 0.35, additive: true }), { at: [0, 0.03, 0], rot: [-Math.PI / 2, 0, 0], live: true, shadow: false });
    live.push((t, dt, st) => { const k = 1 + 0.06 * Math.sin(t * 1.6) + (st === 'attack' ? 0.12 : 0); pool?.scale.setScalar(k); edge?.scale.setScalar(k); });
    // spirit wisps circling it at chest height, quicker and closer in a fight
    const wispM = M.glow(0xc4b5fd, 3), wispHalo = M.glow(color, 1.8, { opacity: 0.3, additive: true });
    const ring = new THREE.Group(); ring.userData.ownerUpgrade = true; ring.userData.keepUnmerged = true; ring.position.y = 1.6; model.root.add(ring);
    const wisps = [];
    for (let i = 0; i < 5; i++) { const w = D.add(ring, new THREE.IcosahedronGeometry(0.06, 1), wispM, { live: true, shadow: false });
      if (w) D.add(w, new THREE.SphereGeometry(0.16, 10, 8), wispHalo, { live: true, shadow: false }); wisps.push(w); }
    live.push((t, dt, st) => { const r = st === 'attack' ? 1.0 : 1.35, sp = st === 'attack' ? 2.6 : 0.9;
      wisps.forEach((w, i) => { if (!w) return; const a = t * sp + (i / 5) * TAU; w.position.set(Math.cos(a) * r, Math.sin(t * 2 + i * 1.7) * 0.35, Math.sin(a) * r); }); });
    return { live };
  },
  wyrm(THREE, model, D, M, { color }) {
    const live = [];
    // rings of abyssal water spreading from under it
    const rings = [];
    for (let i = 0; i < 3; i++) rings.push(D.add(model.root, new THREE.RingGeometry(0.9, 1, 64), M.glow(color, 1.4, { opacity: 0.3, additive: true }),
      { at: [0, 0.04, 0], rot: [-Math.PI / 2, 0, 0], live: true, shadow: false }));
    live.push((t) => rings.forEach((r, i) => { if (!r) return; const u = ((t * 0.35 + i / 3) % 1); r.scale.setScalar(1.2 + u * 3.2); r.material.opacity = 0.32 * (1 - u); }));
    return { live };
  },
};

// ------------------------------------------------------------------------------------------------ behaviour layer
/**
 * Dresses `model` (from ownerMonsterActors.buildModel) for `species`, before its static parts are merged.
 * Returns { onContact(), update(dt, state, extra), revive(), dispose() } or null when the species has no rig to dress.
 */
export function upgradeOwnerMonster(THREE, species, model, info) {
  const M = createUpgradeMaterials(THREE), D = createDresser(THREE);
  const rig = model.rig || {};
  const root = model.root;
  rig.root = root;
  const source = info?.source;
  const bestiaryId = source === 'bestiary' ? (info.id || species) : null;
  const terrain = TERRAIN[bestiaryId] || null;
  const aura = AURAS[source] || null;
  const slashColor = rig.slashColor ?? aura?.color ?? 0xffffff;
  // the creature's own size: visible meshes only (the legion's arrows and shockwaves wait out of sight)
  const box = new THREE.Box3(), tmpBox = new THREE.Box3(), effects = new Set([].concat(model.effects || []));
  root.updateMatrixWorld(true);
  const walkBox = (o) => { if (!o.visible || effects.has(o)) return; if (o.isMesh && o.geometry?.attributes?.position) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(tmpBox.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } o.children.forEach(walkBox); };
  walkBox(root);
  if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 2, 1));
  const size = box.getSize(new THREE.Vector3());
  const height = Math.max(0.6, size.y), reach = Math.max(size.z, size.x);
  let kit = { live: [] };
  let halos = [];
  if (bestiaryId && KITS[bestiaryId]) {
    const probe = createProbe(THREE, root, rig);
    kit = KITS[bestiaryId](THREE, rig, D, M, probe) || kit;
    halos = haloOwnerGlows(THREE, D, M, root, slashColor);
  } else if (aura && PRESENCE[source]) {
    kit = PRESENCE[source](THREE, model, D, M, aura) || kit;
  }
  const ambient = kit.ambient || (terrain === 'forest' ? 'spores' : terrain === 'desert' ? 'sand' : terrain === 'winter' ? 'snow' : aura?.ambient || null);
  const element = ELEMENT[terrain] || aura?.color || slashColor;

  // the slash arc rides with the creature, in front of it at chest height
  const slash = createSlashArc(THREE, slashColor, { radius: Math.max(0.7, reach * 0.45), width: Math.max(0.14, reach * 0.08) });
  root.add(slash.group);
  const fx = createParticles(THREE, { max: source === 'bestiary' ? 72 : 96 });

  // the upgrade's own see-through pieces (glows, halos, ice): the game's death fade leaves transparent materials
  // alone, so the upgrade fades these itself. Gathered when first needed (the actor copies materials after dressing).
  let own = null;
  const ownPieces = () => (own ||= (() => { const out = []; root.traverse((m) => { if (m.isMesh && m.userData.ownerUpgrade && !m.isInstancedMesh)
    for (const mat of [].concat(m.material)) if (mat?.transparent && !out.some((o) => o.m === mat)) out.push({ m: mat, o: mat.opacity }); }); return out; })());
  const head = kit.head || rig.head || null, torso = kit.torso || rig.torso || rig.body || null;
  // (a leg may be a joint chain, { hip, knee }: its lowest joint is where the foot lands)
  const legs = (kit.legs || rig.legs || [rig.lLeg, rig.rLeg, rig.lKnee, rig.rKnee]).map((l) => (l?.isObject3D ? l : l?.knee || l?.hip || null)).filter((l) => l?.isObject3D);
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  // offsets laid on the owner's pose this frame, taken off again before the owner's next frame (pre())
  const applied = { headY: 0, headX: 0, lean: 0, breathe: 1 };

  let t = 0, recoil = 0, lastHp = null, stride = 0, breathT = 1 + Math.random(), ambientT = Math.random(), deathT = 0, spawnT = 0, lean = 0, attackT = 0;
  let wasState = 'idle', nextSwing = 0.5, glowBoost = 0;

  function burst(at, n, color, speed = 2.5, life = 0.45, size = 0.05, gravity = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, e = Math.random() * 0.9 + 0.1;
      fx.spawn({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * speed * e, vy: speed * (0.4 + Math.random() * 0.8), vz: Math.sin(a) * speed * e,
        life: life * (0.6 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), color, gravity, drag: 2.2 });
    }
  }
  const front = (dist, up) => w.set(0, up, dist).applyMatrix4(root.matrixWorld);
  const leanable = source !== 'wyrm';

  const api = {
    /** the owner's animation reached its strike: the slash, sparks at the point of contact */
    onContact() {
      if (source === 'bestiary') slash.fire({ at: [0, height * 0.5, reach * 0.42], tilt: 0.35 + Math.random() * 0.5, flip: Math.random() < 0.5 });
      root.updateWorldMatrix(true, false);
      burst(front(reach * 0.75, height * 0.45), source === 'wyrm' ? 18 : 10, slashColor, 3.2, 0.35, 0.045, 6);
      glowBoost = 1;
    },
    /** struck: a recoil, sparks off the body, its lights flare */
    hit() { recoil = 1; glowBoost = Math.max(glowBoost, 0.7); root.updateWorldMatrix(true, false);
      burst(v.set(0, height * 0.55, 0).applyMatrix4(root.matrixWorld), 12, 0xfff2c4, 3.5, 0.3, 0.04, 8); },
    /** before the owner's frame: take this layer's offsets off the pose again */
    pre() {
      if (head) { head.rotation.y -= applied.headY; head.rotation.x -= applied.headX; }
      if (leanable) root.rotation.x -= applied.lean;
      if (torso && applied.breathe !== 1) torso.scale.set(torso.scale.x / applied.breathe, torso.scale.y / (1 + (applied.breathe - 1) * 0.6), torso.scale.z / applied.breathe);
      applied.headY = applied.headX = applied.lean = 0; applied.breathe = 1;
    },
    revive() {
      deathT = 0; spawnT = 1; lastHp = null; recoil = 0; lean = 0;
      for (const p of ownPieces()) p.m.opacity = p.o;
      root.traverse((m) => { if (m.userData.ownerUpgrade && m.userData.hiddenByDeath) { m.visible = true; m.userData.hiddenByDeath = false; } });
    },
    /** after the owner's frame: secondary motion, effects, particles. `extra.hp` (the game's health) shows hits. */
    update(dt, state, extra = null) {
      t += dt;
      if (!fx.mesh.parent) { const s = sceneOf(root); if (s) s.add(fx.mesh); }
      root.updateWorldMatrix(true, false); // the root's place only: parts update their own chain when asked (worldOf)
      const hp = extra?.hp;
      if (Number.isFinite(hp)) { if (lastHp !== null && hp < lastHp - 0.001 && state !== 'dying') api.hit(); lastHp = hp; }
      if (extra?.hit) api.hit();
      for (const fn of kit.live) fn(t, dt, state);
      glowBoost = Math.max(0, glowBoost - dt * 3);
      if (state !== 'dying') {
        // breathing: the chest swells (a big, slow breath at rest; quick when it runs)
        if (torso && (source === 'bestiary' || source === 'legion')) { const b = 1 + 0.016 * Math.sin(t * (state === 'move' ? 4.5 : 1.9));
          torso.scale.set(torso.scale.x * b, torso.scale.y * (1 + (b - 1) * 0.6), torso.scale.z * b); applied.breathe = b; }
        // a head that looks about while it waits
        if (head && state === 'idle') { applied.headY = Math.sin(t * 0.55) * 0.2 + Math.sin(t * 1.7) * 0.04; applied.headX = Math.sin(t * 0.9) * 0.05;
          head.rotation.y += applied.headY; head.rotation.x += applied.headX; }
        // the wind-up: a lean back before a strike lands, then forward through it; a recoil when struck
        if (state === 'attack') { attackT += dt; lean += ((Math.sin(attackT * 5.5) > 0.6 ? -0.07 : 0.05) - lean) * Math.min(1, dt * 10); }
        else { attackT = 0; lean += (0 - lean) * Math.min(1, dt * 6); }
        if (leanable) { applied.lean = lean - recoil * 0.16; root.rotation.x += applied.lean; }
        // the owner's builds without a contact callback (legion, lycanthrope, wyrm): a strike every so often
        if (state === 'attack' && source !== 'bestiary') { nextSwing -= dt; if (nextSwing <= 0) { nextSwing = 0.9 + Math.random() * 0.5; api.onContact(); } }
        else if (state !== 'attack') nextSwing = 0.45;
      }
      recoil = Math.max(0, recoil - dt * 5);
      // footfalls: dust, sand or snow where the feet land
      if (state === 'move' && legs.length && (source === 'bestiary' || source === 'legion')) {
        stride += dt;
        const period = height > 2.4 ? 0.42 : 0.3;
        if (stride > period) { stride = 0; const leg = legs[Math.floor(Math.random() * legs.length)]; worldOf(THREE, leg, 0, 0, 0, v); v.y = root.getWorldPosition(w).y + 0.03;
          for (let i = 0; i < 3; i++) fx.spawn({ x: v.x, y: v.y, z: v.z, vx: (Math.random() - 0.5) * 0.8, vy: 0.4 + Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.8,
            life: 0.7, size: 0.07, grow: 0.12, color: terrain === 'winter' ? 0xeaf6ff : terrain === 'desert' ? 0xd9b27a : 0x9c8f72, bright: 0.55, drag: 2.5, gravity: 0.2 }); }
      }
      // breath: a puff from the jaws in the cold, a spirit breath for the wolf
      if (kit.breathColor && head && state !== 'dying') {
        breathT -= dt;
        if (breathT <= 0) { breathT = 1.3 + Math.random() * 0.8; worldOf(THREE, rig.jaw || head, 0, 0.02, 0.25, v);
          const fwd = front(1, 0).sub(root.getWorldPosition(new THREE.Vector3())).normalize();
          for (let i = 0; i < 4; i++) fx.spawn({ x: v.x, y: v.y, z: v.z, vx: fwd.x * 0.7 + (Math.random() - 0.5) * 0.2, vy: 0.1 + Math.random() * 0.15, vz: fwd.z * 0.7 + (Math.random() - 0.5) * 0.2,
            life: 1.1, size: 0.04, grow: 0.16, color: kit.breathColor, bright: 0.5, drag: 1.4, gravity: -0.05 }); }
      }
      // venom drip, sand trickle
      if (kit.drip && state !== 'dying' && Math.random() < dt * 2.2) { worldOf(THREE, kit.drip, 0, -0.06, 0, v); fx.spawn({ x: v.x, y: v.y, z: v.z, vy: -0.2, life: 0.9, size: 0.025, color: kit.dripColor, gravity: 6, drag: 0.2 }); }
      if (kit.trickle && torso && Math.random() < dt * 3) { worldOf(THREE, torso, (Math.random() - 0.5) * 0.4, 0.2 + Math.random() * 0.6, 0.1, v); fx.spawn({ x: v.x, y: v.y, z: v.z, life: 0.8, size: 0.02, color: 0xd9b27a, bright: 0.8, gravity: 5, drag: 0.4 }); }
      // the air around it
      if (ambient && state !== 'dying') {
        ambientT -= dt;
        if (ambientT <= 0) {
          ambientT = 0.25 + Math.random() * 0.3; root.getWorldPosition(v);
          const r = Math.max(1, reach * 0.7), a = Math.random() * TAU, x = v.x + Math.cos(a) * r * Math.random(), z = v.z + Math.sin(a) * r * Math.random();
          const A = AMBIENT[ambient];
          if (A) fx.spawn({ x, y: v.y + A.y(height), z, vx: (A.vx || 0) + (Math.random() - 0.5) * 0.3, vy: A.vy, vz: (Math.random() - 0.5) * 0.3, life: A.life, size: A.size, grow: A.grow || 0,
            color: typeof A.color === 'function' ? A.color() : A.color, bright: A.bright, gravity: A.gravity, drag: 0.6, spin: 2 });
        }
      }
      // the death: the body breaks into its element and rises away; its lights go out
      if (state === 'dying') {
        deathT += dt;
        if (wasState !== 'dying') { root.updateWorldMatrix(true, false); burst(v.set(0, height * 0.5, 0).applyMatrix4(root.matrixWorld), 22, element, 2.8, 0.7, 0.06, 2); }
        if (deathT < 1.4) for (let i = 0; i < 3; i++) {
          v.set((Math.random() - 0.5) * size.x, Math.random() * height * 0.8, (Math.random() - 0.5) * size.z).applyMatrix4(root.matrixWorld);
          fx.spawn({ x: v.x, y: v.y, z: v.z, vx: (Math.random() - 0.5) * 0.5, vy: 0.6 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 0.5, life: 1.2, size: 0.045, grow: 0.02,
            color: Math.random() < 0.25 ? 0xffffff : element, bright: 2.2, gravity: -0.4, drag: 1 });
        }
        const k = Math.max(0, 1 - deathT / 0.9);
        for (const p of ownPieces()) p.m.opacity = p.o * k;
        if (deathT > 0.9) root.traverse((m) => { if (m.isMesh && m.userData.ownerUpgrade && m.userData.keepUnmerged && !m.isInstancedMesh && m.visible && [].concat(m.material).some((x) => x?.toneMapped === false)) { m.visible = false; m.userData.hiddenByDeath = true; } });
      }
      // back from a respawn: motes of light rise around it
      if (spawnT > 0) {
        spawnT = Math.max(0, spawnT - dt * 1.5); root.getWorldPosition(v);
        for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, r = Math.max(0.6, reach * 0.5);
          fx.spawn({ x: v.x + Math.cos(a) * r, y: v.y + 0.05, z: v.z + Math.sin(a) * r, vy: 1.6, life: 0.8, size: 0.04, color: element, bright: 2.4, gravity: -0.5, drag: 0.5 }); }
      }
      // the creature's lights flare when it strikes or is struck
      if (state !== 'dying') for (const g of halos) if (g) g.scale.setScalar(1 + 0.12 * Math.sin(t * 3 + g.id) + glowBoost * 0.6);
      wasState = state;
      slash.update(dt);
      fx.update(dt);
    },
    dispose() { slash.dispose(); fx.dispose(); D.dispose(); M.dispose(); },
  };
  return api;
}

const AMBIENT = {
  spores: { y: (h) => 0.3 + Math.random() * h, vy: 0.15, color: () => (Math.random() < 0.3 ? 0xfff27a : 0x9be870), size: 0.022, life: 2.2, gravity: -0.02, bright: 2 },
  soul: { y: (h) => 0.2 + Math.random() * h * 0.8, vy: 0.35, color: 0x4ade80, size: 0.025, life: 1.6, gravity: -0.1, bright: 2.2 },
  sand: { y: () => 0.05 + Math.random() * 0.25, vy: 0.05, color: 0xe0b878, size: 0.03, life: 1.3, gravity: 0.05, bright: 0.6, vx: 0.9 },
  snow: { y: (h) => h * (0.6 + Math.random() * 0.6), vy: -0.35, color: 0xffffff, size: 0.02, life: 2.4, gravity: 0.02, bright: 1.4 },
  ghost: { y: (h) => 0.2 + Math.random() * h, vy: 0.3, color: 0x93c5fd, size: 0.03, life: 1.4, gravity: -0.08, bright: 1.8 },
  shadow: { y: (h) => 0.2 + Math.random() * h, vy: 0.5, color: 0x8b5cf6, size: 0.05, life: 1.2, gravity: -0.15, bright: 1.4, grow: 0.08 },
  abyss: { y: (h) => Math.random() * h, vy: 0.25, color: 0x22d3ee, size: 0.035, life: 1.8, gravity: -0.05, bright: 2 },
};
