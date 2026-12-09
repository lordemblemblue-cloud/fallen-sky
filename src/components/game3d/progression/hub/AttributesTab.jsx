import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { applyAttributeAllocationPlan, respecAttributes, setPlayerMaxLevelPreview } from '../../playerHUDStore';
import { isSpiritualPreviewMode } from '../previewMaxMode';
import { AXE_LEVEL_CAP } from '../../axe/balance/AXEPowerBudget';

const ATTRIBUTE_ROWS = [
  {
    id: 'strength',
    label: 'Strength',
    abbr: 'STR',
    description: 'Primary physical power. Raises weapon damage and physical scaling.',
    effects: ['Physical Damage', 'Weapon Damage Scaling'],
  },
  {
    id: 'dexterity',
    label: 'Dexterity',
    abbr: 'DEX',
    description: 'Precision and technique. Raises accuracy, evasion, critical chance and critical damage.',
    effects: ['Attack Success', 'Attack Block / Evasion', 'Critical Chance', 'Critical Damage'],
  },
  {
    id: 'constitution',
    label: 'Vitality',
    abbr: 'VIT',
    description: 'Survivability. Raises maximum HP, defense and critical defense.',
    effects: ['Maximum HP', 'Defense', 'Critical Defense'],
  },
  {
    id: 'focus',
    label: 'Spirit / Chi',
    abbr: 'SPI',
    description: 'Inner energy. Raises Chi, elemental power and attribute attack/defense.',
    effects: ['Maximum Chi', 'Elemental Damage', 'Attribute Attack', 'Attribute Defense'],
  },
];

function StatLine({ label, value, emphasis = false }) {
  return (
    <div className={`flex items-center justify-between gap-4 border-b border-white/[0.05] py-1.5 text-xs ${
      emphasis ? 'text-white/90' : 'text-white/55'
    }`}>
      <span>{label}</span>
      <span className={`tabular-nums ${emphasis ? 'font-semibold text-white' : 'text-white/80'}`}>
        {value}
      </span>
    </div>
  );
}

