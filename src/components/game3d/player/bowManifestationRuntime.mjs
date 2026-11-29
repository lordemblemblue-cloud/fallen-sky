// The bow's spirit manifestation in the world (owner 2026-11-28; docs/game3d/BOW_SPIRIT_20261128.md). It connects:
//   the sequence      combat/BowCinematicRules.mjs, through the camera's facade (player/bowCinematicCamera.mjs)
//   the places        combat/bowManifestation.mjs, checked against the hero's own collision and the enemies' bodies
//   the spirits       vfx/Game3DBowSpiritVfx.mjs, and the body's vanish and return (the blink dodge's afterimage and
//                     trail, vfx/Game3DBlinkDodgeVfx.mjs), the Jade flick of the ink effects (vfx/sumiInk)
// GameWorld3D calls it from a few places:
//
//   planShot({ nowMs, target, aimPoint, aimDirection })   a basic bow shot is about to be processed (PvE, on foot): its
//                                 spirit { index, spot, face, origin }, whose spot the arrow leaves from; null: a plain
//                                 arrow from the body
//   setVolley(fn)                 that shot's strike: fn(origin) looses one more arrow from `origin` through the same
//                                 authority as any basic arrow (the finisher's spirits call it)
//   arrowLoosed({ from, toward }) a spirit's arrow left `from` (its Jade flick there)
//   ownsInk(cue)                  true while the body is unseen: a spirit looses the arrow, so the body's ink is not drawn
//   update(nowMs, dt)             every frame, after the camera's sequence update
//   cancelForDodge()              the controller's dodge hook: the hero materializes at the active spirit's spot, the shot
//                                 is cut, and the dodge then starts from there
//   hidesModel()                  the body has vanished into its spirit: the world must not show it
//   cancel(reason)                a death, a teardown, a weapon change: everything ends, the body shown where it stands
//
// One combat entity: the hero's body. A spirit never moves it and has no hitbox: the body, its one hitbox and what other
// players see stay at the original combo position, and nothing here grants invulnerability. A committed dodge alone
// moves the hero, to a spot their own collision allows, at the dodge's own cost.
import { BOW_CINEMATIC } from '../combat/BowCinematicRules.mjs';
import { manifestationSpot, finisherSpots, validateSpiritSpot, groundDirection } from '../combat/bowManifestation.mjs';
import { planBlinkDestination, BLINK_DODGE } from './game3dBlinkDodge.mjs';
import { enemyBodyRadius, resolveClearSpot } from '../combat/phantomBlade/phantomBladePositioning.mjs';

const BOW_RELEASE_CUES = new Set(['bowQuick', 'bowRelease']);
const point = (p) => (p ? { x: p.x, y: p.y, z: p.z } : null);
const alive = (enemy) => !!enemy?.alive && !enemy.dying && !enemy.defeated && enemy.group?.visible !== false
  && !!enemy.group?.position;

