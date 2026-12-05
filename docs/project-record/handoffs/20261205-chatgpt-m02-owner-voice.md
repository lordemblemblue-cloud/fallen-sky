# M02 owner voice intake — It Found a Way Through

Project / feature: Fallen Sky, FS-S14 (voice assets), M02 — The Broken Seal.
Owner request: 2026-12-05, edit the uploaded Suno recording and integrate into GitHub.

## Completed outside GitHub

- Source: owner-uploaded `It Found a Way Through.mp3` (404945 bytes, stereo 48 kHz, 22.28 seconds decoded).
- Normalized master: `it-found-a-way-through.ogg`, Opus at 48 kb/s target, 48 kHz stereo, 127908 bytes; measured -18.08 LUFS integrated and -5.44 dBTP. No speed change. The embedded cover image was excluded.
- FFmpeg/ffprobe decoding and loudness measurements completed. Source separation was NOT RUN; absence of music is not verified.
- The binary is supplied separately in the owner chat. The GitHub connector cannot receive the local generated binary directly in this session. Neither original nor edited audio is committed in this PR.

## Canon and playback boundary

Current main's `threadsIntroScript.mjs` makes M02 interactive: m02_meet, m02_twig, m02_wolf, m02_ready and m02_leaving. The Suno prompt was a condensed adaptation, not the full canonical script. Its final line “It found a way through” does not occur in the current runtime line table; do not add a quest trigger or overwrite existing dialogue based on this alone. The woman's label stays “Woman in the Light” until the existing reveal. Preserve all dialogue choices, existing boss transition, story flags, progress, protected bow/dagger animations and music systems.

Potential line matches only after human audition and exact transcript verification:
- m02_are_you_hurt (Hero): Are you hurt?
- m02_how_through (Goddess): Child, how did you get through?
- m02_through_what (Hero): Through what?

The later Suno prompt rephrased these lines, so even these are not confirmed matches. Do not map paraphrases to exact subtitles.

## Next step: reviewed line staging

1. Obtain the normalized OGG from the owner chat; confirm voice-only quality and exact transcript and speakers. If music remains, use a reviewed dialogue-isolated master.
2. Prepare a JSON array of nonoverlapping cues in chronological source order. Each cue has `id`, `speaker`, `text` (exact canonical text), `start`, `end` (seconds), and `reviewed: true`. Review by listening, not by silence detection alone; preserve breaths and pauses. Exclude nonmatching audio.
3. Run `node tools/fallen-sky-story/stage-owner-m02-voice.mjs <master.ogg> <cues.json> <new-staging-dir>`. Requires ffmpeg and ffprobe. This outputs individual OGG clips and a manifest patch, never writing live files.
4. After audition, copy staged clips to `public/audio/fallen-sky/story/` and merge only verified mappings into `voices.json`; commit the binary clips and manifest together. Preserve unrelated mappings. If the owner wants the adapted lines in the quest, obtain explicit approval for their exact placement and subtitle/choice changes first.
5. Verify M02 line duration and subtitles, speaker selection, skipping, fallback when playback fails, and all choices. Runtime presently reads HTML audio duration immediately, which may not yet be known; check for overlapping lines and fix synchronization in a focused follow-up if reproduced. Gaze, facial expression and lip sync are not implemented in this intake; connect only to existing actor capabilities, not invented animation assets.

Tests: audio conversion and probing executed locally. Import script native execution, repository lint, browser playback and in-game visual QA NOT RUN in this session. No main merge or deployment. Asset provenance: owner-provided Suno file; confirm production usage rights before publication.
