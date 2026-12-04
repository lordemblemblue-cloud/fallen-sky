// Owner MAP03 foundation: the sanctuary is a grounded structure, not a floating island.
// The plateau includes its 34m slab, outer stairs and obelisks (~44m radius)
// plus a full grid-cell diagonal (11.79m) so terrain triangles cannot intrude.
export const MOON_FOUNDATION = Object.freeze({ x:-75, z:-330, plateauRadius:56, feather:32, roadClearRadius:34, slabLift:0.04 });

export function createMoonSanctumFoundation(rawHeightAt) {
  const {x,z,plateauRadius,feather}=MOON_FOUNDATION;
  const elevation=rawHeightAt(x,z);
  if(!Number.isFinite(elevation)) throw new Error("Invalid MAP03 foundation elevation");
  function heightAt(px,pz,rawHeight=rawHeightAt(px,pz)) {
    const d=Math.hypot(px-x,pz-z);
    if(d<=plateauRadius)return elevation;
    if(d>=plateauRadius+feather)return rawHeight;
    const t=(d-plateauRadius)/feather;
    const w=t*t*(3-2*t);
    return elevation+(rawHeight-elevation)*w;
  }
  return Object.freeze({elevation,heightAt});
}

// Remove entire overlapping road triangles, including those crossing the
// circular platform without having a vertex inside. Native flat terrain
// still supports the player between the road end and platform entrance.
export function clipMoonSanctumRoadIndices(positions,indices) {
  const {x,z,roadClearRadius:r}=MOON_FOUNDATION;
  const r2=r*r, result=[];
  const cross=(ax,az,bx,bz)=>ax*bz-az*bx;
  function segmentDistance2(ax,az,bx,bz) {
    const dx=bx-ax,dz=bz-az,dd=dx*dx+dz*dz;
    const t=dd?Math.max(0,Math.min(1,-(ax*dx+az*dz)/dd)):0;
    return (ax+t*dx)**2+(az+t*dz)**2;
  }
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const ax=positions[a]-x,az=positions[a+2]-z;
    const bx=positions[b]-x,bz=positions[b+2]-z;
    const cx=positions[c]-x,cz=positions[c+2]-z;
    const u=cross(ax,az,bx,bz),v=cross(bx,bz,cx,cz),w=cross(cx,cz,ax,az);
    const area=cross(bx-ax,bz-az,cx-ax,cz-az);
    const inside=Math.abs(area)>1e-9&&((u>=0&&v>=0&&w>=0)||(u<=0&&v<=0&&w<=0));
    if(inside||segmentDistance2(ax,az,bx,bz)<=r2||segmentDistance2(bx,bz,cx,cz)<=r2||segmentDistance2(cx,cz,ax,az)<=r2)continue;
    result.push(indices[i],indices[i+1],indices[i+2]);
  }
  return result;
}
