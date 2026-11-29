/* global URL */ // a node global (eslint.config.js gives them to .js/.jsx only)
// The controls lock-up (owner 2026-11-29: "you end up being locked or stuck where you can't actually do anything else
// ... The only way to actually move around is to click on another UI"). Reproduced with real key presses: Enter gives
// the keyboard to the world chat, every key is then typed into it, and a click on the game never took the keyboard back
// (the game's mouse handler prevents the browser's own focus change); a key held at that moment stayed down for the
// game, whose key-up went to the chat field. The same family: a button of the interface kept the keyboard after a mouse
// click, so Enter pressed it again. And the owner's answer on Enter in a fight: "Not during combat".
// These checks hold the rules (player/gameKeyboardFocus.mjs, social/chatVisibilityModel.mjs), replay the lock-up
// against a small model of the page, and pin the world's wiring (GameWorld3D), in source like the sibling tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const MODULE = 'src/components/game3d/player/gameKeyboardFocus.mjs';
const load = async () => {
  assert.ok(existsSync(new URL('../' + MODULE, import.meta.url)), `${MODULE} exists`);
  return import('../' + MODULE);
};

// A small page: elements in a tree, one of which has the keyboard. Selectors are lists of a tag or of [name="value"].
const element = (tag, attrs = {}, parent = null) => ({
  tagName: tag.toUpperCase(), attrs, parent, type: attrs.type, blurred: 0,
  matches(selector) {
    return selector.split(',').map((s) => s.trim()).some((s) => {
      const attr = s.match(/^\[([a-z-]+)="([^"]*)"\]$/);
      return attr ? this.attrs[attr[1]] === attr[2] : s === tag;
    });
  },
  closest(selector) { for (let e = this; e; e = e.parent) if (e.matches(selector)) return e; return null; },
  contains(other) { for (let e = other; e; e = e.parent) if (e === this) return true; return false; },
});
function page() {
  const body = element('body');
  const canvas = element('canvas', {}, body);
  const chat = element('input', { placeholder: 'Message world chat' }, body);
  const weaponSlot = element('button', { 'aria-label': 'Draw Fantasy Bow in Ranged' }, body);
  const slotIcon = element('svg', {}, weaponSlot);
  const mapButton = element('button', { 'aria-label': 'Open world map' }, body);
  const pvp = element('input', { type: 'checkbox' }, body);
  const services = element('div', { class: 'services-menu' }, body);     // a menu the game gives way to (a flag is set)
  const servicesFirst = element('button', { 'data-service-close': 'true' }, services);
  const shop = element('div', { role: 'dialog' }, body);                 // a dialog that sets no flag
  const shopTab = element('button', {}, shop);
  const doc = { active: body };
  const all = [body, canvas, chat, weaponSlot, slotIcon, mapButton, pvp, services, servicesFirst, shop, shopTab];
  for (const el of all) el.blur = () => { el.blurred += 1; if (doc.active === el) doc.active = body; };
  return { body, canvas, chat, weaponSlot, slotIcon, mapButton, pvp, services, servicesFirst, shop, shopTab, doc };
}
const keeper = async (p, onRelease = () => {}) => {
  const { createGameKeyboardFocus } = await load();
  return createGameKeyboardFocus({ getActiveElement: () => p.doc.active, releaseHeldKeys: onRelease });
};
const mouseClick = (target) => ({ detail: 1, target });
const keyClick = (target) => ({ detail: 0, target });

