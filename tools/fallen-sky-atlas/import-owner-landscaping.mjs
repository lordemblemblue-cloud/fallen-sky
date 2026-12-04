// Copies the plant-building code of the owner's two landscaping pages into game modules, as written.
// Re-run it when the owner sends a new version of either page:
//   node tools/fallen-sky-atlas/import-owner-landscaping.mjs "<path>/3d_botanical_wood_structure_biome_viewer (1).html" "<path>/floraforge_translucent_landscaping_kit_webgpu_directx_12.html"
// Output (generated; never edit by hand):
//   src/components/game3d/worlds/fallenSkyAtlas/landscaping/ownerBotanicalTrees.mjs
//   src/components/game3d/worlds/fallenSkyAtlas/landscaping/ownerFloraForge.mjs
//
// Botanical page, kept: noise, bark / heartwood / wood-grain / foliage textures, the organic wood
// geometry, sumi-e ink outline, exposed roots, the multi-order branch builder with its snow mantles,
// and the six specimen builders. Left out: its renderer, camera, lights, orbit controls, explorer
// capsule, snowfall points and studio UI (the game has its own), and snapBranch / the animate loop,
// whose rules atlasLandscaping.mjs applies to the instanced trees (cited there line by line).
// FloraForge page, kept: species list, textures, materials, the leaf / petal geometries, the 15-species
// plant builder, the stone pavement tile and the curated garden layout. Left out: renderer, camera,
// lights, catalog / macro views, tools, balls, HUD; its wind / touch spring is applied by
// atlasLandscaping.mjs.
//
// Every change to the owner's text is a named patch below that must match exactly as often as stated,
// so a new page version that moves things fails loudly instead of silently.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [treesPath, floraPath] = process.argv.slice(2);
if (!treesPath || !floraPath) throw new Error("usage: node tools/fallen-sky-atlas/import-owner-landscaping.mjs <botanical.html> <floraforge.html>");
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = path.join(repo, "src/components/game3d/worlds/fallenSkyAtlas/landscaping");

const read = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n").split("\n");
const finder = (lines) => (needle, from = 0) => {
  const i = lines.findIndex((line, n) => n >= from && line.includes(needle));
  if (i < 0) throw new Error(`marker not found: ${needle}`);
  return i;
};
function patch(text, name, from, to, times = 1) {
  const count = text.split(from).length - 1;
  if (count !== times) throw new Error(`patch "${name}": expected ${times} match(es), found ${count}`);
  return text.split(from).join(to);
}

// ---------------------------------------------------------------- botanical trees
const T = read(treesPath);
const tf = finder(T);
const tA0 = tf("// Deterministic Pseudo-Random & 2D FBM Noise Utilities");
const tA1 = tf("// Scene, Camera & Renderer Setup");
const tB0 = tf("// Global State Arrays");
const tSnap0 = tf("// Snap Branch & Spawn Tumbling Wood Debris");
const tSnap1 = tf("// SPECIMEN 1: Split Dead Desert Snag") - 1; // the "// ====" line above it
const tB1 = tf("// Build All 6 Specimens Spaced Generously Along X-Axis");
let trees = [
  ...T.slice(tA0, tA1),
  ...T.slice(tB0, tSnap0),
  ...T.slice(tSnap1, tB1),
].join("\n");
// The page adds each specimen to its studio scene; here the builder only returns it.
trees = patch(trees, "no studio scene (specimens)", "      scene.add(group);\n", "", 6);
// Sakura petals go into the kit's petal group (the runtime reads their settings, it does not draw these).
trees = patch(trees, "petal group", "        scene.add(petal);\n", "        petalRoot.add(petal);\n");
// Detail knobs (all 1 / true = the page as written; atlasLandscaping.mjs records where it lowers them).
trees = patch(trees, "detail: wood segments",
  "      const geo = new THREE.CylinderGeometry(rTop, rBottom, length, radialSegs, heightSegs, false);",
  "      radialSegs = Math.max(5, Math.round(radialSegs * DETAIL.segments));\n" +
  "      heightSegs = Math.max(2, Math.round(heightSegs * DETAIL.segments));\n" +
  "      const geo = new THREE.CylinderGeometry(rTop, rBottom, length, radialSegs, heightSegs, false);");
