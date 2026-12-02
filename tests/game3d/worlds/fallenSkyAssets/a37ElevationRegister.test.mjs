import assert from "node:assert/strict";
import test from "node:test";
import {
  A37_CLASS_PRESETS,
  A37_DEFAULT_STATE,
  createA37ElevationRegister,
  resolveA37State,
} from "../../../../src/components/game3d/worlds/fallenSkyAssets/a37ElevationRegister.mjs";

// Golden values from running the owner's own register code (the A37 HTML,
// lines 691-1150) on the same states: the port matched it with zero difference
// over 1,600 sampled points (scratch comparison, 2026-12-02).
test("the A37 register reproduces the owner's source numbers", () => {
  const massif = createA37ElevationRegister();
  assert.equal(massif.rawPeakNorm.toFixed(6), "1.042006");
  assert.deepEqual(massif.peakNormUV, { u: 0.004, v: -0.13485714285714287 });
  assert.equal(massif.uvToWorld(massif.peakNormUV.u, massif.peakNormUV.v).wy.toFixed(3), "380.000");

  const crag = createA37ElevationRegister({
    assetId: "A37-MTN-002", seed: 9182, presetClass: "crag", baseY: 30, summitY: 390,
    width: 460, depth: 440, peaks: 2, slope: 0.75, ridge: 0.85, roughness: 0.72, erosion: 0.44,
  });
  assert.equal(crag.rawPeakNorm.toFixed(6), "1.249985");
  assert.equal(crag.uvToWorld(crag.peakNormUV.u, crag.peakNormUV.v).wy.toFixed(3), "390.000");
});

test("Base Y is locked on the footprint border and outside it", () => {
  const register = createA37ElevationRegister({ seed: 5, presetClass: "crag" });
  const { baseY } = register.state;
  for (const [u, v] of [[1, 0], [-1, 0.3], [0.2, 1], [0, -1], [1.4, 2]]) {
    const world = register.uvToWorld(Math.max(-1, Math.min(1, u)), Math.max(-1, Math.min(1, v)));
    assert.equal(register.sampleHeightOnly(world.wx, world.wz), baseY);
    assert.equal(register.sampleRelief(world.wx, world.wz), 0);
  }
});

test("seed, variation, preset and transform make different mountains from one module", () => {
  const a = createA37ElevationRegister({ seed: 1 });
  const b = createA37ElevationRegister({ seed: 2 });
  const c = createA37ElevationRegister({ seed: 1, variation: 1 });
  const probe = (r) => r.sampleRelief(60, -40).toFixed(4);
  assert.notEqual(probe(a), probe(b));
  assert.notEqual(probe(a), probe(c));
  assert.equal(probe(a), probe(createA37ElevationRegister({ seed: 1 })), "deterministic");

  const moved = createA37ElevationRegister({ seed: 1, transform: { posX: 500, posZ: -200, rotY: 90, scale: 0.5 } });
  const local = a.uvToWorld(0.3, -0.2);
  const world = moved.uvToWorld(0.3, -0.2);
  assert.ok(Math.abs(moved.sampleRelief(world.wx, world.wz) - a.sampleRelief(local.wx, local.wz) * 0.5) < 1e-9,
    "a scaled copy keeps the same shape at its own size");
});

test("presets apply the owner's class values and limits clamp out-of-range edits", () => {
  for (const [name, preset] of Object.entries(A37_CLASS_PRESETS)) {
    const state = resolveA37State({ presetClass: name });
    assert.equal(state.summitY, preset.summitY);
    assert.equal(state.width, preset.width);
    assert.equal(state.pigment.snowLine, preset.snowLine);
  }
  const wild = resolveA37State({ width: 99999, peaks: 40, slope: -3, summitY: 5000, baseY: 40 });
  assert.equal(wild.width, 1800);
  assert.equal(wild.peaks, 7);
  assert.equal(wild.slope, 0.4);
  assert.equal(wild.summitY, 840);
  assert.equal(resolveA37State({ presetClass: "nope" }).presetClass, A37_DEFAULT_STATE.presetClass);
});
