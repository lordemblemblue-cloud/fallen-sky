# Character page (C / I) loads on the first press (owner request, 2026-12-07)

You said (18:09 EST):

> when you're trying to go to your UI, which is your inventory, you press C, press I, and you go to the inventory, it
> doesn't load up. You have to go to the UI page ... And sometimes it's not even done. You got to go back to skill
> book, then put it back on inventory before it shows up and load up.

C and I both open the same Character page. It has the Character, Equipment (with the Inventory), Vanity and Aura tabs.

## Why it happened

There were two separate problems, and either one produces what you saw.

1. **An error while the page first opened took the whole page down.**
   - If anything on the page failed during its first second, every tab was replaced by "This service panel could not
     load". The 3D character viewer failing to start was enough, for example when the browser wouldn't give it a
     renderer while the game held its own.
   - Selecting Character again didn't help: the page wasn't rebuilt.
   - Opening another page (Skill Book) and coming back rebuilt it, which is why that worked.
2. **The first open loaded its code in three steps, one after another.**
   - The steps: the page, then its Character tab, then the 3D viewer.
   - Each step only started once the one before had appeared. On a busy game, a slow connection or the development
     server, that took seconds: "Opening Character…", then "Loading Character…", then "Loading character model…".
   - After one visit the code was cached, so later opens were quick.

I reproduced both in a browser with the real page code, and your exact sequence:
- C → "could not load";
- Character again → still broken;
- Skill Book, then Character → loaded.

| Before (main): the same one-time viewer failure | After |
|---|---|
| ![before](character-page-load-20261207/before-main.jpg) | ![after](character-page-load-20261207/after-fix.jpg) |

The empty middle of the "after" picture is the test character's model, which isn't on the test machine. It's empty on
main too.

## What changes

- **The 3D viewer fails on its own.** If it can't start, it tries once more after 0.6 s. If it still can't, its box
  says "Character model unavailable" with a Retry button, and the stats, gear and Inventory still show.
- **A page that fails while opening retries by itself** once, after 0.3 s. It shows "Opening Character…" in the
  meantime, not the error.
- **If it fails again, opening the page again retries it.** That covers C, I, the Escape menu and the Services list.
  You no longer have to go through another page.
- **The pages' code loads in the background** about 1.5 s after the world is ready. It goes one page at a time, in
  idle moments, starting with the Character page. The first C or I then opens at once. If a background load fails,
  nothing breaks: the page loads its code itself, as before.

## Measured (browser, real page code, each code chunk delayed 600 ms)

| | Main | Now |
|---|---|---|
| First C: page shown | about 3 s | 0.3 s |
| First C: 3D viewer shown | about 6 s | 1.2 s |
| 3D viewer fails on the first open | "could not load" until another page and back | page loads; viewer recovers |
| Another part of the page fails once | "could not load" | page loads within a second |
| It fails twice, then Character is selected again | still "could not load" | loads |
| Character and Equipment tabs, no failure | — | pixel-identical to main |

## What doesn't change

- The page itself: tabs, layout, inventory and styles.
- The keys: C or I opens Character; a second C closes it.

## Checked

- `tests/game3d-character-page-load-20261207.test.mjs`: 7 of 7 pass. It covers:
  - the open counter;
  - both guards (retry once, message, retry on reopen, viewer Retry);
  - the background loading (order, failures, cancel, and that it covers every page's lazily loaded code);
  - the wiring.
- 14 existing test files that use these modules: the same 10 failures as main. Two of their assertions pinned the old
  source text; they now accept the new form.
- Not played live.
