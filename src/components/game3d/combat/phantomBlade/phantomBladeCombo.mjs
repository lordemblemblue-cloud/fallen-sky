// The Phantom Blade combination as a state machine (owner spec §2-§10). Time is passed in, in milliseconds; nothing is
// read from a clock, the world or three.js. The runtime (phantomBladeRuntime.mjs) turns its answers into swings,
// movement and presentation.
//
//   stage   idle -> frontal (cuts 0 .. frontalCuts-1) -> passage -> rear (cuts 0 .. rearCuts-1) -> idle
//   form    physical | phantom | materializing: the passage turns the hero into the phantom; stopping, a dodge or the
//           end of the combination turns them back where they are (§2: never back to where the combination began)
//
// A press continues the combination while its window is open: a segment it started has not reached its hit or
// release event yet, or the last such event was at most `continuationMs` ago (§10, missed attacks included). A press
// after that opens a new combination where the hero stands.
import { PHANTOM_BLADE, phantomCutClip, targetMs } from './phantomBladeConfig.mjs';

export const PHANTOM_STAGES = Object.freeze({ IDLE: 'idle', FRONTAL: 'frontal', PASSAGE: 'passage', REAR: 'rear' });
export const PHANTOM_FORMS = Object.freeze({ PHYSICAL: 'physical', PHANTOM: 'phantom', MATERIALIZING: 'materializing' });
// The passage's phases: waiting for the cut on screen to reach its cancel point, the body dissolving, the phantom
// travelling through the enemy.
export const PASSAGE_PHASES = Object.freeze({ WAITING: 'waiting', DISSOLVE: 'dissolve', TRAVEL: 'travel' });

