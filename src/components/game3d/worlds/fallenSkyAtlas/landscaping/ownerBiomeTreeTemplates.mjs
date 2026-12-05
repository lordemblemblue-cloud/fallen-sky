// Owner asset: biome_trees_studio_1k_low_poly_3d_showcase.html (2026-12-05).
// Original nine near geometry builders, with explicit generated medium/far variants.
// The standalone WebGL wind hook is deliberately not installed in the gameplay renderer.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export const OWNER_TREE_LIMITS = Object.freeze([1000,500,200]);
export const OWNER_TREE_NAMES = Object.freeze(["Sun-Bleached Twisted Deadwood","Lightning-Split Charred Snag","Wind-Swept Dead Bristlecone","Ancient Broadleaf Oak","Twin-Trunk Silver Birch","Autumn Crimson Maple","Alpine Snow Pine","Twin-Spire Boreal Spruce","Frozen Snow-Laden Willow"]);
export const ownerTreeTriangleCount = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
export function createOwnerBiomeTreeTemplates(THREE, document = globalThis.document) {
let detail = 0;
        function mulberry32(seed) {
            let a = seed >>> 0;
            return function () {
                a |= 0; a = a + 0x6D2B79F5 | 0;
                let t = Math.imul(a ^ a >>> 15, 1 | a);
                t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
                return ((t ^ t >>> 14) >>> 0) / 4294967296;
            };
        }
        function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
        function lerp(a, b, t) { return a + (b - a) * t; }
        function synthesizeBarkTexture(baseHex, furrowHex, highlightHex, seed) {
            const W = 512, H = 512;
            const cDiff = document.createElement('canvas'); cDiff.width = W; cDiff.height = H;
            const cBump = document.createElement('canvas'); cBump.width = W; cBump.height = H;
            const dCtx = cDiff.getContext('2d'), bCtx = cBump.getContext('2d');
            const rng = mulberry32(seed);

            dCtx.fillStyle = baseHex; dCtx.fillRect(0, 0, W, H);
            bCtx.fillStyle = '#808080'; bCtx.fillRect(0, 0, W, H);

            // Organic vertical bark ridges & deep fissured cracks
            for (let i = 0; i < 160; i++) {
                const x = rng() * W;
                const w = 3 + rng() * 14;
                dCtx.strokeStyle = i % 3 === 0 ? highlightHex : furrowHex;
                dCtx.lineWidth = w;
                dCtx.globalAlpha = 0.28 + rng() * 0.32;
                dCtx.beginPath();
                dCtx.moveTo(x, 0);
                dCtx.bezierCurveTo(x + (rng() - 0.5) * 32, H * 0.33, x + (rng() - 0.5) * 32, H * 0.66, x + (rng() - 0.5) * 20, H);
                dCtx.stroke();

                const bCol = i % 3 === 0 ? '#c8c8c8' : '#2e2e2e';
                bCtx.strokeStyle = bCol;
                bCtx.lineWidth = w * 0.85;
                bCtx.globalAlpha = 0.42;
                bCtx.beginPath();
                bCtx.moveTo(x, 0);
                bCtx.bezierCurveTo(x + (rng() - 0.5) * 32, H * 0.33, x + (rng() - 0.5) * 32, H * 0.66, x + (rng() - 0.5) * 20, H);
                bCtx.stroke();
            }

            // Subtle horizontal bark knots & lenticels
            dCtx.globalAlpha = 0.24;
            for (let k = 0; k < 65; k++) {
                const kx = rng() * W, ky = rng() * H;
                dCtx.fillStyle = furrowHex;
                dCtx.fillRect(kx, ky, 10 + rng() * 24, 2 + rng() * 3);
            }

            const map = new THREE.CanvasTexture(cDiff);
            map.wrapS = map.wrapT = THREE.RepeatWrapping;
            map.repeat.set(2, 3);
            map.colorSpace = THREE.SRGBColorSpace;
            map.anisotropy = 8;

            const bumpMap = new THREE.CanvasTexture(cBump);
            bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
            bumpMap.repeat.set(2, 3);
            bumpMap.anisotropy = 8;
            return { map, bumpMap };
        }

        function synthesizeFoliageBumpTexture(seed) {
            const W = 256, H = 256;
            const c = document.createElement('canvas'); c.width = W; c.height = H;
            const ctx = c.getContext('2d');
            const rng = mulberry32(seed);
            ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, W, H);
            for (let i = 0; i < 650; i++) {
                const v = Math.round(70 + rng() * 145);
                ctx.fillStyle = `rgb(${v},${v},${v})`;
                ctx.beginPath();
                ctx.ellipse(rng() * W, rng() * H, 4 + rng() * 8, 2 + rng() * 4, rng() * Math.PI, 0, Math.PI * 2);
                ctx.fill();
            }
            const tex = new THREE.CanvasTexture(c);
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(3, 3);
            return tex;
        }

        const desertBarkTex     = synthesizeBarkTexture('#9b7b56', '#4a3520', '#cbb089', 101);
        const desertBleachedTex = synthesizeBarkTexture('#a89b88', '#4b4135', '#d8cfc0', 111);
        const desertCharredTex  = synthesizeBarkTexture('#5a4b3f', '#1d1612', '#8f7d6a', 121);
        const forestBarkTex     = synthesizeBarkTexture('#5b412c', '#24170d', '#7c5d41', 202);
        const forestBirchTex    = synthesizeBarkTexture('#d8d3c8', '#3c3631', '#f3f0e8', 212);
        const winterBarkTex     = synthesizeBarkTexture('#3e322b', '#171210', '#605248', 303);
        const foliageBumpTex    = synthesizeFoliageBumpTexture(404);
