/* global URL */ // a node global (eslint.config.js gives them to .js/.jsx only)
// The controls lock-up (owner 2026-11-29: "you end up being locked or stuck where you can't actually do anything else
// ... The only way to actually move around is to click on another UI"). Reproduced with real key presses: Enter gives
// the keyboard to the world chat, every key is then typed into it, and a click on the game never took the keyboard back
// (the game's mouse handler prevents the browser's own focus change); a key held at that moment stayed down for the
// game, whose key-up went to the chat field. These checks hold the rules (player/gameKeyboardFocus.mjs), replay the
// lock-up against a small model of the page, and pin the world's wiring (GameWorld3D), in source like the sibling tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const MODULE = 'src/components/game3d/player/gameKeyboardFocus.mjs';
const load = async () => {
  assert.ok(existsSync(new URL('../' + MODULE, import.meta.url)), `${MODULE} exists`);
  return import('../' + MODULE);
};

// A small page: elements that match selectors, one of which has the keyboard.
const element = (tag, attrs = {}) => ({
  tagName: tag.toUpperCase(), attrs, blurred: 0,
  matches(selector) {
    return selector.split(',').map((s) => s.trim()).some((s) => {
      const editable = s.match(/^\[contenteditable="true"\]$/);
      if (editable) return this.attrs.contenteditable === 'true';
      return s === tag;
    });
  },
});
function page() {
  const body = element('body');
  const canvas = element('canvas');
  const chat = element('input', { placeholder: 'Message world chat' });
  const mapButton = element('button', { 'aria-label': 'Open world map' });
  const doc = { active: body };
  for (const el of [body, canvas, chat, mapButton]) el.blur = () => { el.blurred += 1; if (doc.active === el) doc.active = body; };
  return { body, canvas, chat, mapButton, doc };
}

test('a text field has the keyboard; a button, the canvas and the page do not', async () => {
  const { isTextField, TEXT_FIELD_SELECTOR } = await load();
  const p = page();
  assert.equal(isTextField(p.chat), true);
  assert.equal(isTextField(element('textarea')), true);
  assert.equal(isTextField(element('select')), true);
  assert.equal(isTextField(element('div', { contenteditable: 'true' })), true);
  for (const el of [p.body, p.canvas, p.mapButton, element('div'), null, undefined, {}]) assert.equal(isTextField(el), false);
  // the same fields whose keys the game's handler already ignores
  assert.match(read('src/components/game3d/GameWorld3D.jsx'), /e\.target\?\.matches\?\.\(TEXT_FIELD_SELECTOR\)/);
  assert.equal(TEXT_FIELD_SELECTOR, 'input, textarea, select, [contenteditable="true"]');
});

test('the lock-up, replayed: Enter gives the chat the keyboard, and a press on the game takes it back', async () => {
  const { createGameKeyboardFocus } = await load();
  const p = page();
  let released = 0;
  const focus = createGameKeyboardFocus({ getActiveElement: () => p.doc.active, releaseHeldKeys: () => { released += 1; } });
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

test('a press on the game leaves only a text field; focus moving to a button lets go of nothing', async () => {
  const { createGameKeyboardFocus } = await load();
  const p = page();
  let released = 0;
  const focus = createGameKeyboardFocus({ getActiveElement: () => p.doc.active, releaseHeldKeys: () => { released += 1; } });
  p.doc.active = p.mapButton;
  assert.equal(focus.onFocusIn(p.mapButton), false, 'a button does not swallow the game\'s keys');
  assert.equal(released, 0);
  assert.equal(focus.onGamePress(), false, 'a focused button is left alone');
  assert.equal(p.mapButton.blurred, 0);
  p.doc.active = p.body;
  assert.equal(focus.onGamePress(), false);
  assert.equal(focus.onFocusIn(null), false);
  // a field that throws on blur does not break the click
  const broken = element('input'); broken.blur = () => { throw new Error('gone'); };
  p.doc.active = broken;
  assert.doesNotThrow(() => focus.onGamePress());
});

test('Alt keeps the keyboard in the game: its browser default is prevented, except while typing in a field', async () => {
  const { createGameKeyboardFocus } = await load();
  const p = page();
  const focus = createGameKeyboardFocus({ getActiveElement: () => p.doc.active, releaseHeldKeys: () => {} });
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
