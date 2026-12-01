import {retargetAvatarClip} from '@/components/onboarding/retargetAvatarClip';
import { base44 } from '@/api/base44Client';
import {createPlayerMovementFallbackClips} from './playerMovementFallbackClips';
import {nativePlayerAnimationClips} from './playerNativeAnimationClips';
import { withUprightStanding } from './uprightStandingClip.js';
import {resolvePlayerAnimationKey, uploadedPlayerAction} from './playerAnimationActions.mjs';
import {loadUploadedAnimationMontage} from './uploadedAnimationMontage.mjs';
import {loadDodgeClips,EIGHT_WAY_DODGE_PACK_SLOTS} from './dodgeMoves.js';
import {loadMobilityClipPack} from './mobilityClipPack.mjs';
import {loadUnrealAnimation} from './unrealAnimationPack.mjs';
import {listUnrealMontageClips} from './unrealAnimationMontages.mjs';

// Mobility clip pack (public/models/animations/mocap, tools/avatar-motion/mobility-clips.mjs) -> controller keys:
// the double-tap W sidestep, the "Roll dodges" back roll, the Ctrl sprint cycle and the two swim loops of deep water
// (player/playerSwimState.mjs; the owner's ActionForge pack) (fused bodies only).
export const MOBILITY_PACK_SLOTS = Object.freeze({
  Dodge_Forward: 'dodgeStepForward',
  Back_Roll: 'dodgeBackRoll',
  Sprint: 'sprint',
  Swim_Idle: 'swimIdle',
  Swim_Forward: 'swimForward',
  Glide_Hang: 'glideHang', // hanging from the glider (player/playerGlide.mjs)
  // the jump set and the fall (Animation Studio, Blender-keyframed; they replace the code-made placeholders of
  // player/playerMovementFallbackClips.js, which stay as the last resort when the pack cannot load)
  Jump_Start: 'jumpStart',
  Jump_Loop: 'jumpLoop',
  Jump_Land: 'jumpLand',
  Fall_Loop: 'fallLoop',
  // the hover (owner 2026-11-29, right-click held in the air; player/jumpHover.mjs): its legs laid under the weapon's own
  // upper body while the player hovers (LunaDashboardPlayerController hoverLegs)
  Hover_Loop: 'hoverLoop',
  // the bow's own locomotion (owner 2026-11-28, from the Mixamo Pro Longbow Pack): its idle, its walk and run four ways,
  // the run stop and the aim walks, played while a bow is in hand (LunaDashboardPlayerController BOW_LOCOMOTION_STATES)
  Bow_Idle: 'bowIdle',
  Bow_Walk: 'bowWalk', Bow_Walk_Back: 'bowWalkBack', Bow_Walk_Left: 'bowWalkLeft', Bow_Walk_Right: 'bowWalkRight',
  Bow_Run: 'bowRun', Bow_Run_Back: 'bowRunBack', Bow_Run_Left: 'bowRunLeft', Bow_Run_Right: 'bowRunRight',
  Bow_Run_Stop: 'bowRunStop',
  Aim_Walk_Forward: 'aimWalkForward', Aim_Walk_Back: 'aimWalkBackward', Aim_Walk_Left: 'aimWalkLeft',
  Aim_Walk_Right: 'aimWalkRight',
  // turning on the spot: the pack's turns with the hips' own turn taken out (the legs step while the game turns the body)
  Bow_Turn_Left: 'bowTurnLeft', Bow_Turn_Right: 'bowTurnRight',
  // the daggers' own locomotion (owner 2026-11-28, from the Mixamo Pro Sword and Shield Pack): idle, walk and run four
  // ways, turning on the spot (LunaDashboardPlayerController FAMILY_LOCOMOTION)
  Dagger_Idle: 'daggerIdle',
  Dagger_Walk: 'daggerWalk', Dagger_Walk_Back: 'daggerWalkBack', Dagger_Walk_Left: 'daggerWalkLeft', Dagger_Walk_Right: 'daggerWalkRight',
  Dagger_Run: 'daggerRun', Dagger_Run_Back: 'daggerRunBack', Dagger_Run_Left: 'daggerRunLeft', Dagger_Run_Right: 'daggerRunRight',
  Dagger_Turn_Left: 'daggerTurnLeft', Dagger_Turn_Right: 'daggerTurnRight',
  // combat-ready locomotion for everything without its own (owner 2026-11-28, eight directions with the body facing
  // forward; from the Mixamo Pro Magic Pack, hands empty): walk and run four ways and the turns on the spot, played while
  // the body keeps its facing (LunaDashboardPlayerController READY_LOCOMOTION, player/strafeLocomotion.mjs)
  Ready_Walk: 'readyWalk', Ready_Walk_Back: 'readyWalkBack', Ready_Walk_Left: 'readyWalkLeft', Ready_Walk_Right: 'readyWalkRight',
  Ready_Run: 'readyRun', Ready_Run_Back: 'readyRunBack', Ready_Run_Left: 'readyRunLeft', Ready_Run_Right: 'readyRunRight',
  Ready_Turn_Left: 'readyTurnLeft', Ready_Turn_Right: 'readyTurnRight',
});