test('a text field has the keyboard; a button, the canvas and the page do not', async () => {
  const { isTextField, isTypingField, holdsKeyboard, TEXT_FIELD_SELECTOR } = await load();
  const p = page();
  assert.equal(isTextField(p.chat), true);
  assert.equal(isTextField(element('textarea')), true);
  assert.equal(isTextField(element('select')), true);
  assert.equal(isTextField(element('div', { contenteditable: 'true' })), true);
  for (const el of [p.body, p.canvas, p.mapButton, element('div'), null, undefined, {}]) assert.equal(isTextField(el), false);
  // the same fields whose keys the game's handler already ignores
  assert.match(read('src/components/game3d/GameWorld3D.jsx'), /e\.target\?\.matches\?\.\(TEXT_FIELD_SELECTOR\)/);
  assert.equal(TEXT_FIELD_SELECTOR, 'input, textarea, select, [contenteditable="true"]');
  // typed into: a text box of any kind. Pressed or dragged, not typed into: a checkbox, a radio, a slider, a button
  for (const el of [p.chat, element('input', { type: 'text' }), element('input', { type: 'search' }), element('input', { type: 'number' }),
    element('textarea'), element('select'), element('div', { contenteditable: 'true' })]) assert.equal(isTypingField(el), true);
  for (const type of ['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file', 'image']) {
    assert.equal(isTypingField(element('input', { type })), false, `an input of type ${type} is not typed into`);
  }
  for (const el of [p.weaponSlot, p.canvas, p.body, null, {}]) assert.equal(isTypingField(el), false);
  // some control has the keyboard, or the page itself does
  for (const el of [p.chat, p.weaponSlot, p.pvp, p.canvas]) assert.equal(holdsKeyboard(el), true);
  for (const el of [p.body, element('html'), null, undefined, {}]) assert.equal(holdsKeyboard(el), false);
});

test('the lock-up, replayed: Enter gives the chat the keyboard, and a press on the game takes it back', async () => {
  const p = page();
  let released = 0;
  const focus = await keeper(p, () => { released += 1; });
  // W is held; Enter: the chat field takes the keyboard (WorldChatPanel)
  p.doc.active = p.chat;
  assert.equal(focus.onFocusIn(p.chat), true, 'a text field took the keyboard');
  assert.equal(released, 1, 'every held key is let go: its key-up will go to the field, not to the game');
  // typing on: focus stays in the field, nothing more to let go
  assert.equal(focus.onFocusIn(p.canvas), false);
  assert.equal(released, 1);
  // the player clicks the game to shoot: the game takes the keyboard back
  assert.equal(focus.onGamePress(), true);
  assert.equal(p.chat.blurred, 1, 'the chat field is left');
  assert.equal(p.doc.active, p.body, 'the keyboard is the game\'s again');
  // a second press: nothing to leave
  assert.equal(focus.onGamePress(), false);
  assert.equal(p.chat.blurred, 1);
});

test('a press on the game leaves whatever control has the keyboard; focus moving to a button lets go of no key', async () => {
  const p = page();
  let released = 0;
  const focus = await keeper(p, () => { released += 1; });
  // a button that kept the keyboard (reached by Tab, or left there by anything else)
  p.doc.active = p.mapButton;
  assert.equal(focus.onFocusIn(p.mapButton), false, 'a button does not swallow the game\'s keys');
  assert.equal(released, 0);
  assert.equal(focus.onGamePress(), true, 'a press on the game takes the keyboard from a button too');
  assert.equal(p.mapButton.blurred, 1);
  assert.equal(p.doc.active, p.body);
  // a checkbox: the game ignores keys aimed at it, like any input
  p.doc.active = p.pvp;
  assert.equal(focus.onGamePress(), true);
  assert.equal(p.pvp.blurred, 1);
  // the page itself: nothing to leave
  assert.equal(focus.onGamePress(), false);
  assert.equal(p.body.blurred, 0);
  assert.equal(focus.onFocusIn(null), false);
  // a field that throws on blur does not break the click
  const broken = element('input'); broken.blur = () => { throw new Error('gone'); };
  p.doc.active = broken;
  assert.doesNotThrow(() => focus.onGamePress());
});

