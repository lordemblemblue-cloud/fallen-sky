// ─── RogueAIHPBarLayer ───────────────────────────────────────────────
// Projects each live rogue-AI head position to screen-space and renders
// the standard liquid-glass EnemyHealthBar above it (with level + name).
// Reads from window.__gw3dRogues (set by EnemyPlayerSpawner) and
// window.__gw3dCamera (set by GameWorld3D).

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import EnemyHealthBar from './EnemyHealthBar';
import { enemyHpMarkerVisibility } from './enemyHpPresentation.mjs';

export default function RogueAIHPBarLayer() {
  const [bars, setBars] = useState([]);
  const tmpVec = useRef(new THREE.Vector3());
  const containerRef = useRef(null);
  const headBones = useRef(new WeakMap());

  useEffect(() => {
    let frameId;
    let frameCounter = 0;

    const tick = () => {
      frameId = requestAnimationFrame(tick);
      frameCounter++;
      // Throttle to ~20fps for HUD updates
      if (frameCounter % 3 !== 0) return;

      const rogues = window.__gw3dRogues;
      const camera = window.__gw3dCamera;
      if (!rogues || !camera || !containerRef.current) {
        setBars(previous => previous.length ? [] : previous);
        return;
      }

      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      const next = [];
      rogues.forEach((r) => {
        if (!r.group || !r.alive || r.dying || !r.group.visible) return;
        // only near the hero, as the monsters' markers (enemyHpPresentation.mjs ENEMY_HP_MARKER)
        const me = window.__localPlayerPos || camera.position;
        const shown = enemyHpMarkerVisibility(Math.hypot(r.group.position.x - me.x, r.group.position.y - me.y, r.group.position.z - me.z),
          { engaged: r.hp < r.maxHp });
        if (!shown) return;
        // Follow the humanoid head, not a fixed high offset or accessory bounds.
        if (!headBones.current.has(r.group)) {
          let head = null;
          r.group.traverse(node => {
            const key = String(node.name || '').toLowerCase().replace(/^mixamorig[:_]?/, '').replace(/[^a-z0-9]/g, '');
            if (!head && node.isBone && /^(head|ccbasehead|biphead|bip001head|head01)$/.test(key)) head = node;
          });
          headBones.current.set(r.group, head);
        }
        const head = headBones.current.get(r.group);
        if (head) {
          head.getWorldPosition(tmpVec.current);
          tmpVec.current.y += 0.20;
        } else {
          // The spawner normalizes this rig to 1.7m; keep the fallback close.
          tmpVec.current.set(r.group.position.x, r.group.position.y + 1.85, r.group.position.z);
        }
        tmpVec.current.project(camera);
        const inView =
          tmpVec.current.z > -1 && tmpVec.current.z < 1 &&
          Math.abs(tmpVec.current.x) < 1.2 && Math.abs(tmpVec.current.y) < 1.2;
        if (!inView) return;
        next.push({
          id: r.id,
          x: (tmpVec.current.x * 0.5 + 0.5) * w,
          y: (-tmpVec.current.y * 0.5 + 0.5) * h,
          hp: r.hp,
          maxHp: r.maxHp,
          level: r.level,
          name: r.name,
          opacity: shown.opacity,
          scale: shown.scale,
        });
      });
      setBars(next);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <div ref={containerRef} className="absolute inset-0 pointer-events-none overflow-hidden z-10">
      {bars.map((b) => (
        <EnemyHealthBar
          key={b.id}
          x={b.x}
          y={b.y}
          hp={b.hp}
          maxHp={b.maxHp}
          level={b.level}
          name={b.name}
          showName
          opacity={b.opacity}
          scale={b.scale}
          visible
        />
      ))}
    </div>
  );
}