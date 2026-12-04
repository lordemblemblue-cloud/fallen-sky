// Isolated MAP38 owner correction candidate. Wire through the atlas importer/runtime before use.
export const FROSTGATE_FOUNDATION = Object.freeze({"x":-520,"z":730,"halfWidth":57.5,"halfDepth":50,"gridStep":8.333333333333334,"feather":72});
export const SNOW_UPDRAFT_SITE = Object.freeze({"x":256,"z":943,"targetDistance":804.672,"baseClearance":22,"worldLimit":980});

export function createFrostgateTerrainGrade(rawHeightAt) {
  const {x,z,halfWidth,halfDepth,gridStep,feather}=FROSTGATE_FOUNDATION;
  const corners=[-1,1].flatMap(dx=>[-1,1].map(dz=>rawHeightAt(x+dx*halfWidth,z+dz*halfDepth))).sort((a,b)=>a-b);
  if(!corners.every(Number.isFinite)) throw new Error("Invalid MAP38 foundation survey");
  const elevation=(corners[1]+corners[2])/2;
  const plateauPadding=2*gridStep;
  const heightAt=(px,pz,rawHeight=rawHeightAt(px,pz))=>{
    const dx=Math.max(0,Math.abs(px-x)-halfWidth-plateauPadding);
    const dz=Math.max(0,Math.abs(pz-z)-halfDepth-plateauPadding);
    const d=Math.hypot(dx,dz);
    if(d===0)return elevation;
    if(d>=feather)return rawHeight;
    const t=d/feather,w=t*t*(3-2*t);
    return elevation+(rawHeight-elevation)*w;
  };
  return Object.freeze({elevation,plateauPadding,heightAt});
}

export function inspectSnowUpdraftSite(heightAt,isSnowGround) {
  const {x,z,targetDistance,baseClearance,worldLimit}=SNOW_UPDRAFT_SITE;
  let min=Infinity,max=-Infinity,snow=true;
  for(let ring=0;ring<=4;ring++){
    const radius=baseClearance*ring/4;
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16,px=x+radius*Math.cos(a),pz=z+radius*Math.sin(a),h=heightAt(px,pz);
      if(!Number.isFinite(h)||!isSnowGround(px,pz,h))snow=false;
      min=Math.min(min,h);max=Math.max(max,h);
    }
  }
  const distance=Math.hypot(x-FROSTGATE_FOUNDATION.x,z-FROSTGATE_FOUNDATION.z);
  const insideBounds=Math.abs(x)+baseClearance<=worldLimit&&Math.abs(z)+baseClearance<=worldLimit;
  return {x,z,y:heightAt(x,z),distance,distanceError:Math.abs(distance-targetDistance),min,max,snow,insideBounds,valid:snow&&insideBounds&&Math.abs(distance-targetDistance)<=1};
}

export function excludeFrostgateBackdrop(ground,townGrounds) {
  if(!ground)return townGrounds;
  ground.visible=false;
  if(ground.userData)delete ground.userData.role;
  return townGrounds.filter(item=>item!==ground);
}
