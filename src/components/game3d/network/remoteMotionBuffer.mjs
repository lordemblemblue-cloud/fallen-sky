// Adapt Duelist net/client.mjs: server clock offset, a bounded history, and
// interpolation of positions + shortest yaw arc at the SAME time as action state.
// No prediction of remote combat or modification of local gameplay.
export const REMOTE_RENDER_DELAY_MS=100;
const lerp=(a,b,k)=>a+(b-a)*k;
const angle=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
export function createRemoteMotionBuffer({delay=REMOTE_RENDER_DELAY_MS,maxSamples=12}={}){
 let offset=null,shown=-Infinity,samples=[];
 function reset(){offset=null;shown=-Infinity;samples=[];}
 return {
  reset,
  push(p,received=Date.now()){
   if(!p||![p.x,p.y,p.z,p.yaw,p.last_update,received].every(Number.isFinite))return false;
   const last=samples.at(-1);
   if(last&&p.last_update<=last.last_update)return false;
   if(last&&(p.last_update-last.last_update>1000||Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z)>=10||p.anim==='blinkDodge'&&last.anim!==p.anim))reset();
   const estimate=p.last_update-received;
   offset=offset===null?estimate:Math.max(estimate,offset-2);
   samples.push(p);if(samples.length>maxSamples)samples.shift();
   return true;
  },
  sample(now=Date.now()){
   if(!samples.length)return null;
   const first=samples[0],last=samples.at(-1);
   const time=Math.max(shown,Math.min(last.last_update,Math.max(first.last_update,now+offset-delay)));
   shown=time;
   const i=samples.findIndex(p=>p.last_update>=time),b=samples[i<0?samples.length-1:i],a=samples[Math.max(0,(i<0?samples.length-1:i)-1)];
   const k=b.last_update>a.last_update?Math.min(1,Math.max(0,(time-a.last_update)/(b.last_update-a.last_update))):1;
   const state=k>=1?b:a;
   let phase=state.phase;
   if(Number.isFinite(a.phase)&&Number.isFinite(b.phase)&&a.anim===b.anim){
    if(b.phase>=a.phase)phase=lerp(a.phase,b.phase,k);
    else if(isRemoteLoop(a.anim)&&k<1)phase=lerp(a.phase,b.phase+1,k)%1;
   }
   return {...state,x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k),z:lerp(a.z,b.z,k),yaw:angle(a.yaw,b.yaw,k),phase};
  }
 };
}
export function remoteActionKey(anim,clips){
 if(clips[anim])return anim;
 // Never turn weapon-specific running, flight, jumping or dodging into idle just because a pack is late.
 if(/jump|airwalk|hover|glide|fall/i.test(anim))return clips.jumpLoop?'jumpLoop':'idle';
 if(/dodge|roll|dive/i.test(anim))return clips.roll?'roll':clips.run?'run':'idle';
 if(/run|sprint|jog/i.test(anim))return clips.run?'run':'idle';
 if(/walk|strafe/i.test(anim))return clips.walk?'walk':clips.run?'run':'idle';
 if(/attack|combo|phantom|kick|punch|slam|launch|execution/i.test(anim))return clips.meleeAttack?'meleeAttack':clips.swordCombo1?'swordCombo1':'idle';
 return 'idle';
}
export const isRemoteLoop=(key,clip)=>clip?.userData?.loop===true||(/idle|walk|run|sprint|jog|hold|loop|glideHang|^afk$|^block$/i.test(key)&&!/stop|land|turn|dodge|attack|combo|execution/i.test(key));
