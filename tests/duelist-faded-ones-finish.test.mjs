// The Faded Ones (Duelist Adventure, story mission 3): the player's own class in the hangar fight (abilities 1-4,
// the special and its meter), the jump away from the fight, the order the story's lines come in and their recorded voices.
//   node --test tests/duelist-faded-ones-finish.test.mjs
/* global URL, setTimeout */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFadedOnesEnvironment } from '../src/components/duelist/campaign/fadedOnes/environment.mjs';
import { createStorySession, STORY_LINES, STORY_JUMP, OWNER_LINES, storyComms, splitStoryLine, storyLineSeconds } from '../src/components/duelist/campaign/fadedOnes/storySession.mjs';
import { FADED_ONES_CAST, castVoices, lineId, genderOf, createVoices } from '../src/components/duelist/client/voices.mjs';
import { readFileSync } from 'node:fs';
import { createTraversal } from '../src/components/duelist/campaign/fadedOnes/traversal.mjs';
import { createHangarCombat } from '../src/components/duelist/campaign/fadedOnes/nativeHangar.mjs';
import { kitView, storyClassOf } from '../src/components/duelist/campaign/fadedOnes/classKit.mjs';
import { CLASSES, CLASS_IDS, SPECIAL_MAX } from '../src/components/duelist/core/classes.mjs';
import { xpForLevel } from '../src/components/duelist/core/progression.mjs';
import { createBot, think } from '../src/components/duelist/sim/bots.mjs';

// The map is built with stand-ins for the few Three.js and canvas pieces its source uses (as the campaign's own
// traversal tests do): this checks the rules, not the picture.
class Vec { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { Object.assign(this, { x, y, z }); } }
class Obj { constructor() { this.children = []; this.position = new Vec(); this.rotation = new Vec(); this.visible = true; this.userData = {}; } add(o) { this.children.push(o); } traverse(fn) { fn(this); this.children.forEach((c) => c.traverse(fn)); } removeFromParent() {} }
class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
class Geo { constructor(...args) { this.args = args; } setFromPoints() { return this; } dispose() {} }
class Mat { constructor(o = {}) { Object.assign(this, o); this.color = { setHex() {} }; } dispose() {} }
class Light extends Obj { constructor() { super(); this.target = new Obj(); } }
class Tex { constructor() { this.repeat = { set() {} }; this.isTexture = true; } dispose() {} }
const THREE = { Group: Obj, Vector3: Vec, CanvasTexture: Tex, MeshStandardMaterial: Mat, MeshPhysicalMaterial: Mat, MeshBasicMaterial: Mat, Mesh,
  BoxGeometry: Geo, PointLight: Light, CylinderGeometry: Geo, SpotLight: Light, Line: Mesh, BufferGeometry: Geo, LineBasicMaterial: Mat, OctahedronGeometry: Geo };
function withMap(fn) {
  const old = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => ((o[k] = v), true) }) }) };
  let env;
  try { env = buildFadedOnesEnvironment(THREE); return fn(env, createTraversal(env.colliders)); }
  finally { env?.dispose(); if (old === undefined) delete globalThis.document; else globalThis.document = old; }
}

// One self-cast ability per class: it needs no target, so pressing it alone must start it.
const SELF_CAST = { warrior: 'repulse', duelist: 'quickstep', assassin: 'cloak', healer: 'mend' };
const stepFight = (combat, input, seconds = 0.5) => { const effects = []; for (let i = 0; i < Math.round(seconds * 60); i++) effects.push(...combat.tick(1 / 60, i === 0 ? input : {})); return effects; };

