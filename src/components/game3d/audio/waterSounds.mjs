// Water sounds for the hero (owner, 2026-12-06: the water "doesn't have any sound when you swim in it, or if you walk
// on it with your feet ... Use no 8-bit sounds, no 32-bit sounds. Use 11 labs").
//
// The sounds are ElevenLabs recordings (tools/game3d/water-sounds/record-water-sounds.mjs writes them to
// public/game3d/audio/water and lists them in water.json); nothing here synthesizes a sound. An admin upload for a key
// (combatAudioStore's sound manager) replaces its recordings, as for every other game sound.
//
//   wading     a splash for every footfall in shallow water (a deeper slosh past the knees, a sharper spray running),
//              a heavy slap when a jump lands in it;
//   swimming   a stroke every arm pull while moving and kicks between them, soft lapping round the body while
//              treading water, the muffled hush under water, a splash and a breath on coming up, a gulp going under;
//   in and out a big splash for jumping or falling in, a gentle one for wading in, water pouring off on climbing out.
//
// createWaterSoundDirector is pure (it decides what plays and when; the tests drive it); createWaterSoundPlayer plays.

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export const WATER_SOUND_KEYS = Object.freeze([
  'water_step', 'water_step_deep', 'water_step_run', 'water_land', 'water_swim_stroke', 'water_swim_kick', 'water_tread',
  'water_underwater', 'water_enter', 'water_enter_soft', 'water_exit', 'water_surface', 'water_dive',
]);

export const WATER_STEPS = Object.freeze({
  wadeFrom: 0.04,       // m of water over the feet before steps splash
  deepFrom: 0.45,       // m: knee-deep sloshing steps
  walkStep: 0.78,       // m between footfalls walking
  runStep: 1.15,        // m between footfalls running
  strokeEvery: 0.95,    // s between arm strokes while swimming forward
  hardEntry: 4.5,       // m/s falling: a big splash
});

/**
 * The director. sink: { play(key, volume), loop(key, volume) (volume 0 stops it) }.
 * update(frame): frame = { dt, x, z, footY, surfaceY (null: no water here), swimming, underwater, entered, left,
 * airborne, moving, running }. Returns { wading, depth }.
 */
export function createWaterSoundDirector(sink, rules = WATER_STEPS) {
  let last = null, travelled = 0, strokeTimer = 0, strokeCount = 0, wasUnder = false, wasAirborne = false, wading = false;
  const loops = { water_tread: 0, water_underwater: 0 };
  const setLoop = (key, volume) => { if (Math.abs(loops[key] - volume) > 0.02 || (volume === 0 && loops[key] !== 0)) { loops[key] = volume; sink.loop(key, volume); } };
  function update(f = {}) {
    const dt = clamp(Number(f.dt) || 0, 0, 0.25);
    const depth = Number.isFinite(f.surfaceY) && Number.isFinite(f.footY) ? f.surfaceY - f.footY : -Infinity;
    const moved = last ? Math.hypot(f.x - last.x, f.z - last.z) : 0;
    const vy = last && dt > 0 ? (f.footY - last.footY) / dt : 0;
    if (moved > 8) travelled = 0; // a teleport, not a walk
    // getting in and out
    if (f.entered) sink.play(vy < -rules.hardEntry || (wasAirborne && last && last.vy < -rules.hardEntry) ? 'water_enter' : 'water_enter_soft', 0.85);
    if (f.left) sink.play('water_exit', 0.75);
    // wading
    wading = !f.swimming && depth > rules.wadeFrom;
    if (wading && wasAirborne && !f.airborne) sink.play('water_land', clamp(0.55 + Math.max(0, -(last?.vy ?? 0)) * 0.05, 0.55, 1));
    if (wading && !f.airborne && f.moving && moved < 8) {
      travelled += moved;
      const stride = f.running ? rules.runStep : rules.walkStep;
      if (travelled >= stride) {
        travelled %= stride;
        const key = f.running ? 'water_step_run' : depth > rules.deepFrom ? 'water_step_deep' : 'water_step';
        sink.play(key, clamp(0.4 + depth * 0.7, 0.4, 0.95));
      }
    } else if (!wading) travelled = 0;
    // swimming
    if (f.swimming) {
      if (f.moving && !f.underwater) {
        strokeTimer -= dt;
        if (strokeTimer <= 0) {
          strokeTimer = rules.strokeEvery * (0.9 + 0.2 * ((strokeCount * 0.618) % 1));
          sink.play(strokeCount % 3 === 2 ? 'water_swim_kick' : 'water_swim_stroke', strokeCount % 3 === 2 ? 0.5 : 0.7);
          strokeCount++;
        }
      } else strokeTimer = Math.min(strokeTimer, 0.25);
      if (f.underwater && !wasUnder) sink.play('water_dive', 0.65);
      if (!f.underwater && wasUnder) sink.play('water_surface', 0.75);
      setLoop('water_tread', f.underwater ? 0 : f.moving ? 0.22 : 0.4);
      setLoop('water_underwater', f.underwater ? 0.6 : 0);
    } else {
      setLoop('water_tread', 0); setLoop('water_underwater', 0);
      strokeTimer = 0;
    }
    wasUnder = !!(f.swimming && f.underwater);
    wasAirborne = !!f.airborne;
    last = { x: f.x, z: f.z, footY: f.footY, vy };
    return { wading, depth };
  }
  return { update, get wading() { return wading; }, stop() { setLoop('water_tread', 0); setLoop('water_underwater', 0); } };
}

