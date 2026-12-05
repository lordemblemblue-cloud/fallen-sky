# Hand-back: Game 3D low-poly character mode (Claude, 2026-12-04)

```
Project / feature:            Fallen Sky (Game 3D): low-poly Eve + Knight Armor costume body (Eve and Adam), tied to Graphics quality.
                              No backlog ID: direct owner request in chat, 2026-12-04.
Branch / head commit / PR:    None. Written straight into the owner's working tree
                              (C:\Users\marcu\Documents\Codex\fallen-sky-world-build-direct); not committed, no PR.
Completed:                    See docs/GAME3D_LOW_POLY_CHARACTER_20261204.md (behaviour, files) and
                              tools/avatar-lowpoly/README.md (asset pipeline).
Approved:                     The request itself (owner chat 2026-12-04). The visual result is not yet owner-approved.
Left incomplete:              Low-poly Adam: no source model was supplied (Adam still gets the Knight costume).
Next step:                    Owner checks /gameview at Low and High on desktop and mobile; commit on a branch and open a PR.
Files changed:                src/lib/characterModelOverrides.js, src/lib/characterModelDetail.mjs (new),
                              src/components/game3d/{useGameAvatar.js,game3dCharacterModel.js,GameWorld3D.jsx,PauseMenu.jsx},
                              src/components/game3d/armor/armorEquipBridge.js,
                              src/components/game3d/axe/progression/{AXECostumeSystem.js,AXECostumeStore.js},
                              src/components/game3d/player/game3dWorldBuildKey.mjs,
                              src/components/game3d/performance/{Game3DModelDetail.mjs,Game3DCharacterDetailPanel.jsx} (new),
                              src/components/onboarding/{avatarAssetRuntime.js,armorBodyMask.js},
                              public/models/characters/fused/Female_Fused_v2_low.glb (new),
                              public/models/characters/fused/costumes/Knight_{Female,Male}.glb (new),
                              tools/avatar-lowpoly/* (new), scripts/check-game3d-character-assets.mjs,
                              tests/game3d-low-poly-character.test.mjs (new), this file, the feature doc.
                              Obsolete from the first pass, to delete: public/models/characters/fused/armor/knight/,
                              tools/avatar-lowpoly/{build_knight.py,knight_split.py,write_piece.py}.
Decisions to preserve:        Low AND Medium are low-poly; High/Ultra the full body. The Knight is a whole-body
                              costume on the character's own rig (owner, 2026-12-04), auto-equipped once on the
                              first low-poly world entry, removable in Vanity, shown only in low-poly mode.
                              Armor masks stay baked on the full body; the low Eve reads them through
                              extras.low_poly_source.
Assets required:              Source models uploaded by the owner 2026-12-04 (Tripo AI exports), kept in
                              tools/avatar-lowpoly/source/. Licence/provenance: Tripo account of the owner.
Unresolved dependencies:      None for Eve.
Tests performed:              node --test tests/game3d-low-poly-character.test.mjs -> 7 pass, 0 fail.
                              node --test tests/game3d-armor-live-viewer-sync.test.mjs -> 5 pass, 0 fail (baseline 5/0).
                              node --test tests/game3d-mobile-armor-viewer-parity.test.mjs -> 5 pass, 0 fail (baseline 5/0).
                              (both armor files also pass with the GameWorld3D/useGameAvatar edits.)
                              Environment: Linux cloud sandbox, Node 22, three 0.171.0 from the repo, a partial copy of
                              the repo (unrelated armor GLBs stubbed). Full suite and `npm run lint`: NOT RUN.
                              ESLint core rules on the changed files: 0 errors.
Live / visual checks:         three.js 0.171 renders (headless Chrome, SwiftShader WebGL): low-poly Eve in Idle, Walk,
                              Run; Knight_Female in bind, Run, Bow_Draw; Knight_Male in bind, Run, GetsugaTensho.
                              The game itself (/gameview): NOT RUN.
Remaining problems:           Rough Tripo hair on low-poly Eve; tabard stretch in wide stances; no facial expressions
                              on the Knight; the mid-play body swap path (swapPlayerAvatar) was built for character
                              screens and is now also used for quality/costume changes during play: check mounts,
                              held weapons and abilities after switching.
Update 2026-12-05:            New players start in Low (first start saves Low; AdaptiveGraphics falls back to Low);
                              low-graphics notice on world entry; Knight costume picture in Vanity/Customs/Outfits.
                              Files: game3dPauseMenuModel.mjs, performance/{AdaptiveGraphics.mjs,Game3DModelDetail.mjs,
                              Game3DLowGraphicsNotice.jsx (new)}, GameWorld3D.jsx, PauseMenu.jsx,
                              axe/progression/AXECostumeSystem.js, axe/services/AXEAppearanceWorkspace.jsx,
                              public/models/characters/fused/costumes/Knight_Costume.jpg. Tests: 8 pass, 0 fail.
Missing information filed:    None.
```
