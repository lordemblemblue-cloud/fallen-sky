import React, {useEffect, useState} from 'react';
import {
  GAME3D_GRAPHICS_SETTINGS_EVENT, GAME3D_OPEN_GRAPHICS_EVENT, game3dLowGraphicsNoticeDue,
  readGame3DGraphicsQuality, readLowGraphicsNoticeMuted, muteLowGraphicsNotice,
} from './Game3DModelDetail.mjs';

// Shown when the player enters the world while Graphics is on Low (the game starts every new player
// on Low for performance): says so and how to change it. Hides by itself, on "Got it", or for good on
// "Don't show again"; switching to Medium/High/Ultra also hides it. docs/GAME3D_LOW_POLY_CHARACTER_20261204.md
const AUTO_HIDE_MS = 15000;
const LABELS = Object.freeze({low:'Low'});

export default function Game3DLowGraphicsNotice(){
  const [quality,setQuality]=useState(()=>readGame3DGraphicsQuality());
  const [open,setOpen]=useState(()=>game3dLowGraphicsNoticeDue(readGame3DGraphicsQuality(),readLowGraphicsNoticeMuted()));
  useEffect(()=>{
    if(!open)return undefined;
    const timer=setTimeout(()=>setOpen(false),AUTO_HIDE_MS);
    const onChange=()=>{
      const next=readGame3DGraphicsQuality();setQuality(next);
      if(!game3dLowGraphicsNoticeDue(next,false))setOpen(false);
    };
    window.addEventListener(GAME3D_GRAPHICS_SETTINGS_EVENT,onChange);
    return ()=>{clearTimeout(timer);window.removeEventListener(GAME3D_GRAPHICS_SETTINGS_EVENT,onChange);};
  },[open]);
  if(!open)return null;
  // The pause menu opens on Settings -> Graphics (PauseMenu reads the flag; the game page opens the menu on the event).
  const openGraphics=()=>{setOpen(false);window.__game3dOpenGraphicsPending=true;
    window.dispatchEvent(new CustomEvent(GAME3D_OPEN_GRAPHICS_EVENT));};
  return <div role="status" aria-live="polite" data-testid="game3d-low-graphics-notice"
    className="pointer-events-auto fixed right-4 top-[170px] z-[111] w-[min(92vw,21rem)] rounded-xl border border-cyan-300/30 bg-slate-950/85 px-4 py-3 text-white shadow-2xl backdrop-blur-md">
    <p className="text-sm font-semibold tracking-wide text-cyan-200">Graphics: {LABELS[quality]||'Low'} (performance mode)</p>
    <p className="mt-1 text-[13px] leading-snug text-white/80">
      Your world uses optimized character models for performance. Your original character and customization are unchanged. To restore the full-detail character, select Medium or higher in
      Settings (Esc) → Graphics → Quality preset.
    </p>
    <div className="mt-2.5 flex flex-wrap justify-end gap-2 text-xs">
      <button type="button" onClick={()=>{muteLowGraphicsNotice();setOpen(false);}}
        className="rounded-md px-2.5 py-1.5 text-white/60 hover:text-white">Don't show again</button>
      <button type="button" onClick={()=>setOpen(false)}
        className="rounded-md border border-white/20 px-3 py-1.5 hover:bg-white/10">Got it</button>
      <button type="button" onClick={openGraphics}
        className="rounded-md bg-cyan-500/80 px-3 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400">Change graphics</button>
    </div>
  </div>;
}