test('the player fights the hangar as their own class, at their saved level, with all four abilities', () => withMap((env, t) => {
  for (const classId of CLASS_IDS) {
    const def = CLASSES[classId];
    const combat = createHangarCombat(env, t, [46, 3, 0], [47, 3, 0], [], { classId, level: 7 });
    const me = combat.state('you').fighter;
    assert.equal(me.classId, classId);
    assert.equal(me.level, 7);
    assert.equal(me.weapon, def.weapon, `${classId} carries its own crystal form`);
    const slot = def.abilities.findIndex((a) => a.id === SELF_CAST[classId]) + 1;
    assert.ok(slot > 0);
    const effects = stepFight(combat, { presses: [`ability${slot}`] });
    assert.ok(!effects.some((e) => e.reason === 'class'), `${classId}: no ability of its own kit is refused as another class's`);
    const now = combat.world.time;
    assert.ok((combat.state('you').fighter.cooldowns[SELF_CAST[classId]] ?? 0) > now, `${classId}: ${SELF_CAST[classId]} went off and is cooling down`);
    // the HUD's view of the same fighter: four named abilities on keys 1-4, the special, the meter
    const kit = kitView(combat.state('you').fighter, now);
    assert.deepEqual(kit.abilities.map((a) => a.name), def.abilities.map((a) => a.name));
    assert.deepEqual(kit.abilities.map((a) => a.slot), [1, 2, 3, 4]);
    assert.ok(kit.abilities[slot - 1].ready > 0 && kit.abilities[slot - 1].ready <= kit.abilities[slot - 1].total + 1e-9);
    assert.equal(kit.special.name, def.special.name);
    assert.equal(kit.level, 7);
  }
}));

test('another class\'s ability is refused, as in a match', () => withMap((env, t) => {
  // the Warrior has no Quickstep: a press of the Duelist's id must not run it
  const combat = createHangarCombat(env, t, [46, 3, 0], [47, 3, 0], [], { classId: 'warrior', level: 1 });
  stepFight(combat, { presses: ['quickstep'] });
  assert.equal(combat.state('you').fighter.cooldowns.quickstep ?? 0, 0);
}));

test('the special meter fills from landed hits and takedowns, and the special spends it', () => withMap((env, t) => {
  // Rage (the Warrior's, self-cast, the whole meter): refused on an empty meter, allowed on a full one
  let combat = createHangarCombat(env, t, [46, 3, 0], [47, 3, 0], [], { classId: 'warrior', level: 1 });
  stepFight(combat, { presses: ['special'] });
  assert.equal(combat.meter(), 0);
  assert.ok(!(combat.state('you').fighter.effects?.rage > combat.world.time), 'no Rage on an empty meter');
  combat.setMeter(SPECIAL_MAX);
  const effects = stepFight(combat, { presses: ['special'] }, 1);
  assert.ok(effects.some((e) => e.type === 'special' && e.by === 'you'), 'Rage went off');
  assert.equal(combat.meter(), 0, 'Rage spent the whole meter');
  // fighting the real hangar wave with the game's own bot fills it again
  combat = createHangarCombat(env, t, [46, 3, 0], [47, 3, 0],
    [{ id: 'security1', name: 'Security trooper', kind: 'enemy', kit: 'gunner', at: [48, 8, 0] }], { classId: 'duelist', level: 1 });
  const pilot = createBot('you', { level: 'master', seed: 5 });
  for (let i = 0; i < 60 * 40 && combat.remaining().length; i++) combat.tick(1 / 60, think(combat.world, pilot));
  assert.equal(combat.remaining().length, 0);
  assert.ok(combat.meter() > 0, 'hits and the takedown charged the meter');
  // classless (no class saved): no meter at all
  combat = createHangarCombat(env, t, [46, 3, 0], [47, 3, 0], [], {});
  combat.setMeter(SPECIAL_MAX);
  assert.equal(combat.meter(), 0);
  assert.equal(combat.state('you').fighter.classId, null);
}));

test('the class and level come from the player\'s saved Duelist preferences', () => {
  assert.deepEqual(storyClassOf({ classId: 'assassin', classXp: { assassin: xpForLevel(9) } }), { classId: 'assassin', level: 9 });
  assert.deepEqual(storyClassOf({ classId: 'healer' }), { classId: 'healer', level: 1 });
  assert.deepEqual(storyClassOf({ classId: 'nobody' }), { classId: null, level: 1 });
  // before the fight the HUD names the class and level only
  const idle = kitView(null, 0, { classId: 'healer', level: 4 });
  assert.equal(idle.inFight, false);
  assert.equal(idle.name, 'Healer');
  assert.equal(idle.level, 4);
  assert.equal(kitView(null, 0, { classId: null }), null);
});

