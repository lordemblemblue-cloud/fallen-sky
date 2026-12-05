# Quest and story review, 2026-12-04

The owner asked by voice on 2026-12-04 (20:42 EST) for the quest and story system to be gone over and fixed:

> "I want you to focus on the story we want to make sure all the storyline is working. I want you to review the actual quest. Make sure the text makes sense. Make sure the interactables work. The dialogue appear when it's supposed to appear. Make sure the quest appears inside the quest log book. Make sure you get proper experience with the quest. Make sure the experience system makes sense as well. [...] Make sure that the quest is spread across the map in different areas that it will make sense for it to be in. Make sure the side quests interact with each individual environment it's supposed to be in. [...] even the boss fights and stuff like that. If the boss give them [...] dialogue, make sure the boss can get like a three stage fight or something like that. Just make it really interesting."

This page says what was found, what was changed, and what waits for a decision. The hand-back record with every command and count is [`docs/project-record/handoffs/20261204-claude-quest-story-review.md`](../project-record/handoffs/20261204-claude-quest-story-review.md).

## 1. What can be played today

| | Written | Playable in the game |
|---|---|---|
| Main story (M01 to M20) | 20 | **3**: M01 The Journey Home, M02 The Broken Seal, M03 The Fractured Beast (the intro, on the Fallen Sky atlas map) |
| Side quests (S01 to S55) | 55 | 0 |
| Discoveries (D01 to D50) | 50 | 0 |
| Older quests (before the Threads story) | 32 | 32, from the older quest givers, who are drawn in Wolfveil. In the Fallen Sky map they are hidden (section 5). |

So 3 of the story's 125 quests exist as play. The other 122 are scripts and map plans. Two things hold them back, and neither is something an agent may decide:

- **M04 onward** waits for the owner's answer on the original world's chronology (request MI-FS-S1, the R111 decision). `docs/game3d/STORY_DRAGON_20261203.md` already lists "M04 onward not built".
- **Every side quest and discovery comes after M06.** `R77_QUEST_OBJECTIVE_AVAILABILITY_D01_D10_S01_S10.md` places them in the years after the hero wakes in Wolfveil ("after M06"); none of them belongs to the fifteen-year-old's evening that M01 to M03 tell. Building one now would put it in the wrong part of the story.

The quests are spread over the map in the story's own plan: the atlas places them on 41 of its 45 maps (section 6). What is missing is the play, not the placement.

## 2. What was wrong, and what changed

