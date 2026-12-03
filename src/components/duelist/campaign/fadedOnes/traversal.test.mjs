import { createBot, think } from '../../sim/bots.mjs';
import { createControls } from '../../client/controls.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFadedOnesEnvironment } from './environment.mjs';
import { createSoloPreview } from './soloPreview.mjs';
import { createStorySession, AIR_PATH, CAST } from './storySession.mjs';
import { createTraversal, moveBike, insidePursuitRoute, WALK_PROFILE, CROUCH_PROFILE } from './traversal.mjs';

// Geometry construction contract, deliberately not a real renderer or browser test.
// Only mock the Three and Canvas primitives used by the authored source.
class Vec { constructor(x=0,y=0,z=0){this.set(x,y,z)} set(x,y,z){Object.assign(this,{x,y,z})} }
class Obj { constructor(){this.children=[];this.position=new Vec();this.rotation=new Vec();this.visible=true;this.userData={}} add(o){this.children.push(o)} traverse(fn){fn(this);this.children.forEach(c=>c.traverse(fn))} removeFromParent(){} }
class Mesh extends Obj { constructor(g,m){super();this.geometry=g;this.material=m} }
class Geo { constructor(...args){this.args=args} setFromPoints(){return this} dispose(){} }
class Mat { constructor(o={}){Object.assign(this,o);this.color={setHex(){}}} dispose(){} }
class Light extends Obj { constructor(){super();this.target=new Obj()} }
class Tex { constructor(){this.repeat={set(){}};this.isTexture=true} dispose(){} }
const THREE={Group:Obj,Vector3:Vec,CanvasTexture:Tex,MeshStandardMaterial:Mat,MeshPhysicalMaterial:Mat,MeshBasicMaterial:Mat,Mesh,BoxGeometry:Geo,PointLight:Light,CylinderGeometry:Geo,SpotLight:Light,Line:Mesh,BufferGeometry:Geo,LineBasicMaterial:Mat,OctahedronGeometry:Geo};
function withMap(fn){
 const old=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})})};
 let env;
 try{env=buildFadedOnesEnvironment(THREE);return fn(env,createTraversal(env.colliders))}
 finally{env?.dispose();if(old===undefined)delete globalThis.document;else globalThis.document=old}
}
const open={entranceOpen:true,ventOpen:true,adminOpen:true,adminVentOpen:true,officeOpen:true,hangarOpen:true,garageOpen:true,codefenGateOpen:true};
function route(t,start,points,profile=WALK_PROFILE,bike=false){
 let pos=start;
 for(const [x,y] of points){
  const n=Math.ceil(Math.hypot(x-pos[0],y-pos[1])/2);
  const dx=(x-pos[0])/Math.max(n,1),dy=(y-pos[1])/Math.max(n,1);
  for(let i=0;i<n;i++){
   const result=bike?moveBike(t,pos,dx,dy):t.moveGrounded(pos,dx,dy,profile);
   assert.equal(result.blocked,false,'blocked at '+JSON.stringify(result.position)+' toward '+[x,y]);
   pos=result.position;
  }
 }
 return pos;
}
const near=(p,z)=>assert.ok(Math.abs(p[2]-z)<1e-4);
test('build all 23 sectors and finite collision volumes',()=>withMap((env)=>{
 assert.equal(Object.keys(env.layers).length,23);
 assert.equal(env.colliders.length,344);
 assert.ok(env.slopeSolids.length>=7);
}));
test('both entrance leaves block until the objective opens them',()=>withMap((env,t)=>{
 for(const x of [-10.65,-9.35])assert.equal(t.moveGrounded([x,18.7,0],0,2).blocked,true);
 env.applyState(open);
 near(route(t,[-10,-4,0],[[-10,49]]),0);
}));
test('primary duct incline, west wall aperture, turn, exit and stairs',()=>withMap((env,t)=>{
 env.applyState(open);
 const pos=route(t,[-8.6,51.6,1.42],[[-8.6,61.1],[8,61.1],[8,52],[8,48.5]],CROUCH_PROFILE);
 near(pos,3.2);near(route(t,pos,[[8,42.5]]),0);
}));
test('west stair, catwalk and admin corridor',()=>withMap((env,t)=>{
 env.applyState(open);near(route(t,[2.8,35.5,0],[[2.8,48],[2.8,58.8],[1.5,58.8],[1.5,62],[5,62],[17,62]]),7.2);
}));
test('secondary duct, both sill ramps and actual elevator rider',()=>withMap((env,t)=>{
 env.applyState(open);let pos=route(t,[17,62,7.2],[[20,62],[28,62],[31,62],[34,62]],CROUCH_PROFILE);
 near(pos,7.2);assert.equal(t.elevatorRider([30,62,7.2],7.2,8),null);
 env.applyState({elevatorUpper:true});
 assert.equal(env.tick(.1,()=>false),0);
 for(let i=0;i<25;i++)env.tick(.1,(a,b)=>{const next=t.elevatorRider(pos,a,b);if(!next)return false;pos=next;return true});
 near(pos,12);near(route(t,pos,[[38,62],[67,62],[69,62],[83,60],[83,55]]),12);
}));
test('both south bay leaves block then open',()=>withMap((env,t)=>{
 for(const x of [40,52])assert.equal(t.moveGrounded([x,-1,0],0,2).blocked,true);
 env.applyState(open);
 for(const x of [40,52])assert.equal(t.moveGrounded([x,-1,0],0,2).blocked,false);
}));
test('continuous bike ramp, ordered road turns and rendezvous; offroad rejected',()=>withMap((env,t)=>{
 env.applyState(open);const p=route(t,[104.5,-37,.14],[[118,-37],[198,-37],[314,-37],[314,71],[414,71]],WALK_PROFILE,true);
 near(p,-12);assert.ok(Math.abs(p[0]-414)<1e-4);
 assert.equal(insidePursuitRoute(240,-29),false);
 assert.equal(moveBike(t,[240,-33,-12],0,4).blocked,true);
}));
test('height layers, ceiling and excessive deltas',()=>{
 const solid=(minX,maxX,minY,maxY,minZ,maxZ)=>({minX,maxX,minY,maxY,minZ,maxZ,active:true});
 const t=createTraversal([solid(-5,10,-5,5,-.3,0),solid(-2,5,-2,2,7,7.2),solid(1,4,-1,1,1.5,1.7)]);
 near(t.moveGrounded([0,0,0],.5,0).position,0);
 near(t.moveGrounded([0,0,7.2],1,0).position,7.2);
 assert.equal(t.moveGrounded([0,0,0],2,0).blocked,true);
 assert.equal(t.moveGrounded([0,0,0],2,0,CROUCH_PROFILE).blocked,false);
 assert.equal(t.moveGrounded([0,0,0],8,0).blocked,true);
});

