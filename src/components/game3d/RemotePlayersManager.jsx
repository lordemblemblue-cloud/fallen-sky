import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils';
import {createRemoteMotionBuffer,remoteActionKey,isRemoteLoop} from './network/remoteMotionBuffer.mjs';
import { reconcileNetworkPosition } from '../network/remote/positionCorrection';
import { bakeRemoteComboClips, createRemoteComboWeapon, remoteComboKind } from './weapons/remoteWeaponCombos.js';
import { loadRemoteSwimClips, REMOTE_SWIM_SOURCES } from './remoteSwimClips.mjs';
import { createGliderProp } from './player/gliderProp.mjs';
import { BLINK_DODGE, createRemoteBlink } from './player/game3dBlinkDodge.mjs';

// The poses a packet's \`anim\` names beyond idle / run / swings: swimming, and hanging from the glider
// (player/playerGlide.mjs), each retargeted onto the avatar from the hero's own clip, with a glider in the hands.
const REMOTE_POSE_SOURCES = Object.freeze({ ...REMOTE_SWIM_SOURCES, glideHang: '/models/animations/mocap/Glide_Hang.glb' });
const REMOTE_POSE_STATES = Object.freeze(Object.keys(REMOTE_POSE_SOURCES));

/**
 * RemotePlayersManager — renders other players in the shared game world.
 *
 * Listens to `multiplayerPlayersUpdate` (broadcast by MultiplayerSystem) and
 * `webrtcMovementUpdate` (real-time positions), and renders a simple
 * archer-model avatar for each remote player in the scene.
 *
 * Exposes refs via the `register` prop so GameWorld3D's raycaster can detect
 * clicks on remote-player meshes for the interaction menu.
 *
 * Weapon combos: when a player's `anim` is a combo state (swordCombo1..3 /
 * bowCombo1..3), their avatar plays that swing, baked on the avatar's own
 * skeleton, with a stand-in weapon of that family in hand
 * (weapons/remoteWeaponCombos.js). Presentation only.
 * Swimming: an \`anim\` of swimIdle / swimForward plays the owner's swim loops retargeted onto the avatar
 * (remoteSwimClips.mjs); the packet's height already floats the avatar at the water line. Until those
 * clips are ready, swimForward shows the run and swimIdle the idle.
 * The blink dodge: an `anim` of blinkDodge (player/game3dBlinkDodge.mjs) leaves the avatar's afterimage where it is
 * drawn and hides the avatar; it reappears at the newest position the packets gave, at the far end of the trail
 * (vfx/Game3DBlinkDodgeVfx.mjs, handed in by the world).
 */

// Local, bundled low-poly character: the old cross-app FBX and nonexistent
// warrior.glb must never determine whether a live player is visible.
const REMOTE_LOCAL_URL='/models/characters/fused/Female_Fused_v2_low.glb';
const REMOTE_ARCHER_URL =
  'https://base44.app/api/apps/6876751a602125f45f1861b9/files/public/6876751a602125f45f1861b9/3f915913a_ErikaArcher.fbx';
const IDLE_URL =
  'https://base44.app/api/apps/6876751a602125f45f1861b9/files/public/6876751a602125f45f1861b9/9922e6dd0_Idle.fbx';
const RUN_URL =
  'https://base44.app/api/apps/6876751a602125f45f1861b9/files/public/6876751a602125f45f1861b9/4edd51169_Running.fbx';

// Cache shared assets across all remote-player instances
let cachedArcherFBX = null;
let cachedIdleClip = null;
let cachedRunClip = null;
const loader = new FBXLoader();

const loadOnce = (url, isAnim = false) =>
  new Promise((resolve, reject) => {
    loader.load(url, (fbx) => resolve(isAnim ? fbx.animations?.[0] : fbx), undefined, reject);
  });

