import * as THREE from 'three';
import {
  manorGame2Follow,manorGame2CameraPose,MANOR_GAME2_CAMERA,
} from '../../dashboard/lakesideManor/manorGame2Controls.mjs';
// The action camera's math (owner 2026-12-05, Elden Ring / DMC5 feel): stable lock-on framing, capped turning,
// eased distance and a spring arm that recovers instead of popping. See actionCamera.mjs for the why.
import {
  ACTION_CAMERA,damp,dampPoint,dampAngle,lockFocusOf,lockOnFraming,lockOnLookPoint,
  createSpringArm,stepSpringArm,finitePoint,
} from './actionCamera.mjs';
import {GAME3D_GAME2_CAMERA,game3dToGame2Yaw} from './Game3DGame2Camera.mjs';
// Over the river or a lake the eye stays above the water line (GameWorld3D sets waterSurfaceAt).
import {keepEyeAboveWater} from '../axe/world/game3dWaterSurface.mjs';
import {OTS_AIM,computeOTSAimPose,clipAimBoom} from './otsAim.mjs';
import {bowCinematicPivot,bowCinematicPullback,bowCinematicExtendEye} from './bowCinematicCamera.mjs';
import {getActiveCharacter} from '../characterStore';
import {isAXEAutoTargetNearbyEnabled} from '../axe/player/AXEControlSettingsStore';
import {getAbilityState,setTarget,clearTarget} from '../abilityStore';
import {
  GAME3D_EVE_ADAM_AUTO_LOCK,isEveAdamGame3DHero,
  isAutoLockEnemyValid,chooseEveAdamAutoTarget,makeEveAdamAutoLockTarget,
} from './Game3DAutoTargetLock.mjs';

const tmpBoom=new THREE.Vector3();
const tmpBodyCentre=new THREE.Vector3();
const tmpBodySize=new THREE.Vector3();
const tmpRayStart=new THREE.Vector3();
const tmpRayDirection=new THREE.Vector3();

const smooth01=t=>{const u=Math.max(0,Math.min(1,t));return u*u*(3-2*u);};
const lerpV=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const lengthBetween=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// A lock target without named body volumes (ordinary enemies, world bosses, players): its model's centre height
// and flat radius, measured once per lock. World bosses are ~12 m tall, so their feet are no place to aim at.
function measureLockBody(group){
  const fallback={height:1.1,radius:.6};
  try{
    if(!group||typeof THREE.Box3!=='function')return fallback;
    group.updateMatrixWorld?.(true);
    const box=new THREE.Box3().setFromObject(group);
    if(box.isEmpty())return fallback;
    box.getCenter(tmpBodyCentre);box.getSize(tmpBodySize);
    const height=tmpBodyCentre.y-group.position.y;
    const radius=Math.max(tmpBodySize.x,tmpBodySize.z)/2;
    if(!Number.isFinite(height)||!Number.isFinite(radius))return fallback;
    return {height:THREE.MathUtils.clamp(height,.4,12),radius:THREE.MathUtils.clamp(radius,.3,14)};
  }catch{
    return fallback;
  }
}

export class PlayerCameraSystem {
  constructor({camera,orbit,modelRef,lockOnTargetRef,groundMeshes=[],
    aim=null,cameraColliders=null}){
    this.camera=camera;
    this.orbit=orbit;
    this.waterSurfaceAt=null; // (x, z, nearY) => water height or null; GameWorld3D sets it (keepEyeAboveWater)
    this.modelRef=modelRef;
    this.lockOnTargetRef=lockOnTargetRef;
    // Over-the-shoulder aiming. `aim` is createOTSAimState(); the pose blends
    // out of this follow camera while it is held, so exploration is unchanged.
    this.aim=aim;
    // Solid world meshes (terrain, floors, roofs, walls, town buildings) used by
    // the OTS spring arm. A function is re-read every aim frame so late-loaded
    // town meshes are included without rebuilding the camera.
    this.cameraColliders=cameraColliders;
    // The basic bow attack's cinematic camera (player/bowCinematicCamera.mjs); GameWorld3D sets it and updates it
    // each frame just before this camera. Its sample() gives the distance scale and the pivot's lean.
    this.bowCinematic=null;
    this.aimRaycaster=new THREE.Raycaster();
    this.baseFov=Number.isFinite(camera?.fov)?camera.fov:55;
    // Shared actual player-foot/terrain meshes. No cosmetic grass or foliage,
    // custom gameplay colliders, or server authority changes.
    this.groundMeshes=groundMeshes;
    this.groundRaycaster=new THREE.Raycaster();
    this.followTarget=null;
    // Action camera state: the arm's pulled-in length (null = free), the eased boom distance, and the lock-on's
    // blend (0 follow .. 1 locked), smoothed focus point and size, and the measured body of the current target.
    this.arm=createSpringArm();
    this.distance=null;
    this.lockBlend=0;
    this.lockFocus=null;
    this.lockRadius=1;
    this.lockBody=null;
    this.autoLockModel=null;
    this.autoLockAge=0;
    this.autoLockScanAge=0;
    this.autoLockManagedId=null;
    this.autoLockLastRef=null;
    this.autoLockSuppressId=null;
    this.autoLockPause=0;

    this.defaultDistance=GAME3D_GAME2_CAMERA.distance;
  }

