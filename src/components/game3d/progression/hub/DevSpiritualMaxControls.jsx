import { useEffect, useState } from 'react';
import {
  clearPreviewMax, getPreviewMaxSnapshot, isSpiritualPreviewMode,
  maxAllPreviewSystems, setPreviewKills, setSpiritualPreviewPreset, subscribePreviewMax, SPIRITUAL_LEVEL_PRESETS,
  ESSENCE_PREVIEW_PRESETS, setEssencePreviewLevel, advanceSpiritualTestLevel, maxHaloAndWingsPreview,
} from '../previewMaxMode';

import { SPIRITUAL_TEST_CAPS } from '../previewMaxRules.mjs';

// These buttons apply immediately to the existing combat-stat preview, not an
// unaffordable batch or a display-only slider. The selected path is equipped
// through its test-only branch after the level override is active.
export function SpiritualQuickTestControls({system,level,onEquip,onEquipBoth}) {
  if(!isSpiritualPreviewMode())return null;
  const cap=SPIRITUAL_TEST_CAPS[system];
  if(!cap)return null;
  const apply=action=>{
    if(advanceSpiritualTestLevel(system,level,action))onEquip?.();
  };
  return <section className="axe-spiritual-quick-test mb-2 flex flex-wrap items-center gap-2 rounded border border-sky-300/40 bg-slate-950/90 p-2 text-xs text-white" aria-label={system+' quick test upgrades'}>
    <strong>TEST ONLY · {system==='titles'?'Title':system==='halo'?'Halo':'Wings'} {level}/{cap}</strong>
    <button type="button" className="rounded border border-sky-300/60 px-3 py-2" onClick={()=>apply('step')} disabled={level>=cap}>{system==='titles'?'+1':'+25%'}</button>
    <button type="button" className="rounded border border-amber-300/70 bg-amber-300/15 px-3 py-2" onClick={()=>apply('max')}>Max {system==='halo'?'Halo':system==='wings'?'Wings':'Title'}</button>
    {onEquipBoth && <button type="button" className="rounded border border-amber-300/70 bg-amber-300/15 px-3 py-2" onClick={()=>{if(maxHaloAndWingsPreview())onEquipBoth();}}>Max Halo + Wings</button>}
    <button type="button" className="rounded border border-white/30 px-2 py-2" onClick={()=>setSpiritualPreviewPreset(system,null)}>Restore</button>
    <small className="basis-full text-sky-100/80">{system==='titles'?'One title stage per press.':'+25 percentage points of maximum progress (+50 levels).'} Applies to player combat; not saved.</small>
  </section>;
}

const choices = [
  ['halo', 'Halo'],
  ['wings', 'Wings'],
  ['titles', 'Titles'],
  ['essence', 'Buddha Essence'],
];

// Visible only on an explicitly configured TEST backend / preview hostname.
// This is not an admin authorization surface for a production server.
export default function DevSpiritualMaxControls() {
  const [active, setActive] = useState(getPreviewMaxSnapshot);
  useEffect(() => subscribePreviewMax(setActive), []);
  if (!isSpiritualPreviewMode()) return null;
  return (
    <section aria-label="Spiritual test upgrades"
      className="mb-4 rounded-lg border border-sky-200/25 bg-black/30 p-3 text-white">
      <div className="flex items-center justify-between gap-2">
        <strong className="text-[11px] uppercase tracking-widest text-sky-100">Test / Preview — Temporary Level Presets</strong>
        <span className="text-[10px] text-sky-100/70">Not saved · Test server only</span>
      </div>
      <p className="mt-1 text-[11px] text-sky-100/80">Max Kills displays 999,999 test kills, not saved or spendable. Turn off to see real kills.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {choices.map(([id, label]) => {
          const essence = id === 'essence';
          const selected = essence ? active.essenceLevel : active.presets?.[id];
          const presets = essence ? ESSENCE_PREVIEW_PRESETS : SPIRITUAL_LEVEL_PRESETS[id];
          const select = value => essence ? setEssencePreviewLevel(value) : setSpiritualPreviewPreset(id, value);
          return <div key={id} className="w-full flex flex-wrap items-center gap-1.5" role="group" aria-label={label + ' test levels'}>
            <span className="min-w-[100px] text-xs text-sky-100">{label}</span>
            {presets.map(value => <button key={value} type="button" aria-pressed={selected === value}
              onClick={() => select(value)}
              className={`rounded border px-3 py-1.5 text-xs ${selected === value ? 'border-sky-300 bg-sky-900/60 text-white' : 'border-white/20 bg-white/5 text-white/80'}`}>
              {value === 'max' ? (id === 'titles' ? 'Max (15)' : 'Max') : value}
            </button>)}
            <button type="button" onClick={() => select(null)} className="rounded border border-white/25 px-2 py-1.5 text-xs">Restore</button>
          </div>;
        })}
        <button type="button" aria-pressed={active.kills}
          onClick={() => setPreviewKills(!active.kills)}
          className={`rounded border px-3 py-2 text-[11px] ${active.kills
            ? 'border-cyan-300 bg-sky-900/60 text-white'
            : 'border-white/20 bg-white/5 text-white/80'}`}>{active.kills ? 'Max Kills ✓' : 'Max Kills (Preview)'}</button>
        <button type="button" onClick={maxAllPreviewSystems}
          className="rounded border border-amber-300/50 bg-amber-300/10 px-3 py-2 text-[11px] text-amber-100">Max All</button>
        <button type="button" onClick={clearPreviewMax}
          className="rounded border border-white/25 px-3 py-2 text-[11px] text-white/80">Clear Test Boosts</button>
      </div>
    </section>
  );
}
