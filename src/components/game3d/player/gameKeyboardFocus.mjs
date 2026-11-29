// Who has the keyboard: the game or a control of its interface (owner 2026-11-29: the controls lock-up).
//
// The owner: "you end up being locked or stuck where you can't actually do anything else. Like you can't actually move
// around. The only way to actually move around is to click on another UI". Reproduced with real key presses:
//   - Enter gives the keyboard to the world chat (social/WorldChatPanel.jsx), and from then on every key is typed into
//     it: the game's handler rightly ignores keys aimed at a text field;
//   - a click on the game did not take the keyboard back: the game's mouse handler prevents the mouse press's default,
//     and with it the browser's own change of focus. So the hero could shoot, but not walk, jump or dodge, until a
//     click on another part of the interface moved the focus;
//   - a key held when the field took the keyboard stayed down for the game: its key-up went to the field;
//   - a button of the interface kept the keyboard after a mouse click on it. Left on a weapon slot, Enter pressed that
//     slot again and never opened the chat.
//
// The rules:
//   - a press on the game view takes the keyboard back from whatever control has it: a text field (it keeps what was
//     typed) or a button;
//   - when a text field takes the keyboard, the game lets go of every held key. The keys only: the mouse keeps its
//     holds and its captured look, so mouse-look goes on while typing and after it;
//   - a lone Alt keeps its browser default prevented. On Windows, Chrome and Edge hand the keyboard to their own menu
//     on a lone Alt, until the page is clicked; the game uses Alt to free the cursor. (That one could not be reproduced
//     through the test pane, where the browser's own interface is out of reach; it is prevented on that knowledge.)
//   - after a mouse click on the interface, while the game is taking input, the keyboard is the game's again: the
//     control that was clicked does not keep it. Kept all the same: a field the player types into, a control inside a
//     dialog or a form, and a control reached and pressed with the keyboard itself.
// Enter still opens the chat (out of a fight: social/chatVisibilityModel.mjs), and keys typed into it stay in it.
//
// Rules only: no DOM is touched except through the elements handed in. GameWorld3D wires the calls.

// The fields that swallow typed keys: the same ones whose keys the game's handler ignores.
export const TEXT_FIELD_SELECTOR = 'input, textarea, select, [contenteditable="true"]';

// Where a control keeps the keyboard after a mouse click: a dialog, a form, or a part that asks for it.
export const KEEPS_KEYBOARD_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], form, [data-keeps-keyboard="true"]';

// <input> kinds that are pressed or dragged, not typed into.
const PRESSED_INPUT_TYPES = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'image', 'color', 'file']);

const tagOf = (element) => String(element?.tagName || '').toLowerCase();

/** Does this element take typed keys for itself? */
export function isTextField(element) {
  try { return !!element && typeof element.matches === 'function' && element.matches(TEXT_FIELD_SELECTOR) === true; } catch { return false; }
}

/** Is this a field the player types into? A checkbox, a slider or a button-like input is pressed, not typed into. */
export function isTypingField(element) {
  if (!isTextField(element)) return false;
  if (tagOf(element) !== 'input') return true;
  return !PRESSED_INPUT_TYPES.has(String(element.type || 'text').toLowerCase());
}

/** Does some control have the keyboard? The page itself (its body) does not count. */
export function holdsKeyboard(element) {
  const tag = tagOf(element);
  return tag !== '' && tag !== 'body' && tag !== 'html';
}

const keepsKeyboard = (element) => {
  try { return typeof element.closest === 'function' && !!element.closest(KEEPS_KEYBOARD_SELECTOR); } catch { return false; }
};
const holdsTarget = (element, target) => {
  if (!target) return false;
  try { return element === target || (typeof element.contains === 'function' && element.contains(target) === true); } catch { return false; }
};

/**
 * The game's hold on the keyboard.
 *   getActiveElement()   the element that has the keyboard now (document.activeElement)
 *   releaseHeldKeys()    lets go of every held key: what each key-up would have done, a held skill dropped
 * Returns:
 *   onGamePress()        a mouse press on the game view: leaves whatever control has the keyboard. True when it did
 *   onFocusIn(target)    the keyboard moved to `target`: a text field lets go of the game's held keys. True when it did
 *   onKey(event)         a key on its way down or up: prevents the browser default that would take the keyboard away
 *                        (a lone Alt), unless a text field is being typed in. True when it did
 *   onPress(takesInput)  a pointer press anywhere on the page: remembers whether the game was taking input then
 *   onClick(event, takesInput)
 *                        a click anywhere on the page, with whether the game is taking input now. After a mouse click
 *                        whose press began while the game was taking input, the control that has the keyboard is
 *                        left. If the click opened a menu, only the clicked control itself is left: the menu's own
 *                        first control keeps the keyboard. True when a control was left
 */
export function createGameKeyboardFocus({ getActiveElement = () => null, releaseHeldKeys = () => {} } = {}) {
  let pressTookInput = false;
  const active = () => { try { return getActiveElement(); } catch { return null; } };
  const leave = (element) => { try { element.blur?.(); } catch { /* the control is gone: nothing holds the keyboard */ } };
  return {
    onGamePress() {
      const held = active();
      if (!holdsKeyboard(held)) return false;
      leave(held);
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
    onPress(takesInput) {
      pressTookInput = takesInput === true;
    },
    onClick(event, takesInput = true) {
      const began = pressTookInput;
      pressTookInput = false;
      // a press inside a menu, or a control pressed with Enter or Space (no mouse click: detail 0), keeps the keyboard
      if (!began || !(event?.detail > 0)) return false;
      const held = active();
      if (!holdsKeyboard(held) || isTypingField(held) || keepsKeyboard(held)) return false;
      if (takesInput !== true && !holdsTarget(held, event.target)) return false;
      leave(held);
      return true;
    },
  };
}
