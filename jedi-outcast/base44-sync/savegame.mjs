// Reads the map name out of an OpenJO (Jedi Outcast single player) .sav file.
//
// A JO save is a run of chunks, each written by OpenJK's ojk::SavedGame:
//   uint32 id, int32 size (negative when RLE-compressed), uint32 checksum,
//   [uint32 compressedSize], data, uint32 magic
// all little-endian. The 'MPCM' chunk holds the map the save was made on.
// Returns null for anything it can't read: the map name is a nice-to-have.

const MPCM = 0x4d50434d; // INT_ID('M','P','C','M')
const MAX_CHUNKS_BEFORE_MAP = 16;

function rleDecompress(src, size) {
  const out = Buffer.alloc(size);
  let s = 0;
  let d = 0;
  while (d < size && s < src.length) {
    const count = src.readInt8(s++);
    if (count > 0) {
      out.fill(src[s++], d, Math.min(size, d + count));
      d += count;
    } else if (count < 0) {
      const n = -count;
      src.copy(out, d, s, s + n);
      s += n;
      d += n;
    }
  }
  return out;
}

export function readSaveMapName(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  let offset = 0;
  try {
    for (let i = 0; i < MAX_CHUNKS_BEFORE_MAP && offset + 12 <= buffer.length; i++) {
      const id = buffer.readUInt32LE(offset);
      const rawSize = buffer.readInt32LE(offset + 4);
      offset += 12; // id, size, checksum
      const compressed = rawSize < 0;
      const size = Math.abs(rawSize);
      let data;
      if (compressed) {
        const compressedSize = buffer.readUInt32LE(offset);
        offset += 4;
        data = rleDecompress(buffer.subarray(offset, offset + compressedSize), size);
        offset += compressedSize;
      } else {
        data = buffer.subarray(offset, offset + size);
        offset += size;
      }
      offset += 4; // magic
      if (id === MPCM) {
        const end = data.indexOf(0);
        const name = data.subarray(0, end < 0 ? data.length : end).toString('latin1').trim();
        return /^[A-Za-z0-9_\-/]{1,64}$/.test(name) ? name : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}
