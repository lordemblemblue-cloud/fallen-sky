import * as THREE from 'three';

export const DEMOS = Object.freeze([
  { id: 'demo-courtyard', title: 'Courtyard test', kind: 'demo', variant: 'courtyard' },
  { id: 'demo-stacked', title: 'Verticality test', kind: 'demo', variant: 'stacked' },
  { id: 'demo-bridge', title: 'Bridge test', kind: 'demo', variant: 'bridge' },
]);

export const MAX_MAP_BYTES = 100 * 1024 * 1024;

// The lab accepts self-contained, user-authored GLB (glTF 2.0). Never
// fetch external URLs included in a local file; textures must be embedded.
export function validateGlb(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 20 || buffer.byteLength > MAX_MAP_BYTES)
    throw new Error('Map must be a GLB file under 100 MB.');
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== buffer.byteLength)
    throw new Error('Invalid glTF 2.0 binary header.');
  const length = view.getUint32(12, true);
  if (!length || length + 20 > buffer.byteLength || view.getUint32(16, true) !== 0x4e4f534a)
    throw new Error('GLB is missing its scene description.');
  const json = JSON.parse(new globalThis.TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  for (const item of [...(json.buffers || []), ...(json.images || [])]) {
    if (item.uri && !item.uri.startsWith('data:'))
      throw new Error('Re-export as a self-contained GLB with embedded textures.');
  }
  if (!json.meshes?.length) throw new Error('This file does not contain any map meshes.');
  return json;
}

// Original geometric lab fixtures, independent from all existing games.
export function makeDemo(variant) {
  const group = new THREE.Group();
  const materials = [
    new THREE.MeshStandardMaterial({ color: '#253f52', roughness: 0.83 }),
    new THREE.MeshStandardMaterial({ color: '#527081', roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: '#d5a35c', roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: '#3faab7', roughness: 0.6 }),
  ];
  const block = (x,y,z,w,h,d,m=0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), materials[m]);
    mesh.position.set(x,y,z); group.add(mesh); return mesh;
  };
  if (variant === 'courtyard') {
    block(0,-0.5,0,26,1,26);
    for (const sign of [-1,1]) {
      block(sign*11,1.5,0,1,3,24,1);
      block(0,1.5,sign*11,18,3,1,1);
      for (const lane of [-1,1]) block(sign*7,2,lane*7,2.5,4,2.5,2);
    }
    block(0,0.4,0,6,0.8,6,3);
  } else if (variant === 'stacked') {
    block(0,-0.5,0,28,1,20);
    for(let i=0;i<7;i++) block(-10+i*2, i*0.45, 0, 2, i*0.9+1, 5,1);
    block(7,3.1,0,9,1,12,3);
    block(10,1.3,4,2,2.6,2,2);
    block(10,1.3,-4,2,2.6,2,2);
  } else if (variant === 'bridge') {
    for(const sign of [-1,1]) {
      block(sign*12,0,0,10,2,16,1);
      block(sign*12,2, -5, 4,2,3,2);
      block(sign*12,2, 5, 4,2,3,2);
    }
    block(0,0.8,0,17,0.5,4,3);
    for(const sign of [-1,1]) block(0,1.4,sign*1.9,17,0.5,0.2,1);
    block(0,-1.8,0,1.1,5.2,4,0);
  } else throw new Error('Unknown test scene.');
  return group;
}

export function describeScene(root) {
  let meshes=0, triangles=0;
  root.traverse(obj => {
    if (!obj.isMesh) return;
    meshes++;
    const g=obj.geometry;
    triangles += (g.index?.count ?? g.attributes.position?.count ?? 0)/3 * (obj.isInstancedMesh ? obj.count : 1);
  });
  const bounds = new THREE.Box3().setFromObject(root);
  const size = bounds.getSize(new THREE.Vector3());
  if (!meshes || bounds.isEmpty() || ![size.x,size.y,size.z].every(Number.isFinite)) throw new Error('Map has no usable 3D geometry.');
  return { meshes, triangles: Math.floor(triangles), bounds, size };
}

export function disposeScene(root) {
  const geometries=new Set(), materials=new Set(), textures=new Set();
  root?.traverse(obj => {
    if (obj.geometry) geometries.add(obj.geometry);
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  for (const t of textures) t.dispose();
  for (const m of materials) m.dispose();
  for (const g of geometries) g.dispose();
}
