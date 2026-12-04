// Fall animation → ash dissolve → respawn menu. The world draws the actor
// throughout the sequence; do not place a black overlay over the fall.
import React, { useEffect, useState } from 'react';
import { subscribePlayerHUD } from '../playerHUDStore';
import { getPlayerPosition } from '../playerPositionStore';
import { subscribeDeath, setDeathPhase, getDeathState } from './deathStore';
import { DEATH_UI_DELAY_MS } from './deathSequence.mjs';
import RespawnMapOverlay from './RespawnMapOverlay';

export default function DeathFlowController() {
  const [phase, setPhase] = useState(getDeathState().phase);
  useEffect(() => subscribeDeath(s => setPhase(s.phase)), []);
  useEffect(() => {
    let timer = null;
    let sequence = 0;
    const stop = subscribePlayerHUD(hud => {
      const current = getDeathState();
      if (hud.hp > 0) {
        // A character change or successful revival may arrive after the old
        // world/controller was unmounted. Never inherit its death phase.
        if (timer !== null) { clearTimeout(timer); timer = null; ++sequence; }
        if (current.phase !== 'alive') setDeathPhase('alive', { deathPosition: null });
        return;
      }
      if (current.phase === 'respawn') return;
      // A remounted controller must resume a pending death sequence. The
      // previous effect's cleanup cancels its timer but the store survives.
      if (timer !== null) return;
      if (current.phase === 'alive') {
        const pos = getPlayerPosition();
        setDeathPhase('dying', { deathPosition: { x: pos.x, z: pos.z } });
        window.dispatchEvent(new CustomEvent('playerDeathAnimation'));
      }
      const deathId = ++sequence;
      timer = setTimeout(() => {
        timer = null;
        if (sequence === deathId && ['dying', 'tips'].includes(getDeathState().phase)) {
          setDeathPhase('respawn');
        }
      }, DEATH_UI_DELAY_MS);
    });
    return () => { sequence++; if (timer !== null) clearTimeout(timer); stop(); };
  }, []);
  return phase === 'respawn' ? <RespawnMapOverlay /> : null;
}
