// Built-in Game 3D sound pack: the owner's recordings, processed by
// tools/game3d/sound-pack into public/game3d/audio (manifest.json there lists
// the source, cut points and use of every file). The combat audio store plays
// these whenever the admin has not uploaded an override for a key, so a fresh
// browser hears the game without any localStorage setup. An upload always wins.

function packDirectory() {
  let base = '/';
  try {
    base = import.meta.env.BASE_URL || '/';
  } catch {
    // Plain Node (tests) has no Vite env; the app is served from the site root.
  }
  return `${base.endsWith('/') ? base : `${base}/`}game3d/audio/`;
}

export const DEFAULT_SOUND_PACK_DIR = packDirectory();

// Key -> files. Keys with several files pick a random variant per play.
// The weapon sounds (2026-12-05, owner: "I want them to sound like something you would hear from actual cut from
// daggers ... a bow was actually charging up and shooting, and something from a sword"): built from physical models
// by tools/game3d/weapon-sounds/synth_weapon_sounds.py, one set per weapon. The owner's earlier swing recordings
// (swing-sword-0N, swing-whoosh-0N) stay in the folder, unused.
const SWORD_SWINGS = Object.freeze(['swing-sword-real-01.mp3', 'swing-sword-real-02.mp3', 'swing-sword-real-03.mp3',
  'swing-sword-real-04.mp3', 'swing-sword-real-05.mp3']);
export const DEFAULT_SOUND_PACK_FILES = Object.freeze({
  // any melee weapon without its own set (the fan, bare hands)
  player_melee_swing: SWORD_SWINGS,
  player_sword_swing: SWORD_SWINGS,
  player_dagger_swing: Object.freeze(['swing-dagger-01.mp3', 'swing-dagger-02.mp3', 'swing-dagger-03.mp3',
    'swing-dagger-04.mp3', 'swing-dagger-05.mp3']),
  player_sword_cut: Object.freeze(['cut-sword-01.mp3', 'cut-sword-02.mp3', 'cut-sword-03.mp3', 'cut-sword-04.mp3']),
  player_dagger_cut: Object.freeze(['cut-dagger-01.mp3', 'cut-dagger-02.mp3', 'cut-dagger-03.mp3', 'cut-dagger-04.mp3']),
  player_bow_draw: Object.freeze(['bow-draw-01.mp3', 'bow-draw-02.mp3', 'bow-draw-03.mp3']),
  player_ranged_release: Object.freeze(['bow-release-01.mp3', 'bow-release-02.mp3', 'bow-release-03.mp3',
    'bow-release-04.mp3']),
  player_arrow_hit: Object.freeze(['arrow-hit-01.mp3', 'arrow-hit-02.mp3', 'arrow-hit-03.mp3']),
  enemy_hit: Object.freeze([
    'impact-blade-01.mp3', 'impact-blade-02.mp3', 'impact-slash-01.mp3', 'impact-slash-02.mp3',
  ]),
  enemy_critical_hit: Object.freeze(['impact-heavy-01.mp3']),
  combo_finisher: Object.freeze(['combo-finisher-01.mp3']),
  enemy_death: Object.freeze(['monster-death-01.mp3', 'monster-death-02.mp3']),
  armor_break: Object.freeze(['armor-break-01.mp3']),
  chest_open: Object.freeze(['chest-open-01.mp3']),
  level_up: Object.freeze(['level-up-01.mp3']),
  victory: Object.freeze(['victory-01.mp3']),
  ambience_water_flow: Object.freeze(['ambience-water-loop.mp3']),
  ambience_nature: Object.freeze(['ambience-nature-loop.mp3']),
});

export const DEFAULT_ACTION_SOUNDS = Object.freeze(Object.fromEntries(
  Object.entries(DEFAULT_SOUND_PACK_FILES).map(([key, files]) =>
    [key, Object.freeze(files.map(file => DEFAULT_SOUND_PACK_DIR + file))]),
));

const NONE = Object.freeze([]);

export function getDefaultSoundVariants(key) {
  return Object.prototype.hasOwnProperty.call(DEFAULT_ACTION_SOUNDS, key) ? DEFAULT_ACTION_SOUNDS[key] : NONE;
}

// An admin upload replaces every built-in variant of that key.
export function resolveSoundVariants(key, overrides = {}) {
  const uploaded = overrides && Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : null;
  return typeof uploaded === 'string' && uploaded ? [uploaded] : getDefaultSoundVariants(key);
}

// Random variant per play that never repeats the previous file of the same
// key, so consecutive swings, hits and deaths do not sound identical.
export function createVariantPicker(random = Math.random) {
  const last = new Map();
  return function pickVariant(key, variants) {
    if (!Array.isArray(variants) || !variants.length) return null;
    const previous = last.get(key);
    const fresh = variants.filter(url => url !== previous);
    const pool = fresh.length ? fresh : variants;
    const r = Number(random());
    const index = Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * pool.length)));
    const choice = pool[index];
    last.set(key, choice);
    return choice;
  };
}
