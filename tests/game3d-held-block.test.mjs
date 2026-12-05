/* global URL */
// Owner, 2026-12-05: hold the right button to block; the bow blocks on its own hotkey, which can be any key or the
// right button; the sword's two-hand stance moves to its own key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HELD_BLOCK, blockedHit, hitFromFront, createHeldBlock } from '../src/components/game3d/player/heldBlock.mjs';
import { RIGHT_CLICK, resolveRightClickAction, blocksWhenHeld } from '../src/components/game3d/player/weaponRightClick.mjs';
import {
  GAME3D_DEFAULT_KEYBINDS, rebindGame3DAction, game3dBindingLabel, GAME3D_MOUSE_RIGHT,
} from '../src/components/game3d/player/Game3DKeybinds.mjs';

test('the right button, held, blocks with every weapon but the bow; a tap keeps what it did', () => {
  assert.ok(blocksWhenHeld(resolveRightClickAction({ family: 'sword' })));
  assert.ok(blocksWhenHeld(resolveRightClickAction({ family: 'dual_blades' })), 'daggers: the stab on press, a block when held');
  assert.ok(blocksWhenHeld(resolveRightClickAction({ family: null })));
  assert.ok(!blocksWhenHeld(resolveRightClickAction({ family: 'bow' })), 'the bow aims');
  assert.ok(blocksWhenHeld(resolveRightClickAction({ family: 'bow', bowBlockOnRight: true })), 'unless its block is the right button');
  assert.ok(!blocksWhenHeld(resolveRightClickAction({ family: 'sword', mounted: true }), true), 'not on a mount');
  const block = createHeldBlock();
  block.pressRight(1000);
  assert.equal(block.update(1000 + HELD_BLOCK.holdMs - 1), false, 'a tap is not a block');
  assert.equal(block.update(1000 + HELD_BLOCK.holdMs), true);
  assert.deepEqual(block.releaseRight(1500), { heldMs: 500, wasBlock: true });
  assert.equal(block.update(1600), false);
  block.setKey(true);
  assert.equal(block.update(0), true, 'the bow key blocks at once');
  block.cancel();
  assert.equal(block.update(0), false);
});

test('the bow block is its own hotkey (Y), can be any free key or the right button; the stance has its own key (H)', () => {
  assert.equal(GAME3D_DEFAULT_KEYBINDS.bowBlock, 'KeyY');
  assert.equal(GAME3D_DEFAULT_KEYBINDS.swordStance, 'KeyH');
  const right = rebindGame3DAction(GAME3D_DEFAULT_KEYBINDS, 'bowBlock', GAME3D_MOUSE_RIGHT);
  assert.equal(right.ok, true);
  assert.equal(right.bindings.bowBlock, 'MouseRight');
  assert.equal(game3dBindingLabel('MouseRight'), 'RIGHT CLICK');
  assert.equal(rebindGame3DAction(GAME3D_DEFAULT_KEYBINDS, 'bowBlock', 'KeyU').ok, true);
  assert.equal(rebindGame3DAction(GAME3D_DEFAULT_KEYBINDS, 'swordStance', GAME3D_MOUSE_RIGHT).ok, false, 'only the bow block may take the right button');
  assert.equal(rebindGame3DAction(GAME3D_DEFAULT_KEYBINDS, 'moveForward', GAME3D_MOUSE_RIGHT).ok, false);
  const menu = readFileSync(new URL('../src/components/game3d/PauseMenu.jsx', import.meta.url), 'utf8');
  assert.match(menu, /const result=rebindGame3DAction\(keybinds,rebinding,GAME3D_MOUSE_RIGHT\);/, 'the keybind menu takes a right click');
});

test('a blocked hit from the front loses most of its damage for stamina; behind, or with no stamina, it lands in full', () => {
  const hero = { x: 0, z: 0 }, front = { x: 0, z: 5 }, behind = { x: 0, z: -5 };
  assert.equal(hitFromFront({ hero, source: front, facingYaw: 0 }), true);
  assert.equal(hitFromFront({ hero, source: behind, facingYaw: 0 }), false);
  let paid = 0;
  const pay = () => { paid++; return { ok: true }; };
  assert.deepEqual(blockedHit({ damage: 100, blocking: true, hero, source: front, facingYaw: 0, spendStamina: pay }),
    { damage: 30, blocked: true, broke: false });
  assert.equal(paid, 1);
  assert.equal(blockedHit({ damage: 100, blocking: true, hero, source: front, facingYaw: 0, boss: true, spendStamina: pay }).damage, 50);
  assert.equal(blockedHit({ damage: 100, blocking: true, hero, source: behind, facingYaw: 0, spendStamina: pay }).damage, 100);
  assert.equal(blockedHit({ damage: 100, blocking: false, hero, source: front, facingYaw: 0, spendStamina: pay }).damage, 100);
  assert.deepEqual(blockedHit({ damage: 100, blocking: true, hero, source: front, facingYaw: 0, spendStamina: () => ({ ok: false }) }),
    { damage: 100, blocked: false, broke: true });
});

test('the game blocks every hit on the hero, slows the walk, and keeps the bow and dagger systems as they are', () => {
  const world = readFileSync(new URL('../src/components/game3d/GameWorld3D.jsx', import.meta.url), 'utf8');
  assert.match(world, /if \(dmg > 0\) dmg = takeBlockedHit\(dmg, \{ source: enemy\.group\.position, boss: !!enemy\.isBoss \}\);/);
  assert.equal(world.match(/takeBlockedHit\(incoming, \{ boss: true/g)?.length, 2, 'boss encounters and story dragons');
  assert.match(world, /\(blockingNow \? HELD_BLOCK\.moveSpeedMultiplier : 1\)/);
  assert.match(world, /if \(blocksWhenHeld\(rightClickAction, !!isMountedRef\.current\)\) heldBlock\.pressRight\(rightPressAt\);/);
  assert.match(world, /heldBlock\.setKey\(getActiveWeaponPath\(\) === 'ranged' && bowBlockKeyHeld\);/);
  assert.match(world, /if \(e\.code === binds\.swordStance && !e\.repeat\) swordStance\.press\(performance\.now\(\)\);/);
  // the right button no longer takes the sword stance
  assert.ok(!/RIGHT_CLICK\.STANCE\) swordStance\.press/.test(world));
});