// Use the same bundled humanoid already used by NetworkRemotesManager when
// the legacy cross-app FBX endpoint is missing or returns an incompatible GLB.
let remoteAssetPromise=null;
const loadArcherAssets = () => {
  if(remoteAssetPromise)return remoteAssetPromise;
  remoteAssetPromise=(async()=>{
    try{
      const model=cachedArcherFBX||(cachedArcherFBX=await loadOnce(REMOTE_ARCHER_URL));
      const clips=await Promise.allSettled([
        cachedIdleClip?Promise.resolve(cachedIdleClip):loadOnce(IDLE_URL,true),
        cachedRunClip?Promise.resolve(cachedRunClip):loadOnce(RUN_URL,true),
      ]);
      if(clips[0].status==='fulfilled')cachedIdleClip=clips[0].value;
      if(clips[1].status==='fulfilled')cachedRunClip=clips[1].value;
      const idleClip=cachedIdleClip||new THREE.AnimationClip('remoteIdle',1,[]);
      return {model,idleClip,runClip:cachedRunClip||idleClip};
    }catch(error){
      console.warn('[Fallen Sky] Legacy remote model unavailable; using bundled remote humanoid',error);
      const asset=await new GLTFLoader().loadAsync(REMOTE_LOCAL_URL);
      const idleClip=asset.animations.find(c=>/^idle$/i.test(c.name))||new THREE.AnimationClip('remoteIdle',1,[]);
      const runClip=asset.animations.find(c=>/^(run|walk)$/i.test(c.name))||idleClip;
      return {model:asset.scene,idleClip,runClip};
    }
  })().catch(error=>{remoteAssetPromise=null;throw error;});
  return remoteAssetPromise;
};

const loadCharacterAssets=descriptor=>import('./remoteCharacterAssets.js').then(m=>m.loadCharacterAssets(descriptor));
const REMOTE_AVATAR_HEIGHT = 1.7; // metres: every remote avatar is scaled to it
const BASE_FADE_SECONDS = 0.2; // idle <-> run, and back from a swing
const COMBO_FADE_SECONDS = 0.06; // into a swing: the local player controller's own combo fade
// Live packets travel on an unordered data channel; one older than the newest applied is dropped. A gap
// this large is not reordering (a sender's clock was set back): accept it rather than freeze the avatar.
const LIVE_REORDER_WINDOW_MS = 2000;

/**
 * options.loadAssets: () => Promise<{ model, idleClip, runClip }> (default: the archer FBX and its clips).
 * The model must not have been posed by a mixer: the combo clips are baked from its rest pose.
 * options.comboWeapons: false for no stand-in weapon, or options for createRemoteComboWeapon.
 */
// Clone's original optimized weapon GLBs are not in its repository yet.
 // Disable missing stand-in downloads by default, while keeping the remote
 // skeleton's actual combo clips active. Passing explicit comboWeapons opts in.
