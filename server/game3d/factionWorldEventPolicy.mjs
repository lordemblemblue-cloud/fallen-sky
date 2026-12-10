// Pure policy only. Inputs must come from trusted server state, never a browser.
// No wallet writes, election persistence, or invasion authority in this module.
export const FACTION_VICE_LIMIT = 15;
export const HOMELAND_INVASION_BONUS = Object.freeze({
  attackPercent: 15,
  criticalStrikePercent: 5,
  criticalDefensePercent: 5,
});
export const OCCUPATION_REVENUE_BASIS_POINTS = 1000;
const factionIds = new Set(['AXE_Faction_1','AXE_Faction_2','AXE_Faction_3']);
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);

// Explicit expiration is required; no stacking or default indefinite buffs.
export function invasionBonusAt(record, factionId, now) {
  if (!factionIds.has(factionId) || !record || record.winnerFactionId !== factionId ||
      record.outcome !== 'victory' || !factionIds.has(record.defenderFactionId) ||
      record.defenderFactionId === factionId || !Number.isSafeInteger(now) ||
      !Number.isSafeInteger(record.startsAt) || !Number.isSafeInteger(record.expiresAt) ||
      record.startsAt > now || now >= record.expiresAt) return null;
  return HOMELAND_INVASION_BONUS;
}

// Proposed settlement math only: caller supplies the approved eligible base
// and roster from an atomic authoritative transaction. No debit or credit.
export function quoteLeadershipRevenue(eligibleAmount, recipientIds) {
  if (!Number.isSafeInteger(eligibleAmount) || eligibleAmount < 0 ||
      !Array.isArray(recipientIds) || recipientIds.length < 1 ||
      recipientIds.length > FACTION_VICE_LIMIT + 1 ||
      !recipientIds.every(validId) ||
      new Set(recipientIds).size !== recipientIds.length) return null;
  const pool = Math.floor(eligibleAmount / 10);
  const sorted = [...recipientIds].sort();
  const share = Math.floor(pool / sorted.length);
  const remainder = pool % sorted.length;
  return { pool, payouts: sorted.map((id, i) => ({
    id, amount: share + (i < remainder ? 1 : 0),
  })) };
}

// Authorization predicate for a trusted snapshot; concurrent writes must
// independently enforce the cap and current term in the database.
export function canAppointVice({ actor, candidate, faction, termId, now } = {}) {
  if (!actor || !candidate || !faction || !factionIds.has(faction.id) ||
      !validId(actor.id) || !validId(candidate.id) || actor.id === candidate.id ||
      actor.factionId !== faction.id || candidate.factionId !== faction.id ||
      actor.id !== faction.leaderId || !validId(termId) || termId !== faction.termId ||
      !Number.isSafeInteger(now) || !Number.isSafeInteger(faction.termStartsAt) ||
      !Number.isSafeInteger(faction.termEndsAt) || now < faction.termStartsAt ||
      now >= faction.termEndsAt || !Array.isArray(faction.viceIds) ||
      faction.viceIds.length >= FACTION_VICE_LIMIT ||
      !faction.viceIds.every(validId) ||
      new Set(faction.viceIds).size !== faction.viceIds.length ||
      faction.viceIds.includes(actor.id) || faction.viceIds.includes(candidate.id)) return false;
  return true;
}