export function createPhantomBladeCombo({ config = PHANTOM_BLADE } = {}) {
  const dissolveMs = targetMs(config.timingMs.dissolve);
  const travelMs = targetMs(config.timingMs.passage);
  const materializeMs = targetMs(config.timingMs.materialize);
  // A segment whose event never comes (cut short by a hit reaction, a press the controller let expire) stops holding
  // the window open after this long.
  const awaitMs = config.pressBufferMs + 1000;

  let stage = PHANTOM_STAGES.IDLE;
  let index = -1;
  let form = PHANTOM_FORMS.PHYSICAL;
  let lastEventAt = -Infinity; // the last hit or release event
  let awaiting = 0; // segments started whose hit / release event has not come
  let awaitingUntil = -Infinity;
  let passage = null; // { phase, at }: the phase and when it began
  let materializedAt = -Infinity; // when the current materialization ends
  let last = null; // the last cut committed: a press that takes a queued press's place plays it again

  const windowOpen = (at) => (awaiting > 0 && at <= awaitingUntil) || at - lastEventAt <= config.continuationMs;
  const cut = (cutStage, cutIndex, fresh = false) => ({ action: 'cut', stage: cutStage, index: cutIndex, fresh,
    ...phantomCutClip(cutStage, cutIndex) });
  const toIdle = () => { stage = PHANTOM_STAGES.IDLE; index = -1; awaiting = 0; awaitingUntil = -Infinity; last = null; };
  const beginMaterialize = (at, reason, events) => {
    if (form !== PHANTOM_FORMS.PHANTOM) return;
    form = PHANTOM_FORMS.MATERIALIZING;
    materializedAt = at + materializeMs;
    events?.push({ type: 'materialize', reason });
  };

  return {
    /**
     * What a basic dagger press at `at` does, without changing anything (commit() does, once the press is accepted).
     *   canPass          an eligible enemy can be passed through now (the runtime planned a valid passage)
     *   replacesQueued   the controller still holds an earlier press that has not started: this one takes its place
     *   carry            a switch from the bow mid-combo (weapons/weaponSwitchCombo.mjs): the steps the combo has played;
     *                    the frontal cuts go on from the one after them instead of starting over (not behind the enemy)
     * Returns { action: 'hold' } (a passage is under way: the world keeps the press until the phantom emerges),
     * { action: 'passage' }, or { action: 'cut', stage, index, move, kind, hitIndex, fresh }.
     */
    plan({ at, canPass = false, replacesQueued = false, carry = null } = {}) {
      if (passage) return { action: 'hold' };
      if (replacesQueued && last) return { ...last, replaces: true };
      if (Number.isInteger(carry) && carry >= 0 && stage !== PHANTOM_STAGES.REAR)
        return cut(PHANTOM_STAGES.FRONTAL, carry % config.frontalCuts, stage === PHANTOM_STAGES.IDLE || !windowOpen(at));
      if (stage === PHANTOM_STAGES.IDLE || !windowOpen(at)) return cut(PHANTOM_STAGES.FRONTAL, 0, true);
      if (stage === PHANTOM_STAGES.FRONTAL) {
        if (index < config.frontalCuts - 1) return cut(PHANTOM_STAGES.FRONTAL, index + 1);
        // §4: after the frontal sequence the next press passes through the enemy; with no eligible enemy there is
        // nothing to pass through, and the press opens a new frontal combination where the hero stands
        return canPass ? { action: 'passage' } : cut(PHANTOM_STAGES.FRONTAL, 0, true);
      }
      if (index < config.rearCuts - 1) return cut(PHANTOM_STAGES.REAR, index + 1);
      return cut(PHANTOM_STAGES.FRONTAL, 0, true);
    },
    /** True when a press at `at` would pass through the enemy, if one can be passed (the end of the frontal cuts). */
    nextIsPassage({ at, replacesQueued = false, carry = null } = {}) {
      return !passage && !(replacesQueued && last) && !Number.isInteger(carry) && stage === PHANTOM_STAGES.FRONTAL && windowOpen(at)
        && index >= config.frontalCuts - 1;
    },
    /** The accepted press's plan takes effect at `at`. Returns the events it causes (a materialization). */
    commit(plan, at) {
      const events = [];
      if (!plan || plan.action === 'hold' || plan.replaces) return events;
      if (plan.action === 'passage') {
        stage = PHANTOM_STAGES.PASSAGE;
        index = -1;
        passage = { phase: PASSAGE_PHASES.WAITING, at };
        // the last frontal cut's event, if still to come, belongs to the combination's front: the rear's window
        // opens when the phantom emerges
        awaiting = 0; awaitingUntil = -Infinity;
        last = null;
        return events;
      }
      if (plan.action !== 'cut') return events;
      if (plan.fresh) { toIdle(); beginMaterialize(at, 'new-combination', events); }
      stage = plan.stage;
      index = plan.index;
      awaiting += 1;
      awaitingUntil = at + awaitMs;
      last = plan;
      return events;
    },
    /**
     * A cut's hit event at `at` (landed or missed, §10). Returns its events: { type: 'complete' } and a materialization
     * when it was the last cut of the rear combination (§2: the hero keeps the final position).
     */
    noteEvent(at) {
      const events = [];
      if (stage === PHANTOM_STAGES.IDLE || stage === PHANTOM_STAGES.PASSAGE) return events;
      awaiting = Math.max(0, awaiting - 1);
      lastEventAt = at;
      if (stage === PHANTOM_STAGES.REAR && index >= config.rearCuts - 1 && awaiting === 0) {
        events.push({ type: 'complete' });
        toIdle();
        beginMaterialize(at, 'complete', events);
      }
      return events;
    },
    /** The cut on screen reached its cancel point: the waiting passage starts dissolving the body. */
    beginDissolve(at) {
      if (passage?.phase !== PASSAGE_PHASES.WAITING) return false;
      passage = { phase: PASSAGE_PHASES.DISSOLVE, at };
      return true;
    },
    /** The passage cannot happen (nothing valid to pass through any more): the combination ends where the hero is. */
    refusePassage() {
      if (!passage) return false;
      passage = null;
      toIdle();
      return true;
    },
    /**
     * Advances time to `at`. Returns the events in order:
     *   { type: 'travel' }        the body has dissolved: the phantom travels through the enemy
     *   { type: 'emerge' }        the phantom emerges behind it: the rear combination may start (the release event)
     *   { type: 'expired' }       a waiting passage's press waited too long (the cut on screen never let it start)
     *   { type: 'ended' }         the window lapsed on the physical hero: the combination is over
     *   { type: 'materialize', reason: 'stopped' | 'complete' | 'dodge' | 'cancel' | 'new-combination' }
     *   { type: 'materialized' }  the hero is physical again
     */
    update(at) {
      const events = [];
      if (passage?.phase === PASSAGE_PHASES.WAITING && at - passage.at > config.pressBufferMs) {
        passage = null; toIdle(); events.push({ type: 'expired' });
      }
      if (passage?.phase === PASSAGE_PHASES.DISSOLVE && at - passage.at >= dissolveMs) {
        passage = { phase: PASSAGE_PHASES.TRAVEL, at: passage.at + dissolveMs };
        events.push({ type: 'travel' });
      }
      if (passage?.phase === PASSAGE_PHASES.TRAVEL && at - passage.at >= travelMs) {
        const emergedAt = passage.at + travelMs;
        passage = null;
        stage = PHANTOM_STAGES.REAR;
        index = -1;
        form = PHANTOM_FORMS.PHANTOM;
        lastEventAt = emergedAt; // the passage's release event opens the window for the rear combination
        events.push({ type: 'emerge' });
      }
      if (awaiting > 0 && at > awaitingUntil) { awaiting = 0; awaitingUntil = -Infinity; }
      if (!passage && stage !== PHANTOM_STAGES.IDLE && awaiting === 0 && at - lastEventAt > config.continuationMs) {
        // §10: stopped attacking for the whole window: the spirit dissolves and the hero stands where they are
        toIdle();
        if (form === PHANTOM_FORMS.PHANTOM) beginMaterialize(at, 'stopped', events);
        else events.push({ type: 'ended' });
      }
      if (form === PHANTOM_FORMS.MATERIALIZING && at >= materializedAt) {
        form = PHANTOM_FORMS.PHYSICAL;
        events.push({ type: 'materialized' });
      }
      return events;
    },
    /**
     * A dodge (reason 'dodge') or anything else (a death, a weapon change, a duel starting) ends the attack at `at`.
     * Returns { active, stage, index, form, passagePhase, events }: what was going on, and the materialization.
     * With dodgeKeepsCombination the combination keeps its place for the next press (PENDING, PB-6).
     */
    cancel(at, reason = 'cancel') {
      const was = { active: stage !== PHANTOM_STAGES.IDLE || form === PHANTOM_FORMS.PHANTOM || !!passage,
        stage, index, form, passagePhase: passage?.phase ?? null };
      const events = [];
      const keep = reason === 'dodge' && config.dodgeKeepsCombination && !passage
        && (stage === PHANTOM_STAGES.FRONTAL || stage === PHANTOM_STAGES.REAR);
      const travelling = passage?.phase === PASSAGE_PHASES.TRAVEL;
      passage = null;
      if (!keep) toIdle();
      else { awaiting = 0; awaitingUntil = -Infinity; last = null; }
      if (travelling) form = PHANTOM_FORMS.PHANTOM; // the phantom was under way: it materializes where it is
      beginMaterialize(at, reason, events);
      return { ...was, events };
    },
    /** 0..1: how far through the enemy the travelling phantom is at `at` (eased at both ends); null when not travelling. */
    travelShare(at) {
      if (passage?.phase !== PASSAGE_PHASES.TRAVEL) return null;
      const u = Math.max(0, Math.min(1, (at - passage.at) / travelMs));
      return u * u * (3 - 2 * u);
    },
    getState: () => ({ stage, index, form, passagePhase: passage?.phase ?? null, lastEventAt, awaiting }),
    isActive: () => stage !== PHANTOM_STAGES.IDLE || !!passage || form !== PHANTOM_FORMS.PHYSICAL,
    passagePhase: () => passage?.phase ?? null,
    timing: Object.freeze({ dissolveMs, travelMs, materializeMs }),
  };
}
