// Player-centred, north-up minimap for every Fallen Sky place (hud/fallenSkyMapLayouts.mjs): the atlas, a sky land, the
// Mossburn cave, a vortex dungeon or a raid, whichever the player is in. The underlay is the place's own picture (drawn
// from the game's scene by scripts/render-fallen-sky-maps.mjs); monster groups and ogre camps (on the atlas), ways in
// and out, and every living monster near the player are drawn over it.
import {useEffect,useState} from 'react';
import {getPlayerPosition,subscribePlayerPosition} from '../playerPositionStore';
import {getFallenSkyLiveMap,subscribeFallenSkyLiveMap} from './fallenSkyLiveMapStore.mjs';
import {atlasMonsterPlan,fallenSkyMapFor,fallenSkyZoneAt} from './fallenSkyMapLayouts.mjs';
import {mapArrowDegrees} from './mapHeading.mjs';

// Radar units per metre, by kind of place: the 88-unit radar radius shows about 140 m of the atlas, 110 m of a sky
// land and 40-55 m underground.
export const FALLEN_SKY_MINIMAP_SCALE=Object.freeze({atlas:.63,skyland:.8,dungeon:1.6,cave:2.2,raid:1.7});
const SITE_COLORS={vortex:'#d9c8ff',dungeon:'#ffd59a',exit:'#b4e1f2',boss:'#ff9d92',start:'#9be3a4'};

export default function FallenSkyMinimap({region}){
  const [position,setPosition]=useState(getPlayerPosition);
  const [live,setLive]=useState(getFallenSkyLiveMap);
  useEffect(()=>{
    let last=0;
    return subscribePlayerPosition(next=>{
      const now=typeof performance!=='undefined'?performance.now():Date.now();
      if(last&&now-last<110)return;
      last=now;setPosition(next);
    });
  },[]);
  useEffect(()=>subscribeFallenSkyLiveMap(setLive),[]);
  const px=Number(position?.x)||0,pz=Number(position?.z)||0;
  const map=fallenSkyMapFor(region,{x:px,z:pz,y:live.player?.y});
  if(!map)return <div className="jade-compass-grid" aria-hidden="true" />;
  const S=FALLEN_SKY_MINIMAP_SCALE[map.kind]||1;
  const reach=88/S;
  const tx=x=>(x-px)*S,ty=z=>(pz-z)*S;
  const near=(x,z,r=0)=>Math.hypot(x-px,z-pz)<=reach+r;
  const b=map.bounds;
  const zone=fallenSkyZoneAt(map,{x:px,z:pz});
  const groups=map.kind==='atlas'?atlasMonsterPlan().filter(g=>near(g.x,g.z,g.radius)):[];
  const sites=map.kind==='atlas'?(map.sites||[]).filter(s=>near(s.x,s.z)):[];
  const points=map.kind!=='atlas'?(map.points||[]).filter(p=>near(p.x,p.z)):[];
  const enemies=live.region===region?live.enemies.filter(e=>near(e.x,e.z)&&
    (!Number.isFinite(live.player?.y)||!Number.isFinite(e.y)||Math.abs(e.y-live.player.y)<60)):[];
  const levels=groups.length?groups.map(g=>g.levelRange[0]):[];
  return <svg className="jade-dungeon-radar jade-fallen-sky-radar" viewBox="-100 -100 200 200"
    preserveAspectRatio="xMidYMid meet" role="img" data-testid="game3d-fallen-sky-minimap" data-map={map.id}
    aria-label={`${map.title} minimap. ${zone}. ${enemies.length} monsters nearby${levels.length?', monster groups level '+Math.min(...levels)+' to '+Math.max(...levels):''}. Player centred; north up.`}>
    <defs><clipPath id="jade-fallen-sky-radar-clip"><circle r="88"/></clipPath></defs>
    <g clipPath="url(#jade-fallen-sky-radar-clip)">
      <circle r="100" fill={map.kind==='skyland'?'#30435e':map.kind==='atlas'?'#123049':'#0b0d10'}/>
      <image href={map.url} x={tx(b.minX)} y={ty(b.maxZ)} width={(b.maxX-b.minX)*S} height={(b.maxZ-b.minZ)*S}
        preserveAspectRatio="none"/>
      {groups.map(g=><g key={g.id}>
        <circle cx={tx(g.x)} cy={ty(g.z)} r={Math.max(4,g.radius*S)} fill="#e5675f" fillOpacity=".2"
          stroke={g.ogres?'#ffb37a':'#ff8b80'} strokeWidth="1.3" strokeDasharray={g.ogres?'3 2':undefined}/>
        <text x={tx(g.x)} y={ty(g.z)+3} fontSize="7.5" fontWeight="bold" textAnchor="middle"
          fill="#ffe5e1" stroke="#3a1414" strokeWidth="2" paintOrder="stroke">{g.levelRange[0]}</text>
      </g>)}
      {sites.map((s,i)=><g key={'site'+i}>
        <circle cx={tx(s.x)} cy={ty(s.z)} r="4" fill="#12334a" stroke={SITE_COLORS[s.kind]||'#b4e1f2'} strokeWidth="1.6"/>
        <text x={tx(s.x)} y={ty(s.z)+2.6} fontSize="6.5" textAnchor="middle" fill={SITE_COLORS[s.kind]||'#b4e1f2'}>
          {s.kind==='vortex'?'◇':s.kind==='dungeon'?'⌂':s.kind==='boss'?'☠':'•'}</text>
      </g>)}
      {points.map((p,i)=><circle key={'pt'+i} cx={tx(p.x)} cy={ty(p.z)} r="3.2" fill="#12334a"
        stroke={p.kind==='boss'?'#ff9d92':'#d9c8ff'} strokeWidth="1.5"/>)}
      {enemies.map(e=><circle key={e.id} cx={tx(e.x)} cy={ty(e.z)} r={e.tier==='boss'||e.tier==='miniBoss'?4.4:2.8}
        fill={e.tier==='boss'||e.tier==='miniBoss'?'#ff3d3d':'#ff6969'} stroke="#3d1324" strokeWidth="1.1"/>)}
    </g>
    <path d="M0 -11 L8 10 L0 5 L-8 10 Z" transform={`rotate(${mapArrowDegrees(position)})`} data-heading={Math.round(mapArrowDegrees(position))}
      fill="#e8faff" stroke="#38bcff" strokeWidth="2.5"/>
    <circle r="88" fill="none" stroke="#a4cee2" strokeOpacity=".47" strokeWidth="1.5"/>
    <rect x="-70" y="62" width="140" height="15" rx="7.5" fill="#06131d" fillOpacity=".72"/>
    <text x="0" y="72.5" fontSize="7.4" fontWeight="bold" textAnchor="middle" letterSpacing=".03em"
      fill="#cfe2ea">{String(zone).toUpperCase().slice(0,34)}</text>
  </svg>;
}
