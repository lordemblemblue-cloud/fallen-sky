// Botanical asset transfer from the exact Stage 10 review. No map replacement.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createOwnerBiomeTreeTemplates } from "./ownerBiomeTreeTemplates.mjs";
import { createFloraForgeSpeciesFactory } from "./floraReviewFactory.mjs";
import { atlasLandscapeProtection, sandWeight } from "./atlasSurfaceReview.mjs";
import { rootedBase } from "./atlasLowPolyForest.mjs";

const hash=(x,z)=>{const n=Math.sin(x*127.1+z*311.7)*43758.5453123;return n-Math.floor(n);};
function noise(x,z){const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b,s=u*u*(3-2*u),t=v*v*(3-2*v);return (hash(a,b)*(1-s)+hash(a+1,b)*s)*(1-t)+(hash(a,b+1)*(1-s)+hash(a+1,b+1)*s)*t;}
function surface(world,x,z){
 const p=world.terrainMesh.geometry.attributes.position,size=world.WORLD_SIZE,n=Math.round(Math.sqrt(p.count))-1;
 const gx=(x+size/2)*n/size,gz=(z+size/2)*n/size;
 if(gx<0||gz<0||gx>=n||gz>=n)return null;
 const ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz,a=iz*(n+1)+ix,b=a+n+1;
 const ids=u+v<=1?[a,b,a+1]:[b+1,a+1,b],weights=u+v<=1?[1-u-v,v,u]:[u+v-1,1-v,1-u];
 const heights=ids.map(i=>p.getY(i)),y=heights.reduce((sum,h,i)=>sum+h*weights[i],0);
 if(y<1.1||(Math.max(...heights)-Math.min(...heights))/(size/n)>.68)return null;
 // The whole-map biome landscaping (atlasBiomeLandscape.mjs) decides snow and sand when installed.
 const land=world.landscapeBiome?.(x,z,y);
 if(land==="water")return null; // the oasis lagoon stands above the atlas water plane
 const biome=land?(land==="desert"?"desert":land==="snow"?"snow":y>26?"highland":"grass"):
  sandWeight(x,z,y)>0?"desert":y>52||(x< -360&&z>580&&y>36)?"snow":y>26?"highland":"grass";
 return {y,biome};
}
function makeGuard(world,moonSite,clearRadius){
 const blocked=atlasLandscapeProtection(world);
 return (x,z,radius=0)=>!blocked(x,z)&&!world.roadClearance?.(x,z,radius)&&Math.hypot(x-moonSite.x,z-moonSite.z)>=clearRadius&&
  !(z<460&&Math.abs(x-world.getRiverCenterX(z))<26)&&
  !world.activeVortices.some(v=>Math.hypot(x-v.x,z-v.z)<45);
}
function bake(THREE,root,{tree=false,outline=null,far=false,snow=null}={}){
 root.updateMatrixWorld(true);const grouped=new Map(),size=new THREE.Vector3();let leaves=0;
 root.traverse(o=>{
  if(!o.isMesh||!o.visible)return;
  for(let p=o.parent;p&&p!==root;p=p.parent)if(!p.visible)return;
  const leaf=tree&&o.userData.botanicalCard;
  if(leaf&&leaves++%(far?13:3)!==0)return;
  if(far&&o.material===outline)return;
  if(far&&!leaf){o.geometry.computeBoundingBox();o.geometry.boundingBox.getSize(size);if(Math.max(size.x,size.y,size.z)<.8)return;}
  const material=snow&&o.material.color?.getHex()===0xf8fafc&&!o.material.map?snow:o.material;
  const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
  if(leaf)g.scale(far?2.2:1.48,far?2.2:1.48,far?2.2:1.48);
  g.applyMatrix4(o.matrixWorld);
  for(const k of Object.keys(g.attributes))if(!["position","normal","uv"].includes(k))g.deleteAttribute(k);
  if(!g.attributes.normal)g.computeVertexNormals();
  if(!g.attributes.uv)g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
  if(!grouped.has(material))grouped.set(material,[]);grouped.get(material).push(g);
 });
 const parts=[];for(const [material,geometries] of grouped){const geo=mergeGeometries(geometries,false);geometries.forEach(g=>g.dispose());if(!geo)throw Error("Botanical geometry merge failed");geo.computeBoundingSphere();geo.computeBoundingBox();parts.push({geo,material});}
 return parts;
}
function batch(THREE,root,parts,points){
 const dummy=new THREE.Object3D();
 for(const {geo,material} of parts){const mesh=new THREE.InstancedMesh(geo,material,points.length);
  for(let i=0;i<points.length;i++){const p=points[i];dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.rot,0);dummy.scale.setScalar(p.s);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=false;mesh.receiveShadow=true;mesh.raycast=()=>{};root.add(mesh);
 }
}
function disposeSource(roots,keep){
 const geometries=new Set(),materials=new Set(),textures=new Set(),retainedTextures=new Set();
 for(const m of keep)for(const v of Object.values(m))if(v?.isTexture)retainedTextures.add(v);
 for(const root of roots)root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)for(const m of [o.material].flat())materials.add(m);});
 for(const g of geometries)g.dispose();
 for(const m of materials)if(!keep.has(m)){for(const v of Object.values(m))if(v?.isTexture&&!retainedTextures.has(v))textures.add(v);m.dispose();}
 textures.forEach(t=>t.dispose());
}
// Detect original authored tree modules by exact signatures, not foliage color alone.
// Town conifers/palms and the central forest tree are separate from global scatter.
export function legacyAuthoredTreeKind(group,world){
 if(!group.isGroup||group.isInstancedMesh||group.visible===false)return null;
 const children=group.children.filter(o=>o.isMesh&&o.visible!==false);
 const cylinder=(o,h,r)=>o.geometry?.type==="CylinderGeometry"&&o.geometry.parameters.height===h&&o.geometry.parameters.radiusTop===r;
 if(children.length===2&&children.some(o=>cylinder(o,4.2,.35))&&children.some(o=>o.geometry?.type==="DodecahedronGeometry"&&o.geometry.parameters.radius===3.2))return 2;
 if(children.length===3&&children.some(o=>cylinder(o,3.5,.3))&&children.filter(o=>o.geometry?.type==="ConeGeometry").length===2)return 5;
 if(children.length===3&&children.some(o=>cylinder(o,11,1.1))&&children.filter(o=>o.geometry?.type==="IcosahedronGeometry"&&o.material===world.MAT.foliageOath).length===2)return 2;
 // Each territory town uses a dedicated group for its tree; its base is
 // at y=0 with either a 2.2 m trunk and three cones or a 5.6 m trunk and six fronds.
 if(group.parent?.userData?.territoryTown){
  const theme=group.parent.userData.territoryTown;
  if(children.length===(theme==="winter"?7:4)&&children.filter(o=>o.geometry?.type==="ConeGeometry").length===(theme==="winter"?6:3)&&children.some(o=>o.geometry?.type==="CylinderGeometry"))return theme==="winter"?5:2;
  if(theme==="desert"&&children.length===7&&children.filter(o=>o.geometry?.type==="BoxGeometry").length===6&&children.some(o=>o.geometry?.type==="CylinderGeometry"))return 1;
 }
 return null;
}
function replaceAuthoredTrees(THREE,world,templates,authoredLOD){
 const candidates=[];
 // The forest town's central tree is authored as four direct meshes, not a group.
 const forest=world.landmarksGroup.children.find(g=>g.userData?.data?.code==="MAP05")?.children.find(g=>g.userData?.territoryTown==="forest");
 if(forest){
  const trunk=forest.children.find(o=>o.isMesh&&o.geometry?.type==="CylinderGeometry"&&Math.abs(o.position.y-2.9)<.001&&Math.abs(o.position.z+2)<.001&&o.position.x===0);
  const crowns=forest.children.filter(o=>o.isMesh&&o.geometry?.type==="DodecahedronGeometry"&&o.geometry.parameters.radius===1&&[[0,6.4,-2],[-2.1,5.6,-1.2],[2.1,5.5,-2.8]].some(([x,y,z])=>Math.abs(o.position.x-x)<.001&&Math.abs(o.position.y-y)<.001&&Math.abs(o.position.z-z)<.001));
  if(trunk&&crowns.length===3){
   const g=new THREE.Group();g.name="forest-central-tree";forest.add(g);g.position.z=-2;
   for(const o of [trunk,...crowns]){g.add(o);o.position.z+=2;}
   candidates.push({g,sp:2});
  }
 }
 world.landmarksGroup.traverse(g=>{
  for(let p=g;p;p=p.parent)if(p.visible===false)return;
  const sp=legacyAuthoredTreeKind(g,world);if(sp!==null&&!candidates.some(p=>p.g===g))candidates.push({g,sp});
 });
 const box=new THREE.Box3(),size=new THREE.Vector3();
 for(const {g,sp} of candidates){
  g.updateWorldMatrix(true,true);box.setFromObject(g);const oldHeight=box.getSize(size).y/Math.max(.001,g.getWorldScale(new THREE.Vector3()).y);
  const t=templates[[0,1,3,5,8,6][sp]];box.makeEmpty();for(const p of t.near)box.union(p.geo.boundingBox);const h=box.getSize(size).y;
  if(!Number.isFinite(oldHeight)||oldHeight<=0||h<=0)continue;
  const visual=new THREE.Group();visual.name="owner-botanical-authored-tree";visual.scale.setScalar(oldHeight/h);
  const levels=[t.near,t.mid,t.far].map(parts=>{
   const level=new THREE.Group();level.visible=false;visual.add(level);
   for(const p of parts){const mesh=new THREE.Mesh(p.geo,p.material);mesh.castShadow=false;mesh.receiveShadow=true;mesh.userData.ownerBotanicalVisual=true;mesh.raycast=()=>{};level.add(mesh);}
   return level;
  });
  authoredLOD.push({anchor:g,levels,level:-1});
  // Keep only the existing trunk as a collision proxy (not visible); no crown collision.
  for(const child of g.children){child.visible=false; if(child.geometry?.type==="CylinderGeometry"){child.userData.ownerBotanicalTrunk=true;}}
  g.add(visual);
 }
 return candidates.length;
}
function groupedPoints(points,size){const groups=new Map();for(const p of points){const k=Math.floor(p.x/size)+","+Math.floor(p.z/size)+","+p.sp;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}return groups;}
// Small dead band avoids rapid toggles when the player crosses a detail boundary.
export const TREE_LOD=Object.freeze({near:40,mid:150,far:400});
export function selectOwnerTreeLOD(distance,previous=-1){
 if(!Number.isFinite(distance))return 3;
 const boundaries=[TREE_LOD.near,TREE_LOD.mid,TREE_LOD.far], bands=[4,10,20];
 if(previous<0||previous>3)return distance<boundaries[0]?0:distance<boundaries[1]?1:distance<boundaries[2]?2:3;
 let level=previous;
 while(level<3&&distance>=boundaries[level]+bands[level])level++;
 while(level>0&&distance<boundaries[level-1]-bands[level-1])level--;
 return level;
}
function updateTreeCell(cell,position){
 let changed=false;
 for(const p of cell.points){
  const next=selectOwnerTreeLOD(Math.hypot(position.x-p.x,position.y-p.y,position.z-p.z),p.level);
  if(next!==p.level){p.level=next;changed=true;}
 }
 if(!changed)return;
 const counts=[0,0,0];
 for(const p of cell.points)if(p.level<3){
  const index=counts[p.level]++;
  for(const mesh of cell.levels[p.level].children)mesh.setMatrixAt(index,p.matrix);
 }
 cell.levels.forEach((group,i)=>{
  group.visible=counts[i]>0;
  for(const mesh of group.children){mesh.count=counts[i];mesh.instanceMatrix.needsUpdate=true;}
 });
}
export function vegetationRangeVisible(distance,wasVisible,enter,exit){
 return Number.isFinite(distance)&&distance<(wasVisible?exit:enter);
}
export function installAtlasBotanicalReview(THREE,world,{document,moonSite,clearRadius}){
 let safe;try{safe=makeGuard(world,moonSite,clearRadius);}catch{return {skipped:"road-guard-unavailable"};}
 const treeRoot=new THREE.Group();treeRoot.name="Stage01 botanical atlas trees";
 const flowerRoot=new THREE.Group();flowerRoot.name="Stage08 botanical atlas wildflowers";
 const treePoints=[],flowers=[],lod=[],authoredLOD=[],flowerBatches=[];
 const treeLegacy=world.scatterGroup.children.filter(m=>m.isInstancedMesh&&(
  m.geometry?.type==="CylinderGeometry"&&m.geometry.parameters.height===4.2&&m.geometry.parameters.radiusTop===.32||
  m.geometry?.type==="DodecahedronGeometry"&&m.geometry.parameters.radius===2.9));
 const flowerLegacy=world.scatterGroup.children.filter(m=>m.isInstancedMesh&&m.geometry?.type==="ConeGeometry"&&m.geometry.parameters.radius===.32&&m.geometry.parameters.height===.95);
 if(treeLegacy.length!==2)return {skipped:"legacy-tree-pair-not-found"};
 let i=0;
 for(let z=-950;z<950;z+=22)for(let x=-950;x<790;x+=22){
  i++;const px=x+(hash(i,9137)-.5)*22*.85,pz=z+(hash(i,9138)-.5)*22*.85;
  if(!safe(px,pz,7))continue;const q=surface(world,px,pz);if(!q)continue;
  const n=noise(px*.011+4,pz*.011-2);
  // Leave broad running fields clear; clustered woodland, not blanket tree coverage.
  const chance=q.biome==="desert"?.08:q.biome==="snow"?.28:q.biome==="highland"?.21:n<.37?.025:.15+n*.54;
  if(hash(i,9139)>chance)continue;
  const variant=Math.min(2,Math.floor(hash(i,9141)*3)),sp=q.biome==="desert"?variant:q.biome==="snow"?6+variant:3+variant;
  const s=.58+hash(i,9140)*.48;
  // Roots in the ground (owner, 2026-12-04): stand each tree at the lowest ground under its visible
  // root spread, so downhill roots reach the soil, and leave slopes too steep for that to the rocks.
  const rooted=rootedBase(world.getTerrainHeight,px,pz,2.6*s);
  if(!rooted||rooted.slope>.3)continue;
  treePoints.push({x:px,z:pz,y:Math.min(q.y,rooted.y)-.05*s,sp,s,rot:hash(i,9142)*Math.PI*2});
 }
 if(!treePoints.length)return {skipped:"no-safe-tree-sites"};
 // Owner's exact supplied near designs, with generated 500/200-triangle variants.
 const templates=createOwnerBiomeTreeTemplates(THREE,document);
 const transform=new THREE.Object3D();
 for(const points of groupedPoints(treePoints,96).values()){
  const g=new THREE.Group();treeRoot.add(g);
  const t=templates[points[0].sp];
  const levels=[t.near,t.mid,t.far].map(parts=>{
   const group=new THREE.Group();g.add(group);batch(THREE,group,parts,points);
   // Keep the full-cell bounding sphere computed by batch; it remains conservative
   // after packing only the currently active instances.
   group.visible=false;for(const mesh of group.children)mesh.count=0;return group;
  });
  for(const p of points){transform.position.set(p.x,p.y,p.z);transform.rotation.set(0,p.rot,0);transform.scale.setScalar(p.s);transform.updateMatrix();p.matrix=transform.matrix.clone();p.level=-1;}
  lod.push({points,levels});
 }
 // Preserve the runtime's trunk-only collision classifier using lightweight invisible proxies.
 const trunkProxy=new THREE.InstancedMesh(new THREE.CylinderGeometry(.32,.52,4.2,5),treeLegacy[0].material,treePoints.length);
 const dummy=new THREE.Object3D();treePoints.forEach((p,i)=>{dummy.position.set(p.x,p.y+2.1*p.s,p.z);dummy.rotation.set(0,p.rot,0);dummy.scale.setScalar(p.s);dummy.updateMatrix();trunkProxy.setMatrixAt(i,dummy.matrix);});
 trunkProxy.name="atlas-botanical-trunk-proxies";trunkProxy.visible=false;trunkProxy.instanceMatrix.needsUpdate=true;trunkProxy.computeBoundingSphere();
 // Commit tree replacement independently so an unrelated flower or garden
 // error cannot leave generic trees visible in the actual game preview.
 const authoredTrees=replaceAuthoredTrees(THREE,world,templates,authoredLOD);
 for(const m of treeLegacy){world.scatterGroup.remove(m);m.dispose();m.geometry.dispose();}
 world.scatterGroup.add(trunkProxy);world.root.add(treeRoot);world.root.updateMatrixWorld(true);
 const gardens=[],gardenLampSites=[];
 let flowerError=null,extraWoodland=0,extraHighland=0,extraDesert=0,desertGardenCount=0,rockGardenCount=0;
 try {
 // Wildflowers: species and spacing from the review, constrained to current grass/roads.
 const palettes={wood:[7,8,11,5,4,10],meadow:[5,1,13,8,3,9],sun:[2,13,5,1,9]};
 const flowerFactory=createFloraForgeSpeciesFactory(THREE,document),plantTemplates=new Map(),plantRoots=[];
 const rootBySpecies=sp=>{if(!plantTemplates.has(sp)){const root=flowerFactory.buildPlantSpecies(sp).root;plantRoots.push(root);plantTemplates.set(sp,bake(THREE,root));}return plantTemplates.get(sp);};
 const treeBins=new Map();for(const p of treePoints){const key=Math.floor(p.x/42)+","+Math.floor(p.z/42);if(!treeBins.has(key))treeBins.set(key,[]);treeBins.get(key).push(p);}
 let seq=0;
 for(let z=-930;z<930;z+=42)for(let x=-930;x<780;x+=42){
  seq++;const px=x+(hash(seq,201)-.5)*30,pz=z+(hash(seq,203)-.5)*30;
  const nearby=[];for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)nearby.push(...(treeBins.get((Math.floor(px/42)+dx)+","+(Math.floor(pz/42)+dz))||[]));
  const dist=Math.min(99,...nearby.map(t=>Math.hypot(t.x-px,t.z-pz))),wood=dist>4&&dist<24,patch=noise(px*.014+27,pz*.014-19);
  // Concentrate extra plants at woodland edges; retain sparse open meadows.
  if(patch<(wood?.34:.38)||hash(seq,205)>(wood?.60:.18))continue;
  const palette=wood?palettes.wood:patch>.7?palettes.sun:palettes.meadow;
  for(let j=0;j<(wood?15:9);j++){
   const a=j*2.39996323+hash(seq,206)*6.28,rr=1+Math.sqrt(j)*1.4,fx=px+Math.cos(a)*rr,fz=pz+Math.sin(a)*rr;
   if(!safe(fx,fz,1.2)||nearby.some(t=>Math.hypot(t.x-fx,t.z-fz)<2.1)||(world.landscapeSurface?.dirtAt?.(fx,fz)??0)>.33)continue;
   const q=surface(world,fx,fz);if(!q||q.biome!=="grass")continue;
   flowers.push({x:fx,y:q.y+.015,z:fz,sp:palette[(seq+(j%4===0?1:0))%palette.length],s:.48+hash(seq,j+208)*.45,rot:hash(seq,j+209)*Math.PI*2});
  }
 }
 // Additional low-density undergrowth in biome-specific pockets. Reuse supplied
 // plant models and existing batch/LOD system. Never blanket the playable fields.
 const extraPlantBins=new Map(),extraCell=4;
 const extraKey=(x,z)=>Math.floor(x/extraCell)+","+Math.floor(z/extraCell);
 const remember=p=>{const k=extraKey(p.x,p.z);if(!extraPlantBins.has(k))extraPlantBins.set(k,[]);extraPlantBins.get(k).push(p);};
 flowers.forEach(remember);
 const caps={grass:420,highland:180,desert:120};
 const counts={grass:0,highland:0,desert:0};
 const palettesExtra={grass:[7,8,10,11],highland:[5,7,8,11],desert:[14]};
 let patchId=0;
 for(let z=-925;z<925;z+=31)for(let x=-925;x<775;x+=31){
  patchId++;const px=x+(hash(patchId,3401)-.5)*24,pz=z+(hash(patchId,3402)-.5)*24;
  if(!safe(px,pz,3))continue;
  const ground=surface(world,px,pz);if(!ground||!caps[ground.biome]||counts[ground.biome]>=caps[ground.biome])continue;
  const biome=ground.biome,patch=noise(px*.019+17,pz*.019-9);
  const nearTrees=[];
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)nearTrees.push(...(treeBins.get((Math.floor(px/42)+dx)+","+(Math.floor(pz/42)+dz))||[]));
  const treeDistance=Math.min(99,...nearTrees.map(t=>Math.hypot(t.x-px,t.z-pz)));
  if(biome==="grass"&&(treeDistance<5||treeDistance>29||patch<.52))continue;
  if(biome==="highland"&&(patch<.67||treeDistance>34))continue;
  if(biome==="desert"&&(patch<.76||hash(patchId,3403)>.45))continue;
  const palette=palettesExtra[biome];
  for(let j=0;j<(biome==="desert"?3:7)&&counts[biome]<caps[biome];j++){
   const angle=j*2.39996323+hash(patchId,3404)*6.28,rr=.9+Math.sqrt(j)*1.25;
   const fx=px+Math.cos(angle)*rr,fz=pz+Math.sin(angle)*rr;
   if(!safe(fx,fz,1.3)||nearTrees.some(t=>Math.hypot(t.x-fx,t.z-fz)<2.6))continue;
   const q=surface(world,fx,fz);if(!q||q.biome!==biome||(biome!=="desert"&&(world.landscapeSurface?.dirtAt?.(fx,fz)??0)>.35))continue;
   let occupied=false;
   for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
    if((extraPlantBins.get((Math.floor(fx/extraCell)+dx)+","+(Math.floor(fz/extraCell)+dz))||[]).some(p=>Math.hypot(p.x-fx,p.z-fz)<1.15))occupied=true;
   if(occupied)continue;
   const plant={x:fx,y:q.y+.015,z:fz,sp:palette[(patchId+j)%palette.length],s:.45+hash(patchId,j+3410)*.3,rot:hash(patchId,j+3420)*6.28};
   flowers.push(plant);remember(plant);counts[biome]++;
  }
 }
 extraWoodland=counts.grass;extraHighland=counts.highland;extraDesert=counts.desert;
 // Natural rock-foot planting using the existing carved-boulder instances and
 // the owner's FloraForge fern, clover, foxtail, hosta and stonecrop models.
 // Avoid the entire projected rock footprint, not merely its center.
 const rockMatrix=new THREE.Matrix4(),rockWorld=new THREE.Matrix4(),rockBox=new THREE.Box3(),rockCenter=new THREE.Vector3();
 const rockSites=[];
 for(const mesh of world.scatterGroup.children){
  if(!mesh.isInstancedMesh||!mesh.visible||mesh.geometry!==world.SHARED_CARVED_ROCK_GEO)continue;
  mesh.updateWorldMatrix(true,false);
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,rockMatrix);
   rockWorld.multiplyMatrices(mesh.matrixWorld,rockMatrix);
   rockBox.copy(mesh.geometry.boundingBox).applyMatrix4(rockWorld);rockBox.getCenter(rockCenter);
   const x=rockCenter.x,z=rockCenter.z,r=Math.max(rockBox.max.x-x,rockBox.max.z-z);
   if(!Number.isFinite(x+z+r)||r<.3||r>8||rockCenter.y< -10)continue;
   const q=surface(world,x,z);
   if(!q||q.biome==="snow"||!safe(x,z,r+1)||rockBox.max.y<q.y+.12||rockBox.min.y>q.y+.65)continue;
   rockSites.push({x,z,r,biome:q.biome,box:rockBox.clone()});
  }
 }
 const rockBins=new Map(),rockCell=24;
 for(const p of rockSites){const k=Math.floor(p.x/rockCell)+","+Math.floor(p.z/rockCell);if(!rockBins.has(k))rockBins.set(k,[]);rockBins.get(k).push(p);}
 for(let k=0;k<rockSites.length&&rockGardenCount<180;k++){
  const p=rockSites[k];
  if(hash(k,5101)>.42)continue;
  const palette=p.biome==="desert"?[14]:p.biome==="highland"?[9,5,7]:[7,8,11,9];
  for(let j=0;j<5&&rockGardenCount<180;j++){
   const angle=hash(k,5102)*6.28+j*.72,d=p.r+1+hash(k,j+5103)*1.8;
   const x=p.x+Math.cos(angle)*d,z=p.z+Math.sin(angle)*d,sp=palette[(k+j)%palette.length],s=.45+hash(k,j+5110)*.35,r=flowerFactory.SPECIES_LIST[sp].radius*s;
   if(!safe(x,z,r+1)||!Number.isFinite(x+z))continue;
   const q=surface(world,x,z);
   if(!q||q.biome!==p.biome||(q.biome!=="desert"&&(world.landscapeSurface?.dirtAt?.(x,z)??0)>.32))continue;
   let blocked=false;
   for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
    if((rockBins.get((Math.floor(x/rockCell)+dx)+","+(Math.floor(z/rockCell)+dz))||[]).some(t=>Math.hypot(Math.max(t.box.min.x-x,0,x-t.box.max.x),Math.max(t.box.min.z-z,0,z-t.box.max.z))<r+.35))blocked=true;
    if((treeBins.get((Math.floor(x/42)+dx)+","+(Math.floor(z/42)+dz))||[]).some(t=>Math.hypot(t.x-x,t.z-z)<2.6+r))blocked=true;
    if((extraPlantBins.get((Math.floor(x/extraCell)+dx)+","+(Math.floor(z/extraCell)+dz))||[]).some(t=>Math.hypot(t.x-x,t.z-z)<1.15+r))blocked=true;
   }
   if(blocked)continue;
   const plant={x,y:q.y+.015,z,sp,s,r,rot:hash(k,j+5120)*6.28};
   flowers.push(plant);remember(plant);rockGardenCount++;
  }
 }

 // Stage 08 formal beds follow the current forest town's real six building roots.
 // No relocation to the review's provisional (-65,25) footprint.
 const forest=world.landmarksGroup.children.find(g=>g.userData?.data?.code==="MAP05")?.children.find(g=>g.userData?.territoryTown==="forest");
 if(forest){
  forest.updateWorldMatrix(true,true);
  const ground=forest.children.find(o=>o.isMesh&&o.geometry?.type==="PlaneGeometry");
  const origin=forest.getWorldPosition(new THREE.Vector3()),box=new THREE.Box3();
  const houses=forest.children.filter(o=>o.isGroup&&[[-17.5,12.5],[17.5,12.5],[-19.5,-3.5],[19.5,-3.5],[-15.5,-18.5],[15.5,-18.5]].some(([x,z])=>Math.abs(o.position.x-x)<.01&&Math.abs(o.position.z-z)<.01));
  const obstacles=[];
  for(const child of forest.children){
   if(child===ground)continue;
   if(houses.includes(child)){box.setFromObject(child);if(!box.isEmpty())obstacles.push(box.clone());continue;}
   child.traverse(o=>{if(!o.isMesh||!o.visible)return;box.setFromObject(o);if(!box.isEmpty()&&box.min.y<origin.y+2.4)obstacles.push(box.clone());});
  }
  const dist=(b,x,z)=>Math.hypot(Math.max(b.min.x-x,0,x-b.max.x),Math.max(b.min.z-z,0,z-b.max.z));
  function gardenY(x,z,r){
   if(!ground||Math.abs(x-origin.x)>ground.geometry.parameters.width/2-3||Math.abs(z-origin.z)>ground.geometry.parameters.height/2-3)return null;
   if(world.roadClearance?.(x,z,r+1)||Math.abs(x-origin.x)<6+r||Math.hypot(x-origin.x,z-origin.z+2)<12+r)return null;
   if(obstacles.some(b=>dist(b,x,z)<1.35+r))return null;
   for(const h of houses){const b=new THREE.Box3().setFromObject(h),cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2;if(dist(b,x,z)<7&&(Math.abs(x-cx)<3.1+r||Math.abs(z-cz)<3.1+r))return null;}
   const y=ground.getWorldPosition(new THREE.Vector3()).y;if(world.getTerrainHeight(x,z)>y+.12)return null;
   return y+.035;
  }
  const formal=[0,3,4,5,6,12,13],wood=[7,8,11,5,4,10];
  for(let h=0;h<houses.length;h++){
   const b=new THREE.Box3().setFromObject(houses[h]),cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2,wx=b.max.x-b.min.x,wz=b.max.z-b.min.z;
   for(let side=0;side<4;side++)for(const sign of [-1,1]){
    const along=side<2?wz:wx,bx=side===0?b.min.x-3.1:side===1?b.max.x+3.1:cx+sign*along*.36,bz=side===2?b.min.z-3.1:side===3?b.max.z+3.1:cz+sign*along*.36,palette=side===0?wood:formal;
    let n=0;
    for(let j=0;j<45&&n<13;j++){
     const u=hash(h*1000+side*130+j,sign*111),v=hash(h*1000+side*130+j,sign*272),sp=palette[(h+side+(j%5===0?2:0))%palette.length],s=.58+v*.38,r=flowerFactory.SPECIES_LIST[sp].radius*s,x=bx+(u-.5)*(side<2?3.4:6),z=bz+(v-.5)*(side<2?6:3.4),y=gardenY(x,z,r);
     if(y===null||gardens.some(p=>Math.hypot(p.x-x,p.z-z)<p.r+r+.13))continue;
     const p={x,y,z,sp,s,r,rot:hash(Math.round(x*100),Math.round(z*100))*Math.PI*2,town:true};gardens.push(p);flowers.push(p);n++;
    }
   }
  }
  for(const p of gardens){
   if(gardenLampSites.length>=24)break;
   if(gardenLampSites.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<8))continue;
   for(let k=0;k<8;k++){const a=k*Math.PI/4,x=p.x+Math.cos(a)*1.8,z=p.z+Math.sin(a)*1.8,y=gardenY(x,z,.38);if(y===null||gardens.some(q=>Math.hypot(q.x-x,q.z-z)<q.r+.5)||gardenLampSites.some(q=>Math.hypot(q.x-x,q.z-z)<6))continue;gardenLampSites.push({x,y,z});break;}
  }
 }
 // FloraForge's supplied Agave & Stonecrop (species 14) suit the current
 // sandstone town. Place low planting pockets on the existing town ground,
 // not a second plane or a replacement settlement.
 const desert=world.landmarksGroup.children.find(g=>g.userData?.data?.code==="MAP37")?.children.find(g=>g.userData?.territoryTown==="desert");
 if(desert){
  desert.updateWorldMatrix(true,true);
  const ground=desert.children.find(o=>o.isMesh&&o.geometry?.type==="PlaneGeometry");
  if(ground){
   const origin=ground.getWorldPosition(new THREE.Vector3()),bounds=new THREE.Box3(),obstacles=[];
   for(const child of desert.children){
    if(child===ground)continue;
    // Check individual visible geometry, but reserve complete house footprints.
    const isHouse=child.isGroup&&[[-17.5,12.5],[17.5,12.5],[-19.5,-3.5],[19.5,-3.5],[-15.5,-18.5],[15.5,-18.5]].some(([x,z])=>Math.abs(child.position.x-x)<.01&&Math.abs(child.position.z-z)<.01);
    if(isHouse){bounds.setFromObject(child);if(!bounds.isEmpty())obstacles.push(bounds.clone());continue;}
    child.traverse(o=>{if(!o.isMesh||!o.visible)return;bounds.setFromObject(o);if(!bounds.isEmpty()&&bounds.min.y<origin.y+2.2)obstacles.push(bounds.clone());});
   }
   const meta=flowerFactory.SPECIES_LIST[14],halfW=ground.geometry.parameters.width/2,halfD=ground.geometry.parameters.height/2;
   const beds=[];
   for(const side of [-1,1])for(const zz of [-30,-16,0,16,30]){
    for(let j=0;j<18&&beds.length<72;j++){
     const seed=(side+2)*10000+(zz+30)*100+j;
     const lx=side*(halfW-11+(hash(seed,401)-.5)*7),lz=zz+(hash(seed,402)-.5)*9;
     const x=origin.x+lx,z=origin.z+lz,s=.52+hash(seed,403)*.36,r=meta.radius*s;
     if(Math.abs(lx)>halfW-4-r||Math.abs(lz)>halfD-5-r||Math.abs(lx)<8+r||Math.hypot(lx,lz+2)<13+r)continue;
     if(world.roadClearance?.(x,z,r+1.5)||world.getTerrainHeight(x,z)>origin.y+.08)continue;
     if(obstacles.some(b=>Math.hypot(Math.max(b.min.x-x,0,x-b.max.x),Math.max(b.min.z-z,0,z-b.max.z))<2+r))continue;
     if(beds.some(p=>Math.hypot(p.x-x,p.z-z)<p.r+r+.5))continue;
     beds.push({x,y:origin.y+.025,z,sp:14,s,r,rot:hash(seed,404)*6.28,town:true});
    }
   }
   flowers.push(...beds);
   desertGardenCount=beds.length;
  }
 }
 for(const points of groupedPoints(flowers,96).values()){
  const g=new THREE.Group();flowerRoot.add(g);batch(THREE,g,rootBySpecies(points[0].sp),points);
  flowerBatches.push({g,x:points.reduce((s,p)=>s+p.x,0)/points.length,z:points.reduce((s,p)=>s+p.z,0)/points.length});
 }
 disposeSource(plantRoots,new Set([...plantTemplates.values()].flat().map(p=>p.material)));
 // Only after both candidate layers build successfully do we alter the existing scatter.
 for(const m of (flowers.length?flowerLegacy:[])){world.scatterGroup.remove(m);m.dispose();m.geometry.dispose();}
 world.root.add(flowerRoot);world.root.updateMatrixWorld(true);
 } catch(error){
  flowerError=String(error);console.warn("[Fallen Sky] Flower review failed; botanical trees remain installed.",error);
 }

 const lastTreePosition=new THREE.Vector3(Infinity,Infinity,Infinity),authoredPosition=new THREE.Vector3();
 return {authoredTrees,trees:treePoints.length,flowerError,flowers:flowerError?0:flowers.length,treePoints,flowerPoints:flowers,gardenCount:gardens.length,extraWoodland,extraHighland,extraDesert,desertGardenCount,rockGardenCount,gardenLampSites,update(position){
  if(!position)return;
  if(Math.hypot(position.x-lastTreePosition.x,position.y-lastTreePosition.y,position.z-lastTreePosition.z)>=1){
   lastTreePosition.copy(position);
   for(const cell of lod)updateTreeCell(cell,position);
   for(const a of authoredLOD){
    a.anchor.getWorldPosition(authoredPosition);
    a.level=selectOwnerTreeLOD(Math.hypot(position.x-authoredPosition.x,position.y-authoredPosition.y,position.z-authoredPosition.z),a.level);
    a.levels.forEach((group,i)=>{group.visible=i===a.level;});
   }
  }
  for(const b of flowerBatches)b.g.visible=vegetationRangeVisible(Math.hypot(position.x-b.x,position.z-b.z),b.g.visible,140,160);
 }};
}
