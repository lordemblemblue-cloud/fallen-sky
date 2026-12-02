import { A37_CLASS_PRESETS, createA37ElevationRegister } from "./a37ElevationRegister.mjs";
import { buildA51FenceGateSignpost } from "./owner/a51FenceGateSignpost.mjs";
import { buildA52StoneGateway } from "./owner/a52StoneGateway.mjs";
import { buildA53TownHouse } from "./owner/a53TownHouse.mjs";
import { buildA54TownMarket } from "./owner/a54TownMarket.mjs";
import { buildA55CivicLandmarks } from "./owner/a55CivicLandmarks.mjs";
import { buildA56CaveEntrance } from "./owner/a56CaveEntrance.mjs";
import { buildA58CaveFloorSteps } from "./owner/a58CaveFloorSteps.mjs";
import { buildA59CaveFormation } from "./owner/a59CaveFormations.mjs";
import { buildA60CaveLake } from "./owner/a60CaveLake.mjs";
import { buildA61HiddenChamber } from "./owner/a61HiddenChamber.mjs";
import { buildA62BossArena } from "./owner/a62BossArena.mjs";
import { buildA63MoonSanctuary } from "./owner/a63MoonSanctuary.mjs";
import { buildA64RitualRelic } from "./owner/a64RitualRelic.mjs";
import { sampleFallenSkyWorldDraftHeight } from "./worldAtlasDraft.mjs";