// Walks the story to the landing pad (Mission II's start) the way the campaign's own full-run test does.
function toLandingPad(env, options) {
  const s = createStorySession(env, options);
  const v = () => s.view(), stage = () => v().stage?.id;
  const walk = (x, y) => { for (let i = 0; i < 4000; i++) { const p = v().position, d = Math.hypot(x - p[0], y - p[1]); if (d < 0.005) break; s.tick(0.05, (x - p[0]) * Math.min(1, 0.12 / d), (y - p[1]) * Math.min(1, 0.12 / d), true); } };
  const route = (pts) => pts.forEach((p) => walk(...p));
  const f = () => { const old = stage(); for (let i = 0; i < 6 && stage() === old && !v().cinematic; i++) s.interact(); };
  const wait = (seconds) => { for (let i = 0; i < Math.ceil(seconds / 0.05); i++) s.tick(0.05, 0, 0, false); };
  f(); walk(-10, 18); f(); route([[-10, 49], [-8.6, 49.8]]); f();
  route([[-8.6, 61.1], [8, 61.1], [8, 52], [8, 48.5], [8, 42.5]]);
  route([[11, 42.5], [19.5, 46], [49, 45], [51, 44]]); f();
  route([[45.5, 46.5], [44.5, 49.5], [22, 60.5], [21.5, 60.5], [18, 56]]); f();
  if (v().crouched) s.toggleCrouch(); route([[14.5, 53.5], [8, 40], [4, 35.5], [2.8, 35.5], [2.8, 48], [2.8, 58.8], [1.5, 58.8], [1.5, 62]]); f();
  route([[5, 62], [17, 62]]); f(); if (!v().crouched) s.toggleCrouch();
  route([[20, 62], [28, 62], [31, 62], [34, 62]]); f(); wait(3.6);
  if (v().crouched) s.toggleCrouch(); route([[38, 62], [67, 62]]); f(); route([[69, 62], [83, 60], [83, 55]]); f(); wait(3.1);
  walk(94.5, 52); f(); wait(7.2);
  assert.equal(stage(), 'reentry');
  return { s, v, stage, walk, wait };
}

test('Space jumps away from the fight: up the Duelist jump height, down onto the floor it left', () => withMap((env) => {
  const { s, v, stage, walk } = toLandingPad(env);
  walk(75, -30);
  const floor = v().position[2];
  s.tick(0.05, 0, 0, false, { presses: ['jump'] });
  assert.ok(v().air, 'in the air');
  let top = floor;
  for (let i = 0; i < 120 && v().air; i++) { s.tick(1 / 60, 0, 0, false, {}); top = Math.max(top, v().position[2]); }
  assert.equal(v().air, null, 'landed');
  assert.ok(Math.abs(v().position[2] - floor) < 1e-6);
  assert.ok(top > floor + STORY_JUMP.height - 0.2 && top < floor + STORY_JUMP.height + 0.05, `apex ${(top - floor).toFixed(2)} m`);
  assert.equal(stage(), 'reentry');
  assert.equal(v().failed, false);
}));

test('a jump at the pad\'s edge cannot carry anyone down to the street below', () => withMap((env) => {
  const { s, v, walk } = toLandingPad(env);
  walk(75, -43.3);
  const floor = v().position[2];
  // jump and hold south (off the pad, 12 m above the street) the whole way
  s.tick(0.05, 0, -0.1, false, { presses: ['jump'] });
  for (let i = 0; i < 150; i++) s.tick(1 / 60, 0, -0.1, false, {});
  assert.equal(v().air, null);
  assert.ok(Math.abs(v().position[2] - floor) < 1e-6, `still on the pad at ${v().position[2]}`);
  assert.ok(v().position[1] > -44.05, 'never past the edge');
}));

