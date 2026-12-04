import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayerGlide,GLIDE_REACH} from '../src/components/game3d/player/playerGlide.mjs';
import {selectAtlasWind,requiredLaunchY} from '../src/components/game3d/worlds/fallenSkyAtlas/vortex/windGlider.mjs';
const site={id:'grass',x:0,y:4,z:0,height:135,baseRadius:14,topRadius:28,landing:{x:180,y:139,z:0}};
site.capY=requiredLaunchY(site,site.landing);
test('jump-only activation and enough height for island with reserve',()=>{
 assert.equal(selectAtlasWind({x:0,y:4,z:0},[site]),null);
 assert.equal(selectAtlasWind({x:0,y:5,z:0},[site],{airborne:true,spentId:'grass'}),null);
 assert.ok((site.capY-site.landing.y)*GLIDE_REACH>=180+28+20);
});
test('vertical ascent with open glider and zero uncommanded horizontal travel',()=>{
 const g=createPlayerGlide();let y=5;
 for(let i=0;i<2000;i++){
  const w=selectAtlasWind({x:0,y,z:0},[site],{activeId:g.getUpdraftId(),airborne:true});
  const r=g.update({dt:1/60,x:0,z:0,heroY:4,groundY:4,updraft:w});y=r.y??y;
  assert.equal(g.isGliding(),true);
  if(!g.isWindLifting())break;
  assert.equal(g.travelSpeed(),0);
 }
 assert.ok(Math.abs(y-site.capY)<.001);
 assert.equal(g.travelSpeed(),7.5);
 assert.equal(g.getUpdraftId(),null);
});
test('manual steering exits the column early into ordinary glide',()=>{
 const g=createPlayerGlide();let x=0,y=5,exited=false;
 for(let i=0;i<360;i++){
  const wind=selectAtlasWind({x,y,z:0},[site],{activeId:g.getUpdraftId(),airborne:true});
  const r=g.update({dt:1/60,x,z:0,heroY:4,groundY:4,updraft:wind,steer:{x:1,z:0}});y=r.y??y;
  if(!g.isWindLifting()&&i>0){exited=r.mode==='glide'&&y>4;break;}
  x+=g.velocity().x/60;
 }
 assert.ok(exited);
 assert.ok(y<site.capY);
});
test('closing or resetting glider clears lift',()=>{
 const g=createPlayerGlide(),w=selectAtlasWind({x:0,y:5,z:0},[site],{airborne:true});
 g.update({dt:.1,x:0,z:0,heroY:5,groundY:4,updraft:w});
 assert.equal(g.toggle().action,'closed');assert.equal(g.getUpdraftId(),null);assert.equal(g.isWindLifting(),false);
 g.reset();assert.equal(g.mode(),'ground');
});
