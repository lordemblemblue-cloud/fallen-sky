// Weapon sounds (owner, 2026-12-05): the sword, the daggers and the bow each have their own swing, cut and, for the
// bow, a draw that stops at the release. tools/game3d/weapon-sounds/synth_weapon_sounds.py
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_SOUND_PACK_FILES } from '../src/components/game3d/audio/defaultSoundPack.mjs';
import { selectCombatSwingSound, selectCombatImpactSound } from '../src/components/game3d/combat/CombatSoundRouter.mjs';

const all = () => true;
const only = (...keys) => (key) => keys.includes(key);

test('every built-in sound file exists', () => {
  for (const [key, files] of Object.entries(DEFAULT_SOUND_PACK_FILES)) {
    for (const file of files) assert.ok(fs.existsSync(`public/game3d/audio/${file}`), `${key}: ${file}`);
  }
  for (const key of ['player_sword_swing', 'player_dagger_swing', 'player_sword_cut', 'player_dagger_cut',
    'player_bow_draw', 'player_ranged_release', 'player_arrow_hit']) assert.ok(DEFAULT_SOUND_PACK_FILES[key]?.length >= 3, key);
});

test('each weapon swings with its own sound', () => {
  assert.equal(selectCombatSwingSound({ family: 'sword', hasSound: all }), 'player_sword_swing');
  assert.equal(selectCombatSwingSound({ family: 'dual_blades', hasSound: all }), 'player_dagger_swing');
  assert.equal(selectCombatSwingSound({ weaponPath: 'ranged', family: 'bow', hasSound: all }), 'player_ranged_release');
  assert.equal(selectCombatSwingSound({ family: 'sky', hasSound: all }), 'player_melee_swing');
  assert.equal(selectCombatSwingSound({ family: 'sword', hasSound: only('player_melee_swing') }), 'player_melee_swing');
  assert.equal(selectCombatSwingSound({ family: 'sword', skillId: 'sword_triple_slash', hasSound: all }), null);
});

test('each weapon cuts with its own sound; misses are silent', () => {
  assert.equal(selectCombatImpactSound({ family: 'sword', hasSound: all }), 'player_sword_cut');
  assert.equal(selectCombatImpactSound({ family: 'dual_blades', kind: 'critical', hasSound: all }), 'player_dagger_cut');
  assert.equal(selectCombatImpactSound({ family: 'bow', hasSound: all }), 'player_arrow_hit');
  assert.equal(selectCombatImpactSound({ family: 'sky', hasSound: all }), 'enemy_hit');
  assert.equal(selectCombatImpactSound({ family: 'sword', kind: 'miss', hasSound: all }), null);
});

test('the world plays them for the held weapon and the bow draw stops at the release', () => {
  const world = fs.readFileSync('src/components/game3d/GameWorld3D.jsx', 'utf8');
  assert.match(world, /selectCombatSwingSound\(\{ weaponPath, family: heldWeaponSoundFamily\(\)/);
  assert.match(world, /selectCombatImpactSound\(\{ kind: feedbackKind, family: heldWeaponSoundFamily\(\)/);
  assert.match(world, /playActionSound\('player_bow_draw'/);
  assert.match(world, /bowDrawSound\.audio\.pause\(\)/);
});
