// Executions (owner request 2026-12-05): an enemy at 20% HP or less can be executed with F for extra experience; the bow
// and the daggers have their own packs' moves, the sword borrows the daggers'. docs/game3d/EXECUTIONS_20261205.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EXECUTION, EXECUTION_MOVES, executionMoveFor, isExecutable, pickExecutionTarget, executionBonusXp, executionHoldPoint,
  hipGroundTravel, strongestBlowTime, createExecutionRuntime,
} from '../src/components/game3d/combat/execution/executionRules.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const enemy = (over = {}) => ({ id: 'e1', name: 'Wolf', alive: true, hp: 20, maxHp: 100, xpReward: 40,
  group: { position: { x: 0, y: 0, z: 1.5 }, visible: true }, ...over });

test('the owner\'s threshold: 20% of health or less', () => {
  assert.equal(EXECUTION.hpThreshold, 0.2);
  assert.equal(isExecutable(enemy({ hp: 20 })), true);
  assert.equal(isExecutable(enemy({ hp: 1 })), true);
  assert.equal(isExecutable(enemy({ hp: 21 })), false);
  assert.equal(isExecutable(enemy({ hp: 0 })), false);
});

test('bosses, dummies, the dying, the hidden and juggled bodies cannot be executed', () => {
  assert.equal(isExecutable(enemy({ isBoss: true })), false);
  assert.equal(isExecutable(enemy({ practiceDummy: true })), false);
  assert.equal(isExecutable(enemy({ dying: true })), false);
  assert.equal(isExecutable(enemy({ alive: false })), false);
  assert.equal(isExecutable(enemy({ group: { position: { x: 0, z: 1 }, visible: false } })), false);
  assert.equal(isExecutable(enemy({ maxHp: 0 })), false);
  assert.equal(isExecutable(enemy(), { heldElsewhere: () => true }), false);
});

test('each weapon has one: bow its own, daggers their own, the sword borrows the daggers\'', () => {
  assert.equal(executionMoveFor('bow'), 'bow');
  assert.equal(executionMoveFor('dual_blades'), 'dagger');
  assert.equal(executionMoveFor('sword'), 'dagger');
  assert.equal(executionMoveFor(null), null);
  assert.equal(executionMoveFor('sky'), null);
  // a move whose clip did not load offers nothing
  assert.equal(executionMoveFor('sword', (m) => m !== 'dagger'), null);
  assert.equal(executionMoveFor('bow', (m) => m === 'bow'), 'bow');
  assert.equal(EXECUTION_MOVES.bow.pack, 'Archer');
  assert.equal(EXECUTION_MOVES.dagger.pack, 'Dagger');
  assert.ok(EXECUTION_MOVES.bow.candidates.every((n) => n.includes('19_Execution_01_Execution')));
  assert.ok(EXECUTION_MOVES.dagger.candidates.every((n) => n.includes('19_Execution_01_Execution')));
  assert.equal(EXECUTION_MOVES.bow.measuredStrike[EXECUTION_MOVES.bow.candidates[0]], 0.467);
});

test('the target: in reach, in front, nearest, the locked one first', () => {
  const origin = { x: 0, z: 0 };
  const near = enemy({ id: 'near', group: { position: { x: 0, z: 1.2 }, visible: true } });
  const far = enemy({ id: 'far', group: { position: { x: 0, z: 2.4 }, visible: true } });
  const behind = enemy({ id: 'behind', group: { position: { x: 0, z: -1 }, visible: true } });
  const outOfReach = enemy({ id: 'out', group: { position: { x: 0, z: 5 }, visible: true } });
  const healthy = enemy({ id: 'healthy', hp: 80, group: { position: { x: 0, z: 0.8 }, visible: true } });
  assert.equal(pickExecutionTarget({ enemies: [far, near, behind, outOfReach, healthy], origin, yaw: 0 }).target.id, 'near');
  assert.equal(pickExecutionTarget({ enemies: [far, near], origin, yaw: 0, lockedId: 'far' }).target.id, 'far');
  assert.equal(pickExecutionTarget({ enemies: [behind], origin, yaw: 0 }), null);
  assert.equal(pickExecutionTarget({ enemies: [behind], origin, yaw: Math.PI }).target.id, 'behind');
  assert.equal(pickExecutionTarget({ enemies: [outOfReach, healthy], origin, yaw: 0 }), null);
  // reach is to the body's edge
  const big = enemy({ id: 'big', hitRadius: 2.5, group: { position: { x: 0, z: 4.5 }, visible: true } });
  assert.equal(pickExecutionTarget({ enemies: [big], origin, yaw: 0 }).target.id, 'big');
});

test('the bonus: +50% of the enemy\'s kill experience, none for an enemy worth none', () => {
  assert.equal(executionBonusXp(40), 20);
  assert.equal(executionBonusXp(1), 1);
  assert.equal(executionBonusXp(0), 0);
  assert.equal(executionBonusXp(undefined), 0);
  assert.equal(executionBonusXp(40, 1), 40);
});

test('the enemy is held in front of the hero, facing the hero', () => {
  const p = executionHoldPoint({ x: 1, z: 2 }, 0, 1);
  assert.ok(Math.abs(p.x - 1) < 1e-9 && Math.abs(p.z - 3) < 1e-9);
  assert.ok(Math.abs(Math.abs(p.yaw) - Math.PI) < 1e-9);
  const q = executionHoldPoint({ x: 0, z: 0 }, Math.PI / 2, 2);
  assert.ok(Math.abs(q.x - 2) < 1e-9 && Math.abs(q.z) < 1e-9);
});

