// Offline companion to build_world_lods.py. Returns indices of original vertices.
import { buffer } from 'node:stream/consumers';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;
const [triangles, vertexCount, indexCount, stride] = process.argv.slice(2).map(Number);
const data = await buffer(process.stdin);
let offset = data.byteOffset;
function take(Type, count) {
  const result = new Type(data.buffer, offset, count);
  offset += result.byteLength;
  return result;
}
const faces = take(Uint32Array, indexCount);
const positions = take(Float32Array, vertexCount * 3);
const attributes = take(Float32Array, vertexCount * stride);
const locks = take(Uint8Array, vertexCount);
const [indices] = MeshoptSimplifier.simplifyWithAttributes(
  faces, positions, 3, attributes, stride, Array(stride).fill(1), locks,
  triangles * 3, 0.12, process.argv[6] === '1' ? ['Regularize', 'Permissive'] : ['Regularize'],
);
process.stdout.write(Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength));
