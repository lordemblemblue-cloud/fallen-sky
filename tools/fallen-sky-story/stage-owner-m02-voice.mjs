// Owner-recorded M02 audio intake. Stages assets only; never changes the active manifest.
import { readFileSync, mkdirSync, existsSync, writeFileSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { THREADS_LINE_BY_ID } from '../../src/components/game3d/story/threads/threadsIntroScript.mjs';

const [source, cuePath, outPath] = process.argv.slice(2);
if (!source || !cuePath || !outPath) {
  throw new Error('Usage: node tools/fallen-sky-story/stage-owner-m02-voice.mjs <reviewed master> <reviewed cues.json> <new staging directory>');
}
const out = resolve(outPath);
if (existsSync(out)) throw new Error('Output directory already exists; use a new staging directory.');
function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new Error(command + ': ' + (result.error?.message || result.stderr));
  return result.stdout;
}
const duration = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', resolve(source)]).trim());
if (!Number.isFinite(duration) || duration <= 0) throw new Error('Invalid audio duration.');
const cues = JSON.parse(readFileSync(cuePath, 'utf8'));
if (!Array.isArray(cues) || !cues.length) throw new Error('A nonempty reviewed cue array is required.');
const ids = new Set();
let previousEnd = 0;
for (const cue of cues) {
  const line = THREADS_LINE_BY_ID[cue.id];
  if (!line || !/^m02_[a-z_]+$/.test(cue.id) || ids.has(cue.id) ||
      cue.text !== line.text || cue.speaker !== line.speaker || cue.reviewed !== true) {
    throw new Error('Unreviewed, duplicate, non-M02, or mismatched line: ' + cue.id);
  }
  if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < previousEnd ||
      cue.end <= cue.start || cue.end > duration) throw new Error('Invalid or overlapping cue: ' + cue.id);
  ids.add(cue.id);
  previousEnd = cue.end;
}
mkdirSync(dirname(out), { recursive: true });
const temp = mkdtempSync(join(dirname(out), '.m02-voice-'));
try {
  const patch = { lines: {} };
  for (const cue of cues) {
    const file = cue.id + '.owner.ogg';
    run('ffmpeg', ['-nostdin', '-v', 'error', '-i', resolve(source), '-ss', String(cue.start), '-t', String(cue.end - cue.start), '-map', '0:a:0', '-map_metadata', '-1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k', join(temp, file)]);
    patch.lines[cue.id] = [file];
  }
  writeFileSync(join(temp, 'voices.patch.json'), JSON.stringify(patch, null, 2) + '\n');
  renameSync(temp, out);
} catch (error) {
  rmSync(temp, { recursive: true, force: true });
  throw error;
}
console.log('Staged ' + ids.size + ' reviewed clips. No production manifest or runtime changed.');
