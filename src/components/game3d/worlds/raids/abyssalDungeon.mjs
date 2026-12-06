/* global document */
import { createRaidCollisionShell, createRaidLightPool, mergeStaticMeshes } from './raidSceneKit.mjs';
import { createDungeonExitDoor } from '../../encounters/dungeonExitDoor.mjs';

/** The exit door in the boss arena's north wall (page x 497.5, z 1145; the arena floor is page y -40), game metres. */
export const ABYSSAL_EXIT_DOOR = Object.freeze({ x: 99.5, z: 227.2, yaw: Math.PI, scale: 1.35, label: 'Leave the dungeon (Sunlit Ascent)' });

// The owner's greco_roman_ruined_complex_3d_viewer.html (2026-12-05 upload, "Greco-Roman Ruined Complex") as the
// second boss raid reached from the menu, beside the Golden Dragon Sanctum (owner, choosing "Both as menu raids").
//
// The page's own code builds it, copied unchanged: its canvas textures and materials, its pillars, statues, braziers
// and bronze double doors, and buildDungeon: the 1,000-unit Grand Ruined Hall and its colonnades, the staircase to the
// Sunken Basement and its two monumental gates, the L-turn tunnel to the 500-unit boss arena, the chasm causeway,
// the Hall of Pendulums, the Four-Way Rotunda, the spike gauntlet and relic antechamber, the crushing halls and flame
// vents, the lower catacombs and sunken cistern with the shortcut back up to the arena, the two hidden kintsugi
// walls and the Rare Equipment Vault with its four relics. Its getFloorHeight (the stairs and ramps), its zone names,
// its doors and secrets (E to open, as on the page), the relics' lore and the traps' motion are the page's.
// Changed for the game, nothing else:
// - the page is built five times human size (its walking eye is 8.5 units up): the game shows it at 0.2, so the eye
//   is at 1.7 m, the Grand Hall is 200 m across and the boss arena 100 m;
// - the renderer, camera, walk and orbit controls, HUD, minimap, lighting buttons and equipment window are the
//   game's; the page's opening lighting ("sunlit") is kept, its fog scaled with the rooms;
// - the page walks through walls (its free camera only follows the floor height): here its boxes, plinths, braziers,
//   closed doors, hidden walls, the shortcut gate and the crushers block, and only its floors can be walked on (the
//   chasm beside the causeway is not floor, the cistern's canal is waded at its bed, two units under the walkway);
// - the page's point lights become a pool of 10 lights that follow the nearest braziers;
// - the page's separate boxes are merged by material and 40 m cell into compact meshes;
// - an invisible shell of its floors, walls and ceilings for the game's camera, aim and ceiling rays;
// - the page has no way out. The game adds one (owner 2026-12-06: "some of the dungeons don't have an actual exit. Like
//   an exit door"): an exit door in the boss arena's north wall (encounters/dungeonExitDoor.mjs): walk into its light
//   or press E beside it. The pillar of light where the player arrives leads out too (dungeonEntranceExit.mjs), as
//   do the menu (Leave raid) and falling in battle.

/** The page is built five times human size (its eye is 8.5 units up); the game shows it at 0.2 (eye 1.7 m). */
export const ABYSSAL_SCALE = 0.2;