function makeWindPBRMaterial(opts) {
  return new THREE.MeshStandardMaterial({color:opts.color ?? 0xffffff,map:opts.map ?? null,bumpMap:opts.bumpMap ?? null,bumpScale:opts.bumpScale ?? .08,roughness:opts.roughness ?? .82,metalness:opts.metalness ?? .04,vertexColors:!!opts.vertexColors,flatShading:true,side:opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide});
}
        const mats = {
            desertDeadBark:    makeWindPBRMaterial({ map: desertBleachedTex.map, bumpMap: desertBleachedTex.bumpMap, bumpScale: 0.12, roughness: 0.94, swayAmt: 0.05, flutterAmt: 0.0 }),
            desertSunBark:     makeWindPBRMaterial({ map: desertBarkTex.map, bumpMap: desertBarkTex.bumpMap, bumpScale: 0.12, roughness: 0.94, swayAmt: 0.05, flutterAmt: 0.0 }),
            desertCharBark:    makeWindPBRMaterial({ map: desertCharredTex.map, bumpMap: desertCharredTex.bumpMap, bumpScale: 0.13, roughness: 0.96, swayAmt: 0.04, flutterAmt: 0.0 }),
            desertDryRock:     makeWindPBRMaterial({ color: 0x8c7358, roughness: 0.92, swayAmt: 0.0, flutterAmt: 0.0 }),

            forestBark:        makeWindPBRMaterial({ map: forestBarkTex.map, bumpMap: forestBarkTex.bumpMap, bumpScale: 0.10, roughness: 0.92, swayAmt: 0.10, flutterAmt: 0.0 }),
            forestBirchBark:   makeWindPBRMaterial({ map: forestBirchTex.map, bumpMap: forestBirchTex.bumpMap, bumpScale: 0.08, roughness: 0.84, swayAmt: 0.12, flutterAmt: 0.0 }),
            forestLeaf:        makeWindPBRMaterial({ bumpMap: foliageBumpTex, bumpScale: 0.07, roughness: 0.74, vertexColors: true, swayAmt: 0.26, flutterAmt: 0.065 }),
            forestMoss:        makeWindPBRMaterial({ color: 0x4d7c3f, roughness: 0.88, swayAmt: 0.22, flutterAmt: 0.05 }),

            winterBark:        makeWindPBRMaterial({ map: winterBarkTex.map, bumpMap: winterBarkTex.bumpMap, bumpScale: 0.10, roughness: 0.92, swayAmt: 0.11, flutterAmt: 0.0 }),
            winterPine:        makeWindPBRMaterial({ bumpMap: foliageBumpTex, bumpScale: 0.06, roughness: 0.78, vertexColors: true, swayAmt: 0.22, flutterAmt: 0.045 }),
            winterSnow:        makeWindPBRMaterial({ color: 0xf0f7ff, roughness: 0.58, metalness: 0.08, vertexColors: true, swayAmt: 0.22, flutterAmt: 0.03 }),
            winterIce:         makeWindPBRMaterial({ color: 0xbae6fd, roughness: 0.20, metalness: 0.35, swayAmt: 0.20, flutterAmt: 0.02 })
        };
        function createTaperedBranchGeometry(pts, rStart, rEnd, tubularSegs, radialSegs, rootFlare = 1.0) {
            if (detail === 1) { tubularSegs = Math.max(1, Math.ceil(tubularSegs * .65)); radialSegs = Math.min(radialSegs, 4); }
            if (detail === 2) { tubularSegs = Math.max(1, Math.ceil(tubularSegs * .4)); radialSegs = 3; }
            const curve = new THREE.CatmullRomCurve3(pts);
            const geom = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
            const pos = geom.attributes.position;
            const v = new THREE.Vector3();
            for (let i = 0; i <= tubularSegs; i++) {
                const t = i / tubularSegs;
                const center = curve.getPointAt(t);
                let rad = lerp(rStart, rEnd, Math.pow(t, 0.85));
                if (rootFlare > 1.0 && t < 0.24) {
                    rad *= lerp(rootFlare, 1.0, t / 0.24);
                }
                for (let j = 0; j <= radialSegs; j++) {
                    const idx = i * (radialSegs + 1) + j;
                    v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(rad).add(center);
                    pos.setXYZ(idx, v.x, v.y, v.z);
                }
            }
            geom.computeVertexNormals();
            return geom;
        }

        /**
         * Builds a sculpted faceted low-poly foliage crown pad or boulder (20 tris)
         * with baked top-to-bottom ambient-occlusion & sunlit vertex colors.
         */
        function createFoliageCluster(rx, ry, rz, shadowHex, midHex, sunHex, seed, flattenBottom = false) {
            const raw = detail === 2 ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 0);
            const geom = raw.index ? raw.toNonIndexed() : raw;
            if (geom !== raw) raw.dispose();
            const pos = geom.attributes.position;
            const cols = new Float32Array(pos.count * 3);
            const rng = mulberry32(seed);

            const cShad = new THREE.Color(shadowHex);
            const cMid  = new THREE.Color(midHex);
            const cSun  = new THREE.Color(sunHex);
            const cTmp  = new THREE.Color();

            // Consistent per-vertex displacement keyed by quantized position so faces stay watertight
            const dispMap = new Map();
            for (let i = 0; i < pos.count; i++) {
                const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
                const key = `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`;
                let d = dispMap.get(key);
                if (d === undefined) {
                    d = 0.84 + rng() * 0.34;
                    dispMap.set(key, d);
                }
                let ny = y * ry * d;
                if (flattenBottom && y < -0.15) ny *= 0.45;
                pos.setXYZ(i, x * rx * d, ny, z * rz * d);

                // Baked vertex-color AO: deep shadow underneath -> rich mid -> sunlit highlights on top
                const hT = clamp((y + 1.0) * 0.5, 0, 1);
                if (hT < 0.48) cTmp.copy(cShad).lerp(cMid, hT / 0.48);
                else cTmp.copy(cMid).lerp(cSun, (hT - 0.48) / 0.52);

                cols[i * 3 + 0] = cTmp.r;
                cols[i * 3 + 1] = cTmp.g;
                cols[i * 3 + 2] = cTmp.b;
            }
            geom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
            geom.computeVertexNormals();
            return geom;
        }

        /**
         * Builds a star-scalloped drooping pine needle tier (or thick snow-cap layer)
         * with alternating projecting bough tips and inward clefts (~25-30 tris per tier).
         */
        function createScallopedPineTier(rOut, rIn, height, points, botHex, topHex, seed, isSnow = false) {
            const segs = detail === 2 ? Math.min(points * 2, 6) : detail === 1 ? Math.min(points * 2, 8) : points * 2;
            const geom = new THREE.ConeGeometry(1.0, height, segs, 1, false);
            const pos = geom.attributes.position;
            const cols = new Float32Array(pos.count * 3);
            const rng = mulberry32(seed);

            const cBot = new THREE.Color(botHex);
            const cTop = new THREE.Color(topHex);
            const cTmp = new THREE.Color();

            const ringJitter = [];
            for (let k = 0; k < segs; k++) {
                ringJitter.push(0.92 + rng() * 0.16);
            }

            for (let i = 0; i < pos.count; i++) {
                const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
                const rXZ = Math.hypot(vx, vz);

                if (rXZ > 0.05) {
                    const ang = Math.atan2(vz, vx);
                    const normA = ((ang / (Math.PI * 2)) + 1.0) % 1.0;
                    const idx = Math.round(normA * segs) % segs;
                    const isPeak = (idx % 2 === 0);
                    const rad = (isPeak ? rOut : rIn) * ringJitter[idx];
                    const droop = isPeak ? (isSnow ? -0.14 : -0.22) : (isSnow ? 0.04 : 0.06);
                    pos.setXYZ(i, (vx / rXZ) * rad, vy + droop, (vz / rXZ) * rad);
                }

                const hT = clamp((vy + height * 0.5) / Math.max(0.01, height), 0, 1);
                cTmp.copy(cBot).lerp(cTop, Math.pow(hT, 0.85));
                cols[i * 3 + 0] = cTmp.r;
                cols[i * 3 + 1] = cTmp.g;
                cols[i * 3 + 2] = cTmp.b;
            }
            geom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
            geom.computeVertexNormals();
            return geom;
        }
        function makeAddHelper(grp) {
            return (geo, mat) => {
                const m = new THREE.Mesh(geo, mat);
                m.castShadow = true; m.receiveShadow = true;
                grp.add(m);
                return m;
            };
        }
        function buildDesertDeadV1() {
            const grp = new THREE.Group();
            const addMesh = makeAddHelper(grp);

            // Gnarled sun-bleached leaning trunk (6 segs × 6 radial = 72 tris)
            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.0, 0.0, 0.0),
                new THREE.Vector3(-0.34, 1.35, 0.18),
                new THREE.Vector3(0.24, 2.75, -0.15),
                new THREE.Vector3(-0.12, 4.10, 0.10)
            ], 0.48, 0.20, 6, 6, 1.62), mats.desertDeadBark);

            // 5 Exposed gnarled dry roots gripping arid ground (5 × 24 = 120 tris)
            for (let r = 0; r < 5; r++) {
                const a = (r / 5) * Math.PI * 2 + 0.3;
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(Math.cos(a) * 0.25, 0.85, Math.sin(a) * 0.25),
                    new THREE.Vector3(Math.cos(a) * 0.78, 0.42, Math.sin(a) * 0.78),
                    new THREE.Vector3(Math.cos(a) * 1.35, 0.08, Math.sin(a) * 1.35),
                    new THREE.Vector3(Math.cos(a) * 1.68, -0.04, Math.sin(a) * 1.68)
                ], 0.22, 0.04, 3, 4, 1.0), mats.desertDeadBark);
            }

            // 5 Skeletal gnarled primary dead limbs reaching skyward & outward (5 × 32 = 160 tris)
            const limbs = [
                [[0.24, 2.75, -0.15], [1.25, 3.65, 0.45],  [2.35, 4.95, 0.85],  [2.85, 5.85, 0.55], 0.18],
                [[-0.12, 4.10, 0.10], [-1.15, 4.95, 0.55], [-2.25, 5.75, 0.35], [-2.75, 6.45, 0.75], 0.17],
                [[-0.12, 4.10, 0.10], [0.45, 5.15, -0.95], [0.95, 6.25, -1.85], [0.65, 7.10, -2.25], 0.16],
                [[-0.34, 1.85, 0.18], [-1.35, 2.65, -0.85],[-2.15, 3.55, -1.45],[-2.45, 4.10, -1.25],0.15],
                [[-0.12, 4.10, 0.10], [0.15, 5.35, 0.85],  [-0.35, 6.45, 1.55], [-0.15, 7.20, 1.85], 0.14]
            ];
            limbs.forEach(([p0, p1, p2, p3, rad]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...p0), new THREE.Vector3(...p1), new THREE.Vector3(...p2), new THREE.Vector3(...p3)
                ], rad, 0.025, 4, 4, 1.0), mats.desertDeadBark);
            });

            // 9 Jagged dead sub-twigs & snapped forks (9 × 18 = 162 tris)
            const twigs = [
                [[1.25, 3.65, 0.45],  [1.75, 4.25, 1.45],  [2.15, 4.75, 1.75]],
                [[2.35, 4.95, 0.85],  [2.95, 4.85, 1.35],  [3.35, 5.25, 1.55]],
                [[-1.15, 4.95, 0.55], [-1.45, 5.85, 1.25], [-1.85, 6.45, 1.45]],
                [[-2.25, 5.75, 0.35], [-2.85, 5.55, -0.45],[-3.20, 6.05, -0.75]],
                [[0.45, 5.15, -0.95], [1.35, 5.75, -0.85], [1.85, 6.35, -1.15]],
                [[0.95, 6.25, -1.85], [0.25, 6.75, -2.35], [-0.10, 7.25, -2.55]],
                [[-1.35, 2.65, -0.85],[-1.15, 3.35, -1.75],[-1.45, 3.95, -2.10]],
                [[0.15, 5.35, 0.85],  [0.85, 6.15, 1.25],  [1.15, 6.65, 1.65]],
                [[0.24, 2.75, -0.15], [0.95, 3.15, -1.15], [1.45, 3.45, -1.55]]
            ];
            twigs.forEach(([a, b, c]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c)
                ], 0.085, 0.015, 3, 3, 1.0), mats.desertDeadBark);
            });

            // Fallen bleached dead branch & arid desert stones at base (24 + 40 = 64 tris)
            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.95, 0.14, 0.65), new THREE.Vector3(1.85, 0.12, 1.25), new THREE.Vector3(2.65, 0.08, 1.55)
            ], 0.11, 0.03, 3, 4, 1.0), mats.desertSunBark);
            const r1 = addMesh(createFoliageCluster(0.62, 0.28, 0.48, 0x7c654d, 0x9e8669, 0xb8a082, 1101, true), mats.desertDryRock);
            r1.position.set(-1.15, 0.14, 0.85);
            const r2 = addMesh(createFoliageCluster(0.45, 0.22, 0.38, 0x755d47, 0x947c60, 0xaf9678, 1102, true), mats.desertDryRock);
            r2.position.set(1.25, 0.10, -0.95);

            return grp;
        }

        // --- DESERT V2: LIGHTNING-SPLIT CHARRED DEAD SNAG (~540 TRIS) ---
        function buildDesertDeadV2() {
            const grp = new THREE.Group();
            const addMesh = makeAddHelper(grp);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.0, 0.0, 0.0),
                new THREE.Vector3(0.08, 1.20, -0.05),
                new THREE.Vector3(-0.04, 2.35, 0.04)
            ], 0.62, 0.44, 5, 6, 1.58), mats.desertCharBark);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(-0.22, 2.10, 0.05),
                new THREE.Vector3(-0.48, 3.85, -0.15),
                new THREE.Vector3(-0.28, 5.55, 0.18),
                new THREE.Vector3(-0.42, 7.15, 0.05)
            ], 0.30, 0.04, 4, 6, 1.0), mats.desertCharBark);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.24, 2.05, -0.04),
                new THREE.Vector3(0.88, 3.35, 0.25),
                new THREE.Vector3(1.52, 4.45, 0.55)
            ], 0.28, 0.07, 4, 5, 1.0), mats.desertSunBark);

            for (let r = 0; r < 4; r++) {
                const a = (r / 4) * Math.PI * 2 + 0.55;
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(Math.cos(a) * 0.38, 0.92, Math.sin(a) * 0.38),
                    new THREE.Vector3(Math.cos(a) * 0.92, 0.36, Math.sin(a) * 0.92),
                    new THREE.Vector3(Math.cos(a) * 1.55, -0.03, Math.sin(a) * 1.55)
                ], 0.26, 0.05, 3, 4, 1.0), mats.desertCharBark);
            }

            [
                [[-0.48, 3.85, -0.15], [-1.55, 4.45, 0.65],  [-2.35, 4.15, 1.15], 0.15],
                [[-0.48, 3.85, -0.15], [-1.25, 4.85, -0.95], [-1.95, 5.65, -1.45],0.14],
                [[-0.28, 5.55, 0.18],  [0.65, 6.25, -0.65],  [1.25, 6.85, -1.10], 0.12],
                [[-0.28, 5.55, 0.18],  [-1.05, 6.45, 0.45],  [-1.45, 7.15, 0.25], 0.11],
                [[0.88, 3.35, 0.25],   [1.75, 3.85, -0.75],  [2.35, 4.45, -1.15], 0.14],
                [[1.52, 4.45, 0.55],   [2.25, 5.15, 0.95],   [2.65, 5.65, 0.65],  0.11]
            ].forEach(([a, b, c, rad]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c)
                ], rad, 0.02, 3, 4, 1.0), mats.desertCharBark);
            });

            [
                [[-1.55, 4.45, 0.65], [-1.95, 5.15, 0.85], [-2.15, 5.65, 0.65]],
                [[-1.25, 4.85, -0.95],[-0.85, 5.45, -1.65],[-1.05, 6.05, -2.05]],
                [[1.75, 3.85, -0.75], [2.15, 3.65, -1.45], [2.55, 3.95, -1.75]],
                [[0.65, 6.25, -0.65], [0.95, 6.95, -0.25], [1.25, 7.45, -0.10]],
                [[0.88, 3.35, 0.25],  [1.25, 3.05, 1.15],  [1.55, 3.25, 1.55]],
                [[-0.42, 7.15, 0.05], [-0.20, 7.65, -0.25],[-0.05, 8.05, -0.35]]
            ].forEach(([a, b, c]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c)
                ], 0.065, 0.014, 3, 3, 1.0), mats.desertDeadBark);
            });

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.65, 0.22, -0.85), new THREE.Vector3(1.65, 0.16, -1.55), new THREE.Vector3(2.45, 0.10, -2.05)
            ], 0.18, 0.09, 4, 5, 1.0), mats.desertCharBark);

            return grp;
        }

        // --- DESERT V3: WIND-SWEPT DEAD BRISTLECONE SCRUB (~556 TRIS) ---
        function buildDesertDeadV3() {
            const grp = new THREE.Group();
            const addMesh = makeAddHelper(grp);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(-0.35, 0.0, 0.0),
                new THREE.Vector3(-0.05, 1.10, 0.22),
                new THREE.Vector3(0.68, 2.05, -0.18),
                new THREE.Vector3(1.55, 2.75, 0.12),
                new THREE.Vector3(2.45, 3.15, -0.08)
            ], 0.52, 0.12, 7, 6, 1.65), mats.desertSunBark);

            for (let r = 0; r < 5; r++) {
                const a = (r / 5) * Math.PI * 2 + 0.15;
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(-0.35 + Math.cos(a) * 0.28, 0.72, Math.sin(a) * 0.28),
                    new THREE.Vector3(-0.35 + Math.cos(a) * 0.95, 0.34, Math.sin(a) * 0.95),
                    new THREE.Vector3(-0.35 + Math.cos(a) * 1.72, -0.04, Math.sin(a) * 1.72)
                ], 0.22, 0.04, 3, 4, 1.0), mats.desertSunBark);
            }

            [
                [[0.68, 2.05, -0.18],  [0.25, 3.05, -0.95],  [0.95, 3.85, -1.65],  [1.75, 4.25, -1.85], 0.18],
                [[0.68, 2.05, -0.18],  [0.35, 3.15, 0.85],   [1.15, 3.95, 1.55],   [1.95, 4.35, 1.65],  0.17],
                [[1.55, 2.75, 0.12],   [1.85, 3.75, -0.45],  [2.65, 4.45, -0.85],  [3.35, 4.75, -0.65], 0.15],
                [[1.55, 2.75, 0.12],   [2.15, 3.45, 0.95],   [2.95, 3.85, 1.35],   [3.55, 4.10, 1.15],  0.14],
                [[-0.05, 1.10, 0.22],  [-0.95, 2.15, 0.55],  [-1.55, 2.95, 0.25],  [-1.85, 3.65, 0.55], 0.16],
                [[2.45, 3.15, -0.08],  [3.15, 3.55, 0.15],   [3.75, 3.75, -0.15],  [4.15, 3.95, 0.05],  0.11]
            ].forEach(([p0, p1, p2, p3, rad]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...p0), new THREE.Vector3(...p1), new THREE.Vector3(...p2), new THREE.Vector3(...p3)
                ], rad, 0.02, 4, 4, 1.0), mats.desertDeadBark);
            });

            [
                [[0.95, 3.85, -1.65], [1.45, 4.55, -1.35], [1.95, 4.95, -1.55]],
                [[1.15, 3.95, 1.55],  [1.65, 4.65, 1.25],  [2.15, 5.05, 1.45]],
                [[-0.95, 2.15, 0.55], [-1.25, 2.75, -0.35],[-1.55, 3.35, -0.65]],
                [[1.85, 3.75, -0.45], [2.25, 4.55, 0.15],  [2.75, 4.95, 0.35]],
                [[2.15, 3.45, 0.95],  [2.55, 2.95, 1.45],  [3.05, 3.15, 1.75]],
                [[0.25, 3.05, -0.95], [-0.35, 3.65, -1.35],[-0.65, 4.15, -1.15]],
                [[2.65, 4.45, -0.85], [3.15, 5.05, -1.15], [3.55, 5.35, -0.95]],
                [[0.35, 3.15, 0.85],  [-0.25, 3.85, 1.25], [-0.45, 4.35, 1.05]]
            ].forEach(([a, b, c]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c)
                ], 0.065, 0.014, 3, 3, 1.0), mats.desertDeadBark);
            });

            const rock = addMesh(createFoliageCluster(0.85, 0.42, 0.68, 0x7c654d, 0xa28868, 0xc4ab8a, 1301, true), mats.desertDryRock);
            rock.position.set(0.35, 0.18, 0.15);

            return grp;
        }

        // =========================================================================
        // 7B. FOREST BIOME — 3 DISTINCT LUSH WOODLAND VERSIONS (ALL <= 1,000 TRIS)
        // =========================================================================

        // --- FOREST V1: ANCIENT BROADLEAF OAK (~884 TRIS) ---
        function buildForestV1() {
            const grp = new THREE.Group();
            const addMesh = makeAddHelper(grp);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.0, 0.0, 0.0), new THREE.Vector3(0.14, 1.25, -0.08),
                new THREE.Vector3(-0.12, 2.55, 0.10), new THREE.Vector3(0.02, 3.65, 0.02)
            ], 0.56, 0.30, 5, 6, 1.65), mats.forestBark);

            for (let r = 0; r < 5; r++) {
                const a = (r / 5) * Math.PI * 2 + 0.2;
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(Math.cos(a) * 0.32, 0.85, Math.sin(a) * 0.32),
                    new THREE.Vector3(Math.cos(a) * 0.82, 0.32, Math.sin(a) * 0.82),
                    new THREE.Vector3(Math.cos(a) * 1.42, -0.03, Math.sin(a) * 1.42)
                ], 0.26, 0.07, 2, 4, 1.0), mats.forestBark);
            }

            const boughs = [
                [[0.02, 3.45, 0.02], [-1.15, 4.45, 0.72],  [-2.25, 5.15, 1.15], 0.24],
                [[0.02, 3.45, 0.02], [1.20, 4.55, 0.58],   [2.30, 5.25, 0.95],  0.24],
                [[0.02, 3.55, 0.02], [0.18, 4.65, -1.25],  [0.45, 5.45, -2.25], 0.22],
                [[0.02, 3.50, 0.02], [-1.10, 4.35, -0.95], [-2.10, 4.95, -1.65],0.21],
                [[0.02, 3.55, 0.02], [1.05, 4.50, -0.98],  [1.95, 5.30, -1.65], 0.20]
            ];
            boughs.forEach(([p, m, e, rad]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...p), new THREE.Vector3(...m), new THREE.Vector3(...e)
                ], rad, 0.08, 3, 4, 1.0), mats.forestBark);
            });

            [
                [[0.02, 3.55, 0.02], [0.05, 5.85, 0.05]],
                [[-1.15, 4.45, 0.72], [-1.45, 5.95, 0.20]],
                [[1.20, 4.55, 0.58], [1.55, 6.05, 0.10]],
                [[0.18, 4.65, -1.25], [-0.35, 6.15, -1.05]]
            ].forEach(([a, b]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...a),
                    new THREE.Vector3((a[0]+b[0])*0.5, (a[1]+b[1])*0.5 + 0.15, (a[2]+b[2])*0.5),
                    new THREE.Vector3(...b)
                ], 0.15, 0.05, 2, 4, 1.0), mats.forestBark);
            });

            const oakCrowns = [
                [-2.35, 5.25, 1.20, 1.42, 1.05, 1.38], [2.38, 5.35, 0.98, 1.45, 1.08, 1.38],
                [0.48, 5.55, -2.28, 1.48, 1.08, 1.35], [-2.15, 5.05, -1.68, 1.38, 1.02, 1.34],
                [2.02, 5.38, -1.68, 1.38, 1.04, 1.32], [-0.65, 5.15, 2.05, 1.35, 0.98, 1.28],
                [1.05, 5.22, 1.92, 1.34, 0.98, 1.26],  [-2.62, 5.18, -0.25, 1.28, 0.95, 1.28],
                [2.65, 5.30, -0.32, 1.30, 0.98, 1.28], [-1.10, 5.25, -2.35, 1.24, 0.94, 1.20],
                [-1.45, 6.08, 0.45, 1.58, 1.18, 1.50], [1.48, 6.15, 0.35, 1.62, 1.20, 1.52],
                [0.05, 6.05, -1.25, 1.60, 1.18, 1.48], [0.08, 5.98, 1.28, 1.52, 1.14, 1.42],
                [-1.35, 5.95, -0.95, 1.46, 1.10, 1.42],[1.38, 6.02, -0.95, 1.48, 1.12, 1.40],
                [-2.05, 5.85, 0.65, 1.18, 0.88, 1.15], [2.10, 5.92, 0.55, 1.20, 0.90, 1.15],
                [0.02, 7.05, 0.02, 1.72, 1.28, 1.65],  [-0.95, 6.82, 0.62, 1.32, 1.02, 1.28],
                [0.98, 6.88, 0.52, 1.34, 1.04, 1.26],  [-0.85, 6.85, -0.68, 1.30, 1.02, 1.26],
                [0.88, 6.90, -0.65, 1.32, 1.02, 1.26], [0.05, 7.65, -0.10, 1.18, 0.88, 1.15],
                [-0.55, 7.42, 0.25, 0.98, 0.78, 0.96], [0.60, 7.45, -0.20, 0.96, 0.76, 0.95]
            ];
            oakCrowns.forEach((p, i) => {
                const g = createFoliageCluster(p[3], p[4], p[5], 0x133822, 0x266b38, 0x76b843, 2000 + i * 23, false);
                const m = addMesh(g, mats.forestLeaf);
                m.position.set(p[0], p[1], p[2]);
            });

            for (let m = 0; m < 5; m++) {
                const a = (m / 5) * Math.PI * 2 + 0.52;
                const moss = addMesh(new THREE.OctahedronGeometry(0.32, 0), mats.forestMoss);
                moss.scale.set(1.2, 0.52, 1.2);
                moss.position.set(Math.cos(a) * 0.68, 0.22, Math.sin(a) * 0.68);
            }
            return grp;
        }

        // --- FOREST V2: TWIN-TRUNK SILVER BIRCH (~784 TRIS) ---
        function buildForestV2() {
            const grp = new THREE.Group();
            const addMesh = makeAddHelper(grp);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(-0.18, 0.0, 0.0),
                new THREE.Vector3(-0.28, 2.2, 0.12),
                new THREE.Vector3(-0.08, 4.6, -0.10),
                new THREE.Vector3(0.06, 7.2, 0.04)
            ], 0.30, 0.08, 6, 6, 1.45), mats.forestBirchBark);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.24, 0.0, 0.08),
                new THREE.Vector3(0.58, 1.9, -0.12),
                new THREE.Vector3(0.95, 3.9, 0.14),
                new THREE.Vector3(1.18, 5.8, 0.02)
            ], 0.22, 0.06, 5, 5, 1.38), mats.forestBirchBark);

            [
                [[-0.22, 3.2, 0.05],  [-1.25, 4.6, 0.65]],
                [[-0.08, 4.6, -0.10], [-1.35, 6.0, -0.75]],
                [[-0.08, 4.6, -0.10], [0.45, 6.2, -1.25]],
                [[0.06, 5.8, 0.02],   [-0.95, 7.2, 0.75]],
                [[0.95, 3.9, 0.14],   [1.95, 5.1, 0.85]],
                [[0.95, 3.9, 0.14],   [1.85, 5.4, -0.85]]
            ].forEach(([a, b]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...a),
                    new THREE.Vector3((a[0]+b[0])*0.5, (a[1]+b[1])*0.5 + 0.2, (a[2]+b[2])*0.5),
                    new THREE.Vector3(...b)
                ], 0.10, 0.03, 2, 4, 1.0), mats.forestBirchBark);
            });

            const birchPads = [
                [-1.35, 4.85, 0.72, 1.25, 0.78, 1.18], [-1.45, 6.15, -0.78, 1.32, 0.85, 1.24],
                [0.48, 6.35, -1.28, 1.28, 0.82, 1.20], [-0.95, 7.35, 0.78, 1.22, 0.80, 1.15],
                [1.98, 5.25, 0.88, 1.28, 0.78, 1.22],  [1.88, 5.55, -0.88, 1.25, 0.78, 1.18],
                [1.22, 6.05, 0.05, 1.38, 0.92, 1.30],  [1.65, 6.45, 0.15, 1.12, 0.76, 1.08],
                [-0.15, 5.25, 0.85, 1.35, 0.86, 1.28], [-0.45, 5.75, -0.55, 1.38, 0.88, 1.32],
                [0.55, 5.55, 0.65, 1.30, 0.84, 1.24],  [-1.65, 5.55, 0.05, 1.15, 0.74, 1.12],
                [0.12, 7.15, 0.05, 1.55, 1.05, 1.48],  [-0.72, 6.95, -0.35, 1.22, 0.84, 1.18],
                [0.82, 6.95, 0.35, 1.24, 0.84, 1.18],  [0.15, 7.95, -0.15, 1.25, 0.88, 1.20],
                [-0.42, 7.85, 0.32, 1.02, 0.74, 0.98], [0.58, 7.75, -0.35, 1.04, 0.74, 0.98],
                [0.05, 8.55, 0.02, 0.92, 0.72, 0.90],  [1.15, 4.75, -0.55, 1.12, 0.72, 1.08],
                [-0.85, 4.45, -0.85, 1.10, 0.72, 1.05],[0.25, 4.65, 1.25, 1.12, 0.70, 1.06],
                [2.25, 5.85, -0.10, 1.02, 0.68, 0.98], [-1.75, 6.55, 0.25, 1.05, 0.70, 1.02],
                [0.15, 6.55, 1.15, 1.15, 0.76, 1.10],  [-0.15, 6.65, -1.15, 1.18, 0.78, 1.12],
                [1.35, 6.85, -0.45, 1.04, 0.72, 1.00]
            ];
            birchPads.forEach((p, i) => {
                const g = createFoliageCluster(p[3], p[4], p[5], 0x265c2e, 0x5ca336, 0xcbe052, 2400 + i * 19, false);
                const m = addMesh(g, mats.forestLeaf);
                m.position.set(p[0], p[1], p[2]);
            });

            for (let k = 0; k < 3; k++) {
                const a = k * 2.1 + 0.4;
                const ms = addMesh(new THREE.OctahedronGeometry(0.30, 0), mats.forestMoss);
                ms.scale.set(1.3, 0.5, 1.2);
                ms.position.set(Math.cos(a) * 0.58, 0.16, Math.sin(a) * 0.58);
            }
            return grp;
        }

        // --- FOREST V3: AUTUMN CRIMSON MAPLE (~848 TRIS) ---
        function buildForestV3() {
            const grp = new THREE.Group();
            const addMesh = makeAddHelper(grp);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.0, 0.0, 0.0),
                new THREE.Vector3(-0.18, 1.05, 0.12),
                new THREE.Vector3(0.06, 2.25, -0.05)
            ], 0.52, 0.34, 5, 6, 1.60), mats.forestBark);

            for (let r = 0; r < 4; r++) {
                const a = (r / 4) * Math.PI * 2 + 0.5;
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(Math.cos(a) * 0.28, 0.75, Math.sin(a) * 0.28),
                    new THREE.Vector3(Math.cos(a) * 0.78, 0.28, Math.sin(a) * 0.78),
                    new THREE.Vector3(Math.cos(a) * 1.32, -0.02, Math.sin(a) * 1.32)
                ], 0.24, 0.06, 2, 4, 1.0), mats.forestBark);
            }

            [
                [[0.06, 2.15, -0.05], [-1.35, 3.35, 0.75],  [-2.65, 4.15, 1.25], 0.22],
                [[0.06, 2.15, -0.05], [1.45, 3.45, 0.55],   [2.75, 4.35, 0.95],  0.22],
                [[0.06, 2.20, -0.05], [0.25, 3.55, -1.35],  [0.55, 4.45, -2.55], 0.20],
                [[0.06, 2.20, -0.05], [-1.25, 3.25, -1.15], [-2.35, 3.95, -1.95],0.20],
                [[0.06, 2.20, -0.05], [1.15, 3.35, -1.15],  [2.25, 4.25, -1.85], 0.19],
                [[0.06, 2.25, -0.05], [-0.15, 3.95, 0.25],  [0.10, 5.45, 0.05],  0.19]
            ].forEach(([p, m, e, rad]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...p), new THREE.Vector3(...m), new THREE.Vector3(...e)
                ], rad, 0.06, 3, 4, 1.0), mats.forestBark);
            });

            const maplePads = [
                [-2.75, 4.35, 1.30, 1.55, 0.86, 1.45], [2.82, 4.55, 1.02, 1.58, 0.88, 1.48],
                [0.58, 4.65, -2.58, 1.55, 0.86, 1.42], [-2.42, 4.15, -1.98, 1.48, 0.84, 1.42],
                [2.32, 4.45, -1.88, 1.48, 0.84, 1.40], [-0.85, 4.25, 2.25, 1.42, 0.80, 1.34],
                [1.15, 4.35, 2.15, 1.42, 0.80, 1.32],  [-2.95, 4.45, -0.35, 1.38, 0.78, 1.35],
                [2.98, 4.55, -0.45, 1.38, 0.80, 1.35], [-1.15, 4.45, -2.45, 1.32, 0.78, 1.28],
                [-1.55, 5.15, 0.55, 1.65, 0.96, 1.55], [1.58, 5.25, 0.45, 1.68, 0.98, 1.58],
                [0.05, 5.15, -1.35, 1.65, 0.96, 1.52], [0.12, 5.05, 1.35, 1.58, 0.92, 1.48],
                [-1.45, 5.05, -1.05, 1.52, 0.90, 1.48],[1.48, 5.15, -1.05, 1.52, 0.92, 1.45],
                [-2.25, 5.05, 0.55, 1.28, 0.76, 1.24], [2.30, 5.15, 0.45, 1.28, 0.78, 1.24],
                [0.08, 6.05, 0.05, 1.78, 1.08, 1.72],  [-1.05, 5.85, 0.65, 1.38, 0.86, 1.34],
                [1.08, 5.92, 0.55, 1.38, 0.88, 1.32],  [-0.95, 5.88, -0.75, 1.35, 0.86, 1.32],
                [0.98, 5.95, -0.72, 1.36, 0.86, 1.30], [0.05, 6.72, -0.05, 1.25, 0.78, 1.22],
                [-0.65, 6.48, 0.25, 1.05, 0.68, 1.02], [0.68, 6.52, -0.22, 1.04, 0.68, 1.00],
                [0.10, 7.18, 0.02, 0.85, 0.58, 0.82]
            ];
            maplePads.forEach((p, i) => {
                const g = createFoliageCluster(p[3], p[4], p[5], 0x6b1414, 0xc93b1a, 0xf59e0b, 2700 + i * 29, false);
                const m = addMesh(g, mats.forestLeaf);
                m.position.set(p[0], p[1], p[2]);
            });

            const fl1 = addMesh(createFoliageCluster(0.85, 0.16, 0.72, 0x7c1d1d, 0xd94816, 0xfbbf24, 2991, true), mats.forestLeaf);
            fl1.position.set(-0.95, 0.06, 0.85);
            const fl2 = addMesh(createFoliageCluster(0.75, 0.14, 0.65, 0x7c1d1d, 0xd94816, 0xfbbf24, 2992, true), mats.forestLeaf);
            fl2.position.set(1.05, 0.05, -0.65);

            return grp;
        }

        // =========================================================================
        // 7C. WINTER / SNOW BIOME — 3 DISTINCT SNOW-DRAPED VERSIONS (ALL <= 1,000 TRIS)
        // =========================================================================

        // --- WINTER V1: ALPINE SNOW PINE (~782 TRIS) ---
        function buildWinterV1() {
            const grp = new THREE.Group();
            const addMesh = makeAddHelper(grp);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.0, 0.0, 0.0), new THREE.Vector3(-0.06, 2.0, 0.05),
                new THREE.Vector3(0.05, 4.2, -0.04), new THREE.Vector3(0.0, 6.8, 0.0)
            ], 0.42, 0.08, 5, 6, 1.48), mats.winterBark);

            for (let r = 0; r < 4; r++) {
                const a = (r / 4) * Math.PI * 2 + 0.4;
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(Math.cos(a) * 0.22, 0.65, Math.sin(a) * 0.22),
                    new THREE.Vector3(Math.cos(a) * 0.58, 0.24, Math.sin(a) * 0.58),
                    new THREE.Vector3(Math.cos(a) * 0.96, -0.02, Math.sin(a) * 0.96)
                ], 0.18, 0.05, 2, 4, 1.0), mats.winterBark);
            }

            const tiers = [
                { y: 2.05, rOut: 2.75, rIn: 1.72, h: 1.85, pts: 6, rot: 0.00 },
                { y: 3.15, rOut: 2.38, rIn: 1.48, h: 1.75, pts: 6, rot: 0.48 },
                { y: 4.25, rOut: 1.98, rIn: 1.24, h: 1.65, pts: 6, rot: 0.16 },
                { y: 5.30, rOut: 1.56, rIn: 0.98, h: 1.55, pts: 6, rot: 0.62 },
                { y: 6.28, rOut: 1.15, rIn: 0.72, h: 1.42, pts: 5, rot: 0.28 },
                { y: 7.18, rOut: 0.74, rIn: 0.46, h: 1.28, pts: 5, rot: 0.75 }
            ];

            tiers.forEach((t, idx) => {
                const pineMesh = addMesh(createScallopedPineTier(t.rOut, t.rIn, t.h, t.pts, 0x0d2b24, 0x1e5645, 3000 + idx * 19, false), mats.winterPine);
                pineMesh.position.y = t.y; pineMesh.rotation.y = t.rot;

                const snowMesh = addMesh(createScallopedPineTier(t.rOut * 0.97, t.rIn * 0.94, t.h * 0.78, t.pts, 0xbfdcf7, 0xffffff, 3200 + idx * 19, true), mats.winterSnow);
                snowMesh.position.y = t.y + t.h * 0.19; snowMesh.rotation.y = t.rot;

                if (idx < 3) {
                    const subPine = addMesh(createScallopedPineTier(t.rOut * 0.88, t.rIn * 0.88, t.h * 0.85, t.pts, 0x0a221c, 0x194738, 3400 + idx * 13, false), mats.winterPine);
                    subPine.position.y = t.y + 0.46; subPine.rotation.y = t.rot + Math.PI / t.pts;

                    const subSnow = addMesh(createScallopedPineTier(t.rOut * 0.85, t.rIn * 0.84, t.h * 0.68, t.pts, 0xc7e2fa, 0xffffff, 3600 + idx * 13, true), mats.winterSnow);
                    subSnow.position.y = t.y + 0.46 + t.h * 0.16; subSnow.rotation.y = t.rot + Math.PI / t.pts;
                }
            });

            const tipSnow = addMesh(createScallopedPineTier(0.38, 0.24, 0.88, 5, 0xdbeafe, 0xffffff, 3900, true), mats.winterSnow);
            tipSnow.position.y = 7.98;

            for (let ic = 0; ic < 8; ic++) {
                const a = (ic / 8) * Math.PI * 2 + 0.25;
                const tier = ic < 5 ? 0 : 1;
                const r = tier === 0 ? 2.15 : 1.75;
                const y = tier === 0 ? 0.92 : 2.10;
                const icicle = addMesh(new THREE.ConeGeometry(0.065, 0.46 + (ic % 3) * 0.12, 4), mats.winterIce);
                icicle.rotation.x = Math.PI;
                icicle.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
            }

            const baseSnow = addMesh(createFoliageCluster(1.25, 0.34, 1.25, 0xbad6f5, 0xe8f3ff, 0xffffff, 3999, true), mats.winterSnow);
            baseSnow.position.y = 0.08;
            return grp;
        }

        // --- WINTER V2: TWIN-SPIRE BOREAL FROST SPRUCE (~748 TRIS) ---
        function buildWinterV2() {
            const grp = new THREE.Group();
            const addMesh = makeAddHelper(grp);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(-0.22, 0.0, 0.0),
                new THREE.Vector3(-0.32, 2.5, 0.08),
                new THREE.Vector3(-0.14, 5.2, -0.06),
                new THREE.Vector3(0.12, 8.2, 0.05)
            ], 0.40, 0.07, 6, 5, 1.50), mats.winterBark);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(-0.22, 1.15, 0.02),
                new THREE.Vector3(0.55, 2.25, 0.25),
                new THREE.Vector3(1.15, 3.85, 0.18),
                new THREE.Vector3(1.38, 5.45, 0.12)
            ], 0.24, 0.05, 5, 4, 1.0), mats.winterBark);

            const mainTiers = [
                { x: -0.26, y: 2.35, rOut: 2.15, rIn: 1.32, h: 1.75, pts: 5, rot: 0.10 },
                { x: -0.22, y: 3.35, rOut: 1.92, rIn: 1.18, h: 1.65, pts: 5, rot: 0.65 },
                { x: -0.16, y: 4.35, rOut: 1.68, rIn: 1.02, h: 1.58, pts: 5, rot: 0.22 },
                { x: -0.08, y: 5.32, rOut: 1.42, rIn: 0.86, h: 1.48, pts: 5, rot: 0.78 },
                { x: 0.00,  y: 6.25, rOut: 1.12, rIn: 0.68, h: 1.38, pts: 5, rot: 0.35 },
                { x: 0.06,  y: 7.12, rOut: 0.82, rIn: 0.50, h: 1.25, pts: 5, rot: 0.85 },
                { x: 0.12,  y: 7.92, rOut: 0.48, rIn: 0.30, h: 1.12, pts: 5, rot: 0.15 }
            ];
            mainTiers.forEach((t, idx) => {
                const pm = addMesh(createScallopedPineTier(t.rOut, t.rIn, t.h, t.pts, 0x0b2530, 0x1b4d5c, 4000 + idx * 17, false), mats.winterPine);
                pm.position.set(t.x, t.y, 0); pm.rotation.y = t.rot;
                const sm = addMesh(createScallopedPineTier(t.rOut * 0.98, t.rIn * 0.95, t.h * 0.82, t.pts, 0xb6daf7, 0xffffff, 4200 + idx * 17, true), mats.winterSnow);
                sm.position.set(t.x, t.y + t.h * 0.19, 0); sm.rotation.y = t.rot;
            });

            const subTiers = [
                { x: 1.05, y: 3.15, z: 0.22, rOut: 1.35, rIn: 0.82, h: 1.25, rot: 0.2 },
                { x: 1.18, y: 4.02, z: 0.18, rOut: 1.08, rIn: 0.66, h: 1.15, rot: 0.7 },
                { x: 1.28, y: 4.82, z: 0.14, rOut: 0.78, rIn: 0.48, h: 1.05, rot: 0.3 },
                { x: 1.38, y: 5.52, z: 0.12, rOut: 0.44, rIn: 0.28, h: 0.92, rot: 0.8 }
            ];
            subTiers.forEach((t, idx) => {
                const pm = addMesh(createScallopedPineTier(t.rOut, t.rIn, t.h, 5, 0x0b2530, 0x1b4d5c, 4400 + idx * 19, false), mats.winterPine);
                pm.position.set(t.x, t.y, t.z); pm.rotation.y = t.rot;
                const sm = addMesh(createScallopedPineTier(t.rOut * 0.98, t.rIn * 0.94, t.h * 0.82, 5, 0xb6daf7, 0xffffff, 4600 + idx * 19, true), mats.winterSnow);
                sm.position.set(t.x, t.y + t.h * 0.19, t.z); sm.rotation.y = t.rot;
            });

            for (let ic = 0; ic < 8; ic++) {
                const a = (ic / 8) * Math.PI * 2 + 0.15;
                const r = ic < 5 ? 1.65 : 1.05;
                const y = ic < 5 ? 1.35 : 2.45;
                const icicle = addMesh(new THREE.ConeGeometry(0.06, 0.52 + (ic % 3) * 0.14, 4), mats.winterIce);
                icicle.rotation.x = Math.PI;
                icicle.position.set(-0.2 + Math.cos(a) * r, y, Math.sin(a) * r);
            }
            const baseSnow = addMesh(createFoliageCluster(1.45, 0.38, 1.32, 0xb2d4f5, 0xe8f4ff, 0xffffff, 4999, true), mats.winterSnow);
            baseSnow.position.set(0.15, 0.10, 0.05);

            return grp;
        }

        // --- WINTER V3: FROZEN SNOW-LADEN WILLOW (~820 TRIS) ---
        function buildWinterV3() {
            const grp = new THREE.Group();
            const addMesh = makeAddHelper(grp);

            addMesh(createTaperedBranchGeometry([
                new THREE.Vector3(0.0, 0.0, 0.0),
                new THREE.Vector3(-0.15, 1.35, 0.08),
                new THREE.Vector3(0.12, 2.75, -0.06),
                new THREE.Vector3(-0.02, 3.85, 0.02)
            ], 0.50, 0.26, 5, 6, 1.62), mats.winterBark);

            for (let r = 0; r < 4; r++) {
                const a = (r / 4) * Math.PI * 2 + 0.35;
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(Math.cos(a) * 0.28, 0.78, Math.sin(a) * 0.28),
                    new THREE.Vector3(Math.cos(a) * 0.78, 0.32, Math.sin(a) * 0.78),
                    new THREE.Vector3(Math.cos(a) * 1.32, -0.02, Math.sin(a) * 1.32)
                ], 0.22, 0.06, 2, 4, 1.0), mats.winterBark);
            }

            const boughs = [
                [[0.12, 2.75, -0.06], [-1.25, 3.85, 0.65],  [-2.45, 4.65, 1.15], 0.20],
                [[0.12, 2.75, -0.06], [1.35, 3.95, 0.55],   [2.55, 4.75, 0.95],  0.20],
                [[-0.02, 3.85, 0.02], [0.22, 4.95, -1.25],  [0.52, 5.75, -2.25], 0.18],
                [[-0.02, 3.85, 0.02], [-1.15, 4.75, -1.05], [-2.15, 5.35, -1.75],0.18],
                [[-0.02, 3.85, 0.02], [1.10, 4.85, -1.05],  [2.05, 5.55, -1.65], 0.17],
                [[-0.02, 3.85, 0.02], [-0.08, 5.25, 0.22],  [0.05, 6.45, 0.05],  0.17]
            ];
            boughs.forEach(([p, m, e, rad]) => {
                addMesh(createTaperedBranchGeometry([
                    new THREE.Vector3(...p), new THREE.Vector3(...m), new THREE.Vector3(...e)
                ], rad, 0.05, 3, 4, 1.0), mats.winterBark);
            });

            const snowPillows = [
                [-2.45, 4.95, 1.15, 1.38, 0.62, 1.28], [2.55, 5.05, 0.95, 1.42, 0.64, 1.30],
                [0.52, 6.02, -2.25, 1.36, 0.60, 1.25], [-2.15, 5.62, -1.75, 1.32, 0.58, 1.24],
                [2.05, 5.82, -1.65, 1.30, 0.58, 1.22], [-1.25, 4.25, 0.65, 1.18, 0.52, 1.12],
                [1.35, 4.35, 0.55, 1.20, 0.54, 1.14],  [-0.75, 5.25, 1.65, 1.28, 0.56, 1.18],
                [0.95, 5.35, 1.55, 1.26, 0.56, 1.18],  [-1.55, 5.85, -0.35, 1.45, 0.68, 1.38],
                [1.58, 5.95, -0.32, 1.48, 0.70, 1.38], [0.08, 5.92, -1.15, 1.45, 0.66, 1.35],
                [0.12, 5.85, 1.05, 1.38, 0.64, 1.28],  [-2.65, 5.35, -0.25, 1.12, 0.50, 1.08],
                [2.68, 5.45, -0.32, 1.14, 0.50, 1.10], [0.05, 6.75, 0.05, 1.65, 0.78, 1.58],
                [-0.95, 6.55, 0.52, 1.25, 0.58, 1.20], [0.98, 6.62, 0.45, 1.26, 0.58, 1.20],
                [-0.85, 6.58, -0.62, 1.22, 0.56, 1.18],[0.88, 6.64, -0.58, 1.24, 0.56, 1.18],
                [0.04, 7.35, -0.04, 1.10, 0.54, 1.05], [0.0, 0.14, 0.0, 1.55, 0.36, 1.52]
            ];
            snowPillows.forEach((p, i) => {
                const g = createFoliageCluster(p[3], p[4], p[5], 0x9ec5eb, 0xdff0ff, 0xffffff, 5100 + i * 23, true);
                const m = addMesh(g, mats.winterSnow);
                m.position.set(p[0], p[1], p[2]);
            });

            const icicleSpots = [
                [-2.2, 4.4, 1.1], [-1.5, 3.8, 0.7], [2.3, 4.5, 0.9], [1.6, 3.9, 0.6],
                [-1.9, 5.1, -1.6], [1.8, 5.3, -1.5], [0.4, 5.5, -2.1], [-0.8, 4.8, 1.6],
                [0.9, 4.9, 1.5], [-2.5, 4.9, -0.2], [2.5, 5.0, -0.3], [-1.1, 5.3, -0.9],
                [1.1, 5.4, -0.9], [0.0, 5.2, 1.1]
            ];
            icicleSpots.forEach(([ix, iy, iz], i) => {
                const ic = addMesh(new THREE.ConeGeometry(0.068, 0.58 + (i % 3) * 0.18, 4), mats.winterIce);
                ic.rotation.x = Math.PI;
                ic.position.set(ix, iy, iz);
            });

            return grp;
        }
