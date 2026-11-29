# The controls lock-up (2026-11-29)

**The owner's report**, 2026-11-29, in the ChatGPT conversation they shared with the animation-studio session: "you end
up being locked or stuck where you can't actually do anything else. Like you can't actually move around. The only way to
actually move around is to click on another UI".

**The owner's answers**, relayed by the hub the same day:

- Asked whether someone should track down the controls locking up until the map or another menu is clicked:
  **"Yes, track it down"**.
- Asked "Should Enter still open the chat in the middle of combat?": **"Not during combat"**.

The hub added one more piece to the same branch: after a mouse click, the HUD's buttons hand the keyboard back to the
game, and keyboard navigation of the menus is kept.

## The cause

A control of the interface takes the keyboard, and nothing gave it back to the game. Line numbers in points 1 to 6 are
main `d1d0aa8b`, before any fix.

1. **Enter gives the keyboard to the world chat.** `social/WorldChatPanel.jsx:133` listens for Enter before the game
   does, `:130` puts the chat in typing mode, and `:143` focuses its field.
2. **Every key is then typed into the chat.** The field stops its keys from reaching the game (`:175`, `:213`), and the
   game ignores keys aimed at a text field anyway (`GameWorld3D.jsx:2911`). Both are right.
3. **A click on the game did not give the keyboard back.** The game's mouse handler (`GameWorld3D.jsx:3252`) prevents
   the press's default (`:3295` for the left button, `:3340` for the right). In a browser that also cancels the change
   of focus. So the hero could still swing and shoot, but W / A / S / D, the jump, the dodge and the skill keys all went
   on being typed into the chat.
4. **A click on any other part of the interface moved the focus**, and the keys worked again. That is the owner's
   workaround.
5. **A key held at that moment stayed down.** Its key-up went to the chat field, so the game's key-up handler
   (`GameWorld3D.jsx:3183`) never ran for it. The hero walked on by themselves.
6. **A second way in.** With text in its field, the chat stayed in typing mode after losing the keyboard
   (`WorldChatPanel.jsx:214`). The chat then took the keyboard back by itself whenever a menu closed (`:141` to `:144`),
   and Enter no longer opened it, because the chat believed it was already open.
7. **A button kept the keyboard after a mouse click.** After a click on a weapon slot, the slot had the keyboard. Enter
   then pressed the slot again and never opened the chat: the chat rightly never takes Enter from a button. A click on
   the game did not free it either.
8. **A checkbox kept it too, and then the hero could not move.** The game ignores every key aimed at an `input`, of
   any kind. After a click on the "keep on" checkbox of the Horizon Vision panel, W / A / S / D did nothing.

### How it was reproduced

With real key presses and clicks sent through the browser pane, on Adam, on the dev server.

Before any change (main `d1d0aa8b`):

| Step | What happened |
| --- | --- |
| Enter, then W twelve times | The chat field has the keyboard and holds "wwwwwwwwwwww". The hero has not moved. |
| Left and right clicks on the game | The hero shoots. The keyboard stays in the chat field. |
| A click on the compass | The keyboard leaves the chat. The keys work again. |
| W held, then Enter | The hero keeps walking at 4.4 m/s with no key down. |
| Text left in the chat, then the Services menu opened and closed | The chat takes the keyboard back by itself. |

On main `b14c743c`, which holds only the first commit of this branch:

| Step | What happened |
| --- | --- |
| A click on the bow's weapon slot | The slot has the keyboard. |
| Enter | The chat does not open. |
| A click on the game, then Enter | The slot still has the keyboard. The chat does not open. |
| A click on Horizon Vision's "keep on" checkbox, then W twelve times | The checkbox has the keyboard. The hero moves 0.00 m. |
| A click on the game, then W twelve times | 3.5 m (the first commit already takes the keyboard back from an input). |

## The fix

`src/components/game3d/player/gameKeyboardFocus.mjs` holds the rules. `GameWorld3D.jsx` wires them. Line numbers are
the branch at `67628e5d`.

