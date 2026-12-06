// Fallen Sky spell catalog: 76 Universal skills in 11 schools (owner request 2026-12-04, inspired by
// Fable and Skyrim). Identity (school, tier, starter) comes from base44/shared/magicArcana.mjs; this
// file adds the registry fields every skill has (skillRegistry.jsx schema), the text, the effects the
// in-world spell runtime applies and the VFX recipe the 3D viewer and the world play.
//
// Damage is a percentage of the hero's damage per hit (scaling.damage_pct, raised by skill mastery
// like every registry skill), then multiplied by the spell's rank and the school's perks. The eleven
// AetherForge skills keep their authored fixed damage (aetherforgeUniversalCatalog.mjs).
// All values are balance proposals for owner review (docs/game3d/magic/README.md §Balance).
import { MAGIC_SPELL_INDEX, MAGIC_SCHOOLS, magicSpellIdentity } from '../../../../../base44/shared/magicArcana.mjs';
import { getAetherforgeSkill } from '../aetherforge/aetherforgeUniversalCatalog.mjs';

const T = Object.freeze({ ATTACK: 'ACTIVE_ATTACK', BUFF: 'ACTIVE_BUFF', PASSIVE: 'PASSIVE' });
const C = Object.freeze({
  SELF: 'self_cast', SINGLE: 'single_hit', MULTI: 'multi_hit_sequential',
  BARRAGE: 'ranged_barrage', PASSIVE: 'passive_tick',
});
// Base resource cost by tier, before school level and perks (magicSpellMath.mjs).
const WILL_COST = Object.freeze({ novice: 8, apprentice: 14, adept: 22, expert: 32, master: 46 });
const STAMINA_COST = Object.freeze({ novice: 16, apprentice: 22, adept: 28, expert: 34, master: 42 });
const SCHOOL_BY_ID = new Map(MAGIC_SCHOOLS.map(s => [s.id, s]));

/** Every ranged spell reaches as far as the bow (BowCameraAim BOW_PVE_RANGE, 40 m): owner 2026-12-05, "make sure each
 *  skill if it is range can be cast and aimed at the target … doesn't go far enough". Cones, dashes and the drain keep
 *  their short reach. A balance proposal like the rest of this file. */
export const MAGIC_RANGED_REACH = 40;

const KIND_TYPE = Object.freeze({ attack: T.ATTACK, support: T.BUFF, summon: T.BUFF, channel: T.ATTACK, passive: T.PASSIVE });

function spell(id, name, icon, def) {
  const identity = magicSpellIdentity(id);
  if (!identity) throw new Error(`[magicSpellCatalog] ${id} is not in MAGIC_SPELL_INDEX`);
  const school = SCHOOL_BY_ID.get(identity.school);
  const kind = def.kind || 'attack';
  const hits = def.hits ?? (kind === 'attack' ? 1 : 0);
  const resource = def.resource || school.resource;
  const baseCost = kind === 'passive' ? 0
    : Math.round((resource === 'stamina' ? STAMINA_COST : WILL_COST)[identity.tier] * (def.costScale ?? 1));
  const castType = kind === 'passive' ? C.PASSIVE
    : kind === 'attack' || kind === 'channel' ? (hits > 1 ? (def.barrage ? C.BARRAGE : C.MULTI) : C.SINGLE)
      : C.SELF;
  const scaling = def.scaling || (def.damagePct ? { damage_pct: { min: def.damagePct[0], max: def.damagePct[1] } } : {});
  return Object.freeze({
    skill_id: id,
    skill_name: name,
    skill_type: KIND_TYPE[kind],
    weapon_type: null,
    cast_type: castType,
    hit_count: hits,
    hit_delay: def.hitDelay ?? (hits > 1 ? 0.18 : 0),
    cooldown: kind === 'passive' ? 0 : def.cooldown,
    duration: def.duration ?? 0,
    max_level: 30,
    scaling: Object.freeze(scaling),
    icon,
    description: def.text,
    animation_ref: kind === 'passive' ? undefined : 'magic_cast',
    vfx_ref: 'magic:' + def.vfx.recipe,
    critical_allowed: kind === 'attack' || kind === 'channel',
    magic: Object.freeze({
      school: identity.school,
      tier: identity.tier,
      starter: identity.starter,
      kind,
      resource,
      cost: baseCost,
      hpCostPct: def.hpCostPct || 0,
      target: def.target || (kind === 'attack' ? 'single' : 'self'),
      range: def.range ?? (kind === 'attack' ? 26 : 0),
      radius: def.radius ?? 0,
      element: def.element || 'arcane',
      dot: def.dot ? Object.freeze(def.dot) : null,
      heal: def.heal ? Object.freeze(def.heal) : null,
      shield: def.shield ? Object.freeze(def.shield) : null,
      aura: def.aura ? Object.freeze(def.aura) : null,
      lifestealPct: def.lifestealPct || 0,
      chain: def.chain || 0,
      pierce: !!def.pierce,
      control: def.control || null,
      summon: def.summon ? Object.freeze(def.summon) : null,
      fixed: def.fixed ? Object.freeze(def.fixed) : null,
      requiresSummon: def.requiresSummon || null,
      channel: def.channel ? Object.freeze(def.channel) : null,
      passive: def.passive ? Object.freeze(def.passive) : null,
      ranks: Object.freeze({ 3: Object.freeze(def.r3), 5: Object.freeze(def.r5) }),
      flavor: def.flavor || '',
      vfx: Object.freeze({ ...def.vfx }),
    }),
  });
}

// AetherForge fixed damage, read from the intake catalog so the authored numbers stay single-sourced.
function forged(id) {
  const af = getAetherforgeSkill(id);
  if (!af) throw new Error(`[magicSpellCatalog] AetherForge skill ${id} missing`);
  return af;
}

