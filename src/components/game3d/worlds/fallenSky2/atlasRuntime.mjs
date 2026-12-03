import {FS2_WIND,selectFS2Updraft} from './windUpdraft.mjs';
// Owner atlas preview geometry, extracted into a native scene runtime. No demo camera, canvas, renderer or RAF.
import {MeshBVH, acceleratedRaycast} from 'three-mesh-bvh';
import {createAethelgard} from './aethel.mjs';
import {createKazehana} from './cryo.mjs';
import {createSirocco} from './sirocco.mjs';
import {GrassClusterSystem,LowPolyTreeSystem} from './foliage.mjs';
import {ProceduralEnvTextures as PreviewTextures,CarvedRockSystem,FoliagePropSystem} from './environment.mjs';
export function createFallenSky2Runtime(THREE,parent,{initialFocus={x:0,z:13},skyLoadRadius=500,skyUnloadRadius=650}={}){
 if(!parent?.add||!parent?.remove)throw new TypeError('Existing scene or scene group required');
 let plantSystems=[];
    // 0. PROCEDURAL 512x512 HIGH-FREQUENCY PBR TEXTURE GENERATOR
    //    Generates crisp normal & roughness maps for carved stone strata, serrated
    //    leaf midribs/veins, and coarse gravel dirt roads across the entire atlas.
    // ============================================================================
    class ProceduralEnvTextures {
      static _heightToNormalCanvas(heightField, size, strength) {
        const normalCanvas = document.createElement('canvas');
        normalCanvas.width = size;
        normalCanvas.height = size;
        const nCtx = normalCanvas.getContext('2d');
        const nImg = nCtx.createImageData(size, size);

        for (let y = 0; y < size; y++) {
          const yU = (y - 1 + size) % size;
          const yD = (y + 1) % size;
          for (let x = 0; x < size; x++) {
            const xL = (x - 1 + size) % size;
            const xR = (x + 1) % size;

            const dx = (heightField[y * size + xL] - heightField[y * size + xR]) * strength;
            const dy = (heightField[yU * size + x] - heightField[yD * size + x]) * strength;
            const dz = 1.0;
            const invLen = 1.0 / Math.hypot(dx, dy, dz);

            const idx = (y * size + x) * 4;
            nImg.data[idx] = ((dx * invLen) * 0.5 + 0.5) * 255;
            nImg.data[idx + 1] = ((dy * invLen) * 0.5 + 0.5) * 255;
            nImg.data[idx + 2] = ((dz * invLen) * 0.5 + 0.5) * 255;
            nImg.data[idx + 3] = 255;
          }
        }
        nCtx.putImageData(nImg, 0, 0);
        return normalCanvas;
      }

      static createRockMaps() {
        const size = 512;
        const heightField = new Float32Array(size * size);
        const roughCanvas = document.createElement('canvas');
        roughCanvas.width = size;
        roughCanvas.height = size;
        const rCtx = roughCanvas.getContext('2d');
        const rImg = rCtx.createImageData(size, size);

        const cracks = [];
        for (let i = 0; i < 28; i++) {
          cracks.push({
            x0: ((i * 73) % size),
            y0: ((i * 139) % size),
            ang: (i * 1.17) % (Math.PI * 2),
            len: 45 + (i % 7) * 18
          });
        }

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const h1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
            const grainFine = (h1 - Math.floor(h1)) * 2.0 - 1.0;
            const h2 = Math.sin(Math.floor(x / 4) * 39.346 + Math.floor(y / 4) * 11.135) * 24634.6345;
            const pitBlock = (h2 - Math.floor(h2)) * 2.0 - 1.0;
            const strata = Math.sin(y * 0.14 + Math.sin(x * 0.05) * 2.2) * 0.35;
            let h = grainFine * 0.42 + pitBlock * 0.38 + strata;

            for (let c = 0; c < cracks.length; c++) {
              const cr = cracks[c];
              const dx = x - cr.x0;
              const dy = y - cr.y0;
              const along = dx * Math.cos(cr.ang) + dy * Math.sin(cr.ang);
              if (along > 0 && along < cr.len) {
                const perp = Math.abs(-dx * Math.sin(cr.ang) + dy * Math.cos(cr.ang) + Math.sin(along * 0.15) * 3.0);
                if (perp < 2.2) h -= (1.0 - perp / 2.2) * 0.85;
              }
            }
            heightField[y * size + x] = h;

            const idx = (y * size + x) * 4;
            const rVal = grainFine > 0.92 ? 90 : THREE.MathUtils.clamp(Math.floor(195 - h * 34), 125, 245);
            rImg.data[idx] = rVal; rImg.data[idx + 1] = rVal; rImg.data[idx + 2] = rVal; rImg.data[idx + 3] = 255;
          }
        }
        rCtx.putImageData(rImg, 0, 0);

        const normalMap = new THREE.CanvasTexture(this._heightToNormalCanvas(heightField, size, 3.2));
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.set(3, 3);

        const roughnessMap = new THREE.CanvasTexture(roughCanvas);
        roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
        roughnessMap.repeat.set(3, 3);
        return { normalMap, roughnessMap };
      }

      static createFoliageMaps() {
        const size = 512;
        const heightField = new Float32Array(size * size);
        const roughCanvas = document.createElement('canvas');
        roughCanvas.width = size;
        roughCanvas.height = size;
        const rCtx = roughCanvas.getContext('2d');
        const rImg = rCtx.createImageData(size, size);

        for (let y = 0; y < size; y++) {
          const ny = y / size;
          for (let x = 0; x < size; x++) {
            const nx = Math.abs((x / size) * 2.0 - 1.0);
            const midrib = Math.exp(-nx * 18.0) * 0.85;
            const chevronPhase = (ny * 12.0 - nx * 7.5) * Math.PI * 2.0;
            const lateralVeins = Math.max(0, Math.sin(chevronPhase)) * (1.0 - nx * 0.6) * 0.45;
            const hash = Math.sin(x * 23.17 + y * 91.7) * 19341.23;
            const cell = (hash - Math.floor(hash)) * 0.25;
            const h = midrib + lateralVeins + cell;
            heightField[y * size + x] = h;

            const idx = (y * size + x) * 4;
            const rVal = THREE.MathUtils.clamp(Math.floor(148 - h * 42 + cell * 40), 75, 210);
            rImg.data[idx] = rVal; rImg.data[idx + 1] = rVal; rImg.data[idx + 2] = rVal; rImg.data[idx + 3] = 255;
          }
        }
        rCtx.putImageData(rImg, 0, 0);

        const normalMap = new THREE.CanvasTexture(this._heightToNormalCanvas(heightField, size, 3.0));
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
        const roughnessMap = new THREE.CanvasTexture(roughCanvas);
        roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
        return { normalMap, roughnessMap };
      }

      static createDirtRoadMaps() {
        const size = 512;
        const heightField = new Float32Array(size * size);
        const roughCanvas = document.createElement('canvas');
        roughCanvas.width = size;
        roughCanvas.height = size;
        const rCtx = roughCanvas.getContext('2d');
        const rImg = rCtx.createImageData(size, size);

        const pebbles = [];
        for (let i = 0; i < 420; i++) {
          pebbles.push({
            x: (i * 97.3) % size,
            y: (i * 151.7) % size,
            r: 2.2 + (i % 6) * 1.1,
            h: 0.45 + (i % 5) * 0.12
          });
        }

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const hash = Math.sin(x * 17.13 + y * 61.89) * 35713.91;
            const grit = (hash - Math.floor(hash)) * 2.0 - 1.0;
            const hashCoarse = Math.sin(Math.floor(x / 3) * 41.2 + Math.floor(y / 3) * 19.7) * 18421.3;
            const clod = (hashCoarse - Math.floor(hashCoarse)) * 2.0 - 1.0;
            let h = grit * 0.35 + clod * 0.3;

            for (let p = 0; p < pebbles.length; p++) {
              const pb = pebbles[p];
              let dx = Math.abs(x - pb.x);
              let dy = Math.abs(y - pb.y);
              if (dx > size * 0.5) dx = size - dx;
              if (dy > size * 0.5) dy = size - dy;
              const d = Math.hypot(dx, dy);
              if (d < pb.r) h += Math.cos((d / pb.r) * Math.PI * 0.5) * pb.h;
            }
            heightField[y * size + x] = h;

            const idx = (y * size + x) * 4;
            const rVal = THREE.MathUtils.clamp(Math.floor(215 - h * 45), 110, 248);
            rImg.data[idx] = rVal; rImg.data[idx + 1] = rVal; rImg.data[idx + 2] = rVal; rImg.data[idx + 3] = 255;
          }
        }
        rCtx.putImageData(rImg, 0, 0);

        const normalMap = new THREE.CanvasTexture(this._heightToNormalCanvas(heightField, size, 3.1));
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.set(4, 4);
        const roughnessMap = new THREE.CanvasTexture(roughCanvas);
        roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
        roughnessMap.repeat.set(4, 4);
        return { normalMap, roughnessMap };
      }

      static createTerrainMaps() {
        const size = 512;
        const heightField = new Float32Array(size * size);
        const roughCanvas = document.createElement('canvas');
        roughCanvas.width = size;
        roughCanvas.height = size;
        const rCtx = roughCanvas.getContext('2d');
        const rImg = rCtx.createImageData(size, size);

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const h1 = Math.sin(x * 14.37 + y * 53.19) * 31957.13;
            const micro = (h1 - Math.floor(h1)) * 2.0 - 1.0;
            const ridge = Math.sin(x * 0.08 + Math.cos(y * 0.07) * 2.5) * 0.4;
            const h = micro * 0.45 + ridge;
            heightField[y * size + x] = h;

            const idx = (y * size + x) * 4;
            const rVal = THREE.MathUtils.clamp(Math.floor(208 - h * 28), 140, 245);
            rImg.data[idx] = rVal; rImg.data[idx + 1] = rVal; rImg.data[idx + 2] = rVal; rImg.data[idx + 3] = 255;
          }
        }
        rCtx.putImageData(rImg, 0, 0);

        const normalMap = new THREE.CanvasTexture(this._heightToNormalCanvas(heightField, size, 2.2));
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.set(65, 65);
        const roughnessMap = new THREE.CanvasTexture(roughCanvas);
        roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
        roughnessMap.repeat.set(65, 65);
        return { normalMap, roughnessMap };
      }
    }

    const PBR_ROCK_MAPS = ProceduralEnvTextures.createRockMaps();
    const PBR_FOLIAGE_MAPS = ProceduralEnvTextures.createFoliageMaps();
    const PBR_ROAD_MAPS = ProceduralEnvTextures.createDirtRoadMaps();
    const PBR_TERRAIN_MAPS = ProceduralEnvTextures.createTerrainMaps();

    // ============================================================================
    // 1. CANON DATA REGISTERS: MAP01–MAP45, A01–A70, M01–M20, S/D QUESTS & 30 NPCs
    // ============================================================================

    const MAPS_DATA = [
      { code: 'MAP01', name: 'Regional World Atlas (2,000×2,000 m)', x: 0, z: 0, w: 2000, d: 2000, h: 195, cat: 'main', reality: 'All Realities', quests: ['M01–M20','S01–S55','D01–D50'], modules: ['A01','A70','A66'], type: 'atlas', desc: 'Master 2,000×2,000m regional coordinate datum locked to Wolfveil Central Fountain (0,0,0) with 8×8 250m cells and 64m LOD chunks.' },
      { code: 'MAP02', name: 'Opening Forest Road', x: 15, z: -210, w: 48, d: 120, h: 12, cat: 'main', reality: 'Preserved 15yo', quests: ['M01','S01','D02'], modules: ['A09','A27','A46','A50'], type: 'road_wagon', desc: '120m winding 4m dirt road, Aldren merchant wagon turnout (6×8m), 2.1×1.4×1.3m split mineral boulder, roadside lanterns & wooden stream bridge.' },
      { code: 'MAP03', name: 'Lunar Clearing', x: -75, z: -330, w: 46, d: 46, h: 14, cat: 'main', reality: 'Preserved / Overlap', quests: ['M01','M02','D03'], modules: ['A15','A62','A63'], type: 'lunar_clearing', desc: '32m bowl-shaped clearing rimmed by mystical blue-white lunar grass, Moon Goddess Sanctuary Dais, Fractured Silver Seal & 22m boss arena floor.' },
      { code: 'MAP04', name: 'Original City Evacuation', x: 380, z: -70, w: 180, d: 120, h: 20, cat: 'main', reality: 'Original 18yo Siege', quests: ['M03','S08'], modules: ['A35','A47','A51','A67'], type: 'siege_city', desc: '180×120m eastern siege district with charred façades, emergency refugee holds, guarded river barrier, siege barricades & navigable bypasses.' },
      { code: 'MAP05', name: 'Wolfveil Town & Oath Tree', x: 0, z: 0, w: 220, d: 180, h: 26, cat: 'main', reality: 'Shared Hub', quests: ['M02','M04','S02','S11'], modules: ['A19','A47','A52','A53','A55'], type: 'wolfveil_hub', desc: '220×180m walled civic hub: 14×14m central square, 5m Limestone Fountain at (0,0,0), 22m Bell Tower at (0,y,+35), luminous Oath Tree & Stone Arch Bridge (+70,y,0).' },
      { code: 'MAP06', name: 'West Root Woodland & Crypt', x: -290, z: -35, w: 95, d: 85, h: 18, cat: 'main', reality: 'Preserved / Shared', quests: ['M05','S14','D09'], modules: ['A20','A56','A58','A59'], type: 'woodland_crypt', desc: 'Dense western root canopy, bandit camp palisade, twin cave mouths, glowing crystal formations & ancient sunken crypt arch.' },
      { code: 'MAP07', name: 'Historical Archive', x: -48, z: 28, w: 18, d: 24, h: 14, cat: 'main', reality: 'Shared Hub', quests: ['M06','S15','D11'], modules: ['A48','A53','A55'], type: 'archive_hall', desc: '18×24m civic Historical Archive inside Wolfveil NW quarter with colonnaded courtyard and restricted lineage registry wing.' },
      { code: 'MAP08', name: 'Ritual Sanctuary / Overlap', x: -210, z: 95, w: 42, d: 42, h: 16, cat: 'main', reality: 'Bounded Overlap (M09/M10)', quests: ['M09','M10','D14'], modules: ['A63','A66','A62'], type: 'overlap_sanctuary', desc: '42×42m dual-resonance stone sanctuary housing a 16m central convergence seal, opposing 4m ritual gates, and dual protagonist echo markers.' },
      { code: 'MAP09', name: 'Original Mining Refuge', x: -450, z: 85, w: 110, d: 90, h: 24, cat: 'main', reality: 'Original 18yo Siege', quests: ['M07','S19'], modules: ['A28','A56','A50'], type: 'mine_refuge', desc: 'Terraced western quarry and fortified mine adit with heavy timber shoring braces, vertical ventilation shafts & warm amber refuge lanterns.' },
      { code: 'MAP10', name: 'Family Homes & Mine Revisit', x: -355, z: 175, w: 65, d: 55, h: 11, cat: 'main', reality: 'Shared / Paired', quests: ['M08','S21'], modules: ['A53','A09','A24'], type: 'family_homes', desc: 'Two distinct 10×14m timber-and-plaster family households connected by a quiet footpath leading toward the upper mine overlook.' },
      { code: 'MAP11', name: 'Hollow Mountain Memorial', x: -210, z: 510, w: 80, d: 85, h: 48, cat: 'main', reality: 'Shared', quests: ['M11','S27','D20'], modules: ['A37','A28','A63'], type: 'hollow_memorial', desc: 'High cleft mountain sanctuary featuring a carved 24×28m memorial court, mason timber scaffolding, and wind-carved monoliths.' },
      { code: 'MAP12', name: 'Neutral Hall & Three Camps', x: 0, z: 275, w: 130, d: 110, h: 20, cat: 'main', reality: 'Shared', quests: ['M12','M13','S30'], modules: ['A52','A53','A54'], type: 'neutral_hall', desc: '24×32m grand diplomatic hall flanked by three distinct faction courts—Akitsu (crimson), Tameri (gold), and Remoria (cobalt).' },
      { code: 'MAP13', name: 'Gate Fields', x: 235, z: 55, w: 180, d: 140, h: 14, cat: 'main', reality: 'Shared', quests: ['M04','S09'], modules: ['A09','A47','A51'], type: 'gate_fields', desc: '180×140m open eastern agricultural plains, caravan receiving yard, three converging roads, stone bridge & siege bypass.' },
      { code: 'MAP14', name: 'Border Town & Witness Refuge', x: 185, z: 295, w: 110, d: 90, h: 16, cat: 'main', reality: 'Shared', quests: ['M14','S32'], modules: ['A52','A53','A51'], type: 'border_town', desc: '110×90m compact northern border settlement featuring interconnected timber roof walkways, watch guardhouse & witness courtyard.' },
      { code: 'MAP15', name: 'Ridge Observatory', x: 165, z: 530, w: 54, d: 54, h: 32, cat: 'main', reality: 'Shared', quests: ['M15','D28'], modules: ['A37','A38','A63'], type: 'observatory', desc: 'High alpine ridge crest crowned by a 24m circular bronze-and-stone astronomical armillary observatory and six 4×4m sightline stations.' },
      { code: 'MAP16', name: 'Twelve Precinct', x: 0, z: 665, w: 110, d: 95, h: 28, cat: 'main', reality: 'Shared Finale', quests: ['M16','M17','D35'], modules: ['A52','A63','A48'], type: 'twelve_precinct', desc: '110×95m grand Twelve-Deity sanctuary featuring a processional colonnade and three consecrated 14×18m divine seal courts.' },
      { code: 'MAP17', name: 'Threshold Ring', x: 0, z: 835, w: 72, d: 72, h: 30, cat: 'main', reality: 'Convergence Finale', quests: ['M18','M19','M20'], modules: ['A63','A66','A62'], type: 'threshold_ring', desc: '32m northernmost convergence stone ring with interleaved Preserved/Original twin approaches, memory review court & Ending A/B portals.' },
      { code: 'MAP18', name: 'Restored World Arrival (Ending A)', x: -65, z: 895, w: 48, d: 48, h: 18, cat: 'aerial', reality: 'Restored Ending A', quests: ['M20'], modules: ['A66','A24','A63'], type: 'ending_a', desc: 'Golden dawn arrival terrace celebrating Ending A—repaired white limestone arches, blooming sanctuary beds, and healed sky.' },
      { code: 'MAP19', name: 'Fused World Coda (Ending B)', x: 65, z: 895, w: 48, d: 48, h: 18, cat: 'aerial', reality: 'Fused Ending B', quests: ['M20'], modules: ['A66','A63','A55'], type: 'ending_b', desc: 'Twilight indigo-amber reconciliation shrine for Ending B—harmonized twin-reality masonry and guardian healer lantern.' },
      { code: 'MAP20', name: 'Third Reality (Neutral Survey Cell)', x: -860, z: 860, yOverride: 155, w: 30, d: 30, h: 8, cat: 'aerial', reality: 'Unplaced Neutral Cell', quests: ['D50'], modules: ['A01','A66','A70'], type: 'neutral_cell', desc: 'Isolated 30×30m off-atlas neutral survey cell suspended above NW horizon per canon non-overlap governance rules.' },
      { code: 'MAP21', name: 'Forest Spring & River Bend', x: 145, z: -185, w: 58, d: 52, h: 10, cat: 'side', reality: 'Preserved / Shared', quests: ['S03','D04'], modules: ['A44','A46','A55'], type: 'spring_bend', desc: 'Sacred Wolf’s Water stone well, tranquil turquoise river bend arch, timber fishing pier & low wooden rails.' },
      { code: 'MAP22', name: 'Silent Waterfall', x: -215, z: -245, w: 64, d: 64, h: 34, cat: 'side', reality: 'Shared', quests: ['S05','D06'], modules: ['A28','A45','A56','A61'], type: 'waterfall', desc: 'Layered basalt cliff strata with an animated cyan Waterfall, misty plunge pool, and concealed behind-water cave mouth.' },
      { code: 'MAP23', name: 'Sunken Temple & Lake', x: 330, z: -310, w: 120, d: 90, h: 18, cat: 'side', reality: 'Shared', quests: ['S12','D12'], modules: ['A44','A52','A55'], type: 'sunken_temple', desc: '120×90m translucent turquoise lake cradling half-submerged fluted temple columns, weathered bronze bell tower & timber boat dock.' },
      { code: 'MAP24', name: 'Woodland Shrine, Aethelgard Ruins & Vortex', x: -145, z: 195, w: 86, d: 82, h: 18, cat: 'side', reality: 'Preserved / Restored', quests: ['S16','D15'], modules: ['A24','A44','A53','A63'], type: 'woodland_shrine', desc: 'Emerald grass meadow beside the Sumi-e Wind Vortex housing the Aethelgard Cyclopean Ruins (megalithic trilithon arches, dry-stone dwellings, rotating golden astrolabe rings, glowing chrono-crystal shrine & gnarled sky-trees).' },
      { code: 'MAP25', name: 'Old Watchtower & Cemetery', x: -175, z: -120, w: 56, d: 56, h: 16, cat: 'side', reality: 'Shared', quests: ['S06','D07'], modules: ['A51','A27','A50'], type: 'watchtower', desc: '12m weathered stone watchtower with brass telescope observation deck overlooking terraced ancestral memorial stones.' },
      { code: 'MAP26', name: 'Mountain Forge & Inverted Cavern', x: -410, z: 430, w: 76, d: 70, h: 28, cat: 'side', reality: 'Shared', quests: ['S28','D22'], modules: ['A37','A56','A59'], type: 'mountain_forge', desc: 'Basalt mountain smithy glowing with molten ember crucibles, ore stock yard, and dramatic inverted stalactite cavern arch.' },
      { code: 'MAP27', name: 'Sanctuary Pass & Ridge Shrine', x: -85, z: 410, w: 64, d: 78, h: 24, cat: 'side', reality: 'Shared', quests: ['S25','D19'], modules: ['A37','A52','A50'], type: 'sanctuary_pass', desc: 'Narrow wind-swept mountain pass linking Neutral Hall to the northern peaks with a stone watch post and ridge shrine court.' },
      { code: 'MAP28', name: 'Tameri Water & Clinic', x: 370, z: 205, w: 100, d: 64, h: 14, cat: 'side', reality: 'Shared', quests: ['S22','D17'], modules: ['A30','A44','A53'], type: 'tameri_canal', desc: '100m carved sandstone aqueduct canal, rotary waterwheel pump bay, neutral field clinic & oasis spring.' },
      { code: 'MAP29', name: 'Remoria Hillside & Marsh Fort', x: 555, z: 125, w: 92, d: 84, h: 18, cat: 'side', reality: 'Shared', quests: ['S24','D18'], modules: ['A51','A46','A54'], type: 'marsh_fort', desc: 'Cobalt-bannered Remoria hillside work yard and stilted marshland fort linked by raised timber boardwalks & heavy gate brace.' },
      { code: 'MAP30', name: 'Trade Ridge & Neutral Limestone Cave', x: 465, z: 340, w: 84, d: 72, h: 22, cat: 'side', reality: 'Shared', quests: ['S33','D24'], modules: ['A09','A60','A28'], type: 'limestone_cave', desc: 'High merchant caravan ridge road with covered wagon rest stop and pale karst limestone shelter cave.' },
      { code: 'MAP31', name: 'Hamlet & Storm Cliff', x: 690, z: 260, w: 78, d: 70, h: 26, cat: 'side', reality: 'Shared', quests: ['S35','D26'], modules: ['A28','A53','A50'], type: 'storm_cliff', desc: 'Salt-sprayed eastern cliffside fishing hamlet with reinforced stone storm shelter overlooking the outer sea & Eastern Ocean Wind Vortex.' },
      { code: 'MAP32', name: 'Lunar Vault & Pilgrim Cave', x: 355, z: 455, w: 76, d: 76, h: 22, cat: 'side', reality: 'Shared', quests: ['S37','D30'], modules: ['A63','A56','A59'], type: 'lunar_vault', desc: 'Sunken ravine approach leading into three concentric silver-etched stone rings, sealed Lunar Vault portal & pilgrim grotto.' },
      { code: 'MAP33', name: 'Lunar Spring & Roadside Grotto', x: 265, z: 385, w: 48, d: 48, h: 12, cat: 'side', reality: 'Preserved / Shared', quests: ['S31','D25'], modules: ['A44','A50','A60'], type: 'lunar_spring', desc: 'Luminous pale limestone spring basin and lantern-lit roadside grotto offering rest along the northern pilgrim trail.' },
      { code: 'MAP34', name: 'Mountain Gorge & Ravine', x: -310, z: 650, w: 96, d: 80, h: 42, cat: 'side', reality: 'Shared', quests: ['S39','D33'], modules: ['A05','A47','A46'], type: 'gorge_bridges', desc: 'Deep V-cut alpine ravine spanned by both a dramatic 50m high stone gorge arch and a lower 12m timber public crossing.' },
      { code: 'MAP35', name: 'Frontier Store & Original Depot', x: 560, z: -35, w: 68, d: 62, h: 14, cat: 'side', reality: 'Shared / Original', quests: ['S18','D16'], modules: ['A53','A54','A51'], type: 'depot_store', desc: 'Eastern frontier timber general store paired with a 35×45m supply depot yard and wagon loading bay.' },
      { code: 'MAP36', name: 'Twin Writing Sanctuaries', x: -480, z: -160, w: 54, d: 44, h: 12, cat: 'side', reality: 'Shared', quests: ['S20','D21'], modules: ['A53','A24','A50'], type: 'twin_sanctuaries', desc: 'Paired 12×16m tranquil timber-and-stone calligraphy & chronicle pavilions set beside a reflective garden pond.' },
      { code: 'MAP37', name: 'Eastern Marsh & Desert Escarpment', x: 660, z: -280, w: 110, d: 95, h: 20, cat: 'side', reality: 'Shared', quests: ['S40','D36'], modules: ['A30','A31','A44'], type: 'desert_marsh', desc: 'Striking ecotone where wind-rippled golden desert dunes meet a misty reed marshland, lookout tower, and the Golden Dune Wind Vortex.' },
      { code: 'MAP38', name: 'Snow Ridge & Plateau', x: -520, z: 730, w: 115, d: 100, h: 52, cat: 'side', reality: 'Shared', quests: ['S42','D39'], modules: ['A36','A37','A56'], type: 'snow_plateau', desc: 'Glaciated NW alpine snow & ice peaks with a rising geothermal steam vent cave, stone windbreak, and the Astral Ridge Snow Wind Vortex.' },
      { code: 'MAP39', name: 'Bamboo Slope & Coastal Shoulder', x: 760, z: 55, w: 95, d: 90, h: 22, cat: 'side', reality: 'Shared', quests: ['S44','D42'], modules: ['A22','A28','A46'], type: 'bamboo_coast', desc: 'Terraced emerald bamboo grove descending to a sculpted coastal wave arch and wooden evacuation harbor pier.' },
      { code: 'MAP40', name: 'Wolfveil Canopy & Desert Observatory', x: 610, z: -470, w: 68, d: 68, h: 20, cat: 'side', reality: 'Shared', quests: ['S46','D44'], modules: ['A30','A63','A19'], type: 'desert_observatory', desc: '32×36m sandstone solar/mirror dial court (18m diameter ring) paired with elevated archery canopy platforms.' },
      { code: 'MAP41', name: 'Abandoned City Quarter', x: 510, z: -175, w: 88, d: 82, h: 16, cat: 'side', reality: 'Original / Shared', quests: ['S48','D46'], modules: ['A48','A49','A53'], type: 'abandoned_quarter', desc: 'Weathered silver-gray & brick paved urban ruins with a chalk-marked sanctuary doorway and sunken cellar court.' },
      { code: 'MAP42', name: 'Hidden Sky Mountain & Gliding Ridge', x: -120, z: -420, yOverride: 145, w: 60, d: 50, h: 24, cat: 'aerial', reality: 'Aerial Shelf (A40/A41)', quests: ['S43','D01','D49'], modules: ['A40','A41','A42'], type: 'sky_mountain', desc: 'Elevated aerial realm (+145m/+165m) with Sumi-e cloud strata, 14×11m launch deck, 26×18m landing shelf, three sky glints & sword recess.' },
      { code: 'MAP43', name: 'Hidden Sanctuary Garden', x: -250, z: 750, w: 52, d: 52, h: 16, cat: 'aerial', reality: 'Secret Sanctuary', quests: ['S55','D50'], modules: ['A24','A52','A55'], type: 'hidden_garden', desc: 'Secluded northern terraced stone arch and luminous botanical sanctuary beds tended in secret.' },
      { code: 'MAP44', name: 'Public Village Settlement', x: -540, z: -340, w: 96, d: 88, h: 15, cat: 'side', reality: 'Preserved / Shared', quests: ['S50','D48'], modules: ['A53','A44','A09'], type: 'village_mill', desc: 'Peaceful SW agricultural settlement featuring an animated rotating timber watermill wheel, village green & 5m farm road.' },
      { code: 'MAP45', name: 'All-Map Collision, NavMesh & Streaming Audit', x: 0, z: -90, w: 2000, d: 2000, h: 195, cat: 'aerial', reality: 'Diagnostic Layer', quests: ['QA-ALL'], modules: ['A69','A70'], type: 'qa_audit', desc: 'Full-atlas technical verification mode inspecting collider bounds, 64m chunk streaming seams (0.0mm), and NavMesh connectivity.' }
    ];

    // Complete 70 Procedural A-Series Modules Registry (A01–A70)
    const MODULES_DATA = [
      ['A01','Terrain Foundation','Base 64×64m Watertight Heightfield Tile','64×64×1m'],
      ['A02','Terrain Foundation','Multi-Layer Additive/Smooth Sculpt Stack','64×64×32m'],
      ['A03','Terrain Foundation','Rolling Meadow & Lowland Knoll Landform','64×64×14m'],
      ['A04','Terrain Foundation','Terraced Agricultural & Foothill Steppe','64×64×18m'],
      ['A05','Terrain Foundation','V-Cut Mountain Gorge & Ravine Cut','96×64×42m'],
      ['A06','Terrain Foundation','Riverbed & Shallow Ford Channel','64×24×6m'],
      ['A07','Terrain Foundation','Bowl-Shaped Sanctuary Clearing Basin','48×48×8m'],
      ['A08','Terrain Foundation','Chunk Edge Seam Stitcher (0.0mm Lock)','64×64×1m'],
      ['A09','Roads & Paths','4m Crowned Dirt Forest Road Spline','24×4×0.4m'],
      ['A10','Roads & Paths','5m Rural Cart & Caravan Track','24×5×0.5m'],
      ['A11','Roads & Paths','Mountain Switchback Stepped Trail','18×3.5×6m'],
      ['A12','Roads & Paths','Roadside Drainage Ditch & Verge','24×6×0.8m'],
      ['A13','Roads & Paths','Merchant Wagon Turnout Pocket','8×6×0.5m'],
      ['A14','Foliage & Flora','Sumi-e Emerald Meadow Grass Tuft','1.2×1.2×0.8m'],
      ['A15','Foliage & Flora','Mystical Blue-White Lunar Grass Blade Cluster','1.4×1.4×1.1m'],
      ['A16','Foliage & Flora','Golden Autumn Steppe Reed Clump','1.5×1.5×1.6m'],
      ['A17','Foliage & Flora','Layered Forest Bush & Undergrowth Patch (PBR)','2.4×2.4×1.4m'],
      ['A18','Foliage & Flora','Fallen Hollow Log & Root Snag','5.5×1.4×1.3m'],
      ['A19','Foliage & Flora','Ancient Wolfveil Oath Tree (Luminous Canopy)','18×18×24m'],
      ['A20','Foliage & Flora','Temperate Broadleaf Canopy Tree','7×7×11m'],
      ['A21','Foliage & Flora','Highland Conifer Pine Tree','5×5×14m'],
      ['A22','Foliage & Flora','Terraced Emerald Bamboo Culm Stand','4×4×12m'],
      ['A23','Foliage & Flora','Gnarled Deadwood Siege Snag','5×5×9m'],
      ['A24','Foliage & Flora','Sanctuary Wildflower & Herb Bed (PBR)','4×2.5×0.9m'],
      ['A25','Rocks & Cliffs','Carved Crag Stone Boulder (Voronoi PBR)','2.8×2.2×1.9m'],
      ['A26','Rocks & Cliffs','River Cobble & Shoal Cluster','3.5×3.0×0.7m'],
      ['A27','Rocks & Cliffs','Split Mineral Survey Boulder','2.1×1.4×1.3m'],
      ['A28','Rocks & Cliffs','Layered Basalt Cliff Escarpment Wall','24×8×18m'],
      ['A29','Rocks & Cliffs','Natural Stone Overhang & Arch','14×6×11m'],
      ['A30','Biomes & Peaks','Tameri Sandstone Escarpment Shelf','32×24×10m'],
      ['A31','Biomes & Peaks','Wind-Rippled Golden Desert Dune','28×20×7m'],
      ['A32','Biomes & Peaks','Desert Salt Flat & Cracked Pan','32×32×0.5m'],
      ['A33','Biomes & Peaks','Arid Canyon Pillar & Butte','12×12×22m'],
      ['A34','Biomes & Peaks','Oasis Palm & Reed Rim','10×10×8m'],
      ['A35','Biomes & Peaks','Scorched Siege Ash & Charcoal Patch','16×16×0.3m'],
      ['A36','Biomes & Peaks','Alpine Glaciated Snow & Ice Drift','32×32×12m'],
      ['A37','Biomes & Peaks','Prominent Cleft Alpine Peak Massif','90×90×65m'],
      ['A38','Biomes & Peaks','Astronomical High Ridge Saddle','48×32×18m'],
      ['A39','Biomes & Peaks','Coastal Wave-Cut Cliff & Sea Arch','36×18×16m'],
      ['A40','Aerial & Sky','Hidden Sky Mountain Floating Shelf','60×50×24m'],
      ['A41','Aerial & Sky','High Gliding Launch & Landing Ridge','26×18×12m'],
      ['A42','Aerial & Sky','Sumi-e Volumetric Cloud Strata & Wind Vortex','45×45×135m'],
      ['A43','Water & Bridges','Animated Azure River Stream Ribbon','64×12×1.5m'],
      ['A44','Water & Bridges','Translucent Turquoise Lake Basin','120×90×4m'],
      ['A45','Water & Bridges','Animated Cyan Waterfall & Mist Plunge Pool','16×16×28m'],
      ['A46','Water & Bridges','Timber Plank Stream Crossing Bridge','12×4.5×3.2m'],
      ['A47','Water & Bridges','Civic Vosges Stone Arch Bridge','28×8×9.5m'],
      ['A48','Civic & Architecture','Cut Limestone Flagstone Plaza Paving','14×14×0.3m'],
      ['A49','Civic & Architecture','Weathered Silver-Brick Quarter Paving','12×12×0.3m'],
      ['A50','Civic & Architecture','Timber & Iron Roadside Lantern Post','0.8×0.8×3.4m'],
      ['A51','Civic & Architecture','Walled Town Palisade & Siege Barrier','18×2.5×6.5m'],
      ['A52','Civic & Architecture','Fortified Stone Gateway & Sanctuary Arch','10×4.5×8.5m'],
      ['A53','Civic & Architecture','Modular Timber-Plaster Wolfveil House','10×14×9.5m'],
      ['A54','Civic & Architecture','Woven Canopy Market Stall & Cargo Props','4.5×3.2×3.4m'],
      ['A55','Civic & Architecture','Wolfveil Central Fountain & Bell Tower Kit','5×5×22m'],
      ['A56','Subterranean & Sacred','Framed Rock Cave Mouth Portal','9×7×6.5m'],
      ['A57','Subterranean & Sacred','Timber-Braced Mine Tunnel Segment','6×8×4.5m'],
      ['A58','Subterranean & Sacred','Subterranean Crypt Vault Chamber','16×16×8m'],
      ['A59','Subterranean & Sacred','Luminous Cyan/Amber Cavern Crystal Cluster','2.6×2.4×3.2m'],
      ['A60','Subterranean & Sacred','Pale Karst Limestone Shelter Grotto','18×14×7.5m'],
      ['A61','Subterranean & Sacred','Concealed Behind-Waterfall Cave Passage','8×10×5.5m'],
      ['A62','Subterranean & Sacred','22m Clear Boss & Ritual Arena Floor','22×22×0.6m'],
      ['A63','Subterranean & Sacred','Moon Goddess Sanctuary Dais & Silver Seal','16×16×2.4m'],
      ['A64','Systems & Pipeline','Sumi-e Vertex Pigment & PBR Normal Shader','Global'],
      ['A65','Systems & Pipeline','Dynamic Sun/Moon Hemisphere Sky Rig','Global'],
      ['A66','Systems & Pipeline','5-State Paired Reality World Switcher','Global'],
      ['A67','Systems & Pipeline','Siege Ash, Ember & Lunar Mote VFX Emitter','Global'],
      ['A68','Systems & Pipeline','Snap-to-Terrain Prefab Placement Anchor','Interactive'],
      ['A69','Systems & Pipeline','Simplified NavMesh & Box/Cylinder Collider','Diagnostic'],
      ['A70','Systems & Pipeline','2,000m Regional Atlas & Portal Graph Master','2000×2000m']
    ].map(([code, cat, name, dims]) => ({ code, cat, name, dims }));

    // Complete 125-Item Story Anchor Register: M01–M20 Main Quests + S01–S55 Side Quests + D01–D50 Discoveries
    const MAIN_QUESTS_RAW = [
      ['M01','The Journey Home','MAP02','Merchant encounter, 15–25m road sightline cues, safe approach & arrival transition.'],
      ['M02','The Broken Seal','MAP03','Moon Goddess introduction, broken silver seal dais, clues & voluntary readiness.'],
      ['M03','The Fractured Beast','MAP03','Wolf/dragon vessel transformation, 22m boss arena lanes, defeat evidence & aftermath.'],
      ['M04','The Forgotten War','MAP04','Original-world siege outskirts, refugee gathering holds, armory & evacuation route.'],
      ['M05','The Silver Path','MAP04','Guarded river barrier crossing, canonical single death, shared life force & M06 wake handoff.'],
      ['M06','A Life Forgotten','MAP05','Wolfveil town awakening, Fountain (0,0,0) & Oath Tree introduction without faction lock.'],
      ['M07','The Mark of a Forgotten Age','MAP06','Twin West Root caves: fresh incision vs weathered personal mark paired across realities.'],
      ['M08','The Missing History','MAP07','Crest vs personal marks, public desk notice & lawful private registry access.'],
      ['M09','Beneath the Silver Veil','MAP08','Voluntary 16m seal contact, original witness station & bounded overlap chronology.'],
      ['M10','Against the Divine','MAP08','Two physical protagonist bodies in shared 42×42m sanctuary, rescue & separate exits.'],
      ['M11','Those Left Behind','MAP09','Functional ventilation shafts, medicine handover & protected refugee routes.'],
      ['M12','A Song I Know','MAP10','Two distinct 10×14m households sharing motif not identity, melody & mine revisit.'],
      ['M13','The Sanctuary That Remembers','MAP11','Hollow Mountain carved memorial names, roof defense corridor & safe civilian escort.'],
      ['M14','Three Arrows','MAP12','Neutral diplomatic hall & three faction courts; independent evidence, unconfirmed culprit.'],
      ['M15','A War That Should Not Be','MAP13','Gate Fields local incident, three independent civilian arrivals & bridge/bypass defense.'],
      ['M16','When the Forgotten Speak','MAP14','Border town witness protection, private guardroom consent & original signal verification.'],
      ['M17','Two Skies, One Wound','MAP15','Six astronomical observation anchors, west stairs defense & bounded sky fracture.'],
      ['M18','The Twelve and the Price','MAP16','Three consecrated seal-account courts, survivor testimony & route preparation.'],
      ['M19','The Last Silver Thread','MAP17','Interleaved reality approaches, evacuation receipts, final review court & branch commit.'],
      ['M20','Where Pain Becomes Peace','MAP18','Ending A Restored arrival (MAP18) & Ending B Fused coda shrine (MAP19) continuation.']
    ];

    const SIDE_QUESTS_RAW = [
      ['S01','Roadside Robbery','MAP02','Witness robbery pocket off main trail; negotiate, intervene or retreat safely.'],
      ['S02','The Thief’s Treasure','MAP06','West Root camp cache & custody choice independent of S01.'],
      ['S03','The One Who Waited','MAP06','West Root crypt offering, Eryndor spirit testimony & authorized archive account.'],
      ['S04','Sworn at the Gate','MAP05','Voluntary Oath Tree public introduction & optional registry entry.'],
      ['S05','Three Travelers','MAP13','Three distinct Gate Fields rescues with safe retries and receiving yard arrivals.'],
      ['S06','Noon at the Fountain','MAP05','Wolfveil central fountain parley with Mediator Sable Vey.'],
      ['S07','The Wolf at the Well','MAP21','Forest spring animal aid & hunter Thoren Ashwood encounter.'],
      ['S08','Letters Under the Bridge','MAP21','Recover dry letters beneath river-bend bridge & complete courier delivery.'],
      ['S09','The Miner Who Drew a Door','MAP06','West Root cliff exterior inspection & report with Miner Doran Ironroot.'],
      ['S10','Water Behind Water','MAP22','Behind-waterfall cave passage, drain & lantern checks with safe dry ledge.'],
      ['S11','The Bell Below','MAP23','Diver Neris Tideborne request & Sunken Temple bell chamber inspection.'],
      ['S12','The Empty Shrine','MAP24','Woodland shrine offering, aid niche & keeper Selene Ashveil restitution.'],
      ['S13','The Page That Wasn’t Burned','MAP07','Historical Archive unburned fragment comparison, consent & return.'],
      ['S14','The Tree That Grew Too Soon','MAP24','Clear river-meadow irrigation sluice & verify water reaches garden beds.'],
      ['S15','The Quiet Watch','MAP25','Old Watchtower brass telescope repair & astronomer acknowledgment.'],
      ['S16','Medicine for the Deep','MAP09','Gather & deliver medical supplies to healer station in Original Mining Refuge.'],
      ['S17','The Child’s Wooden Bird','MAP09','Assist wooden-bird toy repair at refuge bench & return to Luma Everlight.'],
      ['S18','The Road of Chalk','MAP09','Mark mine exit circuit with chalk & escort refugees safely to hold.'],
      ['S19','A Bed for the Stranger','MAP05','Hearthwood Inn bed allocation & paired original shelter cot preparation.'],
      ['S20','The Nameless Grave','MAP25','Cemetery ledger comparison & quiet spirit alcove tablet placement.'],
      ['S21','The Smith’s Last Order','MAP26','Mountain forge stock allocation, bracket pin repair & blade completion.'],
      ['S22','The Cavern of Returning Steps','MAP26','Survey public walking route through Inverted Cavern & hand over corrected map.'],
      ['S23','Names in Stone','MAP11','Hollow Mountain preserved survey & active original worksite scaffolding aid.'],
      ['S24','The Night Watch’s Debt','MAP27','Sanctuary pass token report & original watch station guard relief.'],
      ['S25','The Lantern Procession','MAP05','Wolfveil lantern preparation & evening procession route to gate.'],
      ['S26','The Broken Akitsu Seal','MAP12','Verify Akitsu depot seal forgery & restore diplomatic evidence custody.'],
      ['S27','Tameri’s Water','MAP28','Repair both canal gate and refugee rotary pump bay; verify water flow.'],
      ['S28','Remoria’s Missing Banner','MAP29','Inspect weave, seam & issue ledger in Remoria hillside banner yard.'],
      ['S29','Three Accounts','MAP12','Synthesize two eligible faction investigations at Neutral Hall with Sable Vey.'],
      ['S30','The Caravan Without Flags','MAP30','Resolve Trade Ridge merchant dispute, escort hold & Gate Fields arrival.'],
      ['S31','The Disputed Spring','MAP28','Inspect & repair border spring channel and fair water allocation.'],
      ['S32','The Arrow Maker','MAP12','Audit workshop fletching tally, dispatches & loss ledger without guilt assumption.'],
      ['S33','The Physician’s Truce','MAP28','Deliver medical supplies to neutral Tameri clinic & debrief Healer Amara.'],
      ['S34','A Wall for Everyone','MAP29','Coordinate Gate Fields & marsh fort shelter repairs and civilian admissions.'],
      ['S35','The Price of a Rumor','MAP14','Conduct border market interviews, courier correction & original notice check.'],
      ['S36','The Unsent Apology','MAP14','Deliver soldier letter across border towers with private consent.'],
      ['S37','The Cave Beneath the Treaty','MAP30','Recover satchel & restore mineral mural inside public neutral limestone cave.'],
      ['S38','Hesper’s Ledger','MAP07','Review permitted archive folio & original ledger labels with independent clerk.'],
      ['S39','A Song Across the Line','MAP14','Exchange campfire musical phrases with Seren Silverchord at border checkpoint.'],
      ['S40','The Soldier Who Remembered','MAP14','Observe paired border roof signals & conduct private guardroom review.'],
      ['S41','Names That Don’t Belong','MAP07','Reconcile registry & shelter index records with bookbinder Orin Vellwood.'],
      ['S42','The House With Two Doors','MAP31','Clear original rubble behind braced hamlet lintel & guide resident safely out.'],
      ['S43','The Hill That Wasn’t There','MAP42','Trace Aster Windcrest’s route note on Hidden Sky Mountain shelf.'],
      ['S44','The Mirror of Rain','MAP31','Scout safe cliff path & guide traveler into storm cliff shelter.'],
      ['S45','The Silence of the Lunar Vault','MAP32','Survey outer Lunar Vault keeper motif & original ravine shelter lintel.'],
      ['S46','The Guardian Without a War','MAP27','Resolve ridge shrine duty & preserve permanent peaceful rest state.'],
      ['S47','The Twelve’s Broken Mosaic','MAP32','Conserve & repair Twelve-Deity mosaic fragments inside pilgrim cave.'],
      ['S48','The Shrine of Healing','MAP33','Clear Lunar Spring channel, verify basin flow & tend seated guide rest.'],
      ['S49','The Trial of the Open Hand','MAP33','Replenish food, cloth & water reserve in roadside grotto without inventory loss.'],
      ['S50','The Unfinished Bridge','MAP34','Inspect short public gorge span supports, brace & deck safety marker.'],
      ['S51','The Fractured Depths','MAP34','Complete two ravine survey markers & verify occupied-gate safety interlock.'],
      ['S52','The Village That Chose Peace','MAP44','Inspect watermill axle, witness village common-ground pact & clear 5m road.'],
      ['S53','The Last Supply Run','MAP35','Stage depot crate loading, convoy hold, guard escort & scout arrival.'],
      ['S54','The Two Invitations','MAP36','Read paired invitations in Twin Writing Sanctuaries & record bounded reply.'],
      ['S55','A Place to Come Home To','MAP43','Plant & water botanical beds in Hidden Sanctuary Garden before M19 commit.']
    ];

    const DISCOVERIES_RAW = [
      ['D01','The Hill That Wasn’t There','MAP42','Sky alignment reveals +145m mountain shelf, sword recess & Wolfveil vista.'],
      ['D02','The First Footprint','MAP02','Root-and-branch alignment off Opening Forest Road, strap relic & river vista.'],
      ['D03','The Offering of the Lost','MAP06','Hidden West Root burial annex ring/arch alignment, charm & ridge view.'],
      ['D04','The Unlit Window','MAP05','Wolfveil rooftop crescent lookout, hood keepsake & step-free bypass below.'],
      ['D05','The Wolf’s Water','MAP21','Controlled paw-silhouette rock alignment above stable Forest Spring well rim.'],
      ['D06','The Bridge in the Mist','MAP21','Pier, river bend & stone arch sightline revealing intact original siege bridge.'],
      ['D07','The Door in the Sketch','MAP06','West Root cliff supply hatch & quartermaster corridor gloves cache.'],
      ['D08','Behind the White Water','MAP22','Concealed cave behind Silent Waterfall curtain, lantern & supply tunnel.'],
      ['D09','The Drowned Bell','MAP23','Sunken Temple bronze clapper alignment, air pocket & original warning platform.'],
      ['D10','The Hidden Bandage','MAP24','Folded-hand stone motif at Woodland Shrine & field-aid recipe niche.'],
      ['D11','Roots of Yesterday','MAP24','River-meadow root seam, sapling marker boulder & Herbalism Satchel.'],
      ['D12','The Second Constellation','MAP25','Old Watchtower three-signal triangle alignment & star chart fallback.'],
      ['D13','The Remedy I Carried','MAP09','Refuge ridge damp moss & Restorative Salve delivery bench.'],
      ['D14','The Bird With One Wing','MAP09','Artisan roof-wing alignment & wooden-bird model keepsake.'],
      ['D15','The Chalk Road','MAP09','Cave crossroads chalk sightline & Wayfinder mine exit map.'],
      ['D16','The Last Name','MAP25','Cemetery seal & ribbon alignment beside weathered ancestral headstone.'],
      ['D17','The Cooling Forge','MAP26','Hammer-silhouette rock framing Mountain Forge anvil & maker’s stamp.'],
      ['D18','Steps of the Other Side','MAP26','Inverted Cavern ceiling-stair alignment & safe walking return loop.'],
      ['D19','The Missing Emblem','MAP11','Hollow Mountain curved memorial panel sightline & stonecarver chisel.'],
      ['D20','The Watchman’s Lantern','MAP27','Flame-shaped pass rock framing Sanctuary Pass watch post & cloak.'],
      ['D21','The Gate of Water','MAP28','Tameri sandstone canal glyph alignment & filter lining cache.'],
      ['D22','The Stitch in the Wind','MAP29','Remoria hillside pennant alignment & woven bracer keepsake.'],
      ['D23','The Road Without Flags','MAP30','Trade Ridge cart-wheel stone circle & caravan escort badge.'],
      ['D24','The Physician’s Hand','MAP28','Tameri clinic hand-motif courtyard alcove & hidden infirmary kit.'],
      ['D25','The Gate That Held','MAP29','Marsh fort heavy timber gate brace, shield relic & second flood-safe vista.'],
      ['D26','The Treaty in Stone','MAP30','Gated branch inside neutral limestone cave revealing coalition crest tablet.'],
      ['D27','The Silver Signal','MAP14','Border town roof-chimney lantern sightline & silver signal whistle.'],
      ['D28','The House Between','MAP31','Hamlet braced-lintel doorway alignment & weathered Travel Boots.'],
      ['D29','Rain Across the Stone','MAP31','Storm cliff static wave-rock silhouette & ash-rain shelter mantle.'],
      ['D30','The Lunar Vault’s Eye','MAP32','Ravine eye aperture aligning three stone rings inside Lunar Vault.'],
      ['D31','The Guard’s Rest','MAP27','Resting-spear monolith on hidden Sanctuary Pass branch & Remnant Gauntlet.'],
      ['D32','Twelve Pieces of Dawn','MAP32','Three dawn mural motifs inside Pilgrim Cave & conservator’s notebook.'],
      ['D33','The Spring’s Reflection','MAP33','Bowl-shaped limestone reflection at Lunar Spring & healing vessel.'],
      ['D34','The Open Palm','MAP33','Open-palm rock alcove in roadside grotto & ration distribution vista.'],
      ['D35','The Missing Span','MAP34','45–60m high Mountain Gorge broken span overlook & anchor socket.'],
      ['D36','The Fracture Below','MAP34','Ravine split-diamond rock seam, chest armor cache & wide cart passage.'],
      ['D37','The Last Crate','MAP35','Frontier depot crate-mark alignment & independent hidden Supply Bag.'],
      ['D38','The Letter I Never Sent','MAP36','Protected desk signature & quill inside Twin Writing Sanctuaries alcove.'],
      ['D39','The Bow Above the Marsh','MAP37','Eastern marsh elevated lookout beams framing natural bow silhouette.'],
      ['D40','The Twin Blades of the Dune','MAP37','Desert escarpment ledges framing crossed-blades rock & supply camp.'],
      ['D41','The Shield of the Northern Wind','MAP38','Wind-exposed Snow Ridge crest alignment & winter collar niche.'],
      ['D42','The Step of Falling Leaves','MAP39','Bamboo slope directional step-alignment terrace & clear practice lane.'],
      ['D43','The Soundless Arch','MAP39','Coastal wave-geometry stone sea arch above evacuation harbor pier.'],
      ['D44','The Ember in the Snow','MAP38','High plateau geothermal steam cave & original sheltered windbreak pot.'],
      ['D45','The Archer’s Third Mark','MAP40','Wolfveil canopy three-target stations, quiver & repaired-ring vista.'],
      ['D46','The Breath Beneath the Lake','MAP23','Sunken Lake dock beams, air-pocket route & diving clasp.'],
      ['D47','The Broken Clock','MAP40','18m Desert Observatory angled bronze mirrors, solar dial & evacuation log.'],
      ['D48','The House of Echoing Steps','MAP41','Abandoned City Quarter marked doorstep, shoulder guard & cellar aperture.'],
      ['D49','The Thread Above the Clouds','MAP42','+165m Northern High Gliding Ridge launch/landing span & wind sash.'],
      ['D50','The Garden Beyond the Stone','MAP43','Pre-commit Hidden Sanctuary Garden seed pouch & original terrace beds.']
    ];

    const QUESTS_DATA = [
      ...MAIN_QUESTS_RAW.map(([id, title, map, desc]) => ({ id, type: 'Main Quest', title, map, desc })),
      ...SIDE_QUESTS_RAW.map(([id, title, map, desc]) => ({ id, type: 'Side Quest', title, map, desc })),
      ...DISCOVERIES_RAW.map(([id, title, map, desc]) => ({ id, type: 'Discovery', title, map, desc }))
    ];

    // All 30 Named Canon NPCs (FS_NPC_001 – FS_NPC_030)
    const NPCS_DATA = [
      ['FS_NPC_001', 'Aldren', 'Merchant Caravan Master', 'MAP02', 19, -204],
      ['FS_NPC_002', 'Kaelen (15yo)', 'Preserved Thread Protagonist', 'MAP05', -4, -6],
      ['FS_NPC_003', 'Kaelen (18yo)', 'Original Thread Survivor', 'MAP04', 372, -66],
      ['FS_NPC_004', 'Lyra', 'Lunar Sanctuary Cantor', 'MAP03', -72, -326],
      ['FS_NPC_005', 'Archivist Veylan', 'Keeper of Civic Rolls', 'MAP07', -46, 26],
      ['FS_NPC_006', 'Captain Sorin', 'Wolfveil Gate Commander', 'MAP05', 62, 2],
      ['FS_NPC_007', 'Matron Elowen', 'Oath Tree Ward Custodian', 'MAP05', -22, 16],
      ['FS_NPC_008', 'Blacksmith Torin', 'Mountain & Town Master Smith', 'MAP26', -404, 426],
      ['FS_NPC_009', 'Healer Mireille', 'Neutral Clinic Physician', 'MAP28', 366, 202],
      ['FS_NPC_010', 'Foreman Dagan', 'Mining Refuge Overseer', 'MAP09', -444, 82],
      ['FS_NPC_011', 'Envoy Hina', 'Akitsu Delegation Legate', 'MAP12', -24, 272],
      ['FS_NPC_012', 'Envoy Zahir', 'Tameri Water-Compact Envoy', 'MAP12', 24, 272],
      ['FS_NPC_013', 'Envoy Cassian', 'Remoria Banner Marshal', 'MAP12', 0, 296],
      ['FS_NPC_014', 'Astronomer Orin', 'Six-Sightline Sky Scholar', 'MAP15', 162, 526],
      ['FS_NPC_015', 'Warden Sylas', 'Old Watchtower Lookout', 'MAP25', -172, -118],
      ['FS_NPC_016', 'Sister Calista', 'Ritual Overlap Attendant', 'MAP08', -206, 92],
      ['FS_NPC_017', 'Mason Brann', 'Hollow Memorial Stonecarver', 'MAP11', -206, 504],
      ['FS_NPC_018', 'Scout Talia', 'Border Rooftop Runner', 'MAP14', 182, 290],
      ['FS_NPC_019', 'Boatman Corvus', 'Sunken Lake Ferryman', 'MAP23', 318, -298],
      ['FS_NPC_020', 'Herbalist Senna', 'River Meadow Botanist', 'MAP24', -142, 192],
      ['FS_NPC_021', 'Quartermaster Renn', 'Frontier Supply Factor', 'MAP35', 554, -32],
      ['FS_NPC_022', 'Scribe Naoki', 'Twin Sanctuary Calligrapher', 'MAP36', -476, -158],
      ['FS_NPC_023', 'Pathfinder Yara', 'Desert Escarpment Guide', 'MAP37', 652, -274],
      ['FS_NPC_024', 'Glider Initiate Zephyr', 'Aerial Updraft Trialist', 'MAP42', -116, -416],
      ['FS_NPC_025', 'Harbormaster Jin', 'Coastal Evacuation Pilot', 'MAP39', 752, 52],
      ['FS_NPC_026', 'Dial-Keeper Amara', 'Solar Mirror Astronomer', 'MAP40', 606, -466],
      ['FS_NPC_027', 'Miller Hob', 'Village Watermill Steward', 'MAP44', -534, -336],
      ['FS_NPC_028', 'Pilgrim Oakhart', 'Lunar Vault Seeker', 'MAP32', 350, 450],
      ['FS_NPC_029', 'Frost-Watcher Freya', 'Snow Plateau Ranger', 'MAP38', -514, 724],
      ['FS_NPC_030', 'High Arbiter Solenne', 'Threshold Ring Custos', 'MAP17', 0, 828]
    ].map(([id, name, role, map, x, z]) => ({ id, name, role, map, x, z }));

    // Portal & Regional Road Network Graph Edges
    const PORTAL_EDGES = [
      ['MAP03','MAP02'], ['MAP02','MAP05'], ['MAP05','MAP07'], ['MAP05','MAP21'],
      ['MAP05','MAP25'], ['MAP25','MAP22'], ['MAP05','MAP06'], ['MAP06','MAP08'],
      ['MAP08','MAP10'], ['MAP10','MAP09'], ['MAP05','MAP24'], ['MAP05','MAP13'],
      ['MAP13','MAP04'], ['MAP04','MAP35'], ['MAP35','MAP39'], ['MAP04','MAP41'],
      ['MAP13','MAP23'], ['MAP23','MAP40'], ['MAP40','MAP37'], ['MAP05','MAP12'],
      ['MAP12','MAP14'], ['MAP14','MAP33'], ['MAP33','MAP32'], ['MAP14','MAP28'],
      ['MAP28','MAP29'], ['MAP28','MAP30'], ['MAP30','MAP31'], ['MAP12','MAP27'],
      ['MAP27','MAP11'], ['MAP11','MAP26'], ['MAP11','MAP34'], ['MAP34','MAP38'],
      ['MAP34','MAP43'], ['MAP27','MAP15'], ['MAP15','MAP16'], ['MAP16','MAP17'],
      ['MAP17','MAP18'], ['MAP17','MAP19'], ['MAP06','MAP36'], ['MAP36','MAP44']
    ];

    // Reality Palettes (A66)
    const REALITY_PALETTES = {
      preserved: {
        label: 'Preserved 15yo Reality',
        skyTop: 0x1e3a5f, skyHorizon: 0x7dd3fc, fogColor: 0x8ec5dd, fogDensity: 0.00048,
        sunColor: 0xfff4d6, sunIntensity: 1.65, hemiSky: 0x93c5fd, hemiGround: 0x2d4a3e,
        grassLow: [0.22, 0.49, 0.30], grassMid: [0.30, 0.58, 0.34], waterColor: 0x14b8a6,
        sealColor: 0x38bdf8, particleColor: 0x7dd3fc
      },
      original: {
        label: 'Original 18yo Siege Reality',
        skyTop: 0x24121b, skyHorizon: 0x882938, fogColor: 0x4c232c, fogDensity: 0.00072,
        sunColor: 0xff8c69, sunIntensity: 1.25, hemiSky: 0xfca5a5, hemiGround: 0x271c19,
        grassLow: [0.24, 0.22, 0.19], grassMid: [0.34, 0.28, 0.22], waterColor: 0x3f6272,
        sealColor: 0xf43f5e, particleColor: 0xfb7185
      },
      overlap: {
        label: 'Bounded Overlap (M09/M10)',
        skyTop: 0x1e1b4b, skyHorizon: 0x9333ea, fogColor: 0x4c3575, fogDensity: 0.00060,
        sunColor: 0xe9d5ff, sunIntensity: 1.45, hemiSky: 0x67e8f9, hemiGround: 0x3b1d36,
        grassLow: [0.21, 0.40, 0.38], grassMid: [0.36, 0.35, 0.48], waterColor: 0x2dd4bf,
        sealColor: 0xc084fc, particleColor: 0xe879f9
      },
      restored: {
        label: 'Restored World (Ending A)',
        skyTop: 0x1d4ed8, skyHorizon: 0xfde68a, fogColor: 0xcbd5e1, fogDensity: 0.00040,
        sunColor: 0xfffbeb, sunIntensity: 1.85, hemiSky: 0xfef08a, hemiGround: 0x365314,
        grassLow: [0.26, 0.56, 0.29], grassMid: [0.38, 0.66, 0.34], waterColor: 0x06b6d4,
        sealColor: 0xfbbf24, particleColor: 0xfde047
      },
      fused: {
        label: 'Fused World (Ending B)',
        skyTop: 0x17153b, skyHorizon: 0xd97706, fogColor: 0x433867, fogDensity: 0.00054,
        sunColor: 0xfcd34d, sunIntensity: 1.5, hemiSky: 0xa5b4fc, hemiGround: 0x312e43,
        grassLow: [0.24, 0.44, 0.39], grassMid: [0.35, 0.49, 0.42], waterColor: 0x22d3ee,
        sealColor: 0xa78bfa, particleColor: 0xfbbf24
      }
    };

    // ============================================================================
    // 2. DETERMINISTIC CONTINUOUS HEIGHTFIELD (2,000 × 2,000 m • 0.0 mm SEAM LOCK)
    // ============================================================================
    const WORLD_SIZE = 2000;
    const TERRAIN_SEGMENTS = 240;
    const VERT_COUNT_SIDE = TERRAIN_SEGMENTS + 1;
    const sculptOffsets = new Float32Array(VERT_COUNT_SIDE * VERT_COUNT_SIDE);
    const sculptUndoStack = [];

    function hash2D(x, z) {
      const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
      return s - Math.floor(s);
    }

    function valueNoise(x, z) {
      const ix = Math.floor(x), iz = Math.floor(z);
      const fx = x - ix, fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx);
      const uz = fz * fz * (3 - 2 * fz);
      const a = hash2D(ix, iz);
      const b = hash2D(ix + 1, iz);
      const c = hash2D(ix, iz + 1);
      const d = hash2D(ix + 1, iz + 1);
      return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
    }

    function fbm(x, z) {
      let val = 0, amp = 0.5, freq = 1;
      for (let i = 0; i < 4; i++) {
        val += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
        freq *= 2.03;
        amp *= 0.5;
      }
      return val;
    }

    function getRiverCenterX(z) {
      return 74 + Math.sin(z * 0.006) * 45 + Math.max(0, -z) * 0.34;
    }

    function sampleBaseHeight(x, z) {
      let h = 3.5 + fbm(x * 0.0025, z * 0.0025) * 14 + fbm(x * 0.008, z * 0.008) * 3.5;

      if (z > 220) {
        const northFactor = Math.min(1, (z - 220) / 680);
        const alpineNoise = Math.abs(fbm(x * 0.0045 + 3.1, z * 0.0045));
        h += Math.pow(northFactor, 1.35) * (46 + alpineNoise * 44);
      }

      const dSnow = Math.hypot(x + 520, z - 730);
      if (dSnow < 280) {
        h += Math.pow(1 - dSnow / 280, 1.6) * 48;
      }

      const dGorge = Math.hypot((x + 310) * 1.3, (z - 650) * 0.7);
      if (dGorge < 95) {
        h -= Math.pow(1 - dGorge / 95, 1.8) * 34;
      }

      if (x < -220) {
        const westFactor = Math.min(1, (-x - 220) / 650);
        h += westFactor * 16 + Math.abs(fbm(x * 0.006, z * 0.006)) * 10 * westFactor;
      }

      if (x > 360 && z < -140) {
        const duneWave = Math.sin(x * 0.045 + z * 0.025) * 4.2;
        h = THREE.MathUtils.lerp(h, 9 + duneWave, 0.65);
      }

      // Eastern Open Ocean shelf (X > 790) for the 4th Sumi-e Wind Vortex
      if (x > 790) {
        const seaT = Math.min(1, (x - 790) / 140);
        h = THREE.MathUtils.lerp(h, -6.5, seaT * seaT);
      }

      const dLake = Math.hypot((x - 330) / 75, (z + 310) / 58);
      if (dLake < 1.25) {
        const t = Math.max(0, 1 - dLake / 1.25);
        h = THREE.MathUtils.lerp(h, -4.2, t * t);
      }

      const dFalls = Math.hypot(x + 215, z + 245);
      if (dFalls < 85) {
        const cliffStep = z < -245 ? 18 : -2.5;
        h = THREE.MathUtils.lerp(h, cliffStep, Math.pow(1 - dFalls / 85, 1.5));
      }

      const rx = getRiverCenterX(z);
      const distRiver = Math.abs(x - rx);
      if (distRiver < 28 && z < 460) {
        const rt = 1 - distRiver / 28;
        h = THREE.MathUtils.lerp(h, -2.6, rt * rt * 0.92);
      }

      const dHub = Math.hypot(x / 125, z / 105);
      if (dHub < 1.35) {
        const hubBlend = Math.max(0, Math.min(1, (1.35 - dHub) / 0.55));
        if (Math.abs(x - rx) > 16) {
          h = THREE.MathUtils.lerp(h, 2.0, hubBlend * hubBlend);
        }
      }

      const dLunar = Math.hypot(x + 75, z + 330);
      if (dLunar < 34) {
        const bowl = dLunar < 18 ? 4.0 : 4.0 + ((dLunar - 18) / 16) * 3.5;
        h = THREE.MathUtils.lerp(h, bowl, 0.85);
      }

      return h;
    }

    function getSculptOffsetAt(x, z) {
      const gx = ((x + WORLD_SIZE / 2) / WORLD_SIZE) * TERRAIN_SEGMENTS;
      const gz = ((z + WORLD_SIZE / 2) / WORLD_SIZE) * TERRAIN_SEGMENTS;
      const ix = THREE.MathUtils.clamp(Math.floor(gx), 0, TERRAIN_SEGMENTS - 1);
      const iz = THREE.MathUtils.clamp(Math.floor(gz), 0, TERRAIN_SEGMENTS - 1);
      const fx = gx - ix, fz = gz - iz;
      const o00 = sculptOffsets[iz * VERT_COUNT_SIDE + ix];
      const o10 = sculptOffsets[iz * VERT_COUNT_SIDE + (ix + 1)];
      const o01 = sculptOffsets[(iz + 1) * VERT_COUNT_SIDE + ix];
      const o11 = sculptOffsets[(iz + 1) * VERT_COUNT_SIDE + (ix + 1)];
      return (o00 * (1 - fx) + o10 * fx) * (1 - fz) + (o01 * (1 - fx) + o11 * fx) * fz;
    }

    function getTerrainHeight(x, z) {
      return sampleBaseHeight(x, z) + getSculptOffsetAt(x, z);
    }
    const worldRoot = new THREE.Group();
    const terrainGroup = new THREE.Group();
    const landmarksGroup = new THREE.Group();
    const scatterGroup = new THREE.Group();
    const vfxGroup = new THREE.Group();
    const collisionGroup = new THREE.Group();
    collisionGroup.visible = false;
    const gridOverlayGroup = new THREE.Group();
    const portalsGroup = new THREE.Group();
    const customPlacedGroup = new THREE.Group();
    const npcMarkersGroup = new THREE.Group();

    worldRoot.add(
      terrainGroup, landmarksGroup, scatterGroup, vfxGroup,
      collisionGroup, gridOverlayGroup, portalsGroup, customPlacedGroup, npcMarkersGroup
    );
    worldRoot.name='Fallen Sky 2';
    parent.add(worldRoot);

    // ============================================================================
    // 4. BUILD CONTINUOUS TERRAIN (WITH 512x512 PBR NORMAL/ROUGHNESS), COMPACTED
    //    DIRT ROAD NETWORK, WATER & 250m PLANNING GRID
    // ============================================================================
    let currentReality = 'preserved';

    const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    const colorAttr = new THREE.BufferAttribute(new Float32Array(posAttr.count * 3), 3);
    terrainGeo.setAttribute('color', colorAttr);

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: PBR_TERRAIN_MAPS.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: PBR_TERRAIN_MAPS.roughnessMap,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    terrainGroup.add(terrainMesh);

    const inkWireMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
      depthWrite: false
    });
    const inkWireMesh = new THREE.Mesh(terrainGeo, inkWireMat);
    inkWireMesh.position.y = 0.06;
    terrainGroup.add(inkWireMesh);

    function rebuildTerrainVerticesAndColors() {
      const pal = REALITY_PALETTES[currentReality];
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const vy = sampleBaseHeight(vx, vz) + sculptOffsets[i];
        posAttr.setY(i, vy);

        let r = pal.grassLow[0], g = pal.grassLow[1], b = pal.grassLow[2];

        if (vy < 0.2) {
          r = 0.34; g = 0.42; b = 0.45;
        } else if (vx > 340 && vz < -120 && vy < 20) {
          r = 0.78; g = 0.63; b = 0.38;
        } else if (vx > 260 && vz > 140 && vy < 24) {
          r = 0.72; g = 0.58; b = 0.41;
        } else if (Math.hypot(vx + 75, vz + 330) < 38) {
          r = 0.32; g = 0.52; b = 0.72;
        } else if (currentReality === 'original' && Math.hypot(vx - 380, vz + 70) < 170) {
          r = 0.17; g = 0.15; b = 0.16;
        } else if (vy > 52 || (vx < -360 && vz > 580 && vy > 36)) {
          r = 0.88; g = 0.93; b = 0.97;
        } else if (vy > 26) {
          r = 0.38; g = 0.41; b = 0.46;
        } else {
          const n = valueNoise(vx * 0.02, vz * 0.02);
          r = THREE.MathUtils.lerp(pal.grassLow[0], pal.grassMid[0], n);
          g = THREE.MathUtils.lerp(pal.grassLow[1], pal.grassMid[1], n);
          b = THREE.MathUtils.lerp(pal.grassLow[2], pal.grassMid[2], n);
        }

        if (Math.hypot(vx, vz) < 88 && vy > 1.2) {
          r = THREE.MathUtils.lerp(r, 0.62, 0.65);
          g = THREE.MathUtils.lerp(g, 0.60, 0.65);
          b = THREE.MathUtils.lerp(b, 0.55, 0.65);
        }

        colorAttr.setXYZ(i, r, g, b);
      }
      posAttr.needsUpdate = true;
      colorAttr.needsUpdate = true;
      terrainGeo.computeVertexNormals();
    }
    rebuildTerrainVerticesAndColors();

    // Compacted Low-Poly Dirt Road Network with Wheel Ruts & Gravel PBR Maps
    const compactedRoadSegments = [];
    const roadCenterlines = [];
    function buildRegionalDirtRoadNetwork() {
      const roadRoutes = [
        // South Lunar Clearing -> MAP02 Forest Road -> MAP05 Wolfveil Hub -> MAP12 Neutral Hall -> MAP14 Border Town
        [[-75, -330], [15, -210], [0, -75], [0, 75], [0, 275], [185, 295], [265, 385], [355, 455]],
        // Wolfveil East -> MAP13 Gate Fields -> MAP04 City -> MAP35 Depot -> MAP37 Desert Escarpment
        [[75, 0], [235, 55], [380, -70], [560, -35], [660, -280]],
        // Wolfveil West -> MAP06 West Root -> MAP08 Overlap -> MAP10 Family Homes -> MAP09 Mine Refuge
        [[-75, 0], [-290, -35], [-210, 95], [-355, 175], [-450, 85]],
        // Western Village Loop: MAP06 -> MAP36 Twin Sanctuaries -> MAP44 Public Village
        [[-290, -35], [-480, -160], [-540, -340]]
      ];

      const previewRoadMaps = PreviewTextures.createDirtRoadMaps();
      const roadMat = new THREE.MeshStandardMaterial({
        side: THREE.DoubleSide,
        vertexColors: true,
        normalMap: previewRoadMaps.normalMap,
        normalScale: new THREE.Vector2(1.4, 1.4),
        roughnessMap: previewRoadMaps.roughnessMap,
        roughness: 0.90,
        metalness: 0.02,
        flatShading: true
      });

      const cShoulder = new THREE.Color('#9a7d56');
      const cDirt = new THREE.Color('#735738');
      const cRut = new THREE.Color('#4f3922');

      roadRoutes.forEach(waypoints => {
        const vecs = waypoints.map(([x, z]) => new THREE.Vector2(x, z));
        const curve = new THREE.SplineCurve(vecs);
        const pts = curve.getSpacedPoints(Math.ceil(curve.getLength()/3));
        roadCenterlines.push(pts);
        const halfW = 3.2;
        const crossCount = 17;

        const positions = [];
        const colors = [];
        const uvs = [];
        const indices = [];

        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const tx = next.x - prev.x;
          const tz = next.y - prev.y;
          const len = Math.hypot(tx, tz) || 1;
          const nx = -tz / len;
          const nz = tx / len;

          // Original DirtRoadSystem crown/ruts/edge taper, stretched across the existing road width.
          for (let k=0;k<crossCount;k++) {
            const x=(k/(crossCount-1)*2-1)*1.65;
            const norm=Math.abs(x)/1.65;
            const lift=0.14+(1-norm*norm)*0.065-Math.exp(-Math.pow((x+0.68)/0.28,2))*0.048-Math.exp(-Math.pow((x-0.68)/0.28,2))*0.048+Math.sin(i*1.3+x*0.7)*0.024+Math.cos(x*5.7+i*6.3)*0.011+(norm>0.85?((norm-0.85)/0.15)*-0.055:0);
            const offset=x/1.65*halfW, wx=pt.x+nx*offset,wz=pt.y+nz*offset;
            positions.push(wx,Math.max(0.15,getTerrainHeight(wx,wz))+lift,wz);
            const rut=Math.max(Math.exp(-Math.pow((x+0.68)/0.28,2)),Math.exp(-Math.pow((x-0.68)/0.28,2)));
            const col=cDirt.clone().lerp(cRut,rut).lerp(cShoulder,Math.max(0,(norm-0.7)/0.3));
            colors.push(col.r,col.g,col.b);uvs.push(k/(crossCount-1),i*0.6);
          }
          if(i<pts.length-1){const r0=i*crossCount,r1=(i+1)*crossCount;for(let k=0;k<crossCount-1;k++)indices.push(r0+k,r0+k+1,r1+k,r0+k+1,r1+k+1,r1+k);}
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();

        const mesh = new THREE.Mesh(geo, roadMat);
        mesh.receiveShadow = true;
        landmarksGroup.add(mesh);
        compactedRoadSegments.push(mesh);
      });
    }
    buildRegionalDirtRoadNetwork();

    // Animated Water Plane (Rivers, Sunken Lake MAP23, Marsh & Eastern Ocean)
    const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 64, 64);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.78,
      flatShading: true
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -0.35;
    terrainGroup.add(waterMesh);

    function buildPlanningGrid() {
      const gridHelper = new THREE.GridHelper(WORLD_SIZE, 8, 0x38bdf8, 0x334155);
      gridHelper.position.y = 2.2;
      gridHelper.material.transparent = true;
      gridHelper.material.opacity = 0.35;
      gridOverlayGroup.add(gridHelper);

      const subGrid = new THREE.GridHelper(512, 8, 0xfbbf24, 0x1e293b);
      subGrid.position.y = 2.15;
      subGrid.material.transparent = true;
      subGrid.material.opacity = 0.22;
      gridOverlayGroup.add(subGrid);
    }
    // Editor planning grid omitted in native play.

    // ============================================================================
    // 5. SHARED PROCEDURAL A-SERIES PREFAB BUILDERS (UPGRADED WITH 512x512 PBR
    //    NORMAL/ROUGHNESS MAPS, VORONOI CARVED ROCKS & WIND-SWAYING FOLIAGE)
    // ============================================================================
    const floraShaderUniforms = {
      uTime: { value: 0 },
      uWindStrength: { value: 1.0 }
    };

    function createWindSwayFoliageMaterial(baseHex, extraOpts = {}) {
      const mat = new THREE.MeshStandardMaterial({
        color: baseHex,
        normalMap: PBR_FOLIAGE_MAPS.normalMap,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughnessMap: PBR_FOLIAGE_MAPS.roughnessMap,
        roughness: 0.68,
        metalness: 0.02,
        flatShading: true,
        ...extraOpts
      });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = floraShaderUniforms.uTime;
        shader.uniforms.uWindStrength = floraShaderUniforms.uWindStrength;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uTime;
            uniform float uWindStrength;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            #ifdef USE_INSTANCING
              vec3 wOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            #else
              vec3 wOrigin = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);
            #endif
            float hFlex = clamp(transformed.y * 0.45, 0.0, 2.2);
            float phase = wOrigin.x * 0.07 + wOrigin.z * 0.09 + transformed.x * 1.4;
            float gust = sin(uTime * 2.1 + phase) * 0.16 + cos(uTime * 1.6 - phase * 0.7) * 0.10;
            transformed.x += gust * uWindStrength * hFlex;
            transformed.z += sin(uTime * 1.85 + phase * 1.3) * 0.12 * uWindStrength * hFlex;`
          );
      };
      return mat;
    }

    const MAT = {
      timber: new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.85, flatShading: true }),
      plaster: new THREE.MeshStandardMaterial({ color: 0xe7dfd3, roughness: 0.8, flatShading: true }),
      roofSlate: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, flatShading: true }),
      roofTerracotta: new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.75, flatShading: true }),
      limestone: new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        normalMap: PBR_ROCK_MAPS.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.78,
        flatShading: true
      }),
      basalt: new THREE.MeshStandardMaterial({
        color: 0x545d6b,
        normalMap: PBR_ROCK_MAPS.normalMap,
        normalScale: new THREE.Vector2(1.45, 1.45),
        roughnessMap: PBR_ROCK_MAPS.roughnessMap,
        roughness: 0.88,
        metalness: 0.04,
        flatShading: true
      }),
      sandstone: new THREE.MeshStandardMaterial({
        color: 0xd9b382,
        normalMap: PBR_ROAD_MAPS.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughnessMap: PBR_ROAD_MAPS.roughnessMap,
        roughness: 0.86,
        flatShading: true
      }),
      foliageLush: createWindSwayFoliageMaterial(0x367c4e),
      foliageOath: createWindSwayFoliageMaterial(0x67e8f9, { emissive: 0x0891b2, emissiveIntensity: 0.45 }),
      pine: createWindSwayFoliageMaterial(0x23523d),
      bamboo: createWindSwayFoliageMaterial(0x4d7c0f),
      wildflowerGold: createWindSwayFoliageMaterial(0xfacc15, { emissive: 0xca8a04, emissiveIntensity: 0.18 }),
      wildflowerViolet: createWindSwayFoliageMaterial(0xc084fc, { emissive: 0x7e22ce, emissiveIntensity: 0.18 }),
      sealGlow: new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.9, roughness: 0.25, flatShading: true }),
      emberGlow: new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xea580c, emissiveIntensity: 0.95, roughness: 0.3 }),
      crystalCyan: new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 0.7, roughness: 0.2, flatShading: true }),
      bronze: new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.65, roughness: 0.35, flatShading: true }),
      charred: new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.95, flatShading: true }),
      cloudMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.01, flatShading: true }),
      colliderWire: new THREE.MeshBasicMaterial({ color: 0x22c55e, wireframe: true, transparent: true, opacity: 0.55 })
    };

    // Procedural Voronoi-Carved Low-Poly Boulder Geometry (Static, Wind-Immune)
    function buildCarvedBoulderGeometry(seedOffset = 11, scaleX = 1.18, scaleY = 1.05, scaleZ = 1.08) {
      const baseGeo = new THREE.IcosahedronGeometry(1.0, 2);
      const nonIndexed = baseGeo.toNonIndexed();
      const pos = nonIndexed.attributes.position;
      const cavities = [];
      for (let i = 0; i < 10; i++) {
        const a1 = ((i * 137.5 + seedOffset) % 360) * (Math.PI / 180);
        const yDir = -0.35 + ((i * 0.29 + seedOffset * 0.03) % 1.15);
        cavities.push({
          dir: new THREE.Vector3(Math.cos(a1), yDir, Math.sin(a1)).normalize(),
          radius: 0.42 + (i % 4) * 0.12,
          depth: 0.24 + (i % 3) * 0.09
        });
      }
      const p = new THREE.Vector3();
      const dir = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        p.set(pos.getX(i), pos.getY(i), pos.getZ(i));
        dir.copy(p).normalize();
        p.x *= scaleX; p.y *= scaleY; p.z *= scaleZ;
        let dent = 0;
        for (let k = 0; k < cavities.length; k++) {
          const d = dir.distanceTo(cavities[k].dir);
          if (d < cavities[k].radius) {
            dent += Math.pow(1.0 - d / cavities[k].radius, 1.45) * cavities[k].depth;
          }
        }
        p.addScaledVector(dir, -dent + Math.sin(p.y * 7.5 + seedOffset) * 0.05);
        if (p.y < -0.55) p.y = -0.55 + (p.y + 0.55) * 0.25;
        p.y += 0.58;
        pos.setXYZ(i, p.x, p.y, p.z);
      }
      nonIndexed.computeVertexNormals();
      return nonIndexed;
    }
    const SHARED_CARVED_ROCK_GEO = buildCarvedBoulderGeometry(11);

    // Sculpted Multi-Lobe Low-Poly Cloud Geometry Builder (Flat Cumulus Base + Vertex Shading)
    function buildSculptedCloudGeometry(lobeCount, seedOffset) {
      const allPositions = [];
      const allNormals = [];
      const allColors = [];

      const cShadow = new THREE.Color('#94a3b8');
      const cMid = new THREE.Color('#e2e8f0');
      const cCrown = new THREE.Color('#ffffff');
      const tmpC = new THREE.Color();
      const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
      const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fNorm = new THREE.Vector3();

      for (let l = 0; l < lobeCount; l++) {
        const t = l / Math.max(1, lobeCount - 1);
        const lx = (t - 0.5) * 24 + Math.sin(seedOffset + l * 2.1) * 4.2;
        const ly = Math.sin(t * Math.PI) * 4.8 + Math.cos(seedOffset + l) * 1.6;
        const lz = Math.cos(seedOffset + l * 1.7) * 7.0;
        const sx = 9.5 + Math.sin(seedOffset + l * 3.1) * 3.2;
        const sy = 5.6 + Math.sin(t * Math.PI) * 3.4;
        const sz = 8.8 + Math.cos(seedOffset + l * 2.4) * 3.0;

        const ico = new THREE.IcosahedronGeometry(1.0, 1);
        const nonIdx = ico.toNonIndexed();
        const pos = nonIdx.attributes.position;

        const deform = (vx, vy, vz) => {
          const p = new THREE.Vector3(vx, vy, vz);
          const n = 1.0 + Math.sin(p.x * 4.3 + seedOffset) * Math.cos(p.z * 4.1 - seedOffset) * 0.16;
          p.x = p.x * sx * n + lx;
          p.y = p.y * sy * n + ly;
          p.z = p.z * sz * n + lz;
          if (p.y < -1.6) p.y = -1.6 + (p.y + 1.6) * 0.14;
          return p;
        };

        for (let i = 0; i < pos.count; i += 3) {
          vA.copy(deform(pos.getX(i), pos.getY(i), pos.getZ(i)));
          vB.copy(deform(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)));
          vC.copy(deform(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)));

          e1.subVectors(vB, vA);
          e2.subVectors(vC, vA);
          fNorm.crossVectors(e1, e2).normalize();

          const verts = [vA, vB, vC];
          for (let k = 0; k < 3; k++) {
            const vp = verts[k];
            allPositions.push(vp.x, vp.y, vp.z);
            allNormals.push(fNorm.x, fNorm.y, fNorm.z);
            const hFactor = THREE.MathUtils.clamp((vp.y + 1.6) / 10.5, 0, 1);
            const sunFactor = THREE.MathUtils.clamp(fNorm.y * 0.5 + 0.5, 0, 1);
            const lit = hFactor * 0.65 + sunFactor * 0.35;
            if (lit < 0.48) tmpC.copy(cShadow).lerp(cMid, lit / 0.48);
            else tmpC.copy(cMid).lerp(cCrown, (lit - 0.48) / 0.52);
            allColors.push(tmpC.r, tmpC.g, tmpC.b);
          }
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(allPositions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(allNormals, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(allColors, 3));
      return geo;
    }

    const animatedRotators = [];
    const animatedSeals = [];
    const clickablePickables = [];
    const realityConditionalGroups = { siegeOnly: [], overlapOnly: [], restoredOnly: [] };

    function createModuleMesh(code) {
      const g = new THREE.Group();
      const num = parseInt(code.slice(1), 10) || 1;
      switch (code) {
        case 'A05': {
          const bankL = new THREE.Mesh(new THREE.BoxGeometry(4, 6, 12), MAT.basalt);
          bankL.position.set(-4, 3, 0); bankL.rotation.z = -0.32;
          const bankR = bankL.clone(); bankR.position.x = 4; bankR.rotation.z = 0.32;
          const floor = new THREE.Mesh(new THREE.BoxGeometry(5, 0.8, 12), MAT.sandstone);
          floor.position.y = 0.4;
          g.add(bankL, bankR, floor);
          break;
        }
        case 'A09': case 'A10': case 'A11': case 'A12': case 'A13': {
          const slab = new THREE.Mesh(new THREE.BoxGeometry(10, 0.35, 10), MAT.foliageLush);
          slab.position.y = 0.17;
          const lane = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.44, 10.1), MAT.sandstone);
          lane.position.y = 0.22;
          if (code === 'A10') lane.rotation.y = 0.38;
          if (code === 'A11') lane.rotation.y = -0.38;
          if (code === 'A12') {
            const cross = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.44, 3.6), MAT.sandstone);
            cross.position.y = 0.22;
            g.add(cross);
          }
          g.add(slab, lane);
          break;
        }
        case 'A14': case 'A15': case 'A16': case 'A17': case 'A23': case 'A24': {
          const isLunar = code === 'A15';
          const isFlower = code === 'A24';
          const mat = isLunar ? MAT.foliageOath : (isFlower ? MAT.wildflowerGold : MAT.foliageLush);
          for (let i = 0; i < 9; i++) {
            const ang = (i / 9) * Math.PI * 2;
            const r = i === 0 ? 0 : 1.15;
            const blade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2 - (i % 3) * 0.35, 4), mat);
            blade.position.set(Math.cos(ang) * r, 1.0, Math.sin(ang) * r);
            blade.rotation.z = (i === 0 ? 0 : 0.22) * Math.cos(ang);
            g.add(blade);
          }
          if (isFlower) {
            for (let f = 0; f < 4; f++) {
              const fa = (f / 4) * Math.PI * 2 + 0.4;
              const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), f % 2 === 0 ? MAT.wildflowerGold : MAT.wildflowerViolet);
              bloom.position.set(Math.cos(fa) * 0.85, 1.45, Math.sin(fa) * 0.85);
              g.add(bloom);
            }
          }
          break;
        }
        case 'A18': {
          const leaf = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4.5, 4), MAT.foliageLush);
          leaf.scale.set(1, 1, 0.18);
          leaf.position.y = 2.4;
          g.add(leaf);
          break;
        }
        case 'A19': {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.1, 11, 7), MAT.timber);
          trunk.position.y = 5.5;
          const crown1 = new THREE.Mesh(new THREE.IcosahedronGeometry(7.5, 1), MAT.foliageOath);
          crown1.position.y = 13.5;
          const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(5.2, 1), MAT.foliageOath);
          crown2.position.set(4, 11.5, 2);
          g.add(trunk, crown1, crown2);
          break;
        }
        case 'A20': {
          const t = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 4.2, 6), MAT.timber);
          t.position.y = 2.1;
          const c = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 0), MAT.foliageLush);
          c.position.y = 6.2;
          g.add(t, c);
          break;
        }
        case 'A21': {
          const t = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 3.5, 6), MAT.timber);
          t.position.y = 1.75;
          const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.8, 6, 6), MAT.pine);
          c1.position.y = 5.5;
          const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 5, 6), MAT.pine);
          c2.position.y = 8.8;
          g.add(t, c1, c2);
          break;
        }
        case 'A22': {
          for (let i = 0; i < 5; i++) {
            const culm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.5 - (i % 2), 6), MAT.bamboo);
            culm.position.set((i - 2) * 0.65, 3.6, (i % 2) * 0.5);
            g.add(culm);
          }
          break;
        }
        case 'A25': case 'A26': case 'A29': {
          for (let i = 0; i < 4; i++) {
            const rk = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.basalt);
            const sc = 0.75 + (i % 3) * 0.35;
            rk.scale.setScalar(sc);
            rk.position.set((i - 1.5) * 1.35, 0, ((i * 3) % 3 - 1) * 1.1);
            rk.rotation.y = i * 1.4;
            g.add(rk);
          }
          break;
        }
        case 'A27': {
          const b1 = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.basalt);
          b1.position.set(-0.55, 0, 0);
          b1.scale.set(0.85, 0.75, 0.75);
          const b2 = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.basalt);
          b2.position.set(0.65, 0, 0.1);
          b2.scale.set(0.75, 0.68, 0.72);
          const vein = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), MAT.crystalCyan);
          vein.position.set(0.05, 0.65, 0);
          g.add(b1, b2, vein);
          break;
        }
        case 'A28': {
          for (let s = 0; s < 3; s++) {
            const layer = new THREE.Mesh(new THREE.BoxGeometry(9 - s * 0.8, 3.2, 3.6 - s * 0.4), MAT.basalt);
            layer.position.y = 1.6 + s * 3.0;
            g.add(layer);
          }
          break;
        }
        case 'A30': case 'A31': case 'A32': case 'A33': case 'A34': {
          const d = new THREE.Mesh(new THREE.ConeGeometry(8.5, 4.5, 7), MAT.sandstone);
          d.scale.set(1.3, 0.6, 0.95);
          d.position.y = 1.3;
          g.add(d);
          if (code === 'A32') {
            const snag = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.35, 3.6, 5), MAT.timber);
            snag.position.set(1.5, 2.8, 0); snag.rotation.z = 0.25;
            g.add(snag);
          } else if (code === 'A33' || code === 'A34') {
            const rock = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.sandstone);
            rock.position.set(-1.5, 1.2, 0.6);
            g.add(rock);
          }
          break;
        }
        case 'A35': {
          const ash = new THREE.Mesh(new THREE.BoxGeometry(10, 0.4, 10), MAT.charred);
          ash.position.y = 0.2;
          const ember = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), MAT.emberGlow);
          ember.position.set(1.2, 0.7, -1.0);
          g.add(ash, ember);
          break;
        }
        case 'A36': case 'A37': case 'A38': case 'A39': {
          const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65, flatShading: true });
          const base = new THREE.Mesh(new THREE.ConeGeometry(7.5, 11, 7), MAT.basalt);
          base.position.y = 5.5;
          const cap = new THREE.Mesh(new THREE.ConeGeometry(4.1, 5.2, 7), snowMat);
          cap.position.y = 9.2;
          g.add(base, cap);
          break;
        }
        case 'A45': {
          const cliff = new THREE.Mesh(new THREE.BoxGeometry(7, 10, 4), MAT.basalt);
          cliff.position.set(0, 5, -1.5);
          const ribbon = new THREE.Mesh(new THREE.BoxGeometry(3.2, 9.8, 0.5), MAT.crystalCyan);
          ribbon.position.set(0, 5, 0.6);
          const pool = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.6, 12), waterMat);
          pool.position.set(0, 0.3, 2.2);
          g.add(cliff, ribbon, pool);
          break;
        }
        case 'A46': {
          const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 0.45, 4.2), MAT.timber);
          deck.position.y = 1.6;
          const postL = new THREE.Mesh(new THREE.BoxGeometry(12, 1.1, 0.2), MAT.timber);
          postL.position.set(0, 2.2, 2.0);
          const postR = postL.clone();
          postR.position.z = -2.0;
          g.add(deck, postL, postR);
          break;
        }
        case 'A47': {
          const span = new THREE.Mesh(new THREE.BoxGeometry(28, 2.2, 7.5), MAT.limestone);
          span.position.y = 5.2;
          const p1 = new THREE.Mesh(new THREE.BoxGeometry(4, 6, 8), MAT.limestone);
          p1.position.set(-9, 3, 0);
          const p2 = p1.clone();
          p2.position.x = 9;
          g.add(span, p1, p2);
          break;
        }
        case 'A48': case 'A49': {
          const pavMat = code === 'A49' ? MAT.roofTerracotta : MAT.limestone;
          const base = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8), pavMat);
          base.position.y = 0.2;
          g.add(base);
          break;
        }
        case 'A50': {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.2, 6), MAT.timber);
          pole.position.y = 1.6;
          const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), MAT.emberGlow);
          lamp.position.y = 3.25;
          g.add(pole, lamp);
          break;
        }
        case 'A51': {
          const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 0.35), MAT.timber); p1.position.set(-2.5, 0.9, 0);
          const p2 = p1.clone(); p2.position.x = 2.5;
          const rail1 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 0.18), MAT.timber); rail1.position.set(0, 1.35, 0);
          const rail2 = rail1.clone(); rail2.position.y = 0.7;
          g.add(p1, p2, rail1, rail2);
          break;
        }
        case 'A52': {
          const colL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 7.5, 2.4), MAT.limestone);
          colL.position.set(-3.6, 3.75, 0);
          const colR = colL.clone();
          colR.position.x = 3.6;
          const lintel = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.8, 3.0), MAT.limestone);
          lintel.position.y = 8.1;
          g.add(colL, colR, lintel);
          break;
        }
        case 'A53': {
          const body = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.2, 12.5), MAT.plaster);
          body.position.y = 2.6;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(8.8, 4.2, 4), MAT.roofSlate);
          roof.rotation.y = Math.PI / 4;
          roof.position.y = 7.3;
          g.add(body, roof);
          break;
        }
        case 'A54': {
          const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 2.2), MAT.timber);
          counter.position.y = 0.55;
          const awning = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.4, 4), MAT.roofTerracotta);
          awning.rotation.y = Math.PI / 4;
          awning.position.y = 3.1;
          g.add(counter, awning);
          break;
        }
        case 'A55': {
          const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.1, 1.1, 10), MAT.limestone);
          basin.position.y = 0.55;
          const waterPool = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.9, 10), waterMat);
          waterPool.position.y = 0.7;
          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.8, 4.2, 8), MAT.limestone);
          spire.position.y = 2.1;
          const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), MAT.sealGlow);
          orb.position.y = 4.6;
          g.add(basin, waterPool, spire, orb);
          break;
        }
        case 'A56': case 'A57': case 'A58': case 'A60': case 'A61': case 'A65': {
          const leftW = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.basalt);
          leftW.scale.setScalar(2.4); leftW.position.set(-3.4, 0, 0);
          const rightW = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.basalt);
          rightW.scale.setScalar(2.4); rightW.position.set(3.4, 0, 0);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.0, 4.5), MAT.basalt);
          cap.position.set(0, 5.4, 0);
          g.add(leftW, rightW, cap);
          break;
        }
        case 'A59': {
          for (let i = 0; i < 5; i++) {
            const cr = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.8 - i * 0.3, 5), MAT.crystalCyan);
            cr.position.set((i - 2) * 0.45, 1.1, (i % 2) * 0.35);
            cr.rotation.z = (i - 2) * 0.22;
            g.add(cr);
          }
          break;
        }
        case 'A62': {
          const arena = new THREE.Mesh(new THREE.CylinderGeometry(11, 11.5, 0.6, 20), MAT.limestone);
          arena.position.y = 0.3;
          const rim = new THREE.Mesh(new THREE.TorusGeometry(10.8, 0.25, 6, 24), MAT.sealGlow);
          rim.rotation.x = Math.PI / 2; rim.position.y = 0.65;
          g.add(arena, rim);
          break;
        }
        case 'A63': {
          const dais = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 8.5, 0.9, 16), MAT.limestone);
          dais.position.y = 0.45;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.32, 8, 24), MAT.sealGlow);
          ring.rotation.x = Math.PI / 2;
          ring.position.y = 1.05;
          const shard = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), MAT.sealGlow);
          shard.position.y = 3.2;
          g.add(dais, ring, shard);
          break;
        }
        default: {
          if (num <= 8) {
            const tile = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 10), MAT.limestone);
            tile.position.y = 0.6;
            const contour = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.8, 2.6, 8), MAT.foliageLush);
            contour.position.y = 2.2;
            g.add(tile, contour);
          } else if (num >= 40 && num <= 42) {
            const shelf = new THREE.Mesh(new THREE.CylinderGeometry(6, 3.5, 3.5, 7), MAT.basalt);
            shelf.position.y = 2.5;
            const cloud = new THREE.Mesh(buildSculptedCloudGeometry(4, 2.5), MAT.cloudMat);
            cloud.scale.setScalar(0.32);
            cloud.position.y = 5.5;
            g.add(shelf, cloud);
          } else if (num === 43 || num === 44) {
            const bank = new THREE.Mesh(new THREE.BoxGeometry(10, 0.8, 8), MAT.sandstone);
            const stream = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.95, 4.8), waterMat);
            g.add(bank, stream);
          } else {
            const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4, 1.2, 8), MAT.limestone);
            pedestal.position.y = 0.6;
            const core = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), MAT.sealGlow);
            core.position.y = 3.4;
            g.add(pedestal, core);
          }
        }
      }
      g.traverse(obj => {
        if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; }
      });
      return g;
    }

    // Build all 45 Surveyed Map Landmarks onto the Unified Terrain
    const mapAnchors3D = new Map();

    function buildAll45MapLandmarks() {
      MAPS_DATA.forEach(m => {
        const baseY = m.yOverride !== undefined ? m.yOverride : getTerrainHeight(m.x, m.z);
        m.computedY = baseY;

        const group = new THREE.Group();
        group.position.set(m.x, baseY, m.z);
        group.userData = { kind: 'map', data: m };

        const beaconHeight = m.code === 'MAP01' || m.code === 'MAP45' ? 4.5 : 8.5;
        const beaconCrystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.35, 0),
          m.cat === 'main' ? MAT.sealGlow : (m.cat === 'aerial' ? MAT.emberGlow : MAT.crystalCyan)
        );
        beaconCrystal.position.y = Math.max(m.h * 0.55, beaconHeight) + 3.5;
        beaconCrystal.userData = { kind: 'map', data: m };
        clickablePickables.push(beaconCrystal);
        animatedSeals.push(beaconCrystal);
        group.add(beaconCrystal);

        if (m.code !== 'MAP01' && m.code !== 'MAP45') {
          const colBox = new THREE.Mesh(
            new THREE.BoxGeometry(Math.min(m.w, 160), Math.max(m.h, 8), Math.min(m.d, 160)),
            MAT.colliderWire
          );
          colBox.position.set(m.x, baseY + Math.max(m.h, 8) / 2, m.z);
          collisionGroup.add(colBox);
        }

        switch (m.type) {
          case 'wolfveil_hub': {
            group.add(createModuleMesh('A55'));
            const tower = new THREE.Mesh(new THREE.BoxGeometry(6.5, 22, 6.5), MAT.limestone);
            tower.position.set(0, 11, 35);
            const spire = new THREE.Mesh(new THREE.ConeGeometry(5.2, 6.5, 4), MAT.roofSlate);
            spire.rotation.y = Math.PI / 4;
            spire.position.set(0, 25.2, 35);
            group.add(tower, spire);
            const oath = createModuleMesh('A19');
            oath.position.set(-28, 0, 18);
            group.add(oath);
            const bridge = createModuleMesh('A47');
            bridge.position.set(70, -2.2, 0);
            group.add(bridge);
            const houseOffsets = [[-36, -28], [32, -30], [-38, -4], [34, 28], [16, -42], [-18, -44]];
            houseOffsets.forEach(([hx, hz], idx) => {
              const h = createModuleMesh('A53');
              h.position.set(hx, 0, hz);
              h.rotation.y = (idx % 2) * Math.PI * 0.5;
              group.add(h);
            });
            [[-14, -18], [-22, -18], [14, -18]].forEach(([sx, sz]) => {
              const stall = createModuleMesh('A54');
              stall.position.set(sx, 0, sz);
              group.add(stall);
            });
            const siegeDebris = new THREE.Group();
            for (let r = 0; r < 4; r++) {
              const charBeam = new THREE.Mesh(new THREE.BoxGeometry(8, 1.4, 1.4), MAT.charred);
              charBeam.position.set(-20 + r * 14, 1.2, -12 + (r % 2) * 20);
              charBeam.rotation.set(0.2, r * 0.7, 0.35);
              siegeDebris.add(charBeam);
            }
            siegeDebris.visible = false;
            realityConditionalGroups.siegeOnly.push(siegeDebris);
            group.add(siegeDebris);
            for (let a = 0; a < 8; a++) {
              const ang = (a / 8) * Math.PI * 2;
              if (Math.abs(Math.cos(ang)) > 0.9) continue;
              const wall = new THREE.Mesh(new THREE.BoxGeometry(26, 6.5, 2.6), MAT.limestone);
              wall.position.set(Math.cos(ang) * 92, 3.25, Math.sin(ang) * 78);
              wall.lookAt(m.x, baseY + 3.25, m.z);
              group.add(wall);
            }
            break;
          }
          case 'overlap_sanctuary': {
            const floor = new THREE.Mesh(new THREE.BoxGeometry(42, 0.8, 42), MAT.limestone);
            floor.position.y = 0.4;
            const seal = createModuleMesh('A63');
            const gateE = createModuleMesh('A52'); gateE.position.set(20, 0, 0); gateE.rotation.y = Math.PI / 2;
            const gateW = createModuleMesh('A52'); gateW.position.set(-20, 0, 0); gateW.rotation.y = Math.PI / 2;
            const overlapEchoes = new THREE.Group();
            const body15 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 2.3, 8), MAT.sealGlow);
            body15.position.set(-4.5, 2.0, 0);
            const body18 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 2.5, 8), MAT.emberGlow);
            body18.position.set(4.5, 2.1, 0);
            overlapEchoes.add(body15, body18);
            overlapEchoes.visible = false;
            realityConditionalGroups.overlapOnly.push(overlapEchoes);
            group.add(floor, seal, gateE, gateW, overlapEchoes);
            break;
          }
          case 'road_wagon': {
            const road = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 110), MAT.sandstone);
            road.position.y = 0.2;
            const wagon = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 5.4), MAT.timber);
            wagon.position.set(4.5, 1.4, 8);
            const boulder = createModuleMesh('A27');
            boulder.position.set(-4.2, 0, -12);
            const wBridge = createModuleMesh('A46');
            wBridge.rotation.y = Math.PI / 2;
            wBridge.position.set(0, -0.5, 36);
            const l1 = createModuleMesh('A50'); l1.position.set(3.2, 0, -24);
            const l2 = createModuleMesh('A50'); l2.position.set(-3.2, 0, 22);
            group.add(road, wagon, boulder, wBridge, l1, l2);
            break;
          }
          case 'lunar_clearing': {
            group.add(createModuleMesh('A63'));
            for (let i = 0; i < 12; i++) {
              const ang = (i / 12) * Math.PI * 2;
              const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.5 + (i % 3), 1.4), MAT.limestone);
              pillar.position.set(Math.cos(ang) * 15.5, 2.2, Math.sin(ang) * 15.5);
              group.add(pillar);
            }
            break;
          }
          case 'siege_city': {
            for (let i = 0; i < 7; i++) {
              const ruin = new THREE.Mesh(new THREE.BoxGeometry(11, 6 + (i % 3) * 3, 10), MAT.charred);
              ruin.position.set((i - 3) * 20, 3, (i % 2 === 0 ? -22 : 24));
              group.add(ruin);
            }
            const barrier = new THREE.Mesh(new THREE.BoxGeometry(36, 4.2, 3), MAT.timber);
            barrier.position.set(-32, 2.1, 0);
            group.add(barrier);
            break;
          }
          case 'neutral_hall': {
            const mainHall = new THREE.Mesh(new THREE.BoxGeometry(24, 12, 32), MAT.limestone);
            mainHall.position.y = 6;
            const hallRoof = new THREE.Mesh(new THREE.ConeGeometry(21, 6, 4), MAT.roofSlate);
            hallRoof.rotation.y = Math.PI / 4;
            hallRoof.position.y = 15;
            const bannerColors = [0xe11d48, 0xf59e0b, 0x2563eb];
            const campPos = [[-36, 0], [36, 0], [0, 38]];
            campPos.forEach(([cx, cz], idx) => {
              const bMat = new THREE.MeshStandardMaterial({ color: bannerColors[idx], roughness: 0.5 });
              const pavilion = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 7, 5, 6), bMat);
              pavilion.position.set(cx, 4.5, cz);
              group.add(pavilion);
            });
            group.add(mainHall, hallRoof);
            break;
          }
          case 'observatory': {
            const ringBase = new THREE.Mesh(new THREE.CylinderGeometry(12, 13, 3.5, 18), MAT.limestone);
            ringBase.position.y = 1.75;
            const armillary = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.45, 8, 24), MAT.bronze);
            armillary.position.y = 11;
            animatedRotators.push({ mesh: armillary, speedX: 0.35, speedY: 0.5 });
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * Math.PI * 2;
              const st = new THREE.Mesh(new THREE.BoxGeometry(4, 2.2, 4), MAT.limestone);
              st.position.set(Math.cos(a) * 19, 1.1, Math.sin(a) * 19);
              group.add(st);
            }
            group.add(ringBase, armillary);
            break;
          }
          case 'twelve_precinct': {
            const colonnade = new THREE.Mesh(new THREE.BoxGeometry(74, 1.2, 58), MAT.limestone);
            colonnade.position.y = 0.6;
            group.add(colonnade);
            [-22, 0, 22].forEach(ox => {
              const court = createModuleMesh('A63');
              court.scale.setScalar(0.85);
              court.position.set(ox, 0.8, 0);
              group.add(court);
            });
            break;
          }
          case 'threshold_ring': {
            const outerRing = new THREE.Mesh(new THREE.TorusGeometry(16, 1.1, 8, 28), MAT.limestone);
            outerRing.rotation.x = Math.PI / 2;
            outerRing.position.y = 1.2;
            const portalA = createModuleMesh('A52'); portalA.position.set(-14, 0, 16);
            const portalB = createModuleMesh('A52'); portalB.position.set(14, 0, 16);
            group.add(outerRing, portalA, portalB, createModuleMesh('A63'));
            break;
          }
          case 'waterfall': {
            const cliff = new THREE.Mesh(new THREE.BoxGeometry(28, 24, 14), MAT.basalt);
            cliff.position.set(0, 10, -8);
            const fallSheet = new THREE.Mesh(
              new THREE.PlaneGeometry(9, 23),
              new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x0891b2, emissiveIntensity: 0.45, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
            );
            fallSheet.position.set(0, 10.5, -0.5);
            group.add(cliff, fallSheet);
            break;
          }
          case 'sunken_temple': {
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 9, 8), MAT.limestone);
              col.position.set(Math.cos(a) * 18, 2.5, Math.sin(a) * 14);
              group.add(col);
            }
            const bellTower = new THREE.Mesh(new THREE.BoxGeometry(5, 13, 5), MAT.bronze);
            bellTower.position.set(0, 5, 0);
            const dock = createModuleMesh('A46');
            dock.position.set(-28, 3.2, 0);
            group.add(bellTower, dock);
            break;
          }
          case 'gorge_bridges': {
            const highSpan = new THREE.Mesh(new THREE.BoxGeometry(52, 2.4, 6), MAT.limestone);
            highSpan.position.set(0, 28, 0);
            const lowSpan = createModuleMesh('A46');
            lowSpan.position.set(0, 6, 22);
            group.add(highSpan, lowSpan);
            break;
          }
          case 'sky_mountain': {
            const island = new THREE.Mesh(new THREE.ConeGeometry(28, 26, 7), MAT.basalt);
            island.rotation.x = Math.PI;
            island.position.y = -13;
            const deck = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 11), MAT.limestone);
            deck.position.set(14, 0.6, 0);
            const swordMonolith = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6.5, 1.8), MAT.sealGlow);
            swordMonolith.position.set(0, 3.5, 0);
            group.add(island, deck, swordMonolith);

            const northShelf = new THREE.Group();
            northShelf.position.set(140 - m.x, 165 - baseY, 610 - m.z);
            const nRock = new THREE.Mesh(new THREE.ConeGeometry(20, 18, 7), MAT.basalt);
            nRock.rotation.x = Math.PI;
            nRock.position.y = -9;
            const nPad = new THREE.Mesh(new THREE.BoxGeometry(26, 1.2, 18), MAT.limestone);
            northShelf.add(nRock, nPad);
            group.add(northShelf);
            break;
          }
          case 'neutral_cell': {
            const slab = new THREE.Mesh(new THREE.BoxGeometry(30, 2, 30), MAT.limestone);
            const border = new THREE.Mesh(new THREE.BoxGeometry(30.4, 2.4, 30.4), MAT.colliderWire);
            group.add(slab, border);
            break;
          }
          case 'village_mill': {
            const millHouse = createModuleMesh('A53');
            const wheel = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.5, 6, 12), MAT.timber);
            wheel.position.set(5.4, 4.2, 0);
            wheel.rotation.y = Math.PI / 2;
            animatedRotators.push({ mesh: wheel, speedX: 1.2, speedY: 0 });
            const cottage = createModuleMesh('A53'); cottage.position.set(-18, 0, 14); cottage.scale.setScalar(0.8);
            const road = createModuleMesh('A09'); road.position.set(0, 0, -16);
            group.add(millHouse, wheel, cottage, road);
            break;
          }
          case 'woodland_crypt': {
            const caveA = createModuleMesh('A56'); caveA.position.set(-14, 0, -10);
            const caveB = createModuleMesh('A56'); caveB.position.set(14, 0, -10);
            const cryptArch = createModuleMesh('A52'); cryptArch.position.set(0, 0, 14);
            const crystals = createModuleMesh('A59'); crystals.position.set(-8, 0, -6);
            const campFence = createModuleMesh('A51'); campFence.position.set(18, 0, 12);
            const tree = createModuleMesh('A20'); tree.position.set(-20, 0, 14);
            group.add(caveA, caveB, cryptArch, crystals, campFence, tree);
            break;
          }
          case 'mine_refuge': {
            const adit = createModuleMesh('A56'); adit.scale.setScalar(1.3);
            const ventShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 14, 8), MAT.timber);
            ventShaft.position.set(-14, 7, -8);
            const bench = createModuleMesh('A54'); bench.position.set(10, 0, 8);
            const l1 = createModuleMesh('A50'); l1.position.set(-6, 0, 10);
            const l2 = createModuleMesh('A50'); l2.position.set(6, 0, 10);
            group.add(adit, ventShaft, bench, l1, l2);
            break;
          }
          case 'family_homes': {
            const homeA = createModuleMesh('A53'); homeA.position.set(-13, 0, 0);
            const homeB = createModuleMesh('A53'); homeB.position.set(13, 0, 4); homeB.rotation.y = Math.PI;
            const fence = createModuleMesh('A51'); fence.position.set(0, 0, -10);
            group.add(homeA, homeB, fence);
            break;
          }
          case 'hollow_memorial': {
            const peakL = createModuleMesh('A37'); peakL.position.set(-18, 0, -14); peakL.scale.set(1.4, 2.2, 1.4);
            const peakR = createModuleMesh('A37'); peakR.position.set(18, 0, -14); peakR.scale.set(1.4, 2.0, 1.4);
            const court = new THREE.Mesh(new THREE.BoxGeometry(24, 0.8, 28), MAT.limestone); court.position.set(0, 0.4, 8);
            for (let s = -2; s <= 2; s++) {
              const stele = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.8, 0.7), MAT.limestone);
              stele.position.set(s * 4.4, 2.8, -2);
              group.add(stele);
            }
            const scaffold = new THREE.Mesh(new THREE.BoxGeometry(6, 9, 4), MAT.timber);
            scaffold.position.set(11, 4.5, 4);
            group.add(peakL, peakR, court, scaffold);
            break;
          }
          case 'gate_fields': {
            const yard = new THREE.Mesh(new THREE.BoxGeometry(25, 0.5, 30), MAT.sandstone); yard.position.y = 0.25;
            const gate = createModuleMesh('A52'); gate.position.set(0, 0, -15);
            const bridge = createModuleMesh('A47'); bridge.position.set(-28, -1.5, 8); bridge.scale.setScalar(0.75);
            const bypass = createModuleMesh('A46'); bypass.position.set(26, -0.5, 10);
            const stall = createModuleMesh('A54'); stall.position.set(-8, 0, 4);
            group.add(yard, gate, bridge, bypass, stall);
            break;
          }
          case 'border_town': {
            const h1 = createModuleMesh('A53'); h1.position.set(-14, 0, -8);
            const h2 = createModuleMesh('A53'); h2.position.set(14, 0, -8);
            const guardhouse = new THREE.Mesh(new THREE.BoxGeometry(9, 8.5, 10), MAT.limestone);
            guardhouse.position.set(0, 4.25, 14);
            const roofWalk = new THREE.Mesh(new THREE.BoxGeometry(28, 0.45, 2.8), MAT.timber);
            roofWalk.position.set(0, 5.6, -8);
            const sigLamp = createModuleMesh('A50'); sigLamp.position.set(0, 5.8, -8);
            group.add(h1, h2, guardhouse, roofWalk, sigLamp);
            break;
          }
          case 'ending_a': {
            const terrace = createModuleMesh('A62');
            const arch = createModuleMesh('A52'); arch.position.set(0, 0, -9);
            const fnt = createModuleMesh('A55');
            const blooms = createModuleMesh('A24'); blooms.position.set(8, 0, 6);
            group.add(terrace, arch, fnt, blooms);
            break;
          }
          case 'ending_b': {
            const dais = createModuleMesh('A63');
            const archL = createModuleMesh('A52'); archL.position.set(-10, 0, 0); archL.rotation.y = Math.PI / 3;
            const archR = createModuleMesh('A52'); archR.position.set(10, 0, 0); archR.rotation.y = -Math.PI / 3;
            const lamp = createModuleMesh('A50'); lamp.position.set(0, 1, 7);
            group.add(dais, archL, archR, lamp);
            break;
          }
          case 'spring_bend': {
            const well = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 1.4, 10), MAT.limestone);
            well.position.set(-10, 0.7, -6);
            const arch = createModuleMesh('A52'); arch.position.set(10, 0, 8);
            const pier = createModuleMesh('A46'); pier.position.set(16, -0.4, -6);
            group.add(well, arch, pier);
            break;
          }
          case 'woodland_shrine': {
            const shrine = new THREE.Mesh(new THREE.BoxGeometry(8, 6.5, 9), MAT.timber); shrine.position.set(16, 3.25, -14);
            const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.5, 4), MAT.roofTerracotta);
            roof.rotation.y = Math.PI / 4; roof.position.set(16, 8.2, -14);
            const sluice = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 26), waterMat); sluice.position.set(22, 0.3, -10);
            const bed1 = createModuleMesh('A24'); bed1.position.set(26, 0, -14);
            const bed2 = createModuleMesh('A24'); bed2.position.set(26, 0, -4);
            group.add(shrine, roof, sluice, bed1, bed2);

            // ================================================================
            // AETHELGARD RUINS ADRIFT IN TIME — EMBEDDED IN GRASSY MEADOW
            // Positioned directly beside the Emerald Meadow Sumi-e Wind Vortex
            // ================================================================
            const aethelGroup = new THREE.Group();
            const axOff = -18;
            const azOff = 14;
            const localGround = (lx, lz) => getTerrainHeight(m.x + axOff + lx, m.z + azOff + lz) - baseY;
            aethelGroup.position.set(axOff, 0, azOff);

            // 1. Central 3-Tiered Cyclopean Chrono-Shrine Pedestal & Floating Time Crystal
            for (let s = 0; s < 3; s++) {
              const rad = 3.2 - s * 0.78;
              const tier = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.limestone);
              tier.scale.set(rad, 0.55, rad * 0.94);
              tier.position.set(0, localGround(0, 0) + s * 0.48, 0);
              tier.rotation.y = s * 1.1;
              aethelGroup.add(tier);
            }
            const chronoCrystal = new THREE.Mesh(
              new THREE.OctahedronGeometry(1.15, 1),
              new THREE.MeshStandardMaterial({
                color: 0x7ef4ff,
                emissive: 0x2ba8c4,
                emissiveIntensity: 0.95,
                roughness: 0.2,
                metalness: 0.3,
                flatShading: true
              })
            );
            chronoCrystal.scale.set(0.85, 1.65, 0.85);
            chronoCrystal.position.set(0, localGround(0, 0) + 3.6, 0);
            animatedSeals.push(chronoCrystal);
            aethelGroup.add(chronoCrystal);

            // 2. Rotating Golden Sundial Astrolabe Rings above the Shrine
            const astroRings = new THREE.Group();
            astroRings.position.set(0, localGround(0, 0) + 7.2, 0);
            for (let r = 0; r < 2; r++) {
              const ringMesh = new THREE.Mesh(
                new THREE.TorusGeometry(3.8 - r * 1.05, 0.22, 6, 22),
                MAT.bronze
              );
              ringMesh.rotation.set(r * 0.9 + 0.4, r * 0.6, 0.3);
              astroRings.add(ringMesh);
              animatedRotators.push({
                mesh: ringMesh,
                speedX: r === 0 ? 0.15 : -0.55,
                speedY: r === 0 ? 0.45 : 0.2
              });
            }
            aethelGroup.add(astroRings);

            // 3. Uneven Weathered Flagstone Plaza & Radial Sundial Hour Monoliths
            for (let f = 0; f < 22; f++) {
              const fa = (f / 22) * Math.PI * 2 + (f % 3) * 0.2;
              const fr = 3.2 + (f % 5) * 1.9;
              const fx = Math.cos(fa) * fr;
              const fz = Math.sin(fa) * fr;
              const slab = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.limestone);
              slab.scale.set(1.25 + (f % 3) * 0.3, 0.24, 1.15 + (f % 2) * 0.3);
              slab.position.set(fx, localGround(fx, fz) - 0.05, fz);
              slab.rotation.y = fa * 1.7;
              aethelGroup.add(slab);
            }
            for (let hIdx = 0; hIdx < 8; hIdx++) {
              const ha = (hIdx / 8) * Math.PI * 2 + 0.25;
              const hx = Math.cos(ha) * 10.5;
              const hz = Math.sin(ha) * 10.5;
              const tall = 2.2 + (hIdx % 3) * 0.85;
              const mono = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.basalt);
              mono.scale.set(0.85, tall, 0.78);
              mono.position.set(hx, localGround(hx, hz) - 0.1, hz);
              mono.rotation.set((hIdx % 2 === 0 ? 0.12 : -0.1), -ha, 0.08);
              aethelGroup.add(mono);
            }

            // 4. Three Megalithic Cyclopean Trilithon Arches (Intact & Collapsed)
            const buildTrilithon = (tx, tz, yaw, sc, broken) => {
              const archG = new THREE.Group();
              archG.position.set(tx, localGround(tx, tz), tz);
              archG.rotation.y = yaw;
              const span = 2.6 * sc;
              const pH = 3.6 * sc;

              const lBase = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.limestone);
              lBase.scale.set(0.95 * sc, pH * 0.55, 0.9 * sc);
              lBase.position.set(-span, 0, 0);
              const lTop = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.limestone);
              lTop.scale.set(0.85 * sc, pH * 0.5, 0.82 * sc);
              lTop.position.set(-span + 0.08 * sc, pH * 0.52, 0.04 * sc);

              const rBase = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.limestone);
              rBase.scale.set(0.98 * sc, pH * 0.56, 0.9 * sc);
              rBase.position.set(span, 0, 0);
              archG.add(lBase, lTop, rBase);

              if (!broken) {
                const rTop = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.limestone);
                rTop.scale.set(0.84 * sc, pH * 0.48, 0.82 * sc);
                rTop.position.set(span - 0.06 * sc, pH * 0.52, -0.04 * sc);
                const lintel = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.limestone);
                lintel.scale.set(span * 1.45, 0.85 * sc, 1.15 * sc);
                lintel.position.set(0, pH * 0.96, 0);
                archG.add(rTop, lintel);
              } else {
                const fallen = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.limestone);
                fallen.scale.set(span * 1.15, 0.8 * sc, 1.05 * sc);
                fallen.position.set(span * 0.55, 0.1 * sc, 1.5 * sc);
                fallen.rotation.set(0.24, 0.42, -0.38);
                archG.add(fallen);
              }
              aethelGroup.add(archG);
            };
            buildTrilithon(0, -14.5, 0.08, 1.2, false);
            buildTrilithon(-15.5, -4.5, 1.15, 1.0, false);
            buildTrilithon(15.5, -3.5, -1.12, 1.0, true);

            // 5. Dry-Stone Circular Ruined Dwellings & Gnarled Sky-Trees
            const buildDryStoneRuin = (dx, dz, rad) => {
              for (let w = 0; w < 14; w++) {
                const wa = (w / 14) * Math.PI * 2;
                if (Math.abs(wa - 1.2) < 0.45) continue; // Doorway gap
                const wx = dx + Math.cos(wa) * rad;
                const wz = dz + Math.sin(wa) * rad;
                const layers = (w % 3 === 0) ? 1 : 2;
                for (let l = 0; l < layers; l++) {
                  const st = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.basalt);
                  st.scale.set(1.05, 0.72, 0.88);
                  st.position.set(wx, localGround(wx, wz) + l * 0.62, wz);
                  st.rotation.y = -wa + Math.PI * 0.5;
                  aethelGroup.add(st);
                }
              }
            };
            buildDryStoneRuin(-13, 11, 4.6);
            buildDryStoneRuin(13, 10, 4.3);

            // Gnarled Wind-Swept Sky-Trees framing the ruins in the grass
            [[-21, -12, 1.15], [20, -11, 1.05], [-20, 18, 1.2], [19, 17, 1.1]].forEach(([tx, tz, tsc]) => {
              const tree = createModuleMesh('A20');
              tree.scale.setScalar(tsc);
              tree.position.set(tx, localGround(tx, tz), tz);
              aethelGroup.add(tree);
            });

            // Orbiting Suspended Time-Debris Stones around the Shrine
            for (let d = 0; d < 6; d++) {
              const da = (d / 6) * Math.PI * 2;
              const dr = 13.5 + (d % 2) * 3.5;
              const shard = new THREE.Mesh(SHARED_CARVED_ROCK_GEO, MAT.limestone);
              shard.scale.set(0.65, 0.45, 0.6);
              shard.position.set(Math.cos(da) * dr, localGround(0, 0) + 4.5 + (d % 3) * 1.4, Math.sin(da) * dr);
              animatedSeals.push(shard);
              aethelGroup.add(shard);
            }

            group.add(aethelGroup);
            break;
          }
          case 'watchtower': {
            const tower = new THREE.Mesh(new THREE.BoxGeometry(7.5, 12, 7.5), MAT.limestone);
            tower.position.set(-10, 6, 0);
            const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.4, 8), MAT.bronze);
            scope.rotation.z = Math.PI / 3; scope.position.set(-8, 12.8, 0);
            for (let gIdx = 0; gIdx < 6; gIdx++) {
              const grave = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.4), MAT.limestone);
              grave.position.set(8 + (gIdx % 3) * 4, 1.0, -6 + Math.floor(gIdx / 3) * 6);
              group.add(grave);
            }
            group.add(tower, scope);
            break;
          }
          case 'mountain_forge': {
            const smithy = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 12), MAT.basalt); smithy.position.set(-10, 3.5, 0);
            const hearth = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 2.4, 8), MAT.emberGlow);
            hearth.position.set(-2, 1.2, 6);
            const invArch = createModuleMesh('A56'); invArch.position.set(14, 0, -6); invArch.scale.setScalar(1.4);
            const invStair = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 10), MAT.limestone);
            invStair.position.set(14, 7.5, -6); invStair.rotation.x = 0.35;
            group.add(smithy, hearth, invArch, invStair);
            break;
          }
          case 'sanctuary_pass': {
            const gate = createModuleMesh('A52');
            const watchPost = new THREE.Mesh(new THREE.BoxGeometry(7, 5.5, 7), MAT.timber);
            watchPost.position.set(-12, 2.75, 6);
            const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.5, 6), MAT.bronze);
            spear.position.set(13, 2.75, -8); spear.rotation.z = 0.2;
            group.add(gate, watchPost, spear);
            break;
          }
          case 'tameri_canal': {
            const canalWall = new THREE.Mesh(new THREE.BoxGeometry(56, 1.6, 5.5), MAT.sandstone); canalWall.position.y = 0.8;
            const canalWater = new THREE.Mesh(new THREE.BoxGeometry(56.2, 1.8, 3.4), waterMat); canalWater.position.y = 0.9;
            const pumpWheel = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.4, 6, 12), MAT.bronze);
            pumpWheel.position.set(-12, 3.4, 0);
            animatedRotators.push({ mesh: pumpWheel, speedX: 0, speedY: 1.1 });
            const clinic = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 16), MAT.plaster);
            clinic.position.set(8, 3, 16);
            group.add(canalWall, canalWater, pumpWheel, clinic);
            break;
          }
          case 'marsh_fort': {
            const fort = new THREE.Mesh(new THREE.BoxGeometry(18, 8.5, 16), MAT.basalt); fort.position.set(8, 4.25, 0);
            const boardwalk = createModuleMesh('A46'); boardwalk.position.set(-12, -0.3, 0);
            const bannerMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 });
            const banner = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 3.2), bannerMat);
            banner.position.set(-16, 4, 10);
            group.add(fort, boardwalk, banner);
            break;
          }
          case 'limestone_cave': {
            const cave = createModuleMesh('A56'); cave.position.set(10, 0, -8); cave.scale.setScalar(1.3);
            const wagon = createModuleMesh('A54'); wagon.position.set(-12, 0, 8);
            const road = createModuleMesh('A09'); road.position.set(-12, 0, 0);
            group.add(cave, wagon, road);
            break;
          }
          case 'storm_cliff': {
            const cliff = createModuleMesh('A28'); cliff.position.set(12, 0, 0);
            const lodge = createModuleMesh('A53'); lodge.position.set(-8, 0, -6);
            const shelter = new THREE.Mesh(new THREE.BoxGeometry(10, 4.5, 12), MAT.limestone);
            shelter.position.set(-6, 2.25, 12);
            group.add(cliff, lodge, shelter);
            break;
          }
          case 'lunar_vault': {
            [6, 9.5, 13].forEach((rad, rIdx) => {
              const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.45, 6, 24), rIdx === 0 ? MAT.sealGlow : MAT.limestone);
              ring.rotation.x = Math.PI / 2; ring.position.y = 0.6 + rIdx * 0.2;
              group.add(ring);
            });
            const vaultGate = createModuleMesh('A52'); vaultGate.position.set(0, 0, -15);
            const pilgrimCave = createModuleMesh('A56'); pilgrimCave.position.set(18, 0, 8);
            group.add(vaultGate, pilgrimCave);
            break;
          }
          case 'lunar_spring': {
            const basin = createModuleMesh('A55');
            const grotto = createModuleMesh('A56'); grotto.position.set(10, 0, -8);
            const lamp = createModuleMesh('A50'); lamp.position.set(5, 0, -4);
            group.add(basin, grotto, lamp);
            break;
          }
          case 'depot_store': {
            const store = createModuleMesh('A53'); store.position.set(-14, 0, 0);
            const depotPad = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 28), MAT.limestone); depotPad.position.set(10, 0.25, 0);
            const stall1 = createModuleMesh('A54'); stall1.position.set(8, 0.5, -6);
            const stall2 = createModuleMesh('A54'); stall2.position.set(14, 0.5, 6);
            group.add(store, depotPad, stall1, stall2);
            break;
          }
          case 'twin_sanctuaries': {
            const sanA = createModuleMesh('A53'); sanA.position.set(-14, 0, 0); sanA.scale.setScalar(0.82);
            const sanB = createModuleMesh('A53'); sanB.position.set(14, 0, 0); sanB.scale.setScalar(0.82);
            const pond = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.4, 16), waterMat);
            pond.position.y = 0.25;
            group.add(sanA, sanB, pond);
            break;
          }
          case 'desert_marsh': {
            const dune1 = createModuleMesh('A31'); dune1.position.set(14, 0, -10);
            const dune2 = createModuleMesh('A31'); dune2.position.set(22, 0, 8);
            const lookout = new THREE.Mesh(new THREE.BoxGeometry(6, 8, 6), MAT.timber); lookout.position.set(-14, 4, 6);
            const boardwalk = createModuleMesh('A46'); boardwalk.position.set(-14, 0, -6);
            group.add(dune1, dune2, lookout, boardwalk);
            break;
          }
          case 'snow_plateau': {
            const snowPeak = createModuleMesh('A36'); snowPeak.position.set(-12, 0, -10); snowPeak.scale.setScalar(1.8);
            const thermalCave = createModuleMesh('A56'); thermalCave.position.set(12, 0, 6);
            const steam = new THREE.Mesh(buildSculptedCloudGeometry(3, 7.1), MAT.cloudMat);
            steam.scale.setScalar(0.25); steam.position.set(12, 7.5, 6);
            const windbreak = new THREE.Mesh(new THREE.BoxGeometry(12, 3.8, 2.2), MAT.basalt);
            windbreak.position.set(-2, 1.9, 14);
            group.add(snowPeak, thermalCave, steam, windbreak);
            break;
          }
          case 'bamboo_coast': {
            const terrace = new THREE.Mesh(new THREE.BoxGeometry(18, 1.0, 20), MAT.limestone); terrace.position.set(-12, 0.5, 0);
            const seaArch = createModuleMesh('A52'); seaArch.position.set(14, 0, -10); seaArch.scale.setScalar(1.3);
            const harborPier = createModuleMesh('A46'); harborPier.position.set(18, -0.5, 10);
            group.add(terrace, seaArch, harborPier);
            break;
          }
          case 'desert_observatory': {
            const dialCourt = new THREE.Mesh(new THREE.CylinderGeometry(11, 11.5, 0.8, 20), MAT.sandstone);
            dialCourt.position.y = 0.4;
            const gnomon = new THREE.Mesh(new THREE.ConeGeometry(1.4, 7.5, 6), MAT.bronze);
            gnomon.position.y = 4.1;
            for (let mIdx = 0; mIdx < 4; mIdx++) {
              const ang = (mIdx / 4) * Math.PI * 2 + 0.4;
              const mirror = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.35), MAT.sealGlow);
              mirror.position.set(Math.cos(ang) * 8.5, 2.0, Math.sin(ang) * 8.5);
              mirror.lookAt(m.x, baseY + 3.0, m.z);
              group.add(mirror);
            }
            group.add(dialCourt, gnomon);
            break;
          }
          case 'abandoned_quarter': {
            const pav = createModuleMesh('A48');
            const brick = createModuleMesh('A49'); brick.position.set(9, 0, 0);
            const ruinH = createModuleMesh('A53'); ruinH.position.set(-10, 0, -10);
            const cellarRim = new THREE.Mesh(new THREE.BoxGeometry(10, 1.4, 12), MAT.basalt);
            cellarRim.position.set(10, 0.7, -12);
            group.add(pav, brick, ruinH, cellarRim);
            break;
          }
          case 'hidden_garden': {
            const arch = createModuleMesh('A52'); arch.position.set(0, 0, -10);
            const fnt = createModuleMesh('A55'); fnt.scale.setScalar(0.75);
            [[-8, 6], [8, 6], [-8, -2], [8, -2]].forEach(([bx, bz]) => {
              const bed = createModuleMesh('A24');
              bed.position.set(bx, 0, bz);
              group.add(bed);
            });
            group.add(arch, fnt);
            break;
          }
          default: {
            const arch = createModuleMesh('A52');
            group.add(arch);
          }
        }

        landmarksGroup.add(group);
        mapAnchors3D.set(m.code, group);
      });
    }
    buildAll45MapLandmarks();

    // Build Portal & Regional Road Network Lines
    function buildPortalGraph() {
      const points = [];
      PORTAL_EDGES.forEach(([aCode, bCode]) => {
        const a = MAPS_DATA.find(m => m.code === aCode);
        const b = MAPS_DATA.find(m => m.code === bCode);
        if (!a || !b) return;
        const steps = 16;
        for (let s = 0; s < steps; s++) {
          const t1 = s / steps, t2 = (s + 1) / steps;
          const x1 = THREE.MathUtils.lerp(a.x, b.x, t1);
          const z1 = THREE.MathUtils.lerp(a.z, b.z, t1);
          const x2 = THREE.MathUtils.lerp(a.x, b.x, t2);
          const z2 = THREE.MathUtils.lerp(a.z, b.z, t2);
          points.push(
            new THREE.Vector3(x1, getTerrainHeight(x1, z1) + 1.8, z1),
            new THREE.Vector3(x2, getTerrainHeight(x2, z2) + 1.8, z2)
          );
        }
      });
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const lineMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.65 });
      portalsGroup.add(new THREE.LineSegments(lineGeo, lineMat));
    }
    // Editor portal graph omitted in native play.

    // Build 30 Named NPC Markers (FS_NPC_001 – FS_NPC_030)
    if(false) NPCS_DATA.forEach(npc => {
      const y = getTerrainHeight(npc.x, npc.z);
      npc.y = y;
      const g = new THREE.Group();
      g.position.set(npc.x, y, npc.z);
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.65, 2.2, 6),
        new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.4, flatShading: true })
      );
      body.position.y = 1.1;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 })
      );
      head.position.y = 2.65;
      body.userData = { kind: 'npc', data: npc };
      clickablePickables.push(body);
      g.add(body, head);
      npcMarkersGroup.add(g);
    });

    // ============================================================================
    // 6. HIGH-FPS INSTANCED SCATTER: WIND-SWAYING TREES, LAYERED BUSHES,
    //    WILDFLOWERS, MEADOW GRASS, VORONOI-CARVED ROCKS & 4 SUMI-E WIND VORTICES
    // ============================================================================
    function buildInstancedScatter() {
      const dummy = new THREE.Object3D();

      const systems=[];
      const occupied=new Map();
      for(const line of roadCenterlines)for(const p of line){const key=`${Math.floor(p.x/16)},${Math.floor(p.y/16)}`;if(!occupied.has(key))occupied.set(key,[]);occupied.get(key).push(p);}
      function isRoad(x,z){const cx=Math.floor(x/16),cz=Math.floor(z/16);for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const p of occupied.get(`${cx+dx},${cz+dz}`)||[])if(Math.hypot(p.x-x,p.y-z)<7)return true;return false;}
      function canPlant(x,z,large=false){const y=getTerrainHeight(x,z);return y>0.9&&y<36&&!(x>340&&z< -120)&&!(x>260&&z>140&&y<24)&&Math.hypot(x,z)>108&&Math.abs(x-getRiverCenterX(z))>27&&!isRoad(x,z)&&!MAPS_DATA.some(m=>m.code!=='MAP01'&&Math.abs(x-m.x)<m.w/2+(large?8:1)&&Math.abs(z-m.z)<m.d/2+(large?8:1));}
      function plantPrototype(sys,n,seed,scaleMin,scaleMax){systems.push(sys);const candidates=[];for(let i=0;i<n*12&&candidates.length<n;i++){const x=(hash2D(i+seed,3.7)-.5)*1850,z=(hash2D(i+seed,8.1)-.5)*1850;if(!canPlant(x,z,true))continue;const sc=scaleMin+hash2D(i+seed,6.4)*(scaleMax-scaleMin);dummy.position.set(x,getTerrainHeight(x,z),z);dummy.rotation.set(0,hash2D(i+seed,2.9)*Math.PI*2,0);dummy.scale.setScalar(sc);dummy.updateMatrix();candidates.push(dummy.matrix.clone());}sys.group.updateMatrixWorld(true);sys.group.traverse(obj=>{if(!obj.isMesh||!obj.visible)return;const instance=new THREE.InstancedMesh(obj.geometry,obj.material,candidates.length);const mat=new THREE.Matrix4();candidates.forEach((m,i)=>instance.setMatrixAt(i,mat.multiplyMatrices(m,obj.matrixWorld)));instance.castShadow=false;instance.receiveShadow=true;instance.computeBoundingSphere();scatterGroup.add(instance);});}
      plantPrototype(new LowPolyTreeSystem('oak'),450,100,0.75,1.3);
      plantPrototype(new LowPolyTreeSystem('pine'),450,2400,0.75,1.3);
      plantPrototype(new LowPolyTreeSystem('maple'),200,4100,0.75,1.3);
      plantPrototype(new FoliagePropSystem('bush'),850,5600,0.7,1.25);
      plantPrototype(new FoliagePropSystem('wildflowers'),1400,8700,0.65,1.15);
      plantPrototype(new CarvedRockSystem('crag'),450,12100,0.7,1.4);
      plantPrototype(new CarvedRockSystem('mossy'),300,18100,0.7,1.4);
      // Source grass blade geometry, shader, tints and flex attributes; terrain-conforming spatial batches.
      const grass=new GrassClusterSystem({bladeCount:640,radius:2.05,bladeHeight:0.75});systems.push(grass);
      const base=grass.mesh.geometry;
      for(let cx=-896;cx<896;cx+=64)for(let cz=-896;cz<896;cz+=64){
        const clusters=[];for(let i=0;i<20;i++){const x=cx+hash2D(cx+i,cz+2)*64,z=cz+hash2D(cz+i,cx+7)*64;if(canPlant(x,z))clusters.push([x,z]);}if(!clusters.length)continue;
        const geo=base.clone();const names=['aOffset','aScale','aOrientation','aTintColor'];const arrays=Object.fromEntries(names.map(n=>[n,[]]));
        for(const [x,z] of clusters)for(let i=0;i<base.instanceCount;i+=4){const a=base.attributes.aOffset;const wx=x+a.getX(i),wz=z+a.getZ(i);if(!canPlant(wx,wz))continue;arrays.aOffset.push(wx-cx,getTerrainHeight(wx,wz),wz-cz);for(const n of names.slice(1)){const at=base.attributes[n];for(let j=0;j<at.itemSize;j++)arrays[n].push(at.array[i*at.itemSize+j]);}}
        for(const n of names)geo.setAttribute(n,new THREE.InstancedBufferAttribute(new Float32Array(arrays[n]),base.attributes[n].itemSize));geo.instanceCount=arrays.aOffset.length/3;if(!geo.instanceCount)continue;geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(32,18,32),58);const mesh=new THREE.Mesh(geo,grass.material);mesh.position.set(cx,0,cz);mesh.frustumCulled=true;mesh.receiveShadow=true;scatterGroup.add(mesh);
      }
      plantSystems=systems;
      // 380 Mystical Blue-White Lunar Grass Blades around MAP03 & Sanctuaries (A15)
      const grassGeo = new THREE.ConeGeometry(0.28, 1.35, 4);
      grassGeo.translate(0, 0.65, 0);
      const lunarGrassMat = createWindSwayFoliageMaterial(0xbae6fd, {
        emissive: 0x0284c7,
        emissiveIntensity: 0.45
      });
      const instLunarGrass = new THREE.InstancedMesh(grassGeo, lunarGrassMat, 380);
      for (let i = 0; i < 380; i++) {
        const angle = hash2D(i, 3.14) * Math.PI * 2;
        const radius = 16.5 + hash2D(i, 6.28) * 20;
        const gx = -75 + Math.cos(angle) * radius;
        const gz = -330 + Math.sin(angle) * radius;
        const gy = getTerrainHeight(gx, gz);
        dummy.position.set(gx, gy - 0.05, gz);
        dummy.rotation.set((hash2D(i, 1.9) - 0.5) * 0.25, angle, 0);
        dummy.scale.setScalar(0.75 + hash2D(i, 4.4) * 0.65);
        dummy.updateMatrix();
        instLunarGrass.setMatrixAt(i, dummy.matrix);
      }
      scatterGroup.add(instLunarGrass);

      // Terraced Emerald Bamboo Stands at MAP39 (+760, +55) (A22)
      const bambooGeo = new THREE.CylinderGeometry(0.14, 0.18, 9.5, 5);
      bambooGeo.translate(0, 4.7, 0);
      const instBamboo = new THREE.InstancedMesh(bambooGeo, MAT.bamboo, 160);
      for (let i = 0; i < 160; i++) {
        const bx = 760 + (hash2D(i, 11.2) - 0.5) * 78;
        const bz = 55 + (hash2D(i, 15.7) - 0.5) * 72;
        const by = getTerrainHeight(bx, bz);
        dummy.position.set(bx, by - 0.1, bz);
        dummy.rotation.set((hash2D(i, 2.5) - 0.5) * 0.12, 0, (hash2D(i, 5.5) - 0.5) * 0.12);
        dummy.scale.setScalar(0.8 + hash2D(i, 9.9) * 0.5);
        dummy.updateMatrix();
        instBamboo.setMatrixAt(i, dummy.matrix);
      }
      scatterGroup.add(instBamboo);
    }
    buildInstancedScatter();

    // ============================================================================
    // 6B. FOUR REGIONAL SUMI-E WIND VORTICES / TORNADOES + SKY-WIDE SCULPTED
    //     LOW-POLY CLOUDS THROUGHOUT THE ENTIRE 2,000×2,000 m ATLAS
    // ============================================================================
    let vfxPoints = null;
    const skyClouds = [];
    const activeVortices = [];

    function createSumiBrushTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 256, 128);

      for (let i = 0; i < 64; i++) {
        const ny = i / 64;
        const edge = Math.abs(ny - 0.5) * 2.0;
        if (edge > 0.92) continue;
        const y = ny * 128;
        ctx.strokeStyle =
          edge < 0.35
            ? 'rgba(248, 250, 252, 0.92)'
            : i % 2 === 0
            ? 'rgba(56, 189, 248, 0.85)'
            : 'rgba(30, 58, 138, 0.82)';
        ctx.lineWidth = 1.5 + Math.random() * 3.5 * (1.0 - edge * 0.6);
        ctx.beginPath();
        ctx.moveTo(Math.random() * 40, y);
        ctx.lineTo(216 + Math.random() * 40, y + (Math.random() - 0.5) * 6);
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return tex;
    }

    function buildVFXCloudsAndVortices() {
      // 1. Sky-Wide Sculpted Low-Poly Clouds across the entire 2,000x2,000m world above
      const cloudBlueprints = [
        buildSculptedCloudGeometry(5, 1.3),
        buildSculptedCloudGeometry(6, 4.7),
        buildSculptedCloudGeometry(4, 9.2)
      ];
      for (let c = 0; c < 68; c++) {
        const cMesh = new THREE.Mesh(cloudBlueprints[c % cloudBlueprints.length], MAT.cloudMat);
        const cx = (hash2D(c, 1.9) - 0.5) * 1920;
        const cz = (hash2D(c, 7.3) - 0.5) * 1920;
        const cy = 135 + hash2D(c, 4.4) * 90;
        const cScale = 1.1 + hash2D(c, 8.6) * 1.4;
        cMesh.position.set(cx, cy, cz);
        cMesh.rotation.y = hash2D(c, 2.2) * Math.PI * 2;
        cMesh.scale.set(cScale, cScale * (0.85 + hash2D(c, 5.1) * 0.3), cScale);
        vfxGroup.add(cMesh);
        skyClouds.push({
          mesh: cMesh,
          driftSpeed: 3.2 + hash2D(c, 3.5) * 4.5,
          bobPhase: hash2D(c, 6.1) * Math.PI * 2,
          baseY: cy
        });
      }

      // 2. Four Regional Sumi-e Wind Updraft Vortices / Tornadoes:
      //    - Grass Area (MAP24 Meadow [-145, 195])
      //    - Sand Place (MAP37 Desert Escarpment [645, -265])
      //    - Snow Place (MAP38 Snow Plateau [-514, 705])
      //    - Middle of Eastern Ocean ([915, 165])
      const sharedSumiTex = createSumiBrushTexture();
      const vortexSpecs = [
        { id: 'grass', name: 'Emerald Meadow Vortex (Grass)', x: -145, z: 195, accent: 0x38bdf8, mapCode: 'MAP24' },
        { id: 'sand',  name: 'Golden Dune Vortex (Sand)',     x: 645,  z: -265, accent: 0xfbbf24, mapCode: 'MAP37' },
        { id: 'snow',  name: 'Astral Ridge Vortex (Snow)',    x: -514, z: 705,  accent: 0x67e8f9, mapCode: 'MAP38' },
        { id: 'ocean', name: 'Eastern Sea Vortex (Ocean)',    x: FS2_WIND.oceanX, z: FS2_WIND.oceanZ, accent: 0x60a5fa, mapCode: 'MAP31' }
      ];

      vortexSpecs.forEach(loc => {
        const groundY = Math.max(-0.35, getTerrainHeight(loc.x, loc.z));
        const baseRadius = 14.0;
        const topRadius = 28.0;
        const height = 135.0;

        const vGroup = new THREE.Group();
        vGroup.position.set(loc.x, groundY, loc.z);
        vfxGroup.add(vGroup);

        const ribbons = [];
        const ribbonLayers = [
          { rScale: 0.55, turns: 3.0, width: 5.5, color: 0xf8fafc, speed: 2.8, phase: 0.0 },
          { rScale: 0.78, turns: 2.5, width: 6.8, color: loc.accent, speed: 2.3, phase: 1.5 },
          { rScale: 1.00, turns: 2.1, width: 7.4, color: 0x2563eb, speed: 1.9, phase: 3.1 },
          { rScale: 1.18, turns: 1.8, width: 6.2, color: 0x64748b, speed: 1.6, phase: 4.6 }
        ];

        const segsAlong = 36;
        ribbonLayers.forEach(spec => {
          const positions = [];
          const uvs = [];
          const indices = [];

          for (let s = 0; s <= segsAlong; s++) {
            const t = s / segsAlong;
            const y = t * height;
            const r = THREE.MathUtils.lerp(baseRadius, topRadius, Math.pow(t, 1.2)) * spec.rScale;
            const ang = t * Math.PI * 2.0 * spec.turns + spec.phase;
            const taper = Math.sin(t * Math.PI);
            const halfH = spec.width * 0.5 * (0.35 + 0.65 * taper);

            const cx = Math.cos(ang) * r;
            const cz = Math.sin(ang) * r;
            positions.push(cx, y - halfH, cz);
            positions.push(cx * 1.05, y + halfH, cz * 1.05);
            uvs.push(t * 4.0, 0.0, t * 4.0, 1.0);

            if (s < segsAlong) {
              const r0 = s * 2;
              const r1 = (s + 1) * 2;
              indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
            }
          }

          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geo.setIndex(indices);
          geo.computeVertexNormals();

          const mat = new THREE.MeshBasicMaterial({
            color: spec.color,
            map: sharedSumiTex,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false
          });

          const mesh = new THREE.Mesh(geo, mat);
          vGroup.add(mesh);
          ribbons.push({ mesh, speed: spec.speed });
        });

        const ringGeo = new THREE.RingGeometry(baseRadius * 0.4, baseRadius * 1.25, 24);
        ringGeo.rotateX(-Math.PI / 2);
        const baseRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
          color: loc.accent,
          map: sharedSumiTex,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false
        }));
        baseRing.position.y = 0.45;
        vGroup.add(baseRing);

        const motes = [];
        for (let m = 0; m < 24; m++) {
          const mMesh = new THREE.Mesh(
            new THREE.TetrahedronGeometry(0.65, 0),
            new THREE.MeshBasicMaterial({ color: m % 2 === 0 ? 0xf8fafc : loc.accent })
          );
          vGroup.add(mMesh);
          motes.push({
            mesh: mMesh,
            t: (m / 24),
            angle: (m * 1.7),
            rFactor: 0.35 + (m % 5) * 0.15,
            riseSpeed: 0.22 + (m % 4) * 0.04,
            spinSpeed: 2.5 + (m % 3) * 0.6
          });
        }

        activeVortices.push({
          ...loc,
          y: groundY,
          baseRadius,
          topRadius,
          height,
          group: vGroup,
          ribbons,
          baseRing,
          motes
        });
      });

      // 3. 900 Floating Atmospheric Motes / Siege Ash Particles
      const pCount = 900;
      const pGeo = new THREE.BufferGeometry();
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        pPos[i * 3] = (Math.random() - 0.5) * 1600;
        pPos[i * 3 + 1] = 4 + Math.random() * 140;
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 1600;
      }
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0x7dd3fc,
        size: 2.2,
        transparent: true,
        opacity: 0.65,
        depthWrite: false
      });
      vfxPoints = new THREE.Points(pGeo, pMat);
      vfxGroup.add(vfxPoints);
    }
    buildVFXCloudsAndVortices();

    const destinationSpecs={ 'sand-cavern':{x:716.6666666667,z:-316.6666666667,r:16.4,mode:'fall'}, 'water-grotto':{x:915,z:165,r:8,mode:'fall'} };
    const portalGroup=new THREE.Group();worldRoot.add(portalGroup);
    const portalPhase={value:0};
    for(const [id,p] of Object.entries(destinationSpecs)){p.y=id==='water-grotto'?-.35:getTerrainHeight(p.x,p.z);const g=new THREE.Group();g.position.set(p.x,p.y+.12,p.z);const mat=new THREE.MeshBasicMaterial({color:id==='water-grotto'?0x38bdf8:id==='sand-cavern'?0xd9a44f:0xfbbf24,transparent:true,opacity:.75,side:THREE.DoubleSide});const ring=new THREE.Mesh(new THREE.RingGeometry(p.r*.84,p.r,48),mat);ring.rotation.x=-Math.PI/2;g.add(ring);portalGroup.add(g);p.ring=ring;}

    // Source sand-pit funnel, scaled horizontally 2x for the atlas terrain grid.
            function evaluateBaseFunnelHeight(x, z, swirlPhase) {
            const r = Math.hypot(x, z);
            const theta = Math.atan2(z, x);

            // Normalized radius from abyss throat (0) to outer desert rim (1)
            const t = Math.max(0, Math.min(1, (r - 1.05) / (8.2 - 1.05)));

            // Steep concave sinkhole profile dropping deep into the center hole
            let y;
            if (r <= 1.05) {
                const holeT = r / 1.05;
                y = -3.80 - 1.4 * (1.0 - holeT * holeT);
            } else {
                // Smooth funnel curve + gentle outer dune lip
                const funnelCurve = Math.pow(t, 0.68);
                const outerDune = Math.sin(r * 0.85 + theta * 2.0) * 0.14 * Math.max(0, t - 0.35);
                y = -3.80 * (1.0 - funnelCurve) + outerDune;
            }

            // Continuous logarithmic spiral sand ridges rotating and pulling inward
            const spiralArms = 6.0;
            const spiralTwist = 2.6 * Math.log(Math.max(0.35, r));
            const rippleAmp = 0.085 * Math.sin(Math.PI * Math.min(1, t * 1.15));
            const spiralRipple = Math.sin(theta * spiralArms + spiralTwist + swirlPhase) * rippleAmp;

            return y + spiralRipple;
        }
    const sandPortal=destinationSpecs['sand-cavern'];
    const sandPatchHalf=100/6; // 2 grid cells in either direction
    // The old coarse terrain is removed here. Interpolate its actual triangles
    // at the seam so the fine replacement never floats above or gaps below it.
    function coarseGround(x,z){
      const step=WORLD_SIZE/TERRAIN_SEGMENTS;
      const gx=(x+WORLD_SIZE/2)/step,gz=(z+WORLD_SIZE/2)/step;
      const ix=Math.max(0,Math.min(TERRAIN_SEGMENTS-1,Math.floor(gx))),iz=Math.max(0,Math.min(TERRAIN_SEGMENTS-1,Math.floor(gz)));
      const u=gx-ix,v=gz-iz;
      const a=posAttr.getY(iz*VERT_COUNT_SIDE+ix),b=posAttr.getY((iz+1)*VERT_COUNT_SIDE+ix);
      const cc=posAttr.getY((iz+1)*VERT_COUNT_SIDE+ix+1),d=posAttr.getY(iz*VERT_COUNT_SIDE+ix+1);
      return u+v<=1?a+(d-a)*u+(b-a)*v:cc+(b-cc)*(1-u)+(d-cc)*(1-v);
    }
    function pitSurface(x,z,t=0){const dx=x-sandPortal.x,dz=z-sandPortal.z,r=Math.hypot(dx,dz);const base=coarseGround(x,z);if(r>=16.4)return base;const q=Math.min(1,r/16.4);return base+evaluateBaseFunnelHeight(dx/2,dz/2,t)*(1-Math.pow(q,12));}
    const keep=[];const atlasIndex=terrainGeo.index.array;
    for(let i=0;i<atlasIndex.length;i+=3){const ids=[atlasIndex[i],atlasIndex[i+1],atlasIndex[i+2]];if(ids.every(j=>Math.abs(posAttr.getX(j)-sandPortal.x)<sandPatchHalf+.01&&Math.abs(posAttr.getZ(j)-sandPortal.z)<sandPatchHalf+.01))continue;keep.push(...ids);}
    terrainGeo.setIndex(keep);terrainGeo.computeVertexNormals();
    const pitGeo=new THREE.PlaneGeometry(sandPatchHalf*2,sandPatchHalf*2,72,72);pitGeo.rotateX(-Math.PI/2);const pitPos=pitGeo.attributes.position;const pitColor=new THREE.Float32BufferAttribute(new Float32Array(pitPos.count*3),3);pitGeo.setAttribute('color',pitColor);const pitMesh=new THREE.Mesh(pitGeo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:.04,flatShading:true}));pitMesh.position.set(sandPortal.x,0,sandPortal.z);pitMesh.receiveShadow=true;portalGroup.add(pitMesh);sandPortal.ring.visible=false;
    const rim=[.89,.72,.44],mid=[.76,.54,.27],deep=[.28,.17,.08],abyss=[.03,.02,.02];
    function updatePit(t){for(let i=0;i<pitPos.count;i++){const x=pitPos.getX(i),z=pitPos.getZ(i),r=Math.hypot(x,z);pitPos.setY(i,pitSurface(x+sandPortal.x,z+sandPortal.z,t));const q=Math.max(0,Math.min(1,(r-2.1)/(16.4-2.1)));const a=r<=2.205?abyss:q<.45?deep:mid;const b=r<=2.205?abyss:q<.45?mid:rim;const k=q<.45?q/.45:(q-.45)/.55;pitColor.setXYZ(i,THREE.MathUtils.lerp(a[0],b[0],k),THREE.MathUtils.lerp(a[1],b[1],k),THREE.MathUtils.lerp(a[2],b[2],k));}pitPos.needsUpdate=true;pitColor.needsUpdate=true;pitGeo.computeVertexNormals();}
    updatePit(0);
    const abyssCore=new THREE.Mesh(new THREE.CylinderGeometry(2.016,1.155,6,24,1,true),new THREE.MeshBasicMaterial({color:0x040508,side:THREE.DoubleSide}));
    abyssCore.position.set(sandPortal.x,coarseGround(sandPortal.x,sandPortal.z)-5.6,sandPortal.z);portalGroup.add(abyssCore);
    // Original source palette and spiraling grain motion, one instanced draw.
    const grainCount=384;
    const sandGrains=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:0xf3c677,roughness:.55,metalness:.1}),grainCount);
    const grainDummy=new THREE.Object3D(),grainState=Array.from({length:grainCount},(_,i)=>({r:2.1+hash2D(i+7,54)*14.1,theta:hash2D(i+13,27)*Math.PI*2,speed:.6+hash2D(i+19,82)*.8,size:.025+hash2D(i+8,19)*.045}));
    sandGrains.position.set(sandPortal.x,0,sandPortal.z);sandGrains.frustumCulled=false;portalGroup.add(sandGrains);
    function updateGrains(dt,t){for(let i=0;i<grainCount;i++){const g=grainState[i],slope=1-(g.r-2.1)/(16.4-2.1);g.theta+=1.35*g.speed*(.65+slope*1.45)*dt;g.r-=(.45+.65*.95)*2*g.speed*(.5+slope)*dt;if(g.r<=1.785){g.r=16.1;g.theta+=2.4;}const x=Math.cos(g.theta)*g.r,z=Math.sin(g.theta)*g.r;grainDummy.position.set(x,pitSurface(sandPortal.x+x,sandPortal.z+z,t)+.08,z);grainDummy.scale.setScalar(g.size);grainDummy.updateMatrix();sandGrains.setMatrixAt(i,grainDummy.matrix);}sandGrains.instanceMatrix.needsUpdate=true;}
    updateGrains(0,0);
    // Water funnel radius curve from the supplied Whirlpool Grotto; the ocean surface remains the landing plane until the center trigger.
    const waterPortal=destinationSpecs['water-grotto']; // separate upward ocean wind column from downward whirlpool
    const waterFunnel=new THREE.Group();waterFunnel.position.set(waterPortal.x,-.30,waterPortal.z);portalGroup.add(waterFunnel);waterPortal.ring.visible=false;
    for(let layer=0;layer<2;layer++){const positions=[],indices=[],colors=[];for(let j=0;j<=28;j++){const t=j/28;const r=(8.8*Math.pow(1-t,2.2)+1.85+Math.pow(t,3.2)*3.4)*(layer===0?1:1.36);for(let i=0;i<=22;i++){const a=i/22*Math.PI*2+t*4.2;positions.push(Math.cos(a)*r,0.05+Math.sin(t*Math.PI)*.18,Math.sin(a)*r);const foam=(i+j)%2===0?.08:-.04;colors.push(.28+foam,.78+foam,.94+foam);if(j<28&&i<22){const k=j*23+i;indices.push(k,k+1,k+23,k+1,k+24,k+23);}}}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();waterFunnel.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:layer===0?.8:.32,side:THREE.DoubleSide,depthWrite:false})));}
    // Replace the coarse ocean cell(s) with a matching fine-grid whirlpool.
    const cell=2000/64;
    const minWX=-1000+Math.floor((waterPortal.x-13+1000)/cell)*cell;
    const maxWX=-1000+Math.ceil((waterPortal.x+13+1000)/cell)*cell;
    const minWZ=-1000+Math.floor((waterPortal.z-13+1000)/cell)*cell;
    const maxWZ=-1000+Math.ceil((waterPortal.z+13+1000)/cell)*cell;
    // The sand throat can fall below sea level. The original global water
    // plane must not cover it visually OR register as a swimming surface.
    const minSX=-1000+Math.floor((sandPortal.x-sandPatchHalf+1000)/cell)*cell;
    const maxSX=-1000+Math.ceil((sandPortal.x+sandPatchHalf+1000)/cell)*cell;
    const minSZ=-1000+Math.floor((sandPortal.z-sandPatchHalf+1000)/cell)*cell;
    const maxSZ=-1000+Math.ceil((sandPortal.z+sandPatchHalf+1000)/cell)*cell;
    function cutWaterCells(geo,includeWhirlpool){
      const wp=geo.attributes.position,wi=geo.index.array,retained=[];
      const inRect=(j,x0,x1,z0,z1)=>wp.getX(j)>=x0-.01&&wp.getX(j)<=x1+.01&&wp.getZ(j)>=z0-.01&&wp.getZ(j)<=z1+.01;
      for(let i=0;i<wi.length;i+=3){
        const ids=[wi[i],wi[i+1],wi[i+2]];
        if(ids.every(j=>inRect(j,minSX,maxSX,minSZ,maxSZ)))continue;
        if(includeWhirlpool&&ids.every(j=>inRect(j,minWX,maxWX,minWZ,maxWZ)))continue;
        retained.push(...ids);
      }
      geo.setIndex(retained);
    }
    cutWaterCells(waterGeo,true);
    const localWaterGeo=new THREE.PlaneGeometry(maxWX-minWX,maxWZ-minWZ,80,80);
    localWaterGeo.rotateX(-Math.PI/2);
    const lp=localWaterGeo.attributes.position,cx=(minWX+maxWX)/2,cz=(minWZ+maxWZ)/2;
    const radiusAt=i=>Math.hypot(lp.getX(i)+cx-waterPortal.x,lp.getZ(i)+cz-waterPortal.z);
    for(let i=0;i<lp.count;i++){const radius=radiusAt(i);lp.setY(i,radius<8.8?-2.6*Math.pow(1-radius/8.8,2):0);}
    const li=localWaterGeo.index.array,localIndices=[];
    for(let i=0;i<li.length;i+=3){const ids=[li[i],li[i+1],li[i+2]];if(ids.some(j=>radiusAt(j)<.8))continue;localIndices.push(...ids);}
    localWaterGeo.setIndex(localIndices);localWaterGeo.computeVertexNormals();
    const localWater=new THREE.Mesh(localWaterGeo,waterMat);localWater.name='FS2 ocean whirlpool replacement patch';localWater.position.set(cx,-.35,cz);portalGroup.add(localWater);
    // Swim uses the normal ocean plane; the recessed funnel and capture own the throat.
    const swimGeo=new THREE.PlaneGeometry(WORLD_SIZE,WORLD_SIZE,64,64);swimGeo.rotateX(-Math.PI/2);cutWaterCells(swimGeo,false);
    const swimWater=new THREE.Mesh(swimGeo,waterMat);
    swimWater.position.y=-.35;
    swimWater.visible=false;terrainGroup.add(swimWater);
    let pitTick=0;


    // The surface effects belong to this scene. No dungeon is constructed here.
    const skyFactories={grass:createAethelgard,snow:createKazehana,sand:createSirocco};
    const skyNames={grass:'Aethelgard',snow:'Kazehana Celestia',sand:'Sirocco Solis'};
    const loadedSky=new Map();
    const disposeObjects=roots=>{
      const geometries=new Set(),materials=new Set(),textures=new Set();
      for(const root of roots)root?.traverse?.(o=>{
        if(o.geometry)geometries.add(o.geometry);
        for(const mat of [].concat(o.material||[])){materials.add(mat);for(const value of Object.values(mat))if(value?.isTexture)textures.add(value);for(const uniform of Object.values(mat.uniforms||{}))if(uniform?.value?.isTexture)textures.add(uniform.value);}
      });
      for(const texture of textures)texture.dispose();for(const mat of materials)mat.dispose();for(const geo of geometries)geo.dispose();
    };
    let disposed=false,elapsed=0,focusX=initialFocus.x,focusZ=initialFocus.z;
    function updateFocus(position){
      if(disposed)return;
      if(!Number.isFinite(position?.x)||!Number.isFinite(position?.z))return;
      focusX=position.x;focusZ=position.z;
      for(const v of activeVortices){
        const factory=skyFactories[v.id];if(!factory)continue;
        const distance=Math.hypot(position.x-v.x,position.z-v.z);
        if(distance<=skyLoadRadius&&!loadedSky.has(v.id)){
          const asset=factory(THREE);const entry=asset.sample(0,0,0,0);
          if(!Number.isFinite(entry)){disposeObjects([asset.group]);throw new Error('Missing source landing surface: '+v.id);}
          asset.group.name=skyNames[v.id];asset.group.position.set(v.x,v.y+v.height-entry-2,v.z);asset.group.traverse(o=>{if(o.isLight)o.visible=false;});
          worldRoot.add(asset.group);asset.group.updateMatrixWorld(true);loadedSky.set(v.id,asset);
        }else if(distance>skyUnloadRadius&&loadedSky.has(v.id)){
          const asset=loadedSky.get(v.id);worldRoot.remove(asset.group);disposeObjects([asset.group]);loadedSky.delete(v.id);
        }
      }
    }
    function sampleSkyGround(x,y,z){
      let result=-Infinity;for(const asset of loadedSky.values()){
        const p=asset.group.position;if(Math.abs(x-p.x)>190||Math.abs(z-p.z)>190||y<p.y-15)continue;
        const h=asset.sample(x-p.x,z-p.z,y-p.y,elapsed);
        if(Number.isFinite(h)&&h+p.y<=y+1.1)result=Math.max(result,h+p.y);
      }
      return Number.isFinite(result)?result:null;
    }
    function insideWindColumn(position,id){
      const v=activeVortices.find(v=>v.id===id);
      return !!v&&Math.hypot(position.x-v.x,position.z-v.z)<=v.topRadius;
    }
    function getWindUpdraft(position,activeId=null,spentId=null){
      if(disposed)return null;
      const specs=[];
      for(const v of activeVortices){
        if(v.id===spentId||Math.hypot(position.x-v.x,position.z-v.z)>v.topRadius)continue;
        const asset=loadedSky.get(v.id);
        // Don't lift toward an unloaded or failed island. Ocean has no supplied island.
        if(v.id!=='ocean'&&!asset)continue;
        const p=asset?.group.position;
        const landing=asset?asset.sample(0,0,v.y+v.height-p.y,elapsed)+p.y:null;
        if(asset&&!Number.isFinite(landing))continue;
        specs.push({...v,capY:(landing??v.y+v.height)+FS2_WIND.clearance});
      }
      return selectFS2Updraft(position,specs,activeId);
    }
    function captureAt(position){
      if(![position?.x,position?.y,position?.z].every(Number.isFinite))return null;
      for(const [id,p] of Object.entries(destinationSpecs)){
        const d=Math.hypot(position.x-p.x,position.z-p.z);
        if(d<=(id==='sand-cavern'?2.1:1.05)&&Math.abs(position.y-p.y)<=(id==='sand-cavern'?7:3))return id;
      }return null;
    }
    function update(dt){
      if(disposed||!Number.isFinite(dt)||dt<0)return;dt=Math.min(dt,.1);elapsed+=dt;
      floraShaderUniforms.uTime.value=elapsed;
      for(const asset of loadedSky.values())asset.update(elapsed);
      for(const p of plantSystems)if(p.uniforms?.uTime)p.uniforms.uTime.value=elapsed;
      waterFunnel.rotation.y-=dt*1.35;
      if(Math.hypot(focusX-sandPortal.x,focusZ-sandPortal.z)<250){updateGrains(dt,elapsed*1.35);if((pitTick+=dt)>.15){pitTick=0;updatePit(elapsed*1.35);pitGeo.boundsTree?.refit();}}
      for(const v of activeVortices){for(const r of v.ribbons)r.mesh.rotation.y+=r.speed*dt;v.baseRing.rotation.y+=1.8*dt;for(const m of v.motes){m.t=(m.t+m.riseSpeed*dt)%1;m.angle+=m.spinSpeed*dt;const radius=THREE.MathUtils.lerp(v.baseRadius,v.topRadius,Math.pow(m.t,1.2))*m.rFactor;m.mesh.position.set(Math.cos(m.angle)*radius,m.t*v.height,Math.sin(m.angle)*radius);}}
      for(const item of animatedRotators){item.mesh.rotation.x+=(item.speedX||0)*dt;item.mesh.rotation.y+=(item.speedY||0)*dt;}
      for(const item of animatedSeals)item.rotation.y+=dt*1.4;
    }
    function dispose(){
      if(disposed)return;disposed=true;
      disposeObjects([worldRoot,...plantSystems.map(p=>p.group),...plantSystems.map(p=>p.mesh)]);
      parent.remove(worldRoot);loadedSky.clear();plantSystems=[];
    }
    // Native physics candidates: preserve source geometry and use actual individual
    // structural meshes rather than the studio's whole-landmark survey boxes.
    const roadSet=new Set(compactedRoadSegments);
    const walkable=[terrainMesh,pitMesh,...compactedRoadSegments];
    const blockers=[];
    const solidMaterials=new Set([MAT.timber,MAT.plaster,MAT.limestone,MAT.basalt,MAT.sandstone,MAT.charred]);
    worldRoot.updateMatrixWorld(true);
    landmarksGroup.traverseVisible(mesh=>{
      if(!mesh.isMesh||roadSet.has(mesh)||!solidMaterials.has(mesh.material))return;
      if(!['BoxGeometry','CylinderGeometry'].includes(mesh.geometry.type))return;
      const box=new THREE.Box3().setFromObject(mesh);
      if(box.isEmpty())return;
      const width=box.max.x-box.min.x,depth=box.max.z-box.min.z,height=box.max.y-box.min.y;
      if(height<=.85&&width>=1.1&&depth>=1.1)walkable.push(mesh);
      else if(height>=1.2&&width>=.25&&depth>=.25)blockers.push(mesh);
    });
    for(const mesh of [terrainMesh,pitMesh,...compactedRoadSegments]){
      mesh.geometry.boundsTree=new MeshBVH(mesh.geometry);
      mesh.raycast=acceleratedRaycast;
    }
    updateFocus(initialFocus);
    worldRoot.updateMatrixWorld(true);
    return {root:worldRoot,updateFocus,update,dispose,sampleSkyGround,captureAt,getWindUpdraft,insideWindColumn,
      getWalkableSurfaces:()=>disposed?[]:walkable,
      // Provisional per-mesh structural blockers; all routes need collision QA.
      getBlockingColliders:()=>disposed?[]:blockers,
      getLoadedSkyIds:()=>[...loadedSky.keys()],
      getTerrainHeight:(x,z)=>pitSurface(x,z,elapsed*1.35),
      water:swimWater,
      getLandmarkAnchors:()=>MAPS_DATA.map(({code,x,z,computedY})=>({code,x,z,y:computedY})),
      getDestinationIds:()=>['sand-cavern','water-grotto','golden-dragon'],
    };
}
