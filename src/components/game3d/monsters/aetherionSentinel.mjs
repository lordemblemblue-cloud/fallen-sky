// Aetherion, the Sky Ruin Sentinel: Cloudborne's boss (the owner's page has it hovering over the Northern Citadel Arena,
// "Hovering Boss Sentinel ('Aetherion — Sky Ruin Sentinel')": an obsidian core round a fire core, eight gold blades and
// eight obsidian pillars circling it). The owner's answer of 2026-12-05 made it a three-phase fight; 2026-12-07: "some of
// the floating islands are supposed to have bosses there which you're supposed to fight".
//
// The page's design as a monster the game can fight, in the shape of a monster actor (monsters/ownerMonsterActors.mjs):
// { holder, model: { root }, info, materials, fadeMaterials, setMode, update(dt, state), hit(), revive(), dispose() }.
// model.root is the core only (its hitbox); the blades and pillars circle outside it. WebGPU-safe materials only
// (Standard and Basic).

const TAU = Math.PI * 2;

export const AETHERION_LOOK = Object.freeze({
  name: 'Aetherion, Sky Ruin Sentinel',
  // the page's sizes (core 4.6 x 6 x 4.6, blades at 8.6, pillars at 11.8) at 0.36 of its 3x arena scale
  size: 0.36,
  hover: 2.6, // the core's centre above the floor (in reach of a sword)
  modes: Object.freeze({ idle: 'hover', move: 'hover', attack: Object.freeze(['slam', 'beam', 'storm']) }),
});

