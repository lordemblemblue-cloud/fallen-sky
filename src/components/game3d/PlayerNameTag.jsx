import React, { useEffect, useState } from 'react';
import { subscribeTitles } from './progression/titleStore';
import { getPrismaticTitleImage } from './progression/prismaticTitleEmblems.mjs';

/**
 * Floating name tag positioned above the player's head in screen-space.
 * The emblem sits to the right of the existing centered name, without
 * shifting the head anchor or changing the 3D halo/wing runtime.
 */
export default function PlayerNameTag({ x, y, name, title = '', visible }) {
  const [selection, setSelection] = useState(null);

  useEffect(() => subscribeTitles((snapshot) => {
    const equipped = snapshot.equippedTitle;
    const next = !snapshot.displayHidden && equipped?.level > 0
      ? { id: snapshot.equippedPathId, rank: equipped.level, name: equipped.name }
      : null;
    setSelection(previous =>
      previous?.id === next?.id && previous?.rank === next?.rank &&
      previous?.name === next?.name ? previous : next);
  }), []);

  if (!visible || !name) return null;

  // The existing store remains authoritative. Never present an invented
  // rank 12 for ranks 13–15 or the fifth, Harmony, path.
  const active = title && selection?.name === title ? selection : null;
  const emblem = active ? getPrismaticTitleImage(active.id, active.rank) : null;
  const label = active ? active.name + ' · ' + active.rank : title;

  return (
    <div
      className="pointer-events-none absolute select-none"
      style={{
        left: x,
        top: y,
        transform: 'translate(-50%, -100%)',
        willChange: 'transform',
      }}
    >
      {title && !emblem && (
        <div
          className="mb-0.5 text-center text-[9px] font-semibold uppercase tracking-[0.2em] whitespace-nowrap"
          style={{
            color: '#fde68a',
            textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 8px rgba(245,158,11,0.45)',
          }}
        >
          {label}
        </div>
      )}
      <div
        className="relative text-[12px] font-bold tracking-wider whitespace-nowrap"
        style={{
          color: '#cffafe',
          textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 8px rgba(34,211,238,0.6)',
        }}
      >
        {name}
        {emblem && (
          <img
            src={emblem}
            alt={label}
            draggable={false}
            width={36}
            height={36}
            className="absolute max-w-none"
            style={{ left: 'calc(100% + 8px)', top: '50%', transform: 'translateY(-50%)' }}
          />
        )}
      </div>
    </div>
  );
}
