# Equipment codex: six rarities, ten versions of every piece, sets by rarity (2026-12-05)

The owner asked for this on 2026-12-05:

> "go back to the equipment and add 10 times as much equipment as rarities, common, unique, epic, legendary. We also
> got mythical and chosen as well. Mix it up and add set bonuses or sets and set bonuses according to the rarity. And
> if it's common or unique, then just no set bonus."

These are the owner's answers to the questions that came up:

- **Rarities:** "Rename to my six".
- **Pictures:** "A picture for every piece".

The rules are in `base44/shared/axeEquipmentCodex.ts`. They are pure data, shared by the game and the server's tier-up.

## 1. The six rarities

The engine keeps its rarity ids, so saves, drops, prices and the server keep working. Players only see the new names.

| engine id | shown as |
|---|---|
| common | Common |
| uncommon | Unique |
| rare, elite | Epic (the two Epic ladders: Epic from level 45, the stronger Epic from level 85) |
| legendary | Legendary |
| heroic (and the unused mythic) | Mythical |
| chosen | Chosen (the top) |

`axeRarityDisplayName(id)` returns the shown name. It is used by:

- the gear ladder's names;
- the loot labels (`AXE_RARITIES`, `AXEEquipmentLootSystem`);
- the picture catalogue;
- the inventory, Global Services, loadout, Legacy Forge, companion style and appearance screens, which printed the
  raw id before.

Ladder items saved with an old name ("Rare Helm II", "Elite Chest Armor I") are renamed once by the save migration
(`migrateAXEGearTierItem`).

## 2. Ten versions of every piece

| group | before | now |
|---|---|---|
| ladder looks (rarity × band × 12 types) | 192 | 1,920 |
| Mythical gear (12 types) | 12 | 120 |
| Chosen armor (6 slots) | 6 | 60 |
| extra kinds (wings, trinket, relic, costume × 6 rarities) | 24 | 240 |
| **total** | **234** | **2,340** |

Each version has its own name, and no two versions of a piece share one:

- Common pieces use a plain prefix, e.g. "Worn Blade", "Iron Cowl II".
- Unique pieces use a better one, e.g. "Tempered Saber", "Scout's Greaves".
- Epic and Legendary pieces are named after their set, e.g. "Golden Vow Saber" or "Tide Paragon Claws".
- Mythical pieces use the Mythic set names, e.g. "Mythic Leviathan Sabatons".
- Chosen pieces use the Chosen set names, e.g. "Chosen of the Storm Hauberk".

A ladder drop picks one of the ten versions at random. It replaces the old roll that put 62% of Epic and Legendary
armor in a farming set. The blacksmith tier-up keeps the version. The name and set follow the new band: version 4 of
Epic band I becomes version 4 of Epic band II.

## 3. Sets and set bonuses, by rarity

Common and Unique pieces never have a set.

For Epic and above, version *n* of every item type of one rarity and band forms set *n*. Each set has a theme
(striker, guardian, ranger, spirit, swift, berserker, warden, arcane, hunter, skyborn), and the theme decides which
stats the bonus favours. Weapons, armor and jewelry all count toward a set.

| rarity | bonus at | strength |
|---|---|---|
| Epic (rare) | 2, 4 pieces | × 1, +6% per band |
| Epic (elite) | 2, 4, 5 pieces | × 1.4, +6% per band |
| Legendary | 2, 3, 4, 5 pieces | × 1.9 |
| Mythical | 2, 3, 4, 5 pieces | × 2.4 |
| Chosen | 2, 3, 4, 5 pieces | × 3 |

The rates (crit chance, evasion, crit defense) grow with the square root of the strength. This keeps them inside the
game's caps. The situational bonuses (ranged, skill points, mob and aerial damage) are capped together at +50%, as
before (`getAXESetCombatMultiplier`).

There are 139 codex sets: 60 Epic (rare), 50 Epic (elite), 10 Legendary, 10 Mythical and 9 Chosen. Every set name is
unique. They are registered in `AXE_SET_DEFINITIONS`.

Chosen version 1 is the original Chosen set (`AXE_Set_Chosen`). It keeps its own rule: six pieces give +100%, or
+200% when all six are at Ascension +4. The old named sets (armor pack, farming and procedural sets) are unchanged.

## 4. Pictures

Every version has a picture. Versions 2 to 10 are the 2,106 new pictures in `public/game3d/gear-icons/codex/`, named
like these:

- `<look>_v<n>`;
- `heroic_<type>_v<n>`;
- `chosen_<slot>_v<n>`;
- `<kind>_<rarity>_v<n>`.

Version 1 is the existing picture. That makes 2,377 pictures in all, including the 37 named-set pieces.

`gearPictureModels.mjs` takes a `variant` argument. Each version gets:

- its own accent colour (trim, gem, a tint of the metal, cloth and leather);
- a touch (horns, feathers, scales, wings, crown, ice, wraps, spikes);
- its own proportions: blade length and width, a serrated back, bow rings, more fan ribs and a tassel, ring stones,
  pendant shapes, relic crystals.

The frame colour still shows the rarity.

The curved blades of the higher dagger looks were drawn broken: the blade and its point leaned opposite ways. This is
fixed, and those 12 pictures were rendered again. To render them yourself, see `tools/equipment-pictures/render.py`.

## 5. Tests

- `tests/game3d-equipment-codex.test.mjs` (new, 8 tests) covers:
  - the six names;
  - the 2,340 unique names;
  - sets only from Epic, with bonuses growing with the rarity;
  - a set bonus at 2 pieces;
  - drops carrying the version, set and picture;
  - tier-up keeping the version;
  - the old-name migration;
  - every version having a picture.
- `tests/game3d-equipment-pictures.test.mjs` now expects 2,377 pictures, all present on disk.
- The equipment, set, loot and blacksmith tests have the same results as on main. The failures that remain were there
  before: the forge layout, the companion pane, the level-gear adapter and the skill curve.

## 6. Questions for the owner

1. **How should Mythical and Chosen pieces be obtained?** Nothing drops Mythical gear today, and Chosen is
   forge-only. The codex has their ten versions, sets and pictures ready.
2. **The server functions need a deploy.** It picks up the shared rules: version-keeping tier-up and the six names.
