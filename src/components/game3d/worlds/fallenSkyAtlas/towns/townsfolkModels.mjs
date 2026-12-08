// The townspeople's bodies: low-poly figures in the towns' own faceted style (boxes and a few cylinders), dressed
// by job, with a walk and a working pose for each trade. Geometry and materials are shared between everyone.

const SKIN = [0xf1c9a5, 0xd9a273, 0xb57a4c, 0x8d5a3b, 0xe8b894];
const HAIR = [0x2b1d14, 0x5a3b22, 0x9c6b3c, 0xd8c08a, 0x6b6b6b, 0x1c1c1c];

export function createTownsfolkKit(THREE) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 6);
  const cone = new THREE.ConeGeometry(1, 1, 6);
  const mats = new Map();
  const mat = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true }));
    return mats.get(color);
  };
  const part = (parent, geo, color, sx, sy, sz, x, y, z) => {
    const m = new THREE.Mesh(geo, mat(color));
    m.scale.set(sx, sy, sz); m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  /** A person for a resident (planTownResidents) and its job (TOWN_JOBS). */
  function createPerson(resident, job) {
    const seed = resident.seed >>> 0;
    const skin = SKIN[seed % SKIN.length], hair = HAIR[(seed >> 4) % HAIR.length];
    const [cloth, trim] = job?.colors || [0x64748b, 0xcbd5e1];
    const root = new THREE.Group();
    root.name = `townsfolk:${resident.id}`;
    const body = pivot(root, 0, 0, 0); // bobs and sits
    const legs = [-0.11, 0.11].map((x) => {
      const p = pivot(body, x, 0.92, 0);
      part(p, box, trim === 0xd6d3d1 ? 0x44403c : 0x3f3a36, 0.15, 0.86, 0.17, 0, -0.43, 0);
      part(p, box, 0x2a211b, 0.16, 0.08, 0.26, 0, -0.88, 0.04);
      return p;
    });
    part(body, box, cloth, 0.42, 0.58, 0.25, 0, 1.22, 0);
    part(body, box, trim, 0.44, 0.09, 0.27, 0, 0.98, 0);
    const arms = [-0.27, 0.27].map((x) => {
      const p = pivot(body, x, 1.47, 0);
      part(p, box, cloth, 0.12, 0.42, 0.13, 0, -0.2, 0);
      part(p, box, skin, 0.1, 0.22, 0.11, 0, -0.52, 0);
      return p;
    });
    const head = pivot(body, 0, 1.56, 0);
    part(head, box, skin, 0.08, 0.08, 0.08, 0, 0.02, 0); // neck
    part(head, box, skin, 0.24, 0.27, 0.25, 0, 0.18, 0);
    part(head, box, 0x1f1f1f, 0.035, 0.035, 0.02, -0.06, 0.2, 0.126);
    part(head, box, 0x1f1f1f, 0.035, 0.035, 0.02, 0.06, 0.2, 0.126);
    const hat = job?.hat || 'none';
    if (hat === 'helm') {
      part(head, cyl, 0x9ca3af, 0.15, 0.12, 0.15, 0, 0.36, 0);
      part(head, cone, 0x9ca3af, 0.15, 0.1, 0.15, 0, 0.47, 0);
    } else if (hat === 'cap') {
      part(head, cyl, trim, 0.145, 0.07, 0.145, 0, 0.34, 0);
    } else if (hat === 'hood') {
      part(head, box, cloth, 0.28, 0.2, 0.28, 0, 0.3, -0.02);
      part(head, box, cloth, 0.28, 0.24, 0.06, 0, 0.16, -0.13);
    } else if (hat === 'scarf') {
      part(head, box, trim, 0.27, 0.1, 0.27, 0, 0.33, 0);
      part(head, box, hair, 0.25, 0.1, 0.06, 0, 0.22, -0.12);
    } else {
      part(head, box, hair, 0.26, 0.08, 0.27, 0, 0.33, 0);
      part(head, box, hair, 0.26, 0.18, 0.06, 0, 0.24, -0.12);
    }
    // a tool of the trade in the right hand
    const hand = pivot(arms[1], 0, -0.62, 0.02);
    const pose = job?.pose;
    if (pose === 'guard') { part(hand, cyl, 0x6b4f2f, 0.025, 2.1, 0.025, 0, 0.55, 0); part(hand, cone, 0xc0c4cc, 0.05, 0.22, 0.05, 0, 1.7, 0); }
    if (pose === 'hammer') { part(hand, cyl, 0x6b4f2f, 0.02, 0.36, 0.02, 0, -0.08, 0.1).rotation.x = Math.PI / 2; part(hand, box, 0x4b5563, 0.06, 0.07, 0.14, 0, -0.08, 0.27); }
    if (pose === 'carry') { part(hand, cyl, 0x7c5a3a, 0.12, 0.2, 0.12, 0, -0.12, 0); }
    if (pose === 'read') { part(hand, box, 0x7f1d1d, 0.2, 0.03, 0.15, 0, 0.02, 0.1); }
    if (pose === 'tend') { part(hand, box, 0x57534e, 0.04, 0.3, 0.04, 0, -0.1, 0.06); }
    const scale = 0.92 + ((seed >> 8) % 100) / 100 * 0.14;
    root.scale.setScalar(scale);
    return { root, body, legs, arms, head, hand, pose, phase: (seed % 628) / 100, scale };
  }

  /**
   * Pose a person for this frame. mode: 'walk' | 'idle' | 'work' | 'sit'; speed (m/s) drives the stride.
   */
  function animate(person, dt, mode, speed = 0, time = 0) {
    const p = person;
    p.phase += dt * (mode === 'walk' ? Math.max(2.5, speed * 5.2) : 1.6);
    const s = Math.sin(p.phase);
    const [legL, legR] = p.legs, [armL, armR] = p.arms;
    p.body.position.y = 0; p.body.rotation.x = 0;
    legL.rotation.x = 0; legR.rotation.x = 0; armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0); p.head.rotation.set(0, 0, 0);
    if (mode === 'walk') {
      legL.rotation.x = s * 0.55; legR.rotation.x = -s * 0.55;
      armL.rotation.x = -s * 0.45; armR.rotation.x = p.pose === 'guard' ? -0.15 : s * 0.45;
      p.body.position.y = Math.abs(Math.cos(p.phase)) * 0.04;
      return;
    }
    if (mode === 'sit') {
      p.body.position.y = -0.42; legL.rotation.x = legR.rotation.x = -1.45; armL.rotation.x = armR.rotation.x = -0.5;
      p.head.rotation.x = Math.sin(time * 0.4 + p.phase) * 0.08;
      return;
    }
    // standing: a slow breath, and the trade's own motion at work
    p.body.position.y = Math.sin(p.phase * 0.6) * 0.008;
    p.head.rotation.y = Math.sin(time * 0.3 + p.phase) * 0.35;
    if (mode !== 'work') return;
    switch (p.pose) {
      case 'guard': armR.rotation.x = -0.15; break;
      case 'vendor': armR.rotation.x = -0.9 + Math.sin(p.phase * 1.3) * 0.35; armR.rotation.z = 0.2; armL.rotation.x = -0.6; break;
      case 'hammer': armR.rotation.x = -1.6 + Math.max(0, Math.sin(p.phase * 3)) * 1.2; break;
      case 'tend': p.body.rotation.x = 0.55; p.body.position.y = -0.18; armR.rotation.x = -0.6 + s * 0.3; armL.rotation.x = -0.5; break;
      case 'read': armR.rotation.x = armL.rotation.x = -1.1; armL.rotation.z = -0.3; armR.rotation.z = 0.3; p.head.rotation.set(0.35, 0, 0); break;
      case 'carry': armL.rotation.z = 0.25; break;
      default: armR.rotation.x = Math.sin(p.phase) * 0.2;
    }
  }

  function dispose() {
    box.dispose(); cyl.dispose(); cone.dispose();
    for (const m of mats.values()) m.dispose();
    mats.clear();
  }
  return { createPerson, animate, dispose };
}
