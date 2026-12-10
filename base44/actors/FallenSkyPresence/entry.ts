// Cosmetic presence only: never authorize combat, accounts, rewards or inventory here.
import { Actor } from 'base44:runtime/actors';

const MAX = 500;
// Account login is explicitly not enabled. Presence is not an authentication service.
const ACCOUNT_LOGIN_ENABLED=false;
const WORLD_ROOM='fallen-sky-world-p1-r1', PROTOCOL=1;
const WORLD_ROOMS=new Set([WORLD_ROOM,'fallen-sky-world-p1-r2','fallen-sky-world-p1-r3']);
// Metres in world coordinates. A small exit margin prevents edge flicker.
const ENTER_RADIUS = 60, EXIT_RADIUS = 70, CELL = 70, MAX_VISIBLE = 24;
// A background browser can throttle its animation and timers for up to a minute.
// The socket, not frame delivery, owns the seat. Close/clear still remove poses immediately.
const POSE_TTL_MS=90000,ENV_PUSH_MS=2000;
const cellKey = (scene,x,z) => scene+':'+x+':'+z;
const SCENES = new Set(['fallen-sky-world','wolfveil:all','wolfveil:town','wolfveil:south','wolfveil:west','wolfveil:east','wolfveil:north','lunar-cave','astral-dungeon','wolfveil-caves']);
const MODELS=Object.freeze({
 eve:'/models/characters/fused/Female_Fused_v2.glb',
 eveLow:'/models/characters/fused/Female_Fused_v2_low.glb',
 adam:'/models/characters/fused/Male_Fused_v2.glb',
 eveKnight:'/models/characters/fused/costumes/Knight_Female.glb',
 adamKnight:'/models/characters/fused/costumes/Knight_Male.glb',
 artemis:'/models/characters/Artemis_Character_v5.glb',
 getsuga:'/models/characters/Getsuga_Tensho_Character_v5.glb'
});
const SLOTS=['hair','tattoo','complexion','helmet','chest','pants','gloves','boots','cape'];
const COLORS=['skin_tone','skin_color','skin_tint','hair_color','eye_color','makeup_lip_color','makeup_blush_color','makeup_eye_color','skin_highlight_color'];
const FLAGS=['skin_tint_enabled','hair_tint_enabled','eye_tint_enabled','makeup_enabled','skin_finish_enabled','skin_highlight_enabled'];
const NUMS=['height_scale','skin_tint_strength','makeup_strength','skin_finish'];
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
const hex=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
const number=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
function sanitizeRemoteAppearance(raw){
 if(!record(raw)||!Object.hasOwn(MODELS,raw.body))return null;
 const out={body:raw.body};
 for(const k of COLORS)if(hex(raw[k]))out[k]=raw[k];
 for(const k of FLAGS)if(typeof raw[k]==='boolean')out[k]=raw[k];
 for(const k of NUMS)if(number(raw[k],0,2))out[k]=raw[k];
 for(const [key,filter,limit] of [
 ['selected_assets',(k,v)=>SLOTS.includes(k)&&typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v),9],
 ['shape_controls',(k,v)=>/^[a-zA-Z0-9_]{1,50}$/.test(k)&&number(v,-1,1),48],
 ['layer_colors',(k,v)=>SLOTS.includes(k)&&hex(v),9],
 ['layer_opacity',(k,v)=>['tattoo','complexion'].includes(k)&&number(v,0,1),2],
 ['body_proportions',(k,v)=>['width','depth'].includes(k)&&number(v,.8,1.2),2]
 ])if(record(raw[key]))out[key]=Object.fromEntries(Object.entries(raw[key]).filter(([k,v])=>filter(k,v)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit));
 return JSON.stringify(out).length<=3500?out:null;
}

