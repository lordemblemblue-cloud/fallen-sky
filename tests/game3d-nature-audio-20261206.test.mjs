/* global URL */
// Owner, 2026-12-06 21:19 EST: "The music still doesn't play on top of the actual natural music from the background.
// When you walk on the plant, there should be a sound effect as well ... The trees, when they blow, they should have
// a sound effect too. When you walk on the ground, to grass, to sand, that should have a sound effect as well. And
// also the music ... should be playing in the background as well, alongside the wind blowing from natural weather ...
// When you're high up in the air, you should hear wind. When you're above the clouds, you should really hear no wind
// at all because you're above the clouds."
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { EXPLORATION_TRACKS } from '../src/components/game3d/audio/adaptiveWorldMusic.mjs';
import { BATTLE_TRACKS } from '../src/components/game3d/audio/regularBattleMusic.mjs';
import { synthFootstep, synthLeafBrush, synthNoise, SURFACES, spectralCentroid } from '../src/components/game3d/audio/natureSynth.mjs';
import { ATLAS_CLOUD_LAYER, altitudeHearing, atlasSurfaceAt, createPointIndex, createFootPlantDetector, createNatureDirector,
  buildAtlasNatureIndex, skyLandKeyAt } from '../src/components/game3d/audio/atlasNatureSounds.mjs';
import { createNatureSoundscape } from '../src/components/game3d/audio/natureSoundscape.mjs';
import { createWeatherAudio } from '../src/components/game3d/weather/weatherAudio.mjs';
import { biomeAt, biomeWeights } from '../src/components/game3d/worlds/fallenSkyAtlas/landscaping/atlasBiomeLandscape.mjs';
import { SKYLAND_PLACES } from '../src/components/game3d/worlds/fallenSkyAtlas/skylands/atlasSkylands.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url));
const world = read('src/components/game3d/GameWorld3D.jsx').toString('utf8');

// ------------------------------------------------------------------------------------------------- the music

test('the exploration and battle music are in the game at the paths it plays them from', () => {
  for (const url of [...EXPLORATION_TRACKS, ...BATTLE_TRACKS]) {
    const file = new URL('../public' + url, import.meta.url);
    const size = statSync(file).size;
    assert.ok(size > 3_000_000, `${url}: ${size} bytes`);
    const head = read('public' + url).subarray(0, 3);
    assert.ok(head.toString('latin1') === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0), `${url}: an MP3`);
  }
  // the owner's battle tracks, byte for byte as the 2026-12-05 hand-off recorded them
  const sha = (url) => createHash('sha256').update(read('public' + url)).digest('hex');
  assert.equal(sha(BATTLE_TRACKS[0]), '84a3e53fd164b4cdda13028d376952faf714e53a9971b22d7efd5590049b6f79');
  assert.equal(sha(BATTLE_TRACKS[1]), 'df4e46b018145d4f4e665179470463b7e0237b991cdd35dabdc64a3d947943ce');
  assert.notEqual(sha(EXPLORATION_TRACKS[0]), sha(EXPLORATION_TRACKS[1]));
});

// ------------------------------------------------------------------------------------------------- the synthesis

test('every surface has its own footstep: clean, short, never twice the same, and in its own register', () => {
  const centroid = {};
  for (const s of SURFACES) {
    const a = synthFootstep(s, { seed: 1 }), b = synthFootstep(s, { seed: 2 });
    assert.ok(a.length > 4000 && a.length < 0.6 * 44100, s);
    assert.ok(a.every(Number.isFinite), s + ': finite');
    const peak = Math.max(...a.map(Math.abs));
    assert.ok(peak > 0.2 && peak <= 0.98, `${s}: peak ${peak}`);
    assert.ok(Math.abs(a.at(-1)) < 1e-3 && Math.abs(a.at(-200)) < 0.02, s + ': no click at the end');
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - (b[i] || 0));
    assert.ok(diff > 10, s + ': variants differ');
    centroid[s] = spectralCentroid(a);
  }
  // the ear's order: boards and sand dull, earth in the middle, grass and snow brighter, gravel and stone brightest
  assert.ok(centroid.wood < centroid.dirt && centroid.sand < centroid.dirt, JSON.stringify(centroid));
  assert.ok(centroid.dirt < centroid.grass && centroid.grass < centroid.gravel, JSON.stringify(centroid));
  assert.ok(centroid.gravel < centroid.stone, JSON.stringify(centroid));
  // a run is firmer than a walk, a landing heavier and longer
  const walk = synthFootstep('grass', { seed: 3 }), run = synthFootstep('grass', { seed: 3, running: true }), land = synthFootstep('grass', { seed: 3, landing: true });
  assert.ok(Math.max(...run.map(Math.abs)) > Math.max(...walk.map(Math.abs)));
  assert.ok(land.length > walk.length);
  const brush = synthLeafBrush({ seed: 4 });
  assert.ok(brush.every(Number.isFinite) && spectralCentroid(brush) > 3000, 'leaves: a bright swish');
  for (const kind of ['white', 'pink', 'brown']) {
    const n = synthNoise(kind, { seconds: 1 });
    assert.ok(n.every(Number.isFinite) && Math.max(...n.map(Math.abs)) <= 0.9001, kind);
  }
});

