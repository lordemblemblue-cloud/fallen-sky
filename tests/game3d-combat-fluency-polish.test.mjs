import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {combatBlendSeconds,bufferedFollowupDeadline,canSettleFinishedCombo} from '../src/components/game3d/player/combatFluency.mjs';

test('contact-aware easing remains short even at high attack speed',()=>{
 assert.equal(combatBlendSeconds({hit:0}),.06);
 assert.equal(combatBlendSeconds({hit:.3}),.10);
 assert.equal(combatBlendSeconds({hit:.3,airborne:true}),.12);
 assert.equal(combatBlendSeconds({hit:.16,branch:true}),.12);
 assert.equal(combatBlendSeconds({hit:.3,startAt:.25,speed:2}),.06);
});
test('a buffered action gets a bounded deadline based on remaining animation',()=>{
 assert.ok(Math.abs(bufferedFollowupDeadline(1,1.2,0,1)-2.35)<1e-8);
 assert.equal(bufferedFollowupDeadline(1,10,0,1),2.4);
 assert.equal(bufferedFollowupDeadline(1,.1,.1,1),1.6);
});
test('completion cannot consume a pending contact, newer swing, jump, or linked continuation',()=>{
 const finished={serial:1,state:'swing'};
 const active={...finished,hitSent:true};
 assert.equal(canSettleFinishedCombo(finished,active),true);
 assert.equal(canSettleFinishedCombo(finished,{...active,hitSent:false}),false);
 assert.equal(canSettleFinishedCombo(finished,{...active,serial:2}),false);
 assert.equal(canSettleFinishedCombo(finished,active,{jumping:true}),false);
 assert.equal(canSettleFinishedCombo(finished,{...active,then:{kind:'bowAirRelease'}}),false);
});
test('controller wires replay snapshot, root-motion baseline and deferred completion',()=>{
 const src=readFileSync(new URL('../src/components/game3d/player/LunaDashboardPlayerController.jsx',import.meta.url),'utf8');
 assert.match(src,/mixer\.clipAction\(nextAction\.getClip\(\)\.clone\(\)\)/);
 assert.match(src,/snapshot\.setEffectiveTimeScale\(0\)/);
 assert.match(src,/rootMotionMark = segment\.rootMotion \? \{serial,state,t:actions\[state\]\.time\}/);
 assert.match(src,/finishedCombo=\{serial:activeCombo\.serial,state:activeCombo\.state\}/);
});