const REMOTE_WEAPON_IDS=Object.freeze(['energy_sword','odachi','fantasy_sword','fantasy_bow','violet_bow','ornate_bow','daggers','training_bow']);
const rarities=['common','unique','rare','elite','legendary','mythic','chosen'];
const n=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):min;
function sanitizeRemoteVisual(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 return {weapon:REMOTE_WEAPON_IDS.includes(raw.weapon)?raw.weapon:null,
 enchant:n(raw.enchant,0,200),rarity:rarities.includes(raw.rarity)?raw.rarity:'common',
 drawing:raw.drawing===true,aiming:raw.aiming===true,
 titlePath:['strength','vitality','dexterity','spirit','harmony'].includes(raw.titlePath)&&Number.isInteger(raw.titleRank)&&raw.titleRank>=1&&raw.titleRank<=15?raw.titlePath:null,
 titleRank:['strength','vitality','dexterity','spirit','harmony'].includes(raw.titlePath)&&Number.isInteger(raw.titleRank)&&raw.titleRank>=1&&raw.titleRank<=15?raw.titleRank:0,
 halo:n(raw.halo,0,200),haloHidden:raw.haloHidden===true,wing:raw.wing===null||raw.wing===undefined?null:n(raw.wing,0,200),prism:Math.floor(n(raw.prism,0,6)),
 auraActive:raw.auraActive===true||raw.ascended===true,auraNature:['destroyer','defensive','marksman','balanced','neutral'].includes(raw.auraNature)?raw.auraNature:raw.nature&&['destroyer','defensive','marksman','balanced'].includes(raw.nature)?raw.nature:'neutral',
 ascended:raw.ascended===true,nature:['destroyer','defensive','marksman','balanced'].includes(raw.nature)?raw.nature:'neutral',cloak:raw.ascended===true&&raw.cloak===true,hover:n(raw.hover,0,1)};
}

const POSE_KEYS = ['t','scene','x','y','z','yaw','anim'];
function parsePose(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) ||
      !POSE_KEYS.every(k => Object.hasOwn(msg,k)) || !Object.keys(msg).every(k=>POSE_KEYS.includes(k)||['phase','phaseRate','visual'].includes(k)) ||
      msg.t !== 'pose' || !SCENES.has(msg.scene) ||
      ![msg.x,msg.y,msg.z,msg.yaw].every(Number.isFinite) ||
      Math.max(Math.abs(msg.x),Math.abs(msg.y),Math.abs(msg.z)) > 10000 ||
      Math.abs(msg.yaw) > 100000 || typeof msg.anim !== 'string' ||
      !/^[A-Za-z0-9_-]{1,48}$/.test(msg.anim)) return null;
  return {scene:msg.scene,x:msg.x,y:msg.y,z:msg.z,
    yaw:Math.atan2(Math.sin(msg.yaw),Math.cos(msg.yaw)),anim:msg.anim,...(number(msg.phase,0,1)&&number(msg.phaseRate,0,20)?{phase:msg.phase,phaseRate:msg.phaseRate}:{}),...(msg.visual?{visual:sanitizeRemoteVisual(msg.visual)}:{})};
}

// One calendar for all three lobbies; derived from server time, never a character save.
// Retain a 24-hour day and 5-day seasons, using an explicit UTC world epoch.
function worldEnvironment(now=Date.now()){
  const elapsed=Math.max(0,now-Date.UTC(2026,11,1)),day=Math.floor(elapsed/86400000);
  const seasonIndex=Math.floor(day/5)%4;
  const season=['winter','spring','summer','autumn'][seasonIndex];
  const hour=(elapsed%86400000)/3600000;
  const month=[0,3,6,9][seasonIndex];
  // A stable weather schedule: same six-hour interval for every connected player.
  const slot=Math.floor(elapsed/21600000);
  const roll=((Math.imul(slot+1,2654435761)>>>0)%100);
  const weather=roll<15?(season==='winter'?'snow':'rain'):roll<45?'cloudy':'clear';
  return {serverMs:now,day,time:hour,month,season,weather,lunarDay:7.4+day+hour/24};
}

