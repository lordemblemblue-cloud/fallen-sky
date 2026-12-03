// Adapt the existing Duelist mission combat engine to the ground-floor hangar.
// Traversal at other elevations stays with the 3D map adapter. No new combat rules.
import { createWorld, addFighter, bodyOf, step } from '../../sim/world.mjs';
import { createLevel, clearLine } from '../../sim/level.mjs';
import { ENEMY_TYPES, createEnemy, thinkEnemy, alert } from '../../sim/enemies.mjs';
import { createBot, think } from '../../sim/bots.mjs';
import { stagger } from '../../core/index.mjs';
import { classById, awardSpecialCharge, SPECIAL_MAX } from '../../core/classes.mjs';
import { MOVES } from '../../core/moves.mjs';
import { settleSpecialSpend } from '../../sim/specialMeterSettlement.mjs';

const HANGAR={x0:0,x1:96,z0:-64,z1:0};
function project(c){return {x0:c.minX,x1:c.maxX,z0:-c.maxY,z1:-c.minY};}
export function createHangarLevel(env,traversal){
 const walls=env.colliders.filter(c=>c.active!==false&&c.maxZ>.30&&c.minZ<1.75&&c.maxX>0&&c.minX<96&&c.maxY>0&&c.minY<64).map(project);
 // This is a single-floor combat section; keep combat from spilling onto the vehicle or upper decks.
 walls.push({x0:-1,x1:0,z0:-65,z1:1},{x0:96,x1:97,z0:-65,z1:1},{x0:0,x1:96,z0:0,z1:1},{x0:0,x1:96,z0:-65,z1:-64});
 const level=createLevel({walls,bounds:HANGAR});
 const nodes={},edges=[];
 for(let x=4;x<96;x+=8)for(let y=4;y<64;y+=8){
  if(traversal.clearAt([x,y,0])&&Math.abs((traversal.supportAt(x,y,0)?.z??999))<.05)nodes[x+':'+y]={x,z:-y};
 }
 const keys=Object.keys(nodes);
 for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
  const a=nodes[keys[i]],b=nodes[keys[j]];
  if(Math.hypot(a.x-b.x,a.z-b.z)<12&&clearLine(level,a,b))edges.push([keys[i],keys[j]]);
 }
 level.nav={nodes,edges};return level;
}
// classId / level: the class the player fights as and its saved level (the same kit as a match: abilities 1-4,
// the special on Q, Veil Breach). No class: the classless kit of the first build.
export function createHangarCombat(env,traversal,position,ayaPosition,defs,{classId=null,level=1}={}){
 const world=createWorld({level:createHangarLevel(env,traversal)});
 const enemies=new Map();
 const cls=classById(classId);
 addFighter(world,{id:'you',team:'crew',weapon:cls?.weapon||'sword',classId:cls?.id??null,level:Number.isFinite(level)?Math.max(1,Math.floor(level)):1,x:position[0],z:-position[1],yaw:Math.PI});
 // The special meter, as a match's seat keeps it (sim/match.mjs chargeSpecials): landed hits, heals on others and
 // takedowns fill it; a special the world allowed spends it. The world reads it from the fighter each step.
 let specialMeter=0;
 function chargeSpecial(effects){
  if(!cls)return;
  const award=kind=>{specialMeter=awardSpecialCharge(specialMeter,kind)??specialMeter;};
  for(const e of effects){
   if(e.type==='special'&&e.by==='you'){const left=settleSpecialSpend(specialMeter,e.cost);if(left!==null)specialMeter=left;continue;}
   if(e.type==='impact'&&e.attacker==='you'&&(e.outcome==='hit'||e.outcome==='guardBreak')&&e.move!=='grip'&&!MOVES[e.move]?.special)award('landedHit');
   else if(e.type==='heal'&&e.by==='you'&&e.target!=='you')award('allyHeal');
   else if(e.type==='defeat'&&e.by==='you'&&e.defender!=='you')award('elimination');
  }
 }
 const allyAt=traversal.clearAt(ayaPosition)&&Math.abs(ayaPosition[2])<.1?ayaPosition:position;
 const aya=addFighter(world,{id:'aya',team:'crew',weapon:'sword',x:allyAt[0],z:-allyAt[1],yaw:Math.PI,vitals:{...ENEMY_TYPES.willUser.vitals}});
 const ayaBot=createBot('aya',{level:'duelist',seed:73});
 function spawn(def){
  if(enemies.has(def.id))return;
  const type=ENEMY_TYPES[def.kit]||ENEMY_TYPES.gunner;
  const e=createEnemy(def.id,def.kit,{name:def.name,seed:19,named:def.kind==='boss'});
  addFighter(world,{id:def.id,team:'depot',weapon:type.weapon,x:def.at[0],z:-def.at[1],yaw:0,vitals:{...type.vitals}});
  alert(e,world.time,bodyOf(world,'you'));enemies.set(def.id,e);
 }
 for(const def of defs)spawn(def);
 function tick(dt,input){
  const all={you:input||{}};
  let shooting=0;
  for(const e of enemies.values()){const f=world.fighters.get(e.id),a=f?.action;if(a&&a.move.damageKind==='projectile'&&a.t<a.move.startup+a.move.active)shooting++;}
  const ctx={grant:()=>shooting<2?(shooting++,true):false};
  for(const e of enemies.values())all[e.id]=thinkEnemy(world,e,['you','aya'],ctx);
  all.aya=think(world,ayaBot);
  const me=world.fighters.get('you');if(me)me.meter=cls?specialMeter:0;
  const effects=step(world,dt,all);
  chargeSpecial(effects);
  if(me)me.meter=cls?specialMeter:0;
  if(aya.vitals.dead||aya.vitals.hp<aya.vitals.max.hp*.2){
   aya.vitals.dead=false;aya.vitals.hp=Math.max(aya.vitals.hp,aya.vitals.max.hp*.5);aya.protectedUntil=world.time+2.5;stagger(aya,.8,world.time);
  }
  for(const body of world.bodies.values()){
   body.x=Math.max(.5,Math.min(95.5,body.x));body.z=Math.max(-63.5,Math.min(-.5,body.z));
  }
  return effects;
 }
 function state(id){const fighter=world.fighters.get(id),body=bodyOf(world,id);return fighter&&body?{fighter,body,now:world.time}:null;}
 const remaining=()=>[...enemies.keys()].filter(id=>!world.fighters.get(id).vitals.dead);
 return {world,spawn,tick,state,remaining,classId:cls?.id??null,meter:()=>specialMeter,setMeter:v=>{if(cls&&Number.isFinite(v))specialMeter=Math.max(0,Math.min(SPECIAL_MAX,v));}};
}
