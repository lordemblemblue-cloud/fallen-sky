import { useState } from "react";
import FallenSkyWorldEditor from "./FallenSkyWorldEditor";
import FallenSkyWorldEditorViewport from "./FallenSkyWorldEditorViewport";

export default function FallenSkyWorldEditorLab() {
  const [runtime, setRuntime] = useState(null);
  const [selectedInstanceId, setSelectedInstanceId] = useState(null);
  const [sculpt, setSculpt] = useState({ enabled: false, mode: "raise", radius: 1.5, amount: 0.2 });
  const updateSculpt = (next) => setSculpt((current) => ({ ...current, ...next }));
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="relative z-10 flex h-16 items-center border-b border-border bg-card px-5">
        <div><h1 className="font-semibold">Fallen Sky modular world editor</h1><p className="text-xs text-muted-foreground">Place A01–A70 modules and save or export a world draft.</p></div>
      </header>
      <FallenSkyWorldEditorViewport onReady={setRuntime} selectedInstanceId={selectedInstanceId} sculpt={sculpt} />
      <FallenSkyWorldEditor runtime={runtime} selectedInstanceId={selectedInstanceId} onSelectedInstanceChange={setSelectedInstanceId} sculpt={sculpt} onSculptChange={updateSculpt} storageKey="fallen-sky-modular-world-lab:draft-v1" />
      {!runtime ? <p className="fixed bottom-4 right-4 z-40 rounded-lg border border-border bg-card p-3 text-sm text-muted-foreground">Starting the local editor scene…</p> : null}
      <p className="pointer-events-none fixed bottom-4 right-[25rem] z-20 max-w-sm rounded-lg border border-border bg-card/90 p-3 text-xs text-muted-foreground">Development sandbox. Drafts stay local until a map package is reviewed and registered.</p>
    </main>
  );
}
