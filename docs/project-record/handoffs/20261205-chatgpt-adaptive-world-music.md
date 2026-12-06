# Fallen Sky adaptive exploration/combat soundtrack recovery — 2026-12-05

Owner request: finish incomplete #698. Two exploration and two combat tracks; each playlist retains the exact paused track and position, alternates on natural completion, and resumes independently. Boss music stays separate. Keep the music quiet enough for dialogue, attacks and UI sounds. No substitutions.

## Changes
- adaptiveWorldMusic.mjs: separate playlist transports, 0.35 exploration and 0.45 regular battle gain multiplied by existing theme slider. Both retain playback position for the active world session even after five minutes; this intentionally supersedes the earlier five-minute battle reset for this integration. Title and nature ambience remain independent.
- Game3DEntryAudio.mjs: starts exploration only in world phase, stops on login/logout, forwards slider and gesture unlock. In-world inventory/quest/equipment/skill menus do not change phase.
- combatMusicController.jsx: existing regular-hostile activity switches to combat. Exploration fades to zero and pauses once battle starts; combat fades out and pauses when the existing five-second idle timer expires, while exploration resumes. Boss entry silences both immediately, boss exit resumes exploration. No changes to actual combat flags, damage, AI, skill mastery, animations, world or quest code.
- regularBattleMusic.mjs: reusable transport with configurable reset, fade and volume; legacy default reset stays compatible. Recover from autoplay restriction on user gesture; failed battle file does not permanently suppress exploration.

## Required files (missing from main and this branch)
Place the original tracks at:
- public/audio/fallen-sky/exploration/moonlit-valleys-01.mp3 — Moonlit Valleys.mp3
- public/audio/fallen-sky/exploration/moonlit-valleys-02.mp3 — Moonlit Valleys (1).mp3
- public/audio/fallen-sky/battle/moon-goddess-lullaby-01.mp3 — Moon Goddess's Lullaby.mp3; 5041584 bytes, SHA256 84a3e53fd164b4cdda13028d376952faf714e53a9971b22d7efd5590049b6f79
- public/audio/fallen-sky/battle/moon-goddess-lullaby-02.mp3 — Moon Goddess's Lullaby (1).mp3; 4982129 bytes, SHA256 df4e46b018145d4f4e665179470463b7e0237b991cdd35dabdc64a3d947943ce

Prior chat upload/archive references were recovered but their bytes were not accessible in the current session or searchable library. Request reattachment of the four MP3s (or both original asset ZIPs) for exact asset transfer. Do not use placeholder tracks.

## Validation / hand-back
20/20 new mixer checks and 12/12 existing regular battle checks passed in isolated JavaScript execution using the actual fetched branch module code and simulated media/clock. Entry lifecycle simulated check passed (title paused, world start/stop, slider and unlock). Committed focused Node tests, native Node runner, lint, full build, real audio/browser, Base44 preview and live battle/boss checks NOT RUN. Confirm all four media files return playable audio; run node --test tests/fallenSkyAdaptiveMusic.test.mjs tests/regularBattleMusic.test.mjs tests/game3d-entry-audio-and-movement.test.mjs and npm run lint. Verify real in-world dialogue/SFX mix, idle timer, menus, both natural rotations, repeated combat, boss music and death/logout. Do not merge this draft while assets are missing. No direct main edit or deployment. Coordination #731.
