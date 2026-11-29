# SYS02 — Story ID and quest dispatcher acceptance review
Status: isolated engineering review; no live mount, shared interface change, quest activation, or production approval.
Base main: c52d877e117df0965f332f36c966c197b1e6fe45. Evidence issue #512. SYS01 draft #541 handed off for review; SYS03 reserved next for documentation only.

## Existing boundaries and source pin
| Source | Blob | Role |
|---|---|---|
| src/components/game3d/narrative/storyQuestGate.mjs | c2050b479acf270f52741471fb7307402db2f588 | Phase73 isolated gate |
| src/components/game3d/narrative/openingQuestAdapter.mjs | 410eeb9e2f9c2ef4a48bcb3bcaa57b0419badd4b | Phase45 isolated event journal |
| tests/fallenSkyStoryQuestGate.test.mjs | b65d7bcc5d971fbc652e7d1f971d483a05844089 | Existing 51 scenario cases |
| src/components/game3d/useQuestStore.jsx | cb73789322f3321de557bb42c1a9f60d007ff52c | Legacy path; unknown ID completion and unscoped fallback reproduced in #512 |

See Phase73 PR #441 and docs/project-record/handoffs/20261127-chatgpt-phase73-story-id-guard.md. The story gate is not mounted and is not authentication, reward or durable persistence authority. No production catalog is implicitly enabled.

## Dispatcher policy proposal
Use an explicitly selected trusted lane, never a fallback chain. Route only registered and approved content for its lane. Canonical registry classification is advisory, not an authorization decision. M01–M06 and S01–S08 (14 IDs) are fixture-compatible; 111 other canonical IDs are not supported by this gate, including all discoveries. Default definitions empty. Keep existing legacy content isolated and do not silently restore or rewrite it. Discovery and paired reality have a separate authority boundary. Reject unknown or disabled requests, malformed fields, missing prerequisites, wrong realm, stale revisions and unauthorized identity without side effects.

Proposed flow: authenticated or validated private guest scope -> approved lane and catalog revision -> verified gameplay observation -> scoped event adapter -> conditional durable write -> committed receipt -> read-only UI projection. The UI may express intent only, not supply definitions, objective completion truth, XP, rewards or trusted identity. Campaign scope must include actual cycle and session fence at the host; current gate uses ownerId, characterId, campaignId only and is not itself a secure identity binding.

## Acceptance matrix
| Check | Expected | Evidence |
|---|---|---|
| Canonical classification | Exactly 125 known IDs; 14 fixture-supported, 111 unsupported | Exhaustive classification executed |
| Unknown and legacy IDs at story gate | Reject; no implicit legacy dispatch | Existing cases passed |
| Empty/disabled catalog | Fail closed | Existing cases passed |
| Caller definitions/rewards or exotic fields | Reject exact-shape violations | Existing cases passed |
| Foreign owner/character/campaign | Reject read/write/decode | Existing cases passed |
| Event revision and duplicate identity | Reject stale/conflicting; exact retry safe | Existing cases passed |
| Ordered prerequisites and reality | Preserve required M01 completion before M02 | Existing cases passed |
| Objective before completion | Incomplete or unknown objective rejected | Existing cases passed |
| Trusted host, actual server evidence and session generation | Reject spoofed owner, replay across session/cycle and forged observations | NOT RUN; integration pending |
| Production dispatcher chooses lane before dispatch | Story rejection cannot reach legacy accept/complete | NOT RUN; integration pending |
| Durable journal and reward receipt | Atomic or verified recoverable write; no fabricated success | NOT RUN; integration pending |
| UI and browser regression | Questbook reflects confirmed read view; guest and staging unaffected | NOT RUN |

## Regression evidence
This review re-fetched exact sources and executed the existing 51 scenario bodies in isolated V8, using strict Object.is and exception assertions: 51 passed, 0 failed. Exhaustive additional classification enumerated M01–M20, S01–S55 and D01–D50: OPENING_SUPPORTED=14, NOT_YET_SUPPORTED=111, UNKNOWN=0. No native node:test run in this pass. Prior #512 supplemental gate 14/14 and Phase53 host evidence are separate checks, not additive unique coverage. No full checkout, build, lint, deployed gameplay, provider atomicity or Base44 clearance claimed.

## Implementation guardrails and handoff
Before any live wiring, obtain R136 T00/owner authorization and explicit shared runtime ownership. Keep platform unchanged. Coordinate legacy quest owner #517, opening narrative #493, optional/discovery owners, security/WebGPU and save/reward authority. Preserve existing stores until approved migration; do not auto-import unscoped saves, auto-reward historical completion or accept unknown caller IDs. Do not use fixture booleans as real evidence. Keep Phase53 receipt and quest journal together with durable checkpoint and verified reward entitlement; prove real provider concurrency separately from SQLite reference. Review the new dispatcher integration with negative tests, exact commit and rollback before activation.

SYS02 documentation candidate ready for owner review only; production acceptance 0/1. Next SYS03 isolated opening quest acceptance review, after fresh workboard checks and handoff. No merge/deployment authorized.
