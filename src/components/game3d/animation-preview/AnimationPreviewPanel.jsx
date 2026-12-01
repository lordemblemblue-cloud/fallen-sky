import { useMemo, useState } from 'react';
import { Square, X } from 'lucide-react';
import useAnimationPreviewCatalog from './useAnimationPreviewCatalog';
import AnimationPreviewFilters from './AnimationPreviewFilters';
import AnimationPreviewClipList from './AnimationPreviewClipList';
import { animationPreviewScenario, filterAnimationPreviewClips } from './animationPreviewCatalog.mjs';

export default function AnimationPreviewPanel({ runtime }) {
  const { clips, loading, error } = useAnimationPreviewCatalog(runtime);
  const [pack, setPack] = useState('Dagger');
  const [category, setCategory] = useState('attack');
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState('');
  const [visibleCount, setVisibleCount] = useState(100);
  const [open, setOpen] = useState(true);
  const [lockInPlace, setLockInPlace] = useState(true);
  const [demoError, setDemoError] = useState('');
  const filtered = useMemo(() => filterAnimationPreviewClips(clips, { pack, category, search }),
    [clips, pack, category, search]);

  const play = async (clip) => {
    const scenario = animationPreviewScenario(clip);
    setDemoError('');
    setActiveId(clip.id);
    const started = await runtime.play([{ id: clip.id, pack: clip.pack }], {
      force: true,
      preview: true,
      scenario,
      lockRootMotion: lockInPlace,
      onComplete: () => setActiveId((current) => current === clip.id ? '' : current),
    });
    setActiveId(started ? clip.id : '');
    if (!started && scenario) setDemoError('The scenario could not start. Let the character finish landing, then try again.');
  };
  const close = () => { runtime.stop(0.12); setActiveId(''); setOpen(false); };
  if (!open) return <button type="button" onClick={() => setOpen(true)}
    className="absolute right-3 top-20 z-[110] rounded-xl border border-amber-200/40 bg-slate-950/90 px-4 py-2 text-sm font-semibold text-amber-100 shadow-xl">
    Animation browser
  </button>;

  return (
    <aside aria-label="Animation preview browser" onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}
      className="pointer-events-auto absolute right-3 top-20 z-[110] flex max-h-[82vh] w-[min(360px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-amber-200/30 bg-slate-950/95 text-white shadow-2xl backdrop-blur-xl">
      <header className="flex items-center gap-2 border-b border-amber-200/15 px-3 py-3">
        <div className="min-w-0 flex-1"><h2 className="text-sm font-bold tracking-wide">Animation preview</h2>
          <p className="text-[11px] text-white/55">1,412 clips · Eve and Adam</p></div>
        <button type="button" onClick={() => { runtime.stop(0.12); setActiveId(''); }}
          aria-label="Stop animation" className="rounded-lg p-2 text-amber-100 hover:bg-white/10"><Square className="h-4 w-4" /></button>
        <button type="button" onClick={close} aria-label="Close animation browser"
          className="rounded-lg p-2 text-white/70 hover:bg-white/10"><X className="h-4 w-4" /></button>
      </header>
      <label className="flex items-center gap-2 border-b border-amber-200/10 px-3 py-2 text-[11px] text-white/70">
        <input type="checkbox" checked={lockInPlace}
          onChange={(event) => { runtime.stop(0.12); setActiveId(''); setLockInPlace(event.target.checked); }}
          className="accent-amber-300" />
        Lock animation root motion (scenario movement still runs)
      </label>
      <p className="px-3 py-2 text-[11px] leading-relaxed text-amber-100/75">
        AI scenario demo takes control briefly. Air attacks begin after a game jump; dodge and roll clips use directional, collision-aware movement.
      </p>
      {demoError && <p role="status" className="px-3 pb-2 text-[11px] text-rose-200">{demoError}</p>}
      <AnimationPreviewFilters pack={pack} category={category} search={search}
        onPack={(value) => { setPack(value); setVisibleCount(100); setActiveId(''); runtime.stop(0.1); }}
        onCategory={(value) => { setCategory(value); setVisibleCount(100); }}
        onSearch={(value) => { setSearch(value); setVisibleCount(100); }} />
      <p className="px-3 py-2 text-[11px] text-white/55" aria-live="polite">
        {loading ? 'Loading catalog…' : `${filtered.length} ${pack === 'Archer' ? 'bow' : 'dagger'} clips`}
      </p>
      {error ? <p role="alert" className="px-3 pb-3 text-sm text-rose-200">{error}</p>
        : loading ? <p role="status" className="px-3 pb-4 text-sm text-white/65">Reading animation catalog…</p>
          : filtered.length ? <AnimationPreviewClipList clips={filtered} activeId={activeId} onPlay={play}
            visibleCount={visibleCount} onShowMore={setVisibleCount} />
            : <p className="px-3 pb-5 text-sm text-white/65">No animations match these filters.</p>}
    </aside>
  );
}