export const MAGIC_SPELLS = Object.freeze([
  // ═══ PYROMANCY ═══════════════════════════════════════════════════════════
  spell('magic_fire_flames', 'Flames', '🔥', {
    text: 'A roaring stream of fire pours from your palm, scorching every foe in a short cone.',
    flavor: 'The first spell every mage of the Falling Sky learns, and the last they forget.',
    hits: 5, hitDelay: 0.22, damagePct: [0.3, 0.46], cooldown: 3, target: 'cone', range: 9, radius: 3.2,
    element: 'fire', dot: { pct: 0.08, ticks: 3, interval: 1 },
    r3: { text: 'Targets keep burning for 3 seconds.', dotPct: 60 },
    r5: { text: 'The cone is 40% wider and longer.', radiusPct: 40 },
    vfx: { recipe: 'stream', element: 'fire' },
  }),
  spell('magic_fire_firebolt', 'Firebolt', '☄️', {
    text: 'Hurls a spinning bolt of flame that bursts on impact and sets the target ablaze.',
    damagePct: [1.25, 1.85], cooldown: 3.5, range: MAGIC_RANGED_REACH, element: 'fire', dot: { pct: 0.1, ticks: 2, interval: 1 },
    r3: { text: 'The bolt pierces through its first target.', pierce: true },
    r5: { text: 'A second bolt follows a heartbeat later.', extraHits: 1 },
    vfx: { recipe: 'bolt', element: 'fire', size: 0.55 },
  }),
  spell('magic_fire_flame_cloak', 'Flame Cloak', '🧥', {
    kind: 'support', text: 'Wreathes you in living fire for 30 seconds. Enemies that come close are burned every second.',
    cooldown: 40, duration: 30, element: 'fire', radius: 3.5,
    aura: { pct: 0.22, interval: 1 }, shield: { pctMaxHp: 0.06 },
    r3: { text: 'The cloak also absorbs damage equal to 10% of your health.', shieldPct: 70 },
    r5: { text: 'Burn radius +50%.', radiusPct: 50 },
    vfx: { recipe: 'aura', element: 'fire', style: 'cloak' },
  }),
  spell('magic_fire_fireball', 'Fireball', '🔴', {
    text: 'A blazing sphere that explodes on contact, engulfing everything nearby in flame.',
    flavor: 'Fable\'s favourite answer to a crowd.',
    damagePct: [1.9, 2.8], cooldown: 9, range: MAGIC_RANGED_REACH, radius: 4.5, target: 'area', element: 'fire',
    dot: { pct: 0.12, ticks: 3, interval: 1 },
    r3: { text: 'Explosion radius +30%.', radiusPct: 30 },
    r5: { text: 'Splits into three fireballs that strike side by side.', extraHits: 2 },
    vfx: { recipe: 'orb', element: 'fire', size: 1.1 },
  }),
  spell('magic_fire_fire_rune', 'Fire Rune', '🔶', {
    text: 'Inscribes a burning sigil under the target. A moment later it erupts in a pillar of fire.',
    damagePct: [2.2, 3.2], cooldown: 12, range: MAGIC_RANGED_REACH, radius: 4.2, target: 'area', element: 'fire',
    r3: { text: 'The pillar burns for 3 more seconds.', dotPct: 80 },
    r5: { text: 'The rune erupts twice.', extraHits: 1 },
    vfx: { recipe: 'rune', element: 'fire' },
  }),
  spell('magic_fire_inferno', 'Inferno', '🌋', {
    text: 'A ring of fire bursts outward from you, hurling flame at every enemy around.',
    damagePct: [2.6, 3.8], cooldown: 22, target: 'nova', radius: 9, range: 0, element: 'fire',
    dot: { pct: 0.15, ticks: 3, interval: 1 },
    r3: { text: 'A second, wider ring follows.', extraHits: 1 },
    r5: { text: 'Ring radius +35%.', radiusPct: 35 },
    vfx: { recipe: 'nova', element: 'fire' },
  }),
  spell('magic_fire_falling_star', 'Falling Star', '🌠', {
    text: 'Tears a burning star out of the sky. It crashes onto the target and flattens everything around it.',
    flavor: 'When the sky fell, some learned to call it down again.',
    damagePct: [3.6, 5.2], cooldown: 40, range: MAGIC_RANGED_REACH, radius: 7, target: 'area', element: 'fire',
    dot: { pct: 0.18, ticks: 4, interval: 1 },
    r3: { text: 'The crater burns for 4 more seconds.', dotPct: 80 },
    r5: { text: 'Two smaller stars follow the first.', extraHits: 2 },
    vfx: { recipe: 'meteor', element: 'fire' },
  }),

  // ═══ CRYOMANCY ═══════════════════════════════════════════════════════════
  spell('magic_frost_frostbite', 'Frostbite', '❄️', {
    text: 'A biting gale of frost that numbs and chills everything in a short cone.',
    hits: 5, hitDelay: 0.22, damagePct: [0.28, 0.42], cooldown: 3, target: 'cone', range: 9, radius: 3.2,
    element: 'frost', control: 'slow',
    r3: { text: 'Chilled foes take 15% more frost damage.', powerPct: 15 },
    r5: { text: 'The cone is 40% wider and longer.', radiusPct: 40 },
    vfx: { recipe: 'stream', element: 'frost' },
  }),
  spell('magic_frost_ice_spike', 'Ice Spike', '🧊', {
    text: 'Launches a needle of ice that impales the target and slows it.',
    damagePct: [1.55, 2.3], cooldown: 5, range: MAGIC_RANGED_REACH, element: 'frost', control: 'slow',
    r3: { text: 'Pierces through its first target.', pierce: true },
    r5: { text: 'Fires three spikes in a fan.', extraHits: 2 },
    vfx: { recipe: 'bolt', element: 'frost', size: 0.5, shape: 'spike' },
  }),
  spell('magic_frost_frost_cloak', 'Frost Cloak', '🌨️', {
    kind: 'support', text: 'A whirling cloak of ice for 30 seconds: nearby enemies are frozen and slowed, and the ice absorbs blows.',
    cooldown: 40, duration: 30, element: 'frost', radius: 3.5, control: 'slow',
    aura: { pct: 0.18, interval: 1 }, shield: { pctMaxHp: 0.1 },
    r3: { text: 'The ice absorbs 70% more damage.', shieldPct: 70 },
    r5: { text: 'Chill radius +50%.', radiusPct: 50 },
    vfx: { recipe: 'aura', element: 'frost', style: 'cloak' },
  }),
  spell('magic_frost_frost_nova', 'Frost Nova', '💠', {
    text: 'Releases a shockwave of ice that freezes enemies around you solid for a moment.',
    damagePct: [1.9, 2.75], cooldown: 14, target: 'nova', radius: 7, range: 0, element: 'frost', control: 'freeze',
    r3: { text: 'Nova radius +30%.', radiusPct: 30 },
    r5: { text: 'Shattering ice strikes again a second later.', extraHits: 1 },
    vfx: { recipe: 'nova', element: 'frost' },
  }),
  spell('magic_frost_glacial_lance', 'Glacial Lance', '🗡️', {
    text: 'Summons a towering spear of glacier ice and drives it through every enemy in a line.',
    damagePct: [2.9, 4.1], cooldown: 18, range: MAGIC_RANGED_REACH, target: 'line', element: 'frost', pierce: true, control: 'slow',
    r3: { text: 'Shards burst from the lance on impact.', radiusPct: 40 },
    r5: { text: 'A second lance follows.', extraHits: 1 },
    vfx: { recipe: 'lance', element: 'frost' },
  }),
  spell('magic_frost_blizzard', 'Blizzard', '🌀', {
    text: 'Calls down a howling storm of ice shards on an area for six seconds, battering every foe inside.',
    hits: 8, hitDelay: 0.75, damagePct: [0.62, 0.9], cooldown: 40, range: MAGIC_RANGED_REACH, radius: 9, target: 'area',
    element: 'frost', control: 'slow', barrage: true, duration: 6,
    r3: { text: 'The storm is 30% wider.', radiusPct: 30 },
    r5: { text: 'Two more volleys of shards.', extraHits: 2 },
    vfx: { recipe: 'storm', element: 'frost' },
  }),

  // ═══ STORMCALLING ════════════════════════════════════════════════════════
  spell('magic_storm_sparks', 'Sparks', '✨', {
    text: 'A crackling stream of lightning arcs from your fingertips into the nearest foes.',
    hits: 5, hitDelay: 0.2, damagePct: [0.3, 0.45], cooldown: 3, target: 'cone', range: 10, radius: 2.6, element: 'shock',
    r3: { text: 'Each arc jumps to one more enemy.', extraChain: 1 },
    r5: { text: 'Range +40%.', radiusPct: 40 },
    vfx: { recipe: 'stream', element: 'shock' },
  }),
  spell('magic_storm_lightning_bolt', 'Lightning Bolt', '⚡', {
    text: 'An instant bolt of lightning strikes the target before it can move.',
    damagePct: [1.6, 2.4], cooldown: 5, range: MAGIC_RANGED_REACH, element: 'shock',
    r3: { text: 'The bolt splits to a second target.', extraChain: 1 },
    r5: { text: 'A thunderclap stuns briefly and hits 25% harder.', powerPct: 25 },
    vfx: { recipe: 'lightning', element: 'shock' },
  }),
  spell('magic_storm_chain_lightning', 'Chain Lightning', '🌩️', {
    text: 'A bolt that leaps from enemy to enemy, losing a little strength with every jump.',
    damagePct: [1.75, 2.6], cooldown: 10, range: MAGIC_RANGED_REACH, target: 'chain', chain: 4, element: 'shock',
    r3: { text: 'Jumps to two more enemies.', extraChain: 2 },
    r5: { text: 'No strength is lost between jumps.', powerPct: 20 },
    vfx: { recipe: 'chain', element: 'shock' },
  }),
  spell('magic_storm_ball_lightning', 'Ball Lightning', '🔮', {
    text: 'A slow orb of living lightning drifts forward, zapping every enemy it passes before bursting.',
    hits: 5, hitDelay: 0.4, damagePct: [0.62, 0.92], cooldown: 12, range: MAGIC_RANGED_REACH, radius: 4, target: 'area',
    element: 'shock', barrage: true,
    r3: { text: 'Zaps two more times.', extraHits: 2 },
    r5: { text: 'Burst radius +40%.', radiusPct: 40 },
    vfx: { recipe: 'orb', element: 'shock', size: 0.9, drift: true },
  }),
  spell('magic_storm_storm_cloak', 'Storm Cloak', '🌪️', {
    kind: 'support', text: 'Lightning dances around you for 30 seconds, striking enemies that come close and absorbing blows.',
    cooldown: 45, duration: 30, element: 'shock', radius: 4, aura: { pct: 0.28, interval: 0.8 }, shield: { pctMaxHp: 0.08 },
    r3: { text: 'Strikes leap to a second enemy.', extraChain: 1 },
    r5: { text: 'Strike radius +50%.', radiusPct: 50 },
    vfx: { recipe: 'aura', element: 'shock', style: 'cloak' },
  }),
  spell('magic_storm_thunderstorm', 'Thunderstorm', '⛈️', {
    text: 'Gathers a black storm above the battlefield and hammers it with lightning strikes.',
    hits: 6, hitDelay: 0.55, damagePct: [1.05, 1.5], cooldown: 42, range: MAGIC_RANGED_REACH, radius: 10, target: 'area',
    element: 'shock', barrage: true, duration: 4,
    r3: { text: 'Two more strikes.', extraHits: 2 },
    r5: { text: 'Storm radius +35%.', radiusPct: 35 },
    vfx: { recipe: 'storm', element: 'shock' },
  }),

  // ═══ RESTORATION ═════════════════════════════════════════════════════════
  spell('magic_resto_healing', 'Healing', '💚', {
    kind: 'support', text: 'Warm golden light closes your wounds, restoring a portion of your health.',
    cooldown: 8, element: 'holy', heal: { pctMaxHp: 0.18, maxPctMaxHp: 0.3 },
    scaling: { heal_pct_max_hp: { min: 0.18, max: 0.3 } },
    r3: { text: 'Also restores health over 5 seconds.', hot: { pctMaxHp: 0.08, seconds: 5 } },
    r5: { text: 'Heals 20% more.', healPct: 20 },
    vfx: { recipe: 'heal', element: 'holy' },
  }),
  spell('magic_resto_ward', 'Ward', '🛡️', {
    kind: 'support', text: 'A shimmering dome of light that absorbs incoming damage for 8 seconds.',
    cooldown: 16, duration: 8, element: 'holy', shield: { pctMaxHp: 0.12, maxPctMaxHp: 0.22 },
    scaling: { shield_pct_max_hp: { min: 0.12, max: 0.22 } },
    r3: { text: 'Lasts 4 seconds longer.', durationPct: 50 },
    r5: { text: 'Absorbs 40% more.', shieldPct: 40 },
    vfx: { recipe: 'aura', element: 'holy', style: 'ward' },
  }),
  spell('magic_resto_sun_lance', 'Sun Lance', '🌞', {
    text: 'A spear of pure sunlight that sears the target. Shadows and the undead burn twice as hard.',
    damagePct: [1.5, 2.2], cooldown: 6, range: MAGIC_RANGED_REACH, element: 'holy', target: 'line', pierce: true,
    r3: { text: 'Heals you for 15% of the damage dealt.', lifestealPct: 15 },
    r5: { text: 'Hits 25% harder.', powerPct: 25 },
    vfx: { recipe: 'beam', element: 'holy' },
  }),
  spell('magic_resto_recovery', 'Recovery', '🌿', {
    kind: 'passive', text: 'Passive. While equipped, Restoration spells cost less and every heal you cast is stronger.',
    passive: { school: 'restoration', costPct: -15, healPct: 15 },
    r3: { text: 'Costs 25% less, heals 25% more.', passiveScale: 1.65 },
    r5: { text: 'Costs 35% less, heals 35% more.', passiveScale: 2.3 },
    vfx: { recipe: 'passive', element: 'holy' },
  }),
  spell('magic_resto_dawn_aura', 'Aura of Dawn', '🌅', {
    kind: 'support', text: 'For 20 seconds a halo of dawnlight heals you every second and burns nearby enemies.',
    cooldown: 35, duration: 20, element: 'holy', radius: 5, aura: { pct: 0.2, interval: 1 },
    heal: { hot: true, pctMaxHp: 0.025, interval: 1, maxPctMaxHp: 0.035 },
    r3: { text: 'Heals 40% more each second.', healPct: 40 },
    r5: { text: 'Radius +50%.', radiusPct: 50 },
    vfx: { recipe: 'aura', element: 'holy', style: 'halo' },
  }),
  spell('magic_resto_grand_healing', 'Grand Healing', '💛', {
    kind: 'support', text: 'A column of light that restores a great deal of health at once, then keeps healing for 6 seconds.',
    cooldown: 30, element: 'holy', heal: { pctMaxHp: 0.4, maxPctMaxHp: 0.6 },
    scaling: { heal_pct_max_hp: { min: 0.4, max: 0.6 } },
    r3: { text: 'Heals 15% of your health over 6 seconds.', hot: { pctMaxHp: 0.15, seconds: 6 } },
    r5: { text: 'Grants a ward of 15% of your health.', shieldPct: 100, grantShield: 0.15 },
    vfx: { recipe: 'heal', element: 'holy', grand: true },
  }),
  spell('magic_resto_sanctuary', 'Sanctuary', '⛪', {
    kind: 'support', text: 'Consecrates the ground for 12 seconds. You heal inside the circle while enemies in it burn in holy fire.',
    cooldown: 60, duration: 12, element: 'holy', radius: 7, aura: { pct: 0.35, interval: 1 },
    heal: { hot: true, pctMaxHp: 0.04, interval: 1, maxPctMaxHp: 0.055 },
    r3: { text: 'Circle radius +30%.', radiusPct: 30 },
    r5: { text: 'Lasts 50% longer.', durationPct: 50 },
    vfx: { recipe: 'sanctuary', element: 'holy' },
  }),

  // ═══ ALTERATION ══════════════════════════════════════════════════════════
  spell('magic_alt_barkskin', 'Barkskin', '🌳', {
    kind: 'support', text: 'Your skin hardens like old oak for 60 seconds, absorbing damage.',
    cooldown: 30, duration: 60, element: 'nature', shield: { pctMaxHp: 0.1, maxPctMaxHp: 0.18 },
    scaling: { shield_pct_max_hp: { min: 0.1, max: 0.18 } },
    r3: { text: 'Absorbs 40% more.', shieldPct: 40 },
    r5: { text: 'Also mends 1% of your health each second.', hot: { pctMaxHp: 0.6, seconds: 60 } },
    vfx: { recipe: 'aura', element: 'nature', style: 'flesh' },
  }),
  spell('magic_alt_pulse_of_life', 'Pulse of Life', '💓', {
    kind: 'support', text: 'Sends out a pulse that reveals every living creature within 45 meters for 20 seconds.',
    cooldown: 20, duration: 20, element: 'nature', radius: 45,
    r3: { text: 'Lasts 50% longer.', durationPct: 50 },
    r5: { text: 'Reveals hidden enemies and doubles the range.', radiusPct: 100 },
    vfx: { recipe: 'pulse', element: 'nature' },
  }),
  spell('magic_alt_mending_flesh', 'Mending Flesh', '🩹', {
    kind: 'support', text: 'Alters your own body to knit itself back together, restoring health over 10 seconds while your skin toughens.',
    flavor: 'Alteration does not ask the body to heal. It tells it.',
    cooldown: 20, duration: 10, element: 'nature', heal: { hot: true, pctMaxHp: 0.03, interval: 1, maxPctMaxHp: 0.048 },
    shield: { pctMaxHp: 0.05 },
    r3: { text: 'Heals 30% more each second.', healPct: 30 },
    r5: { text: 'Heals 50% more, and the toughened skin absorbs twice as much.', healPct: 50, shieldPct: 100 },
    vfx: { recipe: 'heal', element: 'nature', hot: true },
  }),
  spell('magic_alt_stoneskin', 'Stoneskin', '🪨', {
    kind: 'support', text: 'Your skin becomes living stone for 60 seconds, absorbing a heavy amount of damage.',
    cooldown: 40, duration: 60, element: 'nature', shield: { pctMaxHp: 0.18, maxPctMaxHp: 0.3 },
    scaling: { shield_pct_max_hp: { min: 0.18, max: 0.3 } },
    r3: { text: 'Absorbs 40% more.', shieldPct: 40 },
    r5: { text: 'Lasts until it breaks, up to 2 minutes.', durationPct: 100 },
    vfx: { recipe: 'aura', element: 'earth', style: 'flesh' },
  }),
  spell('magic_alt_telekinesis', 'Telekinetic Barrage', '🪐', {
    text: 'Rips three stones from the ground and hurls them at the target one after another.',
    hits: 3, hitDelay: 0.3, damagePct: [0.85, 1.25], cooldown: 9, range: MAGIC_RANGED_REACH, element: 'earth', barrage: true,
    r3: { text: 'Hurls five stones.', extraHits: 2 },
    r5: { text: 'Stones shatter in a small blast.', radiusPct: 100, radius: 2.5 },
    vfx: { recipe: 'telekinesis', element: 'earth' },
  }),
  spell('magic_alt_paralyze', 'Paralyze', '⛓️', {
    text: 'Binds the target in chains of force, crushing it and holding it still.',
    damagePct: [1.8, 2.6], cooldown: 25, range: MAGIC_RANGED_REACH, element: 'arcane', control: 'paralyze', duration: 3,
    r3: { text: 'Paralysis lasts 50% longer.', durationPct: 50 },
    r5: { text: 'Chains also bind enemies close to the target.', radius: 4, radiusPct: 100 },
    vfx: { recipe: 'control', element: 'arcane', style: 'chains' },
  }),
  spell('magic_alt_adamant_hide', 'Adamant Hide', '💎', {
    kind: 'support', text: 'For 12 seconds your body turns to adamant crystal, absorbing an enormous amount of damage.',
    cooldown: 90, duration: 12, element: 'arcane', shield: { pctMaxHp: 0.45, maxPctMaxHp: 0.7 },
    scaling: { shield_pct_max_hp: { min: 0.45, max: 0.7 } },
    r3: { text: 'Lasts 50% longer.', durationPct: 50 },
    r5: { text: 'Absorbs 30% more.', shieldPct: 30 },
    vfx: { recipe: 'aura', element: 'arcane', style: 'crystal' },
  }),

  // ═══ CONJURATION ═════════════════════════════════════════════════════════
  spell('magic_conj_bound_blade', 'Bound Blade', '🗡️', {
    text: 'Conjures a spectral blade that flies at the target and slashes it three times.',
    hits: 3, hitDelay: 0.25, damagePct: [0.62, 0.92], cooldown: 6, range: MAGIC_RANGED_REACH, element: 'arcane',
    r3: { text: 'Two blades.', extraHits: 3 },
    r5: { text: 'Blades hit 25% harder.', powerPct: 25 },
    vfx: { recipe: 'bound', element: 'arcane', style: 'blade' },
  }),
  spell('magic_conj_familiar', 'Spirit Familiar', '🦊', {
    kind: 'summon', text: 'Calls a spectral fox for 40 seconds. It darts at your enemies and bites the nearest one.',
    cooldown: 45, duration: 40, element: 'arcane',
    summon: { kind: 'fox', seconds: 40, every: 1.6, pct: 0.45, range: 12 },
    r3: { text: 'Bites 30% harder.', powerPct: 30 },
    r5: { text: 'Lasts 50% longer.', summonDurationPct: 50 },
    vfx: { recipe: 'summon', element: 'arcane', creature: 'fox' },
  }),
  spell('magic_conj_soul_snare', 'Soul Snare', '👻', {
    text: 'Marks the target\'s soul. If it dies within 20 seconds, its soul restores your Will.',
    damagePct: [0.9, 1.3], cooldown: 12, range: MAGIC_RANGED_REACH, element: 'soul', duration: 20,
    r3: { text: 'The snare hits 40% harder.', powerPct: 40 },
    r5: { text: 'Snares every enemy near the target.', radius: 4, radiusPct: 100 },
    vfx: { recipe: 'soul', element: 'soul' },
  }),
  spell('magic_conj_bound_volley', 'Spectral Volley', '🏹', {
    text: 'A spectral bow appears in your hands for an instant and looses a volley of three ghostly arrows.',
    hits: 3, hitDelay: 0.16, damagePct: [0.75, 1.1], cooldown: 7, range: MAGIC_RANGED_REACH, element: 'arcane', barrage: true,
    r3: { text: 'Five arrows.', extraHits: 2 },
    r5: { text: 'Arrows pierce.', pierce: true },
    vfx: { recipe: 'bound', element: 'arcane', style: 'bow' },
  }),
  spell('magic_conj_ember_sentinel', 'Ember Sentinel', '🔥', {
    kind: 'summon', text: 'Summons a living elemental of fire for 45 seconds that hurls firebolts at your enemies.',
    cooldown: 60, duration: 45, element: 'fire',
    summon: { kind: 'sentinel', seconds: 45, every: 2, pct: 0.75, range: 18 },
    r3: { text: 'Its firebolts explode in a small area.', radius: 2.5, radiusPct: 100 },
    r5: { text: 'Lasts 50% longer.', summonDurationPct: 50 },
    vfx: { recipe: 'summon', element: 'fire', creature: 'sentinel' },
  }),
  spell('magic_conj_frost_golem', 'Frost Golem', '🧊', {
    kind: 'summon', text: 'Raises a hulking golem of glacier ice for 50 seconds. It slams the ground, shattering nearby enemies.',
    cooldown: 75, duration: 50, element: 'frost',
    summon: { kind: 'golem', seconds: 50, every: 2.6, pct: 1.1, range: 6, radius: 4 },
    r3: { text: 'Slams 30% harder.', powerPct: 30 },
    r5: { text: 'Lasts 50% longer.', summonDurationPct: 50 },
    vfx: { recipe: 'summon', element: 'frost', creature: 'golem' },
  }),
  spell('magic_conj_storm_colossus', 'Storm Colossus', '🌩️', {
    kind: 'summon', text: 'A colossal spirit of the storm descends for 60 seconds and calls lightning on everything near you.',
    cooldown: 120, duration: 60, element: 'shock',
    summon: { kind: 'colossus', seconds: 60, every: 2.2, pct: 1.3, range: 20, chain: 2 },
    r3: { text: 'Lightning jumps to two more enemies.', extraChain: 2 },
    r5: { text: 'Lasts 50% longer.', summonDurationPct: 50 },
    vfx: { recipe: 'summon', element: 'shock', creature: 'colossus' },
  }),

  // ═══ ILLUSION ════════════════════════════════════════════════════════════
  spell('magic_ill_dazzle', 'Dazzle', '🌟', {
    text: 'A blinding burst of prismatic light right in front of you, stinging and disorienting enemies.',
    damagePct: [0.9, 1.3], cooldown: 8, target: 'cone', range: 7, radius: 4, element: 'illusion', control: 'stun', duration: 1,
    r3: { text: 'Cone 30% wider.', radiusPct: 30 },
    r5: { text: 'Blinds for twice as long.', durationPct: 100 },
    vfx: { recipe: 'control', element: 'illusion', style: 'flash' },
  }),
  spell('magic_ill_dread', 'Dread', '💀', {
    text: 'Fills the minds of nearby enemies with terror, wounding them and driving them back.',
    damagePct: [1.1, 1.6], cooldown: 14, target: 'nova', radius: 6, range: 0, element: 'illusion', control: 'fear', duration: 5,
    r3: { text: 'Radius +30%.', radiusPct: 30 },
    r5: { text: 'Terror lasts 50% longer.', durationPct: 50 },
    vfx: { recipe: 'control', element: 'illusion', style: 'dread' },
  }),
  spell('magic_ill_pacify', 'Pacify', '🕊️', {
    kind: 'support', text: 'Calms the creatures around you for 10 seconds, so they lose interest in the fight.',
    cooldown: 30, duration: 10, element: 'illusion', radius: 8, control: 'calm',
    r3: { text: 'Radius +30%.', radiusPct: 30 },
    r5: { text: 'Lasts 50% longer.', durationPct: 50 },
    vfx: { recipe: 'control', element: 'illusion', style: 'calm' },
  }),
  spell('magic_ill_mirror_host', 'Mirror Host', '🪞', {
    text: 'Three illusory copies of you dash at the target and shatter in a burst of glass.',
    hits: 3, hitDelay: 0.22, damagePct: [0.8, 1.2], cooldown: 14, range: MAGIC_RANGED_REACH, radius: 3, target: 'area', element: 'illusion',
    r3: { text: 'Five copies.', extraHits: 2 },
    r5: { text: 'Shards hit 30% harder.', powerPct: 30 },
    vfx: { recipe: 'mirror', element: 'illusion' },
  }),
  spell('magic_ill_veil', 'Veil of Shadows', '🌫️', {
    kind: 'support', text: 'You fade from sight for 10 seconds. Your next attack from the veil deals 50% more damage.',
    cooldown: 50, duration: 10, element: 'illusion', control: 'invisible',
    r3: { text: 'Lasts 50% longer.', durationPct: 50 },
    r5: { text: 'Ambush bonus +100%.', ambushPct: 100 },
    vfx: { recipe: 'veil', element: 'illusion' },
  }),
  spell('magic_ill_mind_twist', 'Mind Twist', '🌀', {
    text: 'Shatters the minds of every enemy around the target: they reel, wounded and confused.',
    damagePct: [2.4, 3.5], cooldown: 45, range: MAGIC_RANGED_REACH, radius: 8, target: 'area', element: 'illusion', control: 'confuse', duration: 6,
    r3: { text: 'Radius +30%.', radiusPct: 30 },
    r5: { text: 'Confusion lasts 50% longer and hits 20% harder.', durationPct: 50, powerPct: 20 },
    vfx: { recipe: 'control', element: 'illusion', style: 'twist' },
  }),

  // ═══ HEMOMANCY (VAMPIRISM) ═══════════════════════════════════════════════
  spell('magic_blood_vampiric_drain', 'Vampiric Drain', '🩸', {
    text: 'Tears a stream of life from the target, healing you for part of the damage.',
    flavor: 'The first lesson of the night: take what the living waste.',
    hits: 5, hitDelay: 0.24, damagePct: [0.3, 0.45], cooldown: 4, range: 20, element: 'blood', lifestealPct: 40,
    r3: { text: 'Heals for 60% of the damage.', lifestealPct: 20 },
    r5: { text: 'Range +50% and 25% more damage.', radiusPct: 50, powerPct: 25 },
    vfx: { recipe: 'drain', element: 'blood' },
  }),
  spell('magic_blood_blood_lance', 'Blood Lance', '🩸', {
    text: 'Spends a little of your own blood to forge a crimson lance that pierces through enemies and makes them bleed.',
    damagePct: [1.9, 2.75], cooldown: 6, range: MAGIC_RANGED_REACH, target: 'line', element: 'blood', pierce: true, hpCostPct: 0.04,
    costScale: 0.6, dot: { pct: 0.14, ticks: 3, interval: 1 },
    r3: { text: 'Bleeding lasts 2 seconds longer.', dotPct: 60 },
    r5: { text: 'Costs no blood.', noHpCost: true },
    vfx: { recipe: 'bolt', element: 'blood', size: 0.45, shape: 'lance' },
  }),
  spell('magic_blood_thirst', 'Blood Thirst', '🍷', {
    kind: 'passive', text: 'Passive. While equipped, all of your spells and abilities heal you for 4% of the damage they deal.',
    passive: { lifestealPct: 4 },
    r3: { text: 'Heals for 6% of damage.', passiveScale: 1.5 },
    r5: { text: 'Heals for 9% of damage.', passiveScale: 2.25 },
    vfx: { recipe: 'passive', element: 'blood' },
  }),
  spell('magic_blood_night_swarm', 'Night Swarm', '🦇', {
    text: 'Releases a shrieking swarm of crimson bats that tear at everything in an area, draining life back to you.',
    hits: 6, hitDelay: 0.5, damagePct: [0.48, 0.7], cooldown: 22, range: MAGIC_RANGED_REACH, radius: 5, target: 'area', element: 'blood',
    barrage: true, lifestealPct: 20,
    r3: { text: 'Swarm radius +30%.', radiusPct: 30 },
    r5: { text: 'Two more passes.', extraHits: 2 },
    vfx: { recipe: 'swarm', element: 'blood' },
  }),
  spell('magic_blood_crimson_mist', 'Crimson Mist', '🌫️', {
    kind: 'support', text: 'Your body dissolves into blood-red mist for 4 seconds: nothing can harm you, and you regenerate as you drift.',
    cooldown: 75, duration: 4, element: 'blood', shield: { pctMaxHp: 3 }, heal: { hot: true, pctMaxHp: 0.04, interval: 0.5 },
    r3: { text: 'Lasts 50% longer.', durationPct: 50 },
    r5: { text: 'Enemies you drift through are drained.', radius: 3, aura: { pct: 0.3, interval: 0.5 } },
    vfx: { recipe: 'aura', element: 'blood', style: 'mist' },
  }),
  spell('magic_blood_sanguine_feast', 'Sanguine Feast', '🍷', {
    text: 'Rips the life out of every enemy around you at once and pours it into your veins.',
    damagePct: [2.4, 3.5], cooldown: 50, target: 'nova', radius: 9, range: 0, element: 'blood', lifestealPct: 35,
    r3: { text: 'Radius +30%.', radiusPct: 30 },
    r5: { text: 'Heals for 50% of the damage.', lifestealPct: 15 },
    vfx: { recipe: 'drain', element: 'blood', style: 'feast' },
  }),

  // ═══ STRENGTH (MARTIAL) ══════════════════════════════════════════════════
  spell('magic_str_war_cry', 'War Cry', '📯', {
    text: 'A thunderous shout that staggers nearby enemies and steels your nerves.',
    damagePct: [0.8, 1.2], cooldown: 15, target: 'nova', radius: 6, range: 0, element: 'physical', control: 'stagger',
    shield: { pctMaxHp: 0.06 },
    r3: { text: 'Radius +30%.', radiusPct: 30 },
    r5: { text: 'Steeling shield absorbs twice as much.', shieldPct: 100 },
    vfx: { recipe: 'slam', element: 'physical', style: 'shout' },
  }),
  spell('magic_str_berserk', 'Berserk', '😤', {
    kind: 'support', text: 'Fly into a rage for 12 seconds: your spells and abilities hit 25% harder and every blow you land heals you a little.',
    cooldown: 45, duration: 12, element: 'physical', passive: { powerPct: 25, lifestealPct: 3 },
    r3: { text: 'Rage lasts 4 seconds longer.', durationPct: 33 },
    r5: { text: 'Power +40% instead of +25%.', passiveScale: 1.6 },
    vfx: { recipe: 'aura', element: 'physical', style: 'berserk' },
  }),
  spell('magic_str_earthshatter', 'Earthshatter', '💥', {
    text: 'Slams the ground so hard it splits, hurling rock at every enemy in front of you.',
    damagePct: [1.9, 2.8], cooldown: 12, target: 'cone', range: 8, radius: 5, element: 'earth', control: 'stagger',
    r3: { text: 'A second shockwave follows.', extraHits: 1 },
    r5: { text: 'Shockwave reaches 40% farther.', radiusPct: 40 },
    vfx: { recipe: 'slam', element: 'earth', style: 'shatter' },
  }),
  spell('magic_str_whirlwind', 'Whirlwind', '🌪️', {
    text: 'Spins in a storm of steel, striking every enemy around you five times.',
    hits: 5, hitDelay: 0.16, damagePct: [0.5, 0.74], cooldown: 12, target: 'nova', radius: 4.2, range: 0, element: 'physical',
    r3: { text: 'Two more spins.', extraHits: 2 },
    r5: { text: 'Radius +30%.', radiusPct: 30 },
    vfx: { recipe: 'flurry', element: 'physical', style: 'whirl' },
  }),
  spell('magic_str_iron_will', 'Iron Will', '🔰', {
    kind: 'support', text: 'Clenches your whole body like iron for 10 seconds, absorbing a large share of incoming damage.',
    flavor: 'In Fable they called it a physical shield. Here it is simply refusing to fall.',
    cooldown: 50, duration: 10, element: 'physical', shield: { pctMaxHp: 0.25, maxPctMaxHp: 0.4 },
    scaling: { shield_pct_max_hp: { min: 0.25, max: 0.4 } },
    r3: { text: 'Lasts 50% longer.', durationPct: 50 },
    r5: { text: 'Absorbs 30% more.', shieldPct: 30 },
    vfx: { recipe: 'aura', element: 'physical', style: 'iron' },
  }),
  spell('magic_str_titans_fall', 'Titan\'s Fall', '⛰️', {
    text: 'Leaps high and comes crashing down like a falling mountain, crushing everything in a wide circle.',
    damagePct: [3.3, 4.8], cooldown: 35, range: 14, radius: 7, target: 'area', element: 'earth', control: 'stagger',
    r3: { text: 'Radius +30%.', radiusPct: 30 },
    r5: { text: 'Aftershocks strike twice more.', extraHits: 2 },
    vfx: { recipe: 'slam', element: 'earth', style: 'titan' },
  }),

  // ═══ SWIFTNESS (SKILL) ═══════════════════════════════════════════════════
  spell('magic_skill_shadow_step', 'Shadow Step', '👣', {
    text: 'Vanishes and reappears up to 8 meters ahead in a blur, cutting through anything in the path.',
    damagePct: [0.9, 1.3], cooldown: 6, target: 'line', range: 8, element: 'shadow', pierce: true,
    r3: { text: 'Leaves a decoy that absorbs the next blow.', grantShield: 0.08 },
    r5: { text: 'Step 50% farther.', radiusPct: 50 },
    vfx: { recipe: 'dash', element: 'shadow', style: 'step' },
  }),
  spell('magic_skill_shadow_rush', 'Shadow Rush', '💨', {
    text: 'Rushes the target in an instant, as Fable\'s assassins did, and lands a heavy blow on arrival.',
    damagePct: [1.6, 2.35], cooldown: 9, range: 18, element: 'shadow',
    r3: { text: 'Strikes twice on arrival.', extraHits: 1 },
    r5: { text: 'Hits 25% harder.', powerPct: 25 },
    vfx: { recipe: 'dash', element: 'shadow', style: 'rush' },
  }),
  spell('magic_skill_keen_edge', 'Keen Edge', '🎯', {
    kind: 'passive', text: 'Passive. While equipped, your Strength and Swiftness abilities hit 10% harder and cost 10% less stamina.',
    passive: { schools: ['strength', 'skill'], powerPct: 10, costPct: -10 },
    r3: { text: '+15% power, 15% cheaper.', passiveScale: 1.5 },
    r5: { text: '+22% power, 22% cheaper.', passiveScale: 2.2 },
    vfx: { recipe: 'passive', element: 'shadow' },
  }),
  spell('magic_skill_multi_strike', 'Multi-Strike', '⚔️', {
    text: 'A blur of six lightning-fast strikes against the target, too quick for the eye to follow.',
    hits: 6, hitDelay: 0.1, damagePct: [0.4, 0.6], cooldown: 10, range: 6, element: 'physical',
    r3: { text: 'Eight strikes.', extraHits: 2 },
    r5: { text: 'Strikes hit 25% harder.', powerPct: 25 },
    vfx: { recipe: 'flurry', element: 'shadow', style: 'multi' },
  }),
  spell('magic_skill_slow_time', 'Slow Time', '⏳', {
    kind: 'support', text: 'Bends time around you for 6 seconds: everything nearby crawls while you move freely.',
    resource: 'will', cooldown: 60, duration: 6, element: 'time', radius: 14, control: 'slow_time',
    r3: { text: 'Lasts 50% longer.', durationPct: 50 },
    r5: { text: 'Radius +40%.', radiusPct: 40 },
    vfx: { recipe: 'time', element: 'time' },
  }),
  spell('magic_skill_tempest_dance', 'Tempest Dance', '🌬️', {
    text: 'Flickers between up to six nearby enemies, striking each one before reappearing where you started.',
    hits: 6, hitDelay: 0.14, damagePct: [1.0, 1.45], cooldown: 30, target: 'area', radius: 12, range: 0, element: 'shadow',
    r3: { text: 'Strikes two more enemies.', extraHits: 2 },
    r5: { text: 'Each strike hits 25% harder.', powerPct: 25 },
    vfx: { recipe: 'flurry', element: 'shadow', style: 'tempest' },
  }),

  // ═══ SPIRIT ARTS (AETHERFORGE) ═══════════════════════════════════════════
  spell('aetherforge_speed_blitz', 'Speed Blitz', '⚡', {
    text: 'Draws in the air, then dashes straight through the target to stop behind it. A heartbeat later the delayed slash lands.',
    damagePct: [1.6, 2.3], fixed: { perHit: forged('aetherforge_speed_blitz').damage.perHit, impactSeconds: 0.72 },
    cooldown: 10, range: 18, element: 'ink',
    r3: { text: 'The dash cuts every enemy in its path.', pierce: true },
    r5: { text: 'The delayed slash hits 30% harder.', powerPct: 30 },
    vfx: { recipe: 'dash', element: 'ink', style: 'blitz' },
  }),
  spell('aetherforge_twin_dagger_x_slash', 'Twin Dagger X-Slash', '❌', {
    text: 'Two crescent waves of black ink and crimson fire cross at the target and burst into a blazing X.',
    flavor: 'Spectral daggers; your equipped weapon never changes.',
    damagePct: [1.5, 2.2], fixed: { perHit: forged('aetherforge_twin_dagger_x_slash').damage.perHit, impactSeconds: 0.56 },
    cooldown: 9, range: MAGIC_RANGED_REACH, element: 'crimson',
    r3: { text: 'The X scar burns for 3 seconds.', dot: true, dotPct: 100 },
    r5: { text: 'The waves hit 30% harder.', powerPct: 30 },
    vfx: { recipe: 'xslash', element: 'crimson' },
  }),
  spell('aetherforge_five_seeking_arrows', 'Five Seeking Arrows', '🏹', {
    text: 'Five celestial arrows weave along their own curves and seek out your enemies.',
    flavor: 'A spectral bow; your equipped weapon never changes.',
    hits: 5, hitDelay: 0.11, damagePct: [0.5, 0.74], fixed: { perHit: forged('aetherforge_five_seeking_arrows').damage.perHit },
    cooldown: 10, range: MAGIC_RANGED_REACH, radius: 12, target: 'area', element: 'ink', barrage: true,
    r3: { text: 'Seven arrows.', extraHits: 2 },
    r5: { text: 'Arrows hit 25% harder.', powerPct: 25 },
    vfx: { recipe: 'arrows', element: 'ink' },
  }),
  spell('aetherforge_wolf_ranged_slash', 'Wolf Ranged Slash', '🐺', {
    text: 'Commands your Shadow Wolf to loose a crescent of ink and cyan light at the target. Needs a summoned Shadow Wolf.',
    damagePct: [1.0, 1.45], fixed: { perHit: forged('aetherforge_wolf_ranged_slash').damage.perHit },
    cooldown: 4, range: MAGIC_RANGED_REACH, element: 'ink', requiresSummon: 'aetherforge_shadow_wolf_summon',
    r3: { text: 'The crescent pierces.', pierce: true },
    r5: { text: 'Hits 25% harder.', powerPct: 25 },
    vfx: { recipe: 'wolf_slash', element: 'ink' },
  }),
  spell('aetherforge_magical_swords', 'Magical Swords', '🗡️', {
    text: 'Fourteen arcane portals open in a halo behind you. Their swords lock on and fire in a rapid staggered salvo.',
    hits: 14, hitDelay: 0.095, damagePct: [0.22, 0.32], fixed: { perHit: forged('aetherforge_magical_swords').damage.perHit },
    cooldown: 18, range: MAGIC_RANGED_REACH, element: 'ink', barrage: true,
    r3: { text: 'Four more swords.', extraHits: 4 },
    r5: { text: 'Swords hit 25% harder.', powerPct: 25 },
    vfx: { recipe: 'swords', element: 'ink' },
  }),
  spell('aetherforge_charged_giant_arrow', 'Charged Giant Arrow', '🎯', {
    text: 'Charges a colossal arrow of starlight and looses it. It detonates on the target and scorches everything around.',
    damagePct: [2.4, 3.4], fixed: { perHit: forged('aetherforge_charged_giant_arrow').damage.perHit,
      splashPerTarget: forged('aetherforge_charged_giant_arrow').damage.splashPerTarget },
    cooldown: 20, range: MAGIC_RANGED_REACH, radius: 9.5, target: 'area', element: 'ink',
    r3: { text: 'Splash radius +20%.', radiusPct: 20 },
    r5: { text: 'Charges 40% faster and hits 20% harder.', powerPct: 20 },
    vfx: { recipe: 'giant_arrow', element: 'ink' },
  }),
  spell('aetherforge_shadow_wolf_summon', 'Shadow Wolf Summon', '🐺', {
    kind: 'summon', text: 'Weaves a shadow wolf out of magic thread over 2.8 seconds. It flanks you, and its slashes answer your commands.',
    flavor: 'Only one wolf at a time; it never attacks friends.',
    cooldown: 60, duration: 60, element: 'ink',
    summon: { kind: 'wolf', seconds: 60, every: 2.4, pct: 0.55, range: 14, weaveSeconds: 2.8 },
    r3: { text: 'The wolf slashes 30% harder.', powerPct: 30 },
    r5: { text: 'Lasts 50% longer.', summonDurationPct: 50 },
    vfx: { recipe: 'wolf', element: 'ink' },
  }),
  spell('aetherforge_wolf_triple_barrage', 'Wolf Triple Barrage', '🐺', {
    text: 'Your Shadow Wolf fires three crescent slashes in a fan. Needs a summoned Shadow Wolf.',
    hits: 3, hitDelay: 0.16, damagePct: [0.9, 1.3], fixed: { perHit: forged('aetherforge_wolf_triple_barrage').damage.perHit },
    cooldown: 10, range: MAGIC_RANGED_REACH, element: 'ink', requiresSummon: 'aetherforge_shadow_wolf_summon', barrage: true,
    r3: { text: 'Five slashes.', extraHits: 2 },
    r5: { text: 'Hits 25% harder.', powerPct: 25 },
    vfx: { recipe: 'wolf_slash', element: 'ink', count: 3 },
  }),
  spell('aetherforge_sumie_reality_vortex', 'Sumi-e Reality Vortex', '🌀', {
    text: 'A three-layered ink-wash tornado drags the target and debris inward. Reality inverts, then a brush-stroked X severs it.',
    damagePct: [3.4, 4.9], fixed: { perHit: forged('aetherforge_sumie_reality_vortex').damage.perHit, impactSeconds: 3.35 },
    cooldown: 45, range: MAGIC_RANGED_REACH, radius: 6, target: 'area', element: 'ink',
    r3: { text: 'The vortex is 30% wider.', radiusPct: 30 },
    r5: { text: 'The X hits 25% harder.', powerPct: 25 },
    vfx: { recipe: 'vortex', element: 'ink' },
  }),
  spell('aetherforge_spiritual_lightning_dragon', 'Spiritual Lightning Dragon', '🐉', {
    text: 'An eastern spirit dragon pours out of a storm rift, dives along an S-curve and crashes into the target in a lightning shockwave.',
    damagePct: [4.2, 6.0], fixed: { perHit: forged('aetherforge_spiritual_lightning_dragon').damage.perHit, impactSeconds: 2.6 },
    cooldown: 55, range: MAGIC_RANGED_REACH, radius: 7, target: 'area', element: 'shock',
    r3: { text: 'The shockwave is 30% wider.', radiusPct: 30 },
    r5: { text: 'Hits 25% harder.', powerPct: 25 },
    vfx: { recipe: 'dragon', element: 'shock' },
  }),
  spell('aetherforge_aerial_dagger_energy_wolf', 'Aerial Dagger Vortex & Energy Wolf', '🌪️', {
    kind: 'channel', text: 'Hold to channel: ten obsidian daggers orbit you and an energy wolf rises over the vortex. Release to detonate. The longer you hold, the stronger the howl (up to 2.5×).',
    damagePct: [1.7, 2.4], fixed: { perHit: forged('aetherforge_aerial_dagger_energy_wolf').damage.releaseBase },
    cooldown: 40, radius: 10, range: 0, target: 'nova', element: 'ink',
    channel: { holdChargeSeconds: 4.5, ignitionSeconds: 1.4, tickMin: 35, tickMax: 60, tickInterval: 0.44, maxMultiplier: 2.5, maxSeconds: 6 },
    r3: { text: 'Charges 25% faster.', chargePct: 25 },
    r5: { text: 'Release radius +30%.', radiusPct: 30 },
    vfx: { recipe: 'energy_wolf', element: 'ink' },
  }),
  spell('magic_spirit_judgment_cut', 'Omni-Dimensional Judgment Cut', '✖️', {
    text: 'Two dozen razor-thin cuts of ink, cobalt light and crimson lightning slice through one point in space from every angle.',
    flavor: 'From the owner\'s Judgment Cut spatial-rift preview.',
    hits: 8, hitDelay: 0.08, damagePct: [0.62, 0.9], cooldown: 38, range: MAGIC_RANGED_REACH, radius: 3.5, target: 'area', element: 'ink',
    r3: { text: 'Four more cuts.', extraHits: 4 },
    r5: { text: 'Cuts hit 25% harder.', powerPct: 25 },
    vfx: { recipe: 'judgment', element: 'ink' },
  }),
]);

const SPELL_BY_ID = new Map(MAGIC_SPELLS.map(s => [s.skill_id, s]));
export function getMagicSpell(id) { return SPELL_BY_ID.get(id) || null; }
export function isMagicSkill(skill) { return !!skill?.magic && SPELL_BY_ID.has(skill.skill_id); }
export function magicSpellsBySchool(school) { return MAGIC_SPELLS.filter(s => s.magic.school === school); }

// Catalog and shared index must agree exactly.
{
  const indexIds = Object.keys(MAGIC_SPELL_INDEX);
  if (indexIds.length !== MAGIC_SPELLS.length || indexIds.some(id => !SPELL_BY_ID.has(id))) {
    throw new Error('[magicSpellCatalog] catalog and MAGIC_SPELL_INDEX disagree');
  }
}