const SIZE = {
  A37: [120, 100, 32], A38: [180, 44, 24], A39: [22, 18, 16],
  A40: [42, 38, 26], A41: [92, 48, 38], A42: [180, 180, 95],
  A43: [14, 24, 3.2], A44: [24, 24, 5.5], A45: [14, 16, 18],
  A46: [3, 16, 3.4], A47: [4.2, 8, 4.6], A48: [4, 4, 0.25],
  A49: [4, 4, 0.22], A50: [0.85, 0.45, 2.35], A51: [5.05, 1.35, 1.84],
  A52: [5.86, 1.34, 5.5], A53: [6.8, 8.9, 6], A54: [7.5, 6.5, 2.8],
  A55: [14, 14, 9.6], A56: [12, 8, 7], A57: [4, 4, 4], A58: [4, 4, 0.9144],
  A59: [1.2, 1.5, 1.5], A60: [14.4, 14.4, 4], A61: [13.5, 12, 5.5],
  A62: [35.2, 40.4, 4], A63: [14.1, 14.4, 4.1], A64: [0.9, 0.6, 1],
  A65: [24, 18, 12], A66: [48, 24, 12], A67: [24, 24, 12],
  A68: [16, 16, 5], A69: [32, 32, 8], A70: [48, 48, 12],
};
const makeRng = (seed) => {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ value >>> 15, 1 | value);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};
function addSocket(THREE, sockets, name, position, metadata = {}) {
  const socket = new THREE.Object3D();
  socket.name = name;
  socket.position.set(position[0], position[1], position[2]);
  socket.userData = { ...metadata };
  sockets.add(socket);
  return socket;
}
function addNativeMesh(THREE, render, collision, geometry, color, position, options = {}) {
  const material = options.material || new THREE.MeshStandardMaterial({
    color, roughness: options.roughness ?? 0.84, metalness: options.metalness ?? 0.03,
    flatShading: options.flatShading ?? true, transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1, emissive: options.emissive ?? "#000000",
    emissiveIntensity: options.emissiveIntensity ?? 0,
    side: options.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = options.name || "native-module-mesh";
  mesh.position.set(position[0], position[1], position[2]);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  if (options.scale) mesh.scale.set(...options.scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = {
    role: options.role || "environment-prop",
    ...(options.sculptableSurface ? { sculptableSurface: true } : {}),
  };
  render.add(mesh);
  if (options.collidable) {
    const proxy = new THREE.Mesh(geometry.clone(), new THREE.MeshBasicMaterial({
      colorWrite: false, depthWrite: false, transparent: true, opacity: 0, side: THREE.DoubleSide,
    }));
    proxy.name = mesh.name + "-collision";
    proxy.position.copy(mesh.position);
    proxy.rotation.copy(mesh.rotation);
    proxy.scale.copy(mesh.scale);
    proxy.userData = {
      role: options.role === "walkable" ? "walkable-collider" : "collider",
      ...(options.sculptableSurface ? { sculptableSurface: true } : {}),
    };
    collision.add(proxy);
  }
  return mesh;
}
function box(THREE, render, collision, color, size, pos, opts = {}) {
  return addNativeMesh(THREE, render, collision, new THREE.BoxGeometry(...size), color, pos, opts);
}
function cyl(THREE, render, collision, color, radiusTop, radiusBottom, height, pos, opts = {}) {
  return addNativeMesh(THREE, render, collision,
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, opts.radialSegments || 10),
    color, pos, opts);
}
function plane(THREE, render, collision, color, width, depth, pos, opts = {}) {
  const geometry = new THREE.PlaneGeometry(width, depth, opts.segments || 24, opts.segments || 24);
  geometry.rotateX(-Math.PI / 2);
  if (opts.heightAt) {
    const attr = geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const x = attr.getX(i), z = attr.getZ(i);
      attr.setY(i, opts.heightAt(x, z));
    }
    geometry.computeVertexNormals();
  }
  return addNativeMesh(THREE, render, collision, geometry, color, pos, {
    ...opts,
    rotation: undefined,
    collidable: opts.collidable ?? true,
    role: "walkable",
    sculptableSurface: opts.sculptableSurface ?? (opts.collidable !== false),
  });
}
function cone(THREE, render, collision, color, radius, height, pos, opts = {}) {
  return addNativeMesh(THREE, render, collision, new THREE.ConeGeometry(radius, height, opts.radialSegments || 7),
    color, pos, opts);
}
function ring(THREE, render, collision, color, radius, tube, pos, opts = {}) {
  return addNativeMesh(THREE, render, collision, new THREE.TorusGeometry(radius, tube, 8, 32, opts.arc || Math.PI * 2),
    color, pos, { ...opts, rotation: opts.rotation || [Math.PI / 2, 0, 0] });
}
function rock(THREE, render, collision, rng, radius, color, pos, opts = {}) {
  const mesh = addNativeMesh(THREE, render, collision,
    new THREE.DodecahedronGeometry(radius, opts.detail || 0), color, pos, opts);
  mesh.scale.set(0.86 + rng() * 0.4, 0.6 + rng() * 0.45, 0.82 + rng() * 0.36);
  return mesh;
}
function pathRibbon(THREE, render, collision, name, points, width, color) {
  const positions = [], indices = [];
  const half = width / 2;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)];
    const dx = after[0] - before[0], dz = after[2] - before[2], len = Math.hypot(dx, dz) || 1;
    const ox = -dz / len * half, oz = dx / len * half;
    positions.push(p[0] + ox, p[1] + 0.015, p[2] + oz, p[0] - ox, p[1] + 0.015, p[2] - oz);
    if (i < points.length - 1) {
      const n = i * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  addNativeMesh(THREE, render, collision, geometry, color, [0, 0, 0], {
    name, collidable: true, doubleSided: true, role: "walkable",
  });
}
export function buildAdvancedFallenSkyModule(THREE, record, state, render, collision, sockets) {
  const id = record.uploadId;
  if (Number(id.slice(1)) < 37) return false;
  const dims = SIZE[id] || [4, 4, 2];
  const sourceDim = record.sourceSpec?.dimensions || {};
  const isCaveRight = id === "A57";
  const width = isCaveRight ? Number(state.passageWidth ?? 4) + Number(state.overhang ?? 0.5) * 2 : Number(sourceDim.width ?? sourceDim.w ?? dims[0]);
  const depth = isCaveRight ? Number(state.width ?? 4) : Number(sourceDim.depth ?? sourceDim.d ?? dims[1]);
  const height = isCaveRight ? Number(state.height ?? 4) : Number(sourceDim.height ?? sourceDim.h ?? dims[2]);
  const y = state.baseY || 0, rng = makeRng((state.seed + state.variation * 97) >>> 0);
  const water = "#398d9b";
  const addNamedAnchor = (index, name) => {
    const x = (index % 2 ? 1 : -1) * Math.min(width * 0.28, 8);
    const z = (index % 3 - 1) * Math.min(depth * 0.24, 6);
    addSocket(THREE, sockets, "anchor-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      [x, y + height * 0.5, z], { anchorId: name, locked: true });
  };
  const anchors = record.sourceSpec?.anchors || [];
  for (let i = 0; i < anchors.length; i++) addNamedAnchor(i, anchors[i]);
  for (const [name, x, z, direction] of [
    ["north", 0, -depth / 2, "N"], ["south", 0, depth / 2, "S"],
    ["east", width / 2, 0, "E"], ["west", -width / 2, 0, "W"],
  ]) addSocket(THREE, sockets, "edge-" + name, [x, y, z], {
    direction, edgeType: record.sourceSpec?.edgeTypes?.[direction] || (isCaveRight ? "untyped-prompt-derived" : "untyped"),
    ...(isCaveRight ? { locked: true, promptDerived: true } : {}),
  });

  if (id === "A57") {
    const moduleLength = Number(state.width ?? 4);
    const passageWidth = Number(state.passageWidth ?? 4);
    const edgeClearance = Number(state.height ?? 4);
    const overhang = Number(state.overhang ?? 0.5);
    const ceilingRise = Number(state.ceilingCurve ?? 0.55);
    const halfPassage = passageWidth / 2;
    const roofHalfSpan = halfPassage + overhang;
    const pigment = String(state.pigment || "#575b60");
    const detailScale = state.lod === "2" ? 0.55 : state.lod === "0" ? 1.35 : 1;
    const rngCave = makeRng((state.seed + state.variation * 97 + 57057) >>> 0);
    const rough = (a, b, salt = 0) => {
      const value = Math.sin(a * 127.1 + b * 311.7 + state.seed * 0.013 + salt * 74.7) * 43758.5453;
      return value - Math.floor(value) - 0.5;
    };
    const roofHeightAt = (x) => {
      const ax = Math.abs(x);
      if (ax <= halfPassage) return edgeClearance + ceilingRise * (1 - (x / halfPassage) ** 2);
      if (overhang <= 0) return edgeClearance;
      return edgeClearance - 0.12 * ((ax - halfPassage) / overhang) ** 2;
    };
    const roofSlopeAt = (x) => {
      const ax = Math.abs(x);
      if (ax <= halfPassage) return -2 * ceilingRise * x / (halfPassage * halfPassage);
      if (overhang <= 0) return 0;
      return -0.24 * Math.sign(x) * (ax - halfPassage) / (overhang * overhang);
    };
    const makeGrid = (columns, rows, pointAt) => {
      const positions = [], indices = [];
      for (let row = 0; row <= rows; row++) {
        for (let column = 0; column <= columns; column++) positions.push(...pointAt(column / columns, row / rows));
      }
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const a = row * (columns + 1) + column, b = a + 1, c = a + columns + 1, d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    };
    const addPigmentSurface = (name, geometry) => {
      const material = new THREE.MeshStandardMaterial({
        color: pigment, roughness: 0.97, flatShading: true, side: THREE.DoubleSide,
      });
      material.userData.modulePigment = true;
      return addNativeMesh(THREE, render, collision, geometry, pigment, [0, 0, 0], {
        name, doubleSided: true, material, role: "cave-surface",
      });
    };
    const addLine = (name, points, color = "#292d31") => {
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color }));
      line.name = name;
      line.userData.role = "cave-crevice";
      render.add(line);
      return line;
    };
    const addColliderBox = (name, size, position, rotationZ = 0) => {
      const material = new THREE.MeshBasicMaterial({
        colorWrite: false, depthWrite: false, transparent: true, opacity: 0, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
      mesh.name = name;
      mesh.position.set(position[0], position[1], position[2]);
      mesh.rotation.z = rotationZ;
      mesh.userData.role = "simplified-cave-collider";
      collision.add(mesh);
      return mesh;
    };

    const wall = makeGrid(16, 10, (u, v) => {
      const z = (u - 0.5) * moduleLength, wallY = v * edgeClearance;
      return [halfPassage + rough(u * 29, v * 19, 57) * (0.025 + v * 0.035), wallY, z];
    });
    addPigmentSurface("A57-right-wall-interior", wall);
    const roofInner = makeGrid(24, 20, (u, v) => {
      const x = (u * 2 - 1) * roofHalfSpan, z = (v - 0.5) * moduleLength;
      return [x, roofHeightAt(x) + rough(u * 31, v * 23, 571) * 0.035, z];
    });
    addPigmentSurface("A57-curved-ceiling-interior", roofInner);
    const roofOuter = makeGrid(24, 20, (u, v) => {
      const x = (u * 2 - 1) * roofHalfSpan, z = (v - 0.5) * moduleLength;
      return [x, roofHeightAt(x) + 0.42 + rough(u * 37, v * 29, 572) * 0.035, z];
    });
    addPigmentSurface("A57-curved-ceiling-exterior", roofOuter);
    const wallSlabs = state.lod === "2" ? 7 : state.lod === "0" ? 18 : 12;
    for (let index = 0; index < wallSlabs; index++) {
      const z = (rngCave() - 0.5) * moduleLength * 0.88;
      const slabY = 0.28 + rngCave() * Math.max(0.35, edgeClearance - 0.56);
      const radius = (0.16 + rngCave() * 0.25) * detailScale;
      const slab = rock(THREE, render, collision, rngCave, radius,
        index % 3 === 0 ? "#474b50" : index % 2 === 0 ? "#676b70" : "#85827b",
        [halfPassage - 0.06, slabY, z], { name: "A57-irregular-wall-slab" });
      slab.scale.set(0.35 + rngCave() * 0.3, 0.8 + rngCave() * 0.7, 0.8 + rngCave() * 0.6);
    }
    const ceilingSlabs = state.lod === "2" ? 5 : state.lod === "0" ? 14 : 9;
    for (let index = 0; index < ceilingSlabs; index++) {
      const x = (rngCave() * 2 - 1) * halfPassage * 0.92;
      const z = (rngCave() - 0.5) * moduleLength * 0.9;
      const radius = (0.12 + rngCave() * 0.18) * detailScale;
      rock(THREE, render, collision, rngCave, radius,
        index % 2 === 0 ? "#5a5d61" : "#77766f",
        [x, roofHeightAt(x) - 0.14, z], { name: "A57-ceiling-slab-detail" });
    }

    const mineralPalette = ["#9a8060", "#718c92", "#988d72", "#667d7a"];
    for (let layer = 0; layer < Number(state.mineralLayers); layer++) {
      const baseY = 0.45 + ((layer + 1) / (Number(state.mineralLayers) + 1)) * (edgeClearance - 0.9);
      const points = [];
      for (let step = 0; step <= 18; step++) {
        const u = step / 18, z = (u - 0.5) * moduleLength * 0.88;
        const lineY = baseY + rough(u * 25, layer + 1, 580) * 0.17;
        points.push(new THREE.Vector3(halfPassage - 0.025, lineY, z));
      }
      addLine("A57-mineral-layer-" + (layer + 1), points, mineralPalette[layer % mineralPalette.length]);
    }
    for (let seam = 0; seam < 5; seam++) {
      const zOffset = (seam - 2) * moduleLength * 0.19, points = [];
      for (let step = 0; step <= 8; step++) {
        const v = step / 8, z = zOffset + rough(v * 17, seam, 585) * 0.09;
        points.push(new THREE.Vector3(halfPassage - 0.018, v * edgeClearance, z));
      }
      addLine("A57-dark-wall-crevice-" + (seam + 1), points);
    }

    addColliderBox("A57-right-wall-collider", [0.42, edgeClearance, moduleLength],
      [halfPassage + 0.16, edgeClearance / 2, 0]);
    const roofSegments = 10, segmentWidth = roofHalfSpan * 2 / roofSegments;
    for (let segment = 0; segment < roofSegments; segment++) {
      const x = -roofHalfSpan + (segment + 0.5) * segmentWidth;
      addColliderBox("A57-ceiling-collider-" + (segment + 1),
        [segmentWidth + 0.06, 0.48, moduleLength],
        [x, roofHeightAt(x) + 0.2, 0], Math.atan(roofSlopeAt(x)));
    }
    addSocket(THREE, sockets, "ceiling-center", [0, edgeClearance + ceilingRise, 0], {
      role: "clearance-reference", locked: true, promptDerived: true,
    });
    render.userData.promptDerived = true;
    render.userData.hasBakedGround = false;
    return true;
  }

  if (id === "A37") {
    const worldMountainCarve = Boolean(state.worldMountainCarve);
    const transform = state.transform || {};
    const scale = Math.max(0.01, Number(transform.scale) || 1);
    const originX = Number(transform.posX) || 0;
    const originY = Number(transform.posY) || 0;
    const originZ = Number(transform.posZ) || 0;
    const yaw = (Number(transform.rotY) || 0) * Math.PI / 180;
    const cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw);
    const groundAtLocal = (x, z) => {
      const worldX = originX + scale * (x * cosYaw + z * sinYaw);
      const worldZ = originZ + scale * (-x * sinYaw + z * cosYaw);
      return (sampleFallenSkyWorldDraftHeight(worldX, worldZ) - originY) / scale;
    };
    if (!worldMountainCarve) {
      // Standalone (editor) A37: the owner's register, scaled to this module's footprint.
      const preset = A37_CLASS_PRESETS[state.presetClass] || A37_CLASS_PRESETS.foothill;
      const register = createA37ElevationRegister({
        seed: state.seed, variation: state.variation || 0, presetClass: state.presetClass || "foothill",
        transform: { posX: 0, posY: 0, posZ: 0, rotY: 0, scale: width / preset.width },
      });
      plane(THREE, render, collision, "#ffffff", width, depth, [0, 0, 0], {
        segments: 48, collidable: true, name: "A37-mountain-elevation-surface",
        material: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.98 }),
        heightAt: (x, z) => y + register.sampleRelief(x, z),
      });
    }
    for (let i = 0; i < 20; i++) {
      const radius = 1.2 + rng() * 2.2;
      const x = (rng() - 0.5) * width * 0.8, z = (rng() - 0.5) * depth * 0.8;
      const rockY = worldMountainCarve ? groundAtLocal(x, z) + radius * 0.3 : y + 1 + rng() * 3;
      rock(THREE, render, collision, rng, radius, i % 2 ? "#807c74" : "#666a70",
        [x, rockY, z], { collidable: true, name: "mountain-outcrop" });
    }
    const trail = Array.from({ length: 18 }, (_, i) => {
      const x = -42 + i * 4.8, z = 28 * Math.sin(i / 5);
      const trailY = worldMountainCarve ? groundAtLocal(x, z) + 0.14 : y + 1 + i * 0.55;
      return [x, trailY, z];
    });
    pathRibbon(THREE, render, collision, "A37-elevation-register-trail", trail, 3.2, "#bba77f");
  } else if (id === "A38") {
    const heightAt = (x, z) => y + 3 + 18 * Math.exp(-Math.pow(x / 44, 2)) * Math.exp(-Math.pow(z / 58, 2))
      + 5 * Math.sin(z / 24) + (rngNoise(x, z, state.seed) - 0.5) * 1.8;
    plane(THREE, render, collision, "#68736f", width, depth, [0, 0, 0], { heightAt, segments: 40, name: "A38-ridge-surface" });
    const trail = Array.from({ length: 100 }, (_, i) => {
      const t = i / 99, z = depth / 2 - t * depth, x = Math.sin(t * Math.PI * 7) * width * 0.31;
      return [x, heightAt(x, z) + 0.06, z];
    });
    pathRibbon(THREE, render, collision, "A38-switchback-nav-ribbon", trail, 3.2, "#b39a72");
    for (let i = 0; i < 9; i++) rock(THREE, render, collision, rng, 0.7 + rng(), "#666d70",
      [Math.sin(i * 2.2) * 20, heightAt(Math.sin(i * 2.2) * 20, -30 + i * 7), -30 + i * 7], { collidable: true, name: "ridge-outcrop" });
    cyl(THREE, render, collision, "#7e7466", 1.2, 1.2, 1.8, [0, heightAt(0, 0) + 0.9, 0], { collidable: true, name: "locked-ridge-cairn" });
    ring(THREE, render, collision, "#34d399", 2.4, 0.14, [0, heightAt(0, 0) + 0.1, 0]);
  } else if (id === "A39") {
    const shelfY = y + 16;
    box(THREE, render, collision, "#666b73", [width, 7, depth], [0, shelfY - 3.5, 0], { collidable: true, name: "plateau-rock-mass" });
    box(THREE, render, collision, "#849078", [width * 0.92, 0.9, depth * 0.88], [0, shelfY + 0.45, 0], { collidable: true, name: "high-plateau-shelf" });
    for (let i = 0; i < 4; i++) rock(THREE, render, collision, rng, 1 + rng() * 1.4, "#626970",
      [(i - 1.5) * 4.2, shelfY + 0.7, (i % 2 ? -1 : 1) * 6], { collidable: true, name: "plateau-ridge-buttress" });
    cyl(THREE, render, collision, "#8f8474", 0.55, 0.7, 1.2, [0, shelfY + 0.6, -depth * 0.38], { collidable: true, name: "protected-plateau-beacon" });
    cone(THREE, render, collision, "#f5b963", 0.36, 0.65, [0, shelfY + 1.5, -depth * 0.38], { emissive: "#f5b963", emissiveIntensity: 0.65, name: "beacon-glow" });
    ring(THREE, render, collision, "#34d399", 0.85, 0.06, [0, shelfY + 0.08, -depth * 0.38]);
  } else if (id === "A40" || id === "A41") {
    const top = y + height * 0.58;
    addNativeMesh(THREE, render, collision, new THREE.DodecahedronGeometry(Math.min(width, depth) * 0.46, 1),
      "#515963", [0, y + height * 0.22, 0], { scale: [1, height / width, depth / width], collidable: true, name: "aerial-ridge-mass" });
    box(THREE, render, collision, "#8b8a79", [width * 0.45, 0.6, depth * 0.42], [0, top, 0], { collidable: true, name: "mountain-landing-shelf" });
    pathRibbon(THREE, render, collision, "mountain-access-trail",
      Array.from({ length: 16 }, (_, i) => [-width * 0.38 + i * width * 0.05, top + Math.sin(i / 15 * Math.PI) * height * 0.1, depth * 0.38 - i * depth * 0.05]), 4, "#b79e75");
    box(THREE, render, collision, "#9b8e78", [8, 0.45, 10], [-width * 0.28, top + 0.38, 0], { collidable: true, name: "launch-pad" });
    box(THREE, render, collision, "#61666b", [11, 5, 8], [width * 0.18, top - 2.4, -depth * 0.18], { collidable: true, name: "mineral-cave-chamber" });
    cone(THREE, render, collision, "#96754d", 1.3, 3.2, [width * 0.28, top + 1.5, depth * 0.12], { collidable: true, name: "watchtower" });
    for (let i = 0; i < 3; i++) cone(THREE, render, collision, "#a7dcf2", 0.45, 3.5, [(i - 1) * 3, top + 2, -depth * 0.34], { emissive: "#76c7ed", emissiveIntensity: 0.2, name: "sky-glint" });
  } else if (id === "A42") {
    for (let i = 0; i < 7; i++) {
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(11 + rng() * 9, 12, 8),
        new THREE.MeshStandardMaterial({ color: "#d5e1ec", transparent: true, opacity: 0.24, roughness: 1 }));
      cloud.position.set((rng() - 0.5) * width * 0.7, y + 25 + i * 6, (rng() - 0.5) * depth * 0.7);
      render.add(cloud);
    }
    box(THREE, render, collision, "#475569", [width, 1, depth], [0, y - 22, 0], { collidable: true, name: "fall-recovery-floor" });
    box(THREE, render, collision, "#58a6b7", [width * 0.92, 1, 0.8], [0, y + 3, -depth * 0.46], { collidable: true, name: "soft-boundary-buffer" });
    render.userData.flightBounds = { width, depth, height, pushback: true, recoveryFloor: true };
  } else if (id === "A43" || id === "A44") {
    plane(THREE, render, collision, "#7b725f", width, depth, [0, y, 0], { name: "waterway-bank", segments: 24 });
    if (id === "A43") {
      plane(THREE, render, collision, water, 4.2, depth * 0.94, [0, y + 0.12, 0], { collidable: false, name: "stream-water", transparent: true, opacity: 0.78 });
      // Keep the ford within the source prompt's 0.1–0.25 m wade depth so
      // it remains traversable without creating a tall collision step.
      box(THREE, render, collision, "#8e887c", [width * 0.82, 0.12, 2.3], [0, y + 0.06, 0], { collidable: true, name: "shallow-crossing" });
      pathRibbon(THREE, render, collision, "dry-bypass-trail", [[-width * 0.42,y+0.05,-depth/2],[-width * 0.3,y+0.05,-5],[-width*0.3,y+0.05,5],[-width*0.42,y+0.05,depth/2]], 1.8, "#ae9977");
    } else {
      const lake = new THREE.CircleGeometry(width * 0.38, 40);
      lake.rotateX(-Math.PI / 2);
      addNativeMesh(THREE, render, collision, lake, water, [0, y + 0.2, 0], { transparent: true, opacity: 0.82, collidable: false, name: "shoreline-lake" });
      box(THREE, render, collision, "#ab9978", [3, 0.3, depth * 0.34], [width * 0.35, y + 0.22, 0], { collidable: true, name: "lake-exit-ramp" });
      for (let i = 0; i < 10; i++) cyl(THREE, render, collision, "#5e8b55", 0.035, 0.07, 1.1, [(rng()-0.5)*width*0.82, y+0.55, (rng()-0.5)*depth*0.82], { name: "shore-reed" });
    }
  } else if (id === "A45") {
    box(THREE, render, collision, "#555a60", [width, height * 0.85, 2.5], [0, y + height * 0.42, -depth * 0.36], { collidable: true, name: "waterfall-cliff" });
    box(THREE, render, collision, "#55bed0", [Math.min(width * 0.55, 7), height * 0.76, 0.28], [0, y + height * 0.45, -depth * 0.2], { transparent: true, opacity: 0.62, name: "waterfall-ribbon" });
    cyl(THREE, render, collision, "#4298a6", 5.2, 5.8, 0.42, [0, y + 0.2, depth * 0.2], { transparent: true, opacity: 0.8, name: "plunge-pool" });
    for (let i = 0; i < 7; i++) rock(THREE, render, collision, rng, 0.55 + rng(), "#626a6d", [(rng()-0.5)*width, y+0.5, depth*0.2+(rng()-0.5)*5], { collidable: true, name: "wet-rock" });
  } else if (id === "A46" || id === "A47") {
    const span = depth;
    box(THREE, render, collision, id === "A46" ? "#8a6545" : "#777a7e", [width, 0.42, span], [0, y + 1.7, 0], { collidable: true, role: "walkable", name: "bridge-deck" });
    for (let i = 0; i < 8; i++) {
      const z = -span / 2 + i * span / 7;
      cyl(THREE, render, collision, id === "A46" ? "#65472f" : "#6b6d70", 0.18, 0.24, 3.1, [0, y + 0.1, z], { rotation: [0, 0, Math.PI / 2], collidable: true, name: "bridge-support" });
    }
    for (const side of [-1, 1]) {
      box(THREE, render, collision, id === "A46" ? "#765438" : "#888b8e", [0.22, 1.1, span], [side * (width/2 - 0.18), y + 2.25, 0], { collidable: true, name: "bridge-railing" });
    }
    if (id === "A47") {
      ring(THREE, render, collision, "#6d7073", 2.2, 0.35, [0, y + 0.8, 0], { arc: Math.PI, collidable: true, name: "stone-culvert-arch" });
      for (let side = -1; side <= 1; side += 2) box(THREE, render, collision, "#797c80", [0.9, 3, 1], [side * width * 0.42, y + 1.5, 0], { collidable: true, name: "bridge-abutment" });
    }
  } else if (id === "A48" || id === "A49") {
    plane(THREE, render, collision, id === "A48" ? "#888c90" : "#a35f43", width, depth, [0, y, 0], { name: "continuous-pavement-collider", segments: 2 });
    const n = id === "A48" ? 6 : 12;
    for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
      const w = width / n * 0.92, d = depth / n * 0.92;
      box(THREE, render, collision, id === "A48" ? (rng() > .5 ? "#a2a4a5" : "#777c80") : (rng() > .45 ? "#a65f43" : "#824c39"),
        [w, 0.08, d], [-width/2+(col+.5)*width/n,y+0.05,-depth/2+(row+.5)*depth/n],
        { collidable: false, name: id === "A48" ? "paving-slab" : "terracotta-brick" });
    }
  } else if (id === "A50") {
    cyl(THREE, render, collision, "#584637", 0.09, 0.15, 2.1, [0, y + 1.05, 0], { collidable: true, name: "lantern-post" });
    box(THREE, render, collision, "#60492f", [0.75, 0.09, 0.09], [0.3, y + 1.95, 0], { name: "lamp-arm" });
    box(THREE, render, collision, "#e4a84f", [0.34, 0.48, 0.34], [0.64, y + 1.7, 0], { emissive: "#dd8e2f", emissiveIntensity: 0.7, name: "amber-lantern" });
    addSocket(THREE, sockets, "swing-pivot", [0.3, y + 2.05, 0], { kind: "hinge" });
  } else if (id === "A51") {
    // The owner's A51 viewer version (owner/a51FenceGateSignpost.mjs): fence along X, gate at +X, signpost beside it.
    const fenceInput = { seed: state.seed, assetId: state.assetId, layers: state.layers };
    for (const key of ["fenceLengthM", "postSpacingM", "fenceHeightM", "railCount", "gateAngleDeg", "gateWidthM", "hingeSide", "signText", "signStyle",
      "signAnchorHeightM", "signOffsetX", "signOffsetZ", "signYawDeg", "palette", "weatheringPct", "mossPct", "rustPct", "instanceVarPct", "sourceLock"]) {
      if (state[key] !== undefined) fenceInput[key] = state[key];
    }
    const built = buildA51FenceGateSignpost(THREE, fenceInput, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A51", source: "a51_fence_gate_and_signpost_viewer_inspector.html", gate: built.gateOpenState, checks: built.checks };
  } else if (id === "A52") {
    // The owner's A52 long version (owner/a52StoneGateway.mjs): opening along Z, jambs at +/-X.
    const built = buildA52StoneGateway(THREE, {
      seed: state.seed, assetId: state.assetId, params: state.params, layers: state.layers,
    }, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A52", source: "module_a52_stone_gateway_and_arch_sumi_e_stylized_low_poly.html", dimensions: built.dimensions, checks: built.checks };
  } else if (id === "A53") {
    // The owner's A53 kit (owner/a53TownHouse.mjs): a 6 x 8 m house by default, front door facing +Z.
    const built = buildA53TownHouse(THREE, {
      preset: state.preset, assetId: state.assetId, seed: state.seed, realityMode: state.realityMode,
      params: state.params, material: state.material, layers: state.layers,
    }, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A53", source: "a53_town_house_and_roof_kit.html", preset: built.state.preset, checks: built.checks };
  } else if (id === "A54") {
    // The owner's A54 (owner/a54TownMarket.mjs): stall west of an NPC lane along Z, cart east of it.
    const built = buildA54TownMarket(THREE, {
      preset: state.preset, assetId: state.assetId, seed: state.seed, geom: state.geom, placement: state.placement, pigment: state.pigment, layers: state.layers,
    }, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A54", source: "module_a54_town_clutter_and_market_props_sumi_e_stylized_low_poly.html", theme: built.state.pigment.theme, checks: built.checks };
  } else if (id === "A55") {
    // The owner's A55 (owner/a55CivicLandmarks.mjs): a 14 m civic square, fountain at the centre with its
    // inscription read point at +Z, the well at -X/-Z and the bell tower at +X/-Z.
    const built = buildA55CivicLandmarks(THREE, {
      preset: state.preset, assetId: state.assetId, seed: state.seed, condition: state.condition, geom: state.geom,
      landmarks: state.landmarks, pigment: state.pigment, scatter: state.scatter, fx: state.fx, layers: state.layers,
    }, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A55", source: "module_a55_fountain_well_and_bell_tower_sumi_e_stylized_low_poly.html", condition: built.state.condition, checks: built.checks };
  } else if (id === "A56") {
    // The owner's A56 (owner/a56CaveEntrance.mjs): presets, params and material from the entry state.
    const built = buildA56CaveEntrance(THREE, {
      preset: state.preset, assetId: state.assetId, seed: state.seed,
      params: state.params, material: state.material, layers: state.layers,
    }, { render, collision, sockets }, { lod: state.lod === "auto" ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A56", source: "a56_cave_entrance_and_left_wall.html", preset: built.state.preset, checks: built.checks };
  } else if (id === "A58") {
    // The owner's A58 (owner/a58CaveFloorSteps.mjs): one 4 m tile, entry at -Z, exit landing at +Z.
    const built = buildA58CaveFloorSteps(THREE, {
      preset: state.preset, assetId: state.assetId, seed: state.seed,
      params: state.params, material: state.material, layers: state.layers,
    }, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A58", source: "a58_cave_floor_natural_steps.html", preset: built.state.preset, checks: built.checks };
  } else if (id === "A59") {
    // The owner's A59 (owner/a59CaveFormations.mjs): one formation (shelf cluster, stalactite, stalagmite or vein outcrop).
    const built = buildA59CaveFormation(THREE, {
      preset: state.preset, assetId: state.assetId, seed: state.seed, archetype: state.archetype,
      params: state.params, pigments: state.pigments, layers: state.layers,
    }, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A59", source: "a59_cave_formations_crystal_props.html", preset: built.state.preset, archetype: built.state.archetype, checks: built.checks };
  } else if (id === "A60") {
    // The owner's A60 (owner/a60CaveLake.mjs): 4 m water tiles in a cave basin, drips, mist and motes.
    const lakeInput = { preset: state.preset, assetId: state.assetId, seed: state.seed, layers: state.layers };
    for (const key of ["waterLevel", "depth", "bankGradient", "gridCount", "rippleAmp", "rippleFreq", "mist", "dripCadence",
      "deepTeal", "silverBlue", "inkContour", "motesEnabled", "moteDensity", "anchorLocked"]) if (state[key] !== undefined) lakeInput[key] = state[key];
    const built = buildA60CaveLake(THREE, lakeInput, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A60", source: "a60_cave_lake_and_dripping_water.html", preset: built.state.preset, checks: built.checks };
  } else if (id === "A61") {
    // The owner's A61 (owner/a61HiddenChamber.mjs): entrance at z 0 facing +Z, chamber behind in -Z.
    const built = buildA61HiddenChamber(THREE, {
      preset: state.preset, assetId: state.assetId, seed: state.seed, cutawayCeiling: state.cutawayCeiling,
      params: state.params, material: state.material, layers: state.layers,
    }, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A61", source: "a61_hidden_chamber_and_secret_opening.html", preset: built.state.preset, checks: built.checks };
  } else if (id === "A62") {
    // The owner's A62 (owner/a62BossArena.mjs): entrance checkpoint at +Z, exit gate at -Z.
    const arenaInput = { preset: state.preset, assetId: state.assetId, seed: state.seed, layers: state.layers };
    for (const key of ["instanceVar", "diameter", "safeEdgeWidth", "rimElevation", "obstacleSlots", "safeLanes", "cameraBounds", "hazardMask",
      "hazardPattern", "primaryStone", "ritualPigment", "ritualGlow", "inkWear", "embersEnabled", "hazardMistEnabled", "fxIntensity", "sourceLock"]) {
      if (state[key] !== undefined) arenaInput[key] = state[key];
    }
    const built = buildA62BossArena(THREE, arenaInput, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A62", source: "a62_boss_arena_floor_and_safe_edge.html", preset: built.state.preset, checks: built.checks };
  } else if (id === "A63") {
    // The owner's A63 (owner/a63MoonSanctuary.mjs): dais, seal stones, barrier sockets, north lunar obelisk.
    const sanctuaryInput = { preset: state.preset, assetId: state.assetId, seed: state.seed, layers: state.layers };
    for (const key of ["instanceVar", "daisRadius", "sealPositions", "barrierSockets", "daisHeight", "lightIntensity", "effectIntensity",
      "silverWash", "cyanAccent", "inkWash", "sourceLock"]) {
      if (state[key] !== undefined) sanctuaryInput[key] = state[key];
    }
    const built = buildA63MoonSanctuary(THREE, sanctuaryInput, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A63", source: "a63_moon_goddess_sanctuary_and_seal_props.html", preset: built.state.preset, checks: built.checks };
  } else if (id === "A64") {
    // The owner's A64 (owner/a64RitualRelic.mjs): one relic (tablet, runestone, sigil disc, carved root or sword socket), face to +Z.
    const built = buildA64RitualRelic(THREE, {
      preset: state.preset, assetId: state.assetId, seed: state.seed, params: state.params, material: state.material, layers: state.layers,
    }, { render, collision, sockets }, { lod: state.lod === "auto" || state.lod == null ? 0 : Number(state.lod), baseY: y });
    render.userData.ownerModule = { id: "A64", source: "a64_ritual_relic_and_environmental_clue_props.html", preset: built.state.preset, shape: built.state.params.shape, checks: built.checks };
  } else if (id === "A65") {
    box(THREE,render,collision,"#363943",[width,height*.75,depth*.5],[0,y+height*.35,-depth*.22],{collidable:true,name:"severance-cave-wall"});
    ring(THREE,render,collision,"#8e78d9",4,.22,[0,y+height*.45,depth*.05],{name:"reality-boundary"});
    for(let i=0;i<10;i++) rock(THREE,render,collision,rng,.35+rng()*.65,"#685d88",[(rng()-.5)*width*.8,y+1+rng()*height*.7,(rng()-.5)*depth*.5],{name:"boundary-shard"});
  } else if (id === "A66") {
    for(const [index,color] of ["#526d4c","#5f526f"].entries()){
      const x=(index?1:-1)*width*.24;
      const g=new THREE.CircleGeometry(width*.21,32);g.rotateX(-Math.PI/2);
      addNativeMesh(THREE,render,collision,g,color,[x,y,0],{collidable:true,name:index?"paired-world-state-b":"paired-world-state-a",role:"walkable"});
      ring(THREE,render,collision,index?"#a898d5":"#d1bd89",width*.14,.12,[x,y+.08,0],{name:"paired-state-seal"});
    }
    ring(THREE,render,collision,"#a9d2e2",1.5,.16,[0,y+3,0],{name:"world-state-transition"});
    render.userData.pairedWorlds = ["state-a","state-b"];
  } else if (id === "A67") {
    for(let i=0;i<9;i++){
      const x=(rng()-.5)*width*.7,z=(rng()-.5)*depth*.7,h=.8+rng()*2.4;
      const marker=addNativeMesh(THREE,render,collision,new THREE.SphereGeometry(.16,8,6),i%2?"#74c6d1":"#cfb071",
        [x,y+h,z],{emissive:i%2?"#42b6ce":"#c28c3a",emissiveIntensity:.35,name:"environment-effect-anchor"});
      marker.userData.eventId="ambient-"+i;
      addSocket(THREE,sockets,"effect-anchor-"+i,[x,y+h,z],{eventId:marker.userData.eventId});
    }
    render.userData.environmentLibrary = { vfxAnchors: 9, audioAssetsAvailable: false };
  } else if (id === "A68") {
    plane(THREE,render,collision,"#66705d",width,depth,[0,y,0],{name:"prop-anchoring-ground"});
    for(let i=0;i<8;i++){
      const a=i/8*Math.PI*2,x=Math.cos(a)*width*.3,z=Math.sin(a)*depth*.3;
      addSocket(THREE,sockets,"terrain-prop-anchor-"+i,[x,y+.05,z],{anchorIndex:i,terrainBound:true});
      ring(THREE,render,collision,"#84c8bb",.32,.035,[x,y+.06,z],{name:"terrain-anchor-marker"});
    }
  } else if (id === "A69") {
    plane(THREE,render,collision,"#426b3a",width,depth,[0,y,0],{name:"biome-painter-ground",segments:32});
    const count=Math.floor(64*state.density);
    for(let i=0;i<count;i++){
      const x=(rng()-.5)*width*.9,z=(rng()-.5)*depth*.9,h=.6+rng()*2.4;
      if(i%4===0) rock(THREE,render,collision,rng,.22+rng()*.4,"#76776d",[x,y+h*.25,z],{name:"biome-scatter-rock"});
      else cone(THREE,render,collision,i%2?"#47734a":"#5b8249",.12+rng()*.22,h,[x,y+h/2,z],{name:"biome-scatter-plant"});
    }
    render.userData.scatterSeed=state.seed;
  } else if (id === "A70") {
    const cell=width/4;
    for(let row=0;row<4;row++) for(let col=0;col<4;col++){
      const active=(row===1&&col===1)||(row===1&&col===2)||(row===2&&col===2);
      const x=-width/2+(col+.5)*cell,z=-depth/2+(row+.5)*cell;
      box(THREE,render,collision,active?"#596c57":"#39414b",[cell*.94,.24,cell*.94],[x,y+.12,z],
        {collidable:true,name:"atlas-cell-"+row+"-"+col});
      addSocket(THREE,sockets,"stream-cell-"+row+"-"+col,[x,y+.28,z],{row,col,initiallyLoaded:active});
    }
    render.userData.streamingAtlas={rows:4,columns:4,initialLoadedCells:3,usesExternalWorldEntry:false};
  }
  return true;
}
function rngNoise(x, z, seed) {
  const v = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return v - Math.floor(v);
}

