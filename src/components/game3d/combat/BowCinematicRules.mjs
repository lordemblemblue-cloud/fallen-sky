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
    directionalDisplacementMs: 150, // the spirit's displacement to its side (owner: 120–180 ms)
    // owner: 250–350 ms between the spirits' shots: a manifestation shot comes no sooner than this after the one before
    // (manifestation.applyRapidFire); outside a manifestation the bow's own 0.2 s cooldown rules as before
    rapidFireIntervalMs: 300,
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
    // shots in the standard attack sequence; completing them returns and plays the finishing attack (owner 2026-11-28:
    // "3 shots"). null: no sequence completes.
    standardLength: 3,
    // how far a spirit appears (owner 2026-11-28: "About 3.5 m", the blink dodge's distance). null: no displacement.
    displacementMeters: 3.5,
  }),
  // The spirit manifestation (owner 2026-11-28, docs/game3d/BOW_SPIRIT_20261128.md). The owner settled its places on
  // 2026-11-29 (MI-FS-BOW-04 a-c, all as built).
  manifestation: Object.freeze({
    // the whole spirit attack (PvE, on foot); off: the camera's sequence alone, as before it existed
    enabled: true,
    // what the 3.5 m ring circles (owner: "From me (Recommended)"): the ring around the hero, its sides taken from the
    // line to the target; 'target': a ring around the target itself
    around: 'hero',
    // shot by shot, the side the spirit takes, in degrees from the line toward the target (+ to its left): left, right,
    // ahead (owner: "Ahead of me (Recommended)", "The third spirit stands in front of you, so it stays in view"). 180
    // (straight back) is one value away, but 3.5 m behind the hero is where the shoulder camera stands.
    bearingsDeg: Object.freeze([90, -90, 0]),
    // no lock-on and nothing under the reticle: the ring turns to where the reticle points and the arrows fly to its aim
    // point (owner: "Ring toward crosshair (Recommended)")
    noTarget: 'aim',
    // the next spirit's shot no sooner than timing.rapidFireIntervalMs after the one before
    applyRapidFire: true,
    // owner: "All spirits fire at once" ("Every spirit reappears around you and they all release together")
    finisher: 'volley',
  }),
  // The basic combo moves the hero (owner, 2026-11-29; docs/game3d/BOW_SPIRIT_20261128.md "The hop combo"). Each shot
  // is a hop of about 3.5 m around the enemy, rising "like you climbing up a ladder backwards", and "spirit versions of
  // you appear along the way and shoot too" ("Me and my spirits"); the camera follows the hero. For this combo it
  // replaces the revision spec's anchored camera and the return to the original combo position. A hop travels in
  // timing.directionalDisplacementMs. Off: the spirit manifestation of 2026-11-28 (the hero stays, a spirit shoots
  // from a new side). The owner answered MI-FS-BOW-06 on 2026-11-29; only the spin's time is a default.
  hop: Object.freeze({
    enabled: true,
    // "about 3.5 m steps from you" (the blink dodge's distance)
    distanceMeters: 3.5,
    // hop by hop, its direction in degrees from the line toward the target (+ to its left): back, up-right, up-left
    // (owner: "Back, up-right, up-left (Recommended)", "climbing like a ladder backwards")
    bearingsDeg: Object.freeze([180, -90, 90]),
    // Owner correction 2026-11-29: firing must never launch or relaunch the player.
    // Retain the legacy tuning field for compatibility, but always resolve it to zero.
    riseMeters: 0,
    // a spirit stays where each hop started and looses its arrow with the hero's (owner: "Spirits shoot too
    // (Recommended)": 2 arrows per click, each a normal arrow's damage)
    spiritsAlongTheWay: true,
    // the last hop of the standard sequence turns the body once around (owner: "Spin on the last hop", "One full body
    // spin during the final hop, before the finisher"), toward the side that hop travels: up-left turns left, seen from
    // above counter-clockwise (the hub's default; a straight hop turns left). Negative: against it. 0: no spin
    spinDeg: 360,
    // the spin's time: the rapid-fire interval, so it ends about as the finisher begins (default; the owner gave none)
    spinMs: 300,
    // the studio's clips (weapons/weaponComboClips.js, made for both bodies on 2026-11-29 at the hub's request): in the
    // air a hop plays its side's hop, then its shot in the air; the last hop, turning a full turn left, plays the spin
    // shot instead of the turn above (its arrow leaves at the end of the turn). Off, or a body without them: the quick
    // shot and the turn above, as before the clips
    clips: true,
    // when a hop's shot in the air begins, in milliseconds into the hop (at normal attack speed): the quick shot's release
    // frame, so each hop's arrow leaves when it did in the build the owner approved (bowQuick hit 0.2 s; a default)
    releaseAfterMs: 200,
  }),
});
const AROUND = new Set(['hero', 'target']);
const NO_TARGET = new Set(['aim']);
const FINISHERS = new Set(['volley']);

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
// older bowCombo1-3 stays retired). The owner defined it on 2026-11-28 ("attack, vanish, create the virtual effect to
// have a spiritual version of yourself appear left, right, backwards, forward") and answered four questions; a slot
// still null is a gap (bowManifestationGaps). docs/game3d/BOW_CINEMATIC_20261128.md MI-FS-BOW-01 (question numbers),
// docs/game3d/BOW_SPIRIT_20261128.md.
export const BOW_MANIFESTATION_SPEC = Object.freeze({
  form: 'spirit-self', // Q1: "a spiritual version of yourself", a Jade spirit of the hero's own body
  placements: 'around-target', // Q3: "Around the target", a new side each shot (manifestation.around, bearingsDeg)
  // Q4: when a manifestation is aerial, and how it gets there. Owner, 2026-11-29: the hops rise "like you climbing up
  // a ladder backwards" (upper right, upper left), and the bow shoots in the air, hovering too (hop.riseMeters)
  aerial: 'rising-hops',
  finisher: 'volley', // Q5: "All spirits fire at once": every spirit reappears around the hero and they release together
  // Q6: what the displacement moves. 2026-11-28 (the hub's reading of the revision spec): the spirit only. Owner,
  // 2026-11-29, asked who moves: "Me and my spirits" ("You move around and up the enemy, and spirit versions of you
  // appear along the way and shoot too"): the hero hops with the one hitbox (hop.enabled)
  displaces: 'hero-and-spirits',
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
  out.manifestation = resolveManifestation(source.manifestation, base.manifestation || BOW_CINEMATIC.manifestation);
  out.hop = resolveHop(source.hop, base.hop || BOW_CINEMATIC.hop);
  return Object.freeze(out);
}

// The hop section: switches stay booleans, distances finite and >= 0, the bearings a list of finite degrees.
function resolveHop(given, base) {
  const merged = { ...base };
  const g = given && typeof given === 'object' ? given : {};
  merged.riseMeters = 0; // old tuning overrides must not restore attack-driven ascent
  for (const key of ['enabled', 'spiritsAlongTheWay', 'clips', 'visualHop', 'spiritAvatar']) if (typeof g[key] === 'boolean') merged[key] = g[key];
  for (const key of ['distanceMeters', 'spinMs', 'spinDeg', 'releaseAfterMs']) {
    const number = Number(g[key]);
    // the spin's degrees may be negative (a turn toward the right); every other value is >= 0
    if (g[key] !== null && g[key] !== '' && g[key] !== undefined && Number.isFinite(number) && (number >= 0 || key === 'spinDeg'))
      merged[key] = number;
  }
  if (Array.isArray(g.bearingsDeg) && g.bearingsDeg.length && g.bearingsDeg.every((d) => Number.isFinite(Number(d))))
    merged.bearingsDeg = Object.freeze(g.bearingsDeg.map(Number));
  return Object.freeze(merged);
}

// The manifestation section: switches stay booleans, choices stay within their sets, the bearings a list of finite
// degrees (at least one). Anything else keeps the table's value.
function resolveManifestation(given, base) {
  const merged = { ...base };
  const g = given && typeof given === 'object' ? given : {};
  for (const key of ['enabled', 'applyRapidFire']) if (typeof g[key] === 'boolean') merged[key] = g[key];
  if (AROUND.has(g.around)) merged.around = g.around;
  if (NO_TARGET.has(g.noTarget)) merged.noTarget = g.noTarget;
  if (FINISHERS.has(g.finisher)) merged.finisher = g.finisher;
  if (Array.isArray(g.bearingsDeg) && g.bearingsDeg.length && g.bearingsDeg.every((d) => Number.isFinite(Number(d))))
    merged.bearingsDeg = Object.freeze(g.bearingsDeg.map(Number));
  return Object.freeze(merged);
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
 *   shot(nowMs, { position })      a basic bow shot begins (before its arrow): the first begins a sequence at the
 *                                  player's physical spot (the original combo position), each further one advances to
 *                                  the next manifestation; the sequence holds until that shot's arrow is loosed.
 *   release(nowMs, { position })   a basic arrow was loosed (never a skill's): it opens the continuation window, and the
 *                                  standard sequence completes on its last arrow. Without a shot() before it (the
 *                                  camera's sequence alone), it begins and advances as shot() does.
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
  let released = 0; // arrows loosed in this sequence: the standard sequence completes on its last one
  let pendingShots = 0; // shots begun (shot()) whose arrow is not loosed yet
  let pendingUntil = -Infinity; // a pending shot whose arrow never comes (cut short) stops holding the sequence here

  const reset = () => {
    phase = 'idle'; index = -1; manifestation = null; windowEndsAt = -Infinity; held = false;
    returnEndsAt = -Infinity; finisherPending = false; pendingDodgeAt = null;
    released = 0; pendingShots = 0; pendingUntil = -Infinity;
  };
  const begin = (spot, events) => {
    reset();
    phase = 'active';
    index = 0;
    origin = spot;
    anchor = spot;
    events.push({ type: 'begin', index, origin: spot ? { ...spot } : null });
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

  // A basic bow shot begins (the spirit manifestation places its spirit now, before the arrow): the first one begins a
  // sequence at `position` (the original combo position), each further one advances to the next manifestation. Until
  // its arrow is loosed the sequence holds.
  const shot = (nowMs, { position = null } = {}) => {
    const cfg = config();
    if (!cfg.enabled || !Number.isFinite(nowMs)) return [];
    const events = [];
    if (phase === 'returning' && finisherPending) return events; // the finisher's return is under way
    const spot = copyPoint(position);
    if (phase === 'active') {
      index += 1;
      events.push({ type: 'advance', index });
    } else {
      begin(spot, events);
    }
    if (spot) anchor = spot;
    pendingShots += 1;
    pendingUntil = nowMs + cfg.timing.continuationWindowMs;
    windowEndsAt = Math.max(windowEndsAt, pendingUntil);
    return events;
  };

  const release = (nowMs, { position = null } = {}) => {
    const cfg = config();
    if (!cfg.enabled || !Number.isFinite(nowMs)) return [];
    const events = [];
    if (phase === 'returning' && finisherPending) return events; // the finisher's return is under way (doc, Q3)
    const spot = copyPoint(position);
    if (phase === 'active' && pendingShots > 0) {
      pendingShots -= 1; // the arrow of a shot already counted by shot(): the window only
    } else if (phase === 'active') {
      index += 1;
      events.push({ type: 'advance', index });
    } else {
      begin(spot, events);
    }
    if (spot) anchor = spot;
    released += 1;
    windowEndsAt = nowMs + cfg.timing.continuationWindowMs;
    held = false;
    const length = cfg.sequence.standardLength;
    if (Number.isInteger(length) && length > 0 && released >= length) {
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
      if (pendingShots > 0 && nowMs > pendingUntil) pendingShots = 0; // a shot cut short: its arrow never came
      held = pendingShots > 0 || (Number.isFinite(attackHeldSince) && attackHeldSince <= windowEndsAt);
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
    shot,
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
      windowEndsAt, held, released, pendingShots, finisherPending,
    }),
    cancel: () => { reset(); },
  };
}
