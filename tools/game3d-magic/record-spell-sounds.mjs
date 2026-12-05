// Records spell-specific sound effects for the Fallen Sky Arcana skills with ElevenLabs' sound-generation endpoint,
// the same way tools/duelist/record-ability-sounds.mjs made the Duelist effects. Optional: until these exist, the
// Skill Book viewer mixes the recordings already in the repo (public/game3d/audio and public/audio/duelist/sfx).
// Owner, 2026-12-04: no 8-bit, 32-bit or 64-bit sound, so every prompt asks for natural, cinematic sound.
// Each file is saved as public/audio/magic/sfx/<name>.mp3 (variants <name>-2.mp3 ...) and listed in sfx.json; a
// name matches a sound in src/components/game3d/skills/magic/vfx/spellAudio.mjs (`<sound>` or `<sound>_<element>`),
// and its recording then replaces that sound's mix. The prompts describe sounds in plain words, never another work's.
//
//   node --env-file=<a git-ignored .env file holding ELEVENLABS_API_KEY> tools/game3d-magic/record-spell-sounds.mjs
//     --dry          list what would be made and its rough length; nothing is sent
//     --only a,b     just these names     --force   make them again even if they exist
//
// The key is read from the environment and never printed.
/* global process, console, fetch, setTimeout, Buffer */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'audio', 'magic', 'sfx');
mkdirSync(folder, { recursive: true });

