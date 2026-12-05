import React from 'react';
import {game3dModelDetail} from './Game3DModelDetail.mjs';

// Graphics menu note under the Quality preset: which body the preset draws
// (docs/GAME3D_LOW_POLY_CHARACTER_20261204.md). Uses the pause menu's existing styles.
export default function Game3DCharacterDetailPanel({quality='low'}){
  const detail=game3dModelDetail(quality);
  return <p className="axe3d-pause__help" role="status" data-testid="game3d-character-detail-status">
    {detail==='low'
      ?'Low uses a lighter Eve or Adam. For the fewest triangles, equip Knight Armor in Vanity → Costumes. Hide or unequip it to see your character again.'
      :'Medium, High and Ultra show your original character. Choose Low to use a lighter body or the Knight Armor costume.'}
  </p>;
}
