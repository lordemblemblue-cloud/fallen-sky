# Hand-back: weapon sounds from the owner's recordings (Claude, 2026-12-05)

## Project / feature
Fallen Sky combat sounds. Owner, 2026-12-05 19:58 EST: "The sound effects that were done for the bow are horrible.
The sound effects that were done for the dagger are horrible. The sound effects that were done for the actual sword
are horrible." These were the code-generated sounds of PR #730 (`tools/game3d/weapon-sounds/synth_weapon_sounds.py`:
filtered noise, modal steel, a plucked string; no recordings). Asked what should replace them, the owner chose: use
my recordings.

## Completed
- Every sword, dagger and bow sound is now the owner's own recording or cut from one (the pack's swing, whoosh and
  impact files, themselves from "Sword attack sound.mp3", the 15-hit whoosh file, "Use for sword attack or use to make
  a new sound.mp3" and "3 hit combo.mp3"):
  - sword swing: the sword swing (2) and the mid-register whooshes (2), as they are;
  - sword cut: the blade impacts and combo hit 1, lead-in shortened so the hit lands with the blow;
  - dagger swing: the high whooshes 1.14-1.24x faster (higher, 0.20-0.24 s), 1.5 dB quieter;
  - dagger cut: the lighter impacts 1.06-1.12x faster, 0.3 s;
  - bow release: the sharp whooshes 1.35-1.4x faster, 0.15 s; arrow hit: combo hits and the light impact slower
    (0.86-0.9x), short;
  - the generic melee swing (fan, fists) is the pack's set as before #730.
- Levelled to sit with the pack's own files (they measure -18 to -20 LUFS max momentary; the new ones about -18 to -21, the bow release quietest).
- A critical blow plays the owner's heavy impact again (#730 had replaced it with the weapon's ordinary cut).
- The bow draw has no built-in sound: there is no recording of a bow being drawn. Its hook is unchanged (it starts
  on the draw and stops at the release); an upload of "Bow Draw (Charge)" in the admin sound manager gives it one.
- The synthesis tool and its 12 unused files are removed (re-running it would have overwritten the new files).
  `derive_owner_weapon_sounds.py` rebuilds the derived files and their manifest entries; a second run gives identical
  bytes.

## Evidence
- `tests/game3d-weapon-sounds.test.mjs` 5/5 (new: every weapon file traces back to an owner recording in the
  manifest, nothing synthesized; dagger swings shorter than sword swings; crits keep the heavy impact).
- The 37 test files that touch sounds, the sound pack or the weapon wiring: the same 17 failures on main and on the
  branch (none new). Run with three.js r171 staged from the owner's local `node_modules`.
- A 15 s listening preview (sword, dagger, bow pairs) was sent to the owner in the chat. NOT played live; ESLint not run.

## Next step
Owner: listen in game with each weapon. If a set still misses, the sounds to replace are named per key in the admin
sound manager (Sword Swing, Sword Cut, Dagger Swing, Dagger Cut, Ranged Release, Arrow Hit, Bow Draw); a new recording
per key can also be cut into the pack with the derive script.

## Files changed
`public/game3d/audio/` (16 derived files rewritten, 12 generated files removed, `manifest.json`),
`src/components/game3d/audio/defaultSoundPack.mjs`, `src/components/game3d/combat/CombatSoundRouter.mjs`,
`src/components/game3d/combatAudioStore.jsx` (the bow draw's admin note), `tools/game3d/weapon-sounds/` (derive script
added, synthesis tool removed), `tests/game3d-weapon-sounds.test.mjs`, `docs/project-record/FALLEN_SKY_RECORD.md`.
Not edited: `GameWorld3D.jsx` and every protected bow and dagger animation, timing and combo file.
