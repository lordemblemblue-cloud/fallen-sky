// Presentation-only timing: no input delay or authored clip/contact retiming.
export function combatBlendSeconds({hit,startAt=0,speed=1,airborne=false,branch=false}={}){
 const rate=Number.isFinite(speed)&&speed>0?speed:1;
 const windup=Number.isFinite(hit)?Math.max(0,hit-(Number.isFinite(startAt)?startAt:0))/rate:0;
 const cap=airborne||branch?0.12:0.10;
 return Math.max(.06,Math.min(cap,windup*.75));
}
export function bufferedFollowupDeadline(at, cancel, time, speed=1){
 const left=Math.max(0,(Number(cancel)||0)-(Number(time)||0))/Math.max(.1,Math.abs(Number(speed)||1));
 return at+Math.max(.6,Math.min(1.4,left+.15));
}
export function canSettleFinishedCombo(finished,active,{jumping=false}={}){
 return !!finished&&!!active&&!jumping&&finished.serial===active.serial&&finished.state===active.state&&
  (active.hitSent||active.noContact)&&!active.then;
}
