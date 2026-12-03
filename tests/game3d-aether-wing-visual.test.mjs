import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAetherWingVisual } from '../src/components/game3d/player/aetherWingVisual.mjs';
import { createGliderProp, gliderTriangleCount } from '../src/components/game3d/player/gliderProp.mjs';

// A canvas drawing stub exercises geometry and the texture setup without a GPU.
function withCanvas(fn) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, {
    get(target, key) { return target[key] ?? (key === 'createLinearGradient' ? () => gradient : () => {}); },
    set(target, key, value) { target[key] = value; return true; },
  });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement(tag) { assert.equal(tag, 'canvas'); return { width: 0, height: 0, getContext: () => context }; },
  } });
  try { fn(); } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else delete globalThis.document;
  }
}

test('Aether-Wing asset folds, animates and releases its resources', () => withCanvas(() => {
  const visual = createAetherWingVisual();
  assert.equal(visual.root.name, 'AetherWingVisual');
  assert.ok(gliderTriangleCount(visual.root) < 5000);
  visual.update(0.016, 1);
  visual.root.updateMatrixWorld(true);
  const open = new THREE.Box3().setFromObject(visual.root);
  visual.update(0.016, 0);
  visual.root.updateMatrixWorld(true);
  const folded = new THREE.Box3().setFromObject(visual.root);
  assert.ok(open.max.x - open.min.x > folded.max.x - folded.min.x);
  visual.root.traverse(o => {
    assert.ok(!o.isLight);
    if (o.isMesh) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
  });
  const scene = new THREE.Scene();
  scene.add(visual.root);
  visual.dispose();
  assert.equal(visual.root.parent, null);
}));

test('glider uses only Aether-Wing, with lazy loading and no legacy fallback', () => withCanvas(() => {
  const scene = new THREE.Scene(), model = new THREE.Group();
  const prop = createGliderProp(scene);
  prop.update({ open: false, model, dt: .1 });
  assert.equal(prop.root.getObjectByName('AetherWingVisual'), undefined);
  prop.update({ open: true, model, dt: .1 });
  assert.ok(prop.root.getObjectByName('AetherWingVisual'));
  assert.equal(prop.root.getObjectByName('GliderCanopy'), undefined);
  assert.equal(prop.root.children.length, 1);
  for (let i = 0; i < 4; i++) prop.update({ open: false, model, dt: .1 });
  assert.equal(prop.root.visible, false);
  prop.dispose();
  assert.equal(prop.root.parent, null);
  let attempts = 0;
  const unavailable = createGliderProp(scene, { visualFactory() { attempts++; if (attempts === 1) throw new Error('unavailable'); return createAetherWingVisual(); } });
  assert.equal(unavailable.root.children.length, 0);
  for (let i = 0; i < 5; i++) unavailable.update({ open: true, model, dt: .1 });
  assert.equal(attempts, 1, 'no retry every frame');
  assert.equal(unavailable.root.visible, false);
  assert.equal(unavailable.root.children.length, 0);
  unavailable.update({ open: false, model, dt: .1 });
  unavailable.update({ open: true, model, dt: .1 });
  assert.equal(attempts, 2);
  assert.ok(unavailable.root.getObjectByName('AetherWingVisual'));
  assert.equal(unavailable.root.getObjectByName('GliderCanopy'), undefined);
  unavailable.dispose();
}));
