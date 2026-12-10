import {useEffect,useState} from 'react';
import {getActiveCharacter,subscribeCharacters} from '../characterStore';
import {getTitleState,subscribeTitles} from '../progression/titleStore';
import {getPrismaticTitleImage} from '../progression/prismaticTitleEmblems.mjs';
import './LocalPlayerIdentity.css';

// HUD-only identity: no world projection, account request or new progression.
export default function LocalPlayerIdentity(){
 const [character,setCharacter]=useState(getActiveCharacter);
 const [titles,setTitles]=useState(getTitleState);
 useEffect(()=>subscribeCharacters(()=>setCharacter(getActiveCharacter())),[]);
 useEffect(()=>subscribeTitles(setTitles),[]);
 const name=character?.name;
 if(!name)return null;
 const title=!titles.displayHidden&&titles.equippedTitle?.level>0?titles.equippedTitle:null;
 const label=title?`${title.name} · ${title.level}`:null;
 const emblem=title?getPrismaticTitleImage(titles.equippedPathId,title.level):null;
 return <div className="jade-local-identity" data-testid="game3d-local-identity" aria-label={label?`${name}, ${label}`:name}>
   {emblem&&<img className="jade-local-identity-emblem" src={emblem} alt="" draggable={false}/>}
   <div className="jade-local-identity-text">
    <div className="jade-local-identity-name">{name}</div>
    {label&&<div className="jade-local-identity-title">{label}</div>}
   </div>
 </div>;
}
