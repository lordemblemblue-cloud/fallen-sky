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
export function installOwnerWaterCrossings(THREE,world){
 const kit=createNativeBridgeKit(THREE,"sapphire",{standardModules:false});
 const group=new THREE.Group();group.name="owner-water-crossings";world.worldRoot.add(group);
 const floors=[],colliders=[],reports=[];
 const level=world.waterMesh.position.y;
 const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),origin=new THREE.Vector3();
 const terrainHeight=(x,z)=>{
  ray.set(origin.set(x,1500,z),down);
  return ray.intersectObject(world.terrainMesh,false)[0]?.point.y??world.getTerrainHeight(x,z);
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
   floors.push(...bridge.floors);colliders.push(...bridge.colliders);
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
 group.updateMatrixWorld(true);
 return {group,floors,colliders,reports};
}
