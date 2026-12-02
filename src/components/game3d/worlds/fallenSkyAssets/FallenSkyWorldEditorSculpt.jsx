import React from "react";

export default function FallenSkyWorldEditorSculpt({ value, onChange, hasSelection }) {
  const patch = (next) => onChange?.({ ...value, ...next });
  return (
    <section className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3" aria-label="Editor-only terrain sculpting">
      <div>
        <h3 className="text-sm font-semibold">Terrain sculpt brush</h3>
        <p className="text-xs text-muted-foreground">Authoring tool only · edits selected walkable terrain and never appears in player controls.</p>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>Enable brush</span>
        <input
          aria-label="Enable editor-only terrain sculpt brush"
          type="checkbox"
          checked={Boolean(value.enabled)}
          disabled={!hasSelection}
          onChange={(event) => patch({ enabled: event.target.checked })}
          className="h-4 w-4 accent-primary"
        />
      </label>
      <label className="grid gap-1 text-xs">
        <span>Brush action</span>
        <select
          aria-label="Terrain brush action"
          value={value.mode}
          onChange={(event) => patch({ mode: event.target.value })}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value="raise">Raise terrain</option>
          <option value="lower">Lower terrain</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs">
        <span>Brush radius: {Number(value.radius).toFixed(1)} m</span>
        <input aria-label="Terrain brush radius in meters" type="range" min="0.1" max="12" step="0.1" value={value.radius} onChange={(event) => patch({ radius: Number(event.target.value) })} />
      </label>
      <label className="grid gap-1 text-xs">
        <span>Height per pass: {Number(value.amount).toFixed(2)} m</span>
        <input aria-label="Terrain brush height per pass in meters" type="range" min="0.01" max="1" step="0.01" value={value.amount} onChange={(event) => patch({ amount: Number(event.target.value) })} />
      </label>
      <p className="text-xs text-muted-foreground">{hasSelection ? "Brush only edits tagged terrain surfaces on the selected module. Each drag is one undo step." : "Select a module to enable the brush."}</p>
    </section>
  );
}
