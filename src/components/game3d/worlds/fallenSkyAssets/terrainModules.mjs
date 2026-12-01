import { getFallenSkyAssetRecord } from "./catalog.mjs";

const BUILT_MODULES = new Set(["A01","A02","A03","A04","A05","A06","A07","A08","A09","A10","A11","A12","A13"]);
const TILE = 4;
const clamp = (n, d, lo, hi) => Number.isFinite(Number(n)) ? Math.min(hi, Math.max(lo, Number(n))) : d;
const copy = (value) => JSON.parse(JSON.stringify(value));

function randomFor(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let next = Math.imul(value ^ (value >>> 15), 1 | value);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, z, seed) {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return value - Math.floor(value);
}

function noise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function dimensions(record) {
  const d = record.sourceSpec?.dimensions || {};
  return {
    w: clamp(d.width ?? d.w, TILE, 0.1, 10000),
    d: clamp(d.depth ?? d.d, TILE, 0.1, 10000),
  };
}

function disposeGroup(group) {
  const geometries = new Set(), materials = new Set();
  group.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    list.forEach((material) => material && materials.add(material));
  });
  while (group.children.length) group.remove(group.children[group.children.length - 1]);
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}

function addMesh(THREE, render, collision, geometry, material, xyz, euler, collidable = false) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(xyz.x || 0, xyz.y || 0, xyz.z || 0);
  if (euler) mesh.rotation.set(euler.x || 0, euler.y || 0, euler.z || 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  render.add(mesh);
  if (collidable) {
    const proxy = new THREE.Mesh(geometry.clone(), new THREE.MeshBasicMaterial({
      colorWrite: false, depthWrite: false, transparent: true, opacity: 0, side: THREE.DoubleSide,
    }));
    proxy.position.copy(mesh.position);
    proxy.rotation.copy(mesh.rotation);
    proxy.scale.copy(mesh.scale);
    proxy.name = mesh.name + "_collider";
    proxy.userData.role = "collider";
    collision.add(proxy);
  }
  return mesh;
}

function terrainGeometry(THREE, width, depth, segments, heightAt, colorAt) {
  const geometry = new THREE.PlaneGeometry(width, depth, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i), y = heightAt(x, z);
    positions.setY(i, y);
    colorAt(x, y, z, color);
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function roadDistance(id, x, z) {
  if (id === "A02") return Math.abs(x - Math.pow((z + 2) / 4, 1.6) * 0.78);
  if (id === "A03") return Math.abs(x + Math.pow((z + 2) / 4, 1.6) * 0.78);
  if (id === "A04") return x > 0 ? Math.min(Math.abs(x), Math.abs(z)) : Math.abs(x);
  if (id === "A05") return Math.min(Math.abs(x), Math.abs(z));
  if (id === "A13") return x + 0.85;
  return Math.abs(x);
}

function createMaterial(THREE, color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.04, flatShading: true, ...options });
}

