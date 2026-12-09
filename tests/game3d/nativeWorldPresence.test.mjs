import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {connectNativeWorldPresence,FALLEN_SKY_WORLD_ROOM as ROOM,FALLEN_SKY_WORLD_PROTOCOL as V,fetchNativeWorldLobby,FALLEN_SKY_WORLD_ROOMS} from '../../src/components/game3d/network/nativeWorldPresence.mjs';

const source=await readFile(new URL('../../base44/actors/FallenSkyPresence/entry.ts',import.meta.url),'utf8');
const mock=source.replace("import { Actor } from 'base44:runtime/actors';","class Actor { getConnections(){return this.connections;} }");
const {default:Presence}=await import('data:text/javascript;base64,'+Buffer.from(mock).toString('base64'));
function connection(id){return {id,identity:{type:'anonymous',anonymousId:id},messages:[],send(m){this.messages.push(m);},reject(code){this.rejected=code;}};}
const packet=(t,extra={})=>({t,room:ROOM,protocol:V,...extra});
const join=(actor,conn)=>{actor.handleConnect(conn);actor.handleMessage(conn,{t:'hello',v:V});actor.handleMessage(conn,{t:'join',matchId:ROOM});};
const pose=(scene='fallen-sky-world')=>({t:'pose',scene,x:1,y:2,z:3,yaw:0,anim:'idle'});
test('actor admits 500, rejects overflow, filters scenes and ignores forged pose data',()=>{
  const actor=new Presence();
  assert.equal(actor.tickIntervalMs,50);
  const a=connection('a'),b=connection('b'),c=connection('c');
  actor.connections=[a,b,c];for(const conn of actor.connections)join(actor,conn);
  actor.handleMessage(a,{t:'ping',id:7});assert.deepEqual(a.messages.at(-1),{t:'pong',id:7});
  actor.handleMessage(a,pose());actor.handleMessage(b,pose());actor.handleMessage(c,pose('wolfveil:town'));
  actor.handleTick();
  assert.equal(a.messages.at(-1).players.length,1);
  assert.equal(b.messages.at(-1).players.length,1);
  assert.equal(c.messages.at(-1).players.length,0);
  assert.match(a.messages.at(-1).players[0].player_id,/^presence-/);
  actor.handleMessage(b,{...pose(),player_id:'a',x:999});actor.handleTick();
  assert.equal(a.messages.at(-1).players[0].x,1);
  actor.handleMessage(b,{t:'clear'});actor.handleTick();
  assert.equal(a.messages.at(-1).players.length,0);
  for(let i=0;i<497;i++){const conn=connection('extra'+i);actor.connections.push(conn);join(actor,conn);}
  const overflow=connection('overflow');join(actor,overflow);assert.equal(overflow.rejected,4001);
  actor.handleClose(b);actor.connections=actor.connections.filter(x=>x!==b);join(actor,overflow);
  assert.equal(overflow.messages.at(-1).t,'joined');
});
test('native client waits for admission, throttles pose, filters scene and closes',()=>{
  let listener,unsubscribed=false,closed=false,now=0;
  const sent=[],statuses=[],players=[];
  const room={subscribe(fn){listener=fn;return {unsubscribe(){unsubscribed=true;}};},send(m){sent.push(m);},close(){closed=true;}};
  const client=connectNativeWorldPresence({actors:{FallenSkyPresence(id){assert.equal(id,ROOM);return{connect(){return room;}};}},initialScene:'fallen-sky-world',clock:()=>now,onStatus:s=>statuses.push(s),onPlayers:p=>players.push(p)});
  try{
    client.update(pose());assert.equal(sent.length,0);
    listener(packet('actorReady'));listener(packet('welcome'));listener(packet('joined',{count:2,max:500}));sent.length=0;client.update(pose());client.update(pose());
    assert.equal(sent.length,1);now=49;client.update(pose());assert.equal(sent.length,1);
    now=50;client.update({...pose(),combatFacing:1.25});assert.equal(sent.length,2);assert.equal(sent.at(-1).yaw,1.25);
    const remote={player_id:'presence-12345678-1234-1234-1234-123456789012',display_name:'Traveler',x:1,y:2,z:3,yaw:0,anim:'idle',last_update:100};
    listener(packet('presence',{scene:'fallen-sky-world',count:2,max:500,players:[remote]}));assert.equal(players.at(-1).length,1);
    client.setScene('wolfveil:town');assert.equal(sent.at(-1).t,'clear');
    listener(packet('presence',{scene:'fallen-sky-world',count:2,max:500,players:[remote]}));assert.equal(players.at(-1).length,0);
    assert.equal(statuses.at(-1).status,'connected');
  }finally{client.close();}
  assert.ok(closed&&unsubscribed);
});

