export class CoreAnimationController {
  constructor({ legacyController, unrealMontagePlayer = null, montageCatalog = null }) {
    this.legacy = legacyController;
    this.unrealMontagePlayer = unrealMontagePlayer;
    this.montageCatalog = montageCatalog;
    this.currentBase = null;
    this.currentMontage = null;
    this.queueList = [];
    this.locked = false;
  }

  play(name, options = {}) {
    if (!name || this.currentBase === name) return true;
    const played = this.legacy?.ChangeState?.(name, { fade: options.fade ?? 0.12, force: options.force });
    if (played) this.currentBase = name;
    return !!played;
  }

  transitionTo(name, options = {}) {
    return this.play(name, options);
  }

  queue(name, options = {}) {
    this.queueList.push({ name, options });
  }

  lock() { this.locked = true; }
  unlock() { this.locked = false; }

  playMontage(name, options = {}) {
    if (this.locked && !options.force) return false;
    const played = this.legacy?.PlayAnimation?.(name, { fade: options.fade ?? 0.05, force: true, timeScale: options.timeScale ?? 1 });
    if (played) this.currentMontage = name;
    return !!played;
  }

  blendUpperBody(name, options = {}) {
    return this.playMontage(name, options);
  }

  playUnrealMontage(steps, options = {}) {
    if (this.locked && !options.force) return false;
    return this.unrealMontagePlayer?.play(steps, options) ?? false;
  }

  stopUnrealMontage(fadeSeconds = 0.08) {
    return this.unrealMontagePlayer?.stop(fadeSeconds) ?? false;
  }

  getUnrealMontageStep() {
    return this.unrealMontagePlayer?.getCurrentStep() ?? null;
  }

  listUnrealMontageClips(filters = {}) {
    return this.montageCatalog?.listClips?.(filters) ?? Promise.resolve([]);
  }

  listUnrealMontageSets(filters = {}) {
    return this.montageCatalog?.listSets?.(filters) ?? Promise.resolve([]);
  }

  loadUnrealMontageClip(clipId) {
    return this.montageCatalog?.loadClip?.(clipId) ?? Promise.resolve(null);
  }

  update(stateSnapshot, movementIntent, deltaSeconds = 0) {
    this.unrealMontagePlayer?.update(deltaSeconds);
    if (!this.legacy) return;
    if (typeof stateSnapshot.grounded === 'boolean') {
      this.legacy.setAirborneState?.({ grounded: stateSnapshot.grounded, justLanded: !!stateSnapshot.justLanded });
    }
    const combat = stateSnapshot.combat;
    if (combat === 'attack' || combat === 'combo' || combat === 'casting' || combat === 'hit_react' || combat === 'dodge') return;
    // Guard/aim release is explicit input. A legacy combat snapshot may still
    // say "block" after release; it must not hold the cosmetic pose forever.
    const hasAimIntent = 'aimHeld' in movementIntent || 'blockHeld' in movementIntent;

    this.legacy.HandleMovement?.({
      moving: movementIntent.moveAmount > 0,
      running: stateSnapshot.locomotion === 'run' || stateSnapshot.locomotion === 'sprint' || stateSnapshot.locomotion === 'mounted_run',
      sprinting: stateSnapshot.locomotion === 'sprint',
      direction: movementIntent.direction,
      moveAngle: movementIntent.moveAngle ?? null,
      // the body keeps its facing (player/strafeLocomotion.mjs): the legs walk the travel's direction
      strafe: !!movementIntent.strafe,
      aiming: hasAimIntent ? !!movementIntent.aimHeld : combat === 'aim',
      blocking: hasAimIntent ? !!movementIntent.blockHeld : combat === 'block',
    });
  }

  updateMixer(mixer, delta) {
    mixer?.update(delta);
  }
}
