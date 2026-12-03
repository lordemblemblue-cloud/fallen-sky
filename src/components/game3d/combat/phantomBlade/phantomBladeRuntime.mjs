// Phantom Blade in the world (owner spec, 2026-11-28): connects the combination (phantomBladeCombo.mjs) and its
// positions (phantomBladePositioning.mjs) to the player controller and the world's collision. GameWorld3D creates one
// per world and calls it from a few places:
//
//   press({ attackSpeed, carry }) a basic dagger left click about to be processed (PvE, stamina already paid):
//                                 { action: 'cut', kind, hitIndex, speed } -> the world swings it as usual;
//                                 { action: 'passage' } -> no swing and no strike: the phantom passes through the enemy
//   started(plan, serial)         the world accepted that press (the swing's serial for a cut)
//   holdsPress()                  a passage is under way: the world keeps the next press until the phantom emerges
//   noteCue(cue)                  the controller's combo cues: a cut's 'hit' opens the continuation window
//   update()                      every frame, after the walk: the passage, the window, the materialization
//   cancelForDodge()              the controller's dodge hook: ends the attack where the hero is, then the dodge starts
//   hidesModel()                  the travelling phantom is unseen: the world must not show the body
//   cancel(reason)                a death, a teardown, a weapon change: ends everything where the hero is
//
// One combat entity: the hero's own model is the phantom. Every validated displacement moves it, so the melee
// authority (pickForwardCombatTargets at each swing's contact frame) strikes from where it now stands, and nothing
// cosmetic ever strikes (§13). The passage grants no invulnerability (it never touches the dodge's).
// Presentation cues (onCue) are for the effects; none of them changes the rules.
import * as THREE from 'three';
import { PHANTOM_BLADE, PHANTOM_FRONTAL_MOVES, fitTimeScale, phantomPackClip } from './phantomBladeConfig.mjs';
import { createPhantomBladeCombo, PASSAGE_PHASES } from './phantomBladeCombo.mjs';
import { enemyBodyRadius, planPassage, passagePoint, resolveClearSpot, yawToward } from './phantomBladePositioning.mjs';

const UP = new THREE.Vector3(0, 1, 0);
const measureBox = new THREE.Box3();
const measureSize = new THREE.Vector3();

// An enemy's body radius from its model, measured once: the mean of the horizontal half extents of its bounds.
export function measureEnemyBodyRadius(enemy) {
  if (!enemy?.group) return null;
  if (Number.isFinite(enemy.phantomBodyRadius)) return enemy.phantomBodyRadius;
  measureBox.setFromObject(enemy.group);
  if (measureBox.isEmpty()) return null;
  measureBox.getSize(measureSize);
  const r = (measureSize.x + measureSize.z) / 4;
  if (!(r > 0) || !Number.isFinite(r)) return null;
  enemy.phantomBodyRadius = r;
  return r;
}

const alive = (enemy) => !!enemy?.alive && !enemy.dying && !enemy.defeated && enemy.group?.visible !== false
  && !!enemy.group?.position;

