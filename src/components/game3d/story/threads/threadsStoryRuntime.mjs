// The Threads of Our Pain on the owner's atlas map: the intro M01 -> M02 -> M03 and the story dragons.
// Owner, 2026-12-03: intro = M01-M03 with M03 as the dragon fight (the owner's Sumi-e Energy Dragon),
// NPCs as low-poly Meshy models (Aldren and the Moon Goddess first), +5 % damage per dragon defeated,
// dragon variants at a story site and on the floating islands. Positions are the atlas's (ownerAtlasWorld.mjs).
/* global CustomEvent */
import { createDialoguePlayer } from './threadsDialogue.mjs';
import { hasM02OwnerVoice } from './m02OwnerVoice.mjs';
import { MOON_SANCTUM_SITE } from './ownerMoonSanctumDragonFree.mjs';
import { moonFragmentSceneLayout, createGoddessMotion } from './moonFragmentNpcMotion.mjs';
import { THREADS_INTRO_TEXT, THREADS_INTRO_QUESTS, THREADS_BOSS_STAGES, THREADS_FIGHT_TEXT } from './threadsIntroScript.mjs';
import { syncThreadsQuestLog, threadsRewardsDue } from './threadsQuestLog.mjs';
import { createStoryDragonEncounter } from './storyDragonEncounter.mjs';
import { createDragonArenaIsolation } from './dragonArenaIsolation.mjs';
import { collectDragonPower, hasDragonPower } from './dragonPowerStore.mjs';
import { setStoryUi, bindStoryUiHandlers, resetStoryUi } from './threadsStoryUi.mjs';

/* global localStorage */

export const THREADS_SITES = Object.freeze({
  roadStart: Object.freeze({ x: 15, z: -158 }), // MAP02 Opening Forest Road, its northern end (box 48 x 120 around 15, -210)
  // FS_NPC_001. On the bridge deck: the road crosses the lake here, and (19, -204) is 2.6 m off the deck's
  // centre line, under its east railing, so he stood in the water (layout correction, 2026-12-05).
  aldren: Object.freeze({ x: 17.7, z: -201 }),
  clearing: Object.freeze({ x: -75, z: -330 }), // MAP03 Lunar Clearing
});

/**
 * The clearing's story places, from its centre. The atlas has its Moon Goddess Sanctuary Dais there (A63: a
 * 17 m stone disc with the Silver Seal crystal in the middle), so the woman and the fragment stand on the
 * dais's side the player arrives from (+z, the road); the twig clue and the wolf lie off the dais.
 */
export function clearingLayout(c = THREADS_SITES.clearing) {
  return {
    fragment: { x: c.x, z: c.z + 4.2 },
    goddess: { x: c.x, z: c.z + 5.7 }, // between the player and the fragment, facing it ("without turning")
    wolf: { x: c.x + 10, z: c.z - 7 },
    twig: { x: c.x - 11, z: c.z + 6 },
    safe: { x: c.x, z: c.z + 8 }, // behind her
    lookout: { x: c.x, z: c.z + 20 }, // the outer lookout, past the standing stones
  };
}

/** The atlas dais under the clearing (a wide cylinder at its centre): { x, z, r, top } or null. */
export function findClearingDais(scene, c = THREADS_SITES.clearing) {
  let best = null;
  scene?.updateMatrixWorld?.(true);
  scene?.traverse?.((o) => {
    const p = o.isMesh && o.geometry?.type === 'CylinderGeometry' ? o.geometry.parameters : null;
    if (!p) return;
    const e = o.matrixWorld.elements;
    const sx = Math.hypot(e[0], e[1], e[2]);
    const sy = Math.hypot(e[4], e[5], e[6]);
    const r = Math.max(p.radiusTop, p.radiusBottom) * sx;
    if (r < 6 || Math.hypot(e[12] - c.x, e[14] - c.z) > 1.5) return;
    const top = e[13] + (p.height * sy) / 2;
    if (!best || r > best.r) best = { x: e[12], z: e[14], r, top };
  });
  return best;
}

export const STORY_NPC_MODELS = Object.freeze({
  aldren: { url: '/game3d/story/npc/aldren_walk.glb', height: 1.78 },
  goddess: { url: '/game3d/story/npc/moon_goddess_walk.glb', height: 1.8 },
  // The only wolf in the game today (the faction mount); a wounded ordinary wolf model needs the owner's OK.
  wolf: { url: 'https://media.base44.com/files/public/6876751a602125f45f1861b9/238bac526_fantasy_armored_wolf_3d_model__1_.glb', height: 1.05 },
});

/**
 * The story dragons. Sites marked null wait for the map session's floating islands.
 * Owner, 2026-12-05: the first dragon (M03) has half its HP again (0.5 -> 0.25) and takes 15 % more damage from the
 * player; the dragons scale with the player's level only halfway ("50-50") from a level of their own
 * (storyDragonEncounter.mjs storyDragonLevel). Their own levels: M03 is 3, the level a new character has when M03
 * begins (threadsQuestLog.mjs: M01 is the 1 -> 2 step, M02 the 2 -> 3 step); the Sand Dragon is 29, MAP37's monster
 * level (ownerMonsterRoster.mjs monsterLevelAt(640, -300) = 27) plus the 2 it had over the player before. The island
 * dragons have no site yet, so no level: until they do, they keep the player's level + levelOffset.
 */
export const STORY_DRAGONS = Object.freeze([
  { def: { id: 'm03_fractured_beast', name: 'Fractured Beast', palette: 'black', barrier: true, hpScale: 0.25, damageScale: 1, playerDamageBonusPct: 15, level: 3, levelOffset: 0, story: 'M03' }, site: 'clearing' },
  { def: { id: 'sand_dragon_map37', name: 'Sand Dragon', palette: 'sand', barrier: false, hpScale: 1.6, damageScale: 1.25, level: 29, levelOffset: 2, story: null }, site: { x: 640, z: -300 }, after: 'done' },
  { def: { id: 'white_dragon_island', name: 'White Dragon', palette: 'white', barrier: false, hpScale: 2.2, damageScale: 1.5, level: null, levelOffset: 4, story: null }, site: null, after: 'done' },
  { def: { id: 'sumie_dragon_island', name: 'Ink Dragon', palette: 'sumie', barrier: false, hpScale: 2.2, damageScale: 1.5, level: null, levelOffset: 4, story: null }, site: null, after: 'done' },
]);

