import { JEDI_OUTCAST_CHAPTERS, JEDI_OUTCAST_MAPS } from './jediOutcastCampaign.mjs';

// The page the Jedi Outcast tile on the games hub opens. The game itself runs
// on a PC (OpenJK engine, built from jedi-outcast/ in this repository) with the
// player's own copy of the game files, which this app never hosts.
export default function JediOutcastPage() {
  return (
    <main className="min-h-[100dvh] bg-[#03060f] text-white" style={{ backgroundImage: 'url("/hub/jedi-outcast-backdrop.webp")', backgroundSize: 'cover', backgroundPosition: 'center', backgroundAttachment: 'fixed' }}>
      <div className="min-h-[100dvh] bg-[#03060f]/80 px-5 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-3xl">
          <a href="/" className="inline-flex rounded-lg border border-slate-400/50 px-4 py-2 text-sm font-semibold hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300">Back to Games</a>

          <header className="mt-8">
            <p className="text-sm uppercase tracking-[0.3em] text-sky-200">Adam X Eve Games</p>
            <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">Jedi Outcast</h1>
            <p className="mt-3 text-lg text-slate-300">The original single-player campaign, played on your PC with the OpenJK engine and your own copy of the game.</p>
          </header>

          <section className="mt-8 rounded-2xl border border-slate-600/50 bg-[#0c1830]/90 p-6" aria-labelledby="jo-play">
            <h2 id="jo-play" className="text-2xl font-bold">Play on your PC</h2>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-slate-200">
              <li>Get the Windows or Linux build of the game engine (the OpenJK single-player build in <code className="text-sky-200">jedi-outcast/</code>).</li>
              <li>Put it next to the game files from your own copy of Jedi Outcast (the four <code className="text-sky-200">.pk3</code> files in its GameData/base folder).</li>
              <li>Start <code className="text-sky-200">openjo_sp</code>, or use the sync tool's <code className="text-sky-200">play</code> command so your saves and settings follow you between PCs.</li>
            </ol>
            <p className="mt-4 text-sm text-slate-400">Game files are copyrighted, so they stay on your PC and are never uploaded here.</p>
          </section>

          <section className="mt-6 rounded-2xl border border-slate-600/50 bg-[#0c1830]/90 p-6" aria-labelledby="jo-data">
            <h2 id="jo-data" className="text-2xl font-bold">Your progress and saves</h2>
            <p className="mt-3 text-slate-200">The sync tool keeps your campaign progress, save slots and game settings in this app, where only you can read or change them.</p>
          </section>

          <section className="mt-6 rounded-2xl border border-slate-600/50 bg-[#0c1830]/90 p-6" aria-labelledby="jo-missions">
            <h2 id="jo-missions" className="text-2xl font-bold">The campaign: {JEDI_OUTCAST_MAPS.length} missions</h2>
            <ol className="mt-4 grid gap-4 sm:grid-cols-2">
              {JEDI_OUTCAST_CHAPTERS.map((chapter, index) => (
                <li key={`${chapter.place}-${index}`}>
                  <h3 className="font-semibold text-sky-200">{chapter.place}</h3>
                  <ul className="mt-1 space-y-1 text-slate-300">
                    {chapter.maps.map(([map, name]) => (
                      <li key={map}>{name} <code className="text-xs text-slate-500">map {map}</code></li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </main>
  );
}
