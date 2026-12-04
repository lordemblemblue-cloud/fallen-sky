// Isolated landscaping candidate for issue #680. Not mounted in production.
// Inputs must be measured from the current atlas after terrain-owner coordination.
// Never change road meshes, protected sites, story state or existing collision here.
// Biome selection and shape locations are explicit caller inputs, not guessed.
function smooth01(v){const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t);}

function segmentDistance(x,z,a,b){const dx=b.x-a.x,dz=b.z-a.z;const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a.x-t*dx,z-a.z-t*dz);}

export function readAtlasRoadSections(roads){
  const sections=[];
  for(const mesh of roads){
    const p=mesh.geometry?.attributes?.position;
    if(!p || p.count<10 || p.count%5!==0) throw new Error("Expected five vertices per atlas road row");
    mesh.updateWorldMatrix?.(true,false);
    const m=mesh.matrixWorld?.elements;
    const worldPoint=i=>{const x=p.getX(i),y=p.getY(i),z=p.getZ(i);return m?{x:m[0]*x+m[4]*y+m[8]*z+m[12],z:m[2]*x+m[6]*y+m[10]*z+m[14]}:{x,z};};
    let previous=null;
    for(let i=0;i<p.count;i+=5){
      const center=worldPoint(i+2);
      let radius=0;for(let k=0;k<5;k++){const v=worldPoint(i+k);radius=Math.max(radius,Math.hypot(v.x-center.x,v.z-center.z));}
      if(previous)sections.push({a:previous.center,b:center,halfWidth:Math.max(previous.radius,radius)});
      previous={center,radius};
    }
  }
  if(!sections.length)throw new Error("Road guard requires actual road sections");
  return sections;
}

function distanceToArea(x,z,a){
  if(a.kind==="circle")return Math.hypot(x-a.x,z-a.z)-a.radius;
  if(a.kind==="rect"){const dx=Math.abs(x-a.x)-a.halfWidth,dz=Math.abs(z-a.z)-a.halfDepth;return Math.hypot(Math.max(dx,0),Math.max(dz,0))+Math.min(Math.max(dx,dz),0);}
  throw new Error("Unknown protected area kind");
}

export function createLandscapeGuard({roadSections,protectedAreas=[],terrainCellSize,roadClearance=4,feather=16}){
  if(!Array.isArray(roadSections)||!roadSections.length||!Number.isFinite(terrainCellSize)||terrainCellSize<=0||!Number.isFinite(feather)||feather<=0||!Number.isFinite(roadClearance)||roadClearance<0)throw new Error("Missing measured roads or terrain resolution");
  for(const s of roadSections)if(![s.a?.x,s.a?.z,s.b?.x,s.b?.z,s.halfWidth].every(Number.isFinite)||s.halfWidth<0)throw new Error("Invalid road section");
  for(const a of protectedAreas)if(![a.x,a.z].every(Number.isFinite)||!(a.kind==="circle"&&Number.isFinite(a.radius)&&a.radius>=0||a.kind==="rect"&&[a.halfWidth,a.halfDepth].every(v=>Number.isFinite(v)&&v>=0)))throw new Error("Invalid protected area");
  const diagonal=Math.SQRT2*terrainCellSize;
  function edgeDistance(x,z){let d=Infinity;for(const s of roadSections)d=Math.min(d,segmentDistance(x,z,s.a,s.b)-s.halfWidth-roadClearance);for(const a of protectedAreas)d=Math.min(d,distanceToArea(x,z,a));return d;}
  return Object.freeze({
    terrainWeight(x,z){if(!Number.isFinite(x)||!Number.isFinite(z))return 0;return smooth01((edgeDistance(x,z)-diagonal)/feather);},
    allowsProp(x,z,radius=0){return Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(radius)&&radius>=0&&edgeDistance(x,z)>radius;}
  });
}

