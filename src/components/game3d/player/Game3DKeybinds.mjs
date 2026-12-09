// Player-editable physical bindings for the Game 3D service shortcuts and
// essential movement actions. This is a client preference only; it never
// grants permissions or changes server-authoritative combat behavior.
export const GAME3D_KEYBINDS_STORAGE_KEY = 'game3d_keybinds_v1';
export const GAME3D_BINDING_DEFINITIONS = Object.freeze([
  {id:'moveForward',label:'Move forward',code:'KeyW',kind:'gameplay',value:'w'},
  {id:'moveBackward',label:'Move backward',code:'KeyS',kind:'gameplay',value:'s'},
  {id:'moveLeft',label:'Move left',code:'KeyA',kind:'gameplay',value:'a'},
  {id:'moveRight',label:'Move right',code:'KeyD',kind:'gameplay',value:'d'},
  {id:'jump',label:'Jump / flight',code:'Space',kind:'gameplay',value:' '},
  {id:'interact',label:'Interact',code:'KeyE',kind:'gameplay',value:'e'},
  {id:'roll',label:'Directional dodge',code:'KeyH',kind:'gameplay',value:'dodge'},
  {id:'execution',label:'Execute weakened enemy',code:'KeyR',kind:'gameplay',value:'execute'},
  {id:'kickMount',label:'Kick / mount / dismount',code:'KeyF',kind:'gameplay',value:'f'},
  {id:'primaryAttack',label:'Light attack / bow shot',code:'Mouse0',kind:'gameplay',value:'primaryAttack',pointer:0},
  {id:'secondaryAttack',label:'Heavy attack / aim / stance',code:'Mouse2',kind:'gameplay',value:'secondaryAttack',pointer:2},
  {id:'lockOn',label:'Lock on / unlock target',code:'Mouse1',kind:'gameplay',value:'lockOn',pointer:1},
  {id:'sprint',label:'Sprint / dive while gliding',code:'ShiftLeft',kind:'gameplay',value:'shift'},
  {id:'voice',label:'Voice chat toggle',code:'Backquote',kind:'gameplay',value:'`'},
  {id:'skillPreset',label:'Cycle skill preset',code:'F1',kind:'gameplay',value:'skillpreset'},
  ...Array.from({length:10},(_,i)=>({id:'skill'+(i+1),label:'Skill slot '+(i+1),code:'Digit'+((i+1)%10),kind:'gameplay',value:String((i+1)%10)})),
  ...['z','x','v','b'].map((value,i)=>({id:'companionAbility'+(i+1),label:'Companion ability '+(i+1),code:'Key'+value.toUpperCase(),kind:'gameplay',value})),
  {id:'crouch',label:'Crouch',code:'KeyY',kind:'gameplay',value:'q'},
  {id:'weaponNext',label:'Next equipped weapon',code:'KeyQ',kind:'gameplay',value:'weaponNext'},
  {id:'weaponPrevious',label:'Previous equipped weapon',code:'ArrowLeft',kind:'gameplay',value:'weaponPrevious'},
  {id:'weaponFavorite',label:'Favorite weapon',code:'ArrowUp',kind:'gameplay',value:'weaponFavorite'},
  {id:'weaponNextAlternate',label:'Next weapon (alternate)',code:'ArrowRight',kind:'gameplay',value:'weaponNext'},
  {id:'holster',label:'Dismiss / summon weapon',code:'KeyN',kind:'gameplay',value:'holster'},
  ...[['left','Numpad4'],['right','Numpad6'],['up','Numpad8'],['down','Numpad2']].map(([dir,code])=>({id:'camera'+dir,label:'Camera '+dir,code,kind:'gameplay',value:'arrow'+dir})),
  // owner 2026-12-05: Ctrl dives while swimming (player/playerSwimState.mjs); it may also be a letter or the other Ctrl
  {id:'swimDown',label:'Swim down (dive)',code:'ControlLeft',kind:'gameplay',value:'swimdown'},
  {id:'appearance',label:'Appearance',code:'KeyI',kind:'menu'},
  {id:'character',label:'Character',code:'KeyC',kind:'menu'},
  {id:'quest_logbook',label:'Questbook',code:'KeyL',kind:'menu'},
  {id:'skills',label:'Skill Book',code:'KeyK',kind:'menu'},
  {id:'companion',label:'Companion',code:'KeyP',kind:'menu'},
  {id:'map',label:'Map',code:'KeyM',kind:'menu'},
  {id:'spiritual',label:'Spirituality',code:'KeyJ',kind:'menu'},
  {id:'blacksmith',label:'Blacksmith',code:'Equal',kind:'menu'},
  {id:'mapPan',label:'World map drag',code:'Mouse0',kind:'map',context:'map'},
  {id:'mapZoomIn',label:'World map zoom in',code:'WheelUp',kind:'map',context:'map'},
  {id:'mapZoomOut',label:'World map zoom out',code:'WheelDown',kind:'map',context:'map'},
]);
export const GAME3D_DEFAULT_KEYBINDS = Object.freeze(Object.fromEntries(
  GAME3D_BINDING_DEFINITIONS.map(binding=>[binding.id,binding.code])));