function walkPreview(session,x,y){
 let q=session.view().position;
 const limit=Math.ceil(Math.hypot(x-q[0],y-q[1])/.12)+4;
 for(let i=0;i<limit;i++){
  q=session.view().position;
  const d=Math.hypot(x-q[0],y-q[1]);
  if(d<.005)break;
  session.tick(.05,(x-q[0])*Math.min(1,.12/d),(y-q[1])*Math.min(1,.12/d));
 }
 q=session.view().position;
 assert.ok(Math.hypot(x-q[0],y-q[1])<.01,'unreachable waypoint '+x+','+y+': '+q);
}
test('actual solo preview reaches the office through gated interactions, vents, stairs and moving elevator',()=>withMap(env=>{
 const s=createSoloPreview(env);
 assert.equal(s.interact(),false);
 walkPreview(s,-10,18);assert.equal(s.interact(),true);
 walkPreview(s,-10,49);walkPreview(s,-8.6,49.8);assert.equal(s.interact(),true);
 assert.equal(s.view().crouched,true);
 walkPreview(s,-8.6,61.1);walkPreview(s,8,61.1);walkPreview(s,8,52);walkPreview(s,8,48.5);walkPreview(s,8,42.5);
 assert.equal(s.view().stage.id,'admin');assert.equal(s.toggleCrouch(),true);
 walkPreview(s,8,34);walkPreview(s,2.8,34);walkPreview(s,2.8,35.5);walkPreview(s,2.8,48);
 walkPreview(s,2.8,58.8);walkPreview(s,1.5,58.8);walkPreview(s,1.5,62);assert.equal(s.interact(),true);
 walkPreview(s,5,62);walkPreview(s,17,62);assert.equal(s.interact(),true);assert.equal(s.toggleCrouch(),true);
 walkPreview(s,20,62);walkPreview(s,28,62);walkPreview(s,31,62);walkPreview(s,34,62);assert.equal(s.interact(),true);
 for(let i=0;i<60;i++)s.tick(.05);
 assert.equal(s.view().stage.id,'office');near(s.view().position,12);assert.equal(s.toggleCrouch(),true);
 walkPreview(s,38,62);walkPreview(s,67,62);assert.equal(s.interact(),true);
 walkPreview(s,69,62);walkPreview(s,83,60);walkPreview(s,83,55);assert.equal(s.interact(),true);
 assert.equal(s.view().complete,true);assert.equal(s.view().index,10);
}));
test('local motorcycle test completes five ordered route checkpoints without a campaign completion award',()=>withMap(env=>{
 const s=createSoloPreview(env,'bike');
 assert.equal(s.interact(),false);
 for(const [x,y] of [[118,-37],[198,-37],[314,-37],[314,71],[414,71]])walkPreview(s,x,y);
 assert.equal(s.view().complete,true);assert.equal(s.view().total,5);near(s.view().position,-12);
}));

