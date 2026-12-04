import { clipMoonSanctumRoadIndices } from "../moonSanctumFoundation.mjs";
// Owner source: roadforge_modular_webgpu_directx_12_road_builder (1)(1).html.
// Native atlas adaptation: keep survey routes, clipped intervals and bridge sockets.
// No studio renderer, editor baseplates, snap pins, or RoadForge timber bridge.
const TERRITORIES = {
      forest: {
        name: 'Forest Dirt',
        tagClass: 'text-emerald-300',
        bgHex: 0x0d1613,
        roadBase: '#5d432c',
        roadMid: '#705337',
        rutDark: '#3f2b1a',
        edgeAccent: '#36582c',
        curbHex: 0x626b64,
        pebbleHex: 0x7a6855,
        baseplateHex: 0x26211c,
        imprintHex: 0x2b1b0f,
        particleColors: [0x6e4f33, 0x8c6844, 0x4b3420, 0xa18464],
        dustColor: 0x8f7458,
        sunColor: 0xfff1d6,
        sunInt: 2.35,
        hemiSky: 0xdff5e8,
        hemiGround: 0x2b241c
      },
      winter: {
        name: 'Winter Snow',
        tagClass: 'text-sky-200',
        bgHex: 0x0c1421,
        roadBase: '#dde9f5',
        roadMid: '#eef5fc',
        rutDark: '#9cb6cf',
        edgeAccent: '#f8fbff',
        curbHex: 0x7b8c9e,
        pebbleHex: 0xb8cde0,
        baseplateHex: 0x202b38,
        imprintHex: 0x7f9db8,
        particleColors: [0xffffff, 0xe2f0ff, 0xc7e0f7, 0xdbeafe],
        dustColor: 0xeaf4ff,
        sunColor: 0xf4f9ff,
        sunInt: 2.45,
        hemiSky: 0xe6f2ff,
        hemiGround: 0x33475e
      },
      desert: {
        name: 'Desert Sand',
        tagClass: 'text-amber-300',
        bgHex: 0x1a130d,
        roadBase: '#d6a96e',
        roadMid: '#e3bc84',
        rutDark: '#a67642',
        edgeAccent: '#c48d4d',
        curbHex: 0xb58652,
        pebbleHex: 0x996a3d,
        baseplateHex: 0x332417,
        imprintHex: 0x8f6032,
        particleColors: [0xe6be82, 0xd4a05b, 0xf2d49b, 0xb88142],
        dustColor: 0xe5be85,
        sunColor: 0xffe8c2,
        sunInt: 2.55,
        hemiSky: 0xfff3dc,
        hemiGround: 0x4a331e
      }
    };
