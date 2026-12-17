# Jedi Outcast — full local installation hub entry (native edition)

Project / feature: Adam X Eve Games hub, fourth game (GitHub issue #854).
Branch: codex/outcast-full-local-campaign-20261216, from main 5c9798415a578d325561ea94d3413112d03c54df; draft PR for owner review only.
Approved: owner requested placement next to the existing three titles and full original game migration, 2026-12-16.
Scope: native launch of user-provided, authorized original installation. This does not recreate or distribute the original game and does not include the separate Aster Rift prototype.

Completed on proposed branch:
- Fourth hub tile, isolated /jedi-outcast setup route, browser-only inventory, fixed per-user Windows native launch requests for campaign and multiplayer.
- Downloadable Windows helper copies every file and empty directory from the selected source tree to a new private local installation, checks SHA-256 against each source file, checks base archive directory readability and detects non-empty map entries, rejects overlapping source/destination, refuses existing destination and reparse points. Optional expected manifest validates local relative paths and sizes against a user-held download inventory. It never sends files or private paths to the web app. Archive entry counts are not mission-completion counts.
- Explicit confirmation before creating user-specific launch registration. Only fixed locally configured executable names and working directory; no browser URI args, no escalation, no script-policy changes, no downloads, no extracted game assets, no original game content committed.
- Uninstall removes launcher registration, not game files. RegisterExisting permits using an authorized already-installed folder without copying.

Files changed: catalog and cross-scroll component, isolated route/setup and manifest components, Windows migration helper, focused tests, this handoff. No change to protected character menu, Fallen Sky gameplay/server settings or Fantasy Battle release flag.

Tests performed:
- node --test tests/games-hub-cross-scroll.test.mjs tests/local-game-launch.test.mjs: 19 passed, 0 failed (touched-code scratch checkout plus unchanged art/source fixtures).
- Windows PowerShell parser and actual CopyOnly validation on a synthetic, non-executable 9-file installation: archive directory inspection 4 synthetic archive entries; copy SHA-256 equality and empty-directory preservation PASS; refusal to overwrite existing destination and copy inside source PASS. Expected synthetic inventory validation PASS; missing expected item rejected PASS; verified copy with manifest PASS. No registry changes or executable launch were performed.
- Full app lint/build and live browser QA: not run; partial checkout. Original game runtime/campaign verification: not run (full local authorized installation not discovered on PC).

Remaining / next step: user obtains complete authorized local game folder, runs helper with expected local snapshot if available, then campaign boot/save-load, representative mission transitions, multiplayer and end-to-end launch checks. Do not claim every mission has been played. Owner must review PR, merge and sync Base44 preview. The separate original Unreal project remains private until specifically authorized. Do not publish original game binaries, game contents, private Drive URL, paths, or private metadata in the app.

Missing information: complete local authorized installation path; see issue #854.
