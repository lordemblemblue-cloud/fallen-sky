import { useEffect, useState, useRef } from 'react';
import { BookOpen, Compass, LocateFixed, Map, MapPin, Sparkles, Swords, X } from 'lucide-react';
import { getPlayerPosition, subscribePlayerPosition } from '../playerPositionStore';
import { getLunarCaveMapEnemies, subscribeLunarCaveMapEnemies } from '../dungeons/LunarCaveMapStore.mjs';
import { getWolfveilLiveMap, subscribeWolfveilLiveMap } from './WolfveilLiveMapStore.mjs';
import { LUNAR_CAVE_CHAMBERS,LUNAR_CAVE_PASSAGES,LUNAR_CAVE_WATER_END,LUNAR_CAVE_ROOM_RADIUS,LUNAR_CAVE_PASSAGE_HALF_WIDTH } from '../dungeons/LunarCaveLayout.mjs';
import { ASTRAL_PADS,ASTRAL_BRIDGES,ASTRAL_PAD_RADIUS,ASTRAL_BRIDGE_HALF_WIDTH } from '../dungeons/AstralDungeonLayout.mjs';
import { getQuestState, subscribeQuests } from '../useQuestStore';
import { AXE_FIRST_REGION } from '../axe/world/AXEFirstRegionLayout';
import { getMapMarkers, getMapScale, getMapZone, getQuestNavigationTarget, projectOnScale } from './worldMapData';
import WolfveilWorldMapLayers from './WolfveilWorldMapLayers';
import { getFallenSkyLiveMap, subscribeFallenSkyLiveMap } from './fallenSkyLiveMapStore.mjs';
import { fallenSkyMapFor, fallenSkyMapInfo, fallenSkyMapLabels, fallenSkyMapSubtitle, isFallenSkyMapRegion } from './fallenSkyMapLayouts.mjs';
import { mapArrowDegrees } from './mapHeading.mjs';
import { mapTeleportPoints, requestMapTeleport } from '../death/mapTeleport.mjs';
import {getActiveCharacter} from '../characterStore';
import {getNavigation,subscribeNavigation,openNavigation,setTrailColor,markNavigation,clearNavigation,saveNavigation,removeSavedNavigation,mapWorldPoint,anchoredZoom,TRAIL_COLORS} from './questNavigationState.mjs';
import {getPartyNavigation,subscribePartyNavigation,sharePartyNavigation} from './partyNavigation';
import {mapPointerMatches,mapWheelDirection} from '../player/Game3DKeybinds.mjs';
import './AXEWorldMapOverlay.css';

const FILTERS = [
  { id:'quest', label:'Quests', icon:BookOpen },
  { id:'mob', label:'Mobs', icon:Swords },
  { id:'portal', label:'Portals', icon:Compass },
  { id:'npc', label:'NPCs', icon:MapPin },
  { id:'teleport', label:'Teleports', icon:Sparkles },
];
const visibleCategory = (marker,flags) =>
  ['saved','personal','party','landmark','player','objective'].includes(marker.type)||flags[marker.type]!==false;
const MARKER_SHORT = {npc:'!',mob:'⚔',cave:'⌂',portal:'◇',landmark:'◆',objective:'✦',teleport:'⟡',saved:'★',personal:'◆',party:'✚'};