  clipAgainstTerrain(pose){
    // Include architectural blockers (town walls, roofs, and the Moon Sanctum)
    // so the follow camera cannot pass behind them and hide the avatar.
    const meshes=typeof this.cameraColliders==='function'
      ?this.cameraColliders()
      :this.groundMeshes;
    if(!pose?.eye||!pose?.target||!Array.isArray(meshes)||meshes.length===0)
      return pose;
    const {eye,target}=pose;
    tmpBoom.set(eye.x-target.x,eye.y-target.y,eye.z-target.z);
    const desired=tmpBoom.length();
    if(!Number.isFinite(desired)||desired<.45)return pose;
    tmpRayDirection.copy(tmpBoom).multiplyScalar(1/desired);
    // Start just beyond the player's chest to avoid the supporting floor's
    // own near-zero contact. Cast only to the requested camera eye.
    tmpRayStart.set(target.x,target.y,target.z)
      .addScaledVector(tmpRayDirection,.2);
    this.groundRaycaster.set(tmpRayStart,tmpRayDirection);
    this.groundRaycaster.near=.02;
    this.groundRaycaster.far=desired-.2;
    const hit=this.groundRaycaster.intersectObjects(meshes,true)
      .find(h=>h?.object?.visible!==false&&Number.isFinite(h.distance));
    if(!hit)return pose;
    // Pull camera in front of real raised terrain, roofs/floors that are
    // registered as walkable, and bridge decks. Never hide visible meshes.
    const safeDistance=Math.min(desired,Math.max(.27,hit.distance-.24+.2));
    return {target,eye:{
      x:target.x+tmpRayDirection.x*safeDistance,
      y:target.y+tmpRayDirection.y*safeDistance,
      z:target.z+tmpRayDirection.z*safeDistance,
    }};
  }

