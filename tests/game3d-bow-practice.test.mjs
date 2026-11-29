import test from 'node:test';
import assert from 'node:assert/strict';
import { BOW_CINEMATIC } from '../src/components/game3d/combat/BowCinematicRules.mjs';
import { BOW_PRACTICE_DEFAULTS, bowPracticeSettings, bowPracticeTuning } from '../src/components/game3d/combat/bowPractice.mjs';

test('bow practice defaults to ordinary speed and dance movement',()=>{
  assert.deepEqual(bowPracticeSettings(),BOW_PRACTICE_DEFAULTS);
  assert.deepEqual(bowPracticeSettings({fastAnimation:'true',fastAttack:2,stationary:1}),BOW_PRACTICE_DEFAULTS);
});
test('all eight practice combinations independently control animation, cooldown and movement',()=>{
  for(const fastAnimation of [false,true]) for(const fastAttack of [false,true]) for(const stationary of [false,true]){
    const result=bowPracticeTuning(BOW_CINEMATIC,{fastAnimation,fastAttack,stationary});
    assert.equal(result.animation,fastAnimation?2:1);
    assert.equal(result.attack,fastAttack?2:1);
    assert.equal(result.overrides.timing.directionalDisplacementMs,fastAnimation?75:150);
    assert.equal(result.overrides.timing.spiritualDisappearanceMs,fastAnimation?40:80);
    assert.equal(result.overrides.timing.rapidFireIntervalMs,fastAttack?150:300);
    assert.equal(result.overrides.hop.distanceMeters,stationary?0:3.5);
    assert.equal(result.overrides.hop.riseMeters,0);
    assert.equal(result.overrides.hop.spinDeg,360);
    assert.equal(result.overrides.hop.clips,BOW_CINEMATIC.hop.clips);
    assert.equal(result.overrides.hop.visualHop,true);
  }
});

import { createBowCinematic } from '../src/components/game3d/player/bowCinematicCamera.mjs';
import { createBowManifestationRuntime } from '../src/components/game3d/player/bowManifestationRuntime.mjs';
test('stationary uses the same hop and spin clips as moving practice, without physics displacement',()=>{
  const clips=new Set(['bowHopBack','bowHopUpRight','bowHopUpLeft','bowAirRelease','bowSpinShot']);
  for(const stationary of [true,false]){
    const position={x:0,y:0,z:0};
    const model={position,visible:true};
    const cinematic=createBowCinematic();
    cinematic.setTuning(bowPracticeTuning(BOW_CINEMATIC,{stationary}).overrides);
    const runtime=createBowManifestationRuntime({
      getModel:()=>model,cinematic,hasClip:name=>clips.has(name),
      getController:()=>({getAirState:()=>({airborne:false})}),
      stepTo:(from,to)=>({x:to.x,y:0,z:to.z}),
    });
    cinematic.update(0,{physical:position});
    const seen=[];
    for(const t of [0,500,1000]){
      const before={...position};
      const shot=runtime.planShot({nowMs:t,target:{x:0,y:0,z:10}});
      seen.push(shot.clip);
      if(stationary){
        assert.deepEqual(shot.to,before);
        assert.equal(runtime.hopping(),false);
        assert.equal(runtime.stepHop(.15),null);
        assert.deepEqual(position,before);
      }else{
        const step=runtime.stepHop(.15);
        assert.ok(Math.hypot(step.x-position.x,step.z-position.z)>0);
        Object.assign(position,{x:step.x,y:step.y,z:step.z});
        assert.equal(position.y,0);
      }
      cinematic.release(t+190,position);
    }
    assert.deepEqual(seen,['bowHopBack','bowHopUpRight','bowSpinShot']);
    runtime.dispose();
  }
});
