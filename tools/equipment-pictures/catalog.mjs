// Prints the picture catalogue as JSON (Node reads the shared .ts rules; a browser page cannot).
/* global console */
import { GEAR_PICTURES } from "../../src/components/game3d/axe/equipment/pictures/gearPictureCatalog.mjs";
console.log(JSON.stringify(GEAR_PICTURES.map(({ id, group, kind, rarity, band, theme, label, url, setLabel, lookId, variant }) =>
  ({ id, group, kind, rarity, band, theme, label, url, setLabel: setLabel || "", lookId: lookId || "", variant: variant || 0 }))));