function soundBase() {
  let base = '/';
  try { base = import.meta.env.BASE_URL || '/'; } catch { /* plain Node */ }
  return `${base.endsWith('/') ? base : `${base}/`}game3d/audio/water/`;
}

/**
 * Plays the recordings listed in water.json (or an admin upload for the key: `uploaded(key)` returns its URL).
 * Returns the sink for createWaterSoundDirector plus { ready, keys, dispose }.
 */
export function createWaterSoundPlayer({ uploaded = () => null, fetchJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)), AudioCtor = globalThis.Audio, base = soundBase() } = {}) {
  let manifest = {};
  const ready = Promise.resolve().then(() => fetchJson(`${base}water.json`)).then((m) => { manifest = m?.sounds || {}; return Object.keys(manifest); }).catch(() => []);
  const pools = new Map(), loops = new Map(), lastPick = new Map();
  const variants = (key) => { const up = uploaded(key); if (up) return [{ url: up, gain: 1 }]; const m = manifest[key]; return m ? m.files.map((f) => ({ url: base + f, gain: m.gain ?? 1 })) : []; };
  const pick = (key) => {
    const list = variants(key); if (!list.length) return null;
    const fresh = list.length > 1 ? list.filter((v) => v.url !== lastPick.get(key)) : list;
    const v = fresh[Math.floor(Math.random() * fresh.length)]; lastPick.set(key, v.url); return v;
  };
  const audio = (url) => {
    const pool = pools.get(url) || []; pools.set(url, pool);
    let a = pool.find((x) => x.paused || x.ended);
    if (!a && pool.length < 4 && AudioCtor) { a = new AudioCtor(url); a.preload = 'auto'; pool.push(a); }
    return a || pool[0] || null;
  };
  return {
    ready,
    keys: () => Object.keys(manifest),
    play(key, volume = 0.7) {
      const v = pick(key); if (!v) return false;
      const a = audio(v.url); if (!a) return false;
      a.volume = clamp(volume * v.gain); a.currentTime = 0; a.playbackRate = 0.94 + Math.random() * 0.12;
      a.play?.()?.catch?.(() => {});
      return true;
    },
    loop(key, volume = 0.5) {
      let a = loops.get(key);
      if (volume <= 0) { if (a) { a.pause?.(); } return; }
      if (!a) { const v = pick(key); if (!v || !AudioCtor) return; a = new AudioCtor(v.url); a.loop = true; a.__gain = v.gain; loops.set(key, a); }
      a.volume = clamp(volume * (a.__gain ?? 1));
      if (a.paused) a.play?.()?.catch?.(() => {});
    },
    dispose() { for (const a of loops.values()) a.pause?.(); loops.clear(); pools.clear(); },
  };
}
