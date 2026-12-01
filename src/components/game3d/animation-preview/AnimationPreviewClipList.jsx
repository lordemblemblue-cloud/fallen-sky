import AnimationPreviewClipRow from './AnimationPreviewClipRow';

const PAGE_SIZE = 100;

export default function AnimationPreviewClipList({ clips, activeId, onPlay, visibleCount, onShowMore }) {
  const visible = clips.slice(0, visibleCount);
  return (
    <>
      <ul className="max-h-[48vh] overflow-y-auto overscroll-contain">
        {visible.map((clip) => <AnimationPreviewClipRow key={clip.id} clip={clip}
          active={activeId === clip.id} onPlay={onPlay} />)}
      </ul>
      {clips.length > visible.length && (
        <button type="button" onClick={() => onShowMore(visibleCount + PAGE_SIZE)}
          className="w-full border-t border-white/10 px-3 py-3 text-xs font-semibold text-amber-100 hover:bg-white/5">
          Show next {Math.min(PAGE_SIZE, clips.length - visible.length)} · {visible.length} of {clips.length}
        </button>
      )}
    </>
  );
}
