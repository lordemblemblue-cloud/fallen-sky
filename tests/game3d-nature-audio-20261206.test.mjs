/* global URL, setImmediate */
// Owner, 2026-12-06 21:19 EST: "The music still doesn't play on top of the actual natural music from the background.
// When you walk on the plant, there should be a sound effect as well ... The trees, when they blow, they should have
// a sound effect too. When you walk on the ground, to grass, to sand, that should have a sound effect as well. And
// also the music ... should be playing in the background as well, alongside the wind blowing from natural weather ...
// When you're high up in the air, you should hear wind. When you're above the clouds, you should really hear no wind
// at all because you're above the clouds."
// Owner, 22:29 EST, with 29 Epidemic Sound recordings: the wading and the wind are fine, "the rest of them, they're
// horrible. Walking on dirt sound. Should be low. You should also hear the person's boots or shoes ... It should be
// based off the person's speed, 0 to 100% ... for the grass, desert, and even the water sound ... cut up and mix up
// together to make different sounds ... if I'm walking near a tree or ... on dirt near a tree ... you will also hear
// my footsteps."
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { EXPLORATION_TRACKS } from '../src/components/game3d/audio/adaptiveWorldMusic.mjs';
import { BATTLE_TRACKS } from '../src/components/game3d/audio/regularBattleMusic.mjs';
import { synthFootstep, synthLeafBrush, synthNoise, SURFACES, spectralCentroid } from '../src/components/game3d/audio/natureSynth.mjs';
import { ATLAS_CLOUD_LAYER, altitudeHearing, atlasSurfaceAt, createPointIndex, createFootPlantDetector, createNatureDirector,
  buildAtlasNatureIndex, skyLandKeyAt, stepIntensity, STEP_SPEED, atlasStreamLevels } from '../src/components/game3d/audio/atlasNatureSounds.mjs';
import { createNatureSoundscape, RECORDED_SURFACES, NATURE_BEDS, NATURE_SOUND_BASE } from '../src/components/game3d/audio/natureSoundscape.mjs';
import { createWeatherAudio, THUNDER_FILES, THUNDER_BASE } from '../src/components/game3d/weather/weatherAudio.mjs';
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

