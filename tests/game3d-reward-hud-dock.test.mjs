import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { rewardHudDock, rewardHudRows, personalLootNotice } from '../src/components/game3d/hud/rewardHudDock.mjs';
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

test('weapon stack overlapping PvP does not hide a clear gap below the stack',()=>{
  const w={top:250,bottom:365,left:1000,right:1250,width:250,height:115};
  assert.deepEqual(rewardHudDock(pvp,w,skills,1280,720),{top:371,right:30,width:250,height:93});
});
test('a moved weapon stack cannot consume an unrelated horizontal area',()=>{
  const w={top:250,bottom:440,left:640,right:820,width:180,height:190};
  assert.deepEqual(rewardHudDock(pvp,w,skills,1280,720),{top:286,right:30,width:250,height:178});
});
test('personal loot and vault overflow share a pickup identity and use plain system text',()=>{
  const item={name:'Moon Crystal',rarity:'rare',dropId:'drop1'};
  assert.deepEqual(personalLootNotice(item),{kind:'loot',text:'Acquired: Moon Crystal',rarity:'rare',pickupId:'drop1'});
  assert.deepEqual(personalLootNotice(item,true),personalLootNotice({...item,storageLocation:'vault'}));
  assert.equal(personalLootNotice(null),null);
});

test('personal pickup and overflow notifications only mount in the side system feed',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const side=read('src/components/game3d/LootPickupToast.jsx');
  const center=read('src/components/game3d/notifications/WorldAnnouncementFeed.jsx');
  const page=read('src/pages/GameView.jsx');
  assert.match(side,/addEventListener\('lootPickup',loot\)/);
  assert.match(side,/addEventListener\('game3dLootStored',stored\)/);
  assert.match(side,/recentPickups\.has\(entry\.pickupId\)/);
  assert.match(side,/SYSTEM<\/span>/);
  assert.doesNotMatch(center,/lootPickup/);
  assert.doesNotMatch(page,/game3dLootStored/);
  assert.match(center,/addEventListener\(WORLD_ANNOUNCEMENT_EVENT,onAnnouncement\)/);
  assert.match(page,/<LootPickupToast\s*\/>/);
});
