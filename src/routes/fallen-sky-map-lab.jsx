import { createFileRoute } from '@tanstack/react-router';
import { createElement, lazy, Suspense } from 'react';

// Development-only test page for the Fallen Sky map packages (MAP01 plug-in contract, docs/game3d/world-atlas/README.md):
// map select, anchor teleport, reality transfer through the streamer. Production builds show "Not available"; it is
// not linked from the game or the games menu, and it reads and writes no saves, quests or rewards.
const MapLabPage = lazy(() => import('@/components/game3d/worldAtlas/lab/MapLabPage.jsx'));

function MapLabClosed() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[#050b18] px-6 text-white">
      <section className="w-full max-w-lg rounded-2xl border border-slate-600/50 bg-[#0c1830] p-8 text-center" aria-labelledby="map-lab-closed">
        <h1 id="map-lab-closed" className="mb-3 text-3xl font-extrabold">Not available</h1>
        <p className="mb-8 text-slate-300">This Fallen Sky map test page runs on development builds only.</p>
        <a href="/" className="inline-flex rounded-lg border border-slate-400/50 px-6 py-3 font-semibold text-white hover:bg-slate-700">Back to Games</a>
      </section>
    </main>
  );
}

const loading = <main className="min-h-[100dvh] bg-[#0b1118] p-6 text-slate-200">Loading the map lab...</main>;
const MapLab = () => createElement(Suspense, { fallback: loading }, createElement(MapLabPage));

export const Route = createFileRoute('/fallen-sky-map-lab')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Fallen Sky map lab · development' }] }),
  component: import.meta.env.DEV ? MapLab : MapLabClosed,
});
