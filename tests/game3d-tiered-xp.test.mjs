import test from 'node:test';
import assert from 'node:assert/strict';
import {xpRequirement,monsterXpDifficulty,applyMonsterXpDifficulty} from '../base44/shared/fallenSkyXP.mjs';
import {killExperience,enemyKillExperience} from '../src/components/game3d/killExperience.mjs';

test('intro ramp and every threshold increase difficulty by 30%',()=>{
 assert.equal(monsterXpDifficulty(1),1);
 assert.equal(monsterXpDifficulty(89),1.2);
 for(const l of [90,135,155])assert.ok(Math.abs(monsterXpDifficulty(l)/monsterXpDifficulty(l-1)-1.3)<1e-10);
 for(let l=2;l<=200;l++)assert.ok(monsterXpDifficulty(l)>=monsterXpDifficulty(l-1));
 assert.equal(monsterXpDifficulty(200),2.6364);
 assert.throws(()=>monsterXpDifficulty(201));
});
test('do not change saved level thresholds, and never give XP to a dummy',()=>{
 assert.equal(xpRequirement(57),2228);assert.equal(xpRequirement(155),13498);
 assert.equal(enemyKillExperience({xpReward:0,level:200},155,xpRequirement),0);
 assert.equal(applyMonsterXpDifficulty(0,155),0);
});
test('same monster is worth less as the receiving player crosses a tier',()=>{
 const reward=(m,h,more={})=>killExperience({monsterLevel:m,playerLevel:h,xpForLevel:xpRequirement,...more});
 for(const l of [90,135,155])assert.ok(reward(l,l)<reward(l,l-1));
 assert.equal(reward(90,90),317);assert.equal(reward(155,155),512);
 assert.ok(reward(155,155,{headshot:true})>reward(155,155));
 assert.ok(reward(155,155,{tier:'elite'})>reward(155,155));
});
