import { useEffect, useRef, useState } from 'react';
import { X, Home, Hammer, MapPin } from 'lucide-react';
import { getShopState, subscribeShop } from '../../../shop/shopStore';
import { townPropertyStore } from './townPropertyStore';
import { BUILD_PRICES, BUILD_SECONDS } from './townProperty.mjs';

const ARCHITECTURE = { forest: 'split-wing manor', winter: 'log cabin', desert: 'octagonal villa' };
const fmt = (n) => Number(n).toLocaleString('en-US');

// The deed for a house or a building plot in a gated town (towns/townLife.mjs describeProperty): buy it with the
// character's Silver, and on a plot choose one of the town's six house designs for the builders. Client-side like
// the artisan shops: saved with the character, not yet confirmed by a server.
export default function TownPropertyPanel({ getInfo, onClose }) {
  const [info, setInfo] = useState(() => getInfo());
  const [silver, setSilver] = useState(() => getShopState().gold);
  const [design, setDesign] = useState(0);
  const [notice, setNotice] = useState('');
  const busy = useRef(false);
  // the parent passes new functions on every render: read the latest, subscribe and lock once
  const latest = useRef({ getInfo, onClose });
  latest.current = { getInfo, onClose };

  useEffect(() => subscribeShop((s) => setSilver(s.gold)), []);
  useEffect(() => {
    const unsubscribe = townPropertyStore.subscribe(() => setInfo(latest.current.getInfo()));
    // the builders' progress, while the deed is open
    const timer = setInterval(() => setInfo(latest.current.getInfo()), 1000);
    return () => { unsubscribe(); clearInterval(timer); };
  }, []);
  useEffect(() => {
    const previousModalLock = Boolean(window.__axeUiModalOpen);
    window.__axeUiModalOpen = true;
    if (document.pointerLockElement) document.exitPointerLock?.();
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation?.();
      latest.current.onClose?.();
    };
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('keydown', escape, true);
      if (!previousModalLock) window.__axeUiModalOpen = false;
    };
  }, []);

  if (!info) return null;
  const act = (fn) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const result = fn();
      setNotice(result.ok ? '' : result.reason || 'That did not work.');
      setInfo(latest.current.getInfo());
      return result;
    } finally { busy.current = false; }
  };

  const isPlot = info.kind === 'plot';
  let body;
  if (!info.owned) {
    body = (
      <div className="space-y-3">
        <p className="text-sm text-slate-300">
          {isPlot
            ? `Level ground outside the walls of ${info.town}, ready for a house. Buy the land, then choose a design and the town's builders raise it for you.`
            : `An empty house in ${info.town}, furnished and ready to live in: both floors, the hearth and the loft.`}
        </p>
        <button type="button" disabled={silver < info.price}
          onClick={() => { const r = act(() => (isPlot ? townPropertyStore.buyPlot(info.id) : townPropertyStore.buyHouse(info.id))); if (r?.ok) setNotice(isPlot ? 'The plot is yours. Choose a house to build.' : 'Welcome home. The keys are yours.'); }}
          className="w-full rounded-xl border border-amber-400/50 bg-amber-900/35 hover:bg-amber-900/60 px-4 py-3 text-sm font-semibold text-amber-100 disabled:opacity-40 disabled:cursor-not-allowed">
          Buy for {fmt(info.price)} Silver
        </button>
      </div>
    );
  } else if (isPlot && info.design === null) {
    body = (
      <div className="space-y-3">
        <p className="text-sm text-slate-300">Choose a design. Every house is a {ARCHITECTURE[info.theme] || 'town house'} like the town&apos;s own, furnished on both floors. The builders take about {Math.round(BUILD_SECONDS / 60)} minutes.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {info.designs.map((d) => (
            <button key={d.id} type="button" onClick={() => setDesign(d.id)}
              className={`rounded-xl border px-3 py-2 text-left text-sm ${design === d.id ? 'border-cyan-300 bg-cyan-950/70 text-cyan-50' : 'border-white/15 bg-slate-900/70 hover:bg-slate-800'}`}>
              <div className="font-medium">{d.name}</div>
              <div className="text-xs text-amber-200">{fmt(BUILD_PRICES[d.id])} Silver</div>
            </button>
          ))}
        </div>
        <button type="button" disabled={silver < BUILD_PRICES[design]}
          onClick={() => { const r = act(() => townPropertyStore.build(info.id, design)); if (r?.ok) setNotice('The builders are on their way.'); }}
          className="w-full rounded-xl border border-amber-400/50 bg-amber-900/35 hover:bg-amber-900/60 px-4 py-3 text-sm font-semibold text-amber-100 flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed">
          <Hammer size={16}/> Build for {fmt(BUILD_PRICES[design])} Silver
        </button>
      </div>
    );
  } else if (isPlot && info.progress && !info.progress.finished) {
    body = <p className="text-sm text-slate-300">{info.progress.stage.label}. About {Math.ceil(info.progress.secondsLeft / 60)} minute{info.progress.secondsLeft > 60 ? 's' : ''} until your house is finished.</p>;
  } else {
    body = <p className="text-sm text-slate-300">This is your home. Walk in any time, and press E inside to rest.</p>;
  }

  return (
    <div className="absolute inset-0 z-[95] flex items-center justify-center bg-black/55 px-3 py-6 backdrop-blur-[3px] pointer-events-auto"
      onMouseDown={(event) => event.stopPropagation()}>
      <section role="dialog" aria-modal="true" aria-labelledby="town-property-title"
        className="w-full max-w-[520px] max-h-[85vh] overflow-hidden rounded-2xl border border-amber-400/45 bg-slate-950/95 shadow-2xl shadow-black/70 text-slate-100 flex flex-col">
        <header className="flex items-start gap-3 border-b border-amber-400/20 p-5 bg-gradient-to-r from-slate-900 via-slate-950 to-emerald-950/45">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-300/10 text-amber-100" aria-hidden>
            {isPlot ? <MapPin size={22}/> : <Home size={22}/>}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="town-property-title" className="font-semibold text-amber-100 text-lg">{info.name}</h2>
            <p className="text-xs text-slate-300 mt-1">{info.town}{info.owned ? ' · Yours' : ''}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 border border-white/15 hover:bg-white/10" aria-label="Close"><X size={18}/></button>
        </header>
        <div className="flex items-center justify-end border-b border-white/10 px-5 py-3 text-sm">
          <span className="font-semibold text-amber-200 tabular-nums">{fmt(Math.floor(silver))} Silver</span>
        </div>
        <div className="overflow-y-auto p-5">{body}</div>
        <footer className="px-5 py-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <span aria-live="polite" role="status">{notice || 'Saved to this character.'}</span>
          <button type="button" onClick={onClose} className="text-amber-200 hover:text-white">Close · Esc</button>
        </footer>
      </section>
    </div>
  );
}
