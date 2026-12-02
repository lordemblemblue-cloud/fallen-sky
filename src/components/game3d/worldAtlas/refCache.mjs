// A reference-counted cache for assets that several map packages share (materials, textures, geometry chunks):
// the first acquire creates, the last release destroys (book p.3 "Dispose unused meshes/textures/listeners after
// commit, with ref counts for shared assets").

export function createRefCache({ create, destroy = () => {} }) {
  const entries = new Map(); // key -> { value, refs }
  return {
    acquire(key, ...args) {
      let entry = entries.get(key);
      if (!entry) {
        entry = { value: create(key, ...args), refs: 0 };
        entries.set(key, entry);
      }
      entry.refs += 1;
      return entry.value;
    },
    release(key) {
      const entry = entries.get(key);
      if (!entry) return false;
      entry.refs -= 1;
      if (entry.refs <= 0) {
        entries.delete(key);
        destroy(entry.value, key);
      }
      return true;
    },
    peek: (key) => entries.get(key)?.value,
    refs: (key) => entries.get(key)?.refs ?? 0,
    keys: () => [...entries.keys()],
    get size() { return entries.size; },
    clear() {
      for (const [key, entry] of entries) destroy(entry.value, key);
      entries.clear();
    },
  };
}