test('native actor accepts a 20 Hz burst without dropping valid pose updates',()=>{
  const actor=new Presence(),a=connection('a'),b=connection('b');
  actor.connections=[a,b];join(actor,a);join(actor,b);
  actor.handleMessage(a,pose());
  for(let i=0;i<20;i++)actor.handleMessage(b,{...pose(),x:i});
  actor.handleTick();assert.equal(a.messages.at(-1).players[0].x,19);
  assert.equal(b.rejected,undefined);
});

test('proximity filtering uses a 60m enter and 70m exit radius, including vertical distance',()=>{
  const actor=new Presence(),a=connection('a'),b=connection('b'),c=connection('c');
  actor.connections=[a,b,c];for(const conn of actor.connections)join(actor,conn);
  actor.handleMessage(a,{...pose(),x:0,y:0,z:0});
  actor.handleMessage(b,{...pose(),x:60,y:0,z:0});
  actor.handleMessage(c,{...pose(),x:0,y:61,z:0});
  actor.handleTick();assert.equal(a.messages.at(-1).players.length,1);
  actor.handleMessage(b,{...pose(),x:65,y:0,z:0});actor.handleTick();
  assert.equal(a.messages.at(-1).players.length,1);
  actor.handleMessage(b,{...pose(),x:71,y:0,z:0});actor.handleTick();
  assert.equal(a.messages.at(-1).players.length,0);
  actor.handleMessage(b,{...pose(),x:65,y:0,z:0});actor.handleTick();
  assert.equal(a.messages.at(-1).players.length,0);
  actor.handleMessage(b,{...pose(),x:59,y:0,z:0});actor.handleTick();
  assert.equal(a.messages.at(-1).players.length,1);
});
test('500 clustered players receive at most 24 closest remote avatars per snapshot',()=>{
  const actor=new Presence();
  actor.connections=Array.from({length:500},(_,i)=>connection('p'+i));
  actor.connections.forEach((conn,i)=>{
    join(actor,conn);
    actor.handleMessage(conn,{...pose(),x:i/10,y:0,z:0});
  });
  actor.handleTick();
  for(const conn of actor.connections){
    const msg=conn.messages.at(-1);assert.equal(msg.count,500);
    assert.equal(msg.max,500);assert.equal(msg.players.length,24);
  }
  assert.deepEqual(actor.connections[0].messages.at(-1).players.map(p=>p.x),Array.from({length:24},(_,i)=>(i+1)/10));
});

test('two anonymous clients exchange real peer poses and diagnose admission or rendering separately',()=>{
 const actor=new Presence();
 actor.connections=[];
 let now=0;
 function join(id){
   let listener;
   const snapshots=[];
   const conn=connection(id);
   conn.send=m=>listener?.(m);
   const client=connectNativeWorldPresence({
     actors:{FallenSkyPresence:()=>({connect:()=>({
       subscribe(fn){listener=fn;return {unsubscribe(){}};},
       send(m){actor.handleMessage(conn,m);},
       close(){actor.handleClose(conn);},
     })})},
     initialScene:'fallen-sky-world',clock:()=>now,onPlayers:p=>snapshots.push(p),
   });
   actor.connections.push(conn);actor.handleConnect(conn);
   return {client,snapshots};
 }
 const a=join('a'),b=join('b');
 const broken=connectNativeWorldPresence({actors:{},initialScene:'fallen-sky-world'});
 try{
   a.client.update({...pose(),x:1});b.client.update({...pose(),x:4,anim:'run'});
   actor.handleTick();
   assert.equal(a.snapshots.at(-1).length,1);
   assert.equal(b.snapshots.at(-1).length,1);
   assert.equal(a.snapshots.at(-1)[0].x,4);
   assert.equal(b.snapshots.at(-1)[0].x,1);
   assert.notEqual(a.snapshots.at(-1)[0].player_id,b.snapshots.at(-1)[0].player_id);
   assert.equal(a.client.getDiagnostics().nearbyCount,1);
   assert.equal(b.client.getDiagnostics().sentPoses,1);
   b.client.setScene('wolfveil:town');now=50;b.client.update(pose());
   actor.handleTick();
   assert.equal(a.snapshots.at(-1).length,0);
   assert.equal(b.snapshots.at(-1).length,0);
   assert.equal(broken.getDiagnostics().connectionError,'actor-unavailable');
 }finally{a.client.close();b.client.close();broken.close();}
});

