import React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function FallenSkyWorldEditorPalette({ assets, search, setSearch, assetId, setAssetId, onAdd }) {
  return (
    <section className="grid gap-2 border-t border-border pt-3" aria-label="Asset palette">
      <h3 className="font-semibold">Asset palette</h3>
      <Input aria-label="Search modules" type="search" placeholder="Search A01–A70" value={search} onChange={(event) => setSearch(event.target.value)} />
      <select aria-label="Module to place" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={assetId} onChange={(event) => setAssetId(event.target.value)}>
        {assets.map((record) => <option key={record.uploadId} value={record.uploadId}>{record.uploadedTitle || record.uploadId}</option>)}
      </select>
      <Button type="button" onClick={onAdd} disabled={assets.length === 0}>Add module at focus</Button>
    </section>
  );
}