function buildModule(THREE, record, state, render, collision, sockets) {
  const id = record.uploadId, size = dimensions(record);
  const width = id === "A08" ? 4 : size.w;
  const depth = id === "A08" ? 4 : size.d;
  const halfW = width / 2, halfD = depth / 2;
  const seed = (state.seed + state.variation * 131) >>> 0;
  const rng = randomFor(seed);
  const segments = state.lod === "0" ? 28 : state.lod === "2" ? 8 : 16;
  const baseHeight = (x, z) => state.baseY
    + Math.cos(x / width * Math.PI) * Math.cos(z / depth * Math.PI) * state.relief
    - z / depth * state.slopeNS + x / width * state.slopeEW;
  const material = (color, options) => createMaterial(THREE, color, options);
  const addSurface = (heightAt, colorAt, name) => {
    const geo = terrainGeometry(THREE, width, depth, segments, heightAt, colorAt);
    const mesh = addMesh(THREE, render, collision, geo,
      material("#ffffff", { vertexColors: true, side: THREE.DoubleSide }), { x: 0, y: 0, z: 0 }, null, true);
    mesh.name = name;
    mesh.userData = { moduleId: id, role: "walkable-surface" };
    return mesh;
  };
  const greenA = new THREE.Color("#345e38"), greenB = new THREE.Color("#6ca150");
  const dirtA = new THREE.Color("#8c6a4a"), dirtB = new THREE.Color("#c7a473");

  if (["A01","A02","A03","A04","A05","A13"].includes(id)) {
    const heightAt = (x, z) => {
      const distance = roadDistance(id, x, z);
      const w = 1.15 + (noise(x * 1.4, z * 1.4, seed) - 0.5) * 0.24;
      const rut = distance < w ? -0.055 * Math.exp(-Math.pow((distance - 0.45) / 0.22, 2)) : 0.04;
      return baseHeight(x, z) + rut;
    };
    addSurface(heightAt, (x, y, z, color) => {
      const n = noise(x * 1.6, z * 1.6, seed);
      const road = roadDistance(id, x, z) < 1.12 + (n - 0.5) * 0.28;
      color.lerpColors(road ? dirtA : greenA, road ? dirtB : greenB, n);
    }, id + "-walkable-surface");
    for (let i = 0; i < Math.floor(14 * state.density); i++) {
      const radius = 0.07 + rng() * 0.07;
      const rock = addMesh(THREE, render, collision, new THREE.IcosahedronGeometry(radius, 1),
        material(rng() > 0.5 ? "#8b8378" : "#b8ab98"),
        { x: (rng() - 0.5) * 3.4, y: 0.05, z: (rng() - 0.5) * 3.4 }, null);
      rock.scale.set(1 + rng() * 0.28, 0.55, 0.8 + rng() * 0.3);
      rock.rotation.y = rng() * Math.PI;
      rock.name = "roadside-rock";
      rock.userData = { moduleId: id, role: "scatter-prop" };
    }
  } else if (id === "A06" || id === "A07") {
    const brick = id === "A07";
    const floorColor = new THREE.Color(brick ? "#8e8275" : "#858d96");
    addSurface(baseHeight, (x, y, z, color) => color.copy(floorColor), id + "-walkable-surface");
    const cols = brick ? 7 : 5, rows = brick ? 11 : 5;
    const cellW = (width - 0.16) / cols, cellD = (depth - 0.16) / rows;
    const palette = brick ? ["#b55d42","#c9734e","#9c4b36","#bf8356"] : ["#9aa2aa","#828b94","#b2b9bf","#757e87"];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const x = -halfW + (col + 0.5) * cellW + (row % 2) * cellW * 0.42;
      const z = -halfD + (row + 0.5) * cellD;
      if (Math.abs(x) > halfW - 0.12) continue;
      const slab = addMesh(THREE, render, collision, new THREE.BoxGeometry(cellW * 0.9, 0.08, cellD * 0.88),
        material(palette[Math.floor(rng() * palette.length)]),
        { x, y: baseHeight(x, z) + 0.04 + (rng() - 0.5) * 0.015, z }, null, true);
      slab.name = "paving-slab";
      slab.userData = { moduleId: id, role: "walkable-surface" };
    }
  } else if (id === "A08") {
    const bridgeWidth = 2.4, length = 4, woods = ["#8c5f3c","#734d30","#a67a53","#966d48"];
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const plank = addMesh(THREE, render, collision, new THREE.BoxGeometry(bridgeWidth, 0.09, 0.28),
        material(woods[i % woods.length]),
        { x: 0, y: state.baseY + t * (0.72 + state.relief * 0.4) + 0.05, z: -length / 2 + t * length },
        { x: -0.17, y: 0, z: 0 }, true);
      plank.name = "bridge-deck-plank";
      plank.userData = { moduleId: id, role: "walkable-surface" };
    }
    const beam = material("#5c3c24");
    for (const side of [-1, 1]) {
      const rail = addMesh(THREE, render, collision, new THREE.BoxGeometry(0.1, 0.1, length + 0.15), beam,
        { x: side * (bridgeWidth / 2 - 0.12), y: state.baseY + 1.18, z: 0 }, { x: -0.17, y: 0, z: 0 }, true);
      rail.name = "bridge-rail";
      rail.userData = { moduleId: id, role: "obstacle" };
      for (let post = 0; post < 3; post++) {
        const t = post / 2;
        const support = addMesh(THREE, render, collision, new THREE.BoxGeometry(0.13, 1.05, 0.13), beam,
          { x: side * (bridgeWidth / 2 - 0.12), y: state.baseY + t * 0.72 + 0.5, z: -length / 2 + 0.25 + t * (length - 0.5) }, null, true);
        support.name = "bridge-rail-post";
      }
    }
  } else if (id === "A09") {
    const wood = material("#5a4231");
    const post = addMesh(THREE, render, collision, new THREE.CylinderGeometry(0.06, 0.09, 2.3, 6), wood,
      { x: 0, y: state.baseY + 1.15, z: 0 }, null, true);
    post.name = "lantern-post";
    const arm = addMesh(THREE, render, collision, new THREE.BoxGeometry(0.08, 0.08, 0.65), wood,
      { x: 0, y: state.baseY + 2.15, z: 0.28 }, null);
    arm.name = "lantern-arm";
    addMesh(THREE, render, collision, new THREE.ConeGeometry(0.22, 0.18, 4), material("#394047", { metalness: 0.5 }),
      { x: 0, y: state.baseY + 1.98, z: 0.52 }, null).name = "lantern-roof";
    addMesh(THREE, render, collision, new THREE.BoxGeometry(0.22, 0.28, 0.22),
      material("#ffdf88", { emissive: "#ffaa33", emissiveIntensity: 2.2, roughness: 0.3 }),
      { x: 0, y: state.baseY + 1.76, z: 0.52 }, null).name = "lantern-glass";
    const light = new THREE.PointLight(0xffbb55, 1.2, 5);
    light.position.set(0, state.baseY + 1.76, 0.52);
    light.name = "lantern-light";
    render.add(light);
  } else if (id === "A10") {
    const stone = material("#9aa1a8");
    for (const side of [-1, 1]) {
      addMesh(THREE, render, collision, new THREE.BoxGeometry(1.1, 0.4, 1.1), stone,
        { x: side * 1.75, y: state.baseY + 0.2, z: 0 }, null, true).name = "gateway-plinth";
      addMesh(THREE, render, collision, new THREE.BoxGeometry(0.82, 3, 0.82), stone,
        { x: side * 1.75, y: state.baseY + 1.9, z: 0 }, null, true).name = "gateway-column";
    }
    for (let i = 0; i < 7; i++) {
      const angle = i / 6 * Math.PI;
      addMesh(THREE, render, collision, new THREE.BoxGeometry(0.62, 0.52, 0.88), stone,
        { x: Math.cos(angle) * 1.75, y: state.baseY + 3.25 + Math.sin(angle) * 1.05, z: 0 },
        { z: angle - Math.PI / 2 }, true).name = "gateway-arch-block";
    }
  } else if (id === "A11") {
    const low = new THREE.Color("#47525e"), high = new THREE.Color("#80878f");
    const heightAt = (x, z) => baseHeight(x, z) - 0.16 * Math.exp(-(x*x + z*z) * 0.7)
      + (noise(x * 2, z * 2, seed) - 0.5) * 0.1;
    addSurface(heightAt, (x, y, z, color) => color.lerpColors(low, high, noise(x * 1.8, z * 1.8, seed)), "cave-floor-surface");
    const puddle = addMesh(THREE, render, collision, new THREE.CircleGeometry(1.05, 16),
      material("#2ea8b8", { roughness: 0.18, transparent: true, opacity: 0.82 }),
      { x: 0, y: baseHeight(0, 0) - 0.08, z: 0 }, { x: -Math.PI / 2 });
    puddle.name = "cave-puddle";
  } else if (id === "A12") {
    for (let i = 0; i < 6; i++) {
      const h = (i + 1) * 0.13, tread = depth / 6;
      const step = addMesh(THREE, render, collision, new THREE.BoxGeometry(width * 0.81, h, tread * 0.96),
        material(i % 2 ? "#707882" : "#80878f"),
        { x: 0, y: state.baseY + h / 2, z: halfD - (i + 0.5) * tread }, null, true);
      step.name = "cave-stair-tread";
      step.userData = { moduleId: id, role: "walkable-surface" };
    }
  }

  const edgeTypes = record.sourceSpec?.edgeTypes || {};
  const anchorPositions = [
    ["N", 0, state.baseY, -halfD], ["S", 0, state.baseY, halfD],
    ["E", halfW, state.baseY, 0], ["W", -halfW, state.baseY, 0],
  ];
  for (const [direction, x, y, z] of anchorPositions) {
    const edgeType = edgeTypes[direction];
    if (edgeType === "none") continue;
    const socket = new THREE.Object3D();
    socket.name = "socket-" + direction.toLowerCase();
    socket.position.set(x, y, z);
    socket.userData = { direction, edgeType: edgeType || "untyped" };
    sockets.add(socket);
  }
}

