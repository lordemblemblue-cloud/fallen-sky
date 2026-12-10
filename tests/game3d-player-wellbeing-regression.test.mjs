import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('rested XP accrues slowly, depletes and never awards more than 50%',()=>{
 const now=1000000000;
 const mem=new Map([['wwm_rested_xp_v1',JSON.stringify({restedPct:0,lastSeenAt:now-60*60000})]]);
 const code=read('src/components/game3d/restedXPStore.jsx').replace(/\bexport /g,'');
 const store=runInNewContext(code+'\n;({accrueRestedFromOfflineTime,consumeRestedForGain,getRestedPct})',{localStorage:{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)},Date:{now:()=>now}});
 store.accrueRestedFromOfflineTime();
 assert.equal(store.getRestedPct(),6);
 assert.equal(store.consumeRestedForGain(100,1000),50);
 assert.equal(store.getRestedPct(),1);
 assert.equal(store.consumeRestedForGain(100,1000),10);
 assert.equal(store.getRestedPct(),0);
 assert.equal(store.consumeRestedForGain(100,Infinity),0);
});
test('ten-member party cap matches server, invite client and schema',()=>{
 assert.match(read('base44/functions/partySystem/entry.ts'),/const PARTY_MAX = 10;/);
 assert.match(read('src/components/game3d/social/partyInvite.jsx'),/export const PARTY_MAX = 10;/);
 assert.equal(JSON.parse(read('base44/entities/Party.jsonc')).properties.maxSize.default,10);
});
