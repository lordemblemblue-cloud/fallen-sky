// The bow's combo in the world (owner 2026-11-28 and 2026-11-29; docs/game3d/BOW_SPIRIT_20261128.md). It connects:
//   the sequence      combat/BowCinematicRules.mjs, through the camera's facade (player/bowCinematicCamera.mjs)
//   the places        combat/bowHopCombo.mjs (the hero's hops) and combat/bowManifestation.mjs (the spirits), checked
//                     against the hero's own collision and the enemies' bodies
//   the spirits       vfx/Game3DBowSpiritVfx.mjs, the blink dodge's afterimage and trail (vfx/Game3DBlinkDodgeVfx.mjs),
//                     the Jade flick of the ink effects (vfx/sumiInk)
//
// Two modes (BOW_CINEMATIC.hop.enabled):
//   the hop combo (owner, 2026-11-29: "Me and my spirits")   each basic shot is a hop of the hero, about 3.5 m around
//       the enemy horizontally; normal jump physics owns altitude, without any attack-driven launch; a spirit stays
//       where the hop started and looses its arrow with the hero's; the last hop spins the body once around; the
//       camera follows the hero; after the last arrow every spirit reappears around the hero and they release
//       together. Nothing returns anywhere.
//   the spirit manifestation (2026-11-28)   the hero stays: the body vanishes, a spirit on a new side looses the arrow,
//       the hero returns at the end; the camera stays anchored at the body's spot.
//
// GameWorld3D calls it from a few places:
//   planShot({ nowMs, target, aimPoint, aimDirection })   a basic bow shot is about to be processed (PvE): null for a
//       plain arrow, else { index, hop, spot, to, face, origin }. hop: the hero's arrow leaves from the hero, and a
//       spirit's from `spot` (null: no spirit). Not hop: the one arrow leaves from the spirit at `spot`. A hop also
//       names `clip`, the studio's clip for the controller (HandleCombat's bowHop; null: the plain shot), and `releaseAt`.
//   stepHop(dt)              every frame in the movement step: null, else { x, y, z, lifted, done } (lifted: the jump
//                            physics owns the height, so set x and z only)
//   hopping()                a hop is in flight: input movement waits
//   setVolley(fn)            that shot's strike: fn(origin) looses one more arrow from `origin` through the same authority
//   arrowLoosed({ from, toward, spirit })   an arrow left `from`; spirit: a spirit loosed it (its Jade flick there)
//   ownsInk(cue)             true while the body is unseen (the 2026-11-28 mode): its flick is drawn at the spirit
//   update(nowMs, dt)        every frame, after the camera's sequence update
//   cancelForDodge()         the controller's dodge hook (see below)
//   hidesModel()             the body has vanished into its spirit (the 2026-11-28 mode only)
//   cancel(reason)           a death, a teardown, a weapon change: everything ends where the hero stands
//
// One combat entity, the hero's body, with its one hitbox. A spirit never has one and grants no invulnerability. In the
// hop combo the hero's own hops move the body; every hop is the hero's own collision walked toward its end.
import { BOW_CINEMATIC } from '../combat/BowCinematicRules.mjs';
import { manifestationSpot, finisherSpots, validateSpiritSpot, groundDirection } from '../combat/bowManifestation.mjs';
import { planBowDance, validateBowDancePath, createBowHopFlight, bowHopClip, BOW_HOP_CLIPS } from '../combat/bowHopCombo.mjs';
import { planBlinkDestination, BLINK_DODGE } from './game3dBlinkDodge.mjs';
import { enemyBodyRadius, resolveClearSpot, clearOfBodies } from '../combat/phantomBlade/phantomBladePositioning.mjs';

// the shots whose release looses an arrow (the hop combo's shot in the air and its spin shot included)
const BOW_RELEASE_CUES = new Set(['bowQuick', 'bowRelease', BOW_HOP_CLIPS.shot, BOW_HOP_CLIPS.spin]);
const AIRBORNE_ABOVE = 0.1; // metres above the ground under the hero that count as in the air
const point = (p) => (p ? { x: p.x, y: p.y, z: p.z } : null);
const alive = (enemy) => !!enemy?.alive && !enemy.dying && !enemy.defeated && enemy.group?.visible !== false
  && !!enemy.group?.position;

