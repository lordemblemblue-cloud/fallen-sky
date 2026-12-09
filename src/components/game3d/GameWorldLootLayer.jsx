import React, { useEffect, useRef, useState } from 'react';
import WorldLootDrops from './WorldLootDrops';
import { rollEnemyDrops } from './lootStore';
import { createAXESeededRng, axeKillLootSeed } from './axe/loot/AXELootQuality';
import { rollAXEEquipmentDrop } from './axe/loot/AXEEquipmentLootSystem';
import { rollAXEArmorDrop } from './axe/loot/AXEArmorLootSystem';
import { getPlayerHUD } from './playerHUDStore';
import { getHostState, isHost } from './network/hostElectionStore';

/**
 * GameWorldLootLayer
 * Mounted as a sibling to GameWorld3D's canvas.
 * Listens for `enemyKilled` custom events, rolls loot drops,
 * and renders the WorldLootDrops overlay.
 *
 * It hooks into the shared window globals that GameWorld3D already exposes:
 *   window.__gw3dScene  — THREE.Scene
 *   window.__gw3dCamera — THREE.Camera
 *   window.__localPlayerPos — { x, y, z }  (set every frame by GameWorld3D)
 *
 * For the player ref, we create a thin proxy that reads window.__localPlayerPos.
 */
