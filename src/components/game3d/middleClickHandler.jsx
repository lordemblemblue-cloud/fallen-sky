import * as THREE from 'three';
import { setTarget, clearTarget } from './abilityStore';
import { targetBodyVolumes, rayHitBodyVolumes, softLockBody } from './combat/bodyHitVolumes.mjs';

const raycaster = new THREE.Raycaster();
// how far beside a large body's part (metres) a lock-on click still selects it
export const LOCK_ON_BODY_GRACE = 1.2;
/**
 * Handle a middle-click lock-on in the 3D game world. Priority:
 *   1. Hits on a remote player → lock camera/combat target.
 *   2. Hits on an enemy → lock camera/combat target.
 *   3. Empty space → clear current target.
 */
export function handleMiddleClick({ event, renderer, camera, enemies, remoteManager, setPlayerMenu, rogues = [], bosses = [], clearOnMiss = true }) {
  const rect = renderer.domElement.getBoundingClientRect();
  // A pointer-locked game has no movable cursor: select the reticle center.
  const locked=typeof document!=='undefined'&&document.pointerLockElement===renderer.domElement;
  const ndcX = locked ? 0 : ((event.clientX - rect.left) / rect.width) * 2 - 1;
  const ndcY = locked ? 0 : -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);

  // 1. Remote players first
  const remoteMeshes = remoteManager ? remoteManager.getMeshes() : [];
  if (remoteMeshes.length > 0) {
    const remoteHits = raycaster.intersectObjects(remoteMeshes, false);
    if (remoteHits.length > 0) {
      const hitMesh = remoteHits[0].object;
      const pid = hitMesh.userData?.remotePlayerId;
      const pname = hitMesh.userData?.remotePlayerName || 'Player';
      if (pid) {
        // PvP uses explicit lock-on. Middle-click selects the player only;
        // it never deals damage by itself. Basic attacks and offensive abilities
        // are validated against this locked target later in GameWorld3D.
        // Also set the player as the active ability target so targeted skills
        // (e.g. Lightning Strike, Frost Tornado) know the target is a player
        // and apply their PvP effect instead of enemy damage.
        setTarget({
          id: pid,
          name: pname,
          kind: 'player',
        });
        const remote = remoteManager?.getRemotes?.()?.get(pid);
        return remote?.group ? {
          id: pid,
          group: remote.group,
          name: pname,
          kind: 'player',
          aliveRef: () => remoteManager?.getRemotes?.()?.has(pid),
        } : null;
      }
    }
  }

  // 2. Hostile AI and bosses. Raycast the roots once and walk the winning
  // hit's parent chain, instead of building every skinned submesh list and
  // traversing every enemy again on EVERY held basic-attack click.
  const byRoot=new Map();
  for(const en of [...enemies,...rogues,...bosses]){
    if(!en?.alive||en.dying||en.defeated||en.group?.visible===false||!en.group)continue;
    if(en.lockOnRoot){
      if(en.prepareLockOnRaycast?.()===false)continue;
      byRoot.set(en.lockOnRoot,en);
    }else byRoot.set(en.group,en);
  }
  const hits=byRoot.size?raycaster.intersectObjects([...byRoot.keys()],true):[];
  // A large body (the story dragons, mini-bosses): the click locks on when it covers ANY body part (owner
  // 2026-12-05: "it's hard to lock on to the dragon"), not only an exact triangle of its moving mesh.
  let bodyPick=null;
  for(const en of [...enemies,...rogues,...bosses]){
    if(!en?.alive||en.dying||en.defeated||en.group?.visible===false)continue;
    const volumes=targetBodyVolumes(en);
    if(!volumes)continue;
    const hit=rayHitBodyVolumes(raycaster.ray,volumes,{pad:LOCK_ON_BODY_GRACE,far:raycaster.far});
    if(hit&&(!bodyPick||hit.distance<bodyPick.distance))bodyPick={en,distance:hit.distance};
  }
  if(bodyPick&&(!hits.length||bodyPick.distance<=hits[0].distance)){
    hits.unshift({object:bodyPick.en.lockOnRoot||bodyPick.en.group,distance:bodyPick.distance});
  }
  // nothing under the reticle: a large body close to it still locks
  if(!hits.length){
    const soft=softLockBody(raycaster.ray,[...enemies,...rogues,...bosses]);
    if(soft)hits.push({object:soft.en.lockOnRoot||soft.en.group,distance:soft.dist});
  }
  if(hits.length){
    let foundEnemy=null;
    for(const hit of hits){
      let node=hit.object;
      let candidate=null;
      let visible=true;
      while(node){
        if(node.visible===false)visible=false;
        if(!candidate)candidate=byRoot.get(node)||null;
        node=node.parent;
      }
      // Three.js recursive raycasting can hit hidden meshes. Apply the
      // visibility gate to the optional visual pick root; preserve legacy
      // enemy picking and keep the original combat group as the lock target.
      if(candidate && (!candidate.lockOnRoot || visible)){
        foundEnemy=candidate;
        break;
      }
    }
    if(foundEnemy){
      const isWorldBoss=!!foundEnemy.isBoss;
      const targetKind=isWorldBoss?'boss':
        foundEnemy.color!==undefined?'rogue':'enemy';
      setTarget({
        id:foundEnemy.id,
        name:foundEnemy.name || foundEnemy.bossName ||
          (foundEnemy.tier?foundEnemy.tier.charAt(0).toUpperCase()+
            foundEnemy.tier.slice(1)+' Enemy':'Enemy'),
        kind:targetKind,hp:foundEnemy.hp,maxHp:foundEnemy.maxHp,
        level:foundEnemy.level,
        tier:isWorldBoss?'boss':(foundEnemy.tier||
          (foundEnemy.color!==undefined?'rogue':'normal')),
        bossName:foundEnemy.bossName||foundEnemy.name||null,
      });
      return {
        id:foundEnemy.id,group:foundEnemy.group,
        name:foundEnemy.name||foundEnemy.bossName||'Enemy',
        kind:targetKind,
        // The camera frames the enemy's body (a story dragon's centre, not its nearest-part hit body), as the
        // auto-lock's targets already allow (player/actionCamera.mjs).
        sourceEnemy:foundEnemy,
        aliveRef:()=>!!foundEnemy.alive&&!foundEnemy.dying&&
          foundEnemy.group?.visible!==false,
      };
    }
  }

  // A normal left click on empty terrain must never clear a deliberate lock.
  if (!clearOnMiss) return null;
  // 3. Empty middle click → clear
  clearTarget();
  setPlayerMenu?.(null);
  return null;
}
