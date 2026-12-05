# Fallen Sky — Moonlit Valleys exploration handoff

PR #698 merged concurrently before the exploration changes. This follow-up branch is based on current main and contains the separately ported exploration changes. Do not merge until the two exploration MP3s are present and battle MP3 availability is verified. Previous battle asset paths: public/audio/fallen-sky/battle/moon-goddess-lullaby-01.mp3 and moon-goddess-lullaby-02.mp3.

## Owner expansion — Moonlit Valleys world exploration (2026-12-04)
Follow-up branch, code only. The owner provided two original exploration MP3s and asked for quiet background music, uninterrupted by equipment/inventory/pause UI, smooth battle handoffs, playback-position resume, and sequential repeating playlists.

GameView enables the soundtrack only in the world phase, preserves menu theme and nature ambience ownership, and forwards existing music-volume and unlock events. The shared playlist transport now supports independent gain, fades, and reset policy. Exploration pauses on regular combat and resumes its saved position even after long combat; boss start immediately silences both non-boss playlists. The existing regular battle five-minute reset stays. Exploration gain .4 and regular battle gain .55 multiply the existing slider (default .5 => .20/.275). These are proposed starting mix levels, not a measured match to the reference video. Exploration fades in 1500 ms and out 1200 ms; battle fades remain 400/1500 ms. Inventory, pause and equipment UI do not change world phase. No SFX or gameplay changes in this expansion.

Required exact files from fallen-sky-exploration-audio-assets.zip (extract into repository root):
- public/audio/fallen-sky/exploration/moonlit-valleys-01.mp3 — Moonlit Valleys.mp3, 4449476 bytes, SHA256 2af67cf187093a94c9eb02f747b82f0d5f6ac82546fae1afaae0c931a81008a4
- public/audio/fallen-sky/exploration/moonlit-valleys-02.mp3 — Moonlit Valleys (1).mp3, 4795286 bytes, SHA256 4c31b947391e4d7c94588c6d4660fb2681681a2d0c930e61568a9e4c06cf1174

Both exploration files are still absent from GitHub; the connector does not transfer attached binaries. All four MP3s are required. 12/12 simulated controller checks passed against branch modules (quiet gain, rotation, same-position resume, fades, volume mute, direct boss priority, boss exit, teardown, menu exclusion). Added tests/fallenSkyExplorationMusic.test.mjs; actual Node test runner, lint, build, current-main reconciliation, actual browser playback and SFX mix NOT RUN. Verify inventory, pause, weapon equips, empty swings, regular enemies, bosses, track completion, rapid reentry and login/logout in live preview before merge. Keep this branch unmerged pending binary assets and live checks.
