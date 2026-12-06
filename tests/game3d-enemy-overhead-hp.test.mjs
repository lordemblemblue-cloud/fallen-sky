import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { enemyHpPresentation } from '../src/components/game3d/enemyHpPresentation.mjs';

const source = (path) => readFileSync(new URL(`../src/components/game3d/${path}`, import.meta.url), 'utf8');

test('enemy HP percentage reflects authoritative damage, clamps bad values, and never divides by zero', () => {
  assert.equal(enemyHpPresentation(75, 100).percent, 75);
  assert.equal(enemyHpPresentation(0, 100).percent, 0);
  assert.equal(enemyHpPresentation(400, 100).percent, 100);
  assert.equal(enemyHpPresentation(-50, 100).percent, 0);
  assert.equal(enemyHpPresentation(NaN, 0).percent, 0);
  assert.equal(enemyHpPresentation(10, Infinity).percent, 100);
});

test('health readout remains understandable for both ordinary enemies and large bosses', () => {
  assert.equal(enemyHpPresentation(45, 100).readout, '45 / 100');
  assert.equal(enemyHpPresentation(1234, 10000).readout, '1.2K / 10K');
});

test('the overhead marker is a small diamond: the HP inside, the level above, over the top of the body (owner 2026-12-06)', () => {
  const bar = source('EnemyHealthBar.jsx');
  assert.match(bar, /data-testid="enemy-overhead-hp"/);
  assert.match(bar, /top: y/);
  assert.match(bar, /translate\(-50%, -100%\) scale\(\$\{scale\}\)/);
  assert.match(bar, /polygon\(50% 0, 100% 50%, 50% 100%, 0 50%\)/, 'a diamond');
  assert.match(bar, /width: 36, height: 36/, 'not too big');
  assert.match(bar, /role="progressbar"/);
  assert.match(bar, /aria-valuenow=\{Math\.ceil\(current\)\}/);
  assert.match(bar, /\{count\}/, 'the HP inside');
  assert.match(bar, /Lv \{level\}/, 'the level above');
  assert.match(bar, /height: `\$\{percent\}%`/, 'the HP left fills it');
  assert.doesNotMatch(bar, /clamp\(148px, 13vw, 180px\)/, 'no wide tank');
  const world = source('GameWorld3D.jsx');
  assert.match(world, /enemyHpMarkerVisibility\(Math\.hypot\(/);
  assert.match(world, /enemy\.group\.position\.y \+ enemyHeadHeight\(enemy, measureHead\)/);
  assert.match(world, /<EnemyHealthBar key=\{e\.id\}/);
  const rogue = source('RogueAIHPBarLayer.jsx');
  assert.match(rogue, /<EnemyHealthBar/);
  assert.match(rogue, /enemyHpMarkerVisibility\(/);
});

test('far away, no marker; it fades in as the hero comes near; a boss is seen from farther; a fight keeps it a little longer', async () => {
  const { enemyHpMarkerVisibility, ENEMY_HP_MARKER: M, enemyHpCount, enemyHeadHeight } = await import('../src/components/game3d/enemyHpPresentation.mjs');
  assert.equal(enemyHpMarkerVisibility(80), null, 'across the field: nothing');
  assert.equal(enemyHpMarkerVisibility(M.showWithin + 1), null);
  const near = enemyHpMarkerVisibility(5), edge = enemyHpMarkerVisibility(M.showWithin - 1);
  assert.ok(near.opacity === 1 && near.scale > edge.scale);
  assert.ok(edge.opacity > 0 && edge.opacity < 0.3, 'fading at the edge');
  assert.ok(enemyHpMarkerVisibility(M.showWithin + 4, { engaged: true }), 'in a fight');
  assert.ok(enemyHpMarkerVisibility(50, { boss: true }) && !enemyHpMarkerVisibility(50));
  assert.equal(enemyHpCount(87, 100), '87');
  assert.equal(enemyHpCount(1234, 2000), '1.2K');
  assert.equal(enemyHpCount(15400, 20000), '15K');
  // over the top of the body, measured once: a golem's marker is not inside its chest
  let measured = 0;
  const golem = {};
  assert.ok(Math.abs(enemyHeadHeight(golem, () => (measured++, 5.4)) - (5.4 + M.headroom)) < 1e-9);
  enemyHeadHeight(golem, () => (measured++, 1));
  assert.equal(measured, 1);
  assert.equal(enemyHeadHeight({}, () => NaN), 1.85 + M.headroom);
});
