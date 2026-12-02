import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, PURSUIT_CHECKPOINTS, createCampaign, dispatchCampaign, restartStage, campaignView } from './campaign.mjs';

const valid = stage => ({type:stage.event, position:stage.at, requiredEnemiesRemaining:0, commander:true, aya:true, cabinAtUpper:true, riderAboard:true});

test('Faded Ones: all 23 ordered objectives and five pursuit checkpoints', () => {
  let s = createCampaign();
  assert.equal(campaignView(s).total, 23);
  assert.equal(dispatchCampaign(s,{type:'sampleAcquired',position:[84.5,50,0]}).ok,false);
  for(const stage of STAGES) {
    if(stage.at) assert.equal(dispatchCampaign(s,{...valid(stage),position:[999,999,999]}).ok,false);
    if(stage.id==='combat') assert.equal(dispatchCampaign(s,{...valid(stage),requiredEnemiesRemaining:1}).ok,false);
    if(stage.id==='disguise') assert.equal(dispatchCampaign(s,{...valid(stage),aya:false}).ok,false);
    if(stage.id==='upper') assert.equal(dispatchCampaign(s,{...valid(stage),riderAboard:false}).ok,false);
    if(stage.id==='pursuit') {
      assert.equal(dispatchCampaign(s,valid(stage)).ok,false);
      assert.equal(dispatchCampaign(s,{type:'pursuitCheckpoint',index:1,position:PURSUIT_CHECKPOINTS[1]}).ok,false);
      for(let i=0;i<PURSUIT_CHECKPOINTS.length;i++) {
        const result=dispatchCampaign(s,{type:'pursuitCheckpoint',index:i,position:PURSUIT_CHECKPOINTS[i]});
        assert.equal(result.ok,true); s=result.state;
      }
      assert.equal(restartStage(s).state.pursuitIndex,0);
    }
    const retry=restartStage(s); assert.equal(retry.state.stageIndex,s.stageIndex);
    const result=dispatchCampaign(s,valid(stage)); assert.equal(result.ok,true,stage.id); s=result.state;
  }
  assert.equal(s.status,'complete'); assert.equal(s.world.sampleCollected,true);
  assert.equal(s.history.length,23);
  assert.equal(dispatchCampaign(s,{type:'rendezvousReached',position:[414,71,-12]}).ok,false);
});
test('retry restores canonical flags, not tampered flags',()=>{
 const s=createCampaign(); s.world.sampleCollected=true;
 assert.equal(restartStage(s).state.world.sampleCollected,false);
});
