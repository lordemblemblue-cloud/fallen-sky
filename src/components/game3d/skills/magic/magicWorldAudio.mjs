/* global document */ // browser global, checked before use
// Spell sound in the world (owner request 2026-12-05). The same recordings-only mixer as the Skill Book viewer
// (vfx/spellAudio.mjs: the owner's recordings and the Duelist ElevenLabs effects, layered and re-pitched; no
// oscillators or generated noise). One shared instance for the world, created on the first cast or when "Cast in
// world" is switched on, so the player has already interacted with the page and the browser lets it play.
// Combat sounds have no volume setting in the game yet, so spells play at a level close to the hit sounds.
import { createSpellAudio } from './vfx/spellAudio.mjs';

export const MAGIC_WORLD_SOUND_VOLUME = 0.6;
let audio = null;
const recent = [];

function ensure() {
  if (audio || typeof window === 'undefined') return audio;
  audio = createSpellAudio();
  audio.setVolume(MAGIC_WORLD_SOUND_VOLUME);
  audio.setEnabled(true); // creates the context, resumes it and starts decoding the recordings
  return audio;
}

/** Start fetching and decoding the recordings ahead of the first spell. */
export function preloadWorldSpellSounds() {
  return ensure()?.preload?.() || Promise.resolve(null);
}

/** Play one spell cue (an effect's sfx call). Silent while the recordings are still loading or the tab is hidden. */
export function playWorldSpellSound(name, opts = {}) {
  const a = ensure();
  if (!a) return 0;
  if (typeof document !== 'undefined' && document.hidden) return 0;
  const layers = a.play(name, opts) || 0;
  recent.push({ name, layers });
  if (recent.length > 24) recent.shift();
  return layers;
}

/** The last cues asked for, for the harness and debugging: [{ name, layers }]. */
export function magicWorldAudioRecent() { return recent.slice(); }

export function disposeWorldSpellAudio() { audio?.dispose(); audio = null; recent.length = 0; }