const STORAGE_KEY = 'fallenSky.threadsStory.v1';
const QUEST_ORDER = ['M01', 'M02', 'M03', 'done'];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function loadThreadsProgress(characterId) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const p = all?.[characterId];
    if (p && QUEST_ORDER.includes(p.quest)) return { quest: p.quest, flags: { ...(p.flags || {}) }, journal: [...(p.journal || [])] };
  } catch { /* no storage */ }
  return { quest: 'M01', flags: {}, journal: [] };
}

export function saveThreadsProgress(characterId, progress) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    all[characterId] = progress;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch { /* no storage */ }
}

/** How far the merchant's voice carries from his cart (M01 scene 3: he is "calling from the roadside"). */
export const MERCHANT_EARSHOT = 60;

/**
 * `getPlayer()` → { x, y, z, alive, maxHp, level, name } · `teleportPlayer(x, z, faceX, faceZ)`
 * `loadGltf(url)` → Promise<gltf> · `playAudio(url)` → HTMLAudioElement-like or null
 * `questLog` → the quest store's { getState, accept, report, complete } (threadsQuestLog.mjs): the chapters
 * then show in the Quest Logbook and HUD tracker. `awardStoryXp({ id, title, xp })` pays a chapter's
 * experience and returns true when it did. Both are optional: without them the story plays the same.
 */
