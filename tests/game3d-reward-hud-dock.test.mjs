import test from 'node:test';
import assert from 'node:assert/strict';
import { rewardHudDock, rewardHudRows } from '../src/components/game3d/hud/rewardHudDock.mjs';
const pvp={top:220,bottom:280,right:1250,width:250,height:60};
const weapons={top:430,width:160,height:180};
const skills={top:470,width:260,height:60};
test('reward area stays below PvP and above both weapon and skill slots',()=>{
  assert.deepEqual(rewardHudDock(pvp,weapons,skills,1280,720),{top:286,right:30,width:250,height:138});
  assert.equal(rewardHudDock(pvp,weapons,{...skills,top:340},1280,720).height,48);
});
test('hidden anchors and small gaps have no center-screen fallback',()=>{
  assert.equal(rewardHudDock(null,weapons,skills,1280,720),null);
  assert.equal(rewardHudDock(pvp,weapons,{...skills,height:0},1280,720),null);
  assert.equal(rewardHudDock(pvp,{...weapons,top:300},skills,1280,720),null);
  assert.equal(rewardHudDock({...pvp,width:90},weapons,skills,1280,720),null);
});
test('combined capacity is bounded and separates notices from loot',()=>{
  const rows=[{id:1,kind:'loot'},{id:2,kind:'notice'},{id:3,kind:'loot'},{id:4,kind:'notice'},{id:5,kind:'notice'}];
  assert.deepEqual(rewardHudRows(rows,48),{loot:[],notices:[rows[4],rows[3]]});
  assert.deepEqual(rewardHudRows(rows,92),{loot:[rows[2]],notices:[rows[4],rows[3],rows[1]]});
  assert.deepEqual(rewardHudRows(rows,20),{loot:[],notices:[rows[4]]});
});