// ------------------------------------------------------------------------------------------------- height and wind

test('the wind by height: stronger high up, sheltered in the woods, gone above the clouds (and no rain up there)', () => {
  const at = (y, terrainY = 0, forest = 0) => altitudeHearing({ y, terrainY, forest });
  assert.ok(Math.abs(at(1).exposure - 1) < 0.05, 'open lowland: as the weather sets it');
  assert.ok(at(1, 1, 1).exposure < 0.75, 'under the canopy: sheltered');
  assert.ok(at(100, 5).exposure > 2, 'high in the air: much louder');
  assert.ok(at(205, 205).exposure > 2, 'on a mountain top too');
  assert.ok(at(100, 5).mphScale > 1.3, 'winds aloft blow harder');
  assert.equal(at(ATLAS_CLOUD_LAYER.quiet + 1, 5).exposure, 0, 'above the clouds: no wind at all');
  assert.equal(at(600, 5).exposure, 0, 'Cloudborne');
  assert.equal(at(600, 5).aboveClouds, true);
  assert.equal(at(ATLAS_CLOUD_LAYER.top + 1, 5).precip, 0, 'no rain above the clouds');
  assert.ok(at(0.5, 0).birds > 0.95 && at(80, 0).birds === 0, 'birds near the ground');
  for (let y = 0; y < 230; y += 10) assert.ok(at(y + 10, 0).exposure >= at(y, 0).exposure - 1e-9, `rises to ${y + 10} m`);
  for (let y = ATLAS_CLOUD_LAYER.top; y < ATLAS_CLOUD_LAYER.quiet; y += 5) assert.ok(at(y + 5, 0).exposure <= at(y, 0).exposure + 1e-9, `fades at ${y} m`);
});

test('the weather wind hears the height: the exposure scales it, and the weather passes it on', () => {
  const sets = [];
  const node = () => ({ connect() {}, frequency: { value: 0, setTargetAtTime() {} }, Q: { value: 0 }, gain: { value: 0, setTargetAtTime(v) { sets.push(v); } } });
  class FakeContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null, loop: false }; }
  }
  const listeners = {};
  const target = { AudioContext: FakeContext, addEventListener: (t, fn) => { listeners[t] = fn; }, removeEventListener() {} };
  const audio = createWeatherAudio({ target });
  listeners.keydown();
  const windAt = (exposure) => { sets.length = 0; audio.update({ mph: 12, gust: 0.5, exposure }); return sets[1]; }; // rain, wind, whistle ...
  assert.ok(windAt(3) > windAt(1) * 2.9 && windAt(1) > 0, 'louder high up');
  assert.equal(windAt(0), 0, 'nothing above the clouds');
  const system = read('src/components/game3d/weather/weatherSystem.mjs').toString();
  assert.match(system, /exposure: hearing\?\.exposure \?\? 1, precipHeard: hearing\?\.precip \?\? 1/);
  assert.match(world, /atlasHearing=altitudeHearing\(\{y:hero\.y,terrainY:fallenSkyRuntime\.world\.getTerrainHeight\(hero\.x,hero\.z\),/);
  assert.match(world, /worldWeather\.update\(delta,envSystem\.getState\(\),\{x:hero\.x,z:hero\.z,hearing:atlasHearing\}\)/);
});

// ------------------------------------------------------------------------------------------------- surfaces

