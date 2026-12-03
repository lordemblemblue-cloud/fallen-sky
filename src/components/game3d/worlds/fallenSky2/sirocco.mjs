// Extracted from owner-supplied environment preview; native scene factory, no demo renderer.
export function createSirocco(THREE){

        /* =========================================================================
           1. DETERMINISTIC 3D NOISE & BARCHAN DUNE / LOW-POLY STONE SCULPTOR
           Produces crisp wind-carved desert dunes & weathered sandstone facets
           ========================================================================= */
        const PERM = new Uint8Array(512);
        (function initNoise() {
            const p = new Uint8Array(256);
            for (let i = 0; i < 256; i++) p[i] = i;
            let seed = 482719;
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
                    lerp(grad3(PERM[AB + 1], x, y - 1, z - 1), grad3(PERM[BB + 1], x - 1, y - 1, z - 1), u),
                    v
                ),
                w
            );
        }

        function fbm3D(x, y, z, octaves = 4) {
            let sum = 0, amp = 0.5, freq = 1.0;
            for (let i = 0; i < octaves; i++) {
                sum += amp * noise3D(x * freq, y * freq, z * freq);
                freq *= 2.05;
                amp *= 0.5;
            }
            return sum;
        }

        /**
         * Sharp asymmetric Barchan sand dune ridge function (gentle windward climb, sharp slip-face crest!)
         */
        function barchanDuneWave(wx, wz, seed = 0) {
            const warp = fbm3D(wx * 0.018 + seed, 0.4, wz * 0.018 - seed, 3) * 3.2;
            const phase = wx * 0.048 + wz * 0.026 + warp;
            const rawSin = Math.sin(phase);
            // Asymmetric crest: sharp ridge at top, sweeping trough
            const crest = 1.0 - Math.pow(Math.abs(rawSin), 0.72);
            return crest;
        }

        /**
         * Perturbs low-poly sandstone, mudbrick & rock geometry so zero flat faces exist
         */
        function sculptSandstone(geom, amp = 0.18, freq = 0.48, seed = 1) {
            const pos = geom.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
                const qx = Math.round(vx * 400) / 400;
                const qy = Math.round(vy * 400) / 400;
                const qz = Math.round(vz * 400) / 400;
                const dx = fbm3D(qx * freq + seed, qy * freq, qz * freq, 3) * amp;
                const dy = fbm3D(qx * freq, qy * freq + seed + 7.3, qz * freq, 3) * amp * 0.85;
                const dz = fbm3D(qx * freq, qy * freq, qz * freq + seed + 19.1, 3) * amp;
                pos.setXYZ(i, vx + dx, vy + dy, vz + dz);
            }
            geom.computeVertexNormals();
            return geom;
        }

        /**
         * Creates trapezoidal weathered sandstone pylon / mudbrick buttress
         */
        function createTrapezoidBlock(botW, topW, height, botD, topD, mat, seed = 1) {
            const geom = new THREE.BoxGeometry(1, height, 1, 4, 5, 4);
            const pos = geom.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
                const t = (vy / height) + 0.5;
                const w = lerp(botW, topW, t);
                const d = lerp(botD, topD, t);
                pos.setXYZ(i, vx * w, vy, vz * d);
            }
            sculptSandstone(geom, 0.15, 0.55, seed);
            const mesh = new THREE.Mesh(geom, mat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            return mesh;
        }

        /* =========================================================================
           2. SCENE, DYNAMIC DESERT SKY DOME, BLAZING SUN & ATMOSPHERIC HAZE
           ========================================================================= */
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xeab676, 0.0021);

        // --- PROCEDURAL GLSL DESERT SKY DOME + LOW-POLY SUN & DRIFTING CLOUDS ---
        const skyUniforms = {
            uSunDir: { value: new THREE.Vector3(0.55, 0.62, -0.56).normalize() },
            uZenithColor: { value: new THREE.Color(0x16528e) },
            uHorizonColor: { value: new THREE.Color(0xffc278) },
            uGroundBounce: { value: new THREE.Color(0xc97b3d) },
            uSunGlowColor: { value: new THREE.Color(0xfff1c2) }
        };

        const skyDomeGeom = new THREE.SphereGeometry(1400, 36, 24);
        const skyDomeMat = new THREE.ShaderMaterial({
            uniforms: skyUniforms,
            side: THREE.BackSide,
            depthWrite: false,
            vertexShader: `
                varying vec3 vWorldDir;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldDir = normalize(position);
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: `
                uniform vec3 uSunDir;
                uniform vec3 uZenithColor;
                uniform vec3 uHorizonColor;
                uniform vec3 uGroundBounce;
                uniform vec3 uSunGlowColor;
                varying vec3 vWorldDir;

                void main() {
                    vec3 dir = normalize(vWorldDir);
                    float upFactor = clamp(dir.y, 0.0, 1.0);
                    float downFactor = clamp(-dir.y, 0.0, 1.0);

                    // Rich desert sky gradient from golden dust horizon to deep cobalt zenith
                    vec3 skyCol = mix(uHorizonColor, uZenithColor, pow(upFactor, 0.58));
                    // Warm terracotta desert floor reflection below horizon
                    skyCol = mix(skyCol, uGroundBounce, pow(downFactor, 0.45));

                    // Solar Mie scattering halo & crisp desert sun disc glow
                    float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
                    skyCol += uSunGlowColor * pow(sunAmt, 9.0) * 0.42;
                    skyCol += vec3(1.0, 0.97, 0.86) * pow(sunAmt, 140.0) * 0.95;

                    gl_FragColor = vec4(skyCol, 1.0);
                }
            `
        });
        const skyDome = new THREE.Mesh(skyDomeGeom, skyDomeMat);
        scene.add(skyDome);

        // Stylized Low-Poly Blazing Sun Disc & Rotating Solar Corona Halo in the Sky
        const sunSkyGroup = new THREE.Group();
        scene.add(sunSkyGroup);

        const sunDiscMesh = new THREE.Mesh(
            sculptSandstone(new THREE.IcosahedronGeometry(34, 1), 1.4, 0.12, 5),
            new THREE.MeshBasicMaterial({ color: 0xfff8dc, fog: false })
        );
        sunSkyGroup.add(sunDiscMesh);

        const sunCoronaRing = new THREE.Mesh(
            sculptSandstone(new THREE.TorusGeometry(48, 2.2, 6, 18), 0.9, 0.15, 9),
            new THREE.MeshBasicMaterial({ color: 0xffcf6e, transparent: true, opacity: 0.55, fog: false })
        );
        sunSkyGroup.add(sunCoronaRing);

        // Low-Poly Wind-Swept Desert Sky Clouds
        const skyClouds = [];
        const cloudMat = new THREE.MeshStandardMaterial({
            color: 0xfff3df,
            emissive: 0xd98a4e,
            emissiveIntensity: 0.28,
            roughness: 0.9,
            flatShading: true,
            transparent: true,
            opacity: 0.86
        });

        for (let c = 0; c < 26; c++) {
            const cg = new THREE.Group();
            const puffs = 3 + (c % 3);
            for (let p = 0; p < puffs; p++) {
                const puffG = sculptSandstone(new THREE.DodecahedronGeometry(12 + (p % 2) * 6, 1), 2.2, 0.15, c * 7 + p);
                puffG.scale(2.4, 0.48, 1.25);
                const pm = new THREE.Mesh(puffG, cloudMat);
                pm.position.set((p - 1) * 14, (p % 2) * 2.5, (p % 3 - 1) * 4);
                cg.add(pm);
            }
            const ang = (c / 26) * Math.PI * 2;
            const rad = 260 + (c % 5) * 85;
            cg.position.set(Math.cos(ang) * rad, 115 + (c % 4) * 24, Math.sin(ang) * rad);
            cg.rotation.y = -ang + Math.PI * 0.5;
            scene.add(cg);
            skyClouds.push({ group: cg, speed: 1.8 + (c % 4) * 0.65 });
        }

        // Desert Sun Directional Light & Warm Ochre Bounce Lighting
        const hemiLight = new THREE.HemisphereLight(0xffe9c4, 0x9c5227, 0.78);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xfff2d6, 1.52);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.width = 2048;
        sunLight.shadow.mapSize.height = 2048;
        sunLight.shadow.camera.near = 25;
        sunLight.shadow.camera.far = 620;
        const sBound = 225;
        sunLight.shadow.camera.left = -sBound;
        sunLight.shadow.camera.right = sBound;
        sunLight.shadow.camera.top = sBound;
        sunLight.shadow.camera.bottom = -sBound;
        sunLight.shadow.bias = -0.0005;
        scene.add(sunLight);

        const canyonBounceLight = new THREE.DirectionalLight(0xe07a38, 0.58);
        canyonBounceLight.position.set(-110, -60, 90);
        scene.add(canyonBounceLight);

        function updateSolarElevation(elevNorm) {
            // elevNorm: 0.08 (Crimson Sunset) -> 0.62 (Golden Desert Noon) -> 1.0 (High Blazing Zenith)
            const angle = elevNorm * Math.PI * 0.44;
            const sx = Math.cos(angle) * 0.78;
            const sy = Math.sin(angle);
            const sz = -Math.cos(angle) * 0.62;
            const dir = new THREE.Vector3(sx, sy, sz).normalize();

            skyUniforms.uSunDir.value.copy(dir);
            sunLight.position.copy(dir).multiplyScalar(280);
            sunSkyGroup.position.copy(dir).multiplyScalar(880);
            sunSkyGroup.lookAt(0, 0, 0);

            const sunsetT = clamp(1.0 - (elevNorm - 0.08) / 0.48, 0, 1);
            skyUniforms.uZenithColor.value.setRGB(
                lerp(0.09, 0.19, sunsetT),
                lerp(0.32, 0.16, sunsetT),
                lerp(0.56, 0.38, sunsetT)
            );
            skyUniforms.uHorizonColor.value.setRGB(
                1.0,
                lerp(0.77, 0.44, sunsetT),
                lerp(0.48, 0.24, sunsetT)
            );
            scene.fog.color.copy(skyUniforms.uHorizonColor.value).lerp(new THREE.Color(0xd99352), 0.35);
            sunLight.color.setRGB(1.0, lerp(0.95, 0.68, sunsetT), lerp(0.84, 0.42, sunsetT));
            sunLight.intensity = lerp(1.55, 1.15, sunsetT);
        }
        updateSolarElevation(0.62);

        /* =========================================================================
           3. DESERT SAND, SANDSTONE, OASIS LAGOON & SOLAR CRYSTAL MATERIALS
           ========================================================================= */
        const materials = {
            // Interactive Vertex-Colored Golden Desert Sand (#fce08b crests -> #b55922 carved slip-faces)
            deformableSand: new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.84,
                metalness: 0.04,
                emissive: 0x3b1906,
                emissiveIntensity: 0.14,
                flatShading: true
            }),
            canyonBedrock: new THREE.MeshStandardMaterial({
                color: 0x9e4f28,
                emissive: 0x290e04,
                emissiveIntensity: 0.22,
                roughness: 0.88,
                metalness: 0.05,
                flatShading: true
            }),
            amberQuartzCore: new THREE.MeshPhysicalMaterial({
                color: 0xffa62b,
                emissive: 0x7c2d12,
                emissiveIntensity: 0.55,
                roughness: 0.18,
                metalness: 0.08,
                transmission: 0.58,
                transparent: true,
                opacity: 0.82,
                ior: 1.42,
                flatShading: true
            }),
            oasisWater: new THREE.MeshPhysicalMaterial({
                color: 0x14b8a6,
                emissive: 0x064e3b,
                emissiveIntensity: 0.42,
                roughness: 0.1,
                metalness: 0.05,
                transmission: 0.68,
                transparent: true,
                opacity: 0.82,
                ior: 1.33,
                flatShading: true
            }),
            paleSandstone: new THREE.MeshStandardMaterial({
                color: 0xdcb47c,
                emissive: 0x36200b,
                emissiveIntensity: 0.16,
                roughness: 0.82,
                metalness: 0.06,
                flatShading: true
            }),
            weatheredTerracotta: new THREE.MeshStandardMaterial({
                color: 0xb85d38,
                emissive: 0x331106,
                emissiveIntensity: 0.18,
                roughness: 0.85,
                metalness: 0.05,
                flatShading: true
            }),
            obsidianBasalt: new THREE.MeshStandardMaterial({
                color: 0x382e2c,
                emissive: 0x140d0b,
                emissiveIntensity: 0.2,
                roughness: 0.7,
                metalness: 0.22,
                flatShading: true
            }),
            lapisGoldTrim: new THREE.MeshStandardMaterial({
                color: 0xf59e0b,
                emissive: 0x78350f,
                emissiveIntensity: 0.35,
                roughness: 0.35,
                metalness: 0.65,
                flatShading: true
            }),
            solarFlameGlow: new THREE.MeshStandardMaterial({
                color: 0xfffbeb,
                emissive: 0xff8c1a,
                emissiveIntensity: 2.2,
                roughness: 0.18,
                flatShading: true
            }),
            turquoiseRelicGlow: new THREE.MeshStandardMaterial({
                color: 0x99f6e4,
                emissive: 0x14b8a6,
                emissiveIntensity: 2.0,
                roughness: 0.2,
                flatShading: true
            })
        };

        const worldGroup = new THREE.Group();
        scene.add(worldGroup);

        /* =========================================================================
           4. THREE VAST INTERCONNECTED DESERT REGIONS + WALKABLE DUNE BRIDGES
           Part 1 (South-East): The Sunken Sun-Vault Ruins (Excavated Chambers & Colossus)
           Part 2 (Center): Al-Miraj Oasis Bazaar (Emerald Lagoon, Palms & Terraced Town)
           Part 3 (North-West): The Solar Ziggurat & Whirlpool Sand-Crater Boss Arena
           ========================================================================= */
        const sandSurfaces = [];
        const raycastSandMeshes = [];
        const solidColliders = [];
        let displacedGrainsCount = 0;
        const displacedGrainSet = new Set();
        let sandDepthMultiplier = 1.30;
        let sandSlumpEnabled = true;

        const DESERT_PARTS = [
            {
                id: 'oasis',
                name: 'Part 2: Al-Miraj Oasis Bazaar & Emerald Lagoon',
                cx: 0, baseY: 12, cz: 0,
                rx: 60, rz: 56, canyonDepth: 54,
                segs: 112, seed: 5.2
            },
            {
                id: 'ruins',
                name: 'Part 1: The Sunken Sun-Vault Ruins',
                cx: 82, baseY: 6, cz: 82,
                rx: 58, rz: 54, canyonDepth: 52,
                segs: 108, seed: 17.8
            },
            {
                id: 'ziggurat',
                name: 'Part 3: Solar Ziggurat & Sand-Vortex Boss Crater',
                cx: -88, baseY: 26, cz: -80,
                rx: 68, rz: 64, canyonDepth: 74,
                segs: 120, seed: 31.4
            }
        ];

        /**
         * Evaluates continuous Barchan sand dunes, wind ripples, oasis basin & boss crater (ZERO flat areas!)
         */
        function evaluateDesertSandHeight(part, wx, wz) {
            const dx = (wx - part.cx) / part.rx;
            const dz = (wz - part.cz) / part.rz;
            const r = Math.hypot(dx, dz);
            const ang = Math.atan2(dz, dx);
            const rimWarp = 0.13 * fbm3D(Math.cos(ang) * 2.4 + part.seed, Math.sin(ang) * 2.4, part.seed, 3);
            const effR = r + rimWarp;
            if (effR > 1.03) return null;

            // Sweeping Barchan dunes + fine wind-ripples + rocky desert swells
            const bigDunes = (barchanDuneWave(wx, wz, part.seed) - 0.42) * 8.2;
            const crossSwell = fbm3D(wx * 0.026 + part.seed, 0.5, wz * 0.026 - part.seed, 4) * 5.6;
            const windRipples = Math.sin(wx * 0.55 + wz * 0.28 + fbm3D(wx * 0.12, 0, wz * 0.12, 2) * 2.2) * 0.24;
            const rimFalloff = Math.max(0.1, 1.0 - Math.pow(Math.max(0, effR), 3.8));

            let h = part.baseY + (bigDunes + crossSwell + windRipples) * rimFalloff;

            if (part.id === 'oasis') {
                // Sunken Emerald Oasis Lagoon Basin at (-4, 6) + Rising Terraced Bazaar Slope to the East/North!
                const lagoonDist = Math.hypot(wx - (-4), wz - 6);
                if (lagoonDist < 21) {
                    const t = 1.0 - lagoonDist / 21;
                    h -= Math.pow(t, 1.45) * 6.8;
                }
                // Terraced mudbrick bazaar ridge rising on the NE quadrant
                const bazaarRise = clamp((wx - part.cx + 12) * 0.08, -2, 6.5);
                h += bazaarRise * rimFalloff * 0.65;
            } else if (part.id === 'ruins') {
                // Excavated Sunken Sun-Vault Canyon Trench & Giant Towering Perimeter Sand-Surfing Dunes!
                const vaultDist = Math.hypot(wx - 82, wz - 82);
                if (vaultDist < 28) {
                    const vt = 1.0 - vaultDist / 28;
                    h -= vt * 5.4;
                } else {
                    // Huge sweeping outer barchan dunes ideal for downhill sand-surfing into the ruins!
                    h += Math.min(8.5, (vaultDist - 28) * 0.34) * rimFalloff;
                }
            } else if (part.id === 'ziggurat') {
                // Whirlpool Sand-Vortex Boss Crater at (-72, -64) + Grand Ziggurat High Mesa at (-112, -104)
                const craterDist = Math.hypot(wx - (-72), wz - (-64));
                if (craterDist < 31) {
                    const normC = craterDist / 31;
                    // Deep funnel-like sandpit crater with spiral sand-wave ridges!
                    const spiralWave = Math.sin(craterDist * 0.55 - Math.atan2(wz + 64, wx + 72) * 3.0) * 0.58;
                    h += -7.4 * (1.0 - normC * normC) + spiralWave;
                }
                const zigDist = Math.hypot(wx - (-112), wz - (-104));
                if (zigDist < 34) {
                    h += (1.0 - zigDist / 34) * 11.5;
                }
            }

            return { height: h, effR };
        }

        /**
         * Computes rich desert sand vertex RGB from height, ripples & compression displacement
         */
        function computeSandColor(wx, wy, wz, disp, outArr, idx3) {
            const shade = fbm3D(wx * 0.16, wy * 0.16, wz * 0.16, 2) * 0.08;
            // Base warm golden sand (#f6d177) to sunlit pale gold (#ffebb0) on high dune crests
            let r = clamp(0.95 + shade, 0.85, 1.0);
            let g = clamp(0.79 + shade * 0.85, 0.68, 0.92);
            let b = clamp(0.45 + shade * 0.6, 0.34, 0.62);

            if (disp < -0.01) {
                // Deep carved sand exposes cooler damp-shaded terracotta/sienna sub-sand (#b35820)
                const t = clamp(-disp / 0.68, 0, 1);
                r = lerp(r, 0.70, t);
                g = lerp(g, 0.35, t);
                b = lerp(b, 0.14, t);
            } else if (disp > 0.01) {
                // Pushed-up sand berm catches bright golden sunlight (#fff0b8)
                const t = clamp(disp / 0.34, 0, 1);
                r = lerp(r, 1.0, t);
                g = lerp(g, 0.93, t);
                b = lerp(b, 0.68, t);
            }

            outArr[idx3 + 0] = r;
            outArr[idx3 + 1] = g;
            outArr[idx3 + 2] = b;
        }

        function buildDesertMesaRegion(part) {
            const group = new THREE.Group();
            worldGroup.add(group);

            const segs = part.segs;
            const spanX = part.rx * 2.04;
            const spanZ = part.rz * 2.04;

            // 1. Deformable High-Detail Low-Poly Sand Dune Surface
            const sandGeom = new THREE.PlaneGeometry(spanX, spanZ, segs, segs);
            sandGeom.rotateX(-Math.PI / 2);

            const pos = sandGeom.attributes.position;
            const vCount = pos.count;
            const colors = new Float32Array(vCount * 3);
            const baseHeights = new Float32Array(vCount);
            const displacement = new Float32Array(vCount);
            const validMask = new Uint8Array(vCount);

            for (let i = 0; i < vCount; i++) {
                const lx = pos.getX(i), lz = pos.getZ(i);
                const wx = part.cx + lx, wz = part.cz + lz;
                const sample = evaluateDesertSandHeight(part, wx, wz);

                if (sample && sample.effR <= 0.98) {
                    validMask[i] = 1;
                    pos.setXYZ(i, wx, sample.height, wz);
                    baseHeights[i] = sample.height;
                    computeSandColor(wx, sample.height, wz, 0, colors, i * 3);
                } else {
                    validMask[i] = 0;
                    const ang = Math.atan2(lz / part.rz, lx / part.rx);
                    const rimWarp = 0.13 * fbm3D(Math.cos(ang) * 2.4 + part.seed, Math.sin(ang) * 2.4, part.seed, 3);
                    const clampR = 0.965 - rimWarp;
                    const rxW = part.cx + Math.cos(ang) * part.rx * clampR;
                    const rzW = part.cz + Math.sin(ang) * part.rz * clampR;
                    const dropY = part.baseY - 2.6 + fbm3D(rxW * 0.15, 0, rzW * 0.15, 2) * 1.6;
                    pos.setXYZ(i, rxW, dropY, rzW);
                    baseHeights[i] = dropY;
                    colors[i * 3 + 0] = 0.68;
                    colors[i * 3 + 1] = 0.36;
                    colors[i * 3 + 2] = 0.18;
                }
            }

            sandGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            sandGeom.computeVertexNormals();

            const sandMesh = new THREE.Mesh(sandGeom, materials.deformableSand);
            sandMesh.receiveShadow = true;
            sandMesh.castShadow = true;
            group.add(sandMesh);

            sandSurfaces.push({
                type: 'grid',
                id: part.id,
                name: part.name,
                cx: part.cx,
                cz: part.cz,
                rx: part.rx,
                rz: part.rz,
                spanX,
                spanZ,
                segs,
                mesh: sandMesh,
                geom: sandGeom,
                baseHeights,
                displacement,
                validMask,
                activeIndices: [],
                activeFlags: new Uint8Array(vCount),
                dirtyNormals: false
            });
            raycastSandMeshes.push(sandMesh);

            // 2. Stratified Red-Rock Sandstone Canyon Mesa Underside + Glowing Amber Sun-Quartz Veins!
            const radialSegs = 44, ringSegs = 14;
            const mesaGeom = new THREE.ConeGeometry(1.0, 1.0, radialSegs, ringSegs, false);
            mesaGeom.rotateX(Math.PI);
            const mPos = mesaGeom.attributes.position;

            for (let i = 0; i < mPos.count; i++) {
                const vx = mPos.getX(i), vy = mPos.getY(i), vz = mPos.getZ(i);
                const tDepth = 0.5 - vy;
                const ang = Math.atan2(vz, vx);
                const rimWarp = 0.97 - 0.13 * fbm3D(Math.cos(ang) * 2.4 + part.seed, Math.sin(ang) * 2.4, part.seed, 3);
                // Stepped horizontal sedimentary canyon strata ledges!
                const strataStep = Math.floor(tDepth * 7.0) * 0.035;
                const crag = Math.abs(fbm3D(vx * 3.5 + part.seed, tDepth * 4.0, vz * 3.5, 3));
                const rScale = Math.pow(1.0 - tDepth * 0.88, 0.58) * rimWarp * (0.86 + crag * 0.28 - strataStep);

                const wx = part.cx + vx * 2.0 * part.rx * rScale;
                const wz = part.cz + vz * 2.0 * part.rz * rScale;
                const wy = (part.baseY - 1.9) - tDepth * part.canyonDepth + fbm3D(wx * 0.08, tDepth * 3, wz * 0.08, 2) * 1.8;
                mPos.setXYZ(i, wx, wy, wz);
            }
            mesaGeom.computeVertexNormals();
            const mesaMesh = new THREE.Mesh(mesaGeom, materials.canyonBedrock);
            mesaMesh.castShadow = true;
            mesaMesh.receiveShadow = true;
            group.add(mesaMesh);

            // Protruding Translucent Golden Amber Solar-Quartz Clusters Underneath Mesa
            for (let q = 0; q < 10; q++) {
                const qa = (q / 10) * Math.PI * 2 + part.seed;
                const qDist = 0.42 + (q % 3) * 0.18;
                const qx = part.cx + Math.cos(qa) * part.rx * qDist;
                const qz = part.cz + Math.sin(qa) * part.rz * qDist;
                const qLen = 9 + (q % 4) * 5.5;
                const qGeom = sculptSandstone(new THREE.ConeGeometry(2.4, qLen, 6, 2), 0.35, 0.5, q + part.seed);
                qGeom.rotateX(Math.PI);
                const crystal = new THREE.Mesh(qGeom, materials.amberQuartzCore);
                crystal.position.set(qx, part.baseY - part.canyonDepth * (0.38 + qDist * 0.32), qz);
                crystal.rotation.set(Math.cos(q) * 0.22, 0, Math.sin(q) * 0.22);
                group.add(crystal);
            }
        }

        DESERT_PARTS.forEach(buildDesertMesaRegion);

        /* =========================================================================
           5. WALKABLE SAND-DRIFTED SANDSTONE CAUSEWAYS CONNECTING ALL 3 PARTS
           ========================================================================= */
        function buildSandstoneCauseway(id, name, startVec, endVec, archLift, width, seed) {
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
                const pt = new THREE.Vector3().lerpVectors(startVec, endVec, u);
                const arch = Math.sin(u * Math.PI) * archLift;

                for (let iv = 0; iv <= segsV; iv++) {
                    const idx = iu * (segsV + 1) + iv;
                    const s = (iv / segsV) * 2 - 1;
                    // Wind-drifted sand piled along one side of the ancient sandstone bridge!
                    const sandDrift = Math.pow(Math.abs(s + 0.15), 2.0) * 0.44 + Math.sin(u * 22 + s * 2) * 0.1;

                    const wx = pt.x + right.x * (s * width * 0.5);
                    const wz = pt.z + right.z * (s * width * 0.5);
                    const wy = pt.y + arch + sandDrift;

                    positions[idx * 3 + 0] = wx;
                    positions[idx * 3 + 1] = wy;
                    positions[idx * 3 + 2] = wz;
                    baseHeights[idx] = wy;
                    validMask[idx] = 1;
                    computeSandColor(wx, wy, wz, 0, colors, idx * 3);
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

            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            geom.setIndex(indices);
            geom.computeVertexNormals();

            const mesh = new THREE.Mesh(geom, materials.deformableSand);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            worldGroup.add(mesh);

            sandSurfaces.push({
                type: 'causeway',
                id,
                name,
                startVec: startVec.clone(),
                endVec: endVec.clone(),
                width,
                segsU,
                segsV,
                right,
                mesh,
                geom,
                baseHeights,
                displacement,
                validMask,
                dirtyNormals: false
            });
            raycastSandMeshes.push(mesh);

            // Ancient Weathered Sandstone Bridge Arches & Solar Obelisk Braziers
            for (let k = 1; k < 8; k++) {
                const u = k / 8;
                const pt = new THREE.Vector3().lerpVectors(startVec, endVec, u);
                pt.y += Math.sin(u * Math.PI) * archLift;

                const pierDepth = 5.5 + Math.sin(u * Math.PI) * 6.0;
                const pier = createTrapezoidBlock(width * 0.96, width * 0.62, pierDepth, 2.2, 1.3, materials.paleSandstone, seed + k);
                pier.position.set(pt.x, pt.y - pierDepth * 0.5 - 0.15, pt.z);
                pier.rotation.y = Math.atan2(horizDir.x, horizDir.z);
                worldGroup.add(pier);

                if (k % 2 === 1) {
                    [-1, 1].forEach(side => {
                        const ox = pt.x + right.x * side * (width * 0.54);
                        const oz = pt.z + right.z * side * (width * 0.54);
                        const obelisk = createTrapezoidBlock(1.05, 0.55, 3.2, 1.05, 0.55, materials.weatheredTerracotta, seed + k * 5 + side);
                        obelisk.position.set(ox, pt.y + 1.4, oz);
                        worldGroup.add(obelisk);

                        const flame = new THREE.Mesh(
                            sculptSandstone(new THREE.OctahedronGeometry(0.42, 0), 0.06, 2.5, k),
                            materials.solarFlameGlow
                        );
                        flame.position.set(ox, pt.y + 3.3, oz);
                        worldGroup.add(flame);
                    });
                }
            }
        }

        function getWalkableSandHeight(wx, wz) {
            let bestY = -Infinity;
            let bestSurface = null;

            for (let i = 0; i < sandSurfaces.length; i++) {
                const surf = sandSurfaces[i];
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
                } else if (surf.type === 'causeway') {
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
                    const idx = iu * (segsV_const(surf) + 1) + iv;
                    const h = surf.baseHeights[idx] + surf.displacement[idx];
                    if (h > bestY) {
                        bestY = h;
                        bestSurface = surf;
                    }
                }
            }
            return { y: bestY, surface: bestSurface };
        }
        function segsV_const(surf) { return surf.segsV; }

        // Link Part 1 (Ruins) <-> Part 2 (Oasis Bazaar) <-> Part 3 (Solar Ziggurat)
        (function connectDesertCauseways() {
            const oasisSE = getWalkableSandHeight(38, 36).y;
            const ruinsNW = getWalkableSandHeight(46, 46).y;
            buildSandstoneCauseway(
                'causeway_ruins',
                'Sun-Vault Caravan Viaduct',
                new THREE.Vector3(38, oasisSE + 0.15, 36),
                new THREE.Vector3(46, ruinsNW + 0.15, 46),
                2.8, 9.2, 61
            );

            const oasisNW = getWalkableSandHeight(-38, -35).y;
            const zigSE = getWalkableSandHeight(-46, -42).y;
            buildSandstoneCauseway(
                'causeway_ziggurat',
                'Processional Sphinx Causeway',
                new THREE.Vector3(-38, oasisNW + 0.15, -35),
                new THREE.Vector3(-46, zigSE + 0.15, -42),
                4.8, 9.6, 79
            );
        })();

        /* =========================================================================
           6. REAL GRANULAR SAND PHYSICS: ANGLE-OF-REPOSE SLUMPING & GOLDEN GRAIN SPRAY
           - Carves V-shaped granular sand troughs with raised slip-face rims
           - Gradually relaxes overly steep carved edges (angle-of-repose avalanche slump!)
           - Emits flying golden sand grains & billowing desert dust puffs!
           ========================================================================= */
        const sandGrains = [];
        const MAX_GRAINS = 520;
        const grainGroup = new THREE.Group();
        scene.add(grainGroup);

        const grainGeom = sculptSandstone(new THREE.TetrahedronGeometry(0.19, 0), 0.04, 3.5, 4.4);
        const grainMatGold = new THREE.MeshStandardMaterial({
            color: 0xfbbf24,
            emissive: 0x78350f,
            emissiveIntensity: 0.22,
            roughness: 0.85,
            flatShading: true
        });
        const grainMatDust = new THREE.MeshStandardMaterial({
            color: 0xe6a15c,
            emissive: 0x5c2808,
            emissiveIntensity: 0.18,
            roughness: 0.92,
            transparent: true,
            opacity: 0.78,
            flatShading: true
        });

        for (let i = 0; i < MAX_GRAINS; i++) {
            const isDust = (i % 4 === 0);
            const mesh = new THREE.Mesh(grainGeom, isDust ? grainMatDust : grainMatGold);
            mesh.visible = false;
            grainGroup.add(mesh);
            sandGrains.push({
                mesh,
                isDust,
                active: false,
                vx: 0, vy: 0, vz: 0,
                rx: 0, ry: 0,
                life: 0, maxLife: 1,
                scale: 1,
                gravity: 22,
                bounced: false
            });
        }

        let grainCursor = 0;
        function spawnSandSpray(x, y, z, count = 7, power = 1.0, biasVx = 0, biasVz = 0, gravity = 23) {
            for (let c = 0; c < count; c++) {
                const p = sandGrains[grainCursor];
                grainCursor = (grainCursor + 1) % MAX_GRAINS;
                p.active = true;
                p.bounced = false;
                p.mesh.visible = true;
                p.mesh.position.set(
                    x + (Math.random() - 0.5) * 0.75,
                    y + 0.12 + Math.random() * 0.26,
                    z + (Math.random() - 0.5) * 0.75
                );
                const ang = Math.random() * Math.PI * 2;
                const spd = (1.6 + Math.random() * 4.2) * power;
                p.vx = Math.cos(ang) * spd + biasVx;
                p.vy = (p.isDust ? 1.4 + Math.random() * 2.2 : 2.2 + Math.random() * 4.0) * power;
                p.vz = Math.sin(ang) * spd + biasVz;
                p.rx = (Math.random() - 0.5) * 14;
                p.ry = (Math.random() - 0.5) * 14;
                p.maxLife = p.isDust ? (0.85 + Math.random() * 0.65) : (0.55 + Math.random() * 0.55);
                p.life = p.maxLife;
                p.scale = (p.isDust ? 1.35 : 0.75) * (0.6 + Math.random() * 0.8) * Math.min(1.8, power * 0.7 + 0.35);
                p.gravity = p.isDust ? 3.5 : gravity; // Dust billows slowly in desert breeze; sand grains arc & bounce!
                p.mesh.scale.setScalar(p.scale);
            }
        }

        function updateSandSpray(dt, windStr) {
            for (let i = 0; i < MAX_GRAINS; i++) {
                const p = sandGrains[i];
                if (!p.active) continue;
                p.life -= dt;
                if (p.life <= 0) {
                    p.active = false;
                    p.mesh.visible = false;
                    continue;
                }
                p.vy -= p.gravity * dt;
                // Sirocco desert breeze pushes airborne sand & dust!
                p.vx += 2.2 * windStr * dt;
                p.mesh.position.x += p.vx * dt;
                p.mesh.position.y += p.vy * dt;
                p.mesh.position.z += p.vz * dt;
                p.mesh.rotation.x += p.rx * dt;
                p.mesh.rotation.y += p.ry * dt;

                if (!p.isDust && !p.bounced && p.vy < 0) {
                    const gh = getWalkableSandHeight(p.mesh.position.x, p.mesh.position.z);
                    if (gh.y > -100 && p.mesh.position.y <= gh.y + 0.1) {
                        p.mesh.position.y = gh.y + 0.1;
                        // Granular low-restitution sand scatter on impact
                        p.vy = -p.vy * 0.22;
                        p.vx *= 0.45;
                        p.vz *= 0.45;
                        p.bounced = true;
                    }
                }

                const lifeRatio = clamp(p.life / p.maxLife, 0.05, 1.0);
                const s = p.isDust ? p.scale * (1.4 - lifeRatio * 0.4) * lifeRatio : p.scale * lifeRatio;
                p.mesh.scale.setScalar(s);
            }
        }

        /**
         * Stamps realistic V-cone sand depression + raised slip-face sand rim
         */
        function stampSandPhysics(wx, wz, innerRadius = 1.45, rawDepth = 0.46, emitCount = 6, emitPower = 0.9, biasVx = 0, biasVz = 0) {
            const depth = rawDepth * sandDepthMultiplier;
            const outerRadius = innerRadius * 1.62;
            let hitY = null;

            for (let sIdx = 0; sIdx < sandSurfaces.length; sIdx++) {
                const surf = sandSurfaces[sIdx];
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

                            if (applySandGrainDisplacement(surf, pos, col, idx, d, innerRadius, outerRadius, depth, sIdx)) {
                                changed = true;
                                hitY = pos.getY(idx);
                            }
                        }
                    }
                } else if (surf.type === 'causeway') {
                    const abx = surf.endVec.x - surf.startVec.x;
                    const abz = surf.endVec.z - surf.startVec.z;
                    const uApprox = ((wx - surf.startVec.x) * abx + (wz - surf.startVec.z) * abz) / (abx * abx + abz * abz);
                    if (uApprox < -0.08 || uApprox > 1.08) continue;

                    for (let idx = 0; idx < pos.count; idx++) {
                        const vx = pos.getX(idx), vz = pos.getZ(idx);
                        const d = Math.hypot(vx - wx, vz - wz);
                        if (d >= outerRadius) continue;

                        if (applySandGrainDisplacement(surf, pos, col, idx, d, innerRadius, outerRadius, depth, sIdx)) {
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
                spawnSandSpray(wx, hitY, wz, emitCount, emitPower, biasVx, biasVz);
            }
        }

        function applySandGrainDisplacement(surf, pos, col, idx, dist, innerR, outerR, depth, surfId) {
            const prev = surf.displacement[idx];
            let next = prev;

            if (dist < innerR) {
                // Conical V-shaped angle-of-repose sand funnel!
                const t = dist / innerR;
                const coneProfile = 1.0 - Math.pow(t, 1.35);
                const targetDep = -depth * coneProfile;
                next = Math.max(-1.35, Math.min(prev, targetDep));
            } else {
                // Displaced dry sand grains pile into a soft slip-face rim around the trough
                const rimT = (dist - innerR) / (outerR - innerR);
                const rimLift = depth * 0.38 * Math.sin(rimT * Math.PI);
                if (prev > -0.08) {
                    next = Math.min(0.48, Math.max(prev, prev * 0.5 + rimLift));
                }
            }

            if (Math.abs(next - prev) > 0.005) {
                surf.displacement[idx] = next;
                const newY = surf.baseHeights[idx] + next;
                pos.setY(idx, newY);
                computeSandColor(pos.getX(idx), newY, pos.getZ(idx), next, col.array, idx * 3);

                if (surf.type === 'grid' && !surf.activeFlags[idx]) {
                    surf.activeFlags[idx] = 1;
                    surf.activeIndices.push(idx);
                }

                const key = surfId * 100000 + idx;
                if (!displacedGrainSet.has(key)) {
                    displacedGrainSet.add(key);
                    displacedGrainsCount = displacedGrainSet.size;
                }
                return true;
            }
            return false;
        }

        /**
         * Real-time Angle-of-Repose Sand Slumping:
         * Overly steep carved sand walls gently avalanche/settle into neighbors like real dry desert sand!
         */
        let slumpCursor = 0;
        function stepSandAngleOfReposeSlump() {
            if (!sandSlumpEnabled) return;
            const maxSlopeDiff = 0.26; // Threshold before dry sand grains avalanche inward

            for (let s = 0; s < sandSurfaces.length; s++) {
                const surf = sandSurfaces[s];
                if (surf.type !== 'grid' || surf.activeIndices.length === 0) continue;

                const pos = surf.geom.attributes.position;
                const col = surf.geom.attributes.color;
                const stride = surf.segs + 1;
                const batchSize = Math.min(surf.activeIndices.length, 90);
                let changed = false;

                for (let b = 0; b < batchSize; b++) {
                    slumpCursor = (slumpCursor + 1) % surf.activeIndices.length;
                    const idx = surf.activeIndices[slumpCursor];
                    const ix = idx % stride;
                    const iz = Math.floor(idx / stride);
                    if (ix <= 1 || ix >= surf.segs - 1 || iz <= 1 || iz >= surf.segs - 1) continue;

                    const dCenter = surf.displacement[idx];
                    const n1 = idx - 1, n2 = idx + 1, n3 = idx - stride, n4 = idx + stride;
                    const avgN = (surf.displacement[n1] + surf.displacement[n2] + surf.displacement[n3] + surf.displacement[n4]) * 0.25;
                    const diff = avgN - dCenter;

                    if (Math.abs(diff) > maxSlopeDiff) {
                        const flow = (diff - Math.sign(diff) * maxSlopeDiff) * 0.22;
                        surf.displacement[idx] += flow;
                        const share = flow * 0.22;
                        surf.displacement[n1] -= share;
                        surf.displacement[n2] -= share;
                        surf.displacement[n3] -= share;
                        surf.displacement[n4] -= share;

                        [idx, n1, n2, n3, n4].forEach(v => {
                            if (surf.validMask[v]) {
                                const wy = surf.baseHeights[v] + surf.displacement[v];
                                pos.setY(v, wy);
                                computeSandColor(pos.getX(v), wy, pos.getZ(v), surf.displacement[v], col.array, v * 3);
                            }
                        });
                        changed = true;
                    }
                }

                if (changed) {
                    pos.needsUpdate = true;
                    col.needsUpdate = true;
                    surf.dirtyNormals = true;
                }
            }
        }

        function flushSandNormals() {
            for (let i = 0; i < sandSurfaces.length; i++) {
                if (sandSurfaces[i].dirtyNormals) {
                    sandSurfaces[i].geom.computeVertexNormals();
                    sandSurfaces[i].dirtyNormals = false;
                }
            }
        }

        function resetAllSandDunes() {
            sandSurfaces.forEach(surf => {
                const pos = surf.geom.attributes.position;
                const col = surf.geom.attributes.color;
                for (let i = 0; i < pos.count; i++) {
                    if (!surf.validMask[i]) continue;
                    surf.displacement[i] = 0;
                    pos.setY(i, surf.baseHeights[i]);
                    computeSandColor(pos.getX(i), surf.baseHeights[i], pos.getZ(i), 0, col.array, i * 3);
                }
                if (surf.activeIndices) {
                    surf.activeIndices.length = 0;
                    surf.activeFlags.fill(0);
                }
                pos.needsUpdate = true;
                col.needsUpdate = true;
                surf.geom.computeVertexNormals();
            });
            displacedGrainSet.clear();
            displacedGrainsCount = 0;
        }

        /* =========================================================================
           7. ARCHITECTURAL DESIGN OF THE 3 DESERT PARTS
           - Part 1: Sunken Sun-Vault Ruins (Cutaway Sandstone Temples, Pouring Sand & Fallen Colossus)
           - Part 2: Al-Miraj Oasis Bazaar (Emerald Lagoon, Mudbrick Domes, Wind-Catcher Towers & Canopies)
           - Part 3: Solar Ziggurat & Sand-Vortex Boss Crater (Stepped Pyramid, Rib-Monoliths & Sun Prism)
           ========================================================================= */

        // --- PART 1: THE SUNKEN SUN-VAULT RUINS (82, 82) ---
        function buildSunkenSunVault(cx, cz, width, depth, height, rotY, seed) {
            const gy = getWalkableSandHeight(cx, cz).y;
            const vault = new THREE.Group();
            vault.position.set(cx, gy - 0.3, cz);
            vault.rotation.y = rotY;
            worldGroup.add(vault);

            const hw = width * 0.5, hd = depth * 0.5;

            // Monumental Egyptian/Babylonian Trapezoidal Entrance Pylons with Gold Cornice
            const pylonL = createTrapezoidBlock(3.2, 1.9, height * 1.12, 2.8, 1.7, materials.paleSandstone, seed + 1);
            pylonL.position.set(-hw + 1.8, height * 0.52, hd);
            vault.add(pylonL);

            const pylonR = createTrapezoidBlock(3.2, 1.9, height * 1.12, 2.8, 1.7, materials.paleSandstone, seed + 2);
            pylonR.position.set(hw - 1.8, height * 0.52, hd);
            vault.add(pylonR);

            const cornice = createTrapezoidBlock(width * 0.88, width * 0.98, 1.25, 2.6, 3.1, materials.weatheredTerracotta, seed + 3);
            cornice.position.set(0, height * 1.06, hd);
            vault.add(cornice);

            const sunCrest = new THREE.Mesh(
                sculptSandstone(new THREE.OctahedronGeometry(1.05, 1), 0.1, 2.0, seed + 4),
                materials.lapisGoldTrim
            );
            sunCrest.scale.set(1.8, 0.85, 0.45);
            sunCrest.position.set(0, height * 1.1, hd + 1.45);
            vault.add(sunCrest);

            // Open Cutaway Colonnade Hall (Lotus-Capital Sandstone Columns + Cracked Roof Slabs)
            for (let p = -1; p <= 1; p++) {
                [-hw + 1.2, hw - 1.2].forEach((sideX, si) => {
                    if (si === 1 && p === 0) return; // Cutaway side gap so you can walk in from the dunes!
                    const colShaft = new THREE.Mesh(
                        sculptSandstone(new THREE.CylinderGeometry(0.68, 0.92, height * 0.88, 7, 4), 0.09, 1.4, seed + p * 3 + si),
                        materials.paleSandstone
                    );
                    colShaft.position.set(sideX, height * 0.42, p * (depth * 0.3));
                    colShaft.castShadow = true;
                    vault.add(colShaft);

                    const lotusCap = new THREE.Mesh(
                        sculptSandstone(new THREE.ConeGeometry(1.25, 1.1, 7, 2), 0.08, 1.8, seed + p + 12),
                        materials.weatheredTerracotta
                    );
                    lotusCap.rotation.x = Math.PI;
                    lotusCap.position.set(sideX, height * 0.86, p * (depth * 0.3));
                    vault.add(lotusCap);
                });
            }

            // Broken Roof Lintel Slabs + Golden Sand Cone Pouring In Through the Skylight!
            const roofSlab = createTrapezoidBlock(width * 0.78, width * 0.74, 0.9, depth * 0.55, depth * 0.52, materials.paleSandstone, seed + 20);
            roofSlab.position.set(-width * 0.08, height * 0.95, -depth * 0.18);
            vault.add(roofSlab);

            const sandCone = new THREE.Mesh(
                sculptSandstone(new THREE.ConeGeometry(3.2, 2.6, 9, 3), 0.28, 0.8, seed + 21),
                new THREE.MeshStandardMaterial({ color: 0xf4c96b, roughness: 0.86, flatShading: true })
            );
            sandCone.position.set(hw * 0.35, 1.1, -hd * 0.3);
            vault.add(sandCone);

            // Glowing Turquoise Solar Relic Pedestal Inside the Sun-Vault
            const altar = createTrapezoidBlock(1.7, 1.1, 1.8, 1.7, 1.1, materials.obsidianBasalt, seed + 24);
            altar.position.set(0, 0.8, -hd * 0.25);
            vault.add(altar);

            const relic = new THREE.Mesh(
                sculptSandstone(new THREE.OctahedronGeometry(0.76, 0), 0.08, 2.2, seed + 25),
                materials.turquoiseRelicGlow
            );
            relic.position.set(0, 2.4, -hd * 0.25);
            vault.add(relic);

            const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
            [[-hw + 1.8, hd], [hw - 1.8, hd]].forEach(loc => {
                solidColliders.push({
                    x: cx + loc[0] * cosR + loc[1] * sinR,
                    z: cz - loc[0] * sinR + loc[1] * cosR,
                    r: 1.75
                });
            });
        }

        buildSunkenSunVault(66, 72, 16, 14, 8.2, 0.52, 101);
        buildSunkenSunVault(98, 74, 15.5, 13.5, 7.8, -0.62, 119);
        buildSunkenSunVault(82, 104, 17.5, 14.5, 8.8, 3.05, 137);

        // Half-Buried Fallen Pharaoh/Sun-Guardian Colossus Head & Obelisk in Central Ruins Courtyard!
        (function buildFallenColossus() {
            const rx = 82, rz = 84;
            const ry = getWalkableSandHeight(rx, rz).y;
            const colossus = new THREE.Group();
            colossus.position.set(rx, ry + 1.2, rz);
            colossus.rotation.set(0.32, -0.65, 0.24);
            worldGroup.add(colossus);

            // Nemes headdress + faceted weathered sandstone face emerging from the sand!
            const headdress = createTrapezoidBlock(6.4, 4.8, 5.2, 5.2, 4.2, materials.paleSandstone, 160);
            colossus.add(headdress);

            const faceBlock = createTrapezoidBlock(3.6, 3.1, 4.2, 3.8, 3.4, materials.weatheredTerracotta, 161);
            faceBlock.position.set(0, -0.2, 1.4);
            colossus.add(faceBlock);

            const crownCobra = new THREE.Mesh(
                sculptSandstone(new THREE.OctahedronGeometry(0.85, 0), 0.1, 2.0, 162),
                materials.lapisGoldTrim
            );
            crownCobra.position.set(0, 2.4, 2.1);
            colossus.add(crownCobra);

            solidColliders.push({ x: rx, z: rz, r: 3.4 });

            const ruinsGlow = new THREE.PointLight(0x2dd4bf, 1.65, 48);
            ruinsGlow.position.set(rx, ry + 5.5, rz);
            worldGroup.add(ruinsGlow);
        })();

        // --- PART 2: AL-MIRAJ OASIS BAZAAR & EMERALD LAGOON (0, 0) ---
        let oasisWaterMesh = null;
        const clothAwnings = [];

        function buildMudbrickBazaarHouse(cx, cz, scale = 1.0, hasWindTower = true, rotY = 0, seed = 1) {
            const gy = getWalkableSandHeight(cx, cz).y;
            const house = new THREE.Group();
            house.position.set(cx, gy - 0.5, cz);
            house.rotation.y = rotY;
            worldGroup.add(house);

            const w = 7.2 * scale, d = 6.6 * scale, h = 5.4 * scale;

            // Battered Ochre Mudbrick Main Dwelling
            const body = createTrapezoidBlock(w, w * 0.88, h, d, d * 0.88, materials.paleSandstone, seed);
            body.position.y = h * 0.48;
            house.add(body);

            // Sculpted Terracotta Onion/Beehive Desert Dome Roof
            const domeGeom = sculptSandstone(new THREE.SphereGeometry(w * 0.38, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), 0.14, 0.9, seed + 2);
            const dome = new THREE.Mesh(domeGeom, materials.weatheredTerracotta);
            dome.position.y = h * 0.94;
            dome.castShadow = true;
            house.add(dome);

            const brassFinial = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.3, 6), materials.lapisGoldTrim);
            brassFinial.position.y = h * 0.94 + w * 0.42;
            house.add(brassFinial);

            // Traditional Desert Wind-Catcher Tower (Malqaf / Badgir)
            if (hasWindTower) {
                const tw = w * 0.34, th = h * 1.48;
                const tower = createTrapezoidBlock(tw, tw * 0.86, th, tw, tw * 0.86, materials.paleSandstone, seed + 5);
                tower.position.set(-w * 0.26, th * 0.48, -d * 0.22);
                house.add(tower);

                const ventDark = new THREE.Mesh(new THREE.BoxGeometry(tw * 0.92, 1.1, tw * 0.55), materials.obsidianBasalt);
                ventDark.position.set(-w * 0.26, th * 0.86, -d * 0.22);
                house.add(ventDark);
            }

            // Warm Glowing Arched Lattice Window
            const winGlow = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, h * 0.36, d * 0.94), materials.solarFlameGlow);
            winGlow.position.y = h * 0.46;
            house.add(winGlow);

            // Colorful Woven Bazaar Cloth Awning Stretching Out Front (animated by wind!)
            const awningColors = [0xdc2626, 0xd97706, 0x0d9488, 0x9333ea];
            const awGeom = new THREE.PlaneGeometry(w * 0.88, 3.4 * scale, 6, 4);
            awGeom.rotateX(-Math.PI * 0.42);
            const awning = new THREE.Mesh(
                awGeom,
                new THREE.MeshStandardMaterial({
                    color: awningColors[seed % awningColors.length],
                    roughness: 0.75,
                    side: THREE.DoubleSide,
                    flatShading: true
                })
            );
            awning.position.set(0, h * 0.62, d * 0.58);
            awning.castShadow = true;
            house.add(awning);
            clothAwnings.push({ geom: awGeom, baseY: Float32Array.from(awGeom.attributes.position.array), seed });

            solidColliders.push({ x: cx, z: cz, r: w * 0.54 });
        }

        (function buildOasisBazaarDistrict() {
            // Shimmering Translucent Emerald Oasis Lagoon in the Sunken Basin (-4, 6)
            const lagoonY = 8.4;
            const waterGeom = sculptSandstone(new THREE.CylinderGeometry(18.5, 15.5, 1.4, 24, 2), 0.14, 0.45, 201);
            oasisWaterMesh = new THREE.Mesh(waterGeom, materials.oasisWater);
            oasisWaterMesh.position.set(-4, lagoonY, 6);
            worldGroup.add(oasisWaterMesh);

            const lagoonLight = new THREE.PointLight(0x14b8a6, 1.85, 46);
            lagoonLight.position.set(-4, lagoonY + 3.5, 6);
            worldGroup.add(lagoonLight);

            // Ring of Mudbrick Bazaar Houses, Spice Stalls & Wind-Catcher Towers Framing the Oasis!
            const bazaarLayout = [
                [24, -14, 1.08, true, -0.85],
                [32, 8, 1.15, true, -1.55],
                [22, 28, 1.0, false, -2.35],
                [-2, 34, 1.12, true, 3.1],
                [-28, 22, 0.96, false, 2.1],
                [-26, -12, 1.05, true, 0.95],
                [6, -28, 1.18, true, 0.12]
            ];
            bazaarLayout.forEach((b, i) => buildMudbrickBazaarHouse(b[0], b[1], b[2], b[3], b[4], 210 + i * 13));
        })();

        // --- PART 3: THE SOLAR ZIGGURAT & SAND-VORTEX BOSS CRATER (-88, -80) ---
        let solarEyeGroup = null;
        let bossSundialGroup = null;

        (function buildSolarZigguratAndBossCrater() {
            // 1. Monumental 4-Tier Stepped Solar Ziggurat on the NW High Mesa (-112, -104)
            const zx = -112, zz = -104;
            const zy = getWalkableSandHeight(zx, zz).y;
            const ziggurat = new THREE.Group();
            ziggurat.position.set(zx, zy - 1.2, zz);
            ziggurat.rotation.y = Math.PI * 0.25; // Directly overlooks the Sand-Vortex Boss Crater!
            worldGroup.add(ziggurat);

            let curH = 0;
            for (let t = 0; t < 4; t++) {
                const w = 32 - t * 6.4;
                const tierH = 5.6 - t * 0.45;
                const mat = t % 2 === 0 ? materials.paleSandstone : materials.weatheredTerracotta;
                const stepTier = createTrapezoidBlock(w, w * 0.88, tierH, w, w * 0.88, mat, 310 + t);
                stepTier.position.y = curH + tierH * 0.5;
                ziggurat.add(stepTier);
                curH += tierH - 0.2;
            }

            // Grand Central Ceremonial Staircase Spine Cutting Up the Ziggurat Front!
            const stairSpine = createTrapezoidBlock(7.2, 4.8, 21, 18, 6, materials.obsidianBasalt, 320);
            stairSpine.position.set(0, 9.2, 11.5);
            stairSpine.rotation.x = -0.52;
            ziggurat.add(stairSpine);

            // Blazing Levitating Golden Solar Prism & Rotating Sun-Rings Above Ziggurat Summit!
            solarEyeGroup = new THREE.Group();
            solarEyeGroup.position.set(0, curH + 8.5, 0);
            ziggurat.add(solarEyeGroup);

            const prismCore = new THREE.Mesh(
                sculptSandstone(new THREE.OctahedronGeometry(3.8, 0), 0.18, 1.2, 325),
                materials.solarFlameGlow
            );
            solarEyeGroup.add(prismCore);

            const outerRing = new THREE.Mesh(
                sculptSandstone(new THREE.TorusGeometry(7.2, 0.55, 6, 16), 0.12, 1.5, 326),
                materials.lapisGoldTrim
            );
            solarEyeGroup.add(outerRing);

            const innerRing = new THREE.Mesh(
                sculptSandstone(new THREE.TorusGeometry(5.2, 0.42, 6, 14), 0.1, 1.8, 327),
                materials.obsidianBasalt
            );
            innerRing.rotation.x = Math.PI * 0.5;
            solarEyeGroup.add(innerRing);

            solidColliders.push({ x: zx, z: zz, r: 14.5 });

            // 2. Whirlpool Sand-Vortex BOSS CRATER ARENA (-72, -64)
            const ax = -72, az = -64;
            const ay = getWalkableSandHeight(ax, az).y;

            // Giant Curved Fossil/Sandstone Rib-Monoliths & Flaming Solar Cauldrons Ringing the Boss Crater!
            const ribCount = 12;
            for (let m = 0; m < ribCount; m++) {
                const ang = (m / ribCount) * Math.PI * 2;
                if (Math.abs(ang - (-2.35)) < 0.42 || Math.abs(ang - 0.78) < 0.42) continue;

                const mx = ax + Math.cos(ang) * 27.5;
                const mz = az + Math.sin(ang) * 27.5;
                const my = getWalkableSandHeight(mx, mz).y;
                const mH = 11.5 + (m % 3) * 4.0;

                const rib = createTrapezoidBlock(2.8, 0.85, mH, 2.2, 0.75, m % 2 === 0 ? materials.paleSandstone : materials.obsidianBasalt, 350 + m);
                rib.position.set(mx, my + mH * 0.42, mz);
                rib.lookAt(ax, my + mH * 0.85, az);
                rib.rotateX(Math.PI * 0.38); // Dramatically curves inward like a giant desert colossus ribcage!
                worldGroup.add(rib);

                solidColliders.push({ x: mx, z: mz, r: 1.85 });
            }

            // Ancient Rotating Sun-Dial Boss Seal Half-Submerged in Center of the Sand-Vortex!
            bossSundialGroup = new THREE.Group();
            bossSundialGroup.position.set(ax, ay + 0.18, az);
            worldGroup.add(bossSundialGroup);

            const dialRing = new THREE.Mesh(
                sculptSandstone(new THREE.TorusGeometry(6.8, 0.65, 6, 16), 0.14, 1.4, 380),
                materials.obsidianBasalt
            );
            dialRing.rotation.x = Math.PI * 0.5;
            bossSundialGroup.add(dialRing);

            for (let r = 0; r < 8; r++) {
                const ra = (r / 8) * Math.PI * 2;
                const glyph = new THREE.Mesh(
                    sculptSandstone(new THREE.OctahedronGeometry(1.25, 0), 0.12, 1.8, 390 + r),
                    r % 2 === 0 ? materials.solarFlameGlow : materials.lapisGoldTrim
                );
                glyph.scale.set(1.8, 0.3, 0.55);
                glyph.position.set(Math.cos(ra) * 5.2, 0.1, Math.sin(ra) * 5.2);
                glyph.rotation.y = -ra;
                bossSundialGroup.add(glyph);
            }

            const bossGlow = new THREE.PointLight(0xff8c1a, 2.4, 58);
            bossGlow.position.set(ax, ay + 7.5, az);
            worldGroup.add(bossGlow);
        })();

        /* =========================================================================
           8. WIND-SWAYING LOW-POLY OASIS DATE PALMS & SAGUARO DESERT CACTI
           ========================================================================= */
        const windUniforms = {
            uTime: { value: 0 },
            uWindStrength: { value: 1.0 }
        };

        function makeDesertWindMat(colorHex, emissiveHex, rough) {
            const mat = new THREE.MeshStandardMaterial({
                color: colorHex,
                emissive: emissiveHex,
                emissiveIntensity: 0.18,
                roughness: rough,
                metalness: 0.04,
                flatShading: true,
                side: THREE.DoubleSide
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
                    vec4 wOrig = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                    float hW = pow(max(0.0, transformed.y) / 9.5, 1.55);
                    float ph = uTime * 1.15 + wOrig.x * 0.045 + wOrig.z * 0.038;
                    float swayX = (sin(ph) * 0.78 + sin(ph * 2.1 + 1.2) * 0.28) * uWindStrength;
                    float swayZ = (cos(ph * 0.85 + wOrig.z * 0.04) * 0.44) * uWindStrength;
                    float frondFlutter = sin(uTime * 3.2 + transformed.x * 1.8 + wOrig.x) * 0.11 * hW * uWindStrength;
                    transformed.x += swayX * hW * 1.35;
                    transformed.z += swayZ * hW * 1.05;
                    transformed.y += frondFlutter - abs(swayX) * hW * 0.1;
                    `
                );
            };
            return mat;
        }

        const palmTrunkMat = makeDesertWindMat(0x6e472b, 0x1f1005, 0.88);
        const palmFrondMat = makeDesertWindMat(0x2d7a47, 0x0a2914, 0.65);
        const cactusMat = makeDesertWindMat(0x3f7d42, 0x0e2610, 0.72);

        function plantDatePalm(wx, wz, scale = 1.0, seed = 1) {
            const gh = getWalkableSandHeight(wx, wz);
            if (gh.y < -100) return;

            const palm = new THREE.Group();
            palm.position.set(wx, gh.y - 0.3, wz);
            palm.rotation.y = (seed * 2.3) % (Math.PI * 2);
            palm.scale.setScalar(scale);
            worldGroup.add(palm);

            // Graceful Curved Segmented Date Palm Trunk
            const trunkH = 7.8;
            const trunkG = new THREE.CylinderGeometry(0.28, 0.56, trunkH, 7, 8);
            const tPos = trunkG.attributes.position;
            for (let i = 0; i < tPos.count; i++) {
                const vy = Math.max(0, tPos.getY(i) + trunkH * 0.5);
                const bend = Math.pow(vy / trunkH, 1.8) * 1.45;
                tPos.setXYZ(i, tPos.getX(i) + bend, vy, tPos.getZ(i));
            }
            sculptSandstone(trunkG, 0.07, 1.8, seed);
            const trunk = new THREE.Mesh(trunkG, palmTrunkMat);
            trunk.castShadow = true;
            palm.add(trunk);

            // Crown of 7 Arching Low-Poly Feathery Palm Fronds + Golden Date Clusters!
            const crownX = 1.45, crownY = trunkH - 0.15;
            for (let f = 0; f < 7; f++) {
                const fa = (f / 7) * Math.PI * 2 + seed * 0.4;
                const frondG = new THREE.BoxGeometry(0.85, 0.14, 3.8, 2, 1, 5);
                const fPos = frondG.attributes.position;
                for (let k = 0; k < fPos.count; k++) {
                    const vz = Math.max(0, fPos.getZ(k) + 1.9); // 0..3.8 outward
                    const normZ = vz / 3.8;
                    const archY = Math.sin(normZ * Math.PI * 0.82) * 0.85 - Math.pow(normZ, 2.2) * 1.15;
                    const taper = 1.0 - normZ * 0.72;
                    fPos.setXYZ(k, fPos.getX(k) * taper, fPos.getY(k) + archY, vz);
                }
                frondG.rotateY(fa);
                frondG.translate(crownX, crownY, 0);
                frondG.computeVertexNormals();
                const frond = new THREE.Mesh(frondG, palmFrondMat);
                frond.castShadow = true;
                palm.add(frond);
            }
        }

        function plantSaguaroCactus(wx, wz, scale = 1.0, seed = 1) {
            const gh = getWalkableSandHeight(wx, wz);
            if (gh.y < -100 || gh.y < 8.8) return;
            for (let i = 0; i < solidColliders.length; i++) {
                if (Math.hypot(wx - solidColliders[i].x, wz - solidColliders[i].z) < solidColliders[i].r + 2.8) return;
            }

            const cac = new THREE.Group();
            cac.position.set(wx, gh.y - 0.2, wz);
            cac.rotation.y = seed * 1.7;
            cac.scale.setScalar(scale);
            worldGroup.add(cac);

            const mainStem = new THREE.Mesh(
                sculptSandstone(new THREE.CylinderGeometry(0.38, 0.46, 4.4, 7, 4), 0.05, 2.0, seed),
                cactusMat
            );
            mainStem.position.y = 2.2;
            mainStem.castShadow = true;
            cac.add(mainStem);

            [-1, 1].forEach((side, si) => {
                if (si === 1 && seed % 3 === 0) return;
                const armH = 1.6 + si * 0.4;
                const arm = new THREE.Mesh(
                    sculptSandstone(new THREE.CylinderGeometry(0.26, 0.3, armH, 6, 2), 0.04, 2.2, seed + si + 3),
                    cactusMat
                );
                arm.position.set(side * 0.72, 2.1 + si * 0.5, 0);
                arm.castShadow = true;
                cac.add(arm);

                const joint = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.38, 0.38), cactusMat);
                joint.position.set(side * 0.42, 1.45 + si * 0.5, 0);
                cac.add(joint);
            });
        }

        const ambientSandMotes = [];
        (function populateDesertFloraAndWindDust() {
            // Lush Ring of Swaying Date Palms Framing the Emerald Oasis Lagoon!
            for (let p = 0; p < 18; p++) {
                const ang = (p / 18) * Math.PI * 2 + 0.2;
                const rad = 16.5 + (p % 3) * 3.8;
                plantDatePalm(-4 + Math.cos(ang) * rad, 6 + Math.sin(ang) * rad, 0.88 + (p % 4) * 0.14, p + 1);
            }

            // Scattered Saguaro Cacti & Desert Palms Across Ruins & Ziggurat Outskirts
            let s = 30;
            DESERT_PARTS.forEach(part => {
                const count = part.id === 'oasis' ? 14 : 22;
                for (let i = 0; i < count; i++) {
                    const a = (i / count) * Math.PI * 2 + fbm3D(i, part.seed, 0, 2);
                    const rad = (0.52 + ((i * 29) % 40) / 100) * 0.9;
                    const wx = part.cx + Math.cos(a) * part.rx * rad;
                    const wz = part.cz + Math.sin(a) * part.rz * rad;
                    if (part.id === 'oasis' && i % 2 === 0) {
                        plantDatePalm(wx, wz, 0.85 + (i % 3) * 0.15, s++);
                    } else {
                        plantSaguaroCactus(wx, wz, 0.85 + (i % 4) * 0.16, s++);
                    }
                }
            });

            // Ambient Wind-Blown Sirocco Golden Dust Motes Across the Dunes
            const moteG = new THREE.TetrahedronGeometry(0.15, 0);
            const moteM = new THREE.MeshBasicMaterial({ color: 0xffe4a3, transparent: true, opacity: 0.62 });
            for (let m = 0; m < 170; m++) {
                const mesh = new THREE.Mesh(moteG, moteM);
                mesh.position.set(
                    (Math.random() - 0.5) * 260,
                    Math.random() * 52 + 2,
                    (Math.random() - 0.5) * 260
                );
                scene.add(mesh);
                ambientSandMotes.push({
                    mesh,
                    seed: Math.random() * 100,
                    speed: 3.8 + Math.random() * 3.2
                });
            }
        })();

        /* =========================================================================
           9. LOW-POLY SAND ROLLER COASTER NETWORK (WITH 360° GOLDEN SUN-RING LOOPS!)
           - Track A (Dune-Viper Solar Loop Coaster): Oasis Bazaar -> Plunges into Sun-Vault
             Canyon -> Giant 360° Golden Sun-Ring Loop #1 -> Threads Sandstone Rib-Arch ->
             High-Speed Desert Spiral Climb -> 360° Vertical Loop #2 -> Solar Ziggurat!
           - Track B (Oasis Canyon Return Coaster): Solar Ziggurat -> Sweeps Boss Crater Rim ->
             Oasis Lagoon Skim -> Sunken Sun-Vault Ruins!
           ========================================================================= */
        const coasterTracks = [];

        function append360SandLoop(pts, center, forwardDir, radius, rightShift = 6.5, steps = 24) {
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

        function buildSandCoasterTrack(id, name, controlPts, loopWindows) {
            const curve = new THREE.CatmullRomCurve3(controlPts, false, 'catmullrom', 0.32);
            const totalLength = curve.getLength();
            const segs = Math.floor(totalLength * 1.45);
            const cols = 8;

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

            // Sandstone Half-Pipe Chute Lined with Deformable Golden Sand!
            const vCount = (segs + 1) * (cols + 1);
            const positions = new Float32Array(vCount * 3);
            const basePositions = new Float32Array(vCount * 3);
            const colors = new Float32Array(vCount * 3);
            const troughCarve = new Float32Array(vCount);
            const indices = [];

            const halfW = 2.85, wallH = 1.45;
            for (let i = 0; i <= segs; i++) {
                const f = frames[i];
                for (let j = 0; j <= cols; j++) {
                    const idx = i * (cols + 1) + j;
                    const s = (j / cols) * 2 - 1;
                    const uLift = Math.pow(Math.abs(s), 2.15) * wallH;
                    const facet = fbm3D(f.p.x * 0.28 + s * 2, f.p.y * 0.28, f.p.z * 0.28, 2) * 0.14;

                    const vx = f.p.x + f.right.x * (s * halfW) + f.up.x * (uLift + facet);
                    const vy = f.p.y + f.right.y * (s * halfW) + f.up.y * (uLift + facet);
                    const vz = f.p.z + f.right.z * (s * halfW) + f.up.z * (uLift + facet);

                    positions[idx * 3 + 0] = vx;
                    positions[idx * 3 + 1] = vy;
                    positions[idx * 3 + 2] = vz;
                    basePositions[idx * 3 + 0] = vx;
                    basePositions[idx * 3 + 1] = vy;
                    basePositions[idx * 3 + 2] = vz;

                    // Golden sand bed in center -> Carved terracotta-gold sandstone rails on outer rims!
                    const edge = Math.abs(s);
                    colors[idx * 3 + 0] = lerp(0.97, 0.72, edge);
                    colors[idx * 3 + 1] = lerp(0.82, 0.38, edge);
                    colors[idx * 3 + 2] = lerp(0.46, 0.18, edge);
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

            const troughMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.68,
                metalness: 0.12,
                emissive: 0x361605,
                emissiveIntensity: 0.2,
                flatShading: true,
                side: THREE.DoubleSide
            });

            const troughMesh = new THREE.Mesh(troughGeom, troughMat);
            troughMesh.castShadow = true;
            troughMesh.receiveShadow = true;
            worldGroup.add(troughMesh);

            // Glowing Solar-Gold Booster Chevrons & Sandstone Support Trestles
            const chevMat = new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.DoubleSide });
            for (let i = 6; i < segs - 5; i += 10) {
                const f = frames[i];
                if (f.tan.y > 0.12 || f.inLoop || i % 20 === 0) {
                    const cg = new THREE.Group();
                    cg.position.copy(f.p).addScaledVector(f.up, 0.32);
                    cg.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.right, f.up, f.tan));

                    const bL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.3), chevMat);
                    bL.position.set(-0.44, 0, 0); bL.rotation.y = 0.52;
                    const bR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.3), chevMat);
                    bR.position.set(0.44, 0, 0); bR.rotation.y = -0.52;
                    cg.add(bL, bR);
                    worldGroup.add(cg);
                }
            }

            // Egyptian Solar Pylon Coaster Launch Portal!
            const startF = frames[0];
            const gate = new THREE.Group();
            gate.position.copy(startF.p);
            gate.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(startF.right, startF.up, startF.tan));
            worldGroup.add(gate);

            const pL = createTrapezoidBlock(1.4, 0.85, 6.4, 1.4, 0.85, materials.paleSandstone, 601);
            pL.position.set(-3.2, 2.9, 0);
            const pR = createTrapezoidBlock(1.4, 0.85, 6.4, 1.4, 0.85, materials.paleSandstone, 602);
            pR.position.set(3.2, 2.9, 0);
            const lintel = createTrapezoidBlock(8.6, 9.4, 1.15, 1.8, 2.1, materials.lapisGoldTrim, 603);
            lintel.position.set(0, 6.2, 0);
            const sunRing = new THREE.Mesh(
                sculptSandstone(new THREE.TorusGeometry(2.35, 0.28, 6, 14), 0.06, 2.0, 604),
                materials.solarFlameGlow
            );
            sunRing.rotation.x = Math.PI * 0.5;
            sunRing.position.set(0, 0.36, 0);
            gate.add(pL, pR, lintel, sunRing);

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

        (function buildDesertCoasterNetwork() {
            // TRACK A: DUNE-VIPER SOLAR LOOP COASTER
            const startAY = getWalkableSandHeight(16, 20).y + 0.55;
            const endAY = getWalkableSandHeight(-46, -54).y + 0.7;

            const ptsA = [
                new THREE.Vector3(16, startAY, 20),       // Launch Portal in Oasis Bazaar!
                new THREE.Vector3(38, 2, 46),             // Steep sand-chute plunge off Oasis cliff!
                new THREE.Vector3(58, -14, 66),           // Dives right beneath Sun-Vault canyon arches!
                new THREE.Vector3(82, -8, 52)
            ];

            // GIANT 360° VERTICAL SUN-RING LOOP #1 (36m tall!)
            append360SandLoop(
                ptsA,
                new THREE.Vector3(92, -6, 26),
                new THREE.Vector3(0.15, 0, -0.98),
                18.0,
                6.6,
                24
            );

            ptsA.push(
                new THREE.Vector3(88, 12, -4),
                new THREE.Vector3(64, 24, -32),           // Upward solar booster climb!
                new THREE.Vector3(32, 14, -56),
                new THREE.Vector3(8, 16, -64)
            );

            // HIGH-ALTITUDE 360° VERTICAL DESERT LOOP #2 (39m tall!)
            append360SandLoop(
                ptsA,
                new THREE.Vector3(-12, 16, -68),
                new THREE.Vector3(-0.92, 0, -0.39),
                19.5,
                6.8,
                24
            );

            ptsA.push(
                new THREE.Vector3(-30, 26, -66),
                new THREE.Vector3(-38, 32, -60),          // Final upward solar boost ramp!
                new THREE.Vector3(-46, endAY, -54)        // Arrives smoothly at the Solar Ziggurat Overlook!
            );

            buildSandCoasterTrack('trackA', 'Dune-Viper Solar Loop Coaster', ptsA, [[0.12, 0.44], [0.58, 0.89]]);

            // Monumental Weathered Sandstone Archway framing Track A at (88, 12, -4)
            const archGroup = new THREE.Group();
            archGroup.position.set(88, 12, -4);
            archGroup.rotation.y = Math.atan2(-24, -28);
            worldGroup.add(archGroup);

            const aL = createTrapezoidBlock(2.8, 1.7, 16, 2.6, 1.6, materials.paleSandstone, 620);
            aL.position.set(-5.4, 2, 0);
            const aR = createTrapezoidBlock(2.8, 1.7, 16, 2.6, 1.6, materials.paleSandstone, 621);
            aR.position.set(5.4, 2, 0);
            const aTop = createTrapezoidBlock(15.2, 16.4, 2.2, 3.6, 4.2, materials.weatheredTerracotta, 622);
            aTop.position.set(0, 10.6, 0);
            const aBase = createTrapezoidBlock(7.5, 2.2, 13, 4.8, 1.8, materials.canyonBedrock, 623);
            aBase.position.set(0, -11.5, 0);
            archGroup.add(aL, aR, aTop, aBase);

            // TRACK B: OASIS CANYON RETURN COASTER
            const startBY = getWalkableSandHeight(-58, -36).y + 0.55;
            const endBY = getWalkableSandHeight(58, 62).y + 0.7;

            const ptsB = [
                new THREE.Vector3(-58, startBY, -36),     // Launch Portal near Boss Crater South Rim
                new THREE.Vector3(-92, 24, -34),          // Sweeps dramatically around Boss Crater!
                new THREE.Vector3(-86, 14, 4),
                new THREE.Vector3(-48, 8, 28),            // Skims past the Emerald Oasis Lagoon & Palms!
                new THREE.Vector3(-8, 14, 44),            // Boosts over the Oasis Bazaar southern ridge!
                new THREE.Vector3(26, 2, 62),             // Plunges down into the Sun-Vault Dunes!
                new THREE.Vector3(58, endBY, 62)          // Lands at the Sunken Sun-Vault Ruins!
            ];

            buildSandCoasterTrack('trackB', 'Oasis Canyon Return Coaster', ptsB, []);
        })();
worldGroup.add(grainGroup); return {group:worldGroup,sample:(x,z)=>getWalkableSandHeight(x,z).y,update:t=>{windUniforms.uTime.value=t;}};
}