const REAL = 'realistic cinematic sound effect, natural recording, no music, no retro or chiptune sound';
// name: { text, seconds, variants, loop, gain, influence }
const FX = {
  // destruction
  thunder: { text: `a close lightning strike, a sharp electric crack then deep rolling thunder, ${REAL}`, seconds: 3, variants: 2, gain: 0.9 },
  zap: { text: `a short sharp electric arc snapping between two points, crackling, ${REAL}`, seconds: 0.6, variants: 3, gain: 0.6 },
  stream_fire: { text: `a steady jet of roaring fire pouring from a hand, crackling flames, ${REAL}`, seconds: 3, loop: true, gain: 0.7 },
  stream_frost: { text: `a steady blast of freezing wind with hissing frost and tiny ice crystals, ${REAL}`, seconds: 3, loop: true, gain: 0.7 },
  stream_shock: { text: `continuous buzzing electricity arcing from a hand, crackling sparks, ${REAL}`, seconds: 3, loop: true, gain: 0.6 },
  charge_fire: { text: `flames gathering and swirling in a palm, a rising crackle, ${REAL}`, seconds: 1.2, gain: 0.6 },
  charge_frost: { text: `ice forming in a palm, crackling frost and a cold rising shimmer, ${REAL}`, seconds: 1.2, gain: 0.6 },
  charge_shock: { text: `electricity building up in a hand, a rising crackling buzz, ${REAL}`, seconds: 1.2, gain: 0.6 },
  explosion_fire: { text: `a fireball exploding on impact, a roaring burst of flame and a deep boom, ${REAL}`, seconds: 2, variants: 2, gain: 0.9 },
  explosion_frost: { text: `a burst of ice shattering outward, a crystalline crack and a cold whoosh, ${REAL}`, seconds: 1.6, gain: 0.85 },
  explosion_shock: { text: `an electric blast, a loud crackling burst and a thump, ${REAL}`, seconds: 1.5, gain: 0.85 },
  impact_frost: { text: `an ice shard hitting a body, a sharp crack and a thud, ${REAL}`, seconds: 0.7, variants: 2, gain: 0.7 },
  nova_frost: { text: `a ring of frost bursting outward along the ground, ice cracking and a cold blast, ${REAL}`, seconds: 1.5, gain: 0.85 },
  ice: { text: `small ice crystals cracking and tinkling, ${REAL}`, seconds: 0.6, variants: 2, gain: 0.6 },
  beam: { text: `a focused beam of light humming and searing, ${REAL}`, seconds: 1.2, gain: 0.6 },
  // restoration and alteration
  heal: { text: `a warm healing spell, a soft breath of air and gentle shimmering chimes, ${REAL}`, seconds: 1.5, variants: 2, gain: 0.7 },
  chime: { text: `a protective ward forming, a clear bright ringing tone with a soft hum, ${REAL}`, seconds: 1.2, gain: 0.6 },
  rune: { text: `a glowing magic rune etched into stone, a low hum and a soft stone scrape, ${REAL}`, seconds: 1.5, gain: 0.6 },
  crystal: { text: `stone skin hardening, cracking rock and a deep grinding thud, ${REAL}`, seconds: 1, gain: 0.7 },
  // conjuration
  summon: { text: `a creature being summoned through a rift, a deep rising rumble and a rush of air, ${REAL}`, seconds: 2, gain: 0.8 },
  howl: { text: `a large wolf howling, long and echoing across hills at night, ${REAL}`, seconds: 2.5, variants: 2, gain: 0.8 },
  roar: { text: `a huge dragon roaring, deep, guttural and echoing, ${REAL}`, seconds: 2.5, gain: 0.9 },
  // illusion
  dread: { text: `a wave of fear, a low ominous swell with distant whispers, ${REAL}`, seconds: 2, gain: 0.7 },
  veil: { text: `someone fading into invisibility, a soft airy shimmer, ${REAL}`, seconds: 1.2, gain: 0.6 },
  mirror: { text: `mirror images splitting apart, a glassy shimmer and soft whooshes, ${REAL}`, seconds: 1.2, gain: 0.6 },
  glass: { text: `a mirror image shattering into glass shards, ${REAL}`, seconds: 1, gain: 0.7 },
  chains: { text: `heavy iron chains rattling and snapping tight around someone, ${REAL}`, seconds: 1.2, gain: 0.7 },
  // blood (vampire)
  drain: { text: `life being drained from a body, a low pulsing throb and a wet rushing whisper, ${REAL}`, seconds: 1.6, gain: 0.7 },
  swarm: { text: `a swarm of bats flapping past, leathery wings and high squeaks, ${REAL}`, seconds: 2.5, gain: 0.7 },
  bite: { text: `a vampire bite, a quick wet bite and a low sizzle, ${REAL}`, seconds: 0.6, gain: 0.7 },
  // time, space and wind
  time: { text: `time slowing down, a deep descending whoosh and a stretched echo, ${REAL}`, seconds: 2.5, gain: 0.7 },
  vortex: { text: `a swirling magical vortex pulling air inward, a deep rushing rumble, ${REAL}`, seconds: 3.5, gain: 0.8 },
  vacuum: { text: `air being sucked inward in a sudden implosion, ${REAL}`, seconds: 1, gain: 0.8 },
  wind: { text: `a howling whirlwind of air and debris spinning around a person, ${REAL}`, seconds: 3, loop: true, gain: 0.7 },
};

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
  for (let i = 0; i < (spec.variants || 1); i++) {
    if (!flag('force') && existsSync(join(folder, fileOf(name, i)))) continue;
    todo.push({ name, i, spec });
  }
}
const seconds = todo.reduce((n, t) => n + t.spec.seconds, 0);
console.log(`${todo.length} recordings to make (${seconds.toFixed(1)} s of sound)`);
const save = () => {
  const sounds = {};
  for (const [name, spec] of Object.entries(FX)) {
    const files = Array.from({ length: spec.variants || 1 }, (_, i) => fileOf(name, i)).filter((f) => existsSync(join(folder, f)));
    if (files.length) sounds[name] = { files, gain: spec.gain ?? 1, ...(spec.loop ? { loop: true } : {}) };
  }
  writeFileSync(listPath, `${JSON.stringify({ sounds }, null, 2)}\n`);
};
if (flag('dry')) { for (const t of todo) console.log(` ${fileOf(t.name, t.i)}: ${t.spec.text}`); process.exit(0); }
if (!process.env.ELEVENLABS_API_KEY) { console.error('ELEVENLABS_API_KEY is not set (run with --env-file)'); process.exit(1); }
const headers = { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function make({ name, i, spec }) {
  const url = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128';
  const body = { text: spec.text, duration_seconds: spec.seconds, prompt_influence: spec.influence ?? 0.45, ...(spec.loop ? { loop: true } : {}) };
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (r.ok) { writeFileSync(join(folder, fileOf(name, i)), Buffer.from(await r.arrayBuffer())); return true; }
    const text = (await r.text()).slice(0, 300);
    if (r.status === 422 && body.loop) { delete body.loop; continue; } // an older account without seamless loops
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
