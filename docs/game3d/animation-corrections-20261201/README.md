# Owner animation correction — 2026-12-01

The owner wants responsive dagger/bow dodges with Sumi-e, horizontal air travel, normal jump apex at least 4.86 m, real takeoff/fall/landing, the original unarmed idle and athletic sprint, and a bow which follows animated hand orientation. The latest clarification explicitly retains natural subtle body turning, not a rigid upright torso.

![Natural turning, sprint and bow grip reference](locomotion-and-bow.svg)

![Directional dodge, jump and landing reference](dodge-and-jump.svg)

These are original schematic technical illustrations, not in-game screenshots and not new animation assets.

## Implemented in this branch
- Reduce procedural turn bank from 0.22 rad (12.6°) to a speed-sensitive target cap of 0.045 rad (2.6°) walking and 0.075 rad (4.3°) running, half in strafing. Natural animation motion, yaw, feet and directional blend are preserved; no new bank during aim or busy montage.
- Prefer explicit native unarmed idle, preserve the explicit unarmed FBX if retargeted successfully, retain validated canonical montage priority and fallback for other slots.
- Bow inventory GLB: prefer actual animated hand bone; calibrate unsolved fallback once in hand-local space instead of forcing forward orientation every frame. Existing solved grip, equip authority and local asset allowlist unchanged.
- Revise the existing both-body turn regression for subtle caps, sign, settling and strafe.

## Not implemented in this branch
- Controller idle variant gating (PR #73 overlaps that section), original athletic sprint asset identification and Shift routing, dodge timing/VFX and horizontal air physics, 4.86 m normal jump, and live jump/fall/landing verification. Existing claims and open world PRs remain intact. The older studio branches compare ahead=0 relative to main, but the review claims and shared interfaces are not silently released. See issue #513 comments 7318342008 and 7318567687.
- Exact original sprint is not proven. Commit 1d61f5a documents the old native Run has less lean and chest twist than the Longbow Sprint, which is a candidate for inspection, not a verified exact asset.
- The two diagrams describe desired behaviors; they do not assert completion of outstanding fixes.

## Verification
Source diffs/readback and scope review only; no full checkout, lint, dependency tests, browser playtest or WebGPU/WebGL visual verification available in this session. The revised regression is proposed and needs CI. No deployment or direct push to main.

## Scope and handoff
Task OWNER-20261201-ANIMATION-PRESENTATION; branch `fix/fallen-sky-animation-presentation-20261201`. Controller changes limited to TURN_LEAN and leanIntoTurn; PR #73 does not change those sections. No combat authority, equipment state, world, terrain, economy or animation asset mutations. Existing agents' claims retained. No next reservation.