test('what is underfoot: the land map, the roads, the floors, the sky lands and the water', () => {
  const flat = () => 0;
  const at = (x, z, y, hit = { object: { name: 'atlas-terrain' } }, extra = {}) =>
    atlasSurfaceAt({ x, z, y, hit, biomeAt, biomeWeights, terrainHeight: flat, ...extra });
  assert.equal(at(-450, -500, 12), 'forest');
  assert.equal(at(640, -300, 8), 'sand', 'the desert');
  assert.equal(at(-600, 700, 40), 'snow');
  assert.equal(at(100, 300, 6), 'grass', 'a meadow');
  assert.equal(at(0, 0, 3, { object: { name: 'roadforge-forest-route-1-20' } }), 'gravel', 'a road');
  assert.equal(at(0, 0, 3, { object: { name: 'roadforge-desert-route-1-20' } }), 'sand');
  assert.equal(at(0, 0, 3, { object: { name: 'homestead-map14-1-room-floor' } }), 'wood', 'a house floor');
  assert.equal(at(0, 0, 3, { object: { name: 'box' } }), 'stone', 'built ground in a town');
  assert.equal(at(0, 0, 3, null, { water: 3.3 }), 'water', 'wading');
  assert.equal(at(0, 0, 3, null, { skyLand: 'kazehana' }), 'snow');
  assert.equal(at(0, 0, 3, null, { skyLand: 'sirocco' }), 'sand');
  const steep = (x) => x * 1.2;
  assert.equal(atlasSurfaceAt({ x: 100, z: 300, y: 6, hit: { object: { name: 'atlas-terrain' } }, biomeAt, biomeWeights, terrainHeight: steep }), 'rock', 'a cliff');
  assert.equal(skyLandKeyAt({ x: 200, y: 130, z: 200 }, SKYLAND_PLACES), 'aethelgard');
  assert.equal(skyLandKeyAt({ x: 0, y: 600, z: 400 }, SKYLAND_PLACES), 'cloudborne');
});

test('plants and trees by area', () => {
  const plants = createPointIndex([{ x: 0, z: 0, r: 0.8 }, { x: 10, z: 0, r: 0.4 }]);
  assert.equal(plants.near(0.3, 0.2, 0.4), 1, 'inside the bush');
  assert.ok(plants.near(1.0, 0, 0.4) > 0 && plants.near(1.0, 0, 0.4) < 1, 'at its edge');
  assert.equal(plants.near(5, 5, 0.4), 0, 'in the open');
  const wood = createPointIndex(Array.from({ length: 30 }, (_, i) => ({ x: (i % 6) * 6, z: Math.floor(i / 6) * 6 })), { cell: 14 });
  assert.ok(wood.density(15, 12, 28, 4) > 0.9 && wood.density(200, 0, 28, 4) === 0);
});

// ------------------------------------------------------------------------------------------------- the director

const fakeSound = () => {
  const log = { steps: [], landings: [], brushes: 0, beds: null };
  return { log, footstep(s, o) { log.steps.push([s, o]); }, landing(s, o) { log.landings.push([s, o]); }, leafBrush() { log.brushes++; }, setBeds(b) { log.beds = b; } };
};

test('the feet: a step each time a foot comes down, in time with the animation', () => {
  const d = createFootPlantDetector();
  let n = 0;
  for (let f = 0; f < 120; f++) { // a 1 Hz gait for 2 s: each foot lifts 0.2 m and comes down twice
    const t = f / 60, l = 0.09 + Math.max(0, Math.sin(t * 2 * Math.PI)) * 0.2, r = 0.09 + Math.max(0, -Math.sin(t * 2 * Math.PI)) * 0.2;
    n += d.update({ left: l, right: r }, 1 / 60).length;
  }
  assert.ok(n >= 3 && n <= 4, String(n));
});

