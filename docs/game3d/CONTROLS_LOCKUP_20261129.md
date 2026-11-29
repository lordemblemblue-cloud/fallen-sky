# The controls lock-up (2026-11-29)

**The owner's report**, 2026-11-29, in the ChatGPT conversation they shared with the animation-studio session: "you end
up being locked or stuck where you can't actually do anything else. Like you can't actually move around. The only way to
actually move around is to click on another UI".

**The owner's instruction**, relayed by the hub the same day: asked whether someone should track down the controls
locking up until the map or another menu is clicked, the owner chose **"Yes, track it down"**.

## The cause

The world chat takes the keyboard, and a click on the game did not take it back. Line numbers are main `d1d0aa8b`,
before the fix.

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

### How it was reproduced

On the dev server, with real key presses and clicks sent through the browser pane, on Adam, before any change:

| Step | What happened |
| --- | --- |
| Enter, then W twelve times | The chat field has the keyboard and holds "wwwwwwwwwwww". The hero has not moved. |
| Left and right clicks on the game | The hero shoots. The keyboard stays in the chat field. |
| A click on the compass | The keyboard leaves the chat. The keys work again. |
| W held, then Enter | The hero keeps walking at 4.4 m/s with no key down. |
| Text left in the chat, then the Services menu opened and closed | The chat takes the keyboard back by itself. |

## The fix

`src/components/game3d/player/gameKeyboardFocus.mjs` holds three rules. `GameWorld3D.jsx` wires them. Line numbers are
the branch at `17d03a97`.

- **A press on the game view takes the keyboard back from a text field** (`GameWorld3D.jsx:3287`, the first thing the
  mouse handler does once it knows the game is taking input). The field keeps what was typed.
- **When a text field takes the keyboard, the game lets go of every held key** (`:3586` listens, `:3193` releases). It
  does what each key-up would have done:
  - the key itself, a half-made double tap, a held Space, the crouch key and Alt are let go;
  - a skill being charged and an area skill being channelled are dropped, not cast, as when a menu opens.
- **A lone Alt keeps its browser default prevented** (`:2905` on the way down, `:3214` on the way up), except while a
  text field is being typed in. The game uses Alt to free the cursor. On Windows, Chrome and Edge hand the keyboard to
  their own menu on a lone Alt until the page is clicked.

`social/WorldChatPanel.jsx:217`: **the chat is in typing mode only while its field has the keyboard.** What was typed is
kept and comes back on the next Enter.

### Keys only

Opening the chat lets go of keys, and of nothing else. The mouse keeps its holds, its drag and its captured look, so
mouse-look goes on while typing and after it.

The first version reused the release a lost window gets. That one also frees the captured look, so a player who typed a
line in the middle of a run would have lost mouse-look until the next click on the game. The second commit narrowed it,
and the test pins both sides.

## What did not change

- Enter opens the chat. Keys typed into it stay in it. Enter sends; Enter on an empty field, or Escape, closes it.
- Clicking the World tab while typing keeps the text, and the field has the keyboard again afterwards (checked live on
  Eve). The Party tab runs the same line. The Clan and Combat tabs end typing, as before.
- A focused button never swallowed the game's keys, and still does not. The game does not take focus from a button.
- Fields inside a menu are not touched: with a menu open, the game's mouse handler returns before the new call.

## Evidence

- **`tests/game3d-controls-lockup.test.mjs`**: 7 tests. They hold the three rules, replay the lock-up against a small
  model of a page, and pin the wiring and the chat's rules in source. On main `d1d0aa8b` without the fix, all 7 fail.
- **Live, on the final code**, with real key presses and clicks, classic WebGL, route `/gameview?renderer=webgl`:

| Step | Dev, Adam | Dev, Eve | Production, Adam | Production, Eve |
| --- | --- | --- | --- | --- |
| Enter, then W twelve times | typed into the chat; hero still | the same | the same | the same |
| One click on the game | keyboard back; text kept | the same | the same | the same |
| S twelve times, after the click | 3.5 m (a blink) | 3.5 m | 3.5 m | 3.5 m |
| W held (2.05 to 2.24 m walked in 0.5 s), then Enter | 0.00 m in the next second | 0.00 m | 0.00 m | 0.00 m |
| The game frees the captured look when the chat opens | never | never | never | never |
| Text left in the chat, the Services menu opened and closed, then A twelve times | not repeated | not repeated | not repeated | keyboard stays with the game; 3.5 m |
| A lone Alt | not repeated | prevented, down and up | not repeated | prevented, down and up |

  "Not repeated" cells passed on the first commit, on both bodies, on the dev server and on a production build; so did
  the World tab check, on Eve. The second commit changes only what is let go when the chat opens, which the W-held row
  covers.
- **The captured look.** The browser pane refuses to capture the pointer, so the page was told the canvas had it, and
  the game's own call that frees it was counted. Opening the chat: 0 calls. Opening the Services menu: the count rises,
  so the counter works.
- The suite, ESLint and build results are in the hand-back
  (`docs/project-record/handoffs/20261129-claude-controls-lockup.md`).

## Limits

- **Alt was not reproduced as a lock-up.** The browser's own menu is out of the pane's reach. The fix rests on how
  Chrome and Edge behave on Windows. What was seen: both of a lone Alt's events now reach the page prevented, and the
  keys work after it.
- **A real captured pointer was not tested**, for the reason above.
- **Not run:** the WebGPU renderer, touch and mobile, two clients at once.
- **Seen on the way, not changed:** after a click on a HUD button such as a weapon slot, that button keeps the focus.
  Enter then presses the button again and does not open the chat, until something else is clicked. Movement is not
  affected. This is the chat's own rule (it never takes Enter from a button) together with point 3 above. Whether a
  click on the game should also leave a button is the owner's call.

## Decisions that are the owner's

- **Enter still opens the chat in a fight.** A stray Enter still sends the next keys to the chat until the game is
  clicked. One click now fixes it, and nothing is left held. Whether Enter should open the chat during combat at all is
  not decided here.
