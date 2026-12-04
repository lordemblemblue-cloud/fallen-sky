import * as THREE from 'three';
import { AXE_WORLD_SCALE } from '../axe/core/axeWorldScaleConfig';
import {
  manorGame2Follow,manorGame2CameraPose,
  manorGame2EaseCameraClip,
} from '../../dashboard/lakesideManor/manorGame2Controls.mjs';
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

const tmpCamera=new THREE.Vector3();
const tmpTarget=new THREE.Vector3();
const tmpToTarget=new THREE.Vector3();
const tmpFromPlayer=new THREE.Vector3();
const tmpBoom=new THREE.Vector3();
const tmpRayStart=new THREE.Vector3();
const tmpRayDirection=new THREE.Vector3();

const smooth01=t=>{const u=Math.max(0,Math.min(1,t));return u*u*(3-2*u);};
const lerpV=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});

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
    this.clipDistance=null;
    this.autoLockModel=null;
    this.autoLockAge=0;
    this.autoLockScanAge=0;
    this.autoLockManagedId=null;
    this.autoLockLastRef=null;
    this.autoLockSuppressId=null;
    this.autoLockPause=0;

    // Preserve the existing battle-specific target framing and safety caps.
    this.combatDistance=AXE_WORLD_SCALE.camera.combatDistance;
    this.defaultDistance=GAME3D_GAME2_CAMERA.distance;
    this.minPlayerDistance=AXE_WORLD_SCALE.camera.minimumDistance;
    this.targetHeight=AXE_WORLD_SCALE.camera.targetHeight;
  }

  clipAgainstTerrain(pose){
    // Include nearby architectural blockers (town walls, roofs, and the Moon
    // Sanctum) so the follow camera cannot pass behind them and hide the avatar.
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

  update(delta,movementIntent={}){
    const model=this.modelRef.current;
    if(!model)return;
    const dt=Number.isFinite(delta)?Math.max(0,Math.min(delta,.12)):0;
    this.updateEveAdamAutoLock(dt,model);
    const o=this.orbit.current;
    const lockedTarget=this.lockOnTargetRef.current;
    const aimBlend=this.aim?this.aim.update(dt):0;
    // Mouse-driven bow reticle owns the direction even with a previously
    // selected/auto-locked enemy. Lock selection must not pull the camera away.
    if(lockedTarget?.group&&(!lockedTarget.aliveRef||lockedTarget.aliveRef())&&
       aimBlend<=.0001&&(!this.aim?.bowEquipped||lockedTarget.practiceDummy===true)){
      const targetPos=lockedTarget.group.position;
      tmpToTarget.set(targetPos.x-model.position.x,0,
        targetPos.z-model.position.z);
      const pairDistance=tmpToTarget.length();
      if(pairDistance>.001){
        tmpToTarget.normalize();
        const lockYaw=Math.atan2(-tmpToTarget.x,-tmpToTarget.z);
        const yawDelta=Math.atan2(Math.sin(lockYaw-o.yaw),
          Math.cos(lockYaw-o.yaw));
        o.yaw+=yawDelta*Math.min(1,6*dt);
      }
      const dynamicDistance=THREE.MathUtils.clamp(
        pairDistance*.45+this.combatDistance,this.combatDistance-.2,12);
      tmpTarget.addVectors(model.position,targetPos).multiplyScalar(.5);
      tmpTarget.y+=this.targetHeight*.87;
      tmpCamera.set(
        model.position.x-tmpToTarget.x*dynamicDistance,
        model.position.y+this.targetHeight+1.05,
        model.position.z-tmpToTarget.z*dynamicDistance);
      // Preserve lock-on's boss framing, but never put the camera underneath
      // a real hillside or registered architectural walkable surface.
      const safe=this.clipAgainstTerrain({
        target:{x:tmpTarget.x,y:tmpTarget.y,z:tmpTarget.z},
        eye:{x:tmpCamera.x,y:tmpCamera.y,z:tmpCamera.z}});
      const dry=keepEyeAboveWater(safe.eye,this.waterSurfaceAt);
      tmpCamera.set(dry.x,dry.y,dry.z);
      this.camera.position.lerp(tmpCamera,1-Math.exp(-10*dt));
      tmpFromPlayer.subVectors(this.camera.position,model.position);
      if(tmpFromPlayer.lengthSq()<
          this.minPlayerDistance*this.minPlayerDistance||
          tmpFromPlayer.dot(tmpToTarget)>-.35){
        this.camera.position.copy(tmpCamera);
      }
      this.camera.lookAt(tmpTarget);
      this.applyFov(this.baseFov,dt);
      this.followTarget=null;
      this.clipDistance=null;
      return;
    }

    // An aiming player keeps their selected target; it resumes on release.
    if(lockedTarget&&aimBlend<=.0001&&!this.aim?.bowEquipped)this.lockOnTargetRef.current=null;
    if(!Number.isFinite(o.yaw))o.yaw=0;
    if(!Number.isFinite(o.pitch))o.pitch=GAME3D_GAME2_CAMERA.pitch;
    // A basic bow sequence: the pivot stays on the player's physical position (leaning a little toward an active
    // manifestation, never while aimed) and the eye eases back by the table's share. The view direction stays the
    // player's own, so mouse look and the reticle's aim are unchanged.
    const cinematic=this.bowCinematic?.sample?.()||null;
    const pos=bowCinematicPivot(cinematic,model.position,aimBlend);
    if(!this.followTarget||Math.hypot(
      this.followTarget.x-pos.x,
      this.followTarget.y-pos.y,
      this.followTarget.z-pos.z)>18){
      // Respawns, portal transfers and teleports need a fresh follow target.
      this.followTarget={x:pos.x,y:pos.y,z:pos.z};
      this.clipDistance=null;
    }else{
      this.followTarget=manorGame2Follow(this.followTarget,pos,dt);
    }
    const requested=Number.isFinite(o.distance)?o.distance:this.defaultDistance;
    // Keep sprint responsiveness while retaining a close, shoulder-level shot.
    const pullback=movementIntent?.sprintHeld?.42:0;
    const distance=Math.min(GAME3D_GAME2_CAMERA.maxDistance,
      Math.max(GAME3D_GAME2_CAMERA.minDistance,requested+pullback));
    // The bow pullback moves the eye back along its own view line, before the terrain test below.
    const pose=bowCinematicPullback(manorGame2CameraPose({
      ...this.followTarget,yaw:game3dToGame2Yaw(o.yaw),
      pitch:o.pitch,distance}),cinematic?.distanceScale||1);
    // World 3D retains terrain/bridge/indoor *actual geometry* ray tests;
    // Luna's smooth recovery comes after immediate obstruction contraction.
    const clipped=this.clipAgainstTerrain(pose);
    const eased=manorGame2EaseCameraClip(clipped,this.clipDistance,dt,12);
    this.clipDistance=eased.distance;
    let eye={x:eased.pose.eye.x,y:eased.pose.eye.y,z:eased.pose.eye.z};
    let target={x:eased.pose.target.x,y:eased.pose.target.y,z:eased.pose.target.z};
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
    eye=keepEyeAboveWater(eye,this.waterSurfaceAt);
    this.camera.position.set(eye.x,eye.y,eye.z);
    this.camera.lookAt(target.x,target.y,target.z);
    this.applyFov(fov,dt);
  }
}
