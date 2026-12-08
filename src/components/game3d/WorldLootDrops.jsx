import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'framer-motion';
import { acquireEffectLight } from './vfx/effectLightPool.mjs';
import { LOOT_RARITIES, addLootToInventory } from './lootStore';
import { addAXEEquipmentItem } from './axe/equipment/AXEEquipmentInventoryStore';

const PICKUP_RANGE = 2.8;   // world units
const BOB_SPEED    = 1.8;   // rad/s
const BOB_AMP      = 0.18;  // meters

// Layered, irregular flame silhouettes, not a solid sphere or a floor ring.
// Canvas textures and sprites work with the standard Three.js material path.
function createFlameTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const draw = (scale, opacity, offset) => {
    ctx.save();
    ctx.translate(64 + offset, 103);
    ctx.scale(scale, scale);
    const gradient = ctx.createLinearGradient(0, -90, 0, 10);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,' + opacity * 0.38 + ')');
    gradient.addColorStop(0.78, 'rgba(255,255,255,' + opacity + ')');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.bezierCurveTo(-36, -7, -28, -33, -15, -48);
    ctx.bezierCurveTo(-21, -26, -4, -43, -4, -61);
    ctx.bezierCurveTo(-6, -74, 11, -88, 7, -95);
    ctx.bezierCurveTo(27, -78, 8, -63, 24, -48);
    ctx.bezierCurveTo(39, -22, 27, -4, 0, 6);
    ctx.fill();
    ctx.restore();
  };
  ctx.filter = 'blur(5px)';
  draw(1.15, 0.48, 0);
  ctx.filter = 'blur(1.3px)';
  draw(0.86, 0.95, 0);
  draw(0.54, 0.65, 7);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function makeSoulFire(color, texture) {
  const group = new THREE.Group();
  const layers = [];
  for (let i = 0; i < 8; i++) {
    const material = new THREE.SpriteMaterial({
      map: texture, color: i === 0 ? 0xfff2dc : color,
      transparent: true, opacity: 0.7, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(material);
    sprite.center.set(0.5, 0.24);
    group.add(sprite);
    layers.push(sprite);
  }
  group.userData.flameLayers = layers;
  return group;
}
function animateSoulFire(group, time, phase) {
  const t = time * 2.8 + phase;
  group.userData.flameLayers.forEach((sprite, i) => {
    const wave = t + i * 2.399;
    if (i >= 5) {
      const life = ((time * (0.8 + i * 0.055) + phase * 0.16 + i * 0.31) % 1 + 1) % 1;
      const size = 0.07 * (1 - life * 0.55);
      sprite.position.set(Math.sin(wave * 0.7) * (0.07 + life * 0.18), 0.08 + life * 0.78, Math.cos(wave) * 0.08);
      sprite.scale.set(size, size * 1.7, 1);
      sprite.material.rotation = Math.sin(wave) * 0.5;
      sprite.material.opacity = Math.sin(life * Math.PI) * 0.75;
      return;
    }
    const core = i === 0;
    const width = core ? 0.34 : 0.48 + i * 0.025;
    const height = core ? 0.58 : 0.74 + i * 0.04;
    sprite.position.set(core ? 0 : Math.sin(wave * 1.14) * 0.08,
      Math.sin(wave * 1.7) * 0.035 + (core ? 0 : i * 0.025),
      core ? 0 : Math.cos(wave) * 0.065);
    sprite.scale.set(width * (1 + Math.sin(wave * 2.1) * 0.16),
      height * (1 + Math.cos(wave * 1.8) * 0.19), 1);
    sprite.material.rotation = core ? Math.sin(wave) * 0.07 : Math.sin(wave * 0.9) * 0.21;
    sprite.material.opacity = core ? 0.8 : 0.25 + 0.13 * Math.sin(wave * 2.4);
  });
}
function disposeDropMesh(mesh) {
  mesh.traverse((node) => { if (node.isSprite) node.material?.dispose(); });
}

/**
 * WorldLootDrops
 * Manages Three.js loot objects inside the existing scene.
 * Also renders the DOM pickup-prompt overlay.
 *
 * Props:
 *   scene   — THREE.Scene
 *   camera  — THREE.Camera
 *   drops   — [{ dropId, name, category, rarity, icon, x, y, z }]
 *   onPickup(dropId) — callback fired after item is added to inventory
 *   playerRef — ref to the player model (THREE.Object3D)
 */
export default function WorldLootDrops({ scene, camera, drops, onPickup, playerRef }) {
  // Map of dropId → { mesh, hex, data, born }
  const meshesRef = useRef({});
  // { handle, hex }: the one glow light, borrowed from the world's effect light pool, on the drop nearest the player
  const glowRef = useRef(null);
  const clockRef = useRef({ t: 0, last: null });
  const flameTextureRef = useRef(null);
  const [nearbyDrop, setNearbyDrop] = useState(null);  // { dropId, name, rarity, icon }
  const [screenPos, setScreenPos] = useState({ x: 0, y: 0 });
  const containerRef = useRef(null);
  const frameRef = useRef(null);
  const interactRef = useRef(false);

  // ── Keyboard E listener ─────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.matches?.('input, textarea')) return;
      if (e.key.toLowerCase() === 'e') interactRef.current = true;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ── Sync Three.js objects whenever `drops` list changes ─────────────────
  useEffect(() => {
    if (!scene) return;

    // Remove meshes for drops that no longer exist
    const activeIds = new Set(drops.map((d) => d.dropId));
    Object.keys(meshesRef.current).forEach((id) => {
      if (!activeIds.has(id)) {
        const entry = meshesRef.current[id];
        scene.remove(entry.mesh);
        disposeDropMesh(entry.mesh);
        delete meshesRef.current[id];
      }
    });

    // Add meshes for new drops
    drops.forEach((drop) => {
      if (meshesRef.current[drop.dropId]) return; // already exists
      const rarity = LOOT_RARITIES[drop.rarity] || LOOT_RARITIES.common;

      if (!flameTextureRef.current) flameTextureRef.current = createFlameTexture();
      const soulFire = makeSoulFire(rarity.hex, flameTextureRef.current);
      soulFire.position.set(drop.x, (drop.y || 0) + 0.8, drop.z);

      // The glow aura is one pooled light on the drop nearest the player (see the animation loop): a light per drop
      // changed the scene's light count with every drop and pickup, and three.js recompiled every lit material.
      scene.add(soulFire);

      meshesRef.current[drop.dropId] = { mesh: soulFire, hex: rarity.hex, data: drop, born: Date.now() };
    });
  }, [drops, scene]);

  // Release drop materials and the shared flame texture on scene teardown.
  useEffect(() => () => {
    for (const entry of Object.values(meshesRef.current)) {
      scene?.remove(entry.mesh);
      disposeDropMesh(entry.mesh);
    }
    meshesRef.current = {};
    flameTextureRef.current?.dispose();
    flameTextureRef.current = null;
  }, [scene]);

  // ── Animation loop: flame animation + proximity check ──────────────────
  useEffect(() => {
    if (!scene || !camera) return;

    const animate = (now) => {
      frameRef.current = requestAnimationFrame(animate);
      const dt = clockRef.current.last === null ? 0 : Math.min(0.1, Math.max(0, (now - clockRef.current.last) / 1000));
      clockRef.current.last = now;
      clockRef.current.t += dt;
      const t = clockRef.current.t;

      let closest = null;
      let closestDist = PICKUP_RANGE;
      let glowEntry = null;
      let glowDist = Infinity;

      const player = playerRef?.current;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const tmpVec = new THREE.Vector3();

      Object.values(meshesRef.current).forEach((entry) => {
        const { mesh, data } = entry;
        // Bob up and down
        const baseY = (data.y || 0) + 0.8;
        mesh.position.y = baseY + Math.sin(t * BOB_SPEED + entry.born * 0.001) * BOB_AMP;
        animateSoulFire(mesh, t, entry.born * 0.001);

        // Proximity to player
        if (player) {
          const dx = player.position.x - mesh.position.x;
          const dz = player.position.z - mesh.position.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist < glowDist) { glowDist = dist; glowEntry = entry; }
          if (dist < closestDist) {
            closestDist = dist;
            closest = entry;
          }
        }
      });

      // The glow light follows the drop nearest the player, in that drop's rarity color, flickering as before.
      if (glowEntry) {
        if (!glowRef.current) {
          const handle = acquireEffectLight(scene, { color: glowEntry.hex, distance: 3.5 });
          if (handle) glowRef.current = { handle, hex: glowEntry.hex };
        }
        const glow = glowRef.current;
        if (glow) {
          const recolor = glow.hex !== glowEntry.hex ? glowEntry.hex : null;
          glow.hex = glowEntry.hex;
          glow.handle.set(1.2 + Math.sin(t * 3 + glowEntry.born) * 0.3, glowEntry.mesh.position, recolor);
        }
      } else if (glowRef.current) {
        glowRef.current.handle.release();
        glowRef.current = null;
      }

      // Update nearest drop + screen projection for pickup prompt
      if (closest) {
        tmpVec.copy(closest.mesh.position);
        tmpVec.y += 0.4;
        tmpVec.project(camera);
        const sx = (tmpVec.x * 0.5 + 0.5) * w;
        const sy = (-tmpVec.y * 0.5 + 0.5) * h;
        setScreenPos({ x: sx, y: sy });
        setNearbyDrop(closest.data);

        // Handle E pickup
        if (interactRef.current) {
          interactRef.current = false;
          pickupDrop(closest);
        }
      } else {
        setNearbyDrop(null);
      }

      interactRef.current = false; // consume any leftover presses
    };

    frameRef.current = requestAnimationFrame(animate);
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      clockRef.current.last = null;
      glowRef.current?.handle.release();
      glowRef.current = null;
    };
  }, [scene, camera, playerRef]);

  const pickupDrop = useCallback((entry) => {
    if (!scene) return;
    const { mesh, data } = entry;
    // A failed inventory/storage write must NOT remove this world drop.
    // Equipment drops become canonical AXE equipment instances. Everything
    // else continues into the character-scoped loot/material inventory.
    let stored = data;
    if (data.category === 'equipment' && data.equipmentItem) {
      const result = addAXEEquipmentItem(data.equipmentItem, { source: 'world_loot' });
      if (!result.ok) return;
      stored = { ...data, equipmentInstance: result.item };
    } else {
      const saved = addLootToInventory(data);
      if (!saved) {
        window.dispatchEvent(new CustomEvent('skillActivatedToast',
          { detail: { text:'Inventory and storage are full, or the save failed. Drop retained.' } }));
        return;
      }
      stored = saved;
    }
    scene.remove(mesh);
    disposeDropMesh(mesh);
    delete meshesRef.current[data.dropId];
    setNearbyDrop(null);
    // Notify parent to remove from drops list
    if (onPickup) onPickup(data.dropId);
    // Dispatch global toast event
    window.dispatchEvent(new CustomEvent('lootPickup', { detail: stored }));
  }, [scene, onPickup]);

  const rarity = nearbyDrop ? (LOOT_RARITIES[nearbyDrop.rarity] || LOOT_RARITIES.common) : null;

  return (
    <>
      {/* Pickup prompt — rendered in DOM space over the 3D canvas */}
      <AnimatePresence>
        {nearbyDrop && rarity && (
          <motion.div
            key={nearbyDrop.dropId}
            initial={{ opacity: 0, scale: 0.85, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 6 }}
            transition={{ duration: 0.18 }}
            className="absolute pointer-events-none select-none"
            style={{
              left: screenPos.x,
              top: screenPos.y - 54,
              transform: 'translateX(-50%)',
              zIndex: 50,
            }}
          >
            <div
              className="flex flex-col items-center gap-1 px-3 py-2 rounded-xl"
              style={{
                background: 'rgba(8, 10, 16, 0.82)',
                backdropFilter: 'blur(12px) saturate(160%)',
                WebkitBackdropFilter: 'blur(12px) saturate(160%)',
                border: `1px solid ${rarity.color}60`,
                boxShadow: `0 4px 20px ${rarity.color}40`,
              }}
            >
              {/* Icon + name */}
              <div className="flex items-center gap-1.5">
                <span className="text-base">{nearbyDrop.icon}</span>
                <span className="text-white text-xs font-bold tracking-wide">{nearbyDrop.name}</span>
              </div>
              {/* Rarity */}
              <span
                className="text-[9px] font-bold tracking-[0.2em] uppercase"
                style={{ color: rarity.color }}
              >
                {rarity.label}
              </span>
              {/* Key hint */}
              <div className="flex items-center gap-1 mt-0.5">
                <span
                  className="text-[9px] px-1.5 py-0.5 rounded font-mono border"
                  style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.25)', color: '#fff' }}
                >
                  E
                </span>
                <span className="text-white/50 text-[9px]">Pick Up</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}