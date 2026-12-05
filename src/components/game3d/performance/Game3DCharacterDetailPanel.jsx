import React from 'react';
import {game3dModelDetail} from './Game3DModelDetail.mjs';

// Graphics menu note under the Quality preset: which body the preset draws
// (docs/GAME3D_LOW_POLY_CHARACTER_20261204.md). Uses the pause menu's existing styles.
export default function Game3DCharacterDetailPanel({quality='low'}){
  const detail=game3dModelDetail(quality);
  return <p className="axe3d-pause__help" role="status" data-testid="game3d-character-detail-status">
    {detail==='low'
      ?'Character model: low-poly. Low and Medium draw the low-poly Eve (about 4,000 triangles instead of 29,000) and the Knight Armor costume, which replaces Eve or Adam with the knight. Take the Knight off in Vanity (Costumes). Choose High or Ultra for the full Eve and Adam.'
      :'Character model: full detail. Choose Low or Medium for the low-poly Eve and the Knight Armor costume.'}
  </p>;
}