  // Auto-lock is explicitly opt-in through Controls, and defaults OFF.
  // Mere proximity / enemy spawning must never take camera control.
  // Existing middle-click locks always take priority; no auto PvP targeting.
  // A manual middle-click that clears our own lock temporarily suspends auto
  // acquisition and excludes that same foe until it leaves retention range.
  updateEveAdamAutoLock(delta,model){
    if(!model?.position||!this.lockOnTargetRef)return;
    const dt=Number.isFinite(delta)?Math.max(0,Math.min(delta,.12)):0;
    if(model!==this.autoLockModel){
      // Character selection can replace Eve with Adam in the same world.
      // An old automatically acquired foe must not follow the new avatar.
      const previous=this.lockOnTargetRef.current;
      if(previous?.autoAcquired){
        this.lockOnTargetRef.current=null;
        if(getAbilityState()?.target?.kind!=='player' &&
           String(getAbilityState()?.target?.id)===String(previous.id))
          clearTarget();
      }
      this.autoLockModel=model;
      this.autoLockAge=0;
      this.autoLockScanAge=0;
      this.autoLockManagedId=null;
      this.autoLockLastRef=null;
      this.autoLockSuppressId=null;
      this.autoLockPause=0;
    }
    this.autoLockAge+=dt;
    this.autoLockPause=Math.max(0,this.autoLockPause-dt);
    const current=this.lockOnTargetRef.current;
    if(this.autoLockManagedId!==null && current!==this.autoLockLastRef){
      // Only a user/manual handler can replace or clear our live managed ref.
      if(!current){
        this.autoLockSuppressId=this.autoLockManagedId;
        this.autoLockPause=2;
        // Manual middle-click on the already auto-locked foe clears the
        // camera ref. Clear its stale HP bar too; keep PvP selections intact.
        const selected=getAbilityState()?.target;
        if(selected&&selected.kind!=='player'&&
           String(selected.id)===this.autoLockManagedId)clearTarget();
      }
      this.autoLockManagedId=null;
      this.autoLockLastRef=null;
    }
    const global=typeof window!=='undefined'?window:null;
    const disabled=!global||this.aim?.bowEquipped||!isAXEAutoTargetNearbyEnabled()||
      !isEveAdamGame3DHero(model,getActiveCharacter())||
      global.__axeUiModalOpen||global.__axeServiceModeOpen||
      global.__axeWorldMapOpen||global.__axePauseMenuOpen||
      global.__axeTileInspectionEditing||global.__game3dDedicatedMode||
      global.__activeDuel||typeof document!=='undefined'&&document.hidden;
    const release=(target)=>{
      if(this.lockOnTargetRef.current!==target)return;
      this.lockOnTargetRef.current=null;
      this.autoLockManagedId=null;
      this.autoLockLastRef=null;
      // Do not erase a manually selected player or a changed ability target.
      const selected=getAbilityState()?.target;
      if(selected&&selected.kind!=='player'&&
          String(selected.id)===String(target.id))clearTarget();
    };
    if(disabled){
      if(current?.autoAcquired)release(current);
      return;
    }
    if(this.autoLockSuppressId!==null){
      const candidates=[
        ...(Array.isArray(global.__gw3dEnemies)?global.__gw3dEnemies:[]),
        ...(Array.isArray(global.__gw3dBosses)?global.__gw3dBosses:[]),
        ...(Array.isArray(global.__gw3dRogues)?global.__gw3dRogues:[]),
      ];
      const ex=candidates.find(e=>String(e?.id)===this.autoLockSuppressId);
      if(!isAutoLockEnemyValid(ex,model.position))
        this.autoLockSuppressId=null;
    }
    if(current?.autoAcquired){
      if(isAutoLockEnemyValid(current.sourceEnemy,model.position))return;
      release(current); // dead, hidden, out of reach: camera returns to follow.
    }else if(current){
      return; // user-selected enemy or player must never be overwritten
    }
    if(this.autoLockAge<GAME3D_EVE_ADAM_AUTO_LOCK.enterDelaySeconds||
        this.autoLockPause>0)return;
    this.autoLockScanAge+=dt;
    if(this.autoLockScanAge<GAME3D_EVE_ADAM_AUTO_LOCK.scanIntervalSeconds)
      return;
    this.autoLockScanAge=0;
    const target=chooseEveAdamAutoTarget({
      origin:model.position,yaw:this.orbit.current.yaw,
      enemies:global.__gw3dEnemies,bosses:global.__gw3dBosses,
      rogues:global.__gw3dRogues,
      excludeIds:this.autoLockSuppressId===null?[]:[this.autoLockSuppressId],
    });
    if(!target)return;
    const category=(global.__gw3dBosses||[]).includes(target)?'boss':
      (global.__gw3dRogues||[]).includes(target)?'rogue':'enemy';
    const lock=makeEveAdamAutoLockTarget(target,category);
    if(!lock)return;
    this.lockOnTargetRef.current=lock;
    this.autoLockLastRef=lock;
    this.autoLockManagedId=String(lock.id);
    // Use the existing compact upper-right HP rail, without making attacks,
    // moving the player, awarding damage or altering worker PvP authority.
    setTarget({
      id:lock.id,name:lock.name,kind:lock.kind,
      hp:target.hp,maxHp:target.maxHp,level:target.level,
      bossName:target.bossName||null,tier:target.tier||lock.kind,
    });
  }

  resolveColliders(){
    const source=this.cameraColliders;
    if(typeof source==='function'){
      const list=source();
      return Array.isArray(list)?list:[];
    }
    return Array.isArray(source)?source:[];
  }

