// The Universal Skills page's 3D viewer: the selected skill playing on a loop in a small arena (a caster and three
// training dummies), with replay, slow motion, recorded sound and a camera reset. The stage (three.js, bloom,
// orbit camera) loads on first use so the rest of the Skill Book does not pay for it.
import { useEffect, useRef, useState } from 'react';
import { Crosshair, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { spellVfxParams } from './vfx/spellVfx.mjs';
import './SkillVfxViewer.css';

const SPEEDS = [[1, '1×'], [0.4, '0.4×'], [0.15, '0.15×']];

function floatingNumber(stats) {
  return (impact) => {
    if (!stats) return null;
    if (impact.target === 'self') {
      const amount = impact.hot ? stats.hot?.perTick : stats.heal?.amount || stats.shield?.amount;
      return amount ? { text: '+' + Math.round(amount), color: stats.shield && !stats.heal ? '#bae6fd' : '#86efac' } : null;
    }
    if (impact.aura || impact.tick) {
      const tick = stats.aura?.perTick || stats.dot?.perTick;
      return tick ? { text: '-' + Math.round(tick), color: '#fca5a5' } : null;
    }
    const hit = stats.damagePerHit || stats.summon?.perStrike || 0;
    if (!hit) return null;
    const mult = impact.release ? impact.multiplier || 1 : 1;
    return { text: '-' + Math.round(hit * mult).toLocaleString('en-US'), big: !!impact.release || !!stats.overcharged };
  };
}

export default function SkillVfxViewer({ skill, stats = null, className = '' }) {
  const hostRef = useRef(null);
  const stageRef = useRef(null);
  const latest = useRef({ skill, stats });
  const [status, setStatus] = useState('loading');
  const [speed, setSpeed] = useState(1);
  const [sound, setSound] = useState(false);
  latest.current = { skill, stats };

  useEffect(() => {
    let cancelled = false;
    import('./vfx/spellPreviewStage.mjs').then(({ createSpellPreviewStage }) => {
      if (cancelled || !hostRef.current) return;
      try {
        stageRef.current = createSpellPreviewStage(hostRef.current, { onStatus: (text) => setStatus(text || 'ready') });
        setStatus('ready');
        const { skill: s, stats: st } = latest.current;
        if (s) stageRef.current.play(s, spellVfxParams(s, st), floatingNumber(st));
      } catch {
        setStatus('This browser could not start the 3D viewer (WebGL is unavailable).');
      }
    }).catch(() => { if (!cancelled) setStatus('The 3D viewer could not be loaded.'); });
    return () => { cancelled = true; stageRef.current?.dispose(); stageRef.current = null; };
  }, []);

  // replay whenever the selection or its live numbers change
  const statsKey = stats ? [stats.rank, stats.radius, stats.hits, stats.chain, stats.duration, stats.damagePerHit].join('|') : '';
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (skill) stage.play(skill, spellVfxParams(skill, stats), floatingNumber(stats));
    else stage.stop();
    // statsKey stands for the numbers the effect reads, so a fresh stats object with equal numbers does not replay
  }, [skill?.skill_id, statsKey]);

  useEffect(() => { stageRef.current?.setSpeed(speed); }, [speed]);
  useEffect(() => { stageRef.current?.setSound(sound); }, [sound]);

  const failed = status !== 'loading' && status !== 'ready';
  return <div className={'arcana-viewer ' + className} data-arcana-viewer={failed ? 'unavailable' : status}>
    <div className="arcana-viewer-host" ref={hostRef} aria-label={skill ? skill.skill_name + ' preview' : 'Skill preview'} role="img"/>
    {status === 'loading' && <div className="arcana-viewer-note">Preparing the arena…</div>}
    {failed && <div className="arcana-viewer-note arcana-viewer-note--error">{status}</div>}
    <div className="arcana-viewer-controls" role="toolbar" aria-label="Preview controls">
      <button type="button" onClick={() => stageRef.current?.replay()} title="Replay" aria-label="Replay"><RotateCcw size={15} aria-hidden="true"/></button>
      <span className="arcana-viewer-speed" role="group" aria-label="Playback speed">
        {SPEEDS.map(([value, label]) => <button key={value} type="button" aria-pressed={speed === value}
          className={speed === value ? 'is-on' : ''} onClick={() => setSpeed(value)}>{label}</button>)}
      </span>
      <button type="button" aria-pressed={sound} className={sound ? 'is-on' : ''} onClick={() => setSound(v => !v)}
        title={sound ? 'Sound on: recorded effects' : 'Sound off'} aria-label={sound ? 'Turn sound off' : 'Turn sound on'}>
        {sound ? <Volume2 size={15} aria-hidden="true"/> : <VolumeX size={15} aria-hidden="true"/>}
      </button>
      <button type="button" onClick={() => stageRef.current?.resetCamera()} title="Reset camera" aria-label="Reset camera"><Crosshair size={15} aria-hidden="true"/></button>
    </div>
    <p className="arcana-viewer-hint">Drag to orbit · scroll to zoom</p>
  </div>;
}
