// The equipment codex (owner, 2026-12-05: "add 10 times as much equipment as rarities, common, unique, epic,
// legendary. We also got mythical and chosen as well. Mix it up and add set bonuses or sets and set bonuses according
// to the rarity. And if it's common or unique, then just no set bonus.").
//
// The owner's six rarities, over the engine's ids (owner's answer: "Rename to my six"):
//   common -> Common, uncommon -> Unique, rare and elite -> Epic, legendary -> Legendary, heroic (and the unused
//   mythic) -> Mythical, chosen -> Chosen (the top).
// Ten versions of every piece:
//   - every look of the level 1-155 gear ladder (rarity x band x item type, axeGearTiers.ts): ten named versions;
//   - Mythical gear of each of the 12 item types: ten versions;
//   - the Chosen armor (six slots): ten Chosen sets, the first the original Chosen set (AXE_Set_Chosen);
//   - the extra kinds (wings, trinket, auxiliary relic, costume) of each rarity: ten versions.
// Sets: every Epic, Legendary, Mythical and Chosen version belongs to a set: version n of every item type of one
// rarity and band is set n of that band. A set's bonus grows with its rarity (and band); Common and Unique pieces
// have no set. Pure data, deterministic: the game (drops, pictures, set bonuses) and the server (tier-up) share it.

type Rec = Record<string, any>;

export const AXE_CODEX_VERSION = 'equipment-codex-v1';
export const AXE_CODEX_VARIANTS = 10;

// ---- the owner's six rarities ----------------------------------------------------------------------------------
export const AXE_RARITY_DISPLAY: Record<string, string> = Object.freeze({
  common: 'Common', uncommon: 'Unique', unique: 'Unique', rare: 'Epic', elite: 'Epic', epic: 'Epic',
  legendary: 'Legendary', heroic: 'Mythical', mythic: 'Mythical', mythical: 'Mythical', chosen: 'Chosen',
});
/** The player-facing name of a rarity id (the owner's six). */
export const axeRarityDisplayName = (rarity: unknown): string => {
  const r = String(rarity || '').trim().toLowerCase();
  return AXE_RARITY_DISPLAY[r] || (r ? r[0].toUpperCase() + r.slice(1) : 'Common');
};
/** Rarities whose pieces have sets (Common and Unique never do). */
export const AXE_CODEX_SET_RARITIES = Object.freeze(['rare', 'elite', 'legendary', 'heroic', 'chosen']);

