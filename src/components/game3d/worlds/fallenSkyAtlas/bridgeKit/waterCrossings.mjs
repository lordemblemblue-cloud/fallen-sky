import {createNativeBridgeKit} from "./nativeBridgeKit.mjs";
const WATER=-0.35;
const lerp=(a,b,t)=>a+(b-a)*t;
const interp=(a,b,t)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t)});
const dist=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
// Inspect the actual road route, not object names. Sampling between existing
// cross-sections catches narrow streams even when no original vertex is wet.
export function findWaterRuns(rows,isWater,activeRows=()=>true){
 const wet=[];
 for(let i=0;i<rows.length-1;i++){
  if(!activeRows(i)){wet.push(false);continue;}
  const a=rows[i],b=rows[i+1],n=Math.max(1,Math.ceil(dist(a,b)/.5));
  let found=false;
  for(let j=0;j<=n&&!found;j++){
   const p=interp(a,b,j/n);
   found=isWater(p.x,p.z);
  }
  wet.push(found);
 }
 const runs=[];
 for(let i=0;i<wet.length;i++){
  if(!wet[i])continue;
  let end=i+1;while(end<wet.length&&wet[end])end++;
  runs.push({start:i,end});i=end-1;
 }
 return runs;
}
export function planSpan(rows,run,heightAt,isWater,waterLevel=WATER){
 const start=run.start,end=run.end;
 const path=rows.slice(start,end+1).map(p=>({...p}));
 // At an existing route endpoint inside a river, extend along its approach
 // until a dry bank is found. No imaginary short bridge ending in water.
 const extend=(first)=>{
  const at=first?0:path.length-1,near=first?1:path.length-2;
  const a=path[at],b=path[near],l=dist(a,b);
  if(l<.001)return false;
  if(!isWater(a.x,a.z))return true;
  for(let d=1;d<=100;d++){
   const x=a.x+(a.x-b.x)/l*d,z=a.z+(a.z-b.z)/l*d;
   if(!isWater(x,z)){
    const p={x,z,y:Math.max(.15,heightAt(x,z))+.24};
    if(first)path.unshift(p);else path.push(p);return true;
   }
  }
  return false;
 };
 if(!extend(true)||!extend(false))return null;
 const lengths=[0];
 for(let i=1;i<path.length;i++)lengths.push(lengths.at(-1)+dist(path[i-1],path[i]));
 const total=lengths.at(-1);if(total<.1)return null;
 const ya=path[0].y,yb=path.at(-1).y;
 // Deck stays above highest wave and joins the existing road crown at each end.
 if(Math.min(ya,yb)<waterLevel+.25)return null;
 if(Math.abs(yb-ya)/total>.22)return null;
 const dense=[];
 for(let i=0;i<path.length-1;i++){
  const a=path[i],b=path[i+1],len=dist(a,b),n=Math.max(1,Math.ceil(len/2));
  for(let j=0;j<n;j++){
   const p=interp(a,b,j/n);
   p.y=lerp(ya,yb,(lengths[i]+len*j/n)/total);dense.push(p);
  }
 }
 dense.push({...path.at(-1)});
 return dense;
}
// Distance to the actual curved span, not its straight endpoint chord.
export function distanceToBridgePath(p,points){
 let best=Infinity;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  best=Math.min(best,Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz));
 }
 return best;
}
export function legacyRoadCuts(length,isObsolete,step=.5){
 const n=Math.max(1,Math.ceil(length/step)),kept=[];
 let start=null;
 for(let i=0;i<n;i++){
  const a=i*length/n,b=(i+1)*length/n;
  if(!isObsolete((a+b)/2)){if(start===null)start=a;}
  else if(start!==null){kept.push([start,a]);start=null;}
 }
 if(start!==null)kept.push([start,length]);
 return kept;
}