  // Aiming zooms in; letting go returns to the scene FOV. Smoothed so the
  // projection matrix never jumps.
  applyFov(nextFov,dt){
    if(!this.camera||!Number.isFinite(nextFov))return;
    if(Math.abs(this.camera.fov-nextFov)<.01)return;
    this.camera.fov+=(nextFov-this.camera.fov)*(1-Math.exp(-OTS_AIM.fovLerp*dt));
    if(Math.abs(this.camera.fov-nextFov)<.01)this.camera.fov=nextFov;
    this.camera.updateProjectionMatrix();
  }

  // The lock-on's target, sampled for this frame: a stable point on its body (never the hit-body proxy, which story
  // dragons move to whichever part is nearest the hero) and its size, both smoothed. Null when it has no position.
  sampleLock(lock,dt){
    if(!this.lockBody||this.lockBody.id!==String(lock.id)||this.lockBody.group!==lock.group){
      this.lockBody={id:String(lock.id),group:lock.group,...measureLockBody(lock.group)};
    }
    const sample=lockFocusOf(lock,this.lockBody);
    if(!sample||!finitePoint(sample.focus))return null;
    if(!this.lockFocus||this.lockBlend<.02){
      // engaging from the follow camera: start on the target itself (the blend eases the view over)
      this.lockFocus=sample.focus;
      this.lockRadius=sample.radius;
    }else{
      // switching targets or a moving body: the focus glides, it never jumps
      this.lockFocus=dampPoint(this.lockFocus,sample.focus,ACTION_CAMERA.lockFocusRate,dt);
      this.lockRadius=damp(this.lockRadius,sample.radius,ACTION_CAMERA.lockRadiusRate,dt);
    }
    return sample;
  }