// ---- names -----------------------------------------------------------------------------------------------------
// ten nouns per item type: version n is called by noun n
const TYPE_NOUNS: Record<string, readonly string[]> = Object.freeze({
  sword: ['Blade', 'Saber', 'Longsword', 'Broadsword', 'Falchion', 'Edge', 'Cutlass', 'Claymore', 'Brand', 'Fang'],
  dual_blades: ['Twin Daggers', 'Fangs', 'Stilettos', 'Kris Pair', 'Talons', 'Twin Knives', 'Shivs', 'Sai', 'Claws', 'Rippers'],
  bow: ['Bow', 'Longbow', 'Recurve', 'Warbow', 'Shortbow', 'Greatbow', 'Hunting Bow', 'Composite Bow', 'Arc', 'Stringer'],
  sky: ['Fan', 'War Fan', 'Gale Fan', 'Tessen', 'Wind Fan', 'Folding Fan', 'Silk Fan', 'Storm Fan', 'Crane Fan', 'Mist Fan'],
  helm: ['Helm', 'Cowl', 'Crown', 'Visor', 'Hood', 'Circlet', 'Greathelm', 'Mask', 'Coif', 'Diadem'],
  chest: ['Cuirass', 'Hauberk', 'Breastplate', 'Robe', 'Brigandine', 'Jerkin', 'Mail', 'Vest', 'Plate', 'Coat'],
  gloves: ['Gauntlets', 'Grips', 'Handguards', 'Bracers', 'Wraps', 'Fists', 'Mitts', 'Claws', 'Vambraces', 'Gloves'],
  legs: ['Greaves', 'Legguards', 'Leggings', 'Tassets', 'Chausses', 'Breeches', 'Kilt', 'Cuisses', 'Trousers', 'Legplates'],
  boots: ['Boots', 'Sabatons', 'Treads', 'Striders', 'Sandals', 'Walkers', 'Stompers', 'Footguards', 'Shoes', 'Runners'],
  cape: ['Cape', 'Cloak', 'Mantle', 'Shroud', 'Wrap', 'Drape', 'Veil', 'Pall', 'Banner', 'Stole'],
  ring: ['Ring', 'Band', 'Loop', 'Seal', 'Signet', 'Coil', 'Circle', 'Hoop', 'Knot', 'Charm'],
  necklace: ['Necklace', 'Pendant', 'Amulet', 'Torc', 'Choker', 'Locket', 'Talisman', 'Chain', 'Medallion', 'Collar'],
  wings: ['Wings', 'Pinions', 'Plumes', 'Glider', 'Feathers', 'Spread', 'Vanes', 'Skysails', 'Flight', 'Aerofoil'],
  trinket: ['Trinket', 'Charm', 'Idol', 'Token', 'Totem', 'Fetish', 'Curio', 'Bauble', 'Relic Charm', 'Keepsake'],
  auxiliary: ['Relic', 'Reliquary', 'Shrine Stone', 'Focus', 'Orb', 'Prism', 'Effigy', 'Censer', 'Codex', 'Heartstone'],
  costume: ['Garb', 'Attire', 'Raiment', 'Regalia', 'Vestments', 'Outfit', 'Kimono', 'Uniform', 'Finery', 'Habit'],
});
// the plain pieces' make (Common, Unique): version n
const PLAIN_PREFIX: Record<string, readonly string[]> = Object.freeze({
  common: ['Worn', 'Plain', 'Iron', 'Hide', 'Copper', 'Oak', 'Rough', 'Militia', 'Patched', "Traveler's"],
  uncommon: ['Tempered', "Ranger's", 'Bronze', "Hunter's", "Watchman's", 'Steel', 'Studded', "Scout's", 'Forged', 'Reinforced'],
});
// set names: an adjective and a noun, unique to each set
const SET_ADJ = ['Storm', 'Ember', 'Frost', 'Shadow', 'Dawn', 'Iron', 'Moon', 'Sun', 'Thorn', 'Ash', 'Tide', 'Gale', 'Stone',
  'Void', 'Silver', 'Crimson', 'Jade', 'Obsidian', 'Golden', 'Azure', 'Dusk', 'Wild', 'Ancient', 'Spirit', 'Thunder', 'Bloom',
  'Raven', 'Dragon', 'Star', 'Sky'] as const;
const SET_NOUN = ['Warden', 'Vow', 'Reaver', 'Sentinel', 'Pilgrim', 'Oath', 'Hunter', 'Herald', 'Seeker', 'Bastion', 'Fury',
  'Requiem', 'Covenant', 'Wanderer', 'Ascendant', 'Monarch', 'Sage', 'Phantom', 'Templar', 'Strider', 'Revenant', 'Paragon',
  'Harbinger', 'Champion', 'Exile', 'Keeper', 'Avenger', 'Lotus', 'Tempest', 'Crown'] as const;
const CHOSEN_SET_NAMES = ['Chosen', 'Chosen of the Dawn', 'Chosen of the Abyss', 'Chosen of the Storm', 'Chosen of the Moon',
  'Chosen of the Flame', 'Chosen of the Frost', 'Chosen of the Stars', 'Chosen of the Void', 'Chosen of the Sky'] as const;
const MYTHICAL_SET_NAMES = ['Mythic Sovereign', 'Mythic Leviathan', 'Mythic Phoenix', 'Mythic Colossus', 'Mythic Seraph',
  'Mythic Wyrm', 'Mythic Eclipse', 'Mythic Titan', 'Mythic Valkyrie', 'Mythic Oracle'] as const;

