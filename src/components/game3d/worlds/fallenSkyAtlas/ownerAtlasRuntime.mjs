// The owner's Unified 3D World Atlas as the Fallen Sky play world (owner, 2026-12-03: "take the
// map, the biggest one of all of them, and integrate it into the new map of Fallen Sky").
// The world itself is the owner's page code, copied by tools/fallen-sky-atlas/import-owner-atlas.mjs
// into ownerAtlasWorld.mjs. This file only gives it the game's world interface (the one
// GameWorld3D uses for the streamed map): ground meshes and solid pieces near the player,
// focus updates, dispose; plus the page's per-frame world motion.
//
// Game rules applied to the owner's pieces (the same rules as the modular map's collision fix):
//   - ground = the terrain, the dirt roads and the top of every opaque piece: the feet take the
//     highest floor within a 1.1 m step;
//   - ground only = low pieces you can stand on (top within 1.1 m of the lowest ground around
//     them, 1 m wide or more both ways): yard slabs, paving, plinths and steps are walked onto;
//   - solid = every other opaque landmark piece in its real shape (oriented box,
//     round for upright cylinders and cones, torus rings as segments), tree trunks, rocks,
//     bamboo; a body column from 0.4 m to 1.7 m above the feet, so ankle-high pieces never stop
//     you and anything taller is a wall you can see;
//   - walked through = flat pieces (planes, rings), see-through pieces (glows, water, ink),
//     pieces that move (the spinning map beacons, armillary rings, wheels),
//     the roads, tree crowns, bushes, flowers, grass, clouds, vortices;
//   - the page's studio overlays (250 m planning grid, portal graph lines, the hidden planning
//     boxes of its collision layer) stay hidden, as its layer buttons can hide them.
import { buildOwnerAtlasWorld } from "./ownerAtlasWorld.mjs";
import { removeMap08RoadPlatform } from "./map08RoadPlatform.mjs";
import { MOON_FOUNDATION } from "./moonSanctumFoundation.mjs";
import { buildOwnerMoonSanctum, MOON_SANCTUM_SITE } from "../../story/threads/ownerMoonSanctumDragonFree.mjs";
import { buildTerritoryGatedTowns } from "./territoryGatedTowns.mjs";
import { installOwnerWaterCrossings } from "./bridgeKit/waterCrossings.mjs";
import { makeRoadClearanceGuard, readAtlasRoadSections } from "./landscaping/landscapeGeometry.mjs";
import { installRoadForgeTerrain } from "./roadForge/roadForgeTerrain.mjs";
import { installNaturalAtlasGrass } from "./landscaping/naturalAtlasGrass.mjs";
import { installAtlasSurfaceReview } from "./landscaping/atlasSurfaceReview.mjs";
import { installAtlasBotanicalReview } from "./landscaping/atlasBotanicalReview.mjs";
import { installAtlasReliefReview } from "./landscaping/atlasReliefReview.mjs";
import { installAtlasGardenLighting } from "./landscaping/atlasGardenLighting.mjs";
import { auditAtlasEnvironment } from "./landscaping/atlasEnvironmentAudit.mjs";
import { installBiomeTerrain, installBiomeSurface, installTerrainFacets, seatTownsOnTerrain, trimGrassToBiomes } from "./landscaping/atlasBiomeLandscape.mjs";
import { buildSculptedGround, installTerrainSculpt } from "./landscaping/atlasTerrainSculpt.mjs";
import { buildTrailProps } from "./landscaping/atlasMountainTrail.mjs";
import { installForestFloor } from "./landscaping/atlasForestFloor.mjs";
import { installAtlasWaterDepth } from "./landscaping/atlasWaterDepth.mjs";
import { installAtlasLowPolyForest } from "./landscaping/atlasLowPolyForest.mjs";
import { installAtlasStudioProps } from "./landscaping/atlasStudioProps.mjs";
import { createFloraMotion } from "./landscaping/floraMotion.mjs";
import { correctAtlasSites, releaseAtlasSites } from "./layout/atlasSiteCorrection.mjs";
import { replacePageScatter } from "./layout/atlasLegacyScatter.mjs";
import { installRoadEdges } from "./layout/atlasRoadVerges.mjs";
import { mergeAtlasSites, createAtlasSiteCulling } from "./performance/atlasDrawBudget.mjs";
import { installGridRaycast } from "./performance/gridRaycast.mjs";
import { freezeStaticMatrices } from "./performance/staticMatrixFreeze.mjs";
import { installAtlasLightPool } from "./performance/atlasLightPool.mjs";
/* global console */ // the build warnings below (.mjs files get no browser or Node globals from eslint.config.js)

export const OWNER_ATLAS_REGION_HALF_METERS = 980; // the page clamps its walker to +-980 m
export const OWNER_ATLAS_CELL_METERS = 64;
export const OWNER_ATLAS_STEP_UP_METERS = 1.1; // the game's floor step (WOLFVEIL_FLOOR_STEP_UP)
export const OWNER_MOON_SANCTUM_CLEAR_RADIUS_METERS = 0.5 * 1609.344;
const CELL_RADIUS = 2; // pieces within two cells of the player's cell (a 320 m square)
const FLAT_TYPES = new Set(["PlaneGeometry", "RingGeometry", "CircleGeometry", "ShapeGeometry"]);