test('Alt keeps the keyboard in the game: its browser default is prevented, except while typing in a field', async () => {
  const p = page();
  const focus = await keeper(p);
  const key = (k, target) => { const e = { key: k, target, prevented: 0, preventDefault() { e.prevented += 1; } }; return e; };
  const down = key('Alt', p.body);
  assert.equal(focus.onKey(down), true);
  assert.equal(down.prevented, 1, 'a lone Alt would hand the keyboard to the browser\'s own menu on Windows');
  const typing = key('Alt', p.chat);
  assert.equal(focus.onKey(typing), false, 'in a text field Alt is the field\'s (Alt codes)');
  assert.equal(typing.prevented, 0);
  for (const k of ['w', ' ', 'Enter', 'Tab', 'Escape', 'Shift', 'Control', 'AltGraph']) {
    const e = key(k, p.body);
    assert.equal(focus.onKey(e), false, `${k} is not touched here`);
    assert.equal(e.prevented, 0);
  }
});

test('after a mouse click on a button of the interface, the keyboard is the game\'s again', async () => {
  const p = page();
  const focus = await keeper(p);
  // the player clicks a weapon slot (the press lands on its icon); the browser puts the keyboard on the slot
  focus.onPress(true);
  p.doc.active = p.weaponSlot;
  assert.equal(focus.onClick(mouseClick(p.slotIcon), true), true);
  assert.equal(p.weaponSlot.blurred, 1, 'the slot does not keep the keyboard: Enter would press it again');
  assert.equal(p.doc.active, p.body);
  // a checkbox and a slider are pressed, not typed into: handed back too (the game ignores keys aimed at an input)
  focus.onPress(true);
  p.doc.active = p.pvp;
  assert.equal(focus.onClick(mouseClick(p.pvp), true), true);
  assert.equal(p.pvp.blurred, 1);
  // a click that leaves the keyboard on nothing: nothing to do
  focus.onPress(true);
  assert.equal(focus.onClick(mouseClick(p.canvas), true), false);
  assert.equal(p.body.blurred, 0);
});

test('what keeps the keyboard after a click: a typing field, the keyboard\'s own press, a menu, a dialog, a form', async () => {
  const p = page();
  const focus = await keeper(p);
  // a click into the chat field: the player is going to type
  focus.onPress(true);
  p.doc.active = p.chat;
  assert.equal(focus.onClick(mouseClick(p.chat), true), false);
  assert.equal(p.chat.blurred, 0);
  // Enter or Space on a button reached with the keyboard: no mouse click (detail 0), the keyboard is in use there
  p.doc.active = p.mapButton;
  assert.equal(focus.onClick(keyClick(p.mapButton), true), false);
  focus.onPress(true); // even right after a mouse press somewhere
  assert.equal(focus.onClick(keyClick(p.mapButton), true), false);
  assert.equal(p.mapButton.blurred, 0);
  // a press that began inside a menu the game gives way to (inventory, settings): its controls keep the keyboard,
  // also when that very click closed the menu
  for (const takesInputNow of [false, true]) {
    focus.onPress(false);
    p.doc.active = p.servicesFirst;
    assert.equal(focus.onClick(mouseClick(p.servicesFirst), takesInputNow), false);
  }
  assert.equal(p.servicesFirst.blurred, 0);
  // a dialog that sets no flag, a form, and a part that asks for it
  focus.onPress(true);
  p.doc.active = p.shopTab;
  assert.equal(focus.onClick(mouseClick(p.shopTab), true), false, 'inside role="dialog"');
  assert.equal(p.shopTab.blurred, 0);
  for (const attrs of [{ role: 'alertdialog' }, { 'aria-modal': 'true' }, { 'data-keeps-keyboard': 'true' }]) {
    const holder = element('div', attrs, p.body); const inside = element('button', {}, holder); inside.blur = () => { inside.blurred += 1; };
    focus.onPress(true); p.doc.active = inside;
    assert.equal(focus.onClick(mouseClick(inside), true), false, JSON.stringify(attrs));
    assert.equal(inside.blurred, 0);
  }
  const form = element('form', {}, p.body); const submit = element('button', {}, form); submit.blur = () => { submit.blurred += 1; };
  focus.onPress(true); p.doc.active = submit;
  assert.equal(focus.onClick(mouseClick(submit), true), false, 'inside a form');
  // the press is remembered for one click only
  p.doc.active = p.weaponSlot;
  focus.onPress(true);
  assert.equal(focus.onClick(mouseClick(p.weaponSlot), true), true);
  p.doc.active = p.weaponSlot;
  assert.equal(focus.onClick(mouseClick(p.weaponSlot), true), false, 'no press before this click');
});

