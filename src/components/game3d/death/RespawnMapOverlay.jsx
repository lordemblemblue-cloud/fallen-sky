// The death panel (owner, 2026-12-06 16:01 EST): "the players should at least be able to still see the 3D world, and it
// should just simply be a UI, small UI on the far right side that's translucent ... a translucent background with a
// shadow in the back of it that fades out just a tad bit of the UI behind it ... and it should show the locations that
// you should be [respawning at]". The body lies where it fell (death/playerDeathBody.mjs) and the world keeps drawing.
//
// What it offers comes from the world (the 'axeRespawnOptionsQuery' event): on the atlas its respawn points, nearest
// first and chosen (death/atlasRespawnPoints.mjs), with a small map of them around where the player fell; in a vortex
// dungeon or a raid, the way back out. Classic Wolfveil does not answer, and keeps its activated checkpoints, the town
// and a world-validated temporary landing near the body. The world validates and performs the landing before the panel
// restores HP.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Heart, Skull, Home, Navigation } from 'lucide-react';
import { getDeathState, setDeathPhase } from './deathStore';
import { setHP, getPlayerHUD } from '../playerHUDStore';
import { getAvailableRespawnPoints, getDefaultSpawnPoint, getRespawnPoint, saveCheckpointId } from '../mapSpawnPoints';
import { exitAXEDungeon, getAXEDungeonCheckpointPosition, getAXEDungeonState } from '../axe/dungeons/AXEDungeonStore';
import { NEARBY_RESPAWN_ID } from './nearbyRespawnRules.mjs';
import { rankRespawnPoints, respawnPointDetail } from './respawnChoices.mjs';
import { getAXEDungeonDefinition, getAXEDungeonRoom } from '../axe/dungeons/AXEDungeonSystem';
import { FALLEN_SKY_MAP_PICTURES } from '../hud/fallenSkyMapManifest.mjs';

const MAP_W = 300, MAP_H = 130;
const finitePoint = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.z);

/** The world's own offer for this place, asked synchronously; null where the world has none (Classic Wolfveil). */
function askWorld(deathPosition) {
  let answer = null;
  window.dispatchEvent(new CustomEvent('axeRespawnOptionsQuery', {
    detail: { deathPosition, respond: (value) => { if (Array.isArray(value?.points) && value.points.length) answer = value; } },
  }));
  return answer;
}

