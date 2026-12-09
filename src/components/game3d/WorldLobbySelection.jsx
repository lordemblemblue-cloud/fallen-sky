import {useEffect,useState} from 'react';
import {base44} from '@/api/base44Client';
import {FALLEN_SKY_WORLD_ROOMS,FALLEN_SKY_WORLD_CAPACITY,fetchNativeWorldLobby} from './network/nativeWorldPresence.mjs';

export default function WorldLobbySelection({selectedRoom,roomStatus,onChooseRoom,onBack}){
  const [rooms,setRooms]=useState({});
  useEffect(()=>{
    let cancelled=false;
    const refresh=async()=>{
      const entries=await Promise.all(FALLEN_SKY_WORLD_ROOMS.map(async id=>[id,await fetchNativeWorldLobby(base44.actors,id)]));
      if(!cancelled)setRooms(Object.fromEntries(entries));
    };
    void refresh();
    const timer=setInterval(refresh,10000);
    return ()=>{cancelled=true;clearInterval(timer);};
  },[]);
  const status=roomStatus?.roomId===selectedRoom?roomStatus.status:null;
  return <section className="axe-world-lobbies" aria-label="Fallen Sky servers">
    <p>Choose one shared world. Each server holds up to {FALLEN_SKY_WORLD_CAPACITY} players.</p>
    <div className="axe-world-lobby-list">
      {FALLEN_SKY_WORLD_ROOMS.map((id,i)=>{
        const room=rooms[id], active=selectedRoom===id;
        const full=room?.players===FALLEN_SKY_WORLD_CAPACITY||(active&&status==='full');
        return <button type="button" key={id} className="axe-world-lobby" aria-pressed={active} disabled={full||(active&&(!status||status==='connecting'))} onClick={()=>onChooseRoom?.(id)}>
          <strong>Server {String(i+1).padStart(2,'0')}</strong>
          <span>{room?.players??'—'} / {FALLEN_SKY_WORLD_CAPACITY}</span>
          <small>{full?'Full':active&&status==='error'?'Retry connection':active?'Connecting…':room?'Join server':'Join · population unavailable'}</small>
        </button>;
      })}
    </div>
    <p role="status">{status==='error'?'Unable to connect. Retry or select a different server.':status==='full'?'That server is full. Select another server.':''}</p>
    <button type="button" className="axe-owner-change-server" onClick={onBack}>Back</button>
  </section>;
}
