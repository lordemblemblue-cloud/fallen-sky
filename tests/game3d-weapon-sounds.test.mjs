// Weapon sounds (owner, 2026-12-05): the sword, the daggers and the bow each have their own swing and cut, all cut from
// the owner's own recordings (the code-generated set was "horrible"): tools/game3d/weapon-sounds/derive_owner_weapon_sounds.py.
// The bow's draw has no built-in sound until the owner uploads one; its hook still stops at the release.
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
    'player_ranged_release', 'player_arrow_hit']) assert.ok(DEFAULT_SOUND_PACK_FILES[key]?.length >= 3, key);
});

test('every weapon sound is the owner\'s recording or cut from one; nothing generated', () => {
  const manifest = JSON.parse(fs.readFileSync('public/game3d/audio/manifest.json', 'utf8'));
  const byFile = new Map(manifest.files.map((f) => [f.file, f]));
  const ownerOf = (file) => {
    const f = byFile.get(file);
    if (!f || typeof f.source !== 'object') return null;
    return f.source.file || (f.source.packFile && ownerOf(f.source.packFile)) || null;
  };
  for (const key of ['player_melee_swing', 'player_sword_swing', 'player_dagger_swing', 'player_sword_cut',
    'player_dagger_cut', 'player_ranged_release', 'player_arrow_hit']) {
    assert.deepEqual(manifest.keys[key], DEFAULT_SOUND_PACK_FILES[key], `${key}: manifest and pack agree`);
    for (const file of DEFAULT_SOUND_PACK_FILES[key]) {
      assert.ok(ownerOf(file), `${key}: ${file} traces back to an owner recording`);
      assert.doesNotMatch(JSON.stringify(byFile.get(file)), /synthesi[sz]ed/, file);
    }
  }
  // the sword and daggers sound different: the daggers' swings are shorter, every one of them
  const seconds = (file) => byFile.get(file).output.seconds;
  const longestDagger = Math.max(...DEFAULT_SOUND_PACK_FILES.player_dagger_swing.map(seconds));
  const shortestSword = Math.min(...DEFAULT_SOUND_PACK_FILES.player_sword_swing.map(seconds));
  assert.ok(longestDagger < shortestSword, `dagger ${longestDagger} s, sword ${shortestSword} s`);
  // no built-in bow draw (no recording of one), and nothing left of the generated set
  assert.equal(DEFAULT_SOUND_PACK_FILES.player_bow_draw, undefined);
  assert.equal(manifest.keys.player_bow_draw, undefined);
  for (const gone of ['swing-sword-real-01.mp3', 'bow-draw-01.mp3']) assert.ok(!fs.existsSync(`public/game3d/audio/${gone}`), gone);
  assert.ok(!fs.existsSync('tools/game3d/weapon-sounds/synth_weapon_sounds.py'));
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
  assert.equal(selectCombatImpactSound({ family: 'dual_blades', hasSound: all }), 'player_dagger_cut');
  // a critical blow keeps the owner's heavy impact; without one, the weapon's own cut
  assert.equal(selectCombatImpactSound({ family: 'dual_blades', kind: 'critical', hasSound: all }), 'enemy_critical_hit');
  assert.equal(selectCombatImpactSound({ family: 'sword', kind: 'critical', hasSound: only('player_sword_cut', 'enemy_hit') }), 'player_sword_cut');
  assert.equal(selectCombatImpactSound({ family: 'sword', kind: 'lethal', hasSound: only('player_sword_cut', 'enemy_critical_hit') }), 'player_sword_cut');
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
