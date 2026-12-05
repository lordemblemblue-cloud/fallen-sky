// One entry point for every Arcana effect: the Skill Book viewer and the world call createSpellEffect().
import { CORE_RECIPES, passiveRecipe } from './spellVfxRecipes.mjs';
import { FORGED_RECIPES } from './spellVfxForged.mjs';

const RECIPES = Object.freeze({ ...CORE_RECIPES, ...FORGED_RECIPES });
export const SPELL_VFX_RECIPE_IDS = Object.freeze(Object.keys(RECIPES));

/** Effect parameters for a catalog spell at its live numbers (magicSpellMath.computeSpellStats). */
export function spellVfxParams(spell, stats = null, extra = {}) {
  const m = spell?.magic;
  // registry buffs and passives without a magic block get a halo or the passive emblem
  const v = m?.vfx || (spell?.skill_type === 'PASSIVE' ? { recipe: 'passive', element: 'holy' } : { recipe: 'aura', style: 'halo', element: 'holy' });
  const kind = m?.kind || (spell?.skill_type === 'PASSIVE' ? 'passive' : 'support');
  return {
    ...v,
    element: v.element || m?.element || 'arcane',
    range: stats?.range ?? m?.range ?? 20,
    radius: stats?.radius ?? m?.radius ?? 0,
    hits: stats?.hits ?? spell?.hit_count ?? 1,
    chain: stats?.chain ?? m?.chain ?? 0,
    duration: stats?.duration ?? spell?.duration ?? 0,
    pierce: stats?.pierce ?? m?.pierce ?? false,
    every: m?.summon?.every,
    weaveSeconds: m?.summon?.weaveSeconds,
    auraTicks: !!(stats?.aura || m?.aura),
    auraInterval: (stats?.aura || m?.aura)?.interval || 1,
    overcharged: !!stats?.overcharged,
    kind,
    ...extra,
  };
}

/**
 * The space an effect plays in: a group anchored at the caster's world position and scaled uniformly, so one recipe
 * (authored at the AetherForge previews' scale, a 2.8 m tall dummy) fits the viewer (≈0.78) and the world's 1.7 m
 * hero (≈0.62). Positions the recipe sees are local to that group.
 *   getCasterWorld() → Vector3 the caster's feet now (auras follow it); forward: world unit vector
 *   targets: [{ getWorld() → Vector3 feet, height (world metres) }]
 */
export function createSpellSpace({ THREE, parent, anchor, scale = 1, getCasterWorld, forward, targets = [] }) {
  const root = new THREE.Group();
  root.name = 'ArcanaSpellSpace';
  root.position.copy(anchor);
  root.scale.setScalar(scale);
  parent.add(root);
  const toLocal = (world) => world.clone().sub(anchor).multiplyScalar(1 / scale);
  const fwd = forward.clone().setY(0).normalize();
  return {
    root,
    scale,
    toLocal,
    toWorld: (local) => local.clone().multiplyScalar(scale).add(anchor),
    caster: {
      feet: () => toLocal(getCasterWorld()),
      hand: () => toLocal(getCasterWorld()).add(new THREE.Vector3(0, 1.65, 0)).addScaledVector(fwd, 0.65),
      forward: fwd,
    },
    targets: targets.map((t) => ({ feet: () => toLocal(t.getWorld()), height: (t.height || 1.7) / scale })),
    dispose() { root.parent?.remove(root); },
  };
}

/** Builds the effect, or a quiet passive glow when the recipe id is unknown. Never throws. */
export function createSpellEffect(recipe, ctx) {
  const style = ctx?.params?.style;
  const build = recipe === 'dash' && style === 'blitz' ? FORGED_RECIPES.blitz : RECIPES[recipe] || passiveRecipe;
  try {
    return build(ctx);
  } catch (error) {
    globalThis.console?.warn?.('[Arcana VFX] could not build', recipe, error);
    return null;
  }
}
