// Base44's native Actors SDK owns the WebSocket, auth and reconnects.
// The only payload is cosmetic pose; no account, combat or quest authority.
export const FALLEN_SKY_WORLD_ROOM='fallen-sky-world-p1-r1';
export const FALLEN_SKY_WORLD_PROTOCOL=1;
export const FALLEN_SKY_WORLD_ROOMS=Object.freeze([FALLEN_SKY_WORLD_ROOM,'fallen-sky-world-p1-r2','fallen-sky-world-p1-r3']);
export const FALLEN_SKY_WORLD_CAPACITY=500;
// Like Duelist's actorLobby: a callable status check does not consume a player seat.
export async function fetchNativeWorldLobby(actors,roomId=FALLEN_SKY_WORLD_ROOM){
 if(!FALLEN_SKY_WORLD_ROOMS.includes(roomId))return null;
 try{const result=await actors.FallenSkyPresence(roomId).status({});const r=result?.room;
  return result.protocol===FALLEN_SKY_WORLD_PROTOCOL&&r?.id===roomId&&r.mode==='world'&&r.seats===500&&Number.isSafeInteger(r.players)&&r.players>=0&&r.players<=r.seats&&typeof r.open==='boolean'?r:null;
 }catch{return null;}
}
export function connectNativeWorldPresence({actors,initialScene,roomId=FALLEN_SKY_WORLD_ROOM,onStatus=()=>{},onPlayers=()=>{},onEnvironment=()=>{},requireEnvironment=false,clock=Date.now,schedule=(fn,ms)=>globalThis.setInterval(fn,ms),cancel=id=>globalThis.clearInterval(id)}) {
  if(!FALLEN_SKY_WORLD_ROOMS.includes(roomId))throw new RangeError('Unknown Fallen Sky room');
  let scene=initialScene,closed=false,admitted=false,lastSent=-Infinity,lastHeard=clock();
  let room,sub,timer,full=false,handshake='ready',lobbyReachable=null,roundTripMs=null,pingId=0,pingSent=null;
  let lastStatus='',lastCount=null,lastReportedRtt=null,lastMax=500,reportedMax=null,reportedEnvironmentReady=null;
  let environment=null,lastEnvAt=null,joinedAt=null,receivedSnapshots=0,sentPoses=0,nearbyCount=0,lastServerScene=null,sendErrors=0,connectionError=null;
  const report=(status,count=null)=>{
    const environmentReady=admitted&&!!environment;
    if(requireEnvironment&&status==='connected'&&!environmentReady)status='connecting';
    if(status===lastStatus&&count===lastCount&&roundTripMs===lastReportedRtt&&lastMax===reportedMax&&reportedEnvironmentReady===environmentReady)return;
    lastStatus=status;lastCount=count;lastReportedRtt=roundTripMs;reportedMax=lastMax;reportedEnvironmentReady=environmentReady;
    onStatus({status,count,max:lastMax,roundTripMs,environmentReady});
  };
  const clear=()=>{nearbyCount=0;onPlayers([]);};
  const clearEnvironment=()=>{environment=null;lastEnvAt=null;joinedAt=null;onEnvironment(null);};
  const validCounts=m=>Number.isSafeInteger(m.max)&&(m.max===20||m.max===500)&&Number.isSafeInteger(m.count)&&m.count>=1&&m.count<=m.max;
  const validPlayer=p=>p&&typeof p.player_id==='string'&&/^presence-[a-f0-9-]{36}$/.test(p.player_id)&&
    typeof p.display_name==='string'&&p.display_name.length<=32&&[p.x,p.y,p.z,p.yaw,p.last_update].every(Number.isFinite)&&
    Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=10000&&typeof p.anim==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(p.anim);
  const sendHello=()=>{try{room.send({t:'hello',v:FALLEN_SKY_WORLD_PROTOCOL});}catch{sendErrors++;}};
  const sendJoin=()=>{try{room.send({t:'join',matchId:roomId});}catch{sendErrors++;}};
  const validRoom=m=>m.room===roomId&&m.protocol===FALLEN_SKY_WORLD_PROTOCOL;
  report('connecting');
  try {
    if(typeof actors?.FallenSkyPresence!=='function')throw new Error('FallenSkyPresence actor unavailable');
    // A unique connection ID per live guest session; SDK retains it on reconnect.
    room=actors.FallenSkyPresence(roomId).connect({id:globalThis.crypto.randomUUID()});
    void fetchNativeWorldLobby(actors,roomId).then(value=>{if(!closed)lobbyReachable=!!value;});
    sub=room.subscribe(m=>{
      if(closed||!m||typeof m!=='object')return;
      if(m.t==='actorReady'&&validRoom(m)){clearEnvironment();full=false;admitted=false;handshake='hello';lastHeard=clock();clear();report('connecting');sendHello();return;}
      if(m.t==='welcome'&&validRoom(m)){handshake='join';lastHeard=clock();sendJoin();return;}
      if(m.t==='full'&&validRoom(m)){clearEnvironment();full=true;admitted=false;clear();report('full');return;}
      if(m.t==='worldEnvironment'&&validRoom(m)){
        const e=m.environment;
        if(!e||!Number.isFinite(e.serverMs)||!Number.isSafeInteger(e.day)||e.day<0||!Number.isFinite(e.time)||e.time<0||e.time>=24||![0,3,6,9].includes(e.month)||!['winter','spring','summer','autumn'].includes(e.season)||!['clear','cloudy','rain','snow'].includes(e.weather)||!Number.isFinite(e.lunarDay)||e.lunarDay<0)return;
        if(environment&&e.serverMs<environment.serverMs)return;
        lastEnvAt=clock();environment={serverMs:e.serverMs,day:e.day,time:e.time,month:e.month,season:e.season,weather:e.weather,lunarDay:e.lunarDay,roomId};
        if(admitted){onEnvironment(environment);report('connected',lastCount);}return;
      }
      if(m.t==='pong'&&admitted&&pingSent&&m.id===pingSent.id){
        const sample=Math.max(0,clock()-pingSent.at);pingSent=null;
        roundTripMs=Math.round(roundTripMs===null?sample:roundTripMs*.75+sample*.25);
        report('connected',lastCount);return;
      }
      if(!validRoom(m)||!validCounts(m))return;
      lastMax=m.max;
      if(m.t==='joined'){handshake='joined';full=false;admitted=true;joinedAt=clock();lastSent=-Infinity;lastHeard=clock();pingSent=null;roundTripMs=null;connectionError=null;onEnvironment(environment);report('connected',m.count);return;}
      if(!admitted||m.t!=='presence'||!Array.isArray(m.players)||m.players.length>Math.min(m.count-1,24)||!m.players.every(validPlayer))return;
      if(new Set(m.players.map(p=>p.player_id)).size!==m.players.length)return;
      // Only explicit joined acknowledgement grants a seat; snapshots refresh it.
      full=false;admitted=true;lastHeard=clock();connectionError=null;report('connected',m.count);
      receivedSnapshots++;lastServerScene=m.scene;
      if(m.scene!==scene){clear();return;}
      nearbyCount=m.players.length;
      onPlayers(m.players.map(({player_id,display_name,x,y,z,yaw,anim,last_update})=>({player_id,display_name,x,y,z,yaw,anim,last_update})));
    });
    timer=schedule(()=>{
      if(closed||full)return;
      const now=clock();
      if(requireEnvironment&&admitted&&now-(lastEnvAt??joinedAt??now)>=5000){admitted=false;clear();clearEnvironment();roundTripMs=null;pingSent=null;connectionError='world-environment-timeout';handshake='hello';report('error');}
      if(now-lastHeard>=5000){
        if(admitted){admitted=false;clear();clearEnvironment();}roundTripMs=null;pingSent=null;
        connectionError='admission-or-snapshot-timeout';handshake='hello';report('error');
      }
      // A welcome may be lost before subscription or during a reconnect.
      // Retry the application handshake on the same SDK connection, even after timeout.
      if(!admitted){if(handshake==='join')sendJoin();else sendHello();return;}
      if(admitted&&(!pingSent||now-pingSent.at>=3000)){
        pingSent={id:++pingId,at:now};try{room.send({t:'ping',id:pingId});}catch{pingSent=null;}
      }
    },1000);
  } catch(error) {connectionError=error?.message==='FallenSkyPresence actor unavailable'?'actor-unavailable':'connect-or-subscribe-failed';report('error');try{room?.close();}catch{}}
  return {
    getDiagnostics(){return {transport:'base44-actor',room:roomId,protocol:FALLEN_SKY_WORLD_PROTOCOL,handshake,lobbyReachable,status:lastStatus,admitted,scene,serverScene:lastServerScene,onlineCount:lastCount,nearbyCount,sentPoses,receivedSnapshots,sendErrors,connectionError,roundTripMs,environment};},
    setScene(next){if(next===scene)return;scene=next;lastSent=-Infinity;clear();if(admitted)try{room.send({t:'clear'});}catch{}},
    update(pose){
      if(closed||!admitted||!scene||!pose)return;
      const now=clock();if(now-lastSent<50)return;
      const {x,y,z}=pose;
      const yaw=Number.isFinite(pose.combatFacing)?pose.combatFacing:pose.yaw;
      if(![x,y,z,yaw].every(Number.isFinite))return;
      const anim=typeof pose.anim==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(pose.anim)?pose.anim:'idle';
      try{room.send({t:'pose',scene,x,y,z,yaw,anim});lastSent=now;sentPoses++;}catch{sendErrors++;}
    },
    close(){closed=true;admitted=false;clearEnvironment();if(timer!==undefined)cancel(timer);try{sub?.unsubscribe();}catch{}try{room?.close();}catch{}clear();}
  };
}
