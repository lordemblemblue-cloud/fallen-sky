import { useState } from 'react';
import { ArrowLeft, Download, FolderOpen, Gamepad2, Monitor, Play } from 'lucide-react';
import { inspectOutcastFiles, LOCAL_GAME_PROTOCOLS } from './localGameManifest.mjs';

const helper = '/launchers/Install-AXE-Outcast.ps1';

export default function LocalGameSetup() {
  const [inventory, setInventory] = useState(null);
  const [status, setStatus] = useState('');
  const launch = (uri) => {
    setStatus('Launch requested. If Windows does not open the game, finish local setup or repair the launcher below.');
    window.location.href = uri;
  };

  return (
    <main className="min-h-[100dvh] bg-[#080c13] px-5 py-6 text-slate-100 sm:px-12 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <a href="/" className="mb-10 inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white"><ArrowLeft size={17}/> Back to games</a>
        <section className="overflow-hidden rounded-2xl border border-slate-700/70 bg-[#111b29] shadow-2xl">
          <div className="border-b border-slate-700/70 bg-gradient-to-br from-[#253b52] via-[#172434] to-[#111b29] px-6 py-10 sm:px-10 sm:py-16">
            <p className="mb-3 flex items-center gap-2 text-sm text-slate-300"><Monitor size={16}/> Windows · Original local installation</p>
            <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">Star Wars Jedi Outcast</h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">Play your licensed installation in its original engine. The full campaign, missions, characters, NPCs, scripts, audio, save files and multiplayer remain in the game folder. No game files are hosted or uploaded by Atom X Eve Games.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" onClick={() => launch(LOCAL_GAME_PROTOCOLS.outcast)} className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-sky-200 px-5 font-semibold text-slate-950 hover:bg-white focus-visible:outline focus-visible:outline-offset-4"><Play size={18}/> Play campaign</button>
              <button type="button" onClick={() => launch(LOCAL_GAME_PROTOCOLS.outcastMultiplayer)} className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-slate-500 px-5 font-semibold hover:bg-slate-700"><Gamepad2 size={18}/> Multiplayer</button>
            </div>
            <p role="status" className="mt-3 text-sm text-slate-300">{status || 'Requires the Windows local helper. This website cannot verify that a native process opened.'}</p>
          </div>
          <div className="grid gap-8 px-6 py-8 sm:grid-cols-2 sm:px-10">
            <section aria-labelledby="setup-heading">
              <h2 id="setup-heading" className="mb-4 text-xl font-semibold">Migrate your complete game</h2>
              <ol className="list-decimal space-y-4 pl-5 text-sm leading-6 text-slate-300">
                <li>Download, extract or sync your entire authorized installation to a local Windows folder. Select the folder that contains <code>GameData</code> (or GameData itself), not a single mission.</li>
                <li><a href={helper} download className="inline-flex items-center gap-2 rounded-md bg-slate-700 px-3 py-2 text-white hover:bg-slate-600"><Download size={16}/> Download Windows migration helper</a></li>
                <li>Review the helper, open Windows PowerShell in its folder, then run <code className="block break-all rounded bg-black/30 px-2 py-2 text-xs text-slate-100">.\Install-AXE-Outcast.ps1</code>. Confirm the installation and select your full game folder. It copies the entire selected tree to your private local games directory and verifies every copied file's SHA-256 checksum. The original stays untouched.</li>
                <li>Return here, select Play campaign, and approve your browser's Windows app-launch prompt. Existing local saves copied with the installation remain available to the native engine. If your own execution policy blocks the script, consult your system administrator.</li>
              </ol>
              <p className="mt-4 text-xs leading-5 text-slate-400">Already installed? Run the helper with <code>-Action RegisterExisting</code> to configure it without copying. Use <code>-Action Uninstall</code> to remove the launcher registration only; your game files remain.</p>
            </section>
            <section aria-labelledby="checks-heading">
              <h2 id="checks-heading" className="mb-4 text-xl font-semibold">Preliminary installation check</h2>
              <p className="mb-3 text-sm leading-6 text-slate-300">Select the full game directory to check for its engine and base archives. This only examines filenames and non-empty sizes locally; nothing is uploaded.</p>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-500 px-4 py-3 text-sm hover:bg-slate-700 focus-within:outline"><FolderOpen size={18}/> Choose game folder
                <input className="sr-only" type="file" webkitdirectory="" multiple onChange={(event) => {
                  if (event.target.files?.length) setInventory(inspectOutcastFiles(event.target.files));
                  event.target.value = '';
                }}/>
              </label>
              {inventory && <div className="mt-4 rounded-lg border border-slate-600 p-4 text-sm" role="status">
                <p className="font-semibold">{inventory.missing.length ? 'Required files missing' : 'Required filenames found'}</p>
                {inventory.missing.length > 0 && <ul className="mt-2 list-disc pl-5 text-amber-200">{inventory.missing.map(name => <li key={name}>{name}</li>)}</ul>}
                <p className="mt-2 text-slate-300">Archive files: {inventory.archiveCount}. Multiplayer executable: {inventory.multiplayer ? 'found' : 'not found'}.</p>
                <p className="mt-2 text-slate-400">The Windows helper performs the copy and archive readability checks. A filename check cannot prove that all missions load.</p>
              </div>}
            </section>
          </div>
        </section>
      </div>
    </main>
  );
}