trees = patch(trees, "detail: ink outline",
  "    function addSumiInkOutline(mesh, thickness = 1.032) {\n",
  "    function addSumiInkOutline(mesh, thickness = 1.032) {\n      if (!DETAIL.outline) return null;\n");
trees = patch(trees, "detail: roots",
  "      const rng = mulberry32(seed);\n      const rootGroup = new THREE.Group();\n      parentGroup.add(rootGroup);\n",
  "      const rng = mulberry32(seed);\n      const rootGroup = new THREE.Group();\n      if (!DETAIL.roots) return rootGroup;\n      parentGroup.add(rootGroup);\n");
trees = patch(trees, "detail: leaf cards",
  "      // Individual Detailed Foliage Cards (3x denser on Grassland trees)\n",
  "      // Individual Detailed Foliage Cards (3x denser on Grassland trees)\n" +
  "      if (leafCount > 0) leafCount = Math.max(1, Math.round(leafCount * DETAIL.leaves));\n      leafScale *= DETAIL.leafScale;\n");
trees = patch(trees, "detail: leaf card segments",
  "leafScale * (leafStyle === 'pine' ? 1.25 : 1.15), 2, 2);",
  "leafScale * (leafStyle === 'pine' ? 1.25 : 1.15), DETAIL.leafSegments, DETAIL.leafSegments);");
trees = patch(trees, "detail: branch collars",
  "      socketGroup.add(collarMesh);\n",
  "      socketGroup.add(collarMesh);\n      if (!DETAIL.collars) socketGroup.remove(collarMesh);\n");
trees = patch(trees, "detail: sub-branches", "      const secondaryCount = 2;", "      const secondaryCount = DETAIL.subBranches ? 2 : 0;");
trees = patch(trees, "detail: snow mantle segments",
  "            segLen * 0.94,\n            14,\n            12,\n",
  "            segLen * 0.94,\n            Math.max(5, Math.round(14 * DETAIL.segments)),\n            Math.max(2, Math.round(12 * DETAIL.segments)),\n");
// One copy of each procedural texture per page settings (the specimens are built once per detail level).
for (const fn of ["createBarkPBR", "createLongitudinalWoodGrain", "createFoliageTexture"]) {
  trees = patch(trees, `memo ${fn}`, `function ${fn}(`, `const ${fn} = memoTexture("${fn}", (args) => ${fn}Raw(args));\n    function ${fn}Raw(`);
}
// Shared-geometry note: the page builds one new snow material per branch; all are the same colour and
// roughness, so the bake treats them as one (atlasLandscaping.mjs).

const treesOut = `// GENERATED by tools/fallen-sky-atlas/import-owner-landscaping.mjs from the owner's page
// "${path.basename(treesPath)}" (lines ${tA0 + 1}-${tA1}, ${tB0 + 1}-${tSnap0}, ${tSnap1 + 1}-${tB1}).
// Do not edit: re-run the tool. The owner's code is unchanged except for the named patches in the tool
// (no studio scene, a petal group, detail knobs that default to the page, one copy of each texture).
/* eslint-disable */

/**
 * The owner's six botanical specimens. \`options.document\` makes the canvases (the browser's by default).
 * build(index, detail) builds specimen \`index\` (0 snag, 1 acacia, 2 oak, 3 sakura, 4 tree snowman,
 * 5 alpine pine) at the origin and returns the page's treeData record (group, branches, ...).
 */
export function createOwnerBotanicalTrees(THREE, options = {}) {
  const document = options.document ?? globalThis.document;
  const PAGE_DETAIL = { segments: 1, leaves: 1, leafScale: 1, leafSegments: 2, roots: true, outline: true, collars: true, subBranches: true };
  const DETAIL = { ...PAGE_DETAIL };
  const textureMemo = new Map();
  const memoTexture = (name, make) => (args) => {
    const key = name + JSON.stringify(args);
    if (!textureMemo.has(key)) textureMemo.set(key, make(args));
    return textureMemo.get(key);
  };
  const petalRoot = new THREE.Group();

${trees}

  const BUILDERS = [buildDesertDeadSnag, buildDesertScrubAcacia, buildGrasslandSumieOak,
    buildGrasslandSumieSakura, buildWinterTreeSnowman, buildWinterDustedPine];
  return {
    PAGE_DETAIL, trees, allBranches, sumiOutlineMat, heartwoodMats, petalRoot, driftingPetals,
    build(index, detail = {}) {
      Object.assign(DETAIL, PAGE_DETAIL, detail);
      BUILDERS[index](0);
      return trees[trees.length - 1];
    },
  };
}
`;

