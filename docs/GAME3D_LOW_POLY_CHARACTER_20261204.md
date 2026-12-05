# Game 3D low-poly character mode (2026-12-04)

Owner request (2026-12-04): Eve swapped for a lower-poly Eve in low-poly mode, with Graphics on High swapping back
to the current Eve, so the setting regulates the poly count; and a low-poly knight armor that a character has on
automatically when they enter the game in low-poly mode. Owner clarifications the same day: the armor is a costume
that **replaces the player's model** (Eve or Adam), removable in the **Vanity** panel, and it is used **as the
player**, so weapons and every animation work exactly as on Eve or Adam.

## Behaviour

| Graphics → Quality preset | Body drawn |
|---|---|
| Low (the default on every platform) | Knight Armor costume worn: the Knight body on the character's own rig (`costumes/Knight_Female.glb` on Eve's, `Knight_Male.glb` on Adam's), ~5,700 triangles. Costume off or hidden: Eve draws `Female_Fused_v2_low.glb` (4,106 triangles); Adam keeps his body (no low-poly Adam yet). |
| Medium, High, Ultra | The character's own full body, unchanged (`Female_Fused_v2.glb` 28,905 triangles / `Male_Fused_v2.glb`). |

- The Knight Armor is a Wardrobe costume (`axe_costume_knight`, cosmetic only, no stats). The first time a character
  enters the world in low-poly mode it is granted and equipped once (`knightAutoEquipped` in the character's
  costume save). After that the player's choice stands: Vanity → Costumes → Knight Armor → Unequip (or Hide
  Costume) takes it off, and it stays off. It can be put back on the same way.
- The Knight bodies keep the body file's joints, order, inverse binds, node tree, rig id and clips; only the mesh
  changes. While it is worn no hair, tattoo or armor layer is bound on top (it carries its own).
- Quality and costume changes during play swap the actor in the running world (`isCharacterDetailVariant` →
  `nextWorldBuild(..., {detailSwap})`) instead of rebuilding it.
- Saved character records keep the full body URL; only the rendered body follows the preset and costume.
- New players start in Low (2026-12-05): the first world start saves the Low defaults
  (`activateCloneUltraWorldGraphics`), and the render-resolution cap now also falls back to Low, not High.
  A player's own saved choice is kept.
- On entering the world in Low a notice says the game runs in low graphics for performance and how to
  change it (`performance/Game3DLowGraphicsNotice.jsx`): Change graphics / Got it / Don't show again, hides by
  itself after 15 s or when the preset goes to Medium/High/Ultra. "Don't show again" is remembered on the device.
- The Knight Armor has its picture (`costumes/Knight_Costume.jpg`) in the Vanity tiles and details, the Customs
  slot beside the character and the Outfits rail.

## Files

- Assets and how they are built: `tools/avatar-lowpoly/README.md`.
- `src/lib/characterModelDetail.mjs`: body files per rig (full, low-poly, Knight) (re-exported by `characterModelOverrides.js`).
- `src/components/game3d/performance/Game3DModelDetail.mjs`: preset → model detail. `Game3DCharacterDetailPanel.jsx`: Graphics note.
- `src/components/game3d/useGameAvatar.js`: body URL by detail and costume; `useLowPolyKnightAutoEquip` (called by `GameWorld3D.jsx`).
- `axe/progression/AXECostumeSystem.js` / `AXECostumeStore.js`: the Knight Armor costume and its one-time auto-equip.
- `armor/armorEquipBridge.js`: `costumeBody` drops layers. `avatarAssetRuntime.js`: every file of the body's rig is
  an allowed world body. `armorBodyMask.js`: `low_poly_source` mapping so armor masks also hide skin on the low Eve.
- Tests: `tests/game3d-low-poly-character.test.mjs`.

## Known limits

- The Tripo hair decimation on the low-poly Eve is rough (spiky cards, a thin patch on the crown).
- In wide stances (Chidori Ultimate) the Knight's front tabard stretches between the thighs, as skirts do.
- The Knight has no face shape keys, so facial expressions do not show on it.
- The Knight is the low-poly look: at Medium/High/Ultra the character's own body shows even while the costume is equipped.
- The low-poly Eve's own Tripo textures were not in the upload; the body reuses Eve's textures through projected UVs.

## Entry regression correction (2026-12-05)
The owner reported `Your character took too long to load. Retry world.` on Enter World with Low graphics. The character selection gate expects the full model URL, while useGameAvatar previously chose the low/ Knight model even behind the selection screen. Keep the full selected character body in entry mode, apply graphics and the existing one-time Knight costume only after entering gameplay, and announce the actual loaded model URL rather than the next requested URL. The existing top-right-style world notice explains how to restore the original model with Medium or higher. No saved character, combat, terrain, or permission changes. Regression test: `tests/game3d-entry-graphics-isolation.test.mjs`; live and CI verification required before treating this as fixed.
