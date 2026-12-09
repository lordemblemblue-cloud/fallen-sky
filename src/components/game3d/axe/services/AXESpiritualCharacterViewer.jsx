import { useEffect, useRef, useState } from 'react';
import { createAvatarScene } from '@/components/onboarding/avatarPreviewScene';
import { useGameAvatar } from '../../useGameAvatar';

// Preview the actual authored equipment, using the exact same geometry,
// shader and animation factories as Fallen Sky's live world.
export default function AXESpiritualCharacterViewer({halo,wings,selectedWing}) {
  const config=useGameAvatar();
  const mount=useRef(null);
  const stage=useRef(null);
  const latest=useRef({halo,wings,selectedWing});
  const [error,setError]=useState('');
  latest.current={halo,wings,selectedWing};
  useEffect(()=>{
    if(!mount.current)return undefined;
    let alive=true,viewer=null;
    setError('');
    try {
      viewer=createAvatarScene(mount.current,{
        config,url:config.model_url,orbit:true,classicShaders:true,
        progressionCharacterId:null,
        getSelectedWing:()=>latest.current.selectedWing || null,
        onError:()=>{if(alive)setError('Character model unavailable in this preview.');},
      });
    }catch{setError('The original spiritual shaders require WebGL. Preview unavailable.');}
    stage.current=viewer;
    return ()=>{
      alive=false;stage.current=null;viewer?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[config.model_url,config.creator_body]);
  useEffect(()=>{stage.current?.setAppearance(config);},[config]);
  return <div ref={mount} className="axe-spiritual-player-model"
    role="img" aria-label="Rotatable three-dimensional character and original spiritual equipment preview">
    {error&&<p className="axe-spiritual-model-error" role="status">{error}</p>}
  </div>;
}
