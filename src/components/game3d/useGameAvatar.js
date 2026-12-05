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
const knightShown=()=>{
 const state=getAXECostumeState();
 return state.equippedCostumeId===AXE_LOW_POLY_KNIGHT_COSTUME_ID&&!state.hidden;
};

// Both the actor and the entry gate resolve the active character's *rendered* body.
// Read saved settings and the active wardrobe after activation, never the saved model_url.
export function resolveWorldBody(character,detail=readGame3DModelDetail(),knight=knightShown()){
 const body=game3dCharacterModel(character,detail);
 const costume=detail==='low'&&knight?knightCostumeModelUrl(body):null;
 return {modelUrl:costume||body,costumeBody:Boolean(costume)};
}

export function useLowPolyKnightGrant(enteredWorld){
 const character=useSyncExternalStore(subscribeCharacters,getActiveCharacter);
 const detail=useSyncExternalStore(subscribeGame3DModelDetail,readGame3DModelDetail,()=>'low');
 const canWear=character&&!character.isDevTest&&Boolean(creatorBody(character));
 useEffect(()=>{
  if(enteredWorld&&detail==='low'&&canWear)ensureAXELowPolyKnightCostume();
 },[enteredWorld,detail,character?.id,canWear]);
}

export function useGameAvatar(){
 const character=useSyncExternalStore(subscribeCharacters,getActiveCharacter),saved=useCompanionIdentity();
 const localCharacter=character&&!character.isDevTest?character:null;
 const appearance=playerAppearance(localCharacter||saved);
 const detail=useSyncExternalStore(subscribeGame3DModelDetail,readGame3DModelDetail,()=>'low');
 const knight=useSyncExternalStore(subscribeAXECostumes,knightShown,()=>false);
 const {modelUrl,costumeBody}=resolveWorldBody(localCharacter||appearance,detail,knight);
 return useArmoredAppearance({...appearance,model_url:modelUrl},character?.id,{costumeBody});
}
