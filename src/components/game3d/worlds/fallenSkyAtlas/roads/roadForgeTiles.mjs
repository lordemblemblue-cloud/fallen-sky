// RoadForge: the owner's modular road builder
// (roadforge_modular_webgpu_directx_12_road_builder.html, 2026-12-03), ported as it is written.
// Kept from the page: tile size and deck height, the 14x14 deformable deck, the territory
// configs (forest dirt, winter snow, desert sand), the procedural micro-grain textures and bump
// maps, the boot imprint texture, the piece ports and their rotation, the crowned deck profile
// with wheel ruts and raised shoulders, the curbstones, the bridge's timber planks, rails and
// stone posts, the shoulder pebbles, the Lego snap studs on open ports and the four shape presets
// (S-curve with its bridge centrepiece, hook, L-bend, crossroads).
// Left out: the page's studio (renderer, camera, lights, grid helper, HUD, pointer tools,
// demo walker); the game has its own.
// Changes for the game: Math.random() is a seeded random (the same road every load), and the
// page's canvas comes from options.document (Node tests pass a stub).

export const TILE_SIZE = 4.0;
export const DECK_Y = 0.28;
export const SUBDIVS = 14; // 14x14 low-poly faceted surface grid per tile for real 3D indentation
export const HALF_ROAD = 1.18; // the drivable crown's half width inside a 4 m tile

export const TERRITORIES = Object.freeze({
  forest: {
    name: "Forest Dirt",
    bgHex: 0x0d1613,
    roadBase: "#5d432c",
    roadMid: "#705337",
    rutDark: "#3f2b1a",
    edgeAccent: "#36582c",
    curbHex: 0x626b64,
    pebbleHex: 0x7a6855,
    baseplateHex: 0x26211c,
    imprintHex: 0x2b1b0f,
    particleColors: [0x6e4f33, 0x8c6844, 0x4b3420, 0xa18464],
    dustColor: 0x8f7458,
  },
  winter: {
    name: "Winter Snow",
    bgHex: 0x0c1421,
    roadBase: "#dde9f5",
    roadMid: "#eef5fc",
    rutDark: "#9cb6cf",
    edgeAccent: "#f8fbff",
    curbHex: 0x7b8c9e,
    pebbleHex: 0xb8cde0,
    baseplateHex: 0x202b38,
    imprintHex: 0x7f9db8,
    particleColors: [0xffffff, 0xe2f0ff, 0xc7e0f7, 0xdbeafe],
    dustColor: 0xeaf4ff,
  },
  desert: {
    name: "Desert Sand",
    bgHex: 0x1a130d,
    roadBase: "#d6a96e",
    roadMid: "#e3bc84",
    rutDark: "#a67642",
    edgeAccent: "#c48d4d",
    curbHex: 0xb58652,
    pebbleHex: 0x996a3d,
    baseplateHex: 0x332417,
    imprintHex: 0x8f6032,
    particleColors: [0xe6be82, 0xd4a05b, 0xf2d49b, 0xb88142],
    dustColor: 0xe5be85,
  },
});
export const TERRITORY_KEYS = Object.freeze(Object.keys(TERRITORIES));

// Port Bitmasks: 0=North(-Z), 1=East(+X), 2=South(+Z), 3=West(-X)
export const PIECE_PORTS = Object.freeze({
  straight: [0, 2],
  curve: [2, 1],
  t_junc: [1, 2, 3],
  cross: [0, 1, 2, 3],
  bridge: [0, 2],
  endcap: [2],
});

