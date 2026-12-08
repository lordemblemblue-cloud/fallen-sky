import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LOOT_RARITIES } from './lootStore';

// The item feed is anchored to the actual HUD elements, never the view center.
// When the available gap is small, keep the newest item in a compact clipped row.
export default function LootPickupToast() {
  const [toasts, setToasts] = useState([]);
  const [dock, setDock] = useState(null);

  useEffect(() => {
    const timers = new Set();
    const handler = (e) => {
      const item = e.detail;
      if (!item) return;
      const id = `toast_${Date.now()}_${Math.random()}`;
      setToasts(prev => [...prev.slice(-2), { ...item, id }]);
      const timer = setTimeout(() => {
        timers.delete(timer);
        setToasts(prev => prev.filter(t => t.id !== id));
      }, 3200);
      timers.add(timer);
    };
    window.addEventListener('lootPickup', handler);
    return () => {
      window.removeEventListener('lootPickup', handler);
      timers.forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    let pvp = null, weapons = null, frame = 0;
    const root = document.querySelector('.game3d-view') || document.body;
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    function measure() {
      frame = 0;
      const nextPvp = root.querySelector('.game3d-pvp-control');
      const nextWeapons = root.querySelector('.jade-weapon-position');
      if (pvp !== nextPvp || weapons !== nextWeapons) {
        resize?.disconnect();
        pvp = nextPvp; weapons = nextWeapons;
        if (pvp) resize?.observe(pvp);
        if (weapons) resize?.observe(weapons);
      }
      if (!pvp || !weapons) { setDock(null); return; }
      const a = pvp.getBoundingClientRect(), w = weapons.getBoundingClientRect();
      const top = Math.ceil(a.bottom) + 6;
      const height = Math.floor(w.top) - top - 6;
      const right = Math.max(8, window.innerWidth - a.right);
      const width = Math.max(0, Math.min(a.width, window.innerWidth - right - 8));
      const next = a.width > 0 && w.width > 0 && height >= 23 && width >= 100
        ? { top, right, width, height } : null;
      setDock(old => old && next && Object.keys(next).every(k => old[k] === next[k]) ? old : next);
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(measure); }
    const observer = typeof MutationObserver !== 'undefined' ? new MutationObserver(records => {
      if (records.some(record => !record.target.closest?.('[data-loot-hud-feed]'))) schedule();
    }) : null;
    observer?.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class','style','data-weapon-layout'] });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      observer?.disconnect(); resize?.disconnect();
      window.removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  if (!dock) return null;
  const rowCount = Math.max(1, Math.min(3, Math.floor((dock.height + 4) / 27)));
  return (
    <div data-loot-hud-feed className="fixed flex flex-col gap-1 pointer-events-none z-50 overflow-hidden"
      aria-live="polite" aria-label="Collected items"
      style={{ top:dock.top, right:dock.right, width:dock.width, maxHeight:dock.height }}>
      <AnimatePresence initial={false}>
        {toasts.slice(-rowCount).reverse().map(item => {
          const rarity = LOOT_RARITIES[item.rarity] || LOOT_RARITIES.common;
          return <motion.div key={item.id} initial={{opacity:0,x:12}} animate={{opacity:1,x:0}}
            exit={{opacity:0}} transition={{duration:.16}}
            className="flex min-h-[23px] shrink-0 items-center gap-1.5 px-2 rounded text-xs"
            style={{ background:'rgba(8,10,16,.78)', border:`1px solid ${rarity.color}45`, color:rarity.color }}>
            <span aria-hidden="true">{item.icon}</span>
            <span className="text-white flex-1 min-w-0 truncate">{item.name}</span>
            <span className="text-[9px] shrink-0">Collected</span>
          </motion.div>;
        })}
      </AnimatePresence>
    </div>
  );
}
