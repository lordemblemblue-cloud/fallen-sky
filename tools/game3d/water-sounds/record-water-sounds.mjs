// Records the Game 3D water sounds with ElevenLabs' sound-generation endpoint (owner, 2026-12-06: the water "doesn't
// have any sound when you swim in it, or if you walk on it with your feet ... Use no 8-bit sounds, no 32-bit sounds.
// Use 11 labs"). Same recipe as tools/duelist/record-ability-sounds.mjs and tools/game3d-magic/record-spell-sounds.mjs:
// natural recordings described in plain words, the newest sound model, several variants of each short sound so steps
// and strokes never repeat the same file.
//
// Each file is saved as public/game3d/audio/water/<name>.mp3 (variants <name>-2.mp3 ...) and listed in water.json,
// which audio/waterSounds.mjs reads: a key there (water_step, water_swim_stroke, ...) plays its recordings.
//
//   node --env-file=<a git-ignored .env file holding ELEVENLABS_API_KEY> tools/game3d/water-sounds/record-water-sounds.mjs
//     --dry          list what would be made and its length; nothing is sent
//     --only a,b     just these names     --force   make them again even if they exist
// Or from GitHub: Actions → "Game 3D record water sounds (ElevenLabs)" with the ELEVENLABS_API_KEY repository secret.
//
// The key is read from the environment and never printed.
/* global process, console, fetch, setTimeout, Buffer */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WATER_SOUND_FOLDER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'public', 'game3d', 'audio', 'water');
const REAL = 'realistic natural field recording, close perspective, no music, no voice, no retro or chiptune sound';
const fx = (text, seconds, extra = {}) => ({ text: `${text}, ${REAL}`, seconds, ...extra });

// name -> { text, seconds, variants, loop, gain, influence }. The names are the keys audio/waterSounds.mjs plays.
export const WATER_FX = {
  // walking and running through shallow water: one footfall each
  water_step: fx('a single bare foot stepping into ankle-deep water in a calm lake shallows, a soft wet splash and a little slosh', 0.6, { variants: 5, influence: 0.6, gain: 0.75 }),
  water_step_deep: fx('a single heavy step wading through knee-deep river water, water pushed aside with a deep slosh and splash', 0.8, { variants: 4, influence: 0.6, gain: 0.8 }),
  water_step_run: fx('a single fast running footstep splashing through shallow water, a sharp spray of water', 0.5, { variants: 4, influence: 0.6, gain: 0.8 }),
  // swimming
  water_swim_stroke: fx('one swimming arm stroke in a lake, a hand cutting into the water and pulling through it, a gentle splash and swirl', 1.1, { variants: 5, influence: 0.55, gain: 0.7 }),
  water_swim_kick: fx('legs kicking at the surface while swimming, a short burst of churning splashes', 0.8, { variants: 3, influence: 0.55, gain: 0.55 }),
  water_tread: fx('a person treading water in a quiet lake, soft lapping and small swirls around the body, seamless', 4, { loop: true, influence: 0.5, gain: 0.45 }),
  water_underwater: fx('the muffled sound of being underwater in a lake, a low hollow rumble with faint bubbles, seamless', 4, { loop: true, influence: 0.5, gain: 0.55 }),
  // getting in and out
  water_enter: fx('a person jumping feet first into a lake, a big deep splash and water falling back', 1.4, { variants: 3, influence: 0.55, gain: 0.9 }),
  water_enter_soft: fx('a person wading into a lake and starting to swim, a gentle splash and swirl of water', 1.2, { variants: 2, influence: 0.55, gain: 0.7 }),
  water_exit: fx('a person climbing out of a lake onto the shore, water pouring and dripping off their body and clothes', 1.6, { variants: 2, influence: 0.55, gain: 0.7 }),
  water_surface: fx('a swimmer surfacing from underwater, a splash and a quick sharp breath of air', 1, { variants: 2, influence: 0.55, gain: 0.75 }),
  water_dive: fx('a swimmer diving under the surface, a short gulping splash and rushing bubbles', 1, { variants: 2, influence: 0.55, gain: 0.7 }),
  water_land: fx('a person landing hard on their feet in shallow water from a jump, a heavy slap and a spray of water', 0.8, { variants: 2, influence: 0.55, gain: 0.85 }),
};

