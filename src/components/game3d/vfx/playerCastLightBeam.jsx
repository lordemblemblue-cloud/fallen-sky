import * as THREE from 'three';
import { createSharedEffectLight } from './sharedEffectLight.mjs';
import { AURA_PALETTES, collectAuraSurfaces, createMeshAscensionAura } from '../axe/equipment/AXEMeshAscensionAura.js';

export function createPlayerCastLight(scene) {
  return createSharedEffectLight(scene, { name: 'PlayerCastLight', distance: 5 });
}

// The legacy exported name is retained for callers, but the effect now uses
// the authored prismatic body/weapon aura, not the appearance-beam GLB,
// ground circle, vertical cylinder, or detached fire particles.
export function createPlayerCastLightBeam({
  scene, playerRef, duration = 0.45, castLight = null,
  getWeaponRoots = () => [], getNature = () => 'neutral',
  createAura = createMeshAscensionAura,
} = {}) {
  const body = createAura(), weapon = createAura({ weapon: true });
  const ownLight = !castLight && scene ? createPlayerCastLight(scene) : null;
  const light = castLight || ownLight;
  const owner = {};
  const position = new THREE.Vector3(), lightColor = new THREE.Color();
  const life = Math.max(.12, Number(duration) || .45);
  let t = 0, disposed = false, cancelled = false, model = null, roots = [];
  let nextScan = 0;
  const onCancel = () => { cancelled = true; };
  if (typeof window !== 'undefined') window.addEventListener('playerSkillCastCancel', onCancel);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (typeof window !== 'undefined') window.removeEventListener('playerSkillCastCancel', onCancel);
    body.dispose(); weapon.dispose();
    light?.release(owner); ownLight?.dispose();
  };
  return {
    update(delta) {
      if (disposed) return;
      if (cancelled) { dispose(); return; }
      t += Math.max(0, Number(delta) || 0);
      if (t >= life) { dispose(); return; }
      const player = playerRef?.current;
      if (!player) { dispose(); return; }
      const currentRoots = (getWeaponRoots() || []).filter(Boolean);
      if (player !== model || currentRoots.length !== roots.length ||
          currentRoots.some((root, i) => root !== roots[i]) || t >= nextScan) {
        model = player; roots = currentRoots; nextScan = t + .25;
        body.sync(collectAuraSurfaces(player));
        weapon.sync(roots.flatMap(root => collectAuraSurfaces(root, { weapon: true })));
      }
      const palette = AURA_PALETTES[getNature()] || AURA_PALETTES.neutral;
      const alpha = Math.min(1, t / Math.min(.12, life * .3),
        (life - t) / Math.min(.16, life * .4));
      const config = { time: t, palette, active: true, rank: 4, characterAscended: true,
        burst: alpha * .65, flow: 1.35, intensityScale: alpha };
      body.update(config); weapon.update(config);
      player.getWorldPosition(position); position.y += .9;
      light?.set(owner, 1.8 * alpha, lightColor.set(palette[0]), position);
    },
    alive() { return !disposed && !cancelled && t < life; },
    dispose,
  };
}
