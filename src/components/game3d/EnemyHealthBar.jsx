import { enemyHpPresentation, enemyHpCount } from './enemyHpPresentation.mjs';

/**
 * A monster's overhead marker (owner, 2026-12-06): a small diamond with its HP inside, filling from the bottom with what
 * it has left, and its level above. Shown only near the hero (GameWorld3D / RogueAIHPBarLayer pass `opacity` and
 * `scale` from enemyHpMarkerVisibility). Shared by regular hostile creatures and rogue-AI players. Presentation only.
 */
const DIAMOND = 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)';

export default function EnemyHealthBar({ x, y, hp, maxHp, level, name, visible, opacity = 1, scale = 1, tier = null, showName = false }) {
  if (!visible || !Number.isFinite(x) || !Number.isFinite(y) || !(opacity > 0.01)) return null;

  const { current, maximum, percent, readout } = enemyHpPresentation(hp, maxHp);
  const count = enemyHpCount(hp, maxHp);
  const elite = tier === 'elite' || tier === 'miniBoss' || tier === 'boss';
  const rim = elite ? 'linear-gradient(135deg,#ffe7a3,#c9973f 55%,#7a5520)' : 'linear-gradient(135deg,#ffd1cc,#d9534f 55%,#6e1a1f)';
  const fill = percent > 50 ? 'linear-gradient(180deg,#ff8a7a,#e0403a 60%,#9e1626)'
    : percent > 25 ? 'linear-gradient(180deg,#ffb36b,#e9762c 60%,#a1420f)'
      : 'linear-gradient(180deg,#ffd36b,#e9b62c 55%,#a1720f)';
  const label = `${name || 'Enemy'}${Number.isFinite(level) ? `, level ${level}` : ''}: ${readout}`;

  return (
    <div
      data-testid="enemy-overhead-hp"
      className="pointer-events-none absolute z-20 select-none"
      title={label}
      style={{
        position: 'absolute', zIndex: 20, pointerEvents: 'none',
        left: x,
        top: y,
        transform: `translate(-50%, -100%) scale(${scale})`,
        transformOrigin: '50% 100%',
        opacity,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
        filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.8))',
      }}
    >
      {showName && name && (
        <span className="max-w-[150px] truncate whitespace-nowrap text-center text-[11px] font-bold text-red-100" style={{ textShadow: '0 1px 4px #000, 0 0 5px #000' }}>{name}</span>
      )}
      {Number.isFinite(level) && (
        <span
          style={{
            font: '700 10px/1 system-ui, sans-serif', letterSpacing: '.06em', color: elite ? '#ffe6a8' : '#ffe3df',
            padding: '2px 5px', borderRadius: 6, background: 'rgba(8,12,22,.82)',
            border: `1px solid ${elite ? 'rgba(255,214,140,.55)' : 'rgba(255,190,180,.4)'}`,
          }}
        >
          Lv {level}
        </span>
      )}
      {/* the diamond: a rim, a dark well, the HP left filling it from the bottom, the count inside */}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.ceil(maximum)}
        aria-valuenow={Math.ceil(current)}
        aria-valuetext={readout}
        style={{ position: 'relative', width: 36, height: 36, clipPath: DIAMOND, background: rim }}
      >
        <div style={{ position: 'absolute', inset: 2, clipPath: DIAMOND, background: 'rgba(8,12,22,.9)', overflow: 'hidden' }}>
          <div
            style={{
              position: 'absolute', left: 0, right: 0, bottom: 0, height: `${percent}%`,
              background: fill, transition: 'height 150ms linear',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,.35)',
            }}
          />
        </div>
        <span
          style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            font: `800 ${count.length > 3 ? 9 : 11}px/1 system-ui, sans-serif`, color: '#fff',
            textShadow: '0 1px 2px #000, 0 0 3px #000',
          }}
        >
          {count}
        </span>
      </div>
    </div>
  );
}
