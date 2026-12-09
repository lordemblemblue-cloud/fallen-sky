// Meter-space collision proxies in the cape's chest-aligned frame. Negative Z is rearward.
export function projectCapeBehindSpheres(x,y,z,spheres,count,padding=0) {
  let rear=z;
  for(let i=0;i<count*4;i+=4){
    const dx=x-spheres[i],dy=y-spheres[i+1],r=spheres[i+3]+Math.max(0,padding);
    const d2=dx*dx+dy*dy;
    if(d2<r*r) rear=Math.min(rear,spheres[i+2]-Math.sqrt(r*r-d2));
  }
  return rear;
}

export function appendCapeSphereSpan(out,count,ax,ay,az,bx,by,bz,radius) {
  const length=Math.hypot(bx-ax,by-ay,bz-az);
  const segments=Math.max(1,Math.min(8,Math.ceil(length/(radius*.65))));
  // Inflate the sampled spheres by half the interval so their union covers the swept capsule.
  const r=radius+length/(2*segments);
  for(let j=0;j<=segments;j++){
    if(count*4+3>=out.length)throw new RangeError('Cape collision sphere capacity exceeded');
    const t=j/segments,i=count++*4;
    out[i]=ax+(bx-ax)*t;out[i+1]=ay+(by-ay)*t;out[i+2]=az+(bz-az)*t;out[i+3]=r;
  }
  return count;
}

// Frame-rate-independent, bounded response to avatar-local motion.
export function stepCapeMotion(state,dt,vx,vy,vz,turn,reset=false) {
  if(reset){state.x=state.y=state.z=state.turn=0;return state;}
  const alpha=1-Math.exp(-8*Math.max(0,Math.min(.1,dt)));
  const limit=(v,n)=>Math.max(-n,Math.min(n,Number.isFinite(v)?v:0));
  state.x+=(limit(vx,12)-state.x)*alpha;
  state.y+=(limit(vy,10)-state.y)*alpha;
  state.z+=(limit(vz,12)-state.z)*alpha;
  state.turn+=(limit(turn,6)-state.turn)*alpha;
  return state;
}
// Meter-space collar origin above the live shoulder plane, near neck base.
export function capeShoulderAnchorY(shoulderY,neckY) {
  if(!Number.isFinite(neckY))return shoulderY+.065;
  return Math.max(shoulderY+.055,Math.min(shoulderY+.13,neckY-.035));
}