/** A small seeded random in [0, 1) (mulberry32), standing in for the page's Math.random(). */
export function seededRandom(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Rotate port indices by rotSteps (each step = +90 deg CCW around Y)
// In Three.js +90 deg Y rotation maps: North(0,-Z) -> West(3,-X) -> South(2,+Z) -> East(1,+X)
// Kept as the page writes it: its table [0, 3, 2, 1] leaves North and South where they are
// (0 -> 0, 2 -> 2) and swaps East and West, so on a turned piece the studs it shows can sit on a
// side that is joined. Only the Lego studs use it; the atlas roads do not (owner question).
export function getWorldPorts(pieceType, rotSteps) {
  const base = PIECE_PORTS[pieceType] || [0, 2];
  const mapCCW = [0, 3, 2, 1];
  return base.map((p) => {
    let cur = p;
    for (let r = 0; r < ((rotSteps % 4) + 4) % 4; r++) cur = mapCCW[cur];
    return cur;
  });
}

// Distance from local point (x, z) to road centerline for each piece type, turned into the deck's
// height: sculpted road crown + subtle wheel ruts + raised shoulders.
export function getRoadMaskHeight(pieceType, x, z) {
  const halfRoad = HALF_ROAD;
  let dist = 99;
  if (pieceType === "straight" || pieceType === "bridge") {
    dist = Math.abs(x);
  } else if (pieceType === "curve") {
    // Connects South (0, +2) and East (+2, 0), center of arc at (+2, +2), radius = 2
    const r = Math.hypot(x - 2.0, z - 2.0);
    dist = Math.abs(r - 2.0);
  } else if (pieceType === "t_junc") {
    const dEW = Math.abs(z);
    const dS = z >= 0 ? Math.abs(x) : Math.hypot(x, z);
    dist = Math.min(dEW, dS);
  } else if (pieceType === "cross") {
    dist = Math.min(Math.abs(x), Math.abs(z));
  } else if (pieceType === "endcap") {
    // Connects South(+Z) up to center (0, 0) rounded turnaround
    dist = z >= 0 ? Math.abs(x) : Math.hypot(x, z);
  }
  if (dist < halfRoad) {
    const u = dist / halfRoad; // 0 at center, 1 at curb edge
    const wheelRut = -0.042 * Math.exp(-Math.pow((u - 0.48) / 0.17, 2));
    const crown = (1 - u * u) * 0.045;
    return crown + wheelRut;
  }
  // Raised shoulder bank (snowdrift / sandbank / grassy dirt verge)
  const edgeT = Math.min(1, (dist - halfRoad) / 0.65);
  return 0.02 + Math.sin(edgeT * Math.PI * 0.5) * 0.12;
}

// ---- Procedural micro-grain textures (albedo + bump), as the page draws them ----
export function createMicroGrainTextures(THREE, terrKey, options = {}) {
  const doc = options.document || globalThis.document;
  const random = options.random || seededRandom(terrKey.length * 7919 + terrKey.charCodeAt(0));
  const cfg = TERRITORIES[terrKey];
  const size = 512;
  const diffCanvas = doc.createElement("canvas");
  diffCanvas.width = size; diffCanvas.height = size;
  const ctx = diffCanvas.getContext("2d");
  const bumpCanvas = doc.createElement("canvas");
  bumpCanvas.width = size; bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  // Base Fill
  ctx.fillStyle = cfg.roadBase;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);

  // Soft Organic Patches (Clumps / Drifts / Moisture variation)
  for (let i = 0; i < 90; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = 18 + random() * 52;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? cfg.roadMid : cfg.rutDark);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    bctx.globalAlpha = 0.22;
    bctx.fillStyle = i % 2 === 0 ? "#b0b0b0" : "#505050";
    bctx.beginPath(); bctx.arc(x, y, r * 0.7, 0, Math.PI * 2); bctx.fill();
  }
  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  if (terrKey === "desert") {
    // Fine Wind-Rippled Sand Waves
    for (let y = 0; y < size; y += 14) {
      ctx.strokeStyle = "rgba(255, 240, 200, 0.22)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      bctx.strokeStyle = "rgba(220, 220, 220, 0.35)";
      bctx.lineWidth = 4;
      bctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wy = y + Math.sin(x * 0.035 + y * 0.1) * 4;
        if (x === 0) { ctx.moveTo(x, wy); bctx.moveTo(x, wy); } else { ctx.lineTo(x, wy); bctx.lineTo(x, wy); }
      }
      ctx.stroke();
      bctx.stroke();
    }
  } else if (terrKey === "winter") {
    // Sparkling Snow Crust & Subtle Packed Tire Tracks
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillRect(random() * size, random() * size, 2, 2);
    }
  } else {
    // Forest Dirt: Tiny Cracks & Embedded Pebbles
    for (let i = 0; i < 65; i++) {
      const px = random() * size, py = random() * size;
      const pr = 2 + random() * 4.5;
      ctx.fillStyle = i % 3 === 0 ? "#8c8376" : "#4a3d31";
      ctx.beginPath(); ctx.ellipse(px, py, pr, pr * 0.75, random() * Math.PI, 0, Math.PI * 2); ctx.fill();
      bctx.fillStyle = "#e5e5e5";
      bctx.beginPath(); bctx.ellipse(px, py, pr, pr * 0.75, 0, 0, Math.PI * 2); bctx.fill();
    }
  }

  // 12,000 Individual Micro-Grains of Dirt / Snow / Sand
  for (let i = 0; i < 12000; i++) {
    const gx = random() * size;
    const gy = random() * size;
    const gs = 1 + random() * 1.8;
    const bright = random() > 0.48;
    if (terrKey === "forest") ctx.fillStyle = bright ? "rgba(176, 142, 102, 0.32)" : "rgba(34, 20, 10, 0.36)";
    else if (terrKey === "winter") ctx.fillStyle = bright ? "rgba(255, 255, 255, 0.55)" : "rgba(128, 160, 195, 0.28)";
    else ctx.fillStyle = bright ? "rgba(255, 236, 190, 0.42)" : "rgba(130, 82, 36, 0.34)";
    ctx.fillRect(gx, gy, gs, gs);
    bctx.fillStyle = bright ? "rgba(245,245,245,0.45)" : "rgba(30,30,30,0.45)";
    bctx.fillRect(gx, gy, gs, gs);
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

// Boot-Print Decal Texture
export function createBootImprintTexture(THREE, options = {}) {
  const doc = options.document || globalThis.document;
  const c = doc.createElement("canvas"); c.width = 128; c.height = 128;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.beginPath(); ctx.ellipse(64, 44, 24, 34, 0, 0, Math.PI * 2); ctx.fill(); // sole front
  ctx.beginPath(); ctx.ellipse(64, 96, 19, 18, 0, 0, Math.PI * 2); ctx.fill(); // heel
  ctx.globalCompositeOperation = "destination-out"; // tread grooves
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  for (let y = 24; y < 74; y += 12) ctx.fillRect(36, y, 56, 3);
  ctx.globalCompositeOperation = "source-over";
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The page's per-territory materials plus its shared timber and Lego pin materials. */
export function createRoadForgeMaterials(THREE, options = {}) {
  const bootTex = createBootImprintTexture(THREE, options);
  const territories = {};
  for (const k of TERRITORY_KEYS) {
    const cfg = TERRITORIES[k];
    const tex = createMicroGrainTextures(THREE, k, options);
    territories[k] = {
      road: new THREE.MeshStandardMaterial({
        map: tex.map, bumpMap: tex.bumpMap, bumpScale: 0.09,
        roughness: k === "winter" ? 0.62 : 0.88, metalness: 0.04, flatShading: true,
      }),
      curb: new THREE.MeshStandardMaterial({ color: cfg.curbHex, roughness: 0.82, flatShading: true }),
      pebble: new THREE.MeshStandardMaterial({ color: cfg.pebbleHex, roughness: 0.86, flatShading: true }),
      baseplate: new THREE.MeshStandardMaterial({ color: cfg.baseplateHex, roughness: 0.72, metalness: 0.18, flatShading: true }),
      imprint: new THREE.MeshBasicMaterial({ map: bootTex, color: cfg.imprintHex, transparent: true, opacity: 0.62, depthWrite: false }),
    };
    for (const m of Object.values(territories[k])) m.name = "roadforge-" + k;
  }
  const woodBridge = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.78, flatShading: true });
  woodBridge.name = "roadforge-timber";
  const legoPin = new THREE.MeshStandardMaterial({
    color: 0x38f2ff, emissive: 0x06b6d4, emissiveIntensity: 0.65, roughness: 0.25, metalness: 0.55, flatShading: true,
  });
  legoPin.name = "roadforge-lego-pin";
  return { territories, woodBridge, legoPin, bootTex };
}

