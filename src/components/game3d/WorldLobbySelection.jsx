import {useEffect,useState} from 'react';
import {base44} from '@/api/base44Client';
import {FALLEN_SKY_WORLD_ROOMS,FALLEN_SKY_WORLD_CAPACITY,watchNativeWorldLobbies} from './network/nativeWorldPresence.mjs';

const progress={
  opening:'Connecting…',
  retrying:'Retrying connection…',
  joining:'Joining server…',
  syncing:'Syncing world…',
};

export default function WorldLobbySelection({selectedRoom,roomStatus,onChooseRoom,onBack}){
  const [rooms,setRooms]=useState({});
  const status=roomStatus?.roomId===selectedRoom?roomStatus.status:null;
  const rejection=status==='full'?roomStatus:null;
  useEffect(()=>{
    // A full reply closes its socket. Check again immediately and allow a
    // fresh manual join as soon as that room has a seat available.
    return watchNativeWorldLobbies(base44.actors,(id,room)=>{
      setRooms(prev=>({...prev,[id]:{room,rejection}}));
    });
  },[rejection]);

  const checkingFull=rejection&&rooms[selectedRoom]?.rejection!==rejection;
  return <section className="axe-world-lobbies" aria-label="Fallen Sky servers">
    <p>Choose a server. Each one holds up to {FALLEN_SKY_WORLD_CAPACITY} players.</p>
    <p className="text-xs" role="status">Guest access open · Account login disabled for now</p>
    <div className="axe-world-lobby-list">
      {FALLEN_SKY_WORLD_ROOMS.map((id,i)=>{
        const active=selectedRoom===id;
        const joining=active&&(!status||status==='connecting'||status==='connected');
        const room=rooms[id]?.room;
        const count=joining&&roomStatus?.roomId===id&&Number.isSafeInteger(roomStatus.count)
          ? roomStatus.count : room?.players;
        const full=!joining&&(room?.players===FALLEN_SKY_WORLD_CAPACITY||(active&&checkingFull));
        const unavailable=!joining&&room?.open===false;
        let label='Join server';
        if(joining)label=progress[roomStatus?.stage]??progress.opening;
        else if(full)label='Full';
        else if(unavailable)label='Closed';
        else if(active)label='Retry connection';
        return <button type="button" key={id} className="axe-world-lobby" aria-pressed={active}
          disabled={!!(joining||full||unavailable)} onClick={()=>onChooseRoom?.(id)}>
          <strong>Server {String(i+1).padStart(2,'0')}</strong>
          <span>{active&&checkingFull?'Checking seats…':count!=null
            ? count+' / '+FALLEN_SKY_WORLD_CAPACITY+' online'
            : rooms[id]?'Count unavailable':'Checking players…'}</span>
          <small>{label}</small>
        </button>;
      })}
    </div>
    <details className="axe-world-lobby-roster" style={{maxHeight:'160px',overflowY:'auto'}}><summary>Connected players by server</summary>
      {FALLEN_SKY_WORLD_ROOMS.map((id,i)=>{const room=rooms[id]?.room;return <section key={id}><strong>Server {String(i+1).padStart(2,'0')}</strong><div>{Array.isArray(room?.roster)?room.roster.length?room.roster.slice(0,500).map(p=><div key={p.id}>{p.name} · {p.stage==='in-world'?'In world':'Character selection'}</div>):'No connected players':'Roster unavailable'}</div></section>;})}
    </details>
    <p role="status">{status==='error'?'Unable to connect. Retry or select a different server.':
      rejection&&(checkingFull||rooms[selectedRoom]?.room?.open===false)?'That server is full. Checking for open seats…':
      rejection&&rooms[selectedRoom]?.room?.open?'A seat is available. Select the server to retry.':
      status==='connecting'&&roomStatus.stage==='retrying'?'The server is taking longer to respond. Retrying automatically…':''}</p>
    <button type="button" className="axe-owner-change-server" onClick={onBack}>Back</button>
  </section>;
}