- **A press on the game view takes the keyboard back** from whatever control has it: a text field, which keeps what was
  typed, or a button (`GameWorld3D.jsx:3296`, the first thing the mouse handler does once it knows the game is taking
  input).
- **When a text field takes the keyboard, the game lets go of every held key** (`:3595` listens, `:3193` releases). It
  does what each key-up would have done:
  - the key itself, a half-made double tap, a held Space, the crouch key and Alt are let go;
  - a skill being charged and an area skill being channelled are dropped, not cast, as when a menu opens.
- **A lone Alt keeps its browser default prevented** (`:2905` on the way down, `:3222` on the way up), except while a
  text field is being typed in. The game uses Alt to free the cursor. On Windows, Chrome and Edge hand the keyboard to
  their own menu on a lone Alt until the page is clicked.
- **After a mouse click on the interface, the control that was clicked does not keep the keyboard** (`:3217` to `:3220`,
  listeners at `:3596` and `:3597`). See below.
- `social/WorldChatPanel.jsx:222`: **the chat is in typing mode only while its field has the keyboard.** What was typed
  is kept and comes back on the next Enter.
- `social/chatVisibilityModel.mjs:7` and `WorldChatPanel.jsx:128`: **in a fight, Enter does not open the chat.** See
  below.

### A mouse click on the interface

- **When.** A real mouse click, whose press began while the game was taking input. The game is taking input when none
  of the things its key handler gives way to is open: the entry screens, the HUD editor, the tile editor, a menu, the
  world map, the Services menu, a dialogue.
- **What.** The control that has the keyboard is left, and the keyboard is the game's again.
- **What keeps the keyboard all the same:**
  - a field the player types into;
  - a control inside a dialog or a form (`role="dialog"`, `role="alertdialog"`, `aria-modal="true"`, `form`), or inside
    a part marked `data-keeps-keyboard="true"`;
  - a control pressed with Enter or Space: the keyboard is in use there;
  - every control of a menu the game gives way to, such as the inventory and the settings. Their keyboard navigation is
    as it was;
  - a panel that keeps its clicks to itself (it stops them before they reach the window), as the trade panel does.
- **A click that opens a menu.** The menu's own first control keeps the keyboard. The button that opened it does not.

### Enter in a fight

- The test is the game's own `isInCombat()` (`combatMusicController.jsx`), the one the eight-way facing rule reads. The
  hero is in combat from a hit given or taken until 5 s after the last one.
- **Only opening the chat by Enter is refused.** A chat that is already open when a fight starts stays usable: its
  field types, sends and closes as before. A click on a chat tab still opens the chat.
- Nothing is shown when Enter is refused. The owner decided that on 2026-11-29: asked "Should the game show a short
  hint when Enter is refused in combat?", they answered **"No hint"**.
- **Worth knowing.** The game sends its hit event on every sword swing, also a swing at nothing. So for 5 s after any
  sword swing Enter does not open the chat. A bow shot at nothing does not count.

### Keys only

Opening the chat lets go of keys, and of nothing else. The mouse keeps its holds, its drag and its captured look, so
mouse-look goes on while typing and after it.

The first commit reused the release a lost window gets. That one also frees the captured look, so a player who typed a
line in the middle of a run would have lost mouse-look until the next click on the game. The second commit narrowed it,
and the test pins both sides.

## What did not change

- Out of a fight, Enter opens the chat. Keys typed into it stay in it. Enter sends; Enter on an empty field, or Escape,
  closes it.
- Clicking the World tab while typing keeps the text, and the field has the keyboard again afterwards. The Party tab
  runs the same line. The Clan and Combat tabs end typing, as before.
- A control reached with the keyboard keeps it. Enter on a weapon slot that has the keyboard presses the slot.
- Inside a menu, a mouse click leaves the keyboard on the control that was clicked, and Tab and Shift+Tab move on from
  there.

## Evidence

