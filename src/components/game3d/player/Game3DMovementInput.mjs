import {GAME3D_BINDING_DEFINITIONS,game3dActionForCode} from './Game3DKeybinds.mjs';
const physical=Object.freeze({KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d'});
// Retain the existing explicit Shift+weapon/menu/diagnostic chords while
// allowing remapped movement and attacks during sprint.
const legacyChord=event=>event?.shiftKey&&(/^(KeyC|KeyL|Digit[123]|F9)$/.test(event.code||''));
export function game3dInputKey(event){
  const code=String(event?.code||'');
  const binding=game3dActionForCode(code);
  if(legacyChord(event))return '';
  if(binding?.kind==='gameplay'&&(!event?.ctrlKey&&!event?.altKey&&!event?.metaKey||
      binding.id==='swimDown'||binding.id==='sprint'||['moveForward','moveBackward','moveLeft','moveRight'].includes(binding.id)))return binding.value;
  if(binding||GAME3D_BINDING_DEFINITIONS.some(def=>def.code===code))return '';
  // Right Shift retains its historical sprint fallback only if the default
  // left Shift is still bound (the explicit remap wins otherwise).
  if(code==='ShiftRight')return game3dActionForCode('ShiftLeft')?.id==='sprint'?'shift':'';
  // System controls not yet migrated remain handled by their existing code.
  return physical[code]||String(event?.key||'').toLowerCase();
}
export function game3dMoveAxes(keys={}){
  return {forward:(keys.w?1:0)-(keys.s?1:0),sideways:(keys.d?1:0)-(keys.a?1:0)};
}
