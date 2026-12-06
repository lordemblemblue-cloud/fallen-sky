# Hand-back: no old moves at load; the old buff skills removed (Claude, 2026-12-05)

## Owner request (2026-12-05 20:58 EST)
"There are some problems with some old animations that can possibly play when you first load the game up. They need
to be removed from the character. There's also another problem where we have some old buff animations ... Those old
skills need to be removed. The ones that were there before we did any work on the actual system. If not removed,
then the effects need to be upgraded." Asked, the owner answered: remove the old buffs; at load they see the
code-made placeholder moves and the old uploaded moves, and "after it done loading it changes to the new animation".

## Completed
- **Load**: the world announced the hero ready as soon as the placeholder idle was bound, then bound an interim set
  (placeholders plus the uploaded montage) before the final set. Now the hero is shown (character select) and the
  loading screen lifts only when the final clip set is bound; the WebGPU shader compile still starts at once, so the
  load is not longer. A pack slower than 25 s (`AVATAR_FINAL_CLIPS_TIMEOUT_MS`, under GameView's 30 s watchdog) lets
  the player in with what is bound. Nothing in the animation library, the packs or the protected bow and dagger
  systems changed.
- **Old buffs removed** (`skills/retiredSkills.mjs`): Heaven's Riposte, AEGIS Shield, Decisive Blow, Focus, God's
  Deflection (skill registry), Power Charge (AXE set and the loot-only entry), and the catalogue/loot entries shown
  by the same 2D overlays (Repulsion, Barrier, Heaven's Destruction, Haste). Their buff logic, damage terms and
  shield absorption are gone; `PassiveSkillAuraEffects.jsx` (the flat 2D rings and glows) is deleted. Saved skill
  bars, learned-skill lists and bags drop the retired ids when they load. The Arcana spells, the weapon skills and the
  AXE Divine Reflection/Control Guards stay.
- Side effect: AEGIS Shield was also the PvP duel shield; duels no longer have it (the server's duel shield code and
  `DuelSystem.jsx`'s listener are untouched and simply unused).

## Evidence
- Whole `tests/**/*.test.mjs` (three.js r171): same 233 failing tests as main by name, none new; 7 new tests pass.
- Bundle check of `src/pages/GameView.jsx`: the same 3 pre-existing errors as main, none new.
- NOT played live; ESLint not run.

## Files
`src/components/game3d/GameWorld3D.jsx` (avatar load and select visibility; CRLF kept), `skills/retiredSkills.mjs`
(new), `skills/skillRegistry.jsx`, `axe/skills/AXEDivineSkillSet.js`, `skills/buffEngine.jsx`, `skills/buffCompat.jsx`,
`axe/combat/AXEStrikeRuntime.js`, `equipment/skillData.jsx`, `lootStore.jsx`, `abilityStore.jsx`, `src/pages/GameView.jsx`,
`PassiveSkillAuraEffects.jsx` (deleted), tests `game3d-load-final-animations`, `game3d-retired-buff-skills` (new),
`game3d-avatar-swap-no-rebuild` (one pattern).
