// Low-poly models of every kind of equipment, for the item pictures (owner, 2026-12-05: "we need the
// equipment to have picture of everything ... I will create the equipment at another time").
//
// These are not the game's equipment models: they exist to be photographed, one per picture, by
// tools/equipment-pictures/. Each is built from a few primitives:
//   - the kind sets the shape (a sword, a pair of daggers, a bow, a fan, a helm, ...);
//   - the rarity sets the palette, the gems and how much they glow;
//   - the band (0 = the first look of a rarity, up to 5) adds ornament: more trim, spikes, horns,
//     wings, a crown;
//   - a theme (the named armor sets: Dune Scavenger, Nightscale, ...) overrides the palette and adds
//     its own touches.
// Flat-shaded, vertex-coloured, the same style as the owner's studio pages.

export const GEAR_PICTURE_KINDS = Object.freeze([
  "sword", "dual_blades", "bow", "sky", "helm", "chest", "gloves", "legs", "boots", "cape", "ring", "necklace",
  "wings", "trinket", "auxiliary", "costume",
]);

/** Palettes by rarity: metal, trim, cloth, leather, gem (null: no gem) and how much the gem glows. */
export const GEAR_PICTURE_PALETTES = Object.freeze({
  common: Object.freeze({ metal: "#8b9097", trim: "#6b4a2f", cloth: "#8a7458", leather: "#5e4128", gem: null, glow: 0 }),
  uncommon: Object.freeze({ metal: "#b9c1c9", trim: "#3f8a55", cloth: "#4f6e4a", leather: "#5a4630", gem: "#6fe39a", glow: 0.35 }),
  rare: Object.freeze({ metal: "#c8d6ea", trim: "#2f6fd6", cloth: "#2b4d82", leather: "#3a3346", gem: "#5aa9ff", glow: 0.6 }),
  elite: Object.freeze({ metal: "#4a4466", trim: "#9a5cf0", cloth: "#3b2457", leather: "#2b2236", gem: "#c98bff", glow: 0.9 }),
  legendary: Object.freeze({ metal: "#e3b64a", trim: "#ff8f1f", cloth: "#8a1f1f", leather: "#4a2a18", gem: "#ffd34d", glow: 1.2 }),
  heroic: Object.freeze({ metal: "#f1e7cc", trim: "#d4203a", cloth: "#f3efe6", leather: "#6b1824", gem: "#ff4f6e", glow: 1.4 }),
  chosen: Object.freeze({ metal: "#1d1a24", trim: "#ffd86b", cloth: "#14121b", leather: "#2a2030", gem: "#7df9ff", glow: 1.6 }),
});

/** The named armor sets' looks (AXEArmorPackCatalog.js): palette and touches. */
export const GEAR_PICTURE_THEMES = Object.freeze({
  dune_scavenger: Object.freeze({ metal: "#a58e6a", trim: "#c9a46b", cloth: "#d8c39a", leather: "#7a5a36", gem: "#e0b04a", glow: 0.3, touch: "wraps" }),
  nightscale: Object.freeze({ metal: "#2c3550", trim: "#5fd1ff", cloth: "#1a2033", leather: "#222a3d", gem: "#7fe0ff", glow: 0.8, touch: "scales" }),
  frostwarden: Object.freeze({ metal: "#cfe6f5", trim: "#7fc4ff", cloth: "#3c5f86", leather: "#4b5f73", gem: "#bff0ff", glow: 0.8, touch: "ice" }),
  crimson_drake: Object.freeze({ metal: "#7a1c1c", trim: "#ff6a2a", cloth: "#4a1010", leather: "#2e0f0f", gem: "#ff9a3c", glow: 1.0, touch: "horns" }),
  ravenfeather: Object.freeze({ metal: "#2a2a30", trim: "#8f7cff", cloth: "#16161c", leather: "#1f1d26", gem: "#a99bff", glow: 0.8, touch: "feathers" }),
  silver_seraph: Object.freeze({ metal: "#e8edf3", trim: "#ffd66b", cloth: "#f4f6fb", leather: "#9aa6b6", gem: "#9fe7ff", glow: 1.2, touch: "wings" }),
  seraphic_crown: Object.freeze({ metal: "#f2e2a8", trim: "#ffffff", cloth: "#f4f6fb", leather: "#c9a64a", gem: "#bfefff", glow: 1.4, touch: "crown" }),
  azure_seraph: Object.freeze({ metal: "#d9e9ff", trim: "#4fa3ff", cloth: "#bcd8ff", leather: "#6f8fbf", gem: "#7fd0ff", glow: 1.3, touch: "wings" }),
});

const TAU = Math.PI * 2;