// Explicitly routed gameplay keys and pointer buttons. Browser/system chords and
// still-unported overlay shortcuts stay reserved rather than falsely advertised.
const bindableCode = code => code==='Space'||code==='Equal'||code==='Backquote'||code==='F1'||
  /^(?:Digit|Numpad)[0-9]$/.test(code)||/^Arrow(?:Left|Right|Up|Down)$/.test(code)||/^Mouse[0-4]$/.test(code)||
  (/^Key[A-Z]$/.test(code) && code!=='KeyG');
const MODIFIER_ACTIONS=Object.freeze({swimDown:['ControlLeft','ControlRight'],sprint:['ShiftLeft','ShiftRight']});
const contextOf=id=>GAME3D_BINDING_DEFINITIONS.find(d=>d.id===id)?.context||'global';
const bindable = (code, action = null) => action==='mapPan'?/^Mouse[0-4]$/.test(code):['mapZoomIn','mapZoomOut'].includes(action)?['WheelUp','WheelDown'].includes(code):bindableCode(code) || !!MODIFIER_ACTIONS[action]?.includes(code);
export const game3dIsModifierCode = code => code==='ControlLeft'||code==='ControlRight'||code==='ShiftLeft'||code==='ShiftRight'||
  code==='AltLeft'||code==='AltRight'||code==='MetaLeft'||code==='MetaRight';

export const game3dCanBindCode = bindable;

export function normalizeGame3DKeybinds(candidate) {
  const defaults={...GAME3D_DEFAULT_KEYBINDS};
  if (!candidate||typeof candidate!=='object'||Array.isArray(candidate))return defaults;
  const next={...defaults};
  // A saved layout is accepted only if all bindings are individually valid
  // and unique; otherwise reset to a known, playable mapping.
  for(const def of GAME3D_BINDING_DEFINITIONS){
    const legacyDefault=(def.id==='roll'&&candidate.execution===undefined&&candidate.roll==='KeyR')||(def.id==='crouch'&&candidate.weaponNext===undefined&&candidate.crouch==='KeyQ');
    const code=legacyDefault?def.code:(candidate[def.id]??def.code);
    if(typeof code!=='string'||!bindable(code,def.id))return defaults;
    next[def.id]=code;
  }
  if(new Set(Object.entries(next).map(([id,code])=>contextOf(id)+':'+code)).size!==Object.keys(next).length)return defaults;
  return next;
}
export function readGame3DKeybinds(storage=typeof globalThis.localStorage==='undefined'?null:globalThis.localStorage) {
  try { return normalizeGame3DKeybinds(JSON.parse(storage?.getItem?.(GAME3D_KEYBINDS_STORAGE_KEY)||'null')); }
  catch { return {...GAME3D_DEFAULT_KEYBINDS}; }
}
export function rebindGame3DAction(current,action,code) {
  if(!GAME3D_DEFAULT_KEYBINDS[action])return {ok:false,reason:'unknown-action'};
  if(!bindable(code,action))return {ok:false,reason:'reserved-key'};
  const previous=normalizeGame3DKeybinds(current);
  const occupied=Object.keys(previous).find(id=>id!==action&&contextOf(id)===contextOf(action)&&previous[id]===code);
  if(occupied&&['mapZoomIn','mapZoomOut'].includes(action))return {ok:true,bindings:{...previous,[action]:code,[occupied]:previous[action]}};
  if(occupied)return {ok:false,reason:'in-use',occupied};
  return {ok:true,bindings:{...previous,[action]:code}};
}
export function saveGame3DKeybinds(bindings,storage=typeof globalThis.localStorage==='undefined'?null:globalThis.localStorage) {
  const normalized=normalizeGame3DKeybinds(bindings);
  try {storage?.setItem?.(GAME3D_KEYBINDS_STORAGE_KEY,JSON.stringify(normalized));}
  catch {/* incognito/browser quota: live settings can still work for this view */}
  return normalized;
}
export function game3dBindingLabel(code) {
  if(code==='WheelUp'||code==='WheelDown')return code==='WheelUp'?'WHEEL UP':'WHEEL DOWN';
  if(/^Mouse[0-4]$/.test(code||''))return ['LMB','MMB','RMB','MOUSE 4','MOUSE 5'][Number(code.slice(5))];
  if(code==='ShiftLeft')return 'SHIFT';
  if(code==='ShiftRight')return 'RIGHT SHIFT';
  if(code?.startsWith('Digit'))return code.slice(5);
  if(code?.startsWith('Numpad'))return 'NUM '+code.slice(6);
  if(code?.startsWith('Arrow'))return code.slice(5).toUpperCase();
  if(code==='ControlLeft')return 'CTRL';
  if(code==='ControlRight')return 'RIGHT CTRL';
  return code==='Space'?'SPACE':code==='Equal'?'=':
    code?.startsWith('Key')?code.slice(3):code||'—';
}
export function game3dActionForCode(code,bindings=readGame3DKeybinds()) {
  return GAME3D_BINDING_DEFINITIONS.find(def=>!def.context&&bindings[def.id]===code)||null;
}

export const game3dMouseCode=button=>Number.isInteger(button)&&button>=0&&button<=4?'Mouse'+button:'';

export const mapPointerMatches=(button,bindings=readGame3DKeybinds())=>bindings.mapPan===game3dMouseCode(button);
export function mapWheelDirection(delta,bindings=readGame3DKeybinds()){const code=delta<0?'WheelUp':delta>0?'WheelDown':null;return code===bindings.mapZoomIn?1:code===bindings.mapZoomOut?-1:0;}