// a Web Audio stand-in that records what is played, and loads the real files from public/
const publicBytes = (url) => Promise.resolve(read('public' + url)).then((b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
function fakeAudio() {
  const played = [], curves = [];
  const param = (v = 0) => ({ value: v, setTargetAtTime(x) { this.value = x; }, setValueCurveAtTime() { curves.push(1); }, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ connect() {}, frequency: param(), Q: param(), gain: param(1), pan: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), type: '' });
  class Ctx {
    constructor() { this.state = 'running'; this.currentTime = 1; this.sampleRate = 22050; this.destination = {}; Ctx.made++; }
    createGain() { return node(); } createBiquadFilter() { return node(); } createStereoPanner() { return node(); } createDynamicsCompressor() { return node(); }
    createBuffer(c, n) { return { length: n, duration: n / 22050, copyToChannel() {}, getChannelData: () => new Float32Array(n), synth: true }; }
    createBufferSource() {
      const src = { connect(g) { src.out = g; }, stop() {}, playbackRate: param(1), start(...args) { played.push({ buffer: src.buffer, args, gain: src.out?.gain?.value }); } };
      return src;
    }
    decodeAudioData(bytes) { return Promise.resolve({ duration: Math.max(8, bytes.byteLength * 8 / 112000), bytes: bytes.byteLength }); }
  }
  Ctx.made = 0;
  const listeners = {};
  const target = { AudioContext: Ctx, addEventListener: (t, fn) => { listeners[t] = fn; }, removeEventListener() {} };
  return { Ctx, target, listeners, played, curves };
}

test('the recordings: steps for every ground (walk, run, landing), leaf brushes, beds, thunder and swim clips, all in place', () => {
  const index = JSON.parse(read('public' + NATURE_SOUND_BASE + 'footsteps.json')).clips;
  const spriteSeconds = statSync(new URL('../public' + NATURE_SOUND_BASE + 'footsteps.mp3', import.meta.url)).size * 8 / 112000;
  let end = 0;
  for (const s of RECORDED_SURFACES) {
    assert.ok(index[`${s}:walk`].length >= 5 && index[`${s}:run`].length >= 5 && index[`${s}:land`].length >= 3, s);
  }
  assert.ok(index['brush:leaves'].length >= 8, 'leaf brushes');
  for (const list of Object.values(index)) for (const [at, length] of list) {
    assert.ok(at >= end && length > 0.05 && length < 0.7, `${at} ${length}`);
    end = at + length;
  }
  assert.ok(end < spriteSeconds + 0.5, `the clips fit the file (${end} of ${spriteSeconds} s)`);
  const beds = JSON.parse(read('public' + NATURE_SOUND_BASE + 'beds.json')).beds;
  for (const file of Object.values(NATURE_BEDS)) {
    assert.ok(statSync(new URL('../public' + NATURE_SOUND_BASE + file, import.meta.url)).size > 100_000, file);
    assert.ok(Number.isFinite(beds[file.replace('.mp3', '')].rmsDb), file + ' levelled');
  }
  for (const file of [...THUNDER_FILES.near, ...THUNDER_FILES.far]) assert.ok(statSync(new URL('../public' + THUNDER_BASE + file, import.meta.url)).size > 50_000, file);
  // the swim clips for PR #757's water sounds: its keys, no wading steps (the game's own wading stays), every file there
  const water = JSON.parse(read('public/game3d/audio/water/water.json')).sounds;
  const keys = ['water_swim_stroke', 'water_swim_kick', 'water_tread', 'water_underwater', 'water_enter', 'water_enter_soft', 'water_exit', 'water_surface', 'water_dive', 'water_land'];
  assert.deepEqual(Object.keys(water).sort(), keys.sort());
  for (const [key, { files }] of Object.entries(water)) for (const f of files) assert.ok(statSync(new URL('../public/game3d/audio/water/' + f, import.meta.url)).size > 4000, key + ' ' + f);
  // the cut is reproducible from the owner's files, which themselves stay out of the (public) repository
  assert.match(read('tools/game3d/nature-sounds/build_nature_sounds.py').toString(), /def find_onsets/);
});

test('the soundscape plays the recordings: by ground and pace, louder with speed, never the same clip twice running', async () => {
  const { target, listeners, played, curves, Ctx } = fakeAudio();
  const sound = createNatureSoundscape({ target, load: publicBytes, schedule: (fn) => fn() });
  sound.footstep('grass', {});
  assert.equal(Ctx.made, 0, 'nothing before a key or click');
  listeners.pointerdown();
  assert.equal(await sound.ready, true);
  assert.equal(sound.loaded, true);
  const index = JSON.parse(read('public' + NATURE_SOUND_BASE + 'footsteps.json')).clips;
  const clipOf = (p) => Object.entries(index).find(([, list]) => list.some(([at, len]) => Math.abs(at - p.args[1]) < 1e-6 && Math.abs(len + 0.03 - p.args[2]) < 1e-6))?.[0];
  const before = played.length;
  sound.footstep('sand', { intensity: 0.44 });
  sound.footstep('sand', { running: true, intensity: 1 });
  sound.landing('rock', { intensity: 1 });
  sound.leafBrush({ intensity: 0.8 });
  assert.deepEqual(played.slice(before).map(clipOf), ['sand:walk', 'sand:run', 'rock:land', 'brush:leaves']);
  // the wading splash stays synthesised
  sound.footstep('water', { intensity: 0.4 });
  assert.equal(played.at(-1).buffer.synth, true);
  // speed: a slow walk is quiet, a full run is at full
  const gainAt = (intensity) => { let g = 0; for (let i = 0; i < 40; i++) { sound.footstep('dirt', { intensity }); g += played.at(-1).gain; } return g / 40; };
  const slow = gainAt(stepIntensity(2)), walk = gainAt(stepIntensity(STEP_SPEED.walk)), run = gainAt(stepIntensity(STEP_SPEED.full));
  assert.ok(slow < walk * 0.6 && walk < run * 0.55, `${slow} ${walk} ${run}`);
  // never the same clip twice running
  const offsets = [];
  for (let i = 0; i < 30; i++) { sound.footstep('grass', { intensity: 0.5 }); offsets.push(played.at(-1).args[1]); }
  for (let i = 1; i < offsets.length; i++) assert.notEqual(offsets[i], offsets[i - 1]);
  assert.ok(new Set(offsets).size >= 4, 'variety');
  // the beds start crossfaded only when heard
  const sources = played.length;
  sound.setBeds({ leaves: 0, boughs: 0 }, 0.1);
  assert.equal(played.length, sources, 'silent beds play nothing');
  sound.setBeds({ leaves: 0.8, boughs: 0.3, streamNear: 1 }, 0.1);
  assert.ok(played.length - sources >= 3 && curves.length >= 6, 'leaves, boughs and the stream, faded in and out');
  sound.setMuted(true);
  const muted = played.length;
  sound.footstep('grass', { intensity: 1 });
  assert.equal(played.length, muted, 'muted in the menus');
  sound.dispose();
});

test('the director: the step loudness follows the speed, 0-100%; streams by the river and the falls', () => {
  assert.ok(Math.abs(stepIntensity(STEP_SPEED.walk) - 4 / 9) < 1e-9 && stepIntensity(STEP_SPEED.full) === 1 && stepIntensity(14) === 1);
  assert.ok(stepIntensity(0.2) > 0 && stepIntensity(2) < 0.25);
  const sound = fakeSound(), director = createNatureDirector(sound, { random: () => 0.5 });
  const pos = { x: 0, y: 0, z: 0 };
  const move = (seconds, speed) => { for (let t = 0; t < seconds; t += 1 / 60) { pos.x += speed / 60; director.update(1 / 60, { position: { ...pos }, grounded: true, mode: 'walk', surfaceAt: () => 'sand' }); } };
  move(3, 2); const slow = sound.log.steps.splice(0);
  move(3, 4); const walk = sound.log.steps.splice(0);
  move(3, 9); const run = sound.log.steps.splice(0);
  const mean = (l) => l.slice(2).reduce((a, [, o]) => a + o.intensity, 0) / (l.length - 2);
  assert.ok(mean(slow) < 0.3 && Math.abs(mean(walk) - 0.44) < 0.05 && mean(run) > 0.95, `${mean(slow)} ${mean(walk)} ${mean(run)}`);
  assert.ok(walk.every(([, o]) => !o.running) && run.slice(2).every(([, o]) => o.running), 'walking steps at 4 m/s, running ones at 9');
  const river = (z) => 74 + Math.sin(z * 0.006) * 45;
  assert.ok(atlasStreamLevels(river(0) + 3, 0, river).near > 0.95, 'on the bank');
  const away = atlasStreamLevels(river(0) + 60, 0, river);
  assert.ok(away.near === 0 && away.far > 0.3, 'heard from 60 m');
  assert.deepEqual(atlasStreamLevels(river(0) + 300, 0, river), { near: 0, far: 0 });
  assert.equal(atlasStreamLevels(river(600) + 3, 600, river).near, 0, 'no river north of z 480');
  assert.ok(atlasStreamLevels(-215, -230, river).near > 0.9, 'the falls');
  director.update(1 / 60, { position: { ...pos }, grounded: true, mode: 'walk', stream: { near: 1, far: 1 }, hearing: { aboveGround: 0 } });
  assert.ok(sound.log.beds.streamNear === 1 && sound.log.beds.streamFar === 1);
  director.update(1 / 60, { position: { ...pos, y: 80 }, grounded: false, mode: 'glide', stream: { near: 1, far: 1 }, hearing: { aboveGround: 80 } });
  assert.ok(sound.log.beds.streamNear === 0 && sound.log.beds.streamFar === 0, 'not from high above');
});

test('thunder: the recordings, a crack close by and a muffled roll far away', async () => {
  const { target, listeners, played } = fakeAudio();
  const audio = createWeatherAudio({ target, load: publicBytes });
  listeners.keydown();
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  const sizeOf = (f) => statSync(new URL('../public' + THUNDER_BASE + f, import.meta.url)).size;
  const near = new Set(THUNDER_FILES.near.map(sizeOf)), far = new Set(THUNDER_FILES.far.map(sizeOf));
  audio.thunder(0.9, 80);
  assert.ok(near.has(played.at(-1).buffer.bytes), 'a strike 80 m away cracks');
  audio.thunder(0.7, 1200);
  assert.ok(far.has(played.at(-1).buffer.bytes), 'one 1.2 km away rolls');
  audio.dispose();
});

test('the world plays it all on the atlas', () => {
  assert.match(world, /natureAudio=createNatureSoundscape\(\);/);
  assert.match(world, /natureDirector=createNatureDirector\(natureAudio\);/);
  assert.match(world, /natureIndex=buildAtlasNatureIndex\(fallenSkyRuntime\.world\);/);
  assert.match(world, /if\(natureDirector\)updateNatureAudio\(delta\);\s*worldSoundscape\.update/);
  assert.match(world, /worldSoundscape\.setBed\('ambience_nature',\{volume:\.05\*\(BIOME_BIRDS\[/);
  assert.match(world, /natureAudio\?\.dispose\(\);/);
  assert.match(world, /stream:atlasStreamLevels\(p\.x,p\.z,world\.getRiverCenterX\),/);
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
    assert.equal(typeof w.getRiverCenterX, 'function', 'the river the stream follows');
    assert.ok(atlasStreamLevels(w.getRiverCenterX(-100), -100, w.getRiverCenterX).near > 0.95);
  } finally { probe.dispose(); }
});
