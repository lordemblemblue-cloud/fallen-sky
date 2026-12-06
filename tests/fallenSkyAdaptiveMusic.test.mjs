import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdaptiveWorldMusic, EXPLORATION_TRACKS, EXPLORATION_GAIN, REGULAR_BATTLE_GAIN } from '../src/components/game3d/audio/adaptiveWorldMusic.mjs';
import { BATTLE_TRACKS } from '../src/components/game3d/audio/regularBattleMusic.mjs';

export async function checkAdaptiveMusic(check) {
  let time=0, id=0, rejectBattle=false, denyExploration=false;
  const timers=new Map(), audios=[];
  const clock={setInterval(fn,ms){timers.set(++id,{fn,ms,next:time+ms});return id;},clearInterval(i){timers.delete(i);}};
  const flush=async()=>{await Promise.resolve();await Promise.resolve();};
  function tick(ms) {
    const end=time+ms;
    while(time<end){
      let next=end; for(const t of timers.values()) next=Math.min(next,t.next);
      for(const a of audios) if(!a.paused) a.currentTime+=(next-time)/1000;
      time=next;
      for(const [i,t] of [...timers]) if(t.next===time&&timers.has(i)){t.next+=t.ms;t.fn();}
    }
  }
  function makeAudio(src) {
    const events=new Map();
    const a={src,volume:0,currentTime:0,paused:true,loop:false,
      play(){if(rejectBattle&&BATTLE_TRACKS.includes(src))return Promise.reject(new Error('missing file'));
        if(denyExploration&&EXPLORATION_TRACKS.includes(src))return Promise.reject(Object.assign(new Error('gesture required'),{name:'NotAllowedError'}));
        this.paused=false;return Promise.resolve();},
      pause(){this.paused=true;},addEventListener(k,fn){events.set(k,fn);},
      removeEventListener(k){events.delete(k);},emit(k){events.get(k)?.();}};
    audios.push(a);return a;
  }
  const mixer=createAdaptiveWorldMusic({makeAudio,clock,now:()=>time,initialVolume:.5});
  const count=()=>audios.length;
  mixer.setBattle(true);check('no music outside world',count()===0);
  mixer.setWorldActive(true);await flush();tick(1200);
  const e1=audios[0];
  check('exploration starts on Play at quiet gain',e1.src===EXPLORATION_TRACKS[0]&&!e1.paused&&Math.abs(e1.volume-.5*EXPLORATION_GAIN)<1e-8);
  tick(10000);mixer.setBattle(true);await flush();tick(1500);
  const b1=audios[1],ep=e1.currentTime;
  check('combat crossfade pauses exploration',e1.paused&&e1.volume===0&&!b1.paused&&b1.src===BATTLE_TRACKS[0]);
  check('combat gain respects music slider',Math.abs(b1.volume-.5*REGULAR_BATTLE_GAIN)<1e-8);
  mixer.setBattle(true);check('repeated hostile activity does not restart',count()===2);
  tick(9000);mixer.setBattle(false);await flush();tick(1500);
  const bp=b1.currentTime;
  check('exploration resumes from saved position',!e1.paused&&e1.currentTime>ep&&b1.paused&&count()===2);
  tick(360000);mixer.setBattle(true);await flush();
  check('battle resumes exact position even after six minutes',count()===2&&b1.currentTime===bp&&!b1.paused);
  tick(1500);b1.emit('ended');await flush();tick(400);
  const b2=audios[2];
  check('battle rotates to second track',b2.src===BATTLE_TRACKS[1]&&!b2.paused&&b1.paused);
  b2.emit('ended');await flush();tick(400);
  check('battle wraps back to track one',audios[3].src===BATTLE_TRACKS[0]);
  mixer.setBattle(false);await flush();tick(1500);e1.emit('ended');await flush();tick(1200);
  const e2=audios[4];
  check('exploration rotates to track two',e2.src===EXPLORATION_TRACKS[1]&&!e2.paused);
  e2.emit('ended');await flush();tick(1200);
  const e3=audios[5];
  check('exploration wraps to track one',e3.src===EXPLORATION_TRACKS[0]&&!e3.paused);
  mixer.setVolume(0);tick(200);check('mute affects exploration without restarting',e3.volume===0&&count()===6);
  mixer.setVolume(.8);tick(200);check('slider restores quiet gain',Math.abs(e3.volume-.8*EXPLORATION_GAIN)<1e-8);
  mixer.setBattle(true);await flush();tick(100);mixer.setBoss(true);
  check('boss silences both channels immediately',audios.every(a=>a.paused)&&e3.volume===0&&audios[3].volume===0);
  mixer.setBattle(true);await flush();check('regular battle cannot override boss',audios.every(a=>a.paused));
  mixer.setBoss(false);await flush();tick(1200);
  check('exploration resumes after boss',!e3.paused);
  mixer.setWorldActive(false);check('logout releases music and timers',audios.every(a=>a.paused)&&timers.size===0);
  denyExploration=true;mixer.setWorldActive(true);await flush();
  denyExploration=false;mixer.unlock();await flush();tick(1200);
  const recovered=audios.at(-1);
  check('gesture retries blocked exploration',!recovered.paused&&recovered.src===EXPLORATION_TRACKS[0]);
  rejectBattle=true;mixer.setBattle(true);await flush();tick(1500);
  check('missing battle file does not mute exploration',!recovered.paused);
  mixer.dispose();check('dispose removes all timers and audio',timers.size===0&&audios.every(a=>a.paused));
}
test('adaptive world soundtrack state transitions',async()=>{await checkAdaptiveMusic((name,ok)=>assert.ok(ok,name));});
