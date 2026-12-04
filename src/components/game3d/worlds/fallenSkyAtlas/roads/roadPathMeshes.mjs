// Builds the planned atlas road tiles (atlasRoadLayout.mjs) with the page's pieces: the 14x14
// deformable deck, the baseplate, curbstones, bridge planks / rails / stone posts and the shoulder
// pebbles. Tiles are merged per chunk of CHUNK_TILES and per material, so ~750 tiles cost a few
// draw calls per chunk instead of ~30 meshes per tile; each deck keeps its tile ranges and rest
// heights for the page's boot imprints.
import { DECK_Y, SUBDIVS, TILE_SIZE, getRoadMaskHeight, pieceDetailBoxes, piecePebbles, seededRandom } from "./roadForgeTiles.mjs";
import { ROAD_LATERAL_SCALE } from "./atlasRoadLayout.mjs";

export const CHUNK_TILES = 16;
const SKIRT_BELOW_GROUND = 0.35; // baseplate side walls reach this far into the ground (slopes)

/** Accumulates transformed copies of template geometries into one indexed geometry. */
function createMerger() {
  const pos = [], nor = [], uv = [], idx = [];
  return {
    add(template, matrix, normalMatrix) {
      const p = template.attributes.position, n = template.attributes.normal, t = template.attributes.uv;
      const base = pos.length / 3;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), e = matrix.elements;
        pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        const a = n.getX(i), b = n.getY(i), c = n.getZ(i), m = normalMatrix.elements;
        const nx = m[0] * a + m[3] * b + m[6] * c, ny = m[1] * a + m[4] * b + m[7] * c, nz = m[2] * a + m[5] * b + m[8] * c;
        const l = Math.hypot(nx, ny, nz) || 1;
        nor.push(nx / l, ny / l, nz / l);
        uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0);
      }
      if (template.index) for (let i = 0; i < template.index.count; i++) idx.push(base + template.index.getX(i));
      else for (let i = 0; i < p.count; i++) idx.push(base + i);
    },
    quad(a, b, c, d) { // four [x, y, z] corners, counter-clockwise seen from the outside
      const base = pos.length / 3;
      const n = [(b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])];
      const l = Math.hypot(...n) || 1;
      for (const [k, v] of [a, b, c, d].entries()) { pos.push(...v); nor.push(n[0] / l, n[1] / l, n[2] / l); uv.push(k === 1 || k === 2 ? 1 : 0, k >= 2 ? 1 : 0); }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    },
    get empty() { return pos.length === 0; },
    build(THREE) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeBoundingBox(); g.computeBoundingSphere();
      return g;
    },
  };
}

/**
 * Build every route's tiles under a new group. Returns { group, decks, planks, tileCount, chunks }.
 * decks: [{ mesh, route, tiles: [{ tile, start, centre }], rest: Float32Array }] for imprints.
 */
