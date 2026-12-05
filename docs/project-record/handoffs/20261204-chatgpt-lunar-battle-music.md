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

## Owner expansion — Moonlit Valleys world exploration (2026-12-04)
Same draft PR #698, code only. The owner provided two original exploration MP3s and asked for quiet background music, uninterrupted by equipment/inventory/pause UI, smooth battle handoffs, playback-position resume, and sequential repeating playlists.

GameView enables the soundtrack only in the world phase, preserves menu theme and nature ambience ownership, and forwards existing music-volume and unlock events. The shared playlist transport now supports independent gain, fades, and reset policy. Exploration pauses on regular combat and resumes its saved position even after long combat; boss start immediately silences both non-boss playlists. The existing regular battle five-minute reset stays. Exploration gain .4 and regular battle gain .55 multiply the existing slider (default .5 => .20/.275). These are proposed starting mix levels, not a measured match to the reference video. Exploration fades in 1500 ms and out 1200 ms; battle fades remain 400/1500 ms. Inventory, pause and equipment UI do not change world phase. No SFX or gameplay changes in this expansion.

Required exact files from fallen-sky-exploration-audio-assets.zip (extract into repository root):
- public/audio/fallen-sky/exploration/moonlit-valleys-01.mp3 — Moonlit Valleys.mp3, 4449476 bytes, SHA256 2af67cf187093a94c9eb02f747b82f0d5f6ac82546fae1afaae0c931a81008a4
- public/audio/fallen-sky/exploration/moonlit-valleys-02.mp3 — Moonlit Valleys (1).mp3, 4795286 bytes, SHA256 4c31b947391e4d7c94588c6d4660fb2681681a2d0c930e61568a9e4c06cf1174

Both exploration files are still absent from GitHub; the connector does not transfer attached binaries. All four MP3s are required. 12/12 simulated controller checks passed against branch modules (quiet gain, rotation, same-position resume, fades, volume mute, direct boss priority, boss exit, teardown, menu exclusion). Added tests/fallenSkyExplorationMusic.test.mjs; actual Node test runner, lint, build, current-main reconciliation, actual browser playback and SFX mix NOT RUN. Verify inventory, pause, weapon equips, empty swings, regular enemies, bosses, track completion, rapid reentry and login/logout in live preview before merge. Keep draft.
