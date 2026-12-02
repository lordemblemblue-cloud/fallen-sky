const OPENING_ROAD_Z = Object.freeze([12, 8, 4, 0, -4, -8]);
const CLEARING_CENTER = Object.freeze({ x: 0, z: -26 });
const CLEARING_GRID_X = Object.freeze([-14, -10, -6, -2, 2, 6, 10, 14]);
const CLEARING_GRID_Z = Object.freeze([-12, -16, -20, -24, -28, -32, -36, -40]);

export const FALLEN_SKY_OPENING_PILOT_INFO = Object.freeze({
  id: "opening-forest-road-lunar-clearing",
  title: "Opening forest road and lunar clearing",
  status: "local-authoring-proposal",
  coordinateSystem: "meters; Y up; +Z north; X east",
  source: "Fallen_Sky_Advanced_Modular_World_Master_Prompts.md, MAP02 and MAP03",
  sourceMeasurements: Object.freeze({
    openingTrailLengthMeters: Object.freeze([15, 25]),
    roadWidthMeters: Object.freeze([3, 5]),
    streamWadeDepthMeters: Object.freeze([0.1, 0.25]),
    clearingDiameterMeters: Object.freeze([24, 34]),
    candidateArenaDiameterMeters: Object.freeze([30, 40]),
  }),
  proposedLayout: Object.freeze({
    roadLengthMeters: 24,
    roadModuleWidthMeters: 4,
    clearingCenter: CLEARING_CENTER,
    clearingFootprintMeters: Object.freeze({ width: 32, depth: 32 }),
    arenaScale: 1.65,
    playerStart: Object.freeze({ x: 0, y: 0, z: 13 }),
    merchantStaging: Object.freeze({ x: -18, y: 0, z: 0 }),
    streamCrossing: Object.freeze({ x: 0, y: 0, z: 2, yawDegrees: 90 }),
  }),
  integration: "Visual blockout only: no player, NPC, quest trigger, checkpoint, navmesh or production entry is included.",
});

function entry(instanceId, uploadId, x, z, options = {}) {
  const y = Number(options.y ?? 0);
  const rotY = Number(options.rotY ?? 0);
  const scale = Number(options.scale ?? 1);
  const seed = 1037 + instanceId.split(":").reduce((sum, part) => sum + part.charCodeAt(0), 0);
  return {
    instanceId,
    uploadId,
    position: { x, y, z },
    state: {
      seed,
      transform: { posX: x, posY: y, posZ: z, rotY, scale },
    },
  };
}

export function createFallenSkyOpeningPilotManifest() {
  const entries = [];
  const add = (id, uploadId, x, z, options) => entries.push(entry(id, uploadId, x, z, options));

  // MAP02: a source-sized 24 m road, forest floor, merchant staging and a ford.
  let groundIndex = 0;
  for (const z of OPENING_ROAD_Z) {
    for (const x of [-20, -16, -12, -8, -4, 4, 8, 12, 16, 20]) {
      const overlapsRiverBank = x > -14 && x < 14 && z > -7 && z < 11;
      if (overlapsRiverBank) continue;
      add(`map02:forest-floor:${groundIndex++}`, "A14", x, z);
    }
  }
  OPENING_ROAD_Z.forEach((z, index) => {
    // The two ford tiles share the source-proposed 0.12 m crossing height.
    add(`map02:road:${index + 1}`, "A01", 0, z, { y: z === 0 || z === 4 ? 0.12 : 0 });
  });
  add("map02:stream-crossing", "A43", 0, 2, { rotY: 90 });
  add("map02:merchant-staging", "A54", -18, 0);

  let forestPropIndex = 0;
  for (const [x, z] of [
    [-18, 12], [18, 12], [-18, 4], [18, 4], [-18, -4], [18, -4],
  ]) add(`map02:pine:${forestPropIndex++}`, "A21", x, z);
  for (const [x, z] of [
    [-12, 12], [12, 12], [-12, -8], [12, -8],
  ]) add(`map02:broadleaf:${forestPropIndex++}`, "A19", x, z);
  for (const [x, z] of [
    [-8, 12], [8, 12], [-8, -8], [8, -8], [-16, 0],
  ]) add(`map02:understory:${forestPropIndex++}`, "A23", x, z);
  add("map02:split-boulder", "A27", -6, -8);
  add("map02:east-cliff", "A28", 22, -2, { rotY: 90 });
  add("map02:west-cliff", "A28", -22, -2, { rotY: 90 });
  add("map02:merchant-lantern", "A50", -10, 0);
  add("map02:road-sign", "A51", 4, 12, { rotY: 90 });

  // MAP03: a 32 m clipped lunar clearing. The 30.36 m arena sits inside it;
  // source text flags these dimensions for survey rather than canon approval.
  let lunarTileIndex = 0;
  for (const z of CLEARING_GRID_Z) {
    for (const x of CLEARING_GRID_X) {
      if (Math.hypot(x - CLEARING_CENTER.x, z - CLEARING_CENTER.z) > 15.5) continue;
      add(`map03:lunar-grass:${lunarTileIndex++}`, "A15", x, z);
    }
  }
  add("map03:boss-arena", "A62", CLEARING_CENTER.x, CLEARING_CENTER.z, { scale: 1.65, y: 0.02 });
  add("map03:moon-sanctuary", "A63", CLEARING_CENTER.x, CLEARING_CENTER.z);

  return { schemaVersion: 1, units: "meters", chunkSize: 64, entries };
}