| # | What was found | What it does now | Where |
|---|---|---|---|
| 1 | **The story was not in the Quest Logbook or the HUD quest tracker.** The intro kept its own progress and its own small panel; the logbook listed the older quests only. | The three chapters are quest log entries. Each shows its place (Opening Forest Road, Lunar Clearing), the story's name, its steps ticking as the story is played, and its experience. Steps that are not reached yet are not listed, so the log does not tell what comes next. A chapter cannot be abandoned (the story goes on anyway), and a chapter missing from the log comes back by itself. The story is the source; the log only shows it. | `story/threads/threadsQuestLog.mjs` (new), `threadsStoryRuntime.mjs`, `AXEQuestLogbookWorkspace.jsx`, `GameWorld3D.jsx` |
| 2 | **No experience for the story.** Finishing M01, M02 and M03 paid nothing, and the boss itself is worth 0 XP. | Each chapter pays experience once per character, through the same payout the quest givers' quests use: M01 +5, M02 +7, M03 +36 at the creature's defeat. These are proposed numbers (section 4). A character who finished the intro before this change is paid the 48 once, on the next visit. | `threadsQuestLog.mjs`, `questXpPayout.mjs` (new), `GameWorld3D.jsx` |
| 3 | **The reward notice was never seen.** "Dragon power collected: +5 % damage" appeared at the moment the aftermath conversation began. Notices are hidden during a conversation and under the fade to black, and its 6 seconds ran out behind them. | A notice's time only runs while it can be seen, and notices queue. After the fade the player reads the dragon power, then the experience. | `threadsStoryRuntime.mjs` |
| 4 | **The merchant answered from 90 m away.** When the light fell while the player was near the clearing, the whole exchange with the merchant played ("Then keep to the road." ... "I saw enough.") although he stands at his cart, far up the road. The script has him "calling from the roadside". | Within 60 m of the cart the exchange plays as written. Further away the hero says his own line ("Something fell beyond it.") and nobody answers; the journal still gets its note. | `threadsStoryRuntime.mjs`, `threadsIntroScript.mjs` |
| 5 | **Walking past the merchant skipped his warning.** The warning only started within 9 m. M01 says: "If the player never approaches, proximity voice ... communicate the warning." | A player who comes within 30 m and walks on without stopping hears him call after him: "Keep to the road, lad." (his own line for "Continue walking"). The warning then counts. | same |
| 6 | **A reply button could hang on screen.** "I don't like that sound." stayed open for 14 seconds even after the player had run out of the merchant's hearing. | It closes once he is out of earshot. | `threadsStoryRuntime.mjs` |
| 7 | **M02's objective never changed.** It read "Find the source of the light." from start to end, also after the woman had been found. Nothing said to look at the twig, to find the wolf or where to stand. | The objective follows the chapter: "Find the source of the light." → "Look closer at the edge of the light." → "Tell her if anything moves." → "Stand behind her, or at the outer lookout." The words are the script's or the woman's own (sources are noted beside each line in `threadsIntroScript.mjs`). M01 likewise: "Follow the road home." → "Keep to the road." → "Find where the light fell, when ready." | `threadsIntroScript.mjs`, `threadsStoryRuntime.mjs` |
| 8 | **The boss had three stages but did not show or speak them all.** Stage 3 was silent, nothing told the player a stage had begun, and the barrier lost segments without a word. | Section 3. | `threadsIntroScript.mjs`, `threadsStoryRuntime.mjs`, `storyDragonEncounter.mjs` |
| 9 | **Lines spoken in the fight hid the fight.** Any line switched the screen to conversation mode, which hides the game's HUD (health, the skill bar and the rest): for about eight seconds in stage 1 and four more in stage 2, while the creature kept attacking. | Lines spoken during the fight are captions above the skill bar. The HUD stays, and a click on the caption goes to the game, not to the caption. Conversations before and after the fight are unchanged. | `threadsDialogue.mjs`, `hud/ThreadsStoryOverlay.jsx` |
| 10 | **Invisible quest givers answered the E key.** In the Fallen Sky map the five older quest givers are hidden by an existing switch, but they still stood, unseen, around the town fountain: walking past showed "E Speak with Lyra the Seeker" and E opened an arena quest. | A quest giver that is not drawn cannot be talked to: no prompt, no dialogue. In Wolfveil, where they are drawn, nothing changes. | `GameWorld3D.jsx` |
| 11 | **The objective was shown twice** once the chapters were in the tracker (the story's own panel sits just above the tracker and overlaps it on a short screen). | The story's panel steps back while the tracker shows the chapter. It remains as a fallback. | `hud/ThreadsStoryOverlay.jsx` |
| 12 | **Quest experience was worked out from a copy of the level.** The payout started from the game view's own copy of level and XP, filled once when the view opens, and the progression store saves whatever it is handed. The chapters can pay in the first moment after a character enters. | The payout reads the saved level and XP first. One function now does the sum for the quest givers' quests and the chapters. | `GameWorld3D.jsx`, `questXpPayout.mjs` |
| 13 | **A game left while the light was falling never finished the cue.** The fall lasts three seconds; a save made inside them came back with the light neither falling nor fallen, so the objective, the journal note and the line at the distant glow never came. | On return the light has fallen (M01: "no duplicate cinematics"): the journal has its note and the story goes on. | `threadsStoryRuntime.mjs` |

No spoken line was added or reworded. Every line in the game is still word for word from `M01.md`, `M02.md` and `M03.md` and keeps its recording; the test that checks this passes unchanged.

## 3. The boss fights: three stages, each one shown and spoken

The fight already changed with the creature's health (above 70 %, above 35 %, below). Now each stage opens with a card and has its line.

**M03, the Fractured Beast**

| Stage | Card | Hint under it | Spoken |
|---|---|---|---|
| 1 (100 to 70 %) | Stage 1 of 3 · What stands up | Dodge its claws and tail. Strike when it pulls back. | A few seconds in, the creature: "You cannot keep them from us." The hero: "Who are you talking about?" The woman: "Watch its hands." |
| 2 (70 to 35 %) | Stage 2 of 3 · Keep it away from her | It turns on the light. Hit it while it charges. | The woman: "It has to turn first. Watch where it looks." |
| 3 (below 35 %) | Stage 3 of 3 · The last sound | It charges and rests less. Step aside, then finish it. | The creature again: "You cannot keep them from us." |

- The three stage names are M03's own three scene headings. The hints say what the fight really does at that stage.
- **Stage 3 has no line of its own in the script.** So that every stage is spoken, the creature repeats its one line there: no new words, the same two-voice recording, and nothing is explained that the script keeps hidden. This is a staging choice; taking it out is one line (`m03_final` in `THREADS_BOSS_STAGES`).
- In stage 2 the blast aimed at the light is now announced: "It is turning on the light. Hit it now to stop the blast." Then either "You broke its blast." or "The barrier took the blast: 2 of 3 left." M03 asks for this ("The Goddess warns before integrity drops") but gives her no words, so it is a written notice, not a voice.
- When the fight starts again (the player fell, left the arena, or the barrier broke), the stage lines are spoken again in the new attempt. The opening exchange is not repeated.

**The other story dragons** (the Sand Dragon, and the White and Ink Dragons once they have a place) have the same three stages and now their cards: "Claw and tail", "Sky and dash", "The charge", each with a hint. They do not speak: nothing is written for them.

More spoken lines would make the fights richer. They have to be the owner's words and need recording, so they are proposals only (section 8).

## 4. Experience

**What the story pays now (proposed numbers, one table in `threadsQuestLog.mjs`)**

| Chapter | Experience | Why this number |
|---|---|---|
| M01 The Journey Home | 5 | The step from level 1 to 2 on the game's curve. The script asks for "modest main-quest experience". |
| M02 The Broken Seal | 7 | The step from level 2 to 3. The script: "modest XP/narrative checkpoint". |
| M03 The Fractured Beast | 36 | The next two steps (14 + 22), paid at the defeat. The script: "At defeat award once proposed tutorial XP". |

A new character ends the intro at level 5. The chapters give no stat points, items or currency. The scripts leave the amounts open ("XP/loot values remain pending source balancing", R137; request MI-FS-S4), so these three numbers are for the owner to confirm or change.

**How the game's experience fits together today (measured, not changed)**

- The curve: 5, 7, 14, 22, 35, 50, 70, 95, 125, 160 XP for levels 1 to 10 (583 in all), then 160 XP for every level up to the cap of 155.
- An ordinary enemy in the world pays 1 XP, a champion 3, an elite 5.
- The 20 older arena quests pay 50 to 2,500 XP each, 12,370 in all. The 155 enemies they spawn pay 15, 30 or 70 each, another 2,940. Together 15,310 XP: a new character who does only those 20 quests ends at **level 103 of 155**. The first one alone ("slay three") takes a new character to level 6.
- The same enemy pays 15 XP when a quest spawned it and 1 XP when it lives in the world.
- The quests treat "champion" as the top enemy (it is drawn bigger, shown as level 8 and pays 70) and "elite" as the middle one (level 5, 30 XP). The combat rules have it the other way round: an elite has 5 times the health and 1.5 times the damage of an ordinary enemy, a champion 2.5 times and 1.25 times. So the bigger reward is paid for the easier fight.
- A story dragon pays 0 XP when it dies. For M03 the chapter's 36 XP now stands in for that. The Sand Dragon still pays nothing but its +5 % damage.

None of the older numbers were changed: the project record forbids rebalancing without the owner (MI-FS-P1), and whether the older quests stay at all is open (decision FS-S-D9).

## 5. The older quests in the Fallen Sky map

- Their five givers (Lyra the Seeker, Vex the Hunter, Kira the Scout, Noor the Wanderer, Zephyr the Silent) are placed within 7 m of the map's origin, which in the atlas is Wolfveil Town's fountain. The game hides them outside Wolfveil. Until now they could still be talked to there (row 10 above).
- Ten of the twenty arena quests speak of an "arena" or a "reactor", places the Fallen Sky map does not have.
- "Lyra the Seeker" shares her name with Lyra, the Lunar Sanctuary Cantor of the story (FS_NPC_004, at the Lunar Clearing).
- Their enemies appear around the player wherever the quest was accepted, not at a place of their own.

So in the Fallen Sky map the older quests are now simply not offered. Whether they come back there re-dressed, stay in Wolfveil only, or are retired is decision FS-S-D9.

## 6. Where every quest belongs on the map

From the atlas's quest register (`ownerAtlasWorld.mjs`, the owner's page): each quest's own map. The names of the people who stand there are the atlas's.