const norm = (value = '') => value.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
const initialFallbackClips = new WeakMap();

const DODGE_DIRECTION_TO_STATE = Object.freeze({
  back: 'backward', 'back-left': 'backwardLeft', 'back-right': 'backwardRight',
  forward: 'forward', 'forward-left': 'forwardLeft', 'forward-right': 'forwardRight',
  left: 'left', right: 'right',
});
const DODGE_TRAVEL_FOR_DIRECTION = (direction) => direction === 'left' || direction === 'right'
  ? { distance: 3.4, start: 0.12, end: 0.84 }
  : String(direction).startsWith('backward')
    ? { distance: 3.0, start: 0.14, end: 0.84 }
    : { distance: 3.6, start: 0.05, end: 0.82 };

const lockDodgeRootMotion = (sourceClip) => {
  const clip = sourceClip.clone();
  clip.tracks.forEach((track) => {
    if (!/\.position$/i.test(track.name)) return;
    const nodeName = track.name.slice(0, -'.position'.length).split(/[|/]/).at(-1);
    if (!/(hips|pelvis|root|armature)/i.test(nodeName || '')) return;
    const size = track.getValueSize?.() || 3;
    if (size < 3) return;
    const start = Array.from(track.values.slice(0, size));
    for (let offset = 0; offset + 2 < track.values.length; offset += size) {
      track.values[offset] = start[0];
      track.values[offset + 1] = start[1];
      track.values[offset + 2] = start[2];
    }
  });
  clip.resetDuration();
  return clip;
};

async function loadUnrealDodgeClips(target) {
  const entries = await listUnrealMontageClips(target, { category: 'dodge' });
  const loaded = await Promise.all(entries.map(async (entry) => {
    const groupParts = String(entry.sourcePath || '').replace(/\\/g, '/').split('/').filter(Boolean);
    const dodgeFolderIndex = groupParts.findIndex((part) => /^06_Dodge$/i.test(part));
    const group = dodgeFolderIndex >= 0 ? groupParts[dodgeFolderIndex + 1]
      : groupParts.find((part) => /^0[1-6]_Dodge/.test(part));
    const direction = DODGE_DIRECTION_TO_STATE[String(entry.direction || '').toLowerCase()];
    if (!group || !direction || !['Archer', 'Dagger'].includes(entry.pack)) return null;

    const variant = groupParts.includes('02_IP') ? 'in-place'
      : groupParts.includes('01_RM') ? 'root-motion' : 'default';
    const airborne = /Dodge_Air/.test(group);
    const combat = /Combat/.test(group);
    const transition = /to_Run/.test(group);
    const travel = DODGE_TRAVEL_FOR_DIRECTION(direction);
    const keyPart = (value) => String(value).replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '');
    const key = `unrealDodge_${entry.pack}_${keyPart(group)}_${keyPart(variant)}_${keyPart(direction)}_${keyPart(entry.name)}`;
    const source = await loadUnrealAnimation(target, entry.pack, entry.name);
    if (!source) return null;

    const clip = lockDodgeRootMotion(source);
    clip.name = key;
    clip.userData = {
      ...(source.userData || {}),
      weaponDodge: true,
      dodgePack: entry.pack,
      dodgeDirection: direction,
      dodgeAirborne: airborne,
      dodgeCombat: combat,
      dodgeTransition: transition,
      dodgeGroup: group,
      dodgeVariant: variant,
      dodgeDistance: travel.distance,
      dodgeTravel: travel,
      airborne,
    };
    return [key, clip];
  }));

  return Object.fromEntries(loaded.filter(Boolean));
}