  update(delta,movementIntent={}){
    const model=this.modelRef.current;
    if(!model)return;
    const dt=Number.isFinite(delta)?Math.max(0,Math.min(delta,.12)):0;
    this.updateEveAdamAutoLock(dt,model);
    const o=this.orbit.current;
    const lockedTarget=this.lockOnTargetRef.current;
    const aimBlend=this.aim?this.aim.update(dt):0;
    if(!Number.isFinite(o.yaw))o.yaw=0;
    if(!Number.isFinite(o.pitch))o.pitch=GAME3D_GAME2_CAMERA.pitch;
    // Mouse-driven bow reticle owns the direction even with a previously
    // selected/auto-locked enemy. Lock selection must not pull the camera away.
    const lockLive=!!(lockedTarget?.group&&(!lockedTarget.aliveRef||lockedTarget.aliveRef())&&
       aimBlend<=.0001&&(!this.aim?.bowEquipped||lockedTarget.practiceDummy===true));
    // An aiming player keeps their selected target; it resumes on release.
    if(!lockLive&&lockedTarget&&aimBlend<=.0001&&!this.aim?.bowEquipped)this.lockOnTargetRef.current=null;
    const locked=lockLive&&!!this.sampleLock(lockedTarget,dt);
    this.lockBlend=damp(this.lockBlend,locked?1:0,ACTION_CAMERA.lockBlendRate,dt);
    if(!locked&&this.lockBlend<.001){this.lockBlend=0;this.lockFocus=null;}

    // A basic bow sequence: the pivot stays on the player's physical position (leaning a little toward an active
    // manifestation, never while aimed) and the eye eases back by the table's share. The view direction stays the
    // player's own, so mouse look and the reticle's aim are unchanged. (Lock-on framing, as before, takes no part.)
    const cinematic=locked?null:(this.bowCinematic?.sample?.()||null);
    const pos=bowCinematicPivot(cinematic,model.position,aimBlend);
    if(!this.followTarget||Math.hypot(
      this.followTarget.x-pos.x,
      this.followTarget.y-pos.y,
      this.followTarget.z-pos.z)>18){
      // Respawns, portal transfers and teleports need a fresh follow target.
      this.followTarget={x:pos.x,y:pos.y,z:pos.z};
      this.arm=createSpringArm();
    }else{
      this.followTarget=manorGame2Follow(this.followTarget,pos,dt);
    }
    const requested=Number.isFinite(o.distance)?o.distance:this.defaultDistance;
    // Keep sprint responsiveness while retaining a close, shoulder-level shot.
    const pullback=movementIntent?.sprintHeld?.42:0;
    let wanted=Math.min(GAME3D_GAME2_CAMERA.maxDistance,
      Math.max(GAME3D_GAME2_CAMERA.minDistance,requested+pullback));
    if(locked){
      // Elden Ring style: the camera swings behind the hero to face the target, at a capped speed, holding still
      // while the target is overhead or underfoot; it drops and tilts up for a raised target and backs off for a big one.
      const frame=lockOnFraming({
        hero:{x:this.followTarget.x,y:this.followTarget.y+MANOR_GAME2_CAMERA.targetHeight,z:this.followTarget.z},
        focus:this.lockFocus,radius:this.lockRadius,yaw:o.yaw,baseDistance:requested,
        targetHeight:MANOR_GAME2_CAMERA.targetHeight,
      });
      o.yaw=dampAngle(o.yaw,frame.yaw,{rate:ACTION_CAMERA.lockYawRate,dt,weight:frame.yawWeight,
        maxSpeed:ACTION_CAMERA.lockYawMaxSpeed});
      o.pitch=damp(o.pitch,frame.pitch,ACTION_CAMERA.lockPitchRate,dt);
      wanted=frame.distance;
    }
    // Zoom, sprint and lock distances ease; they never cut.
    this.distance=damp(this.distance,wanted,ACTION_CAMERA.distanceRate,dt);
    // The bow pullback moves the eye back along its own view line, before the terrain test below.
    const pose=bowCinematicPullback(manorGame2CameraPose({
      ...this.followTarget,yaw:game3dToGame2Yaw(o.yaw),
      pitch:o.pitch,distance:this.distance}),cinematic?.distanceScale||1);
    // World 3D retains terrain/bridge/indoor *actual geometry* ray tests. The spring arm pulls in at once (never
    // shows the inside of a wall), holds a moment, then eases back out, so pillars no longer pop the camera.
    const clipped=this.clipAgainstTerrain(pose);
    const armLength=stepSpringArm(this.arm,{
      desired:lengthBetween(pose.eye,pose.target),
      limit:lengthBetween(clipped.eye,clipped.target),dt});
    let eye={x:pose.eye.x,y:pose.eye.y,z:pose.eye.z};
    let target={x:pose.target.x,y:pose.target.y,z:pose.target.z};
    if(armLength!==null){
      const full=lengthBetween(pose.eye,pose.target)||1;
      eye=lerpV(target,pose.eye,armLength/full);
    }
    if(this.lockBlend>.0001&&this.lockFocus){
      // The view aims between hero and target, the hero kept on screen (within part of the half field of view).
      const halfFov=THREE.MathUtils.degToRad((Number.isFinite(this.camera?.fov)?this.camera.fov:this.baseFov)/2);
      const look=lockOnLookPoint({eye,hero:target,focus:this.lockFocus,
        share:ACTION_CAMERA.lockLookShare,maxHeroAngle:halfFov*ACTION_CAMERA.lockHeroMargin});
      target=lerpV(target,look,smooth01(this.lockBlend));
    }
    let fov=this.baseFov;
    if(aimBlend>.0001&&this.aim){
      // Same follow target the exploration camera uses, so the hand-off into
      // the shoulder pose never pops on stairs, bridges or a moving mount.
      const aimPose=computeOTSAimPose({
        x:this.followTarget.x,y:this.followTarget.y,z:this.followTarget.z,
        yaw:o.yaw,pitch:o.pitch,side:this.aim.sideBlend,
      });
      const aimEye=clipAimBoom({
        anchor:aimPose.anchor,
        eye:bowCinematicExtendEye(aimPose.eye,aimPose.target,OTS_AIM.boom*((cinematic?.distanceScale||1)-1)),
        meshes:this.resolveColliders(),raycaster:this.aimRaycaster,
        margin:OTS_AIM.collisionMargin,minBoom:OTS_AIM.minBoom,
      });
      const t=smooth01(aimBlend);
      eye=lerpV(eye,aimEye,t);
      target=lerpV(target,aimPose.target,t);
      fov=this.baseFov+(OTS_AIM.fov-this.baseFov)*t;
    }
    // Lock-on framing and the follow camera share this last step (one eye, kept over the water line).
    eye=keepEyeAboveWater(eye,this.waterSurfaceAt);
    this.camera.position.set(eye.x,eye.y,eye.z);
    this.camera.lookAt(target.x,target.y,target.z);
    this.applyFov(fov,dt);
  }
}
