import {createAethelgard} from "../../fallenSky2/aethel.mjs";
import {createKazehana} from "../../fallenSky2/cryo.mjs";
import {createSirocco} from "../../fallenSky2/sirocco.mjs";
import {GLIDE_REACH} from "../../../player/playerGlide.mjs";

export const ATLAS_WIND=Object.freeze({speed:16,accel:18,steerSpeed:6,entryHeight:8,clearance:18,approachReserve:20,loadRadius:240,unloadRadius:420});
export function requiredLaunchY(v,landing,reach=GLIDE_REACH){
 // Allow a player anywhere in the top of the column to reach the central
 // landing site at trim glide, including room to turn and line up.
 const distance=Math.hypot(landing.x-v.x,landing.z-v.z)+v.topRadius+ATLAS_WIND.approachReserve;
 return Math.max(v.y+v.height,landing.y+distance/reach+ATLAS_WIND.clearance);
}
export function selectAtlasWind(position,sites,{activeId=null,spentId=null,airborne=false}={}){
 if(![position?.x,position?.y,position?.z].every(Number.isFinite))return null;
 for(const v of sites){
  if(v.id===spentId||!Number.isFinite(v.capY))continue;
  const active=activeId===v.id;
  if(activeId!==null&&!active)continue;
  if(!active&&!airborne)continue;
  const t=Math.max(0,Math.min(1,(position.y-v.y)/(v.capY-v.y)));
  const radius=active?v.baseRadius+(v.topRadius-v.baseRadius)*Math.pow(t,1.2):v.baseRadius;
  if(Math.hypot(position.x-v.x,position.z-v.z)>radius)continue;
  if(position.y<v.y-1.5||position.y>=v.capY-.001)continue;
  if(!active&&position.y>v.y+ATLAS_WIND.entryHeight)continue;
  return {id:v.id,glider:true,startY:Math.max(position.y,v.y),capY:v.capY,speed:ATLAS_WIND.speed,accel:ATLAS_WIND.accel,
   steerSpeed:ATLAS_WIND.steerSpeed,exitHeading:v.landing?Math.atan2(v.landing.x-position.x,v.landing.z-position.z):null};
 }
 return null;
}
// Active owner atlas, not the alternate FS2 map. Reuse its three authored
// sky environments without their standalone renderers or extra animation loop.
export function createAtlasWindGlider(THREE,world){
 const factories={grass:createAethelgard,snow:createKazehana,sand:createSirocco};
 const names={grass:"Aethelgard",snow:"Kazehana Celestia",sand:"Sirocco Solis"};
 const sites=world.activeVortices.map(v=>({v,id:v.id,x:v.group.position.x,y:v.group.position.y,z:v.group.position.z,
  baseRadius:v.baseRadius,topRadius:v.topRadius,height:v.height,capY:v.id==="ocean"?v.group.position.y+v.height:null,asset:null,landing:null,failed:false}));
 const root=new THREE.Group();root.name="owner-atlas-sky-destinations";world.worldRoot.add(root);
 let elapsed=0,disposed=false;
 const disposeAsset=asset=>{
  const geometries=new Set(),materials=new Set(),textures=new Set();
  asset.group.traverse(o=>{
   if(o.geometry)geometries.add(o.geometry);
   for(const m of [o.material].flat())if(m){materials.add(m);for(const t of Object.values(m))if(t?.isTexture)textures.add(t);}
  });
  asset.group.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
 };
 function syncSites(position){
  if(disposed)return;
  // The game hands the player's position here every frame, and to the atlas runtime only when the
  // player enters another 64 m cell: pass it on, so what is drawn near the player keeps up.
  world.updateNearField?.(position);
  for(const s of sites){
   // Follow actual authored vortex transforms (e.g. Frostgate terrain correction).
   s.x=s.v.group.position.x;s.y=s.v.group.position.y;s.z=s.v.group.position.z;
   if(s.id==="ocean"){s.capY=s.y+s.height;continue;}
   const d=Math.hypot(position.x-s.x,position.z-s.z);
   const landD=s.landing?Math.hypot(position.x-s.landing.x,position.z-s.landing.z):Infinity;
   if(!s.asset&&!s.failed&&d<=ATLAS_WIND.loadRadius){
    let asset;
    try{
     asset=factories[s.id](THREE);
     const entry=asset.sample(0,0,0,elapsed);
     if(!Number.isFinite(entry))throw Error("No authored central landing surface");
     const bounds=new THREE.Box3().setFromObject(asset.group);
     // Keep the column clear of the island underside. Desert offsets west,
     // meadow/snow east. Derive the separation from actual asset bounds.
     const direction=s.id==="sand"?-1:1;
     const nearExtent=direction>0?Math.max(0,-bounds.min.x):Math.max(0,bounds.max.x);
     const separation=nearExtent+s.topRadius+12;
     const lx=s.x+direction*separation,lz=s.z;
     const ly=s.y+s.height;
     if(Math.abs(lx)>world.WORLD_SIZE/2-5)throw Error("Sky landing outside atlas bounds");
     asset.group.name=names[s.id];asset.group.position.set(lx,ly-entry,lz);
     asset.group.traverse(o=>{if(o.isLight)o.visible=false;});
     root.add(asset.group);asset.group.updateMatrixWorld(true);
     s.asset=asset;s.landing={x:lx,y:ly,z:lz};
     s.capY=requiredLaunchY(s,s.landing);
     // Stretch the visible ink ribbon to the actual release altitude; motes
     // already read v.height every frame. Don't scale the whole group twice.
     const h=s.capY-s.y;
     for(const r of s.v.ribbons)r.mesh.scale.y=h/s.height;
     s.v.height=h;
    }catch(error){if(asset)disposeAsset(asset);s.asset=null;s.landing=null;s.capY=null;s.failed=true;console.warn("Atlas wind destination",s.id,error);}
   }else if(s.asset&&Math.min(d,landD)>ATLAS_WIND.unloadRadius){
    disposeAsset(s.asset);s.asset=null;s.landing=null;s.capY=null;
    for(const r of s.v.ribbons)r.mesh.scale.y=1;s.v.height=s.height;
   }
  }
 }
 return {
  updateFocus:syncSites,
  update(dt){elapsed+=Math.min(.1,Math.max(0,dt||0));for(const s of sites)s.asset?.update(elapsed);},
  insideWindColumn(p,id){const s=sites.find(v=>v.id===id);return !!s&&Math.hypot(p.x-s.x,p.z-s.z)<=s.topRadius;},
  getWindUpdraft(p,activeId,spentId,airborne){return selectAtlasWind(p,sites,{activeId,spentId,airborne});},
  sampleSkyGround(x,y,z){
   let best=-Infinity;
   for(const s of sites){
    const a=s.asset;if(!a)continue;const p=a.group.position;
    if(Math.abs(x-p.x)>220||Math.abs(z-p.z)>220||y<p.y-60)continue;
    const h=a.sample(x-p.x,z-p.z,y-p.y,elapsed)+p.y;
    if(Number.isFinite(h)&&h<=y+1.1)best=Math.max(best,h);
   }
   return Number.isFinite(best)?best:null;
  },
  getDestinations(){return sites.map(s=>({id:s.id,landing:s.landing,capY:s.capY,loaded:!!s.asset,failed:s.failed}));},
  dispose(){if(disposed)return;disposed=true;for(const s of sites){if(s.asset)disposeAsset(s.asset);s.asset=null;for(const r of s.v.ribbons)r.mesh.scale.y=1;s.v.height=s.height;}root.removeFromParent();}
 };
}
