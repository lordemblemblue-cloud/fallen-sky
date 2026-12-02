import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createFallenSkyWorldFoundation } from "../../../../src/components/game3d/worlds/fallenSkyAssets/worldFoundation.mjs";
import { sampleFallenSkyWorldDraftHeight } from "../../../../src/components/game3d/worlds/fallenSkyAssets/worldAtlasDraft.mjs";

test("continuous world foundation covers the atlas below streamed terrain", () => {
  const foundation = createFallenSkyWorldFoundation(THREE, { segments: 32 });
  const terrain = foundation.getObjectByName("fallen-sky-far-biome-terrain");
  const bedrock = foundation.getObjectByName("fallen-sky-solid-bedrock");

  assert.ok(terrain);
  assert.ok(bedrock);
  assert.equal(foundation.userData.role, "world-foundation");
  assert.equal(foundation.userData.collision, false);
  assert.equal(terrain.userData.mountainHeightfieldSampled, true);
  assert.equal(terrain.userData.biomeSampled, true);
  assert.equal(terrain.material.polygonOffset, true);
  assert.equal(terrain.geometry.attributes.position.count, 33 * 33);

  const center = 16 * 33 + 16;
  assert.ok(Math.abs(
    terrain.geometry.attributes.position.getY(center) -
      (sampleFallenSkyWorldDraftHeight(0, 0) - 0.08),
  ) < 1e-5, "the far ground must use the same mountain-shaped world heightfield");

  const bedrockBounds = new THREE.Box3().setFromObject(bedrock);
  assert.equal(bedrockBounds.max.y, -64, "the single flat substrate stays below the walkable terrain");
  assert.equal(bedrock.userData.collision, false);

  foundation.dispose();
  foundation.dispose();
  assert.equal(foundation.children.length, 0, "foundation disposal is safe to call more than once");
});
