import { useState, useEffect, useRef } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { base44 } from '@/api/base44Client';
import CharacterLoginScreen from '../components/game3d/CharacterLoginScreen';
import FallenSkyBetaNotice from '../components/game3d/FallenSkyBetaNotice';
import WorldEntryCurtain from '../components/game3d/WorldEntryCurtain';
import { worldCheckpointStore } from '../components/game3d/worldCheckpointStore';
import { questTestDestination } from '../components/game3d/threeroads/questTestDestinations.mjs';
import { setQuestTestRuntimePreview } from '../components/game3d/threeroads/questTestRuntime.mjs';
import GameWorld3D from '../components/game3d/GameWorld3D';
import {FALLEN_SKY_PLATFORM_MODE,PLATFORM_REGION,isPlatformRegion} from '../components/game3d/worlds/temporaryPlatform.mjs';
import {FALLEN_SKY_PLAY_REGION} from '../components/game3d/worlds/fallenSkyAssets/playWorld.mjs';
import {isFS2Dungeon,fs2TravelAllowed,fs2EntryLanding,fs2ReturnLanding} from '../components/game3d/worlds/fallenSky2/vortexTravel.mjs';
import {RAIDS,RAID_TRAVEL_SOURCES,isLocalDungeonRegion,isRaidRegion,raidReturnLanding,raidTravelAllowed} from '../components/game3d/worlds/raids/raidRegions.mjs';
import {isOwnerAtlasMapEnabled} from '../components/game3d/worlds/fallenSkyAtlas/atlasMode.mjs';
import {getPlayerHUD} from '../components/game3d/playerHUDStore';
import {startRestedWorldSession,stopRestedWorldSession} from '../components/game3d/restedXPStore';
import MobileTouchControls from '../components/mobile/MobileTouchControls';
import { createFallenTouchBridge } from '../components/mobile/fallenMobileTouchBridge.mjs';
import {WOLFVEIL_AREA_IDS,wolfveilAreaAtWorld} from '../components/game3d/wolfveil/streaming/WolfveilFiveAreaPlan.mjs';
import {wolfveilAreaScenesEnabled} from '../components/game3d/wolfveil/streaming/WolfveilAreaScenes.mjs';
import Game3DPerformanceBootstrap from '../components/game3d/performance/Game3DPerformanceBootstrap';
import {GAME3D_DISPLAY_SETTINGS_EVENT,readGame3DDisplaySettings,
  getGame3DUIScale,game3DViewportClass}
  from '../components/game3d/performance/Game3DDisplaySettings.mjs';
import '../components/game3d/performance/Game3DResponsiveDisplay.css';
import {game3dCharacterModel} from '../components/game3d/game3dCharacterModel';
import GameHUD from '../components/game3d/hud/GameHUD';
import WorldAnnouncementFeed from '../components/game3d/notifications/WorldAnnouncementFeed';
import WorldPvpControl from '../components/game3d/pvp/WorldPvpControl';
import Game3DHudLayoutEditor from '../components/game3d/hud/Game3DHudLayoutEditor';
import {readGame3DCommunityHUD,GAME3D_COMMUNITY_HUD_EVENT}
  from '../components/game3d/hud/game3dCommunityHUDSettings.mjs';
import '../components/game3d/hud/Game3DCommunityHUD.css';
import AXEQuestTrailMount from '../components/game3d/hud/AXEQuestTrailMount';
import AXEVerifiedQuestbookMount172 from '../components/game3d/axe/quests/AXEVerifiedQuestbookMount172';
import SoulEmporiumOverlay from '../components/game3d/premiumShop/SoulEmporiumOverlay';
import CharacterProgressionMenu from '../components/game3d/CharacterProgressionMenu';
import useAXEServiceMode from '../components/game3d/axe/services/useAXEServiceMode';
import AXEServiceWorkspace from '../components/game3d/axe/services/AXEServiceWorkspace';
import { getAXEServiceGroupForService } from '../components/game3d/axe/services/AXEServiceGroups.js';
import { getGame3DMenuShortcut, resolveGame3DMenuToggle } from '../components/game3d/axe/services/game3dMenuHotkeys.mjs';
import { normalizeAXEServiceRequest } from '../components/game3d/axe/services/AXEServiceRegistry';
import MultiplayerSystem from '../components/game/MultiplayerSystem';
import GameWorldServerManager from '../components/game3d/GameWorldServerManager';
import WorldSyncMount from '../components/game3d/network/WorldSyncMount';
import AXEWeaponIdentityMount from '../components/game3d/axe/weapons/AXEWeaponIdentityMount';
import AXEWeaponQuickSwitchMount from '../components/game3d/axe/weapons/AXEWeaponQuickSwitchMount';
import AXEMountFusionHUD from '../components/game3d/axe/progression/AXEMountFusionHUD';
import FriendsListPanel from '../components/game3d/social/FriendsListPanel';
import PartyPanel from '../components/game3d/social/PartyPanel';
import TradePanel from '../components/game3d/social/TradePanel';
import TradeSessionWatcher from '../components/game3d/social/TradeSessionWatcher';
import IncomingRequestToast from '../components/game3d/social/IncomingRequestToast';
import WorldChatPanel from '../components/game3d/social/WorldChatPanel';
import FactionAnnouncementTicker from '../components/game3d/axe/factions/FactionAnnouncementTicker';
import EchoChronicleOverlay from '../components/game3d/social/EchoChronicleOverlay';
import ChronicleBlueprintLibrary from '../components/game3d/chronicle/ChronicleBlueprintLibrary';
import MiniGamesHub from '../components/game3d/minigames/MiniGamesHub';
import '../components/game3d/hud/Game3DHUDPlacement.css';
import '../components/game3d/hud/FallenSkyCelestialWorld.css';
import CharacterVaultSync from '../components/game3d/character/CharacterVaultSync';
import GuestCharacterCloudSync from '../components/game3d/character/GuestCharacterCloudSync';
import DuelSystem from '../components/game3d/social/DuelSystem';
import DuelMarkers from '../components/game3d/social/DuelMarkers';
import NetworkBridgeMount from '../components/network/NetworkBridgeMount';
import NetworkBridgeHUD from '../components/network/debug/NetworkBridgeHUD';
import NetworkRemotesMount from '../components/network/remote/NetworkRemotesMount';
import LegacyRemotesVisibilityToggle from '../components/network/remote/LegacyRemotesVisibilityToggle';
import NetworkRemotesDebugOverlay from '../components/network/debug/NetworkRemotesDebugOverlay';
import NetworkValidationTelemetry from '../components/network/debug/NetworkValidationTelemetry';
import RenderStatsOverlay from '../components/game3d/debug/RenderStatsOverlay';
import { partyStore } from '../components/game3d/social/socialStores';
import GameWorldLootLayer from '../components/game3d/GameWorldLootLayer';
import ExplorationDiscoveryMount from '../components/game3d/exploration/ExplorationDiscoveryMount';
import EnemyPlayerSpawner from '../components/game3d/EnemyPlayerSpawner';
import RogueAIHPBarLayer from '../components/game3d/RogueAIHPBarLayer';
import ShopEffectsBridge from '../components/game3d/shop/shopEffectsBridge';
// Each action has its own dedicated send module — they do NOT share a code path.
import { sendFriendRequest } from '../components/game3d/social/friendRequest';
import { sendPartyInvite } from '../components/game3d/social/partyInvite';
import { sendTradeRequest } from '../components/game3d/social/tradeRequest';
import { sendDuelChallenge } from '../components/game3d/social/duelChallenge';
import {
  blockGame3DPlayer, reportGame3DPlayer, inviteGame3DClan,
  inviteGame3DCompetition, requestGame3DMountActivity,
} from '../components/game3d/social/game3dWorldInteractions';
import Game3DCompetitionInbox from '../components/game3d/social/Game3DCompetitionInbox';
import { useAuth } from '@/components/auth/AuthContext';
import { toast, Toaster } from 'react-hot-toast';
import { runOneTimeProgressionReset } from '../components/game3d/progression/oneTimeReset';
import SlashEffectLayer from '../components/game3d/SlashEffect';
import PauseMenu from '../components/game3d/PauseMenu';
import { GAME3D_OPEN_GRAPHICS_EVENT } from '../components/game3d/performance/Game3DModelDetail.mjs';
import FactionCommandModal from '../components/game3d/FactionCommandModal';
import WindRunEffect from '../components/game3d/WindRunEffect';
import LootPickupToast from '../components/game3d/LootPickupToast';
import LevelUpToastListener from '../components/game3d/LevelUpToastListener.jsx';
import Game3DAreaNotice from '../components/game3d/Game3DAreaNotice';
import GameStateProvider from '../components/game3d/state/GameStateProvider';
import CombatMusicTrigger from '../components/game3d/CombatMusicTrigger';
import DeathFlowController from '../components/game3d/death/DeathFlowController';
import ClanOverlay from '../components/game3d/clan/ClanOverlay';
import CinematicQuestDialogue from '../components/game3d/npc/CinematicQuestDialogue';
import {
  bindWorldAudio,
  teardownCombatMusic,
  isInCombat,
} from '../components/game3d/combatMusicController';
import {createGame3DEntryAudio}
  from '../components/game3d/audio/Game3DEntryAudio.mjs';

