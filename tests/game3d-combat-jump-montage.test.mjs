import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COMBAT_JUMP,combatJumpDecision,canBridgeGroundSwing,aerialFollowupKind,aerialCarryIndex,isCombatLauncher} from '../src/components/game3d/player/combatJumpMontage.mjs';

test('a buffered jump waits for both the actual contact and authored cancel point',()=>{
  const request={serial:7,until:1};
  const swing={serial:7,kind:'daggerPhantom',time:.1,cancel:.25,hitSent:false};
  assert.equal(combatJumpDecision(request,swing,.1),'wait');
  assert.equal(combatJumpDecision(request,{...swing,time:.25},.25),'wait');
  assert.equal(combatJumpDecision(request,{...swing,time:.2,hitSent:true},.2),'wait');
  assert.equal(combatJumpDecision(request,{...swing,time:.25,hitSent:true},.25),'jump');
  assert.equal(combatJumpDecision(request,{...swing,serial:8,time:.3,hitSent:true},.3),'discard');
  assert.equal(combatJumpDecision(request,{...swing,time:.3,hitSent:true},1.01),'discard');
  assert.equal(combatJumpDecision(request,null,.3),'discard');
});
test('launchers and ground attacks can bridge, not charge, spirit hops, slams or air chains',()=>{
  for(const kind of ['bowGround','bowQuick','bowRelease','daggerPhantom','daggerLight','daggerStab','bowLaunch','daggerLaunch'])assert.ok(canBridgeGroundSwing({kind}));
  for(const kind of ['bowAir','daggerAir','bowHopBack','bowSlam','daggerSlam','swordCharge','daggerCharge'])assert.equal(canBridgeGroundSwing({kind}),false);
  assert.equal(canBridgeGroundSwing({kind:'bowQuick',noContact:true}),false);
  assert.equal(canBridgeGroundSwing({kind:'bowQuick',then:{}}),false);
  assert.equal(canBridgeGroundSwing({kind:'daggerLight',charging:true}),false);
  assert.ok(isCombatLauncher('daggerLaunch'));
  assert.ok(isCombatLauncher('bowLaunch'));
  assert.equal(isCombatLauncher('bowSlam'),false);
});
test('the next aerial press continues the step count, also when switching weapons',()=>{
  assert.equal(aerialFollowupKind('daggerPhantom'),'daggerAir');
  assert.equal(aerialFollowupKind('bowQuick'),'bowAir');
  assert.equal(aerialFollowupKind('bowGround'),'bowAir');
  assert.equal(aerialFollowupKind('bowLaunch'),null);
  assert.equal(aerialCarryIndex({step:2,until:2},'bowAir',1,4),2);
  assert.equal(aerialCarryIndex({step:5,until:2},'daggerAir',1,4),1);
  assert.equal(aerialCarryIndex({step:0,until:2},'daggerAir',1,4),0);
  assert.equal(aerialCarryIndex({step:2,until:2},'bowAir',2.1,4),null);
  assert.equal(aerialCarryIndex({step:2,until:2},'bowSlam',1,4),null);
  assert.ok(COMBAT_JUMP.takeoffBlend<.1);
  assert.ok(COMBAT_JUMP.minAirHeight>0);
});
test('world dispatches each original contact before jumping and does not bypass cooldown',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const world=read('src/components/game3d/GameWorld3D.jsx');
  const controller=read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
  const phantom=read('src/components/game3d/combat/phantomBlade/phantomBladeRuntime.mjs');
  assert.ok(world.indexOf('pendingMeleeContacts.splice(releasedArrow, 1)[0].land(1)')<world.indexOf('playerAnim?.flushCombatJump?.()'));
  assert.match(world,/!waitingCombatJump && playerAttackCooldown\.current <= 0/);
  assert.match(world,/!window\.__activeDuel && !dedicatedMode && !fs2Drop/);
  assert.match(controller,/jumpVelocity = JUMP_SPEED; jumpPhase = 'takeoff'/);
  assert.match(controller,/combatJumpAscent && jumpVelocity > 0\) return 1/);
  assert.match(controller,/if \(queuedCombo\.jumpFollowup && currentState === queuedCombo\.from && jumpOffset < COMBAT_JUMP\.minAirHeight\) return false/);
  assert.match(controller,/const step = jumpStep !== null \? jumpStep \+ 1/);
  assert.match(phantom,/cancelForJump: \(\) =>/);
  assert.match(world,/stepFS2Vortex\(actor,delta/);
  assert.match(world,/loadUnrealComboSegments\(fbx\)\.then/);
  assert.match(world,/phantomBlade\.cancelForDodge\(\) \|\| bowSpirit\.cancelForDodge\(\)/);
});