export function isFallenSkyTerrainModuleAvailable(uploadId) {
  return BUILT_MODULES.has(String(uploadId || "").toUpperCase());
}

export function createFallenSkyTerrainModule(THREE, uploadId, initialState = {}) {
  const id = String(uploadId || "").toUpperCase();
  const record = getFallenSkyAssetRecord(id);
  if (!THREE?.Group || !THREE?.Mesh || !THREE?.Box3) {
    throw new TypeError("Pass the app's Three.js namespace to createFallenSkyTerrainModule.");
  }
  if (!record.sourceAvailable) throw new Error("Missing source for " + id + "; no geometry was fabricated.");
  if (!BUILT_MODULES.has(id)) throw new RangeError("No native Three.js adapter is registered for " + id + ".");

  const root = new THREE.Group();
  root.name = "FallenSky_" + id;
  root.userData = { moduleId: id, masterTargetsProposed: [...record.masterTargetsProposed] };
  const renderRoot = new THREE.Group();
  const colliderRoot = new THREE.Group();
  const socketRoot = new THREE.Group();
  renderRoot.name = id + "_render";
  colliderRoot.name = id + "_colliders";
  socketRoot.name = id + "_sockets";
  root.add(renderRoot, colliderRoot, socketRoot);

  const defaults = {
    seed: record.sourceSpec?.seed ?? 1037, variation: 0, baseY: 0, relief: 0.18,
    slopeNS: 0, slopeEW: 0, density: 1, lod: "auto",
    transform: { posX: 0, posY: 0, posZ: 0, rotY: 0, scale: 1 },
  };
  let state;
  let disposed = false;

  function normalize(patch) {
    const merged = { ...defaults, ...(state || {}), ...patch };
    merged.transform = { ...defaults.transform, ...(state?.transform || {}), ...(patch.transform || {}) };
    merged.seed = Math.trunc(clamp(merged.seed, 1037, 0, 0xffffffff)) >>> 0;
    merged.variation = Math.trunc(clamp(merged.variation, 0, -100000, 100000));
    merged.baseY = clamp(merged.baseY, 0, -10000, 10000);
    merged.relief = clamp(merged.relief, 0.18, 0, 20);
    merged.slopeNS = clamp(merged.slopeNS, 0, -10, 10);
    merged.slopeEW = clamp(merged.slopeEW, 0, -10, 10);
    merged.density = clamp(merged.density, 1, 0, 4);
    merged.lod = ["auto","0","1","2"].includes(String(merged.lod)) ? String(merged.lod) : "auto";
    for (const [key, fallback] of Object.entries(defaults.transform)) {
      merged.transform[key] = clamp(merged.transform[key], fallback, key === "scale" ? 0.01 : -100000, 100000);
    }
    return merged;
  }

  function rebuild() {
    disposeGroup(renderRoot);
    disposeGroup(colliderRoot);
    disposeGroup(socketRoot);
    buildModule(THREE, record, state, renderRoot, colliderRoot, socketRoot);
    root.position.set(state.transform.posX, state.transform.posY, state.transform.posZ);
    root.rotation.y = state.transform.rotY * Math.PI / 180;
    root.scale.setScalar(state.transform.scale);
    root.userData.state = copy(state);
  }

  const handle = {
    root, renderRoot, colliderRoot,
    get state() { return copy(state); },
    update(patch = {}) {
      if (disposed) throw new Error("Cannot update a disposed Fallen Sky module.");
      state = normalize(patch);
      rebuild();
      return handle;
    },
    serialize() { return { schemaVersion: 1, uploadId: id, state: copy(state) }; },
    restore(snapshot) {
      if (!snapshot || snapshot.schemaVersion !== 1 || String(snapshot.uploadId).toUpperCase() !== id) {
        throw new TypeError("Serialized state does not match module " + id + ".");
      }
      return handle.update(snapshot.state || {});
    },
    getBounds() {
      if (disposed) throw new Error("Cannot query a disposed Fallen Sky module.");
      root.updateWorldMatrix(true, true);
      return new THREE.Box3().setFromObject(renderRoot);
    },
    getAnchors() {
      if (disposed) throw new Error("Cannot query a disposed Fallen Sky module.");
      root.updateWorldMatrix(true, true);
      return socketRoot.children.map((socket) => ({
        name: socket.name, direction: socket.userData.direction, edgeType: socket.userData.edgeType,
        position: root.localToWorld(socket.position.clone()),
      }));
    },
    getCollider() {
      if (disposed) throw new Error("Cannot query a disposed Fallen Sky module.");
      return colliderRoot;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeGroup(renderRoot);
      disposeGroup(colliderRoot);
      disposeGroup(socketRoot);
      if (root.parent) root.parent.remove(root);
    },
  };
  state = normalize(initialState);
  rebuild();
  return handle;
}
