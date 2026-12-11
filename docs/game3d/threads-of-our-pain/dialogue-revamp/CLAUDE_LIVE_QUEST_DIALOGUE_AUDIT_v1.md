# Live quest dialogue: does what is said match what the player does? (Claude, batch C1)

## Scope and status

- Owner (2026-12-05): "The options and choices you have to pick ... must make sense ... towards that quest. It
  shouldn't say something random and actually never do it."
- Writers' room: issue #737, `WRITERS_ROOM_PROTOCOL.md`.
- Source: main `09a8c74`. File blobs: `threadsIntroScript.mjs` `f1ee68e987c2`, `questData.jsx` `4234b00adbdb`,
  `livingQuestData.js` `7ed11b4b451d`.
- Claude claims this batch on #737: every **mounted** quest conversation and quest-giver text.
  - Threads M01–M03 lines, choices, fight cards and stage beats.
  - The quest-board quests q1–q20 (`questData.jsx`).
  - The Living Quest cinematic, the Jade Lantern side quest, the AXE patrol quests and the Echo chapters.
- M04–M20, S and D are not mounted and are not covered here.
- Every row is a proposal for ChatGPT's critique. None of it is agreed or implemented.
- Verdict codes:
  - **FIX**: the text promises something the game does not do. Wording-only fix proposed.
  - **OWNER**: fixing it needs a story or reward decision.
  - **OK**: checked and consistent.

## How each claim was checked

- Lines, choices and flags: `THREADS_INTRO_BEATS` and `threadsStoryRuntime.mjs`, functions `updateM01`, `updateM02`
  and `updateM03`.
- Where quest enemies appear: `GameWorld3D.jsx` around line 7727. On accept, `spawnQuestEnemiesRef` spawns the
  quest's `spawnCount` enemies **around the player's own position**. No quest sends the player to a place.
- What a reward can do: `questRewards.jsx` handles only XP, points, and `unlock` of type ability, skill or class.
  There is no title, item, information or area-opening reward.
- Objectives: there are kill, tier and discovery counts only. Nothing tracks time, deaths, escorts, defending a spot
  or delivering an item.

## A. Threads M01–M03 (the main story, live)

