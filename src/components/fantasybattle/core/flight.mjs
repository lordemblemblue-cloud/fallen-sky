// Bounded, frame-rate independent vertical movement; collision/support remain in the world.
export const FLIGHT_MAX_HEIGHT=8;
export const FLIGHT_ASCENT_SPEED=4.2;
export const FLIGHT_DESCENT_SPEED=3.5;
export const FLIGHT_TAKEOFF_SPEED=5.5;
export function advanceFlightVertical(velocity,keys,landing,dt){
 const delta=Math.min(.1,Math.max(0,Number.isFinite(dt)?dt:0));
 const target=landing?-FLIGHT_DESCENT_SPEED:(Number(!!keys.ascend)-Number(!!keys.descend))*(keys.descend&&!keys.ascend?FLIGHT_DESCENT_SPEED:FLIGHT_ASCENT_SPEED);
 const next=velocity+(target-velocity)*(1-Math.exp(-5*delta));
 return Math.abs(next)<.015&&target===0?0:next;
}
export function limitFlightHeight(y,velocity,terrainHeight){
 const ceiling=terrainHeight+FLIGHT_MAX_HEIGHT;
 return y>ceiling?{y:ceiling,velocity:Math.min(0,velocity)}:{y,velocity};
}
