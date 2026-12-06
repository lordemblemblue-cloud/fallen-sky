import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {URL} from 'node:url';
import * as THREE from 'three';
import {atlasCanvasDocument} from './game3d/worlds/fallenSkyAtlas/canvasStub.mjs';
import {RAIDS,RAID_ABYSSAL,RAID_GOLDEN_DRAGON,RAID_TRAVEL_SOURCES,isLocalDungeonRegion,isRaidRegion,raidInfo,
  raidReturnLanding,raidTravelAllowed} from '../src/components/game3d/worlds/raids/raidRegions.mjs';
import {createRaidDungeon} from '../src/components/game3d/worlds/raids/raidDungeons.mjs';
import {ABYSSAL_SCALE} from '../src/components/game3d/worlds/raids/abyssalDungeon.mjs';
import {brickWallShellQuads,concatGeometries,createRaidCollisionShell} from '../src/components/game3d/worlds/raids/raidSceneKit.mjs';
import {FS2_OVERWORLD,FS2_SAND,FS2_WATER} from '../src/components/game3d/worlds/fallenSky2/vortexTravel.mjs';

// The owner's two boss raids (2026-12-05: "something you teleport to that can be accessed from the menu"):
// the Golden Dragon Sanctum and the Greco-Roman Abyssal Dungeon, as their own local regions.
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const ray=new THREE.Raycaster();
const hitDistance=(object,origin,dir)=>{ray.set(new THREE.Vector3(...origin),new THREE.Vector3(...dir).normalize());ray.far=500;
  return ray.intersectObject(object,true)[0]?.distance??null;};
// Walk a polyline as the game's movement does: half-metre steps, refusing no floor, a floor 1.45 m up, or a blocker.
const walk=(d,start,path)=>{
  let p={x:start[0],z:start[1],y:d.groundAt(start[0],start[1],start[2]??999)};
  for(const [tx,tz] of path){
    for(let guard=0;guard<4000;guard++){
      const dx=tx-p.x,dz=tz-p.z,dist=Math.hypot(dx,dz);
      if(dist<.3)break;
      const nx=p.x+dx/dist*Math.min(.5,dist),nz=p.z+dz/dist*Math.min(.5,dist),g=d.groundAt(nx,nz,p.y);
      if(g===null||g>p.y+1.45||d.blocked({x:nx,y:g,z:nz},.55))return {ok:false,at:p};
      p={x:nx,z:nz,y:g};
    }
  }
  return {ok:true,at:p};
};
const withCanvas=fn=>{
  const prior=globalThis.document;globalThis.document=atlasCanvasDocument;
  try{return fn();}finally{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;}
};

test('the two menu raids are their own local regions, listed for the menu',()=>{
  assert.equal(FS2_OVERWORLD,'fallen-sky-world');
  assert.deepEqual(RAIDS.map(r=>r.id),[RAID_GOLDEN_DRAGON,RAID_ABYSSAL]);
  for(const raid of RAIDS){
    assert.ok(raid.title&&raid.subtitle&&raid.description);
    assert.equal(isRaidRegion(raid.id),true);
    assert.equal(raidInfo(raid.id),raid);
    assert.equal(isLocalDungeonRegion(raid.id),true);
  }
  for(const id of [FS2_SAND,FS2_WATER])assert.equal(isLocalDungeonRegion(id),true);
  for(const id of [FS2_OVERWORLD,'wolfveil',FS2_SAND,null])assert.equal(isRaidRegion(id),false);
  assert.equal(isLocalDungeonRegion(FS2_OVERWORLD),false);
  assert.equal(createRaidDungeon(THREE,new THREE.Scene(),'golden-dragon'),null);
});

test('raid travel: in only from the Fallen Sky world by the menu; out by the menu, its exit or falling',()=>{
  const {menu,exit}=RAID_TRAVEL_SOURCES;
  for(const raid of [RAID_GOLDEN_DRAGON,RAID_ABYSSAL]){
    assert.equal(raidTravelAllowed(FS2_OVERWORLD,raid,menu),true);
    for(const source of [menu,exit,'death-respawn'])assert.equal(raidTravelAllowed(raid,FS2_OVERWORLD,source),true);
    assert.equal(raidTravelAllowed(FS2_OVERWORLD,raid,'fallen-sky-2-capture'),false);
    assert.equal(raidTravelAllowed(FS2_OVERWORLD,raid,'arbitrary'),false);
    assert.equal(raidTravelAllowed(FS2_SAND,raid,menu),false);
    assert.equal(raidTravelAllowed('wolfveil',raid,menu),false);
    assert.equal(raidTravelAllowed(raid,'wolfveil',menu),false);
    assert.equal(raidTravelAllowed(raid,FS2_WATER,menu),false);
  }
  assert.equal(raidTravelAllowed(RAID_GOLDEN_DRAGON,RAID_ABYSSAL,menu),false);
  assert.deepEqual(raidReturnLanding({x:1,y:2,z:3}),{x:1,y:2,z:3,yaw:0,exit:'raid-return'});
  assert.equal(raidReturnLanding({x:1,y:2,z:3,yaw:.5}).yaw,.5);
  assert.equal(raidReturnLanding(null),null);
  assert.equal(raidReturnLanding({x:Number.NaN,y:0,z:0}),null);
});

