import { useEffect, useRef, useState } from 'react';
import { createAvatarScene } from '@/components/onboarding/avatarPreviewScene';
import { useGameAvatar } from '../../useGameAvatar';
import {createAuthoredSpiritualWearables} from '../../spiritual/authoredSpiritualWearables.mjs';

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
    let alive=true,wearables=null,viewer=null;
    setError('');
    try {
      viewer=createAvatarScene(mount.current,{
        config,url:config.model_url,orbit:true,classicShaders:true,
        onReady:model=>{
          if(!alive)return;
          wearables?.dispose();
          wearables=createAuthoredSpiritualWearables({model,scene:model.parent,bodyHeight:1.8});
        },
        onFrame:delta=>{
          const {halo,wings,selectedWing}=latest.current;
          wearables?.update(delta,{haloState:halo,wingState:wings,
            selectedWing:selectedWing || wings?.equippedWing,flightMode:'glide'});
        },
        onError:()=>{if(alive)setError('Character model unavailable in this preview.');},
      });
    }catch{setError('The original spiritual shaders require WebGL. Preview unavailable.');}
    stage.current=viewer;
    return ()=>{
      alive=false;wearables?.dispose();stage.current=null;viewer?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[config.model_url,config.creator_body]);
  useEffect(()=>{stage.current?.setAppearance(config);},[config]);
  return <div ref={mount} className="axe-spiritual-player-model"
    role="img" aria-label="Rotatable three-dimensional character and original spiritual equipment preview">
    {error&&<p className="axe-spiritual-model-error" role="status">{error}</p>}
  </div>;
}
