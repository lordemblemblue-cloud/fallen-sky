import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, creditCharge, spendCharge, forgeEnergyAttemptCost, equipmentSalvageQuote, weaponGrowthQuote } from '../base44/shared/axeEnchantmentEnergy.mjs';

test('shared gauge and overflow-safe scrap', () => {
  assert.equal(creditCharge(0, CONFIG.kill.normal).balance, 2);
  assert.equal(creditCharge(995, 10).balance, 1000);
  assert.equal(creditCharge(995, 10, { requireFull:true }).ok, false);
  assert.equal(spendCharge(100, 20).balance, 80);
  assert.equal(spendCharge(19, 20).ok, false);
});
test('one currency with double over-enchant conversion and paid protection', () => {
  assert.equal(forgeEnergyAttemptCost('reinforcement', {mat_reinforce:1}), 20);
  assert.equal(forgeEnergyAttemptCost('refine', {mat_reinforce:1}), 20);
  assert.equal(forgeEnergyAttemptCost('over_enchant', {mat_over_enchant:1}), 40);
  assert.equal(forgeEnergyAttemptCost('over_enchant', {mat_over_enchant:2,mat_protection:1}), 120);
  assert.equal(forgeEnergyAttemptCost('over_enchant', {mat_reinforce:1}), null);
  assert.equal(forgeEnergyAttemptCost('enchant', {mat_reinforce:1}), null);
});
test('salvage refuses protected or unsupported equipment', () => {
  assert.equal(equipmentSalvageQuote({instanceId:'a',rarity:'rare'}).amount, 50);
  for (const flag of ['equipped','locked','favorite','favorited','isFavorite','questItem','starter','vanityOnly']) {
    assert.equal(equipmentSalvageQuote({instanceId:'a',rarity:'rare',[flag]:true}).ok, false);
  }
  assert.equal(equipmentSalvageQuote({instanceId:'a',rarity:'rare'},{protectedIds:['a']}).ok, false);
});
test('weapon growth is per instance, limited by source level and hero level', () => {
  assert.deepEqual(weaponGrowthQuote({sourceLevel:20,itemLevel:20,heroLevel:21,xp:100}), {ok:true,reason:null,cap:40,nextLevel:21,requiredXP:100,gained:0});
  assert.equal(weaponGrowthQuote({sourceLevel:20,itemLevel:21,heroLevel:30,xp:100}).requiredXP,125);
  assert.equal(weaponGrowthQuote({sourceLevel:20,itemLevel:20,heroLevel:20,xp:100}).reason,'hero_level_required');
  assert.equal(weaponGrowthQuote({sourceLevel:20,itemLevel:40,heroLevel:80,xp:10000}).reason,'growth_cap');
  assert.equal(weaponGrowthQuote({sourceLevel:190,itemLevel:190,heroLevel:200,xp:100}).cap,200);
});
