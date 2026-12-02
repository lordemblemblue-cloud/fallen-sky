import React from "react";
import { Button } from "@/components/ui/button";
import FallenSkyWorldEditorActions from "./FallenSkyWorldEditorActions";
import FallenSkyWorldEditorInspector from "./FallenSkyWorldEditorInspector";
import FallenSkyWorldEditorInstances from "./FallenSkyWorldEditorInstances";
import FallenSkyWorldEditorPalette from "./FallenSkyWorldEditorPalette";
import FallenSkyWorldEditorSculpt from "./FallenSkyWorldEditorSculpt";
import { useFallenSkyWorldEditor } from "./useFallenSkyWorldEditor";

export default function FallenSkyWorldEditor(props) {
  const editor = useFallenSkyWorldEditor(props.runtime, props);
  if (!props.runtime) return <aside className="rounded-xl border border-border bg-card p-4 text-card-foreground">Attach the existing scene runtime to open the editor.</aside>;
  return (
    <aside className={"fixed inset-x-3 top-3 z-50 grid max-h-[94vh] content-start gap-4 overflow-y-auto rounded-xl border border-border bg-card p-4 text-card-foreground shadow-xl sm:inset-x-auto sm:right-4 sm:top-20 sm:w-96 sm:max-h-[82vh] " + (props.className || "")} role="region" aria-label="Fallen Sky world editor">
      <header className="flex items-center justify-between gap-3">
        <div><h2 className="text-base font-semibold">World editor</h2><p className="text-xs text-muted-foreground">A01–A70 · existing Three.js scene</p></div>
        {props.onClose ? <Button type="button" variant="outline" onClick={props.onClose}>Close</Button> : null}
      </header>
      <FallenSkyWorldEditorPalette assets={editor.matchingAssets} search={editor.search} setSearch={editor.setSearch} assetId={editor.assetId} setAssetId={editor.setAssetId} onAdd={editor.addSelectedAsset} />
      <FallenSkyWorldEditorInstances entries={editor.entries} selectedId={editor.selected?.instanceId} chunkSize={props.runtime.chunkSize} onSelect={editor.selectInstance} onDuplicate={editor.duplicateSelected} onRemove={editor.removeSelected} onReset={editor.resetSelected} />
      <FallenSkyWorldEditorSculpt value={props.sculpt} onChange={props.onSculptChange} hasSelection={Boolean(editor.selected)} />
      <FallenSkyWorldEditorInspector state={editor.selectedState} moduleControls={editor.moduleControls} onChange={editor.edit} />
      <FallenSkyWorldEditorActions status={editor.status} onUndo={() => editor.runHistory("undo")} onRedo={() => editor.runHistory("redo")} onSave={editor.saveDraft} onReload={editor.reloadDraft} onLoadOpeningPilot={editor.loadOpeningPilot} onLoadWorldAtlasDraft={editor.loadWorldAtlasDraft} onExport={editor.exportDraft} />
    </aside>
  );
}
