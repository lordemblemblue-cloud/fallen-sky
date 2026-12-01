import React, { useEffect, useMemo, useState } from "react";
import { FALLEN_SKY_ASSET_CATALOG, getFallenSkyAssetRecord } from "./catalog.mjs";

const GENERAL_GEOMETRY_CONTROLS = [
  { key: "baseY", label: "Base elevation", type: "number", unit: "m", min: -100, max: 100, step: 0.1 },
  { key: "relief", label: "Surface relief", type: "number", unit: "m", min: 0, max: 20, step: 0.05 },
  { key: "slopeNS", label: "North–south grade", type: "number", unit: "m", min: -10, max: 10, step: 0.05 },
  { key: "slopeEW", label: "East–west grade", type: "number", unit: "m", min: -10, max: 10, step: 0.05 },
  { key: "density", label: "Scatter density", type: "number", min: 0, max: 4, step: 0.05 },
  { key: "variation", label: "Variation", type: "number", min: -100000, max: 100000, step: 1 },
  { key: "seed", label: "Deterministic seed", type: "number", min: 0, max: 4294967295, step: 1 },
  { key: "materialTint", label: "Material tint", type: "color" },
];

const TRANSFORM_CONTROLS = [
  { key: "transform.posX", label: "East (X)", unit: "m", step: 0.25 },
  { key: "transform.posY", label: "Elevation (Y)", unit: "m", step: 0.25 },
  { key: "transform.posZ", label: "North (Z)", unit: "m", step: 0.25 },
  { key: "transform.rotY", label: "Yaw", unit: "°", step: 1 },
  { key: "transform.scale", label: "Scale", step: 0.05, min: 0.01, max: 100 },
];

const panelStyle = {
  width: "min(380px, 94vw)",
  maxHeight: "min(82vh, 820px)",
  overflow: "auto",
  padding: 16,
  display: "grid",
  alignContent: "start",
  gap: 14,
  color: "#f7edcf",
  background: "rgba(10, 18, 34, 0.96)",
  border: "1px solid rgba(225, 183, 101, 0.7)",
  borderRadius: 12,
  boxShadow: "0 16px 48px rgba(0,0,0,.35)",
  fontFamily: "system-ui, sans-serif",
  fontSize: 13,
};
const rowStyle = { display: "grid", gridTemplateColumns: "minmax(0,1fr) 118px", alignItems: "center", gap: 10 };
const inputStyle = { boxSizing: "border-box", width: "100%", minWidth: 0, border: "1px solid #56627a", borderRadius: 6, background: "#111c31", color: "#fff4d8", padding: "7px 8px" };
const buttonStyle = { border: "1px solid #a98b52", borderRadius: 7, background: "#17243b", color: "#ffedc1", padding: "8px 10px", cursor: "pointer" };
const sectionStyle = { display: "grid", gap: 8, paddingTop: 10, borderTop: "1px solid rgba(225,183,101,.28)" };

function ControlField({ control, value, onChange }) {
  const inputType = control.type === "color" ? "color" : "number";
  return (
    <label style={rowStyle}>
      <span>{control.label}{control.unit ? " (" + control.unit + ")" : ""}</span>
      <input
        aria-label={control.label}
        type={inputType}
        value={value ?? ""}
        min={control.min}
        max={control.max}
        step={control.step}
        style={inputStyle}
        onChange={(event) => onChange(control.key, event.target.value, inputType)}
      />
    </label>
  );
}