export function buildRoadPathMeshes(THREE, plan, mats) {
  const group = new THREE.Group();
  group.name = "FallenSky_AtlasRoads";
  const boxT = new THREE.BoxGeometry(1, 1, 1);
  const pebbleT = new THREE.DodecahedronGeometry(0.08, 0);
  const matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const decks = [], planks = [];
  let tileCount = 0, chunkCount = 0;

  for (const route of plan.routes) {
    for (let c0 = 0; c0 < route.tiles.length; c0 += CHUNK_TILES) {
      const chunkTiles = route.tiles.slice(c0, c0 + CHUNK_TILES);
      chunkCount++;
      const byTerritory = new Map();
      const part = (territory) => {
        if (!byTerritory.has(territory)) byTerritory.set(territory, { deck: [], base: createMerger(), curb: createMerger(), pebble: createMerger() });
        return byTerritory.get(territory);
      };
      const timber = createMerger(), plankFloor = createMerger();
      for (const tile of chunkTiles) {
        tileCount++;
        const parts = part(tile.territory);
        const random = seededRandom((route.id.charCodeAt(4) * 100003) ^ (tile.index * 2654435761));
        // 1. Deck: the page's 14x14 grid, bent along the road.
        const deck = { tile, pos: [], uv: [] };
        for (let k = 0; k <= SUBDIVS; k++) {
          const s = route.sOf(tile.index, k);
          for (let j = 0; j <= SUBDIVS; j++) {
            const xt = -TILE_SIZE / 2 + (j * TILE_SIZE) / SUBDIVS;
            const p = route.localToWorld(s, xt);
            deck.pos.push(p.x, route.deckY(tile, s, xt), p.z);
            deck.uv.push((xt + TILE_SIZE / 2) / TILE_SIZE, s / TILE_SIZE);
          }
        }
        parts.deck.push(deck);
        // 2. Baseplate: the page's slab under the deck, as side walls down into the ground on land
        //    (the deck follows the slope) and as a slab with an underside on a bridge.
        const rowEdge = (k, j) => { const i = (k * (SUBDIVS + 1) + j) * 3; return [deck.pos[i], deck.pos[i + 1], deck.pos[i + 2]]; };
        const bottomAt = (top, s) => {
          const base = route.baseAt(top[0], top[2], s, tile);
          return tile.bridge ? base : Math.min(base, plan.ground(top[0], top[2])) - SKIRT_BELOW_GROUND;
        };
        for (let k = 0; k < SUBDIVS; k++) {
          const s0 = route.sOf(tile.index, k), s1 = route.sOf(tile.index, k + 1);
          for (const j of [0, SUBDIVS]) {
            const a = rowEdge(k, j), b = rowEdge(k + 1, j);
            const a0 = [a[0], bottomAt(a, s0), a[2]], b0 = [b[0], bottomAt(b, s1), b[2]];
            if (j === 0) parts.base.quad(a0, b0, b, a); else parts.base.quad(b0, a0, a, b);
            if (tile.bridge && j === 0) { // underside
              const c = rowEdge(k, SUBDIVS), d = rowEdge(k + 1, SUBDIVS);
              parts.base.quad(a0, [c[0], bottomAt(c, s0), c[2]], [d[0], bottomAt(d, s1), d[2]], b0);
            }
          }
        }
        const last = tile.index === route.tiles.length - 1;
        if ((tile.index === 0 && !route.joinedStart) || last) { // a route's closed end (trailhead or bridge end)
          const k = last ? SUBDIVS : 0, s = route.sOf(tile.index, k);
          for (let j = 0; j < SUBDIVS; j++) {
            const a = rowEdge(k, j), b = rowEdge(k, j + 1);
            const quad = [[a[0], bottomAt(a, s), a[2]], [b[0], bottomAt(b, s), b[2]], b, a];
            if (last) parts.base.quad(...quad); else parts.base.quad(quad[1], quad[0], quad[3], quad[2]);
          }
        }
        // 3. Curbstones, bridge planks, rails and stone posts at the page's positions, sitting on
        //    the deck's base and pitched with the road.
        const place = (xTile, yAbove, zTile, ry, sx, sy, sz, jitter) => {
          const zl = tile.flip ? -zTile : zTile, xl = tile.flip ? -xTile : xTile;
          const s = tile.s0 + ((zl + TILE_SIZE / 2) / TILE_SIZE) * (tile.s1 - tile.s0);
          const p = route.localToWorld(s, xl), f = route.frameAt(s);
          // The tile is stretched across the road: carry a rotated piece's direction through it.
          const ryl = Math.atan2(Math.sin(ry) * ROAD_LATERAL_SCALE, Math.cos(ry)) + (tile.flip ? Math.PI : 0);
          const heading = f.heading + ryl;
          const dx = Math.sin(heading) * sz / 2, dz = Math.cos(heading) * sz / 2;
          const hA = route.baseAt(p.x - dx, p.z - dz, s, tile), hB = route.baseAt(p.x + dx, p.z + dz, s, tile);
          const pitch = -Math.atan2(hB - hA, Math.max(0.01, sz));
          e.set(pitch + (jitter ? (random() - 0.5) * 0.06 : 0), heading, jitter ? (random() - 0.5) * 0.06 : 0, "YXZ");
          q.setFromEuler(e);
          v.set(p.x, (hA + hB) / 2 + yAbove, p.z);
          return { q, v };
        };
        for (const [cx, cy, cz, ry, sx, sy, sz, kind] of pieceDetailBoxes(tile.piece)) {
          const width = kind === "plank" ? sx * ROAD_LATERAL_SCALE : sx; // planks span the road
          const { q: qq, v: vv } = place(cx, cy, cz, ry, width, sy, sz, kind === "curb");
          matrix.compose(vv, qq, sc.set(width, sy, sz));
          normalMatrix.getNormalMatrix(matrix);
          if (kind === "plank") {
            timber.add(boxT, matrix, normalMatrix);
            // The floor copy closes the 7 cm gaps between planks (0.35 m apart), so the feet stay
            // on the plank tops instead of dipping to the deck between them.
            matrix.compose(vv, qq, sc.set(width, sy, 0.35));
            plankFloor.add(boxT, matrix, normalMatrix);
          }
          else if (kind === "rail") timber.add(boxT, matrix, normalMatrix);
          else parts.curb.add(boxT, matrix, normalMatrix); // curbstones and stone posts
        }
        // 4. Scattered faceted pebbles / clods / snow clumps along the shoulders.
        for (const [px, pz, s0, rx, ry] of piecePebbles(tile.piece, random)) {
          const zl = tile.flip ? -pz : pz, xl = tile.flip ? -px : px;
          const s = tile.s0 + ((zl + TILE_SIZE / 2) / TILE_SIZE) * (tile.s1 - tile.s0);
          const w = route.localToWorld(s, xl);
          const y = route.baseAt(w.x, w.z, s, tile) + DECK_Y + getRoadMaskHeight(tile.piece, px, pz) + 0.02;
          e.set(rx, ry + route.frameAt(s).heading, 0, "XYZ");
          matrix.compose(v.set(w.x, y, w.z), q.setFromEuler(e), sc.set(s0, s0 * 0.6, s0 * 0.9));
          normalMatrix.getNormalMatrix(matrix);
          parts.pebble.add(pebbleT, matrix, normalMatrix);
        }
      }
      const chunkName = `${route.id}-${Math.floor(c0 / CHUNK_TILES)}`;
      for (const [territory, parts] of byTerritory) {
        const tm = mats.territories[territory];
        // Deck geometry, kept per chunk with each tile's vertex range (for imprints).
        const pos = [], uv = [], idx = [], ranges = [];
        for (const d of parts.deck) {
          const start = pos.length / 3;
          pos.push(...d.pos); uv.push(...d.uv);
          for (let k = 0; k < SUBDIVS; k++) for (let j = 0; j < SUBDIVS; j++) {
            const a = start + k * (SUBDIVS + 1) + j, b = a + 1, c = a + SUBDIVS + 1, dd = c + 1;
            idx.push(a, c, b, b, c, dd);
          }
          const mid = d.tile.index;
          const f = route.frameAt((d.tile.s0 + d.tile.s1) / 2);
          ranges.push({ tile: d.tile, start, count: (SUBDIVS + 1) * (SUBDIVS + 1), centre: [f.x, f.z], index: mid });
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        geo.computeBoundingBox();
        geo.boundingBox.min.y -= 0.5; // imprints press the deck down
        geo.computeBoundingSphere();
        geo.boundingSphere.radius += 0.5;
        const deckMesh = new THREE.Mesh(geo, tm.road);
        deckMesh.name = "roadforge-deck";
        deckMesh.userData = { role: "walkable-surface", ownerInstanceId: "atlas:roads", route: route.id, chunk: chunkName, territory };
        deckMesh.receiveShadow = true;
        group.add(deckMesh);
        decks.push({ mesh: deckMesh, route: route.id, ranges, rest: new Float32Array(geo.attributes.position.array) });
        for (const [key, merger, mat, cast] of [["baseplate", parts.base, tm.baseplate, false], ["curbs", parts.curb, tm.curb, true], ["pebbles", parts.pebble, tm.pebble, false]]) {
          if (merger.empty) continue;
          const m = new THREE.Mesh(merger.build(THREE), mat);
          m.name = "roadforge-" + key;
          m.userData = { ownerInstanceId: "atlas:roads", route: route.id, chunk: chunkName, territory };
          m.castShadow = cast; m.receiveShadow = true;
          group.add(m);
        }
      }
      if (!timber.empty) {
        const m = new THREE.Mesh(timber.build(THREE), mats.woodBridge);
        m.name = "roadforge-bridge-timber";
        m.userData = { ownerInstanceId: "atlas:roads", route: route.id, chunk: chunkName };
        m.castShadow = true; m.receiveShadow = true;
        group.add(m);
        // The planks' tops are the bridge's floor (they stand ~6 cm proud of the deck).
        const floor = new THREE.Mesh(plankFloor.build(THREE), mats.woodBridge);
        floor.name = "roadforge-bridge-planks";
        floor.visible = false; // the timber mesh draws them; this copy is only walked on
        floor.userData = { role: "walkable-surface", ownerInstanceId: "atlas:roads", route: route.id, chunk: chunkName };
        group.add(floor);
        planks.push(floor);
      }
    }
  }
  boxT.dispose(); pebbleT.dispose();
  group.updateMatrixWorld(true);
  return { group, decks, planks, tileCount, chunks: chunkCount };
}