export function createPhantomBladeRuntime({
  getModel,
  getEnemies = () => [], // every PvE enemy and boss: the bodies the hero must never end inside
  pickTarget = () => null, // the melee authority's choice for a strike from the model now: an enemy or null
  stepTo, // the world's collision probe (phantomBladePositioning.mjs)
  getController = () => null,
  isEnabled = () => true, // false in a duel, mounted, swimming...: the press is not Phantom Blade's
  // true when it is off because another weapon was drawn: a switch mid-combo (weapons/weaponSwitchCombo.mjs) ends the
  // combination but leaves the swing on screen and the combo's count to the next weapon
  switchedAway = () => false,
  onCue = () => {},
  now = () => (globalThis.performance ? globalThis.performance.now() : Date.now()),
  config = PHANTOM_BLADE,
  measure = measureEnemyBodyRadius,
} = {}) {
  const combo = createPhantomBladeCombo({ config });
  const swings = new Set(); // the serials of the cuts this runtime started
  let travel = null; // the passage under way: { plan, target }
  let pendingTarget = null; // the enemy a waiting passage passes through
  let hidden = false;

  const bodyOf = (enemy) => {
    const p = enemy.group.position;
    const measured = measure(enemy);
    return { id: enemy.id, x: p.x, z: p.z,
      radius: enemyBodyRadius(Number.isFinite(measured) ? { phantomBodyRadius: measured } : enemy, config) };
  };
  const bodies = () => (getEnemies() || []).filter(alive).map(bodyOf);
  // A body measured bigger than a body may be (a giant boss) is no passage target: nothing says how to pass it.
  const passable = (enemy) => {
    const measured = measure(enemy);
    return alive(enemy) && !(Number.isFinite(measured) && measured > config.body.maxEnemyRadiusM);
  };
  const facingYaw = (model) => {
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(model.quaternion);
    return Math.atan2(f.x, f.z);
  };
  const planFor = (model, enemy) => planPassage({ from: model.position, facingYaw: facingYaw(model),
    target: bodyOf(enemy), bodies: bodies(), stepTo, config });
  const place = (model, spot) => {
    model.position.x = spot.x;
    model.position.z = spot.z;
    if (Number.isFinite(spot.y)) model.position.y = spot.y;
  };
  const show = (model) => { if (hidden && model) model.visible = true; hidden = false; };
  const emit = (events, extra = {}) => { for (const event of events) onCue({ ...event, ...extra }); };

  // Ends whatever is under way where the hero is now (§2, §9 steps 1-3): a phantom halfway through an enemy comes out
  // at the closest spot clear of every body on or near its own path, never back where the combination began.
  const settle = (reason) => {
    const model = getModel?.();
    const at = now();
    const travelling = !!travel && combo.passagePhase() === PASSAGE_PHASES.TRAVEL;
    let spot = null;
    if (model && travelling) {
      const share = combo.travelShare(at) ?? 0;
      const here = passagePoint(travel.plan, share);
      spot = resolveClearSpot({ p: here, bodies: bodies(), stepTo, along: travel.plan.path, config });
      place(model, spot);
    }
    const result = combo.cancel(at, reason);
    // §13: a phantom that walked into an enemy's body (or its clearance) between cuts materializes clear of it too
    if (model && !spot && result.events.some((event) => event.type === 'materialize')) {
      const clear = resolveClearSpot({ p: model.position, bodies: bodies(), stepTo, config });
      if (clear.moved) { place(model, clear); spot = clear; }
    }
    travel = null;
    pendingTarget = null;
    show(model);
    // (a weapon switch keeps the cut on screen and the chain, unless the phantom was passing through an enemy)
    const keepSwing = (reason === 'weapon-switch' || reason === 'combat-jump') && !travelling;
    if ((result.active || travelling) && !keepSwing) getController()?.interruptWeaponCombo?.();
    emit(result.events, { at: spot || (model ? { x: model.position.x, y: model.position.y, z: model.position.z } : null) });
    return result.active || travelling;
  };

  return {
    // carry: a switch from the bow mid-combo, the steps already played (weapons/weaponSwitchCombo.mjs)
    press({ attackSpeed = 1, carry = null } = {}) {
      const model = getModel?.();
      if (!model || !isEnabled()) return null;
      const at = now();
      const controller = getController();
      // the controller holds one press during a swing; a newer press takes its place (it does not add a second cut)
      const replacesQueued = !!controller?.getComboState?.()?.queued;
      // the passage is planned only where it may happen: the press after the last frontal cut
      const target = combo.nextIsPassage({ at, replacesQueued, carry }) ? pickTarget(model) : null;
      const passage = target && passable(target) ? planFor(model, target) : null;
      const plan = combo.plan({ at, canPass: !!passage?.ok, replacesQueued, carry });
      if (plan.action === 'hold') return plan;
      if (plan.action === 'passage') return { ...plan, target };
      // the studio's own segment for this cut when this body has the whole set (the controller swings a kind only when
      // every one of its states is bound), else the existing hooks
      const pack = phantomPackClip(plan.stage, plan.index);
      const packReady = !!pack && PHANTOM_FRONTAL_MOVES.every((_, i) => controller?.getWeaponComboTiming?.(pack.kind, i));
      const cut = packReady ? { ...plan, ...pack } : plan;
      const timing = controller?.getWeaponComboTiming?.(cut.kind, cut.hitIndex);
      const range = cut.stage === 'rear' ? config.timingMs.rearCut : config.timingMs.frontalCut;
      const fit = timing ? fitTimeScale(timing.cancel, range) : 1;
      return { ...cut, speed: Math.max(0.05, Number(attackSpeed) || 1) * fit };
    },
    started(plan, serial = null) {
      if (!plan || plan.action === 'hold') return;
      const at = now();
      emit(combo.commit(plan, at));
      if (plan.action === 'cut' && serial !== null && serial !== undefined) {
        swings.add(serial);
        while (swings.size > 8) swings.delete(swings.values().next().value);
      }
      if (plan.action === 'passage') {
        pendingTarget = plan.target || null;
        onCue({ type: 'passage-pending', targetId: pendingTarget?.id ?? null });
      }
    },
    holdsPress: () => !!combo.passagePhase(),
    noteCue(cue) {
      if (cue?.type !== 'hit' || !swings.has(cue.serial)) return;
      swings.delete(cue.serial);
      emit(combo.noteEvent(now()));
    },
    update() {
      const model = getModel?.();
      const at = now();
      if (combo.isActive() && (!model || !isEnabled())) { settle(model && switchedAway() ? 'weapon-switch' : 'cancel'); return; }
      if (!model) return;
      const controller = getController();
      if (combo.passagePhase() === PASSAGE_PHASES.WAITING) {
        // the passage starts once the cut on screen reaches its cancel point (§9: each segment its own)
        const swing = controller?.getComboState?.();
        if (!swing || (swing.time >= swing.cancel && !swing.queued)) {
          // planned again from where everyone is now: the enemy may have moved since the press (§13)
          const plan = pendingTarget && passable(pendingTarget) ? planFor(model, pendingTarget) : null;
          if (plan?.ok) {
            combo.beginDissolve(at);
            travel = { plan, target: pendingTarget };
            controller?.interruptWeaponCombo?.();
            onCue({ type: 'dissolve', from: plan.from, to: plan.to, targetId: plan.targetId });
          } else {
            combo.refusePassage();
            onCue({ type: 'passage-refused', reason: plan?.reason || 'no-target' });
          }
          pendingTarget = null;
        }
      }
      const events = combo.update(at);
      for (const event of events) {
        if (event.type === 'travel') {
          hidden = true;
          model.visible = false;
          onCue({ ...event, from: travel?.plan.from, to: travel?.plan.to });
        } else if (event.type === 'emerge') {
          // §4, §13: out behind the enemy, as planned or, if bodies moved meanwhile, the closest spot clear of them
          const plan = travel?.plan;
          if (plan) {
            const spot = resolveClearSpot({ p: plan.to, bodies: bodies(), stepTo, along: plan.path, config });
            place(model, spot);
            const target = travel.target;
            if (alive(target)) model.quaternion.setFromAxisAngle(UP, yawToward(model.position, target.group.position));
          }
          travel = null;
          show(model);
          onCue({ ...event, at: { x: model.position.x, y: model.position.y, z: model.position.z } });
        } else if (event.type === 'materialize') {
          // §13: never materialize inside an enemy that walked into the phantom
          const spot = resolveClearSpot({ p: model.position, bodies: bodies(), stepTo, config });
          if (spot.moved) place(model, spot);
          onCue({ ...event, at: { x: model.position.x, y: model.position.y, z: model.position.z } });
        } else {
          if (event.type === 'expired') pendingTarget = null;
          onCue(event);
        }
      }
      if (travel && combo.passagePhase() === PASSAGE_PHASES.TRAVEL) {
        place(model, passagePoint(travel.plan, combo.travelShare(at) ?? 0));
        if (hidden) model.visible = false;
      }
    },
    // The controller's dodge hook (§9): cancel the rest of the attack, resolve where the hero is, materialize them; the
    // dodge then starts from there with its own stamina, invulnerability and lock, unchanged.
    cancelForDodge: () => settle('dodge'),
    // A jump ends a grounded cut chain after its hit, never a live passage.
    cancelForJump: () => { if (combo.passagePhase() === PASSAGE_PHASES.TRAVEL || hidden) return false; settle('combat-jump'); return true; },
    cancel: (reason = 'cancel') => settle(reason),
    hidesModel: () => hidden,
    isTravelling: () => combo.passagePhase() === PASSAGE_PHASES.TRAVEL,
    isActive: () => combo.isActive(),
    getState: () => ({ ...combo.getState(), hidden, travelling: !!travel }),
    dispose() { if (combo.isActive()) settle('cancel'); swings.clear(); },
  };
}