| Map | Name | Reality | Quests placed there | People |
|---|---|---|---|---|
| MAP01 | Regional World Atlas (2,000×2,000 m) | All Realities | — | — |
| MAP02 | Opening Forest Road | Preserved 15yo | M01, S01, D02 | Aldren |
| MAP03 | Lunar Clearing | Preserved / Overlap | M02, M03 | Lyra |
| MAP04 | Original City Evacuation | Original 18yo Siege | M04, M05 | Kaelen (18yo) |
| MAP05 | Wolfveil Town & Oath Tree | Shared Hub | M06, S04, S06, S19, S25, D04 | Kaelen (15yo), Captain Sorin, Matron Elowen |
| MAP06 | West Root Woodland & Crypt | Preserved / Shared | M07, S02, S03, S09, D03, D07 | — |
| MAP07 | Historical Archive | Shared Hub | M08, S13, S38, S41 | Archivist Veylan |
| MAP08 | Ritual Sanctuary / Overlap | Bounded Overlap (M09/M10) | M09, M10 | Sister Calista |
| MAP09 | Original Mining Refuge | Original 18yo Siege | M11, S16, S17, S18, D13, D14, D15 | Foreman Dagan |
| MAP10 | Family Homes & Mine Revisit | Shared / Paired | M12 | — |
| MAP11 | Hollow Mountain Memorial | Shared | M13, S23, D19 | Mason Brann |
| MAP12 | Neutral Hall & Three Camps | Shared | M14, S26, S29, S32 | Envoy Hina, Envoy Zahir, Envoy Cassian |
| MAP13 | Gate Fields | Shared | M15, S05 | — |
| MAP14 | Border Town & Witness Refuge | Shared | M16, S35, S36, S39, S40, D27 | Scout Talia |
| MAP15 | Ridge Observatory | Shared | M17 | Astronomer Orin |
| MAP16 | Twelve Precinct | Shared Finale | M18 | — |
| MAP17 | Threshold Ring | Convergence Finale | M19 | High Arbiter Solenne |
| MAP18 | Restored World Arrival (Ending A) | Restored Ending A | M20 | — |
| MAP19 | Fused World Coda (Ending B) | Fused Ending B | — | — |
| MAP20 | Third Reality (Neutral Survey Cell) | Unplaced Neutral Cell | — | — |
| MAP21 | Forest Spring & River Bend | Preserved / Shared | S07, S08, D05, D06 | — |
| MAP22 | Silent Waterfall | Shared | S10, D08 | — |
| MAP23 | Sunken Temple & Lake | Shared | S11, D09, D46 | Boatman Corvus |
| MAP24 | Woodland Shrine, Aethelgard Ruins & Vortex | Preserved / Restored | S12, S14, D10, D11 | Herbalist Senna |
| MAP25 | Old Watchtower & Cemetery | Shared | S15, S20, D12, D16 | Warden Sylas |
| MAP26 | Mountain Forge & Inverted Cavern | Shared | S21, S22, D17, D18 | Blacksmith Torin |
| MAP27 | Sanctuary Pass & Ridge Shrine | Shared | S24, S46, D20, D31 | — |
| MAP28 | Tameri Water & Clinic | Shared | S27, S31, S33, D21, D24 | Healer Mireille |
| MAP29 | Remoria Hillside & Marsh Fort | Shared | S28, S34, D22, D25 | — |
| MAP30 | Trade Ridge & Neutral Limestone Cave | Shared | S30, S37, D23, D26 | — |
| MAP31 | Hamlet & Storm Cliff | Shared | S42, S44, D28, D29 | — |
| MAP32 | Lunar Vault & Pilgrim Cave | Shared | S45, S47, D30, D32 | Pilgrim Oakhart |
| MAP33 | Lunar Spring & Roadside Grotto | Preserved / Shared | S48, S49, D33, D34 | — |
| MAP34 | Mountain Gorge & Ravine | Shared | S50, S51, D35, D36 | — |
| MAP35 | Frontier Store & Original Depot | Shared / Original | S53, D37 | Quartermaster Renn |
| MAP36 | Twin Writing Sanctuaries | Shared | S54, D38 | Scribe Naoki |
| MAP37 | Eastern Marsh & Desert Escarpment | Shared | D39, D40 | Pathfinder Yara |
| MAP38 | Snow Ridge & Plateau | Shared | D41, D44 | Frost-Watcher Freya |
| MAP39 | Bamboo Slope & Coastal Shoulder | Shared | D42, D43 | Harbormaster Jin |
| MAP40 | Wolfveil Canopy & Desert Observatory | Shared | D45, D47 | Dial-Keeper Amara |
| MAP41 | Abandoned City Quarter | Original / Shared | D48 | — |
| MAP42 | Hidden Sky Mountain & Gliding Ridge | Aerial Shelf (A40/A41) | S43, D01, D49 | Glider Initiate Zephyr |
| MAP43 | Hidden Sanctuary Garden | Secret Sanctuary | S55, D50 | — |
| MAP44 | Public Village Settlement | Preserved / Shared | S52 | Miller Hob |
| MAP45 | All-Map Collision, NavMesh & Streaming Audit | Diagnostic Layer | — | — |

