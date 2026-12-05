// Animation for characters the player is not near (owner 2026-12-05, optimization, speed first). Every enemy and quest
// giver ran its AnimationMixer every frame, hidden or 200 m away (outside Wolfveil the quest givers are not even drawn).
// Here: a hidden character's mixer waits (its time is kept, up to a second, and applied when it is shown again); one
// near the player animates every frame; further out every second or fourth frame, with the time of the frames it
// skipped, so its animation keeps the same pace. Characters take turns, so the work is spread over the frames.
export const MIXER_THROTTLE = Object.freeze({ near: 45, mid: 100, maxCarry: 1 });

export function mixerStride(distance, cfg = MIXER_THROTTLE) {
  if (!Number.isFinite(distance) || distance < cfg.near) return 1;
  return distance < cfg.mid ? 2 : 4;
}

export function createMixerThrottle(cfg = MIXER_THROTTLE) {
  let frame = 0, nextPhase = 0;
  const state = new WeakMap(); // actor -> { carry, phase }
  const of = (actor) => {
    let s = state.get(actor);
    if (!s) { s = { carry: 0, phase: nextPhase++ }; state.set(actor, s); }
    return s;
  };
  return {
    /** Once per frame, before the updates. */
    tick() { frame++; },
    /** Update `mixer` for `actor` (any object) at `distance` from the player. Returns true when it ran. */
    update(actor, mixer, delta, distance, visible = true) {
      if (!mixer) return false;
      const s = of(actor);
      s.carry = Math.min(cfg.maxCarry, s.carry + Math.max(0, Number(delta) || 0));
      if (!visible) return false;
      const stride = mixerStride(distance, cfg);
      if (stride > 1 && (frame + s.phase) % stride !== 0) return false;
      mixer.update(s.carry);
      s.carry = 0;
      return true;
    },
  };
}
