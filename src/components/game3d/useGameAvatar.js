import {useEffect,useSyncExternalStore} from 'react';
import {getActiveCharacter,subscribeCharacters} from './characterStore';
import {useCompanionIdentity} from '@/components/onboarding/CompanionIdentityContext';
import {playerAppearance} from '@/components/onboarding/playerAppearance';
import {creatorBody} from '@/components/onboarding/avatarCustomization';
import {knightCostumeModelUrl} from '@/lib/characterModelOverrides';
import {game3dCharacterModel} from './game3dCharacterModel';
import {useArmoredAppearance} from './armor/armorEquipBridge';
import {readGame3DModelDetail,subscribeGame3DModelDetail} from './performance/Game3DModelDetail.mjs';
import {ensureAXELowPolyKnightCostume,getAXECostumeState,subscribeAXECostumes} from './axe/progression/AXECostumeStore';
import {AXE_LOW_POLY_KNIGHT_COSTUME_ID} from './axe/progression/AXECostumeSystem';
const costumeKey=()=>{const s=getAXECostumeState();return (s.equippedCostumeId||'')+'|'+(s.hidden?'hidden':'shown');};
/**
 * The playable world calls this (enteredWorld = not on the character screens): the first time a character
 * enters the world in low-poly mode, the Knight costume is put on (AXECostumeStore.ensureAXELowPolyKnightCostume).
 */
export function useLowPolyKnightAutoEquip(enteredWorld){
 const character=useSyncExternalStore(subscribeCharacters,getActiveCharacter);
 const localCharacter=character&&!character.isDevTest?character:null;
 const detail=useSyncExternalStore(subscribeGame3DModelDetail,()=>readGame3DModelDetail(),()=>'high');
 const hasCreatorBody=Boolean(localCharacter&&creatorBody(playerAppearance(localCharacter)));
 useEffect(()=>{
  if(enteredWorld&&detail==='low'&&localCharacter&&hasCreatorBody)ensureAXELowPolyKnightCostume();
 },[enteredWorld,detail,localCharacter?.id,hasCreatorBody]);
}
export function useGameAvatar({entryMode=false}={}){
 const character=useSyncExternalStore(subscribeCharacters,getActiveCharacter),saved=useCompanionIdentity();
 const localCharacter=character&&!character.isDevTest?character:null;
 const appearance=playerAppearance(localCharacter||saved);
 // Character screens always use the original body. Only gameplay follows the saved graphics preset.
 // The server render has no settings: it uses the full body and the client follows after hydration.
 const detail=useSyncExternalStore(subscribeGame3DModelDetail,()=>readGame3DModelDetail(),()=>'high');
 const costume=useSyncExternalStore(subscribeAXECostumes,costumeKey,()=>'|shown');
 // playerAppearance intentionally pins the platform avatar to v5. Only Game 3D
 // opts into the selected local creator body for actual world rendering.
 // Readiness compares the requested body for every roster slot, including
 // Dev Test. Leaving its model URL undefined made Enter World wait forever.
 const bodyUrl=game3dCharacterModel(localCharacter||appearance,entryMode?'high':detail);
 // The Knight costume replaces Eve/Adam with the Knight body on their own rig (same bones, clips and weapon
 // sockets). It is the low-poly mode's look: High/Ultra show the character's own body.
 const knightUrl=!entryMode&&detail==='low'&&costume===AXE_LOW_POLY_KNIGHT_COSTUME_ID+'|shown'?knightCostumeModelUrl(bodyUrl):null;
 return useArmoredAppearance({...appearance,model_url:knightUrl||bodyUrl},character?.id,{costumeBody:Boolean(knightUrl)});
}