function AttributeCard({ config, value, pending, canSpend, onAdd, onRemove }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/[0.10] p-4 backdrop-blur-xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[9px] font-semibold uppercase tracking-[0.30em] text-white/35">
            {config.abbr}
          </div>
          <div className="mt-1 text-lg font-semibold text-white/90">{config.label}</div>
          <p className="mt-1 max-w-xl text-xs leading-5 text-white/40">{config.description}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onRemove}
            disabled={pending <= 0}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/55 transition hover:bg-white/[0.08] disabled:opacity-20"
            title="Remove one pending point"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <div className="min-w-[72px] text-center">
            <div className="text-2xl font-light tabular-nums text-white">
              {Number(value || 0) + pending}
            </div>
            {pending > 0 && (
              <div className="text-[8px] uppercase tracking-wider text-emerald-200/70">
                +{pending} pending
              </div>
            )}
          </div>
          <button
            onClick={onAdd}
            disabled={!canSpend}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.08] text-white/80 transition hover:bg-white/[0.14] disabled:opacity-20"
            title={canSpend ? `Preview one point in ${config.label}` : 'No uncommitted points remain'}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {config.effects.map((effect) => (
          <span
            key={effect}
            className="rounded-md border border-white/8 bg-white/[0.035] px-2 py-1 text-[9px] text-white/40"
          >
            {effect}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function AttributesTab({ hud }) {
  const d = hud?.derived || {};
  const base = hud?.baseStats || {};
  const [pending, setPending] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const pendingTotal = useMemo(
    () => Object.values(pending).reduce((sum, value) => sum + Math.max(0, Number(value || 0)), 0),
    [pending],
  );
  const remaining = Math.max(0, Number(hud?.unspentPoints || 0) - pendingTotal);

  useEffect(() => {
    setPending({});
    setFeedback(null);
    setConfirmReset(false);
  }, [hud?.level]);

  const addPending = (statId) => {
    if (remaining <= 0) return;
    setPending((prev) => ({ ...prev, [statId]: Number(prev[statId] || 0) + 1 }));
  };
  const removePending = (statId) => {
    setPending((prev) => ({
      ...prev,
      [statId]: Math.max(0, Number(prev[statId] || 0) - 1),
    }));
  };
  const confirmPending = () => {
    const result = applyAttributeAllocationPlan(pending);
    setFeedback(result);
    if (result.ok) setPending({});
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-[250px_1fr] overflow-hidden">
      <aside className="min-h-0 overflow-y-auto border-r border-white/10 bg-black/[0.10] p-5">
        <div className="text-[9px] uppercase tracking-[0.35em] text-white/35">Character Foundation</div>
        <div className="mt-1 text-xl font-semibold text-white/90">Attributes</div>
        <p className="mt-2 text-xs leading-5 text-white/40">
          Attributes are permanent character stats. They are not a second class system and do not replace Weapon Mastery or Advanced Classes.
        </p>

        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-center">
          <div className="text-5xl font-light tabular-nums text-white">{remaining}</div>
          <div className="mt-2 text-[9px] uppercase tracking-[0.30em] text-white/35">Available After Preview</div>
          {pendingTotal > 0 && (
            <div className="mt-2 text-[10px] text-emerald-200/70">{pendingTotal} point{pendingTotal === 1 ? '' : 's'} pending</div>
          )}
        </div>

        <button
          onClick={() => {
            if (!confirmReset) { setConfirmReset(true); return; }
            const result = respecAttributes({ confirmed: true });
            setPending({});
            setConfirmReset(false);
            setFeedback(result);
          }}
          className="mt-3 w-full rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-white/45 hover:bg-white/[0.08] hover:text-white/70"
        >
          {confirmReset ? 'Confirm Reset Allocated Points' : 'Reset Allocated Points'}
        </button>
        {confirmReset && <div className="mt-2 text-xs text-white/65">Refund allocated points without changing your level or XP. <button type="button" onClick={() => setConfirmReset(false)} className="underline">Cancel</button></div>}
        {feedback?.refunded != null && <p role="status" className="mt-2 text-xs text-emerald-200">Refunded {feedback.refunded} attribute points.</p>}
        {feedback?.reason === 'NOTHING_TO_RESPEC' && <p role="status" className="mt-2 text-xs text-white/65">No allocated points to refund.</p>}

        <div className="mt-5">
          <StatLine label="Level" value={hud?.level || 1} />
          {isSpiritualPreviewMode() && (
            <div className="my-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.04] p-3" data-testid="game3d-level-preview">
              <div className="text-[9px] uppercase tracking-wider text-amber-200/70">Level testing</div>
              <button type="button"
                disabled={!hud?.levelPreviewActive && hud?.level >= AXE_LEVEL_CAP}
                onClick={() => { setPending({}); setFeedback(null); setPlayerMaxLevelPreview(!hud?.levelPreviewActive); }}
                className="mt-2 w-full rounded-lg border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-xs font-semibold text-amber-100 disabled:opacity-40">
                {hud?.levelPreviewActive ? 'Restore Level ' + hud.levelPreviewOriginal : 'Max Level (' + AXE_LEVEL_CAP + ')'}
              </button>
              <p className="mt-2 text-[10px] leading-4 text-white/55">
                {hud?.levelPreviewActive ? 'Temporary level and attribute points. Character XP is paused; restore before saving progression.' : 'Preview the actual level cap without changing saved character XP.'}
              </p>
            </div>
          )}
          <StatLine label="XP" value={hud?.xpForNext === Infinity ? 'MAX' : `${hud?.xp || 0} / ${hud?.xpForNext || 0}`} />
          {hud?.xpBankedAtOldCap > 0 && <StatLine label="XP kept at the old cap" value={hud.xpBankedAtOldCap} />}
          <StatLine label="Current HP" value={`${Math.round(hud?.hp || 0)} / ${Math.round(d.maxHP || hud?.maxHP || 0)}`} />
          <StatLine label="Maximum Chi" value={Math.round(d.chi || 0)} />
        </div>
      </aside>

      <section className="min-h-0 overflow-y-auto p-6">
        <div className="mx-auto max-w-6xl">
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {ATTRIBUTE_ROWS.map((config) => (
              <AttributeCard
                key={config.id}
                config={config}
                value={base[config.id] || 0}
                pending={Number(pending[config.id] || 0)}
                canSpend={remaining > 0}
                onAdd={() => addPending(config.id)}
                onRemove={() => removePending(config.id)}
              />
            ))}
          </div>

          {pendingTotal > 0 && (
            <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.035] p-4">
              <div>
                <div className="text-[9px] uppercase tracking-[0.28em] text-emerald-200/60">Allocation Preview</div>
                <div className="mt-1 text-sm text-white/70">Nothing changes until you confirm these {pendingTotal} point{pendingTotal === 1 ? '' : 's'}.</div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setPending({})}
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs text-white/55"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmPending}
                  className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.08] px-4 py-2 text-xs font-semibold text-emerald-100"
                >
                  Confirm Allocation
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <div className={`mt-4 rounded-xl border px-4 py-3 text-xs ${
              feedback.ok
                ? 'border-emerald-300/15 bg-emerald-300/[0.035] text-emerald-100/75'
                : 'border-rose-300/15 bg-rose-300/[0.035] text-rose-100/75'
            }`}>
              {feedback.ok ? (feedback.refunded != null ? `Refunded ${feedback.refunded} attribute points.` : `Committed ${feedback.spent} attribute points.`) : String(feedback.reason || 'Allocation failed').replaceAll('_', ' ')}
            </div>
          )}

          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-black/[0.10] p-5">
              <div className="mb-2 text-[9px] uppercase tracking-[0.30em] text-white/35">Offense</div>
              <StatLine label="Total Damage" value={Math.round(d.totalDamage || d.damage || 0).toLocaleString()} emphasis />
              <StatLine label="Physical Damage" value={Math.round(d.physicalDamage || 0).toLocaleString()} />
              <StatLine label="Elemental Damage" value={Math.round(d.elementalDamage || 0).toLocaleString()} />
              <StatLine label="Attack Success" value={Number(d.attackSuccess || 0).toFixed(1)} />
              <StatLine label="Critical Chance" value={`${Number(d.critChance || 0).toFixed(1)}%`} />
              <StatLine label="Critical Damage" value={`+${Math.round(Number(d.criticalDamage || 0) * 100)}%`} />
              <StatLine label="Attribute Attack" value={Math.round(d.attributionAttack || 0)} />
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/[0.10] p-5">
              <div className="mb-2 text-[9px] uppercase tracking-[0.30em] text-white/35">Defense & Survival</div>
              <StatLine label="Maximum HP" value={Math.round(d.maxHP || 0).toLocaleString()} emphasis />
              <StatLine label="Defense" value={Math.round(d.defense || 0).toLocaleString()} />
              <StatLine label="Attack Block / Evasion" value={Number(d.attackBlock || 0).toFixed(1)} />
              <StatLine label="Critical Defense" value={`${Math.round(Number(d.criticalDefense || 0) * 100)}%`} />
              <StatLine label="Attribute Defense" value={Math.round(d.attributionDefense || 0)} />
              <StatLine label="HP Regen" value={Number(d.regenPerSecond || 0).toFixed(1)} />
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-white/8 bg-white/[0.025] p-4 text-xs leading-5 text-white/35">
            <b className="font-semibold text-white/60">System separation:</b> Attributes define your base character and are committed atomically after preview. Weapon Mastery grows by using the active equipped weapon. Advanced Classes specialize that same compatible mastered weapon. Equipment and Services modify the gear you actually own.
          </div>
        </div>
      </section>
    </div>
  );
}