**The atlas page disagrees with itself.** Besides the register above, each map on the page carries its own short list of quests, and that list is wrong for most maps: only 15 of the 125 quests appear in the list of the map they are placed on, and only four maps' lists match the register (MAP02, MAP18, MAP42, MAP43). For example the Lunar Clearing's own list names M01, M02 and D03, while the register places M02 and M03 there and D03 in the West Root Woodland. The register agrees with the story scripts and with the owner's prompt book (MAP21: S07, S08, D05, D06), so this page and the game follow the register. The per-map lists are not used by the game; they only show on the atlas page, and the page is the owner's file, so they were left as they are.

## 7. For the owner to decide

1. **The experience numbers** for M01, M02, M03 (5, 7, 36): keep or change.
2. **The creature's repeated line in stage 3**: keep, or leave stage 3 unspoken until a new line is written.
3. **New spoken lines for the fights** (section 8): approve, reword or drop; then they need recording.
4. **The older quests** (FS-S-D9): keep them out of the Fallen Sky map as now, re-dress them for it, or retire them. Their experience (level 103 from 20 quests) and the champion and elite mix-up go with this decision.
5. **Experience for the other dragons**: the Sand Dragon pays 0 XP.
6. **The atlas page's per-map quest lists**: correct them in the page from the register, if the page is still used for planning.

