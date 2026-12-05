// Harness stand-in for three/examples/jsm/utils/BufferGeometryUtils.js (not in the vendored three): mergeGeometries,
// the only function the game imports from it, as three's own does (same attributes, optional groups, no morphs).
import { BufferAttribute, BufferGeometry } from 'three';
function mergeAttributes(list) {
  const first = list[0];
  const TypedArray = first.array.constructor, itemSize = first.itemSize, normalized = first.normalized;
  let length = 0;
  for (const a of list) { if (a.itemSize !== itemSize || a.normalized !== normalized) return null; length += a.count * itemSize; }
  const array = new TypedArray(length);
  let offset = 0;
  for (const a of list) {
    if (a.isInterleavedBufferAttribute) {
      for (let j = 0; j < a.count; j++) for (let c = 0; c < itemSize; c++) array[offset + j * itemSize + c] = a.getComponent(j, c);
    } else array.set(a.array.subarray(0, a.count * itemSize), offset);
    offset += a.count * itemSize;
  }
  return new BufferAttribute(array, itemSize, normalized);
}
export function mergeGeometries(geometries, useGroups = false) {
  const isIndexed = geometries[0].index !== null;
  const names = Object.keys(geometries[0].attributes);
  const attributes = Object.fromEntries(names.map((n) => [n, []]));
  const merged = new BufferGeometry();
  let offset = 0;
  for (let i = 0; i < geometries.length; i++) {
    const g = geometries[i];
    if (isIndexed !== (g.index !== null)) return null;
    const own = Object.keys(g.attributes);
    if (own.length !== names.length || own.some((n) => !attributes[n])) return null;
    for (const n of own) attributes[n].push(g.attributes[n]);
    if (useGroups) {
      const count = isIndexed ? g.index.count : g.attributes.position.count;
      merged.addGroup(offset, count, i);
      offset += count;
    }
  }
  if (isIndexed) {
    const index = [];
    let base = 0;
    for (const g of geometries) { for (let j = 0; j < g.index.count; j++) index.push(g.index.getX(j) + base); base += g.attributes.position.count; }
    merged.setIndex(index);
  }
  for (const n of names) {
    const a = mergeAttributes(attributes[n]);
    if (!a) return null;
    merged.setAttribute(n, a);
  }
  return merged;
}
export function mergeVertices(geometry) { return geometry; }
export function toTrianglesDrawMode(geometry) { return geometry; }
