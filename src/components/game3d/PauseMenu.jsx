import React, {useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'framer-motion';
import {
  AudioLines, ChevronRight, DoorOpen, Gamepad2,
  Keyboard, LogOut, Monitor, MousePointerClick, Play, Settings2, Users, MessageSquare, BookOpen,
  LayoutDashboard, Move, RotateCcw,
  ShieldAlert, UserPlus, Volume2, VolumeX, X, Hammer, Trophy,
  UserRound, ScrollText, PawPrint, Sparkles, Flag, Swords,
} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {inkPaletteFor} from './render/inkWashLook';
import {getAXEControlSettings, setAXEClickToMoveEnabled, setAXEAutoTargetNearbyEnabled,
  setAXEDodgeRollVariantEnabled, subscribeAXEControlSettings} from './axe/player/AXEControlSettingsStore';
import {GAME3D_PAUSE_SECTIONS,game3dPauseEscape,
  game3dPauseGraphicsDefaults,activateCloneUltraWorldGraphics} from './game3dPauseMenuModel.mjs';
import {readGame3DCommunityHUD,saveGame3DCommunityHUD,GAME3D_COMMUNITY_HUD_EVENT}
  from './hud/game3dCommunityHUDSettings.mjs';
import {RENDER_STATS_STORAGE_KEY,isRenderStatsEnabled} from './debug/renderStats';
import {CLONE_GPU_PROFILE_KEY,CLONE_GPU_PROFILES,readCloneGPUProfile,
  normalizeCloneGPUProfile,rendererPixelRatioLimit} from './performance/AdaptiveGraphics.mjs';
import {readGame3DDesktopInstall,saveGame3DDesktopInstall}
  from './performance/Game3DDesktopInstall.mjs';
import {rememberGame3DPlatformSetting} from './performance/Game3DPlatformGraphics.mjs';
import Game3DPlatformGraphicsPanel from './performance/Game3DPlatformGraphicsPanel';
import Game3DCharacterDetailPanel from './performance/Game3DCharacterDetailPanel';
import GraphicsRuntimePanel from '../shared/GraphicsRuntimePanel';
import {GAME3D_GPU_BRIDGE_DOWNLOAD,GAME3D_GPU_BRIDGE_SESSION_KEY,
  describeGame3DGpuReport,fetchGame3DGpuBridge,parseGame3DGpuReport}
  from './performance/Game3DGpuBridge.mjs';
import {GAME3D_DISPLAY_SETTINGS_EVENT,GAME3D_RENDER_BUFFER_APPLIED_EVENT,
  GAME3D_RENDER_RESOLUTIONS,GAME3D_UI_SCALES,
  readGame3DDisplaySettings,saveGame3DDisplaySettings,game3DResolutionTarget,
  readGame3DActualFramebuffer,readGame3DRendererViewport}
  from './performance/Game3DDisplaySettings.mjs';
import {readWolfveilWorldVariant,saveWolfveilWorldVariant,
  WORLD_VARIANT_EVENT,WORLD_VARIANT_STATUS_EVENT}
  from './worlds/WolfveilWorldVariants.mjs';
import {
  GAME3D_HUD_CUSTOMIZATION_EVENT,GAME3D_HUD_LAYOUTS,GAME3D_HUD_WIDGETS,
  readGame3DHudCustomization,saveGame3DHudCustomization,
  changeGame3DHudWidget,defaultGame3DHudCustomization,
} from './hud/Game3DHudCustomization.mjs';
import { AXE_SERVICE_GROUPS } from './axe/services/AXEServiceGroups.js';
import { getAXEService } from './axe/services/AXEServiceRegistry';
import { getGame3DMenuShortcut } from './axe/services/game3dMenuHotkeys.mjs';
import {GAME3D_BINDING_DEFINITIONS, GAME3D_DEFAULT_KEYBINDS,
  readGame3DKeybinds,saveGame3DKeybinds,rebindGame3DAction,game3dBindingLabel,game3dIsModifierCode,game3dMouseCode}
  from './player/Game3DKeybinds.mjs';
import { GAME3D_ROLL_DODGE_SETTING_SHOWN, GAME3D_ROLL_KEY_ENABLED } from './player/game3dBlinkDodge.mjs';
import './PauseMenu.css';
import './PauseMenuGold.css';

const MENU_ICONS={overview:Gamepad2,services:Hammer,scoreboard:Trophy,audio:AudioLines,controls:Keyboard,
  graphics:Monitor,ui:LayoutDashboard,community:Users,session:DoorOpen};
// Tiles are based on the real registered service groups; no new workspaces.
const QUICK_SERVICE_TILES=Object.freeze([
  {id:'character',label:'Character',hotkey:'C',icon:UserRound},
  {id:'skills',label:'Skill Book',hotkey:'K',icon:BookOpen},
  {id:'quest_logbook',label:'Questbook',hotkey:'L',icon:ScrollText},
  {id:'companion',label:'Companion',hotkey:'P',icon:PawPrint},
  {id:'spiritual',label:'Spirituality',hotkey:'J',icon:Sparkles},
  {id:'blacksmith',label:'Blacksmith',hotkey:'=',icon:Hammer},
  {id:'faction',label:'Faction',hotkey:null,icon:Flag},
  // The owner's boss raids (worlds/raids/raidRegions.mjs): shown when GameView passes them (the Fallen Sky world or a raid).
  {id:'raids',label:'Raids',hotkey:null,icon:Swords},
]);
const PRESET_QUALITY=['low','medium','high','ultra'];
const FPS_CAPS=[30,60,120,144];
function OptionButtons({label,items,value,onPick}){
  return <fieldset className="axe3d-pause__setting">
    <legend>{label}</legend>
    <div className="axe3d-pause__option-group">
      {items.map(({id,text})=>
        <button type="button" key={id} aria-pressed={value===id}
          onClick={()=>onPick(id)}
          className={value===id?'axe3d-pause__option is-selected':'axe3d-pause__option'}>
          {text}
        </button>)}
    </div>
  </fieldset>;
}
function Switch({checked,onChange,label,description}){
  return <div className="axe3d-pause__switch-row">
    <div><strong>{label}</strong><p>{description}</p></div>
    <button type="button" className="axe3d-pause__switch" role="switch"
      aria-checked={!!checked} aria-label={label} onClick={onChange}>
      <span className="axe3d-pause__switch-knob"/>
    </button>
  </div>;
}

export default function PauseMenu({
  open,onClose,volume=0.5,onVolumeChange=()=>{},onReturnToCharacterSelect,onCreateCharacter,
  context='world',motionEnabled,onMotionChange,onEditHUD,onOpenService,onOpenMap,onOpenFaction,
  raids=[],currentRaid=null,onRaidTravel,onLeaveRaid,
}){
  const entry=context==='entry';
  const reduceMotion=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [view,setView]=useState(context==='entry'?'graphics':'overview');
  // World Escape starts in the lightweight tile launcher. Its gear opens
  // the existing full settings panel; title-screen settings are unchanged.
  const [surface,setSurface]=useState(context==='entry'?'settings':'launcher');
  const launcher=!entry&&surface==='launcher';
  const [launcherGroup,setLauncherGroup]=useState(null);
  const [keybinds,setKeybinds]=useState(readGame3DKeybinds);
  const [rebinding,setRebinding]=useState(null);
  const [bindingMessage,setBindingMessage]=useState('');
  const [confirmAction,setConfirmAction]=useState(null);
  const [error,setError]=useState('');
  const [controls,setControls]=useState(getAXEControlSettings);
  const [graphics,setGraphics]=useState(()=>{
    try{return activateCloneUltraWorldGraphics(localStorage);}
    catch{return game3dPauseGraphicsDefaults(null);}
  });
  const [community,setCommunity]=useState(()=>readGame3DCommunityHUD());
  const [worldVariant,setWorldVariant]=useState(()=>readWolfveilWorldVariant());
  const [worldVariantError,setWorldVariantError]=useState('');
  const [presence,setPresence]=useState({status:'unknown',count:null,max:20});
  const [gpuStats,setGpuStats]=useState(()=>
    isRenderStatsEnabled(typeof window==='undefined'?'':window.location.search,
      typeof window==='undefined'?null:window.localStorage));
  const [gpuProfile,setGpuProfile]=useState(()=>
    typeof window==='undefined'?'auto':readCloneGPUProfile(window));
  const [desktopInstall,setDesktopInstall]=useState(()=>readGame3DDesktopInstall());
  const [bridgeCode,setBridgeCode]=useState('');
  const [bridgeReport,setBridgeReport]=useState(()=>{
    try{return parseGame3DGpuReport(sessionStorage.getItem(GAME3D_GPU_BRIDGE_SESSION_KEY));}
    catch{return null;}
  });
  const [bridgeError,setBridgeError]=useState('');
  const [displaySettings,setDisplaySettings]=useState(readGame3DDisplaySettings);
  const [hudPrefs,setHudPrefs]=useState(readGame3DHudCustomization);
  const [hudPanel,setHudPanel]=useState('combat');
  useEffect(()=>{
    const onChange=event=>setHudPrefs(event?.detail||readGame3DHudCustomization());
    window.addEventListener(GAME3D_HUD_CUSTOMIZATION_EVENT,onChange);
    return ()=>window.removeEventListener(GAME3D_HUD_CUSTOMIZATION_EVENT,onChange);
  },[]);
  const [displayViewport,setDisplayViewport]=useState(()=>({
    width:typeof window==='undefined'?1280:window.innerWidth,
    height:typeof window==='undefined'?720:window.innerHeight,
    dpr:typeof window==='undefined'?1:window.devicePixelRatio||1,
  }));
  const [actualFramebuffer,setActualFramebuffer]=useState(null);
  const [gpuInfo,setGpuInfo]=useState(()=>
    typeof window==='undefined'?null:window.__gw3dGpuInfo||null);
  const [menuMotion,setMenuMotion]=useState(()=>{
    try{return localStorage.getItem('game3d_menu_motion')!=='false';}
    catch{return true;}
  });
  const shouldAnimate=menuMotion&&!reduceMotion;
  // World and entry settings are options only; the launcher's tiles already
  // cover services and scoreboard. Never offer a redundant Main/Menu page.
  const availableSections=GAME3D_PAUSE_SECTIONS.filter(section=>
    !['overview','session','services','scoreboard'].includes(section.id));
  const updateMotion=next=>{
    const enabled=!!next;
    setMenuMotion(enabled);
    try{localStorage.setItem('game3d_menu_motion',String(enabled));}catch{/* Browser storage may be unavailable in private mode. */}
    onMotionChange?.(enabled);
  };
  useEffect(()=>{
    if(open&&typeof motionEnabled==='boolean')setMenuMotion(motionEnabled);
  },[open,motionEnabled]);
  const resumeRef=useRef(null);
  const dialogRef=useRef(null);
  const lastVolumeRef=useRef(volume>0?volume:.5);

  useEffect(()=>subscribeAXEControlSettings(setControls),[]);
  useEffect(()=>{
    if(!open)return;
    const update=()=>{
      const renderer=window.__gw3dRenderer;
      const viewport=renderer
        ?readGame3DRendererViewport(renderer,window)
        :{width:window.innerWidth,height:window.innerHeight};
      setDisplayViewport(old=>{
        const next={width:viewport.width,height:viewport.height,
          dpr:window.devicePixelRatio||1};
        return old.width===next.width&&old.height===next.height&&old.dpr===next.dpr?old:next;
      });
      // This is the actual renderer canvas drawing buffer, not the predicted
      // game3DResolutionTarget output. Do not show a fake applied resolution.
      const next=readGame3DActualFramebuffer(renderer);
      setActualFramebuffer(old=>
        old?.width===next?.width&&old?.height===next?.height&&
        old?.pixelRatio===next?.pixelRatio?old:next);
      const info=window.__gw3dGpuInfo||null;
      setGpuInfo(old=>old?.api===info?.api&&old?.renderer===info?.renderer&&old?.deviceMemoryGb===info?.deviceMemoryGb?old:info);
    };
    update();
    window.addEventListener('resize',update,{passive:true});
    window.addEventListener(GAME3D_RENDER_BUFFER_APPLIED_EVENT,update);
    // The governor attaches to the game canvas asynchronously; this finds it
    // even if settings were opened before the 3D scene finished booting.
    const watcher=window.setInterval(update,500);
    return ()=>{
      window.removeEventListener('resize',update);
      window.removeEventListener(GAME3D_RENDER_BUFFER_APPLIED_EVENT,update);
      window.clearInterval(watcher);
    };
  },[open]);
  useEffect(()=>{
    const onPresence=event=>setPresence(event?.detail||{status:'unknown',count:null,max:20});
    window.addEventListener('game3dWorldPresence',onPresence);
    if(window.__game3dWorldPresence)setPresence(window.__game3dWorldPresence);
    return ()=>window.removeEventListener('game3dWorldPresence',onPresence);
  },[]);
  useEffect(()=>{
    if(!open){
      setView(entry?'graphics':'overview');setSurface(entry?'settings':'launcher');
      setLauncherGroup(null);setRebinding(null);setBindingMessage('');
      setConfirmAction(null);setError('');return;
    }
    setKeybinds(readGame3DKeybinds());
    // A true MMO menu keeps the shared world running. It only blocks local
    // combat/movement input, so the hero never attacks behind the controls.
    window.__axePauseMenuOpen=true;
    window.dispatchEvent(new Event('axePauseMenuOpened'));
    if(document.pointerLockElement)document.exitPointerLock?.();
    setCommunity(readGame3DCommunityHUD());
    setGpuStats(isRenderStatsEnabled(window.location.search,window.localStorage));
    setGpuProfile(readCloneGPUProfile(window));
    setDisplaySettings(readGame3DDisplaySettings());
    setHudPrefs(readGame3DHudCustomization());
    setWorldVariant(readWolfveilWorldVariant());
    setWorldVariantError('');
    // Refresh the same graphics settings written from either entry or in-world.
    try{setGraphics(activateCloneUltraWorldGraphics(localStorage));}
    catch{setGraphics(game3dPauseGraphicsDefaults(null));}
    resumeRef.current?.focus();
    return ()=>{window.__axePauseMenuOpen=false;};
  },[open]);

  useEffect(()=>{
    if(!open)return;
    // Capture before GameView/GameWorld's bubbling hotkeys, including when
    // focus is on a range input. ESC first backs out of nested pages.
    const onEscape=event=>{
      // Binding capture must run before service/menu handlers; never let a
      // captured key open a workspace or trigger gameplay behind the overlay.
      if(rebinding){
        event.preventDefault();event.stopImmediatePropagation?.();
        if(event.key==='Escape'){setRebinding(null);setBindingMessage('');return;}
        // a Ctrl key on its own may be bound (Swim down); Ctrl/Shift held with another key is a shortcut, not a binding
        if(event.repeat||event.metaKey||event.altKey||((event.ctrlKey||event.shiftKey)&&!game3dIsModifierCode(event.code)))return;
        const result=rebindGame3DAction(keybinds,rebinding,event.code);
        if(!result.ok){
          setBindingMessage(result.reason==='in-use'
            ?'That key is already assigned. Change its other binding first.'
            :'This key is reserved for combat or system controls.');
          return;
        }
        const saved=saveGame3DKeybinds(result.bindings);
        setKeybinds(saved);setRebinding(null);
        setBindingMessage('Key saved. You can reset all keys below.');
        return;
      }
      // While the right drawer is up, letter shortcuts retain their direct
      // meaning. They never expose the old floating Services navigation.
      const destination=!entry&&!confirmAction?getGame3DMenuShortcut(event):null;
      if(destination){
        event.preventDefault();event.stopImmediatePropagation?.();
        if(destination==='map')onOpenMap?.();
        else onOpenService?.(destination==='appearance'?'character':destination);
        return;
      }
      if(event.key==='Tab'){
        // A visible MMO menu owns keyboard focus; Tab must never wander
        // into the live game HUD behind its full-screen modal.
        const focusables=Array.from(dialogRef.current?.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )||[]).filter(element=>element.getClientRects().length>0);
        if(focusables.length){
          const first=focusables[0],last=focusables[focusables.length-1];
          const outside=!dialogRef.current.contains(document.activeElement);
          if(event.shiftKey&&(document.activeElement===first||outside)){
            event.preventDefault();last.focus();
          }else if(!event.shiftKey&&(document.activeElement===last||outside)){
            event.preventDefault();first.focus();
          }
        }
        return;
      }
      // Console-style keyboard navigation of the left/top text rail.
      if((event.key==='ArrowDown'||event.key==='ArrowUp'||event.key==='Home'||event.key==='End')
        &&event.target?.closest?.('.axe3d-pause__rail')){
        const buttons=Array.from(dialogRef.current?.querySelectorAll(
          '.axe3d-pause__rail button:not([disabled])')||[]);
        const i=buttons.indexOf(document.activeElement);
        if(buttons.length){
          const next=event.key==='Home'?0:event.key==='End'?buttons.length-1
            :(Math.max(0,i)+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
          event.preventDefault();event.stopImmediatePropagation();buttons[next].focus();
        }
        return;
      }
      if(event.key!=='Escape'||event.repeat)return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // A world drawer closes completely with one Escape from ANY section;
      // only dangerous exit confirmation gets its own cancel step.
      if (!entry && !confirmAction) { onClose(); return; }
      const next=game3dPauseEscape(view,confirmAction);
      setConfirmAction(next.confirmAction);
      if(next.close)onClose();
      else setView(next.view);
    };
    const captureMapInput=(event,code)=>{
      if(!rebinding||!GAME3D_BINDING_DEFINITIONS.some(d=>d.id===rebinding&&d.context==='map'))return;
      event.preventDefault();event.stopImmediatePropagation?.();
      const result=rebindGame3DAction(keybinds,rebinding,code);
      if(!result.ok){setBindingMessage('Choose a mouse button for map drag or scroll for map zoom.');return;}
      setKeybinds(saveGame3DKeybinds(result.bindings));setRebinding(null);setBindingMessage('Map binding saved.');
    };
    const mouse=e=>captureMapInput(e,game3dMouseCode(e.button));
    const wheel=e=>{if(e.deltaY)captureMapInput(e,e.deltaY<0?'WheelUp':'WheelDown');};
    window.addEventListener('keydown',onEscape,true);
    window.addEventListener('pointerdown',mouse,true);
    window.addEventListener('wheel',wheel,{capture:true,passive:false});
    return ()=>{window.removeEventListener('keydown',onEscape,true);window.removeEventListener('pointerdown',mouse,true);window.removeEventListener('wheel',wheel,true);};
  },[open,view,confirmAction,onClose,entry,onOpenService,onOpenMap,rebinding,keybinds]);

  const selectView=id=>{setConfirmAction(null);setError('');setView(id);};
  const openSettings=()=>{selectView('graphics');setSurface('settings');setLauncherGroup(null);};
  const openScoreboard=()=>{selectView('scoreboard');setSurface('settings');};
  // The world's low-graphics notice ("Change graphics", performance/Game3DLowGraphicsNotice.jsx) asks for
  // Settings -> Graphics; the next time the menu opens it goes straight there.
  useEffect(()=>{
    if(!open||!window.__game3dOpenGraphicsPending)return;
    window.__game3dOpenGraphicsPending=false;
    openSettings();
  },[open]); // eslint-disable-line react-hooks/exhaustive-deps
  const openCharacterLogout=()=>{selectView('session');setSurface('settings');setConfirmAction('character');};
  const changeGraphics=next=>{
    const sanitized=game3dPauseGraphicsDefaults(next);
    setGraphics(sanitized);
    try{localStorage.setItem('game_graphics_settings',JSON.stringify(sanitized));}
    catch{/* a private-browser quota error must not break the menu */}
    // Browser, desktop app and mobile each keep their own copy of these.
    rememberGame3DPlatformSetting({graphics:sanitized});
    window.dispatchEvent(new CustomEvent('graphicsSettingsChanged',{detail:sanitized}));
  };
  const changeWorldVariant=next=>{
    const variant=saveWolfveilWorldVariant(next);
    setWorldVariant(variant);
    setWorldVariantError('');
    window.dispatchEvent(new CustomEvent(WORLD_VARIANT_EVENT,{detail:{variant}}));
  };
  useEffect(()=>{
    const onStatus=event=>{
      if(event?.detail?.variant)setWorldVariant(event.detail.variant);
      if(event?.detail?.error)setWorldVariantError(String(event.detail.error));
      else if(event?.detail?.ready)setWorldVariantError('');
    };
    window.addEventListener(WORLD_VARIANT_STATUS_EVENT,onStatus);
    return ()=>window.removeEventListener(WORLD_VARIANT_STATUS_EVENT,onStatus);
  },[]);
  const changeCommunity=next=>{
    const saved=saveGame3DCommunityHUD(next);
    setCommunity(saved);
    window.dispatchEvent(new CustomEvent(GAME3D_COMMUNITY_HUD_EVENT,{detail:saved}));
  };
  const changeGpuStats=next=>{
    const enabled=!!next;
    setGpuStats(enabled);
    try{localStorage.setItem(RENDER_STATS_STORAGE_KEY,enabled?'1':'0');}catch{/* Browser storage may be unavailable in private mode. */}
    window.dispatchEvent(new CustomEvent('game3dRenderStatsChanged',{detail:{enabled}}));
  };
  const changeDisplay=next=>{
    const saved=saveGame3DDisplaySettings(next);
    setDisplaySettings(saved);
    rememberGame3DPlatformSetting({display:saved});
  };
  const changeHudPrefs=next=>setHudPrefs(saveGame3DHudCustomization(next));
  const changeHudPanel=(id,patchValue)=>changeHudPrefs(changeGame3DHudWidget(hudPrefs,id,patchValue));
  const resetHudPositions=()=>changeHudPrefs({
    ...hudPrefs,widgets:defaultGame3DHudCustomization().widgets,
  });
  const changeGpuProfile=next=>{
    const profile=normalizeCloneGPUProfile(next);
    setGpuProfile(profile);
    try{localStorage.setItem(CLONE_GPU_PROFILE_KEY,profile);}catch{/* Browser storage may be unavailable in private mode. */}
    rememberGame3DPlatformSetting({gpuProfile:profile});
    window.__axe3dCloneGovernor?.setProfile?.(profile);
    window.dispatchEvent(new CustomEvent('game3dCloneGPUProfileChanged',{detail:{profile}}));
  };
  // Another platform's saved settings were just swapped in (and applied to
  // the live renderer): show them in this menu too.
  const showPlatformProfile=applied=>{
    if(!applied?.profile)return;
    setGraphics(game3dPauseGraphicsDefaults(applied.graphics||applied.profile.graphics));
    setDisplaySettings(applied.profile.display);
    setGpuProfile(applied.profile.gpuProfile);
  };
  const changeDesktopInstall=target=>{
    setDesktopInstall(saveGame3DDesktopInstall(target));
  };
  const rememberBridge=report=>{
    setBridgeReport(report);
    setBridgeError('');
    window.__gw3dGpuBridge=report;
    try{sessionStorage.setItem(GAME3D_GPU_BRIDGE_SESSION_KEY,JSON.stringify(report));}catch{/* Browser storage may be unavailable in private mode. */}
  };
  const connectGpuBridge=async()=>{
    setBridgeError('');
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort(),2500);
    try{
      rememberBridge(await fetchGame3DGpuBridge({pairingCode:bridgeCode,signal:controller.signal}));
    }catch(error){
      setBridgeError(error?.name==='AbortError'
        ?'The bridge did not answer. Start Export-FallenSkyGpu.ps1 and leave its window open.'
        :error?.message||'Could not connect to the graphics-card bridge.');
    }finally{window.clearTimeout(timer);}
  };
  const loadGpuBridgeFile=async event=>{
    const file=event.target.files?.[0];
    event.target.value='';
    if(!file)return;
    try{rememberBridge(parseGame3DGpuReport(await file.text()));}
    catch(error){setBridgeError(error?.message||'Could not read that graphics-card report.');}
  };
  const displayPreview=game3DResolutionTarget({
    resolution:displaySettings.resolution,
    viewportWidth:displayViewport.width,
    viewportHeight:displayViewport.height,
    devicePixelRatio:displayViewport.dpr,
    autoRatio:rendererPixelRatioLimit({
      profile:gpuProfile,quality:graphics.quality,
      devicePixelRatio:displayViewport.dpr,
    }),
    maxTextureSize:typeof window==='undefined'
      ?undefined:window.__gw3dRenderer?.capabilities?.maxTextureSize,
  });
  // No inferred framebuffer sizes are ever labelled as an applied result.
  const displayedPixels=actualFramebuffer
    ?[actualFramebuffer.width,actualFramebuffer.height]:null;
  const changeVolume=value=>{
    const next=Math.max(0,Math.min(1,Number(value)||0));
    if(next>0)lastVolumeRef.current=next;
    onVolumeChange(next);
  };
  const executeSessionAction=async()=>{
    const action=confirmAction;
    setConfirmAction(null);
    if(action==='create'){
      if(typeof onCreateCharacter==='function')onCreateCharacter();
      else setError('Character creation is not available in this session.');
    }else if(action==='character'){
      if(typeof onReturnToCharacterSelect==='function')onReturnToCharacterSelect();
      else setError('Character selection is not available in this session.');
    }else if(action==='logout'){
      try{await base44.auth.logout();}
      catch(e){
        setError('Sign out failed. Your session is still active.');
        console.error('Game 3D logout failed:',e);
      }
    }
  };

  const heading={
    overview:entry?['Game Settings','Adjust your experience before entering Wolfveil']
      :['Journey Menu','Your adventure is still running'],
    services:['Services','Choose a workstation or progression menu'],
    scoreboard:['Ranked','Live world session and ranking status'],
    audio:['Audio','Adjust your game theme'],
    controls:['Controls','Choose how you move through the world'],
    graphics:['Graphics & Display','Tune the world to your device'],
    ui:['UI Customization','Arrange your HUD and choose your weapon and skill layout'],
    community:['HUD & Community','Choose which social elements appear while you play'], 
    session:['Session','Manage your character and account'],
  }[view]||['Journey Menu','Your adventure is still running'];

  return <AnimatePresence>
    {open&&<motion.div className="axe3d-pause__overlay" data-context={context}
      data-menu-surface={launcher?'launcher':'settings'} data-motion={shouldAnimate?'on':'off'}
      initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
      transition={{duration:shouldAnimate?.15:0}}>
      {launcher ? <motion.section ref={dialogRef} role="dialog" aria-modal="true"
        aria-label="Game 3D quick services" className="axe3d-pause__launcher"
        initial={{opacity:0,x:90}} animate={{opacity:1,x:0}} exit={{opacity:0,x:90}}
        transition={{duration:shouldAnimate?.2:0}}>
        <header className="axe3d-pause__launcher-header">
          <div><small>FALLEN SKY / WORLD</small><h2>Services</h2>
            <p>Select a category to browse its pages.</p></div>
          <button type="button" aria-label="Resume game" title="Resume game" onClick={onClose}>
            <X size={21} aria-hidden="true"/>
          </button>
        </header>
        <div className="axe3d-pause__launcher-main axe3d-pause__scroller">
          <div className="axe3d-pause__launcher-grid" role="group" aria-label="Services and faction">
            {QUICK_SERVICE_TILES.map((tile,index)=>{
              const Icon=tile.icon;
              const group=AXE_SERVICE_GROUPS.find(item=>item.id===tile.id);
              if(!group&&tile.id!=='faction'&&!(tile.id==='raids'&&raids.length))return null;
              const code=keybinds[tile.id];
              return <button key={tile.id} type="button" ref={index===0?resumeRef:undefined}
                aria-pressed={launcherGroup===tile.id}
                className={'axe3d-pause__launcher-tile'+(launcherGroup===tile.id?' is-selected':'')}
                aria-label={tile.label+(code?' ('+game3dBindingLabel(code)+')':'')}
                onClick={()=>{
                  if(tile.id==='faction'){onOpenFaction?.();return;}
                  if(tile.id==='raids'){setLauncherGroup(previous=>previous==='raids'?null:'raids');return;}
                  const operations=group?.visibleServiceIds||group?.serviceIds||[];
                  if(operations.length===1){onOpenService?.(group.id,operations[0]);return;}
                  setLauncherGroup(previous=>previous===tile.id?null:tile.id);
                }}>
                <Icon size={28} strokeWidth={1.7} aria-hidden="true"/>
                <span className="axe3d-pause__launcher-tile-label">{tile.label}</span>
                {code&&<kbd>{game3dBindingLabel(code)}</kbd>}
              </button>;
            })}
          </div>
          {launcherGroup==='raids'&&raids.length>0&&<section className="axe3d-pause__launcher-detail" aria-label="Raids">
            <div className="axe3d-pause__launcher-detail-header">
              <h3>Raids</h3>
              <span>{currentRaid?'You are in a raid':'Teleport to a boss raid'}</span>
            </div>
            <div className="axe3d-pause__launcher-page-grid">
              {currentRaid&&<button type="button" title="Back to where you were in the Fallen Sky world"
                onClick={()=>{onClose?.();onLeaveRaid?.();}}>
                <span>Leave raid</span>
                <ChevronRight size={17} aria-hidden="true"/>
              </button>}
              {raids.map(raid=><button type="button" key={raid.id} title={raid.description}
                disabled={Boolean(currentRaid)} aria-current={currentRaid===raid.id?'true':undefined}
                onClick={()=>{onClose?.();onRaidTravel?.(raid.id);}}>
                <span>{raid.title}<small className="axe3d-pause__raid-subtitle">{currentRaid===raid.id?'You are here':raid.subtitle}</small></span>
                <ChevronRight size={17} aria-hidden="true"/>
              </button>)}
            </div>
          </section>}
          {launcherGroup&&launcherGroup!=='faction'&&launcherGroup!=='raids'&&<section className="axe3d-pause__launcher-detail"
            aria-label="Service pages">
            {(()=>{
              const group=AXE_SERVICE_GROUPS.find(item=>item.id===launcherGroup);
              if(!group)return null;
              const operations=group.visibleServiceIds||group.serviceIds;
              return <>
                <div className="axe3d-pause__launcher-detail-header">
                  <h3>{group.label}</h3>
                  <span>Choose a page</span>
                </div>
                <div className="axe3d-pause__launcher-page-grid">
                  {operations.map(serviceId=><button type="button" key={serviceId}
                    title={getAXEService(serviceId)?.description||'Open service'}
                    onClick={()=>onOpenService?.(group.id,serviceId)}>
                    <span>{getAXEService(serviceId)?.label||serviceId.replaceAll('_',' ')}</span>
                    <ChevronRight size={17} aria-hidden="true"/>
                  </button>)}
                </div>
              </>;
            })()}
          </section>}
          <div className="axe3d-pause__launcher-online" aria-live="polite">
            <span className="axe3d-pause__launcher-online-dot"/>
            {presence.status==='connected'?'Online world':presence.status==='connecting'?'Connecting to world':
              presence.status==='full'?'World full':'World status unavailable'}
            <span className="axe3d-pause__launcher-count">{Number.isFinite(presence.count)?presence.count:'—'} / {presence.max||20} players</span>
          </div>
        </div>
        <footer className="axe3d-pause__launcher-footer">
          <button type="button" className="axe3d-pause__launcher-action axe3d-pause__launcher-rank"
            aria-label="Open ranked" onClick={openScoreboard}>
            <Trophy size={16} aria-hidden="true"/><span>Ranked</span>
          </button>
          <button type="button" className="axe3d-pause__launcher-action axe3d-pause__launcher-logout"
            aria-label="Character logout" onClick={openCharacterLogout}
            disabled={typeof onReturnToCharacterSelect!=='function'}>
            <DoorOpen size={18} aria-hidden="true"/><span>Character Logout</span>
          </button>
          <button type="button" className="axe3d-pause__launcher-settings"
            aria-label="Open game settings" title="Settings" onClick={openSettings}>
            <Settings2 size={22} aria-hidden="true"/><span>Settings</span>
          </button>
        </footer>
      </motion.section> : <motion.section ref={dialogRef} role="dialog" aria-modal="true" aria-label={entry?'Game 3D title settings':'Game 3D settings'}
        className="axe3d-pause__panel"
        initial={entry?{opacity:0,scale:.97,y:16}:{opacity:0,x:90}}
        animate={entry?{opacity:1,scale:1,y:0}:{opacity:1,x:0}}
        exit={entry?{opacity:0,scale:.98,y:12}:{opacity:0,x:90}}
        transition={{duration:shouldAnimate?.2:0}}>
        <div className="axe3d-pause__topline"/>
        <header className="axe3d-pause__header">
          <div className="axe3d-pause__identity">
            <div className="axe3d-pause__crest"><Gamepad2 aria-hidden="true" size={23}/></div>
            <div>
              <span className="axe3d-pause__eyebrow">ATOM X EVE / GAME 3D</span>
              <h2>SETTINGS</h2>
            </div>
          </div>
          <div className="axe3d-pause__header-end">
            <span className="axe3d-pause__online"><span/> {entry?'TITLE SCREEN':'WORLD ACTIVE'}</span>
            <button type="button" className="axe3d-pause__icon-button"
              onClick={onClose} aria-label={entry?"Close settings":"Resume game"} title={entry?"Close settings":"Resume game"}><X size={20}/></button>
          </div>
        </header>
        <div className="axe3d-pause__body">
          <nav className="axe3d-pause__rail axe3d-pause__scroller" aria-label="World menu navigation">
            <span className="axe3d-pause__rail-label">{entry?'TITLE':'ADVENTURE'}</span>
            <button ref={resumeRef} type="button" className="axe3d-pause__resume" onClick={onClose}>
              <Play size={17} fill="currentColor"/> {entry?'Back to Title':'Continue Game'} <span className="axe3d-pause__keycap">ESC</span>
            </button>
            <div className="axe3d-pause__rail-separator"/>
            <span className="axe3d-pause__rail-label">OPTIONS</span>
            {availableSections.map(section=>{
              const Icon=MENU_ICONS[section.id],active=view===section.id;
              return <button key={section.id} type="button" aria-current={active?'page':undefined}
                onClick={()=>selectView(section.id)}
                className={active?'axe3d-pause__nav-item is-selected':'axe3d-pause__nav-item'}>
                <Icon size={19} aria-hidden="true"/><span>{section.label}</span>
                <ChevronRight size={15} aria-hidden="true"/>
              </button>;
            })}
            <div className="axe3d-pause__rail-note">
              <span className="axe3d-pause__rail-note-dot"/>
              Connected world
              <small>The game world continues while this menu is open.</small>
            </div>
          </nav>
          <div className="axe3d-pause__content axe3d-pause__scroller" key={view}>
            <div className="axe3d-pause__section-head">
              <div>
                <span className="axe3d-pause__eyebrow">SYSTEM / {view==='scoreboard'?'RANKED':view.toUpperCase()}</span>
                <h3>{heading[0]}</h3>
                <p>{heading[1]}</p>
              </div>
              <Settings2 size={25} aria-hidden="true" className="axe3d-pause__heading-glyph"/>
            </div>
            {confirmAction? <div className="axe3d-pause__confirm" role="alertdialog"
              aria-modal="true" aria-label="Confirm session action">
              <ShieldAlert size={35} aria-hidden="true"/>
              <h4>{confirmAction==='logout'?'Sign out of Atom X Eve?':confirmAction==='create'?'Create a new character?':'Return to character selection?'}</h4>
              <p>{confirmAction==='logout'
                ?'You will leave the current online session and sign out of this account.'
                :confirmAction==='create'?'You will leave the current Game 3D world and open the character creator. Your existing character remains saved.':'You will leave the current Game 3D world and return to character selection.'}</p>
              <div className="axe3d-pause__confirm-actions">
                <button type="button" className="axe3d-pause__secondary" onClick={()=>setConfirmAction(null)}>Stay in game</button>
                <button type="button" className="axe3d-pause__danger" onClick={executeSessionAction}>
                  Confirm {confirmAction==='logout'?'sign out':'leave world'}</button>
              </div>
            </div> : <>
              {view==='overview'&&<>
                {!entry&&<div className="axe3d-pause__quick-actions">
                  <button type="button" onClick={()=>selectView('services')}><Hammer size={19}/><span>Services</span><ChevronRight size={18}/></button>
                  <button type="button" onClick={()=>selectView('scoreboard')}><Trophy size={19}/><span>Ranked</span><ChevronRight size={18}/></button>
                  <button type="button" onClick={()=>selectView('graphics')}><Settings2 size={19}/><span>Settings</span><ChevronRight size={18}/></button>
                </div>}
                <div className="axe3d-pause__hero">
                  <span>WOLFVEIL · {entry?'TITLE SETTINGS':'ADVENTURE'}</span>
                  <h4>{entry?'Prepare your journey.':'The path is yours.'}</h4>
                  <p>{entry?'Audio, graphics and controls use the same saved preferences as the in-game Escape menu.'
                    :'Review your setup, then return to the living world. Other players and world systems are not paused.'}</p>
                  <button type="button" onClick={onClose}>
                    <Play size={18} fill="currentColor"/> {entry?'Return to Title':'Return to World'} <ChevronRight size={17}/>
                  </button>
                </div>
                <div className="axe3d-pause__shortcut-grid">
                  <button type="button" onClick={()=>selectView('graphics')}>
                    <Monitor size={22}/><strong>Display</strong><span>{graphics.quality} quality · {graphics.fpsCap} FPS</span>
                  </button>
                  <button type="button" onClick={()=>selectView('audio')}>
                    <Volume2 size={22}/><strong>Sound</strong><span>Theme at {Math.round(volume*100)}%</span>
                  </button>
                  <button type="button" onClick={()=>selectView('controls')}>
                    <Keyboard size={22}/><strong>Input</strong><span>WASD and mouse</span>
                  </button>
                  <button type="button" onClick={()=>selectView('community')}>
                    <Users size={22}/><strong>Community</strong><span>Chat · Echo · Players</span>
                  </button>
                  <button type="button" onClick={()=>selectView('ui')}>
                    <LayoutDashboard size={22}/><strong>UI</strong><span>HUD scale · Layout · Move boxes</span>
                  </button>
                </div>
              </>}
              {view==='services'&&!entry&&<div className="axe3d-pause__service-list" aria-label="Available services">
                {AXE_SERVICE_GROUPS.filter(group=>group.id!=='character').map(group=>(
                  <button type="button" key={group.id} className="axe3d-pause__service-link"
                    onClick={()=>onOpenService?.(group.id)}>
                    <span><strong>{group.label}</strong><small>{group.id==='skills'?'K · Combat and companion skills':
                      group.id==='quest_logbook'?'L · Quests and objectives':
                      group.id==='companion'?'P · Pets and mounts':
                      group.id==='spiritual'?'J · Spiritual progression':
                      group.id==='blacksmith'?'= · Equipment upgrades':'Open service'}</small></span>
                    <ChevronRight size={19} aria-hidden="true"/>
                  </button>
                ))}
                <p className="axe3d-pause__service-hint">Press C to open Character directly. Character does not open this Escape menu or the old Services strip.</p>
              </div>}
              {view==='scoreboard'&&!entry&&<div className="axe3d-pause__scoreboard" aria-label="World rankings">
                <div className="axe3d-pause__scoreboard-row"><span>World connection</span><strong>{presence.status==='connected'?'Online':presence.status==='full'?'Server full':presence.status==='connecting'?'Connecting':presence.status==='error'?'Unavailable':'Unknown'}</strong></div>
                <div className="axe3d-pause__scoreboard-row"><span>Players in world</span><strong>{Number.isFinite(presence.count)?presence.count:'—'} / {presence.max||20}</strong></div>
                <div className="axe3d-pause__scoreboard-empty"><Trophy size={24} aria-hidden="true"/>
                  <strong>Rankings</strong>
                  <p>No ranked leaderboard data has been reported to this menu. The live world connection and player count above are real session data, not a simulated leaderboard.</p>
                </div>
              </div>}
              {view==='audio'&&<div className="axe3d-pause__surface">
                <div className="axe3d-pause__surface-heading"><Volume2 size={22}/><div><strong>Game Theme</strong><p>Music volume, updated immediately.</p></div></div>
                <div className="axe3d-pause__volume-row">
                  <button type="button" className="axe3d-pause__icon-button" aria-label={volume>0?'Mute game theme':'Unmute game theme'}
                    onClick={()=>changeVolume(volume>0?0:lastVolumeRef.current)}>
                    {volume>0?<Volume2 size={20}/>:<VolumeX size={20}/>}
                  </button>
                  <input type="range" min="0" max="1" step=".01" aria-label="Game theme volume"
                    value={volume} onChange={e=>changeVolume(e.target.value)}/>
                  <output>{Math.round(volume*100)}%</output>
                </div>
                <p className="axe3d-pause__help">This setting controls the existing theme audio and is saved in your browser.</p>
              </div>}
              {view==='controls'&&<>
                <div className="axe3d-pause__surface">
                  <div className="axe3d-pause__surface-heading"><MousePointerClick size={22}/><div><strong>Movement Options</strong><p>WASD movement remains available at all times.</p></div></div>
                  <Switch label="Click to move" checked={controls.clickToMove}
                    description="Click the ground to walk there. WASD cancels the destination."
                    onChange={()=>setAXEClickToMoveEnabled(!controls.clickToMove)}/>
                  {/* Double taps are the blink dodge now (player/game3dBlinkDodge.mjs): this switch chose between the
                      moves it replaced, so it is hidden while they are unused. The saved choice is kept. */}
                  {GAME3D_ROLL_DODGE_SETTING_SHOWN && <Switch label="Roll dodges" checked={!!controls.dodgeRollVariant}
                    description="Double-tap W rolls forward and double-tap S rolls backward instead of the sidestep and the back flip."
                    onChange={()=>setAXEDodgeRollVariantEnabled(!controls.dodgeRollVariant)}/>}
                  <Switch label="Automatically lock nearby enemies" checked={controls.autoTargetNearby}
                    description="Off by default. Leave off to keep camera and movement independent of enemy spawns; middle-click still locks targets manually."
                    onChange={()=>setAXEAutoTargetNearbyEnabled(!controls.autoTargetNearby)}/>
                  <Switch label="Menu animations" checked={menuMotion}
                    description="Animate the title and Escape menu. Reduced-motion system settings still take precedence."
                    onChange={()=>updateMotion(!menuMotion)}/>
                </div>
                <div className="axe3d-pause__surface" data-testid="game3d-editable-keybinds">
                  <div className="axe3d-pause__keybind-head">
                    <div><h4 className="axe3d-pause__subhead">Customize keybinds</h4>
                      <p>Choose an action, then press its new key. Changes take effect immediately.</p></div>
                    <button type="button" className="axe3d-pause__keybind-reset"
                      onClick={()=>{
                        setKeybinds(saveGame3DKeybinds(GAME3D_DEFAULT_KEYBINDS));
                        setRebinding(null);setBindingMessage('Default keys restored.');
                      }}>Reset defaults</button>
                  </div>
                  {['gameplay','menu','map'].map(kind=><div key={kind}>
                    <h5 className="axe3d-pause__keybind-group-title">{kind==='gameplay'?'Movement & actions':kind==='map'?'World map controls':'Services & navigation'}</h5>
                    <div className="axe3d-pause__keybind-grid">
                      {GAME3D_BINDING_DEFINITIONS.filter(def=>def.kind===kind).map(def=>
                        <button type="button" key={def.id}
                          className={'axe3d-pause__keybind-row'+(rebinding===def.id?' is-capturing':'')}
                          aria-pressed={rebinding===def.id}
                          aria-label={'Change '+def.label+' key, currently '+game3dBindingLabel(keybinds[def.id])}
                          onClick={()=>{setRebinding(def.id);setBindingMessage((def.context==='map'?'Use a mouse button or wheel for ':'Press a key for ')+def.label+'. Escape cancels.');}}>
                          <span>{def.label}{def.id==='roll'&&!GAME3D_ROLL_KEY_ENABLED?' (off for now)':''}</span>
                          <kbd>{rebinding===def.id?'KEY / MOUSE':game3dBindingLabel(keybinds[def.id])}</kbd>
                        </button>)}
                    </div>
                  </div>)}
                  <p className="axe3d-pause__help" role="status">{bindingMessage||
                    'Reserved: Esc, Tab, number skills, F mount, G clan, and companion/combat shortcuts.'}</p>
                  <p className="axe3d-pause__help">Mouse looks and aims. Middle-click locks or releases a target; mouse buttons are not remappable here.</p>
                </div>
              </>}
              {view==='ui'&&<div className="axe3d-pause__hud-ui" data-testid="game3d-ui-customization-settings">
                <div className="axe3d-pause__surface">
                  <div className="axe3d-pause__surface-heading"><LayoutDashboard size={22}/><div>
                    <strong>Weapon &amp; Skill Layout</strong>
                    <p>Switch between the current compact row and the original Concept D with vertical weapons and horizontal skills. Equipment, cooldowns, and combat inputs never change.</p>
                  </div></div>
                  <OptionButtons label="Combat HUD preset" value={hudPrefs.layout}
                    items={GAME3D_HUD_LAYOUTS.map(o=>({id:o.id,text:o.label}))}
                    onPick={layout=>changeHudPrefs({...hudPrefs,layout})}/>
                  <p className="axe3d-pause__help">
                    {GAME3D_HUD_LAYOUTS.find(o=>o.id===hudPrefs.layout)?.description}
                  </p>
                </div>
                <div className="axe3d-pause__surface">
                  <div className="axe3d-pause__surface-heading"><Move size={22}/><div>
                    <strong>Scale &amp; Position HUD Boxes</strong>
                    <p>Adjust the entire HUD, resize individual elements, and rearrange them after entering the game.</p>
                  </div></div>
                  <label className="axe3d-pause__hud-range">
                    <span>Overall HUD size</span>
                    <input type="range" min=".7" max="1.35" step=".05"
                      aria-label="Overall HUD size" value={hudPrefs.globalScale}
                      onChange={e=>changeHudPrefs({...hudPrefs,globalScale:Number(e.target.value)})}/>
                    <output>{Math.round(hudPrefs.globalScale*100)}%</output>
                  </label>
                  <label className="axe3d-pause__hud-selector">
                    <span>Adjust box</span>
                    <select aria-label="Choose a HUD box to resize" value={hudPanel}
                      onChange={e=>setHudPanel(e.target.value)}>
                      {GAME3D_HUD_WIDGETS.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  </label>
                  <label className="axe3d-pause__hud-range">
                    <span>Selected box size</span>
                    <input type="range" min=".65" max="1.5" step=".05"
                      aria-label="Selected HUD box size" value={hudPrefs.widgets[hudPanel].scale}
                      onChange={e=>changeHudPanel(hudPanel,{scale:Number(e.target.value)})}/>
                    <output>{Math.round(hudPrefs.widgets[hudPanel].scale*100)}%</output>
                  </label>
                  <div className="axe3d-pause__hud-buttons">
                    <button type="button" onClick={()=>
                      changeHudPanel(hudPanel,{x:0,y:0,scale:1})}>
                      <RotateCcw size={15}/> Reset selected box
                    </button>
                    <button type="button" onClick={resetHudPositions}>
                      Reset all box positions
                    </button>
                    {!entry&&typeof onEditHUD==='function'&&
                      <button type="button" className="axe3d-pause__hud-edit-now"
                        onClick={onEditHUD}>
                        <Move size={15}/> Edit HUD in World
                      </button>}
                  </div>
                  <p className="axe3d-pause__help">
                    {entry?'Enter the world to drag and reposition boxes.':
                      'Select Edit HUD in World to drag the live boxes. You can also move them with arrow keys and press Esc to finish.'}
                    {' '}Settings are saved locally in this browser.
                  </p>
                </div>
              </div>}
              {view==='community'&&<div className="axe3d-pause__settings-grid" data-testid="game3d-community-settings">
                <div className="axe3d-pause__surface">
                  <div className="axe3d-pause__surface-heading">
                    <Users size={22}/><div><strong>World & Community</strong>
                      <p>Keep the game view clear. Multiplayer stays connected when a HUD item is hidden.</p>
                    </div>
                  </div>
                  <Switch label="World and party chat" checked={community.chat}
                    description="Allow the chat dock to appear when active. Press Enter to reveal it, then Enter again to type."
                    onChange={()=>changeCommunity({...community,chat:!community.chat})}/>
                  <Switch label="Always show chat" checked={community.chatAlwaysVisible}
                    description="Keep messages and channel options visible even when chat is idle."
                    onChange={()=>changeCommunity({...community,chatAlwaysVisible:!community.chatAlwaysVisible})}/>
                  <Switch label="Echo Chronicle book" checked={community.echo}
                    description="Keep the small book launcher next to the portrait. Incoming conversations remain accessible."
                    onChange={()=>changeCommunity({...community,echo:!community.echo})}/>
                  <Switch label="Mini Games events button" checked={community.miniGames}
                    description="Show the small sports and tabletop event icon next to the Chronicle controls."
                    onChange={()=>changeCommunity({...community,miniGames:!community.miniGames})}/>
                  <Switch label="Players online HUD badge" checked={community.online}
                    description="Show an optional small online count during gameplay. The live count remains here either way."
                    onChange={()=>changeCommunity({...community,online:!community.online})}/>
                  <OptionButtons label="Community UI size" value={community.scale}
                    items={[{id:.75,text:'75%'},{id:1,text:'100%'},{id:1.25,text:'125%'}]}
                    onPick={scale=>changeCommunity({...community,scale})}/>
                </div>
                <div className="axe3d-pause__surface">
                  <div className="axe3d-pause__surface-heading">
                    <MessageSquare size={22}/><div><strong>Online & Conversations</strong>
                      <p>Native community options without another floating settings box.</p>
                    </div>
                  </div>
                  <p className="axe3d-pause__help" role="status">
                    World server: {entry?'available after entering the world':
                      (presence.status==='unknown'?'waiting for current presence':
                        (presence.status+' · '+(Number.isFinite(presence.count)?presence.count:'—')+
                        '/'+(presence.max||20)+' players'))}.
                  </p>
                  {!entry&&<div className="axe3d-pause__shortcut-grid">
                    <button type="button" onClick={()=>{
                      onClose();window.dispatchEvent(new Event('game3dOpenWorldChat'));
                    }}><MessageSquare size={20}/><strong>Open Chat</strong><span>World / Party</span></button>
                    <button type="button" onClick={()=>{
                      onClose();window.dispatchEvent(new Event('game3dOpenEchoChronicle'));
                    }}><BookOpen size={20}/><strong>Open Echo</strong><span>Memory book</span></button>
                  </div>}
                </div>
              </div>}
              {view==='graphics'&&<div className="axe3d-pause__settings-grid">
                <Game3DPlatformGraphicsPanel open={open} onProfileApplied={showPlatformProfile}/>
                <div className="axe3d-pause__surface" data-testid="game3d-gpu-runtime-settings">
                  <GraphicsRuntimePanel sceneId="fallen-sky" enabled={open}/>
                </div>
                <div className="axe3d-pause__surface" data-testid="game3d-display-resolution-settings">
                  <div className="axe3d-pause__surface-heading"><Monitor size={22}/><div>
                    <strong>Display Resolution &amp; Interface Fit</strong>
                    <p>Change the 3D rendering workload, not the shape of your screen.</p>
                  </div></div>
                  <label className="axe3d-pause__display-selector">
                    <span>3D render resolution</span>
                    <select aria-label="3D render resolution" value={displaySettings.resolution}
                      onChange={event=>changeDisplay({...displaySettings,resolution:event.target.value})}>
                      {GAME3D_RENDER_RESOLUTIONS.map(option=>
                        <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </label>
                  <p className="axe3d-pause__help" role="status" data-testid="game3d-live-resolution">
                    Game viewport: {displayPreview.cssWidth} × {displayPreview.cssHeight} CSS pixels.
                    {' '}Requested render target: {displayPreview.width} × {displayPreview.height}.
                    {' '}{displayedPixels
                      ? `Drawing buffer: ${displayedPixels[0]} × ${displayedPixels[1]} physical pixels.`
                      : 'Waiting for the 3D renderer to initialize; no resolution has been confirmed yet.'}
                    {displayPreview.limited?' Limited to fit this browser’s safe texture/pixel budget.':''}
                  </p>
                  <OptionButtons label="Interface size" value={displaySettings.uiScale}
                    items={GAME3D_UI_SCALES.map(option=>({id:option.id,text:option.label}))}
                    onPick={uiScale=>changeDisplay({...displaySettings,uiScale})}/>
                  <p className="axe3d-pause__help">
                    Menus, buttons and HUD use the logical screen size and safe areas.
                    On phones, Steam Deck and desktop screens, the interface reflows instead
                    of stretching to the chosen 3D resolution. Native pixels uses device
                    pixel density where the browser and GPU budget allow.
                  </p>
                </div>
                <div className="axe3d-pause__surface" data-testid="game3d-world-variant-settings">
                  <OptionButtons label="World map" value={worldVariant}
                    items={[{id:'classic',text:'Classic Wolfveil · Restored'}]}
                    onPick={changeWorldVariant}/>
                  <p className="axe3d-pause__help">
                    Classic Wolfveil is the only active Game 3D map. We kept its
                    original terrain, town, mountain, quests and dungeons, while
                    reusing a few authentic Suigen trees, bamboo and boulders.
                    The complete Dominion of Suigen map is archived separately,
                    but cannot replace Classic through settings or saved choices.
                    Your character, equipment and quest progress are unchanged.
                  </p>
                  {worldVariantError&&<p role="alert" className="axe3d-pause__help">
                    Dominion load failed. Classic Wolfveil is still available: {worldVariantError}
                  </p>}
                </div>
                <div className="axe3d-pause__surface">
                  <OptionButtons label="Visual style" value={graphics.artStyle}
                    items={[{id:'original',text:'Classic'},{id:'ink',text:'Sumi-e Ink Wash'}]}
                    onPick={artStyle=>changeGraphics({...graphics,artStyle})}/>
                  {graphics.artStyle==='ink'&&<>
                    <OptionButtons label="Ink color profile" value={inkPaletteFor(graphics)}
                      items={[{id:'vibrant',text:'Vibrant Color'},{id:'classic',text:'Classic Ink'}]}
                      onPick={inkPalette=>changeGraphics({...graphics,inkPalette})}/>
                    <p className="axe3d-pause__help">Brush detail follows the selected quality preset.</p>
                  </>}
                </div>
                <div className="axe3d-pause__surface">
                  <OptionButtons label="Quality preset" value={graphics.quality}
                    items={PRESET_QUALITY.map(id=>({id,text:id.charAt(0).toUpperCase()+id.slice(1)}))}
                    onPick={quality=>changeGraphics({...graphics,quality})}/>
                  <Game3DCharacterDetailPanel quality={graphics.quality}/>
                  <Switch label="Dynamic Shadows" checked={graphics.shadows}
                    description="Enable real-time shadows in the 3D world."
                    onChange={()=>changeGraphics({...graphics,shadows:!graphics.shadows})}/>
                </div>
                <div className="axe3d-pause__surface">
                  <OptionButtons label="Frame rate cap" value={graphics.fpsCap}
                    items={FPS_CAPS.map(id=>({id,text:id+' FPS'}))}
                    onPick={fpsCap=>changeGraphics({...graphics,fpsCap})}/>
                  <OptionButtons label="GPU render profile" value={gpuProfile}
                    items={CLONE_GPU_PROFILES.map(id=>({id,text:id==='auto'?'Auto':id==='off'?'Disable adaptive scaling':id.charAt(0).toUpperCase()+id.slice(1)}))}
                    onPick={changeGpuProfile}/>
                  <p className="axe3d-pause__help">Performance and Balanced cut the drawing resolution, shadows, view distance and weather so this browser does less GPU work. The world asks for the high-performance GPU, which puts the framebuffer and textures on that GPU. {gpuInfo?.renderer?`Detected GPU: ${gpuInfo.renderer}. `:''}{gpuInfo?.deviceMemoryGb?`Device memory hint: ${gpuInfo.deviceMemoryGb} GB. `:''}Web pages cannot read a VRAM total, so this does not reserve a fixed amount of video memory. Antialiasing follows this profile the next time the world starts.</p>
                  <Switch label="Performance metrics (FPS / GPU / CPU)" checked={gpuStats}
                    description="Show the optional rendering diagnostics during gameplay. GPU timing is displayed only when the browser supports it."
                    onChange={()=>changeGpuStats(!gpuStats)}/>
                  <p className="axe3d-pause__help">Graphics changes are saved and applied to the existing renderer.</p>
                  <OptionButtons label="Install later" value={desktopInstall.target}
                    items={[{id:'browser',text:'Keep using the browser'},{id:'windows-exe',text:'Windows 10 .exe'}]}
                    onPick={changeDesktopInstall}/>
                  <p className="axe3d-pause__help" data-testid="game3d-desktop-install">
                    {desktopInstall.target==='windows-exe'
                      ? 'Saved. You want the Windows 10 program when it exists. '
                      : 'You are playing in the web browser. '}
                    A browser page cannot turn itself into an .exe, and there is no installer to download yet.
                    The Windows program is the later install, so the game can use the GPU outside the browser.
                  </p>
                  <h4 className="axe3d-pause__subhead">Graphics-card connection</h4>
                  <p className="axe3d-pause__help">The page cannot see the graphics card by itself. Download the bridge, run it on this Windows computer, and enter its pairing code. Or run it with -ExportOnly and load the JSON file it places in your user folder. This does not run on a phone.</p>
                  <p className="axe3d-pause__help"><a href={GAME3D_GPU_BRIDGE_DOWNLOAD}>Download graphics-card bridge</a></p>
                  <label className="axe3d-pause__help">Pairing code
                    <input value={bridgeCode} autoComplete="off" spellCheck="false"
                      onChange={event=>setBridgeCode(event.target.value)}
                      aria-label="Graphics-card bridge pairing code"/>
                  </label>
                  <button type="button" className="axe3d-pause__option" onClick={connectGpuBridge}>Connect</button>
                  <label className="axe3d-pause__help">Load report file
                    <input type="file" accept="application/json,.json" onChange={loadGpuBridgeFile}
                      aria-label="Load graphics-card report file"/>
                  </label>
                  <p className="axe3d-pause__help" role="status" data-testid="game3d-gpu-bridge">
                    {bridgeError||describeGame3DGpuReport(bridgeReport)}
                  </p>
                </div>
              </div>}
              {view==='session'&&!entry&&<div className="axe3d-pause__surface">
                <h4 className="axe3d-pause__subhead">Leave the world</h4>
                <p className="axe3d-pause__help">These actions end your current viewing session. They will not pause the online world.</p>
                {typeof onCreateCharacter==='function'&&<button type="button" className="axe3d-pause__session-action"
                  onClick={()=>setConfirmAction('create')}>
                  <UserPlus size={22}/><span><strong>Create Character</strong><small>Open the Game 3D character creator</small></span><ChevronRight size={18}/>
                </button>}
                <button type="button" className="axe3d-pause__session-action"
                  onClick={()=>setConfirmAction('character')}>
                  <DoorOpen size={22}/><span><strong>Character Selection</strong><small>Return to the character login screen</small></span><ChevronRight size={18}/>
                </button>
                <button type="button" className="axe3d-pause__session-action axe3d-pause__session-danger"
                  onClick={()=>setConfirmAction('logout')}>
                  <LogOut size={22}/><span><strong>Sign Out</strong><small>Log out of Atom X Eve</small></span><ChevronRight size={18}/>
                </button>
              </div>}
            </>}
            {error&&<p className="axe3d-pause__error" role="alert">{error}</p>}
          </div>
        </div>
        <footer className="axe3d-pause__footer">
          <span><span className="axe3d-pause__footer-spark"/> GAME 3D · {entry?'TITLE SETTINGS':'ONLINE WORLD'}</span>
          <span><kbd>ESC</kbd> {confirmAction?'Cancel':entry?'Close settings':'Resume game'}</span>
        </footer>
      </motion.section>}
    </motion.div>}
  </AnimatePresence>;
}
