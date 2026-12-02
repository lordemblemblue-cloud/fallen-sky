// The development map lab page: pick a registered map package (or the whole atlas), walk it with the controller's real
// numbers, switch realities through the streamer's transfer, teleport to anchors, and read what is drawn.
import { useEffect, useRef, useState } from 'react';
import { createMapLab } from './mapLabScene.js';

const panel = {
  position: 'absolute', top: 12, left: 12, width: 340, maxHeight: 'calc(100dvh - 24px)', overflow: 'auto',
  background: 'rgba(12,18,26,.86)', color: '#e8eef4', font: '12px/1.45 system-ui, sans-serif', padding: 12,
  borderRadius: 10, border: '1px solid rgba(160,190,220,.25)',
};
const row = { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', margin: '6px 0' };
const button = { background: '#26384a', color: '#e8eef4', border: '1px solid #45627e', borderRadius: 6, padding: '3px 8px', cursor: 'pointer' };

export default function MapLabPage() {
  const canvasRef = useRef(null);
  const labRef = useRef(null);
  const [s, setS] = useState(null);

  useEffect(() => {
    const lab = createMapLab({ canvas: canvasRef.current, onState: setS });
    labRef.current = lab;
    if (import.meta.env.DEV) globalThis.__fallenSkyMapLab = lab;
    return () => {
      lab.dispose();
      labRef.current = null;
      if (globalThis.__fallenSkyMapLab === lab) delete globalThis.__fallenSkyMapLab;
    };
  }, []);

  const lab = labRef.current;
  return (
    <main style={{ position: 'fixed', inset: 0, background: '#0b1118' }}>
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }} />
      <section style={panel} aria-label="Map lab controls">
        <h1 style={{ fontSize: 15, margin: '0 0 6px' }}>Fallen Sky map lab (development)</h1>
        {!s ? <p>Starting the renderer...</p> : (
          <>
            <div style={row}>
              <span>Renderer: <b>{s.backend}</b></span>
              <span style={{ opacity: 0.7 }}>({s.rendererKind}, {s.rendererReason})</span>
            </div>
            <div style={row}>
              <span>{s.fps} fps · {s.frameMs} ms · {s.triangles?.toLocaleString?.('en-US')} tris · {s.drawCalls} draws</span>
            </div>
            <div style={row}>
              <label>View{' '}
                <select value={s.mode} onChange={(e) => lab?.setMode(e.target.value)}>
                  <option value="play-world">Play world · opening valley</option>
                  <option value="package">One package (local frame)</option>
                  <option value="atlas">World atlas ({s.atlasPackages} placed)</option>
                </select>
              </label>
            </div>
            {s.mode === 'package' && <div style={row}>
              <label>Package{' '}
                <select value={s.packageId || ''} onChange={(e) => lab?.selectPackage(e.target.value)} disabled={!s.packages.length}>
                  {!s.packages.length && <option value="">none registered yet</option>}
                  {s.packages.map((id) => <option key={id} value={id}>{id}</option>)}
                </select>
              </label>
            </div>}
            <div style={row}>
              <span>Reality: <b>{s.reality}</b></span>
              {['preserved', 'original', 'restored', 'fused'].filter((r) => r !== s.reality && (s.mode === 'atlas' || s.realities.includes(r))).map((r) => (
                <button key={r} type="button" style={button} onClick={() => lab?.transferTo(r)}>to {r}</button>
              ))}
            </div>
            {s.transfer && <div style={row}>Transfer: {s.transfer.state} → {s.transfer.toReality} [{s.transfer.ids.join(', ')}] {s.transfer.error}</div>}
            {s.note && <div style={{ ...row, color: '#ffcf8a' }}>{s.note}</div>}
            {s.error && <div style={{ ...row, color: '#ff9a8a' }}>{s.error}</div>}
            <div style={row}>
              <span>At {s.position.join(', ')} · cell {s.cell || '—'} · floor {s.floorId || 'none'}</span>
            </div>
            <div style={row}>
              {['cells', 'footprints', 'anchors', 'colliders'].map((k) => (
                <label key={k}><input type="checkbox" checked={!!s.overlays[k]} onChange={(e) => lab?.setOverlay(k, e.target.checked)} /> {k}</label>
              ))}
            </div>
            <div style={row}>
              <label><input type="checkbox" checked={s.enforceSlope} onChange={(e) => lab?.setEnforceSlope(e.target.checked)} /> declared 44° slope limit (the live game does not apply it)</label>
            </div>
            <div style={row}>
              <button type="button" style={button} onClick={() => lab?.setOverhead(!s.view.overhead)}>{s.view.overhead ? 'Walker view' : 'Overhead view'}</button>
              <span style={{ opacity: 0.7 }}>WASD/arrows walk, Shift run, Space jump, drag to orbit, wheel to zoom</span>
            </div>
            <h2 style={{ fontSize: 13, margin: '10px 0 4px' }}>Loaded {s.mode === 'play-world' ? `(${s.totalLoadedEntries || 0} nearby modules)` : ''}</h2>
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              {s.entries.map((e) => <li key={`${e.id}${e.reality}`}>{e.id} · {e.reality} · {e.state}{e.pinned ? ' · preloaded' : ''}{e.error ? ` · ${e.error}` : ''}</li>)}
              {!s.entries.length && <li>nothing (no package near, or none registered)</li>}
            </ul>
            <h2 style={{ fontSize: 13, margin: '10px 0 4px' }}>Anchors (teleport)</h2>
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              {s.anchors.filter((a) => a.world).map((a) => (
                <li key={`${a.mapId}${a.id}${a.reality}${a.variant}`}>
                  <button type="button" style={{ ...button, padding: '1px 6px' }} onClick={() => lab?.teleport(a.world[0], a.world[2])}>{a.id}</button>
                  {' '}{a.mapId} · {a.reality}{a.variant !== 'base' ? ` · ${a.variant}` : ''}{a.proposed ? ' · PROPOSED' : ''}
                </li>
              ))}
              {!s.anchors.some((a) => a.world) && <li>no surveyed anchors loaded</li>}
            </ul>
            {s.problems.length > 0 && (
              <>
                <h2 style={{ fontSize: 13, margin: '10px 0 4px', color: '#ff9a8a' }}>Packages left out</h2>
                <ul style={{ margin: 0, paddingLeft: 16 }}>{s.problems.map((p) => <li key={p.path}>{p.id}: {p.errors.join('; ')}</li>)}</ul>
              </>
            )}
            <p style={{ opacity: 0.65, marginTop: 10 }}>
              {s.mode === 'play-world' ? 'This is a read-only preview of the streamed Play world. Its 8 km extent and outer landmarks remain proposed.' : <>Materials {JSON.stringify(s.materials.materials)} · atlas {s.materials.atlas}</>}
            </p>
          </>
        )}
      </section>
    </main>
  );
}
