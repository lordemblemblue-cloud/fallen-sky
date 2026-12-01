// Folder-derived animation groups and a small cross-fade sequencer for the retargeted Unreal libraries.
// A montage step can use an imported { pack, name } clip or an existing game-authored { clip } such as daggerLight1.
import * as THREE from 'three';
import { loadUnrealAnimation } from './unrealAnimationPack.mjs';

export const UNREAL_MONTAGE_CATALOG_URL = '/models/animations/unreal-retargeted/montage-map.json';
export const DEFAULT_MONTAGE_CROSSFADE_SECONDS = 0.12;

let catalogPromise = null;
async function fetchCatalog() {
  if (!catalogPromise) {
    catalogPromise = globalThis.fetch(UNREAL_MONTAGE_CATALOG_URL).then((response) => {
      if (!response.ok) throw new Error(`Animation montage catalog request failed (${response.status})`);
      return response.json();
    }).catch((error) => { catalogPromise = null; throw error; });
  }
  return catalogPromise;
}

export async function listUnrealMontageSets(target, filters = {}, { readCatalog = fetchCatalog } = {}) {
  const rigId = target?.userData?.rigId;
  if (!rigId) return [];
  const catalog = await readCatalog();
  return Object.values(catalog?.sets || {}).filter((set) =>
    (!filters.pack || set.pack === filters.pack)
    && (!filters.track || set.track === filters.track)
    && (!filters.gait || set.gait === filters.gait)
    && (!filters.stance || set.stance === filters.stance)
    && (!filters.locomotionVariant || set.locomotionVariant === filters.locomotionVariant));
}

export async function listUnrealMontageClips(target, filters = {}, { readCatalog = fetchCatalog } = {}) {
  const rigId = target?.userData?.rigId;
  if (!rigId) return [];
  const catalog = await readCatalog();
  return (catalog?.clips || []).filter((clip) =>
    (!filters.pack || clip.pack === filters.pack)
    && (!filters.track || clip.track === filters.track)
    && (!filters.category || clip.category === filters.category)
    && (!filters.gait || clip.gait === filters.gait)
    && (!filters.stance || clip.stance === filters.stance)
    && (!filters.direction || clip.direction === filters.direction)
    && (!filters.phase || clip.phase === filters.phase));
}

export async function loadUnrealMontageClip(target, clipId, { readCatalog = fetchCatalog, loadClip = loadUnrealAnimation } = {}) {
  if (typeof clipId !== 'string') return null;
  const catalog = await readCatalog();
  const entry = catalog?.clips?.find((clip) => clip.id === clipId);
  if (!entry) return null;
  return loadClip(target, entry.pack, entry.name);
}

const isAnimationClip = (clip) => clip instanceof THREE.AnimationClip
  || (!!clip && Array.isArray(clip.tracks) && Number.isFinite(clip.duration));

function makeInPlacePreviewClip(clip, target, { lockVerticalRootMotion = false } = {}) {
  const preview = clip.clone();
  const rootNames = new Set();
  target?.traverse?.((node) => {
    if (node.isBone && /(?:hips|pelvis|root)$/i.test(node.name.replace(/[^a-z0-9]/gi, ''))) {
      rootNames.add(node.name);
    }
  });

  preview.tracks.forEach((track) => {
    if (!/\.position$/i.test(track.name) || track.values.length < 3) return;
    const nodeName = track.name.slice(0, -'.position'.length).split(/[|/]/).at(-1);
    const normalized = nodeName?.replace(/[^a-z0-9]/gi, '');
    const isRoot = rootNames.has(nodeName) || /(?:hips|pelvis|root)$/i.test(normalized || '');
    if (!isRoot) return;

    const stride = track.getValueSize?.() || 3;
    if (stride < 3) return;
    const startX = track.values[0];
    const startY = track.values[1];
    const startZ = track.values[2];
    for (let offset = 0; offset + 2 < track.values.length; offset += stride) {
      track.values[offset] = startX;
      if (lockVerticalRootMotion) track.values[offset + 1] = startY;
      track.values[offset + 2] = startZ;
    }
  });
  return preview;
}

function validStep(step) {
  return !!step && (isAnimationClip(step.clip)
    || (typeof step.id === 'string' && step.id.length > 0)
    || (['Archer', 'Dagger'].includes(step.pack) && typeof step.name === 'string' && step.name.length > 0));
}