/** The part of the world the little map shows: where the player fell and the nearest points, a little room around. */
function mapView(death, points) {
  const shown = [death, ...points.filter(finitePoint).slice(0, 3)].filter(finitePoint);
  const xs = shown.map((p) => p.x), zs = shown.map((p) => p.z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  let halfW = Math.max(110, (Math.max(...xs) - Math.min(...xs)) * 0.62, (Math.max(...zs) - Math.min(...zs)) * 0.62 * (MAP_W / MAP_H));
  halfW = Math.min(halfW, 700);
  return { cx, cz, halfW, halfH: halfW * (MAP_H / MAP_W) };
}

function RespawnMiniMap({ death, points, selected, onPick, picture }) {
  const v = mapView(death, points);
  const r = v.halfW * 0.034;
  const b = picture?.bounds;
  return (
    <div className="relative shrink-0 overflow-hidden rounded-xl border border-white/15 bg-slate-950/50" style={{ aspectRatio: `${MAP_W} / ${MAP_H}` }}>
      <svg className="absolute inset-0 h-full w-full" viewBox={`${v.cx - v.halfW} ${-(v.cz + v.halfH)} ${v.halfW * 2} ${v.halfH * 2}`}
        preserveAspectRatio="xMidYMid meet" role="img" aria-label="Map of the respawn points near where you fell. North is up.">
        {picture && b
          ? <image href={picture.url} x={b.minX} y={-b.maxZ} width={b.maxX - b.minX} height={b.maxZ - b.minZ} preserveAspectRatio="none" opacity=".92" />
          : Array.from({ length: 9 }, (_, i) => {
            const step = v.halfW / 4, x = Math.round((v.cx - v.halfW) / step) * step + i * step, y = -(Math.round((v.cz + v.halfH) / step) * step) + i * step;
            return <g key={i} stroke="rgba(255,255,255,.08)" strokeWidth={r * 0.12}>
              <line x1={x} y1={-(v.cz + v.halfH)} x2={x} y2={-(v.cz - v.halfH)} /><line x1={v.cx - v.halfW} y1={y} x2={v.cx + v.halfW} y2={y} />
            </g>;
          })}
        {points.filter(finitePoint).map((p) => {
          const on = p.id === selected;
          return <g key={p.id} onClick={() => onPick(p.id)} style={{ cursor: 'pointer' }}>
            <title>{p.label}</title>
            <circle cx={p.x} cy={-p.z} r={on ? r * 1.35 : r} fill={on ? '#22d3ee' : '#0b2433'} stroke={on ? '#ffffff' : '#67e8f9'} strokeWidth={r * 0.32} />
          </g>;
        })}
        <circle cx={death.x} cy={-death.z} r={r * 0.85} fill="#fb7185" stroke="#3f0d18" strokeWidth={r * 0.25} />
        <circle cx={death.x} cy={-death.z} r={r * 1.7} fill="none" stroke="#fb7185" strokeWidth={r * 0.18} opacity=".5" />
      </svg>
      <div className="pointer-events-none absolute bottom-1 left-2 text-[10px] font-semibold uppercase tracking-widest text-white/70 [text-shadow:0_1px_2px_#000]">N ↑</div>
    </div>
  );
}

export default function RespawnMapOverlay() {
  const deathPosition = getDeathState().deathPosition;
  const deathPos = finitePoint(deathPosition) ? deathPosition : { x: 0, z: 0 };
  const session = getAXEDungeonState().activeSession;
  const dungeonCheckpoint = session ? getAXEDungeonCheckpointPosition() : null;
  const dungeonDef = session ? getAXEDungeonDefinition(session.dungeonId) : null;
  const dungeonRoom = session
    ? getAXEDungeonRoom(session.dungeonId, session.checkpointRoomId || session.currentRoomId) : null;

  // The world's offer (atlas, dungeon, raid), or Classic Wolfveil's checkpoints.
  const offer = useMemo(() => askWorld(deathPosition), [deathPos.x, deathPos.z]);
  const legacy = useMemo(() => (offer ? [] : rankRespawnPoints(deathPos, getAvailableRespawnPoints(), { limit: 6 })), [offer, deathPos.x, deathPos.z]);
  const [nearby, setNearby] = useState(null);
  const points = useMemo(() => offer ? offer.points : nearby ? [nearby, ...legacy] : legacy, [offer, nearby, legacy]);
  const [selected, setSelected] = useState(() => {
    if (offer) return offer.points[0].id;
    const saved = getRespawnPoint();
    return getAvailableRespawnPoints().some((p) => p.id === saved.id) ? saved.id : getDefaultSpawnPoint().id;
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const chosenByPlayer = useRef(false);

  // The pointer is needed for the panel: let go of the camera's pointer lock (the world still turns with a drag).
  useEffect(() => { try { if (document.pointerLockElement) document.exitPointerLock?.(); } catch { /* not supported */ } }, []);

  useEffect(() => {
    if (offer || !deathPosition || session) return undefined;
    let active = true;
    window.dispatchEvent(new CustomEvent('axeNearbyRespawnQuery', {
      detail: { deathPosition, respond: (point) => {
        if (!active || point?.id !== NEARBY_RESPAWN_ID || !point.temporary) return;
        const distance = Math.round(Math.hypot(point.x - deathPos.x, point.z - deathPos.z));
        setNearby({ ...point, distance, bearing: '' });
        if (!chosenByPlayer.current) setSelected(NEARBY_RESPAWN_ID);
      } },
    }));
    return () => { active = false; };
  }, [offer, deathPos.x, deathPos.z, session]);

  const chosen = points.find((p) => p.id === selected) || points[0] || getDefaultSpawnPoint();
  const pick = (id) => { chosenByPlayer.current = true; setSelected(id); setError(''); };

  // The world validates terrain and completes the teleport before the UI grants
  // HP. If its scene was torn down, remain dead rather than revive in midair.
  const request = (detail, onSuccess) => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    let answered = false;
    window.dispatchEvent(new CustomEvent('playerRespawn', {
      detail: { ...detail, respond: (response) => {
        if (answered) return;
        answered = true;
        setSubmitting(false);
        if (!response?.ok) { setError(response?.reason || 'No safe landing at that location. Select another spawn.'); return; }
        onSuccess(response);
        const { maxHP } = getPlayerHUD();
        setHP(maxHP);
        setDeathPhase('alive', { deathPosition: null });
      } },
    }));
    if (!answered) { setSubmitting(false); setError('The world is still loading. Try again once it is ready.'); }
  };
  const handleRespawn = () => {
    if (!chosen) return;
    request(chosen.temporary
      ? { source: NEARBY_RESPAWN_ID, spawnId: chosen.id, deathPosition }
      : { spawnId: chosen.id, deathPosition }, (resolved) => {
      if (session) exitAXEDungeon({ failed: true });
      // Only persist the checkpoint the world actually accepted. A hostile or
      // blocked spot may have forced a different, registered fallback.
      if (!offer && !chosen.temporary && resolved?.spawnId && resolved.spawnId !== NEARBY_RESPAWN_ID)
        saveCheckpointId(resolved.spawnId);
    });
  };
  const handleDungeonRespawn = () => {
    if (!session || !dungeonCheckpoint) return;
    request({
      ...dungeonCheckpoint, source: 'axe-dungeon-checkpoint',
      spawnId: session.checkpointRoomId || session.currentRoomId,
    }, () => {});
  };

  // Enter respawns at the chosen point; the arrow keys move the choice.
  const keys = useRef({});
  keys.current = { handleRespawn, points, selected, pick };
  useEffect(() => {
    const onKey = (event) => {
      if (event.target?.closest?.('input, textarea, [contenteditable="true"]')) return;
      const { handleRespawn: go, points: list, selected: now, pick: choose } = keys.current;
      if (event.key === 'Enter') { event.preventDefault(); go(); return; }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const i = Math.max(0, list.findIndex((p) => p.id === now));
      const next = list[(i + (event.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length];
      if (next) choose(next.id);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const picture = offer?.kind === 'atlas' ? FALLEN_SKY_MAP_PICTURES.atlas : null;
  const showMap = (offer?.kind === 'atlas' || !offer) && points.some(finitePoint);
  return (
    <>
      {/* a soft shade along the right edge, so the panel reads over a bright sky; the rest of the world stays clear */}
      <div className="pointer-events-none fixed inset-y-0 right-0 z-[199] w-[min(460px,100vw)] bg-gradient-to-l from-slate-950/35 via-slate-950/10 to-transparent" aria-hidden="true" />
      <section
        className="fixed right-3 top-1/2 z-[200] flex max-h-[88vh] w-[min(340px,calc(100vw-1.5rem))] -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-2xl border border-white/15 bg-slate-950/40 p-4 text-white shadow-[0_24px_70px_-12px_rgba(0,0,0,.75),0_0_0_1px_rgba(255,255,255,.04)] backdrop-blur-[6px] sm:right-5"
        role="dialog" aria-modal="false" aria-label="Choose where to respawn" data-testid="game3d-respawn-panel">
        <header>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.3em] text-rose-300">
            <Skull className="h-3.5 w-3.5" /> You died
          </div>
          <h2 className="mt-1 text-lg font-bold leading-tight tracking-wide">Choose where to return</h2>
          <p className="mt-0.5 text-xs text-slate-300">
            {offer?.kind === 'atlas' ? 'The nearest respawn point is chosen. Pick another on the map or the list.'
              : offer ? 'Your run here ends. You return to the open world.'
                : 'Nearby safe ground, the town, or checkpoints you have reached.'}
          </p>
        </header>
        {dungeonCheckpoint && (
          <button type="button" onClick={handleDungeonRespawn} disabled={submitting}
            className="rounded-xl border border-fuchsia-300/40 bg-fuchsia-400/15 px-3 py-2.5 text-left hover:bg-fuchsia-400/25 disabled:opacity-50">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-fuchsia-200">Dungeon checkpoint</span>
            <span className="mt-0.5 block text-sm font-semibold">Resume at {dungeonRoom?.name || 'your latest room'}</span>
            <span className="block text-xs text-slate-300">Continue {dungeonDef?.name || session.dungeonId} without abandoning the run.</span>
          </button>
        )}
        {showMap && <RespawnMiniMap death={deathPos} points={points} selected={chosen?.id} onPick={pick} picture={picture} />}
        <div className="flex flex-col gap-1.5" role="listbox" aria-label="Respawn points">
          {points.map((point, i) => {
            const on = point.id === chosen?.id;
            const Icon = point.default || point.kind === 'start' ? Home : point.temporary ? Navigation : MapPin;
            return (
              <button type="button" key={point.id} onClick={() => pick(point.id)} role="option" aria-selected={on}
                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition ${on ? 'border-cyan-300/80 bg-cyan-400/20' : 'border-white/10 bg-white/[.06] hover:border-cyan-300/40 hover:bg-white/10'}`}>
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${on ? 'text-cyan-200' : 'text-cyan-300/70'}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{point.label}</span>
                    {i === 0 && offer?.kind === 'atlas' && <span className="shrink-0 rounded-full bg-cyan-300/20 px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-cyan-100">Nearest</span>}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-300">{point.detail || respawnPointDetail(point)}</span>
                </span>
              </button>
            );
          })}
        </div>
        {error && <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-400/15 p-2.5 text-xs text-rose-100">{error}</p>}
        <button type="button" disabled={submitting} onClick={handleRespawn}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-cyan-400/90 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-950/40 transition hover:bg-cyan-300 disabled:opacity-50">
          <Heart className="h-4 w-4" />
          <span className="truncate">{submitting ? 'Checking the landing…' : `Respawn at ${chosen?.label || 'Town'}`}</span>
        </button>
        <p className="-mt-1.5 text-center text-[10px] text-slate-300/80">Enter to respawn · ↑ ↓ to choose · right-drag to look around</p>
      </section>
    </>
  );
}