test('walking: steps by surface, faster when running; none in the air, swimming, riding or dead; a landing after a fall', () => {
  const sound = fakeSound(), director = createNatureDirector(sound, { random: () => 0.5 });
  const walk = (seconds, speed, extra = {}) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      pos.x += speed / 60;
      director.update(1 / 60, { position: { ...pos }, grounded: true, mode: 'walk', surfaceAt: (x) => (x < 20 ? 'grass' : 'sand'), ...extra });
    }
  };
  const pos = { x: 0, y: 0, z: 0 };
  walk(4, 2.5);
  const walking = sound.log.steps.length;
  assert.ok(walking >= 8 && walking <= 16, `walking 4 s: ${walking} steps`);
  assert.ok(sound.log.steps.every(([s, o]) => s === 'grass' && !o.running));
  walk(4, 6.5);
  const running = sound.log.steps.length - walking;
  assert.ok(running > walking * 0.9 && sound.log.steps.slice(walking).every(([, o]) => o.running), `running: ${running}`);
  assert.ok(sound.log.steps.some(([s]) => s === 'sand'), 'onto the sand');
  for (const mode of ['swim', 'ride', 'dead', 'glide']) {
    const before = sound.log.steps.length;
    walk(1, 3, { mode, grounded: mode !== 'glide' });
    assert.equal(sound.log.steps.length, before, mode);
  }
  // a fall: up in the air, then down fast onto the ground
  for (let t = 0; t < 1; t += 1 / 60) { pos.y += 6 / 60 - 12 * t / 60; director.update(1 / 60, { position: { ...pos }, grounded: false, mode: 'walk' }); }
  director.update(1 / 60, { position: { ...pos }, grounded: true, mode: 'walk', surfaceAt: () => 'snow' });
  assert.equal(sound.log.landings.length, 1);
  assert.equal(sound.log.landings[0][0], 'snow');
  // on a cloud top (PR #757's walkable clouds) the feet make no sound, and a landing on one is soft
  const onCloud = sound.log.steps.length;
  walk(3, 3, { surfaceAt: () => 'cloud' });
  assert.equal(sound.log.steps.length, onCloud, 'no footfalls on a cloud');
  for (let t = 0; t < 1; t += 1 / 60) { pos.y += 6 / 60 - 12 * t / 60; director.update(1 / 60, { position: { ...pos }, grounded: false, mode: 'walk' }); }
  director.update(1 / 60, { position: { ...pos }, grounded: true, mode: 'walk', surfaceAt: () => 'cloud' });
  assert.equal(sound.log.landings.length, 1, 'no thud on a cloud');
  walk(2, 3);
  assert.ok(sound.log.steps.length > onCloud, 'back on the ground the steps return');
});

test('through plants a rustle and brushes of leaves; the trees in the wind; the rush of air in a fast fall', () => {
  const sound = fakeSound(), director = createNatureDirector(sound, { random: () => 0.5 });
  const pos = { x: 0, y: 0, z: 0 };
  for (let t = 0; t < 3; t += 1 / 60) {
    pos.x += 3 / 60;
    director.update(1 / 60, { position: { ...pos }, grounded: true, mode: 'walk', surfaceAt: () => 'grass', plants: (x) => (x > 2 && x < 7 ? 1 : 0),
      trees: () => 0.7, wind: { mph: 25, gust: 0.6 }, hearing: { aboveGround: 0 } });
    if (pos.x > 3 && pos.x < 6) assert.ok(sound.log.beds.rustle > 0.4, 'rustling through');
  }
  assert.ok(sound.log.brushes >= 3 && sound.log.brushes <= 12, String(sound.log.brushes));
  assert.equal(sound.log.beds.rustle, 0, 'out of the plants');
  assert.ok(sound.log.beds.leaves > 0.5 && sound.log.beds.boughs > 0.1, 'a wood in a strong wind');
  // calm: the leaves barely whisper
  director.update(1 / 60, { position: { ...pos }, grounded: true, mode: 'walk', trees: () => 0.7, wind: { mph: 2, gust: 0 }, hearing: { aboveGround: 0 } });
  assert.ok(sound.log.beds.leaves < 0.25 && sound.log.beds.boughs === 0);
  // falling fast through the air: the rush
  for (let t = 0; t < 1; t += 1 / 60) { pos.y -= 35 / 60; director.update(1 / 60, { position: { ...pos }, grounded: false, mode: 'walk' }); }
  assert.ok(sound.log.beds.rush > 0.4, String(sound.log.beds.rush));
});

// ------------------------------------------------------------------------------------------------- the browser side