// ---- sets and their bonuses ------------------------------------------------------------------------------------
// version n of a band is set n, of theme n: what its bonus favours
const THEMES = Object.freeze([
  { id: 'striker', stats: { 2: { attackPct: 5 }, 3: { critDamage: 4 }, 4: { attackPct: 4, critDamage: 4 }, 5: { attackPct: 5 } } },
  { id: 'guardian', stats: { 2: { defensePct: 6 }, 3: { hpPct: 4 }, 4: { defensePct: 5, hpPct: 5 }, 5: { critDefense: 3 } } },
  { id: 'ranger', stats: { 2: { critChance: 2 }, 3: { critDamage: 4 }, 4: { critChance: 2, attackPct: 3 }, 5: { critChance: 2 } }, conditional: { 4: { rangedDamagePct: 6 } } },
  { id: 'spirit', stats: { 2: { chiPct: 6 }, 3: { hpPct: 3 }, 4: { chiPct: 5, attackPct: 3 }, 5: { chiPct: 5 } }, conditional: { 4: { virtualAbilityPoints: 1 } } },
  { id: 'swift', stats: { 2: { evasion: 2 }, 3: { critChance: 1.5 }, 4: { evasion: 2, attackPct: 3 }, 5: { evasion: 2 } } },
  { id: 'berserker', stats: { 2: { attackPct: 4, critChance: 1 }, 3: { critDamage: 5 }, 4: { attackPct: 5 }, 5: { critDamage: 6 } } },
  { id: 'warden', stats: { 2: { hpPct: 6 }, 3: { critDefense: 2 }, 4: { hpPct: 5, defensePct: 4 }, 5: { hpPct: 4 } } },
  { id: 'arcane', stats: { 2: { chiPct: 5, critDamage: 2 }, 3: { attackPct: 3 }, 4: { chiPct: 4 }, 5: { attackPct: 4 } }, conditional: { 4: { virtualAbilityPoints: 1 } } },
  { id: 'hunter', stats: { 2: { attackPct: 3 }, 3: { critChance: 1.5 }, 4: { critDamage: 5 }, 5: { attackPct: 4 } }, conditional: { 2: { mobDamagePct: 5 } } },
  { id: 'skyborn', stats: { 2: { evasion: 1.5, attackPct: 2 }, 3: { critChance: 1 }, 4: { attackPct: 4 }, 5: { evasion: 2 } }, conditional: { 4: { aerialDamagePct: 8 } } },
] as const);
// how strong a rarity's sets are, and which piece counts give a bonus
const RARITY_SET_RULES: Record<string, { factor: number; bandStep: number; thresholds: readonly number[] }> = Object.freeze({
  rare: { factor: 1, bandStep: 0.06, thresholds: [2, 4] },
  elite: { factor: 1.4, bandStep: 0.06, thresholds: [2, 4, 5] },
  legendary: { factor: 1.9, bandStep: 0, thresholds: [2, 3, 4, 5] },
  heroic: { factor: 2.4, bandStep: 0, thresholds: [2, 3, 4, 5] },
  chosen: { factor: 3, bandStep: 0, thresholds: [2, 3, 4, 5] },
});
// rates (crit chance, evasion) grow slower than the percentage pools, inside the game's caps
const RATE_KEYS = new Set(['critChance', 'evasion', 'critDefense']);
const round = (v: number) => Math.round(v * 10) / 10;
function scaleBonus(bonus: Rec, k: number): Rec {
  return Object.fromEntries(Object.entries(bonus).map(([key, v]) => [key, round(Number(v) * (RATE_KEYS.has(key) ? Math.sqrt(k) : k))]));
}

export const axeCodexSetId = (rarity: string, band: number, variant: number) => `AXE_Set_Codex_${rarity}_${band}_${variant}`;