test('the in-place move and its blow are found from the clip', () => {
  assert.equal(hipGroundTravel([0, 1, 0, 0, 1.1, 0, 0, 0.9, 0]), 0);
  assert.ok(Math.abs(hipGroundTravel([0, 1, 0, 3, 1, 4, 1, 1, 0]) - 5) < 1e-9);
  assert.equal(hipGroundTravel(null), 0);
  assert.equal(strongestBlowTime([0.05, 0.2, 0.47, 0.9], [99, 3, 14, 2]), 0.47); // the blend-in is skipped
  assert.equal(strongestBlowTime([], []), null);
});

test('one execution: the blow once at its time, the end once, nothing started on top', () => {
  const run = createExecutionRuntime();
  const target = enemy();
  assert.equal(run.start({ target, move: 'bow', nowMs: 1000, durationSeconds: 2, strikeSeconds: 0.467, bonusXp: 20 }), true);
  assert.equal(run.isActive(), true);
  assert.equal(run.holds(target), true);
  assert.equal(run.start({ target: enemy({ id: 'other' }), move: 'bow', nowMs: 1000, durationSeconds: 2 }), false);
  assert.deepEqual(run.tick(1400), { strike: false, end: false });
  assert.deepEqual(run.tick(1467), { strike: true, end: false });
  assert.equal(run.holds(target), false); // released at the blow: its death plays
  assert.equal(run.current().bonusXp, 20);
  assert.deepEqual(run.tick(1500), { strike: false, end: false });
  assert.deepEqual(run.tick(3000), { strike: false, end: true });
  assert.equal(run.isActive(), false);
  // without a measured blow it lands part way through; speed scales the timeline
  run.start({ target, move: 'dagger', nowMs: 0, durationSeconds: 2, strikeSeconds: null, speed: 2 });
  assert.equal(run.current().strikeAt, 2000 * EXECUTION.fallbackStrikeShare / 2);
  assert.equal(run.current().endAt, 1000);
  run.cancel();
  assert.equal(run.isActive(), false);
});

test('the world wires it: F, the prompt, the hold, the lock and the same kill as a strike', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  // F executes before the mount and the kick, only while the prompt's enemy exists
  const f = world.indexOf("if (k === 'f') {");
  assert.ok(f > 0);
  const fBlock = world.slice(f, f + 600);
  assert.match(fBlock, /^if \(k === 'f'\) \{\n\s+if \(!isMountedRef\.current && executionCandidate\) \{ if \(!e\.repeat\) executionPressed = true; \}\n\s+else if/);
  assert.ok(fBlock.indexOf('executionPressed') < fBlock.indexOf("requestAttack('kick'"));
  // nothing else starts during an execution
  assert.match(world, /if \(execution\.isActive\(\)\) \{ e\.preventDefault\(\); return; \}/);
  assert.match(world, /if \(execution\.isActive\(\)\) return; \/\/ the hero is unhurt while executing/);
  // the enemy AI leaves a held body alone
  assert.match(world, /if \(execution\.holds\(enemy\)\) \{/);
  // one kill for a strike and an execution
  assert.equal((world.match(/const defeatEnemyByPlayer = /g) || []).length, 1);
  assert.match(world, /if \(closestEnemy\.hp <= 0\) \{\n\s+\/\/ [^\n]*\n\s+defeatEnemyByPlayer\(closestEnemy, \{\n\s+critical: !!strike\.critical,\n\s+killFlowEligible: !isSkillStrike \|\| !Number\(pendingSkillStrike\?\.aoeRadius\),/);
  assert.match(world, /defeatEnemyByPlayer\(t, \{ critical: true, killFlowEligible: true, bonusXP: run\.bonusXp \}\)/);
  // the kill's own XP by the one rule for every monster (killExperience.mjs, owner 2026-12-07), plus the execution's bonus
  assert.match(world, /const killXP = enemyKillExperience\(closestEnemy, playerLevelRef\.current, xpForLevel\);\n\s+const xpGain = bonusXP > 0 \? killXP \+ bonusXP : killXP;/);
  assert.match(world, /awardXP\(\{ newLevel, newXP, xpForNext: xpForLevel\(newLevel\), levelsGained, xpGained: xpGain \}\)/);
  // the prompt, and the mount prompt yields to it
  assert.match(world, /data-testid="execution-prompt"/);
  assert.match(world, /nearby=\{nearbyCompanion && !executionPrompt\}/);
  // the clips come from their own loader into the controller's own setter
  assert.match(world, /loadExecutionClips\(fbx\)\.then\(/);
  assert.match(world, /playerAnim\.setExecutionClips\(clips\)/);
});

test('the controller keeps the execution clips across rebinding, under execution states only', () => {
  const controller = read('src/components/game3d/player/LunaDashboardPlayerController.jsx');
  const at = controller.indexOf('setExecutionClips: (clipsByKey = {}) => {');
  assert.ok(at > 0);
  const block = controller.slice(at, at + 700);
  assert.match(block, /if \(!\/\^execution\[A-Z\]\\w\*\$\/\.test\(key\) \|\| !clip\) continue;/);
  assert.match(block, /extraClips\[key\] = clip;/);
});

test('the approved bow and dagger systems are only read, never changed', () => {
  const clips = read('src/components/game3d/combat/execution/executionClips.mjs');
  assert.match(clips, /import \{ buildSegmentClip, hipsParentFrame \} from '\.\.\/\.\.\/weapons\/unrealComboSegments\.mjs';/);
  assert.match(clips, /root: 'lock'/);
  assert.doesNotMatch(clips, /weaponComboBinder|weaponComboClips|phantomBlade|bowManifestation|BowCinematicRules/);
});