export default function AXEWorldMapOverlay({ region='wolfveil', onClose }) {
  const [position,setPosition]=useState(getPlayerPosition);
  const [nav,setNav]=useState(getNavigation);
  const [partyPins,setPartyPins]=useState(getPartyNavigation);
  const [pinMessage,setPinMessage]=useState('');
  const [customPoint,setCustomPoint]=useState(null);
  const svgRef=useRef(null),gesture=useRef(null),suppressClick=useRef(false);
  useEffect(()=>{openNavigation(getActiveCharacter()?.id);return subscribeNavigation(setNav);},[]);
  useEffect(()=>subscribePartyNavigation(setPartyPins),[]);

  const [dungeonEnemies,setDungeonEnemies]=useState(getLunarCaveMapEnemies);
  const [liveMap,setLiveMap]=useState(getWolfveilLiveMap);
  const [quests,setQuests]=useState(getQuestState);
  const [zoom,setZoom]=useState(1);
  const [follow,setFollow]=useState(true);
  const [focus,setFocus]=useState({x:500,y:500});
  const [flags,setFlags]=useState({quest:true,mob:true,cave:true,portal:true,npc:true,teleport:true});
  const [teleport,setTeleport]=useState({busy:false,message:''}); // a jump from the map (death/mapTeleport.mjs)
  const [selected,setSelected]=useState(null);
  const [zoneDetail,setZoneDetail]=useState(null); // Wolfveil field / mob area chosen on the map
  const [fsLive,setFsLive]=useState(getFallenSkyLiveMap); // Fallen Sky places: live monsters and the player's height
  useEffect(()=>subscribeFallenSkyLiveMap(setFsLive),[]);
  useEffect(()=>subscribeQuests(setQuests),[]);
  useEffect(()=>subscribeLunarCaveMapEnemies(setDungeonEnemies),[]);
  useEffect(()=>subscribeWolfveilLiveMap(setLiveMap),[]);
  useEffect(()=>{
    // Player position arrives every animation frame. Map rendering needs ~5fps.
    let last=0;
    return subscribePlayerPosition(p=>{
      if(typeof performance!=='undefined'&&performance.now()-last<190)return;
      last=typeof performance!=='undefined'?performance.now():0;
      setPosition(p);
    });
  },[]);
  useEffect(()=>{
    const onKey=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation?.();onClose?.();}
    };
    window.addEventListener('keydown',onKey,true);
    return()=>window.removeEventListener('keydown',onKey,true);
  },[onClose]);
  const isAstral=region==='astral-dungeon';
  const isDungeon=region==='lunar-cave'||isAstral;
  // Fallen Sky: the atlas, a sky land, the cave, a vortex dungeon or a raid, whichever the player is in.
  const fsRegion=isFallenSkyMapRegion(region);
  const fsPlayerY=fsLive.region===region?fsLive.player?.y:undefined;
  const fsMap=fsRegion?fallenSkyMapFor(region,{x:position.x,z:position.z,y:fsPlayerY}):null;
  const scale=getMapScale(region,{x:position.x,z:position.z,y:fsPlayerY});
  const project=(x,z)=>projectOnScale(scale,x,z);
  const charted=getMapMarkers(region,{x:position.x,z:position.z,y:fsPlayerY});
  const liveNpcIds=new Set((region==='wolfveil'?liveMap.npcs:[]).map(npc=>'npc:'+npc.id));
  const target=getQuestNavigationTarget(region,quests,position);
  // The atlas's teleport points (its respawn points, all unlocked for now): on its map, and listed beside it on the
  // atlas or a sky land above it (owner 2026-12-07: "teleport to a certain area ... from your map").
  const teleportWorld=!!fsMap&&(fsMap.kind==='atlas'||fsMap.kind==='skyland');
  const teleportPoints=teleportWorld?mapTeleportPoints():[];
  const teleportTo=async id=>{
    if(teleport.busy)return;
    setTeleport({busy:true,message:''});
    const result=await requestMapTeleport(id);
    if(result.ok){setTeleport({busy:false,message:''});onClose?.();}
    else setTeleport({busy:false,message:result.reason||'Could not teleport.'});
  };
  const mapId=fsMap?.id||region;
  const here=p=>p?.region===region&&p.mapId===mapId;
  const markers=[
    ...nav.saved.filter(here).map((p,i)=>({...p,id:'saved:'+i,type:'saved',live:true,description:'Saved location'})),
    ...(here(nav.marker)?[{...nav.marker,id:'personal:active',type:'personal',live:true,description:'Personal waypoint'}]:[]),
    ...partyPins.filter(p=>here(p)&&!nav.arrived.includes(p.id)).map(p=>({...p,id:'party:'+p.id,type:'party',live:true,description:'Party waypoint'})),
    ...charted.filter(marker=>!(marker.type==='npc'&&liveNpcIds.has(marker.id))),
    ...(isDungeon?dungeonEnemies.map(e=>({
      id:'live-mob:'+e.id,name:e.name,type:'mob',x:e.x,z:e.z,live:true,
      radius:0,levelRange:e.level===null?null:[e.level,e.level],
      description:'Live monster position · '+(e.level===null?'unknown level':'Level '+e.level),
    })):[]),
    ...(region==='wolfveil'?liveMap.enemies.map(e=>({
      id:'live-mob:'+e.id,name:e.name,type:'mob',x:e.x,z:e.z,live:true,radius:0,
      levelRange:e.level===null?null:[e.level,e.level],
      description:(e.tier==='boss'?'Live boss':'Live enemy')+' · updated from the world',
    })):[]),
    ...(region==='wolfveil'?liveMap.npcs.map(npc=>({
      id:'npc:'+npc.id,name:npc.name,type:'npc',x:npc.x,z:npc.z,live:true,
      description:'Quest NPC · live position',
    })):[]),
    // every living monster of the place (a sky land's or the cave's own, not the ground's far below)
    ...(fsMap&&fsLive.region===region?fsLive.enemies.filter(e=>!Number.isFinite(fsPlayerY)||!Number.isFinite(e.y)||
      Math.abs(e.y-fsPlayerY)<60).map(e=>({
      id:'live-mob:'+e.id,name:e.name,type:'mob',x:e.x,z:e.z,live:true,radius:0,liveDot:true,boss:e.tier==='boss'||e.tier==='miniBoss',
      levelRange:e.level===null?null:[e.level,e.level],
      description:'Living monster · '+(e.level===null?'unknown level':'Level '+e.level)+(e.tier&&e.tier!=='normal'?' · '+e.tier:''),
    })):[]),
    ...(fsMap&&fsLive.region===region?fsLive.npcs.map(npc=>({
      id:'npc:'+npc.id,name:npc.name,type:'npc',x:npc.x,z:npc.z,live:true,description:'Quest NPC · live position',
    })):[]),
    ...(fsMap?.kind==='atlas'?teleportPoints.map(p=>({
      id:'teleport:'+p.id,name:p.label,type:'teleport',x:p.x,z:p.z,live:true,teleportId:p.id,unlocked:p.unlocked,
      description:(p.kind==='start'?'The town gate':p.kind==='place'?'A place of the map':'A wayshrine')+' · teleport point'+(p.unlocked?'':' (locked)'),
    })):[]),
    ...(target?[{...target,id:'objective:'+target.questId,type:'objective',name:target.navLabel,
      description:target.live?'Tracked quest objective':'Tracked objective — charted only'}]:[])];
  const playerPoint=project(position.x,position.z);
  const center=follow?playerPoint:focus;
  const viewSize=1000/zoom;
  const half=viewSize/2;
  const viewX=Math.max(0,Math.min(1000-viewSize,center.x-half));
  const viewY=Math.max(0,Math.min(1000-viewSize,center.y-half));
  const marker=markers.find(m=>m.id===selected)||(zoneDetail?.id===selected?zoneDetail:null)||(customPoint?.id===selected?customPoint:null);
  const zones=region==='forest'?AXE_FIRST_REGION.zones:[];
  const roads=region==='forest'?AXE_FIRST_REGION.roads:[];
  const river=region==='forest'?AXE_FIRST_REGION.river:null;
  const questLabel=target?.navLabel||'Select a tracked quest in Quest Logbook';
  const pointOf=(e,svg=svgRef.current)=>{
    const matrix=svg?.getScreenCTM();if(!matrix)return null;
    const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(matrix.inverse());
  };
  const onSelectMap=e=>{
    if(suppressClick.current||e.target.closest?.('g[role="button"]'))return;
    const p=pointOf(e);if(!p||p.x<0||p.x>1000||p.y<0||p.y>1000)return;
    const w=mapWorldPoint(scale,p);
    const point={...w,id:'custom:point',name:'Custom location',region,mapId,live:true,description:'Selected coordinates'};
    setCustomPoint(point);setSelected(point.id);
  };
  const onDown=e=>{
    if(!mapPointerMatches(e.button)||e.target.closest?.('g[role="button"]'))return;
    const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;
    gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,center:{x:viewX+half,y:viewY+half},ratioX:matrix.a,ratioY:matrix.d,moved:false};
    suppressClick.current=false;e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove=e=>{
    const g=gesture.current;if(!g||g.id!==e.pointerId)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.hypot(dx,dy)<4&&!g.moved)return;
    g.moved=true;suppressClick.current=true;setFollow(false);
    setFocus({x:g.center.x-dx/g.ratioX,y:g.center.y-dy/g.ratioY});
  };
  const onUp=e=>{if(gesture.current?.id!==e.pointerId)return;gesture.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);};
  const wheelRef=useRef(null);
  wheelRef.current=e=>{
    const dir=mapWheelDirection(e.deltaY);if(!dir)return;
    e.preventDefault();e.stopPropagation();
    const p=pointOf(e);if(!p)return;
    const z=Math.max(1,Math.min(8,zoom*Math.exp(dir*.18)));
    setFocus(anchoredZoom({x:viewX,y:viewY,size:viewSize},p,z));setFollow(false);setZoom(z);
  };
  useEffect(()=>{const svg=svgRef.current;const wheel=e=>wheelRef.current?.(e);svg?.addEventListener('wheel',wheel,{passive:false});return()=>svg?.removeEventListener('wheel',wheel);},[]);
  const selectedPoint=marker&&{...marker,region,mapId};
  const share=async()=>{if(!selectedPoint)return;setPinMessage('Sharing…');try{await sharePartyNavigation(selectedPoint);setPinMessage('Shared with your party.');}catch(e){setPinMessage(e.message||'Unable to share.');}};

  const coords=pos=>project(pos[0],pos[2]);
  const regionText=fsMap?fsMap.title:region==='temporary-platform'?'Temporary Platform':isAstral?'Moonfall Expanse':isDungeon?'Lunar Cave Dungeon':region==='forest'?'First Territory':'Wolfveil Valley';
  const chartInfo=fsMap?fallenSkyMapInfo(fsMap):region==='temporary-platform'?'A small empty staging platform. The overworld is temporarily unloaded.':isAstral?'Four central metal platforms with eight interconnected side rings and flowing energy boundaries. All bridges and live high-level monsters appear here; loot requires server verification.':
    isDungeon?'The stone corridors, five battle halls and monster dots reflect this dungeon instance. Red markers show living enemies from Game 3D.':
    region==='forest'?'Travel portals marked “charted” are mapped reserves, not active transport.':
    'Gold rings are open fighting grounds (level, no monsters). Red rings are mob areas. Smaller red dots are living enemies, and quest NPCs use their real positions. Mountains ring the valley.';
  return <div className="axe-world-map-backdrop" role="presentation" onPointerDown={e=>e.stopPropagation()}>
    <section className="axe-world-map-dialog" role="dialog" aria-modal="true" aria-label="World map"
      onKeyDown={e=>e.stopPropagation()}>
      <header className="axe-world-map-heading">
        <div><Map size={25}/><span><strong>{fsMap&&fsMap.kind!=='atlas'?fallenSkyMapSubtitle(fsMap).split(' · ')[0].toUpperCase()+' MAP':'WORLD MAP'}</strong><small>{regionText+' · '+getMapZone(region,{...position,y:fsPlayerY})}</small></span></div>
        <span className="axe-world-map-coordinates">X {Math.round(position.x)} · Z {Math.round(position.z)}</span>
        <button type="button" onClick={onClose} aria-label="Close world map"><X size={23}/></button>
      </header>
      <div className="axe-world-map-main">
        <nav className="axe-world-map-filters" aria-label="Map markers">
          <h3>SHOW ON MAP</h3>
          {FILTERS.map(({id,label,icon:Icon})=><button type="button" key={id}
            aria-pressed={flags[id]!==false} onClick={()=>setFlags(prev=>({...prev,[id]:prev[id]===false}))}>
            <Icon size={19}/>{label}<span>{flags[id]!==false?'●':'○'}</span>
          </button>)}
          <div className="axe-world-map-filter-note">
            <strong><LocateFixed size={17}/> Active objective</strong>
            <p>{questLabel}</p>
          </div>
          {teleportWorld&&<div className="axe-world-map-teleports" data-testid="map-teleport-list">
            <strong><Sparkles size={17}/> Teleport</strong>
            {teleport.message&&!marker?.teleportId&&<p className="axe-world-map-teleport-note">{teleport.message}</p>}
            <ul>{teleportPoints.map(p=><li key={p.id}><button type="button" disabled={teleport.busy||!p.unlocked}
              title={p.unlocked?'Teleport to '+p.label:p.label+' (locked)'} onClick={()=>teleportTo(p.id)}>
              <span>⟡</span>{p.label}</button></li>)}</ul>
          </div>}
        </nav>
        <div className="axe-world-map-maparea">
          <div className="axe-world-map-maphead"><Compass size={16}/> {scale.name} <span>North ↑</span></div>
          <svg className="axe-world-map-canvas" role="group" aria-label={'Top-down map of '+regionText}
            viewBox={[viewX,viewY,viewSize,viewSize].join(' ')}
            preserveAspectRatio="xMidYMid meet" ref={svgRef} onClick={onSelectMap}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <defs>
              <radialGradient id="axe-world-map-base"><stop stopColor="#526978"/><stop offset="0.6" stopColor="#253e50"/><stop offset="1" stopColor="#122a40"/></radialGradient>
              <pattern id="axe-map-contours" width="75" height="75" patternUnits="userSpaceOnUse">
                <path d="M-10 22 Q15 -3 40 20 T95 16 M-10 50 Q23 25 50 51 T100 54"
                  fill="none" stroke="#b9d5e1" strokeOpacity=".15" strokeWidth="2"/>
              </pattern>
              <filter id="axe-marker-glow"><feGaussianBlur stdDeviation="4"/></filter>
            </defs>
            <rect x="0" y="0" width="1000" height="1000" fill="url(#axe-world-map-base)"/>
            <rect x="0" y="0" width="1000" height="1000" fill="url(#axe-map-contours)"/>
            {Array.from({length:9},(_,i)=><g key={i} stroke="#b7d3dd" strokeOpacity=".08">
              <path d={'M '+(i+1)*100+' 0 V 1000'}/><path d={'M 0 '+(i+1)*100+' H 1000'}/>
            </g>)}
            {fsMap&&(()=>{
              const a=project(fsMap.bounds.minX,fsMap.bounds.maxZ),c=project(fsMap.bounds.maxX,fsMap.bounds.minZ);
              return <g aria-label={fsMap.title+' from above'} data-fallen-sky-map={fsMap.id}>
                <rect x="0" y="0" width="1000" height="1000" fill={fsMap.kind==='skyland'?'#30435e':fsMap.kind==='atlas'?'#123049':'#0b0d10'}/>
                <image href={fsMap.url} x={a.x} y={a.y} width={c.x-a.x} height={c.y-a.y} preserveAspectRatio="none"/>
                {fallenSkyMapLabels(fsMap).map(l=>{
                  const p=project(l.x,l.z);
                  return <text key={'zone:'+l.name} x={p.x} y={p.y} fontSize={Math.max(10,15/Math.sqrt(zoom))} textAnchor="middle"
                    fill="#f4ead8" fillOpacity=".92" stroke="#10161d" strokeWidth="4" paintOrder="stroke"
                    style={{pointerEvents:'none',letterSpacing:'.04em'}}>{l.name}</text>;
                })}
              </g>;
            })()}
            {region==='lunar-cave'&&<g aria-label="Dungeon walls, corridors and chambers">
              {[...LUNAR_CAVE_CHAMBERS,LUNAR_CAVE_WATER_END].map((c,i)=>{
                const p=project(c.x,c.z);
                return <circle key={'dungeon-wall-'+i} cx={p.x} cy={p.y}
                  r={(LUNAR_CAVE_ROOM_RADIUS+2.5)*1000/(scale.maxX-scale.minX)} fill="#7793a5"/>;
              })}
              {LUNAR_CAVE_PASSAGES.map((p,i)=>{
                const a=project(p.ax,p.az),b=project(p.bx,p.bz);
                return <line key={'dungeon-pass-wall-'+i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke="#7793a5" strokeWidth={(LUNAR_CAVE_PASSAGE_HALF_WIDTH+2.5)*2000/(scale.maxX-scale.minX)} strokeLinecap="round"/>;
              })}
              {[...LUNAR_CAVE_CHAMBERS,LUNAR_CAVE_WATER_END].map((c,i)=>{
                const p=project(c.x,c.z);
                return <circle key={'dungeon-room-'+i} cx={p.x} cy={p.y}
                  r={LUNAR_CAVE_ROOM_RADIUS*1000/(scale.maxX-scale.minX)} fill="#1c3544"/>;
              })}
              {LUNAR_CAVE_PASSAGES.map((p,i)=>{
                const a=project(p.ax,p.az),b=project(p.bx,p.bz);
                return <line key={'dungeon-pass-'+i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke="#1c3544" strokeWidth={LUNAR_CAVE_PASSAGE_HALF_WIDTH*2000/(scale.maxX-scale.minX)} strokeLinecap="round"/>;
              })}
            </g>}
            {region==='wolfveil'&&<WolfveilWorldMapLayers zoom={zoom}
              flags={{fighting:true,mob:flags.mob!==false}}
              onSelect={m=>{setZoneDetail(m);setSelected(m.id);}}/>}
            {isAstral&&<g aria-label="Moonfall platforms and connected bridges">
              {ASTRAL_BRIDGES.map(b=>{
                const a=project(b.ax,b.az),c=project(b.bx,b.bz);
                return <line key={b.id} x1={a.x} y1={a.y} x2={c.x} y2={c.y}
                  stroke="#8399ba" strokeWidth={ASTRAL_BRIDGE_HALF_WIDTH*2000/(scale.maxX-scale.minX)}
                  strokeLinecap="round"/>;
              })}
              {ASTRAL_PADS.map(p=>{
                const a=project(p.x,p.z);
                return <g key={p.id}>
                  <circle cx={a.x} cy={a.y} r={ASTRAL_PAD_RADIUS*1000/(scale.maxX-scale.minX)}
                    fill="#374e68" stroke="#edcc8d" strokeWidth="4"/>
                  <circle cx={a.x} cy={a.y} r={(ASTRAL_PAD_RADIUS-4)*1000/(scale.maxX-scale.minX)}
                    fill="none" stroke="#88c2f8" strokeWidth="2"/>
                  <text x={a.x} y={a.y+5} fill="#fff4df" fontSize="16"
                    textAnchor="middle">{p.index}</text>
                </g>;
              })}
            </g>}

            {zones.map(zone=>{
              const center=coords(zone.center);
              return <g key={zone.id}><circle cx={center.x} cy={center.y}
                r={zone.radius/(scale.maxX-scale.minX)*1000}
                stroke="#b5cbd8" strokeOpacity=".38" strokeDasharray="7 7"
                fill="#8cabb7" fillOpacity=".12"/>
                <text x={center.x} y={center.y-12} fill="#e8e0d0" fontSize="15"
                  textAnchor="middle" stroke="#15283a" strokeWidth="3" paintOrder="stroke">{zone.name}</text></g>;
            })}
            {roads.map(road=><polyline key={road.id}
              points={road.points.map(p=>{const t=coords(p);return t.x+','+t.y}).join(' ')}
              fill="none" stroke="#dbd4be" strokeOpacity=".55" strokeWidth={Math.max(2,road.width/3)}
              strokeLinejoin="round" strokeLinecap="round"/>)}
            {river&&<polyline
              points={river.points.map(p=>{const t=coords(p);return t.x+','+t.y}).join(' ')}
              fill="none" stroke="#7fb9d7" strokeOpacity=".7" strokeWidth={river.width/4}
              strokeLinejoin="round"/>}
            {markers.filter(m=>visibleCategory(m,flags) && (m.type!=='objective'||flags.quest!==false) &&
              // the atlas's 40-odd named places come in from 140 % zoom; towns, ways in and monster groups always show
              !(fsMap?.kind==='atlas'&&m.id.startsWith('place:')&&!m.town&&zoom<1.4)).map(m=>{
              const pt=project(m.x,m.z);
              const isSelected=m.id===selected;
              const isObjective=m.type==='objective';
              const fill=m.type==='party'?'#34d399':m.type==='personal'?'#7dd3fc':m.type==='saved'?'#fcd34d':isObjective?'#fbbf24':m.type==='mob'?'#d5a2a2':m.type==='teleport'?'#9be7ff':m.type==='portal'?'#d8d4f3':
                m.type==='cave'?'#ecd2a5':'#b4d9e9';
              return <g key={m.id} role="button" tabIndex={0}
                aria-label={m.name+' — '+m.description}
                onClick={e=>{e.stopPropagation();if(!suppressClick.current)setSelected(m.id);}}
                onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(m.id);}}}
                style={{cursor:'pointer'}} opacity={m.live===false ? .62 : 1}>
                {m.type==='mob'&&<circle cx={pt.x} cy={pt.y} r={m.radius/(scale.maxX-scale.minX)*1000}
                  fill="#db9290" fillOpacity=".13" stroke="#d3a7a0" strokeOpacity=".5" strokeDasharray="4 4"/>}
                {(isSelected||isObjective)&&<circle cx={pt.x} cy={pt.y} r="19" stroke="#e7f6fc"
                  strokeWidth="3" strokeOpacity=".6" fill="none"/>}
                {m.liveDot?<circle cx={pt.x} cy={pt.y} r={(m.boss?9:5.5)/Math.sqrt(zoom)} fill={m.boss?'#ff3d3d':'#ff6969'}
                  stroke="#3d1324" strokeWidth="2"/>:<>
                <circle cx={pt.x} cy={pt.y} r={isObjective?13:11}
                  fill="#12334a" stroke={fill} strokeWidth="3"/>
                <text x={pt.x} y={pt.y+5} fill={fill} fontSize={m.planned?13:isObjective?17:15}
                  fontWeight="bold" textAnchor="middle">{m.planned&&m.levelRange?m.levelRange[0]:MARKER_SHORT[m.type]||'•'}</text></>}
                {(zoom>=1.4&&!isDungeon&&!m.liveDot||zoom>=2.5&&isDungeon||isSelected||isObjective||m.town||
                  m.type==='mob'&&!isDungeon&&!fsMap||m.type==='mob'&&fsMap&&!m.liveDot&&zoom>=1.4)&&<text x={pt.x} y={pt.y-21}
                  fontSize="15" textAnchor="middle" fill="#f5ede3" stroke="#142c40"
                  strokeWidth="4" paintOrder="stroke">{m.name}{m.levelRange?' (Lv '+m.levelRange.join('–')+')':''}</text>}
              </g>;
            })}
            <g aria-label="Your location">
              <circle cx={playerPoint.x} cy={playerPoint.y} r="20" fill="#e4f6ff" fillOpacity=".19"/>
              <g transform={'translate('+playerPoint.x+' '+playerPoint.y+') rotate('+mapArrowDegrees(position)+')'} data-heading={Math.round(mapArrowDegrees(position))}>
                <path d="M0 -17 L11 13 L0 7 L-11 13 Z" fill="#e8f8ff" stroke="#5cbde9" strokeWidth="3"/>
              </g>
            </g>
          </svg>
          <div className="axe-world-map-zoom">
            <button onClick={()=>setZoom(z=>Math.min(8,z*1.5))} aria-label="Zoom in">+</button>
            <span>{Math.round(zoom*100)}%</span>
            <button onClick={()=>setZoom(z=>Math.max(1,z/1.5))} aria-label="Zoom out">−</button>
            <button onClick={()=>{setFollow(true);setSelected(null);}} title="Center on player" aria-label="Center on player"><LocateFixed size={17}/></button>
          </div>
        </div>
        <aside className="axe-world-map-details">
          <h3><MapPin size={20}/> LOCATION DATA</h3>
          {marker?<div><strong>{marker.name}</strong><span>{marker.description}</span>
            {marker.levelRange&&<span>Enemy levels: {marker.levelRange.join('–')}</span>}
            <span>World position: {Math.round(marker.x)}, {Math.round(marker.z)}</span>
            {marker.teleportId&&<button type="button" className="axe-world-map-teleport-go" disabled={teleport.busy||!marker.unlocked}
              onClick={()=>teleportTo(marker.teleportId)}>{teleport.busy?'Teleporting…':marker.unlocked?'Teleport here':'Locked'}</button>}
            {marker.teleportId&&teleport.message&&<em>{teleport.message}</em>}
            <button type="button" onClick={()=>markNavigation(selectedPoint)}>Follow waypoint</button>
            <button type="button" onClick={()=>saveNavigation(selectedPoint)}>Save location</button>
            <button type="button" onClick={share}>Share with party</button>
            {marker.type==='saved'&&<button type="button" onClick={()=>removeSavedNavigation(nav.saved.find(p=>here(p)&&p.x===marker.x&&p.z===marker.z))}>Remove saved location</button>}
            {pinMessage&&<span role="status">{pinMessage}</span>}
            {!marker.live&&<em>Charted reserve — unavailable in the current build.</em>}
          </div>:<div><strong>{getMapZone(region,{...position,y:fsPlayerY})}</strong>
            {fsMap&&<span>{fallenSkyMapSubtitle(fsMap)}</span>}
            <span>Select an icon on the map for local information.</span>
            {target&&<span>Tracked quest: {target.navLabel}</span>}</div>}
          <div className="axe-map-navigation-controls">
            <strong>Trail color</strong>
            <div className="axe-map-trail-colors">{Object.entries(TRAIL_COLORS).map(([id,p])=><button key={id} type="button" title={p.label} aria-label={p.label} aria-pressed={nav.color===id} style={{background:p.primary}} onClick={()=>setTrailColor(id)}/>)}</div>
            {nav.marker&&<button type="button" onClick={clearNavigation}>Clear waypoint</button>}
            <strong>Saved locations</strong>
            {nav.saved.filter(here).map((p,i)=><button key={i} type="button" onClick={()=>{setFocus(project(p.x,p.z));setFollow(false);setZoom(z=>Math.max(2,z));setSelected('saved:'+i);}}>{p.name}</button>)}
          </div>
          <p className="axe-world-map-chart-info">{chartInfo}</p>
          <div className="axe-world-map-legend">
            <span><i className="axe-map-dot-player"/> Player</span>
            <span><i className="axe-map-dot-quest"/> Objective</span>
            <span><i className="axe-map-dot-mob"/> {fsMap?(fsMap.kind==='atlas'?'Monster groups, ogre camps, living monsters':'Living monsters'):isDungeon?'Living monsters':region==='wolfveil'?'Mob areas and live enemies':'Enemy level zones'}</span>
            {region==='wolfveil'&&<span><i className="axe-map-dot-quest" style={{background:'#f2c46b'}}/> Open fighting grounds</span>}
            <span><i className="axe-map-dot-point"/> Landmarks / travel</span>
            {teleportWorld&&<span><i className="axe-map-dot-teleport"/> Teleport points (select one, then Teleport here)</span>}
          </div>
        </aside>
      </div>
      <footer className="axe-world-map-foot">
        <span>{'Follow the flowing quest trail up to 70 m. Select a location to save, follow or share.'}</span>
        <span>Drag to pan · Scroll to zoom · Click to select</span>
      </footer>
    </section>
  </div>;
}