export function crescentDune(x,z,{x:cx,z:cz,rotation=0,radius,halfAngle=1.3,relief,windwardWidth,slipWidth}){
  if(![x,z,cx,cz,rotation,radius,halfAngle,relief,windwardWidth,slipWidth].every(Number.isFinite)||radius<=0||halfAngle<=0||halfAngle>Math.PI||relief<0||windwardWidth<=0||slipWidth<=0)throw new Error("Invalid dune shape");
  const dx=x-cx,dz=z-cz,c=Math.cos(rotation),s=Math.sin(rotation);
  const u=c*dx+s*dz,v=-s*dx+c*dz,r=Math.hypot(u,v),a=Math.abs(Math.atan2(u,v));
  if(a>=halfAngle||r===0)return 0;
  const offset=r-radius,width=offset>=0?windwardWidth:slipWidth;
  const profile=1-smooth01(Math.abs(offset)/width);
  return relief*profile*(1-smooth01(a/halfAngle));
}

export function woodlandMound(x,z,{x:cx,z:cz,radius,relief}){
  if(![x,z,cx,cz,radius,relief].every(Number.isFinite)||radius<=0||relief<0)throw new Error("Invalid mound shape");
  return relief*(1-smooth01(Math.hypot(x-cx,z-cz)/radius));
}

export function landscapeDelta(x,z,{guard,biomeAt,dunes=[],mounds=[]}){
  const weight=guard.terrainWeight(x,z);if(weight===0)return 0;
  const biome=biomeAt(x,z);
  const forms=biome==="desert"?dunes:biome==="woodland"?mounds:[];
  const shape=biome==="desert"?crescentDune:woodlandMound;
  let height=0;for(const f of forms)height=Math.max(height,shape(x,z,f));
  return weight*height;
}
// Exact source-builder identifiers and FloraForge species IDs; no demo UI imported.
export const LANDSCAPE_SOURCE_PALETTE = {
  "woodland": {
    "trees": [
      "buildGrasslandSumieOak",
      "buildGrasslandSumieSakura"
    ],
    "plants": [
      5,
      7,
      8,
      9,
      10,
      11
    ]
  },
  "town": {
    "trees": [
      "buildGrasslandSumieOak",
      "buildGrasslandSumieSakura"
    ],
    "plants": [
      0,
      3,
      4,
      6,
      12,
      13
    ]
  },
  "desert": {
    "trees": [
      "buildDesertDeadSnag",
      "buildDesertScrubAcacia"
    ],
    "plants": [
      14
    ]
  },
  "snow": {
    "trees": [
      "buildWinterTreeSnowman",
      "buildWinterDustedPine"
    ],
    "plants": []
  },
  "oasis": {
    "trees": [
      "buildGrasslandSumieOak",
      "buildDesertScrubAcacia"
    ],
    "plants": [
      7,
      9,
      11,
      12,
      14
    ]
  }
};

// Spatially indexed road footprint, with caller-supplied object radius.
export function makeRoadClearanceGuard(sections,cellSize=64){
 const bins=new Map(), key=(x,z)=>x+","+z;
 for(const s of sections){
  const {a,b,halfWidth:w}=s;
  if(![a.x,a.z,b.x,b.z,w].every(Number.isFinite)||w<0)continue;
  for(let z=Math.floor((Math.min(a.z,b.z)-w)/cellSize);z<=Math.floor((Math.max(a.z,b.z)+w)/cellSize);z++)
   for(let x=Math.floor((Math.min(a.x,b.x)-w)/cellSize);x<=Math.floor((Math.max(a.x,b.x)+w)/cellSize);x++){
    const k=key(x,z);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(s);
   }
 }
 return (x,z,radius=0)=>{
  if(![x,z,radius].every(Number.isFinite)||radius<0)return true;
  for(let iz=Math.floor((z-radius)/cellSize);iz<=Math.floor((z+radius)/cellSize);iz++)
   for(let ix=Math.floor((x-radius)/cellSize);ix<=Math.floor((x+radius)/cellSize);ix++)
    for(const {a,b,halfWidth:w} of bins.get(key(ix,iz))||[]){
     const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
     if(Math.hypot(x-a.x-t*dx,z-a.z-t*dz)<=w+radius)return true;
    }
  return false;
 };
}