test('lost initial welcome recovers after timeout and repeated hello without opening another socket',()=>{
  let listener,tick,now=0,opens=0,cancelled=false;
  const sent=[],statuses=[];
  const client=connectNativeWorldPresence({
    actors:{FallenSkyPresence:()=>({connect(options){
      opens++;assert.match(options.id,/^[a-f0-9-]{36}$/);
      return {subscribe(fn){listener=fn;return {unsubscribe(){}};},
        send(m){sent.push(m);},close(){}};
    }})},
    initialScene:'fallen-sky-world',clock:()=>now,
    schedule(fn){tick=fn;return 1;},cancel(){cancelled=true;},onStatus:s=>statuses.push(s)
  });
  try{
    now=5001;tick();
    assert.equal(statuses.at(-1).status,'error');
    assert.equal(client.getDiagnostics().connectionError,'admission-or-snapshot-timeout');
    assert.deepEqual(sent.at(-1),{t:'hello',v:V});
    now=6001;tick();assert.deepEqual(sent.at(-1),{t:'hello',v:V});
    listener(packet('welcome'));assert.deepEqual(sent.at(-1),{t:'join',matchId:ROOM});
    assert.equal(client.getDiagnostics().admitted,false);
    listener(packet('joined',{count:2,max:500}));
    assert.equal(client.getDiagnostics().connectionError,null);
    assert.equal(client.getDiagnostics().admitted,true);
    client.update(pose());assert.equal(sent.at(-1).t,'pose');
    assert.equal(opens,1);
  }finally{client.close();}
  assert.equal(cancelled,true);
});

test('actor answers retry handshake and sends mutual snapshots without platform ticks',()=>{
  const actor=new Presence(),a=connection('a'),b=connection('b');
  actor.connections=[a,b];join(actor,a);join(actor,b);
  a.messages.length=0;
  actor.handleMessage(a,{t:'hello',v:V});
  assert.deepEqual(a.messages.at(-1),packet('welcome'));
  actor.handleMessage(a,{t:'join',matchId:ROOM});
  assert.deepEqual(a.messages.at(-1),packet('joined',{count:2,max:500}));
  actor.handleMessage(a,pose());
  actor.lastSnapshotAt=Date.now()-101;
  actor.handleMessage(b,{...pose(),x:5});
  assert.equal(a.messages.at(-1).players[0].x,5);
  assert.equal(b.messages.at(-1).players[0].x,1);
  actor.lastSnapshotAt=Date.now()-101;
  actor.handleMessage(b,{t:'ping',id:9});
  assert.equal(a.messages.at(-1).t,'presence');
  assert.deepEqual(b.messages.at(-1),{t:'pong',id:9});
});

test('Duelist-style admission is explicit, exact-room only, and counts joined players only',async()=>{
 const actor=new Presence(),a=connection('a'),b=connection('b');actor.connections=[a,b];
 actor.handleConnect(a);actor.handleConnect(b);
 assert.equal(actor.status().room.players,0);
 actor.handleMessage(a,{t:'join',matchId:ROOM});assert.equal(actor.status().room.players,0);
 actor.handleMessage(a,{t:'hello',v:V});actor.handleMessage(a,{t:'join',matchId:'different-world'});assert.equal(actor.status().room.players,0);
 actor.handleMessage(a,{t:'join',matchId:ROOM});assert.equal(actor.status().room.players,1);
 actor.handleMessage(b,{t:'hello',v:V});actor.handleMessage(b,{t:'join',matchId:ROOM});assert.equal(actor.status().room.players,2);
 const lobby=await fetchNativeWorldLobby({FallenSkyPresence:id=>({status:()=>{assert.equal(id,ROOM);return actor.status();}})});
 assert.equal(lobby.players,2);actor.handleClose(a);assert.equal(actor.status().room.players,1);
 assert.equal(await fetchNativeWorldLobby({FallenSkyPresence:()=>({status:()=>({protocol:V,room:{id:'wrong'}})})}),null);
});

