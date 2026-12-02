// Pure, Z-up local campaign traversal. No renderer, DOM, network, or global state.
// This is a grounded/crouched movement adapter, not a replacement for Duelist combat physics.
// AABB side collision is conservative: player footprint is a square enclosing the capsule.
export const WALK_PROFILE = Object.freeze({radius:0.32,height:1.78,maxStep:0.28,maxDrop:0.30});
export const CROUCH_PROFILE = Object.freeze({radius:0.30,height:1.30,maxStep:0.28,maxDrop:0.30});
export const BIKE_PROFILE = Object.freeze({radius:0.62,height:1.65,maxStep:0.25,maxDrop:0.25});
const EPS=1e-5;
const finite3 = p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const validBox = c=>c&&['minX','maxX','minY','maxY','minZ','maxZ'].every(k=>Number.isFinite(c[k]))&&c.minX<=c.maxX&&c.minY<=c.maxY&&c.minZ<=c.maxZ;
const overlaps=(c,x,y,r)=>x+r>c.minX+EPS&&x-r<c.maxX-EPS&&y+r>c.minY+EPS&&y-r<c.maxY-EPS;
const contains=(c,x,y)=>x>=c.minX-EPS&&x<=c.maxX+EPS&&y>=c.minY-EPS&&y<=c.maxY+EPS;
export function verticalSpan(c,x,y){
 if(!c.slope)return [c.minZ,c.maxZ];
 const a=c.slope, v=a.axis==='x'?x:y;
 const t=Math.max(0,Math.min(1,(v-a.start)/(a.end-a.start)));
 const top=a.topStart+(a.topEnd-a.topStart)*t;
 return [top-a.thickness,top];
}
export function createTraversal(colliders,cellSize=8){
 if(!Array.isArray(colliders)||!Number.isFinite(cellSize)||cellSize<1)throw new TypeError('invalid collision input');
 // The geometry owns active flags and moving elevator spans. Horizontal extents remain stable.
 const grid=new Map();
 for(const c of colliders){
  if(!validBox(c))throw new TypeError('invalid authored solid: '+c?.name);
  if(c.slope&&(!['x','y'].includes(c.slope.axis)||!Number.isFinite(c.slope.start)||!Number.isFinite(c.slope.end)||c.slope.end<=c.slope.start||!Number.isFinite(c.slope.topStart)||!Number.isFinite(c.slope.topEnd)||!Number.isFinite(c.slope.thickness)||c.slope.thickness<=0))throw new TypeError('invalid slope');
  for(let i=Math.floor(c.minX/cellSize);i<=Math.floor(c.maxX/cellSize);i++)for(let j=Math.floor(c.minY/cellSize);j<=Math.floor(c.maxY/cellSize);j++){
   const k=i+':'+j;let bucket=grid.get(k);if(!bucket){bucket=[];grid.set(k,bucket)}bucket.push(c);
  }
 }
 const nearby=(x,y,r)=>{
  const found=new Set();
  for(let i=Math.floor((x-r)/cellSize);i<=Math.floor((x+r)/cellSize);i++)for(let j=Math.floor((y-r)/cellSize);j<=Math.floor((y+r)/cellSize);j++){
   for(const c of grid.get(i+':'+j)||[])if(c.active!==false)found.add(c);
  }
  return found;
 };
 function clearAt(position,profile=WALK_PROFILE,ignoreIds=[]){
  if(!finite3(position))return false;
  const [x,y,z]=position;
  for(const c of nearby(x,y,profile.radius)){
   if(ignoreIds.includes(c.id)||!overlaps(c,x,y,profile.radius))continue;
   // Evaluate slope at closest point to footprint center. The grounded support itself
   // is sampled at the center; the floor may rise inside the conservative footprint.
   const sx=Math.max(c.minX,Math.min(c.maxX,x)),sy=Math.max(c.minY,Math.min(c.maxY,y));
   const [bottom,top]=verticalSpan(c,sx,sy);
   if(top>z+EPS&&bottom<z+profile.height-EPS)return false;
  }
  return true;
 }
 function supportAt(x,y,z,profile=WALK_PROFILE){
  let best=null;
  const candidates=nearby(x,y,profile.radius);
  // Require a surface under the centre. In particular, a foot over the edge
  // of a deck cannot hover there merely because the capsule touches its side.
  for(const c of candidates){
   if(!contains(c,x,y))continue;
   const [,top]=verticalSpan(c,x,y);
   if(top>z+profile.maxStep+EPS||top<z-profile.maxDrop-EPS)continue;
   if(best===null||top>best.z)best={z:top,id:c.id??null,name:c.name??null};
  }
  // A flat stair riser meets the capsule before its centre reaches the tread.
  // Raise over reachable adjoining treads, not vertical walls or unsupported gaps.
  if(best)for(const c of candidates){
   if(c.slope||!overlaps(c,x,y,profile.radius))continue;
   const top=c.maxZ;
   if(top<=z+profile.maxStep+EPS&&top>=z-profile.maxDrop-EPS&&top>best.z)
    best={z:top,id:c.id??null,name:c.name??null};
  }
  return best;
 }
 function attempt(from,x,y,profile){
  const support=supportAt(x,y,from[2],profile);
  if(!support)return null;
  const next=[x,y,support.z];
  // Test destination at new foot height, plus upward head clearance at the old position.
  if(!clearAt(next,profile))return null;
  if(next[2]>from[2]+EPS&&!clearAt([from[0],from[1],next[2]],profile))return null;
  return next;
 }
 function moveGrounded(position,dx,dy,profile=WALK_PROFILE){
  if(!finite3(position)||!Number.isFinite(dx)||!Number.isFinite(dy))throw new TypeError('invalid movement');
  // Bound work per simulation tick; a host must subdivide large deltas instead of teleporting.
  const length=Math.hypot(dx,dy);
  if(length>4)return {position:[...position],blocked:true,reason:'delta-too-large'};
  let pos=[...position],blocked=false;
  const count=Math.max(1,Math.ceil(length/0.10));
  for(let i=0;i<count;i++){
   const x=pos[0]+dx/count,y=pos[1]+dy/count;
   const both=attempt(pos,x,y,profile);
   if(both){pos=both;continue}
   blocked=true;
   // Slide along walls, but never cross an unsupported gap or a closed gate.
   const a=dx?attempt(pos,x,pos[1],profile):null;if(a)pos=a;
   const b=dy?attempt(pos,pos[0],y,profile):null;if(b)pos=b;
  }
  return {position:pos,blocked,support:supportAt(...pos,profile)};
 }
 // Only a rider actually standing inside the cabin moves with it. A blocked rider must
 // halt the elevator at the host level; the caller must not commit cabin movement first.
 function elevatorRider(position,oldFloor,newFloor,profile=WALK_PROFILE){
  if(!finite3(position)||!Number.isFinite(oldFloor)||!Number.isFinite(newFloor))return null;
  const [x,y,z]=position,r=profile.radius;
  if(x<32.25+r||x>35.75-r||y<60.14+r||y>63.86-r||Math.abs(z-oldFloor)>0.09)return null;
  const next=[x,y,newFloor];
  return clearAt(next,profile,['elevatorFloor','elevatorRoof','elevatorNorth','elevatorSouth'])?next:null;
 }
 return {clearAt,supportAt,moveGrounded,elevatorRider};
}
export const PURSUIT_CORRIDORS=Object.freeze([
 [96,118,-44,-30],[118,198,-42,-32],[198,320,-44,-30],
 [306,322,-30,78],[322,398,64,78],[398,440,55,91]
].map(Object.freeze));
// The route is a union of road rectangles, not the whole background ground mesh.
// Check the complete footprint, including seams at intersections.
export function insidePursuitRoute(x,y,radius=BIKE_PROFILE.radius){
 if(![x,y,radius].every(Number.isFinite)||radius<0)return false;
 for(const ox of [-radius,0,radius])for(const oy of [-radius,0,radius]){
  if(!PURSUIT_CORRIDORS.some(([x0,x1,y0,y1])=>x+ox>=x0-EPS&&x+ox<=x1+EPS&&y+oy>=y0-EPS&&y+oy<=y1+EPS))return false;
 }
 return true;
}
export function moveBike(traversal,position,dx,dy){
 if(!finite3(position)||![dx,dy].every(Number.isFinite)||Math.hypot(dx,dy)>4||!insidePursuitRoute(position[0],position[1]))return {position,blocked:true,reason:'invalid-bike-step'};
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/0.1));let pos=[...position];
 for(let i=0;i<n;i++){
  const result=traversal.moveGrounded(pos,dx/n,dy/n,BIKE_PROFILE);
  if(result.blocked||!insidePursuitRoute(result.position[0],result.position[1]))return {position:pos,blocked:true,reason:'route-or-obstacle'};
  pos=result.position;
 }
 return {position:pos,blocked:false};
}
