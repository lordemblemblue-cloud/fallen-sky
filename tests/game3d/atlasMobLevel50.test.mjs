import test from 'node:test';
import assert from 'node:assert/strict';
import {planOwnerMonsterGroups,monsterLevelAt,OWNER_MONSTER_PLACEMENT} from '../../src/components/game3d/monsters/ownerMonsterRoster.mjs';
import {planAtlasOgreCamps} from '../../src/components/game3d/monsters/atlasOgreCamps.mjs';
import {killExperience,enemyKillExperience} from '../../src/components/game3d/killExperience.mjs';
import {xpRequirement} from '../../base44/shared/fallenSkyXP.mjs';

test('actual atlas has low-level encounters and reaches level 50 without changing placements',()=>{
 const groups=planOwnerMonsterGroups();
 assert.equal(groups.length,64);
 assert.equal(Math.min(...groups.map(g=>g.level)),3);
 assert.equal(Math.max(...groups.map(g=>g.level)),50);
 for(const [lo,hi] of [[3,4],[5,10],[11,20],[21,30],[31,40],[41,50]])assert.ok(groups.some(g=>g.level>=lo&&g.level<=hi));
 const old=planOwnerMonsterGroups({placement:{...OWNER_MONSTER_PLACEMENT,levelBase:2,levelPerMetres:28,levelMax:40,starterRadius:0}});
 assert.deepEqual(groups.map(({level,...g})=>g),old.map(({level,...g})=>g));
 assert.equal(monsterLevelAt(190,0),3);
 assert.equal(monsterLevelAt(1000,0),50);
});
test('ogres preserve their five distinct levels and never exceed 50',()=>{
 const {camps,spawns}=planAtlasOgreCamps();
 assert.equal(camps.length,16);
 assert.equal(spawns.length,80);
 assert.ok(spawns.every(s=>s.level>=3&&s.level<=50));
 assert.equal(Math.max(...spawns.map(s=>s.level)),50);
 for(const camp of camps)assert.equal(new Set(camp.memberLevels).size,camp.size);
});
test('same-level XP rises with mob level; player gap and skill rewards remain bounded',()=>{
 const xp=(monsterLevel,playerLevel,tier='normal',more={})=>killExperience({monsterLevel,playerLevel,tier,xpForLevel:xpRequirement,...more});
 for(let l=3;l<=50;l++)assert.equal(xp(l,l),Math.ceil(xpRequirement(l)/10));
 assert.ok(xp(50,50)>xp(40,40));
 assert.ok(xp(50,40)>xp(50,50));
 assert.ok(xp(50,100)<xp(50,50));
 assert.ok(xp(50,3)<=Math.round(xpRequirement(3)*.30));
 assert.ok(xp(50,3,'normal',{execution:true,chainCount:6})<=Math.round(xpRequirement(3)*.30*1.4));
 assert.equal(enemyKillExperience({level:50,xpReward:0},3,xpRequirement),0);
});