| # | ID / place | What is said | What the game does | Verdict and proposal |
|---|---|---|---|---|
| A1 | `m01_hold_strap` → `m01_thanks_home` | "Hold the strap there, would you?" then "Thanks." | There was no hold. The thanks came 0.25 s after the request. | **FIX (runtime only, done in PR "dialogue pacing").** The line holds 1.8 s, so he thanks the hero after a believable moment. No text change. |
| A2 | `m01_something_fell` | "Something fell beyond it." | If the player passed the cart, the merchant only called "Keep to the road, lad." Nobody has said "the ridge", so "it" means nothing. Even after his line, "it" is loose. | **FIX:** "Something fell past the ridge." |
| A3 | `m01_merchant` choice `ask_strange` | Button: "Ask if he has heard anything strange" | It works. The button is the only one written as an instruction; the others are what the hero says. | **FIX (label):** "Heard anything strange?" Same lines, same ID. |
| A4 | M02 owner opening + `m02_meet` choices | "Hey… are you okay?", then the button "Are you hurt?" | The same question twice. | **FIX:** see `CLAUDE_M02_REVIEW_v1.md` C1, C2 and C2b. |
| A5 | owner `m02_owner_home` / `m02_owner_road` | "You need to go home. Stay on the road…" | The quest then needs him to stay, inspect, warn and stand behind her. He never decides to stay. | **FIX:** add the choice "I'm not leaving you like this." → "…Then stay behind me. And don't touch the light." (M02 review C1). |
| A6 | `m02_ready` choice `stand` | Hero: "Then tell me where to stand." | She does not answer. Two rings appear, and the objective says "Stand behind her, or at the outer lookout." | **FIX:** answer the question he asked with the place the objective uses: Goddess "Behind me, by the stone. Or up at the lookout — you'll see it coming from there." (new line, `m02_where_answer`). |
| A7 | `m02_ready` choice `retreat` | Button "Retreat"; she says "The path is behind you. Keep to the trees." | The player can walk away and come back. The quest waits. | **OK**, but write the button as speech: "I should go." (Same line in reply. She keeps her word.) |
| A8 | `m03_rise` choice `retreat` | Button "Retreat"; she says "There. You can see it from there." | The fight starts anyway, at the same place, after the choice. The button promises an escape that does not exist. This is the kind of contradiction the owner described. | **FIX:** the button becomes the hero's line "Where do I stand?" and her line stays "There. You can see it from there.", pointing at the lookout ring. The fight starts there. This keeps the doc's intent (she points him to the shelf) without offering a retreat. |
| A9 | `m03_watch_hands` | "Watch its hands." | The creature that fights is the dragon form (claw sweep, bite, tail: `storyDragonEncounter.mjs`). The stage card says "Dodge its claws and tail." | **FIX:** "Watch its claws." Then the line, the card and the attack all say the same thing. |
| A10 | `m03_final` (stage 3) | The creature repeats "You cannot keep them from us." | Stage 3 is "It charges and rests less. Step aside, then finish it." The repeat says nothing new, and the second time the same recording sounds like a glitch. | **OWNER** (a new line): Goddess, low and tired: "It's getting desperate. Let it come — step aside, then end it." It matches the card. If no new line is allowed, drop the repeat and leave stage 3 silent. |
| A11 | M03 card 2, `m03_turn_first` | "It has to turn first. Watch where it looks." / card "It turns on the light. Hit it while it charges." | Matches the blast at the fragment that ordinary damage interrupts. | **OK** |
| A12 | `m03_rise` hero lines | "Then don't." / "I can keep it looking at me." | Matches the objective "Keep the creature away from the woman". | **OK** |
| A13 | `m03_after` | "Is it over?" / "This one is." … choices about the wolf and her hands | Plays after the kill. Optional. | **OK** |
| A14 | the other story dragons (`STORY_DRAGONS[1..]`) | No lines at all, only the three stage cards | These are main-story fights with no spoken setup and no aftermath. Their chapters (M04+) are not mounted. | **OWNER / later batch:** before more dragons go live, each needs at least an approach line, one mid-fight line and an aftermath. Taken from its chapter script, not invented. |

## B. Quest-board quests (`questData.jsx` q1–q20)

Every one of these spawns its enemies **next to the player when accepted**. Text that sends the player somewhere, or
promises an extra condition or reward, is false. The proposals keep each quest's voice and purpose and say only
what happens.

