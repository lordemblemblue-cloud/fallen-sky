import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';

const MapLab = lazy(() => import('@/components/games/missionMapLab/MissionMapLab.jsx'));

function MissionMapRoute() {
  const loading = <main className="min-h-[100dvh] bg-[#080f1c] p-8 text-slate-200">Opening mission map lab…</main>;
  return <ClientOnly fallback={loading}><Suspense fallback={loading}><MapLab /></Suspense></ClientOnly>;
}

export const Route = createFileRoute('/mission-map-lab')({
  head: () => ({ meta: [{ title: 'Mission Map Lab · Atom X Eve Games' }] }),
  component: MissionMapRoute,
});