export default class FallenSkyPresence extends Actor {
  static callable=['status'];
  static options={hibernate:false};
  peers = new Map();
  pending = new Map();
  get roomId(){return this.instanceId||WORLD_ROOM;}
  status(){
    const roster=Array.from(this.peers.values(),p=>({id:p.id,name:p.name||'Traveler '+p.id.slice(-4),stage:p.pose?'in-world':'character-selection'}));
    return {protocol:PROTOCOL,appearanceProtocol:1,motionProtocol:1,visualProtocol:1,accountLoginEnabled:ACCOUNT_LOGIN_ENABLED,room:{id:this.roomId,mode:'world',players:this.peers.size,seats:MAX,open:WORLD_ROOMS.has(this.roomId)&&this.peers.size<MAX,roster,accountLoginEnabled:ACCOUNT_LOGIN_ENABLED}};
  }
  sendEnvironment(conn,now=Date.now()){conn.send({t:'worldEnvironment',room:this.roomId,protocol:PROTOCOL,environment:worldEnvironment(now)});}
  lastSnapshotAt = Date.now();
  lastCalendarBroadcast=0;
  // 20 snapshots/second, matching Duelist's network snapshot cadence.
  tickIntervalMs = 50;
  // Presence is ephemeral. Rebuild seats on wake; clients resend their poses.
  handleStart() {
    // Same restart behavior as DuelistArena: sockets must perform a fresh join.
    for (const conn of this.getConnections()) conn.reject(1012,'World restarted');
  }
  handleConnect(conn) {
    if (!conn.identity || !['anonymous','authenticated'].includes(conn.identity.type)) {
      conn.reject(4003,'identity required'); return;
    }
    if(!WORLD_ROOMS.has(this.roomId)){conn.reject(4403,'Invalid world room');return;}
    if(this.peers.has(conn.id)||this.pending.has(conn.id)){conn.reject(4409,'Connection already active');return;}
    if(this.peers.size+this.pending.size>=MAX+4){conn.send({t:'full',room:this.roomId,protocol:PROTOCOL});conn.reject(4001,'room full');return;}
    this.pending.set(conn.id,{welcomed:false,since:Date.now(),messages:0});
    conn.send({t:'actorReady',room:this.roomId,protocol:PROTOCOL});
  }
  handleMessage(conn,msg) {
    if(!msg||typeof msg!=='object'||Array.isArray(msg))return;
    const pending=this.pending.get(conn.id);
    const existing=this.peers.get(conn.id);
    if(pending){
      if(++pending.messages>40){this.pending.delete(conn.id);conn.reject(4429,'rate limit');return;}
      if(msg.t==='hello'&&Object.keys(msg).length===2&&msg.v===PROTOCOL){
        pending.welcomed=true;conn.send({t:'welcome',room:this.roomId,protocol:PROTOCOL});return;
      }
      if(msg.t!=='join'||!pending.welcomed||Object.keys(msg).length!==2||msg.matchId!==this.roomId)return;
      if(this.peers.size>=MAX){conn.send({t:'full',room:this.roomId,protocol:PROTOCOL});this.pending.delete(conn.id);conn.reject(4001,'room full');return;}
      this.pending.delete(conn.id);
      const peer={id:'presence-'+crypto.randomUUID(),pose:null,appearance:null,appearanceKey:'',appearanceRevision:0,knownAppearance:new Map(),knownVisual:new Map(),visualKey:'',visualRevision:0,name:null,updated:0,window:Date.now(),messages:0,visible:new Set()};
      this.peers.set(conn.id,peer);
      this.sendEnvironment(conn);conn.send({t:'joined',room:this.roomId,protocol:PROTOCOL,motionProtocol:1,visualProtocol:1,count:this.peers.size,max:MAX});
      return;
    }
    const peer=existing;
    if (!peer) return;
    const now=Date.now();
    if (now-peer.window>=1000) {peer.window=now;peer.messages=0;}
    if (++peer.messages>80) {this.peers.delete(conn.id);conn.reject(4008,'rate limit');return;}
    if (peer.messages>30) return;
    // Idempotent recovery if the client's last handshake reply was lost.
    if(msg.t==='hello'&&Object.keys(msg).length===2&&msg.v===PROTOCOL){conn.send({t:'welcome',room:this.roomId,protocol:PROTOCOL});return;}
    if(msg.t==='join'&&Object.keys(msg).length===2&&msg.matchId===this.roomId){this.sendEnvironment(conn);conn.send({t:'joined',room:this.roomId,protocol:PROTOCOL,motionProtocol:1,visualProtocol:1,count:this.peers.size,max:MAX});return;}
    if (msg?.t==='ping' && Object.keys(msg).length===2 && Number.isSafeInteger(msg.id) && msg.id>=0) {
      this.flushIfTickMissing(now);
      this.sendEnvironment(conn,now);conn.send({t:'pong',id:msg.id});return;
    }
    if (msg?.t==='clear' && Object.keys(msg).length===1) {peer.pose=null;peer.visible.clear();peer.knownAppearance.clear();peer.knownVisual.clear();return;}
    if(msg.t==='characterName'&&Object.keys(msg).length===2&&typeof msg.name==='string'){
      const name=msg.name.trim();if(name.length>=1&&name.length<=24&&/^[\p{L}\p{N} _'-]+$/u.test(name))peer.name=name;return;
    }
    if(msg.t==='appearance'&&Object.keys(msg).length===2){const a=sanitizeRemoteAppearance(msg.appearance);if(a){const key=JSON.stringify(a);if(key!==peer.appearanceKey){peer.appearance=a;peer.appearanceKey=key;peer.appearanceRevision++;}}return;}
    const pose=parsePose(msg);
    if (!pose) return;
    if(peer.pose?.scene!==pose.scene){peer.visible.clear();peer.knownAppearance.clear();peer.knownVisual.clear();}
    const visualKey=pose.visual?JSON.stringify(pose.visual):'';
    if(visualKey!==peer.visualKey){peer.visualKey=visualKey;peer.visualRevision++;}
    peer.pose=pose;peer.updated=now;
    this.flushIfTickMissing(now);
  }
  // Actor tick scheduling is runtime-dependent. Active pose traffic and pings
  // keep snapshots flowing even if the platform does not schedule handleTick.
  // One room-wide flush at most every 50 ms on this fallback path.
  flushIfTickMissing(now) {
    if(now-this.lastSnapshotAt>=50)this.handleTick();
  }
  handleClose(conn) {this.pending.delete(conn.id);this.peers.delete(conn.id);}
  shouldTick() {return this.peers.size+this.pending.size>0;}
  handleTick() {
    const conns=this.getConnections();
    const live=new Set(conns.map(c=>c.id));
    for (const id of this.peers.keys()) if (!live.has(id)) this.peers.delete(id);
    const now=Date.now();
    this.lastSnapshotAt=now;
    const pushCalendar=now-this.lastCalendarBroadcast>=ENV_PUSH_MS;
    if(pushCalendar)this.lastCalendarBroadcast=now;
    for(const [id,pending] of this.pending){if(!live.has(id)||now-pending.since>15000){this.pending.delete(id);conns.find(c=>c.id===id)?.reject(4403,'Join timeout');}}
    // Build scene-aware spatial buckets once per tick, not a global roster
    // scan per client. Only bounded nearby snapshots leave this actor.
    const grid=new Map();
    for(const peer of this.peers.values()){
      if(!peer.pose||now-peer.updated>POSE_TTL_MS)continue;
      const {scene,x,z}=peer.pose;
      const key=cellKey(scene,Math.floor(x/CELL),Math.floor(z/CELL));
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(peer);
    }
    for (const conn of conns) {
      const viewer=this.peers.get(conn.id);
      if (!viewer) continue;
      if(pushCalendar)this.sendEnvironment(conn,now);
      const scene=viewer.pose?.scene??null;
      const nearby=[];
      if(scene&&now-viewer.updated<=POSE_TTL_MS){
        const {x,y,z}=viewer.pose;
        const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);
        for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
          for(const peer of grid.get(cellKey(scene,cx+dx,cz+dz))||[]){
            if(peer===viewer)continue;
            const p=peer.pose;
            const d2=(p.x-x)**2+(p.y-y)**2+(p.z-z)**2;
            const radius=viewer.visible.has(peer.id)?EXIT_RADIUS:ENTER_RADIUS;
            if(d2<=radius*radius)nearby.push({peer,d2});
          }
        }
      }
      nearby.sort((a,b)=>a.d2-b.d2||a.peer.id.localeCompare(b.peer.id));
      const selected=nearby.slice(0,MAX_VISIBLE);
      viewer.visible=new Set(selected.map(v=>v.peer.id));
      const known=new Map(),knownVisual=new Map();
      const players=selected.map(({peer})=>{
        const {x,y,z,yaw,anim,phase,phaseRate,visual}=peer.pose;
        const changed=peer.appearance&&viewer.knownAppearance.get(peer.id)!==peer.appearanceRevision;
        if(peer.appearance)known.set(peer.id,peer.appearanceRevision);
        const visualChanged=visual&&(viewer.knownVisual.get(peer.id)!==peer.visualRevision||pushCalendar);
        if(visual)knownVisual.set(peer.id,peer.visualRevision);
        return {player_id:peer.id,display_name:peer.name||'Traveler '+peer.id.slice(-4),x,y,z,yaw,anim,last_update:peer.updated,...(Number.isFinite(phase)?{phase,phaseRate}:{}),...(visualChanged?{visual}:{}),...(changed?{appearance:peer.appearance}:{})};
      });
      viewer.knownAppearance=known;viewer.knownVisual=knownVisual;
      conn.send({t:'presence',room:this.roomId,protocol:PROTOCOL,scene,count:this.peers.size,max:MAX,players});
    }
  }
}
// Deployment repair: register this existing world actor with Base44's realtime runtime.
// Register the server calendar implementation with the realtime deployment.
