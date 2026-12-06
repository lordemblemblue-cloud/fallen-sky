// UI-only values for overhead enemy HP tanks. Never mutate the world's
// authoritative HP or mistake a missing maximum for a full-health enemy.
export function enemyHpPresentation(hp, maxHp) {
  const maximum = Number.isFinite(maxHp) && maxHp > 0 ? maxHp : 1;
  const current = Number.isFinite(hp) ? Math.max(0, Math.min(hp, maximum)) : 0;
  const percent = Math.max(0, Math.min(100, (current / maximum) * 100));
  const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
  return {
    current, maximum, percent,
    readout: `${compact.format(Math.ceil(current))} / ${compact.format(Math.ceil(maximum))}`,
  };
}

// The overhead marker (owner, 2026-12-06: "even though you're far away, you can see their HP tank ... If you're far away,
// you're not supposed to be able to see them ... use a diamond shape with their HP count being displayed inside of it,
// and we'll put the level above it. Make sure it's visible, but make sure it's not too big").
export const ENEMY_HP_MARKER = Object.freeze({
  showWithin: 30, // m from the hero: farther monsters show no marker
  fadeFrom: 22, // m: it fades out from here to showWithin
  bossWithin: 60, // a boss's marker is seen from farther
  bossFadeFrom: 48,
  nearScale: 1, // the marker's size up close...
  farScale: 0.82, // ...and at the edge of its range
  headroom: 0.35, // m over the top of the body
  minHead: 1.6, maxHead: 9, // m: the head height used, whatever the model reports
});

/** The HP inside the diamond: 87, 1.2K, 15K. */
export function enemyHpCount(hp, maxHp) {
  const { current } = enemyHpPresentation(hp, maxHp);
  const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: current >= 1000 && current < 10000 ? 1 : 0 });
  return compact.format(Math.ceil(current));
}

/**
 * Whether and how a monster's marker shows: null beyond its range, else { opacity, scale }.
 * `distance`: metres from the hero (or the camera when there is no hero). `boss`: a boss or mini-boss.
 */
export function enemyHpMarkerVisibility(distance, { boss = false, engaged = false, M = ENEMY_HP_MARKER } = {}) {
  if (!Number.isFinite(distance)) return null;
  const within = boss ? M.bossWithin : M.showWithin, fade = boss ? M.bossFadeFrom : M.fadeFrom;
  // a monster fighting the hero keeps its marker a little farther, so a kite does not lose it
  const reach = engaged ? within * 1.25 : within;
  if (distance > reach) return null;
  const t = Math.max(0, Math.min(1, (distance - fade) / Math.max(1e-6, reach - fade)));
  const near = Math.max(0, Math.min(1, distance / reach));
  return { opacity: 1 - t * t, scale: M.nearScale + (M.farScale - M.nearScale) * near };
}

/** The height over a monster's feet to put its marker at: the top of its body, measured once (`measure()`) and kept. */
export function enemyHeadHeight(enemy, measure, M = ENEMY_HP_MARKER) {
  if (!enemy) return M.minHead;
  if (!Number.isFinite(enemy.__hpHeadHeight)) {
    let h = Number(measure?.(enemy));
    if (!Number.isFinite(h) || h <= 0) h = 1.85;
    enemy.__hpHeadHeight = Math.max(M.minHead, Math.min(M.maxHead, h + M.headroom));
  }
  return enemy.__hpHeadHeight;
}