if (import.meta.url === `file://${process.argv[1]}`) await main();

async function main() {
  mkdirSync(WATER_SOUND_FOLDER, { recursive: true });
  const args = process.argv.slice(2);
  const flag = (name) => args.includes(`--${name}`);
  const option = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : ''; };
  const only = option('only') ? new Set(option('only').split(',')) : null;
  const listPath = join(WATER_SOUND_FOLDER, 'water.json');
  const fileOf = (name, i) => `${name}${i ? `-${i + 1}` : ''}.mp3`;
  const todo = [];
  for (const [name, spec] of Object.entries(WATER_FX)) {
    if (only && !only.has(name)) continue;
    for (let i = 0; i < (spec.variants || 1); i++) {
      if (!flag('force') && existsSync(join(WATER_SOUND_FOLDER, fileOf(name, i)))) continue;
      todo.push({ name, i, spec });
    }
  }
  console.log(`${todo.length} recordings to make (${todo.reduce((n, t) => n + t.spec.seconds, 0).toFixed(1)} s of sound)`);
  const save = () => {
    const sounds = {};
    for (const [name, spec] of Object.entries(WATER_FX)) {
      const files = Array.from({ length: spec.variants || 1 }, (_, i) => fileOf(name, i)).filter((f) => existsSync(join(WATER_SOUND_FOLDER, f)));
      if (files.length) sounds[name] = { files, gain: spec.gain ?? 1, ...(spec.loop ? { loop: true } : {}) };
    }
    writeFileSync(listPath, `${JSON.stringify({ source: 'ElevenLabs sound generation (tools/game3d/water-sounds/record-water-sounds.mjs)', sounds }, null, 2)}\n`);
  };
  if (flag('dry')) { for (const t of todo) console.log(` ${fileOf(t.name, t.i)} (${t.spec.seconds} s): ${t.spec.text}`); return; }
  if (!process.env.ELEVENLABS_API_KEY) { console.error('ELEVENLABS_API_KEY is not set (run with --env-file, or the GitHub workflow)'); process.exit(1); }
  const headers = { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let model = 'eleven_text_to_sound_v3', format = 'mp3_44100_192';
  async function make({ name, i, spec }) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const body = { text: spec.text, model_id: model, duration_seconds: spec.seconds, prompt_influence: spec.influence ?? 0.5, ...(spec.loop ? { loop: true } : {}) };
      const r = await fetch(`https://api.elevenlabs.io/v1/sound-generation?output_format=${format}`, { method: 'POST', headers, body: JSON.stringify(body) });
      if (r.ok) { writeFileSync(join(WATER_SOUND_FOLDER, fileOf(name, i)), Buffer.from(await r.arrayBuffer())); return true; }
      const text = (await r.text()).slice(0, 300);
      if ((r.status === 401 || r.status === 403 || r.status === 422) && format !== 'mp3_44100_128' && /format|tier|subscription|plan/i.test(text)) { format = 'mp3_44100_128'; continue; }
      if ((r.status === 400 || r.status === 422) && model !== 'eleven_text_to_sound_v2' && /model/i.test(text)) { model = 'eleven_text_to_sound_v2'; continue; }
      if (r.status === 422 && body.loop) { spec = { ...spec, loop: false }; continue; }
      if (r.status === 429 || r.status >= 500) { await wait(2000 * (attempt + 1)); continue; }
      console.error(`${fileOf(name, i)}: ${r.status} ${text}`);
      return false;
    }
    return false;
  }
  let made = 0;
  for (const t of todo) if (await make(t)) { made++; console.log(` made ${fileOf(t.name, t.i)}`); save(); }
  save();
  console.log(`${made} of ${todo.length} made; ${Object.keys(JSON.parse(readFileSync(listPath, 'utf8')).sounds).length} sounds listed in water.json`);
  if (made < todo.length) process.exitCode = 2;
}