// ---- Piece details in tile-local units (the page's numbers), shared by the grid tile builder
// below and the atlas path tiles (roadPathTiles.mjs). Each entry: [x, y above the tile base, z,
// rotationY, sizeX, sizeY, sizeZ, kind] with kind "curb" | "post" | "plank" | "rail". ----
export function pieceDetailBoxes(pieceType) {
  const out = [];
  const curb = (cx, cy, cz, ry, sx = 0.24, sy = 0.16, sz = 0.52) => out.push([cx, cy, cz, ry, sx, sy, sz, "curb"]);
  if (pieceType === "straight") {
    for (let z = -1.65; z <= 1.65; z += 0.66) { curb(-1.32, DECK_Y + 0.07, z, 0); curb(1.32, DECK_Y + 0.07, z, 0); }
  } else if (pieceType === "bridge") {
    // Low-Poly Timber Planks & Stone Parapet Rails
    for (let z = -1.75; z <= 1.75; z += 0.35) out.push([0, DECK_Y + 0.07, z, 0, 2.45, 0.08, 0.28, "plank"]);
    for (const px of [-1.34, 1.34]) {
      out.push([px, DECK_Y + 0.52, 0, 0, 0.18, 0.14, 3.85, "rail"]);
      for (const pz of [-1.6, 0, 1.6]) out.push([px, DECK_Y + 0.30, pz, 0, 0.22, 0.62, 0.22, "post"]);
    }
  } else if (pieceType === "curve") {
    // Curved Curbstones along inner & outer arc
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * (Math.PI / 2);
      const ox = 2.0 - Math.cos(a) * 3.30, oz = 2.0 - Math.sin(a) * 3.30;
      if (Math.abs(ox) <= 1.92 && Math.abs(oz) <= 1.92) curb(ox, DECK_Y + 0.07, oz, -a, 0.24, 0.16, 0.55);
      curb(2.0 - Math.cos(a) * 0.72, DECK_Y + 0.07, 2.0 - Math.sin(a) * 0.72, -a, 0.22, 0.16, 0.32);
    }
  } else if (pieceType === "t_junc") {
    for (let x = -1.6; x <= 1.6; x += 0.64) curb(x, DECK_Y + 0.07, -1.32, Math.PI / 2);
    curb(-1.42, DECK_Y + 0.08, 1.42, Math.PI / 4, 0.28, 0.18, 0.42);
    curb(1.42, DECK_Y + 0.08, 1.42, -Math.PI / 4, 0.28, 0.18, 0.42);
  } else if (pieceType === "cross") {
    for (const [cx, cz] of [[-1.42, -1.42], [1.42, -1.42], [-1.42, 1.42], [1.42, 1.42]]) curb(cx, DECK_Y + 0.10, cz, Math.PI / 4, 0.34, 0.22, 0.34);
  } else if (pieceType === "endcap") {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      curb(Math.cos(a) * 1.32, DECK_Y + 0.07, Math.sin(a) * 1.32, -a, 0.24, 0.16, 0.48);
    }
  }
  return out;
}

