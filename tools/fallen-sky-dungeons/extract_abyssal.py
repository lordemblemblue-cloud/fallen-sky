"""Build src/components/game3d/worlds/raids/abyssalDungeon.mjs from the owner's Greco-Roman page.

The page's code is copied by line ranges (dedented by four spaces); the adapter around it is written here.
Run: python3 tools/fallen-sky-dungeons/extract_abyssal.py (writes the module; it has been edited since only for lint).
"""
import os
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(REPO, 'docs/game3d/fallen-sky-2/source-previews/greco-roman-abyssal-dungeon.html')
OUT = os.path.join(REPO, 'src/components/game3d/worlds/raids/abyssalDungeon.mjs')
src = open(SRC, encoding='utf8').read().split('\n')

checks = {
    239: 'const torchLights = [];', 240: 'const roofMeshes = [];', 243: 'const doors = {', 249: '};',
    253: 'let trapTime = 0;', 257: 'const flameVents = [];', 260: 'const relics = [];', 261: 'const RELIC_DATA = [',
    282: '];', 312: 'function addNoise(', 503: '}', 508: 'function addBox(', 518: 'function buildRomanPillar(',
    541: '}', 564: 'function addBrazier(', 603: 'function buildDungeon() {', 606: 'scene.add(root);', 1010: '}',
    1041: 'function getFloorHeight(x, z) {', 1076: '}',
}
for n, t in checks.items():
    assert src[n - 1].strip().startswith(t), (n, src[n - 1])


def L(a, b):
    out = []
    for line in src[a - 1:b]:
        out.append(line[4:] if line.startswith('    ') else line)
    return '\n'.join(out)


def sub(text, old, new):
    assert text.count(old) == 1, (text.count(old), old)
    return text.replace(old, new)


state = '\n'.join([L(239, 240), '', L(243, 249), '', L(253, 257), '', L(260, 282)])
textures = L(312, 503)
helpers = L(508, 598)
helpers = sub(helpers, """        parent.add(mesh);
        if (isRoof) roofMeshes.push(mesh);""", """        parent.add(mesh);
        if (isRoof) roofMeshes.push(mesh);
        pageBoxes.push({ mesh, isRoof }); // game: the boxes become the walls the player cannot walk through""")
helpers = sub(helpers, """            drum.rotation.z = Math.PI / 2; drum.rotation.y = 0.4;
            g.add(drum);
        }
        parent.add(g);""", """            drum.rotation.z = Math.PI / 2; drum.rotation.y = 0.4;
            g.add(drum);
            pillars.push({ drum }); // game: the fallen drum blocks
        }
        pillars.push({ x, y, z, top: 6 + shaftH }); // game: the plinth and shaft block
        parent.add(g);""")
helpers = sub(helpers, """    function addBrazier(parent, x, y, z, mats, withLight = true, intensity = 1.6, dist = 115) {
""", """    function addBrazier(parent, x, y, z, mats, withLight = true, intensity = 1.6, dist = 115) {
        braziers.push({ x, y, z }); // game: the bowl blocks
""")
dungeon = L(603, 1010)
floors = L(1041, 1076)

header = r"""/* global document */
import { createRaidCollisionShell, createRaidLightPool, mergeStaticMeshes } from './raidSceneKit.mjs';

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
// - the page has no way out: the game's menu brings the player back (Leave raid), as does falling in battle.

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

"""

adapter = r"""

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

    gameScene.add(raidRoot);
    raidRoot.updateMatrixWorld(true);
    let elapsed = 0, disposed = false;
    function update(dt, playerPosition) {
        if (disposed) return;
        dt = Math.min(0.05, Math.max(0, dt || 0));
        elapsed += dt;
        trapTime += dt;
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
        root: raidRoot, entry, exit: null, groundAt, blocked, interact, nearestUse, update, dispose,
        canExit: () => false, nearExit: () => false,
        inside: (x, z) => groundAt(x, z, 999) !== null,
        zoneName: (x, z) => getCurrentZone(x / S, z / S).t,
        ground: shell.ground, roof: shell.roof, water: null, waterLevel: null,
        look: { background: 0x1e1a20, fog: { color: 0x1e1a20, density: 0.00058 / S } },
        stats: { mergedMeshes: merged.meshes, mergedFrom: merged.from, lights: lights.count, blockers: blockers.length, shellTriangles: shell.triangles },
    };
}
"""

body = '\n'.join([state, '', textures, '', helpers, '', dungeon, '', floors])
open(OUT, 'w', encoding='utf8').write(header + body + adapter)
print('wrote', OUT, len((header + body + adapter).split('\n')), 'lines')
