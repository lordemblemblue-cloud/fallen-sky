// The Jedi Outcast single-player campaign, in play order: the 24 maps the
// game ships with. jedi-outcast/base44-sync/maps.mjs holds the same list for
// the PC sync tool; a test keeps the two in step.

export const JEDI_OUTCAST_CHAPTERS = Object.freeze([
  Object.freeze({ place: 'Kejim', maps: Object.freeze([['kejim_post', 'Kejim Post'], ['kejim_base', 'Kejim Base']]) }),
  Object.freeze({ place: 'Artus', maps: Object.freeze([['artus_mine', 'Artus Mine'], ['artus_detention', 'Artus Detention'], ['artus_topside', 'Artus Topside']]) }),
  Object.freeze({ place: 'Yavin', maps: Object.freeze([['yavin_temple', 'Yavin Temple'], ['yavin_trial', 'Yavin Trial']]) }),
  Object.freeze({ place: 'Nar Shaddaa', maps: Object.freeze([['ns_streets', 'Streets'], ['ns_hideout', 'Hideout'], ['ns_starpad', 'Starpad']]) }),
  Object.freeze({ place: 'Bespin', maps: Object.freeze([['bespin_undercity', 'Undercity'], ['bespin_streets', 'Streets'], ['bespin_platform', 'Platform']]) }),
  Object.freeze({ place: 'Cairn', maps: Object.freeze([['cairn_bay', 'Bay'], ['cairn_assembly', 'Assembly'], ['cairn_reactor', 'Reactor'], ['cairn_dock1', 'Dock']]) }),
  Object.freeze({ place: 'Doom Giver', maps: Object.freeze([['doom_comm', 'Comm'], ['doom_detention', 'Detention'], ['doom_shields', 'Shields']]) }),
  Object.freeze({ place: 'Yavin', maps: Object.freeze([['yavin_swamp', 'Swamp'], ['yavin_canyon', 'Canyon'], ['yavin_courtyard', 'Courtyard'], ['yavin_final', 'Final']]) }),
]);

export const JEDI_OUTCAST_MAPS = Object.freeze(JEDI_OUTCAST_CHAPTERS.flatMap((chapter) => chapter.maps.map(([map]) => map)));

// The Base44 entities that hold each player's Jedi Outcast data (owner-only).
export const JEDI_OUTCAST_ENTITIES = Object.freeze(['JediOutcastProfile', 'JediOutcastSave', 'JediOutcastSettings']);
