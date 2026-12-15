import test from 'node:test';
import assert from 'node:assert/strict';
import {fishHabitatMatches,startFishingPreview,advanceFishingPreview,fishingCompletionEvidence} from '../livingWorldFishingPreview.mjs';
const actor={trusted:true,ownerId:'owner',characterId:'hero',scopeId:'world1'};
const config={biteWindowMs:100,reelWindowMs:500,sampleIntervalMs:20,maxSampleGapMs:60,requiredReelSamples:3,minTension:.2,maxTension:.8,maxStrainSamples:2};
const spot={id:'spot1',scopeId:'world1',revision:3,waterVerified:true,fishable:true,readyAt:0,species:'koi',waterKind:'fresh',depth:3,minToolTier:1};
const rod={...actor,id:'rod1',kind:'rod',revision:4,durability:5,equipped:true,tier:1};
const bait={...actor,id:'bait1',revision:5,quantity:1,compatibleVerified:true,custodyAvailable:true};
const cast={...actor,verified:true,sessionId:'cast1',spotId:spot.id,spotRevision:3,rodId:rod.id,rodRevision:4,baitId:bait.id,baitRevision:5,reachVerified:true,castVerified:true,startedAt:100,biteAt:150,controlMode:'standard'};
const start=(overrides={})=>startFishingPreview({actor,config,spot,rod,bait,cast,now:100,...overrides});
const event=(s,kind,at,extra={})=>({ownerId:s.ownerId,characterId:s.characterId,scopeId:s.scopeId,sessionId:s.sessionId,verified:true,reachVerified:true,actionVerified:true,interrupted:false,sequence:s.sequence+1,kind,at,...extra});
const step=(s,kind,at,extra={})=>advanceFishingPreview(s,event(s,kind,at,extra));
const hooked=()=>step(start().state,'hook',150).state;
test('existing fish species use correct water and depth',()=>{
 assert.equal(fishHabitatMatches({species:'koi',waterKind:'fresh',depth:2.2}),true);
 assert.equal(fishHabitatMatches({species:'koi',waterKind:'sea',depth:5}),false);
 for(const species of ['angelfish','lionfish'])for(const waterKind of ['sea','deep'])assert.equal(fishHabitatMatches({species,waterKind,depth:3}),true);
 assert.equal(fishHabitatMatches({species:'tuna',waterKind:'deep',depth:6}),true);
 assert.equal(fishHabitatMatches({species:'tuna',waterKind:'deep',depth:5.99}),false);
 assert.equal(fishHabitatMatches({species:'constructor',waterKind:'fresh',depth:10}),false);
});
test('cast requires trusted identity, available spot, equipped rod and compatible bait',()=>{
 assert.equal(start().ok,true);
 for(const overrides of [{actor:{...actor,trusted:false}},{spot:{...spot,readyAt:101}},{spot:{...spot,scopeId:'world2'}},{spot:{...spot,waterVerified:false}},{spot:{...spot,depth:0}},{rod:{...rod,durability:0}},{rod:{...rod,equipped:false}},{bait:{...bait,quantity:0}},{bait:{...bait,custodyAvailable:false}},{cast:{...cast,baitRevision:6}},{cast:{...cast,reachVerified:false}},{config:{...config,minTension:.9}}])assert.equal(start(overrides).ok,false);
});
test('hook only after bite, deadline excludes late action',()=>{
 const s=start().state;
 assert.equal(step(s,'hook',149).reason,'premature_hook');
 assert.equal(step(s,'tick',150).state.phase,'bite');
 assert.equal(step(s,'hook',250).state.reason,'missed_bite');
 assert.equal(step(s,'hook',150).state.phase,'reeling');
});
test('ordered server samples land fish without awarding anything',()=>{
 let s=hooked();for(const at of [170,190,210])s=step(s,'reel_sample',at,{tension:.5}).state;
 assert.equal(s.phase,'landed');
 const e=fishingCompletionEvidence(s);assert.equal(e.species,'koi');assert.equal(e.verified,false);assert.equal(e.previewOnly,true);
 assert.equal(e.completedAt,210);assert.equal(Object.hasOwn(e,'itemGrant'),false);
 assert.equal(step(s,'reel_sample',230,{tension:.5}).ok,false);
});
test('reject cross-character, replayed, out-of-order and too rapid samples',()=>{
 const s=hooked();
 for(const patch of [{characterId:'other'},{scopeId:'other'},{sessionId:'other'},{verified:false},{sequence:1},{sequence:99},{at:149}])assert.equal(step(s,'reel_sample',170,{tension:.5,...patch}).ok,false);
 assert.equal(step(s,'reel_sample',169,{tension:.5}).reason,'sample_too_fast');
 assert.equal(step(s,'reel_sample',170,{tension:NaN}).ok,false);
});
test('line strain, missed samples, timeouts and interruption stop fishing',()=>{
 let s=hooked();s=step(s,'reel_sample',170,{tension:.99}).state;s=step(s,'reel_sample',190,{tension:.99}).state;
 assert.equal(s.reason,'line_strain');assert.equal(fishingCompletionEvidence(s),null);
 s=hooked();assert.equal(step(s,'reel_sample',211,{tension:.5}).state.reason,'reel_inactive');
 assert.equal(step(s,'tick',650).state.reason,'reel_timeout');
 assert.equal(step(s,'tick',151,{reachVerified:false}).state.reason,'interrupted');
 assert.equal(step(s,'cancel',151).state.phase,'cancelled');
});
test('assisted mode preserves the same timing and success requirements',()=>{
 let s=start({cast:{...cast,controlMode:'assisted'}}).state;
 s=step(s,'hook',150).state;assert.equal(s.controlMode,'assisted');
 assert.equal(step(s,'reel_sample',160,{tension:.5}).ok,false);
 s=step(s,'reel_sample',170,{tension:.5}).state;assert.equal(s.phase,'reeling');
 s=step(s,'reel_sample',190,{tension:.5}).state;s=step(s,'reel_sample',210,{tension:.5}).state;assert.equal(s.phase,'landed');
});
