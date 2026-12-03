import {MeshBVH, acceleratedRaycast} from 'three-mesh-bvh';
import {buildSandCavernData} from './sandCavernData.mjs';
import {buildWaterGrottoData} from './waterGrottoData.mjs';
import {FS2_SAND,FS2_WATER,isFS2Dungeon} from './vortexTravel.mjs';

// Only called on the new region's keyed mount. No geometry or GPU allocation occurs on import.
export function createFS2NativeDungeon(THREE,scene,region){
  if(!isFS2Dungeon(region))return null;
  const wet=region===FS2_WATER;
  const data=wet?buildWaterGrottoData():buildSandCavernData();
  const root=new THREE.Group();root.name=wet?'Whirlpool Grotto':'Sand-Fall Cavern';
  const meshes=new Map(),resources=[];
  const makeMesh=(spec)=>{
    const b=spec.builder;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(b.positions,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(b.normals,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(b.colors,3));
    const transparent=spec.opacity!==undefined&&spec.opacity<1;
    const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:wet?.75:.93,transparent,opacity:spec.opacity??1,depthWrite:!transparent});
    if(['water','whirlpool','sand-fall','sun-shafts'].includes(spec.name)){
      mat.emissive.set(wet?0x1c6579:0xb77c33);mat.emissiveIntensity=spec.name==='sun-shafts'?.8:.23;
    }
    const mesh=new THREE.Mesh(geo,mat);mesh.name=spec.name;
    mesh.position.set(spec.x??0,spec.y??0,spec.z??0);mesh.rotation.x=spec.rotX??0;
    mesh.receiveShadow=!transparent;mesh.castShadow=false;
    if(spec.name==='floor'||spec.name==='roof'){geo.boundsTree=new MeshBVH(geo);mesh.raycast=acceleratedRaycast;}
    root.add(mesh);resources.push(mesh);meshes.set(spec.name,mesh);
    // Release the source arrays; native buffers now own the same triangles.
    b.positions.length=0;b.normals.length=0;b.colors.length=0;b.mats.length=0;
    return mesh;
  };
  for(const b of data.batches)makeMesh(b);
  for(const chest of data.chests){
    makeMesh({name:chest.id,builder:chest.builder,x:chest.x,y:chest.y+chest.lidOffsetY,z:chest.z+chest.lidOffsetZ});
  }
  const ambient=new THREE.HemisphereLight(wet?0x9ad9ee:0xffdfac,wet?0x243042:0x3e2519,1.4);root.add(ambient);
  const light=new THREE.PointLight(wet?0x8ce9ff:0xffc978,3.5,48,1.4);light.position.set(data.entry.x,12,data.entry.z);root.add(light);
  const exitLight=new THREE.PointLight(wet?0x7de9ee:0xffd78b,2.3,28,1.5);exitLight.position.set(data.exit.x,wet?0:20,data.exit.z);root.add(exitLight);
  scene.add(root);root.updateMatrixWorld(true);
  let disposed=false;
  const inside=(x,z,margin=.65)=>Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=data.bounds.x-margin&&Math.abs(z)<=data.bounds.z-margin;
  const groundAt=(x,z,y=999)=>inside(x,z,0)?data.height(x,z,Number.isFinite(y)?y:999):null;
  const blocked=(p,r=.62)=>!inside(p.x,p.z,r)||data.colliders.some(b=>b.enabled!==false&&p.y+1.65>=b.minY&&p.y+.35<=b.maxY&&Math.hypot(p.x-Math.max(b.minX,Math.min(b.maxX,p.x)),p.z-Math.max(b.minZ,Math.min(b.maxZ,p.z)))<r);
  const nearExit=p=>Math.hypot(p.x-data.exit.x,p.z-data.exit.z)<=data.exit.radius;
  const canExit=p=>nearExit(p)&&(wet?p.y<=data.exit.maxY:p.y>=data.exit.minY);
  function interact(p){
    if(!wet||!data.secret||data.secret.state.activated||Math.hypot(p.x-data.secret.lever.x,p.z-data.secret.lever.z)>2.5)return false;
    data.secret.state.activated=true;return true;
  }
  function update(dt){
    if(disposed)return;dt=Math.min(.1,Math.max(0,dt||0));
    if(wet){
      meshes.get('whirlpool').rotation.y-=dt*2.2;
      if(data.secret.state.activated){
        const s=data.secret.state;s.boulderSlideZ=Math.min(6.6,s.boulderSlideZ+dt*2.5);
        s.leverAngle=Math.max(-.58,s.leverAngle-dt*1.5);
        meshes.get('lever').rotation.x=s.leverAngle;
        meshes.get('boulder').position.z=data.secret.boulder.z+s.boulderSlideZ;
        if(s.boulderSlideZ>=6.6&&s.boulderCollider)s.boulderCollider.enabled=false;
      }
    }
  }
  function dispose(){
    if(disposed)return;disposed=true;scene.remove(root);
    for(const m of resources){m.geometry.disposeBoundsTree?.();m.geometry.dispose();m.material.dispose();}
    root.clear();meshes.clear();
  }
  return {root,entry:data.entry,exit:data.exit,groundAt,blocked,inside,nearExit,canExit,interact,update,dispose,
    ground:meshes.get('floor'),water:meshes.get('water')??null,waterLevel:data.waterLevel??null,roof:meshes.get('roof')};
}
