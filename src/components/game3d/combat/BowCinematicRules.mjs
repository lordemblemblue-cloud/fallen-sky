// Fallen Sky's basic bow attack (left click): the owner's "Basic Archery Cinematic Camera and Manifestation Rules"
// (2026-11-28, docs/game3d/BOW_CINEMATIC_20261128.md). Every value of it lives in the one table below.
//
// That spec revises an earlier "spiritual manifestation archery specification" that is not in the repository, so
// only what it defines in full is built:
//   - the camera's anchor, pullback and recovery (player/bowCinematicCamera.mjs);
//   - the 700 ms continuation window after each arrow, and what ends a sequence (createBowAttackSequence below).
// What the earlier spec holds stays empty until the owner supplies it (null below; nothing acts on it):
//   - what a manifestation is and where each one appears;
//   - the standard sequence's length;
//   - the aerial cases and the finishing attack.
// The sequence still emits those moments (dissolve, return, commit, finisher) for the presentation that will play
// them. Nothing here moves the player, changes a hitbox, spends a resource or decides damage.
//
// Rules and maths only: no three.js, no DOM. Times are milliseconds on the caller's clock (performance.now()).

// The owner's "initial timing targets" and the camera's "approximately 10–20 %" pullback. Starting values sit inside
// them; playtests may try others (resolveBowCinematicConfig refuses only values that are not numbers).
export const BOW_CINEMATIC_TARGETS = Object.freeze({
  spiritualDisappearanceMs: Object.freeze({ min: 80, max: 80 }),
  directionalDisplacementMs: Object.freeze({ min: 120, max: 180 }),
  rapidFireIntervalMs: Object.freeze({ min: 250, max: 350 }),
  continuationWindowMs: Object.freeze({ min: 700, max: 700 }),
  cameraPullbackMs: Object.freeze({ min: 180, max: 250 }),
  returnDisplacementMs: Object.freeze({ min: 100, max: 150 }),
  cameraRecoveryMs: Object.freeze({ min: 200, max: 300 }),
  cameraDistanceIncrease: Object.freeze({ min: 0.1, max: 0.2 }),
});

// The one place for every value. A range from the owner starts at its middle until the owner picks a value.
export const BOW_CINEMATIC = Object.freeze({
  // the whole feature; `?bowCinematic=0` in the page URL turns it off for a comparison
  enabled: true,
  timing: Object.freeze({
    spiritualDisappearanceMs: 80, // the manifestation dissolving (owner: 80 ms)
    directionalDisplacementMs: 150, // a displacement to a manifestation (owner: 120–180 ms); kept for the missing spec
    rapidFireIntervalMs: 300, // owner: 250–350 ms; NOT applied: the bow's own 0.2 s cooldown still rules (doc, Q4)
    continuationWindowMs: 700, // after each arrow's release, a further attack continues the sequence (owner: 700 ms)
    returnDisplacementMs: 125, // back to the original combo position (owner: 100–150 ms)
    dodgeCancelDelayMs: 0, // owner: "next available simulation update": the first update after the dodge starts
  }),
  camera: Object.freeze({
    distanceIncrease: 0.15, // the pulled-back distance, as a share of the normal one (owner: about 10–20 %)
    pullbackMs: 215, // easing out to it (owner: 180–250 ms)
    recoveryMs: 250, // easing back to the normal distance (owner: "normal camera recovery", 200–300 ms)
    // "Subtle directional tracking toward active manifestations": the owner gave no number, so these are starting
    // values to tune (doc, Q6). The pivot leans this share of the way toward the manifestation, never further than
    // trackingMaxMeters, and only across the ground; the view direction stays the player's own.
    trackingShare: 0.2,
    trackingMaxMeters: 0.75,
    // "For aerial manifestations, gently adjust the camera upward": a manifestation at least aerialMinHeight above
    // the anchor raises the pivot by aerialLiftShare of its height, at most aerialLiftMaxMeters. Starting values too.
    aerialMinHeight: 1.2,
    aerialLiftShare: 0.3,
    aerialLiftMaxMeters: 1,
  }),
  sequence: Object.freeze({
    // shots in the standard attack sequence; completing them returns and plays the finishing attack. The earlier
    // spec's (missing): null = no sequence completes, so no finisher plays.
    standardLength: null,
    // how far from the anchor a manifestation appears (missing): null = no displacement
    displacementMeters: null,
  }),
});

