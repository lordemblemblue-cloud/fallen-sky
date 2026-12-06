// Audio-only state. Never changes the gameplay combat flag, boss audio or AI.
export const REGULAR_BATTLE_ACTIVITY = 'game3dRegularBattleMusicActivity';
export const BOSS_MUSIC_STARTED = 'game3dBossMusicStarted';
export const BOSS_MUSIC_STOPPED = 'game3dBossMusicStopped';
export const BATTLE_TRACKS = Object.freeze([
  '/audio/fallen-sky/battle/moon-goddess-lullaby-01.mp3',
  '/audio/fallen-sky/battle/moon-goddess-lullaby-02.mp3',
]);
export const BATTLE_FADE_IN_MS = 400;
export const BATTLE_FADE_OUT_MS = 1500;
export const BATTLE_RESET_MS = 300000;
export function isRegularHostileMusicTarget(t) {
  return !!t && !t.isBoss && !t.practiceDummy && !t.isTrainingDummy &&
    !t.isDummy && !t.isPartyMember && !t.isFriendly && !t.friendly &&
    t.hostile !== false && t.isHostile !== false &&
    !['boss','dummy','trainingDummy','training_dummy','party','friendly','player'].includes(t.kind);
}
// Only call from an already validated hostile AI attack/resolution path.
export function emitRegularBattleActivity(t, host = globalThis.window) {
  if (!isRegularHostileMusicTarget(t) || !host?.dispatchEvent) return;
  host.dispatchEvent(new CustomEvent(REGULAR_BATTLE_ACTIVITY));
}

export function createRegularBattleMusic({
  tracks = BATTLE_TRACKS,
  makeAudio = src => new Audio(src),
  clock = globalThis,
  now = () => Date.now(),
  volume = 1,
  resetMs = BATTLE_RESET_MS,
  fadeInMs = BATTLE_FADE_IN_MS,
  fadeOutMs = BATTLE_FADE_OUT_MS,
  onStart = () => {},
  onStop = () => {},
} = {}) {
  let index = 0, audio = null, active = false, lastExit = null;
  let timer = null, generation = 0, listeners = null, blocked = false;
  const clamp = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  volume = clamp(volume);
  const clearFade = () => {
    if (timer !== null) clock.clearInterval(timer);
    timer = null;
  };
  const fade = (a, target, duration, done = () => {}) => {
    clearFade();
    const initial = a.volume, started = now();
    const step = () => {
      if (audio !== a) { clearFade(); return; }
      const progress = Math.min(1, Math.max(0, (now() - started) / duration));
      a.volume = Math.min(1, Math.max(0, initial + (target - initial) * progress));
      if (progress === 1) { clearFade(); done(); }
    };
    timer = clock.setInterval(step, 25);
  };
  const release = () => {
    clearFade();
    const a = audio;
    if (!a) return;
    audio = null;
    if (listeners) {
      a.removeEventListener('ended', listeners.ended);
      a.removeEventListener('error', listeners.error);
    }
    listeners = null;
    a.pause();
    a.removeAttribute?.('src');
    a.load?.();
  };
  const fail = (a, error) => {
    if (audio !== a) return;
    blocked = error?.name === 'NotAllowedError';
    release();
    // No retry storm, no exploration left muted because a file is missing.
    if (active) onStop();
  };
  const start = () => {
    if (!active || !tracks.length) return;
    blocked = false;
    if (!audio) {
      let a;
      try { a = makeAudio(tracks[index]); } catch { onStop(); return; }
      audio = a;
      a.loop = false;
      a.preload = 'auto';
      a.volume = 0;
      const ended = () => {
        if (audio !== a) return;
        release();
        index = (index + 1) % tracks.length;
        if (active) start();
      };
      const error = () => fail(a);
      listeners = { ended, error };
      a.addEventListener('ended', ended);
      a.addEventListener('error', error);
    }
    const a = audio;
    const ticket = ++generation;
    clearFade();
    // A paused media element retains the actual position (including its fade).
    // A new media element begins at zero; never seek before metadata loads.
    let play;
    try { play = a.play(); } catch (error) { fail(a, error); return; }
    Promise.resolve(play).then(() => {
      if (audio !== a) return;
      if (!active) { a.pause(); return; }
      if (ticket !== generation) return;
      onStart();
      fade(a, volume, fadeInMs);
    }, error => { if (active && ticket === generation) fail(a, error); });
  };
  return {
    enter() {
      if (active) return;
      if (lastExit !== null && now() - lastExit >= resetMs) release();
      active = true;
      start();
    },
    exit({ immediate = false, suppressWorld = false } = {}) {
      const wasActive = active;
      if (wasActive) lastExit = now();
      active = false;
      ++generation;
      if (audio) {
        const a = audio;
        if (immediate) { clearFade(); a.volume = 0; a.pause(); }
        else if (wasActive) fade(a, 0, fadeOutMs, () => {
          if (!active && audio === a) a.pause();
        });
      }
      if (wasActive && !suppressWorld) onStop();
    },
    setVolume(value) {
      volume = clamp(value);
      if (active && audio && !audio.paused) fade(audio, volume, 200);
    },
    unlock() { if (active && blocked && !audio) start(); },
    dispose() {
      blocked = false;
      active = false;
      ++generation;
      release();
      index = 0;
      lastExit = null;
    },
  };
}