export function createBowManifestationRuntime({
  getModel,
  cinematic, // the camera's facade: shot, release, frame, setManifestation, onSequenceEvent, config
  spirits = null, // vfx/Game3DBowSpiritVfx.mjs (null: no spirits drawn, the rules still apply)
  blinkVfx = null, // the blink dodge's effects: afterimage (the vanish) and trail (a displacement)
  ink = null, // the ink effects: flickAt
  stepTo = null, // the hero's own collision probe (GameWorld3D blinkStepTo)
  getEnemies = () => [],
  getController = () => null,
  isSpiritAvatarEnabled = () => true,
  isEnabled = () => true, // false in a duel, riding, swimming, gliding, without a bow
  // (state) -> true when the hero's body has that combo clip (the studio's hop clips, combat/bowHopCombo.mjs bowHopClip);
  // without it the hops play the plain shot and the turn is the code's own
  hasClip = null,
  maxStepUp = BLINK_DODGE.maxStepUp,
  maxStepDown = BLINK_DODGE.maxStepDown,
} = {}) {
  const config = () => cinematic?.config?.() || BOW_CINEMATIC;
  const ms = (key) => Math.max(0, Number(config().timing[key]) || 0);
  const hop = createBowHopFlight();
  let hidden = false; // the body has vanished (the 2026-11-28 mode)
  let origin = null; // where the sequence began
  let current = null; // the active spirit: { slot, spot, face }
  let lastFace = null; // the point the last spirit faced (the finisher's spirits face it too)
  let volley = null; // the latest shot's strike
  let showAt = null; // the body shows again at this time (the 2026-11-28 return)
  let finisher = null; // { fireAt, endAt, spots, fired }
  let hopMode = false; // the running sequence is a hop combo
  // The last hop's body spin (owner: "Spin on the last hop"): { startMs, ms, deg, base, applied }. The world's facing
  // step turns the body toward the aim every frame (a slerp), so the spin is laid on after it (update) and taken off
  // before the next one (stepHop): the facing never sees it, and a whole turn ends where it began.
  let spin = null;
  let avatar = null; // local visual proxy, never a physics actor
  let lastClip = null; // the studio's clip the latest hop played (null: the plain shot)
  const unspin = () => {
    if (!spin?.applied) return;
    getModel?.()?.quaternion?.copy(spin.base);
    spin.applied = false;
  };
  const applySpin = (nowMs) => {
    if (!spin) return;
    const model = getModel?.();
    const u = spin.ms > 0 ? Math.min(1, Math.max(0, (nowMs - spin.startMs) / spin.ms)) : 1;
    if (!model || u >= 1) { spin = null; return; }
    spin.base = spin.base ? spin.base.copy(model.quaternion) : model.quaternion.clone();
    model.rotateY((spin.deg * Math.PI / 180) * u * u * (3 - 2 * u)); // eased: it gathers, whirls and settles
    spin.applied = true;
  };

  const bodies = () => (getEnemies() || []).filter(alive).map((e) => ({ id: e.id, x: e.group.position.x,
    z: e.group.position.z, radius: enemyBodyRadius(e) }));
  // the ground under a point: the probe asked for no move
  const groundUnder = (p) => {
    if (!stepTo || !p) return null;
    const got = stepTo({ x: p.x, y: p.y, z: p.z }, { x: p.x, z: p.z });
    return got && Number.isFinite(got.y) ? got.y : null;
  };
  const sweep = stepTo ? (from, dir, distance) => planBlinkDestination({ from, dir, distance, stepTo, maxStepUp, maxStepDown })
    : null;
  const clear = stepTo ? (p) => resolveClearSpot({ p, bodies: bodies(), stepTo }) : null;
  // A displacement checked with the blink's own rules (walls, the map's edge, ledges), walked on the ground under
  // `from` even when the hero is in the air there (from the air the first step would read as a ledge).
  const validated = (from, desired) => {
    const ground = groundUnder(from);
    const base = ground === null ? from : { x: from.x, y: ground, z: from.z };
    return validateSpiritSpot({ origin: base, desired, sweep, clear });
  };
  // Only a body this runtime hid is shown again: ending a sequence (a dodge's finishAll, the finisher) never makes visible
  // a body something else hides, such as the blink's vanish one frame into a dodge.
  const setHidden = (value) => {
    const wasHidden = hidden;
    hidden = !!value;
    const model = getModel?.();
    if (model && (hidden || wasHidden)) model.visible = !hidden;
  };
  const endAvatar = (seconds = 0) => {
    if (!avatar) return;
    avatar = null;
    spirits?.endAvatar?.(seconds);
    setHidden(false);
  };
  const finishAll = () => {
    endAvatar();
    spirits?.hideAll?.();
    current = null;
    finisher = null;
    showAt = null;
    hop.cancel();
    unspin();
    spin = null;
    setHidden(false);
  };

  const onEvent = (event, nowMs) => {
    if (event.type === 'begin') origin = point(event.origin);
    else if (event.type === 'dissolve') {
      if (current) spirits?.dissolve?.(current.slot, ms('spiritualDisappearanceMs') / 1000);
    } else if (event.type === 'return') {
      // the 2026-11-28 mode: the hero comes back from the spirit to the original combo position. The hop combo
      // returns nowhere: the hero is where their hops took them.
      if (!hopMode && current && origin) blinkVfx?.trail?.({ from: current.spot, to: origin, seconds: ms('returnDisplacementMs') / 1000 });
      if (!hopMode && hidden) showAt = nowMs + ms('returnDisplacementMs');
      current = null;
    } else if (event.type === 'finisher') {
      startFinisher(nowMs);
    } else if (event.type === 'end' && event.reason === 'stopped') {
      endAvatar(ms('spiritualDisappearanceMs') / 1000);
    } else if (event.type === 'end' && (event.reason === 'interrupted' || event.reason === 'dodge')) {
      finishAll();
    }
  };
  const unsubscribe = cinematic?.onSequenceEvent?.(onEvent) || (() => {});

  // The finisher: every spirit reappears around the hero (owner: "around you") in the last arrow's release pose, and
  // once they have appeared they all loose together, each arrow through the same authority as a basic one. Around a
  // hero in the air (the hop combo climbs) the spirits float at the hero's height.
  const startFinisher = (nowMs) => {
    const model = getModel?.();
    if (!model || !volley || config().manifestation.finisher !== 'volley') { finishAll(); return; }
    const from = hopMode ? point(model.position) : (origin || point(model.position));
    const ground = groundUnder(from);
    const aloft = hopMode && ground !== null && from.y - ground > AIRBORNE_ABOVE;
    const ring = finisherSpots({ origin: from, target: lastFace, config: config() });
    const spots = ring.map((plan) => {
      const spot = validated(from, plan.desired);
      return { ...spot, y: aloft ? from.y : spot.y, face: plan.face };
    });
    // Keep the replacement through the final volley; only the legacy mode rematerializes here.
    if (!avatar) setHidden(false);
    showAt = null;
    spots.forEach((s, i) => spirits?.show?.(i, { at: s, face: s.face, travel: groundDirection(from, s),
      seconds: ms('directionalDisplacementMs') / 1000, pose: 'captured' }));
    finisher = { fireAt: nowMs + ms('directionalDisplacementMs'), endAt: Infinity, spots, fired: false };
  };

  // The hop combo's shot: the hero hops, a spirit stays where they took off.
  const planHop = ({ nowMs, target, aimPoint, aimDirection, steer, starts, index, cfg, model }) => {
    const from = point(model.position);
    const ground = groundUnder(from);
    const base = ground === null ? from : { ...from, y: ground };
    const plan = planBowDance({ origin: from, target, aimPoint, aimDirection, steer, index, config: cfg });
    const occupied = bodies();
    const path = validateBowDancePath({ from: base, plan, sweep, clear: (p) => clearOfBodies(p, occupied) });
    // Zero travel is a presentation-only combo: preserve exact physical XYZ, including on slopes or in an existing jump.
    const stationary = Number(cfg.hop.distanceMeters) === 0;
    const land = stationary ? from : path.end;
    cinematic.shot(nowMs, from);
    cinematic.setManifestation(null); // the camera follows the hero: no lean toward a spirit
    if (starts) origin = from;
    const airborne = !!getController?.()?.getAirState?.()?.airborne || (ground !== null && from.y - ground > AIRBORNE_ABOVE);
    // Owner correction: the attack is a directional displacement, not a jump.
    // Never call the jump launch hook, even with stale tuning. An existing jump/hover retains its own physics.
    const seconds = ms('directionalDisplacementMs') / 1000;
    const to = { x: land.x, y: land.y, z: land.z };
    // In the air the jump physics keeps ownership of height; a ground step follows validated terrain.
    if (stationary) hop.cancel();
    else hop.start({ from, to, path: path.points, seconds, lifted: airborne });
    const trailEnd = { x: to.x, y: airborne ? from.y : to.y, z: to.z };
    // Spirit-only presentation: when stationary, walk a separate collision-checked visual path.
    // Dance mode follows the existing physical path. Neither mode creates an actor or a new hit.
    let visual = null;
    if (cfg.hop.spiritAvatar === true && isSpiritAvatarEnabled() && (avatar || model.visible !== false)) {
      const visualFrom = stationary && avatar ? point(avatar.at) : from;
      if (spirits?.showAvatar?.({ at: visualFrom, seconds: ms('spiritualDisappearanceMs') / 1000 })) {
        const entering = !avatar;
        if (entering) blinkVfx?.afterimage?.({ source: model, at: from, toward: visualFrom });
        const flight = createBowHopFlight();
        let visualTo = trailEnd;
        if (stationary) {
          const visualCfg = { ...cfg, hop: { ...cfg.hop, distanceMeters: BOW_CINEMATIC.hop.distanceMeters } };
          const visualPlan = planBowDance({ origin: visualFrom, target, aimPoint, aimDirection, steer, index, config: visualCfg });
          const floor = groundUnder(visualFrom);
          const visualBase = floor === null ? visualFrom : { ...visualFrom, y: floor };
          const visualPath = validateBowDancePath({ from: visualBase, plan: visualPlan, sweep, clear: p => clearOfBodies(p, occupied) });
          visualTo = { ...visualPath.end };
          if (airborne) visualTo.y = from.y;
          const visualPoints = airborne ? visualPath.points.map(p => ({ ...p, y: from.y })) : visualPath.points;
          flight.start({ from: visualFrom, to: visualTo, path: visualPoints, seconds });
          if (visualPath.travelled > 1e-6) blinkVfx?.trail?.({ from: visualFrom, to: visualTo, seconds });
        }
        visual = { at: point(visualFrom), flight, stationary, face: plan.face };
        avatar = visual;
        setHidden(true);
      } else endAvatar(); // never hide the real model if the replacement is unavailable
    } else endAvatar();
    if (path.travelled > 1e-6) {
      blinkVfx?.afterimage?.({ source: model, at: from, toward: trailEnd });
      blinkVfx?.trail?.({ from, to: trailEnd, seconds });
    }
    let spirit = null;
    if (cfg.hop.spiritsAlongTheWay) {
      if (current) spirits?.dissolve?.(current.slot, ms('spiritualDisappearanceMs') / 1000);
      const slot = index % Math.max(1, cfg.sequence.standardLength || 1);
      // the spirit that stays where this hop started, in the hero's live pose: it draws and looses with them
      const departure = visual ? visual.at : from;
      spirits?.show?.(slot, { at: departure, face: plan.face, travel: groundDirection(departure, to), seconds, pose: 'live' });
      spirit = { slot, spot: { ...departure }, face: plan.face };
    }
    current = spirit;
    lastFace = plan.face;
    // the last hop of the standard sequence spins the body once around, before the finisher
    const length = Math.trunc(Number(cfg.sequence.standardLength) || 0); // null: an open sequence has no last hop
    const last = length > 0 && index === length - 1;
    // toward the side this hop travels (+90 left, -90 right; a straight hop turns left); a negative spinDeg turns against it
    const spinDeg = (Number(cfg.hop.spinDeg) || 0) * (Math.sign(Number(plan.spinBearing) || 0) || 1);
    // the studio's clips (combat/bowHopCombo.mjs bowHopClip): the hop of its side, then its shot in the air; the spin shot
    // turns the body itself, so the code's own turn stays off then
    const clip = bowHopClip({ bearingDeg: plan.bearingDeg, spinDeg: last ? spinDeg : 0, aloft: airborne || cfg.hop.visualHop === true || stationary,
      hasClip: typeof hasClip === 'function' ? hasClip : () => false, config: cfg });
    const spinShot = clip === BOW_HOP_CLIPS.spin;
    if (last && spinDeg !== 0 && !spinShot) { unspin(); spin = { startMs: nowMs, ms: Math.max(0, Number(cfg.hop.spinMs) || 0), deg: spinDeg, base: null, applied: false }; }
    lastClip = clip;
    return { index, hop: true, spot: spirit ? { ...spirit.spot } : null, to, face: plan.face, origin: from,
      blocked: path.blocked ?? null, curved: plan.curved, controlled: plan.controlled, spins: last && spinDeg !== 0, clip,
      avatarOrigin: visual ? () => avatar ? point(visual.stationary ? visual.at : getModel?.()?.position) : null : null,
      // when the hop's shot in the air begins (clip seconds at normal speed); the spin shot looses at its own frame
      releaseAt: clip && !spinShot ? Math.max(0, Number(cfg.hop.releaseAfterMs) || 0) / 1000 : null };
  };

  // The 2026-11-28 mode's shot: the hero stays, the body vanishes, a spirit on a new side looses the arrow.
  const planSpirit = ({ nowMs, target, aimPoint, aimDirection, starts, index, cfg, model, frame }) => {
    const from = starts ? point(model.position) : (frame.origin || point(model.position));
    const plan = manifestationSpot({ origin: from, target, aimPoint, aimDirection, index, config: cfg });
    const spot = validated(from, plan.desired);
    cinematic.shot(nowMs, from);
    cinematic.setManifestation(spot); // the camera leans toward it, never away from the original combo position
    const displacement = ms('directionalDisplacementMs') / 1000;
    if (starts) {
      origin = from;
      // the body vanishes into ink where it stands (the blink's afterimage, drawn toward the spirit)
      blinkVfx?.afterimage?.({ source: model, at: from, toward: spot });
      setHidden(true);
    } else if (current) {
      spirits?.dissolve?.(current.slot, ms('spiritualDisappearanceMs') / 1000);
    }
    showAt = null;
    blinkVfx?.trail?.({ from: current?.spot || from, to: spot, seconds: displacement }); // the directional displacement
    const slot = index % Math.max(1, cfg.sequence.standardLength || 1);
    spirits?.show?.(slot, { at: spot, face: plan.face, travel: groundDirection(from, spot), seconds: displacement, pose: 'live' });
    current = { slot, spot: { x: spot.x, y: spot.y, z: spot.z }, face: plan.face };
    lastFace = plan.face;
    return { index, hop: false, spot: current.spot, face: plan.face, origin: from };
  };

  const planShot = ({ nowMs, target = null, aimPoint = null, aimDirection = null, steer = null } = {}) => {
    const cfg = config();
    const model = getModel?.();
    if (!cfg.enabled || !cfg.manifestation.enabled || !model || !cinematic || !isEnabled()) return null;
    const frame = cinematic.frame();
    if (finisher || (frame.phase === 'returning' && frame.finisherPending)) return null; // the finisher: a plain arrow
    const starts = !frame.active;
    const index = starts ? 0 : frame.index + 1;
    if (starts) hopMode = !!cfg.hop?.enabled;
    const args = { nowMs, target, aimPoint, aimDirection, steer, starts, index, cfg, model, frame };
    return hopMode ? planHop(args) : planSpirit(args);
  };

  const arrowLoosed = ({ from, toward, spirit = true, avatarShot = false } = {}) => {
    spirits?.capturePose?.(); // the finisher's spirits take this release pose
    if (!spirit && !avatarShot) return; // the hero's ordinary arrow uses its usual ink
    const dir = from && toward ? { x: toward.x - from.x, y: (toward.y ?? from.y) - from.y, z: toward.z - from.z } : null;
    if (from && dir && Math.hypot(dir.x, dir.y, dir.z) > 1e-6)
      ink?.flickAt?.({ weapon: 'bow', origin: { x: from.x, y: from.y + 1.45, z: from.z }, direction: dir });
    // a spirit along the way has shot: it lets go (the finisher's spirits go together, after their volley)
    if (spirit && hopMode && current && from && Math.hypot(from.x - current.spot.x, from.z - current.spot.z) < 1e-3) {
      spirits?.dissolve?.(current.slot, ms('spiritualDisappearanceMs') / 1000);
      current = null;
    }
  };

  const update = (nowMs, dt = 0) => {
    if (avatar && (!isSpiritAvatarEnabled() || !isEnabled())) endAvatar();
    if (showAt !== null && nowMs >= showAt) { showAt = null; setHidden(false); }
    if (hidden) { const model = getModel?.(); if (model) model.visible = false; }
    if (finisher && !finisher.fired && nowMs >= finisher.fireAt) {
      finisher.fired = true;
      for (const s of finisher.spots) {
        try { volley?.(s, s.face); } catch (error) { globalThis.console?.warn('[bow spirits] a finisher arrow failed', error); }
      }
      spirits?.dissolveAll?.(ms('spiritualDisappearanceMs') / 1000);
      finisher.endAt = nowMs + ms('spiritualDisappearanceMs');
    }
    if (finisher && finisher.fired && nowMs >= finisher.endAt) {
      finisher = null;
      endAvatar();
    }
    applySpin(nowMs); // after the world's facing step (see spin)
    if (avatar) {
      const step = avatar.stationary ? avatar.flight.update(dt) : getModel?.()?.position;
      if (step) avatar.at = point(step);
      if (!spirits?.moveAvatar?.(avatar.at, avatar.stationary ? avatar.face : null)) endAvatar();
    }
    spirits?.update?.(dt);
  };

  return {
    planShot,
    // the movement step, before the world's facing step: last frame's spin comes off first
    stepHop: (dt) => { unspin(); return hop.update(dt); },
    hopping: () => hop.isActive(),
    setVolley(fn) { volley = typeof fn === 'function' ? fn : null; },
    arrowLoosed,
    ownsInk: (cue) => hidden && cue?.type === 'hit' && BOW_RELEASE_CUES.has(cue.kind),
    update,
    // The dodge from the combo. The 2026-11-28 mode: the hero materializes at the active spirit's validated spot (never
    // inside a wall or an enemy), the shot under way is cut, and the dodge starts from there. The hop combo: a hop in
    // flight stops where the hero is, the shot is cut, the spirits let go, and the dodge starts from where they are.
    cancelForDodge() {
      const model = getModel?.();
      if (!model) return false;
      if (hopMode) {
        if (!hop.isActive() && !current && !finisher && !avatar) return false;
        getController?.()?.interruptWeaponCombo?.();
        finishAll();
        return true;
      }
      if (!hidden || !current) return false;
      model.position.set(current.spot.x, current.spot.y, current.spot.z);
      getController?.()?.interruptWeaponCombo?.();
      finishAll();
      return true;
    },
    hidesModel: () => hidden,
    // the owner's rapid-fire interval: the shortest time from one combo shot to the next (0: not applied)
    rapidFireCooldownSeconds: () => (config().manifestation.applyRapidFire ? ms('rapidFireIntervalMs') / 1000 : 0),
    cancel() { finishAll(); },
    describe: () => ({ mode: hopMode ? 'hop' : 'spirit', hidden, hopping: hop.isActive(), spinning: !!spin, lastClip, origin, current, avatar: avatar ? { at: point(avatar.at), stationary: avatar.stationary } : null,
      finisher: finisher ? { fired: finisher.fired, spots: finisher.spots.length } : null,
      spirits: spirits?.describe?.() || null }),
    dispose() { unsubscribe(); finishAll(); volley = null; },
  };
}
