import { useEffect, useState } from 'react';
import { LOOT_RARITIES } from './lootStore';
import { rewardHudDock, rewardHudRows, personalLootNotice } from './hud/rewardHudDock.mjs';

// One feed for pickups and brief combat/progression notices. Items sit below
// PvP and the other notices sit above the skills, within the same measured gap.
export default function LootPickupToast() {
  const [entries,setEntries] = useState([]);
  const [dock,setDock] = useState(null);
  useEffect(() => {
    const timers = new Set();
    let serial = 0;
    const recentPickups = new Set();
    function push(entry) {
      if(entry.pickupId && recentPickups.has(entry.pickupId))return;
      if(entry.pickupId)recentPickups.add(entry.pickupId);
      const id = ++serial;
      setEntries(prev => [...prev.slice(-7), {...entry,id}]);
      const timer = setTimeout(() => {
        timers.delete(timer);
        if(entry.pickupId)recentPickups.delete(entry.pickupId);
        setEntries(prev => prev.filter(e => e.id !== id));
      }, entry.kind==='loot' ? 4500 : 2600);
      timers.add(timer);
    }
    const loot = e => { const entry=personalLootNotice(e.detail); if(entry)push(entry); };
    const stored = e => { const entry=personalLootNotice(e.detail?.item,true); if(entry)push(entry); };
    const notice = e => {
      const text = String(e.detail?.text || '').trim();
      if (text && !/\bstamina\b/i.test(text)) push({kind:'notice',text});
    };
    window.addEventListener('lootPickup',loot);
    window.addEventListener('game3dLootStored',stored);
    window.addEventListener('skillActivatedToast',notice);
    return () => {
      window.removeEventListener('lootPickup',loot);
      window.removeEventListener('game3dLootStored',stored);
      window.removeEventListener('skillActivatedToast',notice);
      timers.forEach(clearTimeout);
    };
  },[]);
  useEffect(() => {
    const root = document.querySelector('.game3d-view') || document.body;
    let anchors = [], frame = 0;
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    function measure() {
      frame = 0;
      const next = ['.game3d-pvp-control','.jade-weapon-position','.jade-ability-matrix'].map(selector => root.querySelector(selector));
      if (next.some((el,i) => el !== anchors[i])) {
        resize?.disconnect();
        anchors = next;
        anchors.forEach(el => { if (el) resize?.observe(el); });
      }
      const rects = anchors.map(el => el?.getBoundingClientRect());
      const nextDock = rewardHudDock(...rects,window.innerWidth,window.innerHeight);
      setDock(old => old && nextDock && Object.keys(nextDock).every(k => old[k] === nextDock[k]) ? old : nextDock);
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(measure); }
    // Watch HUD layout changes, not every moving actor or combat float.
    const observer = typeof MutationObserver !== 'undefined' ? new MutationObserver(records => {
      if (records.some(record => {
        const target = record.target;
        if (target.closest?.('[data-loot-hud-feed]')) return false;
        if (record.type === 'attributes') return anchors.some(el => el && (target === el || target.contains?.(el)));
        return [...record.addedNodes,...record.removedNodes].some(node => node.nodeType === 1 &&
          (node.matches?.('.game3d-pvp-control,.jade-weapon-position,.jade-ability-matrix') ||
           node.querySelector?.('.game3d-pvp-control,.jade-weapon-position,.jade-ability-matrix')));
      })) schedule();
    }) : null;
    observer?.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','data-weapon-layout','data-secondary-open','aria-hidden']});
    window.addEventListener('resize',schedule);
    schedule();
    return () => {
      observer?.disconnect(); resize?.disconnect();
      window.removeEventListener('resize',schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  },[]);
  if (!dock || !entries.length) return null;
  const {loot,notices} = rewardHudRows(entries,dock.height);
  const line = entry => <div key={entry.id} className="truncate text-right"
    style={{height:20,lineHeight:'20px',fontSize:12,fontWeight:600,
      color:entry.kind === 'loot' ? (LOOT_RARITIES[entry.rarity] || LOOT_RARITIES.common).color : '#f6e8ce',
      textShadow:'0 1px 3px #000, 0 0 5px #000'}}>{entry.kind==='loot' && <span style={{color:'#f6e8ce',fontSize:10,marginRight:5}}>SYSTEM</span>}{entry.text}</div>;
  return <div data-loot-hud-feed aria-live="polite" aria-label="System notifications and item rewards"
    className="fixed pointer-events-none overflow-hidden z-50"
    style={{top:dock.top,right:dock.right,width:dock.width,height:dock.height,display:'flex',flexDirection:'column',justifyContent:'space-between'}}>
    <div style={{display:'grid',gap:3}}>{loot.map(line)}</div>
    <div style={{display:'grid',gap:3}}>{notices.slice().reverse().map(line)}</div>
  </div>;
}
