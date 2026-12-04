// Lays the owner's RoadForge tiles along the owner's atlas roads.
// The routes are the atlas page's own four road splines (buildRegionalDirtRoadNetwork in
// ownerAtlasWorld.mjs, copied below as data; a test checks them against the built roads).
// Each route is cut into RoadForge tiles of (about) the page's 4 m, which bend with the spline
// instead of snapping to the page's 4 m grid: the atlas roads are not grid roads. The tile's
// cross-section is the page's (crown, ruts, raised shoulders, curbstones) stretched to the
// atlas road's 6.4 m width; lengths along the road and piece sizes stay the page's.
// Pieces: "endcap" (the page's Trailhead) at a free route end, "bridge" where the road crosses
// water (plus one tile on each bank), "straight" everywhere else; curbstones follow the bend.
import { TILE_SIZE, DECK_Y, SUBDIVS, HALF_ROAD, getRoadMaskHeight } from "./roadForgeTiles.mjs";

export const ATLAS_ROAD_HALF_WIDTH = 3.2; // the atlas page's halfW
export const ROAD_LATERAL_SCALE = ATLAS_ROAD_HALF_WIDTH / (TILE_SIZE / 2); // 1.6: tile x -> metres
export const ATLAS_WATER_Y = -0.35; // the atlas page's water plane
export const BRIDGE_BASE_CLEARANCE = 0.6; // a bridge's underside stands this far above the water
export const WET_MARGIN = 0.1; // ground lower than water + this under a tile makes it a bridge
export const BRIDGE_RAMP = 0.35; // past a bridge's end its line slopes down this much per metre
const ROAD_MIN_BASE = 0.15; // the atlas page drapes its roads at max(0.15, ground)

// The atlas page's roadRoutes, as written.
export const ATLAS_ROAD_ROUTES = Object.freeze([
  Object.freeze({ id: "road1", label: "South Lunar Clearing - MAP02 Forest Road - MAP05 Wolfveil Hub - MAP12 Neutral Hall - MAP14 Border Town",
    waypoints: [[-75, -330], [15, -210], [0, -75], [0, 75], [0, 275], [185, 295], [265, 385], [355, 455]] }),
  Object.freeze({ id: "road2", label: "Wolfveil East - MAP13 Gate Fields - MAP04 City - MAP35 Depot - MAP37 Desert Escarpment",
    waypoints: [[75, 0], [235, 55], [380, -70], [560, -35], [660, -280]] }),
  Object.freeze({ id: "road3", label: "Wolfveil West - MAP06 West Root - MAP08 Overlap - MAP10 Family Homes - MAP09 Mine Refuge",
    waypoints: [[-75, 0], [-290, -35], [-210, 95], [-355, 175], [-450, 85]] }),
  Object.freeze({ id: "road4", label: "Western Village Loop: MAP06 - MAP36 Twin Sanctuaries - MAP44 Public Village",
    waypoints: [[-290, -35], [-480, -160], [-540, -340]] }),
]);

/**
 * Height of the atlas terrain exactly as drawn (its 240x240 faceted mesh), not the smooth
 * function under it, so the road sits on what the player sees.
 */
export function createDrawnTerrainSampler(world) {
  const pos = world.terrainMesh.geometry.attributes.position;
  const size = world.WORLD_SIZE, seg = Math.round(Math.sqrt(pos.count)) - 1, cell = size / seg, side = seg + 1;
  const y = (ix, iz) => pos.getY(iz * side + ix);
  return (x, z) => {
    const gx = (x + size / 2) / cell, gz = (z + size / 2) / cell;
    const ix = Math.max(0, Math.min(seg - 1, Math.floor(gx))), iz = Math.max(0, Math.min(seg - 1, Math.floor(gz)));
    const fx = Math.max(0, Math.min(1, gx - ix)), fz = Math.max(0, Math.min(1, gz - iz));
    const h00 = y(ix, iz), h10 = y(ix + 1, iz), h01 = y(ix, iz + 1), h11 = y(ix + 1, iz + 1);
    // PlaneGeometry splits each cell along (ix, iz+1)-(ix+1, iz).
    return fx + fz <= 1 ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  };
}

/** The atlas terrain colour rules (rebuildTerrainVerticesAndColors), read as RoadForge territories. */
export function territoryAt(x, z, h) {
  if (h < 0.2) return "forest"; // shore and riverbed
  if ((x > 340 && z < -120 && h < 20) || (x > 260 && z > 140 && h < 24)) return "desert"; // eastern dunes, Tameri sandstone
  if (h > 52 || (x < -360 && z > 580 && h > 36)) return "winter"; // snow caps and the western snowfield
  return "forest"; // grass, woodland and rock: forest dirt
}

