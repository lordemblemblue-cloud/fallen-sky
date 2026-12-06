import {createSkyland,SKYLAND_PLACES} from "../skylands/atlasSkylands.mjs";
import {GLIDE_REACH} from "../../../player/playerGlide.mjs";

// The atlas's four wind columns and the sky land each one leads to (layout correction, 2026-12-05:
// the owner's three upgraded sky lands and the new Cloudborne island; where each hangs and why is in
// skylands/atlasSkylands.mjs). Jump into a column with the glider open and it lifts you to above its
// land's landing, with room to glide down onto it.
// The Fallen Sky 2 map (?fallenSkyMap=fs2) keeps its own three islands (fallenSky2/aethel.mjs, cryo.mjs,
// sirocco.mjs); nothing here touches them.

export const ATLAS_WIND=Object.freeze({speed:16,accel:18,steerSpeed:6,entryHeight:8,clearance:18,approachReserve:20,loadRadius:240,unloadRadius:420,landMargin:80,landKeep:200});
export function requiredLaunchY(v,landing,reach=GLIDE_REACH){
 // Allow a player anywhere in the top of the column to reach the landing at trim glide, including
 // room to turn and line up.
 const distance=Math.hypot(landing.x-v.x,landing.z-v.z)+v.topRadius+ATLAS_WIND.approachReserve;
 return Math.max(v.y+v.height,landing.y+distance/reach+ATLAS_WIND.clearance);
}
// gliding: the glider is open. Then the whole column takes the hero (owner 2026-12-06: "The entire vortex itself needs to
// propel you in the air when your glider is activated"): anywhere inside its funnel, at any height below the release,
// the centre as much as the rim. Without the glider a jump still has to start at the column's foot.
export function selectAtlasWind(position,sites,{activeId=null,spentId=null,airborne=false,gliding=false}={}){
 if(![position?.x,position?.y,position?.z].every(Number.isFinite))return null;
 for(const v of sites){
  if(v.id===spentId||!Number.isFinite(v.capY))continue;
  const active=activeId===v.id;
  if(activeId!==null&&!active)continue;
  if(!active&&!airborne&&!gliding)continue;
  const t=Math.max(0,Math.min(1,(position.y-v.y)/(v.capY-v.y)));
  const funnel=active||gliding;
  const radius=funnel?v.baseRadius+(v.topRadius-v.baseRadius)*Math.pow(t,1.2):v.baseRadius;
  if(Math.hypot(position.x-v.x,position.z-v.z)>radius)continue;
  if(position.y<v.y-1.5||position.y>=v.capY-.001)continue;
  if(!active&&!gliding&&position.y>v.y+ATLAS_WIND.entryHeight)continue;
  return {id:v.id,glider:true,startY:Math.max(position.y,v.y),capY:v.capY,speed:v.speed??ATLAS_WIND.speed,accel:ATLAS_WIND.accel,
   steerSpeed:ATLAS_WIND.steerSpeed,exitHeading:v.landing?Math.atan2(v.landing.x-position.x,v.landing.z-position.z):null};
 }
 return null;
}

/** True when (x, z) is over the sky land of `place` (its plan, turned, with `margin` metres round it). */
function overLand(land,x,z,margin){
 if(!land)return false;
 const a=(-land.place.turns*Math.PI)/2,c=Math.cos(a),s=Math.sin(a),dx=x-land.place.x,dz=z-land.place.z;
 const lx=dx*c-dz*s,lz=dx*s+dz*c,b=land.box;
 return lx>b.min.x-margin&&lx<b.max.x+margin&&lz>b.min.z-margin&&lz<b.max.z+margin;
}