export default function GameView({ animationPreview = false } = {}) {
  const navigate = useNavigate();
  const touchBridgeRef = useRef(null);
  useEffect(() => {
    const bridge = createFallenTouchBridge(window);
    touchBridgeRef.current = bridge;
    return () => {
      bridge.dispose();
      if (touchBridgeRef.current === bridge) touchBridgeRef.current = null;
    };
  }, []);
  const { user } = useAuth();
  const [selectedRoom,setSelectedRoom]=useState(null);
  const [roomStatus,setRoomStatus]=useState(null);
  const [roomAttempt,setRoomAttempt]=useState(0);
  const chooseRoom=room=>{setRoomStatus(null);setSelectedRoom(room);setRoomAttempt(n=>n+1);};
  const [phase, setPhase] = useState('login'); // 'login' | 'world'
  const [worldEntryStatus,setWorldEntryStatus]=useState('idle'); // idle | loading | revealing | error
  const [worldReady,setWorldReady]=useState(false);
  useEffect(()=>{
    if(phase!=='world'||!worldReady||animationPreview)return;
    startRestedWorldSession();
    return stopRestedWorldSession;
  },[phase,worldReady,animationPreview]);
  const worldReadyRef=useRef(false);
  const readyModelUrlRef=useRef('');
  const [entryPreviewMode,setEntryPreviewMode]=useState('start');
  const [worldEntryError,setWorldEntryError]=useState('');
  const [worldEntryCycle,setWorldEntryCycle]=useState(0);
  const [playIntroCamera,setPlayIntroCamera]=useState(false);
  const [creatorOnLogin, setCreatorOnLogin] = useState(false);
  const [worldRegion,setWorldRegion]=useState(FALLEN_SKY_PLATFORM_MODE?PLATFORM_REGION:FALLEN_SKY_PLAY_REGION);
  // A five-area gate swaps to a new GameWorld3D scene, just like a dungeon portal.
  const [worldArea,setWorldArea]=useState('town');
  const [portalLanding,setPortalLanding]=useState(null);
  const lastWolfveilAreaRef=useRef('town');
  const [portalReturn,setPortalReturn]=useState(false);
  const [portalSpawnAtGate,setPortalSpawnAtGate]=useState(false);
  const vortexOriginRef=useRef(null); // remember portal source across dungeon remount
  const raidOriginRef=useRef(null); // where the player stood in the Fallen Sky world when they left for a raid
  const [workflowSpawn, setWorkflowSpawn] = useState(null);
  const questTestSessionRef = useRef(null);
  const [resumeCheckpoint, setResumeCheckpoint] = useState(null);
  const services = useAXEServiceMode();
  // The selected native room is mandatory for regular play. A failed admission
  // or exhausted connection watchdog returns to character selection, never offline play.
  useEffect(()=>{
    if(phase!=='world'||!selectedRoom||roomStatus?.roomId!==selectedRoom||!['error','full'].includes(roomStatus?.status))return;
    window.dispatchEvent(new Event('game3dCheckpointFlush'));
    setResumeCheckpoint(null);setCreatorOnLogin(false);setPlayIntroCamera(false);setWorldEntryStatus('idle');
    setWorldEntryError('Connection lost. Reconnect to the selected server before entering.');
    if(isLocalDungeonRegion(worldRegion)){setPortalLanding(null);raidOriginRef.current=null;setWorldRegion(FALLEN_SKY_PLAY_REGION);}
    setPhase('login');
  },[phase,selectedRoom,roomStatus?.roomId,roomStatus?.status,worldRegion]);

  const [storeOpen, setStoreOpen] = useState(false);
  const [progressionOpen, setProgressionOpen] = useState(false);
  const [requestedService, setRequestedService] = useState(null);
  const [requestedServiceItemId, setRequestedServiceItemId] = useState(null);
  const [requestedCharacterTab, setRequestedCharacterTab] = useState(null);
  const [friendsListOpen, setFriendsListOpen] = useState(false);
  const [clanOverlayOpen, setClanOverlayOpen] = useState(false);
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [factionOpen,setFactionOpen]=useState(false);
  const [hudEditing,setHudEditing]=useState(false);
  const [communityHUD,setCommunityHUD]=useState(()=>readGame3DCommunityHUD());
  const [displaySettings,setDisplaySettings]=useState(()=>readGame3DDisplaySettings());
  const [cssViewport,setCSSViewport]=useState(()=>({
    width:typeof window==='undefined'?1280:window.innerWidth,
    height:typeof window==='undefined'?720:window.innerHeight,
  }));
  useEffect(()=>{
    const onDisplay=event=>setDisplaySettings(event?.detail||readGame3DDisplaySettings());
    const onViewport=()=>setCSSViewport(old=>{
      const next={width:window.innerWidth,height:window.innerHeight};
      return next.width===old.width&&next.height===old.height?old:next;
    });
    window.addEventListener(GAME3D_DISPLAY_SETTINGS_EVENT,onDisplay);
    window.addEventListener('resize',onViewport,{passive:true});
    window.visualViewport?.addEventListener('resize',onViewport,{passive:true});
    return ()=>{
      window.removeEventListener(GAME3D_DISPLAY_SETTINGS_EVENT,onDisplay);
      window.removeEventListener('resize',onViewport);
      window.visualViewport?.removeEventListener('resize',onViewport);
    };
  },[]);
  useEffect(()=>{
    const onCommunity=event=>setCommunityHUD(event?.detail||readGame3DCommunityHUD());
    window.addEventListener(GAME3D_COMMUNITY_HUD_EVENT,onCommunity);
    return ()=>window.removeEventListener(GAME3D_COMMUNITY_HUD_EVENT,onCommunity);
  },[]);
  const [themeVolume, setThemeVolume] = useState(() => {
    const saved = parseFloat(localStorage.getItem('game_theme_volume'));
    return Number.isFinite(saved) ? saved : 0.5;
  });
  const entryAudioRef=useRef(null);

  // World creation reports readiness only after its player asset has loaded.
  // Never fade the entry screen based on a source-only scene-ready event.
  useEffect(()=>{
    const ready=event=>{
      readyModelUrlRef.current=event?.detail?.modelUrl||'';
      worldReadyRef.current=true;setWorldReady(true);
      setWorldEntryStatus(current=>current==='loading'?'revealing':current);
    };
    const teardown=()=>{worldReadyRef.current=false;readyModelUrlRef.current='';setWorldReady(false);};
    const failed=(event)=>{
      setWorldEntryError(event?.detail?.message||'The 3D world could not load.');
      setWorldEntryStatus(current=>current==='loading'?'error':current);
    };
    window.addEventListener('game3dWorldAvatarReady',ready);
    window.addEventListener('gw3dSceneTeardown',teardown);
    window.addEventListener('game3dWorldAvatarLoadError',failed);
    return ()=>{
      window.removeEventListener('game3dWorldAvatarReady',ready);
      window.removeEventListener('gw3dSceneTeardown',teardown);
      window.removeEventListener('game3dWorldAvatarLoadError',failed);
    };
  },[]);
  useEffect(()=>{
    if(worldEntryStatus!=='revealing')return undefined;
    const timer=window.setTimeout(()=>setWorldEntryStatus('idle'),920);
    return ()=>window.clearTimeout(timer);
  },[worldEntryStatus]);
  useEffect(()=>{
    if(worldEntryStatus!=='loading')return undefined;
    // A scene constructor can fail before the avatar loader fires. Never leave
    // the owner staring at an indefinite blank/blocked Game 3D entry.
    // While the world builds its shaders it reports progress (game3dWorldCompileProgress): only 30 s without any
    // counts as stuck. A gate hop remounts the world as a new scene: once that new scene exists it is loading, not
    // stuck, so after 30 s without progress it is rechecked every 15 s and gets up to 150 s from the hop in all (slow
    // devices take longer than 30 s to build an area and compile its WebGPU shaders). A first entry keeps 30 s without
    // progress (its scene was already built behind character selection). Load errors still show at once.
    const startScene=window.__gw3dScene,startedAt=performance.now();
    const giveUp=()=>{
      setWorldEntryError('Game 3D did not finish loading. Retry, or return to character selection and check the browser console.');
      setWorldEntryStatus(current=>current==='loading'?'error':current);
    };
    let timer=0;
    const check=()=>{
      const scene=window.__gw3dScene;
      if(scene&&scene!==startScene&&performance.now()-startedAt<150000){timer=window.setTimeout(check,15000);return;}
      giveUp();
    };
    timer=window.setTimeout(check,30000);
    const progress=()=>{window.clearTimeout(timer);timer=window.setTimeout(check,30000);};
    window.addEventListener('game3dWorldCompileProgress',progress);
    return ()=>{window.clearTimeout(timer);window.removeEventListener('game3dWorldCompileProgress',progress);};
  },[worldEntryStatus]);

  // One-time wipe: reset Halo + Title progression to zero so the player can
  // rebuild from scratch. Guarded by a versioned localStorage flag — runs
  // exactly once per browser.
  useEffect(() => { runOneTimeProgressionReset(); }, []);

  // Character login plays the owner's title theme; Game 3D exploration never
  // reuses it. Combat sounds/music and outdoor ambience remain separate.
  // The live world is already mounted behind character selection.
  useEffect(()=>{
    const music=createGame3DEntryAudio({
      initialVolume:themeVolume,
      inCombat:isInCombat,
    });
    entryAudioRef.current=music;
    // Combat transitions must never restart the character-selection theme
    // after the player presses Play, even after exiting a battle.
    bindWorldAudio(null,0);
    const unlock=()=>music.unlock();
    // Autoplay cannot be guaranteed before a gesture. The first Start,
    // character-selection, or PLAY click reliably unlocks sound instead.
    window.addEventListener('pointerdown',unlock,true);
    window.addEventListener('keydown',unlock,true);
    music.start();
    return ()=>{
      window.removeEventListener('pointerdown',unlock,true);
      window.removeEventListener('keydown',unlock,true);
      music.dispose();
      entryAudioRef.current=null;
      bindWorldAudio(null,0);
    };
  },[]);
  useEffect(()=>{
    entryAudioRef.current?.setPhase(phase);
    if(phase==='world'){
      // The intro is menu-only: do not attach its <Audio> element to
      // combat's "resume exploration music" callback.
      bindWorldAudio(null,0);
    }
  },[phase]);
  useEffect(()=>{entryAudioRef.current?.setRegion(worldRegion);},[worldRegion]);
  useEffect(()=>{if(phase==='login')teardownCombatMusic();},[phase]);
  // Returning to character selection must not carry an open in-world panel back
  // into the next world entry. Services, Character, the store, friends, clan and
  // the pause menu all keep the game's input flags set, so the re-entered world
  // ignored WASD until that panel was clicked closed again.
  useEffect(()=>{
    if(phase!=='login')return;
    services.controller.close();
    setPauseMenuOpen(false);
    setFactionOpen(false);
    setStoreOpen(false);
    setProgressionOpen(false);
    setRequestedService(null);
    setRequestedServiceItemId(null);
    setRequestedCharacterTab(null);
    setFriendsListOpen(false);
    setClanOverlayOpen(false);
    vortexOriginRef.current=null; // never carry a stale dungeon origin into a fresh Play
    raidOriginRef.current=null;
  },[phase,services.controller]);

  // Tear down combat audio when leaving GameView entirely.
  useEffect(() => () => teardownCombatMusic(), []);


  // Admin-only Three Roads test travel. This is an in-memory preview switch,
  // not a persistent URL/storage override; it resets on refresh or navigation.
  useEffect(() => {
    if (FALLEN_SKY_PLATFORM_MODE || phase !== 'world' || user?.role !== 'admin') return;
    const move = (target, returning = false) => {
      const area = wolfveilAreaAtWorld(target);
      if (!WOLFVEIL_AREA_IDS.includes(area)) {
        toast.error('Quest Test location is not available in this build.');
        return false;
      }
      services.controller.close();
      setPauseMenuOpen(false);
      setStoreOpen(false);
      setProgressionOpen(false);
      setPortalReturn(false);
      setPortalSpawnAtGate(false);
      setPortalLanding(returning
        ? { x: target.x, y: target.y, z: target.z, yaw: target.yaw }
        : null);
      setResumeCheckpoint(null);
      setWorldEntryError('');
      setWorldArea(area);
      lastWolfveilAreaRef.current = area;
      setWorldRegion('wolfveil');
      // A first-entry workflow target is validated against the loaded real
      // terrain and the occupied-footprint guard by GameWorld3D.
      setWorkflowSpawn(returning ? null : `X ${target.x}, Z ${target.z}`);
      worldReadyRef.current = false;
      setWorldReady(false);
      setWorldEntryStatus('loading');
      // Also remount when teleporting between places inside the same area.
      setWorldEntryCycle(cycle => cycle + 1);
      return true;
    };
    const onTravel = event => {
      const id = event?.detail?.destinationId;
      if (id === 'return') {
        const session = questTestSessionRef.current;
        if (!session) { toast.error('Previous position unavailable.'); return; }
        if (move(session.origin, true)) {
          setQuestTestRuntimePreview(null);
          questTestSessionRef.current = null;
        }
        return;
      }
      if (worldRegion !== 'wolfveil') {
        toast.error('Enter the Wolfveil overworld before selecting a test destination.');
        return;
      }
      const destination = questTestDestination(id);
      if (!destination) { toast.error('Unknown Quest Test destination.'); return; }
      if (!questTestSessionRef.current) {
        // Capture the real current spot BEFORE enabling test mode, so returning
        // never depends on a guessed location or a later test checkpoint.
        window.dispatchEvent(new Event('game3dCheckpointFlush'));
        const origin = worldCheckpointStore.read();
        if (origin?.region !== 'wolfveil') {
          toast.error('No safe return location saved. Enter Wolfveil and try again.');
          return;
        }
        questTestSessionRef.current = { origin };
      }
      setQuestTestRuntimePreview(!!destination.preview);
      if (!move(destination)) setQuestTestRuntimePreview(null);
    };
    window.addEventListener('game3dQuestTestTravel', onTravel);
    return () => window.removeEventListener('game3dQuestTestTravel', onTravel);
  }, [phase, user?.role, worldRegion, services.controller]);

  // Login/logout and route navigation must always leave regular play intact.
  useEffect(() => {
    if (phase === 'world' && user?.role === 'admin') return;
    if (questTestSessionRef.current) {
      questTestSessionRef.current = null;
      setQuestTestRuntimePreview(null);
    }
  }, [phase, user?.role]);
  useEffect(() => () => setQuestTestRuntimePreview(null), []);

  // Real portal crossings remount the same engine in a separate map scene.
  // The original Wolfveil terrain and its protected Luna mansion stay intact.
  useEffect(()=>{
    if(FALLEN_SKY_PLATFORM_MODE||phase!=='world')return;
    const onPortalTravel=(event)=>{
      const detail=event.detail||{};
      const target=detail.target;
      const landing=detail.landing;
      const areaTravel=target==='wolfveil-area'&&worldRegion==='wolfveil'&&
        WOLFVEIL_AREA_IDS.includes(detail.area)&&detail.area!==worldArea&&
        landing&&[landing.x,landing.y,landing.z].every(Number.isFinite)&&
        wolfveilAreaAtWorld(landing)===detail.area;
      const fs2Travel=fs2TravelAllowed(worldRegion,target,detail.source);
      const raidTravel=raidTravelAllowed(worldRegion,target,detail.source);
      if(!fs2Travel&&!raidTravel&&!areaTravel&&(target!=='wolfveil'||target===worldRegion||isLocalDungeonRegion(worldRegion)))return;
      // Not into a raid in the middle of a duel or while down.
      if(raidTravel&&isRaidRegion(target)&&(window.__activeDuel||!(getPlayerHUD()?.hp>0)))return;
      services.controller.close();
      setPauseMenuOpen(false);
      setStoreOpen(false);
      setProgressionOpen(false);
      window.dispatchEvent(new Event('game3dCheckpointFlush'));
      setWorkflowSpawn(null);
      setResumeCheckpoint(null);
      setWorldEntryError('');
      worldReadyRef.current=false;
      setWorldReady(false);
      setWorldEntryStatus('loading');
      if(fs2Travel){
        // Whitelisted native region pair; do not accept arbitrary event coordinates.
        // Keyed GameWorld3D remount disposes the previous scene and its geometry.
        setPortalReturn(false);
        setPortalSpawnAtGate(false);
        setPortalLanding(isFS2Dungeon(target)?fs2EntryLanding(target):fs2ReturnLanding(worldRegion,{atlas:isOwnerAtlasMapEnabled()}));
        setWorldRegion(target);
        return;
      }
      if(raidTravel){
        // Into a raid from the menu: remember where the player stood. Out of it (Leave raid, the raid's exit or
        // falling in battle): back there. The keyed remount builds the raid's scene and disposes it again.
        setPortalReturn(false);
        setPortalSpawnAtGate(false);
        if(isRaidRegion(target)){
          const at=window.__localPlayerPos;
          raidOriginRef.current=at&&[at.x,at.y,at.z].every(Number.isFinite)?{x:at.x,y:at.y,z:at.z}:null;
          setPortalLanding(null);
        }else{
          setPortalLanding(raidReturnLanding(raidOriginRef.current));
          raidOriginRef.current=null;
        }
        setWorldRegion(target);
        return;
      }
      if(detail.source==='death-respawn'&&target==='wolfveil'&&landing&&
        [landing.x,landing.y,landing.z].every(Number.isFinite)){
        // Unlike a normal dungeon return, a death choice explicitly names
        // the desired spawn. Load only its world area and validate ground at
        // the new scene's existing portalLanding entry point.
        const area=wolfveilAreaAtWorld(landing)||'town';
        setPortalReturn(false);
        setPortalSpawnAtGate(false);
        setPortalLanding({x:landing.x,y:landing.y,z:landing.z,
          yaw:Number.isFinite(landing.yaw)?landing.yaw:0});
        lastWolfveilAreaRef.current=area;
        setWorldArea(area);
        vortexOriginRef.current=null;
        setWorldRegion('wolfveil');
        return;
      }
      if(areaTravel){
        // The old region's WebGL scene is torn down by the keyed remount.
        // Do not keep it mounted invisibly behind the destination area.
        setPortalReturn(false);
        setPortalSpawnAtGate(false);
        // A rider who went through a gate arrives riding, facing on.
        setPortalLanding({x:landing.x,y:landing.y,z:landing.z,
          yaw:Number.isFinite(landing.yaw)?landing.yaw:0,
          heading:Number.isFinite(landing.heading)?landing.heading:null,
          mounted:landing.mounted===true});
        lastWolfveilAreaRef.current=detail.area;
        setWorldArea(detail.area);
        return;
      }
      setPortalLanding(null);
      setPortalSpawnAtGate(target==='wolfveil-caves'&&detail.spawnAtGate===true);
      if(target!=='wolfveil'){
        if(worldRegion==='wolfveil')lastWolfveilAreaRef.current=worldArea;
        vortexOriginRef.current=detail.sourcePortal==='vortex'?'vortex':null;
        setPortalReturn(false);
      }else{
        const fromVortex=vortexOriginRef.current==='vortex';
        setPortalReturn(fromVortex?'vortex':
          detail.returnToGate==='astral'?'astral':
          detail.returnToGate==='sumi'?'sumi':
          detail.returnToGate===true);
        // Returning from a cave/dungeon must restore the map containing
        // its entrance, not construct the whole valley or default to town.
        setWorldArea(lastWolfveilAreaRef.current);
        vortexOriginRef.current=null;
      }
      setWorldRegion(target);
    };
    window.addEventListener('game3dPortalTravel',onPortalTravel);
    return ()=>window.removeEventListener('game3dPortalTravel',onPortalTravel);
  },[phase,worldRegion,worldArea,services.controller]);

  // World server join is handled by GameWorldServerManager — it enforces the
  // 20-player cap and dispatches joinMultiplayerChannel only when capacity allows.

  // Player interaction menu actions — each action (friend / party / trade / duel)
  // is dispatched to its OWN dedicated module. They do not share a code path,
  // so each one can evolve its rules, side effects, and error messages
  // independently.
  useEffect(() => {
    // Shared error formatter for the generic codes that every send helper can throw.
    const formatError = (err, action) => {
      if (err?.code === 'cooldown') return { msg: err.message, icon: '⏳' };
      if (err?.code === 'rate_limit') return { msg: 'Server is busy — try again in a few seconds', error: true };
      if (err?.code === 'self') return { msg: "That's you!", error: true };
      if (err?.code === 'invalid') return { msg: 'Invalid target', error: true };
      return { msg: `Failed to send ${action}: ${err?.message || 'unknown error'}`, error: true };
    };
    const showError = (err, action) => {
      const f = formatError(err, action);
      if (f.error) toast.error(f.msg); else toast(f.msg, { icon: f.icon });
    };

    // ─── FRIEND ───
    const handleFriend = async (sender, receiver) => {
      try {
        await sendFriendRequest(sender, receiver);
        toast.success(`Friend request sent to ${receiver.name}`);
      } catch (err) {
        console.error('[Social/friend] failed:', err);
        if (err?.code === 'already_friends') toast(err.message, { icon: '🤝' });
        else showError(err, 'friend request');
      }
    };

    // ─── PARTY ───
    const handleParty = async (sender, receiver) => {
      try {
        await sendPartyInvite(sender, receiver, partyStore.get().partyId);
        toast.success(`Party invite sent to ${receiver.name}`);
      } catch (err) {
        console.error('[Social/party] failed:', err);
        if (err?.code === 'party_full') toast.error('Your party is full');
        else showError(err, 'party invite');
      }
    };

    // ─── TRADE ───
    const handleTrade = async (sender, receiver) => {
      try {
        await sendTradeRequest(sender, receiver);
        toast.success(`Trade request sent to ${receiver.name}`);
      } catch (err) {
        console.error('[Social/trade] failed:', err);
        showError(err, 'trade request');
      }
    };

    // ─── DUEL ───
    const handleDuel = async (sender, receiver) => {
      try {
        await sendDuelChallenge(sender, receiver);
        toast.success(`Duel challenge sent to ${receiver.name}`);
      } catch (err) {
        console.error('[Social/duel] failed:', err);
        if (err?.code === 'already_dueling') toast.error(err.message);
        else showError(err, 'duel challenge');
      }
    };

    const onAction = (e) => {
      const { action, playerId, playerName, region:interactionRegion } = e.detail || {};
      console.log('[Social] gamePlayerAction received:', { action, playerId, playerName, myId: user?.id });
      // The dedicated Echo listener handles two-player dialogue, not the old social handlers.
      if (action === 'talk') return;
      if (!playerId) { toast.error('No target player ID'); return; }
      if (!user?.id) { toast.error('You must be signed in'); return; }
      if (playerId === user.id) { toast.error("That's you!"); return; }
      const senderName = user.full_name || user.username || 'Player';
      const sender = { id: user.id, name: senderName };
      const receiver = { id: playerId, name: playerName };

      // Route to the dedicated handler — no shared try/catch, no shared switch.
      if (action === 'friend') handleFriend(sender, receiver);
      else if (action === 'party') handleParty(sender, receiver);
      else if (action === 'trade') handleTrade(sender, receiver);
      else if (action === 'duel') handleDuel(sender, receiver);
      else if (action === 'clan' || action === 'block' || action.startsWith('report:') || action.startsWith('compete:')) {
        void (async () => {
          try {
            if (action === 'clan') {
              await inviteGame3DClan(receiver.id);
              toast.success('Clan invitation sent to ' + receiver.name);
            } else if (action === 'block') {
              await blockGame3DPlayer(receiver.id);
              window.dispatchEvent(new Event('game3dBlockedListChanged'));
              toast.success(receiver.name + ' can no longer privately message you');
            } else if (action.startsWith('report:')) {
              await reportGame3DPlayer(receiver.id, action.slice(7), interactionRegion);
              toast.success('Report submitted for review');
            } else {
              await inviteGame3DCompetition(receiver.id, action.slice(8), interactionRegion);
              toast.success('Competition invitation sent to ' + receiver.name);
            }
          } catch (error) {
            showError(error, action.split(':')[0]);
          }
        })();
      }
      else console.warn('[Social] unknown action:', action);
    };
    window.addEventListener('gamePlayerAction', onAction);
    return () => window.removeEventListener('gamePlayerAction', onAction);
  }, [user?.id, user?.full_name, user?.username]);

  // Personal vault-overflow confirmations are handled by the docked system feed.

  // Mount menu commands go to the authenticated intent ledger. The world cannot
  // grant mount treasure or bond XP while its animations are still absent.
  useEffect(() => {
    if (phase !== 'world') return undefined;
    const onMountAction = event => {
      const { action, companionId, region:targetRegion } = event.detail || {};
      if (!user?.id || !action?.startsWith('mount:') || !companionId) return;
      void requestGame3DMountActivity(companionId, action.slice(6), targetRegion)
        .then(() => toast('Mount activity recorded — awaiting animation support', {icon:'🐾'}))
        .catch(error => toast.error(error?.message || 'Mount activity could not be saved'));
    };
    window.addEventListener('game3dMountAction', onMountAction);
    return () => window.removeEventListener('game3dMountAction', onMountAction);
  }, [phase, user?.id]);

  // Living Quest NPC interaction is now handled in-world by CinematicQuestDialogue
  // (mounted below), which listens for the same 'openLivingQuest' event.

  useEffect(() => {
    const onOpenHub = (event) => {
      services.controller.close();
      setRequestedService(null);
      setRequestedCharacterTab(event?.detail?.tab || 'inventory');
      setProgressionOpen(true);
    };
    window.addEventListener('axeOpenCharacterHub', onOpenHub);
    return () => window.removeEventListener('axeOpenCharacterHub', onOpenHub);
  }, [services.controller]);

  // NPCs keep their existing service identifiers and owned-item requests. C's
  // Services tab still uses the same controls and transaction gateway.
  useEffect(() => {
    const onService = (event) => {
      const serviceId = normalizeAXEServiceRequest(event?.detail?.service || 'reinforcement');
      const group = getAXEServiceGroupForService(serviceId);
      if (!group) return;
      setProgressionOpen(false);
      setStoreOpen(false);
      services.controller.open(group.id, { serviceId,
        itemId: event?.detail?.itemId || event?.detail?.instanceId || null });
    };
    window.addEventListener('axeServiceRequested', onService);
    return () => window.removeEventListener('axeServiceRequested', onService);
  }, [services.controller]);

  // Live-update audio volume when slider changes (without reloading the track)
  useEffect(() => {
    entryAudioRef.current?.setVolume(themeVolume);
    // This slider controls menu music while selecting a character, and the
    // outdoor ambience level in-world. It never resumes the intro track.
    localStorage.setItem('game_theme_volume', String(themeVolume));
  }, [themeVolume]);

  // The eight owner-assigned keys are captured before GameWorld3D's movement,
  // weapon and quest-debug listeners. Only one service/map/character menu lives
  // at a time; pressing the current key again closes it.
  useEffect(() => {
    if (phase !== 'world') return undefined;
    const onServiceKey = (event) => {
      const destination = getGame3DMenuShortcut(event);
      if (!destination || pauseMenuOpen || factionOpen || window.__axeDialogueOpen ||
        window.__axeTileInspectionEditing) return;
      event.preventDefault();
      event.stopImmediatePropagation?.();
      const currentGroup = services.controller.getSnapshot().groupId;
      const mapWasOpen = !!window.__axeWorldMapOpen;
      const toggle = resolveGame3DMenuToggle(destination, {
        groupId: currentGroup, mapOpen: mapWasOpen,
      });
      // The map is a separate HUD portal, not a station workspace.
      window.dispatchEvent(new Event('axeCloseWorldMap'));
      setStoreOpen(false);
      setFriendsListOpen(false);
      setClanOverlayOpen(false);

      if (destination === 'map') {
        services.controller.close();
        setProgressionOpen(false);
        setRequestedService(null);
        setRequestedServiceItemId(null);
        setRequestedCharacterTab(null);
        if (toggle.action === 'open') {
          window.dispatchEvent(new CustomEvent('axeOpenWorldMap', { detail: { force: true } }));
        }
        return;
      }

      if (destination === 'character') {
        // The former Attributes/Inventory/Companion CharacterProgressionMenu
        // is not the new C page. Always close it rather than reopening it.
        setProgressionOpen(false);
        setRequestedService(null);
        setRequestedServiceItemId(null);
        setRequestedCharacterTab(null);
        if (toggle.action === 'close') {
          // The second C closes Character from ANY of its subpages.
          services.controller.close();
        } else {
          // Reuse the same live Character/Appearance workspace.
          void services.controller.open('character', { serviceId: 'character' });
        }
        return;
      }

      setProgressionOpen(false);
      setRequestedService(null);
      setRequestedServiceItemId(null);
      setRequestedCharacterTab(null);
      if (toggle.action === 'close') services.controller.close();
      else void services.controller.open(toggle.groupId);
    };
    window.addEventListener('keydown', onServiceKey, true);
    return () => window.removeEventListener('keydown', onServiceKey, true);
  }, [phase, pauseMenuOpen, factionOpen, services.controller]);

  // Other in-world controls: TAB = Soul Emporium, G = Clan,
  // Shift+L = Friends, ESC = close overlay / pause.
  // Shift+C still cycles owned weapon roles; V is a companion combat ability.
  useEffect(() => {
    if (phase !== 'world') return;
    const onKey = (e) => {
      if (e.repeat) return;
      // The MMO Escape menu owns its captured ESC/Tab keys. Do not open
      // stores, clans or other HUD overlays behind its settings panels.
      if (pauseMenuOpen) return;
      if (factionOpen) { if(e.key==='Escape'){e.preventDefault();setFactionOpen(false);} return; }
      if (services.active) {
        if (e.key === 'Escape') { e.preventDefault(); services.controller.close(); }
        return; // Tab stays focus navigation; service clicks/keys never open combat overlays.
      }
      if (storeOpen) {
        // Keep C/G/L combat hotkeys from triggering underneath the store.
        // Tab remains native focus navigation, even while a search input is focused.
        if (e.key === 'Escape') {
          e.preventDefault();
          setStoreOpen(false);
        }
        return;
      }
      if (window.__axeDialogueOpen ||
        e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        setStoreOpen(true);
      } else if (e.shiftKey && e.code === 'KeyL') {
        e.preventDefault();
        setFriendsListOpen((v) => !v);
      } else if (!e.shiftKey && e.key.toLowerCase() === 'g') {
        setClanOverlayOpen((v) => !v);
      } else if (e.key === 'Escape') {
        // Close any open sub-panels first; otherwise toggle pause menu.
        if (storeOpen) setStoreOpen(false);
        else if (progressionOpen) {
          setProgressionOpen(false);
          setRequestedService(null);
          setRequestedServiceItemId(null);
          setRequestedCharacterTab(null);
        }
        else if (friendsListOpen) setFriendsListOpen(false);
        else if (clanOverlayOpen) setClanOverlayOpen(false);
        else {
          // Always discard any old expanded service strip before opening ESC.
          services.controller.close();
          setPauseMenuOpen((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, storeOpen, progressionOpen, friendsListOpen, clanOverlayOpen, pauseMenuOpen, factionOpen, services.active, services.controller]);

  // "Change graphics" on the world's low-graphics notice: open the pause menu (it goes to Settings -> Graphics).
  useEffect(() => {
    const openGraphics = () => { services.controller.close(); setPauseMenuOpen(true); };
    window.addEventListener(GAME3D_OPEN_GRAPHICS_EVENT, openGraphics);
    return () => window.removeEventListener(GAME3D_OPEN_GRAPHICS_EVENT, openGraphics);
  }, [services.controller]);


  const gameUIScale=getGame3DUIScale({...cssViewport,uiScale:displaySettings.uiScale});
  return (
    <div className="game3d-view fixed inset-0 bg-black overflow-hidden"
      style={{'--game3d-community-scale':communityHUD.scale*gameUIScale,
        '--game3d-ui-scale':gameUIScale}}
      data-celestial-world={phase === 'world' ? 'true' : undefined}
      data-display-class={game3DViewportClass(cssViewport)}
      data-interface-size={displaySettings.uiScale}
      data-service-mode={services.active ? 'true' : 'false'} data-services-open={services.active || services.expanded ? 'true' : 'false'}>
      {/* Hybrid host-authoritative simulation layer.
          Owns enemies / loot / pvp damage / player hp.
          GameWorld3D is becoming a renderer that reads from this. */}
      <GameStateProvider showDebugHUD={false}>
      {user?.id ? <CharacterVaultSync showStatus={false} /> : <GuestCharacterCloudSync showStatus={phase==='world'} />}
       <GameWorld3D key={worldRegion+':'+(worldRegion==='wolfveil'?worldArea:'')+':'+worldEntryCycle} region={worldRegion}
        worldArea={worldArea} portalLanding={portalLanding}
        entryMode={phase==='login'} entryPreviewMode={entryPreviewMode}
        entryCinematic={playIntroCamera}
        initialWorkflowTarget={workflowSpawn} workflowAllowed={user?.role==='admin'} portalReturn={portalReturn} portalSpawnAtGate={portalSpawnAtGate}
        resumeCheckpoint={resumeCheckpoint} animationPreview={animationPreview} />
      {phase === 'world' && <FallenSkyBetaNotice context="world" />}
      {/* Keep GPU governor/warmup, but relocate its floating GPU/FPS button to native Graphics settings. */}
      <Game3DPerformanceBootstrap region={worldRegion} showPanel={false} />
      <MobileTouchControls game="fallen"
        disabled={phase !== 'world' || !worldReady || services.active || services.expanded ||
          pauseMenuOpen || factionOpen || storeOpen || progressionOpen || hudEditing ||
          friendsListOpen || clanOverlayOpen}
        onMove={move => touchBridgeRef.current?.move(move)}
        onLook={(dx, dy) => touchBridgeRef.current?.look(dx, dy)}
        onActionDown={action => touchBridgeRef.current?.down(action)}
        onActionUp={action => touchBridgeRef.current?.up(action)} />
      {selectedRoom && <GameWorldServerManager key={selectedRoom+':'+roomAttempt} roomId={selectedRoom} onRoomStatus={setRoomStatus}
        region={phase==='world'&&!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)?worldRegion:null}
        area={worldRegion==='wolfveil'&&wolfveilAreaScenesEnabled()?worldArea:null}
        showHud={phase==='world'&&!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&communityHUD.online&&!services.active&&!services.expanded}/>}
      {phase==='login' ? (
        <>
          <CharacterLoginScreen liveWorld worldReady={worldReady} worldError={worldEntryError}
             selectedRoom={selectedRoom} roomStatus={roomStatus} onChooseRoom={chooseRoom}
             initialMusicVolume={themeVolume} onMusicVolumeChange={setThemeVolume}
            onEntryStepChange={setEntryPreviewMode}
            onPrepareWorld={async character=>{
              // A newly-created Eve/Adam may need a different GLB. Do not start
              // the orbit using the previous character or before its animation
              // controller is ready. Same-GLB appearance changes reuse the scene.
              const expected=game3dCharacterModel(character);
              if(worldReadyRef.current && readyModelUrlRef.current===expected)return;
              await new Promise((resolve,reject)=>{
                let timer;
                const cleanup=()=>{
                  window.clearTimeout(timer);
                  window.removeEventListener('game3dWorldAvatarReady',ready);
                  window.removeEventListener('game3dWorldAvatarLoadError',failed);
                  window.removeEventListener('game3dWorldCompileProgress',progress);
                };
                const ready=event=>{
                  if(event?.detail?.modelUrl!==expected)return;
                  cleanup();resolve();
                };
                const failed=event=>{cleanup();reject(new Error(event?.detail?.message||'Character model could not load.'));};
                const giveUp=()=>{cleanup();reject(new Error('Your character took too long to load. Retry world.'));};
                // The world reports progress while it builds its shaders: only 30 s without any counts as stuck.
                const progress=()=>{window.clearTimeout(timer);timer=window.setTimeout(giveUp,30000);};
                window.addEventListener('game3dWorldAvatarReady',ready);
                window.addEventListener('game3dWorldAvatarLoadError',failed);
                window.addEventListener('game3dWorldCompileProgress',progress);
                timer=window.setTimeout(giveUp,30000);
                // Close the mount/listener race if the actor arrived meanwhile.
                if(worldReadyRef.current && readyModelUrlRef.current===expected){cleanup();resolve();}
              });
            }}
            onRetryWorld={()=>{worldReadyRef.current=false;setWorldReady(false);setWorldEntryError('');setWorldEntryCycle(cycle=>cycle+1);}}
            workflowEnabled={!FALLEN_SKY_PLATFORM_MODE&&user?.role==='admin'} openCreator={creatorOnLogin}
            onPlay={(region=FALLEN_SKY_PLAY_REGION,target=null)=>{
              if(!selectedRoom||roomStatus?.roomId!==selectedRoom||(roomStatus?.status!=='connected'||!roomStatus?.environmentReady))throw new Error('Reconnect to your selected server and synchronize its world calendar before entering.');
              setCreatorOnLogin(false);
              setWorldEntryError('');
              const requestedRegion=target?'wolfveil':region==='forest'?'forest':FALLEN_SKY_PLAY_REGION;
               // Resume only in the selected world. Legacy Wolfveil checkpoints
               // remain intact but cannot route normal Play back to the old map.
               const savedCheckpoint=!target?worldCheckpointStore.read():null;
               const resume=savedCheckpoint?.region===requestedRegion?savedCheckpoint:null;
               const nextRegion = FALLEN_SKY_PLATFORM_MODE?PLATFORM_REGION:(resume?.region || requestedRegion);
               setResumeCheckpoint(resume);
               const nextArea=nextRegion==='wolfveil'?(wolfveilAreaAtWorld(resume)||'town'):'town';
               const switchingArea=nextRegion==='wolfveil'&&nextArea!==worldArea;
               setWorldArea(nextArea);
               lastWolfveilAreaRef.current=nextArea;
               setPortalLanding(null);
              // Wolfveil is ALREADY rendered below this menu; do not remount it.
              // Loading curtain applies only if a model or another region is pending.
              setWorldEntryStatus(nextRegion===worldRegion&&!switchingArea&&worldReadyRef.current?'idle':'loading');
              setPlayIntroCamera(false); // The gateway fades directly into gameplay, without an orbit cinematic.
              setPortalReturn(false);
              if(nextRegion!==worldRegion||switchingArea){
                worldReadyRef.current=false;
                setWorldReady(false);
              }
              setWorldRegion(nextRegion);
              setWorkflowSpawn(nextRegion==='wolfveil' && user?.role==='admin'?target:null);
              setPhase('world');
            }}
            onBack={()=>navigate({to:'/'})} />
          
        </>
      ) : (
        <>
      <AXEVerifiedQuestbookMount172 />
      <AXEQuestTrailMount region={worldRegion} enabled={!isPlatformRegion(worldRegion)&&!services.active && !services.expanded} />
      {/* Service group/subpage selector is visible only while a workspace is active;
           it disappears entirely after C, K or Escape closes the workspace. */}
      <GameHUD region={worldRegion} serviceMode={services.active} servicesExpanded={services.expanded}
        showServicesNavigation={services.active} activeServiceGroup={services.groupId}
        onToggleServices={() => services.controller.toggle()}
        onSelectServiceGroup={groupId => {
          setProgressionOpen(false); setStoreOpen(false); setPauseMenuOpen(false);
          setFriendsListOpen(false); setClanOverlayOpen(false);
          services.controller.open(groupId);
        }} />
      {/* Server-verified faction call-to-arms below the live minimap. Disabled
          until rank-authorized faction announcements are available. */}
      <WorldAnnouncementFeed suppressed={services.active || services.expanded} />
      <WorldPvpControl region={worldRegion} area={worldRegion==='wolfveil'&&wolfveilAreaScenesEnabled()?worldArea:null}
        suppressed={services.active || services.expanded} />
      <FactionAnnouncementTicker />
      {services.active && <AXEServiceWorkspace mode={services} onClose={() => services.controller.close()} />}
      {!services.active && services.message && <div className="axe-service-session-notice" role="status">{services.message}</div>}
      {/* World boss UI removed in the systems/animation test scene. */}
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<MultiplayerSystem envUrl="game_world_lowpoly" surface="game-world" />}
      {/* Equipped weapon is the canonical source for mastery/class/role identity. */}
      <AXEWeaponIdentityMount />
      {/* Wuxia blueprint: Shift+1 / Shift+2 draw the two quick-slot weapons. */}
      <AXEWeaponQuickSwitchMount />
      {/* Wuxia blueprint: Mount Soul Fusion timer while a mount is absorbed. */}
      <div className="axe-service-combat-overlays" inert={services.active ? '' : undefined} aria-hidden={services.active || undefined}><AXEMountFusionHUD /></div>
      {/* GameView renders outside the app Layout, whose Toaster is the only one, so every in-game
          toast (skill activations, weapon and PvP notices, social requests) was silently dropped.
          This one sits below the boss bar, in the ink style of the Wuxia HUD. */}
      <Toaster
        position="top-center"
        containerStyle={{ top: 128 }}
        toastOptions={{ style: { background: 'rgba(17,16,15,0.9)', color: '#efe6d2', border: '1px solid rgba(239,230,210,0.14)', fontFamily: 'Georgia, "Noto Serif", serif', fontSize: 13 } }}
      />
      {/* Host-authoritative enemy/boss sync — elects one host per channel,
          broadcasts world snapshots, and applies them on non-hosts. */}
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<WorldSyncMount />}
      {/* AXE Prompt 003 — logical region/POI/travel streaming follows the live player position. */}
      {/* AXEWorldStreamingMount is paused while Game 3D runs the self-contained forest biome prototype. */}
      {/* AXE Prompt 004 — first 2.4 km macro-region blockout. */}
      {/* AXEFirstRegionMount is paused while Game 3D runs the self-contained forest biome prototype. */}
      {/* AXE Prompt 005 — character first-spawn entry and tutorial handoff. */}
      {/* AXEFirstSpawnMount is paused while Game 3D runs the self-contained forest biome prototype. */}
      {/* AXE Prompt 007 — fall safety, landing severity and world trigger volumes. */}
      {/* AXETraversalSafetyMount is paused while Game 3D runs the self-contained forest biome prototype. */}
      {/* AXE Prompt 008 — reusable NPC/door/gate/teleport/service interactions. */}
      {/* AXEInteractionMount is paused while Game 3D runs the self-contained forest biome prototype. */}
      {/* AXE Prompt 009 — defended faction capital blockout and districts. */}
      {/* AXECapitalBlockoutMount is paused while Game 3D runs the self-contained forest biome prototype. */}
      {/* AXE Prompt 037 — cave/dungeon/SOS-access prototype entrances and session state. */}
      {/* AXEDungeonMount is paused while Game 3D runs the self-contained forest biome prototype. */}
      {/* AXEDungeonRuntime is paused while Game 3D runs the self-contained forest biome prototype. */}
      {/* AXE Prompt 039 — recurring faction-war objectives and invasion defenses. */}
      {/* AXEFactionWarRuntime is paused while Game 3D runs the self-contained forest biome prototype. */}
      <SoulEmporiumOverlay isOpen={storeOpen} onClose={() => setStoreOpen(false)} />
      <CharacterProgressionMenu
        isOpen={progressionOpen}
        onClose={() => {
          setProgressionOpen(false);
          setRequestedService(null);
          setRequestedCharacterTab(null);
        }}
        requestedService={requestedService}
        requestedItemId={requestedServiceItemId}
        initialTab={requestedCharacterTab}
        onServiceRequestConsumed={() => {
          setRequestedService(null);
          setRequestedServiceItemId(null);
        }}
      />
      <FriendsListPanel open={friendsListOpen} onClose={() => setFriendsListOpen(false)} />
      <div className="axe-service-combat-overlays" inert={services.active ? '' : undefined} aria-hidden={services.active || undefined}><PartyPanel /></div>
      <TradePanel />
      <TradeSessionWatcher userId={user?.id} />
      <IncomingRequestToast userId={user?.id} />
      <WorldChatPanel userId={user?.id} suppressed={services.active || pauseMenuOpen || factionOpen}
        showDock={communityHUD.chat} alwaysVisible={communityHUD.chatAlwaysVisible}
        onOpenClan={()=>{setPauseMenuOpen(false);setClanOverlayOpen(true);}} />
       <EchoChronicleOverlay suppressed={services.active || services.expanded} showLauncher={communityHUD.echo}
        onOpenQuestLogbook={() => {
          setProgressionOpen(false);setStoreOpen(false);setPauseMenuOpen(false);
          services.controller.open('quest_logbook');
        }} />
      {/* Creator-only asset BLUEPRINT organizer; independent from the player's
          200-slot inventory and the separate narrative Echo Chronicle. */}
      <ChronicleBlueprintLibrary suppressed={services.active || services.expanded ||
        storeOpen || progressionOpen || pauseMenuOpen} />
      {/* Small third icon next to the two Chronicle controls. Signups and
          spectators are server-verified; games themselves are not yet playable. */}
      <MiniGamesHub userId={user?.id} showLauncher={communityHUD.miniGames} suppressed={services.active || services.expanded ||
        storeOpen || progressionOpen || pauseMenuOpen || friendsListOpen || clanOverlayOpen} />
      <Game3DCompetitionInbox enabled={phase==='world'} userId={user?.id} />
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<DuelSystem userId={user?.id} />}
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<DuelMarkers localUserId={user?.id} />}

      {/* Slice B — feature-flagged. Default OFF, no effect on existing systems. */}
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<NetworkBridgeMount />}
      <NetworkBridgeHUD />
      {/* Slice C — feature-flagged. Default OFF, runs alongside legacy WebRTC remotes. */}
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<NetworkRemotesMount />}
      <LegacyRemotesVisibilityToggle />
      <NetworkRemotesDebugOverlay />
      <NetworkValidationTelemetry />
      {/* Developer renderer.info overlay. Default OFF; ?renderStats=1 turns it on. */}
      <RenderStatsOverlay />

      {/* Loot drop layer — spawns world items on enemy death, handles E-to-pickup */}
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<GameWorldLootLayer />}

      {/* Exploration discoveries — material nodes and elite finds out in the land, E to gather;
          the server grants the reward for a character it keeps */}
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<ExplorationDiscoveryMount />}

      {/* Hostile rogue-player AIs — kill them for gold, XP, loot, and PvP title kills */}
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<EnemyPlayerSpawner />}

      {/* HP bars (level + random name + liquid-glass HP) above each rogue AI */}
      {!isPlatformRegion(worldRegion)&&!isLocalDungeonRegion(worldRegion)&&<RogueAIHPBarLayer />}

      {/* Shop consumable effects — applies buffs/heals when items are used from the shop */}
      <ShopEffectsBridge />



      {/* Slash visual effects — fires on basic attack and skill activations */}
      <SlashEffectLayer />

      {/* Wind streaks while sprinting (Shift-to-Run skill) */}
      <WindRunEffect />

      {/* Toast feedback when self-cast skills (Shield, Focus, Haste, etc.) activate */}
      {phase==='world' && !services.active && !services.expanded && <LootPickupToast />}
      <LevelUpToastListener />
      {/* Names the Wolfveil area the player has just walked into */}
      {phase==='world' && !isPlatformRegion(worldRegion) && <Game3DAreaNotice />}

      {/* Combat activity cannot start music or keep combat timers alive
          while the world remains mounted behind the character login menu. */}
      {phase==='world' && <CombatMusicTrigger />}

      {/* Death flow — death animation → 5s tips overlay → respawn map */}
      <DeathFlowController />

      {/* Guild Wars 2-style clan overlay — opened by G key */}
      <ClanOverlay open={clanOverlayOpen} onClose={() => setClanOverlayOpen(false)} userId={user?.id} />

      {/* In-world cinematic dialogue → quest flow for the Living Quest NPC (Artemis) */}
      <CinematicQuestDialogue />

      {/* The actual game UI stays mounted; edit handles simply position its
          existing boxes without replacing skills, HUD stats or keybinds. */}
      <Game3DHudLayoutEditor active={hudEditing}
        onDone={()=>setHudEditing(false)}/>
      {/* Pause menu — opened by ESC */}
      <PauseMenu
        open={pauseMenuOpen}
        onOpenFaction={()=>{
          // Faction is a standalone screen, never a drawer inside Escape.
          services.controller.close();
          setPauseMenuOpen(false);
          setStoreOpen(false);setProgressionOpen(false);
          setFriendsListOpen(false);setClanOverlayOpen(false);
          window.dispatchEvent(new Event('axeCloseWorldMap'));
          setFactionOpen(true);
        }}
        onOpenService={(groupId, serviceId = null) => {
          // Escape is a launcher, never a second menu layered behind a
          // service. The page opens directly with no floating Services strip.
          setPauseMenuOpen(false);
          window.dispatchEvent(new Event('axeCloseWorldMap'));
          setProgressionOpen(false);setStoreOpen(false);
          setFriendsListOpen(false);setClanOverlayOpen(false);
          setRequestedService(null);setRequestedServiceItemId(null);setRequestedCharacterTab(null);
          void services.controller.open(groupId, serviceId ? { serviceId } : {});
        }}
        onOpenMap={() => {
          setPauseMenuOpen(false);
          services.controller.close();
          setProgressionOpen(false);setStoreOpen(false);
          setFriendsListOpen(false);setClanOverlayOpen(false);
          window.dispatchEvent(new CustomEvent('axeOpenWorldMap', { detail: { force: true } }));
        }}
        onEditHUD={()=>{setPauseMenuOpen(false);setHudEditing(true);}}
        raids={worldRegion===FALLEN_SKY_PLAY_REGION||isRaidRegion(worldRegion)?RAIDS:[]}
        currentRaid={isRaidRegion(worldRegion)?worldRegion:null}
        onRaidTravel={(raidId)=>window.dispatchEvent(new CustomEvent('game3dPortalTravel',
          {detail:{target:raidId,source:RAID_TRAVEL_SOURCES.menu}}))}
        onLeaveRaid={()=>window.dispatchEvent(new CustomEvent('game3dPortalTravel',
          {detail:{target:FALLEN_SKY_PLAY_REGION,source:RAID_TRAVEL_SOURCES.menu}}))}
        onClose={() => setPauseMenuOpen(false)}
        onCreateCharacter={() => { window.dispatchEvent(new Event('game3dCheckpointFlush')); setResumeCheckpoint(null); setPauseMenuOpen(false); setWorldEntryStatus('idle'); setPlayIntroCamera(false); setCreatorOnLogin(true); setPhase('login'); }}
        volume={themeVolume}
        onVolumeChange={setThemeVolume}
        onReturnToCharacterSelect={() => {
           window.dispatchEvent(new Event('game3dCheckpointFlush'));
           setResumeCheckpoint(null);
           setPauseMenuOpen(false);
          setCreatorOnLogin(false);
          setWorldEntryStatus('idle');
          setPlayIntroCamera(false);
          if(isLocalDungeonRegion(worldRegion)){setPortalLanding(null);raidOriginRef.current=null;setWorldRegion(FALLEN_SKY_PLAY_REGION);}
          setPhase('login');
        }}
      />
      {factionOpen && <FactionCommandModal onClose={()=>setFactionOpen(false)}/>}
      {worldEntryStatus!=='idle' && <WorldEntryCurtain
        status={worldEntryStatus}
        error={worldEntryError}
        onRetry={()=>{worldReadyRef.current=false;setWorldReady(false);setWorldEntryError('');setWorldEntryStatus('loading');setWorldEntryCycle(cycle=>cycle+1);}}
        onReturn={()=>{setWorldEntryStatus('idle');setPlayIntroCamera(false);if(isLocalDungeonRegion(worldRegion)){setPortalLanding(null);raidOriginRef.current=null;setWorldRegion(FALLEN_SKY_PLAY_REGION);}setPhase('login');}}
      />}
        </>
      )}
      </GameStateProvider>
    </div>
  );
}
