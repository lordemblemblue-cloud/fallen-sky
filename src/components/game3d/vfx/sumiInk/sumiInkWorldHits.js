// The attack ink for hits that land outside GameWorld3D's own strike resolution, each only once the game says the hit
// landed: a rogue struck in melee (EnemyPlayerSpawner's confirmed hit, or the locked-rogue bridge in
// rogueAttackBridge.jsx), and a duel opponent the duel server says was hurt (social/DuelSystem.jsx). Arrows splash
// where they land instead (the bow visuals' onArrowImpact): a confirmed PvP arrow only marks the latest arrow.
// Presentation only. Returns the function that stops listening.

export function listenForSumiInkHits({ ink, getWeapon, getPlayer, getRogue, getRemoteAvatar, markArrowHit = null,
  host = globalThis.window } = {}) {
  if (!ink || !host?.addEventListener) return () => {};
  const meleeWeapon = () => {
    const weapon = typeof getWeapon === 'function' ? getWeapon() : null;
    return weapon && weapon !== 'bow' ? weapon : null; // a bow's hits splash where its arrow lands
  };
  const strikeOn = (target, critical = false, visual = null) => {
    const weapon = ['sword','dagger'].includes(visual?.weapon) ? visual.weapon : meleeWeapon();
    if (!weapon || !target) return false;
    return ink.strike({ weapon, target, attacker: getPlayer?.() || null, critical, ...(visual?.cutDirection ? {cutDirection:visual.cutDirection} : {}) });
  };
  // EnemyPlayerSpawner: a nearby rogue took a melee hit
  const onPracticeHit = (event) => {
    const id = event?.detail?.rogueId;
    if (id != null) strikeOn(getRogue?.(id)?.group);
  };
  // rogueAttackBridge.jsx: the locked rogue took the player's attack (a bow's arrow comes as a verified bow hit)
  const onRogueDamage = (event) => {
    const detail = event?.detail || {};
    if (detail.source === 'player_attack' && detail.bossId != null) strikeOn(getRogue?.(detail.bossId)?.group);
  };
  // DuelSystem.jsx: the duel server says this player's strike hurt the opponent
  const onDuelStrike = (event) => {
    const detail = event?.detail || {};
    if (!(Number(detail.hpDamage)>0)) return;
    const target = getRemoteAvatar?.(detail.targetPlayerId);
    if (detail.weaponPath === 'ranged') { markArrowHit?.(target); return; }
    strikeOn(target, !!detail.critical, detail.impactVisual);
  };
  host.addEventListener('axePracticeHitLanded', onPracticeHit);
  host.addEventListener('rogueBossDamageTaken', onRogueDamage);
  host.addEventListener('axeDuelStrikeConfirmed', onDuelStrike);
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    host.removeEventListener('axePracticeHitLanded', onPracticeHit);
    host.removeEventListener('rogueBossDamageTaken', onRogueDamage);
    host.removeEventListener('axeDuelStrikeConfirmed', onDuelStrike);
  };
}