/** The page's 16 shoulder pebble draws for one tile: [x, z, scale, rotX, rotY] in tile units. */
export function piecePebbles(pieceType, random) {
  const out = [];
  for (let i = 0; i < 16; i++) {
    const px = (random() - 0.5) * 3.6;
    const pz = (random() - 0.5) * 3.6;
    const h = DECK_Y + getRoadMaskHeight(pieceType, px, pz);
    if (h > DECK_Y + 0.06 || random() < 0.22) out.push([px, pz, 0.55 + random() * 1.25, random() * 3, random() * 3]);
  }
  return out;
}

const PIN_OFFSETS = [
  [0, 0.14, -TILE_SIZE / 2 - 0.12, 0], // 0: North
  [TILE_SIZE / 2 + 0.12, 0.14, 0, Math.PI / 2], // 1: East
  [0, 0.14, TILE_SIZE / 2 + 0.12, 0], // 2: South
  [-TILE_SIZE / 2 - 0.12, 0.14, 0, Math.PI / 2], // 3: West
];

/**
 * The page's createRoadTile, on a 4 m grid (used for its shape presets).
 * Returns { gx, gz, pieceType, rotSteps, root, baseMesh, deckMesh, deckGeo, baseHeights, curbGroup,
 * pebbleGroup, portPins, worldPorts }.
 */