/** A set's definition, in AXESetBonusSystem's shape: { id, name, rarity, theme, thresholds, conditionalThresholds }. */
export function axeCodexSetDefinition(rarity: string, band: number, variant: number): Rec | null {
  const rules = RARITY_SET_RULES[rarity];
  if (!rules || !(variant >= 0 && variant < AXE_CODEX_VARIANTS)) return null;
  const theme = THEMES[variant % THEMES.length] as Rec;
  const k = rules.factor * (1 + rules.bandStep * Math.max(0, band));
  const thresholds: Rec = {}, conditional: Rec = {};
  for (const n of rules.thresholds) {
    if (theme.stats[n]) thresholds[n] = Object.freeze(scaleBonus(theme.stats[n], k));
    if (theme.conditional?.[n]) conditional[n] = Object.freeze(scaleBonus(theme.conditional[n], Math.sqrt(k)));
  }
  return Object.freeze({
    id: axeCodexSetId(rarity, band, variant), name: axeCodexSetName(rarity, band, variant), rarity, band, variant,
    theme: theme.id, thresholds: Object.freeze(thresholds), conditionalThresholds: Object.freeze(conditional),
  });
}

const SET_ORDER = ['rare', 'elite', 'legendary', 'heroic', 'chosen'];
/** A set's name (unique to it). */
export function axeCodexSetName(rarity: string, band: number, variant: number): string {
  if (rarity === 'chosen') return CHOSEN_SET_NAMES[variant] || 'Chosen';
  if (rarity === 'heroic') return MYTHICAL_SET_NAMES[variant] || 'Mythic';
  // every Epic and Legendary set: its own adjective + noun pair, spread over the 900 pairs
  const index = (SET_ORDER.indexOf(rarity) * 6 + Math.max(0, band)) * AXE_CODEX_VARIANTS + variant;
  const pair = (index * 37 + 11) % (SET_ADJ.length * SET_NOUN.length);
  return `${SET_ADJ[pair % SET_ADJ.length]} ${SET_NOUN[Math.floor(pair / SET_ADJ.length)]}`;
}

// ---- pieces ----------------------------------------------------------------------------------------------------
const BAND_NUMERAL = ['I', 'II', 'III', 'IV', 'V', 'VI'];
/**
 * One piece of the codex: { codexId, name, rarity, typeId, band, variant, setId }. `band` is the index of the band on
 * its rarity's ladder (0 for Mythical, Chosen and the extra kinds).
 */
export function axeCodexPiece(rarity: string, typeId: string, band: number, variant: number): Rec | null {
  const nouns = TYPE_NOUNS[typeId];
  if (!nouns || !(variant >= 0 && variant < AXE_CODEX_VARIANTS)) return null;
  const noun = nouns[variant];
  const setRarity = AXE_CODEX_SET_RARITIES.includes(rarity) && !['wings', 'trinket', 'auxiliary', 'costume'].includes(typeId);
  // the original Chosen set keeps its own rules (AXEChosenSetRules.mjs): version 0 of the Chosen armor is it
  const setId = !setRarity ? null : rarity === 'chosen' && variant === 0 ? 'AXE_Set_Chosen' : axeCodexSetId(rarity, band, variant);
  const plain = PLAIN_PREFIX[rarity];
  const name = plain
    ? `${plain[variant]} ${noun}${band > 0 ? ' ' + BAND_NUMERAL[band] : ''}`
    : setRarity ? `${axeCodexSetName(rarity, band, variant)} ${noun}`
    : `${axeRarityDisplayName(rarity)} ${noun}`;
  return Object.freeze({
    codexId: `${rarity}_${band}_${typeId}_v${variant}`, name, rarity, rarityLabel: axeRarityDisplayName(rarity),
    typeId, band, variant, setId,
  });
}

/** Every set the codex defines (not the original Chosen set, which keeps its own rules). */
export function listAXECodexSets(bandsByRarity: Record<string, number> = { rare: 6, elite: 5, legendary: 1, heroic: 1, chosen: 1 }): Rec[] {
  const out: Rec[] = [];
  for (const rarity of AXE_CODEX_SET_RARITIES) {
    for (let band = 0; band < (bandsByRarity[rarity] || 1); band++) {
      for (let v = 0; v < AXE_CODEX_VARIANTS; v++) {
        if (rarity === 'chosen' && v === 0) continue;
        out.push(axeCodexSetDefinition(rarity, band, v) as Rec);
      }
    }
  }
  return out;
}
