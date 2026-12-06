# M02 owner voice intake — ElevenLabs replacement (2026-12-05)

Project / feature: Fallen Sky, FS-S14 (voice assets), M02 — The Broken Seal.
Owner approved replacing the earlier Suno take with the eight newly supplied ElevenLabs clips in the existing PR #729. This supersedes the previous Suno master and cue-splitting plan.

## Assets and preparation

Eight source files, mono MP3 at 44.1 kHz, 474223 bytes in aggregate. Converted locally to mono 48 kHz Opus in OGG with target -18 LUFS, -2 dBTP and 48 kb/s target; retained original speed and internal pauses. Eight files total 126828 bytes, 20.653 seconds including container padding. No music added; music/source isolation and human audition of every exact word are not independently certified. The pack is supplied in the owner chat as fallen-sky-m02-elevenlabs.zip. The connector cannot directly transfer these local binary files in this session; no binary clip or live voice manifest update is committed yet.

## Proposed voice placement

Text/speakers inferred from the owner's earlier prompt and the labelled uploads; verify exact wording and speaker by audition before installation. Six clips replace the initial mandatory M02 meeting exchange, two precede the existing readiness exchange, and the original choices, wolf encounter, twig exchange, transition, journal, combat and rewards stay intact. The earlier proposed hero line about the creature has no matching separate upload, so the existing wolf dialogue remains. The woman remains labelled “Woman in the Light” until the existing reveal. No new progression trigger on the final phrase; the established quest logic remains authoritative.

| ID | Speaker | Proposed text |
|---|---|---|
| m02_owner_hold | Goddess | Come on… just a little further. |
| m02_owner_okay | Hero | Hey… are you okay? |
| m02_owner_arrival | Goddess | Wait… how did you get here? |
| m02_owner_mean | Hero | What do you mean? |
| m02_owner_home | Goddess | Listen… you need to go home. |
| m02_owner_road | Goddess | Stay on the road, okay? If you hear something, don't follow it. |
| m02_owner_impossible | Goddess | No… no, that's not possible. |
| m02_owner_through | Goddess | It found a way through. |

## Implementation

- m02OwnerVoice.mjs: isolated line table with actual encoded durations and SHA256 fingerprints; all-eight manifest guard and two beat overrides. Canonical script remains unchanged and is the fallback.
- threadsDialogue.mjs: optional owner pack selection; uses known audio duration for new clips instead of stretching spoken time to reading time. Existing skip and choice behavior retained.
- threadsStoryRuntime.mjs: activate only with complete matching manifest and available audio callback.
- stage-owner-m02-voice.mjs: replaces the old Suno splitting tool. After listening and confirming transcript, extract the supplied ZIP and run from the repository root: `node tools/fallen-sky-story/stage-owner-m02-voice.mjs <extracted-pack> --reviewed`. It validates all eight binary hashes before copying; preserves unrelated manifest mappings; refuses to overwrite different files. Commit the eight OGGs and voices.json together after tests. No source file is needed at runtime outside the repository.
- m02OwnerVoice.test.mjs: focused fallback, beat, timing, skip and choice tests.

## Status / acceptance

Audio encoding and ffprobe inspection performed locally; repo Node test execution, lint, full build, browser audition and live NPC visual/lip-sync checks NOT RUN. Verify exact subtitles (including the proposed speaker assignments), actual file presence, audio failure fallback, volume relative to exploration/combat and complete M02/M03 progression. No added gaze/facial animation; those are separate work. No combat, map, protected bow/dagger or music changes. No merge or deployment. Keep PR draft until actual audio files are committed and tested. Confirm production rights for the supplied voices before publication.
