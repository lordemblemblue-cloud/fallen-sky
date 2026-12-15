// Browser-local rested XP, isolated per active account and character.
// The legacy global pool was filled at a demo rate; it is retained on disk
// but not assigned to arbitrary characters. Competitive rewards need a server clock.
import { characterScopedStorage, subscribeCharacterChange, getActiveId } from './characterStorage';

const storage = characterScopedStorage('wwm_rested_xp_scoped_v2');
const PCT_PER_MIN = 0.1;
const MAX_PCT = 100;
const HEARTBEAT_MS = 30000;
const fresh = () => ({restedPct:0,lastSeenAt:Date.now()});
const load = () => {
  try {
    const p = JSON.parse(storage.get() || 'null');
    if (p) return {
      restedPct:Math.max(0,Math.min(MAX_PCT,Number.isFinite(p.restedPct)?p.restedPct:0)),
      lastSeenAt:Number.isFinite(p.lastSeenAt)&&p.lastSeenAt>0?Math.min(p.lastSeenAt,Date.now()):Date.now(),
    };
  } catch {}
  return fresh();
};
let state = load();
let online = false;
let accrualPending = false;
let timer = null;
const listeners = new Set();
const persist = () => storage.set(JSON.stringify(state));
const notify = () => listeners.forEach(fn=>fn({...state}));
const emit = () => { persist(); notify(); };
const realCharacter = () => getActiveId() !== '__default__';

// Accrue only at world entry, or on a change of active character while in world.
export function accrueRestedFromOfflineTime() {
  if (!online || !realCharacter() || !accrualPending) return;
  accrualPending = false;
  const now = Date.now();
  const offlineMin = Math.max(0,now-state.lastSeenAt)/60000;
  state = {restedPct:Math.min(MAX_PCT,state.restedPct+offlineMin*PCT_PER_MIN),lastSeenAt:now};
  emit();
}
export function touchLastSeen() {
  if (!online || !realCharacter()) return;
  state = {...state,lastSeenAt:Date.now()};
  persist();
}
export function startRestedWorldSession() {
  if (online) return;
  online = true;
  accrualPending = true;
  state = load();
  accrueRestedFromOfflineTime();
  notify();
  if (typeof window !== 'undefined') {
    timer = window.setInterval(touchLastSeen,HEARTBEAT_MS);
    window.addEventListener('pagehide',touchLastSeen);
  }
}
export function stopRestedWorldSession() {
  if (!online) return;
  touchLastSeen();
  online = false;
  accrualPending = false;
  if (typeof window !== 'undefined') {
    if (timer !== null) window.clearInterval(timer);
    window.removeEventListener('pagehide',touchLastSeen);
  }
  timer = null;
}
subscribeCharacterChange(()=>{
  // The scoped storage key has already changed. Never flush the previous
  // character's in-memory pool into the newly selected character.
  state = load();
  if (online) { accrualPending = true; accrueRestedFromOfflineTime(); }
  else notify();
});
export function getRestedPct() { return state.restedPct; }
export function consumeRestedForGain(xpGained,xpForNext) {
  if (!online || !realCharacter() || !Number.isFinite(xpGained) || !Number.isFinite(xpForNext) ||
      xpGained<=0 || xpForNext<=0 || state.restedPct<=0) return 0;
  const bonus=Math.floor(Math.min(state.restedPct/100*xpForNext,xpGained*0.5)+1e-9);
  if(bonus<=0)return 0;
  state={...state,restedPct:Math.max(0,state.restedPct-bonus/xpForNext*100)};
  emit();
  return bonus;
}
export function subscribeRestedXP(fn) {
  listeners.add(fn);fn({...state});return ()=>listeners.delete(fn);
}
