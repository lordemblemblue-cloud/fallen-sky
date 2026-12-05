# Hand-back: equipment system (Claude, 2026-12-05)

## Project / feature
Fallen Sky equipment: gear ladder on, Ascension for every rarity, a picture for every piece of gear.
Owner request of 2026-12-05 13:39 EST. Details: `docs/game3d/EQUIPMENT_SYSTEM_20261205.md`.

## Branch / head commit / PR
`claude/equipment-system-20261205`, base main `8505663`; draft PR (see the workboard claim).
Workboard claim `OWNER-20261205-EQUIPMENT-SYSTEM`.

## Completed
- Gear ladder on by default (`AXE_GEAR_TIER_CONFIG.enabled: true`).
- Ascension for every rarity but mythic (common 5 %, Unique 8 % at +4; rare and up unchanged).
- 271 rendered equipment pictures in the game; wired into ladder drops, the inventory store and Character → Inventory.
- The renderer kept in `tools/equipment-pictures/`; the owner's 512 px set delivered as a zip.
- Tests updated to the owner's rules; one new test file.

## Approved
The owner's request and answers of 2026-12-05. Nothing merged; no merge without the owner's word.

## Left incomplete
EQ-01 to EQ-03 in section 5 of the feature doc. Not seen in a running browser; `npm run lint` / build not run.

## Next step
Owner: deploy the functions (Ascension rules are shared with `itemUpgrade`), open the draft PR, try
Character → Inventory and the Blacksmith in the game.

## Files changed
- Shared rules: `base44/shared/axeGearTiers.ts`, `base44/shared/axeItemAdvancement.ts`.
- Game: `axe/loot/AXEGearTierLoot.mjs`, `axe/loot/AXEGearTierFlag.mjs` (comments), `axe/equipment/AXEEquipmentInventoryStore.js`,
  `axe/services/AXEServiceWorkspaceModel.js` (one message), `progression/hub/CharacterInventoryTab.jsx`.
- New: `axe/equipment/pictures/` (models, catalog), `public/game3d/gear-icons/` (271 WebP), `tools/equipment-pictures/`,
  `tests/game3d-equipment-pictures.test.mjs`, the docs.
- Tests updated: gear-tiers, blacksmith-v2, set-ascension-and-spiritual-aura, test-weapon-tuner, level-gear-progression.
- Not edited: the owner-protected bow and dagger systems, `GameWorld3D.jsx`, `fallenSky2/*`.

## Decisions to preserve
- An item's own picture always wins; weapons keep the weapon pack's pictures where they exist.
- `gearPictureCatalog.mjs` imports `AXEArmorPackCatalog.js`, so the armor catalog must not import it back.
- Mythic stays out of Ascension until the owner decides (EQ-03).

## Assets required
The real equipment art and models (owner, later): a 256 px WebP over each stand-in; 3D models go in
`AXE_GEAR_LOOK_ASSETS` by look id.
