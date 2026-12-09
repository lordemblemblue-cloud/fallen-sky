import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrismaticTitleSvg, getPrismaticTitleImage } from '../src/components/game3d/progression/prismaticTitleEmblems.mjs';

test('all four approved paths contain twelve distinct transparent SVGs', () => {
  const seen = new Set();
  for (const path of ['strength', 'vitality', 'dexterity', 'spirit']) {
    for (let rank = 1; rank <= 12; rank++) {
      const svg = buildPrismaticTitleSvg(path, rank);
      assert.match(svg, /^<svg /);
      assert.ok(svg.includes('>' + rank + '</text>'));
      assert.ok(!svg.includes('NaN'));
      assert.equal(svg.includes('filter="url(#ink)"'), rank >= 10);
      const image = getPrismaticTitleImage(path, rank);
      assert.equal(image, 'data:image/svg+xml,' + encodeURIComponent(svg));
      assert.equal(getPrismaticTitleImage(path, rank), image);
      seen.add(svg);
    }
  }
  assert.equal(seen.size, 48);
});

test('unapproved paths and ranks are not silently relabeled', () => {
  for (const [path, rank] of [['strength', 0], ['strength', 13], ['strength', 14], ['strength', 15], ['harmony', 12], ['spirit', 1.5], ['strength', '12'], ['unknown', 1]]) {
    assert.equal(buildPrismaticTitleSvg(path, rank), null);
    assert.equal(getPrismaticTitleImage(path, rank), null);
  }
});
