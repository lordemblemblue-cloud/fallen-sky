import React from "react";
import { Button } from "@/components/ui/button";
import { getFallenSkyAssetRecord } from "./catalog.mjs";

export default function FallenSkyWorldEditorInstances({ entries, selectedId, chunkSize, onSelect, onDuplicate, onRemove, onReset }) {
  return (
    <section className="grid gap-2 border-t border-border pt-3" aria-label="Placed modules">
      <h3 className="font-semibold">Placed modules ({entries.length})</h3>
      <div className="grid max-h-40 gap-1 overflow-y-auto">
        {entries.map((entry) => {
          const record = getFallenSkyAssetRecord(entry.uploadId);
          const chunk = Math.floor(entry.position.x / chunkSize) + "," + Math.floor(entry.position.z / chunkSize);
          return <Button key={entry.instanceId} type="button" size="sm" variant={entry.instanceId === selectedId ? "secondary" : "outline"} className="justify-start" onClick={() => onSelect(entry.instanceId)}>
            {record.uploadedTitle || entry.uploadId} · {entry.instanceId} · chunk {chunk}
          </Button>;
        })}
        {entries.length === 0 ? <p className="text-sm text-muted-foreground">No modules placed yet.</p> : null}
      </div>
      {selectedId ? <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onDuplicate}>Duplicate</Button>
        <Button type="button" size="sm" variant="outline" onClick={onRemove}>Remove</Button>
        <Button type="button" size="sm" variant="outline" onClick={onReset}>Reset module</Button>
      </div> : null}
    </section>
  );
}
