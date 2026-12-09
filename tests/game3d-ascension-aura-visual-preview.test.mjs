import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const strip=s=>s.replace(/^import\s+[\s\S]*?;\r?\n/gm,"").replace(/^export /gm,"").replaceAll("import.meta.env","env");
function exercise(assert, a, b) {
 let allowed=true,switchCharacter,observed;
 const preview=new Function('subscribeCharacterChange','allowsSpiritualPreviewMax','env', a+'\nreturn {getAscensionAuraPreview,setAscensionAuraPreview,subscribePreviewMax,clearPreviewMax};')(
   fn=>{switchCharacter=fn},()=>allowed,{});
 preview.subscribePreviewMax(s=>observed=s.ascensionAura);
 assert.equal(preview.getAscensionAuraPreview(),null);
 assert.equal(preview.setAscensionAuraPreview('invalid'),false);
 let real={ascended:false,nature:null}, updates=[],surfaces=[];
 const factory=()=>({sync(s){surfaces.push(s)},update(s){updates.push(s)},count:1,dispose(){}});
 const pal={neutral:['silver'],destroyer:['red'],defensive:['green'],marksman:['blue'],balanced:['purple']};
 const deps={getEquippedAXEItems:()=>[],getActiveEquippedAXEWeapon:()=>null,subscribeAXEEquipmentInventory:()=>()=>{},getAXEAdvancementState:()=>({}),subscribeAXEItemAdvancement:()=>()=>{},evaluateAXESetBonuses:()=>({activeSets:[]}),getAXESetAscensionRank:()=>0,getAXEFarmingAscendedIdentity:()=>null,isAXEFarmingRarity:()=>false,getAXEAscensionProfile:()=>real,getAscensionAuraPreview:preview.getAscensionAuraPreview,AURA_PALETTES:pal,LEGACY_GEAR_AURA_PALETTE:['old'],collectAuraSurfaces:root=>[root],createMeshAscensionAura:factory};
 const create=new Function(...Object.keys(deps),b+'\nreturn createAXEAscendedGearVisualRuntime;')(...Object.values(deps));
 const runtime=create({model:{},getWeaponRoots:()=>[{}]});
 runtime.lateUpdate();assert.equal(updates.at(-2).active,false);
 for(const path of Object.keys(pal)){
   assert.equal(preview.setAscensionAuraPreview(path),true);
   assert.equal(observed,path);
   runtime.lateUpdate();
   for(const u of updates.slice(-2)){assert.equal(u.active,true);assert.equal(u.characterAscended,true);assert.equal(u.rank,4);assert.equal(u.palette,pal[path]);}
   assert.equal(real.ascended,false);
 }
 switchCharacter();assert.equal(preview.getAscensionAuraPreview(),null);runtime.lateUpdate();assert.equal(updates.at(-2).active,false);
 allowed=false;assert.equal(preview.setAscensionAuraPreview('neutral'),false);
 runtime.dispose();
}
test('five ascension color previews drive actual body and weapon runtime without granting ascension',()=>{
 const a=readFileSync(new URL('../src/components/game3d/progression/previewMaxMode.jsx',import.meta.url),'utf8');
 const b=readFileSync(new URL('../src/components/game3d/axe/equipment/AXEAscendedGearVisualRuntime.js',import.meta.url),'utf8');
 exercise(assert,strip(a),strip(b));
});
