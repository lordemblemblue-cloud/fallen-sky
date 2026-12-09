import {
  getEquippedAXEItems, getActiveEquippedAXEWeapon, subscribeAXEEquipmentInventory,
} from './AXEEquipmentInventoryStore';
import { getAXEAdvancementState, subscribeAXEItemAdvancement } from './AXEItemAdvancementStore';
import { evaluateAXESetBonuses } from './AXESetBonusSystem';
import { getAXESetAscensionRank } from './AXESetAscensionRules.mjs';
import {getAXEFarmingAscendedIdentity,isAXEFarmingRarity} from '../loot/AXEFarmingGearTiers.mjs';

import { getAXEAscensionProfile } from '../progression/AXEAscensionStore';
import { getAscensionAuraPreview } from '../../progression/previewMaxMode';
import { AURA_PALETTES, LEGACY_GEAR_AURA_PALETTE, collectAuraSurfaces, createMeshAscensionAura } from './AXEMeshAscensionAura';

// Keep the existing gear gates. Character ascension also activates its own
// path-colored surface aura without changing stats, item ranks or equipment.
export function createAXEAscendedGearVisualRuntime({model,getWeaponRoots=()=>[]} = {}) {
  if (!model) return {update(){},lateUpdate(){},dispose(){},getStatus:()=>({})};
  const body=createMeshAscensionAura(), weapon=createMeshAscensionAura({weapon:true});
  let elapsed=0,bodyAuraRank=0,weaponAuraRank=0,weaponId=null,disposed=false;
  let bodyPrestige=null,weaponPrestige=null,weaponEligible=false;
  let profile=getAXEAscensionProfile(),nextScan=0,previousRoots=[],burst=0,visualFailed=false,previousPreview=null;
  const onAscension=e=>{const previous=profile.ascended;profile=e?.detail||getAXEAscensionProfile();
    if(!previous&&profile.ascended)burst=1;nextScan=0;};
  const palette=(prestige)=>prestige?[prestige.primary,prestige.secondary,'#fef9e7',prestige.secondary]:LEGACY_GEAR_AURA_PALETTE;
  if(typeof window!=='undefined')window.addEventListener('axeAscensionChanged',onAscension);
  const refresh=()=>{
    if(disposed)return;
    const worn=getEquippedAXEItems().map(i=>({
      ...i,advancement:getAXEAdvancementState(i.instanceId),
    }));
    const status=evaluateAXESetBonuses(worn);
    // The new farmed Rare/Elite/Legendary armor earns its VISIBLE prestige
    // aura at Ascension IV, not the first imprint. Preserve existing Chosen
    // prestige effects on their own progression track.
    const legacySetRank=Math.max(0,...status.activeSets
      .filter(set=>['chosen','mythic'].includes(String(set.grade||'').toLowerCase()))
      .map(set=>Number(set.fullAuraRank)||0));
    const armorAscended=worn.filter(i=>i.slot!=='weapon'&&getAXESetAscensionRank(i)>=4);
    const priority={legendary:3,elite:2,rare:1};
    armorAscended.sort((a,b)=>(priority[String(b.rarity).toLowerCase()]||0)-
      (priority[String(a.rarity).toLowerCase()]||0));
    const highestArmor=armorAscended[0]||null;
    bodyPrestige=highestArmor?getAXEFarmingAscendedIdentity(highestArmor,4):null;
    bodyAuraRank=Math.max(legacySetRank,highestArmor?4:0);
    const item=getActiveEquippedAXEWeapon();
    weaponId=item?.instanceId||null;
    weaponAuraRank=item ? getAXESetAscensionRank({
      ...item,advancement:getAXEAdvancementState(item.instanceId),
    }) : 0;
    weaponPrestige=item?getAXEFarmingAscendedIdentity(item,weaponAuraRank):null;
    weaponEligible=weaponAuraRank>=(item&&isAXEFarmingRarity(item.rarity)?4:1);
    nextScan=0;
  };
  const unsubscribeInventory=subscribeAXEEquipmentInventory(refresh);
  const unsubscribeAdvancement=subscribeAXEItemAdvancement(refresh);
  refresh();

  return {
    update(delta=0){
      if(disposed)return;
      const dt=Math.max(0,Math.min(.1,Number(delta)||0));
      elapsed+=dt;burst=Math.max(0,burst-dt*1.5);
    },
    // Called after the real skeleton and weapon sockets are posed.
    lateUpdate(){
      if(disposed||visualFailed)return;
      try {
      const preview=getAscensionAuraPreview();
      if(preview!==previousPreview){previousPreview=preview;nextScan=0;}
      // Only this renderer sees the preview. Never grant ascension or combat stats.
      const visualAscended=!!profile.ascended||preview!==null;
      const nature=preview??profile.nature;
      const bodyActive=visualAscended||bodyAuraRank>0;
      const weaponActive=visualAscended||weaponEligible;
      const roots=weaponActive?(getWeaponRoots()||[]).filter(Boolean):[];
      const rootsChanged=roots.length!==previousRoots.length||roots.some((v,i)=>v!==previousRoots[i]);
      if(elapsed>=nextScan||rootsChanged){
        // Reconcile only twice per second or on a weapon swap; no per-frame
        // body traversal, extra skeleton, collision geometry or cloned vertex buffers.
        body.sync(bodyActive?collectAuraSurfaces(model):[]);
        weapon.sync(weaponActive?roots.flatMap(root=>collectAuraSurfaces(root,{weapon:true})):[]);
        previousRoots=roots;nextScan=elapsed+.5;
      }
      const pathPalette=AURA_PALETTES[nature]||AURA_PALETTES.neutral;
      const flow=visualAscended?(({destroyer:.96,defensive:.74,marksman:1.12,balanced:.86,neutral:.80})[nature]||.80)*1.25:(({destroyer:1.85,defensive:1.1,marksman:2.35,balanced:1.35})[nature]||1.85);
      body.update({time:elapsed,active:bodyActive,rank:Math.max(visualAscended?4:0,bodyAuraRank),
        palette:visualAscended?pathPalette:palette(bodyPrestige),burst,flow,characterAscended:visualAscended});
      weapon.update({time:elapsed,active:weaponActive,rank:Math.max(visualAscended?4:0,weaponAuraRank),
        palette:visualAscended?pathPalette:palette(weaponPrestige),burst,flow,characterAscended:visualAscended});
      }catch(error){visualFailed=true;body.dispose();weapon.dispose();console.warn('[Fallen Sky] Optional ascension aura disabled after a visual failure',error);}
    },
    getStatus:()=>({bodyAuraRank,weaponAuraRank,weaponId,hasHand:previousRoots.length>0,
      bodyPrestige:bodyPrestige?.title||null,weaponPrestige:weaponPrestige?.title||null,
      bodySurfaces:body.count,weaponSurfaces:weapon.count,characterAscended:!!profile.ascended,previewPath:previousPreview,visualFailed}),
    dispose(){
      if(disposed)return;disposed=true;
      if(typeof window!=='undefined')window.removeEventListener('axeAscensionChanged',onAscension);
      unsubscribeInventory?.();unsubscribeAdvancement?.();body.dispose();weapon.dispose();
    },
  };
}