function makeRoutePath(THREE, route, ground) {
  const curve = new THREE.SplineCurve(route.waypoints.map(([x, z]) => new THREE.Vector2(x, z)));
  curve.arcLengthDivisions = 4000;
  const length = curve.getLength();
  const p = new THREE.Vector2(), t = new THREE.Vector2();
  const onSpline = (s) => {
    const u = Math.max(0, Math.min(1, s / length));
    curve.getPointAt(u, p); curve.getTangentAt(u, t);
    return { x: p.x, z: p.y, tx: t.x, tz: t.y };
  };
  // A route end in the water (road 2 starts in the river at the hub) is carried straight on
  // along its own direction to the bank, so the bridge has a shore to land on.
  const wetAt = (x, z) => ground(x, z) < ATLAS_WATER_Y + WET_MARGIN;
  const extension = (end) => {
    const e = onSpline(end ? length : 0), dir = end ? 1 : -1;
    if (!wetAt(e.x, e.z)) return 0;
    for (let d = 0.5; d <= 40; d += 0.5) if (!wetAt(e.x + e.tx * dir * d, e.z + e.tz * dir * d)) return Math.ceil((d + 2) * 2) / 2;
    return 0;
  };
  const ext0 = extension(false), ext1 = extension(true);
  const total = ext0 + length + ext1;
  const at = (s) => {
    if (s < ext0) { const a = onSpline(0), d = ext0 - s; return { x: a.x - a.tx * d, z: a.z - a.tz * d, tx: a.tx, tz: a.tz }; }
    if (s > ext0 + length) { const b = onSpline(length), d = s - ext0 - length; return { x: b.x + b.tx * d, z: b.z + b.tz * d, tx: b.tx, tz: b.tz }; }
    return onSpline(s - ext0);
  };
  return { curve, splineLength: length, ext0, ext1, length: total, at };
}

/**
 * Plan every route's tiles. Returns { routes: [{ id, label, length, ext0, ext1, tileLength,
 * tiles: [{ index, s0, s1, piece, flip, territory, bridge }], bridges: [{ s0, s1, a, b, rise, ... }],
 * joinedStart, frameAt(s), localToWorld(s, xTile), baseAt(x, z, s), deckY(...) }], ground }.
 */
