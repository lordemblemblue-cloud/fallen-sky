import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFadedOnesEnvironment } from './environment.mjs';
import { createSoloPreview } from './soloPreview.mjs';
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
 assert.equal(env.colliders.length,340);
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
