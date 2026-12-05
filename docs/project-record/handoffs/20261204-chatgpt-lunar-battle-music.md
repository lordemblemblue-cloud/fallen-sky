# Fallen Sky lunar battle music — owner request 2026-12-04

Draft PR #698. Audio-only upgrade to the existing combat music controller. Two owner-provided versions of Moon Goddess's Lullaby; keep the legacy gameplay flag/mastery events, boss track, animations, combat damage, renderer, and entry/exploration audio owners.

Changes: regularBattleMusic.mjs manages lazy single-element rotation, 400 ms fade-in, 1500 ms fade-out, five-minute reset, paused-position resume, cleanup; CombatMusicTrigger.jsx separates the existing gameplay event listeners from music activity; GameWorld3D.jsx, EnemyPlayerSpawner.jsx and rogueAttackBridge.jsx add only observational audio signals at existing hostile target resolution and actual AI attacks. Boss start immediately silences the regular soundtrack to avoid simultaneous playback, boss stop releases suppression. Five-second activity timeout is retained from the original controller. Do not interpret generic HP drops, weapon use, XP, or input as music triggers.

## Required assets — NOT in GitHub yet
Copy the exact owner files from the provided fallen-sky-battle-audio-assets.zip into the repository root, preserving paths:
- public/audio/fallen-sky/battle/moon-goddess-lullaby-01.mp3 (Moon Goddess's Lullaby.mp3), 5041584 bytes, SHA256 84a3e53fd164b4cdda13028d376952faf714e53a9971b22d7efd5590049b6f79
- public/audio/fallen-sky/battle/moon-goddess-lullaby-02.mp3 (Moon Goddess's Lullaby (1).mp3), 4982129 bytes, SHA256 df4e46b018145d4f4e665179470463b7e0237b991cdd35dabdc64a3d947943ce

GitHub connector text-only writes did not transfer the MP3 binaries. Do not merge before both exact files are present, served correctly, and regression checks pass. No direct changes to main.

## Validation
12/12 assertions passed in isolated JavaScript execution of the fetched branch audio module, with simulated clock/media, including rotation, resume, reset, fade, dummy/party/boss exclusions and teardown. Node test file committed; full repo test/build and actual browser/preview/audio playback NOT RUN. Test actual hostile regular AI, empty swings, dummies, friendly/party, death, boss transitions, and rapid reentry in the live preview before merge. Coordinate shared file changes with existing agents and rebase on current main as needed.
