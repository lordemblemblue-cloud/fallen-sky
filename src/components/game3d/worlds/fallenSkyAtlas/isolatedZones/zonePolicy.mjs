// Owner atlas isolated-region policy. Metres, world coordinates, no story mutations.
// Constructed towns + named border town, hamlet and public village.
const town=(id,x,z,halfX,halfZ)=>Object.freeze({id,kind:"town",x,z,halfX,halfZ});
export const ATLAS_ISOLATED_ZONES=Object.freeze([
 town("MAP05",0,0,85,85),town("MAP37",660,-280,70,62.5),
 town("MAP38",-520,730,72.5,65),town("MAP14",185,295,70,60),
 town("MAP31",690,260,54,50),town("MAP44",-540,-340,63,59),
 Object.freeze({id:"MAP03",kind:"sanctum",x:-75,z:-330,radius:60})
]);
export const EXIT_BUFFER=5;
export const LOCAL_GROUND_MARGIN=16;
export function zoneContains(zone,p,buffer=0){
 if(!Number.isFinite(p?.x)||!Number.isFinite(p?.z))return false;
 const x=Math.abs(p.x-zone.x),z=Math.abs(p.z-zone.z);
 return zone.kind==="sanctum"?Math.hypot(x,z)<=zone.radius+buffer:x<=zone.halfX+buffer&&z<=zone.halfZ+buffer;
}
export function zoneBounds(z,margin=0){
 const x=(z.radius??z.halfX)+margin,d=(z.radius??z.halfZ)+margin;
 return {minX:z.x-x,maxX:z.x+x,minZ:z.z-d,maxZ:z.z+d};
}
export function desiredAtlasZone(p,active=null,zones=ATLAS_ISOLATED_ZONES){
 if(active&&zoneContains(active,p,EXIT_BUFFER))return active;
 return zones.find(z=>zoneContains(z,p))??null;
}
// Single synchronous commit point; keep old region live if preparing or activating fails.
// Call on movement, spawn, checkpoint teleport and respawn, not only a 64m cell change.
export function createAtlasZoneController(adapter,zones=ATLAS_ISOLATED_ZONES){
 let active=null,busy=false,disposed=false;
 return {
  get active(){return active;},
  update(p){
   if(disposed||busy||!Number.isFinite(p?.x)||!Number.isFinite(p?.z))return false;
   const next=desiredAtlasZone(p,active,zones);
   if(next===active)return false;
   busy=true;let prepared;
   try{
    prepared=adapter.prepare(next);
    adapter.activate(prepared,next,active);
    active=next;return true;
   }catch(error){
    adapter.rollback?.(prepared,active,error);throw error;
   }finally{busy=false;}
  },
  dispose(){if(disposed)return;disposed=true;adapter.dispose?.();active=null;}
 };
}
// Select source terrain/road triangles by conservative bounding-box intersection.
// Remap only vertices actually used, retaining source UV, normals and vertex colours.
export function sliceAtlasMesh(THREE,source,bounds){
 const geo=source.geometry,position=geo.attributes.position,index=geo.index;
 const count=index?index.count:position.count;
 const lookup=new Map(),ids=[],out=[];
 const at=i=>index?index.getX(i):i;
 const put=i=>{if(!lookup.has(i)){lookup.set(i,ids.length);ids.push(i);}return lookup.get(i);};
 for(let k=0;k+2<count;k+=3){
  const a=at(k),b=at(k+1),c=at(k+2);
  const xs=[position.getX(a),position.getX(b),position.getX(c)];
  const zs=[position.getZ(a),position.getZ(b),position.getZ(c)];
  if(Math.max(...xs)<bounds.minX||Math.min(...xs)>bounds.maxX||
     Math.max(...zs)<bounds.minZ||Math.min(...zs)>bounds.maxZ)continue;
  out.push(put(a),put(b),put(c));
 }
 const clipped=new THREE.BufferGeometry();
 for(const [name,attr] of Object.entries(geo.attributes)){
  if(attr.isInterleavedBufferAttribute)throw new Error("Atlas slice requires non-interleaved attributes");
  const array=new attr.array.constructor(ids.length*attr.itemSize);
  ids.forEach((id,i)=>{for(let j=0;j<attr.itemSize;j++)array[i*attr.itemSize+j]=attr.array[id*attr.itemSize+j];});
  clipped.setAttribute(name,new THREE.BufferAttribute(array,attr.itemSize,attr.normalized));
 }
 clipped.setIndex(out);clipped.computeBoundingBox();clipped.computeBoundingSphere();
 const mesh=new THREE.Mesh(clipped,source.material);
 mesh.name=source.name+"-isolated";mesh.position.copy(source.position);mesh.quaternion.copy(source.quaternion);
 mesh.scale.copy(source.scale);mesh.receiveShadow=source.receiveShadow;mesh.castShadow=source.castShadow;
 mesh.userData={...source.userData};return mesh;
}
