// PRIVATE staging planners. All records must be loaded from authenticated
// authority and locked persistent state. Nothing here commits or grants money.
import {isWorldFaction, quoteLeadershipRevenue, FACTION_VICE_LIMIT} from './factionWorldEventPolicy.mjs';
const id = x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(x) && !['__anon__','__default__'].includes(x);
const time = x => Number.isSafeInteger(x) && x >= 0;
const objective = x => ['armory','treasury'].includes(x);
const deny = reason => ({ok:false,reason,productionReady:false});
const good = data => ({ok:true,...data,productionReady:false});
const same = (a,b,keys) => keys.every(k=>a[k]===b[k]);
const scopeKeys = ['scopeId','townId','objective'];
const distinct = xs => Array.isArray(xs) && xs.every(id) && new Set(xs).size===xs.length;
const liveTerm = (term, factionId, scopeId, now) => term && term.factionId===factionId &&
 term.scopeId===scopeId && id(term.termId) && id(term.leaderId) && distinct(term.viceIds) &&
 term.viceIds.length<=FACTION_VICE_LIMIT && !term.viceIds.includes(term.leaderId) &&
 time(term.startsAt) && time(term.endsAt) && term.startsAt<=now && now<term.endsAt;

// CAS transition. A world host must verify the capture receipt and supply
// current membership/attendance evidence. Scope can be global or lobby-local
// only after owner configuration. No default occupation lifetime.
export function planObjectiveCapture({current,receipt,now,expiresAt}={}) {
 if(!current || !receipt || !time(now) || !time(expiresAt) || expiresAt<=now ||
 !id(current.scopeId)||!id(current.townId)||!objective(current.objective)||
 !isWorldFaction(current.homeFactionId)||!isWorldFaction(current.controllerFactionId)||
 !time(current.revision)||current.revision===Number.MAX_SAFE_INTEGER) return deny('invalid_objective');
 if(receipt.verified!==true||!id(receipt.id)||!id(receipt.eventId)||
 !same(current,receipt,scopeKeys)||receipt.expectedRevision!==current.revision||
 receipt.previousControllerFactionId!==current.controllerFactionId||
 !isWorldFaction(receipt.winnerFactionId)||receipt.winnerFactionId===current.controllerFactionId||
 !time(receipt.eventStartedAt)||receipt.eventStartedAt>now||
 !time(receipt.occurredAt)||receipt.occurredAt!==now||
 receipt.outcome!=='victory') return deny('unverified_or_stale_capture');
 if(current.captureId===receipt.id)return deny('replayed_capture');
 const restored=receipt.winnerFactionId===current.homeFactionId;
 const next={scopeId:current.scopeId,townId:current.townId,objective:current.objective,
 homeFactionId:current.homeFactionId,controllerFactionId:receipt.winnerFactionId,
 captureId:receipt.id,eventId:receipt.eventId,eventStartedAt:receipt.eventStartedAt,revision:current.revision+1,
 outcome:restored?'restored':'victory',startsAt:now,expiresAt:restored?null:expiresAt};
 return good({expectedRevision:current.revision,uniqueReceiptKey:[current.scopeId,receipt.id],
 next,revokedCaptureId:current.captureId||null});
}

// No raw damage threshold: the authoritative host decides whether a meaningful
// activity qualifies using the configured event policy. Support is first-class.
export function projectCaptureEligibility({capture,character,attendance,contributions}={}) {
 if(!capture||capture.objective!=='armory'||capture.outcome!=='victory'||
 !id(capture.scopeId)||!id(capture.eventId)||!id(capture.captureId)||
 !time(capture.startsAt)||!time(capture.eventStartedAt)||capture.eventStartedAt>capture.startsAt||
 !character||!id(character.id)||
 character.factionId!==capture.controllerFactionId||
 !attendance||attendance.verified!==true||attendance.onlineAtCapture!==true||
 !same(capture,attendance,['scopeId','eventId','captureId'])||
 attendance.characterId!==character.id||attendance.factionId!==character.factionId||
 attendance.observedAt!==capture.startsAt) return null;
 const allowed=['damage','healing','defense','objective','support'];
 const qualifies=Array.isArray(contributions)&&contributions.some(e=>e&&e.verified===true&&
 e.qualifies===true&&id(e.id)&&same(capture,e,['scopeId','eventId','captureId'])&&
 e.characterId===character.id&&e.factionId===character.factionId&&
 allowed.includes(e.kind)&&time(e.occurredAt)&&e.occurredAt>=capture.eventStartedAt&&e.occurredAt<=capture.startsAt);
 return {characterId:character.id,captureId:capture.captureId,factionId:character.factionId,
 onlineAtCapture:true,participated:qualifies};
}

