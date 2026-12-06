// Records Duelist Adventure's sound effects and taunt lines with ElevenLabs (owner, 2026-11-22: "I want you to use
// 11 Labs to like generate voice and maybe sound effects as well for their abilities"; the warrior's Rage "starts
// screaming ... then he starts breathing really hard"). Effects come from the sound-generation endpoint, taunts from
// text-to-speech (the premade voices the comms already use). Each is saved as public/audio/duelist/sfx/<name>.mp3
// (variants <name>-2.mp3 ...) and listed in sfx.json, where client/audio.mjs finds it: a recording plays instead of
// nothing else: the game synthesizes no sound (owner, 2026-12-05), so a sound not recorded yet is silent. The prompts
// describe sounds in plain words, never another work's.
//
//   node --env-file=<a git-ignored .env file holding ELEVENLABS_API_KEY> tools/duelist/record-ability-sounds.mjs
//     --dry          list what would be made and its rough cost; nothing is sent
//     --only a,b     just these names     --force   make them again even if they exist
//     --effects      sound effects only (not the spoken taunts)
//
// In GitHub Actions: .github/workflows/duelist-record-sounds.yml runs this with the ELEVENLABS_API_KEY repository secret
// and opens a pull request with the recordings.
//
// The key is read from the environment and never printed.
/* global process, console, fetch, setTimeout, Buffer */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'audio', 'duelist', 'sfx');
mkdirSync(folder, { recursive: true });

