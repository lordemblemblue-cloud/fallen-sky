# Executions (owner request, 2026-12-05)

> "When an enemy HP is low, the player can execute them. Each weapon would have one. The bow, the daggers, and also the
> sword. If the sword doesn't have an execution animation, then you can use one of the daggers. I would say if the enemy
> is at probably 20% HP, it can be executed for additional experience."

## What the player sees

- An enemy at **20% of its health or less**, within reach in front of the hero (2.6 m to its body, a 140° arc), shows
  an **F Execute** prompt at the bottom of the screen. The companion's F Mount prompt steps aside while it shows.
- **F** plays the held weapon's execution. The hero turns to the enemy, the enemy is slid in front (about 1 m) and held
  there, and at the move's blow the enemy dies through the same kill as a strike (death clip, gold, titles, quests,
  the kill-flow counter, the peers' kill), with **+50% of its kill experience** on top. A notice reads
  `EXECUTION · +N bonus XP`.
- While the move plays the hero cannot be hurt and nothing else starts (clicks, skills, dodge, jump, kick, mount).
- Bosses, training dummies, bodies in the air (launch/juggle) and enemies worth no experience give no bonus; bosses and
  dummies cannot be executed at all. No executions in duels, mounted, swimming, gliding or in the air.

## The moves

| Weapon | Move | Source |
|---|---|---|
| Bow | `executionBow` | Archer pack, `02_Attack/19_Execution/01_Execution` |
| Daggers | `executionDagger` | Dagger pack, `02_Attack/19_Execution/01_Execution` |
| Sword | `executionDagger` (borrowed) | no sword execution exists in the packs |

Each pack has several Execution clips (Archer 3, Dagger 4). All of a pack's candidates are fetched (one chunk) and the
one whose hips travel least over the ground is kept, since the enemy is held in place. It is cut in place with the
pack combos' own tool (`buildSegmentClip`, root `lock`).

The blow:
- Archer `Execution_01` was measured offline on the male body: no hip travel; a two-handed thrust at about 14 m/s at the
  hands at **0.467 s** of 2.02 s. Execution_02 and _03 travel over 5 m and are not used.
- The Dagger pack's chunks live on the media host and could not be fetched offline. Its blow is measured in the game when
  the clip loads: the moment the faster hand moves fastest relative to the hips (after the first 0.1 s), sampled at
  60 fps on a copy of the body's bones. Without a result the blow lands 45% of the way through.
- `window.__game3dExecutionTiming` shows each move's chosen clip, length, blow and where the blow came from.

## Values (combat/execution/executionRules.mjs `EXECUTION`)

Owner's number: `hpThreshold: 0.2`. Defaults chosen for this build, for the owner to tune: `bonusXpShare: 0.5`,
`range: 2.6`, `arcDegrees: 140`, `standOff: { bow: 1.15, dagger: 1.0 }`, `snapSeconds: 0.15`, `speed: 1`,
`fallbackStrikeShare: 0.45`.

## Files

- `src/components/game3d/combat/execution/executionRules.mjs`: the rules (no three.js): who, which move, the bonus, the
  hold point, the timeline.
- `src/components/game3d/combat/execution/executionClips.mjs`: loads, chooses and cuts the clips; measures the blow.
- `src/components/game3d/player/LunaDashboardPlayerController.jsx`: `setExecutionClips`, additive, kept across rebinding
  like the combo clips.
- `src/components/game3d/GameWorld3D.jsx`: the F key, the prompt, the per-frame execution, the enemy AI's hold, the
  hero unhurt; the strike's kill block moved unchanged into `defeatEnemyByPlayer` so both use one kill.
- `tests/game3d-executions.test.mjs`.

The approved bow and dagger systems (AGENTS.md, 2026-12-02) are not changed: no clip, timing, combo or chain of theirs
is touched; the executions are separate player states, and `unrealComboSegments.mjs` is only imported.

## Not verified

- No in-game run: this session has no browser and no three.js install. Needed: both fused bodies, each weapon, the
  enemy's position against the move (the stand-off), the dagger blow's measured time, the sword holding the dagger
  move, and the remote Dagger chunk loading.
- The paired victim clips (`02_Target`) are made for the fused body, not the enemies' rigs, so the enemy plays its own
  idle and then its death clip at the blow.
