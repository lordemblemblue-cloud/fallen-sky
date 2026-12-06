// The owner's storm page in the Fallen Sky atlas world (owner, 2026-12-03): "The sandstorm and winter storm are
// supposed to go in their respective environments ... when the player is inside the sandstorm, they can see
// themselves and they can move through it ... something that would happen every so often ... It usually blows
// over or pass by."
//
// The page's three layers, ported to the game's renderer and frame loop (no canvas, renderer or lights of its own):
//   1. smoke puffs: the page's 240 camera-facing planes with its three FBM smoke textures, as three instanced
//      meshes (one per texture), drawn far to near; per-puff colour (instanceColor) and opacity (an instanced
//      attribute read by a GLSL patch under WebGL and an opacity node under WebGPU);
//   2. fine motes: the page's 4,200 points, as camera-facing squares (WebGPU draws points one pixel wide);
//   3. low-poly grains: the page's 950 tetrahedra (sand) or octahedra (snow crystals).
// Motion is the page's: wind along the storm's +X, swirl and turbulence, snow falling, the same wrap rules, the
// page's default sliders (density 80 %, wind 68 %, turbulence 60 %).
//
// Game rules on top (see atlasStormLogic.mjs and docs/game3d/modular-map/STORMS_20261203.md): one storm per biome
// (desert sand, mountain snow), following the player only on its own ground, rolling in and blowing over on a
// schedule, thinning near the camera and the player once they are inside it. Nothing in it collides.
// The sandstorm is weather (owner, 2026-12-05: "it shouldn't always be there ... It should be rare"): it blows when
// the world's clock and calendar say (atlasStormLogic.mjs sandstormAt, SAND_WEATHER), never in the rain.
import { attribute, materialOpacity } from "three/tsl";
import { attachNodes } from "../../../../../lib/webgpuNodeKit.js";
import { PAGE_DEFAULTS, PAGE_LAYERS, SAND_WEATHER, STORM_CLEARING, STORM_PLACEMENT, STORM_PRESETS, STORM_SCHEDULES } from "./atlasStormPresets.mjs";
import { createSandMoteTexture, createSandSmokeTexture } from "./atlasStormTextures.mjs";
import {
  createBiomeMap, depthInside, insideFactor, isWetWeather, nearCameraThinning, nextSandstormIn, sandstormAt,
  stormPhaseAt, stormTarget, stormTimeFor, stormWindowPhase,
} from "./atlasStormLogic.mjs";

const S = STORM_PLACEMENT.SMOKE_SCALE;
const SV = STORM_PLACEMENT.SMOKE_VERTICAL_SCALE;
const { BOUNDS_X, BOUNDS_Y, BOUNDS_Z } = PAGE_LAYERS;
/** The smoke body's half sizes in the storm's frame (the page's puff spread times SMOKE_SCALE). */
export const STORM_BODY = Object.freeze({
  halfX: BOUNDS_X * S,
  halfZ: BOUNDS_Z * 0.9 * S,
  bottom: -0.45 * BOUNDS_Y * 1.6 * SV,
  top: 0.55 * BOUNDS_Y * 1.6 * SV,
});
const PUFF_PATCH_KEY = "atlas-storm-puff-v1";

function patchPuffMaterial(material) {
  // WebGL: multiply the drawn alpha by the puff's own opacity.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float stormOpacity;\nvarying float vStormOpacity;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvStormOpacity = stormOpacity;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vStormOpacity;")
      .replace("#include <alphamap_fragment>", "#include <alphamap_fragment>\ndiffuseColor.a *= vStormOpacity;");
  };
  material.customProgramCacheKey = () => PUFF_PATCH_KEY;
  // WebGPU: the same, as an opacity node.
  attachNodes(material, { opacityNode: PUFF_OPACITY_NODE() });
  return material;
}
let puffOpacityNode = null; // one graph for every puff material: one pipeline
const PUFF_OPACITY_NODE = () => (puffOpacityNode ||= materialOpacity.mul(attribute("stormOpacity", "float")));

function presetColours(THREE) {
  const out = {};
  for (const [key, p] of Object.entries(STORM_PRESETS)) {
    out[key] = {
      smoke: p.smokeColors.map((hex) => new THREE.Color(hex)),
      grain: new THREE.Color(p.grainHex),
      grainSolid: new THREE.Color(p.grainSolidHex),
    };
  }
  return out;
}