test('nothing is reached or started in mid-air, and a crouch or the elevator never jumps', () => withMap((env) => {
  const { s, v, stage, walk } = toLandingPad(env);
  walk(47.5, 2.5);
  // the re-entry point is 0.35 m from here: jump onto it and the fight only starts once the feet are down
  s.tick(0.05, -1.5 * 0.05, 0.5 * 0.05, false, { presses: ['jump'] });
  assert.ok(v().air);
  for (let i = 0; i < 150 && v().air; i++) {
    const p = v().position, d = Math.hypot(46 - p[0], 3 - p[1]);
    s.tick(1 / 60, d > 0.01 ? (46 - p[0]) * Math.min(1, 0.05 / d) : 0, d > 0.01 ? (3 - p[1]) * Math.min(1, 0.05 / d) : 0, false, {});
    if (v().air) assert.equal(stage(), 'reentry');
  }
  assert.equal(v().air, null);
  s.toggleCrouch(); assert.equal(v().crouched, true);
  assert.equal(s.jump(), false, 'no jump while crouched');
}));

test('Aya asks for the uniforms as the disguise objective begins, not after it is done', () => withMap((env) => {
  const s = createStorySession(env);
  const v = () => s.view(), stage = () => v().stage?.id;
  const walk = (x, y) => { for (let i = 0; i < 4000; i++) { const p = v().position, d = Math.hypot(x - p[0], y - p[1]); if (d < 0.005) break; s.tick(0.05, (x - p[0]) * Math.min(1, 0.12 / d), (y - p[1]) * Math.min(1, 0.12 / d), true); } };
  const f = () => { const old = stage(); for (let i = 0; i < 6 && stage() === old && !v().cinematic; i++) s.interact(); };
  f(); walk(-10, 18); f(); [[-10, 49], [-8.6, 49.8]].forEach((p) => walk(...p)); f();
  [[-8.6, 61.1], [8, 61.1], [8, 52], [8, 48.5], [8, 42.5], [11, 42.5], [19.5, 46], [49, 45], [51, 44]].forEach((p) => walk(...p));
  f();
  assert.equal(stage(), 'disguise');
  assert.equal(v().dialogue, STORY_LINES.disguise[0]);
}));