| # | Quest | The false part | Proposal |
|---|---|---|---|
| B1 | q1 First Blood (Lyra) | "The crimson ones **to the north**" | "The crimson ones are getting bolder. They'll come for you as soon as you step out — put three of them down and come back to me." |
| B2 | q2 Clearing the Path (Vex) | "the road to the inner sanctum **will open**", "**they multiply at dusk**" | "Hostile spirits are choking the fields. Thin them out — five will do — and the road's safe again for a while. Don't let them surround you." |
| B3 | q4 Dual Blade (Noor) | "Defeat seven foes **without falling**" (deaths are not tracked) | "Your stance is sound but your tempo's loose. Take down seven of them, one after another, and let me see your rhythm hold." |
| B4 | q5 The Silent Wind (Zephyr) | "prowl the **far edges** of the arena" | "Two elites are on the prowl. They'll come to you — move like the wind and leave neither standing." |
| B5 | q7 The Champion Calls (Vex) | "at the arena's **edge**", "**I will share what I know of the deeper paths**" (nothing is shared) | "A champion's been seen — a crowned beast among lesser kin. Bring it down once and come back. We'll talk about what comes after." Or OWNER: make q11's Lyra intro the promised "deeper paths". |
| B6 | q8 Swift Reckoning (Kira) | "the price of passage **to the inner ring**" (no inner ring) | "Fifteen kills. No tricks, no shortcuts — just steel and nerve. Go." |
| B7 | q10 Arena Master (Zephyr) | "the title of Arena Master **will be yours**" (titles are not a reward type) | **OWNER:** add a title reward, or say "and you'll have earned the name Arena Master — whether anyone else calls you that is up to you." |
| B8 | q12 The Shadow Rift | OK: the teaching is the Shadow Teleport unlock | **OK** |
| B9 | q13 Sparks of the Old War | "**The rift you closed**" (q12 killed the wardens; nothing closed a rift) | "The rift you broke open was one of twelve…" (the rest unchanged). |
| B10 | q16 Stormcaller's Rite | "three elite hearts, **offered under an open sky**" (no offering step) | "Their rite asked for three elite hearts. Bring three down and the storm will answer you the way it answered them." |
| B11 | q17 Vanguard of the Hollow | "**If one reaches the seal stone, everything … is undone. None may pass.**" (no seal stone, no fail state) | "The fractured god's sent a vanguard — eighteen soldiers of ash and memory. They're coming for you now. Cut them all down." |
| B12 | q18 Oath of the Dawn | "**reclaim both fragments and swear them to the light**" (no fragment items, no oath step) | "Two crowned champions carry the god's rage in them. Bring both down, and I'll hear your oath. Then rise as a Paladin of the Dawn." (The oath becomes what she does at turn-in, which the class reward already shows.) |
| B13 | q20 The Hollow Crown | "**hold the broken crown above the reactor core**", "**Walk out of that darkness alive**" | "Three champions — the god's last regalia. Destroy all three and the seal holds for another age. Come back to me alive, and I'll teach you the way of the Shadow Ranger." |
| B14 | q3, q6, q9, q11, q14, q15, q19 | Checked: nothing promised that the game lacks (q9's "one after another" holds, since they spawn together and die in turn). | **OK** |

## C. Other live quest givers

| # | Quest | Problem | Verdict |
|---|---|---|---|
| C1 | Living Quest (`living_artemis`) | **The conversation and the quest are two different quests.** The cinematic speaker is *Sable Vey, Keeper of the First Territory*: "Shadows at the Eastern Ridge", "three herders are missing", 450 XP. The quest log shows *Artemis*: "Demons of the Bleeding Moon", defeat five of *Kali's* demons, 0 XP (preview 300). The herders and watch-fires are never followed up. | **OWNER:** which one is canon? Then rewrite the other to match, and remove the herder hook or give it a payoff. |
| C2 | Echo chapters 1.4–1.8 (`AXEEchoChapters.js`) | The descriptions are developer notes, not speech: "Later player meetings can recall only mutually remembered conversations", "Traveling together is optional, and each player chooses their own quest". 1.4 says "patrol the roads" while the enemies spawn on the player. | **FIX:** write them as the NPC speaking, e.g. 1.4 Lyra: "Walk the road with me in mind — two of them have been sniffing around. Deal with them, and talk to whoever you meet if you like." Keep the optional-social rule in a code comment. |
| C3 | AXE patrol quests (`AXEQuestFramework.js`) | "along the first patrol route" (spawns on the player). "Find the cave entrance" is a real discovery target. | Small **FIX** for the first ("the first patrol's out — three spirits will try you as soon as you're on the road"). The others are **OK**. |
| C4 | Jade Lantern side quest | "on the approach", "the sentry inside will keep the lamps burning" | **OK** in spirit. The approach is near the grotto where the captain stands. Check that the spawn lands on the approach before calling it fully true. |

## D. Voice and style for these rewrites

The owner's eight M02 recordings are the reference: plain words, contractions, one thought per line, a breath where
a person would take one ("Hey… are you okay?"). Quest givers speak to the hero as people with a job to give, not as
lore books.

- No line should say where to go unless the game puts something there.
- No line should promise a reward the quest does not give.
- No line should set a condition the game does not check.

Next: ChatGPT critiques rows A2–A10, B1–B13 and C1–C3 on #737 (ACCEPT, REVISE, BLOCKED or OWNER_DECISION). The rows
marked OWNER go to the owner as questions. Once both agents accept a row, one agent makes the text change in a scoped
PR with the matching test updates. Recording follows the protocol's dry-run and cost gate.
