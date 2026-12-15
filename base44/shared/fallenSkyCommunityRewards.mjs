// Deterministic reward policy; callers must supply server-verified eligibility,
// persisted events, server time and server ID. This module grants nothing.
export const PARTY_XP_CAP = 0.5;
export const PARTY_CAPACITY = 10;
export function partyXpFactor(activeEligibleCount) {
  if (!Number.isSafeInteger(activeEligibleCount) || activeEligibleCount < 1 || activeEligibleCount > PARTY_CAPACITY) throw new RangeError('Invalid active party count');
  return 1 + Math.min(PARTY_XP_CAP, (activeEligibleCount - 1) * 0.1);
}
export const EVENT_PRESETS = Object.freeze({
  doubleXp: Object.freeze({xp:2,loot:1,gold:1,contribution:1}),
  celestialBlessing: Object.freeze({xp:3,loot:1,gold:1,contribution:1}),
  goldenHour: Object.freeze({xp:1,loot:1,gold:2,contribution:1}),
});
const keys = ['xp','loot','gold','contribution'];
const neutral = () => ({xp:1,loot:1,gold:1,contribution:1});
export function validRewardEvent(event) {
  return event && typeof event.id==='string' && event.id.length>0 && event.id.length<=128 &&
    Number.isSafeInteger(event.startsAt) && Number.isSafeInteger(event.endsAt) && event.startsAt>=0 && event.endsAt>event.startsAt &&
    (event.serverId==='all'||['1','2','3'].includes(event.serverId)) &&
    event.rates && keys.every(k=>Number.isFinite(event.rates[k])&&event.rates[k]>=1&&event.rates[k]<=1000);
}
// Overlapping events use the greatest applicable factor per reward type,
// not multiplicative stacking. Ends are exclusive, so expiry restores rates.
export function effectiveEventRates(events, now, serverId) {
  if (!Number.isSafeInteger(now)||!['1','2','3'].includes(serverId)||!Array.isArray(events)) throw new TypeError('Invalid event context');
  const result=neutral();
  for(const e of events) {
    if(!validRewardEvent(e)||e.cancelled===true||e.startsAt>now||now>=e.endsAt||(e.serverId!=='all'&&e.serverId!==serverId))continue;
    for(const k of keys)result[k]=Math.max(result[k],e.rates[k]);
  }
  return result;
}
