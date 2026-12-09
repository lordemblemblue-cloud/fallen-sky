import {getActiveCharacter} from './characterStore';
import React, { useEffect, useState, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { createClient } from '@base44/sdk';
import { getAppParams } from '@/lib/app-params';
import { useAuth } from '@/components/auth/AuthContext';
import { Users, Wifi, WifiOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { connectGuestWorldPresence, guestWorldPresenceUrl, guestWorldScene } from './network/guestWorldPresence.mjs';
import { connectNativeWorldPresence, fetchNativeWorldLobby } from './network/nativeWorldPresence.mjs';

// Selected browser rooms use the page-origin SDK proxy first, avoiding a
// separate realtime host when possible. Direct fallback uses the same room.
let worldProxyClient;
function getWorldProxyActors(){
  if(!worldProxyClient){
    const {appId,token,functionsVersion,appBaseUrl}=getAppParams();
    worldProxyClient=createClient({
      appId,token:token??undefined,functionsVersion,appBaseUrl,serverUrl:'',
      analytics:{enabled:false},options:{actorsTransport:'proxy'},
    });
  }
  return worldProxyClient.actors;
}

// Legacy authenticated channel only. Selected world rooms always use the native actor.
const WORLD_CHANNEL = 'game_world_main';
const MAX_PLAYERS = 20;
// A player is considered "online" if they've sent a heartbeat in this window.
const ONLINE_WINDOW_MS = 15000;
// How often we re-check the cap & sync the live online count.
// Lowered frequency (was 4s) to stay under the entity API rate limit when
// multiple in-world pollers are running concurrently.
const POLL_MS = 15000;

export default function GameWorldServerManager({ showHud = false, region = 'wolfveil', area = null, roomId = null, onRoomStatus }) {
  const { user } = useAuth();
  const [status, setStatus] = useState('connecting'); // connecting | connected | full | error
  const [onlineCount, setOnlineCount] = useState(null);
  const [reportedPopulation,setReportedPopulation]=useState(null);
  const count=onlineCount??reportedPopulation;
  useEffect(()=>{
    if(!roomId){setReportedPopulation(null);return;}
    let closed=false,busy=false;
    const refresh=async()=>{if(busy||closed)return;busy=true;try{const room=await fetchNativeWorldLobby(base44.actors,roomId);if(!closed)setReportedPopulation(room?.players??null);}finally{busy=false;}};
    void refresh();const timer=window.setInterval(refresh,6000);
    window.addEventListener('focus',refresh);
    return()=>{closed=true;window.clearInterval(timer);window.removeEventListener('focus',refresh);};
  },[roomId]);
  const [capacity,setCapacity]=useState(roomId?500:MAX_PLAYERS);
  const [roundTripMs,setRoundTripMs]=useState(null);
  const [nearbyCount,setNearbyCount]=useState(0);
  useEffect(()=>{
    const data={status,count,max:capacity,roundTripMs,roomId,nearbyCount};
    window.__game3dWorldPresence=data;
    window.dispatchEvent(new CustomEvent('game3dWorldPresence',{detail:data}));
    return ()=>{if(window.__game3dWorldPresence===data)window.__game3dWorldPresence=null;};
  },[status,count,capacity,roundTripMs,roomId,nearbyCount]);
  const joinedRef = useRef(false);
  const guestConnection = useRef(null);
  const guestScene = guestWorldScene(region, area);
  const guestSceneRef = useRef(guestScene);
  const lastPoseRef=useRef(null);
  useEffect(() => {
    if(guestSceneRef.current!==guestScene)lastPoseRef.current=null;
    guestSceneRef.current = guestScene;
    guestConnection.current?.setScene(guestScene);
  }, [guestScene]);
  useEffect(() => {
    if (user?.id && !roomId) return;
    // Default to the same native room-join model as Duelist. The old relay is
    // an explicit operator rollback only; a stale build URL cannot split the world.
    const url = !roomId && import.meta.env.VITE_GAME3D_PRESENCE_TRANSPORT === 'external'
      ? guestWorldPresenceUrl(import.meta.env.VITE_GAME3D_PRESENCE_WS_URL, window.location.hostname) : null;
    const callbacks = {
      initialScene: guestSceneRef.current,
      onEnvironment: environment => {
        window.__fallenSkyServerEnvironment=environment;
        window.dispatchEvent(new CustomEvent('fallenSkyServerEnvironment',{detail:environment}));
      },
      onStatus: data => { onRoomStatus?.({...data,roomId,environmentReady:data.environmentReady===true}); setStatus(data.status); setOnlineCount(data.count); setCapacity(data.max??MAX_PLAYERS); setRoundTripMs(data.roundTripMs??null); },
      onPlayers: players => {setNearbyCount(n=>n===players.length?n:players.length);window.dispatchEvent(new CustomEvent('multiplayerPlayersUpdate', {detail:{players,live:!url,source:roomId?'fallen-sky-native':undefined,roomId}}));},
    };
    // One permanent room; never connect to both transports or auto-failover
    // into a different population.
    const connection = url
      ? connectGuestWorldPresence({url, ...callbacks})
      : connectNativeWorldPresence({actors:base44.actors, ...(roomId?{roomId,requireEnvironment:true,preferProxy:true,getProxyActors:getWorldProxyActors}:{}), ...callbacks});
    guestConnection.current = connection;
    const diagnostics=()=>({
      ...(connection.getDiagnostics?.()||{transport:'external-relay',...window.__game3dWorldPresence}),
      renderedRemoteCount:window.__gw3dLegacyRemoteManager?.getVisibleCount?.()??window.__gw3dLegacyRemoteManager?.getRemotes?.()?.size??0,
    });
    window.__game3dGuestPresenceDiagnostics=diagnostics;
    const onPose = event => {if(!guestSceneRef.current)return;lastPoseRef.current={scene:guestSceneRef.current,world:window.__gw3dScene,pose:event.detail};connection.setCharacterName?.(getActiveCharacter()?.name);connection.setAppearance?.(window.__fallenSkyLocalAppearance);connection.update(event.detail);};
    // requestAnimationFrame pauses when a browser tab is hidden. Keep the last
    // real pose alive while its scene remains mounted, without inventing a pose.
    const heartbeat=()=>{const p=lastPoseRef.current;if(p&&p.scene===guestSceneRef.current&&p.world&&p.world===window.__gw3dScene){connection.setCharacterName?.(getActiveCharacter()?.name);connection.setAppearance?.(window.__fallenSkyLocalAppearance);connection.update(p.pose);}};
    const poseTimer=window.setInterval(heartbeat,1000);
    document.addEventListener('visibilitychange',heartbeat);window.addEventListener('focus',heartbeat);
    window.addEventListener('multiplayerLocalUpdate', onPose);
    return () => {
      window.clearInterval(poseTimer);document.removeEventListener('visibilitychange',heartbeat);window.removeEventListener('focus',heartbeat);lastPoseRef.current=null;
      window.removeEventListener('multiplayerLocalUpdate', onPose);
      if(window.__game3dGuestPresenceDiagnostics===diagnostics)delete window.__game3dGuestPresenceDiagnostics;
      connection.close(); guestConnection.current = null;
    };
  }, [user?.id, roomId, onRoomStatus]);

  useEffect(() => {
    if (!user?.id || roomId) return;
    setCapacity(MAX_PLAYERS);setRoundTripMs(null);
    let cancelled = false;

    // Join IMMEDIATELY on mount — don't wait for the DB poll. Capacity is
    // soft-enforced in the background polls below. This keeps the UI from
    // hanging on "Connecting..." if the DB query is slow or errors.
    //
    // IMPORTANT: dispatch on a microtask AND retry once on the next frame.
    // MultiplayerSystem is a sibling component — its `joinMultiplayerChannel`
    // listener is registered in a separate useEffect, and React's sibling
    // mount order is not guaranteed. Without this defer, the event can fire
    // before the listener exists and the world join is silently lost
    // (other players never appear). Two dispatches a frame apart guarantees
    // delivery regardless of mount order.
    const fireJoin = () => {
      window.dispatchEvent(new CustomEvent('joinMultiplayerChannel', {
        detail: { channelId: WORLD_CHANNEL, hostId: WORLD_CHANNEL, surface: 'game-world' },
      }));
    };
    Promise.resolve().then(fireJoin);                       // microtask: same tick, after current effects
    const retryHandle = requestAnimationFrame(fireJoin);    // next frame: belt-and-suspenders
    joinedRef.current = true;
    setStatus('connected');

    const checkAndJoin = async () => {
      try {
        const all = await base44.entities.PlayerState.filter({ channel_id: WORLD_CHANNEL });
        const now = Date.now();
        const live = (all || []).filter(
          (p) => p.player_id !== user.id && now - (p.last_update || 0) < ONLINE_WINDOW_MS,
        );
        const liveCount = live.length;
        if (cancelled) return;
        setOnlineCount(liveCount + 1);
        if (liveCount >= MAX_PLAYERS) setStatus('full'); else setStatus('connected');
      } catch (err) {
        if (cancelled) return;
        console.warn('[GameWorldServer] poll error (non-fatal):', err);
        // Keep status "connected" — the data channel still works peer-to-peer
        // even if the DB poll fails.
      }
    };

    checkAndJoin();
    const interval = setInterval(checkAndJoin, POLL_MS);
    toast.success(`Connected to world server`, { id: 'world-join', duration: 2000 });
    return () => { cancelled = true; clearInterval(interval); cancelAnimationFrame(retryHandle); };
  }, [user?.id]);


  // Follow the actual chat bottom rather than the minimap. Never reposition
  // the chat itself, and leave combat/PvP and the server presence logic alone.
  const pillRef = useRef(null);
  const [chatAnchor, setChatAnchor] = useState(null);
  useEffect(() => {
    if (!showHud) return;
    const chat = document.querySelector('.game3d-view .game3d-world-chat');
    if (!chat) return; // The original minimap-area fallback still applies.
    const update = () => {
      const bounds = chat.getBoundingClientRect();
      const pill = pillRef.current?.getBoundingClientRect();
      const pillWidth = pill?.width || 190;
      const pillHeight = pill?.height || 25;
      const left = Math.max(5, Math.min(bounds.left, window.innerWidth - pillWidth - 5));
      const stats=document.querySelector('[data-render-stats]');
      const statsBounds=stats?.getBoundingClientRect();
      const below = statsBounds&&statsBounds.width>0?Math.min(bounds.top-8-pillHeight,statsBounds.top-8-pillHeight):bounds.bottom + Math.min(6, Math.max(1, window.innerHeight - bounds.bottom - pillHeight - 4));
      const top = Math.max(4, Math.min(below, window.innerHeight - pillHeight - 3));
      setChatAnchor(previous => previous?.left === left && previous?.top === top
        ? previous : {left, top});
    };
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    resize?.observe(chat);
    const debug=document.querySelector('[data-render-stats]');if(debug)resize?.observe(debug);
    const changes = typeof MutationObserver !== 'undefined' ? new MutationObserver(update) : null;
    changes?.observe(chat, {attributes:true, attributeFilter:['class','style']});
    window.addEventListener('resize', update);
    // Debug panel can mount after the connection indicator.
    const layoutTimer=window.setInterval(update,1000);
    update();
    return () => {
      resize?.disconnect();
      changes?.disconnect();
      window.clearInterval(layoutTimer);window.removeEventListener('resize', update);
    };
  }, [showHud]);

  // Connection pill follows chat without affecting chat position
  const statusConfig = {
    offline: { color: 'text-white/60', bg: 'bg-white/5', border: 'border-white/20', label: 'Offline world' },
    connecting: { color: 'text-amber-300', bg: 'bg-amber-500/10', border: 'border-amber-400/30', label: 'Connecting...' },
    connected: { color: 'text-emerald-300', bg: 'bg-emerald-500/10', border: 'border-emerald-400/30', label: 'Online' },
    full: { color: 'text-red-300', bg: 'bg-red-500/10', border: 'border-red-400/30', label: 'Server Full' },
    error: { color: 'text-red-300', bg: 'bg-red-500/10', border: 'border-red-400/30', label: 'Connection Error' },
  };
  const cfg = statusConfig[status];
  const Icon = status === 'connected' ? Wifi : WifiOff;

  if(!showHud)return null; // presence polling continues; Settings owns the normal presentation.
  return (
    <div
      ref={pillRef}
      className="game3d-online-pill fixed z-40 pointer-events-none flex items-center gap-2 px-2 py-1 rounded-full text-[10px] font-medium tracking-wide backdrop-blur-md"
      style={{
        ...(chatAnchor ? {
          '--axe-connection-top': chatAnchor.top + 'px',
          '--axe-connection-left': chatAnchor.left + 'px',
        } : {}),
        background: 'rgba(10, 14, 20, 0.6)',
        border: `1px solid ${cfg.border.replace('border-', '').replace('/30', '')}`,
      }}
    >
      <Icon className={`w-3.5 h-3.5 ${cfg.color}`} />
      <span className={cfg.color}>{cfg.label}</span>
      {roomId&&<span className="text-white/70">S{roomId.slice(-1).padStart(2,'0')}</span>}
      <span className="text-white/30">·</span>
      <Users className="w-3 h-3 text-white/60" />
      <span className="text-white/80 font-mono">{count??'—'}/{capacity}</span>
      {roomId&&status==='connected'&&<span className="text-white/70">· {nearbyCount} nearby</span>}
      {status === 'full' && (
        <span className="text-red-300/80 ml-1">(Try again soon)</span>
      )}
    </div>
  );
}