// name: { text, seconds, variants, loop, gain, influence } for an effect; { say, voice, gain } for a spoken line.
// Owner, 2026-12-05: no 8-bit or synthesized sounds anywhere in Duelist Adventure; every sound is a full recording. Every
// prompt asks for a real, full-bodied, cinematic sound (the game no longer synthesizes any fallback), and every sound
// the game plays is listed here: the blades and bodies, the classes' abilities, the match and story cues, the held
// Telekinesis hum and the Conduit's footsteps, jump pads and machine hums.
const REAL = 'high fidelity cinematic sound effect, realistic, rich and full-bodied, no retro or electronic bleeps';
// music: a sting that is meant to be musical (victory, loss); every other sound asks for no music
const fx = (text, seconds, { music = false, ...more } = {}) => ({ text: `${text}; ${REAL}${music ? '' : ', no music'}`, seconds, ...more });
const FX = {
  // ---- the blades and the body
  swing: fx('a fast crystal energy sword swung through the air, a humming blade whoosh with a bright shimmering edge', 0.6, { variants: 3, gain: 0.7 }),
  swingHeavy: fx('a heavy crystal energy greatsword swung hard, a deep powerful humming whoosh with weight behind it', 0.8, { variants: 2, gain: 0.8 }),
  hitBody: fx('an energy blade striking a body in light armor, a sizzling cut over a dull heavy thud', 0.5, { variants: 3, gain: 0.8 }),
  hitVeil: fx('an energy shield absorbing a sword strike, a glassy crystalline impact with a short resonant ring', 0.6, { variants: 2, gain: 0.7 }),
  hitShield: fx('a hexagonal energy barrier taking a hit, a bright ringing impact and a crackle of energy', 0.5, { variants: 2, gain: 0.6 }),
  block: fx('two energy blades clashing and locking, a crackling electric metal clang with sparks', 0.6, { variants: 3, gain: 0.8 }),
  parry: fx('a perfectly timed energy blade parry, a ringing crystalline clash, sparks bursting, a deep thump', 0.8, { variants: 2, gain: 0.9 }),
  push: fx('a telekinetic force blast, air folding inward then a deep concussive shockwave rushing outward', 1.0, { variants: 2, gain: 0.9 }),
  pull: fx('a telekinetic pull, air rushing back inward into an open hand, a deep rising suction whoosh', 1.0, { gain: 0.85 }),
  gripStart: fx('a telekinetic grip seizing a body, a low surge of force and a tight resonant hum locking on', 0.9, { gain: 0.85 }),
  gripHum: fx('a held telekinetic force field, a steady deep resonant hum with a slow wavering shimmer, seamless', 4, { loop: true, gain: 0.5 }),
  throw: fx('a violent telekinetic throw, a heavy whoosh as a body is hurled away and slams into the distance', 1.0, { gain: 0.9 }),
  breach: fx('space itself cracking open, a sharp glassy split followed by a deep falling resonant ring', 1.2, { gain: 0.85 }),
  resist: fx('a burst of energy breaking free from a telekinetic hold, a powerful outward whoosh and a rising shimmer', 1.0, { gain: 0.85 }),
  dash: fx('a quick energy dash, a short sharp burst whoosh with a bright trailing shimmer', 0.5, { gain: 0.7 }),
  roll: fx('a fast tumble roll across a stone floor, a cloth and leather swish and a firm body thump', 0.8, { influence: 0.65, gain: 0.8 }),
  knockdown: fx('a body in light armor slamming hard onto a stone floor, a heavy thud and armor rattle', 0.8, { gain: 0.8 }),
  pushSlide: fx('a body skidding backwards across a stone floor, boots and armor scraping and sliding to a stop', 1.0, { gain: 0.75 }),
  collapse: fx('an energy shield shattering, crystal glass exploding into many bright pieces, a hollow deep drop', 1.2, { gain: 0.8 }),
  defeat: fx('a fighter falling defeated, energy dissipating in a deep fading hum and a final body drop', 1.5, { gain: 0.7 }),
  // ---- the classes' abilities
  rageRoar_m: fx('a deep male warrior roaring in fury, a primal battle scream', 2.0, { influence: 0.6, gain: 1 }),
  rageRoar_f: fx('a female warrior screaming a fierce furious battle cry', 2.0, { influence: 0.6, gain: 1 }),
  rageBreath_m: fx('heavy aggressive panting breathing of an enraged man, steady and fierce, seamless', 4, { loop: true, influence: 0.6, gain: 0.55 }),
  rageBreath_f: fx('heavy aggressive panting breathing of an enraged woman, steady and fierce, seamless', 4, { loop: true, influence: 0.6, gain: 1.2 }),
  fireIgnite: fx('fire igniting around a body in a sudden roaring burst, flames whooshing up', 1.5, { gain: 0.9 }),
  fireLoop: fx('crackling roaring flames burning steadily around a body, seamless', 4, { loop: true, gain: 0.35 }),
  leapWhoosh: fx('a powerful leap high into the air, a rising heavy whoosh of wind', 0.7, { gain: 0.8 }),
  groundSlam: fx('a massive ground slam, stone cracking apart and a booming shockwave with falling debris', 1.5, { gain: 1 }),
  repulseSlam: fx('a ground pound shockwave, a deep boom rolling outward with rumbling debris', 1.5, { gain: 1 }),
  mend: fx('a gentle magical healing, a warm shimmering sparkle rising and settling', 1.5, { gain: 0.7 }),
  sanctuary: fx('a soft magical healing mist spreading across the ground, an airy whoosh with bright glassy shimmers', 3, { gain: 0.8 }),
  levitate: fx('an ethereal rising telekinetic hum, a body lifted off the ground by unseen force', 2, { gain: 0.8 }),
  dominate: fx('an eerie psychic mind pulse, a whispering echo and a low hypnotic throb', 2, { gain: 0.8 }),
  dominanceBreak: fx('a psychic link shattering, a glassy crack and a release of air', 1, { gain: 0.8 }),
  cloak: fx('a shimmering invisibility fade, a soft magical vanish with a breathy shimmer', 1.2, { gain: 0.7 }),
  blink: fx('a dark teleport, a shadowy whoosh vanishing and a soft thump reappearing', 1, { gain: 0.85 }),
  executionPull: fx('a powerful telekinetic grip dragging a body forward, a rising rush of force', 1, { gain: 0.9 }),
  executionStab: fx('an energy blade stabbing through armor, a deep impact and a sizzling burn', 1, { gain: 1 }),
  shove: fx('a telekinetic shove, a heavy push of air and a body stumbling back', 0.8, { gain: 0.9 }),
  airDash: fx('a very fast dash through the air, a sharp energy burst whoosh', 0.5, { gain: 0.75 }),
  airJump: fx('a jump pushing off thin air, a soft concussive burst of wind', 0.5, { gain: 0.7 }),
  counter: fx('an energy blade riposte, a sharp parry clang and a quick slicing cut', 0.8, { gain: 0.9 }),
  quickstep: fx('a burst of speed, a whoosh with a rising energy shimmer', 0.8, { gain: 0.7 }),
  empower: fx('an energy weapon powering up, a charged rising resonant hum', 1, { gain: 0.7 }),
  bladeThrow: fx('a spinning energy blade thrown through the air, a rotating humming whoosh', 1, { gain: 0.8 }),
  // ---- the match and the story missions
  victory: fx('a triumphant victory moment in an arena, a big orchestral brass and choir swell with a cymbal hit', 3, { music: true, influence: 0.55, gain: 0.8 }),
  loss: fx('a somber defeat moment in an arena, a low mournful orchestral swell fading out', 3, { music: true, influence: 0.55, gain: 0.7 }),
  shot: fx('a crystal energy sidearm firing a round, a hard sharp crack, a glassy ring and a short thump', 0.6, { variants: 2, gain: 0.8 }),
  objective: fx('a mission objective completed, a clean bright metallic accent with a soft resonant tail', 1.2, { gain: 0.6 }),
  comms: fx('a military radio channel opening, a short burst of static and a soft click', 0.6, { gain: 0.5 }),
  interact: fx('a hand activating a holographic control panel, a soft tactile click and a gentle electronic shimmer', 0.6, { gain: 0.6 }),
  door: fx('a heavy metal blast door grinding open on rails and locking into place with a deep clunk', 1.5, { gain: 0.8 }),
  bell: fx('a large bronze warning bell struck once, a deep strike and a long ringing decay', 3, { gain: 0.8 }),
  alarm: fx('a facility klaxon alarm blaring three times, an urgent rising horn echoing in a hall', 2.5, { gain: 0.6 }),
  // ---- the Conduit map (client/maps/conduitAudioBank.mjs)
  conduitStepConcrete: fx('a single boot footstep on a concrete floor, a firm heel and sole', 0.5, { variants: 4, influence: 0.6, gain: 0.7 }),
  conduitStepMetal: fx('a single boot footstep on a metal grate walkway, a ringing hollow clank', 0.5, { variants: 4, influence: 0.6, gain: 0.7 }),
  conduitPad: fx('a jump pad launching a person upward, a deep pneumatic thump and a rising whoosh of air', 0.8, { gain: 0.8 }),
  conduitReactor: fx('a huge energy reactor humming deep inside a facility, a steady low throbbing drone, seamless', 6, { loop: true, gain: 0.6 }),
  conduitUndercroft: fx('a cavernous underground machine hall, a low distant rumble with faint drips and air movement, seamless', 6, { loop: true, gain: 0.6 }),
  conduitFan: fx('a large industrial ventilation fan spinning steadily, a whooshing rhythmic hum, seamless', 4, { loop: true, gain: 0.6 }),
};
// the taunts (T): one line per class, in a man's and a woman's voice (the body decides which plays)
const TAUNTS = {
  warrior: { say: 'Is that all you have got?', m: 'N2lVS1w4EtoT3dr4eOWO', f: 'XrExE9yKIg1WjnnlVkGX' },
  duelist: { say: 'Too slow.', m: 'JBFqnCBsd6RMkjVDRZzb', f: 'pFZP5JQG7iQjIQuC4Bku' },
  assassin: { say: 'You never saw me coming.', m: 'SOYHLrjzK2X1ezoPC6cr', f: 'EXAVITQu4vr4xnSDxMaL' },
  healer: { say: 'I will still be standing.', m: 'pNInz6obpgDQGcFmaJgB', f: 'SAz9YHcvj6GT2YYXdXww' },
};
for (const [cls, t] of Object.entries(TAUNTS)) for (const g of ['m', 'f']) FX[`taunt_${cls}_${g}`] = { say: t.say, voice: t[g], gain: 1 };

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};
const only = option('only', '') ? new Set(option('only', '').split(',')) : null;
const listPath = join(folder, 'sfx.json');
const fileOf = (name, i) => `${name}${i ? `-${i + 1}` : ''}.mp3`;
const todo = [];
for (const [name, spec] of Object.entries(FX)) {
  if (only && !only.has(name)) continue;
  if (flag('effects') && spec.say) continue;
  for (let i = 0; i < (spec.variants || 1); i++) {
    if (!flag('force') && existsSync(join(folder, fileOf(name, i)))) continue;
    todo.push({ name, i, spec });
  }
}
const seconds = todo.filter((t) => !t.spec.say).reduce((n, t) => n + t.spec.seconds, 0);
const characters = todo.filter((t) => t.spec.say).reduce((n, t) => n + t.spec.say.length, 0);
console.log(`${todo.length} recordings to make: ${todo.filter((t) => !t.spec.say).length} effects (${seconds.toFixed(1)} s of sound) and ` +
  `${todo.filter((t) => t.spec.say).length} spoken lines (${characters} characters)`);
