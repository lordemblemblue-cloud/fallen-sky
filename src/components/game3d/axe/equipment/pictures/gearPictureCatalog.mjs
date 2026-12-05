// Every equipment picture in the game, and which picture an item shows (owner, 2026-12-05: "we need
// the equipment to have picture of everything so it can be equip[ped with] a real picture of it").
//
// The pictures are rendered by tools/equipment-pictures/ from gearPictureModels.mjs and kept in
// public/game3d/gear-icons/. The groups:
//   look/     every look of the level 1-155 gear ladder (rarity x band x item type: 192)
//   heroic/   Heroic gear of each of the 12 ladder item types (Heroic has no ladder of its own)
//   chosen/   the six pieces of the Chosen set
//   set/      every piece of the named armor sets (Dune Scavenger, Nightscale, Frostwarden, ...)
//   extra/    wings, trinkets, auxiliary relics and costumes, in each rarity
//   codex/    versions 2 to 10 of every piece above but the named sets (equipment codex, owner 2026-12-05: "add 10
//             times as much equipment"): <ladder look>_v<n>, heroic_<type>_v<n>, chosen_<slot>_v<n>,
//             <extra kind>_<rarity>_v<n>. Version 1 (v0) is the picture without the suffix.
// An item shows (gearPictureForItem): its own picture if it has one; else its ladder look; else its
// named set piece; else the Chosen piece; else the picture of its type and rarity at the nearest band.
import { AXE_GEAR_ITEM_TYPES, AXE_GEAR_LADDERS, listAXEGearLooks } from "../../../../../../base44/shared/axeGearTiers.ts";
import { AXE_CODEX_VARIANTS, axeCodexPiece, axeRarityDisplayName } from "../../../../../../base44/shared/axeEquipmentCodex.ts";
import { AXE_ARMOR_PACK_SETS } from "../AXEArmorPackCatalog.js";
import { GEAR_PICTURE_THEMES } from "./gearPictureModels.mjs";

export const GEAR_PICTURE_BASE_URL = "/game3d/gear-icons";
export const GEAR_PICTURE_EXTENSION = "webp";
export const GEAR_PICTURE_RARITIES = Object.freeze(["common", "uncommon", "rare", "elite", "legendary", "heroic"]);
const RARITY_LABEL = new Proxy({}, { get: (_, rarity) => axeRarityDisplayName(rarity) });
const RANK = { common: 0, uncommon: 1, rare: 2, elite: 3, legendary: 4, heroic: 5 };
const EXTRA_KINDS = Object.freeze({ wings: "Wings", trinket: "Trinket", auxiliary: "Auxiliary Relic", costume: "Costume" });
const CHOSEN_SLOTS = Object.freeze(["helm", "chest", "gloves", "legs", "boots", "cape"]);
const SLOT_LABEL = { helm: "Helm", chest: "Chest Armor", gloves: "Gloves", legs: "Leg Armor", boots: "Boots", cape: "Cape", wings: "Wings" };
const SET_BAND = { common: 0, uncommon: 1, rare: 2, elite: 3, legendary: 4, heroic: 5 };

const url = (file) => `${GEAR_PICTURE_BASE_URL}/${file}.${GEAR_PICTURE_EXTENSION}`;