- **`tests/game3d-controls-lockup.test.mjs`**: 12 tests. They hold the rules, replay the lock-up against a small model
  of a page, and pin the wiring and the chat's rules in source. On main `b14c743c`, 9 of the 12 fail; the 3 that pass
  cover what main already has.
- **Live, on the final code**, with real key presses and clicks, classic WebGL, route `/gameview?renderer=webgl`:

| Step | Dev, Adam | Dev, Eve | Production, Adam | Production, Eve |
| --- | --- | --- | --- | --- |
| Enter, then W twelve times | typed into the chat; hero still | the same | the same | the same |
| One click on the game | keyboard back; text kept | the same | the same | the same |
| S twelve times, after the click | 3.5 m (a blink) | 3.5 m | 3.5 m | 3.5 m |
| W held (2.05 to 2.25 m walked in 0.5 s), then Enter | 0.00 m in the next second | 0.00 m | 0.00 m | 0.00 m |
| The game frees the captured look when the chat opens | never | never | never | never |
| A lone Alt, then W twelve times | prevented, down and up; 3.5 m | the same | the same | the same |
| Chat open, combat starts, two more letters, then Enter on the emptied field | "abcd"; the chat closes | the same | the same | the same |
| Enter in combat, then W twelve times | the chat stays shut; 3.5 m | the same | the same | the same |
| Enter 7 to 8 s after the last combat event | the chat opens | opens | opens | opens |
| A mouse click on the bow's weapon slot, then Enter | keyboard is the page's; the chat opens | the same | the same | the same |
| The slot given the keyboard by script, as Tab would; Enter; then a click on the game | the slot keeps it; the click takes it | the same | not run | the same |
| A click on Horizon Vision's "keep on" checkbox, then W twelve times | 3.5 m | not run | not run | 3.5 m |
| Services menu: a click on a tile, then Tab | keyboard stays on the tile; Tab moves on | not run | the same, and Shift+Tab | not run |
| Services menu closed with Escape, then Enter | see the note below | not run | menu gone; keyboard is the page's; the chat opens | not run |
| A click on the map button, Escape, W twelve times, Enter | not run | not run | map opens; keyboard is the page's; 3.5 m; the chat opens | not run |
| A real sword swing, then Enter 1 s later; Enter again after 8 quiet seconds | not run | not run | shut; then opens | not run |

- **How combat was started.** With the game's own `playerTookDamage` event, the one sent when the hero is hit. On the
  dev server `isInCombat()` was read as well: true after the event, false 7 s later. On the production build Adam's
  real sword swing started it too.
- **The Services menu in the test tab.** The pane's background tab does not advance the menu's closing animation. The
  menu then stayed in the page with the keyboard on its last tile, and Enter pressed that tile. With the tab in front
  the menu left the page and the keyboard was the page's. In a real browser that window is the animation's 0.2 s. It is
  older than this branch and not changed.
- **The captured look.** The browser pane refuses to capture the pointer, so the page was told the canvas had it, and
  the game's own call that frees it was counted. Opening the chat on this branch: 0 calls. Opening the Services menu:
  the count rises, so the counter works. On main `b14c743c` the count rose by 1 when the checkbox took the keyboard:
  that is the first commit's wider release.
- The suite, ESLint and build results are in the hand-back
  (`docs/project-record/handoffs/20261129-claude-controls-lockup.md`).

## Limits

- **Alt was not reproduced as a lock-up.** The browser's own menu is out of the pane's reach. The fix rests on how
  Chrome and Edge behave on Windows. What was seen: both of a lone Alt's events now reach the page prevented, and the
  keys work after it.
- **A real captured pointer was not tested**, for the reason above.
- **A press that ends off the control** (press, drag away, release) makes no click. The control then keeps the keyboard
  until the next click on the game.
- **Not run:** the WebGPU renderer, touch and mobile, two clients at once.

## Decisions that are the owner's

- **Should a sword swing at nothing count as combat here?** It does today, by the game's own rule, for 5 s. Still open.
- **Should the game say why Enter did nothing in a fight?** Decided on 2026-11-29: "No hint".
