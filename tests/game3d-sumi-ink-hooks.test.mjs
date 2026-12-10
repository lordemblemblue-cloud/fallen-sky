// The attack ink's hooks into the game: an arrow that hits splashes where it lands (the bow visuals' onArrowImpact),
// rogues and duel opponents get the splash only once the game says the hit landed (docs/game3d/SUMI_INK_ATTACKS_20261128.md).
import test from 'node:test';
/* global EventTarget, CustomEvent */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createGame3DBowAimVisuals } from '../src/components/game3d/vfx/Game3DBowSpiritBird.mjs';
import { listenForSumiInkHits } from '../src/components/game3d/vfx/sumiInk/sumiInkWorldHits.js';

const shot = { origin: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 1.45, z: 30 } };
const flyAll = (bow, seconds = 1) => { for (let t = 0; t < seconds; t += 1 / 60) bow.update(1 / 60); };

test('an arrow confirmed as a hit reports its impact once, when it reaches its end point', () => {
  const impacts = [];
  const bow = createGame3DBowAimVisuals({ scene: new THREE.Scene(), container: {},
    onArrowImpact: (point, direction) => impacts.push({ point: point.clone(), direction: direction.clone() }) });
  assert.equal(bow.fire(shot), true, 'fire still answers true');
  bow.confirmHit(42);
  bow.update(0.1);
  assert.equal(impacts.length, 0, 'still in flight');
  flyAll(bow);
  assert.equal(impacts.length, 1);
  assert.deepEqual(impacts[0].point.toArray(), [0, 1.45, 30], 'where the arrow ends');
  assert.ok(Math.abs(impacts[0].direction.length() - 1) < 1e-9 && impacts[0].direction.z > 0.99, 'along its flight');
  flyAll(bow, 2);
  assert.equal(impacts.length, 1, 'once');
});

test('a miss reports nothing; a confirmation that comes after the arrow landed (a duel server) reports at once', () => {
  const impacts = [];
  const bow = createGame3DBowAimVisuals({ scene: new THREE.Scene(), container: {}, onArrowImpact: (p) => impacts.push(p.clone()) });
  bow.fire(shot);
  bow.confirmMiss('MISS');
  flyAll(bow);
  assert.equal(impacts.length, 0);
  bow.fire(shot);
  flyAll(bow, 0.9);
  assert.equal(bow.markHit(), true);
  assert.equal(impacts.length, 1, 'late: at once');
  assert.equal(bow.markHit(), false, 'already a hit');
  assert.equal(bow.stats().hits, 0, 'markHit leaves the HIT / MISS readout alone');
});

test('without the callback the bow visuals behave as before', () => {
  const bow = createGame3DBowAimVisuals({ scene: new THREE.Scene(), container: {} });
  assert.equal(bow.fire(shot), true);
  bow.confirmHit(5);
  flyAll(bow);
  assert.equal(bow.stats().hits, 1);
  const stub = createGame3DBowAimVisuals({});
  assert.equal(stub.markHit(), false);
});

function fakeInk() {
  const strikes = [];
  return { strikes, ink: { strike: (args) => { strikes.push(args); return true; } } };
}

