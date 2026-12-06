// Install the owner-provided, separately reviewed ElevenLabs clips, not the superseded Suno master.
/* global process */
import { readFileSync, existsSync, writeFileSync, copyFileSync, renameSync, unlinkSync, constants } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { M02_OWNER_LINES } from '../../src/components/game3d/story/threads/m02OwnerVoice.mjs';

const [pack, approval] = process.argv.slice(2);
if (!pack || approval !== '--reviewed') {
  throw new Error('Usage from repository root: node tools/fallen-sky-story/stage-owner-m02-voice.mjs <extracted-pack> --reviewed (only after listening to all clips and checking exact subtitles)');
}
const input = resolve(pack);
const target = resolve('public/audio/fallen-sky/story');
const manifestPath = join(target, 'voices.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (!manifest.lines || Array.isArray(manifest.lines)) throw new Error('Invalid voice manifest.');
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
for (const line of M02_OWNER_LINES) {
  const src = join(input, line.file);
  const dest = join(target, line.file);
  if (digest(src) !== line.sha256) throw new Error('Wrong recording: ' + line.file);
  if (existsSync(dest) && digest(dest) !== line.sha256) throw new Error('Refusing to overwrite ' + dest);
}
const copied = [];
const temp = manifestPath + '.m02-owner.tmp';
if (existsSync(temp)) throw new Error('Resolve existing temporary manifest first.');
try {
  for (const line of M02_OWNER_LINES) {
    const dest = join(target, line.file);
    if (!existsSync(dest)) {
      copyFileSync(join(input, line.file), dest, constants.COPYFILE_EXCL);
      copied.push(dest);
    }
    manifest.lines[line.id] = [line.file];
  }
  writeFileSync(temp, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  renameSync(temp, manifestPath);
} catch (error) {
  if (existsSync(temp)) unlinkSync(temp);
  for (const path of copied) unlinkSync(path);
  throw error;
}
console.log('Installed eight verified-by-hash M02 clips; commit the clips and voice manifest together after in-game QA.');
