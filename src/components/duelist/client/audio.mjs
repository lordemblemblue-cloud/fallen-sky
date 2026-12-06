// Duelist Adventure's sound: recordings only. Every sound is recorded with ElevenLabs (tools/duelist/record-ability-sounds.mjs,
// run by the "Duelist record sounds (ElevenLabs)" GitHub Action: public/audio/duelist/sfx, listed in sfx.json). Owner,
// 2026-12-05: no 8-bit or synthesized sounds, so nothing here makes a sound of its own (no oscillators, no noise): a
// sound not recorded yet, or not loaded yet, is silent. Sounds sit in the world (panned by where they happen relative to
// the camera) and duck nothing; one master volume, muted or not, remembered per browser. Recorded loops run while asked
// for, frame by frame: Rage's breathing and fire (loop / stopLoop) and the held Telekinesis hum (hum / stopHum).
//
//   swing / swingHeavy, hitVeil, hitShield, hitBody, block, parry, push, pull, gripStart + gripHum (held), throw, breach,
//   resist, roll, dash, knockdown, pushSlide, collapse, defeat, victory, loss, the classes' abilities and taunts, the
//   story missions' shot, objective, comms, interact, door, bell, alarm, and the Conduit's steps, pads and machine hums
//   (maps/conduitAudioBank.mjs).
/* global window, fetch */

import { createConduitAudioBank } from './maps/conduitAudioBank.mjs';

const STORAGE = 'duelist.audio';
const SAMPLES = '/audio/duelist/sfx/';

function readSettings() {
  try { return { volume: 0.8, muted: false, ...JSON.parse(window.localStorage.getItem(STORAGE) || '{}') }; } catch { return { volume: 0.8, muted: false }; }
}
function writeSettings(s) {
  try { window.localStorage.setItem(STORAGE, JSON.stringify(s)); } catch { /* private window: settings last this visit */ }
}