export default function FallenSkyWorldEditor({
  runtime,
  storageKey = "fallen-sky-world-editor:draft-v1",
  selectedInstanceId,
  onSelectedInstanceChange,
  onSave,
  onClose,
  className = "",
}) {
  const [search, setSearch] = useState("");
  const [assetId, setAssetId] = useState("A01");
  const [selectedId, setSelectedId] = useState(null);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState("");
  const [savedDraft, setSavedDraft] = useState(null);

  useEffect(() => {
    if (selectedInstanceId === undefined) return;
    if (!selectedInstanceId) {
      setSelectedId(null);
      return;
    }
    try {
      runtime?.selectModule(selectedInstanceId);
      setSelectedId(selectedInstanceId);
      setRevision((value) => value + 1);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }, [runtime, selectedInstanceId]);

  const manifest = useMemo(() => {
    try {
      return runtime?.serialize?.() || null;
    } catch {
      return null;
    }
  }, [runtime, revision]);
  const entries = manifest?.entries || [];
  const activeId = selectedId || runtime?.selectedId || null;
  const selected = entries.find((entry) => entry.instanceId === activeId) || null;
  const selectedState = selected ? runtime.getState(selected.instanceId) : null;
  const matchingAssets = FALLEN_SKY_ASSET_CATALOG.filter((record) => {
    const title = String(record.uploadedTitle || record.uploadId);
    const needle = search.trim().toLowerCase();
    return !needle || title.toLowerCase().includes(needle) || record.uploadId.toLowerCase().includes(needle);
  });

  let moduleControls = [];
  if (selected) {
    try {
      moduleControls = runtime.getEditorControls(selected.instanceId) || [];
    } catch {
      moduleControls = [];
    }
  }

  function refresh(message = "") {
    setRevision((value) => value + 1);
    if (message) setStatus(message);
  }

  function selectInstance(instanceId) {
    try {
      runtime.selectModule(instanceId);
      setSelectedId(instanceId);
      onSelectedInstanceChange?.(instanceId);
      refresh("Selected " + instanceId + ".");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  function edit(key, rawValue, type) {
    if (!selected) return;
    const value = type === "color" ? rawValue : Number(rawValue);
    if (type === "number" && rawValue === "") return;
    const patch = key.startsWith("transform.")
      ? { transform: { [key.slice("transform.".length)]: value } }
      : { [key]: value };
    try {
      const validation = runtime.validateModuleUpdate(selected.instanceId, patch);
      if (!validation.valid) throw new Error(validation.errors.join(" "));
      runtime.updateModule(selected.instanceId, patch);
      refresh("Updated " + selected.instanceId + ".");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setRevision((revisionValue) => revisionValue + 1);
    }
  }

  function addSelectedAsset() {
    try {
      const focus = runtime.focus || { x: 0, z: 0 };
      const created = runtime.addModule({
        uploadId: assetId,
        position: { x: focus.x, y: 0, z: focus.z },
      });
      setSelectedId(created.instanceId);
      onSelectedInstanceChange?.(created.instanceId);
      refresh("Added " + created.uploadId + " as " + created.instanceId + ".");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  function duplicateSelected() {
    if (!selected) return;
    try {
      const copy = runtime.duplicateModule(selected.instanceId);
      setSelectedId(copy.instanceId);
      onSelectedInstanceChange?.(copy.instanceId);
      refresh("Duplicated as " + copy.instanceId + ".");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  function removeSelected() {
    if (!selected) return;
    try {
      runtime.removeModule(selected.instanceId);
      setSelectedId(null);
      onSelectedInstanceChange?.(null);
      refresh("Removed the selected module. Undo can restore it.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function saveDraft() {
    try {
      const current = runtime.serialize();
      if (typeof window !== "undefined") window.localStorage.setItem(storageKey, JSON.stringify(current));
      setSavedDraft(current);
      await onSave?.(current);
      setStatus("Saved a local world draft (" + current.entries.length + " modules).");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  function reloadDraft() {
    try {
      const raw = typeof window === "undefined" ? null : window.localStorage.getItem(storageKey);
      const snapshot = raw ? JSON.parse(raw) : savedDraft;
      if (!snapshot) throw new Error("No saved local draft was found.");
      runtime.restore(snapshot);
      setSelectedId(null);
      onSelectedInstanceChange?.(null);
      refresh("Reloaded the saved local draft.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  function exportDraft() {
    try {
      const current = runtime.serialize();
      if (typeof document === "undefined" || typeof URL === "undefined") return;
      const blob = new Blob([JSON.stringify(current, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "fallen-sky-world-draft.json";
      link.click();
      URL.revokeObjectURL(url);
      setStatus("Exported the current world manifest as JSON.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  function runHistory(action) {
    try {
      const changed = runtime[action]();
      refresh(changed ? (action === "undo" ? "Undid the last editor action." : "Redid the last editor action.") : "No editor action is available.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  if (!runtime) {
    return <aside className={className} style={panelStyle} role="region" aria-label="Fallen Sky world editor">Attach the existing scene runtime to open the editor.</aside>;
  }

  return (
    <aside className={className} style={panelStyle} role="region" aria-label="Fallen Sky world editor">
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <strong style={{ fontSize: 16 }}>World editor</strong>
          <div style={{ opacity: 0.75, marginTop: 3 }}>A01–A70 · existing Three.js scene</div>
        </div>
        {onClose ? <button type="button" style={buttonStyle} onClick={onClose} aria-label="Close world editor">Close</button> : null}
      </header>

      <section style={sectionStyle} aria-label="Asset palette">
        <strong>Asset palette</strong>
        <input aria-label="Search modules" type="search" placeholder="Search A01–A70" value={search} style={inputStyle} onChange={(event) => setSearch(event.target.value)} />
        <select aria-label="Module to place" value={assetId} style={inputStyle} onChange={(event) => setAssetId(event.target.value)}>
          {matchingAssets.map((record) => <option key={record.uploadId} value={record.uploadId}>{record.uploadedTitle || record.uploadId}</option>)}
        </select>
        <button type="button" style={buttonStyle} onClick={addSelectedAsset}>Add module at focus</button>
      </section>

      <section style={sectionStyle} aria-label="Placed modules">
        <strong>Placed modules ({entries.length})</strong>
        <div style={{ maxHeight: 150, overflow: "auto", display: "grid", gap: 5 }}>
          {entries.map((entry) => {
            const record = getFallenSkyAssetRecord(entry.uploadId);
            return (
              <button key={entry.instanceId} type="button" style={{ ...buttonStyle, textAlign: "left", borderColor: entry.instanceId === activeId ? "#ffd47f" : "#56627a" }} onClick={() => selectInstance(entry.instanceId)}>
                {record.uploadedTitle || entry.uploadId} · {entry.instanceId} · chunk {Math.floor(entry.position.x / runtime.chunkSize)},{Math.floor(entry.position.z / runtime.chunkSize)}
              </button>
            );
          })}
          {entries.length === 0 ? <span style={{ opacity: 0.75 }}>No modules placed yet.</span> : null}
        </div>
        {selected ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button type="button" style={buttonStyle} onClick={duplicateSelected}>Duplicate</button>
            <button type="button" style={buttonStyle} onClick={removeSelected}>Remove</button>
            <button type="button" style={buttonStyle} onClick={() => { runtime.resetModule(selected.instanceId); refresh("Reset module controls."); }}>Reset module</button>
          </div>
        ) : null}
      </section>

      {selected && selectedState ? (
        <>
          <section style={sectionStyle} aria-label="Transform controls">
            <strong>Position and transform</strong>
            {TRANSFORM_CONTROLS.map((control) => (
              <ControlField key={control.key} control={control} value={selectedState.transform?.[control.key.slice("transform.".length)]} onChange={edit} />
            ))}
          </section>

          <section style={sectionStyle} aria-label="Geometry and material controls">
            <strong>Geometry and materials</strong>
            {GENERAL_GEOMETRY_CONTROLS.map((control) => (
              <ControlField key={control.key} control={control} value={selectedState[control.key]} onChange={edit} />
            ))}
            {moduleControls.map((control) => (
              <ControlField key={control.key} control={control} value={selectedState[control.key]} onChange={edit} />
            ))}
          </section>
        </>
      ) : null}

      <section style={sectionStyle} aria-label="History and draft actions">
        <strong>History and drafts</strong>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button type="button" style={buttonStyle} onClick={() => runHistory("undo")}>Undo</button>
          <button type="button" style={buttonStyle} onClick={() => runHistory("redo")}>Redo</button>
          <button type="button" style={buttonStyle} onClick={saveDraft}>Save draft</button>
          <button type="button" style={buttonStyle} onClick={reloadDraft}>Reload draft</button>
          <button type="button" style={buttonStyle} onClick={exportDraft}>Export JSON</button>
        </div>
        <small>Drafts save in this browser only. Use Export JSON to move a manifest between projects.</small>
        <div role="status" aria-live="polite" style={{ minHeight: 18, color: "#f5d490" }}>{status}</div>
      </section>
    </aside>
  );
}
