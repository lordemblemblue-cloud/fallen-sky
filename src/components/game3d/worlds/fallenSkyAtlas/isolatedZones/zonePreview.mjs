import {ATLAS_ISOLATED_ZONES,LOCAL_GROUND_MARGIN,zoneBounds,createAtlasZoneController,sliceAtlasMesh} from "./zonePolicy.mjs";
// Preview adapter: scene detachment and scoped collisions. Keeps source assets cached
// for instant return; NOT a claim of complete GPU/CPU memory eviction.
// Does not rebuild story actors or change their world coordinates.
export function attachAtlasIsolation(THREE,runtime){
 const w=runtime.world, root=w.root;
 const source=[w.terrainMesh,...(w.roadForge?.floors??w.compactedRoadSegments)];
 const groups=new Map(w.landmarksGroup.children.map(o=>[o.userData?.data?.code,o]));
 groups.set("MAP03",w.moonSanctum.root);
 const zoneIds=new Set(ATLAS_ISOLATED_ZONES.map(z=>z.id));
 const records=new Map(), local=new THREE.Group();local.name="Atlas isolated local terrain";root.add(local);
 const veilRoot=new THREE.Group();veilRoot.name="Atlas loading boundaries";root.add(veilRoot);
 const mat=new THREE.MeshBasicMaterial({color:0xa8c5e1,transparent:true,opacity:0.20,side:THREE.DoubleSide,depthWrite:false});
 const veils=new Map();
 for(const z of ATLAS_ISOLATED_ZONES){
  const height=24,base=w.getTerrainHeight(z.x,z.z);
  const geo=z.kind==="sanctum"?new THREE.CylinderGeometry(z.radius,z.radius,height,64,1,true):new THREE.BoxGeometry(z.halfX*2,height,z.halfZ*2);
  const veil=new THREE.Mesh(geo,mat);veil.position.set(z.x,base+height/2-3,z.z);
  veil.name="mist-loading-boundary-"+z.id;veilRoot.add(veil);veils.set(z.id,veil);
 }
 const detach=o=>{if(!o?.parent||records.has(o))return;records.set(o,o.parent);o.removeFromParent();};
 const restore=()=>{for(const [o,parent] of records)parent.add(o);records.clear();};
 const release=()=>{for(const o of [...local.children]){o.removeFromParent();o.geometry.dispose();}};
 const baseFocus=runtime.updateFocus.bind(runtime);
 const baseWalk=runtime.getWalkableSurfaces.bind(runtime),baseBlock=runtime.getBlockingColliders.bind(runtime);
 let active=null;
 function layout(zone,meshes){
  restore();release();
  // Don't mount town or sanctuary geometry in the overworld; only the boundary proxies remain.
  for(const [id,o] of groups)if(zoneIds.has(id)&&id!==zone?.id)detach(o);
  if(zone){
   for(const [id,o] of groups)if(id!==zone.id)detach(o);
   for(const o of [w.terrainMesh,w.inkWireMesh,...w.compactedRoadSegments,w.roadForge?.group,w.scatterGroup,w.vfxGroup,w.customPlacedGroup])detach(o);
   for(const m of meshes)local.add(m);
   if(meshes[0])meshes[0].onBeforeRender=w.terrainMesh.onBeforeRender;
   // Keep the water plane only as a render layer; it was never a walkable surface.
   // Local sky, character and story runtime remain owned by the existing game.
   for(const [id,v] of veils)v.visible=id===zone.id;
   if(zone.id==="MAP03")w.moonSanctum.root.visible=true;
  }else for(const v of veils.values())v.visible=true;
  active=zone;root.updateMatrixWorld(true);
 }
 const controller=createAtlasZoneController({
  prepare(zone){
   if(!zone)return [];
   const bounds=zoneBounds(zone,LOCAL_GROUND_MARGIN+5);
   const built=[];
   try{for(const m of source)built.push(sliceAtlasMesh(THREE,m,bounds));return built;}
   catch(e){for(const m of built)m.geometry.dispose();throw e;}
  },
  activate(meshes,zone){layout(zone,meshes);},
  rollback(meshes){for(const m of meshes??[])if(!m.parent)m.geometry.dispose();},
  dispose(){restore();release();local.removeFromParent();veilRoot.removeFromParent();
   for(const v of veils.values())v.geometry.dispose();mat.dispose();}
 });
 // Initial overworld excludes other zones; first player position then selects a zone.
 layout(null,[]);
 const bounds=new THREE.Box3();
 const intersectsZone=o=>{
  if(!active)return true;
  const b=zoneBounds(active,LOCAL_GROUND_MARGIN);
  if(o?.isObject3D){bounds.setFromObject(o);if(bounds.isEmpty())return false;}
  else if(o?.geometry?.boundingBox&&o.matrixWorld)bounds.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
  else return false;
  return bounds.max.x>=b.minX&&bounds.min.x<=b.maxX&&bounds.max.z>=b.minZ&&bounds.min.z<=b.maxZ;
 };
 const mounted=o=>{if(!o?.isObject3D)return !active;for(let p=o;p;p=p.parent)if(p===root)return true;return false;};
 // Override only the public adapter, preserving world identity for existing NPC/quest code.
 return {
  ...runtime,world:w,
  get disposed(){return runtime.disposed;},
  get activeZone(){return controller.active;},
  get loadedChunkIds(){return [...runtime.loadedChunkIds,controller.active?.id??"overworld"];},
  updateFocus(position){
   const changed=controller.update(position);
   const baseChanged=baseFocus(position);
   if(active?.id==="MAP03")w.moonSanctum.root.visible=true;
   return changed||baseChanged;
  },
  getWalkableSurfaces(){
   const base=baseWalk().filter(o=>mounted(o)&&intersectsZone(o));
   return active?[...local.children,...base]:base;
  },
  getBlockingColliders(){return baseBlock().filter(o=>mounted(o)&&intersectsZone(o));},
  dispose(){controller.dispose();runtime.dispose();}
 };
}