/** The page's own walker start (its avatarGroup: x 0, z -14, on the ground). */
export function ownerAtlasStart(world) {
  return { x: 0, y: world.getTerrainHeight(0, -14) + 0.08, z: -14 };
}

/** The ground-probe index (performance/gridRaycast.mjs): on unless ?groundIndex=0 or options.groundIndex === false. */
export function groundIndexEnabled(options = {}) {
  if (options.groundIndex === false) return false;
  try {
    return !/(?:^|[?&])groundIndex=0(?:&|$)/.test(String(globalThis.location?.search || ""));
  } catch {
    return true;
  }
}

export function isInsideOwnerAtlasBounds(x, z, margin = 0) {
  const half = OWNER_ATLAS_REGION_HALF_METERS - Math.max(0, Number(margin) || 0);
  return Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= half && Math.abs(z) <= half;
}

function isSeeThrough(material) {
  const list = Array.isArray(material) ? material : [material];
  return list.some((m) => !m || m.transparent || m.opacity < 1 || m.wireframe || m.colorWrite === false);
}

// Owner, 2026-12-03 ("Open road gaps"): the page's roads run through the hub's north and south
// wall segments (it leaves gaps only east and west) and through a MAP04 siege city ruin. Each
// listed wall piece a road crosses is cut in two around the road: the road's 6.4 m plus 1 m a
// side stays open. The page's own code is not changed; the cut pieces keep its material.
export const OWNER_ROAD_GAP_PIECES = Object.freeze([
  Object.freeze({ map: "MAP05", width: 26, label: "hub wall segment" }),
  Object.freeze({ map: "MAP04", width: 11, label: "siege city ruin" }),
]);
const ROAD_GAP_HALF_METERS = 3.2 + 1;

function roadCentrePoints(world) {
  const points = [];
  for (const road of world.compactedRoadSegments || []) {
    const pos = road.geometry.attributes.position, rows = pos.count / 5;
    for (let r = 0; r + 1 < rows; r++) {
      const a = r * 5 + 2, b = a + 5;
      const ax = pos.getX(a), az = pos.getZ(a), bx = pos.getX(b), bz = pos.getZ(b);
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
      for (let i = 0; i < steps; i++) points.push([ax + (bx - ax) * i / steps, az + (bz - az) * i / steps]);
    }
  }
  return points;
}

function openOwnerRoadGaps(THREE, world) {
  const opened = [];
  const centre = roadCentrePoints(world);
  const local = new THREE.Vector3();
  for (const mapGroup of world.landmarksGroup.children) {
    const code = mapGroup.userData?.data?.code;
    const rules = OWNER_ROAD_GAP_PIECES.filter((rule) => rule.map === code);
    if (!rules.length) continue;
    for (const piece of [...mapGroup.children]) {
      const p = piece.geometry?.type === "BoxGeometry" ? piece.geometry.parameters : null;
      const rule = p && rules.find((r) => r.width === p.width);
      if (!rule || !piece.visible) continue;
      piece.updateMatrixWorld(true);
      const inverse = piece.matrixWorld.clone().invert();
      let lo = Infinity, hi = -Infinity;
      for (const [x, z] of centre) {
        local.set(x, piece.getWorldPosition(new THREE.Vector3()).y, z).applyMatrix4(inverse);
        if (Math.abs(local.z) <= p.depth / 2 + ROAD_GAP_HALF_METERS && Math.abs(local.x) <= p.width / 2 + ROAD_GAP_HALF_METERS) {
          lo = Math.min(lo, local.x); hi = Math.max(hi, local.x);
        }
      }
      if (lo > hi) continue;
      const parts = [[-p.width / 2, lo - ROAD_GAP_HALF_METERS], [hi + ROAD_GAP_HALF_METERS, p.width / 2]]
        .filter(([a, b]) => b - a >= 1);
      for (const [a, b] of parts) {
        const part = new THREE.Mesh(new THREE.BoxGeometry(b - a, p.height, p.depth), piece.material);
        part.name = "road-gap-" + rule.label.replace(/ /g, "-");
        part.position.copy(piece.position).add(new THREE.Vector3((a + b) / 2, 0, 0).applyQuaternion(piece.quaternion));
        part.quaternion.copy(piece.quaternion);
        part.castShadow = piece.castShadow; part.receiveShadow = piece.receiveShadow;
        mapGroup.add(part);
      }
      piece.visible = false;
      opened.push({ map: code, label: rule.label, gap: [lo - ROAD_GAP_HALF_METERS, hi + ROAD_GAP_HALF_METERS], parts: parts.length });
    }
    mapGroup.updateMatrixWorld(true);
  }
  return opened;
}

/** Filter the actual surviving triangles, not their original dense row offsets.
 * The sanctuary pass may already have removed triangles before this town pass.
 */
