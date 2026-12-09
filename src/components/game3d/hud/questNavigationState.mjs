// Private per-character map bookmarks and transient guidance; no world broadcasts.
export const TRAIL_COLORS=Object.freeze({gold:{label:'Gold',core:'#fffbeb',primary:'#fbbf24',secondary:'#d97706',a:'#fef08a',b:'#f59e0b'},ice:{label:'White-blue',core:'#ffffff',primary:'#7dd3fc',secondary:'#2563eb',a:'#e0f2fe',b:'#38bdf8'},astral:{label:'Blue-purple',core:'#f5f3ff',primary:'#818cf8',secondary:'#7e22ce',a:'#c4b5fd',b:'#6366f1'},emerald:{label:'Green crystal',core:'#ecfdf5',primary:'#34d399',secondary:'#047857',a:'#a7f3d0',b:'#10b981'}});
export const TRAIL_RANGE=70, ARRIVAL_RADIUS=4;
const empty=()=>({color:'gold',saved:[],marker:null,arrived:[]});
const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.abs(p.x)<=10000&&Math.abs(p.z)<=10000&&typeof p.mapId==='string'&&p.mapId.length<=100&&typeof p.region==='string'&&p.region.length<=100;
export function navigationPoint(p){if(!validPoint(p))return null;return {id:String(p.id||'pin').slice(0,100),name:String(p.name||'Map waypoint').slice(0,80),x:p.x,z:p.z,region:p.region,mapId:p.mapId};}
export function reachedMarker(marker,position,region,mapId){return !!marker&&marker.region===region&&marker.mapId===mapId&&Math.hypot(marker.x-position.x,marker.z-position.z)<=ARRIVAL_RADIUS;}
export function clipTrail(from,to,groundAt,range=TRAIL_RANGE){
 const d=Math.hypot(to.x-from.x,to.z-from.z);if(!Number.isFinite(d)||d<ARRIVAL_RADIUS)return [];
 const end=Math.min(d,range),steps=Math.max(2,Math.ceil(end/1.4));let prior=from.y;const points=[{x:from.x,y:from.y,z:from.z,dist:0}];
 for(let i=1;i<=steps;i++){const dist=end*i/steps,x=from.x+(to.x-from.x)*dist/d,z=from.z+(to.z-from.z)*dist/d;const y=groundAt(x,z,prior);
  if(!Number.isFinite(y)||Math.abs(y-prior)>3.5)break;
  points.push({x,y,z,dist});prior=y;
 }
 return points.length>=2?points:[];
}
export function mapWorldPoint(scale,p){return {x:scale.minX+(scale.maxX-scale.minX)*p.x/1000,z:scale.maxZ-(scale.maxZ-scale.minZ)*p.y/1000};}
export function mapView(center,zoom){const size=1000/zoom,clamp=v=>Math.max(0,Math.min(1000-size,v));return {size,x:clamp(center.x-size/2),y:clamp(center.y-size/2)};}
export function anchoredZoom(view,point,zoom){const next=1000/zoom;return {x:point.x-(point.x-view.x)/view.size*next+next/2,y:point.y-(point.y-view.y)/view.size*next+next/2};}
let key='',state=empty();const listeners=new Set();
const emit=()=>{for(const fn of listeners)fn(state);};
function save(){try{if(key)localStorage.setItem(key,JSON.stringify(state));}catch{}emit();}
export function openNavigation(characterId){const next=characterId?'fallen-sky-nav-v1:'+characterId:'';if(next===key)return;key=next;state=empty();try{const raw=key?JSON.parse(localStorage.getItem(key)||'null'):null;if(raw){state.color=Object.hasOwn(TRAIL_COLORS,raw.color)?raw.color:'gold';state.saved=(Array.isArray(raw.saved)?raw.saved:[]).map(navigationPoint).filter(Boolean).slice(0,100);state.marker=navigationPoint(raw.marker);state.arrived=Array.isArray(raw.arrived)?raw.arrived.filter(s=>typeof s==='string').slice(-100):[];}}catch{}emit();}
export function getNavigation(){return state;}
export function subscribeNavigation(fn){listeners.add(fn);fn(state);return()=>listeners.delete(fn);}
export function setTrailColor(color){if(Object.hasOwn(TRAIL_COLORS,color)){state={...state,color};save();}}
export function markNavigation(p){const marker=navigationPoint(p);if(!marker)return;state={...state,marker};save();}
export function clearNavigation(){state={...state,marker:null};save();}
export function saveNavigation(p){const point=navigationPoint(p);if(!point)return;state={...state,saved:[point,...state.saved.filter(x=>!(x.mapId===point.mapId&&x.region===point.region&&Math.hypot(x.x-point.x,x.z-point.z)<2))].slice(0,100)};save();}
export function removeSavedNavigation(p){state={...state,saved:state.saved.filter(x=>x!==p)};save();}
export function finishPartyMarker(id){if(typeof id==='string'&&!state.arrived.includes(id)){state={...state,arrived:[...state.arrived,id].slice(-100)};save();}}
