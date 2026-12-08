// Cosmetic presence only: never authorize combat, accounts, rewards or inventory here.
import { Actor } from 'base44:runtime/actors';

const MAX = 20;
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
    this.peers.set(conn.id,{id:'presence-'+crypto.randomUUID(),pose:null,updated:0,window:Date.now(),messages:0});
    conn.send({t:'welcome',count:this.peers.size,max:MAX});
  }
  handleMessage(conn,msg) {
    const peer=this.peers.get(conn.id);
    if (!peer) return;
    const now=Date.now();
    if (now-peer.window>=1000) {peer.window=now;peer.messages=0;}
    if (++peer.messages>80) {this.peers.delete(conn.id);conn.reject(4008,'rate limit');return;}
    if (peer.messages>30) return;
    if (msg?.t==='ping' && Object.keys(msg).length===2 && Number.isSafeInteger(msg.id) && msg.id>=0) {
      conn.send({t:'pong',id:msg.id});return;
    }
    if (msg?.t==='clear' && Object.keys(msg).length===1) {peer.pose=null;return;}
    const pose=parsePose(msg);
    if (!pose) return;
    peer.pose=pose;peer.updated=now;
  }
  handleClose(conn) {this.peers.delete(conn.id);}
  shouldTick() {return this.peers.size>0;}
  handleTick() {
    const conns=this.getConnections();
    const live=new Set(conns.map(c=>c.id));
    for (const id of this.peers.keys()) if (!live.has(id)) this.peers.delete(id);
    const now=Date.now();
    for (const conn of conns) {
      const viewer=this.peers.get(conn.id);
      if (!viewer) continue;
      const scene=viewer.pose?.scene??null;
      const players=[];
      if (scene) for (const peer of this.peers.values()) {
        if (peer===viewer || peer.pose?.scene!==scene || now-peer.updated>5000) continue;
        const {x,y,z,yaw,anim}=peer.pose;
        players.push({player_id:peer.id,display_name:'Traveler '+peer.id.slice(-4),x,y,z,yaw,anim,last_update:peer.updated});
      }
      conn.send({t:'presence',scene,count:this.peers.size,max:MAX,players});
    }
  }
}
