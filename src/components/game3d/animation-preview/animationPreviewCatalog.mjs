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

function scenarioDirection(clip) {
  const direction = String(clip.direction || '').toLowerCase();
  if (direction) return direction === 'back' ? 'backward' : direction;
  const text = sourceText(clip);
  if (/back[^a-z0-9]*left|(?:^|[_/ -])b[_ -]?l(?:[_ -]|$)/.test(text)) return 'back-left';
  if (/back[^a-z0-9]*right|(?:^|[_/ -])b[_ -]?r(?:[_ -]|$)/.test(text)) return 'back-right';
  if (/forward[^a-z0-9]*left|(?:^|[_/ -])f[_ -]?l(?:[_ -]|$)/.test(text)) return 'forward-left';
  if (/forward[^a-z0-9]*right|(?:^|[_/ -])f[_ -]?r(?:[_ -]|$)/.test(text)) return 'forward-right';
  if (/left|(?:^|[_/ -])l(?:[_ -]|$)/.test(text)) return 'left';
  if (/right|(?:^|[_/ -])r(?:[_ -]|$)/.test(text)) return 'right';
  if (/back|(?:^|[_/ -])b(?:[_ -]|$)/.test(text)) return 'backward';
  return 'forward';
}

export function animationPreviewScenario(clip) {
  if (!clip) return null;
  const text = sourceText(clip);
  if (clip.category === 'dodge') return {
    kind: 'dodge', direction: scenarioDirection(clip),
    airborne: /dodge[_\\s/-]?air|air[_\\s/-]?dodge/.test(text),
    duration: Number.isFinite(clip.duration) ? clip.duration : null,
  };
  if (clip.category === 'roll') return { kind: 'roll', direction: scenarioDirection(clip) };
  if (clip.category === 'jump') return { kind: 'jump', direction: scenarioDirection(clip) };
  if (ATTACK_CATEGORIES.has(clip.category) && /air|aerial/.test(text))
    return { kind: 'air-attack', duration: Number.isFinite(clip.duration) ? clip.duration : null };
  return null;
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