test('the raid kit: walls open at their doors, the shell is invisible and met from either side',()=>{
  const wall={axis:'z',fixedCoord:-2.42,normalDir:1,spanMin:-12,spanMax:12,wallHeight:3.9};
  const doorway=brickWallShellQuads({...wall,openings:[{min:2.55,max:6.25,maxY:3.95}]});
  assert.equal(doorway.length,2); // no lintel above a full-height opening
  assert.ok(doorway.every(q=>Math.abs(q.x0+2.27)<1e-9&&q.y1===3.9));
  assert.deepEqual(doorway.map(q=>[q.z0,q.z1]),[[-12,2.55],[6.25,12]]);
  const lowDoor=brickWallShellQuads({...wall,openings:[{min:-2.28,max:.58,maxY:3.38}]});
  assert.equal(lowDoor.length,3);
  assert.deepEqual([lowDoor[2].y0,lowDoor[2].y1],[3.38,3.9]); // the lintel over the secret door
  const shell=createRaidCollisionShell(THREE,{
    floors:[{minX:0,maxX:4,minZ:0,maxZ:4,getY:()=>1},{minX:4,maxX:8,minZ:0,maxZ:4,getY:x=>(x-4)*.5}],
    walls:[{x0:0,z0:5,x1:8,z1:5,y0:0,y1:3}],ceilings:[{minX:0,maxX:8,minZ:0,maxZ:5,y:4}],
  });
  try{
    assert.equal(shell.ground.userData.walkableSurfaces.length,1);
    assert.equal(shell.ground.children[0].material.visible,false);
    assert.ok(Math.abs(hitDistance(shell.ground,[2,10,2],[0,-1,0])-9)<1e-4);
    assert.ok(Math.abs(hitDistance(shell.ground,[7,10,2],[0,-1,0])-8.5)<1e-3); // the slope followed
    assert.ok(Math.abs(hitDistance(shell.roof,[2,1.5,2],[0,0,1])-3)<1e-4);
    assert.ok(Math.abs(hitDistance(shell.roof,[2,1.5,8],[0,0,-1])-3)<1e-4); // the back of the wall too
    assert.ok(Math.abs(hitDistance(shell.roof,[2,1.5,2],[0,1,0])-2.5)<1e-4);
  }finally{shell.dispose();}
  const a=new THREE.BoxGeometry(1,1,1).toNonIndexed(),b=new THREE.PlaneGeometry(1,1).toNonIndexed();
  assert.equal(concatGeometries(THREE,[a,b]).attributes.position.count,a.attributes.position.count+b.attributes.position.count);
});

