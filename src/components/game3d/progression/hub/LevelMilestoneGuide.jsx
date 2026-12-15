import {useEffect,useState} from 'react';
import {getRestedPct,subscribeRestedXP} from '../../restedXPStore';
import {milestoneProgress} from '../levelMilestones.mjs';

export default function LevelMilestoneGuide({hud}) {
  const [rested,setRested]=useState(getRestedPct);
  useEffect(()=>subscribeRestedXP(value=>setRested(value.restedPct)),[]);
  const {level,next,rows}=milestoneProgress(hud);
  return <section className="mt-5 rounded-xl border border-white/10 bg-white/[0.035] p-3" aria-label="Level milestone guide">
    <h3 className="text-sm font-semibold text-white/90">Adventure milestones</h3>
    <p className="mt-1 text-xs text-white/70">{next ? 'Next: Lv '+next.level+' · '+next.title : 'All level milestones reached'}</p>
    <div className="mt-3 text-xs text-white/70">Rested XP reserve: {rested.toFixed(1)}% of a level</div>
    <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/15" role="progressbar" aria-label="Rested XP reserve" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(rested)}>
      <div className="h-full bg-cyan-300" style={{width:rested+'%'}}/>
    </div>
    <p className="mt-1 text-[11px] leading-4 text-white/60">Up to 50% extra XP while your reserve lasts.</p>
    <details className="mt-3">
      <summary className="cursor-pointer text-xs text-cyan-200 focus-visible:outline focus-visible:outline-cyan-300">View level milestones</summary>
      <p className="mt-2 text-[11px] text-white/65">Milestone reward guide only; item and title claims are not available here. Ascension uses its existing system.</p>
      <ul className="mt-2 space-y-2">
        {rows.map(row=><li key={row.id} className="border-t border-white/10 pt-2 text-xs text-white/80">
          <div>Lv {row.level} · {row.title}</div>
          <div className="text-[11px] text-white/60">{row.reached?'Reached':'Upcoming'} · {row.reward}</div>
        </li>)}
      </ul>
      <p className="mt-2 text-[11px] text-white/60">Actual character level: {level}</p>
    </details>
  </section>;
}
