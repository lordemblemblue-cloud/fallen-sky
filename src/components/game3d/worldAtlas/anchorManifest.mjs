// The anchor manifest every map package returns (owner prompt book p.4 "Anchor manifest (example schema)"):
//   mapId, anchorId, existingOrProposed, questIds, reality, position[x,y,z], rotation, boundingBoxMeters,
//   approachWidth, clearanceHeight, colliderId, navmeshRegion, visibilityCondition, prerequisite, checkpointId, exitId,
//   evidenceEvent, sourceRevision, testStatus.
// "Store per-state variants separately and never assign new narrative IDs without approval": a state variant is its own
// row (optional `variant`, default 'base'), and an id the sources do not already hold is PROPOSED until the owner
// approves it. Positions are metres in the package's local frame (local zero at its entrance/road datum; MAP01's frame
// is the world frame); rotation is [x, y, z] degrees, y the yaw (0 faces +Z north, 90 faces +X east).
import { MAP_ID_PATTERN, REALITIES, STORY_ID_PATTERN } from './mapPackageContract.mjs';
import { localToWorld } from './atlasFrame.mjs';

export const ANCHOR_FIELDS = Object.freeze([
  'mapId', 'anchorId', 'existingOrProposed', 'questIds', 'reality', 'position', 'rotation', 'boundingBoxMeters',
  'approachWidth', 'clearanceHeight', 'colliderId', 'navmeshRegion', 'visibilityCondition', 'prerequisite',
  'checkpointId', 'exitId', 'evidenceEvent', 'sourceRevision', 'testStatus',
]);

/** 'shared': the same transform in every reality the story pairs at this place (one immutable heightfield, MODULE 01). */
export const ANCHOR_REALITIES = Object.freeze([...REALITIES, 'shared']);
export const ANCHOR_ORIGINS = Object.freeze(['EXISTING', 'PROPOSED']);
export const ANCHOR_TEST_STATUSES = Object.freeze(['UNSURVEYED', 'UNTESTED', 'PASS', 'FAIL', 'BLOCKED']);
export const ANCHOR_ID_PATTERN = /^[A-Z][A-Z0-9_]*$/;

const NULLABLE_STRING_FIELDS = ['colliderId', 'navmeshRegion', 'visibilityCondition', 'prerequisite', 'checkpointId',
  'exitId', 'evidenceEvent'];
const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every(isFiniteNumber);

/**
 * Check manifest rows. Returns { ok, errors, proposed, keys }:
 * `proposed` lists the PROPOSED anchor ids (for the owner), `keys` the unique row keys mapId/anchorId/reality/variant.
 * Options: mapId (every row must belong to it), knownExistingIds (a Set: EXISTING ids must be in it, when given).
 */
