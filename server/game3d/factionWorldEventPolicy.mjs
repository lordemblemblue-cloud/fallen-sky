// Pure policy. Only trusted server projections may be supplied.
// No wallet writes, election persistence, combat application or capture authority.
export const FACTION_VICE_LIMIT = 15;
export const CREATION_FACTION_IDS = Object.freeze(['AXE_Faction_1','AXE_Faction_2','AXE_Faction_3']);
export const IN_GAME_FACTION_ID = 'AXE_Faction_4'; // provisional internal identifier, not a selectable race
export const WORLD_FACTION_IDS = Object.freeze([...CREATION_FACTION_IDS, IN_GAME_FACTION_ID]);
const factionIds = new Set(WORLD_FACTION_IDS);
export const isCharacterCreationFaction = id => CREATION_FACTION_IDS.includes(id);
export const isWorldFaction = id => factionIds.has(id);
export const HOMELAND_INVASION_BONUS = Object.freeze({
  attackPercent: 15, criticalStrikePercent: 5, criticalDefensePercent: 5,
});
export const ONLINE_PVE_BONUS = Object.freeze({
  attackPercent: 7, criticalStrikePercent: 3, criticalDefensePercent: 3,
});
export const PARTICIPANT_PVP_BONUS = Object.freeze({
  damagePercent: 15, defensePercent: 10, hitChancePercent: 10, dodgeRatePercent: 10,
});
// Provisional pending owner confirmation: reduced PvP tier is 70% of full.
export const ONLINE_PVP_BONUS = Object.freeze({
  damagePercent: 10.5, defensePercent: 7, hitChancePercent: 7, dodgeRatePercent: 7,
});
export const OCCUPATION_REVENUE_BASIS_POINTS = 1000;
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);

function activeForeignCapture(row, factionId, objective, now) {
  return !!row && validId(row.townId) && validId(row.captureId) &&
    factionIds.has(factionId) && row.controllerFactionId === factionId &&
    factionIds.has(row.homeFactionId) && row.homeFactionId !== factionId &&
    row.objective === objective && row.outcome === 'victory' &&
    Number.isSafeInteger(now) && Number.isSafeInteger(row.startsAt) &&
    Number.isSafeInteger(row.expiresAt) && row.startsAt <= now && now < row.expiresAt;
}

// Snapshot must contain only current ownership per town/objective, not history.
// Ambiguous duplicates fail closed, including contradictory controllers.
function uniqueObjectiveRows(rows, objective) {
  const byTown = new Map(), duplicates = new Set();
  if (!Array.isArray(rows)) return [];
  for (const row of rows) {
    if (!row || row.objective !== objective || !validId(row.townId)) continue;
    if (byTown.has(row.townId)) duplicates.add(row.townId);
    else byTown.set(row.townId, row);
  }
  const unique = [...byTown.values()].filter(row => !duplicates.has(row.townId));
  const counts = new Map();
  for (const row of unique) counts.set(row.captureId, (counts.get(row.captureId) || 0) + 1);
  return unique.filter(row => counts.get(row.captureId) === 1);
}

// Eligibility is projected from the authoritative event snapshot for this
// character and capture, not current login, local kills or client claims.
export function invasionBonusAt({ captures, player, mode, now } = {}) {
  if (!player || !validId(player.id) || !factionIds.has(player.factionId) ||
      !['pve','pvp'].includes(mode) || !Number.isSafeInteger(now)) return null;
  const full = mode === 'pvp' ? PARTICIPANT_PVP_BONUS : HOMELAND_INVASION_BONUS;
  const reduced = mode === 'pvp' ? ONLINE_PVP_BONUS : ONLINE_PVE_BONUS;
  const totals = Object.fromEntries(Object.keys(full).map(key => [key, 0]));
  let fullArmories = 0, partialArmories = 0;
  for (const row of uniqueObjectiveRows(captures, 'armory')) {
    if (!activeForeignCapture(row, player.factionId, 'armory', now)) continue;
    const e = row.eligibility;
    if (!e || e.characterId !== player.id || e.captureId !== row.captureId ||
        e.factionId !== player.factionId || e.onlineAtCapture !== true) continue;
    const participated = e.participated === true;
    if (participated) fullArmories++; else partialArmories++;
    const bonus = participated ? full : reduced;
    for (const key of Object.keys(totals)) totals[key] += bonus[key];
  }
  return { mode, fullArmories, partialArmories, bonuses: totals };
}

// A town sale can be charged only against its own currently captured treasury.
// The existing revenue quote remains a calculation, not a settlement. The
// approved base, authorized term roster and sale receipt must be server-owned.
export function quoteCapturedTownRevenue({ captures, townId, factionId, eligibleAmount, recipientIds, now } = {}) {
  if (!validId(townId)) return null;
  const row = uniqueObjectiveRows(captures, 'treasury').find(entry => entry.townId === townId);
  if (!activeForeignCapture(row, factionId, 'treasury', now)) return null;
  const quote = quoteLeadershipRevenue(eligibleAmount, recipientIds);
  return quote ? { townId, captureId: row.captureId, factionId, ...quote } : null;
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