const REQUESTED_ANIMATION_KEYS = [
  { key: 'idle', names: ['unarmed idle 01', 'unarmed idle zero one'] },
  { key: 'run', names: ['run forward', 'running forward', 'standing running'] },
  { key: 'runStop', names: ['standing run stop', 'standing run'] },
  { key: 'runBack', names: ['running backward', 'running backwards', 'standing run back'] },
  { key: 'drawArrow', names: ['standing draw arrow'] },
  // Optional admin-uploaded melee clip; ranged/legacy avatars remain compatible.
  { key: 'meleeAttack', names: ['standing melee attack', 'standing unarmed punch', 'standing punch', 'standing kick', 'unarmed attack', 'standing sword slash'] },
  // Optional stage-specific combat clips in the existing admin AnimationFBX folder.
  { key: 'meleeCombo2', names: ['standing melee combo 2', 'standing sword slash 2', 'standing melee attack 2'] },
  { key: 'meleeCombo3', names: ['standing melee combo 3', 'standing sword slash 3', 'standing melee attack 3'] },
  { key: 'heavyAttack', names: ['standing heavy attack', 'standing sword heavy strike', 'standing overhead strike'] },
  { key: 'hitReact', names: ['standing hit reaction', 'standing hit react', 'standing stagger', 'standing damage reaction'] },
  { key: 'dodgeRight', names: ['standing dodge right'] },
  { key: 'dodgeLeft', names: ['standing dodge left'] },
  { key: 'dodgeForward', names: ['standing dodge forward'] },
  { key: 'dodgeBackward', names: ['standing dodge backward'] },
  // Optional artist-made FBX overrides for each of the eight authored
  // rig-local procedural moves. All eight animate even without uploads.
  { key: 'dodgeRollForward', names: ['dodge roll forward','standing dodge roll forward'] },
  { key: 'dodgeRollForwardLeft', names: ['dodge roll forward left','standing dodge roll forward left'] },
  { key: 'dodgeRollForwardRight', names: ['dodge roll forward right','standing dodge roll forward right'] },
  { key: 'dodgeStepLeft', names: ['dodge side step left','dodge step left'] },
  { key: 'dodgeStepRight', names: ['dodge side step right','dodge step right'] },
  { key: 'dodgeRollBackwardLeft', names: ['dodge roll backward left','standing dodge roll backward left'] },
  { key: 'dodgeRollBackward', names: ['dodge roll backward','standing dodge roll backward'] },
  { key: 'dodgeRollBackwardRight', names: ['dodge roll backward right','standing dodge roll backward right'] },
  { key: 'dodgeRollLeft', names: ['dodge roll left','standing dodge roll left'] },
  { key: 'dodgeRollRight', names: ['dodge roll right','standing dodge roll right'] },
  { key: 'diveForward', names: ['standing dive forward'] },
  { key: 'roll', names: ['front roll','forward roll','standing forward roll','standing roll forward','rolling forward','front roll animation'] },
  { key: 'jumpStart', names: ['jump start','standing jump start','standing jump','jump takeoff','jump take off'] },
  { key: 'jumpLoop', names: ['jump loop','standing jump loop','jump midair','jump airborne'] },
  { key: 'jumpLand', names: ['jump land','jump landing','standing jump land','landing from jump'] },
  { key: 'aimWalkRight', names: ['standing aim walk right'] },
  { key: 'aimWalkLeft', names: ['standing aim walk left'] },
  { key: 'aimWalkForward', names: ['standing aim walk forward'] },
  { key: 'aimWalkBackward', names: ['standing aim backwards', 'standing aim walk backward'] },
];