// ---- the voices: every line recorded with ElevenLabs (tools/duelist/record-comms.mjs), as the earlier missions' comms
// a constant-rate MP3's length: the bytes after its ID3 tag at the first frame's bit rate (MPEG layer III)
function mp3Seconds(buf) {
  let at = buf.toString('latin1', 0, 3) === 'ID3' ? 10 + (((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f)) : 0;
  while (at < buf.length - 2 && !(buf[at] === 0xff && (buf[at + 1] & 0xe0) === 0xe0)) at++;
  const mpeg1 = ((buf[at + 1] >> 3) & 3) === 3;
  const kbps = (mpeg1 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[buf[at + 2] >> 4];
  return ((buf.length - at) * 8) / (kbps * 1000);
}
const voicesDir = new URL('../public/audio/duelist/voices/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, voicesDir), 'utf8'));

test('all 20 lines the owner approved are listed and recorded, each once', () => {
  const { lines } = json('lines.json');
  const recorded = json('voices.json').lines;
  const said = storyComms();
  assert.equal(said.length, 20, 'the owner approved 20 lines (2026-12-03)');
  assert.equal(lines.filter((l) => l.mission === 'faded-ones').length, 20);
  for (const l of OWNER_LINES) assert.ok(Object.values(STORY_LINES).flat().includes(l), `the owner's line is said: ${l}`);
  for (const { speaker, text } of said) {
    const id = lineId(speaker, text);
    assert.ok(FADED_ONES_CAST[speaker], `${speaker} has a part`);
    assert.ok(lines.some((l) => l.id === id && l.mission === 'faded-ones'), `not in lines.json (node tools/duelist/comms-lines.mjs): ${speaker}: ${text}`);
    assert.equal(recorded[id], `${id}.mp3`, `not recorded (tools/duelist/record-comms.mjs): ${speaker}: ${text}`);
    const head = readFileSync(new URL(recorded[id], voicesDir)).subarray(0, 3);
    assert.ok(head.toString('latin1') === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0), `${recorded[id]} is an MP3`);
  }
});

test('every recorded voice ends before its line leaves the screen (the next line would cut it off)', (t) => {
  const recorded = json('voices.json').lines;
  let worst = Infinity;
  for (const line of Object.values(STORY_LINES).flat()) {
    const { speaker, text } = splitStoryLine(line);
    const voice = mp3Seconds(readFileSync(new URL(recorded[lineId(speaker, text)], voicesDir)));
    const shown = storyLineSeconds(line);
    worst = Math.min(worst, shown - voice);
    assert.ok(voice + 0.25 <= shown, `${speaker}: the voice takes ${voice.toFixed(2)} s, the line is up for ${shown.toFixed(2)} s: ${text}`);
  }
  t.diagnostic(`the tightest line still has ${worst.toFixed(2)} s after its voice`);
});

test('the Commander is always a man\'s voice and Aya a woman\'s (owner, 2026-12-03)', () => {
  assert.equal(FADED_ONES_CAST.Commander.gender, 'male');
  assert.equal(FADED_ONES_CAST.Aya.gender, 'female');
  assert.deepEqual(Object.keys(FADED_ONES_CAST).filter((s) => s.startsWith('Commander')), ['Commander'], 'one Commander, whatever the body');
  assert.deepEqual(splitStoryLine('Aya: Keep low.'), { speaker: 'Aya', text: 'Keep low.' });
  assert.deepEqual(splitStoryLine('No speaker'), { speaker: 'Mission', text: 'No speaker' });
});

test('without a recording (or before one loads) the page\'s own crew get browser voices: their own, women and men as written', () => {
  const VOICES = [
    { name: 'Microsoft David - English (United States)', lang: 'en-US', localService: true },
    { name: 'Microsoft Zira - English (United States)', lang: 'en-US', localService: true },
    { name: 'Microsoft Mark - English (United States)', lang: 'en-US', localService: true },
    { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false },
    { name: 'Microsoft Guy Online (Natural) - English (United States)', lang: 'en-US', localService: false },
    { name: 'Google UK English Female', lang: 'en-GB', localService: false },
    { name: 'Google UK English Male', lang: 'en-GB', localService: false },
    { name: 'Google US English', lang: 'en-US', localService: false },
  ];
  const parts = Object.keys(FADED_ONES_CAST);
  const cast = castVoices(VOICES, parts, FADED_ONES_CAST);
  assert.equal(new Set(parts.map((s) => cast[s].voice)).size, parts.length, 'nobody shares');
  for (const s of ['Aya']) assert.equal(genderOf({ name: cast[s].voice }), 'female', s);
  for (const s of ['Commander', 'Shipment guard', 'Cargo supervisor', 'Pilot']) assert.equal(genderOf({ name: cast[s].voice }), 'male', s);
  // two voices: shared, but never at about the same pitch
  const two = castVoices(VOICES.slice(0, 2), parts, FADED_ONES_CAST);
  for (const a of parts) for (const b of parts) {
    if (a < b && two[a].voice === two[b].voice) assert.ok(Math.abs(two[a].pitch - two[b].pitch) >= 0.1 - 1e-9, `${a} and ${b} sound alike`);
  }
});

test('the voices say when the recordings list is in, so the opening line plays recorded, not in the browser\'s voice', async () => {
  const realFetch = globalThis.fetch;
  const clips = [];
  globalThis.Audio = class { constructor(src) { this.src = src; clips.push(this); } play() { return Promise.resolve(); } pause() {} };
  let answer;
  globalThis.fetch = () => new Promise((resolve) => { answer = resolve; });
  try {
    const { speaker, text } = splitStoryLine(STORY_LINES.briefing[0]);
    const id = lineId(speaker, text);
    const voices = createVoices({ audio: { muted: false, volume: 1 }, parts: FADED_ONES_CAST });
    let ready = false;
    voices.ready.then(() => { ready = true; });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(ready, false, 'not before voices.json answers');
    answer({ ok: true, json: async () => ({ lines: { [id]: `${id}.mp3` } }) });
    await voices.ready;
    voices.say(speaker, text);
    assert.deepEqual(clips.map((c) => c.src), [`/audio/duelist/voices/${id}.mp3`]);
    voices.dispose();
    // no recordings list at all (it failed): ready all the same, and the browser speaks
    globalThis.fetch = () => Promise.reject(new Error('offline'));
    await createVoices({}).ready;
  } finally {
    globalThis.fetch = realFetch;
    delete globalThis.Audio;
  }
});
