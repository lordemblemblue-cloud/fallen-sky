import test from 'node:test';
import assert from 'node:assert/strict';
import {partyXpFactor,effectiveEventRates,validRewardEvent,EVENT_PRESETS} from '../base44/shared/fallenSkyCommunityRewards.mjs';
test('solo, active party and capped 10-person bonus',()=>{
 assert.equal(partyXpFactor(1),1);
 assert.equal(partyXpFactor(2),1.1);
 assert.equal(partyXpFactor(6),1.5);
 assert.equal(partyXpFactor(10),1.5);
 assert.throws(()=>partyXpFactor(11));
 assert.throws(()=>partyXpFactor(0));
});
test('timed events are scoped, expire automatically and never multiply overlaps',()=>{
 const a={id:'a',startsAt:100,endsAt:200,serverId:'all',rates:EVENT_PRESETS.doubleXp};
 const b={...a,id:'b',serverId:'2',rates:EVENT_PRESETS.celestialBlessing};
 assert.equal(effectiveEventRates([a,b],99,'2').xp,1);
 assert.equal(effectiveEventRates([a,b],100,'2').xp,3);
 assert.equal(effectiveEventRates([a,b],150,'1').xp,2);
 assert.equal(effectiveEventRates([a,b],200,'2').xp,1);
 assert.equal(effectiveEventRates([{...a,cancelled:true}],150,'1').xp,1);
 assert.ok(!validRewardEvent({...a,endsAt:100}));
 assert.ok(!validRewardEvent({...a,rates:{...a.rates,xp:Infinity}}));
});
