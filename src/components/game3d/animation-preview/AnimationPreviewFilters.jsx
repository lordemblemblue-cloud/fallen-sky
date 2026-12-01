import { ANIMATION_PREVIEW_CATEGORIES } from './animationPreviewCatalog.mjs';

const PACKS = [{ id: 'Dagger', label: 'Dagger' }, { id: 'Archer', label: 'Bow' }];

export default function AnimationPreviewFilters({ pack, category, search, onPack, onCategory, onSearch }) {
  return (
    <div className="space-y-3 border-b border-amber-200/15 p-3">
      <div className="grid grid-cols-2 gap-2" aria-label="Weapon animation pack">
        {PACKS.map((item) => (
          <button key={item.id} type="button" aria-pressed={pack === item.id}
            onClick={() => onPack(item.id)}
            className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${pack === item.id
              ? 'border-amber-200/70 bg-amber-200/15 text-amber-100'
              : 'border-white/15 text-white/65 hover:bg-white/5'}`}>
            {item.label}
          </button>
        ))}
      </div>
      <label className="block text-[11px] uppercase tracking-[0.18em] text-amber-100/70">
        Animation group
        <select value={category} onChange={(event) => onCategory(event.target.value)}
          className="mt-1.5 w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm normal-case tracking-normal text-white">
          {ANIMATION_PREVIEW_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <label className="block text-[11px] uppercase tracking-[0.18em] text-amber-100/70">
        Search animations
        <input value={search} onChange={(event) => onSearch(event.target.value)}
          onKeyDown={(event) => event.stopPropagation()} placeholder="Combo, aerial, dodge…"
          className="mt-1.5 w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm normal-case tracking-normal text-white placeholder:text-white/35" />
      </label>
    </div>
  );
}
