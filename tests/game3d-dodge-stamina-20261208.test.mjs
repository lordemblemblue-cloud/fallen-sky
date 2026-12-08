// Owner, 2026-12-08: "The dodges take up too much stamina. Let's reduce how much stamina it requires by at least 20%."
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBAT_RESOURCE_RULES, DODGE_STAMINA_FACTOR, combatActionCost } from '../src/components/game3d/combat/CombatResourceLedger.mjs';

test('a dodge costs at least 20% less stamina than before (22)', () => {
  assert.equal(DODGE_STAMINA_FACTOR, 0.75);
  assert.equal(combatActionCost('dodge').stamina, 16.5);
  assert.ok(combatActionCost('dodge').stamina <= 22 * 0.8);
  // six dodges from a full bar now, four before
  assert.equal(Math.floor(COMBAT_RESOURCE_RULES.maxStamina / combatActionCost('dodge').stamina), 6);
  assert.equal(combatActionCost('dodge').will, 0);
});
