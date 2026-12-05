# Equipment system: gear ladder on, every rarity ascends, a picture for every piece (2026-12-05)

Owner request, Sat 2026-12-05 13:39 EST: gear to equip with stats; set bonuses; rarities (rare, elite,
legendary and the rest); everything can enchant; combine and ascend working for everything; a real
picture of every piece so it can be equipped; and every picture in a downloadable file, so the real
equipment can be made later.

Owner's answers: gear ladder **"Turn it on"**; Ascension **"Every rarity"**; pictures **"3D-rendered icons"**.

## 1. What already existed (checked, unchanged)

| Part | Where | State |
|---|---|---|
| Equipment slots, equip and unequip, stats | `axe/equipment/AXEEquipmentSystem.js`, `AXEEquipmentInventoryStore.js`, `AXEEquipmentRuntimeStats.js` | working |
| Rarities | common, uncommon (shown as "Unique"), rare, elite, legendary, heroic; mythic is a future placeholder | working |
| Set bonuses | `AXESetBonusSystem.js`, `AXEFarmingSetProfiles.mjs`, procedural set families, the Chosen set | working |
| Enchant | `base44/shared/axeItemEnhancement.ts`: every rarity, 0–200 %; a failure loses 3 points, never breaks | working |
| Combine | `base44/shared/axeItemAdvancement.ts`: the donor must match rarity, level, slot and subtype | working |
| Ultimate | legendary and heroic only | working |

## 2. What changed

### 2.1 The gear ladder is on
`AXE_GEAR_TIER_CONFIG.enabled` is now `true` (`base44/shared/axeGearTiers.ts`). Monster gear follows
the level 1–155 ladders and the Blacksmith offers Tier Up.

| Rarity | Level bands |
|---|---|
| common | 1–30, 31–55 |
| uncommon | 1–30, 31–55 |
| rare | 45–84, 85–119, 120–130, 131–140, 141–150, 151–155 |
| elite | 85–119, 120–130, 131–140, 141–150, 151–155 |
| legendary | 151–155 |

16 bands × 12 item types = 192 looks. To turn it off: `?gearTiers=0` on a developer machine, or the
build flag `VITE_GAME3D_GEAR_TIERS=false`.

### 2.2 Every rarity ascends
`AXE_ITEM_ADVANCEMENT` ascension now allows every rarity except mythic (still disabled). The bonus at
rank +4 (share of the item's base stats):

| common | uncommon / Unique | rare | elite | legendary | heroic |
|---|---|---|---|---|---|
| 5 % | 8 % | 15 % | 75 % | 100 % | 125 % |

Rare, elite and legendary are unchanged. The Chosen set still gains no item stats from Ascension.

**Server deploy needed:** these rules are shared with the cloud function `itemUpgrade`. Cloud
characters get the new Ascension rules only after the owner deploys the functions.

### 2.3 A picture for every piece
- 271 pictures in `public/game3d/gear-icons/<group>/<id>.webp` (256 px, 2.7 MB in total):
  192 ladder looks, 12 heroic, 6 Chosen, 37 named-set pieces, 24 extra (wings, trinket, auxiliary,
  costume × 6 rarities).
- Models: `axe/equipment/pictures/gearPictureModels.mjs` (low-poly, one material per finish,
  ornament grows with level band and rarity). Catalog and lookup: `gearPictureCatalog.mjs`.
- Lookup order: the item's own picture → ladder look → named-set piece → Chosen → extra kinds →
  heroic → the nearest band of the item's rarity. Materials and consumables have none.
- Wired in: ladder drops (`AXE_GEAR_LOOK_ASSETS` in `AXEGearTierLoot.mjs`); every owned item without a
  picture (`AXEEquipmentInventoryStore.js`, which keeps the weapon pack's pictures for its weapons);
  Character → Inventory list and details (`CharacterInventoryTab.jsx`). The glass loadout pane
  already drew `iconUrl`.
- Renderer: `tools/equipment-pictures/` (`catalog.mjs`, `render.html`, `render.py`). Serve the repository
  on port 8767 and run `python3 tools/equipment-pictures/render.py <out>`.
- The owner's set (512 px framed and clear PNG, contact sheets, `index.csv`, README) was delivered as
  `Fallen-Sky-Equipment-Pictures.zip`. To replace a stand-in, save a 256 px WebP over the same file.

## 3. Tests
- New: `tests/game3d-equipment-pictures.test.mjs` (every file exists, every slot × rarity resolves,
  ladder drops carry the picture, an item keeps its own picture).
- Updated to the owner's rules: `game3d-gear-tiers`, `game3d-blacksmith-v2`,
  `game3d-clone-set-ascension-and-spiritual-aura`, `game3d-test-weapon-tuner`,
  `game3d-clone-level-gear-progression` (its pre-ladder armor checks now turn the ladder off).
- 56 equipment-area test files: the 33 failing subtests on main still fail (old Blacksmith layout tests,
  the drop adapter, the skill wheel; not caused by this work); none new.

## 4. NOT RUN
- `npm run lint` and `npm run build` (packages cannot be installed here); an approximate ESLint was run
  on the changed files: no new errors.
- The game in a browser: the pictures in the inventory screens were not seen running.
- The server function deploy (owner).

## 5. Requests to the owner
- EQ-01: deploy the functions so cloud characters get the new Ascension rules.
- EQ-02: look at the pictures; the real equipment replaces them one file at a time.
- EQ-03: decide whether mythic should ascend once it exists.
