// MAP01's atlas data: where every map package sits in the world. MAP01 fills it (placements, footprints, buffers,
// the portal graph); until then no package is placed, and the dev map lab previews packages in their own local frame.
import { ATLAS_FRAME } from '../atlasFrame.mjs';

export const WORLD_ATLAS_DATA = Object.freeze({
  frameId: ATLAS_FRAME.id,
  revision: 'contract-only (MAP01 data not yet added)',
  packages: Object.freeze({}),
});
