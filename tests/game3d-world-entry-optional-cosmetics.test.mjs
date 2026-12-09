import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readGame3DKeybinds,saveGame3DKeybinds,GAME3D_DEFAULT_KEYBINDS} from '../src/components/game3d/player/Game3DKeybinds.mjs';

test('blocked storage getter does not prevent rendering keybind labels',()=>{
 const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 try {
   Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('blocked storage');}});
   assert.equal(readGame3DKeybinds().execution,'KeyR');
   assert.equal(saveGame3DKeybinds(GAME3D_DEFAULT_KEYBINDS).execution,'KeyR');
 } finally {if(prior)Object.defineProperty(globalThis,'localStorage',prior);else delete globalThis.localStorage;}
});
const source=readFileSync(new URL('../src/components/game3d/axe/equipment/AXESeraphicCapeRuntime.js',import.meta.url),'utf8');
const wrapper=source.slice(source.indexOf('export function createAXESeraphicCapeRuntime')).replace('export function','function');
function factory(createCapeRuntime,errors){
 return new Function('createCapeRuntime','console',wrapper+'\nreturn createAXESeraphicCapeRuntime;')(createCapeRuntime,{error:(...args)=>errors.push(args),warn:()=>{}});
}
test('cape init and per-frame errors do not escape into the world loop',()=>{
 const errors=[];let disposed=0,updates=0;
 const init=factory(()=>{throw Error('init');},errors)();
 init.update(1);init.dispose();
 const visual=factory(()=>({update(){updates++;throw Error('update');},dispose(){disposed++;}}),errors)();
 visual.update(1);visual.update(1);visual.dispose();
 assert.equal(errors.length,2);assert.equal(updates,1);assert.equal(disposed,1);
});
test('healthy cape still animates and disposes exactly once',()=>{
 const errors=[];let updates=0,disposed=0;
 const visual=factory(()=>({update(){updates++;},dispose(){disposed++;}}),errors)();
 visual.update(1);visual.dispose();visual.dispose();
 assert.equal(updates,1);assert.equal(disposed,1);assert.equal(errors.length,0);
});
