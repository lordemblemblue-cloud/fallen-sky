import test from 'node:test';
import assert from 'node:assert/strict';
import { shoreWaveLevel, SHORE_WAVE_FILE, NATURE_BED_GAIN } from '../src/components/game3d/audio/natureSoundscape.mjs';

test('shore ambience uses one bounded proximity level without doubling', () => {
  assert.equal(SHORE_WAVE_FILE, 'shore-waves.mp3');
  assert.equal(shoreWaveLevel(0, 0), 0);
  assert.equal(shoreWaveLevel(1, 1), 1);
  assert.equal(shoreWaveLevel(0, 1), 0.55);
  assert.equal(shoreWaveLevel(0.75, 0.5), 0.75);
  assert.equal(shoreWaveLevel(2, 2), 1);
  assert.equal(shoreWaveLevel(-1, -1), 0);
  assert.ok(NATURE_BED_GAIN.shoreWaves <= 0.35);
  assert.ok(NATURE_BED_GAIN.streamNear <= 0.35);
  assert.ok(NATURE_BED_GAIN.streamFar <= 0.20);
});
