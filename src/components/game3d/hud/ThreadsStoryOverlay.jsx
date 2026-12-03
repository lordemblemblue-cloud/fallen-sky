import { useSyncExternalStore } from 'react';
import { getStoryUi, subscribeStoryUi, chooseStoryOption, skipStoryLine } from '../story/threads/threadsStoryUi.mjs';

// The Threads of Our Pain intro: subtitles (click to skip), choices (clicked, never number keys, which are
// skills), the quest objective, short notices and the quiet fade at the end of M03. Empty outside the story.
const stop = (e) => { e.stopPropagation(); };

export default function ThreadsStoryOverlay() {
  const ui = useSyncExternalStore(subscribeStoryUi, getStoryUi, getStoryUi);
  const { line, caption, choices, objective, quest, notice, fade } = ui;
  if (!line && !caption && !choices?.length && !objective && !notice && !fade) return null;
  return (
    <div className="absolute inset-0 pointer-events-none select-none z-40" data-testid="threads-story">
      {objective && (
        <div className="absolute left-4 top-28 max-w-[min(320px,40vw)] rounded-md bg-black/45 px-3 py-2 backdrop-blur-sm" data-testid="threads-objective">
          {quest && <div className="text-[9px] font-bold uppercase tracking-[0.25em] text-sky-200/80">{quest.id} · {quest.title}</div>}
          <div className="text-[13px] text-white drop-shadow">{objective}</div>
        </div>
      )}
      {notice && (
        <div className="absolute left-1/2 top-24 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-[13px] font-semibold text-amber-100" data-testid="threads-notice">{notice}</div>
      )}
      <div className="absolute bottom-28 left-1/2 flex w-[min(720px,90vw)] -translate-x-1/2 flex-col items-center gap-2">
        {caption && <div className="text-[13px] italic text-sky-100/90 drop-shadow" data-testid="threads-caption">[{caption}]</div>}
        {line && (
          <button
            type="button"
            className="pointer-events-auto rounded-md bg-black/55 px-4 py-2 text-center backdrop-blur-sm"
            onMouseDown={stop}
            onPointerDown={stop}
            onClick={(e) => { stop(e); skipStoryLine(); }}
            data-testid="threads-line"
            title="Click to skip"
          >
            <span className="mr-2 text-[12px] font-bold uppercase tracking-[0.15em] text-sky-200">{line.label}</span>
            <span className="text-[16px] text-white">{line.text}</span>
          </button>
        )}
        {choices?.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2" data-testid="threads-choices">
            {choices.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`pointer-events-auto rounded-md border border-sky-200/40 bg-black/60 px-3 py-1.5 text-[14px] text-white hover:bg-sky-900/70 ${c.action ? 'italic text-sky-100' : ''}`}
                onMouseDown={stop}
                onPointerDown={stop}
                onClick={(e) => { stop(e); chooseStoryOption(c.id); }}
                data-choice={c.id}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {fade > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: fade }} />}
    </div>
  );
}
