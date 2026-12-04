// MAP37-only additive road correction. Preserve the original atlas and all other road routes.
// Owner-supplied RoadForge modular WebGPU road builder (2026-12-03).
export const HALF = 1.8;
export function exteriorRoute(start) {
  return [start,[640,-224],[720,-224],[730,-234],[730,-328],[720,-338],[640,-338],[635,-350],[635,-390]];
}

export function gateRoutes() {
  return [[[660,-224-HALF],[660,-232.5]],[[660,-338+HALF],[660,-327.5]]];
}

export function samplePath(points) {
  const out=[{x:points[0][0],z:points[0][1],distance:0}];
  for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1], [bx,bz]=points[i], length=Math.hypot(bx-ax,bz-az);
    if(length<1e-6)continue;
    const n=Math.ceil(length),base=out[out.length-1].distance;
    for(let k=1;k<=n;k++){const t=k/n;out.push({x:ax+(bx-ax)*t,z:az+(bz-az)*t,distance:base+length*t});}
  }
  return out;
}

export function crossSection(rows,i,half=HALF) {
  const p=rows[i],a=rows[Math.max(0,i-1)],b=rows[Math.min(rows.length-1,i+1)];
  const l1=Math.hypot(p.x-a.x,p.z-a.z),l2=Math.hypot(b.x-p.x,b.z-p.z);
  const dx1=l1?(p.x-a.x)/l1:(b.x-p.x)/l2,dz1=l1?(p.z-a.z)/l1:(b.z-p.z)/l2;
  const dx2=l2?(b.x-p.x)/l2:dx1,dz2=l2?(b.z-p.z)/l2:dz1;
  const mx=-(dz1+dz2),mz=dx1+dx2,ml=Math.hypot(mx,mz)||1;
  const nx=mx/ml,nz=mz/ml,scale=1/Math.max(.7,nx*(-dz1)+nz*dx1);
  return [-1,-.45,0,.45,1].map(u=>[p.x+nx*u*half*scale,p.z+nz*u*half*scale]);
}

export function sampleAtlasMesh(world,x,z) {
  // The visible atlas PlaneGeometry has a regular row-major grid. Sample its
  // actual triangles rather than the procedural height field between vertices.
  const g=world.terrainMesh.geometry,p=g.attributes.position;
  const n=g.parameters.widthSegments+1;
  const x0=p.getX(0),z0=p.getZ(0),step=p.getX(1)-x0;
  const gx=Math.max(0,Math.min(n-1,(x-x0)/step)),gz=Math.max(0,Math.min(n-1,(z-z0)/step));
  const ix=Math.min(n-2,Math.floor(gx)),iz=Math.min(n-2,Math.floor(gz)),u=gx-ix,v=gz-iz;
  const a=p.getY(iz*n+ix),b=p.getY((iz+1)*n+ix),c=p.getY((iz+1)*n+ix+1),d=p.getY(iz*n+ix+1);
  return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
}

function roadForgeMaterial(THREE,doc) {
  // Adapted from the owner's RoadForge HTML: desert palette, organic patches,
  // 14px wind ripples, 12,000 micro-grains and rough non-glossy sand.
  let seed=370676;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const size=512,canvas=doc.createElement('canvas'),bump=doc.createElement('canvas');
  canvas.width=canvas.height=bump.width=bump.height=size;
  const ctx=canvas.getContext('2d'),bc=bump.getContext('2d');
  ctx.fillStyle='#d6a96e';ctx.fillRect(0,0,size,size);bc.fillStyle='#808080';bc.fillRect(0,0,size,size);
  for(let i=0;i<90;i++){
    const x=random()*size,y=random()*size,r=18+random()*52;
    const g=ctx.createRadialGradient(x,y,2,x,y,r);
    g.addColorStop(0,i%2===0?'#e3bc84':'#a67642');g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.globalAlpha=.24;ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    bc.globalAlpha=.22;bc.fillStyle=i%2===0?'#b0b0b0':'#505050';bc.beginPath();bc.arc(x,y,r*.7,0,Math.PI*2);bc.fill();
  }
  ctx.globalAlpha=bc.globalAlpha=1;
  for(let y=0;y<size;y+=14){
    ctx.strokeStyle='rgba(255, 240, 200, 0.22)';ctx.lineWidth=3;ctx.beginPath();
    bc.strokeStyle='rgba(220, 220, 220, 0.35)';bc.lineWidth=4;bc.beginPath();
    for(let x=0;x<=size;x+=16){const wy=y+Math.sin(x*.035+y*.1)*4;if(x===0){ctx.moveTo(x,wy);bc.moveTo(x,wy);}else{ctx.lineTo(x,wy);bc.lineTo(x,wy);}}
    ctx.stroke();bc.stroke();
  }
  for(let i=0;i<12000;i++){
    const x=random()*size,y=random()*size,s=1+random()*1.8,bright=random()>.48;
    ctx.fillStyle=bright?'rgba(255, 236, 190, 0.42)':'rgba(130, 82, 36, 0.34)';ctx.fillRect(x,y,s,s);
    bc.fillStyle=bright?'rgba(245,245,245,0.45)':'rgba(30,30,30,0.45)';bc.fillRect(x,y,s,s);
  }
  // Bake the source's bump field into a tangent-space normal map for shared
  // WebGL/WebGPU use rather than adding a renderer or the RoadForge studio.
  const h=bc.getImageData(0,0,size,size).data,normal=bc.createImageData(size,size);
  const height=(x,y)=>h[((y+size)%size*size+(x+size)%size)*4]/255;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const nx=(height(x-1,y)-height(x+1,y))*.8,ny=(height(x,y+1)-height(x,y-1))*.8,len=Math.hypot(nx,ny,1),i=(y*size+x)*4;
    normal.data[i]=128+127*nx/len;normal.data[i+1]=128+127*ny/len;normal.data[i+2]=128+127/len;normal.data[i+3]=255;
  }
  bc.putImageData(normal,0,0);
  const map=new THREE.CanvasTexture(canvas),normalMap=new THREE.CanvasTexture(bump);
  for(const t of [map,normalMap])t.wrapS=t.wrapT=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({map,normalMap,roughness:.88,metalness:.04,flatShading:true,vertexColors:true});
}