// The manifestations' look, as far as the owner has decided it. Asked "Crimson, or Jade like the bow ink?" on
// 2026-11-28, the owner answered "Jade like the ink": the bow's Jade from the ink effects (vfx/sumiInk, the ink
// session's palette) replaces the spec's "crimson energy". The rest of the spec's art direction stands. Nothing draws
// a manifestation yet: what one is waits for the earlier spec (docs/game3d/BOW_CINEMATIC_20261128.md, MI-FS-BOW-01).
export const BOW_MANIFESTATION_ART = Object.freeze({
  colour: 'jade', // the bow's own ink colour (dagger Azure, sword Crimson, bow Jade)
  colourFrom: 'sumiInk.bow', // take the exact colour from the ink effects' palette once they are merged
  cuttingWind: Object.freeze(['blue', 'white']), // spec: "blue and white cutting wind"
  splashes: 'sumi-e', // spec: "Fallen Sky's original Sumi-e splash painting effects"
  arrowTrails: 'luminous', // spec: "luminous arrow trails"
});

// The bow's combinations are the spiritual manifestation sequence (owner, 2026-11-28: "Manifestation sequence"; the
// older bowCombo1-3 stays retired). What the earlier "spiritual manifestation archery specification" defines is still
// missing, so each slot below stays null until the owner supplies it, and nothing reads them yet. With the table's
// `sequence` values they are the whole list of gaps (bowManifestationGaps). docs/game3d/BOW_CINEMATIC_20261128.md,
// MI-FS-BOW-01: the question numbers below are its.
export const BOW_MANIFESTATION_SPEC = Object.freeze({
  form: null, // what a spiritual manifestation is (Q1)
  placements: null, // where each manifestation appears, shot by shot, from the original combo position (Q3)
  aerial: null, // when a manifestation is aerial, and how it gets there (Q4)
  finisher: null, // the finishing attack after a completed standard sequence (Q5)
  displaces: null, // what "directional displacement" moves: the spirit, the visible body or both (Q6)
});

/** The manifestation details still missing: the spec's null slots, then the table's null sequence values. */
export function bowManifestationGaps(spec = BOW_MANIFESTATION_SPEC, config = BOW_CINEMATIC) {
  const gaps = Object.entries(spec || {}).filter(([, value]) => value === null || value === undefined).map(([key]) => key);
  for (const key of ['standardLength', 'displacementMeters']) if (config?.sequence?.[key] === null) gaps.push(key);
  return gaps;
}

const SECTIONS = ['timing', 'camera', 'sequence'];
const NULLABLE = new Set(['standardLength', 'displacementMeters']);
const SHARES = new Set(['distanceIncrease', 'trackingShare', 'aerialLiftShare']);

/**
 * The table with playtest overrides laid over it, e.g. { camera: { distanceIncrease: 0.2 } }. Unknown keys are
 * ignored; a value that is not a finite number >= 0 keeps the table's (null stays allowed where the table holds
 * null); shares are kept within 0..1. Returns a frozen copy.
 */
export function resolveBowCinematicConfig(overrides = {}, base = BOW_CINEMATIC) {
  const source = overrides && typeof overrides === 'object' ? overrides : {};
  const out = { enabled: typeof source.enabled === 'boolean' ? source.enabled : base.enabled !== false };
  for (const section of SECTIONS) {
    const merged = { ...base[section] };
    const given = source[section] && typeof source[section] === 'object' ? source[section] : {};
    for (const [key, value] of Object.entries(given)) {
      if (!(key in merged)) continue;
      if (value === null && NULLABLE.has(key)) { merged[key] = null; continue; }
      const number = Number(value);
      if (value === null || value === '' || !Number.isFinite(number) || number < 0) continue;
      merged[key] = SHARES.has(key) ? Math.min(1, number) : number;
    }
    out[section] = Object.freeze(merged);
  }
  return Object.freeze(out);
}

