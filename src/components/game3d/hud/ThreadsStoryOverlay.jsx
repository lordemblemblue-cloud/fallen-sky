import { useEffect, useState, useSyncExternalStore } from 'react';
import { getStoryUi, subscribeStoryUi, chooseStoryOption, skipStoryLine } from '../story/threads/threadsStoryUi.mjs';
import { getQuestState, subscribeQuests } from '../useQuestStore';
import { verifiedQuestbookSession172 } from '../axe/quests/AXEVerifiedQuestbookRuntime172';

// Keep the game mounted and running: hide only its visual HUD branches while
// dialogue is present. GameView's first child inside GameWorld3D is the canvas host;
// the story overlay is inside the projected world-HUD layer. No runtime or input
// ownership changes, and removing the marker restores the previous HUD state.
const conversationCss = `
.game3d-view:has([data-threads-conversation="true"]) > :not(:has([data-threads-conversation="true"])),
.game3d-view > :has([data-threads-conversation="true"]) > :not(:first-child):not(:has([data-threads-conversation="true"])),
.game3d-view :has(> [data-threads-conversation="true"]) > :not([data-threads-conversation="true"]) {
  display: none !important;
}
.threads-conversation-choices {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(24px, 5vw, 72px) minmax(0, 1fr);
  align-items: center;
  row-gap: clamp(10px, 2vh, 20px);
  width: min(900px, 92vw);
  position: relative;
}
.threads-conversation-choice {
  appearance: none;
  border: 0;
  background: transparent;
  color: #fff9ec;
  font-family: Georgia, "Noto Serif", serif;
  font-size: clamp(14px, 1.5vw, 20px);
  line-height: 1.35;
  padding: 8px 0;
  min-height: 44px;
  overflow-wrap: anywhere;
  text-shadow: 0 2px 5px #000, 0 0 12px #000;
  cursor: pointer;
  transition: color 120ms ease, text-shadow 120ms ease;
}
.threads-conversation-choice:hover, .threads-conversation-choice:focus-visible {
  color: #ffe3a1;
  text-shadow: 0 0 9px #9b6d20, 0 2px 5px #000;
}
.threads-conversation-choice:focus-visible {
  outline: none;
  text-decoration: underline;
  text-underline-offset: 5px;
}
.threads-conversation-star {
  grid-column: 2;
  grid-row: 1 / span 2;
  align-self: center;
  justify-self: center;
  color: #f6dc9b;
  text-shadow: 0 0 10px #6c4a1b, 0 2px 5px #000;
  font-size: clamp(26px, 4vw, 44px);
}
@media (max-width: 500px) {
  .threads-conversation-choices { grid-template-columns: minmax(0, 1fr) 22px minmax(0, 1fr); row-gap: 5px; }
  .threads-conversation-choice { font-size: 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .threads-conversation-choice { transition: none; }
}
`;

const stop = (e) => { e.stopPropagation(); };

export default function ThreadsStoryOverlay() {
  const ui = useSyncExternalStore(subscribeStoryUi, getStoryUi, getStoryUi);
  const { line, caption, choices, objective, quest, notice, fade } = ui;
  // The chapters are in the quest log (threadsQuestLog.mjs), so the HUD's quest tracker shows the chapter and
  // its objective. This overlay's own objective panel is the fallback for a chapter the log does not hold.
  const [questState, setQuestState] = useState(getQuestState);
  useEffect(() => subscribeQuests(setQuestState), []);
  // (With server-verified quests switched on the tracker lists the server's quests only: the panel stays.)
  const inQuestTracker = Boolean(quest && questState?.acceptedIds?.includes(quest.id)) &&
    !verifiedQuestbookSession172.getSnapshot()?.enabled;
  const hasChoices = Boolean(choices?.length);
  // A line spoken during the fight is a caption: the fight's HUD stays, and a click still reaches the game.
  const fightLine = line?.combat ? line : null;
  const talkLine = line && !line.combat ? line : null;
  const conversation = Boolean(talkLine || hasChoices);
  if (!line && !caption && !hasChoices && !objective && !notice && !fade) return null;
  return (
    <div className="absolute inset-0 pointer-events-none select-none z-40" data-testid="threads-story"
      data-threads-conversation={conversation ? 'true' : undefined}>
      <style>{conversationCss}</style>
      {!conversation && objective && !inQuestTracker && (
        <div className="absolute left-4 top-28 max-w-[min(320px,40vw)] rounded-md bg-black/45 px-3 py-2 backdrop-blur-sm" data-testid="threads-objective">
          {quest && <div className="text-[9px] font-bold uppercase tracking-[0.25em] text-sky-200/80">{quest.id} · {quest.title}</div>}
          <div className="text-[13px] text-white drop-shadow">{objective}</div>
        </div>
      )}
      {!conversation && notice && (
        <div className="absolute left-1/2 top-24 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-center text-[13px] font-semibold text-amber-100" data-testid="threads-notice">{notice}</div>
      )}
      {fightLine && (
        <div className="absolute bottom-[max(150px,24vh)] left-1/2 w-[min(760px,88vw)] -translate-x-1/2 rounded-md bg-black/35 px-4 py-1.5 text-center"
          data-testid="threads-fight-line" style={{ textShadow: '0 2px 5px #000, 0 0 12px #000' }}>
          <span className="mr-2 text-[12px] font-bold uppercase tracking-[0.15em] text-amber-100">{fightLine.label}</span>
          <span className="text-[16px] text-white">{fightLine.text}</span>
        </div>
      )}
      <div className="absolute bottom-[max(24px,8vh)] left-1/2 flex w-[min(900px,92vw)] max-h-[60vh] -translate-x-1/2 flex-col items-center gap-3">
        {caption && <div className="text-[13px] italic text-sky-100/90 drop-shadow" data-testid="threads-caption">[{caption}]</div>}
        {talkLine && (
          <button type="button" className="pointer-events-auto border-0 bg-transparent px-4 py-2 text-center"
            onMouseDown={stop} onPointerDown={stop}
            onClick={(e) => { stop(e); skipStoryLine(); }}
            data-testid="threads-line" title="Click to skip"
            style={{ textShadow: '0 2px 5px #000, 0 0 12px #000' }}>
            <span className="mr-2 text-[12px] font-bold uppercase tracking-[0.15em] text-amber-100">{line.label}</span>
            <span className="text-[16px] text-white">{line.text}</span>
          </button>
        )}
        {hasChoices && (
          <div className="threads-conversation-choices pointer-events-auto overflow-y-auto" data-testid="threads-choices" role="group" aria-label="Dialogue responses"
            onPointerDown={stop} onMouseDown={stop} onClick={stop}>
            {choices.length > 1 && <span aria-hidden="true" className="threads-conversation-star" style={{ gridRow: choices.length === 2 ? 1 : "1 / span 2" }}>✦</span>}
            {choices.map((c, i) => (
              <button key={c.id} type="button" className="threads-conversation-choice"
                style={{ gridColumn: choices.length === 1 ? '1 / 4' : (i % 2 === 0 ? 1 : 3), gridRow: Math.floor(i / 2) + 1,
                  textAlign: choices.length === 1 ? 'center' : (i % 2 === 0 ? 'right' : 'left'),
                  fontStyle: c.action ? 'italic' : undefined }}
                onMouseDown={stop} onPointerDown={stop}
                onClick={(e) => { stop(e); chooseStoryOption(c.id); }}
                data-choice={c.id}>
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
