import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as api from '../src/components/game3d/combat/execution/executionRules.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
function exercise(assert,controller,api,world,clips){
 const {EXECUTION,pickExecutionTarget,planBowExecutionLanding,createExecutionRuntime}=api;
 const enemy=(id,z,other={})=>({id,hp:20,maxHp:100,alive:true,group:{position:{x:0,y:0,z},visible:true},...other});
 const close=enemy('close',2),far=enemy('far',39),outer=enemy('outer',49),boss=enemy('boss',10,{isBoss:true});
 const args={enemies:[close,far,outer,boss],origin:{x:0,y:0,z:0},yaw:0,lockedId:'far'};
 assert.equal(pickExecutionTarget(args).target,close);
 assert.equal(pickExecutionTarget({...args,range:40}).target,far);
 assert.equal(pickExecutionTarget({...args,range:50,lockedId:'outer'}).target,outer);
 assert.equal(pickExecutionTarget({...args,range:40,canReach:e=>e!==far}).target,close);
 assert.equal(pickExecutionTarget({...args,enemies:[boss],range:50}),null);
 assert.equal(pickExecutionTarget({...args,enemies:[enemy('healthy',2,{hp:21})],range:50}),null);
 const target={x:0,y:0,z:30},origin=args.origin;
 assert.equal(planBowExecutionLanding(origin,target,{groundAt:()=>null,walkable:()=>true}),null);
 assert.equal(planBowExecutionLanding(origin,target,{groundAt:()=>0,walkable:()=>false}),null);
 const landing=planBowExecutionLanding(origin,target,{groundAt:()=>0,walkable:()=>true,clearance:p=>p.x>0.1});
 assert.ok(landing&&landing.x>0);
 assert.ok(Math.abs(Math.hypot(landing.x-target.x,landing.z-target.z)-1.4)<1e-8);
 for(const speed of [.7,1,1.5,2.2]){
  const run=createExecutionRuntime();
  assert.equal(run.start({target:far,move:'bow',nowMs:100,durationSeconds:1.98,strikeSeconds:.383,speed}),true);
  assert.equal(run.tick(100).strike,false);
  assert.equal(run.tick(100+383/speed+1).strike,true);
  assert.equal(run.tick(100+383/speed+2).strike,false);
  assert.equal(run.tick(100+1980/speed+1).end,true);
 }
 const start=controller.indexOf('  let kickContact = null'),end=controller.indexOf('\n',controller.indexOf('  };',start)+4);
 const code=controller.slice(start,end);
 const kStart=controller.indexOf('  const requestKick ='),kEnd=controller.indexOf('  const requestHitReact',kStart);
 const kick=controller.slice(kStart,kEnd);
 const factory=new Function('speed',`let currentState='idle',busyResetAt=0;const action={time:0,getClip:()=>({duration:1,userData:{hit:.4}})};const actions={kick:action},hasAction=()=>true;let playback=0;const requestAttack=(k,opts)=>{currentState=k;playback=opts.speed;return true};${code}\n${kick}\nreturn {start:()=>requestKick(speed),advance:t=>{action.time=t;sampleKickContact();const ready=kickContactReady;kickContactReady=false;return ready},cancel:()=>{kickContact=null},getSpeed:()=>playback,getTimer:()=>busyResetAt};`);
 for(const speed of [.7,1,1.5,2.2]){
  const k=factory(speed);assert.equal(k.start(),true);assert.equal(k.getSpeed(),speed);assert.equal(k.getTimer(),0);
  assert.equal(k.advance(.39),false);assert.equal(k.advance(.98),true);assert.equal(k.advance(1),false);
 }
 const interrupted=factory(2.2);interrupted.start();interrupted.cancel();assert.equal(interrupted.advance(1),false);
 assert.ok(world.includes("range:move==='bow'?bowPveReach():EXECUTION.range"));
 assert.ok(world.includes("bowVisuals.fire({origin,target,targetEntity:t})"));
 assert.ok(world.includes("run.move!=='bow' && !run.struck"));
 assert.ok(world.includes("execution.tick(runNow)"));
 assert.ok(clips.includes("Attack_Air_to_Floor_01_End_Seq"));
}
test('ranged execution reach and timeline, safe landing, and scaled one-shot kick contacts',()=>exercise(assert,read('src/components/game3d/player/LunaDashboardPlayerController.jsx'),api,read('src/components/game3d/GameWorld3D.jsx'),read('src/components/game3d/combat/execution/executionClips.mjs')));
