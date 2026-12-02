import { useEffect, useMemo, useState } from "react";
import { FALLEN_SKY_ASSET_CATALOG } from "./catalog.mjs";
import { createFallenSkyOpeningPilotManifest } from "./openingPilot.mjs";
import { createFallenSkyWorldAtlasDraftManifest } from "./worldAtlasDraft.mjs";

async function encodeLocalDraft(draft) {
  const json = JSON.stringify(draft);
  if (typeof CompressionStream === "undefined") return json;
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return "gzip:" + btoa(binary);
}

async function decodeLocalDraft(encoded) {
  if (!encoded.startsWith("gzip:")) return JSON.parse(encoded);
  if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot decompress saved world drafts.");
  const binary = atob(encoded.slice(5));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(stream).text());
}

export function useFallenSkyWorldEditor(runtime, options = {}) {
  const {
    storageKey = "fallen-sky-world-editor:draft-v1",
    selectedInstanceId,
    onSelectedInstanceChange,
    onSave,
  } = options;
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
    runtime?.selectModule(selectedInstanceId);
    setSelectedId(selectedInstanceId);
    setRevision((value) => value + 1);
  }, [runtime, selectedInstanceId]);

  const manifest = useMemo(() => runtime?.serialize?.() || null, [runtime, revision]);
  const entries = manifest?.entries || [];
  const activeId = selectedId || runtime?.selectedId || null;
  const selected = entries.find((entry) => entry.instanceId === activeId) || null;
  const selectedState = selected ? runtime.getState(selected.instanceId) : null;
  const moduleControls = selected ? runtime.getEditorControls(selected.instanceId) : [];
  const matchingAssets = useMemo(() => FALLEN_SKY_ASSET_CATALOG.filter((record) => {
    const title = String(record.uploadedTitle || record.uploadId).toLowerCase();
    const needle = search.trim().toLowerCase();
    return !needle || title.includes(needle) || record.uploadId.toLowerCase().includes(needle);
  }), [search]);

  useEffect(() => {
    if (matchingAssets.length && !matchingAssets.some((record) => record.uploadId === assetId)) {
      setAssetId(matchingAssets[0].uploadId);
    }
  }, [matchingAssets, assetId]);

  function refresh(message) {
    setRevision((value) => value + 1);
    if (message) setStatus(message);
  }
  function selectInstance(instanceId) {
    runtime.selectModule(instanceId);
    const entry = runtime.serialize().entries.find((candidate) => candidate.instanceId === instanceId);
    if (entry) runtime.focusView?.(entry.position);
    setSelectedId(instanceId);
    onSelectedInstanceChange?.(instanceId);
    refresh("Selected " + instanceId + ".");
  }
  function edit(key, rawValue, type) {
    if (!selected || (type === "number" && rawValue === "")) return;
    const value = type === "color" ? rawValue : Number(rawValue);
    const patch = key.startsWith("transform.")
      ? { transform: { [key.slice("transform.".length)]: value } }
      : { [key]: value };
    const validation = runtime.validateModuleUpdate(selected.instanceId, patch);
    if (!validation.valid) {
      setStatus(validation.errors.join(" "));
      setRevision((current) => current + 1);
      return;
    }
    runtime.updateModule(selected.instanceId, patch);
    refresh("Updated " + selected.instanceId + ".");
  }
  function addSelectedAsset() {
    const focus = runtime.focus || { x: 0, z: 0 };
    const created = runtime.addModule({ uploadId: assetId, position: { x: focus.x, y: 0, z: focus.z } });
    setSelectedId(created.instanceId);
    onSelectedInstanceChange?.(created.instanceId);
    refresh("Added " + created.uploadId + " as " + created.instanceId + ".");
  }
  function duplicateSelected() {
    if (!selected) return;
    const copy = runtime.duplicateModule(selected.instanceId);
    setSelectedId(copy.instanceId);
    onSelectedInstanceChange?.(copy.instanceId);
    refresh("Duplicated as " + copy.instanceId + ".");
  }
  function removeSelected() {
    if (!selected) return;
    runtime.removeModule(selected.instanceId);
    setSelectedId(null);
    onSelectedInstanceChange?.(null);
    refresh("Removed the module. Undo can restore it.");
  }
  function resetSelected() {
    if (!selected) return;
    runtime.resetModule(selected.instanceId);
    refresh("Reset module controls.");
  }
  async function saveDraft() {
    const current = runtime.serialize();
    let stored = typeof window === "undefined";
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(storageKey, await encodeLocalDraft(current));
        stored = true;
      } catch {
        stored = false;
      }
    }
    await onSave?.(current);
    setSavedDraft(current);
    setStatus(stored
      ? "Saved compressed local world draft (" + current.entries.length.toLocaleString() + " modules)."
      : "This draft exceeds browser storage. It is still loaded; use Export JSON to keep a copy.");
  }
  async function reloadDraft() {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(storageKey);
    let snapshot = savedDraft;
    try {
      if (raw) snapshot = await decodeLocalDraft(raw);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not read the saved world draft.");
      return;
    }
    if (!snapshot) {
      setStatus("No saved local draft was found.");
      return;
    }
    runtime.restore(snapshot);
    setSelectedId(null);
    onSelectedInstanceChange?.(null);
    refresh("Reloaded the saved local draft.");
  }
  function loadOpeningPilot() {
    if (!runtime) return;
    if (entries.length && typeof window !== "undefined"
      && !window.confirm("Replace the current local editor scene with the MAP02/MAP03 opening pilot?")) return;
    try {
      const pilot = createFallenSkyOpeningPilotManifest();
      runtime.restore(pilot);
      runtime.updateFocus({ x: 0, z: -13 });
      setSelectedId(null);
      onSelectedInstanceChange?.(null);
      refresh("Loaded the local MAP02/MAP03 proposal (" + pilot.entries.length + " modules). Story triggers and player spawn are not wired.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not load the local opening pilot.");
    }
  }
  function loadWorldAtlasDraft() {
    if (!runtime) return;
    if (entries.length && typeof window !== "undefined"
      && !window.confirm("Replace the current local editor scene with the 8 km world atlas draft?")) return;
    try {
      const atlas = createFallenSkyWorldAtlasDraftManifest();
      runtime.restore(atlas);
      runtime.focusView?.({ x: 0, y: 0, z: 0 });
      setSelectedId(null);
      onSelectedInstanceChange?.(null);
      refresh("Loaded the 8 km authoring proposal (" + atlas.entries.length.toLocaleString() + " modules). No player spawn or quest triggers are included.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not load the world atlas draft.");
    }
  }
  function exportDraft() {
    const current = runtime.serialize();
    const blob = new Blob([JSON.stringify(current, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "fallen-sky-world-draft.json";
    link.click();
    URL.revokeObjectURL(url);
    setStatus("Exported the current world manifest as JSON.");
  }
  function runHistory(action) {
    const changed = runtime[action]();
    refresh(changed
      ? (action === "undo" ? "Undid the last editor action." : "Redid the last editor action.")
      : "No editor action is available.");
  }

  return {
    search, setSearch, assetId, setAssetId, matchingAssets, entries, selected, selectedState,
    moduleControls, status, selectInstance, edit, addSelectedAsset, duplicateSelected,
    removeSelected, resetSelected, saveDraft, reloadDraft, loadOpeningPilot, loadWorldAtlasDraft, exportDraft, runHistory,
  };
}