// The ten versions of a piece (equipment codex, 2026-12-05): version 0 is the piece as before; 1-9 each have their
// accent colour (trim, gem, a tint of the cloth), their touch (horns, feathers, scales, ...) and their proportions.
const VARIANT_ACCENTS = [null, "#e0583a", "#3fc6b0", "#c0d8ff", "#9b6bff", "#ffd166", "#5fd16f", "#ff6fb5", "#7a8cff", "#ff9a2e"];
const VARIANT_TOUCH = [null, "horns", "feathers", "scales", "wings", "crown", "ice", "wraps", "spikes", "feathers"];
const VARIANT_SHAPE = [
  { len: 1, width: 1, curve: 0, sides: 0 }, { len: 1.12, width: 0.9, curve: 0, sides: 1 }, { len: 0.92, width: 1.2, curve: 0.28, sides: 2 },
  { len: 1.2, width: 0.85, curve: 0, sides: 3 }, { len: 1.02, width: 1.1, curve: -0.22, sides: 1 }, { len: 1.08, width: 1.25, curve: 0, sides: 2 },
  { len: 0.96, width: 0.95, curve: 0.4, sides: 3 }, { len: 1.16, width: 1.05, curve: 0.15, sides: 1 }, { len: 0.9, width: 1.3, curve: -0.12, sides: 2 },
  { len: 1.24, width: 1, curve: 0.22, sides: 3 },
];
function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map((sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t));
  return "#" + c.map((x) => x.toString(16).padStart(2, "0")).join("");
}
function variantPalette(palette, v) {
  const accent = VARIANT_ACCENTS[v];
  if (!accent) return palette;
  return { ...palette, trim: mixHex(palette.trim, accent, 0.6), cloth: mixHex(palette.cloth, accent, 0.4),
    metal: mixHex(palette.metal, accent, 0.16), leather: mixHex(palette.leather, accent, 0.25),
    gem: palette.gem ? mixHex(palette.gem, accent, 0.75) : (v % 2 ? null : accent), glow: Math.max(palette.glow, palette.gem ? palette.glow : 0.3) };
}
// a few spikes along a row, for the "spikes" touch and the weapons' later versions
function spikeRow(kit, THREE, points, size, rot = [0, 0, 0]) {
  for (const at of points) kit.add("trim", new THREE.ConeGeometry(size * 0.4, size, 4), { at, rot });
}

/**
 * Collects pieces into a handful of meshes, one per finish (metal, trim, cloth, leather, gem), so a
 * model is five draw calls. Every piece is a THREE geometry placed with position, rotation and scale.
 */
function makeKit(THREE, palette) {
  const buckets = { metal: [], trim: [], cloth: [], leather: [], gem: [], dark: [] };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const add = (finish, geometry, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute("uv"); g.deleteAttribute("normal");
    m.compose(p.set(...at), q.setFromEuler(e.set(...rot)), s.set(...scale));
    g.applyMatrix4(m); buckets[finish].push(g); return g;
  };
  const finish = () => {
    const group = new THREE.Group();
    const mats = {
      metal: new THREE.MeshStandardMaterial({ color: palette.metal, metalness: 0.75, roughness: 0.32, flatShading: true }),
      trim: new THREE.MeshStandardMaterial({ color: palette.trim, metalness: 0.55, roughness: 0.38, flatShading: true }),
      cloth: new THREE.MeshStandardMaterial({ color: palette.cloth, metalness: 0, roughness: 0.92, flatShading: true, side: THREE.DoubleSide }),
      leather: new THREE.MeshStandardMaterial({ color: palette.leather, metalness: 0.05, roughness: 0.8, flatShading: true }),
      gem: new THREE.MeshStandardMaterial({ color: palette.gem || palette.trim, emissive: palette.gem || "#000000", emissiveIntensity: palette.glow, metalness: 0.2, roughness: 0.15, flatShading: true }),
      dark: new THREE.MeshStandardMaterial({ color: "#121015", metalness: 0.2, roughness: 0.7, flatShading: true }),
    };
    for (const [key, list] of Object.entries(buckets)) {
      if (!list.length) { mats[key].dispose(); continue; }
      const count = list.reduce((n, g) => n + g.attributes.position.count, 0), position = new Float32Array(count * 3);
      let at = 0; for (const g of list) { position.set(g.attributes.position.array, at); at += g.attributes.position.array.length; g.dispose(); }
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.BufferAttribute(position, 3)); geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, mats[key]); mesh.name = key; group.add(mesh);
    }
    return group;
  };
  return { add, finish };
}

// ---------------------------------------------------------------------------------------------
// Parts shared by several kinds.

function gem(kit, THREE, at, size, palette, { rot = [0, 0, 0], tall = 1.3 } = {}) {
  if (!palette.gem) return;
  kit.add("gem", new THREE.OctahedronGeometry(size, 0), { at, rot, scale: [1, tall, 0.7] });
}
function studs(kit, THREE, points, size, finish = "metal") {
  for (const at of points) kit.add(finish, new THREE.IcosahedronGeometry(size, 0), { at });
}

/** A blade along +y from y0, length L, width W: a flattened four-sided taper with a point. */
function blade(kit, THREE, { y0 = 0, L = 1, W = 0.12, curve = 0, finish = "metal", fuller = false } = {}) {
  // a curved blade leans along its length: the body turned by a, the point a little more, each placed where the
  // part below it ends (2026-12-05: the parts were offset the other way, and a curved blade looked broken)
  const a = curve * 0.2, a2 = curve * 0.35, dir = (t) => [-Math.sin(t), Math.cos(t)];
  const [bx, by] = dir(a), [tx, ty] = dir(a2);
  const body = kit.add(finish, new THREE.CylinderGeometry(W * 0.62, W, L * 0.86, 4, 1), { at: [bx * L * 0.43, y0 + by * L * 0.43, 0], rot: [0, Math.PI / 4, a], scale: [1, 1, 0.22] });
  kit.add(finish, new THREE.ConeGeometry(W * 0.62, L * 0.16, 4), { at: [bx * L * 0.86 + tx * L * 0.08, y0 + by * L * 0.86 + ty * L * 0.08, 0], rot: [0, Math.PI / 4, a2], scale: [1, 1, 0.22] });
  if (fuller) kit.add("dark", new THREE.BoxGeometry(W * 0.18, L * 0.6, W * 0.06), { at: [bx * L * 0.38, y0 + by * L * 0.38, 0], rot: [0, 0, a] });
  return body;
}

