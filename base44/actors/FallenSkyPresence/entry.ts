// Cosmetic presence only: never authorize combat, accounts, rewards or inventory here.
import { Actor } from 'base44:runtime/actors';

const MAX = 500;
// Metres in world coordinates. A small exit margin prevents edge flicker.
const ENTER_RADIUS = 60, EXIT_RADIUS = 70, CELL = 70, MAX_VISIBLE = 24;
const cellKey = (scene,x,z) => scene+':'+x+':'+z;
const SCENES = new Set(['fallen-sky-world','wolfveil:all','wolfveil:town','wolfveil:south','wolfveil:west','wolfveil:east','wolfveil:north','lunar-cave','astral-dungeon','wolfveil-caves']);
const POSE_KEYS = ['t','scene','x','y','z','yaw','anim'];
function parsePose(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) ||
      Object.keys(msg).length !== POSE_KEYS.length || !POSE_KEYS.every(k => Object.hasOwn(msg,k)) ||
      msg.t !== 'pose' || !SCENES.has(msg.scene) ||
      ![msg.x,msg.y,msg.z,msg.yaw].every(Number.isFinite) ||
      Math.max(Math.abs(msg.x),Math.abs(msg.y),Math.abs(msg.z)) > 10000 ||
      Math.abs(msg.yaw) > 100000 || typeof msg.anim !== 'string' ||
      !/^[A-Za-z0-9_-]{1,48}$/.test(msg.anim)) return null;
  return {scene:msg.scene,x:msg.x,y:msg.y,z:msg.z,
    yaw:Math.atan2(Math.sin(msg.yaw),Math.cos(msg.yaw)),anim:msg.anim};
}
export default class FallenSkyPresence extends Actor {
  peers = new Map();
  lastSnapshotAt = Date.now();
  // 20 snapshots/second, matching Duelist's network snapshot cadence.
  tickIntervalMs = 50;
  // Presence is ephemeral. Rebuild seats on wake; clients resend their poses.
  handleStart() {
    for (const conn of this.getConnections()) this.handleConnect(conn);
  }
  handleConnect(conn) {
    if (!conn.identity || !['anonymous','authenticated'].includes(conn.identity.type)) {
      conn.reject(4003,'identity required'); return;
    }
    if (!this.peers.has(conn.id) && this.peers.size >= MAX) {
      conn.send({t:'full'}); conn.reject(4001,'room full'); return;
    }
    // Fresh public presentation ID on admission/reconnect; never expose conn.id.
    this.peers.set(conn.id,{id:'presence-'+crypto.randomUUID(),pose:null,updated:0,window:Date.now(),messages:0,visible:new Set()});
    conn.send({t:'welcome',count:this.peers.size,max:MAX});
  }
  handleMessage(conn,msg) {
    const peer=this.peers.get(conn.id);
    if (!peer) return;
    const now=Date.now();
    if (now-peer.window>=1000) {peer.window=now;peer.messages=0;}
    if (++peer.messages>80) {this.peers.delete(conn.id);conn.reject(4008,'rate limit');return;}
    if (peer.messages>30) return;
    if (msg?.t==='hello' && Object.keys(msg).length===1) {
      conn.send({t:'welcome',count:this.peers.size,max:MAX});
      return;
    }
    if (msg?.t==='ping' && Object.keys(msg).length===2 && Number.isSafeInteger(msg.id) && msg.id>=0) {
      this.flushIfTickMissing(now);
      conn.send({t:'pong',id:msg.id});return;
    }
    if (msg?.t==='clear' && Object.keys(msg).length===1) {peer.pose=null;peer.visible.clear();return;}
    const pose=parsePose(msg);
    if (!pose) return;
    if(peer.pose?.scene!==pose.scene)peer.visible.clear();
    peer.pose=pose;peer.updated=now;
    this.flushIfTickMissing(now);
  }
  // Actor tick scheduling is runtime-dependent. Active pose traffic and pings
  // keep snapshots flowing even if the platform does not schedule handleTick.
  // One room-wide flush at most every 100 ms on this fallback path.
  flushIfTickMissing(now) {
    if(now-this.lastSnapshotAt>=100)this.handleTick();
  }
  handleClose(conn) {this.peers.delete(conn.id);}
  shouldTick() {return this.peers.size>0;}
  handleTick() {
    const conns=this.getConnections();
    const live=new Set(conns.map(c=>c.id));
    for (const id of this.peers.keys()) if (!live.has(id)) this.peers.delete(id);
    const now=Date.now();
    this.lastSnapshotAt=now;
    // Build scene-aware spatial buckets once per tick, not a global roster
    // scan per client. Only bounded nearby snapshots leave this actor.
    const grid=new Map();
    for(const peer of this.peers.values()){
      if(!peer.pose||now-peer.updated>5000)continue;
      const {scene,x,z}=peer.pose;
      const key=cellKey(scene,Math.floor(x/CELL),Math.floor(z/CELL));
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(peer);
    }
    for (const conn of conns) {
      const viewer=this.peers.get(conn.id);
      if (!viewer) continue;
      const scene=viewer.pose?.scene??null;
      const nearby=[];
      if(scene&&now-viewer.updated<=5000){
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
      const players=selected.map(({peer})=>{
        const {x,y,z,yaw,anim}=peer.pose;
        return {player_id:peer.id,display_name:'Traveler '+peer.id.slice(-4),x,y,z,yaw,anim,last_update:peer.updated};
      });
      conn.send({t:'presence',scene,count:this.peers.size,max:MAX,players});
    }
  }
}