export function makeAetherionActor(THREE, { scale = 1, name = null } = {}) {
  const k = AETHERION_LOOK.size * scale;
  const holder = new THREE.Group();
  holder.name = `Owner monster ${name || AETHERION_LOOK.name}`;
  const root = new THREE.Group(); root.name = 'aetherion-core'; holder.add(root);
  const baseY = AETHERION_LOOK.hover * scale;
  root.position.y = baseY;

  const obsidian = new THREE.MeshStandardMaterial({ color: 0x1a1622, roughness: 0.28, metalness: 0.62, emissive: 0x2a0d06, emissiveIntensity: 0.6, flatShading: true });
  const fire = new THREE.MeshStandardMaterial({ color: 0xffb35a, emissive: 0xff6a1a, emissiveIntensity: 2.2, roughness: 0.4, metalness: 0 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe8b84a, roughness: 0.25, metalness: 0.9, emissive: 0x6b4208, emissiveIntensity: 0.5 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x221c2c, roughness: 0.4, metalness: 0.45, emissive: 0x1a0a20, emissiveIntensity: 0.4, flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(2.2), toneMapped: false, transparent: true, opacity: 0.55, depthWrite: false });
  const materials = [obsidian, fire, gold, pillarMat, glow];

  // the core: a burning heart in a broken obsidian shell of twelve plates, as the page's two icosahedra
  const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(2.8 * k * 0.5, 3), fire); root.add(heart);
  const shellGeo = new THREE.OctahedronGeometry(1, 2);
  const plates = [];
  const dirs = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
  const seen = new Set();
  for (let i = 0; i < dirs.count && plates.length < 12; i++) {
    const d = new THREE.Vector3().fromBufferAttribute(dirs, i).normalize();
    const key = d.toArray().map((v) => v.toFixed(2)).join();
    if (seen.has(key)) continue; seen.add(key);
    const plate = new THREE.Mesh(shellGeo, obsidian);
    plate.scale.set(1.15 * k, 1.5 * k, 0.42 * k);
    plate.position.copy(d).multiply(new THREE.Vector3(2.3 * k, 3.0 * k, 2.3 * k));
    plate.lookAt(0, 0, 0);
    plate.userData.dir = d; plate.userData.rest = plate.position.clone();
    root.add(plate); plates.push(plate);
  }
  // the orbit: eight gold blades and eight obsidian pillars (outside the hitbox)
  const orbit = new THREE.Group(); orbit.position.y = baseY; holder.add(orbit);
  const bladeGeo = new THREE.BoxGeometry(2.8 * k, 0.95 * k, 0.95 * k, 4, 2, 2);
  const pillarGeo = new THREE.CylinderGeometry(0.55 * k, 0.7 * k, 3.8 * k, 10, 3);
  const blades = [], pillars = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const blade = new THREE.Mesh(bladeGeo, gold); blade.position.set(Math.cos(a) * 8.6 * k, 0, Math.sin(a) * 8.6 * k); blade.rotation.y = -a;
    const pillar = new THREE.Mesh(pillarGeo, pillarMat); pillar.position.set(Math.cos(a) * 11.8 * k, Math.sin(a * 2) * 1.4 * k, Math.sin(a) * 11.8 * k);
    pillar.userData.a = a; orbit.add(blade, pillar); blades.push(blade); pillars.push(pillar);
  }
  const halo = new THREE.Mesh(new THREE.TorusGeometry(6.2 * k, 0.12 * k, 8, 96), glow); halo.rotation.x = Math.PI / 2; orbit.add(halo);

  let mode = null, clock = 0, deathT = 0, hitFlash = 0, spin = 0;
  const pace = { hover: 0.6, slam: 1.8, beam: 0.3, storm: 1.2 };
  const fadeMaterials = [obsidian, fire, gold, pillarMat];
  function setMode(next) { if (next === mode) return false; mode = next; clock = 0; return true; }

  return {
    species: 'aetherion',
    info: { name: name || AETHERION_LOOK.name, modes: AETHERION_LOOK.modes, source: 'aetherion' },
    holder, model: { root }, materials, fadeMaterials, drawCalls: holder.children.length,
    get mode() { return mode; },
    setMode,
    update(dt, state) {
      dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
      if (state === 'dying') {
        deathT = Math.min(1, deathT + dt / 1.6);
        root.position.y = baseY * (1 - deathT) + 0.6 * scale * deathT;
        orbit.position.y = root.position.y; orbit.scale.setScalar(Math.max(0.01, 1 - deathT * 0.8));
        for (const p of plates) p.position.copy(p.userData.rest).addScaledVector(p.userData.dir, deathT * 3.5 * k);
        fire.emissiveIntensity = 2.2 * (1 - deathT); glow.opacity = 0.55 * (1 - deathT);
        return;
      }
      if (state === 'attack') { if (!AETHERION_LOOK.modes.attack.includes(mode)) setMode('slam'); }
      else setMode('hover');
      clock += dt;
      const p = pace[mode] ?? 0.6;
      spin += dt * p;
      root.position.y = baseY + Math.sin(clock * 2.2) * 0.35 * scale;
      root.rotation.y += dt * (0.45 + p * 0.4);
      orbit.position.y = root.position.y; orbit.rotation.y = spin * 1.4;
      // its moves: the shell opens for a beam, the blades draw in for a slam, the pillars fly out for a storm
      const open = mode === 'beam' ? 1 : mode === 'storm' ? 0.5 : 0;
      for (const pl of plates) pl.position.copy(pl.userData.rest).addScaledVector(pl.userData.dir, open * 0.9 * k + Math.sin(clock * 3 + pl.userData.dir.x * 4) * 0.08 * k);
      const reach = mode === 'slam' ? 0.72 : mode === 'storm' ? 1.25 : 1;
      blades.forEach((b, i) => { const a = (i / 8) * TAU; b.position.set(Math.cos(a) * 8.6 * k * reach, Math.sin(clock * 3 + i) * 0.4 * k, Math.sin(a) * 8.6 * k * reach); b.rotation.x = clock * 2 + i; });
      pillars.forEach((pi) => { const a = pi.userData.a; pi.position.set(Math.cos(a) * 11.8 * k * reach, Math.sin(a * 2 + clock * 1.3) * 1.4 * k, Math.sin(a) * 11.8 * k * reach); });
      hitFlash = Math.max(0, hitFlash - dt * 3);
      fire.emissiveIntensity = 2.2 + (mode === 'beam' ? 1.6 : 0) + Math.sin(clock * 6) * 0.3 + hitFlash * 2;
      halo.scale.setScalar(1 + Math.sin(clock * 2) * 0.04 + (mode === 'storm' ? 0.25 : 0));
    },
    hit() { hitFlash = 1; },
    revive() { deathT = 0; mode = null; orbit.scale.setScalar(1); glow.opacity = 0.55; fire.emissiveIntensity = 2.2; },
    dispose() {
      holder.removeFromParent();
      holder.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
      shellGeo.dispose(); materials.forEach((m) => m.dispose());
    },
  };
}
