import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {milestoneProgress,LEVEL_MILESTONES} from '../src/components/game3d/progression/levelMilestones.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const clean=s=>s.replace(/^import .*;$/gm,'').replace(/\bexport /g,'');
function fixture(){
 let now=1000000000;
 const key='wwm_rested_xp_scoped_v2::__anon__::';
 const active='wwm_character_active_v1::__anon__';
 const mem=new Map([[active,'A'],[key+'A',JSON.stringify({restedPct:0,lastSeenAt:now-60*60000})],['wwm_rested_xp_v1',JSON.stringify({restedPct:100,lastSeenAt:1})]]);
 const code=clean(read('src/components/game3d/characterStorage.jsx'))+'\n;'+clean(read('src/components/game3d/restedXPStore.jsx'));
 const store=runInNewContext(code+'\n;({startRestedWorldSession,stopRestedWorldSession,accrueRestedFromOfflineTime,consumeRestedForGain,getRestedPct,touchLastSeen,notifyCharacterChange})',
 {localStorage:{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},Date:{now:()=>now}});
 return {store,mem,key,advance:ms=>now+=ms,select:id=>{mem.set(active,id);store.notifyCharacterChange();}};
}
test('rested XP accrues slowly, depletes and never awards more than 50%',()=>{
 const {store}=fixture();
 assert.equal(store.consumeRestedForGain(100,1000),0);
 store.startRestedWorldSession();
 assert.equal(store.getRestedPct(),6);
 assert.equal(store.consumeRestedForGain(100,1000),50);
 assert.equal(store.getRestedPct(),1);
 assert.equal(store.consumeRestedForGain(100,1000),10);
 assert.equal(store.getRestedPct(),0);
 assert.equal(store.consumeRestedForGain(100,Infinity),0);
});
test('world logout and character selection do not leak or consume another character reserve',()=>{
 const {store,mem,key,advance,select}=fixture();
 store.startRestedWorldSession();
 store.stopRestedWorldSession();
 advance(60*60000);
 store.touchLastSeen();
 select('B');
 assert.equal(store.getRestedPct(),0);
 store.startRestedWorldSession();
 assert.equal(store.getRestedPct(),0);
 store.stopRestedWorldSession();
 select('A');
 store.startRestedWorldSession();
 assert.equal(store.getRestedPct(),12);
 advance(60000);
 store.accrueRestedFromOfflineTime();
 assert.equal(store.getRestedPct(),12);
 store.stopRestedWorldSession();
 assert.equal(JSON.parse(mem.get(key+'B')).restedPct,0);
 assert.equal(JSON.parse(mem.get('wwm_rested_xp_v1')).restedPct,100);
});
test('ten-member party cap matches server, invite client and schema',()=>{
 assert.match(read('base44/functions/partySystem/entry.ts'),/const PARTY_MAX = 10;/);
 assert.match(read('src/components/game3d/social/partyInvite.jsx'),/export const PARTY_MAX = 10;/);
 assert.equal(JSON.parse(read('base44/entities/Party.jsonc')).properties.maxSize.default,10);
});
test('milestones cover the owner-approved thresholds, exclude preview max level and never grant items',()=>{
 assert.equal(LEVEL_MILESTONES.map(m=>m.level).join(','),'10,25,50,75,90,100,135,155,175,200');
 const real=milestoneProgress({level:90});
 assert.equal(real.next.level,100);
 assert.equal(real.rows.filter(m=>m.reached).length,5);
 const preview=milestoneProgress({level:200,levelPreviewActive:true,levelPreviewOriginal:25});
 assert.equal(preview.level,25);
 assert.equal(preview.next.level,50);
 assert.equal(milestoneProgress({level:200}).next,null);
 assert.equal(milestoneProgress({level:NaN}).level,1);
});
