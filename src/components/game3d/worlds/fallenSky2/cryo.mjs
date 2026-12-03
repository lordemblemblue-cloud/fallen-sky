// Extracted from owner-supplied environment preview; native scene factory, no demo renderer.
export function createKazehana(THREE){

        /* =========================================================================
           1. MULTI-OCTAVE 3D PERLIN / RIDGED NOISE & NON-FLAT LOW-POLY SCULPTOR
           Guarantees ZERO flat faces across snowdrifts, stairs, curved roofs & walls
           ========================================================================= */
        const PERM = new Uint8Array(512);
        (function initNoise() {
            const p = new Uint8Array(256);
            for (let i = 0; i < 256; i++) p[i] = i;
            let seed = 918273;
            for (let i = 255; i > 0; i--) {
                seed = (seed * 16807) % 2147483647;
                const j = seed % (i + 1);
                const tmp = p[i]; p[i] = p[j]; p[j] = tmp;
            }
            for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
        })();

        function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
        function lerp(a, b, t) { return a + t * (b - a); }
        function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

        function grad3(hash, x, y, z) {
            const h = hash & 15;
            const u = h < 8 ? x : y;
            const v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
            return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
        }

        function noise3D(x, y, z) {
            const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
            x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
            const u = fade(x), v = fade(y), w = fade(z);
            const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z;
            const B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
            return lerp(
                lerp(
                    lerp(grad3(PERM[AA], x, y, z), grad3(PERM[BA], x - 1, y, z), u),
                    lerp(grad3(PERM[AB], x, y - 1, z), grad3(PERM[BB], x - 1, y - 1, z), u),
                    v
                ),
                lerp(
                    lerp(grad3(PERM[AA + 1], x, y, z - 1), grad3(PERM[BA + 1], x - 1, y, z - 1), u),
                    lerp(grad3(PERM[AB + 1], x, y - 1, z - 1), grad3(PERM[BB + 1], x, y - 1, z - 1), u),
                    v
                ),
                w
            );
        }

        function fbm3D(x, y, z, octaves = 4) {
            let sum = 0, amp = 0.5, freq = 1.0;
            for (let i = 0; i < octaves; i++) {
                sum += amp * noise3D(x * freq, y * freq, z * freq);
                freq *= 2.07;
                amp *= 0.5;
            }
            return sum;
        }

        function ridged3D(x, y, z, octaves = 4) {
            let sum = 0, amp = 0.5, freq = 1.0, prev = 1.0;
            for (let i = 0; i < octaves; i++) {
                let n = 1.0 - Math.abs(noise3D(x * freq, y * freq, z * freq));
                n *= n;
                sum += n * amp * prev;
                prev = n;
                freq *= 2.12;
                amp *= 0.5;
            }
            return sum;
        }

        /**
         * Perturbs any low-poly architectural geometry so every surface catches crisp light facets
         */
        function sculptLowPoly(geom, amp = 0.2, freq = 0.45, seed = 0) {
            const pos = geom.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
                const qx = Math.round(vx * 500) / 500;
                const qy = Math.round(vy * 500) / 500;
                const qz = Math.round(vz * 500) / 500;
                const dx = fbm3D(qx * freq + seed, qy * freq, qz * freq, 3) * amp;
                const dy = (ridged3D(qx * freq, qy * freq + seed + 9.2, qz * freq, 3) - 0.35) * amp;
                const dz = fbm3D(qx * freq, qy * freq, qz * freq + seed + 21.7, 3) * amp;
                pos.setXYZ(i, vx + dx, vy + dy, vz + dz);
            }
            geom.computeVertexNormals();
            return geom;
        }

        /**
         * Creates a Curved Pagoda / Sanctuary Eave Roof with upturned corners & sculpted snow cushion
         */
        function createCurvedPagodaRoof(width, depth, height, curveLift = 1.35, mat, seed = 1) {
            const segs = 10;
            const geom = new THREE.BoxGeometry(width, 0.55, depth, segs, 2, segs);
            const pos = geom.attributes.position;
            const hw = width * 0.5, hd = depth * 0.5;

            for (let i = 0; i < pos.count; i++) {
                let vx = pos.getX(i);
                let vy = pos.getY(i);
                let vz = pos.getZ(i);

                const nx = vx / hw; // -1..1
                const nz = vz / hd; // -1..1
                const radial = Math.min(1.35, Math.hypot(nx, nz));

                // Sweeping concave pagoda slope from central ridge peak down, then flaring upward at corner eaves!
                const centralPeak = (1.0 - Math.min(1.0, (Math.abs(nx) * 0.72 + Math.abs(nz) * 0.72))) * height;
                const cornerFlare = Math.pow(radial, 3.1) * curveLift;
                const sastrugi = fbm3D(vx * 0.38 + seed, vy, vz * 0.38 - seed, 3) * 0.28;

                // Slight inward taper for upper roof vertices
                if (vy > 0) {
                    vy += centralPeak + cornerFlare + sastrugi + 0.22;
                } else {
                    vy += centralPeak * 0.72 + cornerFlare * 0.85 + sastrugi * 0.4;
                }
                pos.setXYZ(i, vx, vy, vz);
            }
            geom.computeVertexNormals();
            const mesh = new THREE.Mesh(geom, mat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            return mesh;
        }

        /**
         * Creates Battered (Tapered) Monolithic Sanctuary Pylon
         */
        function createBatteredPylon(bottomW, topW, height, depthBottom, depthTop, mat, seed = 1) {
            const geom = new THREE.BoxGeometry(1, height, 1, 4, 6, 4);
            const pos = geom.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
                const t = (vy / height) + 0.5; // 0 at base, 1 at top
                const w = lerp(bottomW, topW, t);
                const d = lerp(depthBottom, depthTop, t);
                const bevel = 1.0 - 0.08 * Math.sin(t * Math.PI);
                pos.setXYZ(i, vx * w * bevel, vy, vz * d * bevel);
            }
            sculptLowPoly(geom, 0.16, 0.5, seed);
            const mesh = new THREE.Mesh(geom, mat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            return mesh;
        }

        /* =========================================================================
           2. PURE ALPHA RENDERER & SUBSURFACE CRYSTAL LIGHTING RIG (NO SKYBOX)
           ========================================================================= */
const scene = new THREE.Scene();

        // Crisp High-Altitude Sun + Cool Glacial Bounce Lights (Makes compressed footprints pop with 3D shadows!)
        const hemiLight = new THREE.HemisphereLight(0xe4f7ff, 0x1d3b6e, 0.85);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xfffcf5, 1.42);
        sunLight.position.set(125, 195, 105);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.width = 2048;
        sunLight.shadow.mapSize.height = 2048;
        sunLight.shadow.camera.near = 20;
        sunLight.shadow.camera.far = 550;
        const sBound = 205;
        sunLight.shadow.camera.left = -sBound;
        sunLight.shadow.camera.right = sBound;
        sunLight.shadow.camera.top = sBound;
        sunLight.shadow.camera.bottom = -sBound;
        sunLight.shadow.bias = -0.0005;
        scene.add(sunLight);

        // Abyssal Subsurface Cyan & Glacial Indigo Uplights for Translucent Floating Cores
        const subsurfaceUpCyan = new THREE.DirectionalLight(0x38e8ff, 0.95);
        subsurfaceUpCyan.position.set(-30, -150, 20);
        scene.add(subsurfaceUpCyan);

        const subsurfaceIndigo = new THREE.DirectionalLight(0x6c7bff, 0.62);
        subsurfaceIndigo.position.set(95, -90, -120);
        scene.add(subsurfaceIndigo);

        /* =========================================================================
           3. TRANSLUCENT QUARTZ CRYSTAL, DEFORMABLE SNOW & SANCTUARY MATERIALS
           ========================================================================= */
        const materials = {
            glacialQuartz: new THREE.MeshPhysicalMaterial({
                color: 0x38e8ff,
                emissive: 0x0b365c,
                emissiveIntensity: 0.48,
                roughness: 0.15,
                metalness: 0.04,
                transmission: 0.64,
                transparent: true,
                opacity: 0.78,
                ior: 1.35,
                reflectivity: 0.92,
                flatShading: true,
                side: THREE.DoubleSide
            }),
            indigoCrystalCore: new THREE.MeshPhysicalMaterial({
                color: 0x6c7bff,
                emissive: 0x1d1b58,
                emissiveIntensity: 0.65,
                roughness: 0.16,
                metalness: 0.06,
                transmission: 0.56,
                transparent: true,
                opacity: 0.76,
                ior: 1.35,
                flatShading: true
            }),
            cutawayIceGlass: new THREE.MeshPhysicalMaterial({
                color: 0x8be9fd,
                emissive: 0x0e486e,
                emissiveIntensity: 0.38,
                roughness: 0.12,
                metalness: 0.05,
                transmission: 0.6,
                transparent: true,
                opacity: 0.68,
                ior: 1.35,
                flatShading: true,
                side: THREE.DoubleSide
            }),
            // Interactive Vertex-Colored Walkable Snow (Sunlit #f5faff -> Compressed #6ec4e8)
            deformableSnow: new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.58,
                metalness: 0.06,
                emissive: 0x0d233a,
                emissiveIntensity: 0.2,
                flatShading: true
            }),
            sculptedRoofSnow: new THREE.MeshStandardMaterial({
                color: 0xf5faff,
                emissive: 0x102a46,
                emissiveIntensity: 0.22,
                roughness: 0.55,
                metalness: 0.05,
                flatShading: true
            }),
            celestialStone: new THREE.MeshStandardMaterial({
                color: 0x33445e,
                emissive: 0x0a1526,
                emissiveIntensity: 0.28,
                roughness: 0.74,
                metalness: 0.16,
                flatShading: true
            }),
            paleSanctuaryStone: new THREE.MeshStandardMaterial({
                color: 0x647b99,
                emissive: 0x0f1f36,
                emissiveIntensity: 0.22,
                roughness: 0.66,
                metalness: 0.12,
                flatShading: true
            }),
            crimsonFrostTimber: new THREE.MeshStandardMaterial({
                color: 0x5c2d38,
                emissive: 0x1a080e,
                emissiveIntensity: 0.22,
                roughness: 0.78,
                metalness: 0.08,
                flatShading: true
            }),
            amberPaperLantern: new THREE.MeshStandardMaterial({
                color: 0xffd875,
                emissive: 0xff9f2e,
                emissiveIntensity: 2.0,
                roughness: 0.22,
                flatShading: true
            }),
            cryoLantern: new THREE.MeshStandardMaterial({
                color: 0x9ef8ff,
                emissive: 0x22e6ff,
                emissiveIntensity: 2.2,
                roughness: 0.16,
                flatShading: true
            }),
            haloRuneGlow: new THREE.MeshStandardMaterial({
                color: 0xb8a4ff,
                emissive: 0x7058ff,
                emissiveIntensity: 2.1,
                roughness: 0.18,
                flatShading: true
            })
        };

        const worldGroup = new THREE.Group();
        scene.add(worldGroup);

        /* =========================================================================
           4. MULTI-TIERED INTERCONNECTED ARCHIPELAGO & REAL SNOW PHYSICS ENGINE
           Includes 4 Major Exploration Districts + 3 Walkable Arched Sky-Bridges!
           ========================================================================= */
        const snowSurfaces = [];     // Deformable snow meshes (islands + walkable snow bridges!)
        const raycastSnowMeshes = [];
        const solidColliders = [];   // Cylindrical / box bumpers for pillars & monolithic walls
        let displacedVerticesTotal = 0;
        const displacedVertexSet = new Set();
        let snowDepthMultiplier = 1.25;

        const DISTRICTS = [
            {
                id: 'nexus',
                name: 'District 3: Nexus Spire & Crossroads Overlook',
                cx: 0, baseY: 16, cz: 0,
                rx: 38, rz: 36, depth: 56,
                segs: 84, seed: 3.1
            },
            {
                id: 'reliquary',
                name: 'District 1: The Sunken Reliquary (Cutaway Chambers)',
                cx: -4, baseY: 8, cz: 88,
                rx: 52, rz: 48, depth: 62,
                segs: 102, seed: 11.4
            },
            {
                id: 'town',
                name: 'District 2: Kazehana Stepped Sanctuary Town',
                cx: 92, baseY: 24, cz: -10,
                rx: 54, rz: 50, depth: 68,
                segs: 104, seed: 23.8
            },
            {
                id: 'citadel',
                name: "District 4: Sovereign's Halo Citadel & Boss Crucible",
                cx: -86, baseY: 38, cz: -78,
                rx: 62, rz: 58, depth: 84,
                segs: 114, seed: 37.9
            }
        ];

        /**
         * Procedural Continuous Undulating Snow Topography (ZERO flat areas anywhere!)
         */
        function evaluateDistrictBaseSnow(dist, wx, wz) {
            const dx = (wx - dist.cx) / dist.rx;
            const dz = (wz - dist.cz) / dist.rz;
            const r = Math.hypot(dx, dz);
            const ang = Math.atan2(dz, dx);
            const rimWarp = 0.14 * fbm3D(Math.cos(ang) * 2.3 + dist.seed, Math.sin(ang) * 2.3, dist.seed, 3);
            const effR = r + rimWarp;
            if (effR > 1.03) return null;

            // Rolling snowdrifts + wind-carved sastrugi waves + crisp ridged facets
            const dunes = fbm3D(wx * 0.03 + dist.seed, 0.6, wz * 0.03 - dist.seed, 4) * 5.8;
            const sastrugi = Math.sin(wx * 0.34 + wz * 0.21 + fbm3D(wx * 0.09, 0, wz * 0.09, 2) * 2.8) * 0.36;
            const ridges = (ridged3D(wx * 0.13 + dist.seed, 1.4, wz * 0.13, 3) - 0.44) * 1.3;
            const rimFalloff = Math.max(0.08, 1.0 - Math.pow(Math.max(0, effR), 3.6));

            let h = dist.baseY + (dunes + sastrugi + ridges) * rimFalloff;

            // District-specific exploration sculpting (all undulating, never flat!)
            if (dist.id === 'reliquary') {
                // Sunken central excavation courtyard surrounded by climbable snow-banked roof terraces!
                const exDist = Math.hypot(wx - (-4), wz - 88);
                if (exDist < 28) {
                    const bowlT = 1.0 - (exDist / 28);
                    h -= bowlT * 4.4;
                    h += Math.sin(exDist * 0.55) * 0.38;
                }
            } else if (dist.id === 'town') {
                // Curved 3-tier stepped ridge rising from West bridge arrival toward East high sanctuary!
                const localX = wx - dist.cx;
                const localZ = wz - dist.cz;
                const curvedStep = Math.tanh((localX + Math.sin(localZ * 0.05) * 12) * 0.045) * 7.5;
                // Sunken hot-spring basin at (88, -12)
                const springDist = Math.hypot(wx - 88, wz - (-12));
                const springDip = springDist < 12 ? -2.8 * Math.cos((springDist / 12) * Math.PI * 0.5) : 0;
                h += curvedStep * rimFalloff + springDip;
            } else if (dist.id === 'nexus') {
                // Saddle ridge rising toward central Spiral Obelisk mound
                const centerDist = Math.hypot(wx, wz);
                if (centerDist < 16) {
                    h += (1.0 - centerDist / 16) * 3.8;
                }
            } else if (dist.id === 'citadel') {
                // Massive Bowl-Sculpted Boss Crucible Arena at (-74, -66) + Elevated Halo Gateway Terrace at (-106, -98)
                const arenaDist = Math.hypot(wx - (-74), wz - (-66));
                if (arenaDist < 30) {
                    const normA = arenaDist / 30;
                    const crucibleBowl = -6.2 * (1.0 - normA * normA);
                    const duneWaves = Math.sin(arenaDist * 0.52 + Math.atan2(wz + 66, wx + 74) * 2.0) * 0.52;
                    h += crucibleBowl + duneWaves;
                }
                // Grand rising ceremonial ramp & citadel terrace toward NW (-108, -100)
                const gateDist = Math.hypot(wx - (-108), wz - (-100));
                if (gateDist < 32) {
                    h += (1.0 - gateDist / 32) * 10.5;
                }
            }

            return { height: h, effR };
        }

        /**
         * Builds a Floating Translucent Quartz Sky-Island + High-Density Spatial-Indexed Deformable Snow Cap
         */
        function buildFloatingDistrict(dist) {
            const group = new THREE.Group();
            worldGroup.add(group);

            const segs = dist.segs;
            const spanX = dist.rx * 2.04;
            const spanZ = dist.rz * 2.04;

            // --- 1. HIGH-DETAIL SUBDIVIDED DEFORMABLE SNOW MESH ---
            const snowGeom = new THREE.PlaneGeometry(spanX, spanZ, segs, segs);
            snowGeom.rotateX(-Math.PI / 2);

            const pos = snowGeom.attributes.position;
            const vCount = pos.count;
            const colors = new Float32Array(vCount * 3);
            const baseHeights = new Float32Array(vCount);
            const displacement = new Float32Array(vCount);
            const validMask = new Uint8Array(vCount);

            for (let i = 0; i < vCount; i++) {
                const lx = pos.getX(i), lz = pos.getZ(i);
                const wx = dist.cx + lx, wz = dist.cz + lz;
                const sample = evaluateDistrictBaseSnow(dist, wx, wz);

                if (sample && sample.effR <= 0.98) {
                    validMask[i] = 1;
                    pos.setXYZ(i, wx, sample.height, wz);
                    baseHeights[i] = sample.height;

                    // Crisp sunlit snow white (#f5faff) with subtle sastrugi facet tinting
                    const shade = fbm3D(wx * 0.22, sample.height * 0.22, wz * 0.22, 2) * 0.06;
                    colors[i * 3 + 0] = clamp(0.96 + shade, 0.88, 1.0);
                    colors[i * 3 + 1] = clamp(0.98 + shade * 0.6, 0.93, 1.0);
                    colors[i * 3 + 2] = 1.0;
                } else {
                    validMask[i] = 0;
                    const ang = Math.atan2(lz / dist.rz, lx / dist.rx);
                    const rimWarp = 0.14 * fbm3D(Math.cos(ang) * 2.3 + dist.seed, Math.sin(ang) * 2.3, dist.seed, 3);
                    const clampR = 0.965 - rimWarp;
                    const rxW = dist.cx + Math.cos(ang) * dist.rx * clampR;
                    const rzW = dist.cz + Math.sin(ang) * dist.rz * clampR;
                    const dropY = dist.baseY - 2.4 + fbm3D(rxW * 0.16, 0, rzW * 0.16, 2) * 1.6;
                    pos.setXYZ(i, rxW, dropY, rzW);
                    baseHeights[i] = dropY;
                    colors[i * 3 + 0] = 0.56;
                    colors[i * 3 + 1] = 0.86;
                    colors[i * 3 + 2] = 0.99;
                }
            }

            snowGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            snowGeom.computeVertexNormals();

            const snowMesh = new THREE.Mesh(snowGeom, materials.deformableSnow);
            snowMesh.receiveShadow = true;
            snowMesh.castShadow = true;
            group.add(snowMesh);

            snowSurfaces.push({
                type: 'grid',
                id: dist.id,
                name: dist.name,
                cx: dist.cx,
                cz: dist.cz,
                rx: dist.rx,
                rz: dist.rz,
                spanX,
                spanZ,
                segs,
                mesh: snowMesh,
                geom: snowGeom,
                baseHeights,
                displacement,
                validMask,
                dirtyNormals: false
            });
            raycastSnowMeshes.push(snowMesh);

            // --- 2. TRANSLUCENT GLACIAL-QUARTZ UNDERSIDE & HANGING CRYSTAL STALACTITES ---
            const radialSegs = 44, ringSegs = 15;
            const hullGeom = new THREE.ConeGeometry(1.0, 1.0, radialSegs, ringSegs, false);
            hullGeom.rotateX(Math.PI);
            const hPos = hullGeom.attributes.position;

            for (let i = 0; i < hPos.count; i++) {
                const vx = hPos.getX(i), vy = hPos.getY(i), vz = hPos.getZ(i);
                const tDepth = 0.5 - vy; // 0 at snow rim -> 1 at abyssal tip
                const ang = Math.atan2(vz, vx);
                const rimWarp = 0.97 - 0.14 * fbm3D(Math.cos(ang) * 2.3 + dist.seed, Math.sin(ang) * 2.3, dist.seed, 3);
                const spireNoise = ridged3D(vx * 3.6 + dist.seed, tDepth * 4.0, vz * 3.6 - dist.seed, 4);
                const rScale = Math.pow(1.0 - tDepth * 0.92, 0.7) * rimWarp * (0.82 + spireNoise * 0.35);

                const wx = dist.cx + vx * 2.0 * dist.rx * rScale;
                const wz = dist.cz + vz * 2.0 * dist.rz * rScale;
                const stalactite = tDepth > 0.14 ? Math.pow(spireNoise, 2.3) * dist.depth * 0.4 * tDepth : 0;
                const wy = (dist.baseY - 1.7) - tDepth * dist.depth - stalactite + fbm3D(wx * 0.08, tDepth * 3, wz * 0.08, 2) * 2.0;
                hPos.setXYZ(i, wx, wy, wz);
            }
            hullGeom.computeVertexNormals();
            const hullMesh = new THREE.Mesh(hullGeom, materials.glacialQuartz);
            group.add(hullMesh);

            // Inner Subsurface Luminous Crystal Heart + Point Lights (#38e8ff & #6c7bff)
            const heartGeom = sculptLowPoly(new THREE.OctahedronGeometry(dist.rx * 0.42, 2), 2.6, 0.18, dist.seed);
            heartGeom.scale(1.0, (dist.depth * 0.46) / (dist.rx * 0.42), dist.rz / dist.rx);
            const heartMesh = new THREE.Mesh(heartGeom, materials.indigoCrystalCore);
            heartMesh.position.set(dist.cx, dist.baseY - dist.depth * 0.34, dist.cz);
            group.add(heartMesh);

            const coreLightCyan = new THREE.PointLight(0x38e8ff, 1.55, dist.rx * 2.4);
            coreLightCyan.position.set(dist.cx, dist.baseY - dist.depth * 0.26, dist.cz);
            group.add(coreLightCyan);

            const coreLightIndigo = new THREE.PointLight(0x6c7bff, 1.15, dist.rx * 2.1);
            coreLightIndigo.position.set(dist.cx + dist.rx * 0.2, dist.baseY - dist.depth * 0.52, dist.cz - dist.rz * 0.2);
            group.add(coreLightIndigo);

            // Faceted Hanging Crystal Stalactites Around Perimeter
            const stalCount = Math.floor(dist.rx * 0.42);
            for (let s = 0; s < stalCount; s++) {
                const a = (s / stalCount) * Math.PI * 2 + dist.seed;
                const dFrac = 0.32 + (s % 5) * 0.14;
                const sx = dist.cx + Math.cos(a) * dist.rx * dFrac;
                const sz = dist.cz + Math.sin(a) * dist.rz * dFrac;
                const sLen = 9 + (s % 4) * 7.2;
                const sRad = 1.6 + (s % 3) * 1.15;
                const sGeom = sculptLowPoly(new THREE.ConeGeometry(sRad, sLen, 6, 3), 0.45, 0.55, s + dist.seed);
                sGeom.rotateX(Math.PI);
                const shard = new THREE.Mesh(sGeom, s % 2 === 0 ? materials.glacialQuartz : materials.indigoCrystalCore);
                shard.position.set(sx, dist.baseY - dist.depth * (0.3 + dFrac * 0.36), sz);
                shard.rotation.set(Math.cos(s * 2.1) * 0.15, 0, Math.sin(s * 3.3) * 0.15);
                group.add(shard);
            }
        }

        DISTRICTS.forEach(buildFloatingDistrict);

        /* =========================================================================
           5. WALKABLE ARCHED CRYSTAL VIADUCTS & SNOW STAIRCASE SKY-BRIDGES
           Connects ALL 4 Districts on foot with real deformable snow surfaces!
           ========================================================================= */
        function buildWalkableSnowViaduct(id, name, startVec, endVec, archHeight, width, seed) {
            const segsU = 46;
            const segsV = 10;
            const vCount = (segsU + 1) * (segsV + 1);
            const positions = new Float32Array(vCount * 3);
            const baseHeights = new Float32Array(vCount);
            const colors = new Float32Array(vCount * 3);
            const displacement = new Float32Array(vCount);
            const validMask = new Uint8Array(vCount);
            const indices = [];

            const dir = endVec.clone().sub(startVec);
            const horizDir = new THREE.Vector3(dir.x, 0, dir.z).normalize();
            const right = new THREE.Vector3(-horizDir.z, 0, horizDir.x);

            for (let iu = 0; iu <= segsU; iu++) {
                const u = iu / segsU;
                const centerPt = new THREE.Vector3().lerpVectors(startVec, endVec, u);
                // Graceful arched viaduct curve + stepped snow undulations (no flat bridge deck!)
                const archLift = Math.sin(u * Math.PI) * archHeight;
                const stepRipple = Math.sin(u * Math.PI * 18) * 0.12;

                for (let iv = 0; iv <= segsV; iv++) {
                    const idx = iu * (segsV + 1) + iv;
                    const s = (iv / segsV) * 2 - 1; // -1..1 across bridge width
                    const driftBank = Math.pow(Math.abs(s), 2.4) * 0.52; // Snow piled thicker along bridge parapets!
                    const noiseH = fbm3D(centerPt.x * 0.25 + s, u * 6 + seed, centerPt.z * 0.25, 2) * 0.22;

                    const wx = centerPt.x + right.x * (s * width * 0.5);
                    const wz = centerPt.z + right.z * (s * width * 0.5);
                    const wy = centerPt.y + archLift + stepRipple + driftBank + noiseH;

                    positions[idx * 3 + 0] = wx;
                    positions[idx * 3 + 1] = wy;
                    positions[idx * 3 + 2] = wz;
                    baseHeights[idx] = wy;
                    validMask[idx] = 1;

                    colors[idx * 3 + 0] = 0.95;
                    colors[idx * 3 + 1] = 0.98;
                    colors[idx * 3 + 2] = 1.0;
                }
            }

            for (let iu = 0; iu < segsU; iu++) {
                for (let iv = 0; iv < segsV; iv++) {
                    const a = iu * (segsV + 1) + iv;
                    const b = (iu + 1) * (segsV + 1) + iv;
                    const c = (iu + 1) * (segsV + 1) + (iv + 1);
                    const d = iu * (segsV + 1) + (iv + 1);
                    indices.push(a, b, d, b, c, d);
                }
            }

            const bridgeSnowGeom = new THREE.BufferGeometry();
            bridgeSnowGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            bridgeSnowGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            bridgeSnowGeom.setIndex(indices);
            bridgeSnowGeom.computeVertexNormals();

            const bridgeSnowMesh = new THREE.Mesh(bridgeSnowGeom, materials.deformableSnow);
            bridgeSnowMesh.castShadow = true;
            bridgeSnowMesh.receiveShadow = true;
            worldGroup.add(bridgeSnowMesh);

            snowSurfaces.push({
                type: 'viaduct',
                id,
                name,
                startVec: startVec.clone(),
                endVec: endVec.clone(),
                archHeight,
                width,
                segsU,
                segsV,
                right,
                mesh: bridgeSnowMesh,
                geom: bridgeSnowGeom,
                baseHeights,
                displacement,
                validMask,
                dirtyNormals: false
            });
            raycastSnowMeshes.push(bridgeSnowMesh);

            // Translucent Crystal Under-Arch Ribs & Sanctuary Lantern Posts along the Viaduct!
            for (let k = 1; k < 8; k++) {
                const u = k / 8;
                const pt = new THREE.Vector3().lerpVectors(startVec, endVec, u);
                pt.y += Math.sin(u * Math.PI) * archHeight;

                // Hanging translucent crystal rib beneath bridge
                const ribDepth = 4.5 + Math.sin(u * Math.PI) * 5.5;
                const rib = createBatteredPylon(width * 0.92, width * 0.45, ribDepth, 1.5, 0.8, materials.glacialQuartz, seed + k);
                rib.position.set(pt.x, pt.y - ribDepth * 0.5 - 0.2, pt.z);
                rib.rotation.y = Math.atan2(horizDir.x, horizDir.z);
                worldGroup.add(rib);

                // Stepped Stone-and-Lantern Parapet Balusters on both sides
                if (k % 2 === 1) {
                    [-1, 1].forEach(side => {
                        const px = pt.x + right.x * side * (width * 0.52);
                        const pz = pt.z + right.z * side * (width * 0.52);
                        const post = createBatteredPylon(0.85, 0.55, 2.6, 0.85, 0.55, materials.paleSanctuaryStone, seed + k * 3 + side);
                        post.position.set(px, pt.y + 1.2, pz);
                        worldGroup.add(post);

                        const orb = new THREE.Mesh(
                            sculptLowPoly(new THREE.OctahedronGeometry(0.42, 0), 0.05, 2.5, k),
                            k === 4 ? materials.amberPaperLantern : materials.cryoLantern
                        );
                        orb.position.set(px, pt.y + 2.85, pz);
                        worldGroup.add(orb);
                    });
                }
            }
        }

        /**
         * Samples highest walkable snow height across BOTH floating districts and arched sky-bridges!
         */
        function getWalkableSnowHeight(wx, wz) {
            let bestY = -Infinity;
            let bestSurface = null;

            for (let i = 0; i < snowSurfaces.length; i++) {
                const surf = snowSurfaces[i];
                if (surf.type === 'grid') {
                    const dx = (wx - surf.cx) / surf.rx;
                    const dz = (wz - surf.cz) / surf.rz;
                    if (dx * dx + dz * dz > 1.02) continue;

                    const u = ((wx - surf.cx) / surf.spanX + 0.5) * surf.segs;
                    const v = ((wz - surf.cz) / surf.spanZ + 0.5) * surf.segs;
                    const ix = clamp(Math.round(u), 0, surf.segs);
                    const iz = clamp(Math.round(v), 0, surf.segs);
                    const idx = iz * (surf.segs + 1) + ix;
                    if (!surf.validMask[idx]) continue;

                    const h = surf.baseHeights[idx] + surf.displacement[idx];
                    if (h > bestY) {
                        bestY = h;
                        bestSurface = surf;
                    }
                } else if (surf.type === 'viaduct') {
                    const abx = surf.endVec.x - surf.startVec.x;
                    const abz = surf.endVec.z - surf.startVec.z;
                    const lenSq = abx * abx + abz * abz;
                    const u = ((wx - surf.startVec.x) * abx + (wz - surf.startVec.z) * abz) / lenSq;
                    if (u < -0.02 || u > 1.02) continue;

                    const projX = surf.startVec.x + abx * u;
                    const projZ = surf.startVec.z + abz * u;
                    const latDist = (wx - projX) * surf.right.x + (wz - projZ) * surf.right.z;
                    if (Math.abs(latDist) > surf.width * 0.52) continue;

                    const iu = clamp(Math.round(u * surf.segsU), 0, surf.segsU);
                    const iv = clamp(Math.round(((latDist / (surf.width * 0.5)) + 1) * 0.5 * surf.segsV), 0, surf.segsV);
                    const idx = iu * (surf.segsV + 1) + iv;
                    const h = surf.baseHeights[idx] + surf.displacement[idx];
                    if (h > bestY) {
                        bestY = h;
                        bestSurface = surf;
                    }
                }
            }
            return { y: bestY, surface: bestSurface };
        }

        // Build the 3 Grand Walkable Arched Crystal-and-Snow Viaducts linking the entire Archipelago!
        (function connectArchipelagoBridges() {
            // Viaduct 1: South Reliquary <-> Central Nexus Spire
            const rEdge = getWalkableSnowHeight(-2, 46).y;
            const nSouth = getWalkableSnowHeight(-1, 31).y;
            buildWalkableSnowViaduct(
                'bridge_south',
                'Reliquary Pilgrim Viaduct',
                new THREE.Vector3(-2, rEdge + 0.15, 46),
                new THREE.Vector3(-1, nSouth + 0.15, 31),
                2.8, 7.6, 51
            );

            // Viaduct 2: Central Nexus Spire <-> East Kazehana Stepped Sanctuary Town
            const nEast = getWalkableSnowHeight(31, -4).y;
            const tWest = getWalkableSnowHeight(45, -8).y;
            buildWalkableSnowViaduct(
                'bridge_east',
                'Kazehana Cloud-Step Bridge',
                new THREE.Vector3(31, nEast + 0.15, -4),
                new THREE.Vector3(45, tWest + 0.15, -8),
                3.6, 7.8, 67
            );

            // Viaduct 3: Central Nexus Spire <-> NW Sovereign's Halo Citadel & Boss Crucible
            const nNW = getWalkableSnowHeight(-25, -23).y;
            const cSE = getWalkableSnowHeight(-44, -39).y;
            buildWalkableSnowViaduct(
                'bridge_nw',
                "Sovereign's Ascent Grand Stair-Viaduct",
                new THREE.Vector3(-25, nNW + 0.15, -23),
                new THREE.Vector3(-44, cSE + 0.15, -39),
                5.2, 8.6, 83
            );
        })();

        /* =========================================================================
           6. REAL VOLUME-CONSERVING SNOW PHYSICS & BOUNCING 3D SNOW CLUMPS
           - Depresses inner contact footprint/furrow (-0.28 to -0.68u)
           - Raises surrounding volume-conserving snow berms (+0.08 to +0.22u)
           - Dynamically blends vertex colors (#f5faff -> #6ec4e8) & updates normals!
           ========================================================================= */
        const snowClumps = [];
        const MAX_CLUMPS = 460;
        const clumpGroup = new THREE.Group();
        scene.add(clumpGroup);

        const clumpGeom = sculptLowPoly(new THREE.DodecahedronGeometry(0.21, 0), 0.06, 3.4, 7.7);
        const clumpMatWhite = new THREE.MeshStandardMaterial({
            color: 0xf5faff,
            emissive: 0x163858,
            emissiveIntensity: 0.25,
            roughness: 0.55,
            flatShading: true
        });
        const clumpMatIce = new THREE.MeshStandardMaterial({
            color: 0x6ec4e8,
            emissive: 0x0e4466,
            emissiveIntensity: 0.45,
            roughness: 0.3,
            flatShading: true
        });

        for (let i = 0; i < MAX_CLUMPS; i++) {
            const mesh = new THREE.Mesh(clumpGeom, i % 3 === 0 ? clumpMatIce : clumpMatWhite);
            mesh.visible = false;
            clumpGroup.add(mesh);
            snowClumps.push({
                mesh,
                active: false,
                vx: 0, vy: 0, vz: 0,
                rx: 0, ry: 0,
                life: 0, maxLife: 1,
                scale: 1,
                gravity: 19,
                bounced: false
            });
        }

        let clumpIdx = 0;
        function spawnSnowClumps(x, y, z, count = 6, power = 1.0, biasVx = 0, biasVz = 0, gravity = 19) {
            for (let c = 0; c < count; c++) {
                const p = snowClumps[clumpIdx];
                clumpIdx = (clumpIdx + 1) % MAX_CLUMPS;
                p.active = true;
                p.bounced = false;
                p.mesh.visible = true;
                p.mesh.position.set(
                    x + (Math.random() - 0.5) * 0.65,
                    y + 0.14 + Math.random() * 0.3,
                    z + (Math.random() - 0.5) * 0.65
                );
                const ang = Math.random() * Math.PI * 2;
                const spd = (1.5 + Math.random() * 3.8) * power;
                p.vx = Math.cos(ang) * spd + biasVx;
                p.vy = (2.4 + Math.random() * 4.2) * power;
                p.vz = Math.sin(ang) * spd + biasVz;
                p.rx = (Math.random() - 0.5) * 11;
                p.ry = (Math.random() - 0.5) * 11;
                p.maxLife = 0.65 + Math.random() * 0.65;
                p.life = p.maxLife;
                p.scale = (0.55 + Math.random() * 0.9) * Math.min(1.8, power * 0.75 + 0.35);
                p.gravity = gravity;
                p.mesh.scale.setScalar(p.scale);
            }
        }

        function updateSnowClumps(dt) {
            for (let i = 0; i < MAX_CLUMPS; i++) {
                const p = snowClumps[i];
                if (!p.active) continue;
                p.life -= dt;
                if (p.life <= 0) {
                    p.active = false;
                    p.mesh.visible = false;
                    continue;
                }
                p.vy -= p.gravity * dt;
                p.mesh.position.x += p.vx * dt;
                p.mesh.position.y += p.vy * dt;
                p.mesh.position.z += p.vz * dt;
                p.mesh.rotation.x += p.rx * dt;
                p.mesh.rotation.y += p.ry * dt;

                // One tactile terrain bounce for flying snow clumps!
                if (!p.bounced && p.vy < 0 && p.gravity > 10) {
                    const gh = getWalkableSnowHeight(p.mesh.position.x, p.mesh.position.z);
                    if (gh.y > -100 && p.mesh.position.y <= gh.y + 0.12) {
                        p.mesh.position.y = gh.y + 0.12;
                        p.vy = -p.vy * 0.36;
                        p.vx *= 0.55;
                        p.vz *= 0.55;
                        p.bounced = true;
                    }
                }

                const s = p.scale * clamp(p.life / p.maxLife, 0.05, 1.0);
                p.mesh.scale.setScalar(s);
            }
        }

        /**
         * Volume-Conserving Vertex Displacement Stamp (Footprints, Jump Craters & Cursor Snow Plowing)
         */
        function stampSnowPhysics(wx, wz, innerRadius = 1.35, rawDepth = 0.44, emitCount = 5, emitPower = 0.85) {
            const depth = rawDepth * snowDepthMultiplier;
            const outerRadius = innerRadius * 1.52; // Raised snow berm ring
            let hitY = null;

            for (let sIdx = 0; sIdx < snowSurfaces.length; sIdx++) {
                const surf = snowSurfaces[sIdx];
                const pos = surf.geom.attributes.position;
                const col = surf.geom.attributes.color;
                let changed = false;

                if (surf.type === 'grid') {
                    if (Math.abs(wx - surf.cx) > surf.rx + 4 || Math.abs(wz - surf.cz) > surf.rz + 4) continue;
                    const cellX = surf.spanX / surf.segs;
                    const cellZ = surf.spanZ / surf.segs;
                    const cu = ((wx - surf.cx) / surf.spanX + 0.5) * surf.segs;
                    const cv = ((wz - surf.cz) / surf.spanZ + 0.5) * surf.segs;
                    const rxCells = Math.ceil(outerRadius / cellX) + 1;
                    const rzCells = Math.ceil(outerRadius / cellZ) + 1;

                    const minX = clamp(Math.floor(cu - rxCells), 0, surf.segs);
                    const maxX = clamp(Math.ceil(cu + rxCells), 0, surf.segs);
                    const minZ = clamp(Math.floor(cv - rzCells), 0, surf.segs);
                    const maxZ = clamp(Math.ceil(cv + rzCells), 0, surf.segs);

                    for (let iz = minZ; iz <= maxZ; iz++) {
                        for (let ix = minX; ix <= maxX; ix++) {
                            const idx = iz * (surf.segs + 1) + ix;
                            if (!surf.validMask[idx]) continue;

                            const vx = pos.getX(idx), vz = pos.getZ(idx);
                            const d = Math.hypot(vx - wx, vz - wz);
                            if (d >= outerRadius) continue;

                            if (applyVertexBermAndDepression(surf, pos, col, idx, d, innerRadius, outerRadius, depth, sIdx)) {
                                changed = true;
                                hitY = pos.getY(idx);
                            }
                        }
                    }
                } else if (surf.type === 'viaduct') {
                    const abx = surf.endVec.x - surf.startVec.x;
                    const abz = surf.endVec.z - surf.startVec.z;
                    const uApprox = ((wx - surf.startVec.x) * abx + (wz - surf.startVec.z) * abz) / (abx * abx + abz * abz);
                    if (uApprox < -0.08 || uApprox > 1.08) continue;

                    const totalCount = pos.count;
                    for (let idx = 0; idx < totalCount; idx++) {
                        const vx = pos.getX(idx), vz = pos.getZ(idx);
                        const d = Math.hypot(vx - wx, vz - wz);
                        if (d >= outerRadius) continue;

                        if (applyVertexBermAndDepression(surf, pos, col, idx, d, innerRadius, outerRadius, depth, sIdx)) {
                            changed = true;
                            hitY = pos.getY(idx);
                        }
                    }
                }

                if (changed) {
                    pos.needsUpdate = true;
                    col.needsUpdate = true;
                    surf.dirtyNormals = true;
                }
            }

            if (hitY !== null && emitCount > 0) {
                spawnSnowClumps(wx, hitY, wz, emitCount, emitPower);
            }
        }

        function applyVertexBermAndDepression(surf, pos, col, idx, dist, innerR, outerR, depth, surfId) {
            const prev = surf.displacement[idx];
            let next = prev;

            if (dist < innerR) {
                // Deep smooth bowl depression (-0.28 to -0.85u)
                const t = dist / innerR;
                const targetDep = -depth * Math.cos(t * Math.PI * 0.5);
                next = Math.max(-1.25, Math.min(prev, targetDep));
            } else {
                // Volume-conserving raised snow berm ridge pushed up around the footprint/trench!
                const bermT = (dist - innerR) / (outerR - innerR);
                const bermLift = depth * 0.34 * Math.sin(bermT * Math.PI);
                if (prev > -0.06) {
                    next = Math.min(0.42, Math.max(prev, prev * 0.45 + bermLift));
                }
            }

            if (Math.abs(next - prev) > 0.006) {
                surf.displacement[idx] = next;
                pos.setY(idx, surf.baseHeights[idx] + next);

                // Dynamic shading: sunlit snow (#f5faff) -> compressed glacial cyan-blue (#6ec4e8) in depressions,
                // and crisp bright highlight (#ffffff) on raised snow berms!
                if (next < 0) {
                    const tComp = clamp(-next / 0.65, 0, 1);
                    col.setXYZ(
                        idx,
                        lerp(0.96, 0.43, tComp),
                        lerp(0.98, 0.77, tComp),
                        lerp(1.00, 0.91, tComp)
                    );
                } else {
                    const tBerm = clamp(next / 0.32, 0, 1);
                    col.setXYZ(
                        idx,
                        lerp(0.96, 1.0, tBerm),
                        lerp(0.98, 1.0, tBerm),
                        1.0
                    );
                }

                const key = surfId * 100000 + idx;
                if (!displacedVertexSet.has(key)) {
                    displacedVertexSet.add(key);
                    displacedVerticesTotal = displacedVertexSet.size;
                }
                return true;
            }
            return false;
        }

        function flushDirtySnowNormals() {
            for (let i = 0; i < snowSurfaces.length; i++) {
                if (snowSurfaces[i].dirtyNormals) {
                    snowSurfaces[i].geom.computeVertexNormals();
                    snowSurfaces[i].dirtyNormals = false;
                }
            }
        }

        function resetAllSnowSurfaces() {
            snowSurfaces.forEach(surf => {
                const pos = surf.geom.attributes.position;
                const col = surf.geom.attributes.color;
                for (let i = 0; i < pos.count; i++) {
                    if (!surf.validMask[i]) continue;
                    surf.displacement[i] = 0;
                    pos.setY(i, surf.baseHeights[i]);
                    col.setXYZ(i, 0.96, 0.98, 1.0);
                }
                pos.needsUpdate = true;
                col.needsUpdate = true;
                surf.geom.computeVertexNormals();
            });
            displacedVertexSet.clear();
            displacedVerticesTotal = 0;
        }

        /* =========================================================================
           7. REDESIGNED ARCHITECTURAL LAYOUT — ANCIENT CELESTIAL FROST-SANCTUARY
           District 1: The Sunken Reliquary (Open Cutaway Frozen Chambers & Roof Terraces)
           District 2: Kazehana Stepped Sanctuary Town (Curved Pagoda Pavilions & Bridges)
           District 3: Nexus Spire & Crossroads Overlook (Spiral Obelisk & Gazebos)
           District 4: Sovereign's Halo Citadel & Sunken Boss Crucible Arena
           ========================================================================= */

        // --- DISTRICT 1: THE SUNKEN RELIQUARY (4 Walkable Cutaway Sanctuary Chambers) ---
        function buildReliquaryCutawayChamber(cx, cz, width, depth, height, rotY, seed, hasRoofRamp) {
            const groundY = getWalkableSnowHeight(cx, cz).y;
            const chamber = new THREE.Group();
            chamber.position.set(cx, groundY - 0.25, cz);
            chamber.rotation.y = rotY;
            worldGroup.add(chamber);

            const hw = width * 0.5, hd = depth * 0.5;

            // Tapered Battered Monolithic Sanctuary Doorway Pylons (Front Wide Entrance)
            const pylonL = createBatteredPylon(2.4, 1.45, height * 1.08, 2.4, 1.5, materials.celestialStone, seed + 1);
            pylonL.position.set(-hw + 1.4, height * 0.52, hd);
            chamber.add(pylonL);

            const pylonR = createBatteredPylon(2.4, 1.45, height * 1.08, 2.4, 1.5, materials.celestialStone, seed + 2);
            pylonR.position.set(hw - 1.4, height * 0.52, hd);
            chamber.add(pylonR);

            // Sweeping Curved Sanctuary Lintel Beam spanning the Pylons
            const lintelRoof = createCurvedPagodaRoof(width * 0.92, 2.8, 1.15, 0.95, materials.crimsonFrostTimber, seed + 3);
            lintelRoof.position.set(0, height * 0.98, hd);
            chamber.add(lintelRoof);

            // Cutaway Half-Buried Back & Side Translucent Ice-and-Stone Sanctuary Walls
            const backWall = createBatteredPylon(width, width * 0.92, height * 0.86, 1.4, 0.9, materials.cutawayIceGlass, seed + 4);
            backWall.position.set(0, height * 0.4, -hd);
            chamber.add(backWall);

            const sideWallL = createBatteredPylon(1.4, 0.9, height * 0.76, depth * 0.85, depth * 0.8, materials.paleSanctuaryStone, seed + 5);
            sideWallL.position.set(-hw, height * 0.35, -0.5);
            chamber.add(sideWallL);

            // Open Colonnade Tilted Frost-Pillars along the Cutaway Side (so interior is openly visible & walkable!)
            for (let p = -1; p <= 1; p++) {
                const col = createBatteredPylon(1.05, 0.72, height * 0.88, 1.05, 0.72, materials.paleSanctuaryStone, seed + 10 + p);
                col.position.set(hw - 0.4, height * 0.42, p * (depth * 0.32));
                col.rotation.z = (p === 0 ? 0.11 : -0.06); // Ancient frost-heaved tilt!
                chamber.add(col);
            }

            // Partial Cracked Translucent Ice Skylight Canopy + Hanging Icicles
            const skylight = createCurvedPagodaRoof(width * 0.72, depth * 0.56, 1.4, 0.85, materials.cutawayIceGlass, seed + 15);
            skylight.position.set(-width * 0.12, height * 0.88, -depth * 0.16);
            chamber.add(skylight);

            for (let ic = 0; ic < 8; ic++) {
                const icGeom = sculptLowPoly(new THREE.ConeGeometry(0.26, 1.5 + (ic % 3) * 0.75, 5, 2), 0.07, 1.5, seed + ic);
                icGeom.rotateX(Math.PI);
                const icMesh = new THREE.Mesh(icGeom, materials.glacialQuartz);
                icMesh.position.set(-hw + 1.5 + ic * ((width - 3) / 7), height * 0.78, -hd + 1.1);
                chamber.add(icMesh);
            }

            // Interior Sculpted Snowdrifts & Glowing Cryo-Reliquary Lantern Shrine
            for (let d = 0; d < 4; d++) {
                const driftG = sculptLowPoly(new THREE.DodecahedronGeometry(2.2, 1), 0.45, 0.55, seed + d * 6);
                driftG.scale(1.6, 0.48, 1.15);
                const drift = new THREE.Mesh(driftG, materials.sculptedRoofSnow);
                drift.position.set((d % 2 === 0 ? -1 : 1) * (hw - 1.9), 0.3, -hd + 2.2 + d * 2.4);
                chamber.add(drift);
            }

            const shrinePed = createBatteredPylon(1.5, 0.95, 1.9, 1.5, 0.95, materials.celestialStone, seed + 25);
            shrinePed.position.set(0, 0.85, -hd * 0.25);
            chamber.add(shrinePed);

            const cryoOrb = new THREE.Mesh(
                sculptLowPoly(new THREE.OctahedronGeometry(0.72, 1), 0.14, 2.0, seed + 26),
                materials.cryoLantern
            );
            cryoOrb.position.set(0, 2.35, -hd * 0.25);
            chamber.add(cryoOrb);

            if (hasRoofRamp) {
                // Sculpted Snow-Covered Terrace Ramp leaning against exterior wall for rooftop overlook!
                const rampGeom = sculptLowPoly(new THREE.BoxGeometry(3.8, 1.1, depth * 0.95, 4, 2, 8), 0.22, 0.5, seed + 30);
                const ramp = new THREE.Mesh(rampGeom, materials.sculptedRoofSnow);
                ramp.position.set(-hw - 2.1, height * 0.38, 0);
                ramp.rotation.x = -0.46;
                chamber.add(ramp);
            }

            // Register doorway pylon bumpers only (leaving interior wide open for walking!)
            const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
            [[-hw + 1.4, hd], [hw - 1.4, hd]].forEach(local => {
                const wx = cx + local[0] * cosR + local[1] * sinR;
                const wz = cz - local[0] * sinR + local[1] * cosR;
                solidColliders.push({ x: wx, z: wz, r: 1.55 });
            });
        }

        buildReliquaryCutawayChamber(-22, 82, 15.5, 14, 7.8, 0.38, 101, true);
        buildReliquaryCutawayChamber(16, 84, 15.0, 13.5, 7.5, -0.42, 115, false);
        buildReliquaryCutawayChamber(-18, 108, 16.5, 13, 8.2, 0.18, 129, false);
        buildReliquaryCutawayChamber(14, 109, 14.5, 13, 7.6, -0.24, 143, true);

        // Central Sunken Reliquary Fractured Seal & Sanctuary Light
        const reliquaryLight = new THREE.PointLight(0x38e8ff, 1.6, 46);
        reliquaryLight.position.set(-4, getWalkableSnowHeight(-4, 92).y + 5.5, 92);
        worldGroup.add(reliquaryLight);

        // --- DISTRICT 2: KAZEHANA STEPPED SANCTUARY TOWN (7 Curved Pagoda Pavilions + Hot-Spring Plaza) ---
        function buildKazehanaSanctuaryPavilion(cx, cz, scale = 1.0, tiers = 2, rotY = 0, seed = 1) {
            const groundY = getWalkableSnowHeight(cx, cz).y;
            const pav = new THREE.Group();
            pav.position.set(cx, groundY - 0.35, cz);
            pav.rotation.y = rotY;
            worldGroup.add(pav);

            const baseW = 6.8 * scale, baseD = 6.2 * scale;

            // Deep Stepped Stone Plinth (anchors seamlessly into steep curved ridge!)
            const plinth = createBatteredPylon(baseW * 1.18, baseW * 1.04, 4.2, baseD * 1.18, baseD * 1.04, materials.celestialStone, seed);
            plinth.position.y = -1.1;
            pav.add(plinth);

            let curY = 1.0;
            for (let t = 0; t < tiers; t++) {
                const tScale = 1.0 - t * 0.24;
                const w = baseW * tScale;
                const d = baseD * tScale;
                const h = (3.4 - t * 0.45) * scale;

                // Recessed Crimson Frost-Timber Sanctuary Core
                const core = createBatteredPylon(w * 0.78, w * 0.74, h, d * 0.78, d * 0.74, materials.crimsonFrostTimber, seed + t * 7 + 1);
                core.position.y = curY + h * 0.5;
                pav.add(core);

                // Glowing Warm Amber Shoji / Ice Lattice Panels
                const shoji = new THREE.Mesh(
                    sculptLowPoly(new THREE.BoxGeometry(w * 0.81, h * 0.56, d * 0.52, 2, 2, 2), 0.04, 2.0, seed + t),
                    materials.amberPaperLantern
                );
                shoji.position.y = curY + h * 0.52;
                pav.add(shoji);

                // Perimeter Timber Veranda Colonnade Pillars
                const colOffsets = [[-w * 0.46, -d * 0.46], [w * 0.46, -d * 0.46], [-w * 0.46, d * 0.46], [w * 0.46, d * 0.46]];
                colOffsets.forEach((co, ci) => {
                    const pCol = createBatteredPylon(0.42, 0.34, h, 0.42, 0.34, materials.paleSanctuaryStone, seed + ci);
                    pCol.position.set(co[0], curY + h * 0.5, co[1]);
                    pav.add(pCol);
                });

                // Sweeping Curved Timber Eave Under-Layer + Thick Sculpted Snow Cushion Top!
                const timberEave = createCurvedPagodaRoof(w * 1.38, d * 1.38, 1.15 * scale, 1.15 * scale, materials.crimsonFrostTimber, seed + t * 11 + 3);
                timberEave.position.y = curY + h + 0.1;
                pav.add(timberEave);

                const snowRoof = createCurvedPagodaRoof(w * 1.32, d * 1.32, 1.35 * scale, 1.05 * scale, materials.sculptedRoofSnow, seed + t * 11 + 5);
                snowRoof.position.y = curY + h + 0.48;
                pav.add(snowRoof);

                // Hanging Warm Paper-and-Ice Lanterns under upturned corner eaves
                if (t === 0) {
                    [[-w * 0.62, d * 0.62], [w * 0.62, d * 0.62]].forEach((lPos, li) => {
                        const lantern = new THREE.Mesh(
                            sculptLowPoly(new THREE.CylinderGeometry(0.32, 0.26, 0.68, 6, 1), 0.04, 3.0, seed + li),
                            materials.amberPaperLantern
                        );
                        lantern.position.set(lPos[0], curY + h - 0.15, lPos[1]);
                        pav.add(lantern);
                    });
                }

                curY += h + 1.15 * scale;
            }

            // Spire Finial Crystal atop top pagoda roof
            const finial = new THREE.Mesh(
                sculptLowPoly(new THREE.ConeGeometry(0.42 * scale, 2.4 * scale, 6, 2), 0.08, 2.0, seed + 40),
                materials.glacialQuartz
            );
            finial.position.y = curY + 1.1 * scale;
            pav.add(finial);

            solidColliders.push({ x: cx, z: cz, r: baseW * 0.56 });
        }

        const kazehanaPavilions = [
            [68, -26, 1.02, 2, 0.48],
            [86, -34, 1.16, 3, -0.15],
            [108, -26, 1.08, 2, -0.72],
            [118, -6, 1.24, 3, -1.45],  // Grand High-Ridge Sanctuary Hall
            [106, 16, 1.04, 2, -2.25],
            [82, 18, 1.10, 2, 2.45],
            [64, 10, 0.94, 1, 1.65]
        ];
        kazehanaPavilions.forEach((p, i) => buildKazehanaSanctuaryPavilion(p[0], p[1], p[2], p[3], p[4], 200 + i * 17));

        // Sunken Frozen Hot-Spring Plaza & Sanctuary Torii-Monolith Gate at (88, -12)
        (function buildKazehanaPlaza() {
            const px = 88, pz = -12;
            const py = getWalkableSnowHeight(px, pz).y;

            // Luminous Translucent Frozen Mineral Spring Pool
            const springGeom = sculptLowPoly(new THREE.CylinderGeometry(7.2, 6.2, 0.8, 16, 2), 0.18, 0.65, 290);
            const springPool = new THREE.Mesh(springGeom, materials.glacialQuartz);
            springPool.position.set(px, py + 0.25, pz);
            worldGroup.add(springPool);

            // Stepped Sanctuary Gate Framing the Town Entrance from the Cloud-Step Bridge
            const gx = 56, gz = -8;
            const gy = getWalkableSnowHeight(gx, gz).y;
            const gateGroup = new THREE.Group();
            gateGroup.position.set(gx, gy - 0.2, gz);
            gateGroup.rotation.y = Math.PI * 0.48;
            worldGroup.add(gateGroup);

            const pL = createBatteredPylon(1.5, 1.0, 10.5, 1.5, 1.0, materials.crimsonFrostTimber, 292);
            pL.position.set(-4.6, 5.0, 0);
            gateGroup.add(pL);

            const pR = createBatteredPylon(1.5, 1.0, 10.5, 1.5, 1.0, materials.crimsonFrostTimber, 293);
            pR.position.set(4.6, 5.0, 0);
            gateGroup.add(pR);

            const topBeam = createCurvedPagodaRoof(13.8, 2.8, 1.2, 1.45, materials.sculptedRoofSnow, 294);
            topBeam.position.set(0, 10.4, 0);
            gateGroup.add(topBeam);

            const townAmberLight = new THREE.PointLight(0xffaa44, 2.0, 62);
            townAmberLight.position.set(px, py + 9.0, pz);
            worldGroup.add(townAmberLight);
        })();

        // --- DISTRICT 3: NEXUS SPIRE & CROSSROADS OVERLOOK (Central Exploration Hub) ---
        let nexusSpiralShards = [];
        (function buildNexusSpireHub() {
            const ny = getWalkableSnowHeight(0, 0).y;
            const nexusGroup = new THREE.Group();
            nexusGroup.position.set(0, ny - 0.3, 0);
            worldGroup.add(nexusGroup);

            // Tiered Octagonal Stepped Sanctuary Pedestal
            const basePlinth = createBatteredPylon(8.2, 5.6, 4.2, 8.2, 5.6, materials.celestialStone, 310);
            basePlinth.position.y = 1.8;
            nexusGroup.add(basePlinth);

            // Towering 26m Spiral Translucent Crystal Obelisk
            const obeliskGeom = new THREE.ConeGeometry(2.8, 24, 7, 14);
            const oPos = obeliskGeom.attributes.position;
            for (let i = 0; i < oPos.count; i++) {
                const vx = oPos.getX(i), vy = oPos.getY(i), vz = oPos.getZ(i);
                const twist = ((vy + 12) / 24) * Math.PI * 1.65;
                const cosT = Math.cos(twist), sinT = Math.sin(twist);
                oPos.setXYZ(i, vx * cosT - vz * sinT, vy, vx * sinT + vz * cosT);
            }
            sculptLowPoly(obeliskGeom, 0.18, 0.6, 312);
            const obelisk = new THREE.Mesh(obeliskGeom, materials.glacialQuartz);
            obelisk.position.y = 15.2;
            obelisk.castShadow = true;
            nexusGroup.add(obelisk);

            // Orbiting Fractured Halo Shards around Nexus Obelisk
            for (let s = 0; s < 6; s++) {
                const shard = new THREE.Mesh(
                    sculptLowPoly(new THREE.OctahedronGeometry(0.95, 0), 0.15, 2.0, 320 + s),
                    s % 2 === 0 ? materials.cryoLantern : materials.indigoCrystalCore
                );
                nexusGroup.add(shard);
                nexusSpiralShards.push({ mesh: shard, idx: s });
            }

            solidColliders.push({ x: 0, z: 0, r: 4.4 });

            // Twin Curved-Roof Observation Gazebos flanking the Crossroads Overlook
            [[-18, 12], [18, -18]].forEach((gzPos, gi) => {
                buildKazehanaSanctuaryPavilion(gzPos[0], gzPos[1], 0.72, 1, gi * 1.2, 340 + gi * 9);
            });
        })();

        // --- DISTRICT 4: SOVEREIGN'S HALO CITADEL & SUNKEN BOSS CRUCIBLE ARENA ---
        let sovereignHaloGroup = null;
        let crucibleRuneGroup = null;

        (function buildSovereignsHaloCitadel() {
            // 1. Monumental Twin-Pylon Tiered Pagoda Gateway on the NW High Terrace (-108, -100)
            const gx = -108, gz = -100;
            const gy = getWalkableSnowHeight(gx, gz).y;
            const citadel = new THREE.Group();
            citadel.position.set(gx, gy - 0.8, gz);
            citadel.rotation.y = Math.PI * 0.24; // Directly commands the Sunken Boss Crucible Arena!
            worldGroup.add(citadel);

            // Monumental Battered Twin Sanctuary Pylons (24m tall!)
            const pylonLeft = createBatteredPylon(6.8, 3.8, 23, 6.2, 3.6, materials.celestialStone, 401);
            pylonLeft.position.set(-9.5, 11.0, 0);
            citadel.add(pylonLeft);

            const pylonRight = createBatteredPylon(6.8, 3.8, 23, 6.2, 3.6, materials.celestialStone, 402);
            pylonRight.position.set(9.5, 11.0, 0);
            citadel.add(pylonRight);

            // Multi-Layered Sweeping Curved Sanctuary Roofs Spanning the Twin Pylons
            for (let tier = 0; tier < 3; tier++) {
                const spanW = 30 - tier * 5.2;
                const spanD = 11.5 - tier * 1.8;
                const tierY = 14.5 + tier * 5.2;

                const eaveUnder = createCurvedPagodaRoof(spanW, spanD, 1.8, 2.1, materials.crimsonFrostTimber, 410 + tier);
                eaveUnder.position.set(0, tierY, 0);
                citadel.add(eaveUnder);

                const eaveSnow = createCurvedPagodaRoof(spanW * 0.96, spanD * 0.96, 2.0, 1.9, materials.sculptedRoofSnow, 420 + tier);
                eaveSnow.position.set(0, tierY + 0.65, 0);
                citadel.add(eaveSnow);

                if (tier < 2) {
                    const midHall = createBatteredPylon(spanW * 0.58, spanW * 0.52, 4.8, spanD * 0.58, spanD * 0.52, materials.paleSanctuaryStone, 430 + tier);
                    midHall.position.set(0, tierY + 2.8, 0);
                    citadel.add(midHall);
                }
            }

            // Shattered Spinning Translucent Crystal Halo Hovering Overhead!
            sovereignHaloGroup = new THREE.Group();
            sovereignHaloGroup.position.set(0, 34.0, 2.0);
            sovereignHaloGroup.rotation.x = 0.35;
            citadel.add(sovereignHaloGroup);

            const haloSegments = 14;
            for (let h = 0; h < haloSegments; h++) {
                if (h === 3 || h === 10) continue; // Dramatic shattered gaps!
                const ha = (h / haloSegments) * Math.PI * 2;
                const hShard = new THREE.Mesh(
                    sculptLowPoly(new THREE.BoxGeometry(3.4, 1.3, 1.9, 3, 2, 2), 0.24, 1.1, 440 + h),
                    h % 3 === 0 ? materials.haloRuneGlow : materials.glacialQuartz
                );
                hShard.position.set(Math.cos(ha) * 13.5, Math.sin(h * 2.1) * 0.45, Math.sin(ha) * 13.5);
                hShard.rotation.y = -ha;
                sovereignHaloGroup.add(hShard);
            }

            solidColliders.push({ x: gx - 6.8, z: gz + 6.5, r: 4.2 });
            solidColliders.push({ x: gx + 6.8, z: gz - 6.5, r: 4.2 });

            // 2. Sunken Bowl-Sculpted BOSS CRUCIBLE ARENA (-74, -66)
            const ax = -74, az = -66;
            const ay = getWalkableSnowHeight(ax, az).y;

            // Perimeter Tilted Frost-Monoliths & Broken Colonnade Ruins framing the Boss Crucible
            const ringCount = 12;
            for (let m = 0; m < ringCount; m++) {
                const ang = (m / ringCount) * Math.PI * 2;
                // Leave grand ceremonial stairway & SE bridge axis clear for exploration!
                if (Math.abs(ang - (-2.35)) < 0.38 || Math.abs(ang - 0.78) < 0.38) continue;

                const mx = ax + Math.cos(ang) * 26.5;
                const mz = az + Math.sin(ang) * 26.5;
                const my = getWalkableSnowHeight(mx, mz).y;
                const mH = 10.5 + (m % 3) * 4.2;

                const mono = createBatteredPylon(2.6, 1.1, mH, 2.2, 0.95, m % 2 === 0 ? materials.glacialQuartz : materials.celestialStone, 460 + m);
                mono.position.set(mx, my + mH * 0.44, mz);
                mono.lookAt(ax, my + mH * 0.75, az);
                mono.rotateX(Math.PI * 0.43);
                worldGroup.add(mono);

                solidColliders.push({ x: mx, z: mz, r: 1.8 });
            }

            // Subsurface Glowing Rune Seal Beneath Translucent Ice in Center of Boss Crucible
            crucibleRuneGroup = new THREE.Group();
            crucibleRuneGroup.position.set(ax, ay + 0.18, az);
            worldGroup.add(crucibleRuneGroup);

            const iceCapSeal = new THREE.Mesh(
                sculptLowPoly(new THREE.CylinderGeometry(8.5, 9.2, 0.55, 12, 2), 0.12, 0.8, 485),
                materials.cutawayIceGlass
            );
            crucibleRuneGroup.add(iceCapSeal);

            for (let r = 0; r < 8; r++) {
                const ra = (r / 8) * Math.PI * 2;
                const rune = new THREE.Mesh(
                    sculptLowPoly(new THREE.OctahedronGeometry(1.35, 0), 0.15, 1.5, 490 + r),
                    r % 2 === 0 ? materials.haloRuneGlow : materials.cryoLantern
                );
                rune.scale.set(1.9, 0.25, 0.55);
                rune.position.set(Math.cos(ra) * 5.8, -0.05, Math.sin(ra) * 5.8);
                rune.rotation.y = -ra;
                crucibleRuneGroup.add(rune);
            }

            const crucibleLight = new THREE.PointLight(0x7058ff, 2.3, 55);
            crucibleLight.position.set(ax, ay + 6.5, az);
            worldGroup.add(crucibleLight);
        })();

        /* =========================================================================
           8. SLOW WIND PHYSICS ON SCULPTED FROST-PINES & TWISTED SNOW-BONSAI TREES
           ========================================================================= */
        const windUniforms = {
            uTime: { value: 0 },
            uWindStrength: { value: 1.0 }
        };

        function makeWindMaterial(colorHex, emissiveHex, rough) {
            const mat = new THREE.MeshStandardMaterial({
                color: colorHex,
                emissive: emissiveHex,
                emissiveIntensity: 0.22,
                roughness: rough,
                metalness: 0.04,
                flatShading: true
            });
            mat.onBeforeCompile = (shader) => {
                shader.uniforms.uTime = windUniforms.uTime;
                shader.uniforms.uWindStrength = windUniforms.uWindStrength;
                shader.vertexShader = `
                    uniform float uTime;
                    uniform float uWindStrength;
                ` + shader.vertexShader;
                shader.vertexShader = shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    `
                    #include <begin_vertex>
                    vec4 wOrigin = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                    float hWeight = pow(max(0.0, transformed.y) / 9.0, 1.6);
                    float phase = uTime * 0.95 + wOrigin.x * 0.042 + wOrigin.z * 0.036;
                    float slowSwayX = (sin(phase) * 0.72 + sin(phase * 1.9 + 1.4) * 0.26) * uWindStrength;
                    float slowSwayZ = (cos(phase * 0.82 + wOrigin.z * 0.04) * 0.42) * uWindStrength;
                    float branchBob = sin(uTime * 2.1 + transformed.x * 1.5 + wOrigin.x) * 0.08 * hWeight * uWindStrength;
                    transformed.x += slowSwayX * hWeight * 1.3;
                    transformed.z += slowSwayZ * hWeight * 1.05;
                    transformed.y += branchBob - abs(slowSwayX) * hWeight * 0.12;
                    `
                );
            };
            return mat;
        }

        const barkWindMat = makeWindMaterial(0x413035, 0x0c070b, 0.88);
        const foliageWindMat = makeWindMaterial(0x1d5b6e, 0x072330, 0.66);
        const snowCushionWindMat = makeWindMaterial(0xf2f9ff, 0x112f4c, 0.52);

        const ambientSnowMotes = [];

        function plantSanctuaryTree(wx, wz, scale = 1.0, isBonsai = false, seed = 1) {
            const gh = getWalkableSnowHeight(wx, wz);
            if (gh.y < -100) return;

            // Keep trees clear of buildings, bridges, and Boss Crucible bowl
            for (let i = 0; i < solidColliders.length; i++) {
                if (Math.hypot(wx - solidColliders[i].x, wz - solidColliders[i].z) < solidColliders[i].r + 3.0) return;
            }
            if (Math.hypot(wx - (-74), wz - (-66)) < 25) return;

            const tree = new THREE.Group();
            tree.position.set(wx, gh.y - 0.25, wz);
            tree.rotation.y = (seed * 2.7) % (Math.PI * 2);
            tree.scale.setScalar(scale);
            worldGroup.add(tree);

            if (isBonsai) {
                // Wind-Twisted Sanctuary Snow-Bonsai with Sculpted Cloud-Pad Snow Cushions!
                const trunkG = new THREE.CylinderGeometry(0.24, 0.58, 4.2, 6, 6);
                const tPos = trunkG.attributes.position;
                for (let i = 0; i < tPos.count; i++) {
                    const vy = tPos.getY(i) + 2.1;
                    const curveX = Math.sin(vy * 0.85) * 0.85;
                    tPos.setXYZ(i, tPos.getX(i) + curveX, vy, tPos.getZ(i) + Math.cos(vy * 0.6) * 0.35);
                }
                sculptLowPoly(trunkG, 0.08, 1.8, seed);
                const trunk = new THREE.Mesh(trunkG, barkWindMat);
                trunk.castShadow = true;
                tree.add(trunk);

                const padOffsets = [[0.9, 3.2, 0.2, 2.1], [-0.6, 3.9, -0.4, 1.75], [0.4, 4.7, 0.3, 1.6]];
                padOffsets.forEach((po, pi) => {
                    const padG = sculptLowPoly(new THREE.DodecahedronGeometry(po[3], 1), 0.22, 1.2, seed + pi * 5);
                    padG.scale(1.35, 0.42, 1.15);
                    padG.translate(po[0], po[1], po[2]);
                    const pad = new THREE.Mesh(padG, foliageWindMat);
                    pad.castShadow = true;
                    tree.add(pad);

                    const snowG = sculptLowPoly(new THREE.DodecahedronGeometry(po[3] * 0.95, 1), 0.2, 1.4, seed + pi * 9);
                    snowG.scale(1.3, 0.36, 1.1);
                    snowG.translate(po[0], po[1] + 0.34, po[2]);
                    const snowPad = new THREE.Mesh(snowG, snowCushionWindMat);
                    snowPad.castShadow = true;
                    tree.add(snowPad);
                });
            } else {
                // Tall Tiered Frost-Pine with Heavy Faceted Snow Cushions
                const trunkG = sculptLowPoly(new THREE.CylinderGeometry(0.22, 0.54, 3.6, 6, 4), 0.08, 1.5, seed);
                trunkG.translate(0, 1.8, 0);
                const trunk = new THREE.Mesh(trunkG, barkWindMat);
                trunk.castShadow = true;
                tree.add(trunk);

                for (let t = 0; t < 4; t++) {
                    const r = 2.6 - t * 0.46;
                    const h = 2.65 - t * 0.22;
                    const y = 2.3 + t * 1.65;

                    const boughG = sculptLowPoly(new THREE.ConeGeometry(r, h, 7, 3), 0.22, 1.1, seed + t * 4);
                    boughG.translate(0, y + h * 0.5, 0);
                    const bough = new THREE.Mesh(boughG, foliageWindMat);
                    bough.castShadow = true;
                    bough.receiveShadow = true;
                    tree.add(bough);

                    const capG = sculptLowPoly(new THREE.ConeGeometry(r * 0.94, h * 0.65, 7, 2), 0.2, 1.3, seed + t * 7 + 2);
                    capG.translate(0, y + h * 0.64, 0);
                    const cap = new THREE.Mesh(capG, snowCushionWindMat);
                    cap.castShadow = true;
                    tree.add(cap);
                }
            }
        }

        (function populateSanctuaryGroves() {
            let s = 1;
            DISTRICTS.forEach(dist => {
                const total = dist.id === 'nexus' ? 16 : 28;
                for (let i = 0; i < total; i++) {
                    const a = (i / total) * Math.PI * 2 + fbm3D(i, dist.seed, 0, 2);
                    const rad = (0.36 + ((i * 37) % 54) / 100) * 0.88;
                    const tx = dist.cx + Math.cos(a) * dist.rx * rad;
                    const tz = dist.cz + Math.sin(a) * dist.rz * rad;
                    const isBonsai = (dist.id === 'town' || dist.id === 'nexus') ? (i % 2 === 0) : (i % 4 === 0);
                    plantSanctuaryTree(tx, tz, 0.82 + ((i * 19) % 42) / 100, isBonsai, s++);
                }
            });

            // Ambient drifting wind-blown snow crystals floating across the archipelago
            const moteGeom = new THREE.OctahedronGeometry(0.14, 0);
            const moteMat = new THREE.MeshBasicMaterial({ color: 0xdff8ff, transparent: true, opacity: 0.72 });
            for (let m = 0; m < 160; m++) {
                const mote = new THREE.Mesh(moteGeom, moteMat);
                mote.position.set(
                    (Math.random() - 0.5) * 260,
                    Math.random() * 68 - 8,
                    (Math.random() - 0.5) * 260
                );
                scene.add(mote);
                ambientSnowMotes.push({
                    mesh: mote,
                    driftSeed: Math.random() * 100,
                    fallSpeed: 0.9 + Math.random() * 1.4
                });
            }
        })();

        /* =========================================================================
           9. SONIC-STYLE KINETIC SLIDE & DOUBLE 360° LOOP-DE-LOOP COASTER NETWORK
           - Track A (Grand Sky-Loop Odyssey): Nexus/Reliquary -> Plunge Under Crystal Stalactites
             -> 360° Loop #1 -> Monolithic Stone Archway near Kazehana -> Spiral Upward Boost
             -> High-Altitude 360° Loop #2 -> Sovereign's Halo Citadel!
           - Track B (Citadel Abyssal Return Slide): Citadel Overlook -> Boss Crucible Rim
             -> Corkscrew S-Bend & Upward Boost -> Sunken Reliquary!
           ========================================================================= */
        const coasterTracks = [];

        function append360VerticalLoop(pts, center, forwardDir, radius, rightShift = 6.2, steps = 24) {
            const fwd = forwardDir.clone().normalize();
            const up = new THREE.Vector3(0, 1, 0);
            const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
            for (let i = 0; i <= steps; i++) {
                const theta = (i / steps) * Math.PI * 2;
                const along = Math.sin(theta) * radius;
                const vert = (1.0 - Math.cos(theta)) * radius;
                const lat = ((i / steps) - 0.5) * rightShift;
                pts.push(
                    center.clone()
                        .addScaledVector(fwd, along)
                        .addScaledVector(up, vert)
                        .addScaledVector(right, lat)
                );
            }
        }

        function buildKineticCoasterTrack(id, name, controlPts, loopWindows) {
            const curve = new THREE.CatmullRomCurve3(controlPts, false, 'catmullrom', 0.32);
            const totalLength = curve.getLength();
            const segs = Math.floor(totalLength * 1.45);
            const cols = 8;

            // Parallel-transport orientation frames (zero twist flip at 360° vertical loop apex!)
            const frames = [];
            let prevUp = new THREE.Vector3(0, 1, 0);
            const initTan = curve.getTangentAt(0).normalize();
            let prevRight = new THREE.Vector3().crossVectors(initTan, prevUp).normalize();
            prevUp.crossVectors(prevRight, initTan).normalize();

            for (let i = 0; i <= segs; i++) {
                const u = i / segs;
                const p = curve.getPointAt(u);
                const tan = curve.getTangentAt(u).normalize();

                const right = prevRight.clone().addScaledVector(tan, -prevRight.dot(tan));
                if (right.lengthSq() < 1e-5) right.crossVectors(tan, prevUp);
                right.normalize();
                const up = new THREE.Vector3().crossVectors(right, tan).normalize();

                let inLoop = false;
                for (let w = 0; w < loopWindows.length; w++) {
                    if (u >= loopWindows[w][0] && u <= loopWindows[w][1]) {
                        inLoop = true;
                        break;
                    }
                }
                if (!inLoop && Math.abs(tan.y) < 0.85 && up.y > 0.25) {
                    const worldRight = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
                    right.lerp(worldRight, 0.14).normalize();
                    up.crossVectors(right, tan).normalize();
                }

                prevRight.copy(right);
                prevUp.copy(up);
                frames.push({ u, p, tan, right: right.clone(), up: up.clone(), inLoop });
            }

            // U-Shaped Translucent Ice & Deformable Snow-Lined Trough Geometry
            const vCount = (segs + 1) * (cols + 1);
            const positions = new Float32Array(vCount * 3);
            const basePositions = new Float32Array(vCount * 3);
            const colors = new Float32Array(vCount * 3);
            const troughCarve = new Float32Array(vCount);
            const indices = [];

            const halfW = 2.75, wallH = 1.4;
            for (let i = 0; i <= segs; i++) {
                const f = frames[i];
                for (let j = 0; j <= cols; j++) {
                    const idx = i * (cols + 1) + j;
                    const s = (j / cols) * 2 - 1;
                    const uLift = Math.pow(Math.abs(s), 2.2) * wallH;
                    const facet = fbm3D(f.p.x * 0.3 + s * 2, f.p.y * 0.3, f.p.z * 0.3, 2) * 0.13;

                    const vx = f.p.x + f.right.x * (s * halfW) + f.up.x * (uLift + facet);
                    const vy = f.p.y + f.right.y * (s * halfW) + f.up.y * (uLift + facet);
                    const vz = f.p.z + f.right.z * (s * halfW) + f.up.z * (uLift + facet);

                    positions[idx * 3 + 0] = vx;
                    positions[idx * 3 + 1] = vy;
                    positions[idx * 3 + 2] = vz;
                    basePositions[idx * 3 + 0] = vx;
                    basePositions[idx * 3 + 1] = vy;
                    basePositions[idx * 3 + 2] = vz;

                    const edge = Math.abs(s);
                    colors[idx * 3 + 0] = lerp(0.95, 0.24, edge);
                    colors[idx * 3 + 1] = lerp(0.98, 0.88, edge);
                    colors[idx * 3 + 2] = 1.0;
                }
            }

            for (let i = 0; i < segs; i++) {
                for (let j = 0; j < cols; j++) {
                    const a = i * (cols + 1) + j;
                    const b = (i + 1) * (cols + 1) + j;
                    const c = (i + 1) * (cols + 1) + (j + 1);
                    const d = i * (cols + 1) + (j + 1);
                    indices.push(a, b, d, b, c, d);
                }
            }

            const troughGeom = new THREE.BufferGeometry();
            troughGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            troughGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            troughGeom.setIndex(indices);
            troughGeom.computeVertexNormals();

            const troughMat = new THREE.MeshPhysicalMaterial({
                vertexColors: true,
                emissive: 0x0b3a58,
                emissiveIntensity: 0.42,
                roughness: 0.2,
                metalness: 0.06,
                transmission: 0.44,
                transparent: true,
                opacity: 0.85,
                flatShading: true,
                side: THREE.DoubleSide
            });

            const troughMesh = new THREE.Mesh(troughGeom, troughMat);
            troughMesh.castShadow = true;
            troughMesh.receiveShadow = true;
            worldGroup.add(troughMesh);

            // Glowing Anti-Gravity Booster Chevrons along climbs & loops
            const chevMat = new THREE.MeshBasicMaterial({ color: 0x4ef8ff, side: THREE.DoubleSide });
            for (let i = 6; i < segs - 5; i += 10) {
                const f = frames[i];
                if (f.tan.y > 0.14 || f.inLoop || i % 20 === 0) {
                    const cg = new THREE.Group();
                    cg.position.copy(f.p).addScaledVector(f.up, 0.3);
                    cg.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.right, f.up, f.tan));

                    const bL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.28), chevMat);
                    bL.position.set(-0.42, 0, 0); bL.rotation.y = 0.52;
                    const bR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.28), chevMat);
                    bR.position.set(0.42, 0, 0); bR.rotation.y = -0.52;
                    cg.add(bL, bR);
                    worldGroup.add(cg);
                }
            }

            // Kinetic Slide Launch Gate (Stepped Sanctuary Portal + Glowing Launch Pad!)
            const startF = frames[0];
            const launchGate = new THREE.Group();
            launchGate.position.copy(startF.p);
            launchGate.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(startF.right, startF.up, startF.tan));
            worldGroup.add(launchGate);

            const gL = createBatteredPylon(1.2, 0.8, 6.2, 1.2, 0.8, materials.celestialStone, 501);
            gL.position.set(-3.1, 2.8, 0);
            const gR = createBatteredPylon(1.2, 0.8, 6.2, 1.2, 0.8, materials.celestialStone, 502);
            gR.position.set(3.1, 2.8, 0);
            const gRoof = createCurvedPagodaRoof(8.8, 2.4, 0.95, 1.1, materials.crimsonFrostTimber, 503);
            gRoof.position.set(0, 6.1, 0);
            const launchPadRing = new THREE.Mesh(
                sculptLowPoly(new THREE.TorusGeometry(2.3, 0.26, 6, 14), 0.06, 2.0, 504),
                materials.cryoLantern
            );
            launchPadRing.rotation.x = Math.PI * 0.5;
            launchPadRing.position.set(0, 0.35, 0);
            launchGate.add(gL, gR, gRoof, launchPadRing);

            const track = {
                id,
                name,
                curve,
                totalLength,
                segs,
                cols,
                frames,
                troughGeom,
                basePositions,
                troughCarve
            };
            coasterTracks.push(track);
            return track;
        }

        (function assembleCoasterTracks() {
            // TRACK A: GRAND SKY-LOOP ODYSSEY
            const startAY = getWalkableSnowHeight(15, 22).y + 0.55;
            const endAY = getWalkableSnowHeight(-42, -52).y + 0.7;

            const ptsA = [
                new THREE.Vector3(15, startAY, 22),       // Launch Gate on Nexus South-East Overlook!
                new THREE.Vector3(24, 4, 38),             // Steep dive off Nexus cliff!
                new THREE.Vector3(16, -24, 54),           // Plunges right beneath glowing crystal stalactites!
                new THREE.Vector3(34, -18, 44)
            ];

            // FULL 360° VERTICAL LOOP-DE-LOOP #1 (Radius 17.5m = 35m tall!)
            append360VerticalLoop(
                ptsA,
                new THREE.Vector3(48, -14, 30),
                new THREE.Vector3(0.68, 0, -0.73),
                17.5,
                6.4,
                24
            );

            // Threads right through a Monolithic Stone Archway at (64, 16, 12) near Kazehana Town!
            ptsA.push(
                new THREE.Vector3(58, 4, 20),
                new THREE.Vector3(64, 18, 12),            // Monolithic Stone Archway Thread!
                new THREE.Vector3(78, 30, -2),            // Upward anti-gravity spiral boost past Town!
                new THREE.Vector3(72, 26, -34),
                new THREE.Vector3(44, 12, -52),
                new THREE.Vector3(18, 14, -58)
            );

            // HIGH-ALTITUDE FULL 360° VERTICAL LOOP-DE-LOOP #2 (Radius 19m = 38m tall!)
            append360VerticalLoop(
                ptsA,
                new THREE.Vector3(0, 14, -62),
                new THREE.Vector3(-0.94, 0, -0.34),
                19.0,
                6.8,
                24
            );

            ptsA.push(
                new THREE.Vector3(-22, 24, -64),
                new THREE.Vector3(-34, 36, -58),          // Final upward booster climb!
                new THREE.Vector3(-42, endAY, -52)        // Lands cleanly on Sovereign's Halo Citadel overlook!
            );

            buildKineticCoasterTrack('trackA', 'Grand Sky-Loop Odyssey (Track A)', ptsA, [[0.08, 0.44], [0.58, 0.90]]);

            // Build the Monolithic Sanctuary Archway at (64, 18, 12) that Track A threads right through!
            const archGroup = new THREE.Group();
            archGroup.position.set(64, 18, 12);
            archGroup.rotation.y = Math.atan2(14, -14);
            worldGroup.add(archGroup);
            const aL = createBatteredPylon(2.6, 1.6, 16, 2.6, 1.6, materials.celestialStone, 520);
            aL.position.set(-5.2, 2, 0);
            const aR = createBatteredPylon(2.6, 1.6, 16, 2.6, 1.6, materials.celestialStone, 521);
            aR.position.set(5.2, 2, 0);
            const aTop = createCurvedPagodaRoof(15.5, 4.2, 1.8, 1.7, materials.sculptedRoofSnow, 522);
            aTop.position.set(0, 10.4, 0);
            const aCrystal = createBatteredPylon(6.5, 1.2, 12, 4.2, 1.0, materials.glacialQuartz, 523);
            aCrystal.position.set(0, -11.5, 0);
            archGroup.add(aL, aR, aTop, aCrystal);

            // TRACK B: CITADEL ABYSSAL RETURN SLIDE
            const startBY = getWalkableSnowHeight(-56, -34).y + 0.55;
            const endBY = getWalkableSnowHeight(-26, 62).y + 0.7;

            const ptsB = [
                new THREE.Vector3(-56, startBY, -34),     // Launch Gate near Citadel South Rim
                new THREE.Vector3(-88, 32, -42),          // Sweeps dramatically around Boss Crucible Rim!
                new THREE.Vector3(-92, 18, -12),
                new THREE.Vector3(-68, 2, 16),            // Corkscrew S-Bend plunge!
                new THREE.Vector3(-42, -8, 28),
                new THREE.Vector3(-52, 4, 46),            // S-curve bank & upward booster ramp!
                new THREE.Vector3(-26, endBY, 62)         // Arrives at Sunken Reliquary Overlook!
            ];

            buildKineticCoasterTrack('trackB', 'Citadel Abyssal Return Slide (Track B)', ptsB, []);
        })();
worldGroup.add(clumpGroup); return {group:worldGroup,sample:(x,z)=>getWalkableSnowHeight(x,z).y,update:t=>{windUniforms.uTime.value=t;}};
}