const pickRequestedKey = (name = '') => {
  const uploadedKey = resolvePlayerAnimationKey(name);
  if(uploadedPlayerAction(uploadedKey))return uploadedKey;
  const normalizedName = norm(name);
  const match = REQUESTED_ANIMATION_KEYS.find(({ names }) => names.some((candidate) => normalizedName === norm(candidate)));
  return match?.key || null;
};

const makeRunClipInPlace = (key, clip) => {
  // Dodge travel is swept by GameWorld3D, NEVER by FBX root translation.
  // Newly uploaded dodge mocap is made in-place like run clips to avoid
  // teleporting through terrain, bridges or cave walls.
  if (!['run','runBack'].includes(key) && !/^dodge(?:Roll|Step)/.test(key)) return clip;

  const inPlaceClip = clip.clone();
  inPlaceClip.tracks = inPlaceClip.tracks.filter((track) => {
    const trackName = track.name.toLowerCase();
    const isRootPosition = trackName.endsWith('.position') && /(hips|pelvis|root|armature)/i.test(track.name);
    return !isRootPosition;
  });
  inPlaceClip.resetDuration();
  return inPlaceClip;
};

// The loaded GLB is sufficient to animate immediately. Optional account FBXs
// can arrive later without leaving the character frozen during network calls.
export function initialPlayerAnimationClips(target) {
  // Fallbacks are authored relative to the imported rig pose. Reuse that first
  // capture when uploads finish after locomotion or a seated rider pose has
  // already changed the bones; never bake the current pose into new clips.
  let fallback = target && initialFallbackClips.get(target);
  if (!fallback) {
    fallback = createPlayerMovementFallbackClips(target);
    if (target) initialFallbackClips.set(target, fallback);
  }
  const clipsByKey = { ...fallback, ...withUprightStanding(target, nativePlayerAnimationClips(target)) };
  clipsByKey.diveForward ||= clipsByKey.roll;
  clipsByKey.run ||= clipsByKey.walk;
  return clipsByKey;
}