test('rogues: a confirmed melee hit splashes that rogue; a bow\'s hit waits for its arrow', () => {
  const host = new EventTarget();
  const { strikes, ink } = fakeInk();
  const rogue = { id: 'rogue-7', group: new THREE.Group() };
  const player = new THREE.Group();
  let weapon = 'dagger';
  const stop = listenForSumiInkHits({ ink, host, getWeapon: () => weapon, getPlayer: () => player,
    getRogue: (id) => (String(id) === 'rogue-7' ? rogue : null), getRemoteAvatar: () => null });
  host.dispatchEvent(new CustomEvent('axePracticeHitLanded', { detail: { damage: 30, rogueId: 'rogue-7' } }));
  host.dispatchEvent(new CustomEvent('rogueBossDamageTaken', { detail: { bossId: 'rogue-7', source: 'player_attack' } }));
  host.dispatchEvent(new CustomEvent('rogueBossDamageTaken', { detail: { bossId: 'rogue-7', source: 'diagnostic' } }));
  host.dispatchEvent(new CustomEvent('axePracticeHitLanded', { detail: { damage: 30 } }));
  assert.deepEqual(strikes.map((s) => [s.weapon, s.target === rogue.group, s.attacker === player]),
    [['dagger', true, true], ['dagger', true, true]]);
  weapon = 'bow';
  host.dispatchEvent(new CustomEvent('rogueBossDamageTaken', { detail: { bossId: 'rogue-7', source: 'player_attack' } }));
  weapon = null;
  host.dispatchEvent(new CustomEvent('axePracticeHitLanded', { detail: { rogueId: 'rogue-7' } }));
  assert.equal(strikes.length, 2, 'no ink for a bow\'s melee event, nor without an ink weapon');
  stop();
  stop();
  weapon = 'sword';
  host.dispatchEvent(new CustomEvent('axePracticeHitLanded', { detail: { rogueId: 'rogue-7' } }));
  assert.equal(strikes.length, 2, 'stopped');
});

test('PvP: only the duel server\'s confirmed strike splashes the opponent; a confirmed arrow marks the latest arrow', () => {
  const host = new EventTarget();
  const { strikes, ink } = fakeInk();
  const avatar = new THREE.Group();
  let marked = 0;
  listenForSumiInkHits({ ink, host, getWeapon: () => 'sword', getPlayer: () => null, getRogue: () => null,
    getRemoteAvatar: (id) => (id === 'opponent' ? avatar : null), markArrowHit: () => { marked++; } });
  host.dispatchEvent(new CustomEvent('duelAttack', { detail: { targetPlayerId: 'opponent', weaponPath: 'damage' } }));
  assert.equal(strikes.length, 0, 'the outgoing swing alone is no hit');
  host.dispatchEvent(new CustomEvent('axeDuelStrikeConfirmed', { detail: { targetPlayerId: 'opponent', weaponPath: 'damage', hpDamage: 12, critical: true } }));
  assert.equal(strikes.length, 1);
  assert.equal(strikes[0].target, avatar);
  assert.equal(strikes[0].critical, true);
  host.dispatchEvent(new CustomEvent('axeDuelStrikeConfirmed', { detail: { targetPlayerId: 'opponent', weaponPath: 'ranged', hpDamage: 9 } }));
  assert.equal(marked, 1);
  assert.equal(strikes.length, 1);
});