// Active owner atlas, not the alternate FS2 map.
// options.always: vortex ids whose land is built at once and kept (default: the Cloudborne island,
// which hangs over the middle of the map and is seen from everywhere; 6 draw calls).
export function createAtlasWindGlider(THREE,world,options={}){
 const always=new Set(options.always??["ocean"]),document=options.document;
 const sites=world.activeVortices.filter(v=>SKYLAND_PLACES[v.id]).map(v=>({v,id:v.id,x:v.group.position.x,y:v.group.position.y,z:v.group.position.z,
  baseRadius:v.baseRadius,topRadius:v.topRadius,height:v.height,speed:SKYLAND_PLACES[v.id].lift??ATLAS_WIND.speed,capY:null,land:null,landing:null,failed:false}));
 const root=new THREE.Group();root.name="owner-atlas-sky-destinations";world.worldRoot.add(root);
 let elapsed=0,disposed=false,focus=null;
 const stretch=(s,h)=>{for(const r of s.v.ribbons)r.mesh.scale.y=h/s.height;s.v.height=h;};
 const load=s=>{
  let land;
  try{
   land=createSkyland(THREE,s.id,{document});
   const {landing}=land;
   if(Math.abs(landing.x)>world.WORLD_SIZE/2-5||Math.abs(landing.z)>world.WORLD_SIZE/2-5)throw Error("Sky landing outside atlas bounds");
   root.add(land.group);land.group.updateMatrixWorld(true);
   s.land=land;s.landing=landing;s.capY=requiredLaunchY(s,landing);
   // The visible ink ribbon reaches the release height; motes already read v.height every frame.
   stretch(s,s.capY-s.y);
  }catch(error){land?.dispose?.();s.land=null;s.landing=null;s.capY=null;s.failed=true;globalThis.console?.warn?.("Atlas wind destination",s.id,error);}
 };
 const unload=s=>{s.land.dispose();s.land=null;s.landing=null;s.capY=null;stretch(s,s.height);};
 function syncSites(position){
  if(disposed)return;
  // The game hands the player's position here every frame, and to the atlas runtime only when the
  // player enters another 64 m cell: pass it on, so what is drawn near the player keeps up.
  world.updateNearField?.(position);
  focus=position;
  for(const s of sites){
   // Follow actual authored vortex transforms (e.g. Frostgate terrain correction).
   s.x=s.v.group.position.x;s.y=s.v.group.position.y;s.z=s.v.group.position.z;
   if(s.land&&s.capY!==null)s.capY=requiredLaunchY(s,s.landing);
   const d=Math.hypot(position.x-s.x,position.z-s.z);
   if(!s.land&&!s.failed&&(always.has(s.id)||d<=ATLAS_WIND.loadRadius))load(s);
   else if(s.land&&!always.has(s.id)&&d>ATLAS_WIND.unloadRadius&&!overLand(s.land,position.x,position.z,ATLAS_WIND.landKeep))unload(s);
  }
 }
 for(const s of sites)if(always.has(s.id))load(s);
 return {
  updateFocus:syncSites,
  update(dt){elapsed+=Math.min(.1,Math.max(0,dt||0));for(const s of sites)s.land?.update(elapsed,dt||0,focus);},
  insideWindColumn(p,id){const s=sites.find(v=>v.id===id);return !!s&&Math.hypot(p.x-s.x,p.z-s.z)<=s.topRadius;},
  getWindUpdraft(p,activeId,spentId,airborne,{gliding=false}={}){return selectAtlasWind(p,sites,{activeId,spentId,airborne,gliding});},
  /** The floor of a sky land under feet at (x, y, z): the highest one the feet can step onto, or null. */
  sampleSkyGround(x,y,z){
   let best=-Infinity;
   for(const s of sites){
    if(!s.land||y<s.land.bottom-60||y>s.land.top+400)continue;
    const h=s.land.sample(x,y,z);
    if(h!==null&&h>best)best=h;
   }
   return Number.isFinite(best)?best:null;
  },
  getDestinations(){return sites.map(s=>({id:s.id,name:SKYLAND_PLACES[s.id].name,landing:s.landing,capY:s.capY,loaded:!!s.land,failed:s.failed,stats:s.land?.stats()??null}));},
  /** The loaded sky land of a vortex (for tests and reviews). */
  getSkyland(id){return sites.find(s=>s.id===id)?.land??null;},
  dispose(){if(disposed)return;disposed=true;for(const s of sites){if(s.land)unload(s);}root.removeFromParent();}
 };
}
