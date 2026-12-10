import test from 'node:test';
import assert from 'node:assert/strict';
import {adminRole,requireAdminPermission,validateAdminRewardPolicy,applyAdminRewardPolicy} from '../server/game3d/adminPolicy.mjs';
const grants=[{accountId:'staff-1',role:'admin'},{accountId:'staff-2',role:'moderator'},{accountId:'former',role:'admin',revoked:true}];
test('only a verified immutable ID with trusted grant has admin rights',()=>{
 assert.equal(adminRole(null,'owner-1',grants),null);
 assert.equal(adminRole('owner-1','owner-1',grants),'owner');
 assert.equal(adminRole('staff-1','owner-1',grants),'admin');
 assert.equal(adminRole('Owner Name','owner-1',grants),null);
 assert.equal(adminRole('former','owner-1',grants),null);
 assert.equal(adminRole('staff-1','owner-1',[...grants,grants[0]]),null);
 assert.equal(adminRole('forged','owner-1',[{accountId:'forged',role:'owner'}]),null);
});
test('owner manages grants, admin manages rewards, moderator cannot change XP',()=>{
 const check=(id,permission)=>requireAdminPermission({verifiedAccountId:id,configuredOwnerId:'owner-1',storedGrants:grants,permission});
 assert.equal(check('owner-1','admins.manage'),'owner');
 assert.equal(check('staff-1','rewards.configure'),'admin');
 assert.equal(check('staff-2','players.ban'),'moderator');
 assert.throws(()=>check('staff-1','admins.manage'));
 assert.throws(()=>check('staff-2','rewards.configure'));
 assert.throws(()=>check('guest','players.ban'));
});
test('custom XP and contribution are independent and malformed values fail',()=>{
 const p=validateAdminRewardPolicy({xpMultiplier:2,killContribution:10});
 assert.deepEqual(applyAdminRewardPolicy(317,p,true),{xp:634,killContribution:10});
 assert.deepEqual(applyAdminRewardPolicy(317,p,false),{xp:0,killContribution:0});
 for(const xpMultiplier of [-1,Infinity,NaN,'2',1001])assert.throws(()=>validateAdminRewardPolicy({xpMultiplier,killContribution:10}));
 for(const killContribution of [-1,1.5,Infinity,1000001])assert.throws(()=>validateAdminRewardPolicy({xpMultiplier:2,killContribution}));
 assert.throws(()=>validateAdminRewardPolicy({xpMultiplier:2,killContribution:10,role:'owner'}));
});