test('three exact rooms expose independent live populations and never exchange poses',async()=>{
  assert.equal(FALLEN_SKY_WORLD_ROOMS.length,3);
  const rooms=new Map(FALLEN_SKY_WORLD_ROOMS.map(id=>{
    const actor=new Presence();actor.instanceId=id;actor.connections=[];return [id,actor];
  }));
  const statusApi={FallenSkyPresence:id=>({status:()=>rooms.get(id).status()})};
  for(const [id,actor] of rooms){
    assert.equal((await fetchNativeWorldLobby(statusApi,id)).players,0);
    const conn=connection(id);actor.connections.push(conn);
    actor.handleConnect(conn);actor.handleMessage(conn,{t:'hello',v:V});
    const wrong=FALLEN_SKY_WORLD_ROOMS.find(other=>other!==id);
    actor.handleMessage(conn,{t:'join',matchId:wrong});
    assert.equal(actor.status().room.players,0);
    actor.handleMessage(conn,{t:'join',matchId:id});
    assert.equal(conn.messages.at(-1).room,id);
    assert.equal(actor.status().room.players,1);
    actor.handleMessage(conn,pose());actor.handleTick();
    assert.deepEqual(conn.messages.at(-1).players,[]);
    assert.equal((await fetchNativeWorldLobby(statusApi,id)).seats,500);
  }
  const invalid=new Presence();invalid.instanceId='unknown-room';invalid.connections=[];
  const rejected=connection('invalid');invalid.handleConnect(rejected);assert.equal(rejected.rejected,4403);
  assert.equal(await fetchNativeWorldLobby(statusApi,'unknown-room'),null);
  assert.throws(()=>connectNativeWorldPresence({actors:statusApi,roomId:'unknown-room'}),RangeError);
});
test('client only admits the exact selected server and rejects foreign acknowledgements',()=>{
  const roomId=FALLEN_SKY_WORLD_ROOMS[2];let listener;const sent=[];
  const client=connectNativeWorldPresence({
    roomId,initialScene:null,actors:{FallenSkyPresence:id=>{
      assert.equal(id,roomId);
      return {status:()=>({protocol:V,room:{id,mode:'world',players:0,seats:500,open:true}}),connect:()=>({
        subscribe(fn){listener=fn;return {unsubscribe(){}};},send(m){sent.push(m);},close(){}
      })};
    }},schedule:()=>1,cancel:()=>{}
  });
  try{
    listener(packet('joined',{count:1,max:500}));assert.equal(client.getDiagnostics().admitted,false);
    listener({t:'welcome',room:roomId,protocol:V});assert.deepEqual(sent.at(-1),{t:'join',matchId:roomId});
    listener({t:'joined',room:roomId,protocol:V,count:1,max:500});assert.equal(client.getDiagnostics().admitted,true);
    const n=sent.length;client.update(pose());assert.equal(sent.length,n);
    client.setScene('fallen-sky-world');client.update(pose());assert.equal(sent.at(-1).t,'pose');
  }finally{client.close();}
});

test('server calendar agrees across independent sessions and lobby instances at identical server time',()=>{
 const a=new Presence(),b=new Presence();b.instanceId=FALLEN_SKY_WORLD_ROOMS[1];
 const c=connection('clock-a'),d=connection('clock-b');
 const now=Date.UTC(2026,11,9,12);
 a.sendEnvironment(c,now);b.sendEnvironment(d,now);
 assert.deepEqual(c.messages[0].environment,d.messages[0].environment);
 assert.equal(c.messages[0].environment.time,12);
 assert.equal(c.messages[0].environment.season,'spring');
 assert.equal(c.messages[0].room,ROOM);
 assert.equal(d.messages[0].room,FALLEN_SKY_WORLD_ROOMS[1]);
 a.sendEnvironment(c,Date.UTC(2026,11,11));
 assert.equal(c.messages.at(-1).environment.season,'summer');
});
test('selected world requires its own calendar before online and loses readiness if calendar stops',()=>{
 let listener,tick,now=0;
 const statuses=[],envs=[],sent=[];
 const client=connectNativeWorldPresence({actors:{FallenSkyPresence:()=>({connect:()=>({subscribe(fn){listener=fn;return{unsubscribe(){}}},send(m){sent.push(m)},close(){}})})},initialScene:'fallen-sky-world',requireEnvironment:true,clock:()=>now,schedule:fn=>{tick=fn;return 1},cancel:()=>{},onStatus:s=>statuses.push(s),onEnvironment:e=>envs.push(e)});
 try{
  listener(packet('joined',{count:1,max:500}));assert.equal(statuses.at(-1).status,'connecting');
  const e={serverMs:123,day:8,time:12,month:3,season:'spring',weather:'clear',lunarDay:15.9};
  listener({...packet('worldEnvironment',{environment:e}),room:FALLEN_SKY_WORLD_ROOMS[1]});
  assert.equal(statuses.at(-1).environmentReady,false);
  listener(packet('worldEnvironment',{environment:e}));
  assert.equal(statuses.at(-1).status,'connected');assert.equal(envs.at(-1).season,'spring');
  now=4000;listener(packet('presence',{scene:'fallen-sky-world',count:1,max:500,players:[]}));
  now=5001;tick();assert.equal(statuses.at(-1).status,'error');assert.equal(envs.at(-1),null);
  assert.equal(client.getDiagnostics().connectionError,'world-environment-timeout');
 }finally{client.close();}
});
