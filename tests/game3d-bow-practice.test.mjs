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
