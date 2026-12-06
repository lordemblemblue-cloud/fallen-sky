// Duelist Adventure, owner 2026-12-05: no 8-bit / synthesized sounds (every sound a recording, re-recorded with
// ElevenLabs by a GitHub Action), WebGPU only (DirectX 12 on Windows), every skill effect animated on the GPU.
// docs/duelist/AUDIO_VFX_20261205.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { URL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import * as THREE from 'three';
import { sparkPosition, sparkAlpha, spriteState, decalState, valueNoise } from '../src/components/duelist/client/gpuFxCurves.mjs';
import { createGpuSparks, createGpuSprites, createGpuDecals, createGpuTears } from '../src/components/duelist/client/gpuFx.mjs';
import { webgpuAvailability, createDuelistRenderer, WEBGPU_REQUIRED_MESSAGE, isWebGPUUnavailable }
  from '../src/components/duelist/client/webgpuOnlyRenderer.mjs';
import { createDuelAudio } from '../src/components/duelist/client/audio.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

// ---------------------------------------------------------------- sound
test('no sound is synthesized anywhere in Duelist Adventure', () => {
  for (const file of walk(new URL('src/components/duelist', root).pathname).filter((f) => /\.(mjs|jsx|js)$/.test(f))) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /createOscillator|OscillatorNode|createPeriodicWave/, `${file} synthesizes a tone`);
  }
  const audio = read('src/components/duelist/client/audio.mjs');
  assert.doesNotMatch(audio, /getChannelData|Math\.random\(\) \* 2 - 1;|noiseBurst|chime\(/, 'no noise or chimes made in code');
  const bank = read('src/components/duelist/client/maps/conduitAudioBank.mjs');
  assert.doesNotMatch(bank, /createBuffer\(|getChannelData|Math\.sin\(TAU/, 'the Conduit bank plays recordings only');
});

function fakeAudioWindow({ sounds = {} } = {}) {
  const made = [];
  const param = () => ({ value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (kind) => { const n = { kind, gain: param(), playbackRate: param(), positionX: param(), positionY: param(), positionZ: param(),
    threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
    connect(d) { return d; }, disconnect() {}, start() { made.push(kind + ':start'); }, stop() {} }; made.push(kind); return n; };
  class Ctx {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = node('destination'); this.listener = {}; }
    createGain() { return node('gain'); }
    createDynamicsCompressor() { return node('compressor'); }
    createPanner() { return node('panner'); }
    createBiquadFilter() { return node('filter'); }
    createBufferSource() { return node('source'); }
    createOscillator() { throw new Error('a synthesized tone was asked for'); }
    createBuffer() { throw new Error('a synthesized buffer was asked for'); }
    decodeAudioData() { return Promise.resolve({ duration: 1 }); }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  const store = new Map();
  const window = { AudioContext: Ctx, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
  const fetch = async (url) => ({ ok: true, json: async () => ({ sounds }), arrayBuffer: async () => new ArrayBuffer(8), url });
  return { window, fetch, made };
}

test('a sound without a recording is silent (never a synthesized stand-in); a recorded one plays', async () => {
  const fake = fakeAudioWindow({ sounds: { victory: { files: ['victory.mp3'], gain: 0.8 } } });
  const before = { window: globalThis.window, fetch: globalThis.fetch };
  globalThis.window = fake.window; globalThis.fetch = fake.fetch;
  try {
    const audio = createDuelAudio();
    audio.resume();
    await delay(10); // the recordings load
    const sources = () => fake.made.filter((k) => k === 'source:start').length;
    audio.play('bell'); // not recorded in this fake: nothing at all
    assert.equal(sources(), 0);
    audio.hum('grip', { x: 0, y: 1, z: 0 }); // no gripHum recording: no hum
    assert.equal(sources(), 0);
    audio.play('victory');
    assert.equal(sources(), 1);
    audio.dispose();
  } finally { globalThis.window = before.window; globalThis.fetch = before.fetch; }
});

test('every sound the game plays has a recording prompt (and none asks for retro bleeps)', () => {
  const recorder = read('tools/duelist/record-ability-sounds.mjs');
  const prompts = new Set([...recorder.matchAll(/^ {2}([a-zA-Z_]+): fx\(/gm)].map((m) => m[1]));
  for (const cls of ['warrior', 'duelist', 'assassin', 'healer']) for (const g of ['m', 'f']) prompts.add(`taunt_${cls}_${g}`);
  const played = new Set();
  for (const file of walk(new URL('src/components/duelist', root).pathname).filter((f) => /\.(mjs|jsx)$/.test(f))) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/audio[A-Za-z]*\??\.(?:play|loop)\(\s*'([a-zA-Z_]+)'/g)) played.add(m[1]);
    for (const m of text.matchAll(/(?:RELEASE_SOUND|EFFECT_SOUND) = \{([^}]*)\}/g)) for (const n of m[1].matchAll(/:\s*'([a-zA-Z_]+)'/g)) played.add(n[1]);
    for (const m of text.matchAll(/audio\.play\([^;]*?\?\s*'([a-zA-Z_]+)'\s*:\s*'([a-zA-Z_]+)'/g)) { played.add(m[1]); played.add(m[2]); }
  }
  for (const name of ['gripHum', 'conduitStepConcrete', 'conduitStepMetal', 'conduitPad', 'conduitReactor', 'conduitUndercroft', 'conduitFan']) played.add(name);
  const missing = [...played].filter((n) => !prompts.has(n) && !/^(rageRoar|rageBreath)$/.test(n));
  assert.deepEqual(missing, [], `played without a recording prompt: ${missing.join(', ')}`);
  for (const synthOnly of ['gripStart', 'breach', 'resist', 'pushSlide', 'victory', 'loss', 'shot', 'objective', 'comms', 'interact', 'door', 'bell', 'alarm'])
    assert.ok(prompts.has(synthOnly), `${synthOnly} (synthesized before) has a prompt`);
  assert.match(recorder, /no retro or electronic bleeps/);
  assert.match(recorder, /eleven_text_to_sound_v3/);
});

test('the GitHub Action records with the repository secret and opens a pull request', () => {
  const wf = read('.github/workflows/duelist-record-sounds.yml');
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /ELEVENLABS_API_KEY: \$\{\{ secrets\.ELEVENLABS_API_KEY \}\}/);
  assert.match(wf, /options: \[all, effects, missing\]/);
  assert.match(wf, /node tools\/duelist\/record-ability-sounds\.mjs/);
  assert.match(wf, /gh pr create/);
  assert.match(wf, /\^\[A-Za-z0-9_,\]\+\$/, 'the names input is checked before it reaches the shell');
  assert.doesNotMatch(wf, /pull_request_target|on:\s*\n\s*push:/, 'only the owner starts it');
});

// ---------------------------------------------------------------- WebGPU only
test('WebGPU only: availability, and no renderer without it', () => {
  assert.deepEqual(webgpuAvailability({ isSecureContext: true, navigator: { gpu: {} } }), { ok: true, reason: 'webgpu' });
  assert.equal(webgpuAvailability({ isSecureContext: true, navigator: {} }).reason, 'webgpu-api-unavailable');
  assert.equal(webgpuAvailability({ isSecureContext: false, navigator: { gpu: {} } }).reason, 'insecure-page');
  assert.equal(webgpuAvailability(null).ok, false);
  const hostile = { isSecureContext: true, get navigator() { throw new Error('privacy wrapper'); } };
  assert.equal(webgpuAvailability(hostile).ok, false);
  assert.throws(() => createDuelistRenderer({}, { isSecureContext: true, navigator: {} }), (e) => isWebGPUUnavailable(e) && e.message === WEBGPU_REQUIRED_MESSAGE);
  assert.match(WEBGPU_REQUIRED_MESSAGE, /DirectX 12/);
});

test('every Duelist scene outside the Faded Ones campaign uses the WebGPU-only renderer', () => {
  for (const file of ['client/DuelistGame.jsx', 'client/MotionLab.jsx', 'menu/DuelistCharacterPreview.jsx', 'menu/DuelistHangarStage.jsx', 'menu/ImportedControlPointPreview.jsx']) {
    const text = read(`src/components/duelist/${file}`);
    assert.doesNotMatch(text, /createSceneRenderer\(/, `${file} still uses the renderer with a WebGL fallback`);
    assert.match(text, /createDuelistRenderer\(/, file);
  }
  const game = read('src/components/duelist/client/DuelistGame.jsx');
  assert.match(game, /status === 'webgpu' && <MatchLoadingScreen mode=\{mode\} variant="error" message=\{WEBGPU_REQUIRED_MESSAGE\} \/>/);
  const only = read('src/components/duelist/client/webgpuOnlyRenderer.mjs');
  assert.match(only, /renderer\._getFallback = null/);
  assert.match(only, /renderer\.backend\?\.isWebGPUBackend/);
});

// ---------------------------------------------------------------- GPU-animated effects
test('the sparks\' closed form follows the old CPU integration', () => {
  const start = { x: 0, y: 1, z: 0, vx: 3, vy: 2, vz: -1, damping: 2.5, fall: 7 };
  // the old pool: v *= e^{-d dt}; vy -= g dt; p += v dt; y >= 0.02
  const p = { x: 0, y: 1, z: 0 }; const v = { x: 3, y: 2, z: -1 }; const dt = 1 / 600;
  for (let t = 0; t < 0.4 - 1e-9; t += dt) {
    const k = Math.exp(-start.damping * dt);
    v.x *= k; v.y = v.y * k - start.fall * dt; v.z *= k;
    p.x += v.x * dt; p.y = Math.max(0.02, p.y + v.y * dt); p.z += v.z * dt;
  }
  const g = sparkPosition(start, 0.4);
  assert.ok(Math.abs(g.x - p.x) < 0.01 && Math.abs(g.y - p.y) < 0.02 && Math.abs(g.z - p.z) < 0.01, JSON.stringify({ g, p }));
  assert.deepEqual(sparkPosition({ ...start, damping: 0, fall: 0 }, 1), { x: 3, y: 3, z: -1 });
  assert.equal(sparkPosition({ ...start, vy: -50 }, 1).y, 0.02); // the floor
  assert.equal(sparkAlpha(0.25, 0.5), 0.5);
  assert.equal(sparkAlpha(0.6, 0.5), 0);
});

test('sprites and decals keep the old pools\' growth and fades', () => {
  const s = spriteState({ s0: 0.7, s1: 0.2, opacity: 0.95, fadeIn: 0.04, ttl: 0.5, spin: 1, rotation: 0.5, vy: 2 }, 0.25);
  assert.ok(Math.abs(s.size - 0.45) < 1e-9);
  assert.ok(Math.abs(s.alpha - 0.95 * 1 * 0.5 * 0.85) < 1e-9);
  assert.equal(s.rotation, 0.75);
  assert.equal(s.offset.y, 0.5);
  assert.equal(spriteState({ s0: 1, s1: 1, ttl: 0.5 }, 0.5), null);
  const d = decalState({ from: 0.4, to: 2.2, ttl: 2.1, hold: 1.6, opacity: 0.95, spin: 0.9 }, 1);
  assert.ok(Math.abs(d.radius - 2.2) < 1e-9); // fully open after ttl - hold
  assert.ok(d.alpha > 0.7);
  assert.ok(decalState({ from: 0.4, to: 2.2, ttl: 2.1, hold: 1.6 }, 2.0).alpha < 0.25);
  for (let i = 0; i < 50; i++) { const n = valueNoise(i * 0.37, i * 0.71); assert.ok(n >= 0 && n <= 1); }
});

test('the GPU pools: one instanced draw each, spawn writes once, the frame only moves a clock', () => {
  const scene = new THREE.Scene();
  const sparks = createGpuSparks(scene, 16);
  const mesh = scene.children.at(-1);
  assert.ok(mesh.geometry.isInstancedBufferGeometry);
  assert.equal(mesh.geometry.instanceCount, 16);
  assert.ok(mesh.material.isNodeMaterial, 'drawn by a node (WebGPU) material');
  const spawnAttr = mesh.geometry.getAttribute('aSpawn');
  const versionBefore = spawnAttr.version;
  sparks.update(0.016); // nothing spawned: nothing uploaded
  assert.equal(spawnAttr.version, versionBefore);
  sparks.spawn(1, 2, 3, 0, 1, 0, { ttl: 0.5, size: 0.05 });
  sparks.update(0.016);
  assert.ok(spawnAttr.version > versionBefore);
  assert.deepEqual([...spawnAttr.array.slice(0, 3)], [1, 2, 3]);
  const v = spawnAttr.version;
  sparks.update(0.016); sparks.update(0.016); // the GPU animates; the CPU writes nothing
  assert.equal(spawnAttr.version, v);
  for (const kind of ['glow', 'flame', 'mist', 'eye']) { createGpuSprites(scene, kind, { size: 4 }); assert.ok(scene.children.at(-1).material.isNodeMaterial); }
  const decals = createGpuDecals(scene, 'glyph', { size: 2 });
  const follow = new THREE.Object3D(); scene.add(follow);
  decals.spawn(0, 0.06, 0, { ttl: 1, follow });
  follow.position.set(4, 0, -2);
  decals.update(0.1);
  const glyph = scene.children.find((c) => c.isMesh && c.geometry.getAttribute('aGrow'));
  assert.deepEqual([glyph.geometry.getAttribute('aSpawn').array[0], glyph.geometry.getAttribute('aSpawn').array[2]], [4, -2], 'a decal follows its body');
  for (const kind of ['ring', 'crack', 'mist']) createGpuDecals(scene, kind, { size: 2 });
  const tears = createGpuTears(scene, 1);
  tears.open(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1));
  assert.throws(() => createGpuSprites(scene, 'square'));
});

test('the ability effects use only the GPU pools; the duel\'s sparks and tears are GPU too', () => {
  const fx = read('src/components/duelist/client/abilityFx.mjs');
  assert.doesNotMatch(fx, /CanvasTexture|SpriteMaterial|createElement\('canvas'\)|new THREE\.Sprite\(/);
  for (const pool of ["createGpuSprites(scene, 'flame'", "createGpuSprites(scene, 'glow'", "createGpuSprites(scene, 'mist'", "createGpuSprites(scene, 'eye'",
    "createGpuDecals(scene, 'ring'", "createGpuDecals(scene, 'crack'", "createGpuDecals(scene, 'glyph'", "createGpuDecals(scene, 'mist'"]) assert.ok(fx.includes(pool), pool);
  const vfx = read('src/components/duelist/client/vfx.mjs');
  assert.match(vfx, /const createParticles = \(scene, capacity = 2600\) => createGpuSparks\(scene, capacity\);/);
  assert.match(vfx, /const createTears = \(scene, size = 3\) => createGpuTears\(scene, size, COLORS\.breach\);/);
  assert.doesNotMatch(vfx, /P_VERTEX|P_FRAGMENT|particlesTwin/);
});
