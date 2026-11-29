// Local practice only. No persisted stats, rewards or server combat authority.
export const BOW_PRACTICE_DEFAULTS = Object.freeze({ fastAnimation: false, fastAttack: false, stationary: false, spiritAvatar: false });
export function bowPracticeSettings(value = {}) {
  return { fastAnimation: value.fastAnimation === true, fastAttack: value.fastAttack === true, stationary: value.stationary === true, spiritAvatar: value.spiritAvatar === true };
}
export function bowPracticeTuning(base, settings) {
  const s = bowPracticeSettings(settings);
  const animation = s.fastAnimation ? 2 : 1;
  const attack = s.fastAttack ? 2 : 1;
  return { animation, attack, overrides: {
    timing: {
      directionalDisplacementMs: base.timing.directionalDisplacementMs / animation,
      spiritualDisappearanceMs: base.timing.spiritualDisappearanceMs / animation,
      returnDisplacementMs: base.timing.returnDisplacementMs / animation,
      rapidFireIntervalMs: base.timing.rapidFireIntervalMs / attack,
    },
    hop: { enabled: true, riseMeters: 0, distanceMeters: s.stationary ? 0 : base.hop.distanceMeters,
      spinDeg: base.hop.spinDeg, spinMs: base.hop.spinMs / animation,
      clips: base.hop.clips, visualHop: true, spiritAvatar: s.spiritAvatar },
  }};
}
// The dummy is separate from ordinary enemies, NPCs, quests and multiplayer.
export function createBowPracticeDummy(THREE, scene, derived, position) {
  const group = new THREE.Group();
  group.name = 'Bow practice dummy';
  const wood = new THREE.MeshStandardMaterial({ color: 0x96734b, roughness: .88 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe3b958, roughness: .55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x284b44, roughness: .8 });
  const geometries = [];
  const part = (geometry, material, x, y, z) => {
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x,y,z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  };
  part(new THREE.CylinderGeometry(.16,.22,1.25,10), wood,0,.65,0);
  part(new THREE.BoxGeometry(.72,.72,.4), dark,0,1.22,0);
  part(new THREE.SphereGeometry(.24,12,8), wood,0,1.83,0);
  part(new THREE.BoxGeometry(1.16,.14,.17), wood,0,1.42,0);
  part(new THREE.BoxGeometry(.30,.30,.045), gold,0,1.28,.22);
  part(new THREE.BoxGeometry(.30,.30,.045), gold,0,1.28,-.22);
  part(new THREE.CylinderGeometry(.42,.48,.10,12), wood,0,.05,0);
  group.position.set(position.x,position.y,position.z);
  scene.add(group); group.updateMatrixWorld(true);
  const maxHp = Math.max(1, Number(derived?.maxHP) || 100);
  return { id:'local-bow-practice-dummy', name:'Immortal training dummy', group, derived, tier:'normal', level:1,
    alive:true, dying:false, hp:maxHp,maxHp, bodyRadius:.6, practiceDummy:true,
    dispose(){scene.remove(group); for(const g of geometries)g.dispose(); for(const m of [wood,gold,dark])m.dispose();} };
}
