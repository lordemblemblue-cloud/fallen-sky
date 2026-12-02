/* global URL */ // node globals (eslint.config.js gives them to .js/.jsx only)
// The controller numbers the map packages measure against (worldAtlas/playerScale.mjs). The ones that live only as
// literals in the game are pinned to their source here, so a controller change shows up as a failing test instead of
// silently invalidating every map's clearances.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLAYER_SCALE, liveClimbableSlopeDeg, checkRouteSection } from '../../../src/components/game3d/worldAtlas/playerScale.mjs';

const src = (path) => readFileSync(new URL(`../../../src/components/game3d/${path}`, import.meta.url), 'utf8');

test('player scale: the literals match the game source', () => {
  const world = src('GameWorld3D.jsx');
  assert.match(world, /actorRadius:mounted\?\.85:\.62/, 'GameWorld3D actorRadius (0.62 on foot, 0.85 mounted)');
  assert.match(world, /const WOLFVEIL_FLOOR_STEP_UP = 1\.1;/, 'the ground ray step-up');
  assert.equal(PLAYER_SCALE.stepUp, 1.1);
  assert.match(src('player/playerSwimState.mjs'), /both fused bodies are 1\.73 m/);
  assert.match(src('player/Game3DGame2Camera.mjs'), /distance:3\.45,\s*minDistance:2\.35,\s*maxDistance:5\.4/);
  const run = src('runSkillStore.jsx');
  assert.match(run, /const MAX_LEVEL = 5;/);
  assert.match(run, /const MULT_PER_LEVEL = 0\.15;/);
  assert.equal(PLAYER_SCALE.runSkillMaxMultiplier, 1 + 4 * 0.15);
  assert.equal(PLAYER_SCALE.walkSpeed, 4);
  assert.equal(PLAYER_SCALE.runSpeed, 9);
  assert.equal(PLAYER_SCALE.jumpApex, 3.24);
  assert.equal(PLAYER_SCALE.jumpLedgeReach, 1.9);
  assert.equal(PLAYER_SCALE.blinkDistance, 3.5);
  assert.ok(Math.abs(PLAYER_SCALE.glideReachPerMeter - 7.5 / 1.8) < 1e-12);
});

test('player scale: the declared 44 degree slope limit is not applied by the live ground code (a survey finding)', () => {
  // If this starts failing because GameWorld3D now enforces a slope limit, update the MAP01 notes: the cliff
  // colliders the atlas asks for become a second line of defence instead of the only one.
  assert.doesNotMatch(src('GameWorld3D.jsx'), /maxWalkableSlope/);
  assert.equal(PLAYER_SCALE.declaredMaxWalkableSlopeDeg, 44);
  const live = liveClimbableSlopeDeg();
  assert.ok(live > 75 && live < 78, `${live}`);
});

test('route checks: the book p.3 widths and headroom against the body and the mounted body', () => {
  assert.equal(checkRouteSection({ width: 3, headroom: 4 }).ok, true);
  assert.match(checkRouteSection({ width: 1, headroom: 4 }).notes.join(), /under the body/);
  assert.match(checkRouteSection({ width: 4, headroom: 3.5, mounted: true }).notes.join(), /^$/);
  assert.match(checkRouteSection({ width: 4, headroom: 3.4, mounted: true }).notes.join(), /mounted height/);
  assert.match(checkRouteSection({ width: 4, slopeDeg: 50 }).notes.join(), /declared 44/);
  assert.match(checkRouteSection({ width: 4, exposedEdge: true }).notes.join(), /rail/);
  assert.equal(checkRouteSection({ width: 4, exposedEdge: true, railHeight: 1.1 }).ok, true);
});