test('the soundscape is silent until a key or click, then plays steps, landings and brushes (Web Audio)', () => {
  let started = 0, played = 0;
  const param = () => ({ value: 0, setTargetAtTime() {} });
  const node = () => ({ connect() {}, frequency: param(), Q: param(), gain: param(), pan: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
  class Ctx {
    constructor() { started++; this.state = 'running'; this.currentTime = 0; this.sampleRate = 22050; this.destination = {}; }
    createGain() { return node(); } createBiquadFilter() { return node(); } createStereoPanner() { return node(); } createDynamicsCompressor() { return node(); }
    createBuffer(c, n) { return { length: n, copyToChannel() {} }; }
    createBufferSource() { return { connect() {}, start() { played++; }, stop() {}, playbackRate: param() }; }
  }
  const listeners = {};
  const target = { AudioContext: Ctx, addEventListener: (t, fn) => { listeners[t] = fn; }, removeEventListener() {} };
  const queue = [];
  const sound = createNatureSoundscape({ target, schedule: (fn) => queue.push(fn) });
  sound.footstep('grass', {});
  assert.equal(started, 0, 'nothing before a gesture');
  listeners.pointerdown();
  assert.equal(started, 1);
  const loops = played;
  assert.equal(loops, 4, 'four beds');
  sound.footstep('grass', { running: true });
  sound.landing('sand', { intensity: 1.2 });
  sound.leafBrush({ intensity: 0.8 });
  assert.equal(played - loops, 3);
  sound.setMuted(true);
  sound.footstep('grass', {});
  assert.equal(played - loops, 3, 'muted in the menus');
  for (let i = 0; i < 200 && queue.length; i++) queue.shift()(); // the idle-time variants
  sound.dispose();
});

test('the world plays it all on the atlas', () => {
  assert.match(world, /natureAudio=createNatureSoundscape\(\);/);
  assert.match(world, /natureDirector=createNatureDirector\(natureAudio\);/);
  assert.match(world, /natureIndex=buildAtlasNatureIndex\(fallenSkyRuntime\.world\);/);
  assert.match(world, /if\(natureDirector\)updateNatureAudio\(delta\);\s*worldSoundscape\.update/);
  assert.match(world, /worldSoundscape\.setBed\('ambience_nature',\{volume:\.05\*\(BIOME_BIRDS\[/);
  assert.match(world, /natureAudio\?\.dispose\(\);/);
  assert.match(world, /const grounded=\(mode==='walk'\|\|mode==='dead'\)&&!air\?\.jumping&&!playerGlide\.isAirborne\(\);/);
  assert.match(world, /const cloudTop=worldWeather\?\.cloudFloorAt\?\.\(x,z,p\.y\);\s*if\(Number\.isFinite\(cloudTop\)&&Math\.abs\(p\.y-cloudTop\)<1\.2\)return 'cloud';/);
});

// ------------------------------------------------------------------------------------------------- the built atlas

test('the built atlas: woods, meadows, desert, snow and roads sound as they look; plants and trees are found', async () => {
  const THREE = await import('three');
  const { buildAtlasProbe } = await import('../scripts/plan-atlas-respawn-points.mjs');
  const probe = await buildAtlasProbe();
  try {
    const w = probe.world, ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
    const surface = (x, z) => {
      probe.ground(x, z);
      ray.set(new THREE.Vector3(x, 1500, z), down);
      const hit = ray.intersectObjects(probe.runtime.getWalkableSurfaces(), true)[0];
      return atlasSurfaceAt({ x, z, y: hit.point.y, hit, biomeAt, biomeWeights, terrainHeight: (a, b) => w.getTerrainHeight(a, b) });
    };
    const counts = {};
    for (let x = -940; x <= 940; x += 47) for (let z = -940; z <= 940; z += 47) { const s = surface(x, z); counts[s] = (counts[s] || 0) + 1; }
    for (const s of ['grass', 'forest', 'sand', 'snow', 'gravel', 'rock', 'dirt']) assert.ok(counts[s] > 20, `${s}: ${counts[s]}`);
    const index = buildAtlasNatureIndex(w);
    assert.ok(index.counts.plants > 10000 && index.counts.trees > 5000, JSON.stringify(index.counts));
    const bush = w.studioProps.bushField.bushes()[100];
    assert.equal(index.plants(bush.x, bush.z), 1, 'in a bush');
    const tree = w.lowPolyForest.trees[200];
    assert.ok(index.trees(tree.x + 4, tree.z + 3) > 0.15, 'among trees');
    assert.equal(index.trees(640, -300), 0, 'no trees in the open desert');
  } finally { probe.dispose(); }
});
