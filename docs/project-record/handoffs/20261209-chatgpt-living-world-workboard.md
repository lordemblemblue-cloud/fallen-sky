# Fallen Sky living world expansion — continuation workboard
Owner directive 2026-12-09: integrate all preceding proposals and expand related features ("spider web"), inspired by New World trade skills. Scope authorized; numerical balance, canon and production activation remain subject to review. #835 is the coordination issue. #833/#834 remain separate faction-war work. New World reference: https://www.newworld.com/en-gb/news/articles/character-progression (gathering/refining/crafting independent skills). No copied assets or proprietary content.

## Resume first
Branch chatgpt/living-world-professions-20261209. P01 preview source and tests exist; do not treat as mounted. Read AGENTS.md, project record and existing PRs. Fetch exact current main, compare before touching shared files, coordinate agent ownership. Reuse discoveryGather.js for timing/cancellation presentation, fish/fishSchools.mjs for visual species/habitats (not trusted loot), craftIngredientEvidence.mjs for existing provenance review, blacksmith v2 and existing private market stack. Existing market preview is not transactional; never bypass it. No separate economy, public unauthenticated reward route, or new hardcoded key. Trusted identity and inventory settlement are blockers (#298, FS-22); #786 governs inputs. Preserve protected menu, bow/dagger and original faction creation selection.

## Work packages and dependencies
| ID | Feature / linked extensions | Depends on | Status / next evidence |
|---|---|---|---|
| LW01 | Independent 24 profession catalog, level 1–200 proposed, XP curve, gathering tool and node plans | none for pure preview | Code + tests on branch; tune with simulation |
| LW02 | Fishing: freshwater/seawater, bait, rod tiers, tension minigame, rare catches, weather/lunar windows, fish cookbook, aquarium trophies | LW01, verified water registry, input #786 | Map actual fish habitat IDs; server-verified catch, bait and durability, no client RNG rewards |
| LW03 | Logging, mining, tracking/skinning, harvesting, archaeology: node tiers, respawn, tool wear, optional tracking, unique carcass claim, safe harvesting, rare finds | LW01, atlas/monster registry | Authoritative shared node availability; map assets and valid placement |
| LW04 | Refining: smelting, woodworking, stonecutting, leatherworking, weaving; salvage and recycling; station tiers | LW01, inventory transaction | Recipe catalog and atomic consumption/output/XP; no duplicate grants |
| LW05 | Weaponsmithing, armorsmithing, engineering, jewelcrafting, alchemy, cooking, furnishing, enchanting; tools, bait, siege equipment, food, potions; legendary serial/provenance/creator and repair | LW04, existing forge/blacksmith, item authority | Reuse existing item instances; balance recipes and economy sinks; no arbitrary stats |
| LW06 | Profession UI, unlock journal, recipes, tool slot, tracking toggles, tutorial, achievements, titles, post-cap non-power mastery | LW01–05, #786 | Register all inputs and persist independently; accessibility and desktop/narrow screen tests |
| LW07 | Regional resources and pricing, merchant profession, stalls, order book, trade, contracts with escrow, anti-wash trading, audit logs, tax integration | LW03–05, trusted wallet/custody | One existing economy authority, integer currency, no minting or unapproved sales fee |
| LW08 | Supply caravans, escort contracts, route hazards, interception in authorized PvP zones, repair supplies, regional logistics | LW07, #833, map routes | Verified path/arrival; cargo custody, no forced PvP in safe zones |
| LW09 | Town prosperity, reconstruction, donations, construction, facilities, housing/clan residences, furnishings, research trees | LW04–08 | Shared town state; noncombat contributions; avoid permanent dominant faction advantages |
| LW10 | Faction war councils (15 deputy roles), elections, diplomacy (ceasefire/alliance/trade/pacts), recall, military ranks, contribution, resistance/recovery | #833/#834, trusted membership | Confirm term/tie/recall policy; no new admin authority; safe-zone checks |
| LW11 | Armory/treasury, outposts, supply lines, relics, guardians, invasion alerts, espionage/counterintelligence, optional prison/rescue events | #834, LW08–10 | Preserve existing bonuses; event rules, ownership revision, expiry, recapture; opt-out respawn |
| LW12 | Mission boards, bounties, mercenary contracts, verified contributions, party/clan/trade interactions, teacher/apprentice, dances, races, games, sworn companions, endorsements | LW06–10, #786 | Consent, abuse protections, server scoring, escrow; two-client QA |
| LW13 | Dynamic world events: monsters, dragons, lunar eclipse, treasure storm, merchant festival, awakening, championships, ancient dungeons; exploration and archaeology | LW03, story/map teams | Event state and performance budgets, avoid disrupting main story |
| LW14 | Lunar Echo parallel realities, spiritual guardians, ascension trials beyond level 200, celestial mastery, rare recipes, lore discoveries | LW13, narrative canon approvals | Coordinate #737/#738 writers; no changes to canon without explicit approval |
| LW15 | Seasons, hall of legends, military/merchant/crafter history, equipment provenance, legacy titles and cosmetics | LW05, LW10–14 | Persistent audit history, anonymized where appropriate, no permanent seasonal combat inflation |
| LW16 | Integration/release gates: persistence, auth, idempotency, concurrency, test, UI, multiplayer, performance, rollout | all preceding | No production enablement before approved gates |

## Spider-web links and additional suggestions
Fishing -> cooking -> temporary PvE food -> gathering/escort -> caravan supply -> town prosperity -> crafting stations -> military provisioning.
Logging -> woodwork -> fishing rods, furniture, siege repairs -> housing and town reconstruction.
Mining -> smelting/stonecutting -> tools, weapons, jewelry, roads/fortifications -> trade contracts and town rebuilding.
Skinning -> leatherwork -> armor, bags, tool belts -> logistics and combat.
Harvesting -> weaving/alchemy/cooking -> clothing, bait, medicine, dyes and potions -> market and support roles.
Archaeology -> scholarship -> ancient recipes, relic restoration, museum/codex -> exploration and legacy; preserve canon.
Profession mastery -> commissions -> reputation -> mentorship -> apprentices -> economy and community.
Town prosperity -> regional demand -> market prices -> caravans -> treasury -> research/defense -> territory warfare -> resistance/recovery.
Add resource journals, recipe discovery, tool repair, buy orders, crafting commissions, ingredient substitutions only if balanced, storage/weight rules, accessibility alternatives to timing minigames, low-poly pooled resource models, deterministic shared node IDs and interest-radius streaming. Do not replace existing map trees or fish visuals; gatherable representation must be explicit, not all decorative meshes.

## Pending decisions / blockers (do not guess as production defaults)
- P01 level cap and XP curve/tier thresholds are provisional 200/preview; actual XP per action, time targets, post-cap progression and character XP linkage need balancing. Keep combat progression untouched.
- Existing item IDs, resource/corpse registry and habitat maps, authoritative tool ownership/condition, inventory capacity and atomic material/XP posting missing for this module.
- Unique receipt and node/tool/profession CAS must commit together with inventory grant; server verifies movement, reach, cast/timing and cancellation. No client-controlled loot/XP/position or repeated receipt payout.
- Confirm gold/AGP currency, market transaction terms, taxes, refunds, contracts, trade, faction treasury distributions; do not reuse card market as if it were live 3D item authority.
- Confirm PvP scope/rules, safe zone, events, war terms, faction IV quest and transfer, guardian designs, canon, actual map locations and assets. All proposals above require explicit spec before live implementation.
- Runtime/UI, new keybinds, animations, actual persistence, full build and two-client testing remain open. No protected files changed.

## Checkpoint protocol
At every session record: package ID, current branch/head/PR, changed paths, exact tests and results, remaining blockers and next concrete file. Update #835 and this workboard (or linked per-package handoff). Never mark a pure planner as integrated. Never merge/publish without owner approval. Resume at LW01 source verification, then LW04 private refining/crafting plan and inventory authority audit, then LW02/LW03 real registry and transactional adapter when trusted dependencies permit.

## Checkpoint 2 — LW04/LW05
Added `server/game3d/livingWorldRecipePreview.mjs` and `server/game3d/tests/livingWorldRecipePreview.test.mjs`: verified recipe/station/inventory/progression revisions, exact multi-stack consumption, material ownership, locked inventory rejection, recipe unlock and reserved output capacity, output/XP/provenance plans. No writes. 13/13 focused callbacks pass (7 gathering, 6 recipe) in JS isolate with strict equality adapter; initial combined-script adapter had a duplicate module-local declaration, corrected by isolating module scopes; actual Node runner, full build, persistence, live tests NOT RUN. Next: audit existing trusted inventory transactions and forge/market, define actual canonical item and recipe IDs, implement durable receipt/atomic material + XP settlement adapter, map LW02/LW03 water and node registry with terrain team. Resume from this checkpoint, not the initial LW01 note. No main merge or publish.
