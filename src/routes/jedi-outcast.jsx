import { createFileRoute } from '@tanstack/react-router';
import JediOutcastPage from '@/components/jediOutcast/JediOutcastPage';
import { JEDI_OUTCAST_RELEASED } from '@/components/games/hub/gamesHubCatalog.mjs';

// Game #4 on the Adam X Eve Games hub. The release switch in the hub catalog
// guards both the hub tile and this direct link.
function JediOutcastComingSoon() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[#03060f] px-6 text-white">
      <section className="w-full max-w-lg rounded-2xl border border-slate-600/50 bg-[#0c1830] p-8 text-center shadow-2xl" aria-labelledby="jedi-outcast-coming-soon">
        <h1 id="jedi-outcast-coming-soon" className="mb-3 text-4xl font-extrabold">Coming Soon</h1>
        <p className="mb-8 text-slate-300">Jedi Outcast is not available yet.</p>
        <a href="/" className="inline-flex rounded-lg border border-slate-400/50 px-6 py-3 font-semibold text-white hover:bg-slate-700">Back to Games</a>
      </section>
    </main>
  );
}

export const Route = createFileRoute('/jedi-outcast')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Jedi Outcast · Adam X Eve Games' }] }),
  component: JEDI_OUTCAST_RELEASED ? JediOutcastPage : JediOutcastComingSoon,
});
