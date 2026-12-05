# tools/avatar-lowpoly: low-poly Eve and the Knight set

Builds the files Game 3D draws at Graphics quality **Low / Medium**
(docs/GAME3D_LOW_POLY_CHARACTER_20261204.md):

| Output | From |
|---|---|
| `public/models/characters/fused/Female_Fused_v2_low.glb` | `source/eve_lowpoly_tripo.fbx` (Tripo low-poly conversion of Eve, unrigged, no textures) + `Female_Fused_v2.glb` |
| `public/models/characters/fused/costumes/Knight_Female.glb`, `Knight_Male.glb` | `source/knight_tripo.glb` (Tripo "fantasy armored knight", Mixamo auto-rig, arms-down pose) + `Female_Fused_v2.glb` / `Male_Fused_v2.glb` |

Python 3 with numpy, scipy and Pillow. No Blender needed. Run in this order, from any folder:

```
python tools/avatar-lowpoly/align.py           # fits the low-poly Eve onto Female_Fused_v2 (rms ~4 mm)
python tools/avatar-lowpoly/build_eve_low.py    # writes Female_Fused_v2_low.glb
python tools/avatar-lowpoly/build_knight_costume.py female   # Knight body on Eve's rig
python tools/avatar-lowpoly/build_knight_costume.py male     # Knight body on Adam's rig
```

Intermediate files go to `tools/avatar-lowpoly/work/` (do not commit). The outputs are reproducible byte for byte.

## What the scripts do

**Low-poly Eve** (`align.py`, `build_eve_low.py`)
- Finds the similarity transform (scale 1.11, 180° turn) that puts the Tripo mesh on Eve's bind-pose body.
- Projects every low-poly vertex onto the nearest triangle of the matching Eve material (skin to skin, hair to hair)
  and, within that triangle's UV island, interpolates UVs, skin weights and all 73 creator/expression shape keys.
  So the low body reuses Eve's own textures (downscaled to 1024 px), skeleton, rig id, 14 clips and material names,
  and every creator slider, makeup layer, hair/tattoo/armor layer keeps working.
- Writes, per primitive, `extras.low_poly_source = {count, map}`: the high primitive's vertex count and, per low
  vertex, the high vertex it came from. `armorBodyMask.js` uses it so every armor mask (all baked on the full body)
  also hides skin on the low body.
- Hair materials become double-sided (the decimated cards are single planes).

**Knight costume bodies** (`build_knight_costume.py`)
- The knight replaces the player's body, so it is built as a complete body file: the target body's skeleton
  (joint names, order, inverse binds), node tree, rig id and every animation clip are copied unchanged, and only
  the meshes are swapped. Weapons attach to the same hand bones and every clip plays as it does on Eve or Adam.
- Strips Tripo's arm/hand weights outside a capsule round the arm chain (they tore the hip flaps upward), re-poses
  every knight bone onto the target's matching bone (direction and length), then skins the result with the target
  body's own weights (distance-weighted nearest skin vertices). Faces the refit stretched and small detached
  fragments are dropped. About 5,700 triangles, 1024 px textures.