export function createRemotePlayersManager(scene, { loadAssets = loadArcherAssets, comboWeapons = false, blinkDodgeVfx = null, loadIdentityAssets=loadCharacterAssets, loadRemoteVisual=()=>import('./remoteVisualPresentation.js') } = {}) {
  let blinkVfx = blinkDodgeVfx; // the world's blink dodge effect (setBlinkDodgeVfx); without it a blink only hides and moves
  const remotes = new Map(); // playerId -> { group, mixer, idleAction, runAction, current, comboClips, comboAction, comboWeapon, liveStamp, targetPos, targetYaw, lastUpdate, name }
  // Network presentation can be temporarily reverted per browser without touching combat.
  const smoothingEnabled = typeof window === 'undefined' || new URLSearchParams(window.location.search).get('g3netsmooth') !== '0';
  const yawAxis = new THREE.Vector3(0, 1, 0);
  const yawQuat = new THREE.Quaternion();

  let assets = null;
  let assetsReady = false;
  let disposed = false;
  // Keep only the newest roster entry per player while assets load.
  const pending = new Map();
  const identityLoads=new Map();
  let remoteInk=null;
  const keys=new WeakMap();
  const identityKey=p=>{const a=p.appearance;if(!a||typeof a!=='object')return '';if(!keys.has(a))keys.set(a,JSON.stringify(a));return keys.get(a);};
  const nativeRoom=()=>!!window.__game3dWorldPresence?.roomId;
  const placeholders=new Map();
  const bodyGeometry=new THREE.CapsuleGeometry(.29,.72,4,8),headGeometry=new THREE.SphereGeometry(.18,12,8);
  const bodyMaterial=new THREE.MeshStandardMaterial({color:0x59799e,roughness:.8}),headMaterial=new THREE.MeshStandardMaterial({color:0xe3c6af,roughness:.9});
  const ringGeometry=new THREE.RingGeometry(.43,.52,24),ringMaterial=new THREE.MeshBasicMaterial({color:0x3b82f6,side:THREE.DoubleSide,transparent:true,opacity:.7,depthWrite:false});
  const removePlaceholder=id=>{const p=placeholders.get(id);if(p){scene.remove(p);placeholders.delete(id);}};
  const showPlaceholder=player=>{
    let p=placeholders.get(player.player_id);
    if(!p){p=new THREE.Group();p.name='OnlineTravelerLoading';const body=new THREE.Mesh(bodyGeometry,bodyMaterial);body.position.y=.72;const head=new THREE.Mesh(headGeometry,headMaterial);head.position.y=1.47;const ring=new THREE.Mesh(ringGeometry,ringMaterial);ring.rotation.x=-Math.PI/2;ring.position.y=.035;p.add(body,head,ring);p.traverse(n=>{if(n.isMesh){n.userData.remotePlayerId=player.player_id;n.userData.remotePlayerName=player.display_name||'Player';}});scene.add(p);placeholders.set(player.player_id,p);}
    p.position.set(player.x??0,player.y??0,player.z??0);p.rotation.y=player.yaw||0;
  };

  if(!nativeRoom()||loadAssets!==loadArcherAssets)Promise.resolve()
    .then(() => loadAssets())
    .then((loaded) => {
      if (disposed) return;
      // Right after the avatar loads, before any mixer poses it: both combos from its rest pose.
      let comboClips={};
      try{comboClips=bakeRemoteComboClips(loaded.model);}catch(error){console.warn('[Fallen Sky] Remote combo poses unavailable; keeping the avatar visible',error);}
      assets = { ...loaded, comboClips, swimClips: null };
      assetsReady = true;
      pending.forEach((player) => {if(nativeRoom())return;try{spawnRemote(player);}catch(error){showPlaceholder(player);console.error('[Fallen Sky] Remote avatar spawn failed',error);}});
      if(!nativeRoom())pending.clear();
      // The swim loops from the model's rest pose as well (no mixer ever poses the cached model, only its clones).
      loadRemoteSwimClips(loaded.model, { sources: REMOTE_POSE_SOURCES })
        .then((clips) => {
          if (disposed) return;
          assets.swimClips = clips;
          remotes.forEach(r=>{if(!r.ownedAssets)attachSwim(r);});
        })
        .catch((e) => console.warn('Remote-player swim clips unavailable; swimmers show the run / idle:', e));
    })
    .catch((e) => console.error('Remote-player asset load error:', e));

  // Give a remote its swim actions once the clips exist; a player already swimming switches over at once.
  const attachSwim = (r) => {
    const clips=(r.ownedAssets||assets)?.swimClips;
    if (!clips || r.swimActions) return;
    r.swimActions = Object.fromEntries(REMOTE_POSE_STATES.filter((state) => clips[state])
      .map((state) => [state, r.mixer.clipAction(clips[state])]));
    if(r.motion){Object.assign(r.actionClips,clips);return;}
    if (REMOTE_POSE_STATES.includes(r.lastAnim)) { r.current = null; setAnim(r, r.lastAnim, true); }
  };

  const spawnRemote = (player,ownAssets=null) => {
    if (!ownAssets&&!assetsReady) {
      pending.set(player.player_id,player);
      showPlaceholder(player);
      return;
    }
    if (remotes.has(player.player_id)) return;

    // Deep-clone the cached FBX using SkeletonUtils — required for SkinnedMesh
    // models so the skeleton/bones are also cloned (plain .clone(true) leaves
    // skinned meshes invisible because they still reference the original bones).
    const source=ownAssets||assets;
    const fbx = ownAssets?source.model:SkeletonUtils.clone(source.model);
    const box = new THREE.Box3().setFromObject(fbx);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    if(!Number.isFinite(maxDim)||maxDim<=0)throw new Error('Invalid remote humanoid bounds');
    const scale = ownAssets?Math.max(.00001,Math.abs(fbx.scale.x)):REMOTE_AVATAR_HEIGHT / maxDim;
    if(!ownAssets)fbx.scale.setScalar(scale);
    fbx.position.set(player.x ?? 0, player.y ?? 0.3, player.z ?? 0);
    if(ownAssets)fbx.quaternion.setFromAxisAngle(yawAxis,player.yaw||0);
    else fbx.rotation.y = player.yaw || 0;

    // Render remote players in their natural colors; only the ring below
    // their feet identifies them as remote players.
    fbx.traverse((node) => {
      if (node.isMesh) {
        if(node.isSkinnedMesh)node.frustumCulled=false;
        node.castShadow = !node.isSkinnedMesh;
        node.receiveShadow = true;
        node.userData.remotePlayerId = player.player_id;
        node.userData.remotePlayerName = player.display_name || 'Player';
      }
    });

    // Friendly blue ring under remote players
    const ringGeo = new THREE.RingGeometry(0.7 / scale, 0.9 / scale, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02 / scale;
    ring.userData.axeNoHover=true;
    ring.userData.blinkDodgeGhost = false; // the marker under the feet is no part of the afterimage
    fbx.add(ring);

    scene.add(fbx);

    const mixer = new THREE.AnimationMixer(fbx);
    const idleAction = mixer.clipAction(source.idleClip);
    const runAction = mixer.clipAction(source.runClip);
    idleAction.play();

    const comboClips = source.comboClips || {};
    remotes.set(player.player_id, {
      group: fbx,
      ownedAssets:ownAssets,identityKey:ownAssets?identityKey(player):'',ring,
      motion:ownAssets?createRemoteMotionBuffer():null,actionClips:ownAssets?{...source.comboClips,...source.actionClips,idle:source.idleClip,run:source.runClip}:null,
      presentation:null,presentationLoading:false,presentationFailed:false,
      nativeAction:ownAssets?idleAction:null,nativeKey:'idle',nativePhase:null,nativeStamp:-Infinity,
      mixer,
      idleAction,
      runAction,
      current: 'idle', // 'idle' | 'run' | the combo state playing
      comboClips,
      comboAction: null,
      comboWeapon: comboWeapons && Object.keys(comboClips).length
        ? createRemoteComboWeapon({ ...comboWeapons, model: fbx, scene }) : null,
      liveStamp: -Infinity,
      targetPos: new THREE.Vector3(player.x ?? 0, player.y ?? 0.3, player.z ?? 0),
      targetYaw: player.yaw || 0,
      lastUpdate: Date.now(),
      name: player.display_name || 'Player',
      identityTitle: null,
      swimActions: null,
      lastAnim: null,
      glider: createGliderProp(scene),
      blink: createRemoteBlink(),
      blinkFrom: new THREE.Vector3(),
      blinkHidden: null, // the avatar's parts hidden for a blink
    });
    const remote=remotes.get(player.player_id);
    remote.motion?.push(player);
    if(ownAssets?.loadAuthored)ownAssets.loadAuthored(clips=>{if(!disposed&&remotes.get(player.player_id)===remote)Object.assign(remote.actionClips,clips);}).then(clips=>{if(!disposed&&remotes.get(player.player_id)===remote){Object.assign(remote.actionClips,clips);}}).catch(e=>console.warn('[Fallen Sky] Remote authored animations unavailable',e));
    attachSwim(remote);
    blinkVfx?.prepare?.(fbx);
    removePlaceholder(player.player_id);
    if(ownAssets)loadRemoteSwimClips(fbx,{sources:REMOTE_POSE_SOURCES}).then(clips=>{const r=remotes.get(player.player_id);if(r?.ownedAssets===ownAssets){ownAssets.swimClips=clips;attachSwim(r);}}).catch(()=>{});
  };

  // Another player's blink dodge. The first packet that names it: the afterimage is left where the avatar is DRAWN
  // and the avatar is hidden, by its parts (the group's own flag belongs to the legacy-remotes toggle).
  const startBlink = (r) => {
    r.blinkFrom.copy(r.group.position);
    if (r.group.visible !== false)
      blinkVfx?.afterimage?.({ source: r.group, at: r.blinkFrom, toward: r.targetPos, height: REMOTE_AVATAR_HEIGHT });
    r.blinkHidden = r.group.children.filter((child) => child.visible);
    for (const child of r.blinkHidden) child.visible = false;
  };
  // Its time is up: the avatar is put down at the newest position (never slid there), the trail between the two.
  const endBlink = (r) => {
    r.group.position.copy(r.targetPos);
    for (const child of r.blinkHidden || []) child.visible = true;
    r.blinkHidden = null;
    if (r.group.visible !== false)
      blinkVfx?.trail?.({ from: r.blinkFrom, to: r.targetPos, seconds: BLINK_DODGE.vanishSeconds, height: REMOTE_AVATAR_HEIGHT });
  };

  const removeRemote = (playerId) => {
    const r = remotes.get(playerId);
    if (!r) return;
    scene.remove(r.group);
    r.mixer.stopAllAction();
    r.presentation?.dispose();
    r.comboWeapon?.dispose();
    r.glider?.dispose();
    blinkVfx?.release?.(r.group);
    r.ring?.removeFromParent();r.ring?.geometry.dispose();r.ring?.material.dispose();
    r.ownedAssets?.dispose?.();
    remotes.delete(playerId);
  };

  const actionOf = (r, state) => (state === 'run' ? r.runAction : state === 'idle' ? r.idleAction
    : REMOTE_POSE_STATES.includes(state) ? r.swimActions?.[state] : r.comboAction);
  // swimIdle / swimForward when the clips are there, else the idle / run they stand in for
  const swimTarget = (r, anim) => (r.swimActions?.[anim] ? anim : anim === 'swimForward' ? 'run' : 'idle');
  // false once it has finished (held on its last frame) or was stopped (a rider pose stops every action)
  const swingPlaying = (r) => !!r.comboAction?.isRunning();

  // idle / run from `anim` as before; a combo state plays that swing once and holds its last (ready) pose
  // until the next state arrives. live: from the real-time packet. An `anim` older than the newest live
  // packet (a late packet, or a presence row written before it) is ignored. The presence list also brings
  // rows from before a player's live packets start, so it never starts a swing nor cuts one still playing.
  const setAnim = (r, anim, live, stamp) => {
    if (Number.isFinite(stamp)) {
      if (stamp < r.liveStamp && r.liveStamp - stamp < LIVE_REORDER_WINDOW_MS) return;
      if (live) r.liveStamp = stamp;
    }
    r.lastAnim = anim;
    if (r.blink.note(anim)) startBlink(r);
    const comboClip = remoteComboKind(anim) ? r.comboClips[anim] || null : null;
    const target = comboClip ? anim : REMOTE_POSE_STATES.includes(anim) ? swimTarget(r, anim)
      : anim === 'run' || anim === 'walk' ? 'run' : 'idle';
    if (r.current === target) return;
    if (!live && (comboClip || swingPlaying(r))) return;
    const prev = actionOf(r, r.current);
    let next = target === 'run' ? r.runAction : REMOTE_POSE_STATES.includes(target) ? r.swimActions[target] : r.idleAction;
    if (comboClip) {
      next = r.mixer.clipAction(comboClip);
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    }
    const fade = comboClip ? COMBO_FADE_SECONDS : BASE_FADE_SECONDS;
    next.reset().fadeIn(fade).play();
    if (prev && prev !== next) prev.fadeOut(fade);
    r.current = target;
    r.comboAction = comboClip ? next : null;
    if (comboClip) r.comboWeapon?.swing(target, next);
    else r.comboWeapon?.settle();
  };

  const updateRemote = (player, live = false) => {
    let r = remotes.get(player.player_id);
    if(nativeRoom()){
      const id=player.player_id,key=identityKey(player);
      if(r&&r.identityKey===key){pending.delete(id);identityLoads.delete(id);}
      if(!r||r.identityKey!==key){
        pending.set(id,player);
        if(!r)showPlaceholder(player);
        const prior=identityLoads.get(id);
        if(key&&(!prior||prior.key!==key||(!prior.loading&&Date.now()-prior.at>=5000))){
          const token={key,at:Date.now(),loading:true};identityLoads.set(id,token);
          Promise.resolve().then(()=>loadIdentityAssets(player.appearance)).then(loaded=>{
            const latest=pending.get(id);
            if(disposed||identityLoads.get(id)!==token||!latest||identityKey(latest)!==key){loaded.dispose?.();return;}
            removeRemote(id);try{spawnRemote(latest,loaded);pending.delete(id);identityLoads.delete(id);}catch(e){loaded.dispose?.();token.loading=false;console.warn('Remote character load failed',e);}
          }).catch(e=>{token.loading=false;token.at=Date.now();console.warn('Remote character load failed',e);});
        }
        if(!r)return;
      }
    }
    if (!r) {
      try{spawnRemote(player);}catch(error){showPlaceholder(player);console.error('[Fallen Sky] Remote avatar spawn failed',error);}
      return;
    }
    if (live && Number.isFinite(player.last_update) && player.last_update < r.liveStamp && r.liveStamp-player.last_update < LIVE_REORDER_WINDOW_MS) return;
    if (typeof player.x === 'number') r.targetPos.x = player.x;
    if (typeof player.y === 'number') r.targetPos.y = player.y;
    if (typeof player.z === 'number') r.targetPos.z = player.z;
    if (typeof player.yaw === 'number') r.targetYaw = player.yaw;
    r.lastUpdate = Date.now();
    if (player.display_name) r.name = player.display_name;

    if(r.motion){r.motion.push(player);return;}
    // Legacy transport retains its existing presentation.
    setAnim(r, player.anim, live, Number(player.last_update));
  };

  // Native rooms present the action and the position from the same buffered
  // server moment (Duelist). Drive the exact rig's action clock, not an idle/run guess.
  const animateNative=(r,p,delta)=>{
    r.lastAnim=p.anim;
    if(r.blink.note(p.anim))startBlink(r);
    const key=remoteActionKey(p.anim,r.actionClips),clip=r.actionClips[key];
    if(!clip)return;
    const loop=isRemoteLoop(key,clip);
    const phase=Number.isFinite(p.phase)?p.phase:null;
    const reset=key!==r.nativeKey||r.nativeAction?.getClip()!==clip||
      (!loop&&phase!==null&&r.nativePhase!==null&&phase<r.nativePhase-.15&&p.last_update>r.nativeStamp);
    if(reset){
      const next=r.mixer.clipAction(clip),prev=r.nativeAction;
      next.reset().setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);
      next.clampWhenFinished=!loop;
      if(prev&&prev!==next)prev.fadeOut(loop?.10:.045);
      next.fadeIn(loop?.10:.045).play();
      r.nativeAction=next;r.nativeKey=key;
      if(remoteComboKind(key))r.comboWeapon?.swing(key,next);else r.comboWeapon?.settle();
    }
    const action=r.nativeAction;
    if(phase!==null&&action){
      // Evaluate the sender's normalized clip phase even when the render FPS
      // changes; do not integrate a second clock on top of the snapshot.
      action.paused=false;action.enabled=true;
      action.time=Math.min(Math.max(0,clip.duration-1e-5),phase*clip.duration);
      action.setEffectiveTimeScale(0);
      r.nativePhase=phase;
    }else{action?.setEffectiveTimeScale(1);r.nativePhase=null;}
    r.nativeStamp=p.last_update;
    r.mixer.update(delta);
  };

  // Render-only smoothing: network targets, local movement and combat are unchanged.
  // With g3netsmooth=0, restore the legacy frame-rate-dependent lerp instantly.
  const update = (delta) => {
    remotes.forEach((r) => {
      const sample=r.motion?.sample();
      if(sample){
        r.identityTitle=sample.visual?.titlePath?{path:sample.visual.titlePath,rank:sample.visual.titleRank}:null;
        animateNative(r,sample,delta);
        if(r.blink.isHidden()){if(!r.blink.update(delta))return;endBlink(r);}
        r.group.position.set(sample.x,sample.y,sample.z);r.group.quaternion.setFromAxisAngle(yawAxis,sample.yaw);
        if(sample.visual&&!r.presentation&&!r.presentationLoading&&!r.presentationFailed){r.presentationLoading=true;loadRemoteVisual().then(m=>{if(!disposed&&remotes.get(sample.player_id)===r)r.presentation=m.createRemoteVisualPresentation({model:r.group,scene,getInk:()=>remoteInk});}).catch(e=>{r.presentationFailed=true;console.warn('[remote visual]',e);}).finally(()=>{r.presentationLoading=false;});}
        if(r.presentation){try{r.presentation.update(delta,sample,r.nativeAction);}catch(e){console.warn('[remote visual update]',e);r.presentation.dispose();r.presentation=null;r.presentationFailed=true;}}
        r.comboWeapon?.update(delta);r.glider?.update({open:r.lastAnim==='glideHang',model:r.group,dt:delta});return;
      }
      r.mixer.update(delta);
      // unseen in a blink: the avatar waits where it vanished
      if (r.blink.isHidden()) {
        if (!r.blink.update(delta)) return;
        endBlink(r);
      }
      if (smoothingEnabled) {
        const source = [r.group.position.x, r.group.position.y, r.group.position.z];
        const target = [r.targetPos.x, r.targetPos.y, r.targetPos.z];
        const correction = reconcileNetworkPosition(source, target, delta);
        r.group.position.set(...correction.pos);
      } else {
        r.group.position.lerp(r.targetPos, 0.5);
      }
      yawQuat.setFromAxisAngle(yawAxis, r.targetYaw);
      r.group.quaternion.slerp(yawQuat, smoothingEnabled
        ? 1 - Math.exp(-20 * Math.max(0, Math.min(Number(delta) || 0, 0.1)))
        : 0.4);
      // after the pose and the placement: the stand-in's grip, the closed hand, a bow's string and arrows
      r.comboWeapon?.update(delta);
      // the glider in the hands while the packet says they glide (it unfolds and folds away)
      r.glider?.update({ open: r.lastAnim === 'glideHang', model: r.group, dt: delta });
    });
  };

  // Returns all meshes that belong to remote players (for raycasting)
  const getMeshes = () => {
    const out = [];
    remotes.forEach((r) => r.group.traverse((n) => { if (n.isMesh) out.push(n); }));
    return out;
  };

  const getRemotes = () => remotes;

  // Event listeners
  const onPlayersUpdate = (e) => {
    const selectedRoom=window.__game3dWorldPresence?.roomId;
    if(selectedRoom&&(e.detail?.source!=='fallen-sky-native'||e.detail?.roomId!==selectedRoom))return;
    const players = e.detail?.players || [];
    const seen = new Set();
    players.forEach((p) => {
      seen.add(p.player_id);
      updateRemote(p, e.detail?.live === true);
    });
    for (const id of pending.keys()) if (!seen.has(id)){pending.delete(id);identityLoads.delete(id);}
    for(const id of placeholders.keys())if(!seen.has(id))removePlaceholder(id);
    // Despawn anyone not in the latest update
    remotes.forEach((_, id) => { if (!seen.has(id)) removeRemote(id); });
  };
  const onMovement = (e) => { if (!window.__game3dWorldPresence?.roomId&&e.detail) updateRemote(e.detail, true); };

  window.addEventListener('multiplayerPlayersUpdate', onPlayersUpdate);
  window.addEventListener('webrtcMovementUpdate', onMovement);

  const dispose = () => {
    disposed = true;
    pending.clear();identityLoads.clear();
    for(const id of placeholders.keys())removePlaceholder(id);
    bodyGeometry.dispose();headGeometry.dispose();ringGeometry.dispose();bodyMaterial.dispose();headMaterial.dispose();ringMaterial.dispose();
    window.removeEventListener('multiplayerPlayersUpdate', onPlayersUpdate);
    window.removeEventListener('webrtcMovementUpdate', onMovement);
    remotes.forEach((_, id) => removeRemote(id));
  };

  // The world's blink dodge effect, made after this manager: avatars already in the world get their ghosts now.
  const setBlinkDodgeVfx = (vfx) => {
    blinkVfx = vfx || null;
    remotes.forEach((r) => blinkVfx?.prepare?.(r.group));
  };

  return { update, getMeshes, getRemotes, getVisibleCount:()=>remotes.size+placeholders.size, dispose, setBlinkDodgeVfx, setRemoteInk:ink=>{remoteInk=ink;} };
}