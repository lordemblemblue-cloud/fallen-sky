import test from 'node:test';
import assert from 'node:assert/strict';
import { xpRequirement } from '../base44/shared/fallenSkyXP.mjs';
import { killExperience, killXpGapFactor, enemyKillExperience } from '../src/components/game3d/killExperience.mjs';
test('XP starts at 100 then 110 and grows to level 199', () => {
  assert.equal(xpRequirement(1),100);
  assert.equal(xpRequirement(2),110);
  for(let i=2;i<200;i++) assert.ok(xpRequirement(i)>xpRequirement(i-1));
  assert.throws(()=>xpRequirement(0));
});
test('higher enemies increase gap factor beyond five levels',()=>{
  assert.equal(killXpGapFactor(20,10),1.5);
  assert.equal(killXpGapFactor(30,10),2);
  assert.equal(killXpGapFactor(100,10),3);
});
test('lethal and chain bonuses are bounded and dummies earn nothing',()=>{
  const opts={monsterLevel:20,playerLevel:20,xpForLevel:xpRequirement};
  const base=killExperience(opts);
  assert.ok(killExperience({...opts,headshot:true})>base);
  assert.ok(killExperience({...opts,execution:true})>killExperience({...opts,headshot:true}));
  assert.equal(killExperience({...opts,headshot:true,execution:true}),killExperience({...opts,execution:true}));
  assert.equal(killExperience({...opts,chainCount:999}),killExperience({...opts,chainCount:6}));
  assert.equal(enemyKillExperience({xpReward:0},20,xpRequirement),0);
});