export function createRoadTile(THREE, mats, territory, gx, gz, pieceType, rotSteps = 0, random = seededRandom(gx * 73856093 ^ gz * 19349663)) {
  const tm = mats.territories[territory];
  const root = new THREE.Group();
  root.name = "roadforge-tile-" + pieceType;
  root.position.set(gx * TILE_SIZE, 0, gz * TILE_SIZE);
  root.rotation.y = rotSteps * (Math.PI / 2);

  const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.02, DECK_Y, TILE_SIZE - 0.02), tm.baseplate);
  baseMesh.position.y = DECK_Y / 2;
  baseMesh.castShadow = true; baseMesh.receiveShadow = true;
  root.add(baseMesh);

  const deckGeo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE, SUBDIVS, SUBDIVS);
  deckGeo.rotateX(-Math.PI / 2);
  const pos = deckGeo.attributes.position;
  const baseHeights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vz = pos.getZ(i);
    const h = DECK_Y + getRoadMaskHeight(pieceType, vx, vz) + Math.sin(vx * 7.3 + vz * 5.1) * 0.014;
    pos.setY(i, h);
    baseHeights[i] = h;
  }
  deckGeo.computeVertexNormals();
  const deckMesh = new THREE.Mesh(deckGeo, tm.road);
  deckMesh.castShadow = true; deckMesh.receiveShadow = true;
  root.add(deckMesh);

  const curbGroup = new THREE.Group();
  const pebbleGroup = new THREE.Group();
  root.add(curbGroup, pebbleGroup);
  for (const [cx, cy, cz, ry, sx, sy, sz, kind] of pieceDetailBoxes(pieceType)) {
    const timber = kind === "plank" || kind === "rail";
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), timber ? mats.woodBridge : tm.curb);
    m.position.set(cx, cy, cz);
    if (kind === "curb") m.rotation.set((random() - 0.5) * 0.06, ry, (random() - 0.5) * 0.06);
    m.castShadow = true; m.receiveShadow = kind !== "rail";
    (timber ? root : curbGroup).add(m);
  }
  const pebGeo = new THREE.DodecahedronGeometry(0.08, 0);
  for (const [px, pz, sc, rx, ry] of piecePebbles(pieceType, random)) {
    const m = new THREE.Mesh(pebGeo, tm.pebble);
    m.scale.set(sc, sc * 0.6, sc * 0.9);
    m.position.set(px, DECK_Y + getRoadMaskHeight(pieceType, px, pz) + 0.02, pz);
    m.rotation.set(rx, ry, 0);
    m.castShadow = true;
    pebbleGroup.add(m);
  }

  // Lego Snap-Pin Connectors on each open road port (hidden when snapped to a neighbour)
  const portPins = {};
  for (const p of PIECE_PORTS[pieceType] || [0, 2]) {
    const pinGroup = new THREE.Group();
    const [px, py, pz, ry] = PIN_OFFSETS[p];
    pinGroup.position.set(px, py, pz);
    pinGroup.rotation.y = ry;
    for (const sx of [-0.45, 0.45]) { // dual Lego-style interlocking studs
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 8), mats.legoPin);
      stud.rotation.x = Math.PI / 2;
      stud.position.x = sx;
      pinGroup.add(stud);
    }
    root.add(pinGroup);
    portPins[p] = pinGroup;
  }
  return { gx, gz, pieceType, rotSteps, root, baseMesh, deckMesh, deckGeo, baseHeights, curbGroup, pebbleGroup, portPins, worldPorts: getWorldPorts(pieceType, rotSteps) };
}