function buildCatalog() {
  const out = [];
  // The ladder looks: the band's place on its rarity's ladder sets the ornament.
  for (const look of listAXEGearLooks()) {
    const bands = AXE_GEAR_LADDERS[look.rarity].bands, index = bands.findIndex((b) => b.min === look.min && b.max === look.max);
    const type = AXE_GEAR_ITEM_TYPES.find((t) => t.id === look.typeId);
    out.push({ id: `look/${look.lookId}`, group: "look", kind: look.typeId, rarity: look.rarity, band: index, theme: null,
      label: `${RARITY_LABEL[look.rarity]} ${type.label} ${bands[index].label} (levels ${look.min}-${look.max})`, lookId: look.lookId, slot: look.slot });
  }
  for (const type of AXE_GEAR_ITEM_TYPES) out.push({ id: `heroic/${type.id}`, group: "heroic", kind: type.id, rarity: "heroic", band: 5, theme: null, label: `Heroic ${type.label}`, slot: type.slot });
  for (const slot of CHOSEN_SLOTS) out.push({ id: `chosen/${slot}`, group: "chosen", kind: slot, rarity: "chosen", band: 5, theme: null, label: `Chosen ${SLOT_LABEL[slot]}`, slot });
  for (const set of AXE_ARMOR_PACK_SETS) for (const piece of set.pieces) {
    if (!GEAR_PICTURE_THEMES[set.id]) continue;
    out.push({ id: `set/${piece.pieceId}`, group: "set", kind: piece.slot, rarity: set.rarity, band: SET_BAND[set.rarity] ?? 2, theme: set.id, label: piece.label, pieceId: piece.pieceId, slot: piece.slot, setLabel: set.label });
  }
  for (const [kind, label] of Object.entries(EXTRA_KINDS)) for (const rarity of GEAR_PICTURE_RARITIES)
    out.push({ id: `extra/${kind}_${rarity}`, group: "extra", kind, rarity, band: RANK[rarity], theme: null, label: `${RARITY_LABEL[rarity]} ${label}`, slot: kind });
  // the codex: versions 1-9 of every look, Mythical, Chosen and extra picture (v0 is the picture itself)
  const codex = [];
  for (const entry of out) {
    if (entry.group === "set") continue;
    const base = entry.id.slice(entry.id.indexOf("/") + 1).replace(/^(heroic|chosen)\//, "");
    const stem = entry.group === "look" ? entry.lookId : entry.group === "extra" ? base : `${entry.group}_${entry.kind}`;
    const codexBand = entry.group === "look" ? entry.band : 0;
    for (let v = 1; v < AXE_CODEX_VARIANTS; v++) {
      const piece = axeCodexPiece(entry.rarity, entry.kind, codexBand, v);
      codex.push({ ...entry, id: `codex/${stem}_v${v}`, group: "codex", variant: v, baseId: entry.id,
        label: piece ? `${piece.name} (${RARITY_LABEL[entry.rarity]}${entry.group === "look" ? `, levels ${entry.label.match(/levels ([0-9-]+)/)?.[1] || ""}` : ""})` : entry.label,
        setId: piece?.setId || null });
    }
  }
  return [...out.map((entry) => ({ ...entry, variant: 0 })), ...codex].map((entry) => Object.freeze({ ...entry, url: url(entry.id) }));
}

/** Every picture: { id, group, kind, rarity, band, theme, label, url, ... }. */
export const GEAR_PICTURES = Object.freeze(buildCatalog());
const BY_ID = new Map(GEAR_PICTURES.map((p) => [p.id, p]));
export const gearPicture = (id) => BY_ID.get(id) || null;

const normalRarity = (rarity) => {
  const r = String(rarity || "").trim().toLowerCase();
  if (r === "unique") return "uncommon";
  if (r === "mythic" || r === "mystical" || r === "divine") return "heroic";
  return RANK[r] !== undefined || r === "chosen" ? r : "common";
};
const WEAPON_FAMILY = { sword: "sword", dual_blades: "dual_blades", dagger: "dual_blades", daggers: "dual_blades", bow: "bow", sky: "sky", fan: "sky" };

/** The picture kind of an item: a ladder item type or one of the extra kinds, or null. */
export function gearPictureKind(item) {
  if (!item) return null;
  const slot = String(item.slot || item.category || "").toLowerCase();
  if (slot === "weapon") {
    for (const key of [item.weaponFamily, item.masteryWeaponId, item.typeId, item.weaponType, item.subtype, item.type]) {
      const family = WEAPON_FAMILY[String(key || "").toLowerCase()];
      if (family) return family;
    }
    return "sword"; // a weapon of no known family shows a sword
  }
  if (["helm", "chest", "gloves", "legs", "boots", "cape", "ring", "necklace", "wings", "trinket", "auxiliary", "costume"].includes(slot)) return slot;
  if (slot === "accessory") { const t = String(item.type || "").toLowerCase(); return t.includes("neck") ? "necklace" : t.includes("ring") ? "ring" : "trinket"; }
  return null;
}

/** The ladder band of a rarity nearest to a level (the band holding it, else the closest). */
function nearestBand(rarity, level) {
  const bands = AXE_GEAR_LADDERS[rarity]?.bands;
  if (!bands) return null;
  let best = bands[0], gap = Infinity;
  for (const b of bands) { const d = level < b.min ? b.min - level : level > b.max ? level - b.max : 0; if (d < gap) { gap = d; best = b; } }
  return best;
}

/**
 * The picture an item shows, as a URL, or null when it has no equipment picture (materials,
 * consumables). An item's own picture (iconUrl and the like) is not looked at here: callers keep it.
 */
export function gearPictureForItem(item) {
  if (!item) return null;
  const base = basePictureForItem(item);
  const variant = Number(item.codex?.variant ?? item.gearTier?.variant);
  if (!base || !(Number.isInteger(variant) && variant > 0)) return base;
  return CODEX_BY_BASE_URL.get(`${base}#${variant}`) ?? base;
}
const CODEX_BY_BASE_URL = new Map(GEAR_PICTURES.filter((p) => p.group === "codex").map((p) => [`${BY_ID.get(p.baseId).url}#${p.variant}`, p.url]));

function basePictureForItem(item) {
  const lookId = item.lookId || item.gearTier?.lookId;
  if (lookId && BY_ID.has(`look/${lookId}`)) return BY_ID.get(`look/${lookId}`).url;
  const piece = item.appearance?.armorPiece;
  if (piece && BY_ID.has(`set/${piece}`)) return BY_ID.get(`set/${piece}`).url;
  const kind = gearPictureKind(item);
  if (!kind) return null;
  const rarity = normalRarity(item.rarity);
  if (rarity === "chosen") return BY_ID.get(`chosen/${kind}`)?.url ?? BY_ID.get(`heroic/${kind}`)?.url ?? null;
  if (EXTRA_KINDS[kind]) return BY_ID.get(`extra/${kind}_${rarity}`)?.url ?? null;
  if (rarity === "heroic") return BY_ID.get(`heroic/${kind}`)?.url ?? null;
  const level = Math.max(1, Math.floor(Number(item.itemLevel ?? item.level ?? 1) || 1));
  const band = nearestBand(rarity, level);
  if (!band) return null;
  return BY_ID.get(`look/${rarity}_${band.min}_${band.max}_${kind}`)?.url ?? null;
}

/** An item with a picture: its own if it has one, else the equipment picture (unchanged item if neither). */
export function withGearPicture(item) {
  if (!item || item.iconUrl || item.imageUrl || item.image || item.thumbnailUrl) return item;
  const iconUrl = gearPictureForItem(item);
  return iconUrl ? { ...item, iconUrl } : item;
}

/** For the ladder's drops: { [lookId]: { iconUrl } } (AXEGearTierLoot.mjs reads models from the same table when they exist). */
export const GEAR_LOOK_PICTURES = Object.freeze(Object.fromEntries(GEAR_PICTURES.filter((p) => p.group === "look").map((p) => [p.lookId, Object.freeze({ iconUrl: p.url })])));