export function clipTownGatewayRoadIndices(position, indexArray, { x, z, halfWidth = 4, halfLength = 38 }) {
  const kept = [];
  let removedTriangles = 0;
  for (let i = 0; i + 2 < indexArray.length; i += 3) {
    const a = indexArray[i], b = indexArray[i + 1], c = indexArray[i + 2];
    const row = Math.floor(Math.min(a,b,c) / 5);
    const centerA = row * 5 + 2, centerB = centerA + 5;
    if (centerB < position.count) {
      const midX = (position.getX(centerA) + position.getX(centerB)) * 0.5;
      const midZ = (position.getZ(centerA) + position.getZ(centerB)) * 0.5;
      if (Math.abs(midX - x) <= halfWidth && Math.abs(midZ - z) <= halfLength) {
        removedTriangles++;
        continue;
      }
    }
    kept.push(a,b,c);
  }
  return { kept, removedTriangles };
}

/** Remove the dirt triangles covered by the Forest town's gateway-to-gateway paving. */
function clearTownRoadSurface(THREE, world, bounds) {
  let removedTriangles = 0;
  for (const road of world.compactedRoadSegments || []) {
    const geometry = road.geometry;
    const position = geometry.attributes.position;
    const index = geometry.getIndex();
    if (!position || !index || position.count % 5 !== 0) continue;
    const clipped = clipTownGatewayRoadIndices(position, index.array, bounds);
    if (!clipped.removedTriangles) continue;
    removedTriangles += clipped.removedTriangles;
    geometry.setIndex(new THREE.BufferAttribute(new index.array.constructor(clipped.kept), 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  return removedTriangles;
}

/** Replace the owner page's three basic tile treatments with its full gated-town designs. */
function installTerritoryTowns(THREE, world, options) {
  const towns = buildTerritoryGatedTowns(THREE, { document: options.document });
  const placements = [
    { code: "MAP05", theme: "forest", name: "Sylvan Hollow Sanctuary" },
    { code: "MAP38", theme: "winter", name: "Frostgate Timber Town" },
    { code: "MAP37", theme: "desert", name: "Sirocco Oasis Citadel" },
  ];
  const townGrounds = [];
  for (const placement of placements) {
    const mapGroup = world.landmarksGroup.children.find((child) => child.userData?.data?.code === placement.code);
    if (!mapGroup) throw new Error(`Owner atlas is missing ${placement.code} for ${placement.name}.`);

    // Retain hidden owner meshes for normal atlas disposal; the new town wholly replaces their
    // tile visuals and their colliders are ignored by the existing visibility-aware classifier.
    for (const child of mapGroup.children) child.visible = false;

    const town = towns[placement.theme];
    town.name = placement.name;
    town.position.set(0, placement.code === "MAP05" ? 0.16 : 0, 0);
    town.userData = { ...town.userData, mapCode: placement.code, role: "territory-town" };
    const ground = town.children.find((child) => child.isMesh && child.geometry?.type === "PlaneGeometry");
    if (ground) {
      ground.name = `${placement.code.toLowerCase()}-town-ground`;
      ground.userData.role = "walkable-surface";
      townGrounds.push(ground);
    }
    mapGroup.add(town);
    mapGroup.updateMatrixWorld(true);
  }

  const forestTile = world.landmarksGroup.children.find((child) => child.userData?.data?.code === "MAP05");
  const map = forestTile.userData.data;
  const roadTrianglesRemoved = clearTownRoadSurface(THREE, world, { x: map.x, z: map.z });
  return { townGrounds, roadTrianglesRemoved, towns };
}

/** The sculpted ground is on unless the page says ?sculpt=0 or the caller passes { sculpt: false }. */
function sculptEnabled(options) {
  if (options.sculpt === false) return false;
  try { return new URLSearchParams(globalThis.location?.search || "").get("sculpt") !== "0"; } catch { return true; }
}

function mapCodeOf(object) {
  for (let o = object; o; o = o.parent) if (o.userData?.kind === "map" && o.userData.data?.code) return o.userData.data.code;
  return null;
}

/**
 * Build the owner's atlas under `parent` and return the world runtime.
 * options.document: canvas factory for the page's textures (the browser's by default).
 */
export function createOwnerAtlasRuntime(THREE, parent, options = {}) {
  const world = buildOwnerAtlasWorld(THREE, { document: options.document });
  world.landscapeRelief = installAtlasReliefReview(THREE, world);
  // Whole-map biome landscaping (2026-12-04): mountains in the open wilderness, town plateaus.
  world.biomeTerrain = installBiomeTerrain(THREE, world);
  // The water 1.5 times as deep below its line (2026-12-05: players dive): before anything is placed on the ground.
  world.waterDepthResult = installAtlasWaterDepth(THREE, world);
  world.gridOverlayGroup.visible = false;
  world.portalsGroup.visible = false;
  world.collisionGroup.visible = false;
  // The 30 purple cylinder/sphere NPCs are studio planning markers, not actors.
  // Owner 2026-12-03: remove them everywhere in the live atlas. Keep the
  // group attached for normal resource disposal; the studio source stays intact.
  world.npcMarkersGroup.visible = false;
  world.root.name = "FallenSky_OwnerAtlas";
  parent.add(world.root);
  world.root.updateMatrixWorld(true);

  const roads = new Set(world.compactedRoadSegments || []);
  world.terrainMesh.name = "atlas-terrain";
  world.terrainMesh.userData.role = "walkable-surface";
  world.waterMesh.name = "atlas-water";
  for (const road of roads) { road.name = road.name || "atlas-dirt-road"; road.userData.role = "walkable-surface"; }

  // MAP01 and MAP45 are atlas-wide planning entries, not structures.
  // Their default A52 arch was erroneously rendered at the hub origin.
  // The old archive placeholder is also inside the new forest town footprint.
  // Retain map metadata and detached geometry for normal disposal.
  for (const group of world.landmarksGroup.children) {
    if (["MAP01", "MAP45", "MAP07", "MAP03"].includes(group.userData?.data?.code)) group.visible = false;
  }
  world.map08RoadPlatform = removeMap08RoadPlatform(world);
  const roadGaps = openOwnerRoadGaps(THREE, world);
  const territoryTowns = installTerritoryTowns(THREE, world, options);
  // Each town now stands on its terrain plateau; its square ground sheet is retired.
  if (world.biomeTerrain?.towns?.length) territoryTowns.seated = seatTownsOnTerrain(territoryTowns.townGrounds);
  world.root.updateMatrixWorld(true);
  const waterCrossings = installOwnerWaterCrossings(THREE, world);
  // The page's stand-in structures go before the roads are built (layout correction, 2026-12-05): the
  // bridge placeholders among them have just become real bridges, and the lane modules must not become roads.
  try { releaseAtlasSites(world); } catch (error) { console.warn("[Fallen Sky atlas] map sites were not cleared", error); }
  const roadForge = installRoadForgeTerrain(THREE, world, { document: options.document, waterCrossings });
  world.roadForge = roadForge;
  // Include original bridge approaches plus all reconstructed local lanes.
  world.roadClearance = makeRoadClearanceGuard([...readAtlasRoadSections(world.compactedRoadSegments), ...roadForge.clearanceSections]);
  // Layout correction (owner, 2026-12-05): the page's stand-in structures at its map sites go, the
  // owner's homesteads stand where it had houses, the merchant's cart stands on the bridge deck.
  // After the bridges and roads (they read the page's pieces) and before anything is planted.
  let layout;
  try {
    layout = correctAtlasSites(THREE, world, { document: options.document, waterCrossings });
  } catch (error) {
    console.warn("[Fallen Sky] Layout correction failed; the map keeps the page's stand-ins.", error);
    layout = { skipped: "site-correction-failed", floors: [], colliders: [], update() {}, dispose() {} };
  }
  world.layoutCorrection = layout;
  const lunarClearing = world.MAPS_DATA.find((map) => map.code === "MAP03");
  if (!lunarClearing) throw new Error("Fallen Sky atlas is missing MAP03 lunar clearing");
  const moonSite = Object.freeze({
    ...MOON_SANCTUM_SITE,
    x: lunarClearing.x,
    z: lunarClearing.z,
    // Small clearance prevents the slab top and native foundation z-fighting.
    y: world.getTerrainHeight(lunarClearing.x, lunarClearing.z) + MOON_FOUNDATION.slabLift,
  });
  const moonSanctum = buildOwnerMoonSanctum(THREE, world.root, moonSite);
  world.moonSanctum = moonSanctum;
  world.root.updateMatrixWorld(true);

  // Cell index over the solid pieces (each also a floor) and their world bounds.
  const cells = new Map();
  const cellKey = (cx, cz) => cx + "," + cz;
  const box = new THREE.Box3();
  const insert = (item, bounds) => {
    const c0x = Math.floor(bounds.min.x / OWNER_ATLAS_CELL_METERS), c1x = Math.floor(bounds.max.x / OWNER_ATLAS_CELL_METERS);
    const c0z = Math.floor(bounds.min.z / OWNER_ATLAS_CELL_METERS), c1z = Math.floor(bounds.max.z / OWNER_ATLAS_CELL_METERS);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const key = cellKey(cx, cz);
      if (!cells.has(key)) cells.set(key, { solids: [], floors: [] });
      const cell = cells.get(key);
      if (item.solid) cell.solids.push(item.solid);
      if (item.floor) cell.floors.push(item.floor);
    }
  };
  // Pieces that move every frame (the spinning beacon crystals, rotators) never collide.
  const moving = new Set([...(world.animatedSeals || []), ...(world.animatedRotators || []).map((r) => r.mesh)]);
  const isMovingOrHidden = (object) => {
    for (let o = object; o; o = o.parent) if (moving.has(o) || o.visible === false) return true;
    return false;
  };
  let solidCount = 0, lowCount = 0;
  const lowestGroundUnder = (b) => {
    let low = Infinity;
    for (const x of [b.min.x, (b.min.x + b.max.x) / 2, b.max.x]) {
      for (const z of [b.min.z, (b.min.z + b.max.z) / 2, b.max.z]) low = Math.min(low, world.getTerrainHeight(x, z));
    }
    return low;
  };
  const scale = new THREE.Vector3(), size = new THREE.Vector3();
  const standableWidth = (object) => {
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    object.getWorldScale(scale);
    object.geometry.boundingBox.getSize(size).multiply(scale);
    return Math.min(Math.abs(size.x), Math.abs(size.z));
  };
  const classify = (group, prefix) => group.traverse((object) => {
    if (!object.isMesh || object.isInstancedMesh || roads.has(object) || object.userData.ownerBotanicalVisual) return;
    if (object.userData.walkThrough) return; // a town house's door frame and open leaf: the doorway is a way in
    if (isMovingOrHidden(object) && !(object.userData.ownerBotanicalTrunk && !isMovingOrHidden(object.parent))) return;
    const type = object.geometry?.type;
    if (!type || FLAT_TYPES.has(type) || isSeeThrough(object.material)) return;
    const code = mapCodeOf(object);
    object.userData.ownerInstanceId = (prefix + (code ? ":" + code : "")).toLowerCase();
    if (!object.name) object.name = type.replace("Geometry", "").toLowerCase();
    object.userData.role = "walkable-surface";
    box.setFromObject(object);
    if (box.isEmpty()) return;
    // A low piece (yard slab, paving, plinth, step) whose top is within the 1.1 m step above the
    // lowest ground around it, and wide enough to stand on (1 m both ways, so fence rails and
    // thin beams stay solid), is ground only, the way the modular map treats floors and decks:
    // the feet step onto it instead of the body column stopping at its edge.
    // A stair tread or a storey's floor (a town house) is ground at any height, never a wall.
    if (object.userData.floorOnly || (box.max.y - lowestGroundUnder(box) <= OWNER_ATLAS_STEP_UP_METERS && standableWidth(object) >= 1)) {
      insert({ solid: null, floor: object }, box);
      lowCount++;
      return;
    }
    insert({ solid: object, floor: object }, box);
    solidCount++;
  });
  // Stage 02: edit the current atlas in place before scatter collider indexing.
  world.landscapeSurface = installAtlasSurfaceReview(THREE, world);
  world.biomeSurface = installBiomeSurface(THREE, world, { towns: world.biomeTerrain?.towns || [] });
  // The sculpted ground (owner 2026-12-06: "no flat surfaces ... No poly type of sculpture ... real realistic
  // landscaping"): finer, smooth, eroded; the heights are final here, and everything planted from now on takes root
  // on it (landscaping/atlasTerrainSculpt.mjs). Off with ?sculpt=0.
  world.terrainSculpt = null;
  if (sculptEnabled(options)) {
    try {
      world.terrainSculpt = installTerrainSculpt(THREE, world, options.sculpt || {});
    } catch (error) {
      console.warn("[Fallen Sky] Terrain sculpting failed; the ground keeps its facets.", error);
      world.terrainSculpt = { skipped: "sculpt-failed" };
    }
  }
  // The studio plants' wind and the player's touch (landscaping/floraMotion.mjs, owner 2026-12-06): made before
  // the plants, which give their materials the motion as they are built.
  try {
    world.floraMotion = createFloraMotion(THREE);
  } catch (error) {
    console.warn("[Fallen Sky] Plant wind and touch unavailable; the plants stand still.", error);
    world.floraMotion = null;
  }
  world.naturalGrass = installNaturalAtlasGrass(THREE, world);
  world.naturalGrass.biomeTrim = trimGrassToBiomes(THREE, world);
  try {
    world.botanicalReview = installAtlasBotanicalReview(THREE, world, { document: options.document, moonSite, clearRadius: OWNER_MOON_SANCTUM_CLEAR_RADIUS_METERS });
  } catch (error) {
    console.warn("[Fallen Sky] Botanical review intake failed; retaining legacy scatter.", error);
    world.botanicalReview = { skipped: "asset-build-failed" };
  }
  world.gardenLighting = installAtlasGardenLighting(THREE, world);
  // Forests from the owner's low-poly tree studio, rooted on the ground (2026-12-04).
  try {
    world.lowPolyForest = installAtlasLowPolyForest(THREE, world, { document: options.document, sanctum: moonSite });
  } catch (error) {
    console.warn("[Fallen Sky] Low-poly forest failed; the map keeps its other trees.", error);
    world.lowPolyForest = { skipped: "forest-build-failed" };
  }
  // Rocks, bushes and wildflowers from the owner's environment-assets studio (2026-12-04).
  try {
    world.studioProps = installAtlasStudioProps(THREE, world, {
      document: options.document,
      fields: world.surfacePainter?.fieldsAt, sanctum: moonSite, towns: world.biomeTerrain?.towns || [],
      trees: [...(world.lowPolyForest?.trees || []), ...(world.botanicalReview?.treePoints || [])],
    });
  } catch (error) {
    console.warn("[Fallen Sky] Studio props failed; the map keeps its other scenery.", error);
    world.studioProps = { skipped: "props-build-failed" };
  }
  // The forest floor: fallen logs, stumps, mushrooms and ferns among the trees (landscaping/atlasForestFloor.mjs).
  try {
    world.forestFloor = installForestFloor(THREE, world, {
      fields: world.surfacePainter?.fieldsAt, trees: [...(world.lowPolyForest?.trees || []), ...(world.botanicalReview?.treePoints || [])],
    });
  } catch (error) {
    console.warn("[Fallen Sky] Forest floor failed; the woods keep their other plants.", error);
    world.forestFloor = { skipped: "forest-floor-failed" };
  }
  // Last landscaping step: the ground redrawn as low-poly facets. Every pass that reads the terrain
  // grid has run; from here the grid lives on world.terrainGrid and the height sampler keeps reading it.
  world.terrainFacets = world.terrainFine ? buildSculptedGround(THREE, world) : null;
  if (!world.terrainFacets || world.terrainFacets.skipped) world.terrainFacets = installTerrainFacets(THREE, world);
  // Irregular road edges, in the colours of the facets just drawn (layout correction, 2026-12-05).
  try {
    world.roadEdges = installRoadEdges(THREE, world, { towns: world.biomeTerrain?.towns || [], sanctum: moonSite });
  } catch (error) {
    console.warn("[Fallen Sky] Road edges failed; the roads keep their ruled edges.", error);
    world.roadEdges = { skipped: "road-edges-failed" };
  }

  // The mountain trail's markers and summit (landscaping/atlasMountainTrail.mjs), solid like the other landmarks.
  world.mountainTrail = null;
  if (world.terrainSculpt?.trail?.points) {
    try {
      world.mountainTrail = buildTrailProps(THREE, world.terrainSculpt.trail, world.getTerrainHeight);
      world.landmarksGroup.add(world.mountainTrail.group);
      world.root.updateMatrixWorld(true);
    } catch (error) {
      console.warn("[Fallen Sky] Mountain trail markers failed.", error);
    }
  }
  classify(world.landmarksGroup, "atlas");
  for (const floor of waterCrossings.floors) {
    floor.userData.role = "walkable-surface";
    floor.userData.ownerInstanceId = "atlas:water-bridge";
    box.setFromObject(floor);
    insert({ floor, solid: null }, box);
    lowCount++;
  }
  for (const solid of waterCrossings.colliders) {
    solid.userData.role = "collider";
    solid.userData.ownerInstanceId = "atlas:water-bridge";
    box.setFromObject(solid);
    insert({ floor: null, solid }, box);
    solidCount++;
  }
  for (const floor of moonSanctum.floors) {
    floor.userData.role = "walkable-surface";
    floor.userData.ownerInstanceId = "atlas:moon-sanctum";
    box.setFromObject(floor);
    insert({ floor, solid: null }, box);
    lowCount++;
  }
  for (const solid of moonSanctum.colliders) {
    solid.userData.role = "collider";
    solid.userData.ownerInstanceId = "atlas:moon-sanctum";
    box.setFromObject(solid);
    insert({ floor: null, solid }, box);
    solidCount++;
  }
  // The homesteads' floors and walls and the merchant's cart (layout correction).
  for (const floor of layout.floors) {
    floor.userData.role = "walkable-surface";
    box.setFromObject(floor);
    insert({ floor, solid: null }, box);
    lowCount++;
  }
  for (const solid of layout.colliders) {
    solid.userData.role = "collider";
    box.setFromObject(solid);
    insert({ floor: null, solid }, box);
    solidCount++;
  }
  // Studio NPC markers are not gameplay floors or blocking colliders.

  // Instanced scatter: trunks, rocks and bamboo are solid (rocks also a floor); crowns, bushes,
  // flowers and grass are walked through.
  const instanced = [];
  world.scatterGroup.traverse((o) => { if (o.isInstancedMesh) instanced.push(o); });
  const solidScatter = (mesh) => {
    const t = mesh.geometry?.type, p = mesh.geometry?.parameters || {};
    if (t === "CylinderGeometry") return p.height >= 4 ? (p.height > 9 ? "atlas-bamboo" : "atlas-tree-trunk") : null;
    if (mesh.geometry === world.SHARED_CARVED_ROCK_GEO) return "atlas-rock";
    return null;
  };
  const instMatrix = new THREE.Matrix4(), scatterWorldMatrix = new THREE.Matrix4();
  let clearedRoadScatter = 0;
  for (const mesh of instanced) {
    // Remove legacy scatter from authored town footprints and clear the
    // half-mile arena radius around the replacement sanctum. Compact before
    // building floor/collider indexes.
    const pos = new THREE.Vector3(), color = new THREE.Color();
    let kept = 0;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const townAreas = [[0, 0, 70, 70], [-520, 730, 57.5, 50], [660, -280, 55, 47.5]];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, instMatrix);
      pos.setFromMatrixPosition(instMatrix).applyMatrix4(mesh.matrixWorld);
      // Discard hidden placeholders before they can become phantom colliders.
      if (pos.y < -10 || Math.hypot(...instMatrix.elements.slice(0,3)) < .005) continue;
      // The new botanical visual and trunk batches are placed together by their
      // own guard; do not independently trim their collision proxy here.
      if (mesh.name === "atlas-forest-trunk-proxies" || mesh.userData.keepPlacement) { kept++; continue; } // placed by its own guard
      if (mesh.name !== "atlas-botanical-trunk-proxies") {
        scatterWorldMatrix.multiplyMatrices(mesh.matrixWorld, instMatrix);
        box.copy(mesh.geometry.boundingBox).applyMatrix4(scatterWorldMatrix);
        const radius = Math.hypot(Math.max(Math.abs(box.min.x-pos.x),Math.abs(box.max.x-pos.x)),Math.max(Math.abs(box.min.z-pos.z),Math.abs(box.max.z-pos.z)));
        if (world.roadClearance(pos.x,pos.z,radius+.5)) { clearedRoadScatter++; continue; }
      }
      if (townAreas.some(([x,z,w,d]) => Math.abs(pos.x-x) < w && Math.abs(pos.z-z) < d) ||
          Math.hypot(pos.x-moonSite.x,pos.z-moonSite.z) < OWNER_MOON_SANCTUM_CLEAR_RADIUS_METERS) continue;
      if (kept !== i) {
        mesh.setMatrixAt(kept, instMatrix);
        if (mesh.instanceColor) { mesh.getColorAt(i,color); mesh.setColorAt(kept,color); }
      }
      kept++;
    }
    if (kept !== mesh.count) {
      mesh.count = kept;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
    }
    const name = solidScatter(mesh);
    if (!name) continue;
    if (name === "atlas-rock") mesh.userData.role = "walkable-surface";
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, instMatrix);
      const matrixWorld = new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, instMatrix);
      const proxy = { geometry: mesh.geometry, matrixWorld, name, userData: { ownerInstanceId: "atlas:scatter", role: "collider" } };
      box.copy(mesh.geometry.boundingBox).applyMatrix4(matrixWorld);
      insert({ solid: proxy, floor: null }, box);
      solidCount++;
    }
  }
  world.clearedRoadScatter = clearedRoadScatter;
  // What is left of the page's ball bushes and stick bamboo is redrawn (layout correction).
  try {
    world.pageScatter = replacePageScatter(THREE, world, { bushField: world.studioProps?.bushField, fields: world.surfacePainter?.fieldsAt });
  } catch (error) {
    console.warn("[Fallen Sky] Page scatter replacement failed; the page's bushes and bamboo stay.", error);
    world.pageScatter = { skipped: "page-scatter-failed" };
  }
  const rockFloors = instanced.filter((m) => m.userData.role === "walkable-surface");

  // Draw budget (performance/atlasDrawBudget.mjs, owner 2026-12-05): the map sites' static meshes merged per material
  // (never one the game walks on or collides with), and far sites not drawn.
  const collisionObjects = new Set([...rockFloors, ...territoryTowns.townGrounds, ...roadForge.floors]);
  for (const cell of cells.values()) { cell.floors.forEach((o) => collisionObjects.add(o)); cell.solids.forEach((o) => collisionObjects.add(o)); }
  try {
    world.siteMerge = mergeAtlasSites(THREE, world, { colliders: collisionObjects });
  } catch (error) {
    console.warn("[Fallen Sky] Map site merge failed; the sites stay as built.", error);
    world.siteMerge = { skipped: "merge-failed" };
  }
  const siteCulling = createAtlasSiteCulling(THREE, world);
  world.siteCulling = siteCulling;

  let focusKey = null, walkables = [], blockers = [];
  let nearMoonSanctum = false;
  // What is drawn near the viewer and in which version (trees, props, bushes, house interiors, the
  // sanctum). The game calls updateFocus only when the player enters another 64 m cell, which left
  // these a cell behind; world.updateNearField is also called with the player's position every frame
  // (vortex/windGlider.mjs) and acts when the player has moved a couple of metres.
  let nearAt = null;
  function updateNearField(position, force = false) {
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return false;
    world.floraMotion?.touch(position); // the player's feet, every frame: the plants part round them
    if (!force && nearAt && Math.hypot(position.x - nearAt.x, position.z - nearAt.z) < 2 && Math.abs((position.y ?? 0) - nearAt.y) < 4) return false;
    nearAt = { x: position.x, y: position.y ?? 0, z: position.z };
    world.botanicalReview.update?.(position);
    world.lowPolyForest?.update?.(position);
    world.studioProps?.update?.(position);
    world.gardenLighting.update?.(position);
    world.layoutCorrection?.update?.(position);
    world.pageScatter?.update?.(position);
    siteCulling.update(position, force);
    nearMoonSanctum = Math.hypot(position.x - moonSanctum.site.x, position.z - moonSanctum.site.z) < 180;
    moonSanctum.root.visible = nearMoonSanctum;
    return true;
  }
  world.updateNearField = updateNearField;
  function updateFocus(position) {
    updateNearField(position, true);
    const cx = Math.floor(position.x / OWNER_ATLAS_CELL_METERS), cz = Math.floor(position.z / OWNER_ATLAS_CELL_METERS);
    const key = cellKey(cx, cz);
    if (key === focusKey) return false;
    focusKey = key;
    const floors = new Set(), solids = new Set();
    for (let dx = -CELL_RADIUS; dx <= CELL_RADIUS; dx++) for (let dz = -CELL_RADIUS; dz <= CELL_RADIUS; dz++) {
      const cell = cells.get(cellKey(cx + dx, cz + dz));
      if (!cell) continue;
      cell.floors.forEach((f) => floors.add(f));
      cell.solids.forEach((s) => solids.add(s));
    }
    walkables = [world.terrainMesh, ...roadForge.floors, ...rockFloors, ...territoryTowns.townGrounds, ...floors];
    blockers = [...solids];
    return true;
  }
  updateFocus(options.initialFocus || ownerAtlasStart(world));
  // Ground probes (performance/gridRaycast.mjs, owner 2026-12-05 "choppy animations"): the terrain (115,200 triangles)
  // and every big road or town floor test only the triangles under a ray, not all of them: ~5 ms -> ~0.2 ms a probe,
  // and the game probes the ground 10-15 times a frame. Same hits. Off with ?groundIndex=0 (revert if worse).
  world.gridRaycasts = [];
  if (groundIndexEnabled(options)) {
    for (const mesh of [world.terrainMesh, ...roadForge.floors, ...territoryTowns.townGrounds]) {
      const g = mesh?.geometry;
      if (!mesh?.isMesh || mesh.isInstancedMesh || !g?.attributes?.position) continue;
      if ((g.index ? g.index.count : g.attributes.position.count) / 3 < 2000) continue;
      const installed = installGridRaycast(THREE, mesh);
      if (installed) world.gridRaycasts.push(installed);
    }
  }
  // Static matrices (performance/staticMatrixFreeze.mjs): what never moves is not recomposed every frame; a watchdog
  // unfreezes anything that is moved later.
  // Point lights as a fixed pool (performance/atlasLightPool.mjs): the nearest 8 of the map's 27, never a change in
  // the light count (no shader recompiles while walking past lanterns).
  const lightPool = installAtlasLightPool(THREE, world, parent);
  world.lightPool = lightPool;
  const matrixFreeze = freezeStaticMatrices(THREE, world);
  world.matrixFreeze = matrixFreeze;

  // The page's per-frame world motion (flora wind time, rotators, seals, clouds, vortices,
  // water shimmer), driven from the terrain's own draw (map worlds get no frame loop here).
  let lastNow = null;
  const lightEye = new THREE.Vector3();
  world.terrainMesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (camera?.isPerspectiveCamera) lightPool?.update(camera.getWorldPosition(lightEye)); // (the view camera, not a shadow pass)
    const now = globalThis.performance?.now?.() ?? Date.now();
    if (lastNow === null) lastNow = now;
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    if (dt <= 0) return;
    lastNow = now;
    world.animate(dt, now * 0.001);
    world.floraMotion?.update(dt); // the plants' wind and the touch springs
    if (world.mountainTrail) { const w = world.floraMotion?.wind; world.mountainTrail.update(dt, w ? { dirX: w.dirX, dirZ: w.dirZ, mph: w.mph } : {}); }
    matrixFreeze.watch();
    world.landscapeSurface.update?.(now * 0.001);
    if (nearMoonSanctum) moonSanctum.update(dt, now * 0.001);
  };

  let disposed = false;
  return {
    kind: "owner-atlas",
    world,
    get disposed() { return disposed; },
    get solidCount() { return solidCount; },
    get lowFloorCount() { return lowCount; },
    layoutCorrection: layout,
    updateNearField,
    roadGaps,
    territoryTowns,
    waterCrossings,
    roadForge,
    get loadedChunkIds() { return focusKey ? [focusKey] : []; },
    updateFocus,
    getWalkableSurfaces: () => walkables.slice(),
    getBlockingColliders: () => blockers.slice(),
    /** The solid and floor pieces within `radius` metres of a point, whatever the player's focus (the towns' life). */
    piecesNear(x, z, radius) {
      const floors = new Set(), solids = new Set();
      const r = Math.ceil(radius / OWNER_ATLAS_CELL_METERS);
      const cx = Math.floor(x / OWNER_ATLAS_CELL_METERS), cz = Math.floor(z / OWNER_ATLAS_CELL_METERS);
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        const cell = cells.get(cellKey(cx + dx, cz + dz));
        if (!cell) continue;
        cell.floors.forEach((f) => floors.add(f));
        cell.solids.forEach((o) => solids.add(o));
      }
      return { floors: [world.terrainMesh, ...floors], solids: [...solids] };
    },
    /**
     * Something built in play (a house on a town plot): its pieces become floors and solids like the map's own.
     * The next updateFocus picks them up (call it, then rebuild the blocker index).
     */
    addSite(group, prefix = "built") {
      group.updateMatrixWorld(true);
      classify(group, prefix);
      focusKey = null;
      return true;
    },
    groundHeightAt: (x, z) => world.getTerrainHeight(x, z),
    auditEnvironment: (auditOptions) => auditAtlasEnvironment(THREE, world, auditOptions),
    dispose() {
      if (disposed) return;
      disposed = true;
      world.terrainMesh.onBeforeRender = () => {};
      lightPool?.dispose();
      world.landscapeSurface.dispose?.();
      world.lowPolyForest?.dispose?.();
      world.studioProps?.dispose?.();
      world.floraMotion?.dispose?.();
      world.mountainTrail?.dispose?.();
      world.forestFloor?.dispose?.();
      world.pageScatter?.dispose?.();
      world.roadEdges?.dispose?.();
      world.layoutCorrection?.dispose?.();
      world.terrainFacets?.dispose?.(); // the grid the facets were built from (the facet mesh goes with world.root below)
      parent.remove(world.root);
      const textures = new Set();
      world.root.traverse((o) => {
        o.geometry?.dispose?.();
        for (const m of [o.material].flat()) {
          if (!m) continue;
          for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
          m.dispose?.();
        }
      });
      textures.forEach((t) => t.dispose());
    },
  };
}
