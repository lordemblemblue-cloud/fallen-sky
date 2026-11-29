// Who has the keyboard: the game or a text field (owner 2026-11-29: the controls lock-up).
//
// The owner: "you end up being locked or stuck where you can't actually do anything else. Like you can't actually move
// around. The only way to actually move around is to click on another UI". Reproduced with real key presses:
//   - Enter gives the keyboard to the world chat (social/WorldChatPanel.jsx), and from then on every key is typed into
//     it: the game's handler rightly ignores keys aimed at a text field;
//   - a click on the game did not take the keyboard back: the game's mouse handler prevents the mouse press's default,
//     and with it the browser's own change of focus. So the hero could shoot, but not walk, jump or dodge, until a
//     click on another part of the interface moved the focus;
//   - a key held when the field took the keyboard stayed down for the game: its key-up went to the field.
//
// The rules:
//   - a press on the game view takes the keyboard back from a text field (the field keeps what was typed);
//   - when a text field takes the keyboard, the game lets go of every held key. The keys only: the mouse keeps its
//     holds and its captured look, so mouse-look goes on while typing and after it;
//   - a lone Alt keeps its browser default prevented. On Windows, Chrome and Edge hand the keyboard to their own menu
//     on a lone Alt, until the page is clicked; the game uses Alt to free the cursor. (That one could not be reproduced
//     through the test pane, where the browser's own interface is out of reach; it is prevented on that knowledge.)
// Enter still opens the chat, and keys typed into it still stay in it.
//
// Rules only: no DOM is touched except through the elements handed in. GameWorld3D wires the three calls.

// The fields that swallow typed keys: the same ones whose keys the game's handler ignores.
export const TEXT_FIELD_SELECTOR = 'input, textarea, select, [contenteditable="true"]';

/** Does this element take typed keys for itself? */
export function isTextField(element) {
  try { return !!element && typeof element.matches === 'function' && element.matches(TEXT_FIELD_SELECTOR) === true; } catch { return false; }
}

/**
 * The game's hold on the keyboard.
 *   getActiveElement()   the element that has the keyboard now (document.activeElement)
 *   releaseHeldKeys()    lets go of every held key: what each key-up would have done, a held skill dropped
 * Returns:
 *   onGamePress()        a mouse press on the game view: leaves a text field that has the keyboard. True when it did
 *   onFocusIn(target)    the keyboard moved to `target`: a text field lets go of the game's held keys. True when it did
 *   onKey(event)         a key on its way down or up: prevents the browser default that would take the keyboard away
 *                        (a lone Alt), unless a text field is being typed in. True when it did
 */
export function createGameKeyboardFocus({ getActiveElement = () => null, releaseHeldKeys = () => {} } = {}) {
  return {
    onGamePress() {
      let field = null;
      try { field = getActiveElement(); } catch { field = null; }
      if (!isTextField(field)) return false;
      try { field.blur?.(); } catch { /* the field is gone: nothing holds the keyboard */ }
      return true;
    },
    onFocusIn(target) {
      if (!isTextField(target)) return false;
      releaseHeldKeys();
      return true;
    },
    onKey(event) {
      if (event?.key !== 'Alt' || isTextField(event.target)) return false;
      event.preventDefault?.();
      return true;
    },
  };
}
