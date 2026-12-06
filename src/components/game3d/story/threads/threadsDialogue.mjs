// Plays the intro's beats: lines one after another (the recording when there is one, else a reading time),
// then the beat's choices. A click skips the current line. Choices never block the story: they close when
// the player walks away (the beat's walkAwayChoice) or after a while.
import { THREADS_INTRO_BEATS, THREADS_LINE_BY_ID, THREADS_INTRO_TEXT, STORY_SPEAKERS } from './threadsIntroScript.mjs';

import { M02_OWNER_BY_ID, m02OwnerBeatLines } from './m02OwnerVoice.mjs';

export const readingSeconds = (text) => 1.1 + String(text || '').length * 0.055;
const CHOICE_SECONDS = 14;

/**
 * `playVoice(line)` returns { duration (s) or null, stop() } or null when there is no recording.
 * `setUi(patch)`, `heroName()`.
 */
export function createDialoguePlayer({ playVoice = () => null, setUi = () => {}, heroName = () => 'You', onFlag = () => {}, ownerVoiceReady = () => false } = {}) {
  let queue = []; // line ids
  let current = null; // { id, left, voice }
  let choices = null; // { beatId, list, left, walkAway }
  let doneFns = [];
  let beatQueue = [];
  let combat = false; // the beat playing is spoken during a fight (the overlay keeps the HUD on screen)
  const played = new Set();

  const speakerLabel = (speaker) => (speaker === 'Hero' ? heroName() : STORY_SPEAKERS[speaker]?.label || speaker);

  function showLine(id) {
    const line = THREADS_LINE_BY_ID[id] || M02_OWNER_BY_ID[id];
    if (!line) return;
    const voice = playVoice(line);
    const seconds = (line.duration && voice ? Math.max(line.duration, Number(voice.duration) || 0) : Math.max(readingSeconds(line.text), Number(voice?.duration) || 0)) + 0.25;
    current = { id, left: seconds, voice };
    setUi({ line: { id, speaker: line.speaker, label: speakerLabel(line.speaker), text: line.text, combat } });
  }

  function finishBeat() {
    const fns = doneFns;
    doneFns = [];
    fns.forEach((fn) => fn());
    const next = beatQueue.shift();
    if (next) start(next.beatId, next.onDone);
  }

  function endLines() {
    current = null;
    setUi({ line: null, caption: null });
  }

  function start(beatId, onDone) {
    const beat = THREADS_INTRO_BEATS[beatId];
    if (!beat) { onDone?.(); return; }
    played.add(beatId);
    combat = !!beat.combat;
    queue = [...m02OwnerBeatLines(beatId, beat.lines, ownerVoiceReady())];
    doneFns = onDone ? [onDone] : [];
    choices = beat.choices?.length ? { beatId, list: beat.choices, left: CHOICE_SECONDS, walkAway: beat.walkAwayChoice || null } : null;
    if (beat.caption) setUi({ caption: THREADS_INTRO_TEXT[beat.caption] || null });
    showLine(queue.shift());
  }

  return {
    played,
    get busy() { return !!current || !!choices || beatQueue.length > 0; },
    get speaking() { return !!current; },
    get choosing() { return !!choices && !current; },
    /** A conversation is on screen (a line that is not a fight caption, or open choices): the HUD is hidden. */
    get conversing() { return (!!current && !combat) || (!!choices && !current); },
    /** Plays a beat now, or after the one playing. Each beat plays once unless `again`. */
    play(beatId, onDone, { again = false } = {}) {
      if (!again && played.has(beatId)) return false;
      if (current || choices) { played.add(beatId); beatQueue.push({ beatId, onDone }); return true; }
      start(beatId, onDone);
      return true;
    },
    update(dt) {
      if (current) {
        current.left -= dt;
        if (current.left > 0) return;
        if (queue.length) { showLine(queue.shift()); return; }
        endLines();
        if (choices) {
          setUi({ choices: choices.list.map(({ id, label, action }) => ({ id, label, action: !!action })) });
          return;
        }
        finishBeat();
        return;
      }
      if (choices) {
        choices.left -= dt;
        if (choices.left <= 0) this.closeChoices();
      }
    },
    choose(id) {
      if (!choices || current) return false;
      const pick = choices.list.find((c) => c.id === id);
      if (!pick) return false;
      if (pick.flag) onFlag(pick.flag, choices.beatId);
      onFlag(`choice:${choices.beatId}:${id}`, choices.beatId);
      choices = null;
      setUi({ choices: [] });
      queue = [...pick.lines];
      if (queue.length) showLine(queue.shift()); else finishBeat();
      return true;
    },
    /** The player walked off: the beat's walk-away answer plays (M01 "Continue walking"), else the choices close. */
    walkAway() {
      if (!choices || current) return;
      if (choices.walkAway) this.choose(choices.walkAway); else this.closeChoices();
    },
    closeChoices() {
      if (!choices) return;
      choices = null;
      setUi({ choices: [] });
      finishBeat();
    },
    skip() {
      if (!current) return;
      current.voice?.stop?.();
      current.left = 0;
    },
    stop() {
      current?.voice?.stop?.();
      current = null;
      choices = null;
      queue = [];
      beatQueue = [];
      doneFns = [];
      setUi({ line: null, caption: null, choices: [] });
    },
  };
}