export function planAtlasRoads(THREE, world, options = {}) {
  const ground = options.ground || createDrawnTerrainSampler(world);
  const draped = (x, z) => Math.max(ROAD_MIN_BASE, ground(x, z));
  const routes = ATLAS_ROAD_ROUTES.map((route) => {
    const path = makeRoutePath(THREE, route, ground);
    // A route that starts on another route's waypoint (road 4 leaves road 3 at MAP06) joins it:
    // no trailhead there, and its first tile begins at the other road's edge.
    const start = route.waypoints[0];
    const joinedStart = ATLAS_ROAD_ROUTES.some((o) => o !== route && o.waypoints.some((w, i) => i > 0 && w[0] === start[0] && w[1] === start[1]));
    const sStart = joinedStart ? ATLAS_ROAD_HALF_WIDTH * 0.9 : 0;
    const usable = path.length - sStart;
    const count = Math.max(1, Math.round(usable / TILE_SIZE));
    const tileLength = usable / count;
    const sOf = (i, k) => sStart + (i * SUBDIVS + k) * tileLength / SUBDIVS; // identical at shared joints
    const frameAt = (s) => {
      const f = path.at(s);
      return { x: f.x, z: f.z, tx: f.tx, tz: f.tz, heading: Math.atan2(f.tx, f.tz) };
    };
    // Tile-local x (the page's -2..2) to world: the tile's +x axis is (tz, -tx), as a three.js
    // rotation.y = atan2(tx, tz) turns it.
    const localToWorld = (s, xTile) => {
      const f = path.at(s), w = xTile * ROAD_LATERAL_SCALE;
      return { x: f.x + f.tz * w, z: f.z - f.tx * w };
    };
    const tiles = [];
    for (let i = 0; i < count; i++) {
      let wet = false;
      for (let k = 0; k <= SUBDIVS && !wet; k += 2) {
        for (const xt of [-HALF_ROAD, 0, HALF_ROAD]) {
          const p = localToWorld(sOf(i, k), xt);
          if (ground(p.x, p.z) < ATLAS_WATER_Y + WET_MARGIN) { wet = true; break; }
        }
      }
      const mid = frameAt(sOf(i, SUBDIVS / 2));
      tiles.push({ index: i, s0: sOf(i, 0), s1: sOf(i, SUBDIVS), wet, piece: "straight", flip: false,
        territory: territoryAt(mid.x, mid.z, world.getTerrainHeight(mid.x, mid.z)), bridge: null });
    }
    // Bridges: each run of wet tiles plus one tile on each bank.
    const bridges = [];
    for (let i = 0; i < count; i++) {
      if (!tiles[i].wet || (i > 0 && tiles[i - 1].wet)) continue;
      let j = i; while (j + 1 < count && tiles[j + 1].wet) j++;
      const a = Math.max(0, i - 1), b = Math.min(count - 1, j + 1);
      const s0 = tiles[a].s0, s1 = tiles[b].s1;
      // The span starts and ends level with the bank under the road's centre.
      const centre = (s) => { const p = frameAt(s); return draped(p.x, p.z); };
      const h0 = centre(s0), h1 = centre(s1);
      const target = ATLAS_WATER_Y + BRIDGE_BASE_CLEARANCE;
      let rise = 0;
      for (let s = s0; s <= s1; s += 0.5) {
        const u = (s - s0) / (s1 - s0), line = h0 + (h1 - h0) * u, p = frameAt(s);
        if (ground(p.x, p.z) < ATLAS_WATER_Y + WET_MARGIN && line < target) rise = Math.max(rise, (target - line) / Math.max(0.2, Math.sin(Math.PI * u)));
      }
      const bridge = { route: route.id, s0, s1, h0, h1, rise: Math.min(rise, 3), tiles: [a, b] };
      bridges.push(bridge);
      for (let t = a; t <= b; t++) { tiles[t].piece = "bridge"; tiles[t].bridge = bridge; }
      i = j;
    }
    // Trailheads at free ends (the page's endcap; its open port faces along the road).
    if (!joinedStart && !tiles[0].bridge) tiles[0].piece = "endcap";
    if (!tiles[count - 1].bridge) { tiles[count - 1].piece = "endcap"; tiles[count - 1].flip = true; }
    // One line for the whole route: each bridge's span, sloping down past its ends, so the
    // tiles on either side of a bridge's ends rise onto it and every joint stays shared.
    const spanLine = (s) => {
      let h = -Infinity;
      for (const b of bridges) {
        if (s < b.s0) h = Math.max(h, b.h0 - (b.s0 - s) * BRIDGE_RAMP);
        else if (s > b.s1) h = Math.max(h, b.h1 - (s - b.s1) * BRIDGE_RAMP);
        else { const u = (s - b.s0) / (b.s1 - b.s0); h = Math.max(h, b.h0 + (b.h1 - b.h0) * u + b.rise * Math.sin(Math.PI * u)); }
      }
      return h;
    };
    /** The ground a tile stands on: draped on the terrain, or the bridges' line where it is higher. */
    const baseAt = (x, z, s) => Math.max(draped(x, z), spanLine(s));
    /** Tile-local z (-2..2, +z towards the piece's port) for a distance along the route. */
    const localZ = (tile, s) => {
      const z = ((s - tile.s0) / (tile.s1 - tile.s0)) * TILE_SIZE - TILE_SIZE / 2;
      return tile.flip ? -z : z;
    };
    /** The page's deck height at a deck point: base + DECK_Y + crown/ruts/shoulders + ripple.
     *  The ripple runs on the road's own x and distance (the page uses the tile's x and z), so
     *  it carries on across every joint, flipped trailheads included. */
    const deckY = (tile, s, xTile) => {
      const p = localToWorld(s, xTile);
      const xl = tile.flip ? -xTile : xTile;
      return baseAt(p.x, p.z, s, tile) + DECK_Y + getRoadMaskHeight(tile.piece, xl, localZ(tile, s)) + Math.sin(xTile * 7.3 + s * 5.1) * 0.014;
    };
    return { id: route.id, label: route.label, waypoints: route.waypoints, path, length: path.length, ext0: path.ext0, ext1: path.ext1,
      joinedStart, tileLength, tiles, bridges, frameAt, localToWorld, baseAt, spanLine, localZ, deckY, sOf };
  });
  return { routes, ground, draped };
}

/** Plain data for other systems (towns, landscaping): centre lines at every tile joint, widths, bridges. */
export function atlasRoadPathsData(plan) {
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    halfWidth: ATLAS_ROAD_HALF_WIDTH,
    width: ATLAS_ROAD_HALF_WIDTH * 2,
    routes: plan.routes.map((r) => ({
      id: r.id,
      label: r.label,
      length: r2(r.length),
      tileLength: r2(r.tileLength),
      joinedStart: r.joinedStart,
      // [x, y, z] of the centre line at each tile joint (tile i runs from joint i to joint i + 1);
      // y = the deck's crown there.
      joints: [...r.tiles.map((t) => t.s0), r.tiles.at(-1).s1].map((s, i) => {
        const f = r.frameAt(s), tile = r.tiles[Math.min(i, r.tiles.length - 1)];
        return [r2(f.x), r2(r.deckY(tile, s, 0)), r2(f.z)];
      }),
      pieces: r.tiles.map((t) => t.piece[0]).join(""), // e = endcap, s = straight, b = bridge
      territories: r.tiles.map((t) => t.territory[0]).join(""), // f = forest, w = winter, d = desert
      bridges: r.bridges.map((b) => {
        const a = r.frameAt(b.s0), c = r.frameAt(b.s1);
        return { from: [r2(a.x), r2(a.z)], to: [r2(c.x), r2(c.z)], tiles: b.tiles, rise: r2(b.rise) };
      }),
    })),
  };
}