export async function loadPlayerAnimationClips(loader, target, { onMontageReady } = {}) {
  const initial = initialPlayerAnimationClips(target);
  const montagePromise = loadUploadedAnimationMontage(target).then(clips => {
    if(Object.keys(clips).length && typeof onMontageReady==='function')onMontageReady({ ...initial, ...clips });
    return clips;
  }).catch(error => {
    console.warn('Uploaded player animation montage could not be loaded:', error);
    return {};
  });
  const rows = await base44.entities.AnimationFBX.filter({ folder: 'player character' }, '-created_date', 100).catch(()=>[]);
  const clipsByKey = {}, sourceClips = {};

  // Select one record per action before concurrent loading. The old map wrote
  // whichever FBX finished first, which made multiple uploads nondeterministic.
  const chosen=new Map();
  for(const row of rows){
    const key=pickRequestedKey(row.name);
    if(key && row.file_url && !chosen.has(key))chosen.set(key,row);
  }
  const loadOne = (key,row) => new Promise((resolve) => {

    loader.load(
      row.file_url,
      (fbx) => {
        const clip = fbx.animations?.[0];
        try { if (clip) {
          sourceClips[key]=clip;
          // Fused bodies share Mixamo bone names with these FBXs but not their scale or rest pose.
          // Every Game 3D selection is a custom GLB skeleton. Retarget each
          // uploaded FBX to the actual actor; raw source tracks on a different
          // skeleton silently produced zero visible animation on v5 bodies.
          const retargeted=target?retargetAvatarClip(fbx,target,clip):clip;
          const finalClip=makeRunClipInPlace(key,retargeted);
          finalClip.name = key;
          clipsByKey[key] = finalClip;
        } } catch (error) {
          console.warn('Optional player animation could not be retargeted:', key, error);
        } finally { resolve(clip || null); }
      },
      undefined,
      () => resolve(null),
    );
  });

  await Promise.all([...chosen.entries()].map(([key,row])=>loadOne(key,row)));
  // Prefer the actor's native, correctly bound clips over generic FBX uploads
  // for its authored Idle/Walk/Run/dodges. The same rule applies to all four
  // bodies, not only fused v2. Extra motion clips may ship in future GLBs.
  // An explicitly named unarmed idle is an owner-approved exception to
  // generic native precedence. Keep the retargeted upload when present;
  // the validated montage below can still supply its canonical unarmed idle.
  const unarmedUpload = /^unarmedidle(?:01|zeroone)$/.test(String(chosen.get('idle')?.name || '').toLowerCase().replace(/\.fbx$/i, '').replace(/[^a-z0-9]/g, ''))
    ? clipsByKey.idle : null;
  Object.assign(clipsByKey,withUprightStanding(target, nativePlayerAnimationClips(target)));
  if (unarmedUpload) clipsByKey.idle = unarmedUpload;
  // Authored dodges (dodgeMoves.js, owner 2026-11): side flips, a back flip and
  // a forward roll, retargeted onto this body, fill the eight-way dodge slots.
  // They replace native side-hops and the generated placeholder rolls, but never
  // an admin upload or the owner's montage for that slot (applied after).
  try {
    const pack=await loadDodgeClips(target);
    for(const [slot,source] of Object.entries(EIGHT_WAY_DODGE_PACK_SLOTS)){
      if(chosen.has(slot)||!pack[source])continue;
      const clip=pack[source].clone();
      clip.name=slot;
      clip.userData=pack[source].userData;
      clipsByKey[slot]=clip;
    }
  } catch (error) { console.warn('[Game3D] Dodge moves unavailable; keeping the generated dodges.', error); }
  // The forward sidestep, the back roll, the sprint cycle and the swim loops: never over an admin upload for that key.
  try {
    const mobility=await loadMobilityClipPack(target);
    for(const [name,key] of Object.entries(MOBILITY_PACK_SLOTS)){
      if(chosen.has(key)||!mobility[name])continue;
      const clip=mobility[name].clone();
      clip.name=key;
      clip.userData=mobility[name].userData;
      clipsByKey[key]=clip;
    }
  } catch (error) { console.warn('[Game3D] Mobility clip pack unavailable.', error); }
  // These are the motions the owner explicitly supplied for this montage.
  // Native clips still start immediately; validated montage clips take over
  // only for characters enabled by the pack loader (Eve first).
  Object.assign(clipsByKey,await montagePromise);
  // Bind every retargeted Bow and Dagger dodge on this actor. The catalog keeps source variants grouped
  // by neutral/combat, ground/air and dodge-to-run; movement itself stays in-place and collision-swept.
  try { Object.assign(clipsByKey, await loadUnrealDodgeClips(target)); }
  catch (error) { console.warn('[Game3D] Unreal dodge packs unavailable; keeping the generated dodges.', error); }
  // Even without uploaded roll/jump FBX, every skinned character has a visible
  // reaction. These restrained rig-local placeholders can later be replaced by
  // approved mocap or Blender animations without changing the input system.
  const fallback=initialPlayerAnimationClips(target);
  for(const [key,clip] of Object.entries(fallback)){
    // Resolve the dive alias against the FINAL chosen roll, including uploads.
    if(key!=='diveForward')clipsByKey[key] ||=clip;
  }
  clipsByKey.diveForward ||=clipsByKey.roll;
  clipsByKey.run ||= clipsByKey.walk;
  return {clipsByKey,sourceClips};
}

// Public montage-authoring surface: these retargeted packs share the fused body rig and can cross-fade.
export { createUnrealAnimationMontagePlayer, listUnrealMontageClips, listUnrealMontageSets,
  loadUnrealMontageClip } from './unrealAnimationMontages.mjs';
