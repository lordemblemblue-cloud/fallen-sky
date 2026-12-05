// The hero's body language for each Arcana spell (owner request 2026-12-05: spells need a cast animation).
// The gestures live in player/playerMomentGestures.mjs: short additive poses layered over whatever the hero is
// doing, so a cast never locks input, cancels an attack montage or touches the bow and dagger systems.
// castMagicSkill sends the chosen gesture with the usual playerSkillCastStart event; GameWorld3D plays it.
const BY_RECIPE = Object.freeze({
  // one hand thrown forward
  bolt: 'spellThrow', orb: 'spellThrow', lightning: 'spellThrow', chain: 'spellThrow', lance: 'spellThrow',
  rune: 'spellThrow', bound: 'spellThrow', soul: 'spellThrow', telekinesis: 'spellThrow', control: 'spellThrow',
  arrows: 'spellThrow', giant_arrow: 'spellThrow',
  // both hands held out
  stream: 'spellChannel', beam: 'spellChannel', drain: 'spellChannel',
  // arms raised to the sky
  storm: 'spellRaise', meteor: 'spellRaise', summon: 'spellRaise', wolf: 'spellRaise', sanctuary: 'spellRaise',
  time: 'spellRaise', vortex: 'spellRaise', swarm: 'spellRaise', swords: 'spellRaise', dragon: 'spellRaise',
  energy_wolf: 'spellRaise',
  // gathered to the chest, then opened
  aura: 'spellSelf', heal: 'spellSelf', veil: 'spellSelf', mirror: 'spellSelf', passive: 'spellSelf',
  // up and down with the whole body
  nova: 'spellSlam', slam: 'spellSlam', pulse: 'spellSlam',
  // a sweeping arm
  flurry: 'spellSlash', dash: 'spellSlash', xslash: 'spellSlash', blitz: 'spellSlash', wolf_slash: 'spellSlash',
  judgment: 'spellSlash',
});
export const MAGIC_CAST_GESTURE_SECONDS = Object.freeze({
  spellThrow: 0.55, spellChannel: 1.35, spellRaise: 0.95, spellSelf: 0.85, spellSlam: 0.7, spellSlash: 0.5,
});
export const MAGIC_CAST_GESTURE_RECIPES = Object.freeze(Object.keys(BY_RECIPE));

/** { gesture, seconds } for a catalog spell; Pacify's calming wave and the shout are lifted, not thrown. */
export function magicCastGesture(spell) {
  const vfx = spell?.magic?.vfx || {};
  let gesture = BY_RECIPE[vfx.recipe] || 'spellThrow';
  if (vfx.recipe === 'control' && (vfx.style === 'calm' || vfx.style === 'dread')) gesture = 'spellRaise';
  if (vfx.recipe === 'slam' && vfx.style === 'shout') gesture = 'spellRaise';
  return { gesture, seconds: MAGIC_CAST_GESTURE_SECONDS[gesture] };
}
