import {MeshBVH, acceleratedRaycast} from 'three-mesh-bvh';
import {buildSandCavernData} from './sandCavernData.mjs';
import {buildWaterGrottoData} from './waterGrottoData.mjs';
import {FS2_SAND,FS2_WATER,isFS2Dungeon} from './vortexTravel.mjs';
import {DUNGEON_PATTERNS,createDetailTextures,projectUVs,splitByChannel} from './dungeonSurfaces.mjs';

// The owner's two vortex dungeons as native scenes: the Sand-Fall Cavern (under the desert sand pit) and the
// Whirlpool Grotto & Forgotten Brick Ruins (under the sea whirlpool). Geometry, heights, colliders, chests, steles and
// the lever come from the pages' own code (sandCavernData.mjs, waterGrottoData.mjs); this file only builds meshes and
// runs what the pages animate. Only called on the region's keyed mount: nothing is allocated on import.

// Which detail texture each page's material channel gets, and which channels glow (drawn unlit at full colour).
const CHANNELS = {
  [FS2_WATER]: { 0: 'grit', 1: 'strata', 2: 'brick', 3: 'flagstone', glow: [5], water: [4] },
  [FS2_SAND]: { 0: 'strata', 1: 'grit', 2: 'ashlar', 3: 'grit', glow: [4], water: [] },
};
// The pages' own lights (the shaders' glow points), as a few real lights.
const LIGHTS = {
  [FS2_WATER]: [
    { x: 0, y: 14, z: 148, color: 0x8ce9ff, intensity: 3.2, distance: 70 }, // the maelstrom's light
    { x: -48, y: 7, z: 64, color: 0xffb35a, intensity: 2.2, distance: 46 }, // brick quarters' lanterns
    { x: 96, y: 9, z: 8, color: 0x6ee7ff, intensity: 2.6, distance: 56 }, // crystal cavern
    { x: 0, y: 7, z: -104, color: 0x6ee7ff, intensity: 2.0, distance: 44 }, // rotunda fountain
    { x: 116, y: 10, z: -64, color: 0x9be8ff, intensity: 1.8, distance: 40 }, // waterfall
    { x: 80, y: 26, z: -150, color: 0xfff1c9, intensity: 3.0, distance: 60 }, // sunlit exit
  ],
  [FS2_SAND]: [
    { x: 0, y: 23, z: 56, color: 0xffd9a0, intensity: 3.4, distance: 80 }, // sinkhole sun shaft
    { x: -34, y: 3.8, z: 14, color: 0xfa9438, intensity: 2.0, distance: 40 }, // ruins
    { x: 22.5, y: 4.5, z: 36, color: 0xfa9438, intensity: 1.6, distance: 30 }, // overlook
    { x: 0, y: 4.2, z: -44, color: 0xfa9438, intensity: 2.0, distance: 44 }, // pantheon
    { x: 37, y: 21, z: -53.5, color: 0xfff6d6, intensity: 2.8, distance: 44 }, // surface exit
  ],
};