const save = () => {
  const sounds = {};
  for (const [name, spec] of Object.entries(FX)) {
    const files = Array.from({ length: spec.variants || 1 }, (_, i) => fileOf(name, i)).filter((f) => existsSync(join(folder, f)));
    if (files.length) sounds[name] = { files, gain: spec.gain ?? 1, ...(spec.loop ? { loop: true } : {}) };
  }
  writeFileSync(listPath, `${JSON.stringify({ sounds }, null, 2)}\n`);
};
if (flag('dry')) { for (const t of todo) console.log(` ${fileOf(t.name, t.i)}: ${t.spec.say || t.spec.text}`); process.exit(0); }
if (!process.env.ELEVENLABS_API_KEY) { console.error('ELEVENLABS_API_KEY is not set (run with --env-file)'); process.exit(1); }
const headers = { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// the newest sound model and 192 kbps where the account allows them; on a refusal, the older model and 128 kbps
let soundModel = 'eleven_text_to_sound_v3';
let format = 'mp3_44100_192';
async function make({ name, i, spec }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const url = spec.say
      ? `https://api.elevenlabs.io/v1/text-to-speech/${spec.voice}?output_format=${format}`
      : `https://api.elevenlabs.io/v1/sound-generation?output_format=${format}`;
    const body = spec.say
      ? { text: spec.say, model_id: 'eleven_v4' }
      : { text: spec.text, model_id: soundModel, duration_seconds: spec.seconds, prompt_influence: spec.influence ?? 0.45,
        ...(spec.loop ? { loop: true } : {}) };
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (r.ok) { writeFileSync(join(folder, fileOf(name, i)), Buffer.from(await r.arrayBuffer())); return true; }
    const text = (await r.text()).slice(0, 300);
    if ((r.status === 401 || r.status === 403 || r.status === 422) && format !== 'mp3_44100_128' && /format|tier|subscription|plan/i.test(text)) {
      format = 'mp3_44100_128'; console.log(' 192 kbps not on this plan: 128 kbps from here on'); continue;
    }
    if ((r.status === 400 || r.status === 422) && !spec.say && soundModel !== 'eleven_text_to_sound_v2' && /model/i.test(text)) {
      soundModel = 'eleven_text_to_sound_v2'; console.log(' sound model v3 refused: v2 from here on'); continue;
    }
    // an older account without seamless loops: ask again without it
    if (r.status === 422 && body.loop) { spec = { ...spec, loop: false }; continue; }
    if (r.status === 429 || r.status >= 500) { await wait(2000 * (attempt + 1)); continue; }
    console.error(`${fileOf(name, i)}: ${r.status} ${text}`);
    return false;
  }
  return false;
}
let made = 0;
for (const t of todo) {
  if (await make(t)) { made++; console.log(` made ${fileOf(t.name, t.i)}`); save(); }
}
save();
console.log(`${made} of ${todo.length} made; ${Object.keys(JSON.parse(readFileSync(listPath, 'utf8')).sounds).length} sounds listed in sfx.json`);
if (made < todo.length) process.exitCode = 2;
