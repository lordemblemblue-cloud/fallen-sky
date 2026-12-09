// The Base44 SDK owns the WebSocket and credentials. Presence grants no account,
// inventory, combat or quest authority.
import {sanitizeRemoteVisual} from './remoteVisualState.mjs';
import {sanitizeRemoteAppearance} from './remoteAppearance.mjs';
export const FALLEN_SKY_WORLD_ROOM='fallen-sky-world-p1-r1';
export const FALLEN_SKY_WORLD_PROTOCOL=1;
export const FALLEN_SKY_WORLD_ROOMS=Object.freeze([FALLEN_SKY_WORLD_ROOM,'fallen-sky-world-p1-r2','fallen-sky-world-p1-r3']);
export const FALLEN_SKY_WORLD_CAPACITY=500;

// A status call never reserves a seat. It must not hold up the other rooms.
export async function fetchNativeWorldLobby(actors,roomId=FALLEN_SKY_WORLD_ROOM){
  if(!FALLEN_SKY_WORLD_ROOMS.includes(roomId))return null;
  let timer;
  try {
    const result=await Promise.race([
      actors.FallenSkyPresence(roomId).status({}),
      new Promise(resolve=>{timer=globalThis.setTimeout(()=>resolve(null),5000);}),
    ]);
    const r=result?.room;
    return result?.protocol===FALLEN_SKY_WORLD_PROTOCOL && r?.id===roomId && r.mode==='world' &&
      r.seats===FALLEN_SKY_WORLD_CAPACITY && Number.isSafeInteger(r.players) &&
      r.players>=0 && r.players<=r.seats && typeof r.open==='boolean' ? r : null;
  }catch{return null;}
  finally{globalThis.clearTimeout(timer);}
}

export function watchNativeWorldLobbies(actors,onRoom){
  let cancelled=false;
  const refresh=()=>{
    for(const id of FALLEN_SKY_WORLD_ROOMS){
      void fetchNativeWorldLobby(actors,id).then(room=>{if(!cancelled)onRoom(id,room);});
    }
  };
  refresh();
  const timer=globalThis.setInterval(refresh,6000);
  return ()=>{cancelled=true;globalThis.clearInterval(timer);};
}

// The SDK's first socket attempt can itself take four seconds plus token and
// retry time. Keep that separate from the short watchdog for a live session.
const JOIN_TIMEOUT_MS=35000, PROXY_AFTER_MS=15000, LIVE_TIMEOUT_MS=5000;
const validCounts=m=>m.max===FALLEN_SKY_WORLD_CAPACITY && Number.isSafeInteger(m.count) && m.count>=1 && m.count<=m.max;
const validPlayer=p=>p&&typeof p.player_id==='string'&&/^presence-[a-f0-9-]{36}$/.test(p.player_id)&&
  typeof p.display_name==='string'&&p.display_name.length<=32&&[p.x,p.y,p.z,p.yaw,p.last_update].every(Number.isFinite)&&
  Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=10000&&typeof p.anim==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(p.anim);
function validEnvironment(e){
  return e && Number.isFinite(e.serverMs) && Number.isSafeInteger(e.day) && e.day>=0 &&
    Number.isFinite(e.time) && e.time>=0 && e.time<24 && [0,3,6,9].includes(e.month) &&
    ['winter','spring','summer','autumn'].includes(e.season) &&
    ['clear','cloudy','rain','snow'].includes(e.weather) && Number.isFinite(e.lunarDay) && e.lunarDay>=0;
}

