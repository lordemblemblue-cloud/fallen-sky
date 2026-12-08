import test from 'node:test';
import assert from 'node:assert/strict';
import { newEnergyWallet, validEnergyWallet, applyEarnedEnergy, quoteEnergyPayment, quoteEnergySalvage } from '../base44/shared/axeEnergyWallet.mjs';
const kill = (sequence,tier='normal') => ({kind:'kill',id:'world',sequence,tier});
const gather = sequence => ({kind:'gather',id:'ore',sequence});
test('one character-wide balance credits kills and actual harvest sequence',()=>{
  const a=applyEarnedEnergy(newEnergyWallet(),kill(1));
  assert.equal(a.wallet.balance,2);
  const b=applyEarnedEnergy(a.wallet,kill(2,'elite'));
  assert.equal(b.wallet.balance,12);
  const c=applyEarnedEnergy(b.wallet,kill(3,'boss'));
  assert.equal(c.wallet.balance,62);
  assert.equal(applyEarnedEnergy(c.wallet,gather(1)).wallet.balance,67);
  assert.equal(a.wallet.balance,2);
});
test('receipt replay and out of order gathering cannot double credit',()=>{
  const a=applyEarnedEnergy(newEnergyWallet(),gather(2)).wallet;
  assert.equal(applyEarnedEnergy(a,gather(2)).reason,'duplicate_receipt');
  assert.equal(applyEarnedEnergy(a,gather(1)).reason,'duplicate_receipt');
  assert.equal(applyEarnedEnergy(a,gather(3)).wallet.balance,10);
  const b=applyEarnedEnergy(a,kill(1)).wallet;
  assert.equal(applyEarnedEnergy(b,kill(1)).reason,'duplicate_receipt');
});
test('full gauge still records the receipt and cannot be redeemed again',()=>{
  const a={...newEnergyWallet(),balance:998};
  const b=applyEarnedEnergy(a,gather(1));
  assert.equal(b.credited,2);
  const c=applyEarnedEnergy(b.wallet,gather(2));
  assert.equal(c.credited,0);
  assert.equal(c.wallet.balance,1000);
  assert.equal(applyEarnedEnergy({...c.wallet,balance:0},gather(2)).reason,'duplicate_receipt');
});
test('invalid receipts and invalid saved balance fail closed',()=>{
  assert.equal(validEnergyWallet({...newEnergyWallet(),balance:1001}),false);
  assert.equal(applyEarnedEnergy(newEnergyWallet(),kill(0)).ok,false);
  assert.equal(applyEarnedEnergy(newEnergyWallet(),kill(1,'dummy')).ok,false);
  assert.equal(applyEarnedEnergy(newEnergyWallet(),{...gather(1),id:'__proto__'}).ok,false);
});
test('cost and salvage quotes cannot mutate the wallet or Tier Up',()=>{
  const a={...newEnergyWallet(),balance:100};
  assert.equal(quoteEnergyPayment(a,'reinforcement',{mat_reinforce:1}).balance,80);
  assert.equal(quoteEnergyPayment(a,'over_enchant',{mat_over_enchant:1}).balance,60);
  assert.equal(quoteEnergyPayment(a,'refine',{mat_reinforce:1}).balance,80);
  assert.equal(quoteEnergyPayment(a,'tier_up',{mat_reinforce:1}).ok,false);
  assert.equal(quoteEnergySalvage(a,{instanceId:'x',rarity:'rare'}).balance,150);
  assert.equal(quoteEnergySalvage(a,{instanceId:'x',rarity:'rare',locked:true}).ok,false);
  assert.equal(quoteEnergySalvage({...a,balance:980},{instanceId:'x',rarity:'rare'}).ok,false);
  assert.equal(a.balance,100);
});