/** A hilt below y = 0: guard, grip, pommel; ornament grows with the band. */
function hilt(kit, THREE, palette, band, { guard = 0.42, grip = 0.32, style = "plain" } = {}) {
  kit.add("trim", new THREE.BoxGeometry(guard, 0.06, 0.09), { at: [0, -0.02, 0] });
  if (style === "flame" || band >= 2) for (const side of [-1, 1]) kit.add("trim", new THREE.ConeGeometry(0.045, 0.16, 5), { at: [side * (guard / 2 + 0.05), 0.02, 0], rot: [0, 0, -side * 1.2] });
  if (style === "wing") for (const side of [-1, 1]) kit.add("metal", new THREE.BoxGeometry(0.28, 0.035, 0.05), { at: [side * (guard / 2 + 0.1), 0.08, 0], rot: [0, 0, side * 0.55] });
  kit.add("leather", new THREE.CylinderGeometry(0.035, 0.04, grip, 6), { at: [0, -0.05 - grip / 2, 0] });
  for (let i = 0; i < 3 + Math.min(3, band); i++) kit.add("trim", new THREE.TorusGeometry(0.042, 0.008, 4, 8), { at: [0, -0.08 - (i * grip) / (3 + Math.min(3, band)), 0], rot: [Math.PI / 2, 0, 0] });
  kit.add("metal", new THREE.IcosahedronGeometry(0.06, 0), { at: [0, -0.08 - grip, 0] });
  gem(kit, THREE, [0, -0.02, 0.05], 0.035 + band * 0.004, palette);
  if (band >= 3) gem(kit, THREE, [0, -0.09 - grip, 0], 0.03, palette);
}

// ---------------------------------------------------------------------------------------------
// The kinds.

