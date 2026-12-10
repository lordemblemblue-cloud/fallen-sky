import test from 'node:test';
import assert from 'node:assert/strict';
import {planOwnerMonsterGroups,monsterLevelAt,monsterRegionAt,OWNER_MONSTER_PLACEMENT} from '../../src/components/game3d/monsters/ownerMonsterRoster.mjs';
import {planAtlasOgreCamps} from '../../src/components/game3d/monsters/atlasOgreCamps.mjs';
import {killExperience,enemyKillExperience} from '../../src/components/game3d/killExperience.mjs';
import {xpRequirement,applyMonsterXpDifficulty} from '../../base44/shared/fallenSkyXP.mjs';

test('actual atlas has five populated regional bands and reaches level 200',()=>{
 const groups=planOwnerMonsterGroups();
 assert.equal(groups.length,88);
 assert.equal(Math.min(...groups.map(g=>g.level)),3);
 assert.equal(Math.max(...groups.map(g=>g.level)),200);
 const regions=new Set();
 for(const g of groups){
   const r=monsterRegionAt(g.center.x,g.center.z);
   assert.ok(g.level>=r.min&&g.level<=r.max);
   regions.add(r.id);
 }
 assert.deepEqual([...regions].sort(),['central','east','north','south','west']);
 assert.deepEqual(groups,planOwnerMonsterGroups());
 assert.equal(monsterLevelAt(190,0),3);
 assert.equal(monsterLevelAt(-790,0),200);
 assert.equal(OWNER_MONSTER_PLACEMENT.levelMax,200);
 assert.ok(groups.some(g=>g.level>=55&&g.level<=65));
 assert.ok(groups.some(g=>g.level>=80&&g.level<=100));
});
test('regional boundaries do not mix difficulty bands',()=>{
 const expected=[['central',0,0,3,29],['south',0,-301,30,69],['east',301,0,70,110],['north',0,301,111,150],['west',-301,0,151,200]];
 for(const [id,x,z,min,max] of expected){
   const r=monsterRegionAt(x,z);
   assert.deepEqual([r.id,r.min,r.max],[id,min,max]);
 }
 for(let x=-820;x<=820;x+=20)for(let z=-820;z<=820;z+=20){
   const r=monsterRegionAt(x,z), l=monsterLevelAt(x,z);
   assert.ok(l>=r.min&&l<=r.max);
 }
});
test('ogres retain five distinct levels inside their territory',()=>{
 const {camps,spawns}=planAtlasOgreCamps();
 assert.equal(camps.length,20);
 assert.equal(spawns.length,100);
 for(const camp of camps){
   const region=monsterRegionAt(camp.x,camp.z);
   assert.equal(new Set(camp.memberLevels).size,camp.size);
   assert.ok(camp.memberLevels.every(l=>l>=region.min&&l<=region.max));
 }
});
test('same-level XP rises with mob level; player gap and skill rewards remain bounded',()=>{
 const xp=(monsterLevel,playerLevel,tier='normal',more={})=>killExperience({monsterLevel,playerLevel,tier,xpForLevel:xpRequirement,...more});
 for(let l=3;l<=200;l++)assert.equal(xp(l,l),applyMonsterXpDifficulty(Math.ceil(xpRequirement(l)/10),l));
 assert.ok(xp(200,200)>xp(100,100));
 assert.ok(xp(100,90)>xp(100,100));
 assert.ok(xp(50,100)<xp(50,50));
 assert.equal(xp(200,3),applyMonsterXpDifficulty(xpRequirement(3)+xpRequirement(4)*.5,3));
 assert.equal(xp(200,3,'normal',{execution:true,chainCount:6}),applyMonsterXpDifficulty((xpRequirement(3)+xpRequirement(4)*.5)*1.4,3));
 assert.equal(enemyKillExperience({level:200,xpReward:0},3,xpRequirement),0);
});

test('level 57 against level 117 receives scaled combat XP rather than flat tier XP',()=>{
 const enemy={level:117,derived:{level:117},tier:'normal',xpReward:1};
 assert.equal(xpRequirement(57),2228);
 assert.equal(enemyKillExperience(enemy,57,xpRequirement),2994);
 assert.equal(enemyKillExperience({...enemy,tier:'elite'},57,xpRequirement),3892);
 assert.equal(enemyKillExperience(enemy,57,xpRequirement,undefined,{headshot:true}),3443);
 assert.equal(enemyKillExperience({...enemy,xpReward:0},57,xpRequirement),0);
});

test('extreme challenge XP is smooth, ratio-based, and bounded without accelerating ordinary kills',()=>{
 const xp=(monsterLevel,playerLevel,tier='normal',more={})=>killExperience({monsterLevel,playerLevel,tier,xpForLevel:xpRequirement,...more});
 for(let h=1;h<=199;h++){
   assert.equal(xp(h,h),applyMonsterXpDifficulty(Math.ceil(xpRequirement(h)/10),h));
   const limit=applyMonsterXpDifficulty(xpRequirement(h)+xpRequirement(h+1)*.5,h);
   let previous=xp(h,h);
   for(let m=h+1;m<=200;m++){
     const value=xp(m,h);
     assert.ok(value>=previous);
     assert.ok(value<=limit);
     assert.ok(xp(m,h,'normal',{execution:true,chainCount:6})<=applyMonsterXpDifficulty((xpRequirement(h)+xpRequirement(h+1)*.5)*1.4,h));
     previous=value;
   }
   if(h>=30&&h<=100) assert.equal(xp(h*2,h),limit);
 }
 assert.ok(xp(4,2)<xpRequirement(2));
 assert.equal(xp(117,57,'champion'),3443);
 assert.equal(xp(117,57,'normal',{execution:true,chainCount:6}),4192);
});