function findSplice(world) {
  // Identify only the regional road whose final center row is the MAP37 anchor.
  for(const mesh of world.compactedRoadSegments){
    const p=mesh.geometry.attributes.position,last=p.count-3;
    if(p.count%5||Math.hypot(p.getX(last)-660,p.getZ(last)+280)>1)continue;
    for(let row=1;row<p.count/5-1;row++){
      const i=row*5+2;
      if(p.getZ(i)<=-185&&p.getX(i)>580){
        return {mesh,row,center:[p.getX(i),p.getZ(i)],edge:Array.from({length:5},(_,k)=>[p.getX(row*5+k),p.getY(row*5+k),p.getZ(row*5+k)])};
      }
    }
  }
  throw Error('MAP37 road splice not found; refusing to change another road');
}

function trimTail(THREE,splice) {
  const g=splice.mesh.geometry,count=(splice.row+1)*5,index=g.getIndex(),before=index.count;
  const kept=[];
  for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);if(Math.max(a,b,c)<count)kept.push(a,b,c);}
  for(const [key,a] of Object.entries(g.attributes))g.setAttribute(key,new THREE.BufferAttribute(a.array.slice(0,count*a.itemSize),a.itemSize,a.normalized));
  g.setIndex(kept);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  return (before-kept.length)/3;
}

function buildStrip(THREE,world,material,points,{name,seam=null,gate=false}={}) {
  const rows=samplePath(points),pos=[],uv=[],colors=[],indices=[];
  const lifts=[.055,.065,.10,.065,.055];
  const edgeColor=new THREE.Color('#ffffff'),rutColor=new THREE.Color('#e8d0ae'),centerColor=new THREE.Color('#fff1da');
  for(let i=0;i<rows.length;i++){
    const r=rows[i],blend=seam?Math.max(0,1-r.distance/12):0,half=HALF+(3.2-HALF)*blend;
    const coords=crossSection(rows,i,half);
    for(let k=0;k<5;k++){
      let [x,z]=coords[k],y=sampleAtlasMesh(world,x,z)+lifts[k];
      if(gate){const t=r.distance/rows[rows.length-1].distance;y=sampleAtlasMesh(world,x,z)+.055*(1-t)+.12*t;}
      if(seam&&blend>0){const [sx,sy,sz]=seam[k];y+=(sy-sampleAtlasMesh(world,sx,sz)-lifts[k])*blend;if(i===0){x=sx;y=sy;z=sz;}}
      pos.push(x,y,z);uv.push(k/4,r.distance/4);
      const c=k===0||k===4?edgeColor:k===2?centerColor:rutColor;colors.push(c.r,c.g,c.b);
    }
    if(i<rows.length-1)for(let k=0;k<4;k++){const a=i*5+k,b=a+5;indices.push(a,a+1,b,a+1,b+1,b);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;mesh.userData={role:'walkable-surface',mapCode:'MAP37',source:'RoadForge desert surface'};
  return mesh;
}

export function installSiroccoRoad(THREE,world,doc=globalThis.document) {
  const splice=findSplice(world),material=roadForgeMaterial(THREE,doc);
  // Build first; the original route is not trimmed if material or geometry fails.
  const meshes=[buildStrip(THREE,world,material,exteriorRoute(splice.center),{name:'map37-roadforge-exterior',seam:splice.edge}),
    ...gateRoutes().map((points,i)=>buildStrip(THREE,world,material,points,{name:'map37-roadforge-gate-'+(i+1),gate:true}))];
  const removed=trimTail(THREE,splice);
  for(const mesh of meshes){world.landmarksGroup.add(mesh);world.compactedRoadSegments.push(mesh);}
  return {removedTriangles:removed,meshes,splice:splice.center};
}