const KINDS = {
  sword(kit, THREE, P, band, T, S) {
    const L = (1.05 + band * 0.05) * S.len;
    const W = (0.12 + band * 0.008) * S.width;
    blade(kit, THREE, { L, W, fuller: band >= 1 || S.sides === 3 });
    if (S.sides === 2) spikeRow(kit, THREE, [0.22, 0.4, 0.58].map((y) => [-W * (0.95 - y * 0.35), y * L, 0]), 0.09, [0, 0, Math.PI / 2]); // serrated back
    hilt(kit, THREE, P, band, { guard: 0.36 + band * 0.04, style: band >= 4 ? "wing" : band >= 2 ? "flame" : "plain" });
    if (band >= 3) for (const y of [0.25, 0.45]) gem(kit, THREE, [0, y, 0.02], 0.022, P);
    return { view: "weapon" };
  },
  dual_blades(kit, THREE, P, band, T, S) {
    // two daggers crossed: built as one, then the copy is mirrored by the caller
    const L = (0.62 + band * 0.04) * S.len;
    blade(kit, THREE, { L, W: 0.1 * S.width, curve: band >= 2 ? 0.25 : 0 });
    if (S.sides === 3) spikeRow(kit, THREE, [[-0.1 * S.width * 0.9, L * 0.3, 0]], 0.1, [0, 0, Math.PI / 2]);
    hilt(kit, THREE, P, band, { guard: 0.24 + band * 0.02, grip: 0.22, style: band >= 4 ? "wing" : "plain" });
    return { view: "weapon", pair: true };
  },
  bow(kit, THREE, P, band, T, S) {
    // The stave: an arc from angle a0 to a1 (radians, centred on the grip at angle pi), the string
    // straight between its two tips.
    const r = (0.62 + band * 0.03) * (0.9 + S.len * 0.1), span = Math.PI * (0.86 - S.curve * 0.25), a0 = Math.PI - span / 2, a1 = Math.PI + span / 2;
    const at = (a, k = 1) => [Math.cos(a) * r * k, Math.sin(a) * r * k, 0];
    kit.add("leather", new THREE.TorusGeometry(r, 0.034, 5, 22, span), { rot: [0, 0, a0] });
    for (const a of [a0, a1]) {
      const up = a === a0 ? 1 : -1; // the tip points on along the stave
      kit.add("trim", new THREE.ConeGeometry(0.038, 0.15, 5), { at: at(a), rot: [0, 0, a + (up > 0 ? 0 : Math.PI)] });
    }
    if (band >= 2) for (const a of [a0 + span * 0.18, a1 - span * 0.18]) kit.add("metal", new THREE.BoxGeometry(0.03, 0.22, 0.05), { at: at(a, 1.04), rot: [0, 0, a] });
    const tipX = Math.cos(a0) * r, tipY = Math.sin(a0) * r;
    kit.add("cloth", new THREE.CylinderGeometry(0.005, 0.005, tipY * 2, 3), { at: [tipX, 0, 0] });
    kit.add("trim", new THREE.CylinderGeometry(0.052, 0.052, 0.2, 6), { at: at(Math.PI) });
    gem(kit, THREE, [-r - 0.03, 0, 0.045], 0.04 + band * 0.005, P);
    if (band >= 4) for (const side of [-1, 1]) kit.add("metal", new THREE.ConeGeometry(0.03, 0.22, 4), { at: [-r - 0.07, side * 0.2, 0], rot: [0, 0, Math.PI / 2 + side * 0.4] });
    if (S.sides) for (let i = 1; i <= S.sides; i++) for (const a of [Math.PI - span * 0.12 * i, Math.PI + span * 0.12 * i]) kit.add(i % 2 ? "trim" : "metal", new THREE.TorusGeometry(0.045, 0.012, 4, 8), { at: at(a), rot: [0, Math.PI / 2, a] });
    return { view: "flat" };
  },
  sky(kit, THREE, P, band, T, S) {
    const ribs = 9 + band * 2 + S.sides, spread = Math.PI * (0.82 + S.curve * 0.3), R = 0.72 * (0.9 + S.len * 0.1);
    for (let i = 0; i < ribs; i++) {
      const a = Math.PI / 2 - spread / 2 + (spread * i) / (ribs - 1);
      kit.add(i % 2 ? "trim" : "metal", new THREE.BoxGeometry(0.018, R, 0.012), { at: [Math.cos(a) * R / 2, Math.sin(a) * R / 2 - 0.25, 0], rot: [0, 0, a - Math.PI / 2] });
    }
    kit.add("cloth", new THREE.RingGeometry(R * 0.38, R * 0.98, 18, 1, Math.PI / 2 - spread / 2, spread), { at: [0, -0.25, -0.01] });
    if (band >= 1) kit.add("trim", new THREE.RingGeometry(R * 0.92, R * 1.0, 18, 1, Math.PI / 2 - spread / 2, spread), { at: [0, -0.25, 0.002] });
    kit.add("metal", new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), { at: [0, -0.25, 0], rot: [Math.PI / 2, 0, 0] });
    gem(kit, THREE, [0, -0.25, 0.04], 0.04 + band * 0.006, P);
    if (band >= 2) kit.add("trim", new THREE.TorusGeometry(0.05, 0.01, 4, 10), { at: [0, -0.36, 0], rot: [0, 0, 0] });
    if (S.sides >= 2) kit.add("cloth", new THREE.CylinderGeometry(0.012, 0.012, 0.3, 3), { at: [0, -0.45, 0] }); // tassel cord
    if (S.sides >= 2) kit.add("trim", new THREE.ConeGeometry(0.04, 0.12, 6), { at: [0, -0.62, 0], rot: [Math.PI, 0, 0] });
    return { view: "flat" };
  },
  helm(kit, THREE, P, band, T) {
    kit.add("metal", new THREE.SphereGeometry(0.42, 10, 7, 0, TAU, 0, Math.PI * 0.55), { scale: [1, 1.08, 1.05] });
    kit.add("trim", new THREE.TorusGeometry(0.4, 0.035, 5, 18), { at: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1.05, 1] });
    kit.add("metal", new THREE.BoxGeometry(0.07, 0.3, 0.06), { at: [0, -0.1, 0.42] }); // nasal guard
    for (const side of [-1, 1]) kit.add("metal", new THREE.BoxGeometry(0.06, 0.32, 0.3), { at: [side * 0.36, -0.12, 0.04], rot: [0, 0, side * 0.12] }); // cheek guards
    kit.add("dark", new THREE.BoxGeometry(0.5, 0.05, 0.02), { at: [0, 0.06, 0.43] }); // eye slit
    if (band >= 1) kit.add("trim", new THREE.BoxGeometry(0.06, 0.12, 0.62), { at: [0, 0.44, -0.02] }); // crest
    if (band >= 2 || T?.touch === "horns") for (const side of [-1, 1]) kit.add("trim", new THREE.ConeGeometry(0.06, 0.38, 6), { at: [side * 0.4, 0.3, 0], rot: [0, 0, -side * 0.9] });
    if (band >= 3 || T?.touch === "wings") for (const side of [-1, 1]) for (let f = 0; f < 3; f++) kit.add("metal", new THREE.BoxGeometry(0.05, 0.36 - f * 0.08, 0.02), { at: [side * (0.44 + f * 0.04), 0.18 + f * 0.05, -0.08 - f * 0.05], rot: [0, side * 0.3, -side * (0.7 + f * 0.25)] });
    if (band >= 4 || T?.touch === "crown") for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; kit.add("trim", new THREE.ConeGeometry(0.035, 0.18, 4), { at: [Math.cos(a) * 0.34, 0.44, Math.sin(a) * 0.34] }); }
    if (T?.touch === "ice") for (let i = 0; i < 5; i++) kit.add("gem", new THREE.ConeGeometry(0.04, 0.26, 4), { at: [(i - 2) * 0.1, 0.46, -0.05], rot: [0.2, 0, (i - 2) * 0.2] });
    if (T?.touch === "feathers") for (let i = 0; i < 5; i++) kit.add("cloth", new THREE.BoxGeometry(0.05, 0.36, 0.01), { at: [0.02, 0.46, -0.1 - i * 0.04], rot: [-0.5 - i * 0.12, 0, 0.1] });
    gem(kit, THREE, [0, 0.18, 0.44], 0.05 + band * 0.006, P, { rot: [Math.PI / 2, 0, 0] });
    return { view: "front" };
  },
  chest(kit, THREE, P, band, T) {
    const profile = [[0.0, -0.55], [0.36, -0.55], [0.4, -0.3], [0.44, 0.05], [0.52, 0.32], [0.3, 0.46], [0.16, 0.5], [0.0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y));
    kit.add(T?.touch === "wraps" ? "cloth" : "metal", new THREE.LatheGeometry(profile, 10), { scale: [1, 1, 0.55] });
    kit.add("trim", new THREE.TorusGeometry(0.4, 0.035, 4, 14), { at: [0, -0.32, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.55, 1] }); // belt
    for (const side of [-1, 1]) kit.add(band >= 2 ? "metal" : "leather", new THREE.SphereGeometry(0.2 + band * 0.015, 8, 5, 0, TAU, 0, Math.PI / 2), { at: [side * 0.48, 0.34, 0], rot: [0, 0, -side * 0.5] }); // pauldrons
    kit.add("trim", new THREE.BoxGeometry(0.06, 0.62, 0.04), { at: [0, -0.02, 0.24] }); // centre seam
    for (let i = 0; i < Math.min(4, band + 1); i++) kit.add("trim", new THREE.BoxGeometry(0.5 - i * 0.06, 0.03, 0.04), { at: [0, 0.18 - i * 0.12, 0.235] });
    if (band >= 3) for (const side of [-1, 1]) kit.add("trim", new THREE.ConeGeometry(0.04, 0.18, 5), { at: [side * 0.6, 0.46, 0], rot: [0, 0, -side * 0.6] });
    if (T?.touch === "scales") for (let r = 0; r < 4; r++) for (let c = -2; c <= 2; c++) kit.add("metal", new THREE.ConeGeometry(0.055, 0.1, 4), { at: [c * 0.1, 0.1 - r * 0.1, 0.25], rot: [Math.PI, 0, 0] });
    if (T?.touch === "feathers") for (let i = 0; i < 8; i++) kit.add("cloth", new THREE.BoxGeometry(0.05, 0.3, 0.01), { at: [(i - 3.5) * 0.08, 0.42, -0.06], rot: [-0.3, 0, (i - 3.5) * 0.12] });
    gem(kit, THREE, [0, 0.22, 0.27], 0.06 + band * 0.007, P, { rot: [Math.PI / 2, 0, 0] });
    return { view: "front" };
  },
  gloves(kit, THREE, P, band) {
    kit.add("leather", new THREE.CylinderGeometry(0.17, 0.2, 0.3, 8), { at: [0, -0.32, 0], scale: [1, 1, 0.75] }); // cuff
    kit.add("trim", new THREE.TorusGeometry(0.2, 0.025, 4, 10), { at: [0, -0.47, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.75, 1] });
    kit.add("leather", new THREE.BoxGeometry(0.3, 0.3, 0.13), { at: [0, -0.04, 0] }); // hand
    for (let f = 0; f < 4; f++) kit.add("leather", new THREE.CylinderGeometry(0.03, 0.033, 0.22 - Math.abs(f - 1.5) * 0.03, 5), { at: [-0.11 + f * 0.073, 0.2 - Math.abs(f - 1.5) * 0.015, 0], rot: [0.12, 0, 0] });
    kit.add("leather", new THREE.CylinderGeometry(0.033, 0.036, 0.17, 5), { at: [0.19, -0.02, 0.02], rot: [0, 0, -0.8] });
    if (band >= 1) kit.add("metal", new THREE.BoxGeometry(0.32, 0.08, 0.05), { at: [0, 0.1, 0.07] }); // knuckle plate
    if (band >= 2) for (let f = 0; f < 4; f++) kit.add("metal", new THREE.BoxGeometry(0.05, 0.08, 0.04), { at: [-0.11 + f * 0.073, 0.24, 0.03] });
    if (band >= 3) for (let f = 0; f < 4; f++) kit.add("trim", new THREE.ConeGeometry(0.02, 0.07, 4), { at: [-0.11 + f * 0.073, 0.12, 0.1], rot: [Math.PI / 2, 0, 0] });
    gem(kit, THREE, [0, -0.04, 0.08], 0.045 + band * 0.006, P, { rot: [Math.PI / 2, 0, 0] });
    return { view: "front" };
  },
  legs(kit, THREE, P, band) {
    kit.add("leather", new THREE.BoxGeometry(0.6, 0.14, 0.3), { at: [0, 0.42, 0] }); // waist
    kit.add("trim", new THREE.BoxGeometry(0.62, 0.05, 0.32), { at: [0, 0.36, 0] });
    for (const side of [-1, 1]) {
      kit.add("cloth", new THREE.CylinderGeometry(0.15, 0.11, 0.84, 7), { at: [side * 0.15, -0.06, 0] });
      kit.add("metal", new THREE.SphereGeometry(0.09 + band * 0.008, 7, 5), { at: [side * 0.15, -0.04, 0.09], scale: [1, 1, 0.6] }); // knee
      if (band >= 1) kit.add("metal", new THREE.BoxGeometry(0.2, 0.3, 0.05), { at: [side * 0.16, 0.18, 0.13], rot: [0.12, 0, side * 0.05] }); // tassets
      if (band >= 3) kit.add("trim", new THREE.ConeGeometry(0.03, 0.1, 4), { at: [side * 0.15, -0.04, 0.17], rot: [Math.PI / 2, 0, 0] });
    }
    gem(kit, THREE, [0, 0.42, 0.16], 0.045 + band * 0.006, P, { rot: [Math.PI / 2, 0, 0] });
    return { view: "front" };
  },
  boots(kit, THREE, P, band, T) {
    kit.add("leather", new THREE.CylinderGeometry(0.15, 0.14, 0.5, 8), { at: [0, 0.08, -0.05] }); // shaft
    kit.add("leather", new THREE.BoxGeometry(0.25, 0.16, 0.48), { at: [0, -0.24, 0.08] }); // foot
    kit.add("dark", new THREE.BoxGeometry(0.27, 0.05, 0.52), { at: [0, -0.33, 0.08] }); // sole
    kit.add(band >= 1 ? "metal" : "leather", new THREE.SphereGeometry(0.13, 7, 5, 0, TAU, 0, Math.PI / 2), { at: [0, -0.2, 0.3], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.7] }); // toe cap
    kit.add("trim", new THREE.TorusGeometry(0.155, 0.025, 4, 10), { at: [0, 0.32, -0.05], rot: [Math.PI / 2, 0, 0] }); // cuff
    if (band >= 2) kit.add("metal", new THREE.BoxGeometry(0.22, 0.24, 0.05), { at: [0, 0.06, 0.1] }); // shin plate
    if (band >= 4 || T?.touch === "wings") for (let f = 0; f < 3; f++) kit.add("metal", new THREE.BoxGeometry(0.04, 0.2 - f * 0.04, 0.015), { at: [0.17, 0.2 + f * 0.03, -0.14 - f * 0.04], rot: [0.4 + f * 0.2, 0.4, 0] });
    if (T?.touch === "wraps") for (let i = 0; i < 4; i++) kit.add("cloth", new THREE.TorusGeometry(0.155, 0.02, 3, 10), { at: [0, -0.1 + i * 0.1, -0.05], rot: [Math.PI / 2 + 0.15, 0, 0] });
    gem(kit, THREE, [0, 0.06, 0.13], 0.04 + band * 0.006, P, { rot: [Math.PI / 2, 0, 0] });
    return { view: "side" };
  },
  cape(kit, THREE, P, band, T) {
    const g = new THREE.PlaneGeometry(0.9, 1.25, 8, 10), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), t = (0.62 - y) / 1.25; pos.setZ(i, Math.sin(x * 9) * 0.05 * t - Math.cos((x / 0.45) * Math.PI / 2) * 0.12); pos.setX(i, x * (0.75 + t * 0.45)); }
    kit.add("cloth", g);
    const hem = new THREE.PlaneGeometry(0.9, 0.08, 8, 1), hp = hem.attributes.position;
    for (let i = 0; i < hp.count; i++) { const x = hp.getX(i); hp.setX(i, x * 1.2); hp.setZ(i, Math.sin(x * 9 * 1.2 / 1.2) * 0.05 - Math.cos((x / 0.45) * Math.PI / 2) * 0.12 + 0.005); hp.setY(i, hp.getY(i) - 0.6); }
    kit.add("trim", hem);
    kit.add("trim", new THREE.CylinderGeometry(0.02, 0.02, 0.62, 5), { at: [0, 0.62, 0.02], rot: [0, 0, Math.PI / 2] });
    for (const side of [-1, 1]) kit.add("metal", new THREE.CylinderGeometry(0.07, 0.07, 0.03, 8), { at: [side * 0.3, 0.62, 0.05], rot: [Math.PI / 2, 0, 0] });
    for (const side of [-1, 1]) gem(kit, THREE, [side * 0.3, 0.62, 0.08], 0.03 + band * 0.004, P, { rot: [Math.PI / 2, 0, 0] });
    if (band >= 2 || T?.touch === "feathers") for (let i = 0; i < 7; i++) kit.add(T?.touch === "feathers" ? "cloth" : "trim", new THREE.BoxGeometry(0.035, 0.18, 0.01), { at: [(i - 3) * 0.12, 0.5, 0.06], rot: [0.2, 0, (i - 3) * 0.1] });
    if (T?.touch === "scales") for (let r = 0; r < 3; r++) for (let c = -2; c <= 2; c++) kit.add("metal", new THREE.ConeGeometry(0.05, 0.09, 4), { at: [c * 0.12, 0.3 - r * 0.12, 0.08], rot: [Math.PI, 0, 0] });
    return { view: "front" };
  },
  ring(kit, THREE, P, band, T, S) {
    // the band upright, a little turned, the setting on top
    kit.add("metal", new THREE.TorusGeometry(0.32, 0.07 * S.width, 6, 20), { rot: [0, 0.5, 0] });
    if (S.sides === 3) kit.add("trim", new THREE.TorusGeometry(0.32, 0.03, 4, 20), { rot: [0, 0.5, 0], scale: [1.12, 1.12, 1] });
    kit.add("trim", new THREE.CylinderGeometry(0.1, 0.14, 0.09, 8), { at: [0, 0.38, 0] });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; kit.add("metal", new THREE.BoxGeometry(0.02, 0.1, 0.02), { at: [Math.cos(a) * 0.09, 0.45, Math.sin(a) * 0.09], rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] }); }
    const stone = S.sides === 1 ? new THREE.IcosahedronGeometry(0.11 + band * 0.01, 0) : S.sides === 2 ? new THREE.DodecahedronGeometry(0.1 + band * 0.01, 0) : new THREE.OctahedronGeometry(0.12 + band * 0.012, 0);
    if (P.gem) kit.add("gem", stone, { at: [0, 0.5, 0], scale: [1, 0.85 * S.len, 1] });
    else { stone.dispose(); kit.add("trim", new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8), { at: [0, 0.45, 0] }); }
    if (band >= 2) for (const side of [-1, 1]) gem(kit, THREE, [side * 0.17, 0.36, 0.03], 0.035, P);
    return { view: "flat" };
  },
  necklace(kit, THREE, P, band, T, S) {
    kit.add("metal", new THREE.TorusGeometry(0.42, 0.018, 4, 24, Math.PI * 1.25), { at: [0, 0.18, 0], rot: [0, 0, -Math.PI * 1.125] });
    for (let i = 0; i < 12; i++) { const a = -Math.PI * 1.125 + (i / 11) * Math.PI * 1.25; kit.add("trim", new THREE.IcosahedronGeometry(0.025, 0), { at: [Math.cos(a) * 0.42, 0.18 + Math.sin(a) * 0.42, 0.01] }); }
    kit.add("metal", new THREE.CylinderGeometry(0.13 + band * 0.01, 0.13 + band * 0.01, 0.04, [6, 3, 8, 4][S.sides]), { at: [0, -0.32, 0], rot: [Math.PI / 2, 0, S.sides === 1 ? Math.PI : 0], scale: [S.width, S.len, 1] });
    if (P.gem) kit.add("gem", new THREE.OctahedronGeometry(0.09 + band * 0.01, 0), { at: [0, -0.32, 0.05], scale: [1, 1.3, 0.6] });
    else kit.add("trim", new THREE.CylinderGeometry(0.08, 0.08, 0.05, 6), { at: [0, -0.32, 0.02], rot: [Math.PI / 2, 0, 0] });
    if (band >= 2) for (const side of [-1, 1]) kit.add("trim", new THREE.ConeGeometry(0.03, 0.12, 4), { at: [side * 0.14, -0.4, 0], rot: [0, 0, side * 0.7] });
    return { view: "flat" };
  },
  wings(kit, THREE, P, band, T) {
    // Two fans of feathers from the shoulders, the long primaries sweeping up and out, the coverts short.
    for (const side of [-1, 1]) {
      kit.add("metal", new THREE.CylinderGeometry(0.025, 0.018, 0.5, 5), { at: [side * 0.22, 0.12, 0], rot: [0, 0, -side * 1.15] }); // arm bone
      const feathers = 8 + band;
      for (let f = 0; f < feathers; f++) {
        const t = f / (feathers - 1), L = 0.72 - t * 0.38, a = side * (0.25 + t * 1.55); // from near upright to drooping outward
        const base = [side * (0.1 + t * 0.32), 0.16 + t * 0.06, -0.02 - t * 0.015];
        kit.add(f % 4 === 0 ? "trim" : "cloth", new THREE.BoxGeometry(0.075, L, 0.012), { at: [base[0] - Math.sin(a) * L / 2 * -1 * 1, base[1] + Math.cos(a) * L / 2, base[2]], rot: [0, 0, -a] });
      }
      for (let c = 0; c < 4; c++) kit.add("cloth", new THREE.BoxGeometry(0.06, 0.18, 0.014), { at: [side * (0.14 + c * 0.08), 0.16 - c * 0.01, 0.01], rot: [0, 0, side * (0.9 + c * 0.15)] }); // coverts
    }
    gem(kit, THREE, [0, 0.16, 0.04], 0.06 + band * 0.006, P);
    return { view: "front" };
  },
  trinket(kit, THREE, P, band, T, S) {
    kit.add("metal", new THREE.CylinderGeometry(0.3, 0.3, 0.06, [10, 6, 5, 8][S.sides]), { rot: [Math.PI / 2, 0, 0], scale: [S.width, 1, S.len] });
    kit.add("trim", new THREE.TorusGeometry(0.3, 0.025, 4, 16));
    kit.add("trim", new THREE.TorusGeometry(0.07, 0.02, 4, 10), { at: [0, 0.37, 0] });
    for (let i = 0; i < 4 + band; i++) { const a = (i / (4 + band)) * TAU; kit.add("dark", new THREE.BoxGeometry(0.03, 0.1, 0.01), { at: [Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0.035], rot: [0, 0, a] }); }
    if (P.gem) kit.add("gem", new THREE.OctahedronGeometry(0.09, 0), { at: [0, 0, 0.06], scale: [1, 1, 0.6] });
    else kit.add("trim", new THREE.CylinderGeometry(0.07, 0.07, 0.04, 8), { at: [0, 0, 0.04], rot: [Math.PI / 2, 0, 0] });
    return { view: "flat" };
  },
  auxiliary(kit, THREE, P, band, T, S) {
    // a relic: a crystal on a carved stand, ringed by a halo
    kit.add("metal", new THREE.CylinderGeometry(0.18, 0.26, 0.14, 6), { at: [0, -0.4, 0] });
    for (let i = 0; i < S.sides; i++) { const a = (i / Math.max(1, S.sides)) * TAU + 0.6; kit.add(P.gem ? "gem" : "trim", new THREE.OctahedronGeometry(0.08, 0), { at: [Math.cos(a) * 0.17, -0.2, Math.sin(a) * 0.17], rot: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], scale: [0.6, 1.5, 0.6] }); }
    kit.add("trim", new THREE.CylinderGeometry(0.12, 0.18, 0.1, 6), { at: [0, -0.28, 0] });
    kit.add(P.gem ? "gem" : "metal", new THREE.OctahedronGeometry(0.2, 0), { at: [0, 0.02, 0], scale: [0.7, 1.6, 0.7] });
    kit.add("trim", new THREE.TorusGeometry(0.3, 0.018, 4, 18), { at: [0, 0.05, 0], rot: [Math.PI / 2.6, 0, 0] });
    if (band >= 2) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; kit.add("metal", new THREE.ConeGeometry(0.04, 0.2, 4), { at: [Math.cos(a) * 0.2, -0.18, Math.sin(a) * 0.2], rot: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4] }); }
    return { view: "front" };
  },
  costume(kit, THREE, P, band, T, S) {
    // a robe on a bar: long body, wide sleeves, sash
    const profile = [[0.0, -0.8], [0.5, -0.8], [0.4, -0.3], [0.34, 0.1], [0.42, 0.4], [0.18, 0.52], [0.0, 0.52]].map(([x, y]) => new THREE.Vector2(x, y));
    kit.add("cloth", new THREE.LatheGeometry(profile, 10), { scale: [1, 1, 0.45] });
    for (const side of [-1, 1]) kit.add("cloth", new THREE.CylinderGeometry(0.1, 0.2 * S.width, 0.55, 7), { at: [side * 0.55, 0.18, 0], rot: [0, 0, side * 1.0] });
    if (S.sides >= 2) for (const side of [-1, 1]) kit.add("trim", new THREE.SphereGeometry(0.16, 8, 5, 0, TAU, 0, Math.PI / 2), { at: [side * 0.42, 0.42, 0], rot: [0, 0, -side * 0.5] }); // shoulder pieces
    kit.add("trim", new THREE.TorusGeometry(0.36, 0.05, 4, 14), { at: [0, -0.05, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.45, 1] });
    kit.add("trim", new THREE.BoxGeometry(0.06, 1.1, 0.03), { at: [0.06, -0.2, 0.2], rot: [0, 0, 0.05] });
    kit.add("leather", new THREE.CylinderGeometry(0.015, 0.015, 1.3, 4), { at: [0, 0.56, -0.02], rot: [0, 0, Math.PI / 2] });
    gem(kit, THREE, [0, -0.05, 0.2], 0.04 + band * 0.006, P, { rot: [Math.PI / 2, 0, 0] });
    return { view: "front" };
  },
};

