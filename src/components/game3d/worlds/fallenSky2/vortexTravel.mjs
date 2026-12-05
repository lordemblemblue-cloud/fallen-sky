// Source sand-pit suction (scaled to the existing 2x atlas patch) and water current.
import {ATLAS_SAND_EXIT,ATLAS_SEA_RETURN,orbitYawFacing} from '../fallenSkyAtlas/vortex/atlasDungeonExits.mjs';
export const FS2_OVERWORLD='fallen-sky-world';
export const FS2_SAND='fallen-sky-2-sand-cavern';
export const FS2_WATER='fallen-sky-2-water-grotto';
export const FS2_PORTALS=Object.freeze({
  [FS2_SAND]:Object.freeze({x:716.6666666667,z:-316.6666666667,radius:16.4,throat:1.848,returnX:696.6666666667,returnZ:-316.6666666667}),
  [FS2_WATER]:Object.freeze({x:915,z:165,radius:8.8,throat:1.05,returnX:899,returnZ:165}),
});
export const isFS2Dungeon=region=>region===FS2_SAND||region===FS2_WATER;
// Back to the overworld. On the owner's atlas (the play world): out of the Sand-Fall Cavern at the opening by the
// desert sand pit, facing the desert; out of the Whirlpool Grotto into the sea, away from the whirlpool, under water
// (`surfacing`: GameWorld3D lets the player rise to the surface and swim to the beach). `atlas: false` is the
// Fallen Sky 2 candidate map (?fallenSkyMap=fs2) with its own portals. `yaw` is the orbit camera's yaw.
export const fs2ReturnLanding=(region,{atlas=true}={})=>{
  if(atlas&&region===FS2_SAND){
    const e=ATLAS_SAND_EXIT;
    return {x:e.x,z:e.z,y:0,yaw:orbitYawFacing(e.x,e.z,2*e.x-e.openingX,2*e.z-e.openingZ),exit:'sand-opening'};
  }
  if(atlas&&region===FS2_WATER){
    const s=ATLAS_SEA_RETURN;
    return {x:s.x,z:s.z,y:-.35,yaw:orbitYawFacing(s.x,s.z,s.faceX,s.faceZ),surfacing:{depth:s.depth,seconds:s.riseSeconds},exit:'sea'};
  }
  const p=FS2_PORTALS[region];return p?{x:p.returnX,z:p.returnZ,y:region===FS2_WATER?-.35:0,yaw:0}:null;
};
// Into the dungeons: the pages' own drop points (the grotto's maelstrom at (0, 148), the cavern's sinkhole at
// (0, 56)), facing into the cavern. GameWorld3D drops the player from there (fs2Dungeon.entry).
export const fs2EntryLanding=region=>region===FS2_SAND?{x:0,z:56,y:19.5,yaw:Math.PI}:region===FS2_WATER?{x:0,z:148,y:22,yaw:Math.PI}:null;
export function fs2TravelAllowed(from,target,source){
  return (from===FS2_OVERWORLD&&isFS2Dungeon(target)&&source==='fallen-sky-2-capture')||
    (isFS2Dungeon(from)&&target===FS2_OVERWORLD&&['fallen-sky-2-exit','fallen-sky-2-recovery','death-respawn'].includes(source));
}
// Compute a displacement, not an independent actor/controller. Aerial players are excluded.
export function stepFS2Vortex(position,dt,{groundAt,waterAt,blocked=false}={}){
  if(blocked||![position?.x,position?.y,position?.z,dt].every(Number.isFinite)||dt<=0)return null;
  dt=Math.min(dt,.1);
  for(const [target,p] of Object.entries(FS2_PORTALS)){
    const dx=position.x-p.x,dz=position.z-p.z,r=Math.hypot(dx,dz);
    if(r>=p.radius)continue;
    const sand=target===FS2_SAND;
    const surface=sand?groundAt?.(position.x,position.z):waterAt?.(position.x,position.z);
    if(!Number.isFinite(surface)||Math.abs(position.y-surface)>(sand?1.3:1.8))continue;
    if(r<=p.throat)return {target,captured:true,dx:0,dz:0};
    const slope=1-r/p.radius, nx=dx/r,nz=dz/r;
    const radial=sand?.65*(.35+slope*1.15)*2:1.8*(.35+slope*1.3);
    const swirl=(sand?1.35:2.2)*.24*(.4+slope)*r*.25;
    const distance=Math.min(r,radial*dt);
    return {target,captured:false,dx:(-nx*distance-nz*swirl*dt),dz:(-nz*distance+nx*swirl*dt)};
  }
  return null;
}
