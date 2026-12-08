// UI-only geometry. Never relocate notices into the playfield when the gap is too small.
export function rewardHudDock(pvp, weapons, skills, viewportWidth, viewportHeight) {
  if (![pvp,weapons,skills].every(r => r && r.width > 0 && r.height > 0)) return null;
  const top = Math.max(8, Math.ceil(pvp.bottom) + 6);
  const bottom = Math.min(viewportHeight - 8, Math.floor(weapons.top) - 6, Math.floor(skills.top) - 6);
  const right = Math.max(8, viewportWidth - pvp.right);
  const width = Math.floor(Math.min(pvp.width, viewportWidth - right - 8));
  const height = bottom - top;
  if (height < 20 || width < 100) return null;
  return { top, right, width, height };
}
export function rewardHudRows(entries, height) {
  const count = Math.max(0, Math.min(4, Math.floor((height + 3) / 23)));
  if (!count) return { loot: [], notices: [] };
  const recent = entries.slice(-count).reverse();
  return { loot: recent.filter(e => e.kind === 'loot'), notices: recent.filter(e => e.kind !== 'loot') };
}