// the "spikes" touch on the armor
const SPIKES = {
  helm: (kit, THREE) => spikeRow(kit, THREE, [-0.2, -0.07, 0.07, 0.2].map((x) => [x, 0.4 - Math.abs(x) * 0.4, 0.05]), 0.16),
  chest: (kit, THREE) => { for (const side of [-1, 1]) spikeRow(kit, THREE, [0.3, 0.42, 0.54].map((x) => [side * x, 0.46 + (0.54 - x) * 0.2, 0]), 0.14, [0, 0, -side * 0.4]); },
  gloves: (kit, THREE) => spikeRow(kit, THREE, [-0.1, 0, 0.1].map((x) => [x, -0.3, 0.17]), 0.1, [Math.PI / 2, 0, 0]),
  legs: (kit, THREE) => { for (const side of [-1, 1]) spikeRow(kit, THREE, [[side * 0.15, -0.04, 0.2]], 0.14, [Math.PI / 2, 0, 0]); },
  boots: (kit, THREE) => spikeRow(kit, THREE, [[0, 0.06, 0.16], [0, -0.06, 0.16]], 0.1, [Math.PI / 2, 0, 0]),
  cape: (kit, THREE) => spikeRow(kit, THREE, [[-0.3, 0.7, 0.05], [0.3, 0.7, 0.05]], 0.14),
  wings: (kit, THREE) => { for (const side of [-1, 1]) spikeRow(kit, THREE, [[side * 0.42, 0.3, 0]], 0.14, [0, 0, -side * 0.8]); },
};

