# Dodge: further, out of a combo, and blended (owner request, 2026-12-07)

You asked (16:33 EST):

> when you're dodging, you don't really go nowhere ... animations need to be put on a better timer with a animation
> montage, which it transitions to one animation to another, and possibly can mix two animations together ... if
> you're doing a combo and you want to dodge, you should be able to dodge out that combo ... double tap one of the dodge
> keys and dodge, and it seems like everything is flowing smoothly

The rest of that request (map, teleports, sky lands, bosses, XP, groups, steps, spells) is PR #760. This part is a
separate PR, because AGENTS.md protects the bow and dagger combo systems and their dodge-cancellation. Your message is
the permission for this change, but the rule also says such a change is not merged without your approval.

## What changes

| | Before | Now |
|---|---|---|
| How far a dodge goes on the ground | 2.35–3.54 m in about 0.6 s: roughly walking pace (walk 4 m/s, run 9 m/s) | 5–6.2 m. Each clip's own measured travel ×1.6, kept inside that range |
| How far a dodge goes in the air | the same 2.35–3.54 m | 4.5–5.5 m |
| Dodging during a combo | refused until the swing's cancel point, after its hit had landed | accepted at any moment. A swing cut before its hit lands nothing. A hit that already landed stays |
| Dodging during a bow shot | the same wait | accepted at any moment |
| Blend into the dodge | 0.045 s, a near snap | 0.09 s with an ease. Out of a swing, 0.13 s, so the strike's pose and the dodge's pose mix for a moment |
| Double-tap a direction (W, A, S, D, or a chord such as W+D) | dodged, but not mid-combo | dodges mid-combo too, in that direction |

Still refused, as before: riding, dead, swimming, gliding, falling, and a hit reaction.

How the travel works:
- Dodges from the authored packs move along their own travel curve, now stretched to the new distance.
- Other dodges move at a steady speed over the first 90% of the clip (at most 0.68 s), then settle. The clip ending can
  no longer cut off the last frame of travel.
- The blink's trail is laid over the same distance the body travels.

## What does not change

- The combo clips, their hits, their cancel points, chain windows and timings.
- The dodge clips themselves and `packDodgeTiming.mjs`.
- The legs under a swing: they already keep walking or running under the upper body's strike (the locomotion underlay,
  2026-11-19). That is the "mix two animations together" part for attacks; this change adds it for the dodge.
- Spells were not part of this. Whether a dodge can cut a spell's own cast animation is unchanged.

## Where it lives

- `src/components/game3d/player/dodgeMontage.mjs` (new): the numbers above, in one place.
- `player/LunaDashboardPlayerController.jsx`:
  - the dodge cuts a swing at any moment;
  - the eased blend;
  - the steady-speed travel over the requested distance.
- `player/CorePlayerStateMachine.jsx`: the combat state machine lets a dodge start over an attack, a combo or a cast.
- `GameWorld3D.jsx`: the double-tap dodge asks for the new distance and lays the trail over it.

## Checked

- `tests/game3d-dodge-montage-20261207.test.mjs`: 11 of 11 pass. They cover:
  - the distances;
  - what a dodge may cut;
  - the state machine;
  - a real controller: the full distance covered, the authored pack's full distance, a combo cut before its hit landing
    nothing, the blend, riding and death refused;
  - the wiring.
- Eight existing tests asserted the old wait-for-the-cancel-point rule. They now assert your rule:
  - air dodge: four tests (three run on both bodies, the female and male fused models). The fourth also fails on main
    for an unrelated line, and still does;
  - blink dodge: two tests;
  - weapon montage: one test;
  - Phantom Blade: one test.
- The 19 dodge, blink, combo, montage and Phantom Blade test files: 212 tests, 13 failures, the same 13 as main.
- Not played live.