/**
 * Plays a sequence on one rig, cross-fading each segment. Call update(delta) after the shared mixer updates.
 * A step's optional weaponId is sent to onWeaponChange at the start of its cross-fade, enabling handoffs between
 * weapon families. Pass existing game-generated clips directly as { clip } when a source pack has no attack clip.
 */
export function createUnrealAnimationMontagePlayer({
  target,
  mixer,
  loadClip = (actor, step) => step.clip || (step.id
    ? loadUnrealMontageClip(actor, step.id)
    : loadUnrealAnimation(actor, step.pack, step.name)),
  onWeaponChange = null,
  onStep = null,
  onComplete = null,
  onScenarioStart = null,
  onScenarioUpdate = null,
  onScenarioStop = null,
  crossFadeSeconds = DEFAULT_MONTAGE_CROSSFADE_SECONDS,
} = {}) {
  let sequence = [];
  let active = null;
  let generation = 0;
  let currentWeaponId = null;
  let activeWeaponChange = onWeaponChange;
  let prepared = new Map();
  let lastError = null;
  let currentOptions = { isolate: false, lockRootMotion: false, onComplete, scenario: null,
    onScenarioUpdate: null, onScenarioStop: null };
  let scenarioRunActive = false;

  const prepare = (index, runId) => {
    if (index >= sequence.length) return Promise.resolve(null);
    if (!prepared.has(index)) {
      const pending = Promise.resolve(loadClip(target, sequence[index])).then((clip) => {
        if (runId !== generation) return null;
        if (!isAnimationClip(clip)) throw new Error(`Montage clip unavailable: ${sequence[index].id || sequence[index].name || index}`);
        return clip;
      }).catch((error) => { lastError = error; return null; });
      prepared.set(index, pending);
    }
    return prepared.get(index);
  };

  const enterStep = async (index, previousAction, runId, fallbackFade = 0) => {
    const step = sequence[index];
    if (!step || runId !== generation) return false;
    const sourceClip = await prepare(index, runId);
    if (!sourceClip || runId !== generation) return false;
    const lockVerticalRootMotion = currentOptions.scenario?.kind === 'air-attack'
      || currentOptions.scenario?.kind === 'jump' || currentOptions.scenario?.airborne;
    const clip = currentOptions.lockRootMotion
      ? makeInPlacePreviewClip(sourceClip, target, { lockVerticalRootMotion }) : sourceClip;
    if (currentOptions.isolate && index === 0) mixer.stopAllAction();
    if (step.weaponId && step.weaponId !== currentWeaponId) {
      await activeWeaponChange?.(step.weaponId, { index, step, previous: sequence[index - 1] || null });
      if (runId !== generation) return false;
      currentWeaponId = step.weaponId;
    }
    const action = mixer.clipAction(clip, target);
    const scale = Number.isFinite(step.timeScale) && step.timeScale > 0 ? step.timeScale : 1;
    const fade = Number.isFinite(step.blendSeconds) ? Math.max(0, step.blendSeconds) : Math.max(0, fallbackFade);
    action.reset();
    action.enabled = true;
    action.setEffectiveWeight(1);
    action.setEffectiveTimeScale(scale);
    if (step.loop) {
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
    } else {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    if (previousAction && fade > 0) action.crossFadeFrom(previousAction, fade, false);
    else if (fade > 0) action.fadeIn(fade);
    action.play();
    const naturalDuration = clip.duration / scale;
    const requestedDuration = Number.isFinite(step.durationSeconds) ? Math.max(0, step.durationSeconds)
      : Number.isFinite(step.holdSeconds) ? Math.max(0, step.holdSeconds)
        : naturalDuration;
    active = { index, step, clip, action, elapsed: 0, isolated: currentOptions.isolate,
      duration: step.loop && !Number.isFinite(step.durationSeconds) && !Number.isFinite(step.holdSeconds)
        ? (index < sequence.length - 1 ? naturalDuration : Infinity)
        : requestedDuration,
      transitioning: false };
    onStep?.(step, { index, clip, action });
    if (index + 1 < sequence.length) void prepare(index + 1, runId);
    return true;
  };

  const beginNext = (fade, runId) => {
    if (!active || active.transitioning || active.index + 1 >= sequence.length) return;
    active.transitioning = true;
    const previous = active.action;
    void enterStep(active.index + 1, previous, runId, fade).then((started) => {
      if (!started && runId === generation) {
        active = { ...active, transitioning: false };
        if (active.elapsed >= active.duration) finish(runId, false);
      }
    });
  };

  const stopScenario = (details = {}) => {
    if (!scenarioRunActive) return;
    scenarioRunActive = false;
    currentOptions.onScenarioStop?.({ scenario: currentOptions.scenario, ...details });
  };

  const finish = (runId, completed) => {
    if (runId !== generation) return;
    const last = active;
    active = null;
    stopScenario({ completed, step: last?.step || null });
    if (completed) {
      if (last?.isolated) last.action.fadeOut(0.14);
      currentOptions.onComplete?.({ step: last?.step || null, index: last?.index ?? -1 });
    }
  };

  const play = async (steps, {
    startWeaponId = currentWeaponId,
    onWeaponChange: onWeaponChangeForRun = onWeaponChange,
    isolate = false,
    lockRootMotion = false,
    onComplete: onCompleteForRun = onComplete,
    scenario = null,
    onScenarioStart: onScenarioStartForRun = onScenarioStart,
    onScenarioUpdate: onScenarioUpdateForRun = onScenarioUpdate,
    onScenarioStop: onScenarioStopForRun = onScenarioStop,
  } = {}) => {
    if (!mixer || !target?.isObject3D || !Array.isArray(steps) || !steps.length || !steps.every(validStep)) return false;
    stop(0);
    const runId = ++generation;
    sequence = steps.map((step) => ({ ...step }));
    prepared = new Map();
    lastError = null;
    currentOptions = { isolate, lockRootMotion, onComplete: onCompleteForRun, scenario,
      onScenarioUpdate: onScenarioUpdateForRun, onScenarioStop: onScenarioStopForRun };
    currentWeaponId = startWeaponId;
    activeWeaponChange = onWeaponChangeForRun;
    if (scenario && onScenarioStartForRun) {
      const firstClip = await prepare(0, runId);
      if (!firstClip || runId !== generation) return false;
      scenarioRunActive = true;
      let ready;
      try { ready = await onScenarioStartForRun(scenario, sequence[0]); }
      catch (error) { lastError = error; ready = false; }
      if (runId !== generation) return false;
      if (ready === false) { stopScenario({ completed: false, rejected: true }); return false; }
    }
    const started = await enterStep(0, null, runId, crossFadeSeconds);
    if (!started) stopScenario({ completed: false, failed: true });
    return started;
  };

  const update = (deltaSeconds = 0) => {
    if (!active) return false;
    const delta = Math.max(0, Number(deltaSeconds) || 0);
    active.elapsed += delta;
    currentOptions.onScenarioUpdate?.(delta, { scenario: currentOptions.scenario, step: active.step,
      elapsed: active.elapsed, duration: active.duration });
    if (!Number.isFinite(active.duration)) return false;
    const nextIndex = active.index + 1;
    const next = sequence[nextIndex];
    const fade = Number.isFinite(next?.blendSeconds) ? Math.max(0, next.blendSeconds) : Math.max(0, crossFadeSeconds);
    if (next && active.elapsed >= Math.max(0, active.duration - fade)) beginNext(fade, generation);
    else if (!next && active.elapsed >= active.duration) finish(generation, true);
    return true;
  };

  const stop = (fadeSeconds = 0.08) => {
    generation++;
    stopScenario({ completed: false, cancelled: true, step: active?.step || null });
    if (active?.action) {
      if (fadeSeconds > 0) active.action.fadeOut(fadeSeconds);
      else active.action.stop();
    }
    active = null;
    sequence = [];
    prepared = new Map();
    currentOptions = { isolate: false, lockRootMotion: false, onComplete: null, scenario: null,
      onScenarioUpdate: null, onScenarioStop: null };
    return true;
  };

  return {
    play,
    update,
    stop,
    isPlaying: () => !!active,
    getCurrentStep: () => active ? { index: active.index, id: active.step.id || null,
      name: active.step.name || active.clip.name, pack: active.step.pack || active.clip.userData?.unrealAnimationPack || null,
      weaponId: active.step.weaponId || null, elapsed: active.elapsed, duration: active.duration } : null,
    getError: () => lastError,
  };
}
