// Temporary staging world now uses the owner's A01–A37 modular map as its ground.
// Keep platform mode enabled while the story route, spawn and opening-region gates remain under review.
import { createFallenSkyModularWorld } from './fallenSkyModularWorld.mjs';

export const FALLEN_SKY_PLATFORM_MODE=true;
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
