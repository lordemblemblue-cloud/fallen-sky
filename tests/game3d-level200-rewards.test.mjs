import test from 'node:test';
import assert from 'node:assert/strict';
import { xpRequirement } from '../base44/shared/fallenSkyXP.mjs';
import { killExperience, killXpGapFactor, enemyKillExperience, killSkillBonusFactor, createKillXpChain } from '../src/components/game3d/killExperience.mjs';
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

test('skill rewards add rather than multiply and never exceed forty percent', () => {
  assert.equal(killSkillBonusFactor({headshot:true}),1.15);
  assert.equal(killSkillBonusFactor({execution:true}),1.25);
  assert.equal(killSkillBonusFactor({headshot:true,execution:true,chainCount:999}),1.4);
  assert.equal(killSkillBonusFactor({headshot:true,chainCount:6}),1.3);
  assert.equal(killSkillBonusFactor({chainCount:6}),1.15);
  assert.equal(killSkillBonusFactor({chainCount:Infinity}),1);
});
test('chain counts only eligible unique death receipts, resets on timeout and encounter exit', () => {
  const chain = createKillXpChain();
  const kill = (receipt,nowMs,eligible=true) => chain.record({receipt,nowMs,eligible});
  assert.equal(kill('a',0),1);
  assert.equal(kill('a',1),null);
  assert.equal(kill('dummy',2,false),null);
  assert.equal(kill('b',10000),2);
  for(let i=0;i<10;i++) kill('next'+i,10001+i);
  assert.equal(kill('c',10020),6);
  assert.equal(kill('d',20021),1);
  assert.equal(kill('a',20022),null);
  chain.reset();
  assert.equal(kill('a-new-life',30000),1);
});
