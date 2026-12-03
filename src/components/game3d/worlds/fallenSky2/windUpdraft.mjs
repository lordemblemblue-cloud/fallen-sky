// Environmental wind lift: independent of the downward dungeon captures.
// Provisional tuning; existing geometry and player glide solver own the scene.
export const FS2_WIND = Object.freeze({oceanX:860,oceanZ:165,speed:12,accel:8,clearance:5,entryHeight:4});
export function selectFS2Updraft(position, vortices, activeId=null) {
  if (![position?.x,position?.y,position?.z].every(Number.isFinite)) return null;
  for(const v of vortices){
    if(![v.x,v.y,v.z,v.baseRadius,v.topRadius,v.height,v.capY].every(Number.isFinite))continue;
    const active=activeId===v.id;
    if(activeId!==null&&!active)continue;
    const t=Math.max(0,Math.min(1,(position.y-v.y)/v.height));
    const radius=active?v.baseRadius+(v.topRadius-v.baseRadius)*t:v.baseRadius;
    if(Math.hypot(position.x-v.x,position.z-v.z)>radius)continue;
    if(position.y<v.y-3 || position.y>=v.capY-.05)continue;
    if(!active&&position.y>v.y+FS2_WIND.entryHeight)continue;
    return {id:v.id,capY:v.capY,startY:Math.max(position.y,v.y),speed:FS2_WIND.speed,accel:FS2_WIND.accel};
  }
  return null;
}