/** Which values of a config lie outside the owner's targets: [{ key, value, min, max }]. */
export function bowCinematicOutsideTargets(config = BOW_CINEMATIC) {
  const values = {
    spiritualDisappearanceMs: config.timing.spiritualDisappearanceMs,
    directionalDisplacementMs: config.timing.directionalDisplacementMs,
    rapidFireIntervalMs: config.timing.rapidFireIntervalMs,
    continuationWindowMs: config.timing.continuationWindowMs,
    cameraPullbackMs: config.camera.pullbackMs,
    returnDisplacementMs: config.timing.returnDisplacementMs,
    cameraRecoveryMs: config.camera.recoveryMs,
    cameraDistanceIncrease: config.camera.distanceIncrease,
  };
  return Object.entries(values)
    .filter(([key, value]) => value < BOW_CINEMATIC_TARGETS[key].min - 1e-9 || value > BOW_CINEMATIC_TARGETS[key].max + 1e-9)
    .map(([key, value]) => ({ key, value, ...BOW_CINEMATIC_TARGETS[key] }));
}

const copyPoint = (p) => (p && [p.x, p.y, p.z].every(Number.isFinite) ? { x: p.x, y: p.y, z: p.z } : null);
const finiteOr = (value, fallback) => (Number.isFinite(value) ? value : fallback);

/**
 * One basic bow attack sequence: the arrows the player keeps loosing, each inside the continuation window of the one
 * before. `getConfig` is read on every call, so a playtest change applies at once.
 *
 *   release(nowMs, { position })   a basic arrow was loosed (never a skill's); position: the player's physical spot.
 *                                  The first one begins a sequence there (the original combo position); each further
 *                                  one inside the window advances to the next manifestation.
 *   update(nowMs, { attackHeldSince, dodgeSerial, physical, interrupted })   once per simulation update:
 *       attackHeldSince  when the attack button now held went down (null: not held). A press that went down inside
 *                        the window continues the sequence: while it is held (drawing) the window cannot run out.
 *       dodgeSerial      a counter the world bumps on every dodge it starts. A change while a sequence is active is
 *                        a dodge from it: on this update (dodgeCancelDelayMs 0) the player commits to the
 *                        manifestation's spot and the camera's full tracking goes with them.
 *       physical         the player's physical (hitbox) position now: the camera's anchor.
 *       interrupted      death, riding, swimming, gliding or no bow in hand: the sequence ends at once.
 *   setManifestation(position|null)   where the active manifestation stands, once validated against collision (by
 *                                     the manifestation system the missing spec describes; nothing calls it yet).
 *   dodgeOrigin()                     the active manifestation's spot (null without one): where a dodge starts from.
 *   frame()                           { phase, active, index, origin, anchor, manifestation, windowEndsAt, held }
 *
 * release and update return the moments they produced, each once:
 *   begin, advance                    { index }
 *   dissolve                          { ms }: the manifestation dissolves (stopped, completed or interrupted)
 *   return                            { to, ms }: the physical character goes back to the original combo position
 *   commit                            { position }: a dodge commits the physical position there; no return follows
 *   complete, finisher { position }   the standard sequence was completed; the finisher plays after the return
 *   end                               { reason: 'stopped' | 'finisher' | 'dodge' | 'interrupted' }
 */
