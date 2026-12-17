// Browser-side inventory only. No file contents, installation paths or hashes
// are sent to a server. This is a preliminary checklist, not a runtime proof.
export const JEDI_OUTCAST_REQUIRED = Object.freeze([
  'jk2sp.exe', 'jk2gamex86.dll',
  'base/assets0.pk3', 'base/assets1.pk3', 'base/assets2.pk3',
]);

export function inspectOutcastFiles(files) {
  const names = new Map();
  for (const file of files || []) {
    const rel = String(file.webkitRelativePath || '').replaceAll('\\', '/').toLowerCase();
    if (!rel || !Number.isFinite(file.size) || file.size <= 0) continue;
    // Browser directory paths include the selected directory as first component.
    names.set(rel.split('/').slice(1).join('/'), true);
  }
  const prefixes = ['', 'gamedata/'];
  const candidates = prefixes.map(prefix => {
    const missing = JEDI_OUTCAST_REQUIRED.filter(name => !names.has(prefix + name));
    const basePath = prefix + 'base/';
    const archiveCount = [...names.keys()].filter(name => name.startsWith(basePath) && name.endsWith('.pk3') && !name.slice(basePath.length).includes('/')).length;
    return { missing, multiplayer: names.has(prefix + 'jk2mp.exe'), archiveCount };
  });
  return candidates.reduce((best, current) =>
    current.missing.length < best.missing.length ? current : best);
}

export const LOCAL_GAME_PROTOCOLS = Object.freeze({
  outcast: 'axe-outcast://play',
  outcastMultiplayer: 'axe-outcast-mp://play',
});
