import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FS2_WIND,selectFS2Updraft} from '../src/components/game3d/worlds/fallenSky2/windUpdraft.mjs';
import {createPlayerGlide} from '../src/components/game3d/player/playerGlide.mjs';
import {FS2_PORTALS,FS2_SAND,FS2_WATER,stepFS2Vortex} from '../src/components/game3d/worlds/fallenSky2/vortexTravel.mjs';
const sites=[['grass',-145,195,7],['snow',-514,705,41],['sand',645,-265,12],['ocean',FS2_WIND.oceanX,FS2_WIND.oceanZ,-.35]].map(([id,x,z,y])=>({id,x,z,y,baseRadius:14,topRadius:28,height:135,capY:y+138}));
test('wind entry radius, widening column, height cap and separate dungeon triggers',()=>{
  for(const v of sites){
    assert.equal(selectFS2Updraft({x:v.x,y:v.y,z:v.z},sites)?.id,v.id);
    assert.equal(selectFS2Updraft({x:v.x+15,y:v.y,z:v.z},sites),null);
    assert.equal(selectFS2Updraft({x:v.x,y:v.y+10,z:v.z},sites),null);
    assert.equal(selectFS2Updraft({x:v.x+18,y:v.y+80,z:v.z},sites,v.id)?.id,v.id);
    assert.equal(selectFS2Updraft({x:v.x,y:v.capY,z:v.z},sites,v.id),null);
  }
  for(const id of [FS2_SAND,FS2_WATER]){
    const p=FS2_PORTALS[id];
    assert.equal(selectFS2Updraft({x:p.x,y:0,z:p.z},sites),null);
    assert.equal(stepFS2Vortex({x:p.x,y:0,z:p.z},.016,{groundAt:()=>0,waterAt:()=>0})?.target,id);
  }
});
test('real fall solver climbs each column, releases and lands on sampled surface',()=>{
  for(const v of sites){
    const g=createPlayerGlide();let y=v.y,max=y,spent=false,landed=false;
    const floor=v.id==='ocean'?v.y:v.capY-5;
    for(let i=0;i<2000;i++){
      const wind=spent?null:selectFS2Updraft({x:v.x,y,z:v.z},sites,g.getUpdraftId());
      const ground=y>=floor-1?floor:v.y;
      const result=g.update({dt:1/60,x:v.x,z:v.z,heroY:ground,groundY:ground,updraft:wind});
      if(result.y!==null)y=result.y;
      max=Math.max(max,y);
      if(wind&&!g.getUpdraftId()&&g.isAirborne())spent=true;
      if(result.landed){landed=true;break;}
    }
    assert.ok(spent,v.id+' reached cap');
    assert.ok(max>=v.capY-.1&&max<=v.capY+.001,v.id+' bounded ascent');
    assert.ok(landed,v.id+' lands');
    assert.ok(Math.abs(y-floor)<.001,v.id+' landing height');
  }
});
test('early exit falls naturally; Space opens the glider; disabling and reset clear lift',()=>{
  const v=sites[0],g=createPlayerGlide();
  let y=v.y;
  for(let i=0;i<180;i++){const r=g.update({dt:1/60,x:v.x,z:v.z,groundY:v.y,heroY:v.y,updraft:selectFS2Updraft({x:v.x,y,z:v.z},sites,g.getUpdraftId())});y=r.y??y;}
  assert.ok(y>v.y+10);
  assert.equal(g.toggle({heroY:y,groundY:v.y}).ok,true);
  assert.equal(g.getUpdraftId(),null);
  assert.equal(g.isGliding(),true);
  g.reset();
  assert.equal(g.mode(),'ground');
  const w=selectFS2Updraft({x:v.x,y:v.y,z:v.z},sites);
  g.update({dt:.1,x:v.x,z:v.z,groundY:v.y,heroY:v.y,updraft:w});
  const r=g.update({dt:.1,x:v.x,z:v.z,groundY:v.y,heroY:v.y,allowed:false,updraft:w});
  assert.equal(r.mode,'ground');assert.equal(g.getUpdraftId(),null);
});
test('runtime hooks preserve existing combat and separate ocean wind from water capture',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const world=read('src/components/game3d/GameWorld3D.jsx'), atlas=read('src/components/game3d/worlds/fallenSky2/atlasRuntime.mjs');
  assert.ok(world.indexOf('const fs2Wind=')<world.indexOf('// Glue player feet'));
  assert.match(world,/updraft:fs2Wind/);
  assert.match(world,/fs2WindFlight\|\|playerGlide\.isAirborne\(\)/);
  assert.match(atlas,/x: FS2_WIND\.oceanX/);
  assert.doesNotMatch(atlas,/if\(oceanWind\)oceanWind\.group\.visible=false/);
  assert.match(world,/loadUnrealComboSegments\(fbx\)\.then/);
  assert.match(world,/playerAnim\?\.flushCombatJump\?\.\(\)/);
});
