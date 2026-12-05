// Owner-requested alternative M02 voice performance, 2026-12-05.
// Keep the canonical script and choices intact; activate only with the complete local clip set.
export const M02_OWNER_LINES = Object.freeze([
  [
    "m02_owner_hold",
    "Goddess",
    "Come on… just a little further.",
    2.567,
    "6c6deced621c1e7d857a58f820acb938e1bf08bb36f1b5a79431cd2a5c439b40"
  ],
  [
    "m02_owner_okay",
    "Hero",
    "Hey… are you okay?",
    2.326,
    "5a7a2e9c85803b793bcc752aab0a3e84e02421f73bec6c2646ba5605fc7a267d"
  ],
  [
    "m02_owner_arrival",
    "Goddess",
    "Wait… how did you get here?",
    2.167,
    "d1e8536d6d916afabe863f3ef6dd63e3e3fac65a90c49dfde96ae0fce915f85a"
  ],
  [
    "m02_owner_mean",
    "Hero",
    "What do you mean?",
    1.286,
    "f0a3f2eaa25266eb8503d5ca2364d39bad038e66266729a9dd17056b697d3841"
  ],
  [
    "m02_owner_home",
    "Goddess",
    "Listen… you need to go home.",
    3.506,
    "c3fffd3b3f615dd9127a7a4e6a5ef853ce6c3044b9ac688cc4573fca2e3d92f3"
  ],
  [
    "m02_owner_road",
    "Goddess",
    "Stay on the road, okay? If you hear something, don't follow it.",
    4.207,
    "d7e071273227a27f20d55ef7281293777f92e00810a9cbf6765836c1c72caf23"
  ],
  [
    "m02_owner_impossible",
    "Goddess",
    "No… no, that's not possible.",
    2.807,
    "569e25f61c50f243198099d1b1326d7d1cf2c0da69847014382de8ca52d6818f"
  ],
  [
    "m02_owner_through",
    "Goddess",
    "It found a way through.",
    1.847,
    "f2591e75d50f3f1dedc0f11fc28b6aebf3a7b469ad23ec1e98eca22f2083bd5a"
  ]
].map(([id,speaker,text,duration,sha256]) =>
  Object.freeze({ id, speaker, text, duration, sha256, file: id + '.ogg' })));
export const M02_OWNER_BY_ID = Object.freeze(Object.fromEntries(M02_OWNER_LINES.map(line => [line.id,line])));

export function hasM02OwnerVoice(files) {
  return M02_OWNER_LINES.every(line => Array.isArray(files?.[line.id]) &&
    files[line.id].length === 1 && files[line.id][0] === line.file);
}

export function m02OwnerBeatLines(beatId, original, enabled) {
  if (!enabled) return original;
  if (beatId === 'm02_meet') return M02_OWNER_LINES.slice(0,6).map(line => line.id);
  if (beatId === 'm02_ready') return [...M02_OWNER_LINES.slice(6).map(line => line.id), ...original];
  return original;
}