export function connectNativeWorldPresence({
  actors,getProxyActors,preferProxy=false,initialScene,roomId=FALLEN_SKY_WORLD_ROOM,
  onStatus=()=>{},onPlayers=()=>{},onEnvironment=()=>{},requireEnvironment=false,
  clock=Date.now,schedule=(fn,ms)=>globalThis.setInterval(fn,ms),cancel=id=>globalThis.clearInterval(id),
}){
  if(!FALLEN_SKY_WORLD_ROOMS.includes(roomId))throw new RangeError('Unknown Fallen Sky room');
  let scene=initialScene,closed=false,admitted=false,lastSent=-Infinity,lastHeard=clock();
  let room,sub,timer,handshake='ready',lobbyReachable=null,roundTripMs=null,pingId=0,pingSent=null;
  let lastStatus='',lastCount=null,lastReportedRtt=null,lastStage=null;
  let environment=null,lastEnvAt=null,joinedAt=null,receivedSnapshots=0,sentPoses=0,nearbyCount=0,lastServerScene=null,sendErrors=0,connectionError=null;
  let motionProtocol=0,visualProtocol=0;
  let appearanceKey='',appearanceSentAt=-Infinity,lastAppearanceInput=null,characterName='',nameSentAt=-Infinity;
  let attemptAt=lastHeard,lastRequestAt=attemptAt,probed=false,usingProxy=!!(preferProxy&&getProxyActors),triedAlternate=false,wasOnline=false;

  const report=(status,count=null)=>{
    const environmentReady=admitted&&!!environment;
    if(requireEnvironment&&status==='connected'&&!environmentReady)status='connecting';
    if(status==='connected')wasOnline=true;
    const stage=status!=='connecting'?status:admitted?'syncing':handshake!=='ready'?'joining':
      triedAlternate||clock()-attemptAt>=LIVE_TIMEOUT_MS?'retrying':'opening';
    if(status===lastStatus&&count===lastCount&&roundTripMs===lastReportedRtt&&stage===lastStage)return;
    lastStatus=status;lastCount=count;lastReportedRtt=roundTripMs;lastStage=stage;
    onStatus({status,stage,count,max:FALLEN_SKY_WORLD_CAPACITY,roundTripMs,environmentReady});
  };
  const knownAppearance=new Map(),knownVisual=new Map();
  const clear=()=>{nearbyCount=0;knownAppearance.clear();knownVisual.clear();onPlayers([]);};
  const resetSeat=()=>{
    motionProtocol=0;visualProtocol=0;admitted=false;environment=null;lastEnvAt=null;joinedAt=null;appearanceKey='';appearanceSentAt=-Infinity;lastAppearanceInput=null;characterName='';nameSentAt=-Infinity;
    pingSent=null;roundTripMs=null;clear();onEnvironment(null);
  };
  const detach=()=>{
    const oldSub=sub,oldRoom=room;
    sub=null;room=null; // invalidate callbacks before closing the socket
    try{oldSub?.unsubscribe();}catch{/* already detached */}
    try{oldRoom?.close();}catch{/* already closed */}
  };
  const stop=()=>{
    if(closed)return;
    closed=true;
    if(timer!==undefined)cancel(timer);
    detach();resetSeat();
  };
  const fail=reason=>{
    connectionError=reason;
    stop();
    report(reason==='room-full'?'full':'error');
  };
  const sendHandshake=()=>{
    lastRequestAt=clock();
    const message=handshake==='join'?{t:'join',matchId:roomId}:{t:'hello',v:FALLEN_SKY_WORLD_PROTOCOL};
    try{room.send(message);}catch{sendErrors++;}
  };
  const receive=m=>{
    if(closed||!m||typeof m!=='object')return;
    const now=clock();
    if(m.t==='pong'&&admitted&&pingSent&&m.id===pingSent.id){
      const sample=Math.max(0,now-pingSent.at);pingSent=null;
      roundTripMs=Math.round(roundTripMs===null?sample:roundTripMs*.75+sample*.25);
      report('connected',lastCount);return;
    }
    if(m.room!==roomId||m.protocol!==FALLEN_SKY_WORLD_PROTOCOL)return;
    if(m.t==='full'){fail('room-full');return;}
    if(m.t==='actorReady'){
      if(admitted)attemptAt=now;
      resetSeat();handshake='hello';connectionError=null;
      report('connecting');sendHandshake();return;
    }
    if(m.t==='welcome'){
      // Buffered greetings may arrive together after a slow socket opens.
      if(admitted||handshake==='join')return;
      handshake='join';report('connecting');sendHandshake();return;
    }
    if(m.t==='worldEnvironment'){
      const e=m.environment;
      if(!validEnvironment(e)||(environment&&e.serverMs<environment.serverMs))return;
      lastEnvAt=now;
      environment={serverMs:e.serverMs,day:e.day,time:e.time,month:e.month,season:e.season,weather:e.weather,lunarDay:e.lunarDay,roomId};
      if(admitted){onEnvironment(environment);report('connected',lastCount);}
      return;
    }
    if(!validCounts(m))return;
    if(m.t==='joined'){
      if(admitted)return;
      motionProtocol=m.motionProtocol===1?1:0;visualProtocol=m.visualProtocol===1?1:0;handshake='joined';admitted=true;joinedAt=now;lastSent=-Infinity;lastHeard=now;
      pingSent=null;roundTripMs=null;connectionError=null;
      if(lastEnvAt!==null&&now-lastEnvAt>=LIVE_TIMEOUT_MS){environment=null;lastEnvAt=null;}
      onEnvironment(environment);report('connected',m.count);return;
    }
    if(!admitted||m.t!=='presence'||!Array.isArray(m.players)||m.players.length>Math.min(m.count-1,24)||!m.players.every(validPlayer))return;
    if(new Set(m.players.map(p=>p.player_id)).size!==m.players.length)return;
    lastHeard=now;report('connected',m.count);
    receivedSnapshots++;lastServerScene=m.scene;
    if(m.scene!==scene){clear();return;}
    nearbyCount=m.players.length;
    const visibleIds=new Set(m.players.map(p=>p.player_id));
    for(const id of knownAppearance.keys())if(!visibleIds.has(id))knownAppearance.delete(id);
    for(const id of knownVisual.keys())if(!visibleIds.has(id))knownVisual.delete(id);
    onPlayers(m.players.map(({player_id,display_name,x,y,z,yaw,anim,last_update,appearance,phase,phaseRate,visual})=>{
      if(appearance){const clean=sanitizeRemoteAppearance(appearance);if(clean)knownAppearance.set(player_id,clean);}
      if(visual){const clean=sanitizeRemoteVisual(visual);if(clean)knownVisual.set(player_id,clean);}
      const cosmetics=knownVisual.get(player_id),cached=knownAppearance.get(player_id);return {player_id,display_name,x,y,z,yaw,anim,last_update,...(Number.isFinite(phase)&&phase>=0&&phase<=1&&Number.isFinite(phaseRate)&&phaseRate>=0&&phaseRate<=20?{phase,phaseRate}:{}),...(cosmetics?{visual:cosmetics}:{}),...(cached?{appearance:cached}:{})};
    }));
  };
  const attach=api=>{
    if(typeof api?.FallenSkyPresence!=='function')throw new Error('FallenSkyPresence actor unavailable');
    // The SDK reuses this id during reconnects. Separate tabs have distinct ids.
    const socket=api.FallenSkyPresence(roomId).connect({id:globalThis.crypto.randomUUID()});
    room=socket;
    sub=socket.subscribe(m=>{if(room===socket)receive(m);});
    probed=false;lastRequestAt=clock();
  };
  const tick=()=>{
    if(closed)return;
    const now=clock();
    if(admitted){
      const staleClock=requireEnvironment&&now-(lastEnvAt??joinedAt)>=LIVE_TIMEOUT_MS;
      if(staleClock||now-lastHeard>=LIVE_TIMEOUT_MS){
        connectionError=staleClock?'world-environment-timeout':'admission-or-snapshot-timeout';
        resetSeat();attemptAt=now;handshake='ready';probed=false;lastRequestAt=now;
        report('error');
      }else{
        if(!pingSent||now-pingSent.at>=3000){
          pingSent={id:++pingId,at:now};
          try{room.send({t:'ping',id:pingId});}catch{pingSent=null;sendErrors++;}
        }
        return;
      }
    }
    const elapsed=now-attemptAt;
    if(elapsed>=JOIN_TIMEOUT_MS){fail('admission-timeout');return;}
    if(wasOnline&&now-lastHeard>=LIVE_TIMEOUT_MS)report('error');
    else if(lastStatus!=='error')report('connecting');
    if(handshake==='ready'&&!triedAlternate&&getProxyActors&&elapsed>=(preferProxy?5000:PROXY_AFTER_MS)){
      // Prefer the page-origin proxy for real browsers; if opening stalls,
      // try the other SDK route to the same actor, never a second room.
      detach();triedAlternate=true;usingProxy=!usingProxy;
      try{attach(usingProxy?getProxyActors():actors);}catch{fail('alternate-connect-failed');}
      return;
    }
    if(now-lastRequestAt<2500)return;
    // Recover a lost greeting, but don't queue a hello every second while
    // the SDK is still waiting for its first WebSocket connection.
    if(handshake==='ready'&&probed)return;
    probed=true;sendHandshake();
  };
  report('connecting');
  try{
    attach(usingProxy?getProxyActors():actors);
    void fetchNativeWorldLobby(actors,roomId).then(value=>{if(!closed)lobbyReachable=!!value;});
    if(!closed)timer=schedule(tick,1000);
  }catch(error){fail(error?.message==='FallenSkyPresence actor unavailable'?'actor-unavailable':'connect-or-subscribe-failed');}
  return {
    getDiagnostics(){return {transport:'base44-actor',usingProxy,room:roomId,protocol:FALLEN_SKY_WORLD_PROTOCOL,handshake,lobbyReachable,motionProtocol,visualProtocol,status:lastStatus,admitted,scene,serverScene:lastServerScene,onlineCount:lastCount,nearbyCount,sentPoses,receivedSnapshots,sendErrors,connectionError,roundTripMs,environment};},
    setScene(next){if(next===scene)return;scene=next;lastSent=-Infinity;clear();if(admitted)try{room.send({t:'clear'});}catch{sendErrors++;}},
    setCharacterName(raw){
      if(closed||!admitted||!scene||typeof raw!=='string')return;
      const name=raw.trim().slice(0,24),now=clock();if(!name||(name===characterName&&now-nameSentAt<10000))return;
      try{room.send({t:'characterName',name});characterName=name;nameSentAt=now;}catch{sendErrors++;}
    },
    setAppearance(raw){
      if(closed||!admitted||!scene)return;
      const now=clock();if(raw===lastAppearanceInput&&now-appearanceSentAt<10000)return;
      const a=sanitizeRemoteAppearance(raw);if(!a)return;
      const key=JSON.stringify(a);if(key===appearanceKey&&now-appearanceSentAt<10000){lastAppearanceInput=raw;return;}
      try{room.send({t:'appearance',appearance:a});appearanceKey=key;appearanceSentAt=now;lastAppearanceInput=raw;}catch{sendErrors++;}
    },
    update(pose){
      if(closed||!admitted||(requireEnvironment&&!environment)||!scene||!pose)return;
      const now=clock();if(now-lastSent<50)return;
      const {x,y,z}=pose;
      const yaw=Number.isFinite(pose.combatFacing)?pose.combatFacing:pose.yaw;
      if(![x,y,z,yaw].every(Number.isFinite))return;
      const anim=typeof pose.anim==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(pose.anim)?pose.anim:'idle';
      const phase=pose.phase,phaseRate=pose.phaseRate;
      const timing=motionProtocol===1&&Number.isFinite(phase)&&phase>=0&&phase<=1&&Number.isFinite(phaseRate)&&phaseRate>=0&&phaseRate<=20?{phase,phaseRate}:{};
      try{room.send({t:'pose',scene,x,y,z,yaw,anim,...timing,...(visualProtocol===1&&pose.visual?{visual:sanitizeRemoteVisual(pose.visual)}:{})});lastSent=now;sentPoses++;}catch{sendErrors++;}
    },
    close:stop,
  };
}