test('every story actor spawns on supported clear geometry and the exterior escape path is clear',()=>withMap((env,t)=>{
 env.applyState({windowOpen:true});
 for(const a of CAST){
  assert.equal(t.clearAt(a.at),true,a.id);
  near([0,0,t.supportAt(...a.at)?.z],a.at[2]);
 }
 for(let i=0;i<AIR_PATH.length-1;i++){
  const a=AIR_PATH[i],b=AIR_PATH[i+1],n=Math.ceil(Math.hypot(...b.map((v,j)=>v-a[j]))/.25);
  for(let k=0;k<=n;k++)assert.equal(t.clearAt(a.map((v,j)=>v+(b[j]-v)*k/n)),true,'flight obstruction');
 }
}));
test('local Faded Ones plays all 23 story objectives with actual spawns, combat, sample and extraction',()=>withMap(env=>{
 const s=createStorySession(env),v=()=>s.view(),stage=()=>v().stage?.id;
 const walk=(x,y)=>walkPreview({view:s.view,tick:(dt,dx,dy)=>s.tick(dt,dx,dy,true)},x,y);
 const route=pts=>pts.forEach(p=>walk(...p));
 const checked=new Set();
 const recover=()=>{const before=v();assert.equal(s.retry(),true,before.stage?.id);const after=v();assert.equal(after.stage.id,before.stage.id);assert.deepEqual(after.world,before.world);assert.ok(after.recoveryNotice);assert.ok(after.position.every(Number.isFinite));checked.add(after.stage.id);};
 const f=()=>{const old=stage();for(let i=0;i<6&&stage()===old&&!v().cinematic;i++)s.interact();assert.ok(stage()!==old||v().cinematic,'interaction failed: '+old);};
 const arrive=(x,y,next)=>{for(let i=0;i<5000&&stage()!==next&&!v().cinematic;i++){const p=v().position,d=Math.hypot(x-p[0],y-p[1]);if(d<.001)break;s.tick(.05,(x-p[0])*Math.min(1,.12/d),(y-p[1])*Math.min(1,.12/d),true);} };
 const wait=(seconds,guard=false)=>{for(let i=0;i<Math.ceil(seconds/.05);i++)s.tick(.05,0,0,guard);};
 assert.equal(v().actors.filter(a=>a.active).map(a=>a.id).join(','),'aya');
 assert.ok(v().dialogue);const origin=v().position; s.tick(.05,0,.15);assert.ok(v().position[1]>origin[1]);assert.equal(stage(),'briefing');recover();
 f();recover();walk(-10,18);f();recover();route([[-10,49],[-8.6,49.8]]);f();recover();
 assert.equal(v().actors.filter(a=>a.active&&a.kind==='guard').length,3);
 route([[-8.6,61.1],[8,61.1],[8,52],[8,48.5],[8,42.5]]);
 assert.equal(stage(),'shipment');recover();route([[11,42.5],[19.5,46],[49,45],[51,44]]);assert.match(v().dialogue,/Shipment guard|Cargo supervisor|Aya:/);f();recover();
 route([[45.5,46.5],[44.5,49.5],[22,60.5],[21.5,60.5],[18,56]]);f();assert.equal(v().world.disguised,true);recover();
 if(v().crouched)s.toggleCrouch();route([[14.5,53.5],[8,40],[4,35.5],[2.8,35.5],[2.8,48],[2.8,58.8],[1.5,58.8],[1.5,62]]);f();recover();
 route([[5,62],[17,62]]);f();recover();if(!v().crouched)s.toggleCrouch();
 route([[20,62],[28,62],[31,62],[34,62]]);f();wait(.6);assert.ok(env.elevatorFloor>7.2);recover();near(v().position,7.2);assert.equal(env.elevatorFloor,7.2);wait(3);assert.equal(stage(),'office');recover();
 if(v().crouched)s.toggleCrouch();route([[38,62],[67,62]]);f();recover();route([[69,62],[83,60],[83,55]]);f();
 assert.equal(v().cinematic.type,'download');assert.equal(v().world.intelDownloaded,false);wait(3.1);
 assert.equal(v().world.intelDownloaded,true);recover();walk(94.5,52);f();wait(1);recover();assert.equal(v().cinematic.type,'escape');wait(6.1);
 assert.equal(stage(),'reentry');assert.equal(v().phase,'extraction');recover();
 route([[47.5,2.5]]);arrive(46,3,'combat');assert.equal(stage(),'combat');assert.match(v().dialogue,/Security is coming/);recover();
 assert.equal(v().enemies,5);assert.equal(v().actors.find(a=>a.id==='captain').active,false);
 assert.equal(s.interact(),false);assert.equal(v().world.codefenGateOpen,false);assert.equal(v().sample,false);
 // Exercise checkpoint restoration with an explicit test-only defeated fighter fixture.
 const original=s.combatWorld();original.fighters.get('you').vitals.dead=true;
 s.tick(1/60,0,0,false,{});assert.equal(v().failed,true);assert.equal(s.retry(),true);
 assert.equal(v().failed,false);assert.equal(v().enemies,5);assert.equal(stage(),'combat');
 assert.notEqual(s.combatWorld(),original);
 // Drive the actual shared combat engine with its existing deterministic master bot.
 const pilot=createBot('you',{level:'master',seed:11});let bossSeen=false;
 for(let i=0;i<18000&&stage()==='combat'&&!v().failed;i++){
  const state=v();bossSeen ||= state.actors.find(a=>a.id==='captain').active;
  const w=s.combatWorld();const input=think(w,pilot);
  s.tick(1/60,0,0,false,input);
 }
 assert.equal(bossSeen,true);assert.equal(stage(),'case');assert.equal(v().actors.find(a=>a.id==='captain').dead,true);
 assert.equal(v().world.codefenGateOpen,true);recover();
 route([[50,35],[68,44.5],[84.5,48.5]]);f();recover();f();recover();
 assert.equal(v().sample,true);assert.equal(v().world.sampleCollected,true);
 route([[67.5,44.5]]);arrive(32,-24,'aya');assert.equal(v().cinematic?.type,'aircraft');wait(7.1);assert.equal(stage(),'aya');recover();f();recover();
 assert.equal(v().actors.find(a=>a.id==='aya').active,false);
 route([[70,-24],[90,-37],[94,-37],[99,-37],[104.5,-37]]);f();
 assert.equal(v().mode,'bike');recover();route([[118,-37],[198,-37]]);const saved=v().position;walk(220,-37);recover();assert.ok(Math.hypot(...v().position.map((x,i)=>x-saved[i]))<2.3);route([[314,-37],[314,71],[414,71]]);
 assert.equal(stage(),'rendezvous');assert.equal(v().actors.find(a=>a.id==='rendezvous').active,true);recover();
 f();assert.equal(v().complete,true);assert.equal(v().index,23);assert.equal(s.retry(),false);assert.equal(checked.size,23);
}));

