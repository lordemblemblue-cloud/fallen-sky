import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Buffer} from 'node:buffer';
import {URL} from 'node:url';
import {setImmediate as flush} from 'node:timers/promises';
import {connectNativeWorldPresence,FALLEN_SKY_WORLD_ROOM as ROOM,FALLEN_SKY_WORLD_PROTOCOL as V,fetchNativeWorldLobby,watchNativeWorldLobbies,FALLEN_SKY_WORLD_ROOMS} from '../../src/components/game3d/network/nativeWorldPresence.mjs';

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
    listener(packet('actorReady'));listener(packet('welcome'));listener(packet('joined',{count:2,max:500,motionProtocol:1,visualProtocol:1}));sent.length=0;client.update(pose());client.update(pose());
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

test('a delayed first greeting recovers without premature failure or a queue of greetings',()=>{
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
    assert.equal(statuses.at(-1).status,'connecting');
    assert.equal(statuses.at(-1).stage,'retrying');
    assert.equal(client.getDiagnostics().connectionError,null);
    for(now=6001;now<12000;now+=1000)tick();
    assert.deepEqual(sent,[{t:'hello',v:V}]);
    listener(packet('welcome'));listener(packet('welcome'));
    assert.deepEqual(sent.slice(1),[{t:'join',matchId:ROOM}]);
    now+=3000;tick();assert.deepEqual(sent.at(-1),{t:'join',matchId:ROOM});
    assert.equal(sent.length,3);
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
  assert.deepEqual(a.messages.at(-1),packet('joined',{count:2,max:500,motionProtocol:1,visualProtocol:1}));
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

test('one stalled status cannot freeze other counts, overwrite a later refresh or block cleanup',async t=>{
  t.mock.timers.enable({apis:['setTimeout','setInterval']});
  const [a,b,c]=FALLEN_SKY_WORLD_ROOMS;
  const updates=new Map(),calls=new Map();
  let release;
  const actors={FallenSkyPresence:id=>({status(){
    calls.set(id,(calls.get(id)??0)+1);
    const players=id===a?0:id===b?3:500;
    const result={protocol:V,room:{id,players,seats:500,open:players<500,mode:'world'}};
    if(id===b&&calls.get(id)===1)return new Promise(resolve=>{release=()=>resolve(result);});
    if(id===b)result.room.players=4;
    return result;
  }})};
  const stop=watchNativeWorldLobbies(actors,(id,room)=>updates.set(id,room?.players??null));
  try{
    await flush();
    assert.equal(updates.get(a),0);assert.equal(updates.get(c),500);assert.ok(!updates.has(b));
    t.mock.timers.tick(5000);await flush();assert.equal(updates.get(b),null);
    t.mock.timers.tick(1000);await flush();assert.equal(updates.get(b),4);
    release();await flush();assert.equal(updates.get(b),4);
  }finally{stop();}
  t.mock.timers.tick(6000);await flush();assert.deepEqual([...calls.values()],[2,2,2]);
});

function simulatedJoin(roomId=FALLEN_SKY_WORLD_ROOMS[1]){
  const sockets=[],statuses=[],events=[];
  let now=0,tick,cancelled=false;
  const api=route=>({FallenSkyPresence(id){
    assert.equal(id,roomId);
    return {
      status:()=>({protocol:V,room:{id,players:0,seats:500,open:true,mode:'world'}}),
      connect(){
        events.push('open '+route);
        const socket={
          sent:[],closed:false,
          subscribe(fn){this.receive=fn;return{unsubscribe(){}};},
          send(message){this.sent.push(message);},
          close(){this.closed=true;events.push('close '+route);},
        };
        sockets.push(socket);return socket;
      },
    };
  }});
  const client=connectNativeWorldPresence({
    actors:api('direct'),getProxyActors:()=>api('proxy'),roomId,initialScene:'fallen-sky-world',
    requireEnvironment:true,onStatus:s=>statuses.push(s),clock:()=>now,
    schedule:fn=>{tick=fn;return 1;},cancel:()=>{cancelled=true;},
  });
  return {client,sockets,statuses,events,advance(ms){now+=ms;if(!cancelled)tick();},
    send(i,t,extra={}){sockets[i].receive(packet(t,{room:roomId,...extra}));}};
}
const calendar={serverMs:123,day:8,time:12,month:3,season:'spring',weather:'clear',lunarDay:15.9};

test('silent direct host retries the same actor through the SDK proxy with only one socket',()=>{
  const j=simulatedJoin();
  try{
    j.advance(14999);assert.equal(j.sockets.length,1);
    j.advance(1);assert.deepEqual(j.events,['open direct','close direct','open proxy']);
    j.send(0,'worldEnvironment',{environment:calendar});j.send(0,'joined',{count:1,max:500});
    j.send(1,'joined',{room:ROOM,count:2,max:500});
    assert.equal(j.client.getDiagnostics().admitted,false);
    j.send(1,'actorReady');j.send(1,'welcome');
    assert.deepEqual(j.sockets[1].sent,[{t:'hello',v:V},{t:'join',matchId:FALLEN_SKY_WORLD_ROOMS[1]}]);
    j.send(1,'joined',{count:2,max:500});
    assert.equal(j.statuses.at(-1).stage,'syncing');
    j.client.update(pose());assert.equal(j.sockets[1].sent.length,2);
    j.send(1,'worldEnvironment',{environment:calendar});
    assert.equal(j.statuses.at(-1).status,'connected');
    assert.equal(j.statuses.at(-1).count,2);
    assert.equal(j.statuses.some(s=>s.status==='error'),false);
    j.client.update(pose());assert.equal(j.sockets[1].sent.at(-1).t,'pose');
    j.advance(5000);assert.equal(j.statuses.at(-1).status,'error');
    assert.equal(j.client.getDiagnostics().environment,null);
  }finally{j.client.close();}
  assert.deepEqual(j.events,['open direct','close direct','open proxy','close proxy']);
});

test('a responsive actor keeps its route, even when the selected join is delayed',()=>{
  const j=simulatedJoin();
  try{
    j.advance(14000);j.send(0,'actorReady');j.advance(2000);j.send(0,'welcome');
    j.send(0,'worldEnvironment',{environment:calendar});
    j.send(0,'joined',{count:1,max:20});assert.equal(j.client.getDiagnostics().admitted,false);
    j.send(0,'joined',{count:1,max:500});assert.equal(j.statuses.at(-1).status,'connected');
    assert.equal(j.sockets.length,1);
    j.send(0,'actorReady');assert.equal(j.statuses.at(-1).environmentReady,false);
    j.advance(5000);assert.equal(j.statuses.at(-1).status,'error');
    j.send(0,'welcome');j.send(0,'joined',{count:1,max:500});
    assert.equal(j.statuses.at(-1).environmentReady,false);
    j.send(0,'worldEnvironment',{environment:calendar});
    assert.equal(j.statuses.at(-1).status,'connected');
  }finally{j.client.close();}
});

test('server full, cancellation and final timeout release the connection and ignore late replies',()=>{
  for(const end of ['full','cancel','timeout']){
    const j=simulatedJoin();
    if(end==='full')j.send(0,'full');
    if(end==='cancel')j.client.close();
    if(end==='timeout'){j.advance(15000);j.advance(20000);}
    const before=j.statuses.length;
    j.advance(60000);
    for(const [i,socket] of j.sockets.entries()){
      assert.ok(socket.closed);
      j.send(i,'actorReady');j.send(i,'worldEnvironment',{environment:calendar});j.send(i,'joined',{count:1,max:500});
    }
    assert.equal(j.statuses.length,before);
    assert.equal(j.statuses.at(-1).status,end==='full'?'full':end==='timeout'?'error':'connecting');
    assert.equal(j.client.getDiagnostics().admitted,false);
    assert.equal(j.sockets.length,end==='timeout'?2:1);
    j.client.close();
  }
});

test('separate tabs sharing the same browser identity and IP receive independent seats and peer ids',()=>{
 const actor=new Presence(),a=connection('tab-a'),b=connection('tab-b');
 // A shared visitor cookie must not collapse two live sockets into one player.
 a.identity=b.identity={type:'anonymous',anonymousId:'shared-browser'};
 for(const conn of [a,b]){
  for(const name of ['ip','remoteAddress','userAgent','history']){
   Object.defineProperty(conn,name,{get(){throw Error('Presence must not inspect '+name);}});
  }
 }
 actor.connections=[a,b];join(actor,a);join(actor,b);
 assert.equal(actor.status().room.players,2);
 assert.equal(a.rejected,undefined);assert.equal(b.rejected,undefined);
 actor.handleMessage(a,{...pose(),x:1});actor.handleMessage(b,{...pose(),x:4});
 actor.handleTick();
 assert.equal(a.messages.at(-1).players[0].x,4);
 assert.equal(b.messages.at(-1).players[0].x,1);
 assert.notEqual(a.messages.at(-1).players[0].player_id,b.messages.at(-1).players[0].player_id);
 actor.handleClose(a);actor.connections=[b];actor.handleTick();
 assert.equal(actor.status().room.players,1);
 assert.deepEqual(b.messages.at(-1).players,[]);
 assert.equal(b.rejected,undefined);
});
test('independent browser clients request distinct connection ids without sharing storage or history',()=>{
 const ids=[],handles=[];
 const actors={FallenSkyPresence:()=>({connect(options){ids.push(options.id);return {subscribe(){return {unsubscribe(){}};},send(){},close(){}};}})};
 try{
  for(let i=0;i<2;i++)handles.push(connectNativeWorldPresence({actors,initialScene:'fallen-sky-world',schedule:()=>1,cancel:()=>{}}));
  assert.equal(ids.length,2);
  for(const id of ids)assert.match(id,/^[a-f0-9-]{36}$/);
  assert.notEqual(ids[0],ids[1]);
 }finally{handles.forEach(h=>h.close());}
});


test('browser prefers the same-origin proxy and falls back to direct without taking a second simultaneous seat',()=>{
 let tick,now=0,active=0,maxActive=0;
 const opens=[],closed=[],listeners={};
 const api=label=>({FallenSkyPresence:id=>({status:async()=>({protocol:V,room:{id,mode:'world',players:0,seats:500,open:true}}),connect(){
  opens.push(label);active++;maxActive=Math.max(active,maxActive);
  return {subscribe(fn){listeners[label]=fn;return{unsubscribe(){}};},send(){},close(){closed.push(label);active--;}};
 }})});
 const client=connectNativeWorldPresence({actors:api('direct'),getProxyActors:()=>api('proxy'),preferProxy:true,initialScene:'fallen-sky-world',clock:()=>now,schedule:fn=>{tick=fn;return 1;},cancel:()=>{}});
 try{
  assert.deepEqual(opens,['proxy']);
  now=4999;tick();assert.deepEqual(opens,['proxy']);
  now=5000;tick();assert.deepEqual(opens,['proxy','direct']);assert.deepEqual(closed,['proxy']);assert.equal(maxActive,1);
  listeners.direct(packet('actorReady'));listeners.direct(packet('welcome'));listeners.direct(packet('joined',{count:1,max:500}));
  assert.equal(client.getDiagnostics().status,'connected');
  assert.equal(client.getDiagnostics().usingProxy,false);
 }finally{client.close();}
 assert.equal(active,0);
});


test('backgrounded browser pose remains visible while socket is connected, and clears on departure',()=>{
 const actor=new Presence(),a=connection('tab-a'),b=connection('tab-b');actor.connections=[a,b];join(actor,a);join(actor,b);
 actor.handleMessage(a,{...pose(),x:1});actor.handleMessage(b,{...pose(),x:4});
 actor.peers.get(b.id).updated=Date.now()-61000;actor.lastCalendarBroadcast=0;
 actor.handleTick();assert.equal(a.messages.at(-1).players[0].x,4);
 assert.ok(a.messages.some(m=>m.t==='worldEnvironment'));
 actor.handleMessage(b,{t:'clear'});actor.handleTick();assert.equal(a.messages.at(-1).players.length,0);
 actor.handleMessage(b,{...pose(),x:4});actor.handleClose(b);actor.connections=[a];actor.handleTick();assert.equal(a.messages.at(-1).count,1);assert.equal(a.messages.at(-1).players.length,0);
});

test('separate admitted Eve and Adam appearances are relayed without URLs or gameplay authority',()=>{
 const actor=new Presence(),a=connection('eve'),b=connection('adam');actor.connections=[a,b];join(actor,a);join(actor,b);
 actor.handleMessage(a,{t:'appearance',appearance:{body:'eveKnight',skin_tone:'#aabbcc',selected_assets:{hair:'hair_01'},model_url:'https://evil.example/model.glb',accountId:'private',level:999}});
 actor.handleMessage(b,{t:'appearance',appearance:{body:'adam',skin_tone:'#112233',selected_assets:{hair:'https://evil.example/file.glb'}}});
 actor.handleMessage(a,pose());actor.handleMessage(b,{...pose(),x:3});actor.handleTick();
 const eve=b.messages.at(-1).players[0].appearance,adam=a.messages.at(-1).players[0].appearance;
 assert.equal(eve.body,'eveKnight');assert.equal(eve.skin_tone,'#aabbcc');assert.equal(eve.selected_assets.hair,'hair_01');assert.equal(eve.model_url,undefined);assert.equal(eve.accountId,undefined);assert.equal(eve.level,undefined);
 assert.equal(adam.body,'adam');assert.deepEqual(adam.selected_assets,{});
 actor.handleMessage(a,{t:'appearance',appearance:{body:'https://evil.example/file.glb'}});actor.handleTick();assert.equal(b.messages.at(-1).players[0].appearance,undefined);
 actor.handleMessage(b,{t:'clear'});actor.handleMessage(b,pose());actor.handleTick();assert.equal(b.messages.at(-1).players[0].appearance.body,'eveKnight');
});

test('client preserves cosmetic identity on compact pose snapshots and discards it after departure',()=>{
 let listener;const rows=[];const room={subscribe(fn){listener=fn;return{unsubscribe(){}};},send(){},close(){}};
 const client=connectNativeWorldPresence({actors:{FallenSkyPresence(){return{connect(){return room;}};}},initialScene:'fallen-sky-world',onPlayers:p=>rows.push(p)});
 try{
 listener(packet('actorReady'));listener(packet('welcome'));listener(packet('joined',{count:2,max:500}));
 const remote={player_id:'presence-12345678-1234-1234-1234-123456789012',display_name:'Traveler',x:1,y:2,z:3,yaw:0,anim:'idle',last_update:100};
 const send=players=>listener(packet('presence',{scene:'fallen-sky-world',count:2,max:500,players}));
 send([{...remote,appearance:{body:'adam'}}]);assert.equal(rows.at(-1)[0].appearance.body,'adam');
 send([{...remote,x:2}]);assert.equal(rows.at(-1)[0].appearance.body,'adam');
 send([]);send([remote]);assert.equal(rows.at(-1)[0].appearance,undefined);
 }finally{client.close();}
});

test('lobby reports only admitted sockets, guest login capability stays disabled, and the roster removes departures',()=>{
 const actor=new Presence(),a=connection('a'),b=connection('b');
 actor.connections=[a,b];join(actor,a);actor.handleConnect(b);
 assert.equal(actor.status().appearanceProtocol,1);assert.equal(actor.status().accountLoginEnabled,false);
 assert.equal(actor.status().room.roster.length,1);
 assert.equal(actor.status().room.roster[0].stage,'character-selection');
 actor.handleMessage(a,{t:'characterName',name:'Eve Example'});
 actor.handleMessage(a,pose());actor.handleMessage(b,{t:'hello',v:V});actor.handleMessage(b,{t:'join',matchId:ROOM});
 assert.equal(actor.status().room.players,2);
 assert.equal(actor.status().room.roster[0].name,'Eve Example');
 assert.equal(actor.status().room.roster[0].stage,'in-world');
 assert.equal(actor.status().room.roster[0].accountId,undefined);
 actor.handleMessage(a,{t:'characterName',name:'<script>'});assert.equal(actor.status().room.roster[0].name,'Eve Example');
 actor.handleClose(a);assert.equal(actor.status().room.roster.length,1);
});

test('native actor relays validated action phase without adding combat authority',()=>{
 const actor=new Presence(),a=connection('a'),b=connection('b');actor.connections=[a,b];join(actor,a);join(actor,b);
 actor.handleMessage(a,{...pose(),anim:'daggerPackRunLeft',phase:.35,phaseRate:1.7});
 actor.handleMessage(b,{...pose(),x:3});actor.handleTick();
 const peer=b.messages.at(-1).players[0];assert.equal(peer.anim,'daggerPackRunLeft');assert.equal(peer.phase,.35);assert.equal(peer.phaseRate,1.7);
 actor.handleMessage(a,{...pose(),anim:'jumpStart',phase:99,phaseRate:100});actor.handleTick();
 assert.equal(b.messages.at(-1).players[0].phase,undefined);
});

test('remote visual state follows the admitted peer and explicitly clears a dismissed weapon',()=>{
 const actor=new Presence(),a=connection('a'),b=connection('b');actor.connections=[a,b];join(actor,a);join(actor,b);
 actor.handleMessage(a,{...pose(),visual:{weapon:'daggers',enchant:175,halo:160,wing:125,prism:3,ascended:true,cloak:false,nature:'marksman',inventory:{gold:9999}}});
 actor.handleMessage(b,{...pose(),x:4});actor.handleTick();
 let v=b.messages.at(-1).players[0].visual;
 assert.equal(v.weapon,'daggers');assert.equal(v.enchant,175);assert.equal(v.halo,160);assert.equal(v.cloak,false);assert.equal(v.inventory,undefined);
 actor.handleMessage(a,{...pose(),visual:{weapon:'https://evil.example/x.glb',enchant:999,halo:-8,wing:null}});actor.handleTick();
 v=b.messages.at(-1).players[0].visual;assert.equal(v.weapon,null);assert.equal(v.enchant,200);assert.equal(v.halo,0);assert.equal(v.wing,null);
});

test('compact visual snapshots retain cosmetic state until explicit update or departure',()=>{
 let listener;const rows=[],sent=[];const room={subscribe(fn){listener=fn;return{unsubscribe(){}};},send(m){sent.push(m);},close(){}};
 const client=connectNativeWorldPresence({actors:{FallenSkyPresence(){return{connect(){return room;}};}},initialScene:'fallen-sky-world',onPlayers:p=>rows.push(p)});
 try{
 listener(packet('actorReady'));listener(packet('welcome'));listener(packet('joined',{count:2,max:500,motionProtocol:1,visualProtocol:1}));
 client.update({...pose(),visual:{weapon:'daggers',halo:10}});assert.equal(sent.at(-1).visual.weapon,'daggers');
 const peer={player_id:'presence-12345678-1234-1234-1234-123456789012',display_name:'Traveler',x:1,y:2,z:3,yaw:2.4,anim:'idle',last_update:100};
 const send=players=>listener(packet('presence',{scene:'fallen-sky-world',count:2,max:500,players}));
 send([{...peer,visual:{weapon:'ornate_bow',halo:70}}]);assert.equal(rows.at(-1)[0].visual.weapon,'ornate_bow');
 send([{...peer,x:3}]);assert.equal(rows.at(-1)[0].visual.weapon,'ornate_bow');
 send([{...peer,visual:{weapon:null}}]);assert.equal(rows.at(-1)[0].visual.weapon,null);
 send([]);send([peer]);assert.equal(rows.at(-1)[0].visual,undefined);
 }finally{client.close();}
});

test('actor relays independently visible aura and actual sword without granting ascension',()=>{
 const actor=new Presence(),a=connection('a'),b=connection('b');actor.connections=[a,b];join(actor,a);join(actor,b);
 actor.handleMessage(a,{...pose(),visual:{weapon:'fantasy_sword',ascended:false,auraActive:true,auraNature:'marksman',cloak:true}});
 actor.handleMessage(b,{...pose(),x:4});actor.handleTick();
 const effect=b.messages.at(-1).players[0].visual;
 assert.equal(effect.weapon,'fantasy_sword');assert.equal(effect.auraActive,true);
 assert.equal(effect.auraNature,'marksman');assert.equal(effect.ascended,false);assert.equal(effect.cloak,false);
 actor.handleMessage(a,{...pose(),visual:{weapon:null,ascended:false,auraActive:false}});actor.handleTick();
 assert.equal(b.messages.at(-1).players[0].visual.auraActive,false);
});
