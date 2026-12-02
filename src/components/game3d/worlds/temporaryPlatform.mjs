// Retained 24 m fallback scene for rollback and renderer recovery.
// Normal Play now starts in the streamed Fallen Sky world.
import { createFallenSkyModularWorld } from './fallenSkyModularWorld.mjs';

export const FALLEN_SKY_PLATFORM_MODE=false;
export const PLATFORM_REGION='temporary-platform';
export const PLATFORM_SIZE=24;
export const PLATFORM_EDGE=PLATFORM_SIZE/2-.8;
export const isPlatformRegion=region=>region===PLATFORM_REGION;
export function clampPlatformPosition(x,z){
 const clamp=v=>Math.max(-PLATFORM_EDGE,Math.min(PLATFORM_EDGE,Number.isFinite(v)?v:0));
 return {x:clamp(x),z:clamp(z)};
}
export function insidePlatform(x,z){return Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=PLATFORM_EDGE&&Math.abs(z)<=PLATFORM_EDGE;}
export function createTemporaryPlatform(THREE,scene){
 const map=createFallenSkyModularWorld(THREE);
 scene.add(map);
 map.updateMatrixWorld(true);
 return map;
}