export function createThreadsStoryRuntime({
  THREE, scene, world, sampleGroundY, getPlayer, teleportPlayer, loadGltf, characterId = 'default', getCharacterId = null,
  bossEntities, setBosses, enemyStatsFor, applyPlayerDamage, createCanvas, playAudio = null,
  voicesUrl = '/audio/fallen-sky/story/', fetchJson = null, questLog = null, awardStoryXp = null,
} = {}) {
  const groundAt = (x, z) => {
    const y = sampleGroundY?.(x, z);
    return Number.isFinite(y) ? y : (world?.getTerrainHeight?.(x, z) ?? 0);
  };
  // The character is read when the player is first there (the world is built before the character is active).
  let activeId = String(characterId);
  const progress = loadThreadsProgress(activeId);
  const flags = progress.flags;
  const save = () => saveThreadsProgress(activeId, progress);
  function adoptCharacter(id) {
    if (!id || id === activeId) return;
    activeId = id;
    const loaded = loadThreadsProgress(id);
    progress.quest = loaded.quest;
    progress.journal = loaded.journal;
    Object.keys(flags).forEach((k) => delete flags[k]);
    Object.assign(flags, loaded.flags);
    postFightStarted = false;
    merchantNearest = Infinity;
    stageBeat = null;
    logSignature = null; // the quest log is read again for this character
    applyProgressVisuals();
  }
  const entrance = THREADS_SITES.clearing;
  // The original map coordinates remain the M01 quest approach/return.
  // Runtime fixture worlds lacking the new site retain their old layout.
  const hasSanctum = Boolean(world?.moonSanctum);
  const C = hasSanctum ? (world.moonSanctum.site || MOON_SANCTUM_SITE) : entrance;
  const sanctumRemote = hasSanctum && dist(C, entrance) > 1;
  const layout = moonFragmentSceneLayout(C, world?.moonSanctum?.fragmentLocalPosition, clearingLayout(C));
  // Put the goddess on the broad first step, not on the narrow edge of the
  // upper dais; the existing clue and readiness gates keep their offsets.
  if (hasSanctum && !world?.moonSanctum?.fragmentLocalPosition) { layout.goddess.z = C.z + 7; layout.safe.z = C.z + 9.5; }
  const arrival = clearingLayout(entrance).fragment;
  const sanctumSpawn = { x: C.x, z: C.z + 12 };
  let postFightStarted = false;
  const withinSanctum = (p) => Math.hypot(p.x - C.x, p.z - C.z) < 30 &&
    (!Number.isFinite(p.y) || p.y >= C.y - 1);
  function enterSanctum() {
    if (!sanctumRemote) return;
    teleportPlayer?.(sanctumSpawn.x, sanctumSpawn.z, layout.goddess.x, layout.goddess.z);
  }
  function returnFromSanctum() {
    if (!sanctumRemote) return;
    const saved = flags.sanctumReturn;
    const valid = saved && Number.isFinite(saved.x) && Number.isFinite(saved.z) &&
      Math.hypot(saved.x - entrance.x, saved.z - entrance.z) <= 30;
    const p = valid ? saved : { x: entrance.x, z: entrance.z + 24 };
    teleportPlayer?.(p.x, p.z, THREADS_SITES.aldren.x, THREADS_SITES.aldren.z);
    delete flags.sanctumReturnPending;
    save();
  }
  let dais = findClearingDais(scene, C); // the atlas streams the clearing in: looked for again near it
  const surfaceAt = (x, z) => {
    // During construction/reload the streamed ground index may still point
    // at Wolfveil. Use the authored platform's known step heights for props.
    if (hasSanctum) {
      const radius = Math.hypot(x - C.x, z - C.z);
      if (radius < 5.6) return C.y + 1.3;
      if (radius < 8.2) return C.y + 0.7;
      if (radius < 32) return C.y + 0.2;
    }
    const g = groundAt(x, z);
    return dais && Math.hypot(x - dais.x, z - dais.z) < dais.r - 0.15 ? Math.max(g, dais.top) : g;
  };
  const root = new THREE.Group();
  root.name = 'Threads story';
  scene.add(root);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };

  // ---- voices ----
  let voiceFiles = {};
  Promise.resolve(fetchJson?.(`${voicesUrl}voices.json`)).then((j) => { voiceFiles = j?.lines || {}; }).catch(() => {});
  function playVoice(line) {
    const files = voiceFiles[line.id];
    if (!playAudio || !Array.isArray(files) || !files.length) return null;
    const audios = files.map((f) => playAudio(`${voicesUrl}${f}`)).filter(Boolean);
    if (!audios.length) return null;
    const first = audios[0];
    return {
      get duration() { return Number.isFinite(first.duration) ? first.duration : null; },
      stop() { audios.forEach((a) => { try { a.pause(); } catch { /* ignore */ } }); },
    };
  }
  const dialogue = createDialoguePlayer({
    playVoice, setUi: setStoryUi,
    ownerVoiceReady: () => !!playAudio && hasM02OwnerVoice(voiceFiles),
    heroName: () => getPlayer?.()?.name || 'You',
    onFlag: (f) => { flags[f] = true; save(); },
  });
  bindStoryUiHandlers({ choose: (id) => dialogue.choose(id), skip: () => dialogue.skip() });
  const questTitle = () => THREADS_INTRO_QUESTS.find((q) => q.id === progress.quest) || null;
  const publish = (patch = {}) => setStoryUi({ quest: questTitle(), journal: [...progress.journal], ...patch });
  const addJournal = (text) => { if (text && !progress.journal.includes(text)) progress.journal.push(text); save(); publish(); };
  let noticeTimer = 0;
  let noticeKind = null;
  const noticeQueue = []; // [text, seconds, kind]
  /**
   * A short notice. `after: true` waits for the one on screen instead of replacing it (rewards, a stage's
   * hint after its card). `kind` lets a group be taken back when it is out of date (dropNotices).
   */
  const notice = (text, seconds = 4, { after = false, kind = null } = {}) => {
    if (after && noticeTimer > 0) { noticeQueue.push([text, seconds, kind]); return; }
    noticeTimer = seconds;
    noticeKind = kind;
    setStoryUi({ notice: text });
  };
  function nextNotice() {
    const next = noticeQueue.shift();
    if (next) notice(next[0], next[1], { kind: next[2] });
    else { noticeTimer = 0; noticeKind = null; setStoryUi({ notice: null }); }
  }
  /** Takes back every notice of a kind, on screen or waiting (a stage's card once the stage is over). */
  function dropNotices(kind) {
    for (let i = noticeQueue.length - 1; i >= 0; i--) if (noticeQueue[i][2] === kind) noticeQueue.splice(i, 1);
    if (noticeTimer > 0 && noticeKind === kind) nextNotice();
  }

  // ---- the clearing's pieces (cheap unlit materials) ----
  const glowMat = keep(new THREE.MeshBasicMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0.85, depthWrite: false }));
  const sanctumFragment = world?.moonSanctum?.fragmentGroup || null;
  // The live owner atlas always exposes fragmentGroup; legacy fixture worlds may use the fallback.
  const fragment = sanctumFragment ? null : new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.42, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xcfe8ff })));
  const fragmentVisual = sanctumFragment || fragment;
  const setFragmentVisible = (visible) => {
    if (sanctumFragment && world.moonSanctum.setFragmentQuestVisible) world.moonSanctum.setFragmentQuestVisible(visible);
    else fragmentVisual.visible = visible;
  };
  function fragmentWorldPosition() {
    if (!sanctumFragment) return fragment.position.clone();
    sanctumFragment.updateWorldMatrix(true, false);
    return sanctumFragment.getWorldPosition(new THREE.Vector3());
  }
  function seatFragment() {
    if (sanctumFragment) return;
    const p = hasSanctum && progress.quest === 'M01' ? arrival : layout.fragment;
    fragment.position.set(p.x, surfaceAt(p.x, p.z) + 1.35, p.z);
  }
  seatFragment();
  setFragmentVisible(false);
  if (!sanctumFragment) root.add(fragmentVisual);
  const halo = sanctumFragment ? null : new THREE.Mesh(keep(new THREE.SphereGeometry(0.9, 16, 10)), keep(new THREE.MeshBasicMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.18, depthWrite: false })));
  if (halo) fragmentVisual.add(halo);
  const barrierMat = keep(new THREE.MeshBasicMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
  const barrier = new THREE.Mesh(keep(new THREE.SphereGeometry(sanctumFragment ? 9.2 : 4.2, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2)), barrierMat);
  barrier.position.set(layout.fragment.x, surfaceAt(layout.fragment.x, layout.fragment.z), layout.fragment.z);
  barrier.visible = false;
  barrier.raycast = () => {};
  root.add(barrier);
  const twig = new THREE.Group();
  twig.position.set(layout.twig.x, surfaceAt(layout.twig.x, layout.twig.z), layout.twig.z);
  const stick = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.03, 0.04, 0.9, 5)), keep(new THREE.MeshBasicMaterial({ color: 0x5b4632 })));
  stick.rotation.z = Math.PI / 2.4;
  stick.position.y = 0.12;
  const mote = new THREE.Mesh(keep(new THREE.SphereGeometry(0.14, 10, 8)), glowMat);
  // a faint thread of light over the clue, so it can be found from the clearing
  const moteBeam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.05, 3, 6, 1, true)), keep(new THREE.MeshBasicMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.3, depthWrite: false })));
  moteBeam.position.y = 1.9;
  mote.position.y = 0.45;
  const shadowMat = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
  const twigShadows = [0.5, -0.5].map((a) => {
    const s = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.95, 0.08)), shadowMat);
    s.rotation.set(-Math.PI / 2, 0, a);
    s.position.y = 0.02;
    return s;
  });
  twig.add(stick, mote, moteBeam, ...twigShadows);
  twig.visible = false;
  root.add(twig);
  const ringGeo = keep(new THREE.RingGeometry(1.3, 1.6, 32));
  const ringMat = keep(new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  const makeRing = (p) => {
    const r = new THREE.Mesh(ringGeo, ringMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(p.x, surfaceAt(p.x, p.z) + 0.06, p.z);
    r.visible = false;
    root.add(r);
    return r;
  };
  const safeRing = makeRing(layout.safe);
  const lookoutRing = makeRing(layout.lookout);
  const wolfShadow = new THREE.Mesh(keep(new THREE.CircleGeometry(1, 20)), shadowMat);
  wolfShadow.rotation.x = -Math.PI / 2;
  wolfShadow.scale.set(1.1, 0.55, 1);
  wolfShadow.position.set(layout.wolf.x, surfaceAt(layout.wolf.x, layout.wolf.z) + 0.04, layout.wolf.z);
  root.add(wolfShadow);

  // the falling light (M01 scene 3)
  const streak = new THREE.Mesh(keep(new THREE.SphereGeometry(1.1, 12, 8)), keep(new THREE.MeshBasicMaterial({ color: 0xeaf6ff })));
  streak.visible = false;
  root.add(streak);
  const trailCount = 24;
  const trailGeo = keep(new THREE.BufferGeometry());
  trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(trailCount * 3), 3));
  const trail = new THREE.Line(trailGeo, keep(new THREE.LineBasicMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.8 })));
  trail.frustumCulled = false;
  trail.visible = false;
  root.add(trail);
  let skyFall = null; // { t, from, to }

  // dust (the wolf's change, M03 scene 1)
  const dustMat = keep(new THREE.MeshBasicMaterial({ color: 0x3a3530, transparent: true, opacity: 0.7, depthWrite: false }));
  const dustGeo = keep(new THREE.IcosahedronGeometry(0.35, 0));
  const dust = [];
  let dustT = -1;
  function burstDust(p) {
    const y = surfaceAt(p.x, p.z);
    for (let i = 0; i < 22; i++) {
      const m = dust[i] || new THREE.Mesh(dustGeo, dustMat);
      if (!dust[i]) { dust.push(m); root.add(m); }
      const a = (i / 22) * Math.PI * 2;
      m.position.set(p.x, y + 0.3, p.z);
      m.userData.v = new THREE.Vector3(Math.cos(a) * (1.5 + (i % 4)), 1.2 + (i % 3) * 0.8, Math.sin(a) * (1.5 + (i % 4)));
      m.visible = true;
    }
    dustT = 0;
  }

  // ---- NPC models ----
  const npcs = {};
  function placeModel(key, gltf, at, { poseTime = 0.27, animate = false } = {}) {
    const spec = STORY_NPC_MODELS[key];
    const model = gltf.scene;
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const s = size.y > 0 ? spec.height / size.y : 1;
    model.scale.multiplyScalar(s);
    model.position.y -= box.min.y * s;
    const holder = new THREE.Group();
    holder.name = `Threads ${key}`;
    holder.add(model);
    holder.position.set(at.x, surfaceAt(at.x, at.z), at.z);
    root.add(holder);
    let mixer = null;
    let action = null;
    const motion = key === 'goddess' ? createGoddessMotion(THREE, model, holder, gltf.animations || []) : null;
    if (!motion && gltf.animations?.length) {
      mixer = new THREE.AnimationMixer(model);
      action = mixer.clipAction(gltf.animations[0]);
      action.play();
      action.paused = !animate;
      action.time = poseTime;
      mixer.update(0);
    }
    npcs[key] = { holder, model, mixer, action, motion, yaw: 0 };
    return npcs[key];
  }
  function hideAtlasMarker(npcId) {
    world?.npcMarkersGroup?.children?.forEach((g) => {
      if (g.children?.some((c) => c.userData?.data?.id === npcId)) g.children.forEach((c) => { c.visible = false; });
    });
  }
  const loads = [];
  if (loadGltf) {
    hideAtlasMarker('FS_NPC_001');
    loads.push(loadGltf(STORY_NPC_MODELS.aldren.url).then((g) => placeModel('aldren', g, THREADS_SITES.aldren)).catch(() => null));
    loads.push(loadGltf(STORY_NPC_MODELS.goddess.url).then((g) => {
      const n = placeModel('goddess', g, layout.goddess);
      n.holder.rotation.y = Math.PI; // facing the fragment (south)
      n.yaw = Math.PI;
      return n;
    }).catch(() => null));
    loads.push(loadGltf(STORY_NPC_MODELS.wolf.url).then((g) => {
      const n = placeModel('wolf', g, layout.wolf, { poseTime: 0 });
      n.model.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m?.color?.multiplyScalar?.(0.55)); // dusted with soil
      });
      n.holder.rotation.y = Math.atan2(layout.goddess.x - layout.wolf.x, layout.goddess.z - layout.wolf.z);
      n.holder.position.y -= 0.22; // lying low beside the root
      n.holder.visible = progress.quest === 'M01' || progress.quest === 'M02';
      return n;
    }).catch(() => null));
  }
  const ready = Promise.all(loads);

  /** Sets every clearing piece on the surface under it (again once the atlas dais has streamed in). */
  function seatClearingPieces() {
    const at = (o, p, lift = 0) => { if (o) o.position.y = surfaceAt(p.x, p.z) + lift; };
    seatFragment();
    at(barrier, layout.fragment);
    at(twig, layout.twig);
    at(safeRing, layout.safe, 0.06);
    at(lookoutRing, layout.lookout, 0.06);
    at(wolfShadow, layout.wolf, 0.04);
    at(npcs.goddess?.holder, layout.goddess);
    if (npcs.wolf) npcs.wolf.holder.position.y = surfaceAt(layout.wolf.x, layout.wolf.z) - 0.22;
  }
  ready.then(() => seatClearingPieces());
  let daisLookT = 0;

  function faceToward(key, p, dt) {
    const n = npcs[key];
    if (!n) return;
    const target = Math.atan2(p.x - n.holder.position.x, p.z - n.holder.position.z);
    let d = target - n.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    n.yaw += d * Math.min(1, dt * 3);
    n.holder.rotation.y = n.yaw;
  }

  // ---- dragons ----
  const dragons = new Map(); // id -> { entry, fight }
  // During a dragon's fight, only its arena (and the altar at it) loads, in a shade (owner 2026-12-05)
  const arenaIsolation = createDragonArenaIsolation({ THREE, scene, world, groundAt });
  const fightingArenas = () => {
    const out = [];
    dragons.forEach((rec, id) => {
      const s = rec.started ? rec.fight.getState().state : null;
      if (s === 'fight' || s === 'dying') out.push({ id, center: rec.center });
    });
    return out;
  };
  let fightClock = 0;
  function buildDragon(entry) {
    if (dragons.has(entry.def.id)) return dragons.get(entry.def.id);
    const center = entry.site === 'clearing' ? C : entry.site;
    const isStory = entry.def.id === 'm03_fractured_beast';
    const fight = createStoryDragonEncounter({
      THREE, scene, def: entry.def, arenaCenter: center, sampleGroundY: groundAt, getPlayer,
      applyPlayerDamage, bossEntities, setBosses, enemyStatsFor, createCanvas,
      getBarrierTarget: isStory ? () => layout.fragment : () => null,
      onStage: (stage) => enterStage(entry, stage),
      onBarrierThreat: () => notice(THREADS_FIGHT_TEXT.barrierThreat, 3.5),
      onInterrupt: () => notice(THREADS_FIGHT_TEXT.interrupted, 3),
      onBarrierHit: (left) => {
        barrierFlash = 1;
        barrierMat.opacity = 0.04 + 0.03 * left;
        if (left > 0) notice(THREADS_FIGHT_TEXT.barrierHit(left), 4);
      },
      onBarrierBroken: () => notice(THREADS_FIGHT_TEXT.barrierBroken),
      onReset: (reason) => {
        barrierMat.opacity = 0.1;
        stageBeat = null;
        dropNotices('stage');
        if (reason === 'left-arena') notice(THREADS_FIGHT_TEXT.leftArena);
        else if (reason === 'player-down') notice(THREADS_FIGHT_TEXT.playerDown);
      },
      onDefeat: (boss) => onDragonDefeated(entry, boss),
    });
    const rec = { entry, fight, center, started: false };
    dragons.set(entry.def.id, rec);
    return rec;
  }
  function dropDragon(id) {
    const rec = dragons.get(id);
    if (!rec) return;
    rec.fight.dispose();
    dragons.delete(id);
  }
  let barrierFlash = 0;

  // ---- the fight's three stages (storyDragonEncounter.mjs: above 70 % HP, above 35 %, below) ----
  // Each stage opens with its written card. M03's stages are also spoken: stage 1 has scene 2's exchange
  // (updateM03, a few seconds into the fight), stage 2 and 3 have the beat their card names.
  let stageBeat = null; // { beatId, left, dragonId, stage, needs, waits }: a stage's spoken beat, not yet due
  function enterStage(entry, stage) {
    const cards = THREADS_BOSS_STAGES[entry.def.id] || THREADS_BOSS_STAGES.default;
    const card = cards.find((c) => c.stage === stage);
    if (!card) return;
    // The card, then its hint. The first card follows a reward notice still on screen; the later ones are
    // news and replace what is there.
    dropNotices('stage'); // the stage before it is over: its card and hint are out of date
    notice(`Stage ${stage} of ${cards.length} · ${card.name}`, 3, { after: stage === 1, kind: 'stage' });
    notice(card.hint, 4.5, { after: true, kind: 'stage' });
    stageBeat = card.beat
      ? { beatId: card.beat, left: card.beatDelay || 0, dragonId: entry.def.id, stage, needs: card.beatNeeds || null, waits: !!card.beatWaits }
      : null;
  }
  function updateStageBeat(dt) {
    if (!stageBeat) return;
    const state = dragons.get(stageBeat.dragonId)?.fight.getState();
    if (!state || state.state !== 'fight' || state.stage !== stageBeat.stage) { stageBeat = null; return; }
    stageBeat.left -= dt;
    if (stageBeat.left > 0) return;
    if (stageBeat.needs && !dialogue.played.has(stageBeat.needs)) { stageBeat = null; return; }
    if (stageBeat.waits && dialogue.busy) return; // it does not talk over the lines before it
    dialogue.play(stageBeat.beatId, null, { again: true });
    stageBeat = null;
  }

  // A defeated dragon drops loot like every boss: the game's boss roll (gear 90 %, an armor-pack piece 35 %, and
  // the usual materials), through the same loot layer as any kill (GameWorldLootLayer.jsx), on the ground under it.
  function dropDragonLoot(entry, boss) {
    const target = globalThis.window;
    if (!target?.dispatchEvent || typeof CustomEvent !== 'function') return false;
    const at = boss?.hudAnchor || boss?.group?.position || (dragons.get(entry.def.id)?.center ?? null);
    if (!at) return false;
    const x = Number(at.x) || 0, z = Number(at.z) || 0;
    target.dispatchEvent(new CustomEvent('enemyLootDrop', { detail: {
      enemyId: `story_dragon_${entry.def.id}`, tier: 'boss', isBoss: true,
      enemyLevel: boss?.level ?? null, x, y: groundAt(x, z), z,
    } }));
    return true;
  }
  function onDragonDefeated(entry, boss) {
    stageBeat = null;
    dropNotices('stage');
    const first = collectDragonPower(entry.def.id);
    if (first) notice(`Dragon power collected: +5 % damage (${boss?.name || entry.def.name})`, 6);
    dropDragonLoot(entry, boss);
    if (entry.def.id !== 'm03_fractured_beast') { setTimeout0(() => dropDragon(entry.def.id)); return; }
    flags.beastDefeated = true; // M03's defeat: its experience is due now, the chapter ends after the aftermath
    if (hasSanctum) flags.sanctumDragonDefeated = true;
    save();
    finishStoryDragon(entry.def.id);
  }
  function finishStoryDragon(id) {
    if (postFightStarted) return;
    postFightStarted = true;
    setStoryUi({ objective: null });
    barrier.visible = true;
    const finish = () => {
      addJournal(THREADS_INTRO_TEXT.m03Journal);
      fadeT = 0; // a quiet loss of awareness (M03 scene 3); M04 is not built yet
      progress.quest = 'done';
      if (hasSanctum) flags.sanctumReturnPending = true;
      save();
      publish({ objective: null });
      if (hasSanctum) {
        if (getPlayer?.()?.alive !== false && getPlayer?.()) returnFromSanctum();
      }
      setTimeout0(() => dropDragon(id));
    };
    if (!dialogue.play('m03_after', finish, { again: true })) finish();
  }
  const later = [];
  const setTimeout0 = (fn) => later.push(fn);
  let fadeT = -1;

  // ---- quest flow ----
  let t = 0;
  let nearMerchant = false;
  let placedOnRoad = false;
  let m02LeftOnce = false;
  let merchantNearest = Infinity; // how close the player has come to the merchant without stopping
  /** The objective the story shows for where M01 and M02 stand (M03's is set when the fight begins). */
  function objectiveNow() {
    const T = THREADS_INTRO_TEXT;
    if (progress.quest === 'M01') return flags.skyLines ? T.m01Journal : flags.merchant ? T.m01Onward : T.m01Road;
    if (progress.quest === 'M02') {
      if (!flags.meet) return T.m02Objective;
      if (flags.readyBeat || (flags.twig && flags.wolf)) return T.m02Stand;
      return flags.twig ? T.m02Moves : T.m02Edge;
    }
    return null;
  }
  const refreshObjective = () => publish({ objective: objectiveNow() });
  function applyProgressVisuals() {
    // The game was left while the light was falling: it has fallen (M01: "If after rupture, persist the sky
    // seam and residual clearing glow; no duplicate cinematics"). Without this the cue never finished.
    if (progress.quest === 'M01' && flags.sky && !flags.skyLines && !skyFall) {
      flags.skyLines = true;
      flags.skyAlone = true;
      if (!progress.journal.includes(THREADS_INTRO_TEXT.m01Journal)) progress.journal.push(THREADS_INTRO_TEXT.m01Journal);
      save();
    }
    refreshObjective();
    seatFragment();
    setFragmentVisible(progress.quest !== 'M01' || !!flags.sky);
    barrier.visible = progress.quest !== 'M01';
    if (npcs.wolf) npcs.wolf.holder.visible = progress.quest === 'M01' || progress.quest === 'M02';
  }
  applyProgressVisuals();
  function startSkyFall() {
    flags.sky = true;
    save();
    const to = fragmentWorldPosition();
    const from = new THREE.Vector3(entrance.x + 140, groundAt(entrance.x, entrance.z) + 170, entrance.z - 120);
    skyFall = { t: 0, from, to, duration: 3.2 };
    streak.visible = true;
    trail.visible = true;
    const pos = trailGeo.attributes.position;
    for (let i = 0; i < trailCount; i++) pos.setXYZ(i, from.x, from.y, from.z);
    pos.needsUpdate = true;
  }

  function landFragment() {
    streak.visible = false;
    trail.visible = false;
    setFragmentVisible(true);
    skyFall = null;
  }

  function updateM01(p, dt) {
    if (!placedOnRoad && !flags.sky) { // each world entry until the light has fallen: the intro starts on the road
      placedOnRoad = true;
      flags.teleported = true;
      save();
      teleportPlayer?.(THREADS_SITES.roadStart.x, THREADS_SITES.roadStart.z, THREADS_SITES.aldren.x, THREADS_SITES.aldren.z);
      t = 0;
    }
    if (!flags.opened && t > 1.5) { flags.opened = true; save(); dialogue.play('m01_open'); }
    const dMerchant = dist(p, THREADS_SITES.aldren);
    if (dMerchant < 10) faceToward('aldren', p, dt);
    if (!flags.merchant && dMerchant < 9) {
      flags.merchant = true;
      save();
      dialogue.play('m01_merchant', () => addJournal(THREADS_INTRO_TEXT.m01Note));
      refreshObjective();
    }
    // M01 scene 2: "If the player never approaches, proximity voice ... communicate the warning". He passed
    // the cart without stopping and is walking away: the merchant calls after him.
    if (!flags.merchant && !flags.sky) {
      merchantNearest = Math.min(merchantNearest, dMerchant);
      if (merchantNearest < 30 && dMerchant > Math.max(14, merchantNearest + 8) && !dialogue.busy) {
        flags.merchant = true;
        flags.merchantCalled = true;
        save();
        dialogue.play('m01_merchant_call');
        refreshObjective();
      }
    }
    if (dialogue.choosing && dMerchant > 14 && !flags.sky) dialogue.walkAway();
    // the merchant's last answer is still open and he is out of earshot: the choice closes
    if (dialogue.choosing && flags.skyLines && dMerchant > MERCHANT_EARSHOT) dialogue.closeChoices();
    const dClearing = dist(p, entrance);
    if (!flags.sky && ((flags.merchant && !dialogue.busy && dMerchant > 16) || dClearing < 70)) startSkyFall();
    if (flags.sky && dMerchant < 7 && !nearMerchant && !dialogue.busy && flags.skyLines) {
      nearMerchant = true;
      dialogue.play('m01_return', null, { again: true });
    }
    if (dMerchant > 12) nearMerchant = false;
    // "That's not lightning." belongs to the ridge path, at a distant glow: a little further on when he has
    // only just said his line about the light (he saw it fall from near the clearing)
    if (flags.skyLines && !flags.glow && dClearing < (flags.skyAlone ? 55 : 75)) { flags.glow = true; save(); dialogue.play('m01_glow'); }
    if (dClearing < 24) {
      if (skyFall) landFragment();
      setFragmentVisible(true);
      if (!flags.skyLines) addJournal(THREADS_INTRO_TEXT.m01Journal);
      if (sanctumRemote) flags.sanctumReturn = { x: p.x, z: p.z };
      progress.quest = 'M02';
      seatFragment();
      barrier.visible = true;
      save();
      publish({ objective: THREADS_INTRO_TEXT.m02Objective });
      if (hasSanctum) enterSanctum();
    }
  }

  function updateM02(p, dt) {
    const dGoddess = dist(p, layout.goddess);
    twig.visible = true;
    if (!flags.meet && (dGoddess < 13 || dist(p, layout.wolf) < 7.5)) { flags.meet = true; save(); dialogue.play('m02_meet'); refreshObjective(); }
    if (flags.meet && !flags.twig && dist(p, layout.twig) < 2.5) { flags.twig = true; save(); dialogue.play('m02_twig'); refreshObjective(); }
    if (flags.meet && !flags.wolf && dist(p, layout.wolf) < 7.5) { flags.wolf = true; save(); wolfShadowT = 0; dialogue.play('m02_wolf'); refreshObjective(); }
    if (flags.meet && flags.twig && flags.wolf && !flags.readyBeat && !dialogue.busy) {
      flags.readyBeat = true;
      save();
      dialogue.play('m02_ready');
      refreshObjective();
    }
    safeRing.visible = !!flags.readyBeat;
    lookoutRing.visible = !!flags.readyBeat;
    if (flags.readyBeat && !dialogue.speaking && (dist(p, layout.safe) < 2.2 || dist(p, layout.lookout) < 2.6)) {
      dialogue.closeChoices();
      safeRing.visible = false;
      lookoutRing.visible = false;
      twig.visible = false;
      progress.quest = 'M03';
      save();
      publish({ objective: null });
      return;
    }
    const dC = dist(p, C);
    if (!sanctumRemote && dC > 45 && !m02LeftOnce && flags.meet) { m02LeftOnce = true; dialogue.play('m02_leaving', null, { again: true }); }
    if (dC < 30) m02LeftOnce = false;
    if (sanctumFragment) faceToward('goddess', layout.fragment, dt);
    else if (dGoddess < 8) faceToward('goddess', p, dt);
  }

  function updateM03(p, dt) {
    if (hasSanctum && flags.sanctumDragonDefeated) {
      finishStoryDragon(STORY_DRAGONS[0].def.id);
      return;
    }
    const rec = buildDragon(STORY_DRAGONS[0]);
    if (!rec.started) {
      if (!rec.rising && dist(p, C) < 32) {
        rec.rising = true;
        burstDust(layout.wolf);
        if (npcs.wolf) npcs.wolf.holder.visible = false;
        wolfShadow.visible = false;
        rec.fight.showIdle();
        const begin = () => {
          rec.started = true;
          rec.fight.start();
          fightClock = 0;
          publish({ objective: THREADS_INTRO_TEXT.m03Objective });
        };
        if (!dialogue.play('m03_rise', begin)) begin();
      }
      return;
    }
    if (rec.fight.getState().state === 'fight') {
      fightClock += dt;
      if (fightClock > 8) dialogue.play('m03_speaks');
    }
  }

  function updateDragonSites(p) {
    for (const entry of STORY_DRAGONS.slice(1)) {
      if (!entry.site || progress.quest !== entry.after || hasDragonPower(entry.def.id)) continue;
      const d = dist(p, entry.site);
      const rec = dragons.get(entry.def.id);
      if (!rec && d < 160) buildDragon(entry).fight.showIdle();
      else if (rec && d > 260 && rec.fight.getState().state !== 'dying') dropDragon(entry.def.id);
      else if (rec && !rec.started && d < 34) { rec.started = true; rec.fight.start(); }
    }
  }

  // ---- the Quest Logbook and the chapters' experience (threadsQuestLog.mjs) ----
  // The log is brought in line with the story when the story changes, and looked at again every few seconds
  // (a chapter abandoned in the logbook, a quest store that loaded after the story). Experience is paid
  // once per character: `flags.rewarded` is saved with the story's progress.
  let logSignature = null;
  let logRecheck = 0;
  // What the log shows of the story, as one number (the chapter and the flags its steps follow): cheap to
  // compare every frame.
  const logKey = () => QUEST_ORDER.indexOf(progress.quest) * 64 + (flags.merchant ? 1 : 0) + (flags.skyLines ? 2 : 0) +
    (flags.meet ? 4 : 0) + (flags.twig ? 8 : 0) + (flags.wolf ? 16 : 0) + (flags.beastDefeated || flags.sanctumDragonDefeated ? 32 : 0);
  function syncQuestLog(dt) {
    if (!questLog && !awardStoryXp) return;
    if (getCharacterId && !getCharacterId()) return; // no character yet: nothing to write to
    logRecheck -= dt;
    const signature = logKey();
    if (signature === logSignature && logRecheck > 0) return;
    logSignature = signature;
    logRecheck = 5;
    if (questLog) syncThreadsQuestLog(progress, questLog);
    if (!awardStoryXp) return;
    const paidNow = [];
    for (const due of threadsRewardsDue(progress)) {
      if (awardStoryXp(due) !== true) continue; // not paid: it stays due
      flags.rewarded = { ...(flags.rewarded || {}), [due.id]: true };
      paidNow.push(due);
    }
    if (!paidNow.length) return;
    save();
    const xp = paidNow.reduce((sum, r) => sum + r.xp, 0);
    notice(paidNow.length === 1 ? `${paidNow[0].title}: +${xp} XP` : `Story chapters: +${xp} XP`, 5, { after: true });
  }

  let wolfShadowT = -1;
  const v = new THREE.Vector3();

  function update(delta) {
    const dt = Math.min(Math.max(Number(delta) || 0, 0), 0.1);
    t += dt;
    while (later.length) later.shift()();
    const p = getPlayer?.();
    // The world can tick behind character selection. Keep waiting while no character is
    // active, then follow the selected character instead of binding story progress to "default".
    if (p && getCharacterId) {
      const id = getCharacterId();
      if (id) adoptCharacter(String(id));
    }
    dialogue.update(dt);
    // A notice is not on screen during a conversation or the fade (ThreadsStoryOverlay): its time waits,
    // so a reward told at that moment is still read afterwards.
    if (noticeTimer > 0 && !dialogue.conversing && fadeT < 0) {
      noticeTimer -= dt;
      if (noticeTimer <= 0) nextNotice();
    }
    // pieces
    if (fragmentVisual.visible && fragment) { fragment.rotation.y += dt * 0.6; fragment.rotation.x = Math.sin(t * 0.7) * 0.3; halo?.scale.setScalar(1 + Math.sin(t * 2.1) * 0.08); }
    if (barrierFlash > 0) { barrierFlash = Math.max(0, barrierFlash - dt * 1.5); barrier.scale.setScalar(1 - barrierFlash * 0.12); }
    mote.position.y = 0.45 + Math.sin(t * 2) * 0.06;
    twigShadows[1].rotation.z = -0.5 + Math.sin(t * 0.9) * 0.35; // the second shadow does not follow the light
    if (skyFall) {
      skyFall.t += dt;
      const k = Math.min(1, skyFall.t / skyFall.duration);
      v.lerpVectors(skyFall.from, skyFall.to, k * k);
      streak.position.copy(v);
      streak.scale.setScalar(Math.max(0.3, 1 - k * 0.7));
      const pos = trailGeo.attributes.position;
      for (let i = trailCount - 1; i > 0; i--) pos.setXYZ(i, pos.getX(i - 1), pos.getY(i - 1), pos.getZ(i - 1));
      pos.setXYZ(0, v.x, v.y, v.z);
      pos.needsUpdate = true;
      if (k >= 1) {
        landFragment();
        flags.skyLines = true;
        // The exchange is with the merchant "calling from the roadside" (M01 scene 3). Out of his earshot
        // the hero says his own line and nobody answers.
        const heard = !!p && dist(p, THREADS_SITES.aldren) <= MERCHANT_EARSHOT;
        if (!heard) flags.skyAlone = true;
        save();
        dialogue.play(heard ? 'm01_sky' : 'm01_sky_alone', () => { addJournal(THREADS_INTRO_TEXT.m01Journal); });
        publish({ objective: THREADS_INTRO_TEXT.m01Journal });
      }
    }
    if (wolfShadowT >= 0) {
      wolfShadowT += dt;
      const k = Math.min(1, wolfShadowT / 2.5); // the shadow expands and turns before the body moves
      wolfShadow.scale.set(1.1 + k * 1.3, 0.55 + k * 0.5, 1);
      wolfShadow.rotation.z = k * 0.9;
    }
    if (dustT >= 0) {
      dustT += dt;
      dust.forEach((m) => { m.position.addScaledVector(m.userData.v, dt); m.userData.v.y -= dt * 1.2; m.rotation.x += dt * 2; });
      dustMat.opacity = Math.max(0, 0.7 * (1 - dustT / 1.8));
      if (dustT > 1.8) { dust.forEach((m) => { m.visible = false; }); dustT = -1; dustMat.opacity = 0.7; }
    }
    if (fadeT >= 0) {
      fadeT += dt;
      const f = fadeT < 2 ? fadeT / 2 : fadeT < 3.5 ? 1 : Math.max(0, 1 - (fadeT - 3.5) / 1.5);
      setStoryUi({ fade: f });
      if (fadeT > 5) { fadeT = -1; setStoryUi({ fade: 0 }); }
    }
    Object.values(npcs).forEach((n) => { if (n.motion) n.motion.update(dt); else n.mixer?.update(dt); });
    if (p && !dais && dist(p, C) < 140 && (daisLookT -= dt) <= 0) {
      daisLookT = 1;
      dais = findClearingDais(scene, C);
      if (dais) seatClearingPieces();
    }
    if (p) {
      // A respawn, reload or fall must not strand the player outside the
      // remote arena while this mission is active. Preserve the return point.
      if (sanctumRemote && p.alive !== false && flags.sanctumReturnPending && progress.quest === 'done') {
        returnFromSanctum();
        return;
      }
      if (sanctumRemote && p.alive !== false && (progress.quest === 'M02' || progress.quest === 'M03') && !withinSanctum(p)) {
        enterSanctum();
        return;
      }
      if (progress.quest === 'M01') updateM01(p, dt);
      else if (progress.quest === 'M02') updateM02(p, dt);
      else if (progress.quest === 'M03') updateM03(p, dt);
      updateDragonSites(p);
      if (progress.quest === 'M03' || progress.quest === 'done') faceToward('aldren', p, dt);
      syncQuestLog(dt);
    }
    dragons.forEach((rec) => rec.fight.update(dt));
    if (p) arenaIsolation.update(fightingArenas(), p);
    updateStageBeat(dt);
  }

  function dispose() {
    arenaIsolation.dispose();
    dialogue.stop();
    Object.values(npcs).forEach(n => n.motion?.dispose());
    dragons.forEach((rec) => rec.fight.dispose());
    dragons.clear();
    scene.remove(root);
    root.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        if (!disposables.includes(o.geometry)) o.geometry?.dispose?.();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { if (m && !disposables.includes(m)) { m.map?.dispose?.(); m.dispose?.(); } });
      }
    });
    disposables.forEach((d) => d.dispose?.());
    resetStoryUi();
  }

  return {
    update, dispose, ready, progress, layout, dialogue, dragons, npcs,
    /** The arena that alone is loaded now (a dragon fight), or null. */
    getIsolatedArena: () => arenaIsolation.active,
    getDragon: (id = 'm03_fractured_beast') => dragons.get(id)?.fight || null,
    /** QA and the play-through: move the player (the game's own teleport, ground and streaming). */
    teleport: (x, z, faceX, faceZ) => teleportPlayer?.(x, z, faceX, faceZ),
    /** Test hook: jump to a quest (keeps what the quest before it would have set). */
    jumpTo(quest) {
      if (!QUEST_ORDER.includes(quest)) return false;
      dialogue.stop();
      progress.quest = quest;
      if (quest !== 'done') { delete flags.sanctumDragonDefeated; delete flags.sanctumReturnPending; postFightStarted = false; }
      seatFragment();
      Object.assign(flags, { teleported: true, opened: true });
      if (quest !== 'M01') { Object.assign(flags, { merchant: true, sky: true, skyLines: true, glow: true }); setFragmentVisible(true); barrier.visible = true; }
      if (quest === 'M03' || quest === 'done') Object.assign(flags, { meet: true, twig: true, wolf: true, readyBeat: true });
      save();
      logSignature = null;
      stageBeat = null;
      refreshObjective();
      return true;
    },
  };
}
