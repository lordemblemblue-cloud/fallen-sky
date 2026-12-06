// The owner-monster upgrade (owner, 2026-12-06: "go to each and every last one of them and do a upgrade ... a night
// and day difference"): every species is dressed and animated by upgrade/ownerMonsterUpgrade.mjs on top of the owner's
// own model and animation, which stay as written.
/* global URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createOwnerMonsterActors } from '../src/components/game3d/monsters/ownerMonsterActors.mjs';
import { OWNER_MONSTER_SPECIES } from '../src/components/game3d/monsters/ownerMonsterRoster.mjs';
import { OWNER_MINI_BOSSES } from '../src/components/game3d/monsters/ownerMiniBosses.mjs';
import { createCanvasStub } from './game3d/story/canvasStub.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ALL = [...Object.keys(OWNER_MONSTER_SPECIES), ...Object.keys(OWNER_MINI_BOSSES)];
const upgraded = createOwnerMonsterActors(THREE, { createCanvas: createCanvasStub });
const plain = createOwnerMonsterActors(THREE, { createCanvas: createCanvasStub, upgrade: false });
const dressing = (root) => { let n = 0; root.traverse((o) => { if (o.isMesh && o.userData.ownerUpgrade) n++; }); return n; };

test('every species is upgraded by default; upgrade: false leaves the owner\'s model alone', () => {
  for (const species of ALL) {
    const a = upgraded.makeActor(species), b = plain.makeActor(species);
    assert.ok(a.upgrade, species);
    assert.ok(dressing(a.holder) >= 4, `${species}: dressed (${dressing(a.holder)} pieces)`);
    assert.equal(b.upgrade, null, species);
    assert.equal(dressing(b.holder), 0, species);
    // the dressing costs a few draw calls, not a second monster
    assert.ok(a.drawCalls.after - b.drawCalls.after <= 30, `${species}: ${b.drawCalls.after} -> ${a.drawCalls.after} draws`);
    a.dispose(); b.dispose();
  }
});

test('the BestiaryForge species each get their own kit, not a shared one', () => {
  const src = read('src/components/game3d/monsters/upgrade/ownerMonsterUpgrade.mjs');
  for (const id of ['wolf', 'skeleton', 'briar', 'scorpion', 'mummy', 'basilisk', 'yeti', 'wendigo', 'golem']) {
    assert.match(src, new RegExp(`\\n  ${id}\\(THREE, rig, D, M`), `a kit for ${id}`);
  }
  for (const source of ['legion', 'lycanthrope', 'wyrm']) assert.match(src, new RegExp(`\\n  ${source}\\(THREE, model, D, M`), `a presence for ${source}`);
});

test('a full fight: idle, moving, striking, hit by the player, dying and back; the owner\'s pose is not drifted', () => {
  const scene = new THREE.Scene();
  for (const species of ALL) {
    const a = upgraded.makeActor(species);
    scene.add(a.holder);
    a.update(1 / 30, 'idle');
    const head = a.model.rig?.head;
    let hp = 100, contacts = 0;
    for (const state of ['idle', 'move', 'attack', 'idle']) {
      for (let i = 0; i < 45; i++) {
        if (state === 'attack' && i === 20) hp -= 12;
        a.update(1 / 30, state, () => { contacts++; }, { hp });
      }
    }
    // particles are in the world, beside the creature
    const fx = scene.children.find((o) => o.name === 'owner-monster-particles' && o.userData.ownerUpgrade);
    assert.ok(fx, `${species}: its particles are in the scene`);
    // the layer's offsets come off before every owner frame: many frames of idle leave the head where the owner puts it
    if (head) {
      for (let i = 0; i < 300; i++) a.update(1 / 30, 'idle');
      assert.ok(Math.abs(head.rotation.y) < 1.2, `${species}: the head turns about and back (${head.rotation.y.toFixed(2)})`);
      assert.ok(Math.abs(a.model.root.rotation.x) < 0.3, `${species}: no lean left over`);
    }
    for (let i = 0; i < 60; i++) a.update(1 / 30, 'dying', undefined, { hp: 0 });
    assert.ok(a.model.root.rotation.z > 1.2, `${species} falls`);
    a.revive();
    assert.equal(a.model.root.rotation.z, 0);
    for (let i = 0; i < 10; i++) a.update(1 / 30, 'idle', undefined, { hp: 100 });
    a.dispose();
    assert.equal(scene.children.filter((o) => o.name === 'owner-monster-particles').length, 0, `${species}: particles gone on dispose`);
  }
});

test('a drop in health is a hit: sparks fly; striking fires the slash in the species\' colour', () => {
  const scene = new THREE.Scene();
  const a = upgraded.makeActor('wolf');
  scene.add(a.holder);
  a.update(1 / 30, 'idle', undefined, { hp: 50 });
  const fx = () => scene.children.find((o) => o.name === 'owner-monster-particles');
  const lit = () => { let n = 0; const m = new THREE.Matrix4(); for (let i = 0; i < fx().count; i++) { fx().getMatrixAt(i, m); if (m.elements[0] !== 0) n++; } return n; };
  const before = lit();
  a.update(1 / 30, 'idle', undefined, { hp: 40 });
  assert.ok(lit() >= before + 8, 'sparks off the body');
  const slash = a.model.root.getObjectByName('owner-monster-slash');
  assert.ok(slash && !slash.visible);
  a.upgrade.onContact();
  a.update(1 / 60, 'attack');
  assert.ok(slash.visible, 'the slash arc shows on contact');
  const color = slash.children[0].material.color;
  assert.ok(color.b > color.r, 'the wolf\'s slash is its own cyan');
  a.dispose();
});

test('the upgrade\'s moving pieces are never merged into the static parts; its dressing is not part of the hitbox', () => {
  const a = upgraded.makeActor('golem');
  const live = [];
  a.holder.traverse((o) => { if (o.userData.keepUnmerged && o.isMesh) live.push(o); });
  assert.ok(live.length >= 8);
  for (const m of live) assert.ok(!m.userData.mergedParts, m.name);
  const src = read('src/components/game3d/monsters/ownerMonsterActors.mjs');
  assert.match(src, /m\.userData\?\.ownerUpgrade\) continue; \/\/ the upgrade's dressing is not body/);
  a.dispose();
});

test('upgrade materials are plain three.js materials (the game renders with WebGPU: no GLSL)', () => {
  for (const f of ['monsterFx.mjs', 'ownerMonsterUpgrade.mjs']) {
    const src = read(`src/components/game3d/monsters/upgrade/${f}`);
    assert.doesNotMatch(src, /ShaderMaterial|onBeforeCompile|gl_FragColor/, f);
  }
});