const NEIGHBOUR_DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N, E, S, W

/** The page's refreshAllLegoPins: a stud pair shows only on a port with no tile beside it. */
export function refreshLegoPins(tiles, showLegoPins = true) {
  const byKey = new Map(tiles.map((t) => [t.gx + "," + t.gz, t]));
  for (const tile of tiles) {
    for (const [localP, pinGroup] of Object.entries(tile.portPins)) {
      let worldP = Number(localP);
      for (let r = 0; r < ((tile.rotSteps % 4) + 4) % 4; r++) worldP = [0, 3, 2, 1][worldP];
      const [dx, dz] = NEIGHBOUR_DIRS[worldP];
      pinGroup.visible = showLegoPins && !byKey.has(tile.gx + dx + "," + (tile.gz + dz));
    }
  }
}

// The page's quick-shape presets: [gx, gz, piece, rotSteps].
export const SHAPE_PRESETS = Object.freeze({
  // Sweeping Classic S-Curve with Bridge centerpiece
  s_curve: [[-2, 2, "endcap", 0], [-2, 1, "straight", 0], [-2, 0, "curve", 0], [-1, 0, "straight", 1], [0, 0, "bridge", 1],
    [1, 0, "curve", 2], [1, -1, "straight", 0], [1, -2, "curve", 0], [2, -2, "endcap", 1]],
  // Shepherd's Hook / U-Turn Road
  hook: [[-1, 2, "endcap", 0], [-1, 1, "straight", 0], [-1, 0, "straight", 0], [-1, -1, "curve", 0], [0, -1, "straight", 1],
    [1, -1, "curve", 3], [1, 0, "endcap", 2]],
  // Crisp L-Bend
  l_shape: [[-1, 2, "endcap", 0], [-1, 1, "straight", 0], [-1, 0, "straight", 0], [-1, -1, "curve", 0], [0, -1, "bridge", 1],
    [1, -1, "straight", 1], [2, -1, "endcap", 1]],
  // 4-Way Town Crossroads
  crossroads: [[0, 0, "cross", 0], [0, -1, "straight", 0], [0, -2, "endcap", 2], [0, 1, "straight", 0], [0, 2, "endcap", 0],
    [-1, 0, "bridge", 1], [-2, 0, "endcap", 3], [1, 0, "straight", 1], [2, 0, "endcap", 1]],
});

/** Build one of the page's presets as a group of grid tiles. */
export function buildShapePreset(THREE, mats, presetKey, territory = "forest", options = {}) {
  const group = new THREE.Group();
  group.name = "roadforge-preset-" + presetKey;
  const tiles = SHAPE_PRESETS[presetKey].map(([gx, gz, piece, rot]) => createRoadTile(THREE, mats, territory, gx, gz, piece, rot));
  tiles.forEach((t) => group.add(t.root));
  refreshLegoPins(tiles, options.showLegoPins !== false);
  return { group, tiles };
}