test('the Golden Dragon Sanctum: the cave to the dragon\'s exit, walls that hold, the vault behind its door',{timeout:240000},()=>withCanvas(()=>{
  const scene=new THREE.Scene();
  const d=createRaidDungeon(THREE,scene,RAID_GOLDEN_DRAGON);
  try{
    assert.equal(scene.children.length,1);
    const start=d.groundAt(d.entry.x,d.entry.z,d.entry.y);
    assert.ok(Math.abs(start-3.64)<1e-6&&d.entry.y>start);
    assert.equal(d.entry.orbitYaw,Math.PI); // facing down the cave (orbit yaw 0 faces -Z)
    assert.equal(d.blocked({x:d.entry.x,y:start,z:d.entry.z}),false);
    // thousands of bricks become a few hundred meshes; the page's lights a pool of ten
    assert.ok(d.stats.mergedFrom>10000&&d.stats.mergedMeshes<400,JSON.stringify(d.stats));
    let pointLights=0;d.root.traverse(o=>{if(o.isPointLight)pointLights++;});
    assert.equal(pointLights,10);
    // Hallway A and the secret vault meet along the vault's wall: the wall holds, the door is the way in
    assert.equal(d.blocked({x:1.8,y:0,z:4}),true);
    assert.equal(d.blocked({x:1.0,y:0,z:4}),false);
    assert.equal(walk(d,[0,4,0],[[8,4]]).ok,false);
    assert.equal(walk(d,[0,-.85,0],[[8.5,-.85]]).ok,false);
    assert.equal(d.nearestUse({x:1.8,y:0,z:-.85}),'Open Concealed Stone Door');
    assert.equal(d.interact({x:1.8,y:0,z:-.85}).kind,'door');
    for(let i=0;i<60;i++)d.update(.05,new THREE.Vector3(0,0,-.85));
    assert.ok(walk(d,[0,-.85,0],[[8.5,-.85]]).ok);
    assert.equal(d.interact({x:12.7,y:0,z:-.85}).kind,'vault_chest');
    // the whole way, cave to the resting platform's exit
    const route=walk(d,[d.entry.x,d.entry.z,d.entry.y],[[2.4,-24],[2.4,-21.8],[-2.4,-20.4],[-2.4,-16],[0,-12],[0,-.85],
      [0,12],[0,26],[0,28.42],[26,28.42],[26,39.5],[10,39.5],[10,46],[0,56],[0,82],[0,106],[0,119],[0,152],[0,203],[0,210],[0,225],[0,235.5]]);
    assert.ok(route.ok,JSON.stringify(route.at));
    assert.equal(d.canExit(route.at),true);
    assert.equal(d.canExit({x:d.entry.x,y:start,z:d.entry.z}),false);
    assert.equal(d.zoneName(0,152,0),'10. Golden Dragon Sanctum');
    assert.equal(d.nearestUse({x:0,y:0,z:111}),'Attune Safe Checkpoint Seal');
    // the invisible shell: Hallway A's ceiling and wall, the floor under the platform
    assert.ok(Math.abs(hitDistance(d.roof,[0,1.7,0],[0,1,0])-1.94)<.01);
    assert.ok(Math.abs(hitDistance(d.roof,[0,1.7,0],[-1,0,0])-2.27)<.01);
    assert.ok(Math.abs(hitDistance(d.ground,[0,20,220],[0,-1,0])-16.4)<.01);
    assert.ok(d.look.fog.density>0&&Number.isInteger(d.look.background));
  }finally{d.dispose();}
  assert.equal(scene.children.length,0);
}));

test('the Abyssal Dungeon at human scale: shut doors and hidden walls block, the causeway keeps to its bridge',{timeout:120000},()=>withCanvas(()=>{
  assert.equal(ABYSSAL_SCALE,.2);
  const scene=new THREE.Scene();
  const d=createRaidDungeon(THREE,scene,RAID_ABYSSAL);
  try{
    assert.deepEqual([d.entry.x,d.entry.z,d.entry.orbitYaw],[0,-78,Math.PI]); // the page's walk start, x 0.2
    assert.equal(d.groundAt(0,-78,0),0);
    assert.ok(Math.abs(d.groundAt(0,88,0)+4)<1e-6); // halfway down the Grand Hall's staircase
    assert.equal(d.groundAt(40,112,-8),-8); // the causeway
    assert.equal(d.groundAt(40,105,-8),null); // the chasm beside it is not floor
    assert.ok(Math.abs(d.groundAt(175,180,-15)+15.4)<1e-6); // the cistern's canal, waded at its bed
    assert.equal(d.groundAt(168,180,-15),-15); // its raised walkway
    assert.ok(walk(d,[0,-78,0],[[8,-60],[8,40],[0,60],[0,95],[0,110]]).ok); // down to the Sunken Basement
    assert.equal(walk(d,[40,112,-8],[[40,104]]).ok,false); // the balustrade
    assert.equal(walk(d,[0,112,-8],[[20,112]]).ok,false); // the Labyrinth Gate, shut
    assert.equal(d.nearestUse({x:6,y:-8,z:112}),'Open Labyrinth Gate');
    assert.equal(d.interact({x:6,y:-8,z:112}).kind,'door');
    for(let i=0;i<60;i++)d.update(.05,new THREE.Vector3(6,-8,112));
    assert.ok(walk(d,[6,112,-8],[[20,112],[64,112],[130,112],[138,112],[139.5,108],[154,108]]).ok); // to the Rotunda
    assert.equal(d.zoneName(154,108),'Four-Way Rotunda Hub');
    assert.equal(walk(d,[154,88,-8],[[154,78],[162,78]]).ok,false); // the kintsugi wall, hidden and shut
    const secret=d.interact({x:155,y:-8,z:78});
    assert.equal(secret.kind,'secret');assert.match(secret.message,/1\/2 found/);
    for(let i=0;i<60;i++)d.update(.05,new THREE.Vector3(155,-8,78));
    assert.ok(walk(d,[155,78,-8],[[162,78],[166,78],[166,74],[170,70],[182,70]]).ok); // into the Rare Equipment Vault
    const relic=d.interact({x:176,y:-8,z:60});
    assert.equal(relic.kind,'relic');assert.match(relic.message,/^Aegis of the Eclipse/);
    assert.equal(d.canExit({x:0,y:0,z:-78}),false);assert.equal(d.nearExit({x:0,y:0,z:-78}),false);
    // the exit door at the far end (owner 2026-12-06): in the boss arena's north wall, walked into or used with E
    assert.ok(d.exit&&d.exitDoor,'an exit door');assert.equal(d.zoneName(d.exit.x,d.exit.z-2),'Open Boss Arena');
    assert.ok(walk(d,[99.5,179,-8],[[99.5,200],[99.5,d.exitDoor.front.z]]).ok,'walked from the arena to the door');
    assert.equal(d.canExit({x:99.5,y:-8,z:d.exitDoor.front.z}),true);
    assert.equal(d.nearExit({x:99.5,y:-8,z:d.exitDoor.front.z-2}),true);
    assert.equal(d.canExit({x:99.5,y:-8,z:200}),false);
    assert.ok(Math.abs(hitDistance(d.roof,[0,-6.3,112],[0,1,0])-7.3)<.01); // the basement's roof
    assert.ok(Math.abs(d.look.fog.density-.00058/.2)<1e-12);
  }finally{d.dispose();}
  assert.equal(scene.children.length,0);
}));