test('the game\'s hooks are where the ink expects them', () => {
  const world = readFileSync('src/components/game3d/GameWorld3D.jsx', 'utf8');
  assert.match(world, /const sumiInk=createSumiInkEffects\(\{scene\}\);[\s\S]*?const bowVisuals=createGame3DBowAimVisuals/,
    'created before the bow visuals (and before the WebGPU precompile)');
  // (a bow spirit's release flick is drawn at the spirit instead: player/bowManifestationRuntime.mjs ownsInk)
  assert.match(world, /const inked = (?:bowSpirit\.ownsInk\(cue\) \|\| )?sumiInk\.onCue\(cue,/, 'fed the controller\'s cues');
  assert.match(world, /cue\.type === 'sweep' && !inked\) \{/, 'the older blade ribbon only where no ink stroke draws');
  assert.match(world, /if\(appliedDamage>0&&inkWeapon&&activeWeaponPath!=='ranged'\)\{[\s\S]{0,600}if\(!glassStrike\(hitVisual\)\)sumiInk\.strike\(/, 'a landed PvE hit splashes');
  assert.match(world, /impactFeedback\.hit\(closestEnemy, \{[^}]*burst: !inkWeapon/, 'no blue hit ring where the ink splashes (owner)');
  assert.match(world, /sumiInk\.update\(delta\)/);
  assert.match(world, /stopSumiInkHits\(\);\s*glassImpact\.dispose\(\);cutDirection\.reset\(\);\s*sumiInk\?\.dispose\?\.\(\);/, 'disposed with the world');
  const duel = readFileSync('src/components/game3d/social/DuelSystem.jsx', 'utf8');
  assert.equal((duel.match(/const confirmStrike = /g) || []).length, 1, 'defined once');
  assert.equal((duel.match(/confirmStrike\(/g) || []).length, 2, 'called from both duel paths (dedicated and classic)');
  assert.match(duel, /hit && !hit\.missed && Number\(hit\.hpDamage\) > 0/);
  const rogues = readFileSync('src/components/game3d/EnemyPlayerSpawner.jsx', 'utf8');
  assert.match(rogues, /axePracticeHitLanded', \{ detail: \{ damage: strike\.damage, rogueId: closest\.id \}/);
});

test('where the ink splashes, the older blue hit ring is not drawn; the flinch stays (owner)', async () => {
  const { buildSync } = await import('esbuild');
  const { createRequire } = await import('node:module');
  const built = buildSync({ entryPoints: ['src/components/game3d/vfx/CombatImpactFeedback.jsx'], bundle: true,
    platform: 'node', format: 'cjs', write: false, outdir: 'unused', external: ['three'],
    resolveExtensions: ['.mjs', '.js', '.jsx', '.json'] }).outputFiles[0].text;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', built)(mod, mod.exports, createRequire(import.meta.url));
  const scene = new THREE.Scene();
  const feedback = mod.exports.createCombatImpactFeedback({ scene });
  const enemy = () => { const group = new THREE.Group(); scene.add(group); return { group, dying: false, defeated: false }; };
  const inked = enemy();
  assert.equal(feedback.hit(inked, { burst: false }), true);
  assert.equal(scene.getObjectByName('AXECombatImpact'), undefined, 'no ring');
  feedback.update(0.05, null);
  assert.notEqual(inked.group.scale.x, 1, 'the flinch still plays');
  const plain = enemy();
  feedback.hit(plain, {});
  assert.ok(scene.getObjectByName('AXECombatImpact'), 'other hits keep their ring');
  feedback.dispose();
});

test('arrow retains its confirmed target for the new glass presentation only',()=>{
 const target={id:'target'},seen=[];
 const bow=createGame3DBowAimVisuals({scene:new THREE.Scene(),container:{},onArrowImpact:(point,direction,entity)=>seen.push(entity)});
 try{bow.fire({...shot,targetEntity:target});bow.confirmHit(20);flyAll(bow);assert.deepEqual(seen,[target]);bow.fire(shot);bow.confirmMiss();flyAll(bow);assert.deepEqual(seen,[target]);}finally{bow.dispose();}
});


test('confirmed duel hit uses its contact-time weapon and signed slash after equipment changes',()=>{
 const host=new EventTarget(),{strikes,ink}=fakeInk(),avatar=new THREE.Group();
 let weapon='bow',markedTarget=null;
 const stop=listenForSumiInkHits({host,ink,getWeapon:()=>weapon,getRemoteAvatar:()=>avatar,markArrowHit:target=>{markedTarget=target;}});
 const detail={targetPlayerId:'opponent',weaponPath:'damage',hpDamage:12,impactVisual:{weapon:'dagger',cutDirection:{x:-1,y:1,z:0}}};
 try{
  host.dispatchEvent(new CustomEvent('axeDuelStrikeConfirmed',{detail:{...detail,hpDamage:0}}));
  assert.equal(strikes.length,0);
  host.dispatchEvent(new CustomEvent('axeDuelStrikeConfirmed',{detail}));
  assert.equal(strikes.length,1);assert.equal(strikes[0].weapon,'dagger');assert.deepEqual(strikes[0].cutDirection,{x:-1,y:1,z:0});
  host.dispatchEvent(new CustomEvent('axeDuelStrikeConfirmed',{detail:{...detail,weaponPath:'ranged'}}));
  assert.equal(markedTarget,avatar);
 }finally{stop();}
});

test('late duel bow confirmation retains the confirmed target instead of the original aim position alone',()=>{
 const seen=[],target=new THREE.Group();
 const bow=createGame3DBowAimVisuals({scene:new THREE.Scene(),container:{},onArrowImpact:(p,d,entity)=>seen.push(entity)});
 try{bow.fire(shot);flyAll(bow,.9);assert.equal(bow.markHit(target),true);assert.deepEqual(seen,[target]);}finally{bow.dispose();}
});