export default function GameWorldLootLayer() {
  const [scene, setScene] = useState(null);
  const [camera, setCamera] = useState(null);
  const [drops, setDrops] = useState([]);
  // A local kill broadcasts both multiplayerLocalAction and enemyLootDrop.
  // The same death must never roll two equipment inventories of loot.
  const lastRolledKillRef = useRef(new Map());
  // How many times each enemy id has been killed: a respawned enemy keeps its id, and the dice must be new
  // for every kill (owner 2026-12-05: drops at a % chance). Without it, the same spawn always dropped the same.
  const killCountRef = useRef(new Map());

  // Proxy player object that reads live position from global
  const playerProxyRef = useRef({
    get position() {
      const p = window.__localPlayerPos;
      return p ? { x: p.x, y: p.y, z: p.z } : { x: 0, y: 0, z: 0 };
    },
  });

  // Wait for scene to be ready
  useEffect(() => {
    const onReady = () => {
      setScene(window.__gw3dScene);
      setCamera(window.__gw3dCamera);
    };
    if (window.__gw3dScene) {
      onReady();
    } else {
      window.addEventListener('gw3dSceneReady', onReady);
    }
    const onTeardown = () => { setScene(null); setCamera(null); };
    window.addEventListener('gw3dSceneTeardown', onTeardown);
    return () => {
      window.removeEventListener('gw3dSceneReady', onReady);
      window.removeEventListener('gw3dSceneTeardown', onTeardown);
    };
  }, []);

  // Listen for enemy death broadcasts — two sources:
  // 1. `enemyLootDrop` fired from broadcastEnemyKill (when lootCtx is passed)
  // 2. `multiplayerLocalAction` with kind=enemy_killed (fallback: look up pos in scene)
  useEffect(() => {
    const handleDrop = (e) => {
      const { enemyId, tier, isBoss, x, y, z, enemyLevel, level } = e.detail || {};
      if (!enemyId) return;
      spawnDrops(tier || 'normal', !!isBoss, x ?? 0, y ?? 0, z ?? 0, enemyId,
        enemyLevel ?? level ?? null);
    };

    const handleMultiplayer = (e) => {
      const d = e.detail;
      if (!d || d.kind !== 'enemy_killed') return;
      // Try to locate the enemy mesh in the Three.js scene to get position
      let ex = 0, ey = 0, ez = 0;
      const sc = window.__gw3dScene;
      if (sc) {
        sc.traverse((node) => {
          if (node.userData?.enemyId === d.enemy_id) {
            ex = node.position.x; ey = node.position.y; ez = node.position.z;
          }
        });
      }
      // The detailed enemyLootDrop event is dispatched in this same tick for
      // local kills. Allow it to win; on remote clients this remains fallback.
      queueMicrotask(() => spawnDrops(d.enemy_tier || 'normal', !!d.is_boss,
        ex, ey, ez, d.enemy_id, d.enemy_level ?? d.enemyLevel ?? null));
    };

    window.addEventListener('enemyLootDrop', handleDrop);
    window.addEventListener('multiplayerLocalAction', handleMultiplayer);
    return () => {
      window.removeEventListener('enemyLootDrop', handleDrop);
      window.removeEventListener('multiplayerLocalAction', handleMultiplayer);
    };
  }, []);

  const spawnDrops = (tier, isBoss, x, y, z, enemyId = 'unknown', enemyLevel = null) => {
    const now = Date.now();
    const last = lastRolledKillRef.current.get(enemyId);
    // Respawn is 10s; suppress duplicate reports of the SAME kill for 9s.
    if (last != null && now - last < 9000) return;
    lastRolledKillRef.current.set(enemyId, now);
    if (lastRolledKillRef.current.size > 512) {
      for (const [id, at] of lastRolledKillRef.current) {
        if (now - at > 9000) lastRolledKillRef.current.delete(id);
      }
    }
    const hostState = getHostState();
    const authorityTag = hostState.myId
      ? (isHost() ? `host:${hostState.myId}` : `replica:${hostState.hostId || 'pending'}`)
      : 'single-player';
    // All clients derive identical drops from the enemy id. The elected host
    // remains the authoritative source when multiplayer identity is available.
    const killIndex = (killCountRef.current.get(enemyId) || 0) + 1;
    killCountRef.current.set(enemyId, killIndex);
    const rng = createAXESeededRng(axeKillLootSeed(enemyId, tier, isBoss, killIndex));
    const boss = isBoss || ['miniBoss','caveBoss','gateBoss','worldBoss','boss'].includes(tier);
    const rolled = rollEnemyDrops(tier, boss, { rng, authorityTag });
    const playerLevel = getPlayerHUD()?.level || 1;
    // Prefer the killed mob's actual level when present. Legacy events don't
    // always include it; their existing player-level fallback is preserved.
    const dropLevel = Number.isFinite(Number(enemyLevel)) && Number(enemyLevel) >= 1
      ? Math.floor(Number(enemyLevel)) : playerLevel;
    const gearDrops = [];
    // Bosses receive three independent, higher-chance gear attempts, not three copies.
    for (let i = 0; i < (boss ? 3 : 1); i++) {
      const gearDrop = rollAXEEquipmentDrop(tier, boss, {
        rng, playerLevel, enemyLevel: dropLevel, sourceId: enemyId + '_' + killIndex + '_' + i,
      });
      if (gearDrop) gearDrops.push(gearDrop);
    }
    // Armor packs follow the same boss quantity rule, with their own smaller odds.
    const armorDrops = [];
    for (let i = 0; i < (boss ? 3 : 1); i++) {
      const armorDrop = rollAXEArmorDrop(tier, boss, {
        rng, playerLevel, enemyLevel: dropLevel, sourceId: enemyId + '_' + killIndex + '_' + i,
      });
      if (armorDrop) armorDrops.push(armorDrop);
    }
    const combined = [...rolled, ...gearDrops, ...armorDrops];
    if (combined.length === 0) return;
    const newDrops = combined.map((item) => ({
      ...item,
      x: x + (Math.random() - 0.5) * 1.4,
      y: y || 0,
      z: z + (Math.random() - 0.5) * 1.4,
    }));
    setDrops((prev) => [...prev, ...newDrops]);
  };

  const handlePickup = (dropId) => {
    setDrops((prev) => prev.filter((d) => d.dropId !== dropId));
  };

  if (!scene || !camera) return null;

  return (
    <>
      <WorldLootDrops
        scene={scene}
        camera={camera}
        drops={drops}
        onPickup={handlePickup}
        playerRef={playerProxyRef}
      />
    </>
  );
}