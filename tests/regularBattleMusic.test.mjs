import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegularBattleMusic,isRegularHostileMusicTarget,BATTLE_TRACKS} from '../src/components/game3d/audio/regularBattleMusic.mjs';
async function runBattleTests({createRegularBattleMusic,isRegularHostileMusicTarget,BATTLE_TRACKS},check) {
  let time=0,id=0;
  const intervals=new Map(),audios=[];
  const clock={setInterval(fn,ms){intervals.set(++id,{fn,ms,next:time+ms});return id;},clearInterval(i){intervals.delete(i);}};
  function tick(ms){const end=time+ms;while(true){let next=Infinity;for(const v of intervals.values())next=Math.min(next,v.next);if(next>end)break;time=next;for(const a of audios)if(!a.paused)a.currentTime+=0.025;for(const [i,v] of [...intervals])if(v.next===next&&intervals.has(i)){v.next+=v.ms;v.fn();}}time=end;}
  function makeAudio(src){const events=new Map();const a={src,volume:0,currentTime:0,paused:true,loop:false,play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;},addEventListener(k,fn){events.set(k,fn);},removeEventListener(k){events.delete(k);},emit(k){events.get(k)?.();}};audios.push(a);return a;}
  const music=createRegularBattleMusic({makeAudio,clock,now:()=>time});
  check('no audio before valid activity',audios.length===0);
  check('excludes bosses, dummies, party and friendly targets',[{isBoss:true},{practiceDummy:true},{isTrainingDummy:true},{isPartyMember:true},{friendly:true},{kind:'player'},{hostile:false}].every(x=>!isRegularHostileMusicTarget(x)));
  check('accepts regular AI candidate',isRegularHostileMusicTarget({kind:'enemy'}));
  music.enter();await Promise.resolve();tick(400);
  check('first track fades in',audios.length===1&&audios[0].src===BATTLE_TRACKS[0]&&audios[0].volume===1);
  music.enter();check('repeated activity does not restart',audios.length===1);
  music.exit();tick(1500);const position=audios[0].currentTime;
  check('fade-out pauses at zero volume',audios[0].paused&&audios[0].volume===0&&position>0);
  tick(1000);music.enter();await Promise.resolve();
  check('short absence resumes same track and position',audios.length===1&&audios[0].currentTime===position&&!audios[0].paused);
  tick(400);audios[0].emit('ended');await Promise.resolve();tick(400);
  check('natural completion advances to second track',audios.length===2&&audios[0].paused&&audios[1].src===BATTLE_TRACKS[1]&&audios[1].volume===1);
  music.exit();tick(1500);tick(300000);music.enter();await Promise.resolve();
  check('long absence restarts current track at zero',audios.length===3&&audios[2].src===BATTLE_TRACKS[1]&&audios[2].currentTime===0);
  music.exit({immediate:true,suppressWorld:true});check('boss priority silences regular track',audios[2].paused&&audios[2].volume===0);
  music.enter();await Promise.resolve();audios[2].emit('ended');await Promise.resolve();
  check('rotation wraps to first track',audios.length===4&&audios[3].src===BATTLE_TRACKS[0]);
  music.dispose();check('teardown stops playback and timers',audios[3].paused&&intervals.size===0);
}
test('regular battle music playback and target exclusions',async()=>{await runBattleTests({createRegularBattleMusic,isRegularHostileMusicTarget,BATTLE_TRACKS},(name,ok)=>assert.ok(ok,name));});