test('a click that opens a menu: the menu\'s own first control keeps the keyboard, the button that opened it does not', async () => {
  const p = page();
  const focus = await keeper(p);
  // the map button opens a menu, which puts the keyboard on its own first control before the click is over
  focus.onPress(true);
  p.doc.active = p.servicesFirst;
  assert.equal(focus.onClick(mouseClick(p.mapButton), false), false);
  assert.equal(p.servicesFirst.blurred, 0, 'keyboard navigation of the menu starts where the menu put it');
  // a menu that does not move the keyboard: the button that opened it would still hold it when the menu closes
  focus.onPress(true);
  p.doc.active = p.mapButton;
  assert.equal(focus.onClick(mouseClick(p.mapButton), false), true);
  assert.equal(p.mapButton.blurred, 1);
});

test('GameWorld3D: a press on the game view takes the keyboard back, a text field\'s focus lets go of the held keys, Alt is kept', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  assert.match(world, /import \{ TEXT_FIELD_SELECTOR, createGameKeyboardFocus \} from '\.\/player\/gameKeyboardFocus\.mjs';/);
  // one focus keeper
  assert.match(world, /const keyboardFocus = createGameKeyboardFocus\(\{ getActiveElement: \(\) => document\.activeElement, releaseHeldKeys: \(\) => releaseHeldKeys\(\) \}\);/);
  // the press: after the guards that mean the game is not taking input, before anything else
  const press = world.slice(world.indexOf('const onMouseDown = (e) => {'), world.indexOf('const onMouseDown = (e) => {') + 900);
  assert.match(press, /window\.__axeDialogueOpen\) return;\s*(?:\/\/[^\n]*\n\s*)*keyboardFocus\.onGamePress\(\);/);
  // a text field taking the keyboard, beside the window losing it
  assert.match(world, /const onFieldFocus = \(e\) => \{ keyboardFocus\.onFocusIn\(e\.target\); \};/);
  assert.match(world, /window\.addEventListener\('blur', onInputBlur\);\s*window\.addEventListener\('focusin', onFieldFocus\);/);
  assert.match(world, /window\.removeEventListener\('focusin', ?onFieldFocus\);/);
  // Alt, on its way down and up
  const down = world.slice(world.indexOf('const onKeyDown = (e) => {'), world.indexOf('const onKeyDown = (e) => {') + 700);
  assert.match(down, /if \(e\.key === 'Alt'\) \{\s*keyboardFocus\.onKey\(e\);/);
  assert.match(world, /if \(e\.key === 'Alt'\) \{ keyboardFocus\.onKey\(e\); altCursorHeld\.current = false; return; \}/);
});

