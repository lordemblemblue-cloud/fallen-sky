// The attack ink's Blender-made atlases: the manifest records their source and matches the files and the layout the
// shaders read (tools/game3d-sumi-ink/bake_sumi_ink.py, docs/game3d/SUMI_INK_ATTACKS_20261128.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { SUMI_INK_ATLAS, SUMI_INK_ASSET_BASE, splashCellUv } from '../src/components/game3d/vfx/sumiInk/sumiInkAtlas.mjs';

const DIR = `public${SUMI_INK_ASSET_BASE}`;
const manifest = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8'));
const pngSize = (file) => {
  const b = readFileSync(file);
  assert.equal(b.toString('latin1', 1, 4), 'PNG', `${file} is a PNG`);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), colorType: b[25] };
};

test('the manifest names its source: the bake script, Blender, the seed', () => {
  assert.equal(manifest.id, 'sumi-ink-attacks');
  assert.equal(manifest.source.script, 'tools/game3d-sumi-ink/bake_sumi_ink.py');
  assert.ok(existsSync(manifest.source.script));
  assert.match(manifest.source.blender, /^\d+\.\d+/);
  assert.ok(Number.isInteger(manifest.source.seed));
  assert.equal(manifest.doc, 'docs/game3d/SUMI_INK_ATTACKS_20261128.md');
});

test('the files are the ones the manifest describes (size, RGBA, sha256)', () => {
  for (const key of ['splash', 'brush']) {
    const entry = manifest.textures[key];
    const file = `${DIR}${entry.file}`;
    assert.equal(entry.file, SUMI_INK_ATLAS[key].file);
    const { width, height, colorType } = pngSize(file);
    assert.deepEqual([width, height], [entry.width, entry.height], key);
    assert.equal(colorType, 6, `${key}: RGBA`);
    assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), entry.sha256, `${key}: sha256`);
  }
});

test('the shaders\' layout is the bake\'s layout', () => {
  const splash = manifest.textures.splash;
  assert.deepEqual(splash.grid, [SUMI_INK_ATLAS.splash.grid, SUMI_INK_ATLAS.splash.grid]);
  assert.equal(splash.clips.splash.firstCell, SUMI_INK_ATLAS.splash.splash.firstCell);
  assert.equal(splash.clips.splash.frames, SUMI_INK_ATLAS.splash.splash.frames);
  assert.equal(splash.clips.flick.firstCell, SUMI_INK_ATLAS.splash.flick.firstCell);
  assert.equal(splash.clips.flick.frames, SUMI_INK_ATLAS.splash.flick.frames);
  assert.ok(Math.abs(splash.clips.flick.origin[0] - SUMI_INK_ATLAS.splash.flick.originU) < 1e-3, 'the flick leaves from the same point');
  assert.equal(splash.clips.drops.firstCell, SUMI_INK_ATLAS.splash.drops.round);
  assert.deepEqual(splash.clips.drops.cells, ['round', 'streak', 'splatter', 'specks']);
  assert.equal(SUMI_INK_ATLAS.splash.drops.specks, splash.clips.drops.firstCell + 3);
  assert.equal(manifest.textures.brush.strokes, SUMI_INK_ATLAS.brush.strokes);
  assert.equal(manifest.textures.brush.height / manifest.textures.brush.strokes, 128);
  // cell 0 is the top-left cell (uv origin bottom left), cell 15 the bottom-right one
  assert.deepEqual(splashCellUv(0, [0, 0]), [0, 0.75]);
  assert.deepEqual(splashCellUv(15, [1, 1]), [1, 0.25]);
  assert.deepEqual(splashCellUv(9, [0.5, 0.5]), [0.375, 0.375]);
});

test('ink is where the layout says: splash frames grow, flicks start at their origin, strokes fill their rows', async () => {
  const { default: sharp } = await import('sharp');
  const read = async (file) => {
    const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
    return { data, info, at: (x, y, c) => data[(y * info.width + x) * info.channels + c] };
  };
  const splash = await read(`${DIR}${SUMI_INK_ATLAS.splash.file}`);
  const cell = 256;
  // coverage (alpha) per cell, image rows from the top: cell c is at column c % 4, row floor(c / 4)
  const coverage = (c) => {
    let sum = 0;
    const x0 = (c % 4) * cell; const y0 = Math.floor(c / 4) * cell;
    for (let y = y0; y < y0 + cell; y += 2) for (let x = x0; x < x0 + cell; x += 2) sum += splash.at(x, y, 3);
    return sum / ((cell / 2) * (cell / 2) * 255);
  };
  const frames = [0, 1, 2, 3, 4, 5, 6, 7].map(coverage);
  assert.ok(frames[0] > 0.004, 'the first frame already has ink');
  assert.ok(frames[7] > frames[0] * 2, `the splash grows (${frames[0].toFixed(3)} -> ${frames[7].toFixed(3)})`);
  for (let i = 1; i < 8; i++) assert.ok(frames[i] >= frames[i - 1] * 0.9, `frame ${i} keeps what was laid down`);
  // a cell's border stays bare (mipmaps, linear filtering): nothing within 2 px of its edge
  for (let c = 0; c < 16; c++) {
    const x0 = (c % 4) * cell; const y0 = Math.floor(c / 4) * cell;
    let edge = 0;
    for (let i = 0; i < cell; i++) edge = Math.max(edge, splash.at(x0 + i, y0, 3), splash.at(x0 + i, y0 + cell - 1, 3),
      splash.at(x0, y0 + i, 3), splash.at(x0 + cell - 1, y0 + i, 3));
    assert.ok(edge < 8, `cell ${c}: bare edge (${edge})`);
  }
  // the flick's first frame: its ink at the origin side of the cell (left), thrown towards +x
  const flick = SUMI_INK_ATLAS.splash.flick.firstCell + SUMI_INK_ATLAS.splash.flick.frames - 1;
  let left = 0; let right = 0;
  const fx0 = (flick % 4) * cell; const fy0 = Math.floor(flick / 4) * cell;
  for (let y = fy0; y < fy0 + cell; y++) for (let x = fx0; x < fx0 + cell; x++) {
    if (x - fx0 < cell * SUMI_INK_ATLAS.splash.flick.originU + 8) left += splash.at(x, y, 3); else right += splash.at(x, y, 3);
  }
  assert.ok(left > 0 && right > left, 'the flick starts at its origin and flies along +x');
  // the strokes: each row carries ink across most of its length, its body black (deep) in the middle
  const brush = await read(`${DIR}${SUMI_INK_ATLAS.brush.file}`);
  for (let s = 0; s < SUMI_INK_ATLAS.brush.strokes; s++) {
    let inked = 0; let deep = 0;
    for (let x = 0; x < brush.info.width; x += 4) {
      let column = 0;
      for (let y = s * 128; y < (s + 1) * 128; y++) { column = Math.max(column, brush.at(x, y, 3)); deep = Math.max(deep, brush.at(x, y, 0)); }
      if (column > 64) inked++;
    }
    assert.ok(inked / (brush.info.width / 4) > 0.8, `stroke ${s} spans its row (${inked})`);
    assert.ok(deep > 200, `stroke ${s} has deep ink`);
  }
});
