// MAP37 only. World units are metres. Preserve the owner's 110 x 95 m town.
export const SIROCCO_TOWN = Object.freeze({ x: 660, z: -280, halfWidth: 55, halfDepth: 47.5 });
export const SIROCCO_VORTEX = Object.freeze({ x: 755, z: -420 });
export const SIROCCO_DRAGON = Object.freeze({ x: 465, z: -420 });
export function townEdgeDistance(x, z) {
  return Math.hypot(Math.max(0, Math.abs(x-SIROCCO_TOWN.x)-SIROCCO_TOWN.halfWidth), Math.max(0, Math.abs(z-SIROCCO_TOWN.z)-SIROCCO_TOWN.halfDepth));
}
export function createSiroccoGrade(rawHeightAt) {
  const {x,z,halfWidth,halfDepth}=SIROCCO_TOWN;
  const samples=[-1,1].flatMap(dx=>[-1,1].map(dz=>rawHeightAt(x+dx*halfWidth,z+dz*halfDepth))).sort((a,b)=>a-b);
  const elevation=(samples[1]+samples[2])/2;
  if(!Number.isFinite(elevation)) throw new Error("Invalid MAP37 grade");
  return (px,pz) => {
    const d=townEdgeDistance(px,pz), raw=rawHeightAt(px,pz);
    // Two terrain grid cells of flat padding prevent interpolated mesh triangles
    // from entering the town; smoothly feather out over the next 48 m.
    if(d<=17)return elevation;
    if(d>=65)return raw;
    const t=(d-17)/48, w=t*t*(3-2*t);
    return elevation+(raw-elevation)*w;
  };
}
