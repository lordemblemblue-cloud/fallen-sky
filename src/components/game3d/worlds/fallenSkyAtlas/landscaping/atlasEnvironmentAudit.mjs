// On-demand environment inventory. No scene mutation, no per-frame scanning.
export function classifyGroundContact(minY,maxY,ground,scale=1){
 if(![minY,maxY,ground,scale].every(Number.isFinite)||maxY<minY)return "invalid";
 const tolerance=Math.max(.18,Math.min(.8,scale*.12));
 if(minY>ground+tolerance)return "floating-candidate";
 if(maxY<ground-.15)return "buried-candidate";
 return "contact";
}
export function auditAtlasEnvironment(THREE,world,{sampleLimit=250}={}){
 const report={meshes:0,instances:0,hiddenMeshes:0,triangles:0,issues:{},samples:[],terrain:{vertices:0,nonFinite:0,steepEdges:0,maxGrade:0},roadReports:world.roadForge?.reports??[]};
 const matrix=new THREE.Matrix4(),combined=new THREE.Matrix4(),box=new THREE.Box3(),center=new THREE.Vector3();
 const seen=new Set();
 const note=(type,o,i,detail={})=>{
  report.issues[type]=(report.issues[type]??0)+1;
  if(report.samples.length<sampleLimit)report.samples.push({type,model:o.name||o.geometry?.type||"unnamed",id:o.uuid,instance:i,...detail});
 };
 const p=world.terrainMesh.geometry.attributes.position,side=Math.round(Math.sqrt(p.count));
 report.terrain.vertices=p.count;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  if(![x,y,z].every(Number.isFinite)){report.terrain.nonFinite++;continue;}
  if(side*side!==p.count)continue;
  for(const j of [i%side<side-1?i+1:-1,i+side<p.count?i+side:-1]){
   if(j<0)continue;
   const d=Math.hypot(p.getX(j)-x,p.getZ(j)-z),grade=Math.abs(p.getY(j)-y)/d;
   if(!Number.isFinite(grade))continue;
   report.terrain.maxGrade=Math.max(report.terrain.maxGrade,grade);
   if(grade>1)report.terrain.steepEdges++;
  }
 }
 world.root.updateMatrixWorld(true);
 world.root.traverse(o=>{
  if(!o.isMesh)return;
  report.meshes++;
  let visible=true;for(let a=o;a;a=a.parent)if(a.visible===false){visible=false;break;}
  if(!visible)report.hiddenMeshes++;
  const g=o.geometry,attribute=g?.attributes?.position;
  if(!attribute){note("missing-geometry",o,null);return;}
  if(!g.boundingBox)g.computeBoundingBox();
  const count=o.isInstancedMesh?o.count:1;
  if(o.isInstancedMesh)report.instances+=count;
  if(visible)report.triangles+=Math.floor((g.index?.count??attribute.count)/3)*count;
  const rock=g===world.SHARED_CARVED_ROCK_GEO;
  const scatter=o.parent===world.scatterGroup;
  for(let i=0;i<count;i++){
   if(o.isInstancedMesh){o.getMatrixAt(i,matrix);combined.multiplyMatrices(o.matrixWorld,matrix);}else combined.copy(o.matrixWorld);
   if(!combined.elements.every(Number.isFinite)){note("invalid-transform",o,i);continue;}
   if(!g.boundingBox||g.boundingBox.isEmpty())continue;
   box.copy(g.boundingBox).applyMatrix4(combined);box.getCenter(center);
   if(![box.min.x,box.min.y,box.min.z,box.max.x,box.max.y,box.max.z].every(Number.isFinite)){note("invalid-bounds",o,i);continue;}
   if(!visible||center.y< -10)continue;
   // Report coincident placements of the same geometry/material; LOD alternatives
   // are excluded by visibility. Different layered materials are intentional.
   const mats=[o.material].flat().map(m=>m?.uuid??"").join(",");
   const key=[g.uuid,mats,...combined.elements.map(v=>Math.round(v*10000))].join(":");
   if(seen.has(key))note("duplicate-placement-candidate",o,i,{x:center.x,z:center.z});else seen.add(key);
   if(!scatter)continue; // do not mislabel bridges, roofs, islands or quest props
   const x=combined.elements[12],z=combined.elements[14],ground=world.getTerrainHeight(x,z);
   if(rock){
    const contact=classifyGroundContact(box.min.y,box.max.y,ground,box.max.y-box.min.y);
    if(contact!=="contact")note(contact,o,i,{x,z,ground,minY:box.min.y,maxY:box.max.y});
   }
   const radius=Math.hypot(Math.max(Math.abs(box.min.x-x),Math.abs(box.max.x-x)),Math.max(Math.abs(box.min.z-z),Math.abs(box.max.z-z)));
   if(world.roadClearance?.(x,z,radius))note("road-footprint-candidate",o,i,{x,z,radius});
  }
 });
 return report;
}
