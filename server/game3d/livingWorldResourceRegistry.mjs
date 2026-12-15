// LW03 private resource registry preview. Only explicitly approved harvest
// anchors become nodes; decorative tree/rock meshes never grant resources.
// Coordinates, material definitions and eligibility originate in the host.
import {GATHERING_TOOL,PREVIEW_PROFESSION_CAP} from './livingWorldProfessionPreview.mjs';
export const ATLAS_TREE_SPECIES=Object.freeze(['pine','oak','maple','frostPine','palm']);
const kinds=Object.freeze({tree:'logging',ore:'mining',plant:'harvesting',relic:'archaeology'});
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__anon__','__default__'].includes(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const pos=x=>int(x)&&x>0;
const point=p=>p&&['x','y','z'].every(k=>typeof p[k]==='number'&&Number.isFinite(p[k]));
const bad=reason=>({ok:false,reason,productionReady:false});
function definitionValid(d,profession){
 return d&&id(d.id)&&d.profession===profession&&id(d.itemId)&&pos(d.quantity)&&pos(d.xp)&&
 pos(d.minLevel)&&d.minLevel<=PREVIEW_PROFESSION_CAP&&pos(d.minToolTier)&&pos(d.respawnMs)&&
 typeof d.reachM==='number'&&Number.isFinite(d.reachM)&&d.reachM>0&&
 d.toolKind===GATHERING_TOOL[profession];
}
function nodeFields(d){return {definitionId:d.id,profession:d.profession,itemId:d.itemId,quantity:d.quantity,
 xp:d.xp,minLevel:d.minLevel,minToolTier:d.minToolTier,respawnMs:d.respawnMs,reachM:d.reachM};}
export function projectResourceRegistry({scopeId,anchors,definitions,maxNodes}={}){
 if(!id(scopeId)||!Array.isArray(anchors)||!Array.isArray(definitions)||!pos(maxNodes)||anchors.length>maxNodes)
 return bad('invalid_registry_scope');
 const defs=new Map(),nodes=[],seen=new Set();
 for(const d of definitions){
  if(!d||!Object.values(kinds).includes(d.profession)||!definitionValid(d,d.profession)||defs.has(d.id))
   return bad('invalid_resource_definition');
  defs.set(d.id,d);
 }
 for(const a of anchors){
  const profession=Object.hasOwn(kinds,a?.kind)?kinds[a.kind]:null;
  const d=defs.get(a?.definitionId);
  if(!a||a.scopeId!==scopeId||!id(a.id)||seen.has(a.id)||!profession||!d||d.profession!==profession||
   a.approvedGatherAnchor!==true||a.terrainVerified!==true||a.walkableReachVerified!==true||
   a.protectedArea!==false||!point(a.position)||!int(a.revision)||!int(a.readyAt)||
   (a.kind==='tree'&&!ATLAS_TREE_SPECIES.includes(a.species)))return bad('invalid_resource_anchor');
  seen.add(a.id);
  nodes.push({id:a.id,scopeId,kind:a.kind,position:{...a.position},revision:a.revision,readyAt:a.readyAt,...nodeFields(d)});
 }
 nodes.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {ok:true,productionReady:false,scopeId,nodes};
}
// Interest query runs on approved nodes only; use a spatial index in a live
// host. No per-frame scan of decorative meshes or global spawn expansion.
export function nearbyGatheringNodes({registry,actor,position,radius,maxResults,now}={}){
 if(!registry?.ok||registry.productionReady!==false||!Array.isArray(registry.nodes)||actor?.trusted!==true||
 actor.scopeId!==registry.scopeId||!point(position)||typeof radius!=='number'||!Number.isFinite(radius)||
 radius<=0||!pos(maxResults)||!int(now))return bad('invalid_interest_query');
 const nodes=registry.nodes.filter(n=>n.readyAt<=now).map(n=>({node:n,distance:Math.hypot(
 n.position.x-position.x,n.position.y-position.y,n.position.z-position.z)}))
 .filter(x=>x.distance<=radius).sort((a,b)=>a.distance-b.distance||(a.node.id<b.node.id?-1:a.node.id>b.node.id?1:0))
 .slice(0,maxResults).map(x=>({id:x.node.id,profession:x.node.profession,distance:x.distance,position:{...x.node.position}}));
 return {ok:true,productionReady:false,nodes};
}
// A carcass is a single death instance, not the monster template ID. This
// read-only plan does not consume or respawn it; host must lock death ID and
// revision and enforce one canonical claim before granting any item.
export function inspectSkinningEligibility({actor,corpse,definition,entitlement,now}={}){
 if(!actor||actor.trusted!==true||!['ownerId','characterId','scopeId'].every(k=>id(actor[k]))||
 !int(now)||!corpse||corpse.scopeId!==actor.scopeId||!id(corpse.deathId)||!id(corpse.entityId)||
 corpse.deathVerified!==true||corpse.skinnableVerified!==true||corpse.claimed!==false||
 !int(corpse.revision)||!int(corpse.diedAt)||!int(corpse.expiresAt)||corpse.diedAt>now||
 corpse.expiresAt<=now||!definitionValid(definition,'skinning')||corpse.definitionId!==definition.id)
 return bad('invalid_carcass');
 if(!entitlement||entitlement.verified!==true||entitlement.ownerId!==actor.ownerId||
 entitlement.characterId!==actor.characterId||entitlement.scopeId!==actor.scopeId||
 entitlement.deathId!==corpse.deathId||entitlement.deathRevision!==corpse.revision||
 entitlement.lootRightsVerified!==true||entitlement.reachVerified!==true)return bad('no_skinning_rights');
 return {ok:true,productionReady:false,claimKey:[actor.scopeId,corpse.deathId],
 expectedRevision:corpse.revision,expiresAt:corpse.expiresAt,definitionId:definition.id,
 materialPreview:{definitionId:definition.itemId,quantity:definition.quantity},claimed:false,rewardsIssued:false};
}
