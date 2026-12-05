// Harness stand-in for three-mesh-bvh: plain three.js raycasts (slower, same answers).
import * as THREE from 'three';
export class MeshBVH { constructor() {} }
export const acceleratedRaycast = THREE.Mesh.prototype.raycast;
export const computeBoundsTree = function () {};
export const disposeBoundsTree = function () {};
