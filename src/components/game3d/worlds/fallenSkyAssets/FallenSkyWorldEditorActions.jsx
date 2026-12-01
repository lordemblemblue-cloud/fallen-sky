import React from "react";
import { Button } from "@/components/ui/button";

export default function FallenSkyWorldEditorActions({ status, onUndo, onRedo, onSave, onReload, onExport }) {
  return (
    <section className="grid gap-2 border-t border-border pt-3" aria-label="History and draft actions">
      <h3 className="font-semibold">History and drafts</h3>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onUndo}>Undo</Button>
        <Button type="button" size="sm" variant="outline" onClick={onRedo}>Redo</Button>
        <Button type="button" size="sm" onClick={onSave}>Save draft</Button>
        <Button type="button" size="sm" variant="outline" onClick={onReload}>Reload draft</Button>
        <Button type="button" size="sm" variant="outline" onClick={onExport}>Export JSON</Button>
      </div>
      <p className="text-xs text-muted-foreground">Drafts save in this browser only. Export JSON to move a manifest between projects.</p>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">{status}</p>
    </section>
  );
}