export function roadForgeTerritory(x,z,height){
 if(height>52||(x< -360&&z>580))return "winter";
 if(x>340&&z< -120)return "desert";
 return "forest";
}
// Keep the dry road visually flush; micro-relief comes from the bump map.
export function roadForgeProfile(u){ return 0; }
export const ROAD_GROUND_CLEARANCE = .02;
export function roadRowsPresent(index){
 const rows=new Set();
 for(let k=0;k<index.length;k+=3)rows.add(Math.floor(Math.min(index[k],index[k+1],index[k+2])/5));
 return rows;
}
export function contiguousRoadRuns(rowCount,present){
 const runs=[];
 for(let i=0;i<rowCount-1;i++){
  if(!present.has(i))continue;
  let end=i+1;while(end<rowCount-1&&present.has(end))end++;
  runs.push([i,end]);i=end-1;
 }
 return runs;
}
// Same source 512px albedo/bump generator, with a local deterministic RNG.
function makeMaterials(THREE,document){
 let seed=28931;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 function createMicroGrainTextures(terrKey) {
      const cfg = TERRITORIES[terrKey];
      const size = 512;

      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = size; diffCanvas.height = size;
      const ctx = diffCanvas.getContext('2d');

      const bumpCanvas = document.createElement('canvas');
      bumpCanvas.width = size; bumpCanvas.height = size;
      const bctx = bumpCanvas.getContext('2d');

      // Base Fill
      ctx.fillStyle = cfg.roadBase;
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#808080';
      bctx.fillRect(0, 0, size, size);

      // Soft Organic Patches (Clumps / Drifts / Moisture variation)
      for (let i = 0; i < 90; i++) {
        const x = random() * size;
        const y = random() * size;
        const r = 18 + random() * 52;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, i % 2 === 0 ? cfg.roadMid : cfg.rutDark);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();

        bctx.globalAlpha = 0.22;
        bctx.fillStyle = i % 2 === 0 ? '#b0b0b0' : '#505050';
        bctx.beginPath(); bctx.arc(x, y, r * 0.7, 0, Math.PI * 2); bctx.fill();
      }
      ctx.globalAlpha = 1;
      bctx.globalAlpha = 1;

      // Territory-Specific Surface Features
      if (terrKey === 'desert') {
        // Fine Wind-Rippled Sand Waves
        for (let y = 0; y < size; y += 14) {
          ctx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          bctx.strokeStyle = 'rgba(220, 220, 220, 0.35)';
          bctx.lineWidth = 4;
          bctx.beginPath();
          for (let x = 0; x <= size; x += 16) {
            const wy = y + Math.sin(x * 0.035 + y * 0.1) * 4;
            if (x === 0) { ctx.moveTo(x, wy); bctx.moveTo(x, wy); }
            else { ctx.lineTo(x, wy); bctx.lineTo(x, wy); }
          }
          ctx.stroke();
          bctx.stroke();
        }
      } else if (terrKey === 'winter') {
        // Sparkling Snow Crust & Subtle Packed Tire Tracks
        for (let i = 0; i < 220; i++) {
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.fillRect(random() * size, random() * size, 2, 2);
        }
      } else {
        // Forest Dirt: Tiny Cracks & Embedded Pebbles
        for (let i = 0; i < 65; i++) {
          const px = random() * size, py = random() * size;
          const pr = 2 + random() * 4.5;
          ctx.fillStyle = i % 3 === 0 ? '#8c8376' : '#4a3d31';
          ctx.beginPath(); ctx.ellipse(px, py, pr, pr * 0.75, random() * Math.PI, 0, Math.PI * 2); ctx.fill();
          bctx.fillStyle = '#e5e5e5';
          bctx.beginPath(); bctx.ellipse(px, py, pr, pr * 0.75, 0, 0, Math.PI * 2); bctx.fill();
        }
      }

      // 12,000 Individual Micro-Grains of Dirt / Snow / Sand!
      for (let i = 0; i < 12000; i++) {
        const gx = random() * size;
        const gy = random() * size;
        const gs = 1 + random() * 1.8;
        const bright = random() > 0.48;
        if (terrKey === 'forest') {
          ctx.fillStyle = bright ? 'rgba(176, 142, 102, 0.32)' : 'rgba(34, 20, 10, 0.36)';
        } else if (terrKey === 'winter') {
          ctx.fillStyle = bright ? 'rgba(255, 255, 255, 0.55)' : 'rgba(128, 160, 195, 0.28)';
        } else {
          ctx.fillStyle = bright ? 'rgba(255, 236, 190, 0.42)' : 'rgba(130, 82, 36, 0.34)';
        }
        ctx.fillRect(gx, gy, gs, gs);
        bctx.fillStyle = bright ? 'rgba(245,245,245,0.45)' : 'rgba(30,30,30,0.45)';
        bctx.fillRect(gx, gy, gs, gs);
      }

      const map = new THREE.CanvasTexture(diffCanvas);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.colorSpace = THREE.SRGBColorSpace;

      const bumpMap = new THREE.CanvasTexture(bumpCanvas);
      bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

      return { map, bumpMap };
    }
 return Object.fromEntries(Object.entries(TERRITORIES).map(([key,cfg])=>{
  const maps=createMicroGrainTextures(key);
  return [key,{road:new THREE.MeshStandardMaterial({...maps,bumpScale:.045,roughness:key==="winter"?.62:.88,metalness:.04,flatShading:true})}];
 }));
}
const lerp=(a,b,t)=>a+(b-a)*t;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function atlasTerrainSampler(world){
 const attr=world.terrainMesh.geometry.attributes.position,n=Math.round(Math.sqrt(attr.count)),step=world.WORLD_SIZE/(n-1);
 return (x,z)=>{
  const gx=(x+world.WORLD_SIZE/2)/step,gz=(z+world.WORLD_SIZE/2)/step;
  if(n*n!==attr.count||gx<0||gz<0||gx>n-1||gz>n-1)return world.getTerrainHeight(x,z);
  const i=Math.min(n-2,Math.floor(gx)),j=Math.min(n-2,Math.floor(gz)),u=gx-i,v=gz-j;
  const a=attr.getY(j*n+i),b=attr.getY(j*n+i+1),c=attr.getY((j+1)*n+i),d=attr.getY((j+1)*n+i+1);
  return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
 };
}
export function drapeRoadTriangles(g, worldSize, gridSide, height) {
  // Split only where a road triangle crosses a terrain grid edge or its diagonal.
  // Preserve interpolated UVs and bridge approach offsets while following the
  // actual piecewise-planar ground rather than bridging over its creases.
  const step = worldSize / (gridSide - 1), half = worldSize / 2;
  if (!Number.isInteger(gridSide) || gridSide < 2 || !(step > 0)) return g;
  const output = [];
  const point = i => {
    const x=g.pos[i*3], z=g.pos[i*3+2];
    return {x,z,offset:g.pos[i*3+1]-height(x,z),u:g.uv[i*2],v:g.uv[i*2+1]};
  };
  const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,
    offset:a.offset+(b.offset-a.offset)*t,u:a.u+(b.u-a.u)*t,v:a.v+(b.v-a.v)*t});
  const clip=(poly,signed)=>{
    const out=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],da=signed(a),db=signed(b);
      if(da>=0)out.push(a);
      if((da>0&&db<0)||(da<0&&db>0))out.push(mix(a,b,da/(da-db)));
    }
    return out;
  };
  const append=p=>{
    const i=g.pos.length/3;
    g.pos.push(p.x,height(p.x,p.z)+p.offset,p.z);g.uv.push(p.u,p.v);return i;
  };
  const area=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
  const cell=t=>Math.min(gridSide-2,Math.max(0,Math.floor((t+half)/step)));
  for(let i=0;i<g.idx.length;i+=3){
    const ids=g.idx.slice(i,i+3),poly=ids.map(point);
    const xs=poly.map(p=>p.x),zs=poly.map(p=>p.z);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    if(minX < -half || maxX > half || minZ < -half || maxZ > half){
      output.push(...ids);continue;
    }
    const ix0=cell(minX),ix1=cell(maxX),iz0=cell(minZ),iz1=cell(maxZ);
    if(ix0===ix1&&iz0===iz1){
      const d=-2*half+(ix0+iz0+1)*step;
      if(poly.every(p=>p.x+p.z<=d)||poly.every(p=>p.x+p.z>=d)){
        output.push(...ids);continue;
      }
    }
    for(let iz=iz0;iz<=iz1;iz++)for(let ix=ix0;ix<=ix1;ix++){
      const x=-half+ix*step,z=-half+iz*step;
      let part=clip(poly,p=>p.x-x);
      part=clip(part,p=>x+step-p.x);part=clip(part,p=>p.z-z);part=clip(part,p=>z+step-p.z);
      if(part.length<3)continue;
      for(const sign of [-1,1]){
        const piece=clip(part,p=>sign*(p.x+p.z-x-z-step));
        if(piece.length<3)continue;
        const triangles=[];
        for(let j=1;j<piece.length-1;j++)if(Math.abs(area(piece[0],piece[j],piece[j+1]))>1e-9)triangles.push(j);
        if(!triangles.length)continue;
        const mapped=piece.map(append);
        for(const j of triangles)output.push(mapped[0],mapped[j],mapped[j+1]);
      }
    }
  }
  g.idx=output;return g;
}
export function installRoadForgeTerrain(THREE,world,{document=globalThis.document,waterCrossings}={}){
 const mats=makeMaterials(THREE,document),height=atlasTerrainSampler(world),level=world.waterMesh.position.y;
 const group=new THREE.Group();group.name="roadforge-dry-land-roads";world.worldRoot.add(group);
 const floors=[],reports=[];
 const sockets=(waterCrossings?.reports??[]).filter(r=>r.status==="replaced"&&r.startPoint&&r.endPoint).flatMap(r=>[r.startPoint,r.endPoint]);
 const socketAt=p=>sockets.find(s=>distance(s,p)<.10);
 const segments=[],clearanceSections=[];
 function build(rows,label,halfWidth=3.2){
  if(rows.length<2)return false;
  const lengths=[0];for(let i=1;i<rows.length;i++)lengths.push(lengths.at(-1)+distance(rows[i],rows[i-1]));
  const total=lengths.at(-1);if(total<.01)return false;
  const first=socketAt(rows[0]),last=socketAt(rows.at(-1));
  const samples=[];
  for(let i=0;i<rows.length-1;i++){
   const a=rows[i],b=rows[i+1],len=distance(a,b),n=Math.max(1,Math.ceil(len/.55));
   if(len<.001)continue;
   for(let j=0;j<n;j++){const t=j/n;samples.push({x:lerp(a.x,b.x,t),z:lerp(a.z,b.z,t),d:lengths[i]+len*t});}
  }
  samples.push({...rows.at(-1),d:total});
  const geoByKey=new Map(),N=14;
  for(let i=0;i<samples.length-1;i++){
   const a=samples[i],b=samples[i+1],mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
   // No replacement dirt surface on open water. Existing modular bridges own it.
   if(height(mid.x,mid.z)<level-.03){reports.push({label,status:"unresolved-wet-road",x:mid.x,z:mid.z});continue;}
   const key=roadForgeTerritory(mid.x,mid.z,height(mid.x,mid.z));
   if(!geoByKey.has(key))geoByKey.set(key,{pos:[],uv:[],idx:[]});
   const g=geoByKey.get(key);
   const row=(p,j)=>{
    const before=samples[Math.max(0,j-1)],after=samples[Math.min(samples.length-1,j+1)];
    const len=distance(before,after)||1,nx=-(after.z-before.z)/len,nz=(after.x-before.x)/len;
    const blendA=first?Math.max(0,1-p.d/6):0,blendB=last?Math.max(0,1-(total-p.d)/6):0;
    const blend=Math.max(blendA,blendB),socket=blendA>=blendB?first:last;
    const width=lerp(halfWidth,2.16,blend);
    const base=g.pos.length/3;
    for(let k=0;k<=N;k++){
     const u=k/N*2-1,x=p.x+nx*u*width,z=p.z+nz*u*width;
     const ground=height(x,z);
     const localY=ground+ROAD_GROUND_CLEARANCE+roadForgeProfile(u);
     const y=blend>0?lerp(localY,socket.y+.034,blend):localY;
     g.pos.push(x,y,z);g.uv.push(k/N,p.d/4);
    }
    return {base,nx,nz,width,blend};
   };
   const ra=row(a,i),rb=row(b,i+1);
   for(let k=0;k<N;k++){
    const p=ra.base+k,q=rb.base+k;
    g.idx.push(p,p+1,q,p+1,q+1,q);
   }
   segments.push([a,b]);
   clearanceSections.push({a,b,halfWidth:Math.max(ra.width,rb.width)});
  }
  for(const [key,g] of geoByKey){
   if(!g.idx.length)continue;
   drapeRoadTriangles(g,world.WORLD_SIZE,Math.round(Math.sqrt(world.terrainMesh.geometry.attributes.position.count)),height);
   // A partially clipped source row can still be present in the route runs.
   // Reapply the protected sanctuary footprint to the rebuilt road triangles.
   const beforeClip=g.idx.length;
   g.idx=clipMoonSanctumRoadIndices(g.pos,g.idx);
   if(g.idx.length!==beforeClip)reports.push({label,status:"sanctuary-overlap-trimmed",triangles:(beforeClip-g.idx.length)/3});
   if(!g.idx.length)continue;
   const geo=new THREE.BufferGeometry();
   geo.setAttribute("position",new THREE.Float32BufferAttribute(g.pos,3));
   geo.setAttribute("uv",new THREE.Float32BufferAttribute(g.uv,2));geo.setIndex(g.idx);geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
   const mesh=new THREE.Mesh(geo,mats[key].road);mesh.name="roadforge-"+key+"-"+label;
   mesh.userData={role:"walkable-surface",ownerInstanceId:"atlas:roadforge",territory:key};
   mesh.receiveShadow=true;group.add(mesh);floors.push(mesh);
  }
  return geoByKey.size>0;
 }
 // Preserve the five-column original route data for survey/landscaping, but
 // remove its render and floor participation. New geometry is not a recolour.
 for(const [i,old] of world.compactedRoadSegments.entries()){
  const p=old.geometry.attributes.position,index=old.geometry.index;
  if(!index||p.count%5!==0)throw new Error("Unrecognized atlas road layout");
  const rows=Array.from({length:p.count/5},(_,i)=>({x:p.getX(i*5+2),y:p.getY(i*5+2),z:p.getZ(i*5+2)}));
  const runs=contiguousRoadRuns(rows.length,roadRowsPresent(index.array));
  for(const [start,end] of runs)build(rows.slice(start,end+1),"route-"+i+"-"+start);
  old.visible=false;old.userData.roadForgeReplaced=true;
  reports.push({route:i,status:"source-retired",runs:runs.length});
 }
 // Separately authored straight road boxes (MAP02) and the A09-A13
 // modular lanes on settlement landmarks. Match authored geometry, not colour:
 // leave houses, earth, temple masonry and town plazas alone.
 const nearRegional=(p)=>segments.some(([a,b])=>{
  const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)<2.6;
 });
 for(const landmark of world.landmarksGroup.children){
  const code=landmark.userData?.data?.code;if(!code||!landmark.visible)continue;
  const lanes=[];landmark.traverse(o=>{
   if(!o.isMesh||!o.visible||o.material!==world.MAT.sandstone)return;
   for(let a=o.parent;a&&a!==landmark;a=a.parent)if(!a.visible)return;
   const p=o.geometry?.parameters;
   if(p&&((p.width===4.4&&p.height===.35&&p.depth<=110)||(p.width===3.8&&p.height===.44&&p.depth===10.1)||(p.width===10.1&&p.height===.44&&p.depth===3.6)))lanes.push(o);
  });
  for(const old of lanes){
   const p=old.geometry.parameters;old.updateWorldMatrix(true,false);
   const alongX=p.width>p.depth,half=(alongX?p.width:p.depth)/2,halfWidth=(alongX?p.depth:p.width)/2;
   const point=t=>{const v=new THREE.Vector3(alongX?t:0,p.height/2,alongX?0:t).applyMatrix4(old.matrixWorld);return {x:v.x,y:v.y,z:v.z};};
   const n=Math.max(1,Math.ceil(half*2/.5));let run=[];
   for(let i=0;i<=n;i++){
    const q=point(-half+2*half*i/n);
    if(height(q.x,q.z)<level||nearRegional(q)){
     if(run.length>1)build(run,code+"-local",halfWidth);run=[];
    }else run.push(q);
   }
   if(run.length>1)build(run,code+"-local",halfWidth);
   old.visible=false;old.userData.roadForgeReplaced=true;reports.push({code,status:"legacy-lane-retired"});
  }
 }
 group.updateMatrixWorld(true);
 return {group,floors,reports,clearanceSections};
}
