// Visible, player-facing instructions shared by the spiritual progression views.
import { AXE_ELIXIR_CONFIG } from '../../axe/progression/AXEElixirSystem';
import { AXE_BUDDHA_ESSENCE_XP_BASE, getAXEBuddhaEssenceXPRequirement } from '../../axe/progression/AXEElixirStore';

export const ESSENCE_EARNING_NOTES = Object.freeze({
  vitality: 'Take damage and survive: gain 1–8 XP per qualifying HP loss (1 XP per 25 HP lost, rounded up).',
  strength: 'Land damaging attacks: gain 1–8 XP per qualifying hit (1 XP per 40 damage, rounded up).',
  dexterity: 'Perform a successful dodge: gain 2 XP per qualifying dodge.',
  spirit: 'Spend Chi: gain 1–8 XP per qualifying Chi loss (1 XP per 15 Chi, rounded up). Successful qualifying combat skill casts also award 3 XP.',
});
export const ESSENCE_LABELS = Object.freeze({ vitality: 'Vitals', strength: 'Strengthening', dexterity: 'Dexterity', spirit: 'Spirituality' });

export function essenceGuideRows(id) {
  const rows = id && ESSENCE_EARNING_NOTES[id] ? [ESSENCE_EARNING_NOTES[id]]
    : Object.keys(ESSENCE_EARNING_NOTES).map(key => ESSENCE_LABELS[key] + ': ' + ESSENCE_EARNING_NOTES[key]);
  return [...rows,
    'Earn XP separately for each essence. Open its tab in Spiritual Enhancement and select Convert XP to Level when its XP meter is full. The first level costs ' + AXE_BUDDHA_ESSENCE_XP_BASE + ' XP; each next level costs ' + (getAXEBuddhaEssenceXPRequirement(1) - AXE_BUDDHA_ESSENCE_XP_BASE) + ' more XP. Each conversion grants one permanent attribute point and cannot randomly fail.',
    'All four essences share a base capacity of ' + AXE_ELIXIR_CONFIG.baseCapacity + ' levels. Halo upgrades can expand it. Check Remaining capacity before converting.'];
}

export function enhancementGuideRows({ kind, cost, cap, action }) {
  const wings = kind === 'wings';
  return [
    'Defeat qualifying opponents that increase the Player Kill Count shown in your HUD (including eligible rogue AI opponents). Ordinary monster kills do not automatically count toward this currency.',
    (wings ? 'Select a wing type, then ' : '') + 'use ' + action + '. Each attempt costs ' + cost + ' kills from the same balance shared by Halo and Wings. A success grants one level; a failure still spends the kills but does not lower the current level.',
    'The success chance falls as you advance toward level ' + cap + '. Check your current chance and available kills before attempting.',
    wings ? 'Each wing type levels separately. Equip your preferred wings to receive their bonuses. Wing Reinforcement, where available, uses materials instead of kill currency; it is a separate upgrade.'
      : 'Higher Halo levels increase attributes and critical bonuses, unlock new appearances and expand your Buddha Essence capacity.',
  ];
}

export default function ProgressionGuide({ title = 'How to level up', rows }) {
  return <section aria-label={title} style={{ background: '#172738', color: '#f7efdf', border: '1px solid #b79865', borderRadius: 9, padding: '12px 14px', margin: '0 0 12px', minWidth: 0, textAlign: 'left', fontFamily: 'system-ui, sans-serif', fontSize: 14, lineHeight: 1.55, overflowWrap: 'anywhere' }}>
    <strong style={{ display: 'block', color: '#ffe2a6', fontSize: 15, fontWeight: 700, marginBottom: 6 }}>{title}</strong>
    <ul style={{ margin: 0, paddingInlineStart: 20, listStyleType: 'disc' }}>
      {rows.map((row, index) => <li key={index} style={{ color: '#f7efdf', marginBottom: index === rows.length - 1 ? 0 : 5 }}>{row}</li>)}
    </ul>
  </section>;
}
