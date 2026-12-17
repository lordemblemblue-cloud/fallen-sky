// Read-only ZIP/PK3 inventory. Reads headers and filenames only, never entry
// payloads, and never sends local files to a server.
const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const MAX_DIRECTORY = 32 * 1024 * 1024;

export async function inspectMapPackage(file) {
  if (!file || file.size < 22) throw new Error('Invalid ZIP or PK3 archive.');
  const tailOffset = Math.max(0, file.size - 65557);
  const tail = new Uint8Array(await file.slice(tailOffset).arrayBuffer());
  const end = new DataView(tail.buffer);
  let footer = -1;
  for (let i=tail.length-22; i>=0; i--) {
    if(end.getUint32(i,true) === EOCD && i+22+end.getUint16(i+20,true) === tail.length) { footer=i; break; }
  }
  if(footer<0) throw new Error('No valid ZIP directory found.');
  const total=end.getUint16(footer+10,true);
  const size=end.getUint32(footer+12,true), offset=end.getUint32(footer+16,true);
  if(end.getUint16(footer+4,true)!==0 || end.getUint16(footer+6,true)!==0 || end.getUint16(footer+8,true)!==total || total===65535 || size===0xffffffff || offset===0xffffffff)
    throw new Error('Split and ZIP64 archives are not supported.');
  if(size>MAX_DIRECTORY || offset+size>tailOffset+footer) throw new Error('Archive directory is too large or invalid.');
  const bytes=new Uint8Array(await file.slice(offset,offset+size).arrayBuffer());
  const view=new DataView(bytes.buffer);
  const decoder=new globalThis.TextDecoder();
  let cursor=0;
  const maps=[];
  for(let index=0;index<total;index++){
    if(cursor+46>size || view.getUint32(cursor,true)!==CENTRAL) throw new Error('Archive directory is malformed.');
    const nameLength=view.getUint16(cursor+28,true), extraLength=view.getUint16(cursor+30,true), commentLength=view.getUint16(cursor+32,true);
    const next=cursor+46+nameLength+extraLength+commentLength;
    if(next>size) throw new Error('Archive filename extends beyond directory.');
    const path=decoder.decode(bytes.subarray(cursor+46,cursor+46+nameLength)).replaceAll('\\','/');
    if(/\.(bsp|map|glb|gltf)$/i.test(path) && !path.startsWith('/') && !path.split('/').includes('..') && !path.includes('\0')) {
      maps.push({path,bytes:view.getUint32(cursor+24,true)});
    }
    cursor=next;
  }
  return { name:file.name || 'Local archive', maps:maps.sort((a,b)=>a.path.localeCompare(b.path)) };
}
