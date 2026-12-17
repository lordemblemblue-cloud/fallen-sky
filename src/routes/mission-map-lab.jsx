import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';

// The viewer is deliberately not part of published builds. No production URL can mount it.
const MapLab = import.meta.env.DEV ? lazy(() => import('@/components/games/missionMapLab/MissionMapLab.jsx')) : null;

function MissionMapClosed() {
  return <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-[#080f1c] p-6 text-slate-100"><h1 className="text-2xl font-bold">Not available</h1><p className="text-slate-300">The mission map lab is a development-only tool.</p><a href="/" className="rounded-md border border-slate-500 px-4 py-2">Back to Games</a></main>;
}

function MissionMapRoute() {
  const loading = <main className="min-h-[100dvh] bg-[#080f1c] p-8 text-slate-200">Opening mission map lab…</main>;
  return <ClientOnly fallback={loading}><Suspense fallback={loading}><MapLab /></Suspense></ClientOnly>;
}

export const Route = createFileRoute('/mission-map-lab')({
  head: () => ({ meta: [{ title: 'Mission Map Lab · Atom X Eve Games' }] }),
  component: import.meta.env.DEV ? MissionMapRoute : MissionMapClosed,
});