test('the menu, the travel handler and the world mount wire the raids in, line endings kept',()=>{
  const menu=read('src/components/game3d/PauseMenu.jsx');
  const view=read('src/pages/GameView.jsx');
  const world=read('src/components/game3d/GameWorld3D.jsx');
  for(const [name,source] of [['PauseMenu',menu],['GameView',view],['GameWorld3D',world]])
    assert.equal((source.match(/\r\n/g)||[]).length,(source.match(/\n/g)||[]).length,name+' stays CRLF');
  assert.match(menu,/\{id:'raids',label:'Raids',hotkey:null,icon:Swords\}/);
  assert.match(menu,/raids=\[\],currentRaid=null,onRaidTravel,onLeaveRaid/);
  assert.match(menu,/onRaidTravel\?\.\(raid\.id\)/);
  assert.match(menu,/<span>Leave raid<\/span>/);
  assert.match(menu,/launcherGroup!=='raids'&&<section className="axe3d-pause__launcher-detail"/);
  assert.match(view,/const raidTravel=raidTravelAllowed\(worldRegion,target,detail\.source\);/);
  assert.match(view,/raidOriginRef\.current=at&&\[at\.x,at\.y,at\.z\]\.every\(Number\.isFinite\)/);
  assert.match(view,/setPortalLanding\(raidReturnLanding\(raidOriginRef\.current\)\)/);
  assert.match(view,/raids=\{worldRegion===FALLEN_SKY_PLAY_REGION\|\|isRaidRegion\(worldRegion\)\?RAIDS:\[\]\}/);
  assert.match(view,/!isLocalDungeonRegion\(worldRegion\)&&<MultiplayerSystem/);
  assert.doesNotMatch(view,/!isFS2Dungeon\(worldRegion\)&&</);
  assert.match(view,/fs2ReturnLanding\(worldRegion,\{atlas:isOwnerAtlasMapEnabled\(\)\}\)/);
  assert.match(world,/raidRegion\?createRaidDungeon\(THREE,scene,region\):createFS2NativeDungeon\(THREE,scene,region\)/);
  assert.match(world,/scene\.fog=new THREE\.FogExp2\(fs2Dungeon\.look\.fog\.color,fs2Dungeon\.look\.fog\.density\)/);
  assert.match(world,/source:raidRegion\?RAID_TRAVEL_SOURCES\.exit:'fallen-sky-2-exit'/);
  assert.equal((world.match(/fs2Dungeon\?\.update\(delta,modelRef\.current\?\.position\);/g)||[]).length,2);
  assert.match(world,/Number\.isFinite\(fs2Dungeon\.entry\.orbitYaw\)/);
  assert.match(world,/\.\.\.\(fs2ReturnLanding\(region\)\|\|\{x:0,z:0\}\)/);
});
