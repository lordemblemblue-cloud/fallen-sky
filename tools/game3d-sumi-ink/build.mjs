// Bakes the sumi-e ink textures for the weapon attacks with headless Blender (its own process, factory settings):
//   node tools/game3d-sumi-ink/build.mjs [--out public/game3d/vfx/sumi-ink] [--preview <dir>] [--seed 1128]
//                                        [--blender <blender.exe>]
// See tools/game3d-sumi-ink/bake_sumi_ink.py and docs/game3d/SUMI_INK_ATTACKS_20261128.md.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
};
const blender = opt('--blender', process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe');
const out = path.resolve(ROOT, opt('--out', 'public/game3d/vfx/sumi-ink'));
const preview = opt('--preview', null);
const seed = opt('--seed', '1128');
const script = path.join(ROOT, 'tools/game3d-sumi-ink/bake_sumi_ink.py');
const extra = ['--seed', seed, ...(preview ? ['--preview', path.resolve(ROOT, preview)] : [])];
const run = spawnSync(blender, ['-b', '--factory-startup', '--python', script, '--', out, ...extra],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const log = `${run.stdout || ''}${run.stderr || ''}`;
const done = log.split(/\r?\n/).find((line) => line.startsWith('SUMI_INK_DONE'));
if (run.status !== 0 || !done) {
  process.stderr.write(log.slice(-4000));
  process.exit(run.status || 1);
}
process.stdout.write(`${done}\n`);