export function validateAnchorManifest(rows, { mapId = null, knownExistingIds = null } = {}) {
  const errors = [];
  const proposed = new Set();
  const keys = new Set();
  if (!Array.isArray(rows)) return { ok: false, errors: ['the manifest must be an array of rows'], proposed: [], keys: [] };
  rows.forEach((row, index) => {
    const at = `row ${index} (${row?.anchorId ?? '?'})`;
    if (!row || typeof row !== 'object') { errors.push(`${at}: not an object`); return; }
    for (const field of ANCHOR_FIELDS) if (!(field in row)) errors.push(`${at}: missing ${field}`);
    const extra = Object.keys(row).filter((k) => !ANCHOR_FIELDS.includes(k) && k !== 'variant' && k !== 'note');
    if (extra.length) errors.push(`${at}: unknown fields ${extra.join(', ')}`);
    if (!MAP_ID_PATTERN.test(String(row.mapId))) errors.push(`${at}: mapId ${row.mapId} is not MAP01-MAP45`);
    if (mapId && row.mapId !== mapId) errors.push(`${at}: mapId ${row.mapId} is not ${mapId}`);
    if (!ANCHOR_ID_PATTERN.test(String(row.anchorId))) errors.push(`${at}: anchorId must be UPPER_SNAKE_CASE`);
    if (!ANCHOR_ORIGINS.includes(row.existingOrProposed)) errors.push(`${at}: existingOrProposed must be EXISTING or PROPOSED`);
    if (row.existingOrProposed === 'PROPOSED') proposed.add(row.anchorId);
    if (row.existingOrProposed === 'EXISTING' && knownExistingIds && !knownExistingIds.has(row.anchorId)) {
      errors.push(`${at}: EXISTING id ${row.anchorId} is not in the sources; mark it PROPOSED for the owner`);
    }
    if (!Array.isArray(row.questIds) || !row.questIds.every((q) => STORY_ID_PATTERN.test(q))) {
      errors.push(`${at}: questIds must be M/S/D story ids`);
    }
    if (!ANCHOR_REALITIES.includes(row.reality)) errors.push(`${at}: reality must be one of ${ANCHOR_REALITIES.join(', ')}`);
    if (row.position === null) {
      if (row.testStatus !== 'UNSURVEYED') errors.push(`${at}: a null position is allowed only while UNSURVEYED`);
    } else if (!isVec3(row.position)) errors.push(`${at}: position must be [x, y, z] metres or null`);
    if (!(row.rotation === null || isVec3(row.rotation))) errors.push(`${at}: rotation must be [x, y, z] degrees or null`);
    if (!(row.boundingBoxMeters === null || (isVec3(row.boundingBoxMeters) && row.boundingBoxMeters.every((v) => v >= 0)))) {
      errors.push(`${at}: boundingBoxMeters must be [w, h, d] >= 0 or null`);
    }
    for (const f of ['approachWidth', 'clearanceHeight']) {
      if (!(row[f] === null || (isFiniteNumber(row[f]) && row[f] >= 0))) errors.push(`${at}: ${f} must be metres >= 0 or null`);
    }
    for (const f of NULLABLE_STRING_FIELDS) {
      if (!(row[f] === null || (typeof row[f] === 'string' && row[f].length > 0))) errors.push(`${at}: ${f} must be a string or null`);
    }
    if (typeof row.sourceRevision !== 'string' || !row.sourceRevision.trim()) errors.push(`${at}: sourceRevision is required`);
    if (!ANCHOR_TEST_STATUSES.includes(row.testStatus)) errors.push(`${at}: testStatus must be one of ${ANCHOR_TEST_STATUSES.join(', ')}`);
    if (row.variant !== undefined && !(typeof row.variant === 'string' && /^[a-z][a-z0-9-]*$/.test(row.variant))) {
      errors.push(`${at}: variant must be a lower-case word`);
    }
    const key = `${row.mapId}/${row.anchorId}/${row.reality}/${row.variant ?? 'base'}`;
    if (keys.has(key)) errors.push(`${at}: duplicate row ${key} (a state variant needs its own variant name)`);
    keys.add(key);
  });
  return { ok: errors.length === 0, errors, proposed: [...proposed].sort(), keys: [...keys] };
}

/** An anchor's world position by its package's atlas placement (null while unsurveyed). */
export function anchorWorldPosition(row, placement) {
  if (!row?.position || !placement) return null;
  return localToWorld(placement, row.position);
}

/** The rows that apply in a reality (its own rows plus 'shared' ones), one per anchor and variant. */
export function anchorsForReality(rows, reality) {
  return (rows || []).filter((r) => r.reality === reality || r.reality === 'shared');
}

/** A blank row with every field, for package authors: fill it in, never leave a field out. */
export function blankAnchorRow(mapId, anchorId) {
  return {
    mapId, anchorId, existingOrProposed: 'PROPOSED', questIds: [], reality: 'preserved', position: null, rotation: null,
    boundingBoxMeters: null, approachWidth: null, clearanceHeight: null, colliderId: null, navmeshRegion: null,
    visibilityCondition: null, prerequisite: null, checkpointId: null, exitId: null, evidenceEvent: null,
    sourceRevision: '', testStatus: 'UNSURVEYED',
  };
}