test('GameWorld3D: every press and click on the page is handed to the keeper, with whether the game is taking input', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  const at = world.indexOf('const gameTakesInput = () =>');
  assert.ok(at > 0, 'gameTakesInput exists');
  const takes = world.slice(at, world.indexOf('const onAnyPress', at));
  // the game is taking input when nothing the key handler gives way to is open: its own three guard lines
  const down = world.slice(world.indexOf('const onKeyDown = (e) => {'), world.indexOf('const onKeyDown = (e) => {') + 1600);
  const guards = down.match(/if \(entryModeRef\.current \|\| entryCamera\.isActive\(\) \|\| window\.__axeHudEditMode\) return;[^\n]*\n\s*if \(window\.__axeTileInspectionEditing\) return;\s*if \(window\.__axeUiModalOpen \|\| window\.__axeServiceModeOpen \|\| window\.__axeWorldMapOpen \|\| window\.__axePauseMenuOpen \|\| window\.__axeDialogueOpen\) return;/);
  assert.ok(guards, 'the key handler\'s guards are the ones this test lists');
  for (const open of ['entryModeRef.current', 'entryCamera.isActive()', 'window.__axeHudEditMode', 'window.__axeTileInspectionEditing',
    'window.__axeUiModalOpen', 'window.__axeServiceModeOpen', 'window.__axeWorldMapOpen', 'window.__axePauseMenuOpen', 'window.__axeDialogueOpen']) {
    assert.ok(takes.includes(open), `gameTakesInput gives way to ${open}`);
  }
  assert.match(takes, /^const gameTakesInput = \(\) => !\(/);
  // the press is read before anything can change (capture); the click after the interface has handled it (bubble)
  assert.match(world, /const onAnyPress = \(\) => \{ keyboardFocus\.onPress\(gameTakesInput\(\)\); \};/);
  assert.match(world, /const onAnyClick = \(e\) => \{ keyboardFocus\.onClick\(e, gameTakesInput\(\)\); \};/);
  assert.match(world, /window\.addEventListener\('focusin', onFieldFocus\);\s*window\.addEventListener\('pointerdown', onAnyPress, true\);\s*window\.addEventListener\('click', onAnyClick\);/);
  assert.match(world, /window\.removeEventListener\('pointerdown', ?onAnyPress, ?true\);\s*window\.removeEventListener\('click', ?onAnyClick\);/);
});

test('GameWorld3D: a text field taking the keyboard lets go of the held keys, and of nothing that the mouse holds', () => {
  const world = read('src/components/game3d/GameWorld3D.jsx');
  const start = world.indexOf('const releaseHeldKeys = () => {');
  assert.ok(start > 0, 'the release exists');
  const release = world.slice(start, world.indexOf('const onFieldFocus = (e) => {', start));
  // everything a key-up clears: the key itself, a half-made double tap, a held Space, the crouch key, a skill being
  // charged, an area skill being channelled; and Alt, whose key-up frees nothing once it goes to the field
  const keyUp = world.slice(world.indexOf('const onKeyUp = (e) => {'), world.indexOf('const rightDragMoved = { current: false };'));
  for (const cleared of [/keys\.current\[k\] = false;/, /dodgeTaps\.keyUp\(k\);/, /setAirWalkHeld\?\.\(false\)/, /crouchTogglePressed\.current = false;/, /heldAOEKeys\.delete\(k\);/, /chargedKeys\.delete\(k\);/, /altCursorHeld\.current = false;/]) {
    assert.match(keyUp, cleared, `the key-up handler still clears ${cleared}`);
  }
  for (const let_go of [/altCursorHeld\.current = false;/, /dodgeTaps\.reset\(\);/, /playerAnim\?\.setAirWalkHeld\?\.\(false\);/, /crouchTogglePressed\.current = false;/, /keys\.current = \{\};/, /chargedKeys\.clear\(\);/, /hideSkillCharge\(\);/, /heldAOEKeys\.clear\(\);/]) {
    assert.match(release, let_go, `the release lets go of ${let_go}`);
  }
  // a held skill is dropped, never cast: a channel is stopped, and one still queued is unqueued
  assert.match(release, /abilityKeyPressed\.current = -1;\s*castInputMeta\.current = null;/);
  assert.match(release, /new CustomEvent\('axeAoeChannelStop', \{ detail: \{ token: held\.token \} \}\)/);
  assert.doesNotMatch(release, /abilityKeyPressed\.current = held\.slotIndex/);
  // keys only: the captured look, the mouse's holds and a fight's short states are the lost window's to drop
  for (const kept of [/exitPointerLock/, /rightButtonHeld/, /drag\.current/, /rightDragMoved/, /cancelBowCharge/, /killFlowCounter/, /pendingAbilityApproach/, /clearWorldMapMovement/, /onInputBlur/]) {
    assert.doesNotMatch(release, kept, `the release leaves ${kept} alone`);
  }
  // the lost window still drops all of it
  const blur = world.slice(world.indexOf('const onInputBlur = () => {'), start);
  assert.match(blur, /rightButtonHeld = false;/);
  assert.match(blur, /clearWorldMapMovement\(\);/);
  assert.match(world, /const clearWorldMapMovement = \(\) => \{[\s\S]{0,900}document\.exitPointerLock\?\.\(\);\s*\};/);
});

