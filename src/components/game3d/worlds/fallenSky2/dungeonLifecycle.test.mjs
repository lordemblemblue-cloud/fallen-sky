import test from 'node:test';
import assert from 'node:assert/strict';
import {FALLEN_SKY_2_DUNGEONS,createFallenSky2DungeonLifecycle} from './dungeonLifecycle.mjs';

test('destinations are lazy; unplaced dragon and unknown destinations cannot enter',async()=>{
  let loaded=0;
  const scene={dispose(){}};
  const life=createFallenSky2DungeonLifecycle({loaders:{'sand-cavern':async()=>{loaded++;return scene},'golden-dragon':async()=>{loaded++;return scene}},commitEnter:async()=>{}});
  assert.equal(loaded,0);
  assert.equal(FALLEN_SKY_2_DUNGEONS['golden-dragon'].trigger,null);
  assert.equal(await life.enter('golden-dragon',{}),false);
  assert.equal(await life.enter('unknown',{}),false);
  assert.equal(loaded,0);
  assert.equal(await life.enter('sand-cavern',{}),true);
  assert.equal(loaded,1);
  assert.equal(life.current,'sand-cavern');
  life.dispose();
});

test('duplicate transition rejected; return preserves snapshot and releases scene',async()=>{
  let release;
  let disposed=0;
  const snapshot={x:10,y:5,z:12};
  let restored;
  const life=createFallenSky2DungeonLifecycle({loaders:{'water-grotto':()=>new Promise(r=>{release=r})},commitEnter:async()=>{},commitReturn:async({snapshot:s})=>{restored=s}});
  const entering=life.enter('water-grotto',snapshot);
  assert.equal(await life.enter('water-grotto',snapshot),false);
  release({dispose(){disposed++}});
  assert.equal(await entering,true);
  assert.equal(await life.leave(),true);
  assert.equal(restored,snapshot);
  assert.equal(life.current,'overworld');
  assert.equal(disposed,1);
});

test('failed enter cleans provisional scene and permits retry',async()=>{
  let disposed=0;
  const life=createFallenSky2DungeonLifecycle({loaders:{'sand-cavern':async()=>({dispose(){disposed++}})},commitEnter:async()=>{throw new Error('transition rejected')}});
  await assert.rejects(life.enter('sand-cavern',{}),/transition rejected/);
  assert.equal(life.current,'overworld');
  assert.equal(life.pending,null);
  assert.equal(disposed,1);
});