/**
 * Build both storms under `parent` (the scene) for the owner's atlas `world`.
 * options.document: canvas factory for the page's textures; options.random: Math.random by default.
 * options.environment: the world's clock and calendar (WorldEnvironmentSystem: getState() gives time, seasonId,
 *   weather); without it the sandstorm reads noon in summer, dry. options.now: real time in ms (Date.now).
 */
export function createAtlasStormRuntime(THREE, parent, world, options = {}) {
  const random = options.random || Math.random;
  const now = options.now || (() => Date.now());
  // The world's clock and calendar, read once a second (getState builds a fresh object).
  let envState = null, envAge = Infinity;
  const environment = () => {
    if (envAge >= 1 || !envState) {
      envAge = 0;
      try { envState = options.environment?.getState?.() || {}; } catch { envState = {}; }
    }
    return envState;
  };
  const doc = options.document || globalThis.document;
  const heightAt = (x, z) => world.getTerrainHeight(x, z);
  const colours = presetColours(THREE);

  // Shared by both storms.
  const smokeTextures = PAGE_LAYERS.SMOKE_TEXTURE_SEEDS.map((seed) => createSandSmokeTexture(THREE, seed, doc));
  const moteTexture = createSandMoteTexture(THREE, doc);
  const moteGeometry = new THREE.PlaneGeometry(1, 1);
  const grainGeometries = {
    sand: new THREE.TetrahedronGeometry(PAGE_LAYERS.SAND_GRAIN_RADIUS, 0),
    snow: new THREE.OctahedronGeometry(PAGE_LAYERS.SNOW_FLAKE_RADIUS, 0),
  };
  const root = new THREE.Group();
  root.name = "FallenSky_AtlasStorms";
  parent.add(root);

  const storms = {};
  for (const biome of Object.keys(STORM_SCHEDULES)) storms[biome] = createStorm(biome);

  function createStorm(biome) {
    const schedule = STORM_SCHEDULES[biome];
    const biomeMap = createBiomeMap(biome, heightAt, { worldSize: world.WORLD_SIZE || 2000 });
    const group = new THREE.Group();
    group.name = `atlas-storm-${biome}`;
    group.visible = false;
    root.add(group);
    const firstPreset = STORM_PRESETS[schedule.presets[0]];
    const snowMode = firstPreset.mode === "snow";

    // ---- layer 1: smoke puffs (the page's values, spread and sizes times SMOKE_SCALE) ----
    const textureCount = smokeTextures.length;
    const perTexture = Math.ceil(PAGE_LAYERS.SMOKE_PUFF_COUNT / textureCount);
    const smokeMeshes = smokeTextures.map((map, ti) => {
      const geometry = new THREE.PlaneGeometry(1, 1);
      const opacity = new THREE.InstancedBufferAttribute(new Float32Array(perTexture), 1);
      opacity.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute("stormOpacity", opacity);
      const material = patchPuffMaterial(new THREE.MeshBasicMaterial({ map, color: 0xffffff, transparent: true, depthWrite: false }));
      material.name = "atlas-storm-smoke";
      const mesh = new THREE.InstancedMesh(geometry, material, perTexture);
      mesh.name = `atlas-storm-${biome}-smoke-${ti}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      mesh.userData.role = "weather"; // never ground, never a blocker
      group.add(mesh);
      return { mesh, opacity, list: [] };
    });
    const puffs = [];
    for (let i = 0; i < PAGE_LAYERS.SMOKE_PUFF_COUNT; i++) {
      const scale = (6.5 + random() * 11.5) * S;
      const puff = {
        x: (random() - 0.5) * BOUNDS_X * 2 * S,
        y: (random() - 0.45) * BOUNDS_Y * 1.6 * SV,
        z: (random() - 0.5) * BOUNDS_Z * 1.8 * S,
        roll: random() * Math.PI * 2,
        scaleX: scale * (1.15 + random() * 0.35),
        scaleY: scale,
        speedX: 5.5 + random() * 7.5,
        rotSpeed: (random() - 0.5) * 0.38,
        swirlFreq: 0.6 + random() * 1.1,
        swirlAmp: 0.6 + random() * 1.4,
        phase: random() * Math.PI * 2,
        baseOpacity: 0.16 + random() * 0.18,
        colorIdx: i % firstPreset.smokeColors.length,
        depth: 0,
        alpha: 0,
      };
      puffs.push(puff);
      smokeMeshes[i % textureCount].list.push(puff);
    }

    // ---- layer 2: fine motes (page coordinates, around the camera inside the body) ----
    const moteCount = PAGE_LAYERS.MOTE_COUNT;
    const motePos = new Float32Array(moteCount * 3);
    const moteMeta = new Float32Array(moteCount * 4); // speedX, swirlFreq, swirlAmp, phase
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (random() - 0.5) * BOUNDS_X * 2;
      motePos[i * 3 + 1] = (random() - 0.45) * BOUNDS_Y * 1.7;
      motePos[i * 3 + 2] = (random() - 0.5) * BOUNDS_Z * 1.9;
      moteMeta[i * 4] = 11.0 + random() * 13.0;
      moteMeta[i * 4 + 1] = 1.4 + random() * 2.4;
      moteMeta[i * 4 + 2] = 0.5 + random() * 1.2;
      moteMeta[i * 4 + 3] = random() * Math.PI * 2;
    }
    const moteMaterial = new THREE.MeshBasicMaterial({ map: moteTexture, color: firstPreset.grainHex, transparent: true, opacity: 0, depthWrite: false });
    moteMaterial.name = "atlas-storm-motes";
    const moteMesh = new THREE.InstancedMesh(moteGeometry, moteMaterial, moteCount);
    moteMesh.name = `atlas-storm-${biome}-motes`;
    moteMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    moteMesh.frustumCulled = false;
    moteMesh.renderOrder = 3;
    moteMesh.userData.role = "weather";
    group.add(moteMesh);

    // ---- layer 3: low-poly grains or snow crystals ----
    const grainCount = PAGE_LAYERS.GRAIN_COUNT;
    // The page lights its grains with its own hemisphere (1.45) and sun (1.65) lights in the preset's colours; the
    // game adds no lights for a storm, so the grains carry that light as a glow in their own colour instead (dark
    // specks otherwise against a bright storm in the game's evening light).
    const grainMaterial = new THREE.MeshStandardMaterial({ color: firstPreset.grainSolidHex, emissive: firstPreset.grainSolidHex, emissiveIntensity: STORM_PLACEMENT.GRAIN_GLOW, roughness: 0.72, transparent: true, opacity: 0, depthWrite: false, flatShading: true });
    grainMaterial.name = "atlas-storm-grains";
    const grainMesh = new THREE.InstancedMesh(snowMode ? grainGeometries.snow : grainGeometries.sand, grainMaterial, grainCount);
    grainMesh.name = `atlas-storm-${biome}-grains`;
    grainMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    grainMesh.frustumCulled = false;
    grainMesh.renderOrder = 3;
    grainMesh.userData.role = "weather";
    group.add(grainMesh);
    const grains = [];
    for (let i = 0; i < grainCount; i++) {
      grains.push({
        x: (random() - 0.5) * 44,
        y: (random() - 0.45) * 18,
        z: (random() - 0.5) * 34,
        speedX: 13.0 + random() * 11.0,
        fallSpeed: 2.2 + random() * 3.4,
        swirlFreq: 1.8 + random() * 2.5,
        swirlAmp: 0.4 + random() * 0.9,
        phase: random() * Math.PI * 2,
        rotX: random() * Math.PI * 2,
        rotY: random() * Math.PI * 2,
        spin: 4.0 + random() * 7.0,
        scale: 0.7 + random() * 0.95,
      });
    }

    return {
      biome, schedule, biomeMap, group, smokeMeshes, puffs, motePos, moteMeta, moteMesh, moteMaterial,
      grainMesh, grainMaterial, grains, snowMode,
      clock: 0,
      presetKey: null,
      centre: null, // the body's resting place (follows the player on its ground)
      body: { x: 0, y: 0, z: 0 }, // where it is drawn (resting place + roll-in / blow-over travel)
      target: null,
      lastTargetFrom: null,
      phase: schedule.weather ? stormWindowPhase(-1, { rollIn: 1, peak: 1, blowOver: 1 }) : stormPhaseAt(0, schedule),
      forced: null, // a storm called up by force() (debug), on this storm's own clock
      dry: 1, // weather storms: 0 while rain wets the sand (eased over WET_FADE seconds)
      inside: 0,
      depth: -Infinity,
      visible: false,
    };
  }

  function applyPreset(storm, key) {
    if (storm.presetKey === key || !STORM_PRESETS[key]) return;
    storm.presetKey = key;
    storm.moteMaterial.color.copy(colours[key].grain);
    storm.grainMaterial.color.copy(colours[key].grainSolid);
    storm.grainMaterial.emissive.copy(colours[key].grainSolid);
  }

  // Scratch.
  const camPos = new THREE.Vector3(), camQ = new THREE.Quaternion(), camQInv = new THREE.Quaternion();
  const yawQ = new THREE.Quaternion(), moteQ = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();
  const rotM = new THREE.Matrix4(), dummy = new THREE.Object3D(), zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  function placeStorm(storm, player, dt) {
    const yaw = storm.schedule.windYaw || 0;
    const from = storm.lastTargetFrom;
    if (!storm.target || !from || Math.hypot(player.x - from.x, player.z - from.z) > 4) {
      storm.target = stormTarget(storm.biomeMap, player, { halfX: STORM_BODY.halfX, halfZ: STORM_BODY.halfZ, yaw });
      storm.lastTargetFrom = { x: player.x, z: player.z };
    }
    if (!storm.target) return false;
    if (!storm.centre || !storm.visible) storm.centre = { x: storm.target.x, z: storm.target.z };
    else {
      const dx = storm.target.x - storm.centre.x, dz = storm.target.z - storm.centre.z, d = Math.hypot(dx, dz);
      const step = STORM_PLACEMENT.FOLLOW_SPEED * dt;
      if (d <= step) { storm.centre.x = storm.target.x; storm.centre.z = storm.target.z; }
      else { storm.centre.x += dx / d * step; storm.centre.z += dz / d * step; }
    }
    // Roll in from upwind, blow over downwind: one body length either way.
    const travel = storm.phase.travel * STORM_BODY.halfX * 2;
    storm.body.x = storm.centre.x + Math.cos(yaw) * travel;
    storm.body.z = storm.centre.z - Math.sin(yaw) * travel;
    storm.body.y = heightAt(storm.body.x, storm.body.z) - STORM_PLACEMENT.GROUND_CLEARANCE - STORM_BODY.bottom;
    return true;
  }

  function animateStorm(storm, dt, camera, player) {
    const t = storm.clock;
    const intensity = storm.phase.intensity;
    const { density, wind, turbulence } = PAGE_DEFAULTS;
    const windMult = 0.35 + wind * 1.45;
    const turbMult = turbulence * 1.6;
    const snow = storm.snowMode;
    const snowGravity = snow ? 1.45 * windMult : 0.0;
    const yaw = storm.schedule.windYaw || 0;
    const body = storm.body;

    camera.getWorldPosition(camPos);
    camera.getWorldQuaternion(camQ);
    camQInv.copy(camQ).invert();
    camera.getWorldDirection(forward);
    yawQ.setFromAxisAngle(up, yaw);
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, ly, lz, out) => out.set(body.x + lx * cosY + lz * sinY, body.y + ly, body.z - lx * sinY + lz * cosY);

    // Inside the body: depth from its side faces and its top (it reaches down into the ground).
    const depthH = depthInside(player, body, { halfX: STORM_BODY.halfX, halfZ: STORM_BODY.halfZ, yaw });
    const py = (player.y ?? heightAt(player.x, player.z)) - body.y;
    storm.depth = Math.min(depthH, STORM_BODY.top - py);
    storm.inside = insideFactor(storm.depth);

    // 1. puffs (page motion)
    const puffAlpha = (0.35 + density * 0.95) * STORM_PLACEMENT.SMOKE_OPACITY_GAIN * intensity;
    const smokeColours = colours[storm.presetKey].smoke;
    for (const p of storm.puffs) {
      p.x += p.speedX * windMult * dt;
      p.y += (Math.sin(t * p.swirlFreq + p.phase) * p.swirlAmp * turbMult - snowGravity * 0.45) * dt;
      p.z += Math.cos(t * (p.swirlFreq * 0.85) + p.phase) * p.swirlAmp * turbMult * dt;
      if (p.x > BOUNDS_X * S || p.y < -BOUNDS_Y * 0.95 * SV) {
        p.x = -BOUNDS_X * S + (snow ? random() * BOUNDS_X * 1.4 * S : 0);
        p.y = snow ? BOUNDS_Y * (0.4 + random() * 0.55) * SV : (random() - 0.45) * BOUNDS_Y * 1.6 * SV;
        p.z = (random() - 0.5) * BOUNDS_Z * 1.8 * S;
      }
      p.roll += p.rotSpeed * (0.5 + turbMult) * dt;
      toWorld(p.x, p.y, p.z, v);
      p.depth = w.copy(v).sub(camPos).dot(forward);
      const reach = p.scaleY * STORM_CLEARING.PUFF_REACH;
      const near = Math.min(v.distanceTo(camPos), Math.hypot(v.x - player.x, v.y - (player.y ?? v.y), v.z - player.z)) - reach;
      p.alpha = p.baseOpacity * puffAlpha * nearCameraThinning(near, storm.inside);
      p.wx = v.x; p.wy = v.y; p.wz = v.z;
    }
    for (const layer of storm.smokeMeshes) {
      const { mesh, opacity, list } = layer;
      mesh.position.set(body.x, body.y, body.z);
      mesh.quaternion.copy(camQ);
      list.sort((a, b) => b.depth - a.depth); // far to near
      const m = mesh.instanceMatrix.array;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        v.set(p.wx - body.x, p.wy - body.y, p.wz - body.z).applyQuaternion(camQInv);
        const c = Math.cos(p.roll), s = Math.sin(p.roll), o = i * 16;
        m[o] = c * p.scaleX; m[o + 1] = s * p.scaleX; m[o + 2] = 0; m[o + 3] = 0;
        m[o + 4] = -s * p.scaleY; m[o + 5] = c * p.scaleY; m[o + 6] = 0; m[o + 7] = 0;
        m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = 1; m[o + 11] = 0;
        m[o + 12] = v.x; m[o + 13] = v.y; m[o + 14] = v.z; m[o + 15] = 1;
        opacity.array[i] = p.alpha;
        mesh.setColorAt(i, smokeColours[p.colorIdx % smokeColours.length]);
      }
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      opacity.needsUpdate = true;
    }

    // The fine layers travel with the camera, kept inside the body.
    v.copy(camPos).sub(body).applyQuaternion(yawQ.clone().invert());
    const clamp = (x, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, x)));
    const fx = clamp(v.x, -(STORM_BODY.halfX - BOUNDS_X), STORM_BODY.halfX - BOUNDS_X);
    const fy = clamp(v.y, STORM_BODY.bottom + 0.45 * BOUNDS_Y * 1.7, STORM_BODY.top - 0.55 * BOUNDS_Y * 1.7);
    const fz = clamp(v.z, -(STORM_BODY.halfZ - BOUNDS_Z * 0.95), STORM_BODY.halfZ - BOUNDS_Z * 0.95);

    // 2. motes (page motion) as camera-facing squares
    storm.moteMaterial.opacity = (0.28 + density * 0.65) * intensity;
    const mp = storm.motePos, mm = storm.moteMeta, ma = storm.moteMesh.instanceMatrix.array;
    storm.moteMesh.position.set(body.x, body.y, body.z);
    storm.moteMesh.quaternion.copy(camQ);
    moteQ.copy(camQInv).multiply(yawQ);
    rotM.makeRotationFromQuaternion(moteQ);
    const e = rotM.elements;
    v.copy(camPos).sub(body).applyQuaternion(camQInv); // the camera in the mote mesh's space
    const size = STORM_PLACEMENT.MOTE_QUAD_SIZE;
    for (let i = 0; i < storm.moteMesh.count; i++) {
      const idx = i * 3, k = i * 4;
      mp[idx] += mm[k] * windMult * dt;
      mp[idx + 1] += (Math.sin(t * mm[k + 1] + mm[k + 3]) * mm[k + 2] * turbMult - snowGravity * 1.35) * dt;
      mp[idx + 2] += Math.cos(t * (mm[k + 1] * 0.9) + mm[k + 3]) * mm[k + 2] * turbMult * dt;
      if (mp[idx] > BOUNDS_X || mp[idx + 1] < -BOUNDS_Y * 0.95) {
        mp[idx] = -BOUNDS_X + (snow ? random() * BOUNDS_X * 1.6 : 0);
        mp[idx + 1] = snow ? BOUNDS_Y * (0.55 + random() * 0.4) : (random() - 0.45) * BOUNDS_Y * 1.7;
        mp[idx + 2] = (random() - 0.5) * BOUNDS_Z * 1.9;
      }
      const lx = fx + mp[idx], ly = fy + mp[idx + 1], lz = fz + mp[idx + 2];
      const x = e[0] * lx + e[4] * ly + e[8] * lz, y = e[1] * lx + e[5] * ly + e[9] * lz, z = e[2] * lx + e[6] * ly + e[10] * lz;
      const o = i * 16;
      // a mote right on the lens would cover the screen: skip those within 0.6 m
      const s = (x - v.x) ** 2 + (y - v.y) ** 2 + (z - v.z) ** 2 < 0.36 ? 0 : size;
      ma[o] = s; ma[o + 5] = s; ma[o + 10] = s; ma[o + 15] = 1;
      ma[o + 12] = x; ma[o + 13] = y; ma[o + 14] = z;
    }
    storm.moteMesh.instanceMatrix.needsUpdate = true;

    // 3. grains (page motion)
    storm.grainMaterial.opacity = 0.82 * intensity;
    storm.grainMesh.position.set(body.x, body.y, body.z);
    storm.grainMesh.quaternion.copy(yawQ);
    const activeGrains = Math.floor(PAGE_LAYERS.GRAIN_COUNT * (0.3 + density * 0.7));
    for (let i = 0; i < storm.grains.length; i++) {
      if (i >= activeGrains) { storm.grainMesh.setMatrixAt(i, zeroMatrix); continue; }
      const g = storm.grains[i];
      g.x += g.speedX * windMult * dt;
      if (snow) g.y -= g.fallSpeed * windMult * dt;
      if (g.x > PAGE_LAYERS.GRAIN_BOUNDS_X || g.y < -10) {
        g.x = -PAGE_LAYERS.GRAIN_BOUNDS_X + (snow ? random() * 32 : 0);
        g.y = snow ? 8 + random() * 5 : (random() - 0.45) * 18;
        g.z = (random() - 0.5) * 34;
      }
      const curY = g.y + Math.sin(t * g.swirlFreq + g.phase) * g.swirlAmp * turbMult;
      const curZ = g.z + Math.cos(t * g.swirlFreq + g.phase) * g.swirlAmp * turbMult;
      g.rotX += g.spin * dt;
      g.rotY += g.spin * 0.85 * dt;
      dummy.position.set(fx + g.x, fy + curY, fz + curZ);
      dummy.rotation.set(g.rotX, g.rotY, 0);
      dummy.scale.setScalar(g.scale);
      dummy.updateMatrix();
      storm.grainMesh.setMatrixAt(i, dummy.matrix);
    }
    storm.grainMesh.instanceMatrix.needsUpdate = true;
  }

  let disposed = false;
  /**
   * One frame: dt in seconds, the camera drawing the world, the player's feet position.
   * options.draw false: advance the schedule only (a frame that is not drawn).
   */
  /** This storm's phase now: a forced storm first, then the weather (sand) or the fixed cycle (snow). */
  function phaseOf(storm, step) {
    if (storm.forced) {
      const p = stormWindowPhase(storm.clock - storm.forced.at, storm.forced, { cycleIndex: storm.forced.cycleIndex, preset: storm.forced.preset });
      if (p.phase !== "done") return p;
      storm.forced = null;
    }
    if (!storm.schedule.weather) return stormPhaseAt(storm.clock, storm.schedule);
    const env = environment();
    // Rain wets the sand: no storm rises, and one that is blowing dies down.
    const wet = isWetWeather(env.weather);
    storm.dry = Math.min(1, Math.max(0, storm.dry + (wet ? -1 : 1) * step / SAND_WEATHER.WET_FADE));
    const p = sandstormAt(now(), env);
    if (storm.dry >= 1 || !p.active) return p;
    const intensity = p.intensity * storm.dry;
    return { ...p, intensity, active: intensity > 0 };
  }

  function update(dt, camera, player, { draw = true } = {}) {
    if (disposed) return;
    const step = Math.min(0.1, Math.max(0, Number(dt) || 0));
    envAge += step;
    for (const storm of Object.values(storms)) {
      storm.clock += step;
      storm.phase = phaseOf(storm, step);
      if (!player || !camera || !Number.isFinite(player.x) || !Number.isFinite(player.z)) { storm.group.visible = storm.visible = false; continue; }
      let show = storm.phase.intensity > 0;
      if (show) {
        if (!placeStorm(storm, player, Math.min(0.05, step))) show = false;
        else show = Math.hypot(storm.body.x - player.x, storm.body.z - player.z) < STORM_PLACEMENT.VIEW_RANGE + STORM_BODY.halfX * 2;
      }
      if (!show) { storm.group.visible = storm.visible = false; storm.inside = 0; storm.depth = -Infinity; continue; }
      storm.visible = storm.group.visible = true;
      applyPreset(storm, storm.phase.preset);
      if (draw) animateStorm(storm, Math.min(0.05, step), camera, player);
    }
  }

  return {
    root,
    storms,
    body: STORM_BODY,
    update,
    /** What each storm is doing now (debug hook and tests). */
    state() {
      const out = {};
      for (const [biome, s] of Object.entries(storms)) {
        out[biome] = {
          phase: s.phase.phase, progress: +s.phase.progress.toFixed(3), intensity: +s.phase.intensity.toFixed(3),
          preset: s.phase.preset, visible: s.visible, clock: +s.clock.toFixed(2),
          body: s.visible ? { x: +s.body.x.toFixed(1), y: +s.body.y.toFixed(1), z: +s.body.z.toFixed(1) } : null,
          followsPlayer: !!s.target?.followsPlayer, inside: +s.inside.toFixed(3), depth: Number.isFinite(s.depth) ? +s.depth.toFixed(1) : null,
          biomeCells: s.biomeMap.cellCount,
          ...(s.schedule.weather ? { weather: true, dry: +s.dry.toFixed(2), nextInSeconds: s.forced ? 0 : nextSandstormIn(now(), environment()) } : {}),
        };
      }
      return out;
    },
    /**
     * Jump a storm to `phase` (default the peak) of a storm with `preset` (debug hook). The winter storm's clock
     * jumps in its cycle; a sandstorm is called up for one storm (the typical one: peak in the middle of
     * SAND_WEATHER.PEAK), after which the weather has it again.
     */
    force(biome, { preset = null, phase = "peak", into = 1 } = {}) {
      const s = storms[biome];
      if (!s) throw new Error(`no storm for ${biome}`);
      const presets = s.schedule.presets;
      if (s.schedule.weather) {
        const storm = { rollIn: SAND_WEATHER.ROLL_IN, peak: (SAND_WEATHER.PEAK[0] + SAND_WEATHER.PEAK[1]) / 2, blowOver: SAND_WEATHER.BLOW_OVER };
        const starts = { rollIn: 0, peak: storm.rollIn, blowOver: storm.rollIn + storm.peak };
        if (!(phase in starts)) throw new Error(`unknown storm phase ${phase}`);
        s.forced = { ...storm, at: s.clock - starts[phase] - into, preset: presets.includes(preset) ? preset : presets[0], cycleIndex: -1 };
        s.dry = 1;
        s.phase = phaseOf(s, 0);
        return this.state()[biome];
      }
      const cycleIndex = preset ? Math.max(0, presets.indexOf(preset)) : 0;
      s.clock = stormTimeFor(phase, s.schedule, { cycleIndex: cycleIndex + presets.length, into });
      s.phase = stormPhaseAt(s.clock, s.schedule);
      return this.state()[biome];
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      parent.remove(root);
      for (const s of Object.values(storms)) {
        for (const { mesh } of s.smokeMeshes) { mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose?.(); }
        s.moteMaterial.dispose(); s.moteMesh.dispose?.();
        s.grainMaterial.dispose(); s.grainMesh.dispose?.();
      }
      smokeTextures.forEach((t) => t.dispose());
      moteTexture.dispose();
      moteGeometry.dispose();
      Object.values(grainGeometries).forEach((g) => g.dispose());
    },
  };
}
