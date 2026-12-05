import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegularBattleMusic} from '../src/components/game3d/audio/regularBattleMusic.mjs';

test('exploration rotates, retains position after long combat, changes gain and disposes', async()=>{
  let t=0,id=0;
  const timers=new Map(),audios=[];
  const clock={setInterval(fn){timers.set(++id,fn);return id;},clearInterval(i){timers.delete(i);}};
  const tick=ms=>{t+=ms;for(const fn of [...timers.values()])fn();};
  const makeAudio=src=>{
    const events=new Map();
    const a={src,volume:0,currentTime:0,paused:true,play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;},addEventListener(k,fn){events.set(k,fn);},removeEventListener(k){events.delete(k);},emit(k){events.get(k)?.();}};
    audios.push(a);return a;
  };
  const music=createRegularBattleMusic({tracks:['moonlit-1','moonlit-2'],volume:.2,resetMs:Infinity,fadeInMs:1500,fadeOutMs:1200,makeAudio,clock,now:()=>t});
  music.enter();await Promise.resolve();tick(1500);
  assert.equal(audios[0].volume,.2);
  audios[0].emit('ended');await Promise.resolve();tick(1500);
  assert.equal(audios[1].src,'moonlit-2');
  audios[1].currentTime=42;
  music.exit();tick(1200);assert.equal(audios[1].paused,true);
  tick(600000);music.enter();await Promise.resolve();tick(1500);
  assert.equal(audios.length,2);assert.equal(audios[1].currentTime,42);
  music.setVolume(0);tick(200);assert.equal(audios[1].volume,0);
  music.setVolume(.2);tick(200);assert.equal(audios[1].volume,.2);
  music.exit({immediate:true});assert.equal(audios[1].paused,true);assert.equal(audios[1].volume,0);
  music.enter();await Promise.resolve();audios[1].emit('ended');await Promise.resolve();tick(1500);
  assert.equal(audios[2].src,'moonlit-1');
  music.dispose();assert.ok(audios.every(a=>a.paused));assert.equal(timers.size,0);
});