// ---------------------------------------------------------------- FloraForge
const F = read(floraPath);
const ff = finder(F);
const fSpecies0 = ff("const SPECIES_LIST = [");
const fSpecies1 = ff("];", fSpecies0) + 1;
const fTex0 = ff("function createLeafVenationTexture(");
const fTex1 = ff("// 4. SCENE (TRUE TRANSPARENT BACKGROUND)") - 1;
const fMat0 = ff("// Shared Botanical & Pavement Materials");
const fBuild1 = ff("// 6. FLOATING PAVEMENT TILES") - 1;
const fTile0 = ff("// Beveled Standalone Stone Pavement Tile");
const fTile1 = ff("function clearGarden()");
const fGarden0 = ff("function populateCuratedGarden()");
const fGarden1 = ff("function buildCatalogGrid()");
let flora = [
  ...F.slice(fSpecies0, fSpecies1), "",
  ...F.slice(fTex0, fTex1), "",
  ...F.slice(fMat0, fBuild1), "",
  ...F.slice(fTile0, fTile1), "",
  ...F.slice(fGarden0, fGarden1),
].join("\n");
flora = patch(flora, "tile: no studio group", "      pavementGroup.add(tg);\n", "");
flora = patch(flora, "plant: no studio group", "      gardenGroup.add(p.root);\n", "");
flora = patch(flora, "no studio stats", "updateStats();\n", "", 2);
flora = patch(flora, "garden: no studio clear", "      clearGarden();\n", "      gardenPlants.length = 0;\n      gardenPavements.length = 0;\n");

const floraOut = `// GENERATED by tools/fallen-sky-atlas/import-owner-landscaping.mjs from the owner's page
// "${path.basename(floraPath)}" (lines ${fSpecies0 + 1}-${fSpecies1}, ${fTex0 + 1}-${fTex1}, ${fMat0 + 1}-${fBuild1},
// ${fTile0 + 1}-${fTile1}, ${fGarden0 + 1}-${fGarden1}). Do not edit: re-run the tool. The owner's code is unchanged except for the
// named patches in the tool (no studio scene groups or stats).
/* eslint-disable */

/**
 * The owner's FloraForge kit: 15 plant species (buildPlantSpecies), the stone pavement tile
 * (createBeveledStoneTile) and the curated garden (populateCuratedGarden fills gardenPlants /
 * gardenPavements). \`options.document\` makes the canvases (the browser's by default).
 */
export function createOwnerFloraForge(THREE, options = {}) {
  const document = options.document ?? globalThis.document;
  const gardenPlants = [];
  const gardenPavements = [];

${flora}

  return {
    SPECIES_LIST, buildPlantSpecies, createBeveledStoneTile, populateCuratedGarden, gardenPlants, gardenPavements,
    materials: { stemMat, darkStemMat, woodyMat, leafMat, blueGreenLeafMat, fernLeafMat, silverLeafMat, hostaLeafMat,
      agaveMat, mossMat, tulipPetalMat, yellowPetalMat, sunflowerPetalMat, sunflowerDiscMat, lavenderMat, irisUpperMat,
      irisFallMat, whitePetalMat, rosePetalMat, plumeMat, thistlePurpleMat, lilacMat, hydrangeaBlueMat,
      hydrangeaPeriwinkleMat, poppyMat, stamenGoldMat, darkCenterMat, puffMat, stoneTileMat },
    geometries: { GEO_LANCE, GEO_PETAL_CUP, GEO_HEART_LEAF, GEO_SMALL_PETAL },
  };
}
`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "ownerBotanicalTrees.mjs"), treesOut);
fs.writeFileSync(path.join(outDir, "ownerFloraForge.mjs"), floraOut);
console.log("wrote ownerBotanicalTrees.mjs and ownerFloraForge.mjs");