// Plan a balanced debit/credit from a real, reserved revenue source. The
// transaction must atomically lock sale, current objective, term and wallets,
// claim uniqueReceiptKey, verify funds and post all entries or none.
export function planTreasurySettlement({capture,sale,term,now}={}) {
 if(!capture||!sale||!time(now)||capture.objective!=='treasury'||
 capture.outcome!=='victory'||!id(capture.scopeId)||!id(capture.townId)||!id(capture.captureId)||
 !isWorldFaction(capture.homeFactionId)||!isWorldFaction(capture.controllerFactionId)||
 capture.homeFactionId===capture.controllerFactionId||!time(capture.startsAt)||
 !time(capture.expiresAt)||!time(capture.revision))return deny('invalid_treasury');
 if(sale.verified!==true||sale.status!=='settled'||sale.refunded!==false||
 !id(sale.id)||!id(sale.sourceWalletId)||!id(sale.currencyId)||
 !same(capture,sale,['scopeId','townId','captureId'])||
 sale.captureRevision!==capture.revision||!time(sale.settledAt)||
 sale.settledAt<capture.startsAt||sale.settledAt>=capture.expiresAt||
 now<sale.settledAt||now>=capture.expiresAt||
 !time(sale.eligibleAmount)||!time(sale.availableRevenue)||
 sale.eligibleAmount>sale.availableRevenue)return deny('unverified_sale_or_revenue');
 if(!liveTerm(term,capture.controllerFactionId,capture.scopeId,sale.settledAt)||
 !liveTerm(term,capture.controllerFactionId,capture.scopeId,now)||
 term.rosterVerified!==true||sale.termId!==term.termId||
 sale.rosterRevision!==term.rosterRevision||!time(term.rosterRevision))return deny('invalid_leadership_term');
 const members=[term.leaderId,...term.viceIds];
 // Explicit character-to-wallet mapping from the locked roster; IDs are not interchangeable.
 if(!Array.isArray(term.recipientWallets)||term.recipientWallets.length!==members.length||
 !term.recipientWallets.every(x=>x&&id(x.characterId)&&id(x.walletId))||
 !distinct(term.recipientWallets.map(x=>x.characterId))||
 !distinct(term.recipientWallets.map(x=>x.walletId))||
 !members.every(x=>term.recipientWallets.some(w=>w.characterId===x)))return deny('invalid_recipient_wallets');
 const recipients=term.recipientWallets.map(x=>x.walletId);
 if(recipients.includes(sale.sourceWalletId))return deny('self_funding');
 const quote=quoteLeadershipRevenue(sale.eligibleAmount,recipients);
 if(!quote)return deny('invalid_revenue_quote');
 // Rotate remainder by verified monotonic sale sequence, so alphabetical IDs
 // do not always receive extra units. Proposed rounding rule; no live payout.
 if(!time(sale.sequence))return deny('invalid_sale_sequence');
 const sorted=[...recipients].sort(), offset=sale.sequence%sorted.length;
 const share=Math.floor(quote.pool/sorted.length), extra=quote.pool%sorted.length;
 const credits=sorted.map((walletId,i)=>({walletId,delta:share+((i-offset+sorted.length)%sorted.length<extra?1:0)})).filter(e=>e.delta>0);
 const entries=quote.pool?[{walletId:sale.sourceWalletId,delta:-quote.pool},...credits]:[];
 return good({uniqueReceiptKey:[sale.scopeId,sale.id],captureRevision:capture.revision,
 rosterRevision:term.rosterRevision,currencyId:sale.currencyId,pool:quote.pool,entries});
}

// Tally only closed, verified elections. Return a tie instead of silently
// appointing someone; the owner has not selected a tie-breaking rule.
export function tallyFactionElection({election,ballots,now}={}) {
 if(!election||!id(election.id)||!id(election.scopeId)||!isWorldFaction(election.factionId)||
 !time(now)||!time(election.opensAt)||!time(election.closesAt)||
 election.opensAt>=election.closesAt||now<election.closesAt||
 election.rosterVerified!==true||!distinct(election.candidateIds)||
 !election.candidateIds.length||!Array.isArray(ballots))return deny('invalid_election');
 const counts=new Map(election.candidateIds.map(x=>[x,0])), voters=new Set(), receipts=new Set();
 for(const b of ballots){
  if(!b||b.verified!==true||!id(b.id)||!id(b.voterId)||b.eligible!==true||
  b.electionId!==election.id||b.scopeId!==election.scopeId||b.factionId!==election.factionId||
  !counts.has(b.candidateId)||!time(b.castAt)||b.castAt<election.opensAt||
  b.castAt>=election.closesAt||voters.has(b.voterId)||receipts.has(b.id))return deny('invalid_or_duplicate_ballot');
  voters.add(b.voterId);receipts.add(b.id);counts.set(b.candidateId,counts.get(b.candidateId)+1);
 }
 const results=[...counts].map(([candidateId,votes])=>({candidateId,votes})).sort((a,b)=>b.votes-a.votes||a.candidateId.localeCompare(b.candidateId));
 const leaders=results.filter(x=>x.votes===results[0].votes).map(x=>x.candidateId);
 return good({results,totalVotes:voters.size,status:!voters.size?'no_votes':leaders.length>1?'tie':'winner',
 winnerId:voters.size&&leaders.length===1?leaders[0]:null,tiedIds:voters.size&&leaders.length>1?leaders:[]});
}
