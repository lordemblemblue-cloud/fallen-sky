import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../../../../src/components/game3d/worlds/fallenSkyAtlas/ownerAtlasWorld.mjs', import.meta.url), 'utf8');

test('the owner atlas does not spawn the legacy cyan square motes', () => {
  assert.doesNotMatch(source, /new THREE\.Points\(pGeo, pMat\)/);
  assert.doesNotMatch(source, /vfxPoints\.rotation/);
  assert.match(source, /get vfxPoints\(\) \{ return null; \}/);
});
test('clouds and vortex visuals remain installed', () => {
  assert.match(source, /buildVFXCloudsAndVortices\(\);/);
  assert.match(source, /vfxGroup\.add\(vGroup\)/);
  assert.match(source, /vfxGroup\.add\(cMesh\)/);
});
