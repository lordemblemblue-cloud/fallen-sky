# SYS01 — Staging and game entry acceptance review
Status: isolated engineering review candidate; not production authorization. 
Base main: c52d877e117df0965f332f36c966c197b1e6fe45. Owner queue SYS01–SYS12; current review SYS01, reserved next SYS02. Evidence thread #512. This document alone is the exclusive path; no runtime, save, index, registry, terrain, renderer or economy edits.

## Baseline and decision
Keep FALLEN_SKY_PLATFORM_MODE=true until R136 T00 and explicit integration approval. The 24 m staging plane is a safety boundary, not the final forest. Do not activate legacy Three Roads, bypass guest-only entry, auto-migrate legacy quest saves, or enable unapproved content. The planned path is staging -> approved P01 preflight -> explicit entry -> safe spawn acknowledgement; any preflight failure retains staging without advancing the story. No fallback to a disabled campaign.
 
| Existing source | Verified blob | Current evidence |
|---|---|---|
| src/components/game3d/worlds/temporaryPlatform.mjs | 29fe20872944feb51110e2d75d904633aa6929b3 | Flag true, 24 m plane, clamping at 11.2 m |
| src/pages/GameView.jsx | cc2edc8eb881a577736de6025c052aaa358d8dd9 | Forced initial region, guarded creator/resume/admin workflows |
| src/components/game3d/GameWorld3D.jsx | 8fc96f4b8eb2721662d8e05f5cfa65316ece0c36 | Flat platform mode suppresses enemy and quest NPC spawns |
| src/components/game3d/worldCheckpoint.mjs | 73f07ba515a8218e6e40dd18333d5196fb9818e1 | wolfveil/forest location only; not campaign authority |
| src/components/game3d/narrative/openingFixtureHost.mjs | 624b839a81743b01ee199d26881420be7cd67891 | Fixture checkpoint restorable:false |

## Gate checklist
All gates below are proposed acceptance conditions, not newly approved interfaces.
- G01 owner signs exact P01 activation scope and target build; R136 T00 receipt and terrain handoff confirmed.
- G02 immutable session fence captures owner/guest-private authority, character, campaign, cycle and generation. Reject stale async callbacks and cross-character resume. Guest play stays available; never treat browser-provided owner IDs as authenticated.
- G03 runtime owner verifies region asset version, collision/navmesh, finite spawn transform, world readiness, controls and safe return. No client boolean alone authorizes entry.
- G04 loading UI reports observed progress, retains safe platform if load fails, supports bounded cancel/retry, and never silently jumps to legacy world.
- G05 commit first legitimate entry evidence only after spawn acknowledgement; suppress duplicate receipts on retries and reject unknown IDs. Initial stage is separate from M01 story acceptance.
- G06 test failure recovery for disconnect, scene disposal, device switch, reload, save conflict, missing asset and malformed coordinates. Prior safe state remains intact. World checkpoint is not a quest aggregate.
- G07 prove no enemy, NPC quest, reward or obsolete teleport path accidentally activates on staging; no forced camera, auto-equip or automatic objective completion.
- G08 verify build/lint/security checks on exact candidate; real desktop/mobile, WebGPU/fallback and Base44 permission tests required before release. Rollback leaves staging flag and valid saved state intact.

## Evidence and limits
Baseline native Node v22.16.0 temporary platform module checks: 6 tests, 6 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo. Six cases: flag and dimensions, region equality, finite clamp, invalid clamp, exact boundary, invalid/outside rejection. Previous issue #512 records duration 125.64239 ms. Separate prior checkpoint slice: 9/9 simulated storage cases. Opening fixture sequence: 32/32 synthetic events, not real gameplay; Phase75 graph 450/450 assertions, not a playable campaign. R141/R142 local SQLite reference evidence is not Base44 atomicity proof. See #512 comments 7249617336, 7249786568, 7249843590. No new native test run claimed for this document. Full repo build, lint, browser, physical GPU, Base44 scan and production acceptance NOT RUN.

## Failure matrix (planned)
| Trigger | Required behavior | Status |
|---|---|---|
| Unapproved region or unknown entry ID | Stay staging; no story or reward writes | NOT RUN |
| Asset load fails or collision absent | Keep safe position; retry/cancel | NOT RUN |
| Character changes while loading | Discard stale callback, no cross-slot projection | NOT RUN |
| Duplicate acknowledgement | Same entry receipt; no duplicate progression | NOT RUN |
| Save fails or is corrupt | Retain last valid state, explicit recovery | NOT RUN |
| Renderer fallback | Same entry gate, no bypass | NOT RUN |
| Exit or reload before commit | Safe staging restore; no fabricated objective | NOT RUN |
| Legacy test menu enabled | Must not permit unapproved quest or map activation | NOT RUN |

## Dependencies and ownership
WP-FS-S1 / WP-FS-07 and R130–R137 remain primary authority. PR #320 touches shared GameView/GameWorld and legacy quest test paths, so no production edit here. Terrain owner supplies actual surveyed anchors; security/WebGPU owner supplies guest permission and renderer evidence. SYS09/10/11 owners must coordinate durable evidence, rewards and scope migration; no live authority inferred from local fixtures. The board remains globally unreconciled. This file does not release any other agent's scope.

## Handoff
Review this isolated acceptance matrix before implementing or granting production entry. Next reserved SYS02: standalone dispatch acceptance review only; canonical IDs and existing Phase45/53/73 gate, no mount, no legacy fallback. Do not promote until fresh main/workboard checks and review handoff. Production SYS01 acceptance remains 0/1; review dossier ready for review, not system complete. No merge or deployment authorized.