## 8. Proposed spoken lines (not in the game)

Nothing below is in the game or recorded. They are offered so the owner has something to accept, change or throw away. They keep to what M03 allows: the creature explains nothing and recognises nobody, and the woman gives nothing away.

| Where | Who | Proposed line | Stands in for |
|---|---|---|---|
| Stage 2, the creature turns on the light | Woman | "It's turning. Now!" | The written notice "It is turning on the light..." (M03: "The Goddess warns before integrity drops") |
| Stage 2, the blast was broken | Woman | "Good. Again, when it turns." | The notice "You broke its blast." |
| Stage 2, the barrier took the blast | Woman | "I have it. Don't let it do that twice." | The notice "The barrier took the blast..." |
| The player stays far from the creature | Woman | "Closer. It comes for the light when you stand back." | M03: "her spoken hint points to safe engagement range" |
| Stage 3 begins | Hero | "It isn't stopping." | Nothing today |
| Stage 3 begins | Woman | "It will. Stay with it." | Nothing today |

The creature is given no new words: its one line is all the script lets it say.

## 9. How to check it

**In the game** (`/gameview`, the Fallen Sky map, a new character):

1. On the road the quest tracker shows "The Journey Home: Follow the road home." Open the Quest Logbook: the chapter is under Main Story with "Location: Opening Forest Road".
2. Walk past the merchant without stopping: he calls "Keep to the road, lad." Or stop and talk as before.
3. After the light falls: "Find where the light fell, when ready." At the clearing: "+5 XP", the chapter moves to Completed, "The Broken Seal" opens.
4. In the sanctum the objective changes at the woman, at the twig and at the wolf. Stepping behind her: "+7 XP".
5. The fight: a card at each stage, lines as captions with the HUD still there, the blast warning in stage 2. At the defeat: the dragon power, then "+36 XP" after the fade. The logbook shows three completed chapters.
6. At the town fountain there is no "Speak with" prompt.

**Tests** (Node 22, from the repository folder):

```
node --test tests/game3d/story/threadsIntro.test.mjs tests/game3d/story/threadsQuestLog.test.mjs tests/game3d/story/storyDragon.test.mjs
```

`threadsQuestLog.test.mjs` plays the intro against the game's real quest store, quest list, experience curve and tracker.

**The components in a browser** (the real Quest Logbook, tracker and overlay, with the real store; needs Python Playwright):

```
node tools/fallen-sky-story/quest-log-check/build.mjs
python3 tools/fallen-sky-story/quest-log-check/check.py
```

The two pictures below are from that check: the game's own logbook component and styles, in headless Chrome, after a stand-in player walked the story (the icons are the same Lucide set from another package).

![The Quest Logbook during M02](quest-story-review-20261204/logbook-m02.jpg)

![The Quest Logbook after the intro](quest-story-review-20261204/logbook-completed.jpg)

## 10. Not done here

- M02's other two clues (the scorched crescent, the suspended shard): only the twig exists. One clue is enough for the chapter.
- M01's strap is a reply, not a "hold" action. M03's retry menu, assist mode and loaner weapon are not built (already listed in `STORY_DRAGON_20261203.md`).
- No side quest or discovery (section 1).
- The older quests' text and numbers (section 5).
