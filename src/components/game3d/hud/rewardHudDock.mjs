// UI-only geometry. Never relocate notices into the playfield when the gap is too small.
export function rewardHudDock(pvp, weapons, skills, viewportWidth, viewportHeight) {
  if (![pvp,weapons,skills].every(r => r && r.width > 0 && r.height > 0)) return null;
  const top = Math.max(8, Math.ceil(pvp.bottom) + 6);
  const bottom = Math.min(viewportHeight - 8, Math.floor(skills.top) - 6);
  const right = Math.max(8, viewportWidth - pvp.right);
  const width = Math.floor(Math.min(pvp.width, viewportWidth - right - 8));
  if (bottom - top < 20 || width < 100) return null;
  const left = viewportWidth - right - width;
  const overlap = !Number.isFinite(weapons.left) || !Number.isFinite(weapons.right) ||
    (weapons.left < viewportWidth - right + 6 && weapons.right > left - 6);
  const candidates = [];
  function add(t,b,r,w) {
    if(b-t>=20&&w>=100)candidates.push({top:t,right:r,width:w,height:b-t});
  }
  if(!overlap) add(top,bottom,right,width);
  else {
    // The weapon stack may start above the zone indicator on compact layouts.
    // Use a clear interval below it instead of losing the entire side feed.
    add(top,Math.min(bottom,Math.floor(weapons.top)-6),right,width);
    if(Number.isFinite(weapons.bottom))
      add(Math.max(top,Math.ceil(weapons.bottom)+6),bottom,right,width);
    // Also use the clear right-hand strip beside a moved weapon stack.
    if(Number.isFinite(weapons.right)){
      const stripWidth=Math.min(width,Math.floor(viewportWidth-right-weapons.right-6));
      add(top,bottom,right,stripWidth);
    }
  }
  // Prefer the most readable usable area, then the upper position.
  return candidates.sort((a,b)=>b.width*b.height-a.width*a.height||a.top-b.top)[0]||null;
}
export function rewardHudRows(entries, height) {
  const count = Math.max(0, Math.min(4, Math.floor((height + 3) / 23)));
  if (!count) return { loot: [], notices: [] };
  const recent = entries.slice(-count).reverse();
  return { loot: recent.filter(e => e.kind === 'loot'), notices: recent.filter(e => e.kind !== 'loot') };
}

export function personalLootNotice(detail, stored=false) {
  if(!detail || typeof detail.name!=='string')return null;
  const name=detail.name.trim().slice(0,120);
  if(!name)return null;
  const vault=stored||detail.storageLocation==='vault';
  return {kind:'loot',text:vault?name+' → Personal storage':'Acquired: '+name,rarity:detail.rarity,
    pickupId:detail.dropId?String(detail.dropId):null};
}
