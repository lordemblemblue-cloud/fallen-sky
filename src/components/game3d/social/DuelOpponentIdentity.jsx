import {useEffect,useState} from 'react';
import EnemyHealthBar from '../EnemyHealthBar';
import {TITLE_PATHS} from '../progression/titleData';
import {getPrismaticTitleImage} from '../progression/prismaticTitleEmblems.mjs';

// Read-only overlay: never infer health from presence or a local player store.
export default function DuelOpponentIdentity({id,name,hp,maxHp,active}){
 const [head,setHead]=useState(null);
 useEffect(()=>{
  setHead(null);
  if(!active||!id)return;
  const sample=()=>{
   const anchor=window.__duelFeetPositions?.opponentHead;
   setHead(window.__activeDuel?.opponentId===id&&anchor?.id===id?anchor:null);
  };
  sample();const timer=setInterval(sample,50);
  return ()=>clearInterval(timer);
 },[id,active]);
 if(!active||!head||head.id!==id||!Number.isFinite(hp)||!Number.isFinite(maxHp)||maxHp<=0||hp<=0)return null;
 const label=head.name||name||'Opponent';
 const title=TITLE_PATHS.find(t=>t.id===head.titlePath&&Number.isInteger(head.titleRank)&&head.titleRank>=1&&head.titleRank<=15);
 const emblem=title?getPrismaticTitleImage(title.id,head.titleRank):null;
 return <div data-testid="game3d-duel-opponent-identity" className="absolute inset-0 pointer-events-none z-40">
  <div style={{position:'absolute',left:head.x,top:head.y,transform:'translate(-50%,-100%)',display:'flex',flexDirection:'column',alignItems:'center',gap:3,pointerEvents:'none'}}>
   <span style={{fontSize:12,fontWeight:700,color:'#ffe3df',whiteSpace:'nowrap',textShadow:'0 1px 4px #000,0 0 5px #000'}}>{label}</span>
   {title&&<span style={{display:'flex',alignItems:'center',gap:3,color:'#fde68a',fontSize:9,whiteSpace:'nowrap',textShadow:'0 1px 4px #000'}}>{emblem&&<img src={emblem} alt="" width={18} height={18} draggable={false}/>} {title.name} · {head.titleRank}</span>}
   <div style={{position:'relative',width:36,height:36}}>
    <EnemyHealthBar x={18} y={36} hp={hp} maxHp={maxHp} name={label} visible/>
   </div>
  </div>
 </div>;
}
