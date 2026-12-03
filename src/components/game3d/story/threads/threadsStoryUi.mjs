// What the story overlay shows: the current line, choices, objective, journal notes and short notices.
// The story runtime writes it; hud/ThreadsStoryOverlay.jsx reads it.

let ui = Object.freeze({ line: null, caption: null, choices: [], objective: null, quest: null, journal: [], notice: null, fade: 0 });
const listeners = new Set();
let handlers = { choose: null, skip: null };

export const getStoryUi = () => ui;
export function subscribeStoryUi(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function setStoryUi(patch) {
  ui = Object.freeze({ ...ui, ...patch });
  listeners.forEach((fn) => fn(ui));
}
export function bindStoryUiHandlers(next) {
  handlers = { ...handlers, ...next };
}
export const chooseStoryOption = (id) => handlers.choose?.(id);
export const skipStoryLine = () => handlers.skip?.();
export function resetStoryUi() {
  ui = Object.freeze({ line: null, caption: null, choices: [], objective: null, quest: null, journal: [], notice: null, fade: 0 });
  handlers = { choose: null, skip: null };
  listeners.forEach((fn) => fn(ui));
}
