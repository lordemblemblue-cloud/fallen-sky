// Records the intro's dialogue (M01-M03) with ElevenLabs into public/audio/fallen-sky/story/.
// The lines come from src/components/game3d/story/threads/threadsIntroScript.mjs, copied from the owner's scripts.
//
//   node --env-file=<git-ignored .env holding ELEVENLABS_API_KEY> tools/fallen-sky-story/record-story-voices.mjs [--dry] [--only id,id] [--force]
//
// The Entity speaks with two layered voices (M03): it is recorded twice and the game plays both together.
/* global process, console, fetch, setTimeout, Buffer */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { THREADS_INTRO_LINES } from '../../src/components/game3d/story/threads/threadsIntroScript.mjs';

const folder = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'audio', 'fallen-sky', 'story');

// ElevenLabs premade voices.
export const STORY_CAST = {
  Hero: [{ voice: 'TX3LPaxmHKxFdv7VOQHJ', name: 'Liam' }], // the boy, fifteen: young, unforced
  Merchant: [{ voice: 'pqHfZKP75CvOlQylNhV4', name: 'Bill' }], // Aldren: an older trader, conversational and distracted
  Goddess: [{ voice: 'Xb7hH8MSUJpSbSDYk0k2', name: 'Alice' }], // strained but gentle, holding the fragment
  Entity: [ // "two layered voices, articulated slowly"
    { voice: '2EiwWnXFnvU5JabPnv8n', name: 'Clyde', settings: { stability: 0.35, similarity_boost: 0.75, speed: 0.8 } },
    { voice: 'pFZP5JQG7iQjIQuC4Bku', name: 'Lily', settings: { stability: 0.3, similarity_boost: 0.7, speed: 0.8 } },
  ],
};

export const storyVoiceFiles = (line) => (STORY_CAST[line.speaker] || []).map((_, i, all) => (all.length > 1 ? `${line.id}.${'ab'[i]}.mp3` : `${line.id}.mp3`));

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const flag = (name) => args.includes(`--${name}`);
  const option = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
  };
  const dry = flag('dry');
  const force = flag('force');
  const only = option('only', '') ? new Set(option('only', '').split(',')) : null;
  const model = option('model', 'eleven_v4');
  const format = option('format', 'mp3_44100_64');
  const kbps = Number(format.split('_')[2]) || 128;

  mkdirSync(folder, { recursive: true });
  const listPath = join(folder, 'voices.json');
  const recorded = existsSync(listPath) ? JSON.parse(readFileSync(listPath, 'utf8')).lines || {} : {};
  for (const l of THREADS_INTRO_LINES) if (!STORY_CAST[l.speaker]) throw new Error(`no ElevenLabs voice for ${l.speaker}`);
  const has = (l) => Array.isArray(recorded[l.id]) && recorded[l.id].every((f) => existsSync(join(folder, f)));
  const todo = THREADS_INTRO_LINES.filter((l) => (!only || only.has(l.id)) && (force || !has(l)));
  const characters = todo.reduce((n, l) => n + l.text.length * STORY_CAST[l.speaker].length, 0);
  console.log(`${todo.length} of ${THREADS_INTRO_LINES.length} lines to record: ${characters} characters with ${model} (${format})`);

  const save = () => {
    const list = Object.fromEntries(THREADS_INTRO_LINES.filter((l) => recorded[l.id]).map((l) => [l.id, recorded[l.id]]));
    writeFileSync(listPath, `${JSON.stringify({ lines: list }, null, 2)}\n`);
  };

  const speak = async (line, part) => {
    const body = { text: line.text, model_id: model, ...(part.settings ? { voice_settings: part.settings } : {}) };
    for (let attempt = 1; ; attempt++) {
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${part.voice}?output_format=${format}`, {
        method: 'POST',
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
        body: JSON.stringify(body),
      });
      if (r.ok) return { audio: Buffer.from(await r.arrayBuffer()), charged: Number(r.headers.get('x-character-count')) || null };
      const detail = (await r.text()).slice(0, 400);
      if ((r.status === 429 || r.status >= 500) && attempt < 4) { await new Promise((ok) => setTimeout(ok, 2000 * attempt)); continue; }
      throw new Error(`ElevenLabs answered ${r.status} for ${line.id}: ${detail}`);
    }
  };

  if (dry) {
    for (const l of todo) console.log(`  ${l.id} ${l.speaker} (${STORY_CAST[l.speaker].map((p) => p.name).join(' + ')}): ${l.text}`);
  } else if (!process.env.ELEVENLABS_API_KEY) {
    console.error('ELEVENLABS_API_KEY is not set: run with node --env-file=<a git-ignored .env file holding it>');
    process.exitCode = 1;
  } else {
    let charged = 0;
    for (const line of todo) {
      const files = storyVoiceFiles(line);
      const parts = STORY_CAST[line.speaker];
      for (let i = 0; i < parts.length; i++) {
        const { audio, charged: c } = await speak(line, parts[i]);
        writeFileSync(join(folder, files[i]), audio);
        charged += c ?? line.text.length;
        console.log(`  ${files[i]} ${line.speaker} (${parts[i].name}): ${(audio.length / 1024).toFixed(0)} KB, about ${((audio.length * 8) / (kbps * 1000)).toFixed(1)} s`);
      }
      recorded[line.id] = files;
      save(); // after every line, so a stopped run keeps what it made
    }
    if (todo.length === 0) save();
    console.log(`done: ${todo.length} recorded, about ${charged} characters charged; ${THREADS_INTRO_LINES.filter(has).length} of ${THREADS_INTRO_LINES.length} lines have a recording`);
  }
}