export function installOwnerWaterCrossings(THREE,world){
 const kit=createNativeBridgeKit(THREE,"sapphire",{standardModules:false});
 const group=new THREE.Group();group.name="owner-water-crossings";world.worldRoot.add(group);
 const floors=[],colliders=[],reports=[],bridgePaths=[];
 const level=world.waterMesh.position.y;
 // Sample the actual regular atlas terrain grid without expensive raycasts.
 const attr=world.terrainMesh.geometry.attributes.position;
 const n=Math.round(Math.sqrt(attr.count)),step=world.WORLD_SIZE/(n-1);
 const terrainHeight=(x,z)=>{
  if(n*n!==attr.count)return world.getTerrainHeight(x,z);
  const gx=(x+world.WORLD_SIZE/2)/step,gz=(z+world.WORLD_SIZE/2)/step;
  if(gx<0||gz<0||gx>n-1||gz>n-1)return world.getTerrainHeight(x,z);
  const i=Math.min(n-2,Math.floor(gx)),j=Math.min(n-2,Math.floor(gz));
  const u=gx-i,v=gz-j,a=attr.getY(j*n+i),b=attr.getY(j*n+i+1);
  const c=attr.getY((j+1)*n+i),d=attr.getY((j+1)*n+i+1);
  return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
 };
 const wet=(x,z)=>terrainHeight(x,z)<level-.03;
 for(const [roadIndex,road] of world.compactedRoadSegments.entries()){
  const geo=road.geometry,p=geo.attributes.position,idx=geo.index;
  if(!idx||p.count%5)continue;
  const rows=Array.from({length:p.count/5},(_,i)=>({x:p.getX(i*5+2),y:p.getY(i*5+2),z:p.getZ(i*5+2)}));
  // Existing atlas clipping may already omit rows. Never restore those triangles.
  const present=new Set();
  for(let k=0;k<idx.count;k+=3)present.add(Math.floor(Math.min(idx.getX(k),idx.getX(k+1),idx.getX(k+2))/5));
  const removed=new Set();
  for(const run of findWaterRuns(rows,wet,i=>present.has(i))){
   const points=planSpan(rows,run,terrainHeight,wet,level);
   if(!points){reports.push({roadIndex,...run,status:"survey-required"});continue;}
   const bridge=kit.buildSpan(points);group.add(bridge.root);
   floors.push(...bridge.floors);colliders.push(...bridge.colliders);bridgePaths.push(points);
   for(let i=run.start;i<run.end;i++)removed.add(i);
   reports.push({roadIndex,...run,status:"replaced",startPoint:points[0],endPoint:points.at(-1)});
  }
  if(removed.size){
   const keep=[];
   for(let k=0;k<idx.count;k+=3){
    const a=idx.getX(k),b=idx.getX(k+1),c=idx.getX(k+2);
    if(!removed.has(Math.floor(Math.min(a,b,c)/5)))keep.push(a,b,c);
   }
   geo.setIndex(keep);geo.computeBoundingBox();geo.computeBoundingSphere();
  }
 }
 // Check legacy through-crossings separately, but never invent a destination for a dock.
 const explicitMaps=new Set(["MAP02","MAP05","MAP13","MAP29","MAP34","MAP37"]);
 for(const landmark of world.landmarksGroup.children){
  const code=landmark.userData?.data?.code;
  if(!explicitMaps.has(code)||!landmark.visible)continue;
  for(const old of [...landmark.children]){
   if(!old.visible)continue;
   const deck=old.isMesh?old:old.children.find(o=>o.isMesh&&o.geometry?.type==="BoxGeometry");
   const p=deck?.geometry?.parameters;
   if(!p||!((p.width===12&&p.depth===4.2)||(p.width===28&&p.depth===7.5)||(code==="MAP34"&&p.width===52&&p.depth===6)))continue;
   deck.updateWorldMatrix(true,false);
   const a=new THREE.Vector3(-p.width/2,p.height/2,0).applyMatrix4(deck.matrixWorld);
   const b=new THREE.Vector3(p.width/2,p.height/2,0).applyMatrix4(deck.matrixWorld);
   const rows=[a,b].map(v=>({x:v.x,y:v.y,z:v.z}));
   const n=Math.max(2,Math.ceil(dist(rows[0],rows[1])));
   const probes=Array.from({length:n+1},(_,i)=>interp(rows[0],rows[1],i/n));
   // Legacy placeholders that overlap an already-built crossing must be hidden
   // BEFORE checking bank validity. Their rails/deck otherwise survive beside it.
   const isNear=p=>bridgePaths.some(path=>distanceToBridgePath(p,path)<=5.0);
   const nearCount=probes.filter(isNear).length;
   if(nearCount>=Math.max(2,Math.ceil(probes.length*.35))){
    old.visible=false;
    reports.push({code,status:"duplicate-legacy-bridge-hidden"});
    continue;
   }
   if(!probes.some(p=>wet(p.x,p.z)))continue;
   if(wet(a.x,a.z)||wet(b.x,b.z)){reports.push({code,status:"survey-required"});continue;}
   const points=planSpan(rows,{start:0,end:1},terrainHeight,wet,level);
   if(!points){reports.push({code,status:"survey-required"});continue;}
   const bridge=kit.buildSpan(points);group.add(bridge.root);
   floors.push(...bridge.floors);colliders.push(...bridge.colliders);bridgePaths.push(points);
   old.visible=false;
   reports.push({code,status:"replaced",startPoint:points[0],endPoint:points.at(-1)});
  }
 }
 // The opening forest road has a separate 110m sandstone box, not part of
 // compactedRoadSegments. Cut only its redundant/wet bridge-adjacent portions.
 // Retain the dry approaches, and hide the original before collision indexing.
 const opening=world.landmarksGroup.children.find(o=>o.userData?.data?.code==="MAP02");
 if(opening?.visible)for(const old of [...opening.children]){
  const p=old.geometry?.parameters;
  if(!old.visible||p?.width!==4.4||p?.height!==.35||p?.depth!==110)continue;
  old.updateWorldMatrix(true,false);
  const v=new THREE.Vector3();
  const kept=legacyRoadCuts(p.depth,t=>{
   const z=t-p.depth/2;
   return [-p.width/2,0,p.width/2].some(x=>{
    v.set(x,p.height/2,z).applyMatrix4(old.matrixWorld);
    return bridgePaths.some(path=>distanceToBridgePath(v,path)<=4.6&&
     (wet(v.x,v.z)||distanceToBridgePath(v,path)<=2.6));
   });
  });
  if(kept.length===1&&kept[0][0]===0&&kept[0][1]===p.depth)continue;
  for(const [a,b] of kept){
   const part=new THREE.Mesh(new THREE.BoxGeometry(p.width,p.height,b-a),old.material);
   part.position.copy(old.position).add(new THREE.Vector3(0,0,(a+b)/2-p.depth/2).applyQuaternion(old.quaternion));
   part.quaternion.copy(old.quaternion);part.scale.copy(old.scale);
   part.castShadow=old.castShadow;part.receiveShadow=old.receiveShadow;
   part.name="opening-dry-road-approach";opening.add(part);
  }
  old.visible=false;
  reports.push({code:"MAP02",status:"legacy-road-slab-trimmed",kept});
 }
 group.updateMatrixWorld(true);
 return {group,floors,colliders,reports};
}
