// Native lazy destination lifecycle. The game must supply its own scene factories and actor transition callbacks.
export const FALLEN_SKY_2_DUNGEONS = Object.freeze({
  'sand-cavern': Object.freeze({ trigger:'sand-sinkhole', x:716.6666666667,z:-316.6666666667,radius:2.1 }),
  'water-grotto': Object.freeze({ trigger:'water-whirlpool', x:915,z:165,radius:1.05 }),
  'golden-dragon': Object.freeze({ trigger:null, x:null,z:null,radius:null }),
});
export function createFallenSky2DungeonLifecycle({loaders={},commitEnter,commitReturn}={}){
  let current='overworld', pending=null, active=null, disposed=false;
  const disposeScene=scene=>scene?.dispose?.();
  async function enter(id,snapshot){
    if(disposed||current!=='overworld'||pending||!FALLEN_SKY_2_DUNGEONS[id]?.trigger||typeof loaders[id]!=='function'||typeof commitEnter!=='function')return false;
    const ticket={id};pending=ticket;
    let scene=null;
    try{
      scene=await loaders[id]();
      if(!scene||typeof scene.dispose!=='function')throw new TypeError('Native destination must provide disposal');
      if(disposed||pending!==ticket){disposeScene(scene);return false;}
      await commitEnter({id,scene,snapshot});
      if(disposed||pending!==ticket){disposeScene(scene);return false;}
      active={scene,snapshot};current=id;return true;
    }catch(error){disposeScene(scene);throw error;}
    finally{if(pending===ticket)pending=null;}
  }
  async function leave(){
    if(disposed||pending||!active||typeof commitReturn!=='function')return false;
    const ticket={id:current};pending=ticket;
    const held=active;
    try{
      await commitReturn({id:current,snapshot:held.snapshot});
      if(disposed||pending!==ticket)return false;
      active=null;current='overworld';disposeScene(held.scene);return true;
    }finally{if(pending===ticket)pending=null;}
  }
  function dispose(){if(disposed)return;disposed=true;pending=null;const held=active;active=null;disposeScene(held?.scene);}
  return {enter,leave,dispose,get current(){return current;},get pending(){return pending?.id??null;}};
}