export function createAbyssalDungeon(THREE, gameScene) {
    const S = ABYSSAL_SCALE;
    const raidRoot = new THREE.Group();
    raidRoot.name = 'Abyssal Dungeon';
    // The page's scene: buildDungeon builds into this group, in the page's units, shown at the game's scale.
    const scene = new THREE.Group();
    scene.name = 'Greco-Roman Ruined Complex (page units)';
    scene.scale.setScalar(S);
    raidRoot.add(scene);
    const pageBoxes = [], pillars = [], braziers = [];

    const torchLights = [];
    const roofMeshes = []; // Toggled by Cutaway Roofs mode

    const doors = {
        southVault: { open: false, progress: 0, left: null, right: null, pos: new THREE.Vector3(0, -40, 620), label: 'South Vault Door' },
        eastLabyrinth: { open: false, progress: 0, left: null, right: null, pos: new THREE.Vector3(60, -40, 560), label: 'Labyrinth Gate' },
        secretWall1: { open: false, progress: 0, mesh: null, pos: new THREE.Vector3(790, -40, 390), label: 'Hidden Kintsugi Relief Wall', discovered: false },
        secretWall2: { open: false, progress: 0, mesh: null, pos: new THREE.Vector3(1098, -40, 420), label: 'Concealed Column Switch', discovered: false },
        shortcutGate: { open: false, progress: 0, mesh: null, pos: new THREE.Vector3(747.5, -40, 1040), label: 'Catacomb Shortcut Gate' }
    };

    let trapTime = 0;
    const pendulums = []; // { pivot, phase }
    const spikeGroups = []; // { mesh, baseY, phase }
    const crushers = []; // { mesh, baseZ, dir, phase }
    const flameVents = []; // { mesh, phase }

    const relics = []; // { group, pos, data }
    const RELIC_DATA = [
        {
            id: 'aegis', name: 'Aegis of the Eclipse', rarity: 'Mythic Shield', type: 'Greatshield · +180 Defense',
            lore: 'Cast from lunar-quenched bronze and ringed with solar gold, this shield absorbed the final volley of the Archon Siege.',
            stats: [['Physical Guard', '98%'], ['Astral Ward', '+65%'], ['Reflect Pulse', '240 DMG'], ['Weight', '11.4 kg']]
        },
        {
            id: 'solstice', name: 'Solstice Greatsword', rarity: 'Legendary Relic', type: 'Colossal Blade · Radiant',
            lore: 'Its fuller channels molten light along twin Greco-Roman grooves, cleaving stone and armor alike with solar resonance.',
            stats: [['Attack Power', '412'], ['Radiant Burn', '+145'], ['Crit Multiplier', '2.4x'], ['Reach', '2.6 m']]
        },
        {
            id: 'crown', name: 'Crown of the Archon', rarity: 'Ancient Diadem', type: 'Helm · Sovereign',
            lore: 'Worn by the forgotten architect of the Abyssal Wing. Grants sight through fractured stone and hidden mechanisms.',
            stats: [['Arcane Sight', '+100%'], ['Trap Evasion', '+35%'], ['Focus Regen', '+4.5/s'], ['Poise', '+42']]
        },
        {
            id: 'orb', name: 'Astral Relic Gauntlet', rarity: 'Celestial Artifact', type: 'Catalyst · Gravity',
            lore: 'A crystalline singularity bound in gilded bronze rings. Pulsates with the harmonic frequency of the Four-Way Rotunda.',
            stats: [['Spell Power', '385'], ['Cooldown', '-22%'], ['Nova Radius', '18 m'], ['Resonance', 'Tier V']]
        }
    ];

    function addNoise(ctx, w, h, alpha = 0.08, count = 3500) {
        for (let i = 0; i < count; i++) {
            const x = Math.random() * w, y = Math.random() * h;
            const r = Math.random() * 2 + 0.5;
            const b = Math.random() > 0.5 ? 255 : 15;
            ctx.fillStyle = `rgba(${b},${b},${b},${Math.random() * alpha})`;
            ctx.fillRect(x, y, r, r);
        }
    }

    function createDiamondTextures(rx = 10, ry = 10) {
        const s = 512;
        const dc = document.createElement('canvas'); dc.width = dc.height = s;
        const d = dc.getContext('2d');
        const bc = document.createElement('canvas'); bc.width = bc.height = s;
        const b = bc.getContext('2d');

        d.fillStyle = '#c8bca6'; d.fillRect(0, 0, s, s);
        b.fillStyle = '#dcdcdc'; b.fillRect(0, 0, s, s);

        const h = s / 2;
        d.fillStyle = '#3b3e46';
        d.beginPath(); d.moveTo(h, 0); d.lineTo(s, h); d.lineTo(h, s); d.lineTo(0, h); d.closePath(); d.fill();
        d.strokeStyle = '#191b20'; d.lineWidth = 7; d.stroke();

        b.strokeStyle = '#1e1e1e'; b.lineWidth = 9;
        b.beginPath(); b.moveTo(h, 0); b.lineTo(s, h); b.lineTo(h, s); b.lineTo(0, h); b.closePath(); b.stroke();

        addNoise(d, s, s, 0.08, 3500);
        addNoise(b, s, s, 0.12, 2500);

        const map = new THREE.CanvasTexture(dc), bumpMap = new THREE.CanvasTexture(bc);
        [map, bumpMap].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; });
        return { map, bumpMap };
    }

    function createRectStoneTextures(rx = 10, ry = 10, dark = false) {
        const s = 512;
        const dc = document.createElement('canvas'); dc.width = dc.height = s;
        const d = dc.getContext('2d');
        const bc = document.createElement('canvas'); bc.width = bc.height = s;
        const b = bc.getContext('2d');
        b.fillStyle = '#d4d4d4'; b.fillRect(0, 0, s, s);

        const rows = 4, cols = 2, rh = s / rows, cw = s / cols;
        for (let r = 0; r < rows; r++) {
            const off = (r % 2) ? cw / 2 : 0;
            for (let c = -1; c <= cols; c++) {
                const x = c * cw + off, y = r * rh;
                const v = Math.floor(Math.random() * 16) - 8;
                d.fillStyle = dark ? `rgb(${78 + v},${75 + v},${70 + v})` : `rgb(${180 + v},${169 + v},${150 + v})`;
                d.fillRect(x + 3, y + 3, cw - 6, rh - 6);
                d.strokeStyle = dark ? '#201f1d' : '#595246'; d.lineWidth = 5; d.strokeRect(x, y, cw, rh);
                b.strokeStyle = '#1a1a1a'; b.lineWidth = 7; b.strokeRect(x, y, cw, rh);
            }
        }
        addNoise(d, s, s, 0.09, 3200);
        const map = new THREE.CanvasTexture(dc), bumpMap = new THREE.CanvasTexture(bc);
        [map, bumpMap].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; });
        return { map, bumpMap };
    }

    function createWallTextures(rx = 6, ry = 1) {
        const w = 512, h = 1024;
        const dc = document.createElement('canvas'); dc.width = w; dc.height = h;
        const d = dc.getContext('2d');
        const bc = document.createElement('canvas'); bc.width = w; bc.height = h;
        const b = bc.getContext('2d');

        d.fillStyle = '#bdb09a'; d.fillRect(0, 0, w, h);
        b.fillStyle = '#c8c8c8'; b.fillRect(0, 0, w, h);

        // Top cornice & Roman dentils
        d.fillStyle = '#383026'; d.fillRect(0, 0, w, 24);
        d.fillStyle = '#d8ccb6'; d.fillRect(0, 24, w, 44);
        b.fillStyle = '#ffffff'; b.fillRect(0, 24, w, 44);
        d.fillStyle = '#6f6555'; d.fillRect(0, 68, w, 38);
        for (let x = 8; x < w; x += 32) {
            d.fillStyle = '#d4c8b2'; d.fillRect(x, 72, 18, 30);
            b.fillStyle = '#f2f2f2'; b.fillRect(x, 72, 18, 30);
        }

        // Greek Key Meander Band
        d.fillStyle = '#474036'; d.fillRect(0, 148, w, 56);
        d.strokeStyle = '#d8ccb6'; d.lineWidth = 6;
        b.strokeStyle = '#efefef'; b.lineWidth = 6;
        for (let x = 0; x < w; x += 64) {
            [d, b].forEach(ctx => {
                ctx.beginPath();
                ctx.moveTo(x, 194); ctx.lineTo(x + 48, 194); ctx.lineTo(x + 48, 160);
                ctx.lineTo(x + 14, 160); ctx.lineTo(x + 14, 182); ctx.lineTo(x + 34, 182);
                ctx.lineTo(x + 34, 172); ctx.lineTo(x + 24, 172); ctx.stroke();
            });
        }

        // Vertical grooves
        for (let x = 24; x < w; x += 32) {
            d.fillStyle = 'rgba(42,36,28,0.25)'; d.fillRect(x, 224, 10, 445);
            b.fillStyle = '#555555'; b.fillRect(x, 224, 10, 445);
        }

        // Lower Dado panels
        d.fillStyle = '#afa18b'; d.fillRect(0, 680, w, 230);
        for (let i = 0; i < 2; i++) {
            const px = i * 256 + 22;
            d.fillStyle = '#928570'; d.fillRect(px, 712, 212, 168);
            d.strokeStyle = '#dfd3be'; d.lineWidth = 8; d.strokeRect(px, 712, 212, 168);
        }

        // Bottom Plinth + Bronze Flashing
        d.fillStyle = '#867b69'; d.fillRect(0, 910, w, 86);
        d.fillStyle = '#322b24'; d.fillRect(0, 996, w, 28);
        d.fillStyle = '#735e46'; d.fillRect(0, 996, w, 5);

        addNoise(d, w, h, 0.08, 4500);
        const map = new THREE.CanvasTexture(dc), bumpMap = new THREE.CanvasTexture(bc);
        [map, bumpMap].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; });
        return { map, bumpMap };
    }

    function createFlutedTextures() {
        const s = 512;
        const dc = document.createElement('canvas'); dc.width = dc.height = s;
        const d = dc.getContext('2d');
        const bc = document.createElement('canvas'); bc.width = bc.height = s;
        const b = bc.getContext('2d');
        const fw = s / 20;
        for (let i = 0; i < 20; i++) {
            const x = i * fw;
            const gd = d.createLinearGradient(x, 0, x + fw, 0);
            gd.addColorStop(0, '#dfd4be'); gd.addColorStop(0.2, '#9c907b'); gd.addColorStop(0.5, '#c4b8a0'); gd.addColorStop(0.8, '#8d816d'); gd.addColorStop(1, '#dfd4be');
            d.fillStyle = gd; d.fillRect(x, 0, fw, s);

            const gb = b.createLinearGradient(x, 0, x + fw, 0);
            gb.addColorStop(0, '#fff'); gb.addColorStop(0.5, '#222'); gb.addColorStop(1, '#fff');
            b.fillStyle = gb; b.fillRect(x, 0, fw, s);
        }
        const map = new THREE.CanvasTexture(dc), bumpMap = new THREE.CanvasTexture(bc);
        [map, bumpMap].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; });
        return { map, bumpMap };
    }

    function createKintsugiSecretTexture() {
        const s = 512;
        const dc = document.createElement('canvas'); dc.width = dc.height = s;
        const d = dc.getContext('2d');
        d.fillStyle = '#383430'; d.fillRect(0, 0, s, s);
        addNoise(d, s, s, 0.1, 3000);
        // Glowing golden-lunar kintsugi cracks
        d.strokeStyle = '#f5d27a'; d.lineWidth = 4; d.shadowColor = '#ffcf54'; d.shadowBlur = 10;
        d.beginPath();
        d.moveTo(40, 0); d.lineTo(130, 140); d.lineTo(240, 210); d.lineTo(200, 360); d.lineTo(310, 512);
        d.moveTo(240, 210); d.lineTo(390, 180); d.lineTo(480, 90);
        d.moveTo(200, 360); d.lineTo(90, 440);
        d.stroke();
        const map = new THREE.CanvasTexture(dc);
        return map;
    }

    function createMaterials() {
        const dmMain = createDiamondTextures(10, 32);
        const dmBoss = createDiamondTextures(14, 14);
        const dmVault = createDiamondTextures(8, 8);
        const rAisle = createRectStoneTextures(16, 32, false);
        const rDark = createRectStoneTextures(8, 12, true);
        const wTall = createWallTextures(8, 1);
        const wShort = createWallTextures(4, 1);
        const fl = createFlutedTextures();
        const kintsugiMap = createKintsugiSecretTexture();

        return {
            diamondMain: new THREE.MeshStandardMaterial({ map: dmMain.map, bumpMap: dmMain.bumpMap, bumpScale: 0.45, roughness: 0.62, metalness: 0.08 }),
            diamondBoss: new THREE.MeshStandardMaterial({ map: dmBoss.map, bumpMap: dmBoss.bumpMap, bumpScale: 0.45, roughness: 0.6, metalness: 0.1 }),
            diamondVault: new THREE.MeshStandardMaterial({ map: dmVault.map, bumpMap: dmVault.bumpMap, bumpScale: 0.4, roughness: 0.42, metalness: 0.18 }),
            rectAisle: new THREE.MeshStandardMaterial({ map: rAisle.map, bumpMap: rAisle.bumpMap, bumpScale: 0.35, roughness: 0.78, metalness: 0.05 }),
            rectDark: new THREE.MeshStandardMaterial({ map: rDark.map, bumpMap: rDark.bumpMap, bumpScale: 0.4, roughness: 0.82, metalness: 0.06 }),
            wallTall: new THREE.MeshStandardMaterial({ map: wTall.map, bumpMap: wTall.bumpMap, bumpScale: 0.55, roughness: 0.76, metalness: 0.08 }),
            wallShort: new THREE.MeshStandardMaterial({ map: wShort.map, bumpMap: wShort.bumpMap, bumpScale: 0.5, roughness: 0.78, metalness: 0.08 }),
            fluted: new THREE.MeshStandardMaterial({ map: fl.map, bumpMap: fl.bumpMap, bumpScale: 0.6, roughness: 0.68, metalness: 0.06 }),
            kintsugi: new THREE.MeshStandardMaterial({ map: kintsugiMap, emissive: 0x5c4212, emissiveIntensity: 0.55, roughness: 0.6 }),
            travertine: new THREE.MeshStandardMaterial({ color: 0xd0c4ae, roughness: 0.72, metalness: 0.05 }),
            marbleStatue: new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.42, metalness: 0.12 }),
            basalt: new THREE.MeshStandardMaterial({ color: 0x393c44, roughness: 0.74, metalness: 0.14 }),
            bronze: new THREE.MeshStandardMaterial({ color: 0x624f39, roughness: 0.36, metalness: 0.8 }),
            gold: new THREE.MeshStandardMaterial({ color: 0xd9ad5b, roughness: 0.28, metalness: 0.88 }),
            steel: new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.3, metalness: 0.85 }),
            glowAmber: new THREE.MeshBasicMaterial({ color: 0xffa844 }),
            glowCyan: new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
            water: new THREE.MeshStandardMaterial({ color: 0x0c1b24, roughness: 0.12, metalness: 0.65, transparent: true, opacity: 0.88 }),
            lightCone: new THREE.MeshBasicMaterial({ color: 0xffe4a0, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false })
        };
    }

    function addBox(parent, w, h, d, x, y, z, mat, isRoof = false) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, y, z);
        mesh.receiveShadow = true;
        if (!isRoof) mesh.castShadow = true;
        parent.add(mesh);
        if (isRoof) roofMeshes.push(mesh);
        pageBoxes.push({ mesh, isRoof }); // game: the boxes become the walls the player cannot walk through
        return mesh;
    }

    function buildRomanPillar(parent, x, y, z, fullHeight, ratio, mats) {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        const r = 8.2;
        addBox(g, 22, 3, 22, 0, 1.5, 0, mats.basalt);
        addBox(g, 19, 3, 19, 0, 4.5, 0, mats.travertine);
        const shaftH = Math.max(12, (fullHeight - 20) * ratio);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, shaftH, 18), mats.fluted);
        shaft.position.y = 6 + shaftH / 2;
        shaft.castShadow = true; shaft.receiveShadow = true;
        g.add(shaft);

        if (ratio >= 0.99) {
            const capY = 6 + shaftH;
            addBox(g, 22, 4, 22, 0, capY + 2, 0, mats.travertine);
            addBox(g, 23, 1.5, 23, 0, capY + 4.75, 0, mats.bronze);
        } else {
            const drum = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.94, 18, 14), mats.fluted);
            drum.position.set(x < 0 ? 22 : -22, r * 0.9, 8);
            drum.rotation.z = Math.PI / 2; drum.rotation.y = 0.4;
            g.add(drum);
            pillars.push({ drum }); // game: the fallen drum blocks
        }
        pillars.push({ x, y, z, top: 6 + shaftH }); // game: the plinth and shaft block
        parent.add(g);
    }

    function buildClassicalStatue(parent, x, y, z, facingZ, mats) {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        if (facingZ < 0) g.rotation.y = Math.PI;
        addBox(g, 40, 4, 40, 0, 2, 0, mats.basalt);
        addBox(g, 32, 20, 32, 0, 14, 0, mats.travertine);
        addBox(g, 33, 1.5, 33, 0, 24.75, 0, mats.bronze);
        const base = 25.5;
        const robe = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 24, 12), mats.marbleStatue);
        robe.position.y = base + 12; g.add(robe);
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 6, 18, 12), mats.marbleStatue);
        torso.position.y = base + 32; g.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(4.5, 14, 14), mats.marbleStatue);
        head.position.y = base + 46; g.add(head);
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 1.6, 20), mats.bronze);
        shield.rotation.z = Math.PI / 2; shield.position.set(-11.5, base + 29, 4); g.add(shield);
        const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 66, 8), mats.gold);
        spear.position.set(12, base + 33, 3); g.add(spear);
        parent.add(g);
    }

    function addBrazier(parent, x, y, z, mats, withLight = true, intensity = 1.6, dist = 115) {
        braziers.push({ x, y, z }); // game: the bowl blocks
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(3, 1.6, 3.2, 8), mats.bronze);
        bowl.position.set(x, y + 1.6, z); parent.add(bowl);
        const flame = new THREE.Mesh(new THREE.DodecahedronGeometry(2, 0), mats.glowAmber);
        flame.position.set(x, y + 4.2, z); parent.add(flame);
        if (withLight) {
            const pt = new THREE.PointLight(0xff9c42, intensity, dist, 1.6);
            pt.position.set(x, y + 7, z); parent.add(pt);
            torchLights.push({ light: pt, baseIntensity: intensity, phase: Math.random() * 10 });
        }
    }

    function buildDoubleDoor(parent, x, y, z, rotY, mats) {
        const holder = new THREE.Group();
        holder.position.set(x, y, z);
        holder.rotation.y = rotY;
        parent.add(holder);

        // Frame
        addBox(holder, 4, 38, 10, -18, 19, 0, mats.bronze);
        addBox(holder, 4, 38, 10, 18, 19, 0, mats.bronze);
        addBox(holder, 40, 4, 10, 0, 38, 0, mats.bronze);

        const left = new THREE.Group(); left.position.set(-16, 0, 0); holder.add(left);
        addBox(left, 15.8, 35.6, 3, 7.9, 17.8, 0, mats.basalt);
        addBox(left, 11, 11, 3.6, 8, 24, 0, mats.bronze);
        addBox(left, 11, 11, 3.6, 8, 10, 0, mats.bronze);

        const right = new THREE.Group(); right.position.set(16, 0, 0); holder.add(right);
        addBox(right, 15.8, 35.6, 3, -7.9, 17.8, 0, mats.basalt);
        addBox(right, 11, 11, 3.6, -8, 24, 0, mats.bronze);
        addBox(right, 11, 11, 3.6, -8, 10, 0, mats.bronze);

        return { left, right };
    }

    function buildDungeon() {
        const mats = createMaterials();
        const root = new THREE.Group();
        scene.add(root);

        // =====================================================================
        // 1. ORIGINAL CORE COMPLEX (Grand Hall, Sunken Basement, Boss Arena)
        // =====================================================================
        // Grand Ruined Hall (1000x1000, Y=0, Wall H=180)
        addBox(root, 1000, 4, 880, 0, -2, -60, mats.rectAisle);
        addBox(root, 475, 4, 120, -262.5, -2, 440, mats.rectAisle);
        addBox(root, 475, 4, 120, 262.5, -2, 440, mats.rectAisle);
        addBox(root, 250, 0.35, 835, 0, 0.18, -42.5, mats.diamondMain);
        addBox(root, 10, 0.45, 845, -130, 0.22, -42.5, mats.basalt);
        addBox(root, 10, 0.45, 845, 130, 0.22, -42.5, mats.basalt);

        const hallH = 180;
        addBox(root, 1016, hallH, 16, 0, hallH / 2, -508, mats.wallTall);
        addBox(root, 16, hallH, 1016, -508, hallH / 2, 0, mats.wallTall);
        addBox(root, 16, hallH, 1016, 508, hallH / 2, 0, mats.wallTall);
        addBox(root, 475, hallH, 16, -262.5, hallH / 2, 508, mats.wallTall);
        addBox(root, 475, hallH, 16, 262.5, hallH / 2, 508, mats.wallTall);
        addBox(root, 66, 125, 16, 0, 117.5, 508, mats.wallTall);

        const fL = [1, 0.75, 1, 0.55, 1, 0.3, 1, 0.75, 0.55, 1];
        const fR = [1, 1, 0.55, 1, 0.3, 1, 0.75, 1, 0.3, 1];
        for (let i = 0; i < 10; i++) {
            const z = -400 + i * 84;
            buildRomanPillar(root, -170, 0, z, 150, fL[i], mats);
            buildRomanPillar(root, 170, 0, z, 150, fR[i], mats);
        }
        buildClassicalStatue(root, 0, 0, -240, 1, mats);
        buildClassicalStatue(root, 0, 0, 140, -1, mats);
        addBrazier(root, -34, 0, 375, mats, true, 1.5, 130);
        addBrazier(root, 34, 0, 375, mats, true, 1.5, 130);

        // Staircase (Z: 380..500, Y: 0..-40)
        for (let i = 0; i < 32; i++) {
            addBox(root, 50, 3.25, 4.1, 0, -(i + 0.5) * 1.25 - 1, 380 + (i + 0.5) * 3.75, i % 2 ? mats.rectDark : mats.travertine);
        }
        addBox(root, 5, 12, 124, -27.5, 4, 440, mats.travertine);
        addBox(root, 5, 12, 124, 27.5, 4, 440, mats.travertine);
        addBox(root, 6, 48, 124, -28, -22, 440, mats.wallShort);
        addBox(root, 6, 48, 124, 28, -22, 440, mats.wallShort);

        // Sunken Basement (X: -60..60, Z: 500..620, Y=-40, Ceil Y=5)
        addBox(root, 124, 4, 124, 0, -42, 560, mats.rectDark);
        addBox(root, 128, 4, 128, 0, 7, 560, mats.rectDark, true);
        addBox(root, 8, 49, 124, -64, -17.5, 560, mats.wallShort); // West
        addBox(root, 38, 49, 8, -44, -17.5, 500, mats.wallShort); // North-W
        addBox(root, 38, 49, 8, 44, -17.5, 500, mats.wallShort);  // North-E
        // South Wall (South Vault Door at X=0, Z=620)
        addBox(root, 48, 49, 8, -40, -17.5, 620, mats.wallShort);
        addBox(root, 48, 49, 8, 40, -17.5, 620, mats.wallShort);
        addBox(root, 36, 11, 8, 0, 0.5, 620, mats.wallShort);
        // East Wall (Labyrinth Gate at X=60, Z=560)
        addBox(root, 8, 49, 44, 62, -17.5, 522, mats.wallShort);
        addBox(root, 8, 49, 44, 62, -17.5, 598, mats.wallShort);
        addBox(root, 8, 11, 36, 62, 0.5, 560, mats.wallShort);

        const sd = buildDoubleDoor(root, 0, -40, 620, 0, mats);
        doors.southVault.left = sd.left; doors.southVault.right = sd.right;
        const ed = buildDoubleDoor(root, 60, -40, 560, Math.PI / 2, mats);
        doors.eastLabyrinth.left = ed.left; doors.eastLabyrinth.right = ed.right;

        addBrazier(root, -40, -40, 530, mats, true, 1.5, 100);
        addBrazier(root, 40, -40, 590, mats, true, 1.5, 100);

        // L-Turn Tunnel & Open Boss Arena
        addBox(root, 49, 4, 244, 0, -42, 740, mats.rectDark);
        addBox(root, 49, 4, 244, 0, 7, 740, mats.rectDark, true);
        addBox(root, 6, 49, 240, -25.5, -17.5, 740, mats.wallShort);
        addBox(root, 6, 49, 240, 25.5, -17.5, 740, mats.wallShort);
        // Knuckle
        addBox(root, 74, 4, 74, 12.5, -42, 895, mats.rectDark);
        addBox(root, 74, 4, 74, 12.5, 7, 895, mats.rectDark, true);
        addBox(root, 6, 49, 74, -25.5, -17.5, 895, mats.wallShort);
        addBox(root, 74, 49, 6, 12.5, -17.5, 933, mats.wallShort);
        addBox(root, 30, 49, 6, 35, -17.5, 860, mats.wallShort);
        // Leg 2
        addBox(root, 204, 4, 59, 147.5, -42, 895, mats.rectDark);
        addBox(root, 200, 90, 6, 147.5, 3, 864.5, mats.wallShort);
        addBox(root, 200, 90, 6, 147.5, 3, 925.5, mats.wallShort);
        const sc = addBox(root, Math.hypot(200, 40), 4, 62, 147.5, 25, 895, mats.rectDark, true);
        sc.rotation.z = Math.atan2(40, 200);

        // Boss Arena (X: 247.5..747.5, Z: 645..1145, Y=-40)
        const bx = 497.5, bz = 895;
        addBox(root, 504, 4, 504, bx, -42, bz, mats.rectAisle);
        addBox(root, 280, 0.4, 280, bx, -39.8, bz, mats.diamondBoss);
        addBox(root, 516, 140, 16, bx, 30, 637, mats.wallTall);
        addBox(root, 516, 140, 16, bx, 30, 1153, mats.wallTall);
        // Boss East Wall (X = 747.5) with Shortcut Gate Opening at Z = 1040 (Z: 1025..1055)
        addBox(root, 16, 140, 380, 755.5, 30, 835, mats.wallTall);
        addBox(root, 16, 140, 90, 755.5, 30, 1100, mats.wallTall);
        addBox(root, 16, 102, 34, 755.5, 49, 1040, mats.wallShort);
        // Boss West Wall with Tunnel Portal
        addBox(root, 16, 140, 222.5, 239.5, 30, 756.25, mats.wallTall);
        addBox(root, 16, 140, 222.5, 239.5, 30, 1033.75, mats.wallTall);
        addBox(root, 16, 55, 60, 239.5, 72.5, bz, mats.wallShort);

        [[315, 690], [455, 690], [610, 690], [315, 1100], [455, 1100], [610, 1100], [700, 760], [700, 960]].forEach(([px, pz], i) => {
            buildRomanPillar(root, px, -40, pz, 110, i % 2 ? 0.6 : 1, mats);
        });

        // =====================================================================
        // 2. SEPARATED SOPHISTICATED DUNGEON WING (~5x Scale Expansion)
        // =====================================================================

        // --- A. CHASM CAUSEWAY BRIDGE (X: 60..320, Z: 540..580, Y=-40) ---
        addBox(root, 264, 5, 40, 190, -42.5, 560, mats.rectDark);
        addBox(root, 260, 0.35, 18, 190, -39.8, 560, mats.diamondVault);
        // Bridge Balustrades & Chasm Abyss Floor
        addBox(root, 260, 6, 3, 190, -37, 541.5, mats.travertine);
        addBox(root, 260, 6, 3, 190, -37, 578.5, mats.travertine);
        addBox(root, 260, 1.2, 3.6, 190, -33.5, 541.5, mats.bronze);
        addBox(root, 260, 1.2, 3.6, 190, -33.5, 578.5, mats.bronze);
        addBox(root, 320, 4, 240, 190, -160, 560, mats.basalt); // Deep chasm floor
        for (let cx = 100; cx <= 280; cx += 60) {
            addBrazier(root, cx, -34, 541.5, mats, cx % 120 === 100, 1.5, 110);
            addBrazier(root, cx, -34, 578.5, mats, cx % 120 !== 100, 1.5, 110);
        }

        // --- B. HALL OF PENDULUMS (X: 320..680, Z: 538..582, Y=-40, Ceil Y=12) ---
        addBox(root, 364, 4, 48, 500, -42, 560, mats.rectDark);
        addBox(root, 364, 4, 48, 500, 14, 560, mats.rectDark, true);
        addBox(root, 360, 56, 6, 500, -14, 535, mats.wallShort);
        addBox(root, 360, 56, 6, 500, -14, 585, mats.wallShort);

        // 4 Giant Animated Swinging Bronze Pendulum Blades
        [375, 455, 535, 615].forEach((px, idx) => {
            // Floor warning slot
            addBox(root, 4, 0.5, 42, px, -39.9, 560, mats.basalt);
            addBox(root, 10, 0.35, 10, px, -39.85, 560, mats.gold);
            const pivot = new THREE.Group();
            pivot.position.set(px, 11, 560);
            root.add(pivot);
            // Rod
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 44, 10), mats.bronze);
            rod.position.y = -22; pivot.add(rod);
            // Crescent Axe Blade
            const blade = new THREE.Mesh(new THREE.BoxGeometry(1.4, 10, 22), mats.steel);
            blade.position.y = -43; pivot.add(blade);
            const trim = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.5, 22.4), mats.gold);
            trim.position.y = -39; pivot.add(trim);
            pendulums.push({ pivot, phase: idx * 1.35 });
            addBrazier(root, px, -34, 540, mats, idx % 2 === 0, 1.4, 95);
        });

        // --- C. FOUR-WAY ROTUNDA HUB (X: 680..860, Z: 450..630, Center 770, 540) ---
        const rx = 770, rz = 540;
        addBox(root, 184, 4, 184, rx, -42, rz, mats.rectAisle);
        addBox(root, 188, 4, 188, rx, 52, rz, mats.rectDark, true); // Vaulted roof
        // Sunken Celestial Compass Mosaic
        const compass = new THREE.Mesh(new THREE.CylinderGeometry(48, 48, 0.6, 32), mats.diamondVault);
        compass.position.set(rx, -39.8, rz); root.add(compass);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(48, 1.6, 8, 32), mats.gold);
        ring.rotation.x = Math.PI / 2; ring.position.set(rx, -39.5, rz); root.add(ring);

        // Rotunda Perimeter Walls with 4 Grand Arched Exits (W, N, E, S)
        // West (X=680): open Z 538..582 (Wait: Rotunda center Z=540, Pendulums Z=538..582 => open Z 538..582)
        addBox(root, 8, 94, 88, 678, 5, 494, mats.wallShort);
        addBox(root, 8, 94, 48, 678, 5, 606, mats.wallShort);
        addBox(root, 8, 42, 48, 678, 31, 560, mats.wallShort);
        // East (X=860): open Z 516..564
        addBox(root, 8, 94, 66, 862, 5, 483, mats.wallShort);
        addBox(root, 8, 94, 66, 862, 5, 597, mats.wallShort);
        addBox(root, 8, 42, 52, 862, 31, 540, mats.wallShort);
        // North (Z=450): open X 750..790
        addBox(root, 70, 94, 8, 715, 5, 448, mats.wallShort);
        addBox(root, 70, 94, 8, 825, 5, 448, mats.wallShort);
        addBox(root, 44, 42, 8, 770, 31, 448, mats.wallShort);
        // South (Z=630): open X 750..790
        addBox(root, 70, 94, 8, 715, 5, 632, mats.wallShort);
        addBox(root, 70, 94, 8, 825, 5, 632, mats.wallShort);
        addBox(root, 44, 42, 8, 770, 31, 632, mats.wallShort);

        // 8 Towering Octagonal Fluted Columns
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
            buildRomanPillar(root, rx + Math.cos(a) * 62, -40, rz + Math.sin(a) * 62, 90, 1.0, mats);
        }
        addBrazier(root, rx - 38, -40, rz - 38, mats, true, 1.7, 130);
        addBrazier(root, rx + 38, -40, rz + 38, mats, true, 1.7, 130);

        // --- D. NORTH WING — SPIKE & PRESSURE-PLATE GAUNTLET ---
        // Segment N1: X [750..790], Z [330..450]
        addBox(root, 44, 4, 124, 770, -42, 390, mats.rectDark);
        addBox(root, 44, 4, 124, 770, 7, 390, mats.rectDark, true);
        addBox(root, 6, 49, 124, 747, -17.5, 390, mats.wallShort); // West
        // East wall of N1 has SECRET ENTRANCE #1 at Z: 375..405!
        addBox(root, 6, 49, 45, 793, -17.5, 427.5, mats.wallShort);
        addBox(root, 6, 49, 45, 793, -17.5, 352.5, mats.wallShort);
        addBox(root, 6, 13, 34, 793, 0.5, 390, mats.wallShort);

        // Secret Wall #1 (Kintsugi Relief Wall + Sunken Pressure Tile)
        const sw1 = addBox(root, 5, 36, 30, 792, -22, 390, mats.kintsugi);
        doors.secretWall1.mesh = sw1;
        addBox(root, 8, 0.5, 8, 782, -39.8, 390, mats.gold); // Pressure tile

        // Segment N2 (West turn): X [650..790], Z [290..330]
        addBox(root, 144, 4, 44, 720, -42, 310, mats.rectDark);
        addBox(root, 144, 4, 44, 720, 7, 310, mats.rectDark, true);
        addBox(root, 144, 49, 6, 720, -17.5, 287, mats.wallShort);
        addBox(root, 100, 49, 6, 700, -17.5, 333, mats.wallShort);
        addBox(root, 6, 49, 44, 793, -17.5, 310, mats.wallShort);

        // Segment N3 (North turn): X [650..690], Z [190..290] + Relic Antechamber (X: 630..710, Z: 110..190)
        addBox(root, 44, 4, 104, 670, -42, 240, mats.rectDark);
        addBox(root, 44, 4, 104, 670, 7, 240, mats.rectDark, true);
        addBox(root, 6, 49, 104, 647, -17.5, 240, mats.wallShort);
        addBox(root, 6, 49, 104, 693, -17.5, 240, mats.wallShort);
        // Antechamber
        addBox(root, 84, 4, 84, 670, -42, 150, mats.diamondVault);
        addBox(root, 84, 4, 84, 670, 22, 150, mats.rectDark, true);
        addBox(root, 84, 64, 6, 670, -10, 107, mats.wallShort);
        addBox(root, 6, 64, 84, 627, -10, 150, mats.wallShort);
        addBox(root, 6, 64, 84, 713, -10, 150, mats.wallShort);
        addBrazier(root, 670, -40, 130, mats, true, 1.6, 100);

        // Animated Retractable Floor Spike Traps (InstancedMesh per pad)
        const spikeGeo = new THREE.ConeGeometry(0.9, 6.5, 6);
        const spikePads = [
            [770, 425, 0], [770, 355, 1.5], [730, 310, 3.0], [690, 310, 4.5], [670, 250, 0.8], [670, 210, 2.3]
        ];
        spikePads.forEach(([sx, sz, phase]) => {
            // Glowing pressure plate frame
            addBox(root, 26, 0.4, 22, sx, -39.85, sz, mats.basalt);
            addBox(root, 27, 0.25, 23, sx, -39.9, sz, mats.glowAmber);
            const inst = new THREE.InstancedMesh(spikeGeo, mats.steel, 16);
            const dummy = new THREE.Object3D();
            let idx = 0;
            for (let ix = -9; ix <= 9; ix += 6) {
                for (let iz = -7.5; iz <= 7.5; iz += 5) {
                    dummy.position.set(ix, 3.2, iz);
                    dummy.updateMatrix();
                    inst.setMatrixAt(idx++, dummy.matrix);
                }
            }
            inst.position.set(sx, -45, sz);
            root.add(inst);
            spikeGroups.push({ mesh: inst, baseY: -45.5, phase });
        });

        // --- E. EAST WING — CRUSHING PILLARS & FLAME-VENT HALLS ---
        // Main Stem E1: X [860..1080], Z [516..564]
        addBox(root, 224, 4, 52, 970, -42, 540, mats.rectDark);
        addBox(root, 224, 4, 52, 970, 12, 540, mats.rectDark, true);
        addBox(root, 224, 54, 6, 970, -15, 513, mats.wallShort);
        addBox(root, 224, 54, 6, 970, -15, 567, mats.wallShort);
        // Narrow Elevated Side Bypass Ledge along North Wall
        addBox(root, 210, 6, 7, 970, -37, 519.5, mats.travertine);

        // Animated Sliding Stone Crusher Blocks & Wall Flame Vents
        [910, 970, 1030].forEach((cx, i) => {
            const dir = i % 2 === 0 ? 1 : -1;
            const block = addBox(root, 18, 42, 16, cx, -19, 540 + dir * 16, mats.wallShort);
            crushers.push({ mesh: block, baseZ: 540, dir, phase: i * 1.9 });
            // Flame vent on south wall
            const flame = new THREE.Mesh(new THREE.ConeGeometry(3.2, 16, 8), mats.glowAmber);
            flame.rotation.x = -Math.PI / 2;
            flame.position.set(cx + 22, -32, 558);
            root.add(flame);
            flameVents.push({ mesh: flame, phase: i * 2.1 });
        });

        // T-Junction Cross Hall E2: X [1080..1124], Z [420..660]
        addBox(root, 48, 4, 244, 1102, -42, 540, mats.rectDark);
        addBox(root, 48, 4, 244, 1102, 12, 540, mats.rectDark, true);
        addBox(root, 6, 54, 244, 1127, -15, 540, mats.wallShort); // East
        addBox(root, 48, 54, 6, 1102, -15, 663, mats.wallShort);  // South
        // West wall of E2 (open at E1 Z: 516..564)
        addBox(root, 6, 54, 96, 1077, -15, 468, mats.wallShort);
        addBox(root, 6, 54, 96, 1077, -15, 612, mats.wallShort);
        // North End of E2 (Z=420) -> SECRET ENTRANCE #2 (Concealed Column Switch)
        const sw2 = addBox(root, 44, 48, 6, 1102, -16, 420, mats.kintsugi);
        doors.secretWall2.mesh = sw2;
        // Fallen broken pillar concealing the switch
        buildRomanPillar(root, 1094, -40, 442, 42, 0.35, mats);
        addBrazier(root, 1112, -40, 440, mats, true, 1.4, 95);

        // --- F. SOUTH WING — LOWER CATACOMBS & SUNKEN CISTERN (Y = -75) ---
        // Staircase descending from Rotunda South (Z: 630..735, X: 750..790, Y: -40..-75)
        for (let i = 0; i < 28; i++) {
            addBox(root, 40, 3, 4, 770, -40 - (i + 0.5) * 1.25 - 1, 630 + (i + 0.5) * 3.75, i % 2 ? mats.rectDark : mats.travertine);
        }
        addBox(root, 6, 65, 110, 747, -45, 682, mats.wallShort);
        addBox(root, 6, 65, 110, 793, -45, 682, mats.wallShort);
        addBox(root, 50, 4, 110, 770, -10, 682, mats.rectDark, true);

        // Sunken Cistern Canal Hall: X [780..900], Z [735..1055], Y = -75
        addBox(root, 40, 4, 30, 770, -77, 745, mats.rectDark); // Landing connector
        addBox(root, 124, 4, 324, 840, -79, 895, mats.basalt); // Deep canal bed
        // Reflective Dark Water Plane
        const water = new THREE.Mesh(new THREE.PlaneGeometry(118, 318), mats.water);
        water.rotation.x = -Math.PI / 2; water.position.set(840, -76.2, 895); root.add(water);
        // Central Raised Stone Walkway & Stepping Piers (Y = -75)
        addBox(root, 26, 4, 316, 840, -77, 895, mats.travertine);
        addBox(root, 48, 4, 28, 800, -77, 750, mats.travertine); // Entry pier
        addBox(root, 48, 4, 28, 800, -77, 1040, mats.travertine); // Shortcut pier
        // Cistern Walls & Roof
        addBox(root, 6, 60, 324, 903, -47, 895, mats.wallShort);
        addBox(root, 124, 60, 6, 840, -47, 732, mats.wallShort);
        addBox(root, 124, 60, 6, 840, -47, 1058, mats.wallShort);
        addBox(root, 6, 60, 260, 777, -47, 895, mats.wallShort); // West wall (open at 750 & 1040)
        addBox(root, 128, 4, 328, 840, -17, 895, mats.rectDark, true);
        for (let cz = 780; cz <= 1010; cz += 75) {
            buildRomanPillar(root, 815, -75, cz, 56, 0.75, mats);
            buildRomanPillar(root, 865, -75, cz, 56, 1.0, mats);
            addBrazier(root, 840, -75, cz, mats, cz % 150 === 30, 1.5, 110);
        }

        // Curving Shortcut Tunnel rising from Cistern (X=780, Z=1040, Y=-75) to Boss Arena East Gate (X=747.5, Z=1040, Y=-40)
        for (let i = 0; i < 20; i++) {
            const t = i / 19;
            addBox(root, 3.2, 4, 28, 780 - t * 32.5, -75 + t * 35 - 2, 1040, mats.travertine);
        }
        const sg = addBox(root, 4, 36, 30, 747.5, -22, 1040, mats.bronze);
        doors.shortcutGate.mesh = sg;

        // =====================================================================
        // 3. SECRET PASSAGES & THE RARE EQUIPMENT VAULT (180x180, Y=-40)
        // =====================================================================
        // Secret Passage #1 (from N1 X=790..820, Z=375..405)
        addBox(root, 34, 4, 34, 805, -42, 390, mats.diamondVault);
        addBox(root, 34, 4, 34, 805, 4, 390, mats.rectDark, true);
        addBox(root, 34, 44, 4, 805, -19, 372, mats.wallShort);
        addBox(root, 34, 44, 4, 805, -19, 408, mats.wallShort);

        // Secret Passage #2 (from E2 North Z=420 -> X=1000..1124, Z=375..420)
        addBox(root, 128, 4, 46, 1062, -42, 397, mats.diamondVault);
        addBox(root, 128, 4, 46, 1062, 4, 397, mats.rectDark, true);
        addBox(root, 128, 44, 4, 1062, -19, 373, mats.wallShort);
        addBox(root, 84, 44, 4, 1040, -19, 421, mats.wallShort);

        // THE RARE EQUIPMENT VAULT: X [820..1000], Z [240..420], Center (910, -40, 330)
        const vx = 910, vz = 330;
        addBox(root, 184, 4, 184, vx, -42, vz, mats.diamondVault);
        addBox(root, 188, 4, 188, vx, 32, vz, mats.rectDark, true);
        // Vault Walls (open at W Z=375..405 and E Z=375..415)
        addBox(root, 184, 74, 8, vx, -5, 238, mats.wallShort); // North
        addBox(root, 184, 74, 8, vx, -5, 422, mats.wallShort); // South
        addBox(root, 8, 74, 134, 818, -5, 307, mats.wallShort); // West-N
        addBox(root, 8, 74, 134, 1002, -5, 307, mats.wallShort); // East-N

        // Gilded Pillars & Braziers inside Vault
        [[845, 265], [975, 265], [845, 395], [975, 395]].forEach(([px, pz]) => {
            buildRomanPillar(root, px, -40, pz, 70, 1.0, mats);
            addBrazier(root, px + (px < vx ? 16 : -16), -40, pz + (pz < vz ? 16 : -16), mats, true, 1.8, 120);
        });

        // 4 Stepped Pedestals with Glowing Rotating Procedural 3D Rare Equipment
        const relicCoords = [
            [vx - 34, vz - 34], [vx + 34, vz - 34], [vx - 34, vz + 34], [vx + 34, vz + 34]
        ];
        relicCoords.forEach(([px, pz], idx) => {
            // Pedestal
            addBox(root, 18, 3, 18, px, -38.5, pz, mats.basalt);
            addBox(root, 13, 8, 13, px, -33, pz, mats.marbleStatue);
            addBox(root, 14, 1, 14, px, -28.5, pz, mats.gold);

            // Volumetric Light Cone
            const cone = new THREE.Mesh(new THREE.ConeGeometry(11, 56, 20, 1, true), mats.lightCone);
            cone.position.set(px, -1, pz);
            root.add(cone);

            // Procedural 3D Relic Model
            const rg = new THREE.Group();
            rg.position.set(px, -21, pz);
            if (idx === 0) {
                // Aegis of the Eclipse (Shield)
                const disc = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 1.2, 24), mats.bronze);
                disc.rotation.x = Math.PI / 2; rg.add(disc);
                const rim = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.7, 10, 24), mats.gold);
                rg.add(rim);
                const core = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), mats.glowCyan);
                core.position.z = 0.8; rg.add(core);
            } else if (idx === 1) {
                // Solstice Greatsword
                const blade = new THREE.Mesh(new THREE.BoxGeometry(1.8, 13, 0.45), mats.steel);
                blade.position.y = 2.5; rg.add(blade);
                const guard = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.1, 1.1), mats.gold);
                guard.position.y = -3.8; rg.add(guard);
                const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 3.6, 8), mats.bronze);
                hilt.position.y = -6; rg.add(hilt);
            } else if (idx === 2) {
                // Crown of the Archon
                const band = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.7, 10, 24), mats.gold);
                band.rotation.x = Math.PI / 2; rg.add(band);
                for (let k = 0; k < 6; k++) {
                    const a = (k / 6) * Math.PI * 2;
                    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.8, 3.8, 4), mats.gold);
                    spike.position.set(Math.cos(a) * 4.2, 2, Math.sin(a) * 4.2);
                    rg.add(spike);
                }
            } else {
                // Astral Relic Gauntlet / Orb
                const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 1), mats.glowCyan);
                rg.add(orb);
                const r1 = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.4, 8, 24), mats.gold);
                rg.add(r1);
                const r2 = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.4, 8, 24), mats.gold);
                r2.rotation.y = Math.PI / 2; rg.add(r2);
            }
            root.add(rg);
            relics.push({ group: rg, pos: new THREE.Vector3(px, -40, pz), data: RELIC_DATA[idx] });
        });
    }

    function getFloorHeight(x, z) {
        // 1. Grand Hall Staircase (Z: 380..500, X: -25..25) -> 0 to -40
        if (x >= -26 && x <= 26 && z >= 380 && z <= 500) {
            return -40 * ((z - 380) / 120);
        }
        // 2. South Wing Catacomb Staircase (Z: 630..735, X: 748..792) -> -40 to -75
        if (x >= 748 && x <= 792 && z >= 630 && z <= 735) {
            return -40 - 35 * ((z - 630) / 105);
        }
        // 3. Shortcut Ramp (X: 747.5..780, Z: 1025..1055) -> -40 to -75
        if (x >= 747.5 && x <= 780 && z >= 1025 && z <= 1055) {
            return -40 - 35 * ((x - 747.5) / 32.5);
        }
        // 4. Lower Catacombs & Sunken Cistern (X >= 775, Z >= 735) -> -75
        if (x >= 760 && z >= 735) return -75;
        // 5. All Basement / Boss / Sophisticated Dungeon Wings -> -40
        if (z > 500 || x > 500) return -40;
        // 6. Grand Ruined Hall -> 0
        return 0;
    }

    function getCurrentZone(x, z) {
        if (x >= 818 && x <= 1002 && z >= 238 && z <= 422) return { t: 'Rare Equipment Vault', s: '180 × 180 m · Mythic Treasury' };
        if (x >= 790 && x <= 820 && z >= 372 && z <= 408) return { t: 'Hidden Secret Passage', s: 'Discovered via Kintsugi Relief' };
        if (x >= 1000 && x <= 1126 && z >= 372 && z <= 422) return { t: 'Concealed Back-Corridor', s: 'Discovered via Fallen Pillar' };
        if (x >= 755 && z >= 735) return { t: 'Lower Catacombs & Cistern', s: 'Elevation Y: -75m · Subterranean Canal' };
        if (x >= 680 && x <= 860 && z >= 450 && z <= 630) return { t: 'Four-Way Rotunda Hub', s: '180 × 180 m · Celestial Compass' };
        if (x >= 625 && x <= 795 && z <= 450) return { t: 'North Wing: Spike Gauntlet', s: 'Retractable Floor Spikes & Antechamber' };
        if (x >= 860 && z >= 420) return { t: 'East Wing: Crushing Halls', s: 'Sliding Crusher Blocks & Flame Vents' };
        if (x >= 320 && x < 680 && z >= 530 && z <= 590) return { t: 'Hall of Pendulums', s: '360m Corridor · Swinging Bronze Blades' };
        if (x >= 60 && x < 320 && z >= 535 && z <= 585) return { t: 'Chasm Causeway Bridge', s: '260m Span · Abyssal Crossing' };
        if (x >= 247.5 && x <= 747.5 && z >= 645 && z <= 1145) return { t: 'Open Boss Arena', s: '500 × 500 m · 280m Diamond Court' };
        if (z > 620 && x < 247.5) return { t: 'L-Turn Tunnel System', s: '240m Leg 1 · 90° Knuckle · 200m Leg 2' };
        if (z > 500 && x >= -65 && x <= 65) return { t: 'Sunken Basement Vault', s: '120 × 120 m · Twin Monumental Gates' };
        return { t: 'Grand Ruined Hall', s: '1,000 × 1,000 m · Roman Colonnades' };
    }

    buildDungeon();
    raidRoot.updateMatrixWorld(true);

    // ---- What blocks the player, in the page's units --------------------------------------------------------------
    const toPage = new THREE.Matrix4().copy(scene.matrixWorld).invert();
    const meshToPage = new THREE.Matrix4();
    const pageBoxOf = (object) => {
        object.updateWorldMatrix(true, true);
        const box = new THREE.Box3();
        object.traverse((o) => {
            if (!o.isMesh || !o.geometry?.attributes?.position) return;
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
            meshToPage.multiplyMatrices(toPage, o.matrixWorld);
            box.union(o.geometry.boundingBox.clone().applyMatrix4(meshToPage));
        });
        return box;
    };
    const doorLeafMeshes = new Set();
    for (const d of Object.values(doors)) for (const leaf of [d.left, d.right]) leaf?.traverse((o) => doorLeafMeshes.add(o));
    // The hidden walls and the shortcut gate slide up when opened. The crushers slide too but, like every trap on the
    // page, they neither hurt nor block (a block that moved onto the player would hold them in place).
    const crusherMeshes = crushers.map((c) => c.mesh);
    const moving = new Set([doors.secretWall1.mesh, doors.secretWall2.mesh, doors.shortcutGate.mesh]);
    const blockers = []; // { minX, maxX, minY, maxY, minZ, maxZ }
    const asBlocker = (b) => ({ minX: b.min.x, maxX: b.max.x, minY: b.min.y, maxY: b.max.y, minZ: b.min.z, maxZ: b.max.z });
    for (const { mesh, isRoof } of pageBoxes) {
        if (isRoof || doorLeafMeshes.has(mesh) || moving.has(mesh) || crusherMeshes.includes(mesh)) continue;
        const b = pageBoxOf(mesh);
        if (b.max.y - b.min.y <= 5) continue; // floors, steps, the cistern's walkway and piers: walked onto, not into
        if (Math.abs(b.max.y + 34) < 0.01 && b.min.x > 860 && b.max.x < 1080 && b.min.z > 515 && b.max.z < 524) continue; // the crushing hall's bypass ledge is walked on
        blockers.push(asBlocker(b));
    }
    for (const p of pillars) {
        if (p.drum) blockers.push(asBlocker(pageBoxOf(p.drum)));
        else blockers.push({ minX: p.x - 11, maxX: p.x + 11, minY: p.y, maxY: p.y + p.top, minZ: p.z - 11, maxZ: p.z + 11 });
    }
    for (const b of braziers) blockers.push({ minX: b.x - 3, maxX: b.x + 3, minY: b.y, maxY: b.y + 6, minZ: b.z - 3, maxZ: b.z + 3 });
    // The double doors block while shut (their leaves as built, closed); the hidden walls and the gate block where
    // they are now.
    const doorBlockers = Object.values(doors).filter((d) => d.left && d.right)
        .map((d) => ({ door: d, box: asBlocker(pageBoxOf(d.left).union(pageBoxOf(d.right))) }));
    const halfSizes = new Map([...moving].map((m) => {
        m.geometry.computeBoundingBox();
        const size = m.geometry.boundingBox.getSize(new THREE.Vector3());
        return [m, size.multiplyScalar(0.5)];
    }));
    const movingBox = (m) => {
        const h = halfSizes.get(m);
        return { minX: m.position.x - h.x, maxX: m.position.x + h.x, minY: m.position.y - h.y, maxY: m.position.y + h.y, minZ: m.position.z - h.z, maxZ: m.position.z + h.z };
    };

    // The roofs' undersides for the shell, rotated as the page set them (leg 2's slope), read before the merge.
    const shellQuads = [];
    const v = new THREE.Vector3();
    for (const mesh of roofMeshes) {
        const p = mesh.geometry.parameters;
        mesh.updateWorldMatrix(true, false);
        meshToPage.multiplyMatrices(toPage, mesh.matrixWorld);
        const corner = (sx, sz) => { v.set(sx * p.width / 2, -p.height / 2, sz * p.depth / 2).applyMatrix4(meshToPage); return [v.x * S, v.y * S, v.z * S]; };
        shellQuads.push([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]);
    }

    // ---- Where the player can stand: the page's floor slabs, in the page's units -------------------------------------
    const ramp = (x, z) => getFloorHeight(x, z);
    const shortcutRamp = (x, z) => getFloorHeight(Math.min(780, Math.max(747.5, x)), z);
    const floorZones = [
        { minX: -500, maxX: 500, minZ: -500, maxZ: 380, y: 0 }, // Grand Ruined Hall
        { minX: -500, maxX: -25, minZ: 380, maxZ: 500, y: 0 },
        { minX: 25, maxX: 500, minZ: 380, maxZ: 500, y: 0 },
        { minX: -25, maxX: 25, minZ: 380, maxZ: 500, getY: ramp }, // the staircase down
        { minX: -62, maxX: 62, minZ: 498, maxZ: 622, y: -40 }, // Sunken Basement
        { minX: -24.5, maxX: 24.5, minZ: 618, maxZ: 862, y: -40 }, // L-turn tunnel
        { minX: -24.5, maxX: 49.5, minZ: 858, maxZ: 932, y: -40 }, // the knuckle
        { minX: 45.5, maxX: 249.5, minZ: 865.5, maxZ: 924.5, y: -40 }, // leg 2
        { minX: 245.5, maxX: 749.5, minZ: 643, maxZ: 1147, y: -40 }, // boss arena
        { minX: 58, maxX: 322, minZ: 540, maxZ: 580, y: -40 }, // chasm causeway
        { minX: 318, maxX: 682, minZ: 536, maxZ: 584, y: -40 }, // Hall of Pendulums
        { minX: 678, maxX: 862, minZ: 448, maxZ: 632, y: -40 }, // Four-Way Rotunda
        { minX: 748, maxX: 792, minZ: 328, maxZ: 452, y: -40 }, // spike gauntlet N1
        { minX: 648, maxX: 792, minZ: 288, maxZ: 332, y: -40 }, // N2
        { minX: 648, maxX: 692, minZ: 188, maxZ: 292, y: -40 }, // N3
        { minX: 628, maxX: 712, minZ: 108, maxZ: 192, y: -40 }, // relic antechamber
        { minX: 858, maxX: 1082, minZ: 514, maxZ: 566, y: -40 }, // crushing hall E1
        { minX: 865, maxX: 1075, minZ: 516, maxZ: 523, y: -34 }, // its bypass ledge
        { minX: 1078, maxX: 1126, minZ: 418, maxZ: 662, y: -40 }, // T-hall E2
        { minX: 788, maxX: 822, minZ: 373, maxZ: 407, y: -40 }, // hidden passage 1
        { minX: 998, maxX: 1126, minZ: 374, maxZ: 420, y: -40 }, // hidden back-corridor 2
        { minX: 818, maxX: 1002, minZ: 238, maxZ: 422, y: -40 }, // Rare Equipment Vault
        { minX: 750, maxX: 790, minZ: 630, maxZ: 735, getY: ramp }, // the catacomb staircase
        { minX: 750, maxX: 790, minZ: 730, maxZ: 760, y: -75 }, // its landing
        { minX: 778, maxX: 902, minZ: 733, maxZ: 1057, y: -77 }, // the cistern's canal bed (waded)
        { minX: 827, maxX: 853, minZ: 737, maxZ: 1053, y: -75 }, // its raised walkway
        { minX: 776, maxX: 824, minZ: 736, maxZ: 764, y: -75 }, // entry pier
        { minX: 776, maxX: 824, minZ: 1026, maxZ: 1054, y: -75 }, // shortcut pier
        { minX: 746, maxX: 781, minZ: 1026, maxZ: 1054, getY: shortcutRamp }, // the shortcut ramp up to the arena
    ];
    const STEP = 1.45 / S; // the game's step up, in page units
    const pageFloor = (x, z, feet) => {
        let best = null, lowest = null;
        for (const f of floorZones) {
            if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) continue;
            const y = f.getY ? f.getY(x, z) : f.y;
            if (lowest === null || y < lowest) lowest = y;
            if (y <= feet + STEP && (best === null || y > best)) best = y;
        }
        return best ?? lowest;
    };
    const overlaps = (b, px, pz, py, pr) => py + 0.35 / S <= b.maxY && py + 1.65 / S >= b.minY &&
        Math.hypot(px - Math.max(b.minX, Math.min(b.maxX, px)), pz - Math.max(b.minZ, Math.min(b.maxZ, pz))) < pr;

    // ---- The game's API, in the game's units ---------------------------------------------------------------------------
    const groundAt = (x, z, y = 999) => {
        if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
        const h = pageFloor(x / S, z / S, (Number.isFinite(y) ? y : 999) / S);
        return h === null ? null : h * S;
    };
    const blocked = (p, r = 0.62) => {
        const px = p.x / S, pz = p.z / S, py = p.y / S, pr = r / S;
        for (const b of blockers) if (overlaps(b, px, pz, py, pr)) return true;
        for (const { door, box } of doorBlockers) if (door.progress < 0.6 && overlaps(box, px, pz, py, pr)) return true;
        for (const m of moving) if (overlaps(movingBox(m), px, pz, py, pr)) return true;
        return false;
    };
    const entry = { x: 0, y: 0.05, z: -390 * S, vy: 0, orbitYaw: Math.PI }; // the page's walk start, facing up the hall

    // E: the page's nearest relic, else its nearest door or hidden wall (the page measures from its eye; here from the
    // player's feet, on the same floor).
    const nearestInteraction = (p) => {
        const px = p.x / S, py = p.y / S, pz = p.z / S;
        for (const r of relics) {
            if (Math.hypot(px - r.pos.x, pz - r.pos.z) < 25 && Math.abs(py - r.pos.y) < 20) return { type: 'relic', relic: r, text: `Inspect ${r.data.name}` };
        }
        for (const [key, d] of Object.entries(doors)) {
            if (Math.hypot(px - d.pos.x, pz - d.pos.z) < 37 && Math.abs(py - d.pos.y) < 20) return { type: 'door', key, text: `${d.open ? 'Close' : 'Open'} ${d.label}` };
        }
        return null;
    };
    function interact(p) {
        if (disposed || !Number.isFinite(p?.x)) return null;
        const near = nearestInteraction(p);
        if (!near) return null;
        if (near.type === 'relic') {
            const d = near.relic.data;
            return { kind: 'relic', message: `${d.name} — ${d.rarity} · ${d.type}. ${d.lore} (${d.stats.map(([k, v]) => `${k} ${v}`).join(' · ')})` };
        }
        const d = doors[near.key];
        d.open = !d.open;
        if (near.key === 'secretWall1' || near.key === 'secretWall2') {
            d.discovered = true;
            const found = (doors.secretWall1.discovered ? 1 : 0) + (doors.secretWall2.discovered ? 1 : 0);
            return { kind: 'secret', message: `${d.label} ${d.open ? 'slides up' : 'slides down'} — secrets: ${found}/2 found` };
        }
        return { kind: 'door', message: `${d.label} ${d.open ? 'opens' : 'closes'}` };
    }
    function nearestUse(p) {
        if (!Number.isFinite(p?.x)) return null;
        return nearestInteraction(p)?.text ?? null;
    }

    // ---- Draw calls, lights and the shell --------------------------------------------------------------------------
    const keep = new Set([
        ...Object.values(doors).flatMap((d) => [d.left, d.right, d.mesh]),
        ...pendulums.map((p) => p.pivot), ...crusherMeshes, ...flameVents.map((f) => f.mesh), ...relics.map((r) => r.group),
    ].filter(Boolean));
    const merged = mergeStaticMeshes(THREE, raidRoot, { keep });
    const lights = createRaidLightPool(THREE, raidRoot, {
        size: 10,
        flicker: new Map(torchLights.map((t) => [t.light, t])),
        scale: 1, // three r160 already used physical light units
        distanceScale: S,
        flickerSpeed: 7,
        flickerAmount: 0.18,
    });
    // The page's opening lighting ("sunlit", applyLighting): its ambient, hemisphere and sun.
    raidRoot.add(new THREE.AmbientLight(0x78685a, 0.72));
    raidRoot.add(new THREE.HemisphereLight(0xffd7ab, 0x2e2620, 0.78));
    const sunLight = new THREE.DirectionalLight(0xffbc75, 1.7);
    sunLight.position.set(420 * S, 520 * S, -260 * S);
    raidRoot.add(sunLight);

    for (const b of blockers) {
        if (b.maxY - b.minY < 20) continue; // walls only
        const x0 = b.minX * S, x1 = b.maxX * S, z0 = b.minZ * S, z1 = b.maxZ * S, y0 = b.minY * S, y1 = b.maxY * S;
        shellQuads.push([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]);
        shellQuads.push([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
        shellQuads.push([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
        shellQuads.push([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]);
    }
    const shell = createRaidCollisionShell(THREE, {
        floors: floorZones.map((f) => ({
            minX: f.minX * S, maxX: f.maxX * S, minZ: f.minZ * S, maxZ: f.maxZ * S,
            getY: f.getY ? (x, z) => f.getY(x / S, z / S) * S : () => f.y * S,
        })),
        quads: shellQuads,
    });
    raidRoot.add(shell.ground, shell.roof);

    // the way out at the far end: an exit door on the arena floor, against its north wall, facing into the arena
    const exitDoor = createDungeonExitDoor(THREE, raidRoot, {
        ...ABYSSAL_EXIT_DOOR, y: groundAt(ABYSSAL_EXIT_DOOR.x, ABYSSAL_EXIT_DOOR.z, 0) ?? -40 * S,
    });
    gameScene.add(raidRoot);
    raidRoot.updateMatrixWorld(true);
    let elapsed = 0, disposed = false;
    function update(dt, playerPosition) {
        if (disposed) return;
        dt = Math.min(0.05, Math.max(0, dt || 0));
        elapsed += dt;
        trapTime += dt;
        exitDoor.update(dt);
        // The page's animate(): doors and hidden walls, traps, relics (its torches' flicker is the light pool's).
        Object.values(doors).forEach(d => {
            const target = d.open ? 1 : 0;
            d.progress += (target - d.progress) * Math.min(1, dt * 4);
            if (d.left && d.right) {
                d.left.rotation.y = -d.progress * Math.PI * 0.48;
                d.right.rotation.y = d.progress * Math.PI * 0.48;
            } else if (d.mesh) {
                d.mesh.position.y = -22 + d.progress * 34; // Slides upward smoothly
            }
        });
        pendulums.forEach(p => { p.pivot.rotation.x = Math.sin(trapTime * 1.45 + p.phase) * 0.68; });
        spikeGroups.forEach(s => {
            const wave = Math.max(0, Math.sin(trapTime * 2.1 + s.phase));
            s.mesh.position.y = s.baseY + Math.pow(wave, 3) * 6.2;
        });
        crushers.forEach(c => {
            const slide = (Math.sin(trapTime * 1.6 + c.phase) * 0.5 + 0.5);
            c.mesh.position.z = c.baseZ + c.dir * (16 - slide * 13);
        });
        flameVents.forEach(f => {
            const pulse = Math.max(0.05, Math.sin(trapTime * 2.4 + f.phase));
            f.mesh.scale.set(pulse, pulse * 1.3, pulse);
            f.mesh.visible = pulse > 0.15;
        });
        relics.forEach((r, i) => {
            r.group.rotation.y = elapsed * 0.8 + i;
            r.group.position.y = -21 + Math.sin(elapsed * 2 + i) * 1.2;
        });
        lights.update(elapsed, playerPosition);
    }
    function dispose() {
        if (disposed) return;
        disposed = true;
        gameScene.remove(raidRoot);
        const geometries = new Set(), materials = new Set(), textures = new Set();
        raidRoot.traverse((o) => {
            if (o.geometry) geometries.add(o.geometry);
            for (const m of [o.material].flat()) {
                if (!m) continue;
                materials.add(m);
                for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
            }
        });
        for (const t of textures) t.dispose();
        for (const m of materials) m.dispose();
        for (const g of geometries) g.dispose();
        lights.dispose();
        shell.dispose();
        raidRoot.clear();
    }
    return {
        root: raidRoot, entry, exit: { x: exitDoor.at.x, z: exitDoor.at.z, radius: 3.6, label: exitDoor.label }, groundAt, blocked, interact, nearestUse, update, dispose,
        canExit: (p) => exitDoor.canExit(p), nearExit: (p) => exitDoor.near(p), exitDoor,
        inside: (x, z) => groundAt(x, z, 999) !== null,
        zoneName: (x, z) => getCurrentZone(x / S, z / S).t,
        ground: shell.ground, roof: shell.roof, water: null, waterLevel: null,
        look: { background: 0x1e1a20, fog: { color: 0x1e1a20, density: 0.00058 / S } },
        stats: { mergedMeshes: merged.meshes, mergedFrom: merged.from, lights: lights.count, blockers: blockers.length, shellTriangles: shell.triangles },
    };
}
