import {createClientFromRequest} from 'npm:@base44/sdk@0.8.23';
const reply=(data,status=200)=>Response.json(data,{status});
const ROOMS=new Set(['fallen-sky-world-p1-r1','fallen-sky-world-p1-r2','fallen-sky-world-p1-r3']);
Deno.serve(async req=>{
 try{
  const client=createClientFromRequest(req);
  const user=await client.auth.me().catch(()=>null);
  if(!user)return reply({error:'Verified party membership required'},401);
  const {action,data={}}=await req.json();
  if(!ROOMS.has(data.roomId))return reply({error:'Select an online world'},400);
  const svc=client.asServiceRole.entities;
  const memberships=await svc.PartyMember.filter({user_id:user.id});
  let party=null;
  for(const m of memberships){const p=await svc.Party.get(m.party_id).catch(()=>null);if(p&&['forming','full','active'].includes(p.status||'forming')){party=p;break;}}
  if(!party)return reply({error:'You are not in an active party'},403);
  const now=Date.now(),table=svc.FallenSkyPartyWaypoint;
  if(action==='list'){
   const rows=await table.filter({party_id:party.id,room_id:data.roomId},'-created_date',50);
   return reply({markers:rows.filter(r=>r.expires_at>now).map(r=>({id:r.id,name:r.label,x:r.x,z:r.z,region:r.region,mapId:r.map_id,senderId:r.sender_id,expiresAt:r.expires_at}))});
  }
  if(action==='share'){
   const p=data.point;
   if(!p||![p.x,p.z].every(Number.isFinite)||Math.max(Math.abs(p.x),Math.abs(p.z))>10000||typeof p.region!=='string'||!(/^[a-z0-9_-]{1,100}$/i.test(p.region))||typeof p.mapId!=='string'||!(/^[a-z0-9_-]{1,100}$/i.test(p.mapId)))return reply({error:'Invalid waypoint'},400);
   const mine=await table.filter({party_id:party.id,sender_id:user.id,room_id:data.roomId},'-created_date',20);
   if(mine.some(r=>r.expires_at>now+9*60*1000))return reply({error:'Wait before sharing again'},429);
   const row=await table.create({party_id:party.id,sender_id:user.id,room_id:data.roomId,region:p.region,map_id:p.mapId,x:p.x,z:p.z,label:String(p.name||'Party waypoint').replace(/[\u0000-\u001f]/g,' ').slice(0,80),expires_at:now+10*60*1000});
   for(const old of mine)await table.delete(old.id).catch(()=>{});
   return reply({id:row.id});
  }
  return reply({error:'Unknown action'},400);
 }catch{return reply({error:'Party waypoint service unavailable'},500);}
});