test('normal Duelist keyboard movement works without canvas focus; F is a native hold action',()=>{
 const oldWindow=globalThis.window,oldDocument=globalThis.document;
 const page=new EventTarget(),canvas=new EventTarget();
 globalThis.window=page;globalThis.document={pointerLockElement:null};
 let controls;
 try{
  controls=createControls(canvas);controls.setYaw(Math.PI);
  const key=(type,code)=>{const e=new Event(type,{cancelable:true});Object.defineProperties(e,{code:{value:code},repeat:{value:false}});page.dispatchEvent(e);};
  key('keydown','KeyW');assert.ok(controls.read().move.z<-.99);
  key('keyup','KeyW');assert.equal(Math.hypot(controls.read().move.x,controls.read().move.z),0);
  key('keydown','KeyF');assert.equal(controls.read().interact,true);
  key('keyup','KeyF');assert.equal(controls.read().interact,false);
 }finally{controls?.dispose();if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;}
});

test('unsupported edges and lower city cannot pull a player off an elevated platform',()=>withMap((env,t)=>{
 env.applyState(open);
 for(const [p,dx,dy] of [[[8,-42,0],0,-4],[[32,-42,0],0,-4],[[75,-42,0],0,-4],[[2.8,30,7.2],4,0]]){
  const out=t.moveGrounded(p,dx,dy);assert.equal(out.blocked,true);assert.ok(Math.abs(out.position[2]-p[2])<.31);
 }
 assert.equal(env.setElevatorFloor(-12),false);assert.equal(env.setElevatorFloor(100),false);
}));