export function createDuelAudio() {
  const Ctx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  const settings = readSettings();
  let ctx = null;
  let master = null;
  let conduitBank = null; // lazy; only the Conduit host opts in
  const loops = new Map(); // key -> { stop, set }
  let samples = null; // name -> { gain, loop, buffers } once loaded
  let loading = null;
  // the recordings: listed in sfx.json, fetched and decoded once the context exists
  function loadSamples() {
    if (loading || !ctx || typeof fetch !== 'function') return loading;
    loading = fetch(SAMPLES + 'sfx.json').then((r) => (r.ok ? r.json() : { sounds: {} })).then(async ({ sounds = {} }) => {
      const loaded = {};
      await Promise.all(Object.entries(sounds).map(async ([name, s]) => {
        const buffers = await Promise.all((s.files || []).map((f) => fetch(SAMPLES + f).then((r) => r.arrayBuffer())
          .then((b) => ctx.decodeAudioData(b)).catch(() => null)));
        if (buffers.some(Boolean)) loaded[name] = { gain: s.gain ?? 1, loop: !!s.loop, buffers: buffers.filter(Boolean) };
      }));
      samples = loaded;
    }).catch(() => { samples = {}; });
    return loading;
  }

  function ensure() {
    if (ctx || !Ctx) return ctx;
    ctx = new Ctx();
    master = ctx.createGain();
    master.gain.value = settings.muted ? 0 : settings.volume;
    // a soft limiter so stacked hits do not clip
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    master.connect(limiter).connect(ctx.destination);
    loadSamples();
    return ctx;
  }
  // a recording at a world point, a little faster or slower each time so repeats do not sound the same
  function playSample(s, position, options) {
    const src = ctx.createBufferSource();
    src.buffer = s.buffers[(Math.random() * s.buffers.length) | 0];
    src.playbackRate.value = options.rate ?? 1 + (Math.random() * 2 - 1) * 0.04;
    const strength = options.strength ? Math.min(1.3, Math.max(0.5, options.strength)) : 1;
    src.connect(out(position, (options.gain ?? 1) * s.gain * strength));
    src.start(ctx.currentTime + 0.005);
  }

  // ---- building blocks
  // where a sound sits: a panner at the world point (listener = camera), or straight to the master
  function out(position, gain = 1) {
    const g = ctx.createGain();
    g.gain.value = gain;
    if (position) {
      const p = ctx.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = 3;
      p.rolloffFactor = 0.9;
      p.positionX.value = position.x; p.positionY.value = position.y; p.positionZ.value = position.z;
      g.connect(p).connect(master);
      g.panner = p; // a held sound moves it
    } else g.connect(master);
    return g;
  }
  // A recorded loop at a world point while asked for: started on the first call, moved on every call, faded out by stop().
  // rate(seconds held): the playback speed (the grip hum climbs the longer it holds).
  function startLoop(s, position, { fadeIn = 0.35, fadeOut = 0.12, rate = null } = {}) {
    const t = ctx.currentTime;
    const g = out(position, 1);
    const level = ctx.createGain();
    level.gain.setValueAtTime(0.0001, t);
    level.gain.exponentialRampToValueAtTime(Math.max(0.0002, s.gain), t + fadeIn);
    const src = ctx.createBufferSource();
    src.buffer = s.buffers[0];
    src.loop = true;
    src.connect(level).connect(g);
    src.start(t, Math.random() * Math.max(0, src.buffer.duration - 0.1));
    return {
      set(p) {
        const now = ctx.currentTime;
        if (rate) src.playbackRate.setTargetAtTime(rate(now - t), now, 0.05);
        if (!p || !g.panner) return;
        g.panner.positionX.setTargetAtTime(p.x, now, 0.03);
        g.panner.positionY.setTargetAtTime(p.y, now, 0.03);
        g.panner.positionZ.setTargetAtTime(p.z, now, 0.03);
      },
      stop() {
        const now = ctx.currentTime;
        level.gain.cancelScheduledValues(now);
        level.gain.setTargetAtTime(0.0001, now, fadeOut);
        src.stop(now + fadeOut * 5);
      },
    };
  }

  return {
    // call from a click or key press: browsers only start sound after the player has done something
    resume() { if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    get muted() { return settings.muted; },
    get state() { return ctx ? ctx.state : 'off'; }, // off | suspended | running
    get volume() { return settings.volume; },
    setMuted(m) { settings.muted = !!m; writeSettings(settings); if (master) master.gain.setTargetAtTime(settings.muted ? 0 : settings.volume, ctx.currentTime, 0.02); },
    setVolume(v) { settings.volume = Math.max(0, Math.min(1, v)); writeSettings(settings); if (master && !settings.muted) master.gain.setTargetAtTime(settings.volume, ctx.currentTime, 0.02); },
    /** Play a sound now at a world position ({x,y,z}) or flat (null). */
    play(name, position = null, options = {}) {
      if (!ensure() || ctx.state !== 'running') return;
      const key = name === 'swing' && options.heavy && samples?.swingHeavy ? 'swingHeavy' : name;
      if (samples?.[key]) playSample(samples[key], position, options);
      // no recording (yet): silence, never a synthesized stand-in
    },
    // Opt-in Conduit cues share the existing context, listener, limiter and mute.
    // Never create or resume a context from a simulation update.
    playConduitCue(name, position, options) {
      if (!ctx || ctx.state !== 'running' || settings.muted) return false;
      conduitBank ??= createConduitAudioBank(ctx, master, (name) => samples?.[name] || null);
      return conduitBank.play(name, position, options);
    },
    setConduitAmbience(sources) {
      if (!ctx || ctx.state !== 'running' || settings.muted || !Array.isArray(sources)) {
        conduitBank?.setAmbience([]); return;
      }
      if (!sources.length && !conduitBank) return;
      conduitBank ??= createConduitAudioBank(ctx, master, (name) => samples?.[name] || null);
      conduitBank.setAmbience(sources);
    },
    /** Is there a recording of this name (loaded)? */
    has(name) { return !!samples?.[name]; },
    /**
     * A recorded loop while `key` asks for it (call every frame with where it is; stopLoop when it should end):
     * Rage's breathing and fire.
     */
    loop(key, name, position) {
      if (!ensure() || ctx.state !== 'running' || !samples?.[name]) return;
      const id = 'rec:' + key;
      let loop = loops.get(id);
      if (!loop) { loop = startLoop(samples[name], position); loops.set(id, loop); }
      loop.set(position);
    },
    stopLoop(key) { const loop = loops.get('rec:' + key); if (loop) { loop.stop(); loops.delete('rec:' + key); } },
    /** The camera, each frame: where the listener stands and looks. */
    listen(position, forward) {
      if (!ctx || ctx.state !== 'running') return;
      const l = ctx.listener;
      if (l.positionX) {
        l.positionX.value = position.x; l.positionY.value = position.y; l.positionZ.value = position.z;
        l.forwardX.value = forward.x; l.forwardY.value = forward.y; l.forwardZ.value = forward.z;
        l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
      } else {
        l.setPosition(position.x, position.y, position.z);
        l.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0);
      }
    },
    /**
     * The held Telekinesis hum (the gripHum recording) while `key` is held: start it, move it each frame, stop it when
     * the grip ends. Its pitch climbs the longer it holds (up a quarter over 1.4 s), as the old synthesized hum did.
     */
    hum(key, position) {
      if (!ensure() || ctx.state !== 'running' || !samples?.gripHum) return;
      let loop = loops.get(key);
      if (!loop) {
        loop = startLoop(samples.gripHum, position, { fadeIn: 0.15, fadeOut: 0.05, rate: (held) => 1 + 0.25 * Math.min(1, held / 1.4) });
        loops.set(key, loop);
      }
      loop.set(position);
    },
    stopHum(key) { const loop = loops.get(key); if (loop) { loop.stop(); loops.delete(key); } },
    dispose() {
      conduitBank?.dispose(); conduitBank = null;
      for (const loop of loops.values()) loop.stop();
      loops.clear();
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
    },
  };
}
