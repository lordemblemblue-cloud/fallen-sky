const ATTACK_CATEGORIES = new Set(['attack']);
const MOBILITY_CATEGORIES = new Set(['jump', 'dodge', 'roll']);

export const ANIMATION_PREVIEW_CATEGORIES = [
  { id: 'all', label: 'All clips' }, { id: 'attack', label: 'Attacks' },
  { id: 'air-attack', label: 'Air attacks' }, { id: 'combos', label: 'Combos' },
  { id: 'skills', label: 'Skills & finishers' }, { id: 'movement', label: 'Walk & run' },
  { id: 'jump', label: 'Jump' }, { id: 'dodge', label: 'Dodge' },
  { id: 'roll', label: 'Roll' }, { id: 'reaction', label: 'Hit reactions' },
  { id: 'idle', label: 'Idle' }, { id: 'turn', label: 'Turns' },
];

function sourceText(clip) {
  return `${clip.sourceFolder || ''} ${clip.name || ''}`.toLowerCase();
}

function matchesCategory(clip, category) {
  const text = sourceText(clip);
  if (category === 'all') return true;
  if (category === 'attack') return ATTACK_CATEGORIES.has(clip.category);
  if (category === 'air-attack') return ATTACK_CATEGORIES.has(clip.category) && /air|aerial/.test(text);
  if (category === 'combos') return ATTACK_CATEGORIES.has(clip.category) && /combo/.test(text);
  if (category === 'skills') return ATTACK_CATEGORIES.has(clip.category) && /skill|ultimate|execution|buff|parry/.test(text);
  if (category === 'movement') return ['walk', 'run'].includes(clip.category);
  if (category === 'reaction') return clip.category === 'hit';
  if (MOBILITY_CATEGORIES.has(category)) return clip.category === category;
  return clip.category === category;
}

export function filterAnimationPreviewClips(clips, { pack, category, search } = {}) {
  const query = String(search || '').trim().toLowerCase();
  return clips.filter((clip) => (!pack || clip.pack === pack)
    && matchesCategory(clip, category || 'all')
    && (!query || sourceText(clip).includes(query)))
    .sort((a, b) => a.sourcePath.localeCompare(b.sourcePath, undefined, { numeric: true, sensitivity: 'base' }));
}

export function animationPreviewLabel(clip) {
  return clip.name.replace(/^(?:Dagger_Animations_Sequence|Archer_Animation_Sequence)_/i, '')
    .replace(/^AS_/i, '').replace(/_Seq$/i, '').replace(/_/g, ' ');
}

export function animationPreviewFolder(clip) {
  return (clip.sourceFolder || '').split('/').slice(2)
    .map((part) => part.replace(/^\d+_/, '').replace(/_/g, ' ')).join(' / ');
}
