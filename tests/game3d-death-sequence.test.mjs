import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { DEATH_FALL_MS, DEATH_UI_DELAY_MS } from '../src/components/game3d/death/deathSequence.mjs';

// Owner, 2026-12-06: the body falls and lies on its side (no ash); the respawn choice opens once it lies there.
test('the body falls first, and the respawn panel waits until it lies on the ground', () => {
  assert.ok(DEATH_FALL_MS >= 900);
  assert.ok(DEATH_UI_DELAY_MS > DEATH_FALL_MS);
  assert.ok(DEATH_UI_DELAY_MS <= 2500, 'not a long wait');
});

test('live world has death/respawn event wiring and restores visual state', () => {
  const world = readFileSync(new URL('../src/components/game3d/GameWorld3D.jsx', import.meta.url), 'utf8');
  assert.match(world, /playerDeathAnimation/);
  assert.match(world, /createPlayerDeathBody/);
  assert.match(world, /playerDeathBody\?\.begin\(\{ side: deathFallSide\(model\) \}\)/);
  assert.match(world, /playerDeathBody\?\.update\(delta\)/);
  assert.match(world, /playerDeathBody\?\.reset\(\)/);
  assert.match(world, /playerDeathBody\?\.dispose\(\)/);
  assert.doesNotMatch(world, /createPlayerDeathAsh/, 'no ash: the body stays');
  assert.match(world, /respond\?\.\(\{ ok: true/);
});

test('death UI does not hide the falling actor behind a premature black tips overlay', () => {
  const controller = readFileSync(new URL('../src/components/game3d/death/DeathFlowController.jsx', import.meta.url), 'utf8');
  assert.match(controller, /DEATH_UI_DELAY_MS/);
  assert.doesNotMatch(controller, /<DeathTipsOverlay/);
});
