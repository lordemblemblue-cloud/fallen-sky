import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCombatResourceLedger,advanceCombatResourceLedger,syncCombatResourceCaps,trySpendCombatResource} from '../src/components/game3d/combat/CombatResourceLedger.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const root='src/components/game3d/';
test('beta cape is a once-only, bound, unequipped legendary Silver Seraph item',()=>{
 const inventory=read(root+'equipment/inventoryData.jsx');
 const item=inventory.split('\n').find(l=>l.includes("id: 'cape_seraphic_beta'"));
 for(const term of ["introducedVersion: 6","equipped: false","tradeable: false","setId: 'AXE_Set_Armor_silver_seraph'","staminaRegenPct: 75","movementSpeedPct: 15","damagePct: 25","critChance: 20","defense: 1","maxHP: 8","seraphic-beta-cape.svg"])assert.ok(item?.includes(term),term);
 const store=read(root+'axe/equipment/AXEEquipmentInventoryStore.js');
 assert.match(store,/CURRENT_STARTER_CATALOG_VERSION = 6/);
 assert.match(store,/previousCatalogVersion < Number\(starter.introducedVersion/);
 assert.match(read('public/game3d/test-gear/seraphic-beta-cape.svg'),/<svg /);
});
test('75% stamina regeneration is applied once and does not refill stamina on equip or removal',()=>{
 let ledger=trySpendCombatResource(createCombatResourceLedger({derived:{chi:30}}),'dodge').state;
 ledger={...ledger,staminaDelay:0};
 const base=advanceCombatResourceLedger(ledger,.1);
 const equipped=syncCombatResourceCaps(ledger,{derived:{chi:30,staminaRegenPct:75}});
 assert.equal(equipped.stamina,ledger.stamina);
 assert.ok(Math.abs(advanceCombatResourceLedger(equipped,.1).stamina-ledger.stamina-3.15)<1e-8);
 assert.ok(Math.abs(base.stamina-ledger.stamina-1.8)<1e-8);
 const removed=syncCombatResourceCaps(equipped,{derived:{chi:30}});
 assert.equal(removed.stamina,ledger.stamina);
 assert.equal(removed.staminaRegenPct,0);
});
test('cape visual is attached only while equipped, with cleanup and the original pose untouched',()=>{
 const visual=read(root+'axe/equipment/AXESeraphicCapeRuntime.js');
 assert.match(visual,/getEquippedAXEItems\(\).some/);
 assert.match(visual,/buildSpiritualCape/);
 assert.match(visual,/chest.getWorldPosition/);
 assert.match(visual,/chest.getWorldQuaternion/);
 assert.match(visual,/g.position.z-=.055\/sz/);
 assert.match(visual,/visual\.dispose\(\);visual=null/);
 assert.doesNotMatch(visual,/onBeforeCompile|new THREE.WebGLRenderer|requestAnimationFrame/);
 const world=read(root+'GameWorld3D.jsx');
 assert.match(world,/seraphicCapeRuntime\?\.update\(delta\)/);
 assert.match(world,/seraphicCapeRuntime\?\.dispose\?\.\(\)/);
 assert.match(world,/derived\?\.movementSpeedPct/);
 const notice=read(root+'FallenSkyBetaNotice.jsx');
 assert.match(notice,/Beta tester gift/);
});

test('Seraphic cape readouts explicitly identify the player as the recipient',()=>{
 const breakdown=read(root+'axe/equipment/AXEItemStatBreakdown.mjs');
 assert.match(breakdown,/playerOnly = .*includes\('cape_seraphic_beta'\)/);
 assert.match(breakdown,/recipient: 'player'/);
 assert.match(breakdown,/axeStatLabel\(row.stat, row.recipient\)/);
 assert.match(read(root+'axe/equipment/AXEItemStatBreakdownList.jsx'),/axeStatLabel\(stat, row\?\.recipient/);
 const sheet=read(root+'axe/services/AXECharacterWorkspace.jsx');
 assert.match(sheet,/'Player Stamina Regeneration Bonus','staminaRegenPct','%'/);
 assert.match(sheet,/'Player Movement Speed Bonus','movementSpeedPct','%'/);
});
test('cape bonuses feed the hero equipment and stamina paths, not companion progression',()=>{
 const player=read(root+'playerHUDStore.jsx');
 const gear=read(root+'axe/equipment/AXEEquipmentRuntimeStats.js');
 assert.match(gear,/getEquippedAXEItems\(\)/);
 assert.match(gear,/out\.multipliers\.staminaRegenPct \+= scaled/);
 assert.match(gear,/out\.multipliers\.movementSpeedPct \+= scaled/);
 assert.match(gear,/out\.multipliers\.damagePct \+= scaled/);
 assert.match(gear,/out\.flat\.critChance \+= scaled/);
 assert.match(player,/staminaRegenPct: Math\.max\(-95, Number\(em\.staminaRegenPct\)/);
 assert.match(player,/movementSpeedPct: Math\.max\(-95, Number\(em\.movementSpeedPct\)/);
 assert.match(read(root+'combat/combatResourcesStore.jsx'),/syncCombatResourceCaps\(state, getPlayerHUD\(\)\)/);
 const world=read(root+'GameWorld3D.jsx');
 assert.match(world,/getCompanionProgression\(def.id\);\s+const derived = computeDerivedStats\(prog.baseStats, \[\]\)/);
 assert.doesNotMatch(read(root+'companionProgressionStore.jsx'),/getAXEEquipmentRuntimeBonuses|getPlayerHUD|cape_seraphic_beta/);
 assert.doesNotMatch(read(root+'axe/progression/AXEPetSystem.js'),/getAXEEquipmentRuntimeBonuses|getPlayerHUD|cape_seraphic_beta/);
});

test('Seraphic beta cape includes the showcase halo independently of progression',()=>{
 const visual=read(root+'axe/equipment/AXESeraphicCapeRuntime.js');
 assert.match(visual,/AXE_Seraphic_Beta_Winged_Halo/);
 assert.equal((visual.match(/buildHaloMiniWing\((?:1|-1),/g)||[]).length,4);
 assert.match(visual,/new THREE\.InstancedMesh\(miniFeatherGeom, miniFeatherMat, count\)/);
 assert.match(visual,/head\.getWorldPosition\(headPosition\)/);
 assert.match(visual,/model\.add\(visual\.group,visual\.halo\)/);
 assert.match(visual,/visual\.animateHalo\(dt,elapsed\)/);
 assert.match(visual,/emissiveMap:hemMap/);
 assert.match(visual,/vortexMap\.needsUpdate=true/);
 assert.match(visual,/capeGroup\.removeFromParent\(\);haloGroup\.removeFromParent\(\)/);
 assert.doesNotMatch(visual,/getHaloState|subscribeHalo|subscribeWings/);
});
