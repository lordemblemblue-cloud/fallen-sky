import { Play } from 'lucide-react';
import { animationPreviewFolder, animationPreviewLabel, animationPreviewScenario } from './animationPreviewCatalog.mjs';

export default function AnimationPreviewClipRow({ clip, active, onPlay }) {
  const scenario = animationPreviewScenario(clip);
  return (
    <li className="border-b border-white/10 last:border-0">
      <button type="button" onClick={() => onPlay(clip)} aria-label={`${scenario ? 'Run AI scenario demo for' : 'Play'} ${animationPreviewLabel(clip)}`}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-amber-100/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-200">
        <Play className="h-3.5 w-3.5 shrink-0 text-amber-200" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-white">{animationPreviewLabel(clip)}</span>
          <span className="block truncate text-[10px] text-white/50">{animationPreviewFolder(clip)}</span>
        </span>
        <span className={`shrink-0 text-[10px] tabular-nums ${active ? 'text-emerald-300' : 'text-amber-100/65'}`}>
          {active ? 'Playing' : `${scenario ? 'Demo · ' : ''}${clip.duration.toFixed(2)}s`}
        </span>
      </button>
    </li>
  );
}
