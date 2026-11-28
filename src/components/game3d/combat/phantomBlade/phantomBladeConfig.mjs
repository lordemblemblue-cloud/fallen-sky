// Phantom Blade: the basic dual-dagger combination (owner spec, 2026-11-28; verbatim in
// docs/game3d/phantom-blade/OWNER_SPEC_20261128.md). Plain data and small pure helpers: no three.js, no DOM.
//
// Every number here is the owner's (spec section cited) or an existing game rule (file cited). Where the spec leaves
// a value open it is marked PENDING with the request that asks for it (docs/game3d/phantom-blade/OWNER_REQUESTS.md)
// and the provisional value used until the owner answers.

export const PHANTOM_BLADE = Object.freeze({
  // §10: the continuation window after each basic attack's hit or release event, including missed attacks. It is the
  // most a decision may take, never a delay: a press inside it continues the combination; with none, the combination
  // ends where the hero stands.
  continuationMs: 700,
  // §10 "suggested initial timing targets", milliseconds [shortest, longest].
  timingMs: Object.freeze({
    frontalCut: Object.freeze([160, 220]),
    dissolve: Object.freeze([60, 80]),
    passage: Object.freeze([100, 150]),
    rearCut: Object.freeze([180, 220]),
    aerialSlash: Object.freeze([250, 350]),
    spin: Object.freeze([300, 450]),
    materialize: Object.freeze([80, 120]),
  }),
  // PENDING (PB-2): §3 "four to five rapid dagger cuts". Four until the owner chooses.
  frontalCuts: 4,
  // PENDING (PB-3): §5 names four kinds of rear attack but not how many make the rear combination: one of each.
  rearCuts: 4,
  // PENDING (PB-6): whether a dodge-cancel keeps the combination's place. Until the owner says, a dodge ends it and
  // the next attack starts a new combination from where the dodge left the hero (§9 step 5).
  dodgeKeepsCombination: false,
  body: Object.freeze({
    // §4 "only a few centimeters of clearance between collision boundaries"
    clearanceM: 0.05,
    // The game's one actor-to-actor capsule (server/game3d/arenaCollision.mjs DUEL_BODY_RADIUS: "actors cannot stand
    // inside each other"). PvE enemies have no capsule of their own: theirs is measured from their model
    // (phantomBladeRuntime.mjs), this one only when it cannot be.
    playerRadiusM: 0.55,
    fallbackEnemyRadiusM: 0.55,
    // a measured footprint outside these is a measuring error (a long tail, a detached prop), not a body
    minEnemyRadiusM: 0.3,
    maxEnemyRadiusM: 2.5,
  }),
  // A passage needs a target the cuts can reach: the melee reach (gameWorldConfig.jsx ENEMY_ATTACK_RANGE), measured
  // the way the melee authority measures it (combat/FreeAimCombatTargets.mjs, centre to centre).
  reachM: 2.0,
  // The probe that walks a displacement through the hero's own collision a step at a time: the blink dodge's
  // (player/game3dBlinkDodge.mjs BLINK_DODGE sweepStep, maxStepUp, maxStepDown).
  sweep: Object.freeze({ stepM: 0.25, maxStepUpM: 1.1, maxStepDownM: 1.1 }),
  // When the spot straight behind the enemy is obstructed, the closest valid spot around it (§13): the search tries
  // these turns either side of straight behind, nearest first, out to a quarter turn.
  aroundDegrees: Object.freeze([15, 30, 45, 60, 75, 90]),
  // A press made while a passage is waiting for the cut on screen, or travelling, is kept this long at most (the
  // controller's own buffer for a press made during a swing: LunaDashboardPlayerController WEAPON_COMBO_BUFFER_SECONDS).
  pressBufferMs: 600,
});

// §3: the frontal combination's six directional cuts, in the order the spec lists them; the first `frontalCuts` open
// the combination. Which cut a movement key or the aim chooses is PENDING (PB-4).
export const PHANTOM_FRONTAL_MOVES = Object.freeze([
  'cutLeftToRight', 'cutRightToLeft', 'cutRisingDiagonal', 'cutFallingDiagonal', 'crossStrike', 'alternatingThrusts',
]);
// §5: the rear combination's attacks, in the order the spec lists them.
export const PHANTOM_REAR_MOVES = Object.freeze(['alternatingCuts', 'crossStrike', 'risingSlash', 'diagonalCut']);

// The clip a segment plays. The frontal cuts play the animation studio's Phantom Blade segments where the body has them
// (phantomPackClip: weapons/weaponComboClips.js WEAPON_COMBO_STATES.daggerPhantom, in the frontal moves' order). The
// rear cuts, and the frontal cuts on a body without them, play one of the two existing dagger hooks
// (weapons/weaponComboClips.js: daggerLight1, the right hook, cuts right to left; daggerLight2, the left hook, left to
// right), alternating, so the combination plays end to end.
export const PHANTOM_PLACEHOLDER_KIND = 'daggerLight';
export const PHANTOM_PACK_KIND = 'daggerPhantom';
// The studio's segment for a cut ({ kind, hitIndex }), or null where it has made none yet (the rear attacks, PB-7).
export function phantomPackClip(stage, index) {
  if (stage !== 'frontal') return null;
  return { kind: PHANTOM_PACK_KIND, hitIndex: Math.max(0, Math.trunc(Number(index) || 0)) % PHANTOM_FRONTAL_MOVES.length };
}
export function phantomCutClip(stage, index) {
  const i = Math.max(0, Math.trunc(Number(index) || 0));
  const move = stage === 'rear' ? PHANTOM_REAR_MOVES[i % PHANTOM_REAR_MOVES.length]
    : PHANTOM_FRONTAL_MOVES[i % PHANTOM_FRONTAL_MOVES.length];
  // the frontal string opens left to right (the left hook); the rear string opens right to left (the right hook)
  const hitIndex = stage === 'rear' ? i % 2 : (i + 1) % 2;
  return { move, kind: PHANTOM_PLACEHOLDER_KIND, hitIndex };
}

// The time scale that plays a segment inside the owner's target. `seconds`: the segment's authored cadence at speed 1
// (from its start to when the next segment may start: a cut's cancel point). 1 when it already fits; faster when it
// is longer than the target's longest, slower when shorter than its shortest.
export function fitTimeScale(seconds, [minMs, maxMs] = []) {
  const ms = Number(seconds) * 1000;
  if (!(ms > 0) || !(minMs > 0) || !(maxMs >= minMs)) return 1;
  if (ms > maxMs) return ms / maxMs;
  if (ms < minMs) return ms / minMs;
  return 1;
}

// The length a code-made phase (no clip of its own: the dissolve, the passage, the materialization) is given: the
// middle of the owner's target.
export const targetMs = ([minMs, maxMs] = []) => (Number(minMs) + Number(maxMs)) / 2;
