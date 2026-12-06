// The Conduit's cues, from recordings (owner, 2026-12-05: no synthesized sounds in Duelist Adventure). It borrows the
// Duelist AudioContext, master gain and loaded recordings (client/audio.mjs); no context, timer or request of its own.
// A cue whose recording is not there (not recorded or not loaded yet) is silent.
//
//   step: conduitStepConcrete / conduitStepMetal (by the floor's surface), pitched up from above and down from below
//   pad:  conduitPad
//   ambience loops: reactor → conduitReactor, undercroft → conduitUndercroft, fan → conduitFan
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
export const CONDUIT_RECORDINGS=Object.freeze({
  stepConcrete:'conduitStepConcrete',stepMetal:'conduitStepMetal',pad:'conduitPad',
  reactor:'conduitReactor',undercroft:'conduitUndercroft',fan:'conduitFan',
});
const AMBIENCE=Object.freeze({reactor:CONDUIT_RECORDINGS.reactor,undercroft:CONDUIT_RECORDINGS.undercroft,fan:CONDUIT_RECORDINGS.fan});
// a cue's recording and its playback rate: a step heard from above is a little higher, from below a little lower
export function conduitCueRecording(kind,options={}){
  if(kind==='step')return {name:options.surface==='metal'?CONDUIT_RECORDINGS.stepMetal:CONDUIT_RECORDINGS.stepConcrete,
    rate:options.vertical==='above'?1.16:options.vertical==='below'?.81:1};
  if(kind==='pad')return {name:CONDUIT_RECORDINGS.pad,rate:1};
  if(Object.hasOwn(AMBIENCE,kind))return {name:AMBIENCE[kind],rate:1};
  return null;
}
// getSample(name): the loaded recording { gain, buffers } or null (audio.mjs)
export function createConduitAudioBank(ctx,master,getSample=()=>null){
  const voices=new Set(),loops=new Map();
  let disposed=false;
  function voice(kind,p,options={},loop=false){
    if(disposed||ctx.state!=='running'||!valid(p)||voices.size>=24)return null;
    const cue=conduitCueRecording(kind,options);
    const sample=cue&&getSample(cue.name);
    if(!sample||!sample.buffers?.length)return null;
    const source=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter(),pan=ctx.createPanner();
    source.buffer=sample.buffers[loop?0:(Math.random()*sample.buffers.length)|0];source.loop=loop;
    if(source.playbackRate)source.playbackRate.value=cue.rate*(loop?1:1+(Math.random()*2-1)*.03);
    // the filter only muffles a cue heard through a wall or a floor (a recording, not a synthesized tone)
    filter.type='lowpass';filter.frequency.value=clamp(Number.isFinite(options.cutoff)?options.cutoff:6500,150,10000);
    pan.panningModel='HRTF';pan.distanceModel='inverse';pan.refDistance=3;pan.rolloffFactor=.85;
    pan.positionX.value=p.x;pan.positionY.value=p.y;pan.positionZ.value=p.z;
    gain.gain.value=0;
    const level=clamp(Number.isFinite(options.gain)?options.gain:.5,0,1)*(sample.gain??1);
    gain.gain.setTargetAtTime(level,ctx.currentTime,.015);
    source.connect(filter).connect(gain).connect(pan).connect(master);
    let stopped=false,cleaned=false;
    const v={source,gain,gainScale:sample.gain??1,stop(immediate=false){
      if(stopped){if(immediate)cleanup();return;}stopped=true;
      if(!immediate)gain.gain.setTargetAtTime(0,ctx.currentTime,.035);
      try{source.stop(ctx.currentTime+(immediate?0:.15));}catch{/* already ended */}
      if(immediate)cleanup();
    }};
    function cleanup(){if(cleaned)return;cleaned=true;source.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();voices.delete(v);}
    source.onended=cleanup;voices.add(v);source.start(0,loop?Math.random()*Math.max(0,(source.buffer.duration||0)-.1):0);return v;
  }
  return {
    play(kind,p,options={}){
      if(kind!=='step'&&kind!=='pad')return false;
      const normalized={...options,surface:options.surface==='metal'?'metal':'concrete',vertical:options.vertical==='above'||options.vertical==='below'?options.vertical:'same'};
      return !!voice(kind,p,normalized);
    },
    setAmbience(sources){
      if(disposed)return;
      const desired=new Map(sources.filter(s=>valid(s)&&Object.hasOwn(AMBIENCE,s.kind)&&typeof s.id==='string').slice(0,2).map(s=>[s.id,s]));
      for(const [id,v] of loops)if(!desired.has(id)){v.stop();loops.delete(id);}
      for(const [id,s] of desired){
        let v=loops.get(id);
        if(!v){v=voice(s.kind,s,{gain:s.gain,cutoff:1800},true);if(v)loops.set(id,v);}
        if(v)v.gain.gain.setTargetAtTime(clamp(Number.isFinite(s.gain)?s.gain:0,0,.05)*v.gainScale,ctx.currentTime,.12);
      }
    },
    dispose(){if(disposed)return;disposed=true;for(const v of [...voices])v.stop(true);loops.clear();}
  };
}
