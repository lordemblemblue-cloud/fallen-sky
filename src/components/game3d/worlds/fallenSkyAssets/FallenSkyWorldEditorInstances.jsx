import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { getFallenSkyAssetRecord } from "./catalog.mjs";

export default function FallenSkyWorldEditorInstances({ entries, selectedId, chunkSize, onSelect, onDuplicate, onRemove, onReset }) {
  const [search, setSearch] = useState("");
  const matchingEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return entries;
    return entries.filter((entry) => {
      const record = getFallenSkyAssetRecord(entry.uploadId);
      return (entry.instanceId + " " + entry.uploadId + " " + record.uploadedTitle).toLowerCase().includes(query);
    });
  }, [entries, search]);
  const visibleEntries = matchingEntries.slice(0, 120);
  return (
    <section className="grid gap-2 border-t border-border pt-3" aria-label="Placed modules">
      <h3 className="font-semibold">Placed modules ({entries.length})</h3>
      <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search placed modules" aria-label="Search placed modules" className="h-9 rounded-md border border-input bg-background px-3 text-sm" />
      <p className="text-xs text-muted-foreground">Showing {visibleEntries.length} of {matchingEntries.length} matches.</p>
      <div className="grid max-h-40 gap-1 overflow-y-auto">
        {visibleEntries.map((entry) => {
          const record = getFallenSkyAssetRecord(entry.uploadId);
          const chunk = Math.floor(entry.position.x / chunkSize) + "," + Math.floor(entry.position.z / chunkSize);
          return <Button key={entry.instanceId} type="button" size="sm" variant={entry.instanceId === selectedId ? "secondary" : "outline"} className="justify-start" onClick={() => onSelect(entry.instanceId)}>
            {record.uploadedTitle || entry.uploadId} · {entry.instanceId} · chunk {chunk}
          </Button>;
        })}
        {matchingEntries.length === 0 ? <p className="text-sm text-muted-foreground">No matching modules.</p> : null}
      </div>
      {selectedId ? <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onDuplicate}>Duplicate</Button>
        <Button type="button" size="sm" variant="outline" onClick={onRemove}>Remove</Button>
        <Button type="button" size="sm" variant="outline" onClick={onReset}>Reset module</Button>
      </div> : null}
    </section>
  );
}