test('native NPC rig preparation blocks invisible combat and retries a failed boss rig',async()=>{
 const THREE=await import('three');
 const {createStoryActors}=await import('./storyActors.mjs');
 const old=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
 const calls=[],errors=[];let failedBoss=false;
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const actors=createStoryActors(new THREE.Scene(),{onAssetError:(name)=>errors.push(name),loadRig:async(seat,{uniform})=>{
  calls.push(seat.id+(uniform?':uniform':''));
  if(seat.id==='captain'&&!failedBoss){failedBoss=true;throw Error('test model unavailable');}
  return {model:new THREE.Group(),update(){},dispose(){}};
 }});
 try{
  const state={stage:{id:'window'},actors:CAST.map(a=>({...a,active:a.id==='aya',dead:false}))};
  actors.prepare(state);await flush();
  assert.ok(calls.includes('captain'));assert.equal(errors.length,1);
  state.stage={id:'combat'};state.actors=state.actors.map(a=>({...a,active:a.id==='aya'||a.kind==='enemy'}));
  const blocked=actors.prepare(state);assert.equal(blocked.ready,false);assert.match(blocked.errors.join(' '),/Security captain/);
  actors.retryMissing();assert.equal(actors.prepare(state).ready,false);
  await flush();assert.equal(actors.prepare(state).ready,true);
  assert.equal(calls.filter(x=>x==='captain').length,2);
 }finally{actors.dispose();if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
