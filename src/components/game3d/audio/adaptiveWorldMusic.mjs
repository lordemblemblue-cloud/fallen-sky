// Independent exploration and combat playlists. Shared only by the world entry
// lifecycle and hostile-AI music controller; no gameplay or rendering ownership.
import { createRegularBattleMusic, BATTLE_TRACKS } from './regularBattleMusic.mjs';

export const EXPLORATION_TRACKS = Object.freeze([
  '/audio/fallen-sky/exploration/moonlit-valleys-01.mp3',
  '/audio/fallen-sky/exploration/moonlit-valleys-02.mp3',
]);
export const EXPLORATION_GAIN = 0.35;
export const REGULAR_BATTLE_GAIN = 0.45;
const clamp = v => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

export function createAdaptiveWorldMusic({
  makeAudio, clock, now, initialVolume = 0.5,
  explorationTracks = EXPLORATION_TRACKS, battleTracks = BATTLE_TRACKS,
} = {}) {
  let world = false, boss = false, fighting = false, volume = clamp(initialVolume);
  const shared = { makeAudio, clock, now, resetMs: Infinity };
  const explore = createRegularBattleMusic({
    ...shared, tracks: explorationTracks, volume: volume * EXPLORATION_GAIN,
    fadeInMs: 1200, fadeOutMs: 750,
  });
  const battle = createRegularBattleMusic({
    ...shared, tracks: battleTracks, volume: volume * REGULAR_BATTLE_GAIN,
    fadeInMs: 400, fadeOutMs: 1500,
    onStart() { if (world && fighting && !boss) explore.exit(); },
    // Missing/unplayable combat audio must not leave the world permanently muted.
    onStop() { if (world && !boss) explore.enter(); },
  });
  return {
    setWorldActive(active) {
      active = Boolean(active);
      if (active === world) return;
      world = active;
      boss = fighting = false;
      if (world) explore.enter();
      else { battle.dispose(); explore.dispose(); }
    },
    setBattle(active) {
      if (!world || boss) return;
      active = Boolean(active);
      if (active === fighting) return;
      fighting = active;
      if (active) battle.enter();
      else { battle.exit(); explore.enter(); }
    },
    setBoss(active) {
      if (!world) return;
      active = Boolean(active);
      if (active === boss) return;
      boss = active;
      fighting = false;
      if (boss) {
        battle.exit({ immediate: true, suppressWorld: true });
        explore.exit({ immediate: true, suppressWorld: true });
      } else explore.enter();
    },
    setVolume(value) {
      volume = clamp(value);
      explore.setVolume(volume * EXPLORATION_GAIN);
      battle.setVolume(volume * REGULAR_BATTLE_GAIN);
    },
    unlock() {
      if (!world || boss) return;
      explore.unlock();
      if (fighting) battle.unlock();
    },
    dispose() {
      world = boss = fighting = false;
      battle.dispose(); explore.dispose();
    },
  };
}
export const adaptiveWorldMusic = createAdaptiveWorldMusic();
