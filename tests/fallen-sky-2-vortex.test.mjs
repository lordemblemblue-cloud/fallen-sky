import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createFS2NativeDungeon} from '../src/components/game3d/worlds/fallenSky2/nativeDungeon.mjs';
import {buildWaterGrottoData} from '../src/components/game3d/worlds/fallenSky2/waterGrottoData.mjs';
import {FS2_PORTALS,FS2_SAND,FS2_WATER,FS2_OVERWORLD,stepFS2Vortex,fs2TravelAllowed,fs2ReturnLanding} from '../src/components/game3d/worlds/fallenSky2/vortexTravel.mjs';
import {createFallenSky2Runtime} from '../src/components/game3d/worlds/fallenSky2/atlasRuntime.mjs';
import {createWaterSurfaceIndex} from '../src/components/game3d/axe/world/game3dWaterSurface.mjs';
import {FALLEN_SKY_PLATFORM_MODE} from '../src/components/game3d/worlds/temporaryPlatform.mjs';

test('activation chooses the new overworld rather than the staging floor',()=>{
  assert.equal(FALLEN_SKY_PLATFORM_MODE,false);
});

for(const id of [FS2_SAND,FS2_WATER]){
  test(id+' source-derived current converges, excludes aerial players, and returns outside capture radius',()=>{
    const p=FS2_PORTALS[id],pos={x:p.x+p.radius*.7,y:0,z:p.z};
    let captured=false;
    for(let i=0;i<2000;i++){
      const s=stepFS2Vortex(pos,.05,{groundAt:()=>0,waterAt:()=>0});
      assert.ok(s);
      if(s.captured){assert.equal(s.target,id);captured=true;break;}
      pos.x+=s.dx;pos.z+=s.dz;
    }
    assert.ok(captured);
    assert.equal(stepFS2Vortex({...pos,y:50},.05,{groundAt:()=>0,waterAt:()=>0}),null);
    assert.equal(stepFS2Vortex(pos,.05,{groundAt:()=>0,waterAt:()=>0,blocked:true}),null);
    assert.equal(fs2TravelAllowed(FS2_OVERWORLD,id,'fallen-sky-2-capture'),true);
    assert.equal(fs2TravelAllowed(id,FS2_OVERWORLD,'fallen-sky-2-exit'),true);
    const out=fs2ReturnLanding(id);
    assert.ok(Math.hypot(out.x-p.x,out.z-p.z)>p.radius);
  });
  test(id+' native geometry, real entry and exit heights, bounds and disposal',()=>{
    const scene=new THREE.Scene();
    assert.equal(scene.children.length,0);
    const d=createFS2NativeDungeon(THREE,scene,id,{createCanvas:canvasStub});
    try{
      assert.equal(scene.children.length,1);
      assert.ok(d.root.children.every(o=>!o.geometry||o.geometry.attributes.position.count>0));
      const floor=d.groundAt(d.entry.x,d.entry.z);
      assert.ok(Number.isFinite(floor)&&floor<d.entry.y);
      assert.ok(d.canExit({...d.exit,y:d.groundAt(d.exit.x,d.exit.z,999)}));
      assert.ok(!d.canExit({...d.entry,y:floor}));
      assert.ok(d.blocked({x:1000,y:0,z:0}));
      d.update(.05);
      if(id===FS2_WATER){
        // the new grotto's counterweight lever (the page's own spot) moves the boulder once
        assert.ok(d.water.geometry.attributes.position.count>0);
        const {lever}=buildWaterGrottoData().secret,at={x:lever.x,y:d.groundAt(lever.x,lever.z,999),z:lever.z};
        assert.equal(d.nearestUse(at),'lever');
        assert.equal(d.interact(at)?.kind,'lever');
        for(let i=0;i<40;i++)d.update(.1);
        assert.notEqual(d.interact(at)?.kind,'lever');
      }
    }finally{d.dispose();}
    assert.equal(scene.children.length,0);
  });
}
test('unplaced Golden Dragon and arbitrary routes cannot load',()=>{
  assert.equal(createFS2NativeDungeon(THREE,new THREE.Scene(),'golden-dragon'),null);
  assert.equal(fs2TravelAllowed(FS2_OVERWORLD,'golden-dragon','fallen-sky-2-capture'),false);
  assert.equal(fs2TravelAllowed(FS2_OVERWORLD,FS2_WATER,'arbitrary'),false);
});

function canvasStub(){
  const canvas={width:1,height:1,style:{}};
  const gradient={addColorStop(){}};
  const ctx={canvas,createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4),width:w,height:h}},getImageData(x,y,w,h){return this.createImageData(w,h)},createLinearGradient(){return gradient},createRadialGradient(){return gradient},measureText(s){return {width:s.length*10}}};
  for(const k of ['fillRect','clearRect','putImageData','strokeRect','beginPath','arc','fill','stroke','moveTo','lineTo','closePath','save','restore','translate','rotate','scale','drawImage','fillText','strokeText','quadraticCurveTo','bezierCurveTo','setTransform','rect','ellipse','clip','setLineDash'])ctx[k]=()=>{};
  canvas.getContext=()=>ctx;
  return canvas;
}

test('native atlas replacement has dry sand sinkhole, water current area, and no dungeon objects',{timeout:120000},()=>{
  const prior=globalThis.document;
  globalThis.document={createElement:canvasStub,createElementNS:canvasStub};
  const scene=new THREE.Scene();
  let atlas;
  try{
    atlas=createFallenSky2Runtime(THREE,scene,{skyLoadRadius:0});
    const sand=FS2_PORTALS[FS2_SAND],wet=FS2_PORTALS[FS2_WATER];
    atlas.updateFocus({x:sand.x,z:sand.z});
    atlas.update(.05);
    assert.ok(atlas.getTerrainHeight(sand.x,sand.z)<atlas.getTerrainHeight(sand.x+16.4,sand.z));
    const ray=new THREE.Raycaster(new THREE.Vector3(sand.x,200,sand.z),new THREE.Vector3(0,-1,0));
    const hits=ray.intersectObjects(atlas.getWalkableSurfaces(),true);
    assert.ok(hits.length);
    assert.ok(Math.abs(hits[0].point.y-atlas.getTerrainHeight(sand.x,sand.z))<.5);
    const water=createWaterSurfaceIndex();
    water.addMesh(atlas.water);
    assert.equal(water.surfaceAt(sand.x,sand.z),null);
    assert.ok(Math.abs(water.surfaceAt(wet.x,wet.z)+.35)<.001);
    assert.ok(Math.abs(water.surfaceAt(wet.returnX,wet.returnZ)+.35)<.001);
    for(const name of ['Sand-Fall Cavern','Whirlpool Grotto','Golden Dragon Sanctum'])assert.equal(atlas.root.getObjectByName(name),undefined);
  }finally{atlas?.dispose();if(prior===undefined)delete globalThis.document;else globalThis.document=prior;}
  assert.equal(scene.children.length,0);
});