export function createBowAttackSequence(getConfig = () => BOW_CINEMATIC) {
  const config = () => (typeof getConfig === 'function' ? getConfig() : getConfig) || BOW_CINEMATIC;
  let phase = 'idle'; // idle | active | returning
  let index = -1;
  let origin = null;
  let anchor = null;
  let manifestation = null;
  let windowEndsAt = -Infinity;
  let held = false;
  let returnEndsAt = -Infinity;
  let finisherPending = false;
  let lastDodgeSerial = null;
  let pendingDodgeAt = null;

  const reset = () => {
    phase = 'idle'; index = -1; manifestation = null; windowEndsAt = -Infinity; held = false;
    returnEndsAt = -Infinity; finisherPending = false; pendingDodgeAt = null;
  };
  const startReturn = (nowMs, events) => {
    const { timing } = config();
    events.push({ type: 'dissolve', ms: timing.spiritualDisappearanceMs });
    events.push({ type: 'return', to: origin ? { ...origin } : null, ms: timing.returnDisplacementMs });
    phase = 'returning';
    manifestation = null;
    held = false;
    pendingDodgeAt = null;
    returnEndsAt = nowMs + timing.returnDisplacementMs;
  };

  const release = (nowMs, { position = null } = {}) => {
    const cfg = config();
    if (!cfg.enabled || !Number.isFinite(nowMs)) return [];
    const events = [];
    if (phase === 'returning' && finisherPending) return events; // the finisher's return is under way (doc, Q3)
    const spot = copyPoint(position);
    if (phase === 'active') {
      index += 1;
      events.push({ type: 'advance', index });
    } else {
      reset();
      phase = 'active';
      index = 0;
      origin = spot;
      anchor = spot;
      events.push({ type: 'begin', index, origin: spot ? { ...spot } : null });
    }
    if (spot) anchor = spot;
    windowEndsAt = nowMs + cfg.timing.continuationWindowMs;
    held = false;
    const length = cfg.sequence.standardLength;
    if (Number.isInteger(length) && length > 0 && index + 1 >= length) {
      events.push({ type: 'complete', index });
      finisherPending = true;
      startReturn(nowMs, events);
    }
    return events;
  };

  const update = (nowMs, { attackHeldSince = null, dodgeSerial = null, physical = null, interrupted = false } = {}) => {
    const events = [];
    if (!Number.isFinite(nowMs)) return events;
    const cfg = config();
    const spot = copyPoint(physical);
    if (spot) anchor = spot;
    if (Number.isFinite(dodgeSerial)) {
      if (lastDodgeSerial !== null && dodgeSerial !== lastDodgeSerial && phase === 'active' && pendingDodgeAt === null)
        pendingDodgeAt = nowMs;
      lastDodgeSerial = dodgeSerial;
    }
    if (phase === 'idle') return events;
    if (interrupted || !cfg.enabled) {
      if (phase === 'active') events.push({ type: 'dissolve', ms: cfg.timing.spiritualDisappearanceMs });
      events.push({ type: 'end', reason: 'interrupted' });
      reset();
      return events;
    }
    if (phase === 'active' && pendingDodgeAt !== null && nowMs >= pendingDodgeAt + finiteOr(cfg.timing.dodgeCancelDelayMs, 0)) {
      const at = manifestation || anchor || origin;
      events.push({ type: 'commit', position: at ? { ...at } : null });
      events.push({ type: 'end', reason: 'dodge' });
      if (at) { origin = { ...at }; anchor = { ...at }; }
      reset();
      return events;
    }
    if (phase === 'active') {
      held = Number.isFinite(attackHeldSince) && attackHeldSince <= windowEndsAt;
      if (!held && nowMs > windowEndsAt && pendingDodgeAt === null) startReturn(nowMs, events);
    }
    if (phase === 'returning' && nowMs >= returnEndsAt) {
      const finisher = finisherPending;
      if (finisher) events.push({ type: 'finisher', position: origin ? { ...origin } : null });
      events.push({ type: 'end', reason: finisher ? 'finisher' : 'stopped' });
      reset();
    }
    return events;
  };

  return {
    release,
    update,
    setManifestation(position) {
      manifestation = phase === 'active' ? copyPoint(position) : null;
      return manifestation;
    },
    dodgeOrigin: () => (phase === 'active' && manifestation ? { ...manifestation } : null),
    frame: () => ({
      phase, active: phase === 'active', index,
      origin: origin ? { ...origin } : null,
      anchor: anchor ? { ...anchor } : null,
      manifestation: manifestation ? { ...manifestation } : null,
      windowEndsAt, held,
    }),
    cancel: () => { reset(); },
  };
}
