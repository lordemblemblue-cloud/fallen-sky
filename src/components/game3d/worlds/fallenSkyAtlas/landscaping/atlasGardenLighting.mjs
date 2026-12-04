// Stage 09 garden fixtures; use actual current-town planting sites and keep the
// existing game sun, sky, weather, quest lights and renderer untouched.
export function installAtlasGardenLighting(THREE,world){
 const sites=world.botanicalReview?.gardenLampSites||[];
 const root=new THREE.Group();root.name="Stage09 garden lanterns";
 const postGeo=new THREE.CylinderGeometry(.055,.09,.64,6),capGeo=new THREE.ConeGeometry(.16,.13,6),bulbGeo=new THREE.OctahedronGeometry(.13,0);
 const postMat=new THREE.MeshStandardMaterial({color:0x564333,roughness:.9,flatShading:true}),bulbMat=new THREE.MeshBasicMaterial({color:0xffc078});
 if(sites.length){
  const matrix=new THREE.Matrix4();
  for(const [geo,mat,offset] of [[postGeo,postMat,.32],[bulbGeo,bulbMat,.76],[capGeo,postMat,.91]]){
   const mesh=new THREE.InstancedMesh(geo,mat,sites.length);for(let i=0;i<sites.length;i++){const p=sites[i];matrix.makeTranslation(p.x,p.y+offset,p.z);mesh.setMatrixAt(i,matrix);}
   mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=false;mesh.receiveShadow=true;mesh.raycast=()=>{};root.add(mesh);
  }
 }else{postGeo.dispose();capGeo.dispose();bulbGeo.dispose();postMat.dispose();bulbMat.dispose();}
 // At most four additional active lights; nearest-garden pool, no per-fixture shadow maps.
 const pool=Array.from({length:Math.min(4,sites.length)},()=>{const l=new THREE.PointLight(0xffc082,0,8,2);l.castShadow=false;l.visible=false;root.add(l);return l;});
 world.root.add(root);
 let lastX=Infinity,lastZ=Infinity;
 return {fixtureCount:sites.length,lightBudget:pool.length,update(position){
  if(!position||Math.hypot(position.x-lastX,position.z-lastZ)<2)return;lastX=position.x;lastZ=position.z;
  const nearby=sites.map(p=>({p,d:Math.hypot(position.x-p.x,position.z-p.z)})).filter(v=>v.d<35).sort((a,b)=>a.d-b.d);
  for(let i=0;i<pool.length;i++){const l=pool[i],v=nearby[i];l.visible=!!v;l.intensity=v?5.4:0;if(v)l.position.set(v.p.x,v.p.y+.79,v.p.z);}
 }};
}