/**
 * One picture's model: { group, view } (view: how the camera looks at it: "weapon", "flat", "front"
 * or "side"). `kind`: one of GEAR_PICTURE_KINDS; `rarity`: a key of GEAR_PICTURE_PALETTES; `band`:
 * 0 to 5; `theme`: a key of GEAR_PICTURE_THEMES (a named set) or null.
 */
export function buildGearPictureModel(THREE, { kind, rarity = "common", band = 0, theme = null, variant = 0 } = {}) {
  const make = KINDS[kind];
  if (!make) throw new Error("No picture model for " + kind);
  const named = theme ? GEAR_PICTURE_THEMES[theme] : null;
  if (theme && !named) throw new Error("No picture theme " + theme);
  const v = Math.max(0, Math.min(VARIANT_SHAPE.length - 1, Math.floor(Number(variant) || 0)));
  const T = named || (VARIANT_TOUCH[v] ? { touch: VARIANT_TOUCH[v] } : null);
  const palette = named || variantPalette(GEAR_PICTURE_PALETTES[rarity] || GEAR_PICTURE_PALETTES.common, v);
  // Ornament grows with the band and with the rarity: Legendary has one band only and still wears more than Rare.
  const boost = { common: 0, uncommon: 0, rare: 1, elite: 2, legendary: 4, heroic: 4, chosen: 4 }[named ? "rare" : rarity] ?? 0;
  const kit = makeKit(THREE, palette), b = Math.max(0, Math.min(5, Math.floor(band) + boost)), S = VARIANT_SHAPE[v];
  const info = make(kit, THREE, palette, b, T, S);
  if (T?.touch === "spikes") SPIKES[kind]?.(kit, THREE);
  let group = kit.finish();
  // armor and clothing of later versions are cut a little differently
  if (v && !["sword", "dual_blades", "bow", "sky", "ring"].includes(kind)) group.scale.set(0.92 + S.width * 0.08, 0.94 + S.len * 0.06, 1);
  if (info.pair) { // two daggers, crossed
    const pair = new THREE.Group(), other = group.clone(true);
    group.rotation.z = -0.55; other.rotation.z = 0.55; other.position.x = 0.02; other.position.z = -0.05;
    pair.add(group, other); group = pair;
  }
  group.name = `gear-picture-${kind}`;
  return { group, view: info.view };
}