export function createFS2NativeDungeon(THREE,scene,region,{createCanvas}={}){
  if(!isFS2Dungeon(region))return null;
  const wet=region===FS2_WATER;
  const data=wet?buildWaterGrottoData():buildSandCavernData();
  const channels=CHANNELS[region];
  const root=new THREE.Group();root.name=wet?'Whirlpool Grotto':'Sand-Fall Cavern';
  const meshes=new Map(),resources=[];
  const details=createDetailTextures(THREE,{createCanvas});
  const solidMaterials=new Map(),glowMaterial=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const solidMaterial=(pattern)=>{
    if(!solidMaterials.has(pattern))solidMaterials.set(pattern,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
      map:details[pattern]||null,roughness:wet?.78:.92,metalness:.03}));
    return solidMaterials.get(pattern);
  };
  const geometryOf=(part,pattern)=>{
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(part.positions,3));
    geo.setAttribute('normal',new THREE.BufferAttribute(part.normals,3));
    geo.setAttribute('color',new THREE.BufferAttribute(part.colors,3));
    if(pattern)geo.setAttribute('uv',new THREE.BufferAttribute(projectUVs(part.positions,DUNGEON_PATTERNS[pattern]),2));
    geo.computeBoundingSphere();
    return geo;
  };
  const place=(object,spec)=>{
    object.position.set(spec.x??0,spec.y??0,spec.z??0);
    object.rotation.order='YXZ'; // the pages' mat4Transform(x, y, z, rotY, rotX)
    object.rotation.x=spec.rotX??0;object.rotation.y=spec.rotY??0;
  };
  // A batch becomes one group: one mesh per material channel; water and glass-like batches stay one see-through mesh.
  const makeBatch=(spec)=>{
    const b=spec.builder,group=new THREE.Group();group.name=spec.name;
    const transparent=spec.opacity!==undefined&&spec.opacity<1;
    if(transparent){
      const part={positions:new Float32Array(b.positions),normals:new Float32Array(b.normals),colors:new Float32Array(b.colors)};
      const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:spec.opacity,
        depthWrite:false,roughness:wet?.18:.7,metalness:wet?.25:0});
      mat.emissive.set(wet?0x1c6579:0xb77c33);mat.emissiveIntensity=(spec.emissive??.2)*(spec.name==='sun-shafts'?1.4:1);
      const mesh=new THREE.Mesh(geometryOf(part,null),mat);mesh.name=spec.name;mesh.renderOrder=2;
      group.add(mesh);resources.push(mesh);
    }else{
      for(const [channel,part] of splitByChannel(b)){
        const glow=channels.glow.includes(channel);
        const pattern=glow?null:channels[channel]||'grit';
        const mesh=new THREE.Mesh(geometryOf(part,pattern),glow?glowMaterial:solidMaterial(pattern));
        mesh.name=`${spec.name}:${glow?'glow':pattern}`;mesh.receiveShadow=!glow;mesh.castShadow=false;
        if(spec.name==='floor'||spec.name==='roof'){mesh.geometry.boundsTree=new MeshBVH(mesh.geometry);mesh.raycast=acceleratedRaycast;}
        group.add(mesh);resources.push(mesh);
      }
    }
    place(group,spec);root.add(group);meshes.set(spec.name,group);
    // Release the source arrays; the native buffers now own the same triangles.
    b.positions.length=0;b.normals.length=0;b.colors.length=0;b.mats.length=0;
    return group;
  };
  for(const b of data.batches)makeBatch(b);
  // Chest lids, hinged at the back as the pages draw them; opened by E like the pages' chests.
  const lids=data.chests.map((chest)=>{
    const lid=makeBatch({name:`chest:${chest.id}`,builder:chest.builder,x:chest.x,y:chest.y+chest.lidOffsetY,z:chest.z+chest.lidOffsetZ});
    return {chest,lid,angle:0};
  });
  // The pages' particles: the grotto's maelstrom spray, crystal motes and waterfall drops; the cavern's sand grains.
  const motes=wet?data.particles:data.grains;
  let moteMesh=null;
  if(motes?.length){
    const geo=new THREE.IcosahedronGeometry(1,0);
    const mat=new THREE.MeshBasicMaterial({color:wet?0xbdf4ff:0xf7d47d,transparent:true,opacity:wet?.86:.9,depthWrite:false});
    moteMesh=new THREE.InstancedMesh(geo,mat,motes.length);moteMesh.name=wet?'grotto-motes':'sand-grains';
    moteMesh.frustumCulled=false;root.add(moteMesh);resources.push(moteMesh);
  }
  const moteDummy=new THREE.Object3D();
  const updateMotes=(dt,elapsed)=>{
    if(!moteMesh)return;
    for(let i=0;i<motes.length;i++){
      const p=motes[i];
      if(wet){
        if(p.kind==='vortex'){p.y-=10*dt;if(p.y<data.waterLevel)p.y=22+(i%5)*1.4;}
        else if(p.kind==='fall'){p.y-=12*dt;if(p.y<data.waterLevel)p.y=18+(i%6)*1.2;}
        else p.y+=Math.sin(elapsed*1.6+p.ph)*.55*dt;
        moteDummy.scale.setScalar(p.kind==='crystal'?.16:.12);
      }else{
        p.y-=p.speed*dt;
        if(p.y<=data.floor(p.x,p.z))p.y=p.isMain?22+(i%5)*1.4:16+(i%7)*1.5;
        moteDummy.scale.set(.13,.24,.13);
      }
      moteDummy.position.set(p.x,p.y,p.z);moteDummy.rotation.set(0,elapsed*2.2+i,0);moteDummy.updateMatrix();
      moteMesh.setMatrixAt(i,moteDummy.matrix);
    }
    moteMesh.instanceMatrix.needsUpdate=true;
  };
  updateMotes(0,0);
  const ambient=new THREE.HemisphereLight(wet?0x9ad9ee:0xffdfac,wet?0x243042:0x3e2519,1.25);root.add(ambient);
  const key=new THREE.DirectionalLight(wet?0xd9ecff:0xfff0d6,.55);key.position.set(38,82,42);root.add(key);
  for(const l of LIGHTS[region]){const light=new THREE.PointLight(l.color,l.intensity,l.distance,1.4);light.position.set(l.x,l.y,l.z);root.add(light);}
  scene.add(root);root.updateMatrixWorld(true);
  let disposed=false,elapsed=0;
  const inside=(x,z,margin=.65)=>{
    if(!Number.isFinite(x)||!Number.isFinite(z))return false;
    const w=data.walkBounds;
    if(w)return x>=w.minX+margin&&x<=w.maxX-margin&&z>=w.minZ+margin&&z<=w.maxZ-margin;
    return Math.abs(x)<=data.bounds.x-margin&&Math.abs(z)<=data.bounds.z-margin;
  };
  const groundAt=(x,z,y=999)=>inside(x,z,0)?data.height(x,z,Number.isFinite(y)?y:999):null;
  const colliderOn=b=>b.enabled!==false&&b.active!==false;
  const blocked=(p,r=.62)=>!inside(p.x,p.z,r)||data.colliders.some(b=>colliderOn(b)&&p.y+1.65>=b.minY&&p.y+.35<=b.maxY&&Math.hypot(p.x-Math.max(b.minX,Math.min(b.maxX,p.x)),p.z-Math.max(b.minZ,Math.min(b.maxZ,p.z)))<r);
  const nearExit=p=>Math.hypot(p.x-data.exit.x,p.z-data.exit.z)<=data.exit.radius;
  const canExit=p=>nearExit(p)&&(Number.isFinite(data.exit.maxY)?p.y<=data.exit.maxY:p.y>=data.exit.minY);
  /** E near something the page lets you use: { kind, message } or null. */
  function interact(p){
    if(disposed||!Number.isFinite(p?.x))return null;
    const secret=data.secret;
    if(wet&&secret&&!secret.state.leverPulled&&Math.hypot(p.x-secret.lever.x,p.z-secret.lever.z)<secret.lever.radius){
      secret.state.leverPulled=true;
      if(secret.state.boulderCollider)secret.state.boulderCollider.active=false;
      return {kind:'lever',message:'Rock lever pulled! The southern cliff boulder has rolled aside.'};
    }
    const reach=wet?4.0:3.4;
    for(const entry of lids){
      const ch=entry.chest;
      if(!ch.opened&&Math.hypot(p.x-ch.x,p.z-ch.z)<reach){
        ch.opened=true;
        return {kind:'chest',message:`Opened ${ch.name} — found: ${ch.loot}`};
      }
    }
    for(const lt of data.lore||[]){
      if(Math.hypot(p.x-lt.x,p.z-lt.z)<4.5){lt.read=true;return {kind:'lore',message:`${lt.title}: ${lt.text}`};}
    }
    return null;
  }
  /** What E would do here (for a prompt): 'lever', 'chest', 'lore' or null. */
  function nearestUse(p){
    if(!Number.isFinite(p?.x))return null;
    const secret=data.secret;
    if(wet&&secret&&!secret.state.leverPulled&&Math.hypot(p.x-secret.lever.x,p.z-secret.lever.z)<secret.lever.radius)return 'lever';
    if(lids.some(e=>!e.chest.opened&&Math.hypot(p.x-e.chest.x,p.z-e.chest.z)<(wet?4:3.4)))return 'chest';
    if((data.lore||[]).some(lt=>Math.hypot(p.x-lt.x,p.z-lt.z)<4.5))return 'lore';
    return null;
  }
  function update(dt){
    if(disposed)return;dt=Math.min(.1,Math.max(0,dt||0));elapsed+=dt;
    const whirl=meshes.get('whirlpool');
    if(whirl)whirl.rotation.y=elapsed*(data.batches.find(b=>b.name==='whirlpool')?.spin??1.65);
    if(wet&&data.secret){
      const s=data.secret.state,b=data.secret.boulder;
      if(s.leverPulled&&s.openProgress<1)s.openProgress=Math.min(1,s.openProgress+dt*b.rate);
      const boulder=meshes.get('boulder');
      if(boulder){boulder.position.z=b.z+s.openProgress*b.slide;boulder.rotation.y=s.openProgress*b.turn;}
      const lever=meshes.get('lever');
      if(lever)lever.rotation.x=s.leverPulled?data.secret.lever.pulledAngle:-.45;
    }
    for(const entry of lids){
      const target=entry.chest.opened?entry.chest.openAngle??-1.15:0;
      entry.angle+=(target-entry.angle)*Math.min(1,dt*6);entry.lid.rotation.x=entry.angle;
    }
    updateMotes(dt,elapsed);
  }
  function dispose(){
    if(disposed)return;disposed=true;scene.remove(root);
    for(const m of resources){m.geometry.disposeBoundsTree?.();m.geometry.dispose();}
    for(const mat of solidMaterials.values())mat.dispose();
    glowMaterial.dispose();
    for(const m of resources)if(m.material!==glowMaterial&&![...solidMaterials.values()].includes(m.material))m.material.dispose();
    for(const t of Object.values(details))t.dispose();
    root.clear();meshes.clear();
  }
  const floorGroup=meshes.get('floor'),roofGroup=meshes.get('roof'),waterGroup=meshes.get('water');
  return {root,region,entry:data.entry,exit:data.exit,groundAt,blocked,inside,nearExit,canExit,interact,nearestUse,update,dispose,
    zoneName:(x,z,y)=>data.zoneName?.(x,z,y)??null,
    ground:floorGroup,water:waterGroup?.children[0]??null,waterLevel:data.waterLevel??null,roof:roofGroup};
}
