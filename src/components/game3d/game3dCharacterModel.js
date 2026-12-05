// Game 3D can play a locally-created Eve/Adam body without replacing the
// account avatar's canonical Artemis/Getsuga model used by other games/cards.
// Only approved creator bodies are resolved; never load a saved arbitrary URL.
import {creatorBody} from '@/components/onboarding/avatarCustomization';
import {companionModel} from '@/components/onboarding/genesisAssets';
import {FUSED_FEMALE_CHARACTER_MODEL_URL,FUSED_MALE_CHARACTER_MODEL_URL,characterModelUrlForDetail} from '@/lib/characterModelOverrides';

// detail: 'high' (default; saved character records always store this body) or 'low' for the
// Graphics Low/Medium presets (performance/Game3DModelDetail.mjs), which draws the low-poly Eve.
export function game3dCharacterModel(appearance={},detail='high') {
  const body=creatorBody(appearance);
  if (!body) return companionModel(appearance);
  // v1 is the editor/sculpt preview. Game 3D uses the animated v2 GLB,
  // with Idle / Walk / Run / Dodge and authored ability clips.
  return characterModelUrlForDetail(
    body.gender==='female'?FUSED_FEMALE_CHARACTER_MODEL_URL:FUSED_MALE_CHARACTER_MODEL_URL,detail);
}
