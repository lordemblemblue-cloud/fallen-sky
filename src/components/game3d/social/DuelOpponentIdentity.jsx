import {useEffect,useState} from 'react';
import EnemyHealthBar from '../EnemyHealthBar';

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
 return <div data-testid="game3d-duel-opponent-identity" className="absolute inset-0 pointer-events-none z-40">
  <div style={{position:'absolute',left:head.x,top:head.y,transform:'translate(-50%,-100%)',display:'flex',flexDirection:'column',alignItems:'center',gap:3,pointerEvents:'none'}}>
   <span style={{fontSize:12,fontWeight:700,color:'#ffe3df',whiteSpace:'nowrap',textShadow:'0 1px 4px #000,0 0 5px #000'}}>{label}</span>
   <div style={{position:'relative',width:36,height:36}}>
    <EnemyHealthBar x={18} y={36} hp={hp} maxHp={maxHp} name={label} visible/>
   </div>
  </div>
 </div>;
}
