export const FALLEN_SKY_TERRAIN_SCULPT_LIMITS = Object.freeze({
  maxDabs: 1024,
  minRadius: 0.1,
  maxRadius: 24,
  minAmount: 0.01,
  maxAmount: 1,
  maxCoordinate: 10000,
  maxCumulativeOffset: 8,
});

const isFiniteNumber = (value) => Number.isFinite(Number(value));

export function validateTerrainSurfaceEdits(edits) {
  const errors = [];
  if (!Array.isArray(edits)) {
    return { valid: false, errors: ["Terrain edits must be an array."] };
  }
  if (edits.length > FALLEN_SKY_TERRAIN_SCULPT_LIMITS.maxDabs) {
    errors.push("A module can store at most 1024 terrain brush dabs.");
  }
  edits.slice(0, FALLEN_SKY_TERRAIN_SCULPT_LIMITS.maxDabs).forEach((edit, index) => {
    if (!edit || typeof edit !== "object") {
      errors.push("Terrain brush dab " + index + " must be an object.");
      return;
    }
    if (!isFiniteNumber(edit.x) || Math.abs(Number(edit.x)) > FALLEN_SKY_TERRAIN_SCULPT_LIMITS.maxCoordinate) {
      errors.push("Terrain brush dab " + index + " has an invalid X coordinate.");
    }
    if (!isFiniteNumber(edit.z) || Math.abs(Number(edit.z)) > FALLEN_SKY_TERRAIN_SCULPT_LIMITS.maxCoordinate) {
      errors.push("Terrain brush dab " + index + " has an invalid Z coordinate.");
    }
    if (!isFiniteNumber(edit.radius) || Number(edit.radius) < FALLEN_SKY_TERRAIN_SCULPT_LIMITS.minRadius
      || Number(edit.radius) > FALLEN_SKY_TERRAIN_SCULPT_LIMITS.maxRadius) {
      errors.push("Terrain brush dab " + index + " radius must be between 0.1 and 24 meters.");
    }
    if (!isFiniteNumber(edit.amount) || Number(edit.amount) < FALLEN_SKY_TERRAIN_SCULPT_LIMITS.minAmount
      || Number(edit.amount) > FALLEN_SKY_TERRAIN_SCULPT_LIMITS.maxAmount) {
      errors.push("Terrain brush dab " + index + " height change must be between 0.01 and 1 meter.");
    }
    if (edit.mode !== "raise" && edit.mode !== "lower") {
      errors.push("Terrain brush dab " + index + " mode must be raise or lower.");
    }
  });
  return { valid: errors.length === 0, errors };
}

export function normalizeTerrainSurfaceEdits(edits) {
  const validation = validateTerrainSurfaceEdits(edits);
  if (!validation.valid) throw new RangeError(validation.errors.join(" "));
  return edits.map((edit) => ({
    x: Number(edit.x),
    z: Number(edit.z),
    radius: Number(edit.radius),
    amount: Number(edit.amount),
    mode: edit.mode,
  }));
}

function smoothFalloff(distance, radius) {
  const t = Math.max(0, Math.min(1, 1 - distance / radius));
  return t * t * (3 - 2 * t);
}

export function applyTerrainSurfaceEditsToGeometry(geometry, edits) {
  const positions = geometry?.attributes?.position;
  if (!positions || !edits?.length) return false;

  for (let vertex = 0; vertex < positions.count; vertex++) {
    const x = positions.getX(vertex);
    const z = positions.getZ(vertex);
    let offset = 0;
    for (const edit of edits) {
      const dx = x - edit.x;
      const dz = z - edit.z;
      const distance = Math.sqrt(dx * dx + dz * dz);
      if (distance >= edit.radius) continue;
      const direction = edit.mode === "raise" ? 1 : -1;
      offset += direction * edit.amount * smoothFalloff(distance, edit.radius);
    }
    const clampedOffset = Math.max(
      -FALLEN_SKY_TERRAIN_SCULPT_LIMITS.maxCumulativeOffset,
      Math.min(FALLEN_SKY_TERRAIN_SCULPT_LIMITS.maxCumulativeOffset, offset),
    );
    if (clampedOffset !== 0) positions.setY(vertex, positions.getY(vertex) + clampedOffset);
  }

  positions.needsUpdate = true;
  geometry.computeVertexNormals?.();
  geometry.computeBoundingBox?.();
  geometry.computeBoundingSphere?.();
  return true;
}
