// Native adaptation of the owner's roadforge_modular_webgpu_directx_12_road_builder (1).html.
// The caller must survey the two bank sockets and remove the old crossing before mounting.
// The source's 4 m tile, 2.36 m road, timber planks, wooden rails and stone posts are retained.
// No editor baseplate, pins, or solid riverbed. All dimensions in metres.
export function planRoadForgeBridge(start, end, roadWidth = 6.4) {
  if (![start?.x,start?.y,start?.z,end?.x,end?.y,end?.z,roadWidth].every(Number.isFinite) || roadWidth <= 0) {
    throw new TypeError("Bridge requires finite bank sockets and positive road width");
  }
  const dx = end.x - start.x, dz = end.z - start.z;
  const length = Math.hypot(dx,dz);
  if (length < 1 || Math.abs(end.y-start.y)/length > 0.12) throw new RangeError("Grade dry approaches before installing bridge");
  const scale = roadWidth / 2.36;
  const count = Math.max(1, Math.ceil(length/(4*scale)));
  const tileLength = length/count;
  return {length, scale, count, tileLength, roadWidth, yaw:Math.atan2(dx,dz),
    tiles:Array.from({length:count},(_,i)=>{
      const t=(i+0.5)/count;
      return {x:start.x+dx*t,y:start.y+(end.y-start.y)*t,z:start.z+dz*t};
    }), pitch:-Math.atan2(end.y-start.y,length)};
}

export function buildRoadForgeBridge(THREE, start, end, roadWidth=6.4) {
  const plan=planRoadForgeBridge(start,end,roadWidth);
  const root=new THREE.Group();
  root.name="roadforge-opening-water-crossing";
  const wood=new THREE.MeshStandardMaterial({color:0x6b4426,roughness:0.78,flatShading:true});
  const stone=new THREE.MeshStandardMaterial({color:0x85847c,roughness:0.94,flatShading:true});
  const floors=[],colliders=[];
  const s=plan.scale, len=plan.tileLength/Math.cos(plan.pitch);
  const geom={
    deck:new THREE.BoxGeometry(2.45*s,0.08*s,len),
    plank:new THREE.BoxGeometry(2.45*s,0.08*s,len*0.28/4),
    rail:new THREE.BoxGeometry(0.18*s,0.14*s,len),
    post:new THREE.BoxGeometry(0.22*s,0.62*s,0.22*s),
    blocker:new THREE.BoxGeometry(0.18*s,0.62*s,len)
  };
  const invisible=new THREE.MeshBasicMaterial({visible:false});
  const add=(parent,g,m,x,y,z,name)=>{
    const mesh=new THREE.Mesh(g,m); mesh.position.set(x,y,z); mesh.name=name;
    mesh.castShadow=m!==invisible; mesh.receiveShadow=m!==invisible; parent.add(mesh);return mesh;
  };
  for(const [i,t] of plan.tiles.entries()){
    const tile=new THREE.Group();tile.position.set(t.x,t.y,t.z);tile.rotation.order="YXZ";
    tile.rotation.y=plan.yaw;tile.rotation.x=plan.pitch;root.add(tile);
    // A continuous solid deck under the visible source-style planks prevents foot-ray gaps.
    const deck=add(tile,geom.deck,wood,0,-0.12*s,0,"roadforge-deck-base");
    floors.push(deck);
    for(let j=0;j<11;j++){
      const plank=add(tile,geom.plank,wood,0,-0.04*s,((j+0.5)/11-0.5)*len,"roadforge-plank");
      floors.push(plank);
    }
    for(const side of [-1,1]){
      const x=side*1.34*s;
      add(tile,geom.rail,wood,x,0.45*s,0,"roadforge-rail");
      for(const z of [-0.4*len,0,0.4*len]) add(tile,geom.post,stone,x,0.23*s,z,"roadforge-stone-post");
      const barrier=add(tile,geom.blocker,invisible,x,0.23*s,0,"roadforge-rail-collision-"+i);
      colliders.push(barrier);
    }
  }
  root.updateMatrixWorld(true);
  return {root,floors,colliders,plan};
}
