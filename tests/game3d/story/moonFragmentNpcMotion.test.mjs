import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { moonFragmentSceneLayout, goddessMotionState, createGoddessMotion } from '../../../src/components/game3d/story/threads/moonFragmentNpcMotion.mjs';

test('real fragment anchor controls goddess and safe-point placement without altering unrelated clues', () => {
  const original = { fragment: {x:-75,z:-325.8}, wolf: {x:-65,z:-337}, twig: {x:-86,z:-324} };
  const site = {x:-75,z:-330,y:3.6}, local = {x:-17.5,y:5.6,z:10.5};
  const next = moonFragmentSceneLayout(site,local,original);
  assert.deepEqual(next.fragment,{x:-92.5,z:-319.5});
  assert.deepEqual(next.goddess,{x:-92.5,z:-313.8});
  assert.equal(next.safe.x,next.fragment.x);
  assert.ok(Math.abs(next.safe.z-next.fragment.z-8.2)<1e-9);
  assert.equal(next.wolf,original.wolf);
  assert.equal(next.twig,original.twig);
  assert.equal(moonFragmentSceneLayout(site,null,original),original);
});

test('stationary, turning, and vertical motion are idle; horizontal travel alone walks', () => {
  const p={x:0,y:0,z:0};
  assert.equal(goddessMotionState(p,{...p,y:1},.016),'idle');
  assert.equal(goddessMotionState(p,{...p,x:.04},.016),'walk');
  assert.equal(goddessMotionState(p,p,.016,true),'idle');
  assert.equal(goddessMotionState(p,{...p,x:20},.016,true),'idle');
  assert.equal(goddessMotionState(p,p,0),'idle');
});

test('walking-only rig gets a standing loop and movement-driven state changes', () => {
  const model=new THREE.Group(), holder=new THREE.Group();
  const spine=new THREE.Bone();spine.name='Spine';model.add(spine);
  const leg=new THREE.Bone();leg.name='LeftLeg';model.add(leg);
  const walk=new THREE.AnimationClip('Armature|walking_man|baselayer',1,[
    new THREE.QuaternionKeyframeTrack('Spine.quaternion',[0,1],[0,0,0,1,0,0,0,1]),
    new THREE.QuaternionKeyframeTrack('LeftLeg.quaternion',[0,1],[0,0,0,1,.3,0,0,Math.sqrt(.91)])
  ]);
  holder.add(model);
  const motion=createGoddessMotion(THREE,model,holder,[walk]);
  assert.equal(motion.idleSource,'procedural');
  assert.equal(motion.state,'idle');
  motion.update(.1);assert.equal(motion.state,'idle');
  assert.deepEqual(leg.quaternion.toArray(),[0,0,0,1]);
  holder.position.z+=.1;motion.update(.1);assert.equal(motion.state,'walk');
  motion.update(.1);assert.equal(motion.state,'idle');
  motion.dispose();
});