export function createBowManifestationRuntime({
  getModel,
  cinematic, // the camera's facade: shot, release, frame, setManifestation, onSequenceEvent, config
  spirits = null, // vfx/Game3DBowSpiritVfx.mjs (null: no spirits drawn, the rules still apply)
  blinkVfx = null, // the blink dodge's effects: afterimage (the vanish) and trail (the displacement and the return)
  ink = null, // the ink effects: flickAt
  stepTo = null, // the hero's own collision probe (GameWorld3D blinkStepTo)
  getEnemies = () => [],
  getController = () => null,
  isEnabled = () => true, // false in a duel, riding, swimming, gliding, without a bow
  maxStepUp = BLINK_DODGE.maxStepUp,
  maxStepDown = BLINK_DODGE.maxStepDown,
} = {}) {
  const config = () => cinematic?.config?.() || BOW_CINEMATIC;
  const ms = (key) => Math.max(0, Number(config().timing[key]) || 0);
  let hidden = false; // the body has vanished (an active manifestation)
  let origin = null; // the original combo position
  let current = null; // the active spirit: { slot, spot, face }
  let lastFace = null; // the point the last spirit faced (the finisher's spirits face it too)
  let volley = null; // the latest manifestation shot's strike
  let showAt = null; // the body shows again at this time (the return)
  let finisher = null; // { fireAt, endAt, spots, fired }

  const bodies = () => (getEnemies() || []).filter(alive).map((e) => ({ id: e.id, x: e.group.position.x,
    z: e.group.position.z, radius: enemyBodyRadius(e) }));
  const sweep = stepTo ? (from, dir, distance) => planBlinkDestination({ from, dir, distance, stepTo, maxStepUp, maxStepDown })
    : null;
  const clear = stepTo ? (p) => resolveClearSpot({ p, bodies: bodies(), stepTo }) : null;
  const validated = (from, desired) => validateSpiritSpot({ origin: from, desired, sweep, clear });
  const setHidden = (value) => {
    hidden = !!value;
    const model = getModel?.();
    if (model) model.visible = !hidden;
  };
  const finishAll = () => {
    spirits?.hideAll?.();
    current = null;
    finisher = null;
    showAt = null;
    setHidden(false);
  };

  const onEvent = (event, nowMs) => {
    if (event.type === 'begin') origin = point(event.origin);
    else if (event.type === 'dissolve') {
      if (current) spirits?.dissolve?.(current.slot, ms('spiritualDisappearanceMs') / 1000);
    } else if (event.type === 'return') {
      // the hero comes back from the spirit to the original combo position (the return displacement)
      if (current && origin) blinkVfx?.trail?.({ from: current.spot, to: origin, seconds: ms('returnDisplacementMs') / 1000 });
      if (hidden) showAt = nowMs + ms('returnDisplacementMs');
      current = null;
    } else if (event.type === 'finisher') {
      startFinisher(nowMs);
    } else if (event.type === 'end' && (event.reason === 'interrupted' || event.reason === 'dodge')) {
      finishAll();
    }
  };
  const unsubscribe = cinematic?.onSequenceEvent?.(onEvent) || (() => {});

  // The finisher: every spirit reappears around the hero (owner: "around you") in the last arrow's release pose, and
  // once they have appeared they all loose together, each arrow through the same authority as a basic one.
  const startFinisher = (nowMs) => {
    const model = getModel?.();
    if (!model || !volley || config().manifestation.finisher !== 'volley') { finishAll(); return; }
    const from = origin || point(model.position);
    const ring = finisherSpots({ origin: from, target: lastFace, config: config() });
    const spots = ring.map((plan) => ({ ...validated(from, plan.desired), face: plan.face }));
    setHidden(false); // back at the origin: the hero commands the volley
    showAt = null;
    spots.forEach((s, i) => spirits?.show?.(i, { at: s, face: s.face, travel: groundDirection(from, s),
      seconds: ms('directionalDisplacementMs') / 1000, pose: 'captured' }));
    finisher = { fireAt: nowMs + ms('directionalDisplacementMs'), endAt: Infinity, spots, fired: false };
  };

  const planShot = ({ nowMs, target = null, aimPoint = null, aimDirection = null } = {}) => {
    const cfg = config();
    const model = getModel?.();
    if (!cfg.enabled || !cfg.manifestation.enabled || !model || !cinematic || !isEnabled()) return null;
    const frame = cinematic.frame();
    if (finisher || (frame.phase === 'returning' && frame.finisherPending)) return null; // the finisher: a plain arrow
    const starts = !frame.active;
    const from = starts ? point(model.position) : (frame.origin || point(model.position));
    const index = starts ? 0 : frame.index + 1;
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
    return { index, spot: current.spot, face: plan.face, origin: from };
  };

  const arrowLoosed = ({ from, toward } = {}) => {
    spirits?.capturePose?.(); // the finisher's spirits take this release pose
    const dir = from && toward ? { x: toward.x - from.x, y: (toward.y ?? from.y) - from.y, z: toward.z - from.z } : null;
    if (from && dir && Math.hypot(dir.x, dir.y, dir.z) > 1e-6)
      ink?.flickAt?.({ weapon: 'bow', origin: { x: from.x, y: from.y + 1.45, z: from.z }, direction: dir });
  };

  const update = (nowMs, dt = 0) => {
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
    if (finisher && finisher.fired && nowMs >= finisher.endAt) finisher = null;
    spirits?.update?.(dt);
  };

  return {
    planShot,
    setVolley(fn) { volley = typeof fn === 'function' ? fn : null; },
    arrowLoosed,
    ownsInk: (cue) => hidden && cue?.type === 'hit' && BOW_RELEASE_CUES.has(cue.kind),
    update,
    // The dodge from a manifestation: the hero materializes at the active spirit's validated spot (never inside a wall
    // or an enemy) and the shot under way is cut, so the dodge starts at once from there.
    cancelForDodge() {
      const model = getModel?.();
      if (!hidden || !current || !model) return false;
      model.position.set(current.spot.x, current.spot.y, current.spot.z);
      getController?.()?.interruptWeaponCombo?.();
      finishAll();
      return true;
    },
    hidesModel: () => hidden,
    // the owner's rapid-fire interval: the shortest time from one manifestation shot to the next (0: not applied)
    rapidFireCooldownSeconds: () => (config().manifestation.applyRapidFire ? ms('rapidFireIntervalMs') / 1000 : 0),
    cancel() { finishAll(); },
    describe: () => ({ hidden, origin, current, finisher: finisher ? { fired: finisher.fired, spots: finisher.spots.length } : null,
      spirits: spirits?.describe?.() || null }),
    dispose() { unsubscribe(); finishAll(); volley = null; },
  };
}