const build = [buildDesertDeadV1,buildDesertDeadV2,buildDesertDeadV3,buildForestV1,buildForestV2,buildForestV3,buildWinterV1,buildWinterV2,buildWinterV3];
const flatMaterial = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true});
const barkTints = new Map([[desertBarkTex.map,0x9b7b56],[desertBleachedTex.map,0xa89b88],[desertCharredTex.map,0x5a4b3f],[forestBarkTex.map,0x5b412c],[forestBirchTex.map,0xd8d3c8],[winterBarkTex.map,0x3e322b]]);
const size = new THREE.Vector3(), tint = new THREE.Color();
function bake(root, level) {
 root.updateMatrixWorld(true);
 const meshes = root.children.filter(o=>o.isMesh);
 const limit = OWNER_TREE_LIMITS[level];
 let remaining = limit;
 const ranked = meshes.map((m,i)=>{
  m.geometry.computeBoundingBox();m.geometry.boundingBox.getSize(size);
  return {m,i,tri:ownerTreeTriangleCount(m.geometry),score:Math.max(size.x,size.y,size.z)*Math.max(.05,size.x*size.y+size.y*size.z+size.z*size.x)};
 });
 // If a simplified build still exceeds its cap, keep larger structural pieces first.
 // Never prune the authored near model; fail rather than silently exceeding the cap.
 const total=ranked.reduce((s,x)=>s+x.tri,0);
 if(level===0&&total>limit)throw new Error("Owner tree exceeds near triangle cap: "+total);
 const chosen = new Set();
 for(const x of total>limit ? ranked.slice().sort((a,b)=>b.score-a.score||a.i-b.i) : ranked){
  if(x.tri<=remaining){chosen.add(x.m);remaining-=x.tri;}
 }
 const groups = new Map();
 for(const m of meshes){
  if(!chosen.has(m)){m.geometry.dispose();continue;}
  const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
  g.applyMatrix4(m.matrixWorld);
  for(const key of Object.keys(g.attributes))if(!["position","normal","uv","color"].includes(key))g.deleteAttribute(key);
  if(!g.attributes.normal)g.computeVertexNormals();
  const n=g.attributes.position.count;
  if(!g.attributes.uv)g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(n*2),2));
  let material=m.material;
  if(level>0){
   tint.copy(material.color);
   if(barkTints.has(material.map))tint.setHex(barkTints.get(material.map));
   const old=material.vertexColors?g.attributes.color:null, colors=new Float32Array(n*3);
   for(let i=0;i<n;i++){colors[i*3]=tint.r*(old?old.getX(i):1);colors[i*3+1]=tint.g*(old?old.getY(i):1);colors[i*3+2]=tint.b*(old?old.getZ(i):1);}
   g.setAttribute("color",new THREE.BufferAttribute(colors,3));material=flatMaterial;
  } else if(material.vertexColors&&!g.attributes.color){
   const c=new Float32Array(n*3).fill(1);g.setAttribute("color",new THREE.BufferAttribute(c,3));
  } else if(!material.vertexColors&&g.attributes.color)g.deleteAttribute("color");
  if(!groups.has(material))groups.set(material,[]);
  groups.get(material).push(g);m.geometry.dispose();
 }
 return Array.from(groups,([material,geos])=>{
  const geo=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());
  if(!geo)throw new Error("Owner tree merge failed");
  geo.computeBoundingBox();geo.computeBoundingSphere();return {geo,material};
 });
}
return build.map((fn,i)=>{
 const levels=[0,1,2].map(level=>{detail=level;const parts=bake(fn(),level);
  const triangles=parts.reduce((s,p)=>s+ownerTreeTriangleCount(p.geo),0);
  if(!triangles||triangles>OWNER_TREE_LIMITS[level])throw new Error(OWNER_TREE_NAMES[i]+" invalid LOD "+level);
  return parts;
 });
 return {name:OWNER_TREE_NAMES[i],near:levels[0],mid:levels[1],far:levels[2]};
});
}