test('the chat still takes the keyboard on Enter and keeps typed keys to itself; it is in typing mode only while its field has the keyboard', () => {
  const chat = read('src/components/game3d/social/WorldChatPanel.jsx');
  // unchanged: Enter opens it, keys typed into it never reach the game, Enter on an empty field closes it
  assert.match(chat, /window\.addEventListener\('keydown', onKey, true\);/);
  assert.match(chat, /const onInputKey = \(e\) => \{\s*e\.stopPropagation\(\);/);
  assert.match(chat, /onKeyUp=\{\(e\) => e\.stopPropagation\(\)\}/);
  assert.match(chat, /if \(!text\) \{ close\(\); return; \}/);
  // Typing ends when the field loses the keyboard, with text in it or not. Left in typing mode with text, the effect
  // below gave the field the keyboard again whenever a menu closed, and Enter no longer opened the chat.
  assert.match(chat, /onBlur=\{\(\) => setTyping\(false\)\}/);
  assert.doesNotMatch(chat, /onBlur=\{\(\) => \{ if \(!draft\.trim\(\)\) setTyping\(false\); \}\}/);
  assert.match(chat, /if \(suppressed\) inputRef\.current\?\.blur\(\);\s*else if \(typing\) inputRef\.current\?\.focus\(\);\s*\}, \[typing, suppressed\]\);/);
  // what was typed is cleared only by sending it or by closing the chat
  assert.equal((chat.match(/setDraft\(''\)/g) || []).length, 2);
});

test('Enter does not open the chat in a fight (owner: "Not during combat"); a chat that is already open stays usable', async () => {
  const { nextChatEnterState } = await import('../src/components/game3d/social/chatVisibilityModel.mjs');
  const opened = { expanded: true, typing: true, tab: 'world' };
  // out of a fight Enter opens it, as before
  assert.deepEqual(nextChatEnterState({}), opened);
  assert.deepEqual(nextChatEnterState({ inCombat: false, expanded: true }), opened);
  // in a fight it does not: with the chat idle, or showing its last lines
  assert.equal(nextChatEnterState({ inCombat: true }), null);
  assert.equal(nextChatEnterState({ inCombat: true, expanded: true }), null);
  assert.equal(nextChatEnterState({ inCombat: true, tab: 'party' }), null);
  // a chat already being typed in was never this function's: Enter there is the field's own (it sends)
  assert.equal(nextChatEnterState({ typing: true }), null);
  assert.equal(nextChatEnterState({ typing: true, inCombat: true }), null);

  const chat = read('src/components/game3d/social/WorldChatPanel.jsx');
  // the game's own test of a fight, the one the eight-way facing rule reads
  assert.match(chat, /import \{ isInCombat \} from '\.\.\/combatMusicController';/);
  assert.match(read('src/components/game3d/combatMusicController.jsx'), /export function isInCombat\(\) \{ return currentState === STATE\.COMBAT; \}/);
  assert.match(read('src/components/game3d/GameWorld3D.jsx'), /import \{ isInCombat \} from '\.\/combatMusicController';/);
  // asked at the moment Enter is pressed, in the one place that opens the chat by Enter
  const enter = chat.slice(chat.indexOf('const next = nextChatEnterState({'), chat.indexOf('if (!next) return;'));
  assert.match(enter, /repeat:event\.repeat,\s*inCombat:isInCombat\(\),\s*\}\);/);
  // and nowhere else: the field sends and closes in a fight, and a click on a chat tab still opens it
  assert.equal((chat.match(/isInCombat/g) || []).length, 2, 'the import and the one call');
  const field = chat.slice(chat.indexOf('const send = async () => {'), chat.indexOf('if (!showDock'));
  assert.doesNotMatch(field, /inCombat|isInCombat/);
  assert.match(chat, /onClick=\{\(\)=>\{setTab\('world'\);setExpanded\(true\);setTyping\(true\);\}\}/);
});
