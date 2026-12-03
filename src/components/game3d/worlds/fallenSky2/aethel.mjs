// Extracted from owner-supplied environment preview; native scene factory, no demo renderer.
export function createAethelgard(THREE){

        // ------------------------------------------------------------------------
        // 1. DETERMINISTIC MATH, SEEDED PRNG & 3D MULTI-OCTAVE NOISE ENGINE
        // ------------------------------------------------------------------------
        function clamp(v, min, max) {
            return v < min ? min : (v > max ? max : v);
        }
        function lerp(a, b, t) {
            return a + (b - a) * t;
        }
        function smoothstep(edge0, edge1, x) {
            const t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
            return t * t * (3.0 - 2.0 * t);
        }

        class SeededRandom {
            constructor(seed = 1337) {
                this.s = seed % 2147483647;
                if (this.s <= 0) this.s += 2147483646;
            }
            next() {
                this.s = (this.s * 16807) % 2147483647;
                return (this.s - 1) / 2147483646;
            }
            range(min, max) {
                return min + (max - min) * this.next();
            }
            int(min, max) {
                return Math.floor(this.range(min, max + 1));
            }
        }

        const rng = new SeededRandom(42079);

        function hash3(ix, iy, iz) {
            let n = ix * 374761393 + iy * 668265263 + iz * 1274126177;
            n = (n ^ (n >> 13)) * 1274126177;
            return ((n ^ (n >> 16)) >>> 0) / 4294967295.0;
        }

        function noise3D(x, y, z) {
            const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
            const fx = x - ix, fy = y - iy, fz = z - iz;
            const ux = fx * fx * (3.0 - 2.0 * fx);
            const uy = fy * fy * (3.0 - 2.0 * fy);
            const uz = fz * fz * (3.0 - 2.0 * fz);

            const n000 = hash3(ix, iy, iz);
            const n100 = hash3(ix + 1, iy, iz);
            const n010 = hash3(ix, iy + 1, iz);
            const n110 = hash3(ix + 1, iy + 1, iz);
            const n001 = hash3(ix, iy, iz + 1);
            const n101 = hash3(ix + 1, iy, iz + 1);
            const n011 = hash3(ix, iy + 1, iz + 1);
            const n111 = hash3(ix + 1, iy + 1, iz + 1);

            const nx00 = lerp(n000, n100, ux);
            const nx10 = lerp(n010, n110, ux);
            const nx01 = lerp(n001, n101, ux);
            const nx11 = lerp(n011, n111, ux);

            const nxy0 = lerp(nx00, nx10, uy);
            const nxy1 = lerp(nx01, nx11, uy);

            return lerp(nxy0, nxy1, uz) * 2.0 - 1.0; // -1 .. +1
        }

        function fbm3(x, y, z, octaves = 3) {
            let sum = 0.0;
            let amp = 0.5;
            let freq = 1.0;
            let norm = 0.0;
            for (let i = 0; i < octaves; i++) {
                sum += noise3D(x * freq, y * freq, z * freq) * amp;
                norm += amp;
                freq *= 2.03;
                amp *= 0.5;
            }
            return sum / norm;
        }

        function ridgedNoise3(x, y, z, octaves = 3) {
            let sum = 0.0;
            let amp = 0.5;
            let freq = 1.0;
            let norm = 0.0;
            for (let i = 0; i < octaves; i++) {
                const n = 1.0 - Math.abs(noise3D(x * freq, y * freq, z * freq));
                sum += (n * n) * amp;
                norm += amp;
                freq *= 2.11;
                amp *= 0.5;
            }
            return sum / norm;
        }

        // ------------------------------------------------------------------------
        // 2. FLOATING SKY ARCHIPELAGO DEFINITIONS & ZERO-FLAT HEIGHTFIELD ENGINE
        // ------------------------------------------------------------------------
        const ISLANDS = [
            {
                id: 'agora',
                type: 'agora',
                name: 'The Shattered Agora',
                subtitle: 'Ancient Civilization Hub',
                cx: 0,
                cz: 0,
                rx: 34,
                rz: 31,
                baseY: 2.0,
                depth: 27,
                seed: 11.3
            },
            {
                id: 'sundial',
                type: 'sundial',
                name: 'The Sundial Sanctum',
                subtitle: 'Western Chrono-Observatory',
                cx: -72,
                cz: -26,
                rx: 24,
                rz: 23,
                baseY: 14.2,
                depth: 24,
                seed: 47.9
            },
            {
                id: 'terrace',
                type: 'terrace',
                name: 'The Whispering Terrace',
                subtitle: 'Overgrown Colonnade Gardens',
                cx: 74,
                cz: -18,
                rx: 28,
                rz: 26,
                baseY: 10.2,
                depth: 25,
                seed: 83.4
            },
            {
                id: 'boss',
                type: 'boss',
                name: "Sovereign's Crucible",
                subtitle: 'Grand Astral Boss Arena',
                cx: 0,
                cz: -118,
                rx: 43,
                rz: 41,
                baseY: 23.5,
                depth: 36,
                seed: 137.2
            }
        ];

        function getIslandRadialFactor(isl, wx, wz) {
            const dx = (wx - isl.cx) / isl.rx;
            const dz = (wz - isl.cz) / isl.rz;
            const angle = Math.atan2(dz, dx);
            const rawR = Math.hypot(dx, dz);
            const warp = fbm3(
                Math.cos(angle) * 1.8 + isl.seed,
                Math.sin(angle) * 1.8 - isl.seed,
                rawR * 1.4,
                3
            ) * 0.22;
            return rawR / (1.0 + warp);
        }

        function sampleIslandSurfaceHeight(isl, wx, wz) {
            const rNorm = getIslandRadialFactor(isl, wx, wz);
            if (rNorm > 1.0) return null;

            // Multi-octave organic terrain swells so ZERO surfaces are ever flat
            const broadSwell = fbm3(wx * 0.045 + isl.seed, 0.5, wz * 0.045 - isl.seed, 3) * 2.45;
            const rockyDetail = ridgedNoise3(wx * 0.13 - isl.seed, 1.3, wz * 0.13 + isl.seed, 2) * 0.85;
            const microUndulation = noise3D(wx * 0.32, isl.seed, wz * 0.32) * 0.22;

            let h = isl.baseY + broadSwell + rockyDetail + microUndulation;

            if (isl.type === 'agora') {
                const distCenter = Math.hypot(wx - isl.cx, wz - isl.cz);
                const terraceCrown = Math.cos(clamp(distCenter / 26.0, 0, 1) * Math.PI * 0.5) * 1.65;
                h += terraceCrown;
            } else if (isl.type === 'sundial') {
                const crown = (1.0 - smoothstep(0.0, 0.88, rNorm)) * 3.1;
                h += crown;
            } else if (isl.type === 'terrace') {
                const hill = Math.sin((wx - isl.cx) * 0.11) * Math.cos((wz - isl.cz) * 0.11) * 1.85;
                h += hill + 0.9;
            } else if (isl.type === 'boss') {
                // Vast open Boss Fight Arena: organically crowned & weathered bedrock bowl
                // with sunken runic grooves and a raised craggy perimeter lip (never dead-flat!)
                const distC = Math.hypot(wx - isl.cx, wz - isl.cz);
                const arenaBowl = smoothstep(10.0, 35.0, distC) * 2.15 - 0.55;
                const runicSwell = Math.sin(distC * 0.34) * 0.24;
                h = isl.baseY + broadSwell * 0.48 + (rockyDetail - 0.4) * 0.52 + microUndulation * 0.8 + arenaBowl + runicSwell;
            }

            // Natural weathered cliff-rim bevel roll-off near island edges
            if (rNorm > 0.82) {
                const rimDrop = Math.pow((rNorm - 0.82) / 0.18, 1.75) * 4.2;
                h -= rimDrop;
            }
            return h;
        }

        function getTerrainNormal(isl, wx, wz) {
            const eps = 0.45;
            const hc = sampleIslandSurfaceHeight(isl, wx, wz) ?? isl.baseY;
            const hx = sampleIslandSurfaceHeight(isl, wx + eps, wz) ?? (hc - 0.6);
            const hz = sampleIslandSurfaceHeight(isl, wx, wz + eps) ?? (hc - 0.6);
            return new THREE.Vector3(hc - hx, eps, hc - hz).normalize();
        }

        // Spatial stone & monument surface colliders so the Traveler walks atop flagstones & fallen boulders
        const stoneColliders = [];
        function addStoneCollider(x, z, r, topY, slopeX = 0, slopeZ = 0) {
            stoneColliders.push({ x, z, r, topY, slopeX, slopeZ });
        }

        function getSolidWorldHeight(wx, wz) {
            let bestY = -Infinity;
            let hitIsland = null;

            for (let i = 0; i < ISLANDS.length; i++) {
                const isl = ISLANDS[i];
                if (Math.abs(wx - isl.cx) > isl.rx * 1.45 || Math.abs(wz - isl.cz) > isl.rz * 1.45) continue;
                const h = sampleIslandSurfaceHeight(isl, wx, wz);
                if (h !== null && h > bestY) {
                    bestY = h;
                    hitIsland = isl;
                }
            }

            for (let i = 0; i < stoneColliders.length; i++) {
                const sc = stoneColliders[i];
                const dx = wx - sc.x;
                const dz = wz - sc.z;
                const d2 = dx * dx + dz * dz;
                if (d2 < sc.r * sc.r) {
                    const distFrac = Math.sqrt(d2) / sc.r;
                    const dome = Math.cos(distFrac * Math.PI * 0.5) * 0.18;
                    const sy = sc.topY + dx * sc.slopeX + dz * sc.slopeZ + dome;
                    if (sy > bestY && sy - bestY < 3.2) {
                        bestY = sy;
                    }
                }
            }

            return { y: bestY, island: hitIsland };
        }

        // ------------------------------------------------------------------------
        // 3. THREE.JS SCENE, TRANSPARENT ALPHA RENDERER & GOLDEN-HOUR LIGHTING
        //    No skybox, no fog, and transparent clear alpha for external compositing
        // ------------------------------------------------------------------------
const scene = new THREE.Scene();

        // Shared Sun & Time Uniforms (No Skybox Mesh)
        const skyUniforms = {
            uSunDir: { value: new THREE.Vector3(0.55, 0.44, -0.71).normalize() },
            uTime: { value: 0 }
        };

        // Lighting Setup: Hemisphere Bounce + Warm Sun Shadow Caster + Cool Rim Light
        const hemiLight = new THREE.HemisphereLight(0x9ed2ff, 0x5c4b3b, 0.78);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xffe4b5, 1.38);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.width = 2048;
        sunLight.shadow.mapSize.height = 2048;
        sunLight.shadow.camera.near = 10;
        sunLight.shadow.camera.far = 380;
        const shadowD = 145;
        sunLight.shadow.camera.left = -shadowD;
        sunLight.shadow.camera.right = shadowD;
        sunLight.shadow.camera.top = shadowD;
        sunLight.shadow.camera.bottom = -shadowD;
        sunLight.shadow.bias = -0.0005;
        scene.add(sunLight);
        scene.add(sunLight.target);

        const rimLight = new THREE.DirectionalLight(0x63d2ff, 0.35);
        rimLight.position.set(-90, 50, 90);
        scene.add(rimLight);

        function updateSunElevation(deg) {
            const rad = THREE.MathUtils.degToRad(deg);
            const azimuth = THREE.MathUtils.degToRad(-38);
            const dir = new THREE.Vector3(
                Math.cos(rad) * Math.sin(azimuth),
                Math.sin(rad),
                Math.cos(rad) * Math.cos(azimuth)
            ).normalize();

            skyUniforms.uSunDir.value.copy(dir);
            sunLight.position.copy(dir).multiplyScalar(195).add(new THREE.Vector3(0, 10, -45));
            sunLight.target.position.set(0, 8, -45);
            sunLight.target.updateMatrixWorld();

            // Warm golden-hour color shift at lower angles
            const warmth = 1.0 - clamp((deg - 6) / 62, 0, 1);
            sunLight.color.setHSL(0.095 - warmth * 0.035, 0.75, 0.78 - warmth * 0.12);
        }
        updateSunElevation(26);

        // ------------------------------------------------------------------------
        // 4. PROCEDURAL ISLAND MESH GENERATOR (CRAGGY TOPS & TAPERING UNDERSIDES)
        //    Every single triangle is faceted, noise-sculpted, and vertex-colored.
        // ------------------------------------------------------------------------
        const islandGroup = new THREE.Group();
        scene.add(islandGroup);

        // Shared Vertex-Colored Low-Poly Terrain & Stone Material
        const terrainMaterial = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.05,
            flatShading: true
        });

        const stoneMaterial = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.08,
            flatShading: true
        });

        function buildFloatingIslandMesh(isl) {
            // Polar/Concentric sculpted topology so cliff edges & undersides taper naturally to jagged stalactites
            const radialRings = isl.type === 'boss' ? 38 : 30;
            const angularSegs = isl.type === 'boss' ? 76 : 60;
            const underRings = 16;

            const positions = [];
            const colors = [];
            const indices = [];

            const cGrassSoil = new THREE.Color(0x496132);
            const cLushMoss = new THREE.Color(0x3a5829);
            const cDryOchre = new THREE.Color(0x7c6f52);
            const cWarmStone = new THREE.Color(0x76736c);
            const cDarkCrag = new THREE.Color(0x3d3c42);
            const cAbyssRock = new THREE.Color(0x272830);
            const cBossRunic = new THREE.Color(0x63605b);
            const tmpCol = new THREE.Color();

            // Helper to compute exact outer boundary point for a given angle
            function getEdgeRadiusAtAngle(theta) {
                // Binary search along ray for rNorm == 1.0
                let lo = 0.3, hi = 1.65;
                for (let k = 0; k < 12; k++) {
                    const mid = (lo + hi) * 0.5;
                    const tx = isl.cx + Math.cos(theta) * isl.rx * mid;
                    const tz = isl.cz + Math.sin(theta) * isl.rz * mid;
                    if (getIslandRadialFactor(isl, tx, tz) < 1.0) lo = mid;
                    else hi = mid;
                }
                return (lo + hi) * 0.5;
            }

            const edgeRadii = new Float32Array(angularSegs);
            for (let a = 0; a < angularSegs; a++) {
                const theta = (a / angularSegs) * Math.PI * 2;
                edgeRadii[a] = getEdgeRadiusAtAngle(theta);
            }

            // Vertex 0: Center vertex of island top
            const centerH = sampleIslandSurfaceHeight(isl, isl.cx, isl.cz);
            positions.push(isl.cx, centerH, isl.cz);
            if (isl.type === 'boss') tmpCol.copy(cBossRunic).lerp(cDryOchre, 0.35);
            else tmpCol.copy(cGrassSoil);
            colors.push(tmpCol.r, tmpCol.g, tmpCol.b);

            // Top surface rings (1 .. radialRings)
            for (let r = 1; r <= radialRings; r++) {
                const frac = r / radialRings;
                for (let a = 0; a < angularSegs; a++) {
                    const theta = (a / angularSegs) * Math.PI * 2;
                    // Subtle tangential jitter so triangles never form neat concentric grid lines
                    const jitterTheta = theta + noise3D(r * 0.4, a * 0.4, isl.seed) * 0.032;
                    const maxR = edgeRadii[a] * 0.995;
                    const radScale = frac * maxR;

                    const wx = isl.cx + Math.cos(jitterTheta) * isl.rx * radScale;
                    const wz = isl.cz + Math.sin(jitterTheta) * isl.rz * radScale;
                    const wy = sampleIslandSurfaceHeight(isl, wx, wz) ?? (isl.baseY - 4.0);

                    positions.push(wx, wy, wz);

                    // Procedural botanical & geological vertex coloring
                    const nrm = getTerrainNormal(isl, wx, wz);
                    const slope = 1.0 - clamp(nrm.y, 0, 1);
                    const microTone = fbm3(wx * 0.18, wy * 0.18, wz * 0.18, 2) * 0.5 + 0.5;

                    if (isl.type === 'boss') {
                        // Ancient scorched & lichen-crusted bedrock arena coloring
                        const distC = Math.hypot(wx - isl.cx, wz - isl.cz);
                        const ringBand = Math.abs(Math.sin(distC * 0.34));
                        tmpCol.copy(cBossRunic).lerp(cDryOchre, microTone * 0.55);
                        if (ringBand < 0.16 && distC < 33) {
                            // Subtle golden-cyan mineral veins in the sunken runic grooves
                            tmpCol.lerp(new THREE.Color(0x88998c), 0.45);
                        }
                        if (frac > 0.76 || slope > 0.24) {
                            tmpCol.lerp(cDarkCrag, clamp(slope * 1.8 + (frac - 0.75) * 1.4, 0, 0.85));
                        }
                    } else {
                        // Soil, lush moss pockets, sunlit olive turf, and exposed stone crags on steep slopes
                        tmpCol.copy(cGrassSoil).lerp(cLushMoss, microTone * 0.65);
                        if (isl.type === 'agora' && frac < 0.48) {
                            tmpCol.lerp(cDryOchre, (1.0 - frac * 2.0) * 0.52);
                        }
                        if (slope > 0.17 || frac > 0.86) {
                            const rockBlend = clamp((slope - 0.14) * 3.4 + Math.max(0, frac - 0.85) * 4.5, 0, 1);
                            tmpCol.lerp(cWarmStone, rockBlend);
                        }
                    }
                    colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
                }
            }

            // Underside rocky stalactite cone rings (radialRings + 1 .. radialRings + underRings)
            for (let u = 1; u <= underRings; u++) {
                const uFrac = u / underRings; // 0 -> cliff rim, 1 -> bottom craggy tip
                for (let a = 0; a < angularSegs; a++) {
                    const theta = (a / angularSegs) * Math.PI * 2;
                    const maxR = edgeRadii[a] * 0.995;

                    // Jagged inward tapering with rocky ledges & stalactite ribs
                    const rib = ridgedNoise3(Math.cos(theta) * 2.4 + isl.seed, uFrac * 3.5, Math.sin(theta) * 2.4, 3);
                    const taper = Math.pow(1.0 - uFrac, 0.72) * (0.86 + rib * 0.28);

                    const wx = isl.cx + Math.cos(theta) * isl.rx * maxR * taper + noise3D(u, a * 0.3, isl.seed) * 1.1;
                    const wz = isl.cz + Math.sin(theta) * isl.rz * maxR * taper + noise3D(a * 0.3, u, isl.seed) * 1.1;

                    const rimX = isl.cx + Math.cos(theta) * isl.rx * maxR;
                    const rimZ = isl.cz + Math.sin(theta) * isl.rz * maxR;
                    const rimY = sampleIslandSurfaceHeight(isl, rimX, rimZ) ?? (isl.baseY - 4.0);

                    const stalactiteSpikes = Math.pow(rib, 2.0) * 7.5 * Math.sin(uFrac * Math.PI);
                    const wy = rimY - Math.pow(uFrac, 1.15) * isl.depth - stalactiteSpikes;

                    positions.push(wx, wy, wz);

                    tmpCol.copy(cWarmStone)
                        .lerp(cDarkCrag, clamp(uFrac * 1.25, 0, 1))
                        .lerp(cAbyssRock, clamp((uFrac - 0.45) * 1.5, 0, 1));
                    colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
                }
            }

            // Bottom-most jagged apex vertex
            const bottomVertexIndex = positions.length / 3;
            positions.push(
                isl.cx + noise3D(isl.seed, 1, 2) * 2.2,
                isl.baseY - isl.depth - 6.5,
                isl.cz + noise3D(2, 1, isl.seed) * 2.2
            );
            colors.push(cAbyssRock.r, cAbyssRock.g, cAbyssRock.b);

            // Center fan triangles
            for (let a = 0; a < angularSegs; a++) {
                const nextA = (a + 1) % angularSegs;
                indices.push(0, 1 + nextA, 1 + a);
            }

            // Concentric ring quads (top + underside)
            const totalRings = radialRings + underRings;
            for (let r = 1; r < totalRings; r++) {
                const ringStart = 1 + (r - 1) * angularSegs;
                const nextRingStart = 1 + r * angularSegs;
                for (let a = 0; a < angularSegs; a++) {
                    const nextA = (a + 1) % angularSegs;
                    const i0 = ringStart + a;
                    const i1 = ringStart + nextA;
                    const i2 = nextRingStart + a;
                    const i3 = nextRingStart + nextA;
                    indices.push(i0, i1, i2);
                    indices.push(i1, i3, i2);
                }
            }

            // Cap bottom apex
            const lastRingStart = 1 + (totalRings - 1) * angularSegs;
            for (let a = 0; a < angularSegs; a++) {
                const nextA = (a + 1) % angularSegs;
                indices.push(lastRingStart + a, lastRingStart + nextA, bottomVertexIndex);
            }

            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
            geom.setIndex(indices);
            geom.computeVertexNormals();

            const mesh = new THREE.Mesh(geom, terrainMaterial);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            islandGroup.add(mesh);

            // Add hanging ancient roots & floating under-cliff stone shards beneath each island
            buildIslandUnderRootsAndShards(isl);
        }

        // Hanging gnarled roots & drifting stone fragments under the sky islands
        const driftingDebris = [];

        function buildIslandUnderRootsAndShards(isl) {
            const rootMat = new THREE.MeshStandardMaterial({
                color: 0x4b3b2c,
                roughness: 0.92,
                flatShading: true
            });

            const rootCount = 10;
            for (let i = 0; i < rootCount; i++) {
                const ang = rng.range(0, Math.PI * 2);
                const rad = rng.range(0.45, 0.85);
                const rx = isl.cx + Math.cos(ang) * isl.rx * rad;
                const rz = isl.cz + Math.sin(ang) * isl.rz * rad;
                const startY = isl.baseY - isl.depth * rng.range(0.35, 0.72);
                const len = rng.range(6, 15);

                const pts = [];
                for (let s = 0; s <= 5; s++) {
                    const f = s / 5;
                    pts.push(new THREE.Vector3(
                        rx + Math.sin(f * 5.0 + i) * 1.4,
                        startY - f * len,
                        rz + Math.cos(f * 4.3 - i) * 1.4
                    ));
                }
                const curve = new THREE.CatmullRomCurve3(pts);
                const tubeGeo = new THREE.TubeGeometry(curve, 8, rng.range(0.22, 0.48), 5, false);
                // Taper & perturb root vertices so it's gnarled, never tubular
                const pos = tubeGeo.attributes.position;
                for (let v = 0; v < pos.count; v++) {
                    const vy = pos.getY(v);
                    const t = clamp((startY - vy) / len, 0, 1);
                    const p = curve.getPoint(clamp(t, 0, 1));
                    const shrink = 1.0 - t * 0.85;
                    const nx = p.x + (pos.getX(v) - p.x) * shrink + noise3D(v * 0.4, i, 1.2) * 0.14;
                    const nz = p.z + (pos.getZ(v) - p.z) * shrink + noise3D(1.2, i, v * 0.4) * 0.14;
                    pos.setXYZ(v, nx, vy, nz);
                }
                tubeGeo.computeVertexNormals();
                const rootMesh = new THREE.Mesh(tubeGeo, rootMat);
                islandGroup.add(rootMesh);
            }

            // Orbiting / suspended cyclopean debris boulders around island flanks (react to Time Scrub!)
            const shardCount = isl.type === 'boss' ? 20 : 10;
            for (let i = 0; i < shardCount; i++) {
                const ang = rng.range(0, Math.PI * 2);
                const dist = Math.max(isl.rx, isl.rz) * rng.range(1.06, 1.35);
                const yOff = isl.baseY + rng.range(-isl.depth * 0.28, 9);
                const stone = createCyclopeanStoneMesh(
                    rng.range(1.0, 2.8),
                    rng.range(0.8, 2.6),
                    rng.range(1.0, 2.5),
                    i * 13.7 + isl.seed,
                    0.25
                );
                stone.castShadow = true;
                scene.add(stone);
                driftingDebris.push({
                    mesh: stone,
                    cx: isl.cx,
                    cz: isl.cz,
                    baseAngle: ang,
                    dist,
                    baseY: yOff,
                    orbitSpeed: rng.range(0.03, 0.09) * (rng.next() > 0.5 ? 1 : -1),
                    bobFreq: rng.range(0.5, 1.3),
                    rotVel: new THREE.Vector3(rng.range(-0.25, 0.25), rng.range(-0.3, 0.3), rng.range(-0.2, 0.2))
                });
            }
        }

        // ------------------------------------------------------------------------
        // 5. CYCLOPEAN STONE & MEGALITHIC ARCHITECTURE BUILDER (STONES, NEVER BRICKS!)
        //    Every stone is sculpted from an icosahedron/dodecahedron with Voronoi-like
        //    planar fracture cuts, 3D noise chipping, moss AO, and zero flat faces.
        // ------------------------------------------------------------------------
        function createCyclopeanStoneGeometry(sx, sy, sz, seedOffset = 0, mossAmount = 0.45, detail = 1) {
            // Start from an organic polyhedron (never a BoxGeometry!)
            const baseGeo = new THREE.IcosahedronGeometry(1.0, detail);
            // Convert to non-indexed for crisp faceted stone normals and rich per-vertex coloring
            const geo = baseGeo.toNonIndexed();
            const pos = geo.attributes.position;
            const colors = new Float32Array(pos.count * 3);

            // Generate 5 random fracture planes to carve megalithic/chiseled boulder facets
            const sRng = new SeededRandom(Math.floor((seedOffset + 17.31) * 1000));
            const planes = [];
            for (let p = 0; p < 5; p++) {
                const n = new THREE.Vector3(
                    sRng.range(-1, 1),
                    sRng.range(-0.85, 0.85),
                    sRng.range(-1, 1)
                ).normalize();
                planes.push({ n, d: sRng.range(0.66, 0.88) });
            }

            const cStoneBase = new THREE.Color().setHSL(
                0.10 + sRng.range(-0.02, 0.02),
                0.08 + sRng.range(0, 0.06),
                0.44 + sRng.range(-0.06, 0.07)
            );
            const cStoneHighlight = cStoneBase.clone().offsetHSL(0.01, 0.03, 0.13);
            const cStoneShadow = cStoneBase.clone().offsetHSL(0.02, 0.02, -0.17);
            const cMoss = new THREE.Color(0x4a6630);
            const cLichen = new THREE.Color(0x8e9468);
            const v = new THREE.Vector3();
            const col = new THREE.Color();

            for (let i = 0; i < pos.count; i++) {
                v.fromBufferAttribute(pos, i);

                // Softly compress against random fracture planes for megalithic carved boulder feel
                for (let p = 0; p < planes.length; p++) {
                    const dot = v.dot(planes[p].n);
                    if (dot > planes[p].d) {
                        v.addScaledVector(planes[p].n, -(dot - planes[p].d) * 0.72);
                    }
                }

                // Multi-octave 3D stone chipping & uneven surface swells (NEVER flat!)
                const n1 = fbm3(v.x * 1.9 + seedOffset, v.y * 1.9 - seedOffset, v.z * 1.9, 3);
                const n2 = ridgedNoise3(v.x * 3.7 - seedOffset, v.y * 3.7, v.z * 3.7 + seedOffset, 2);
                const displace = 1.0 + n1 * 0.28 + (n2 - 0.5) * 0.14;

                v.x *= sx * displace;
                v.y *= sy * displace;
                v.z *= sz * displace;

                // Subtle organic twist/asymmetry
                v.x += Math.sin(v.y * 0.9 + seedOffset) * sx * 0.06;
                v.z += Math.cos(v.y * 0.8 - seedOffset) * sz * 0.06;

                pos.setXYZ(i, v.x, v.y, v.z);

                // Weathering, bottom ambient occlusion, lichen & top-surface moss
                const upness = clamp(v.y / Math.max(0.001, sy), -1, 1);
                col.copy(cStoneBase);
                if (upness < -0.15) {
                    col.lerp(cStoneShadow, clamp((-upness - 0.15) * 1.1, 0, 0.85));
                } else {
                    col.lerp(cStoneHighlight, clamp(upness * 0.55, 0, 0.5));
                }

                const mossNoise = fbm3(v.x * 1.2 + seedOffset, v.y * 1.2, v.z * 1.2, 2) * 0.5 + 0.5;
                if (upness > 0.28 && mossAmount > 0.01 && mossNoise > (1.0 - mossAmount)) {
                    col.lerp(mossNoise > 0.72 ? cMoss : cLichen, clamp((upness - 0.25) * 1.35, 0, 0.82));
                }

                colors[i * 3] = col.r;
                colors[i * 3 + 1] = col.g;
                colors[i * 3 + 2] = col.b;
            }

            geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            geo.computeVertexNormals();
            return geo;
        }

        function createCyclopeanStoneMesh(sx, sy, sz, seedOffset = 0, mossAmount = 0.45, detail = 1) {
            const geo = createCyclopeanStoneGeometry(sx, sy, sz, seedOffset, mossAmount, detail);
            const mesh = new THREE.Mesh(geo, stoneMaterial);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            return mesh;
        }

        // Tree exclusion zones so grass & trees respect stone monuments & open boss floor
        const treeExclusions = []; // { x, z, r }
        const architectureGroup = new THREE.Group();
        scene.add(architectureGroup);

        // Helper: Place an uneven organic flagstone cluster on the terrain
        function placeFlagstoneCluster(isl, cx, cz, count, spread, moss = 0.35) {
            for (let i = 0; i < count; i++) {
                const ang = rng.range(0, Math.PI * 2);
                const d = Math.sqrt(rng.next()) * spread;
                const sx = cx + Math.cos(ang) * d;
                const sz = cz + Math.sin(ang) * d;
                const h = sampleIslandSurfaceHeight(isl, sx, sz);
                if (h === null) continue;

                const nrm = getTerrainNormal(isl, sx, sz);
                const radX = rng.range(0.9, 2.3);
                const radZ = rng.range(0.9, 2.2);
                const thick = rng.range(0.26, 0.52);

                const stone = createCyclopeanStoneMesh(radX, thick, radZ, sx * 1.7 + sz * 3.1 + i, moss, 1);
                stone.position.set(sx, h + thick * 0.32, sz);

                // Align loosely to terrain normal + slight weathered tilt
                const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm);
                stone.quaternion.copy(q);
                stone.rotateY(rng.range(0, Math.PI * 2));
                stone.rotateX(rng.range(-0.08, 0.08));
                stone.rotateZ(rng.range(-0.08, 0.08));
                architectureGroup.add(stone);

                addStoneCollider(sx, sz, Math.max(radX, radZ) * 0.85, h + thick * 0.55, -nrm.x * 0.35, -nrm.z * 0.35);
            }
        }

        // Helper: Build a crooked Megalithic Stone Archway / Trilithon (stacked boulders, never bricks!)
        function placeMegalithicArch(isl, x, z, yaw, scale = 1.0, broken = false) {
            const h = sampleIslandSurfaceHeight(isl, x, z);
            if (h === null) return;
            treeExclusions.push({ x, z, r: 5.2 * scale });

            const group = new THREE.Group();
            group.position.set(x, h, z);
            group.rotation.y = yaw;

            const span = 2.6 * scale;
            const pillarH = 3.8 * scale;

            // Left stacked cyclopean pillar boulders (2 irregular megaliths)
            const leftBase = createCyclopeanStoneMesh(1.05 * scale, pillarH * 0.55, 0.95 * scale, x + 11.2, 0.45, 1);
            leftBase.position.set(-span, pillarH * 0.42, 0);
            leftBase.rotation.set(rng.range(-0.06, 0.06), rng.range(0, 3), rng.range(-0.07, 0.04));
            group.add(leftBase);

            const leftTop = createCyclopeanStoneMesh(0.92 * scale, pillarH * 0.48, 0.88 * scale, x + 23.4, 0.55, 1);
            leftTop.position.set(-span + 0.08 * scale, pillarH * 1.15, 0.05 * scale);
            leftTop.rotation.set(rng.range(-0.05, 0.05), rng.range(0, 3), rng.range(-0.05, 0.07));
            group.add(leftTop);

            // Right stacked cyclopean pillar boulders
            const rightBase = createCyclopeanStoneMesh(1.08 * scale, pillarH * 0.58, 0.96 * scale, z + 37.9, 0.45, 1);
            rightBase.position.set(span, pillarH * 0.44, 0);
            rightBase.rotation.set(rng.range(-0.06, 0.06), rng.range(0, 3), rng.range(-0.04, 0.07));
            group.add(rightBase);

            if (!broken) {
                const rightTop = createCyclopeanStoneMesh(0.9 * scale, pillarH * 0.46, 0.86 * scale, z + 51.1, 0.55, 1);
                rightTop.position.set(span - 0.06 * scale, pillarH * 1.15, -0.04 * scale);
                rightTop.rotation.set(rng.range(-0.05, 0.05), rng.range(0, 3), rng.range(-0.06, 0.05));
                group.add(rightTop);

                // Massive uneven curved capstone boulder across top
                const lintel = createCyclopeanStoneMesh(span * 1.38, 0.88 * scale, 1.15 * scale, x * z + 71.5, 0.68, 2);
                lintel.position.set(0, pillarH * 1.66, 0);
                lintel.rotation.z = rng.range(-0.05, 0.05);
                lintel.rotation.x = rng.range(-0.04, 0.04);
                group.add(lintel);
            } else {
                // Collapsed lintel resting at an angle on the uneven ground beside the pillar
                const fallen = createCyclopeanStoneMesh(span * 1.1, 0.82 * scale, 1.05 * scale, x + 99.1, 0.72, 1);
                fallen.position.set(span * 0.55, 0.75 * scale, 1.6 * scale);
                fallen.rotation.set(0.24, 0.42, -0.38);
                group.add(fallen);
                addStoneCollider(
                    x + Math.cos(yaw) * span * 0.55,
                    z - Math.sin(yaw) * span * 0.55,
                    1.9 * scale,
                    h + 1.15 * scale
                );
            }

            architectureGroup.add(group);
        }

        // Helper: Build a Ruined Cyclopean Stone Dwelling / Dry-Stone Shelter (irregular fitted boulders)
        function placeRuinedStoneDwelling(isl, cx, cz, radius = 5.2, doorwayAngle = 0) {
            const baseH = sampleIslandSurfaceHeight(isl, cx, cz);
            if (baseH === null) return;
            treeExclusions.push({ x: cx, z: cz, r: radius + 3.2 });

            // Uneven flagstone hearth floor
            placeFlagstoneCluster(isl, cx, cz, 12, radius * 0.82, 0.4);

            // Ring of dry-stacked irregular boulders with collapsed gaps (NEVER uniform bricks!)
            const wallStones = 16;
            for (let i = 0; i < wallStones; i++) {
                const ang = (i / wallStones) * Math.PI * 2 + rng.range(-0.06, 0.06);
                // Leave doorway gap and a collapsed ruin breach
                const dDoor = Math.atan2(Math.sin(ang - doorwayAngle), Math.cos(ang - doorwayAngle));
                if (Math.abs(dDoor) < 0.48) continue;

                const wx = cx + Math.cos(ang) * radius + rng.range(-0.25, 0.25);
                const wz = cz + Math.sin(ang) * radius + rng.range(-0.25, 0.25);
                const wh = sampleIslandSurfaceHeight(isl, wx, wz);
                if (wh === null) continue;

                // Vary height organically so parts of the wall have tumbled down over millennia
                const collapseWave = Math.sin(ang * 2.3 + cx) * 0.5 + 0.5;
                const layers = collapseWave > 0.35 ? (collapseWave > 0.72 ? 3 : 2) : 1;

                let curY = wh;
                for (let l = 0; l < layers; l++) {
                    const bw = rng.range(1.05, 1.55) * (1.0 - l * 0.1);
                    const bh = rng.range(0.68, 1.05);
                    const bd = rng.range(0.85, 1.22);
                    const boulder = createCyclopeanStoneMesh(bw, bh, bd, wx * 3.1 + wz * 1.7 + l * 19, 0.52, 1);
                    curY += bh * 0.62;
                    boulder.position.set(
                        wx + rng.range(-0.12, 0.12),
                        curY,
                        wz + rng.range(-0.12, 0.12)
                    );
                    boulder.rotation.set(
                        rng.range(-0.09, 0.09),
                         -ang + Math.PI * 0.5 + rng.range(-0.22, 0.22),
                        rng.range(-0.09, 0.09)
                    );
                    architectureGroup.add(boulder);
                    curY += bh * 0.48;
                }
                addStoneCollider(wx, wz, 1.25, curY + 0.15);
            }
        }

        // Build all 4 Islands + Unique Civilization Monuments
        const rotatingCelestials = []; // Ancient halos/astrolabes driven by Time Flow!

        function populateWorldArchitecture() {
            ISLANDS.forEach((isl) => {
                buildFloatingIslandMesh(isl);
            });

            // --- ISLAND 1: THE SHATTERED AGORA (Spawn & Civilization Hub) ---
            const agora = ISLANDS[0];
            placeFlagstoneCluster(agora, 0, 0, 28, 12.5, 0.35);
            placeMegalithicArch(agora, 0, -16.5, 0.08, 1.28, false); // North Time-Gate Arch
            placeMegalithicArch(agora, -18.5, -6.5, 1.18, 1.05, false); // West Sundial-Stream Arch
            placeMegalithicArch(agora, 19.5, -5.0, -1.15, 1.05, true);  // East Whispering-Stream Broken Arch

            placeRuinedStoneDwelling(agora, -14, 13, 5.4, 0.7);
            placeRuinedStoneDwelling(agora, 15, 11, 5.0, -2.2);
            placeRuinedStoneDwelling(agora, 2, 20, 4.5, 3.1);

            // Central Shattered Chrono-Shrine (Tilted weathered stone pedestal + floating glowing time crystal shard)
            treeExclusions.push({ x: 0, z: 0, r: 6.5 });
            for (let s = 0; s < 3; s++) {
                const rScale = 3.2 - s * 0.78;
                const tier = createCyclopeanStoneMesh(rScale, 0.55, rScale * 0.94, 401 + s * 29, 0.45, 2);
                const centerH = sampleIslandSurfaceHeight(agora, 0, 0);
                tier.position.set(0, centerH + 0.35 + s * 0.58, 0);
                tier.rotation.set(rng.range(-0.05, 0.05), s * 1.1, rng.range(-0.05, 0.05));
                architectureGroup.add(tier);
                addStoneCollider(0, 0, rScale * 0.9, centerH + 0.62 + s * 0.58);
            }

            const shrineCoreMat = new THREE.MeshStandardMaterial({
                color: 0x7ef4ff,
                emissive: 0x2ba8c4,
                emissiveIntensity: 0.9,
                roughness: 0.2,
                metalness: 0.3,
                flatShading: true
            });
            const shrineCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 1), shrineCoreMat);
            // Perturb crystal so it's asymmetric
            const cPos = shrineCrystal.geometry.attributes.position;
            for (let i = 0; i < cPos.count; i++) {
                cPos.setXYZ(
                    i,
                    cPos.getX(i) * (0.75 + noise3D(i, 1, 2) * 0.25),
                    cPos.getY(i) * 1.65,
                    cPos.getZ(i) * (0.75 + noise3D(2, 1, i) * 0.25)
                );
            }
            shrineCrystal.geometry.computeVertexNormals();
            const agoraCenterY = sampleIslandSurfaceHeight(agora, 0, 0);
            shrineCrystal.position.set(0, agoraCenterY + 3.9, 0);
            scene.add(shrineCrystal);
            rotatingCelestials.push({ mesh: shrineCrystal, axis: 'y', speed: 0.7, bobBaseY: agoraCenterY + 3.9 });

            // --- ISLAND 2: THE SUNDIAL SANCTUM (Western High Observatory) ---
            const sundial = ISLANDS[1];
            const sunTopY = sampleIslandSurfaceHeight(sundial, sundial.cx, sundial.cz);
            treeExclusions.push({ x: sundial.cx, z: sundial.cz, r: 10.5 });
            placeFlagstoneCluster(sundial, sundial.cx, sundial.cz, 24, 10.5, 0.48);

            // Giant tilted stone gnomon spire & 7 radial hour monoliths
            const gnomon = createCyclopeanStoneMesh(1.4, 6.2, 2.2, 811.4, 0.4, 2);
            gnomon.position.set(sundial.cx, sunTopY + 3.4, sundial.cz - 0.8);
            gnomon.rotation.x = -0.46;
            gnomon.rotation.z = 0.08;
            architectureGroup.add(gnomon);

            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2 + 0.2;
                const mx = sundial.cx + Math.cos(a) * 11.2;
                const mz = sundial.cz + Math.sin(a) * 11.2;
                const mh = sampleIslandSurfaceHeight(sundial, mx, mz);
                if (mh === null) continue;
                const tall = rng.range(2.2, 4.4);
                const mono = createCyclopeanStoneMesh(0.95, tall, 0.82, 900 + i * 17, 0.55, 1);
                mono.position.set(mx, mh + tall * 0.55, mz);
                mono.rotation.set(rng.range(-0.16, 0.16), -a, rng.range(-0.14, 0.14));
                architectureGroup.add(mono);
                addStoneCollider(mx, mz, 1.15, mh + tall * 0.95);
            }

            // Floating stone astrolabe rings above the Sundial Sanctum
            const astroGroup = new THREE.Group();
            astroGroup.position.set(sundial.cx, sunTopY + 9.5, sundial.cz);
            scene.add(astroGroup);
            const ringMat = new THREE.MeshStandardMaterial({
                color: 0xd9b873,
                emissive: 0x5c3f12,
                emissiveIntensity: 0.45,
                roughness: 0.55,
                metalness: 0.45,
                flatShading: true
            });
            for (let r = 0; r < 2; r++) {
                const torus = new THREE.TorusGeometry(4.2 - r * 1.15, 0.24, 6, 22);
                const tPos = torus.attributes.position;
                for (let k = 0; k < tPos.count; k++) {
                    const jit = 1.0 + noise3D(tPos.getX(k) * 0.8, tPos.getY(k) * 0.8, r * 5.0) * 0.14;
                    tPos.setXYZ(k, tPos.getX(k) * jit, tPos.getY(k) * jit, tPos.getZ(k) * jit);
                }
                torus.computeVertexNormals();
                const rMesh = new THREE.Mesh(torus, ringMat);
                rMesh.rotation.set(r * 0.9 + 0.4, r * 0.6, 0.3);
                astroGroup.add(rMesh);
                rotatingCelestials.push({ mesh: rMesh, axis: r === 0 ? 'y' : 'x', speed: r === 0 ? 0.42 : -0.61 });
            }

            // --- ISLAND 3: THE WHISPERING TERRACE (Eastern Colonnade Gardens) ---
            const terrace = ISLANDS[2];
            placeFlagstoneCluster(terrace, terrace.cx - 4, terrace.cz + 2, 22, 11.0, 0.62);
            // Curved avenue of ancient crooked stone colonnades & broken arches
            for (let c = 0; c < 5; c++) {
                const ang = -0.9 + c * 0.48;
                const ax = terrace.cx + Math.cos(ang) * 14.5;
                const az = terrace.cz + Math.sin(ang) * 14.5;
                placeMegalithicArch(terrace, ax, az, -ang + Math.PI * 0.5, 0.92, c % 2 === 1);
            }
            placeRuinedStoneDwelling(terrace, terrace.cx + 9, terrace.cz - 11, 4.8, 2.3);

            // --- ISLAND 4: SOVEREIGN'S CRUCIBLE (GRAND OPEN BOSS FIGHT ARENA!) ---
            const boss = ISLANDS[3];
            // Keep the vast ~68m central arena open for epic boss combat while sculpting perimeter monoliths!
            treeExclusions.push({ x: boss.cx, z: boss.cz, r: 34.5 });

            // Embedded tilted uneven runic stone slabs forming two broken concentric arena rings
            for (let ring = 0; ring < 2; ring++) {
                const rad = ring === 0 ? 13.5 : 25.5;
                const count = ring === 0 ? 14 : 24;
                for (let i = 0; i < count; i++) {
                    if (rng.next() < 0.18) continue; // Organic weathered gaps
                    const a = (i / count) * Math.PI * 2 + rng.range(-0.05, 0.05);
                    const sx = boss.cx + Math.cos(a) * rad;
                    const sz = boss.cz + Math.sin(a) * rad;
                    const sh = sampleIslandSurfaceHeight(boss, sx, sz);
                    if (sh === null) continue;
                    const nrm = getTerrainNormal(boss, sx, sz);

                    const slab = createCyclopeanStoneMesh(
                        rng.range(1.5, 2.4),
                        rng.range(0.32, 0.55),
                        rng.range(1.1, 1.7),
                        1200 + ring * 100 + i * 7.3,
                        0.22,
                        1
                    );
                    slab.position.set(sx, sh + 0.16, sz);
                    slab.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm);
                    slab.rotateY(-a + rng.range(-0.15, 0.15));
                    slab.rotateX(rng.range(-0.07, 0.07));
                    architectureGroup.add(slab);
                    addStoneCollider(sx, sz, 1.75, sh + 0.34, -nrm.x * 0.3, -nrm.z * 0.3);
                }
            }

            // Southern Grand Entrance Threshold Gate to the Boss Arena
            placeMegalithicArch(boss, boss.cx, boss.cz + 34.5, 0.0, 1.65, false);

            // 12 Towering Jagged Perimeter Sentinel Monoliths ringing Sovereign's Crucible
            const sentinelCount = 12;
            for (let i = 0; i < sentinelCount; i++) {
                const a = (i / sentinelCount) * Math.PI * 2;
                // Leave clear entrance gap at South (a ~ PI/2)
                if (Math.abs(Math.atan2(Math.sin(a - Math.PI * 0.5), Math.cos(a - Math.PI * 0.5))) < 0.35) continue;

                const px = boss.cx + Math.cos(a) * 35.8;
                const pz = boss.cz + Math.sin(a) * 34.2;
                const ph = sampleIslandSurfaceHeight(boss, px, pz);
                if (ph === null) continue;

                const hScale = rng.range(5.8, 9.6);
                const monolith = createCyclopeanStoneMesh(
                    rng.range(1.6, 2.5),
                    hScale,
                    rng.range(1.4, 2.2),
                    1600 + i * 31.7,
                    0.32,
                    2
                );
                monolith.position.set(px, ph + hScale * 0.52, pz);
                // Dramatically lean slightly inward toward the Crucible center
                const inwardTilt = rng.range(0.06, 0.18);
                monolith.rotation.set(
                    Math.sin(a) * inwardTilt,
                    -a + rng.range(-0.25, 0.25),
                    -Math.cos(a) * inwardTilt
                );
                architectureGroup.add(monolith);
                addStoneCollider(px, pz, 2.1, ph + hScale * 0.9);
            }

            // Colossal Fractured Astral Boss Halo slowly rotating high above Sovereign's Crucible
            const bossHaloGroup = new THREE.Group();
            bossHaloGroup.position.set(boss.cx, boss.baseY + 26, boss.cz);
            scene.add(bossHaloGroup);

            const haloStoneSegments = 26;
            for (let i = 0; i < haloStoneSegments; i++) {
                if (i % 7 === 0) continue; // Fractured gaps in the ancient sky crown
                const a = (i / haloStoneSegments) * Math.PI * 2;
                const r = 22.0;
                const seg = createCyclopeanStoneMesh(2.2, rng.range(0.7, 1.4), 1.3, 2200 + i * 11, 0.05, 1);
                seg.position.set(Math.cos(a) * r, Math.sin(a * 3.0) * 0.8, Math.sin(a) * r);
                seg.rotation.y = -a + Math.PI * 0.5;
                seg.rotation.z = 0.18;
                bossHaloGroup.add(seg);
            }

            const innerChronoRing = new THREE.Mesh(
                new THREE.TorusGeometry(17.5, 0.28, 6, 48),
                new THREE.MeshBasicMaterial({ color: 0x80f5ff, transparent: true, opacity: 0.65 })
            );
            innerChronoRing.rotation.x = Math.PI * 0.5 + 0.14;
            bossHaloGroup.add(innerChronoRing);
            bossHaloGroup.rotation.x = 0.16;
            bossHaloGroup.rotation.z = -0.09;

            rotatingCelestials.push({ mesh: bossHaloGroup, axis: 'y', speed: 0.16 });

            // Scatter natural weathered boulders across all islands for rugged realism
            ISLANDS.forEach((isl, idx) => {
                const boulderTotal = isl.type === 'boss' ? 18 : 34;
                for (let b = 0; b < boulderTotal; b++) {
                    const ang = rng.range(0, Math.PI * 2);
                    const minFrac = isl.type === 'boss' ? 0.78 : 0.15;
                    const rad = rng.range(minFrac, 0.92);
                    const bx = isl.cx + Math.cos(ang) * isl.rx * rad;
                    const bz = isl.cz + Math.sin(ang) * isl.rz * rad;
                    const bh = sampleIslandSurfaceHeight(isl, bx, bz);
                    if (bh === null) continue;

                    const rx = rng.range(0.65, 2.2);
                    const ry = rng.range(0.5, 1.65);
                    const rz = rng.range(0.65, 2.1);
                    const rock = createCyclopeanStoneMesh(rx, ry, rz, idx * 300 + b * 13.3, 0.58, 1);
                    rock.position.set(bx, bh + ry * 0.38, bz);
                    rock.rotation.set(rng.range(-0.3, 0.3), rng.range(0, 6.28), rng.range(-0.3, 0.3));
                    architectureGroup.add(rock);
                    addStoneCollider(bx, bz, Math.max(rx, rz) * 0.78, bh + ry * 0.75);
                }
            });
        }

        populateWorldArchitecture();

        // ------------------------------------------------------------------------
        // 6. HIGH-DENSITY BOTANICAL GRASS SYSTEM (28,000+ CURVED TAPERED BLADES)
        //    Follows exact uneven terrain height & surface normals, wind waves,
        //    and bends organically around the player!
        // ------------------------------------------------------------------------
        const grassUniforms = {
            uTime: { value: 0 },
            uWindStrength: { value: 1.0 },
            uPlayerPos: { value: new THREE.Vector3(0, 5, 0) },
            uSunDir: skyUniforms.uSunDir
        };

        function buildRealisticGrassSystem() {
            // Custom 3-segment curved, tapered low-poly grass blade geometry (7 vertices, 5 triangles)
            const bladeGeo = new THREE.BufferGeometry();
            const w0 = 0.085, w1 = 0.062, w2 = 0.034;
            const h1 = 0.33, h2 = 0.68, h3 = 1.0;
            const c1 = 0.05, c2 = 0.15, c3 = 0.30; // Natural botanical arch

            const verts = new Float32Array([
                -w0, 0.0, 0.0,
                 w0, 0.0, 0.0,
                -w1, h1,  c1,
                 w1, h1,  c1,
                -w2, h2,  c2,
                 w2, h2,  c2,
                 0.0, h3, c3
            ]);
            const bladeUVy = new Float32Array([0.0, 0.0, 0.34, 0.34, 0.70, 0.70, 1.0]);
            const bladeIdx = [
                0, 1, 2,
                1, 3, 2,
                2, 3, 4,
                3, 5, 4,
                4, 5, 6
            ];

            bladeGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
            bladeGeo.setAttribute('aBladeHeight', new THREE.BufferAttribute(bladeUVy, 1));
            bladeGeo.setIndex(bladeIdx);
            bladeGeo.computeVertexNormals();

            const maxBlades = 30000;
            const matrices = [];
            const colorShades = [];

            const dummy = new THREE.Object3D();
            const upVec = new THREE.Vector3(0, 1, 0);
            const qAlign = new THREE.Quaternion();
            const qYaw = new THREE.Quaternion();

            // Distribute dense organic meadows across soil/moss pockets of all 4 islands
            let placed = 0;
            let attempts = 0;
            while (placed < maxBlades && attempts < maxBlades * 4) {
                attempts++;
                // Weight distribution across islands
                const pick = rng.next();
                const isl = pick < 0.34 ? ISLANDS[0]
                          : pick < 0.52 ? ISLANDS[1]
                          : pick < 0.86 ? ISLANDS[2]
                          : ISLANDS[3];

                const ang = rng.range(0, Math.PI * 2);
                const radFrac = isl.type === 'boss'
                    ? rng.range(0.66, 0.94) // Keep central boss bedrock clear, lush tufts on outer crags & crevices!
                    : Math.sqrt(rng.next()) * 0.93;

                const gx = isl.cx + Math.cos(ang) * isl.rx * radFrac;
                const gz = isl.cz + Math.sin(ang) * isl.rz * radFrac;

                const rNorm = getIslandRadialFactor(isl, gx, gz);
                if (rNorm > 0.92) continue;

                const gy = sampleIslandSurfaceHeight(isl, gx, gz);
                if (gy === null) continue;

                const nrm = getTerrainNormal(isl, gx, gz);
                if (nrm.y < 0.76) continue; // Steep rocky cliffs stay bare stone

                // Clumping noise for natural botanical meadow patches vs bare footpath trails
                const meadowDensity = fbm3(gx * 0.14 + 7.1, 0, gz * 0.14 - 3.4, 2) * 0.5 + 0.5;
                if (isl.type === 'agora' && Math.hypot(gx, gz) < 7.0 && meadowDensity < 0.58) continue;
                if (rng.next() > meadowDensity * 1.25) continue;

                dummy.position.set(gx, gy - 0.03, gz);
                qAlign.setFromUnitVectors(upVec, nrm);
                qYaw.setFromAxisAngle(upVec, rng.range(0, Math.PI * 2));
                dummy.quaternion.multiplyQuaternions(qAlign, qYaw);

                const bladeH = rng.range(0.45, 1.18) * (0.65 + meadowDensity * 0.65);
                const bladeW = rng.range(0.75, 1.35);
                dummy.scale.set(bladeW, bladeH, bladeW);
                dummy.updateMatrix();

                matrices.push(dummy.matrix.clone());
                // Botanical hue variation (0 = cool emerald moss, 1 = golden sunlit oat-grass)
                colorShades.push(clamp(meadowDensity + rng.range(-0.22, 0.22), 0, 1));
                placed++;
            }

            const grassMat = new THREE.ShaderMaterial({
                side: THREE.DoubleSide,
                lights: false,
                uniforms: {
                    uTime: grassUniforms.uTime,
                    uWindStrength: grassUniforms.uWindStrength,
                    uPlayerPos: grassUniforms.uPlayerPos,
                    uSunDir: grassUniforms.uSunDir
                },
                vertexShader: `
                    attribute float aBladeHeight;
                    attribute float aShade;
                    uniform float uTime;
                    uniform float uWindStrength;
                    uniform vec3 uPlayerPos;
                    varying float vH;
                    varying float vShade;
                    varying float vWindGlow;

                    void main() {
                        vH = aBladeHeight;
                        vShade = aShade;

                        vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                        vec3 localPos = position;

                        // Rolling sky-meadow wind waves + high-frequency flutter
                        float wavePhase = worldBase.x * 0.14 + worldBase.z * 0.11 - uTime * (1.85 * uWindStrength);
                        float gust = sin(wavePhase) * 0.65 + cos(wavePhase * 2.1 + worldBase.z * 0.25) * 0.35;
                        float bend = pow(aBladeHeight, 1.65) * uWindStrength;

                        vec4 wp = instanceMatrix * vec4(localPos, 1.0);
                        wp.x += (gust * 0.34 + 0.14 * uWindStrength) * bend;
                        wp.z += (cos(wavePhase * 0.85) * 0.22) * bend;
                        wp.y -= abs(gust) * 0.08 * bend;

                        // Interactive parting/trampling around the Traveler's feet
                        vec3 toBlade = wp.xyz - uPlayerPos;
                        float distXZ = length(toBlade.xz);
                        if (distXZ < 1.85 && abs(toBlade.y) < 2.2) {
                            float push = (1.0 - distXZ / 1.85) * pow(aBladeHeight, 1.2) * 0.85;
                            vec2 pushDir = normalize(toBlade.xz + vec2(0.0001));
                            wp.xz += pushDir * push;
                            wp.y -= push * 0.42;
                        }

                        vWindGlow = gust * 0.5 + 0.5;
                        vec4 mvPosition = viewMatrix * wp;
                        gl_Position = projectionMatrix * mvPosition;
                    }
                `,
                fragmentShader: `
                    uniform vec3 uSunDir;
                    varying float vH;
                    varying float vShade;
                    varying float vWindGlow;

                    void main() {
                        // Root-to-tip realistic botanical palette: earthy AO root -> lush olive/emerald -> sunlit ochre tip
                        vec3 rootCol = vec3(0.11, 0.17, 0.09);
                        vec3 midEmerald = vec3(0.24, 0.42, 0.18);
                        vec3 midOlive = vec3(0.38, 0.47, 0.20);
                        vec3 tipGold = vec3(0.74, 0.71, 0.36);

                        vec3 midCol = mix(midEmerald, midOlive, vShade);
                        vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.52, vH));
                        col = mix(col, tipGold, smoothstep(0.48, 1.0, vH) * (0.55 + vShade * 0.45));

                        // Subsurface sunlit wind sheen across rolling waves
                        col += vec3(0.14, 0.16, 0.05) * pow(vH, 2.0) * vWindGlow;

                        gl_FragColor = vec4(col, 1.0);
                    }
                `
            });

            bladeGeo.setAttribute('aShade', new THREE.InstancedBufferAttribute(new Float32Array(colorShades), 1));
            const instancedGrass = new THREE.InstancedMesh(bladeGeo, grassMat, placed);
            for (let i = 0; i < placed; i++) {
                instancedGrass.setMatrixAt(i, matrices[i]);
            }
            instancedGrass.instanceMatrix.needsUpdate = true;
            instancedGrass.frustumCulled = false;
            scene.add(instancedGrass);
        }

        buildRealisticGrassSystem();

        // ------------------------------------------------------------------------
        // 7. REALISTIC LOW-POLY ANCIENT GNARLED SKY-TREES (CEDAR / WIND-SWEPT OAK)
        //    Recursive twisted trunks, exposed surface roots, & swaying leaf canopies
        // ------------------------------------------------------------------------
        const treeCanopyUniforms = {
            uTime: grassUniforms.uTime,
            uWindStrength: grassUniforms.uWindStrength
        };

        const barkMaterial = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.93,
            metalness: 0.02,
            flatShading: true
        });

        const canopyMaterial = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.78,
            metalness: 0.04,
            flatShading: true
        });

        // Inject gentle wind sway into low-poly botanical foliage clusters
        canopyMaterial.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = treeCanopyUniforms.uTime;
            shader.uniforms.uWindStrength = treeCanopyUniforms.uWindStrength;
            shader.vertexShader = `
                uniform float uTime;
                uniform float uWindStrength;
            ` + shader.vertexShader.replace(
                '#include <begin_vertex>',
                `
                #include <begin_vertex>
                vec4 wp = modelMatrix * vec4(transformed, 1.0);
                float sway = sin(uTime * 1.55 + wp.x * 0.25 + wp.z * 0.22) * 0.16 * uWindStrength;
                float rustle = cos(uTime * 3.1 + wp.y * 0.8 + wp.x * 0.5) * 0.05 * uWindStrength;
                transformed.x += sway + rustle;
                transformed.z += sway * 0.65 - rustle;
                `
            );
        };

        function mergeBufferGeometriesSimple(geos) {
            let totalVerts = 0;
            for (const g of geos) totalVerts += g.attributes.position.count;
            const posArr = new Float32Array(totalVerts * 3);
            const normArr = new Float32Array(totalVerts * 3);
            const colArr = new Float32Array(totalVerts * 3);

            let offset = 0;
            for (const g of geos) {
                const p = g.attributes.position;
                const n = g.attributes.normal;
                const c = g.attributes.color;
                posArr.set(p.array, offset * 3);
                normArr.set(n.array, offset * 3);
                if (c) colArr.set(c.array, offset * 3);
                offset += p.count;
            }
            const merged = new THREE.BufferGeometry();
            merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
            merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
            merged.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
            return merged;
        }

        function createGnarledSkyTree(x, y, z, scale = 1.0, seed = 1.0) {
            const tRng = new SeededRandom(Math.floor(seed * 9973));
            const woodGeos = [];
            const leafGeos = [];

            const cBarkDark = new THREE.Color(0x3a2d23);
            const cBarkMid = new THREE.Color(0x594637);
            const cBarkMoss = new THREE.Color(0x465931);

            const cLeafDeep = new THREE.Color(0x234224);
            const cLeafMid = new THREE.Color(0x3d6b2c);
            const cLeafSun = new THREE.Color(0x788f37);
            const cLeafAutumn = new THREE.Color(0x9e7d34);
            const autumnTint = tRng.next() > 0.72 ? tRng.range(0.25, 0.65) : 0.0;

            function buildLimb(startPt, dir, length, rStart, rEnd, depth) {
                const mid1 = startPt.clone().addScaledVector(dir, length * 0.36);
                mid1.x += tRng.range(-0.35, 0.35) * length * 0.45;
                mid1.z += tRng.range(-0.35, 0.35) * length * 0.45;

                const mid2 = startPt.clone().addScaledVector(dir, length * 0.72);
                mid2.x += tRng.range(-0.4, 0.4) * length * 0.5 + 0.18 * scale; // Wind-swept lean
                mid2.z += tRng.range(-0.4, 0.4) * length * 0.5;

                const endPt = startPt.clone().addScaledVector(dir, length);
                endPt.x += tRng.range(-0.3, 0.45) * length * 0.42;
                endPt.z += tRng.range(-0.35, 0.35) * length * 0.42;

                const curve = new THREE.CatmullRomCurve3([startPt, mid1, mid2, endPt]);
                const radialSegs = depth === 0 ? 7 : 5;
                const tubSegs = depth === 0 ? 7 : 5;
                const rawTube = new THREE.TubeGeometry(curve, tubSegs, 1.0, radialSegs, false);
                const geo = rawTube.toNonIndexed();
                const pos = geo.attributes.position;
                const cols = new Float32Array(pos.count * 3);
                const tmpV = new THREE.Vector3();
                const col = new THREE.Color();

                for (let i = 0; i < pos.count; i++) {
                    tmpV.fromBufferAttribute(pos, i);
                    // Estimate progress along limb
                    const t = clamp(tmpV.distanceTo(startPt) / Math.max(0.01, length), 0, 1);
                    const centerOnCurve = curve.getPoint(t);
                    const rad = lerp(rStart, rEnd, t);
                    const barkFurrow = 1.0 + noise3D(tmpV.x * 2.5 + seed, tmpV.y * 2.5, tmpV.z * 2.5) * 0.22;

                    tmpV.sub(centerOnCurve).multiplyScalar(rad * barkFurrow).add(centerOnCurve);
                    pos.setXYZ(i, tmpV.x, tmpV.y, tmpV.z);

                    col.copy(cBarkDark).lerp(cBarkMid, clamp(t * 0.8 + (barkFurrow - 0.85) * 2.0, 0, 1));
                    if (depth === 0 && t < 0.45) col.lerp(cBarkMoss, (0.45 - t) * 0.9);
                    cols[i * 3] = col.r;
                    cols[i * 3 + 1] = col.g;
                    cols[i * 3 + 2] = col.b;
                }
                geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
                geo.computeVertexNormals();
                woodGeos.push(geo);

                if (depth < 2) {
                    const branches = depth === 0 ? tRng.int(3, 4) : tRng.int(2, 3);
                    for (let b = 0; b < branches; b++) {
                        const bAngle = (b / branches) * Math.PI * 2 + tRng.range(-0.45, 0.45);
                        const spread = depth === 0 ? tRng.range(0.48, 0.82) : tRng.range(0.55, 0.95);
                        const nextDir = new THREE.Vector3(
                            Math.cos(bAngle) * spread + 0.12,
                            tRng.range(0.55, 0.92),
                            Math.sin(bAngle) * spread
                        ).normalize();
                        const spawnOrigin = curve.getPoint(tRng.range(0.68, 0.98));
                        buildLimb(
                            spawnOrigin,
                            nextDir,
                            length * tRng.range(0.58, 0.76),
                            rEnd * 1.05,
                            rEnd * 0.42,
                            depth + 1
                        );
                    }
                } else {
                    // Multi-layered flat-tiered cedar / wind-swept sky-oak foliage pads
                    const padCount = tRng.int(2, 4);
                    for (let p = 0; p < padCount; p++) {
                        const leafGeo = new THREE.IcosahedronGeometry(1.0, 1).toNonIndexed();
                        const lp = leafGeo.attributes.position;
                        const lCols = new Float32Array(lp.count * 3);
                        const rx = tRng.range(1.15, 2.05) * scale;
                        const ry = tRng.range(0.42, 0.78) * scale;
                        const rz = tRng.range(1.15, 1.95) * scale;
                        const ox = endPt.x + tRng.range(-0.7, 0.7) * scale;
                        const oy = endPt.y + p * 0.38 * scale + tRng.range(-0.2, 0.35) * scale;
                        const oz = endPt.z + tRng.range(-0.7, 0.7) * scale;

                        for (let k = 0; k < lp.count; k++) {
                            const vx = lp.getX(k);
                            const vy = lp.getY(k);
                            const vz = lp.getZ(k);
                            const puff = 1.0 + fbm3(vx * 2.1 + p + seed, vy * 2.1, vz * 2.1, 2) * 0.36;
                            lp.setXYZ(k, ox + vx * rx * puff, oy + vy * ry * puff, oz + vz * rz * puff);

                            const sunTop = clamp(vy * 0.5 + 0.5, 0, 1);
                            const lc = cLeafDeep.clone()
                                .lerp(cLeafMid, smoothstep(0.15, 0.65, sunTop))
                                .lerp(cLeafSun, smoothstep(0.55, 1.0, sunTop) * 0.75)
                                .lerp(cLeafAutumn, autumnTint * sunTop);
                            lCols[k * 3] = lc.r;
                            lCols[k * 3 + 1] = lc.g;
                            lCols[k * 3 + 2] = lc.b;
                        }
                        leafGeo.setAttribute('color', new THREE.BufferAttribute(lCols, 3));
                        leafGeo.computeVertexNormals();
                        leafGeos.push(leafGeo);
                    }
                }
            }

            const baseOrigin = new THREE.Vector3(0, -0.25, 0);
            const trunkDir = new THREE.Vector3(tRng.range(-0.14, 0.2), 1.0, tRng.range(-0.14, 0.14)).normalize();
            buildLimb(baseOrigin, trunkDir, 3.6 * scale, 0.52 * scale, 0.26 * scale, 0);

            // Exposed gnarled roots gripping the uneven stone/earth
            for (let r = 0; r < 4; r++) {
                const ra = (r / 4) * Math.PI * 2 + tRng.range(-0.3, 0.3);
                const rDir = new THREE.Vector3(Math.cos(ra) * 0.88, -0.48, Math.sin(ra) * 0.88).normalize();
                buildLimb(new THREE.Vector3(0, 0.35 * scale, 0), rDir, 1.65 * scale, 0.34 * scale, 0.08 * scale, 2);
            }

            const group = new THREE.Group();
            group.position.set(x, y, z);

            const mergedWood = mergeBufferGeometriesSimple(woodGeos);
            const woodMesh = new THREE.Mesh(mergedWood, barkMaterial);
            woodMesh.castShadow = true;
            woodMesh.receiveShadow = true;
            group.add(woodMesh);

            if (leafGeos.length > 0) {
                const mergedLeaves = mergeBufferGeometriesSimple(leafGeos);
                const leafMesh = new THREE.Mesh(mergedLeaves, canopyMaterial);
                leafMesh.castShadow = true;
                leafMesh.receiveShadow = true;
                group.add(leafMesh);
            }

            scene.add(group);
            addStoneCollider(x, z, 0.85 * scale, y + 1.8 * scale);
        }

        function populateAncientSkyTrees() {
            const targetTrees = [
                { isl: ISLANDS[0], count: 15 },
                { isl: ISLANDS[1], count: 9 },
                { isl: ISLANDS[2], count: 20 },
                { isl: ISLANDS[3], count: 8 } // Gnarled sentinel trees clinging to the outer rim of Boss Island
            ];

            targetTrees.forEach(({ isl, count }, idx) => {
                let placed = 0;
                let tries = 0;
                while (placed < count && tries < count * 18) {
                    tries++;
                    const ang = rng.range(0, Math.PI * 2);
                    const minR = isl.type === 'boss' ? 0.80 : 0.24;
                    const maxR = 0.88;
                    const rf = rng.range(minR, maxR);

                    const tx = isl.cx + Math.cos(ang) * isl.rx * rf;
                    const tz = isl.cz + Math.sin(ang) * isl.rz * rf;
                    if (getIslandRadialFactor(isl, tx, tz) > 0.89) continue;

                    // Respect monument & boss arena exclusions
                    let blocked = false;
                    for (let e = 0; e < treeExclusions.length; e++) {
                        const ex = treeExclusions[e];
                        if (Math.hypot(tx - ex.x, tz - ex.z) < ex.r) {
                            blocked = true;
                            break;
                        }
                    }
                    if (blocked) continue;

                    const ty = sampleIslandSurfaceHeight(isl, tx, tz);
                    if (ty === null) continue;

                    const scale = rng.range(0.82, 1.38);
                    createGnarledSkyTree(tx, ty, tz, scale, idx * 100 + placed * 7.13 + 3.1);
                    treeExclusions.push({ x: tx, z: tz, r: 4.2 * scale });
                    placed++;
                }
            });
        }

        populateAncientSkyTrees();

        // ------------------------------------------------------------------------
        // 8. CORE MECHANIC: STREAMS OF FLOATING TIME & DYNAMIC SOLIDIFICATION
        //    Walk on Time itself between sky islands! Even Time Streams softly
        //    undulate with temporal waves (zero flat surfaces!).
        // ------------------------------------------------------------------------
        const timeStreams = [];
        const timeStreamShaderUniforms = {
            uTime: { value: 0 },
            uFlowPhase: { value: 0 },
            uFlowRate: { value: 1.0 },
            uPlayerPos: grassUniforms.uPlayerPos
        };

        function createTimeStream(id, name, controlPoints, halfWidth = 3.1) {
            const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.45);
            const samples = 96;
            const lookup = [];
            const upRef = new THREE.Vector3(0, 1, 0);

            for (let i = 0; i <= samples; i++) {
                const u = i / samples;
                const pt = curve.getPointAt(u);
                const tan = curve.getTangentAt(u).normalize();
                const side = new THREE.Vector3().crossVectors(tan, upRef).normalize();
                const normal = new THREE.Vector3().crossVectors(side, tan).normalize();
                lookup.push({ u, pt, tan, side, normal });
            }

            // Build undulating translucent Chrono-Ribbon Geometry (even Time is never dead-flat!)
            const segU = 110;
            const segW = 10;
            const positions = [];
            const uvs = [];
            const indices = [];

            for (let i = 0; i <= segU; i++) {
                const u = i / segU;
                const pt = curve.getPointAt(u);
                const tan = curve.getTangentAt(u).normalize();
                const side = new THREE.Vector3().crossVectors(tan, upRef).normalize();
                const nrm = new THREE.Vector3().crossVectors(side, tan).normalize();

                for (let j = 0; j <= segW; j++) {
                    const vFrac = (j / segW) * 2.0 - 1.0; // -1 .. +1
                    // Soft curved cradle + organic ripple crest
                    const cradleY = Math.cos(vFrac * Math.PI * 0.5) * 0.22 + Math.sin(u * 24.0 + vFrac * 2.5) * 0.14;
                    const wp = pt.clone()
                        .addScaledVector(side, vFrac * halfWidth)
                        .addScaledVector(nrm, cradleY);

                    positions.push(wp.x, wp.y, wp.z);
                    uvs.push(u, j / segW);
                }
            }

            for (let i = 0; i < segU; i++) {
                for (let j = 0; j < segW; j++) {
                    const a = i * (segW + 1) + j;
                    const b = a + 1;
                    const c = (i + 1) * (segW + 1) + j;
                    const d = c + 1;
                    indices.push(a, c, b);
                    indices.push(b, c, d);
                }
            }

            const ribbonGeo = new THREE.BufferGeometry();
            ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
            ribbonGeo.setIndex(indices);
            ribbonGeo.computeVertexNormals();

            const ribbonMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                blending: THREE.NormalBlending,
                uniforms: timeStreamShaderUniforms,
                vertexShader: `
                    uniform float uTime;
                    uniform float uFlowPhase;
                    uniform vec3 uPlayerPos;
                    varying vec2 vUv;
                    varying float vPlayerProx;
                    varying vec3 vWorld;

                    void main() {
                        vUv = uv;
                        vec4 wp = modelMatrix * vec4(position, 1.0);

                        // Flowing temporal undulation along the sky ribbon
                        float wave = sin(uv.x * 34.0 - uFlowPhase * 3.2 + uv.y * 4.0) * 0.24
                                   + cos(uv.x * 17.0 + uTime * 1.4 - uv.y * 3.0) * 0.12;
                        wp.y += wave;

                        float dPlayer = distance(wp.xyz, uPlayerPos);
                        vPlayerProx = 1.0 - smoothstep(0.5, 7.5, dPlayer);
                        // Subtle upward buoyant swell right beneath the Traveler's feet
                        wp.y += vPlayerProx * 0.18 * sin(dPlayer * 3.0 - uTime * 4.0);

                        vWorld = wp.xyz;
                        gl_Position = projectionMatrix * viewMatrix * wp;
                    }
                `,
                fragmentShader: `
                    uniform float uTime;
                    uniform float uFlowPhase;
                    varying vec2 vUv;
                    varying float vPlayerProx;
                    varying vec3 vWorld;

                    void main() {
                        float edgeFade = sin(vUv.y * 3.14159265);
                        edgeFade = pow(max(0.0, edgeFade), 0.75);
                        float endFade = smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.94, 1.0, vUv.x));

                        // Interwoven threads of Flowing Time (golden chronons + astral cyan threads)
                        float thread1 = sin((vUv.y * 16.0) + sin(vUv.x * 18.0 - uFlowPhase * 2.6) * 1.6) * 0.5 + 0.5;
                        float thread2 = sin((vUv.y * 9.0) - cos(vUv.x * 28.0 - uFlowPhase * 4.2) * 1.4) * 0.5 + 0.5;
                        float pulse = sin(vUv.x * 42.0 - uFlowPhase * 5.5) * 0.5 + 0.5;

                        vec3 goldCol = vec3(1.0, 0.79, 0.36);
                        vec3 cyanCol = vec3(0.32, 0.90, 1.0);
                        vec3 col = mix(cyanCol, goldCol, pow(thread1, 2.0) * 0.75 + pulse * 0.25);

                        // Ancient runic tick marks drifting along the stream
                        float runeTick = step(0.92, sin(vUv.x * 140.0 - uFlowPhase * 6.0)) * step(0.42, 1.0 - abs(vUv.y - 0.5) * 2.8);
                        col += vec3(1.0, 0.96, 0.8) * runeTick * 0.65;

                        // Bright crystalline solidification halo right under the player's footsteps!
                        col = mix(col, vec3(1.0, 0.95, 0.78), vPlayerProx * 0.75);

                        float alpha = (0.20 + pow(thread1 * thread2, 1.4) * 0.42 + runeTick * 0.3 + vPlayerProx * 0.38) * edgeFade * endFade;
                        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
                    }
                `
            });

            const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
            scene.add(ribbonMesh);

            // Place drifting frozen stone/sundial fragments & ancient ring gates along each Time Stream
            const streamShards = [];
            const shardTotal = 26;
            for (let s = 0; s < shardTotal; s++) {
                const u0 = (s + rng.next()) / shardTotal;
                const shard = createCyclopeanStoneMesh(
                    rng.range(0.38, 0.95),
                    rng.range(0.16, 0.35),
                    rng.range(0.38, 0.85),
                    s * 17.3 + halfWidth * 9,
                    0.08,
                    1
                );
                scene.add(shard);
                streamShards.push({
                    mesh: shard,
                    baseU: u0,
                    latOffset: rng.range(-halfWidth * 1.35, halfWidth * 1.35),
                    vertOffset: rng.range(-0.9, 1.6),
                    speedMult: rng.range(0.025, 0.055),
                    rotSpeed: rng.range(-0.8, 0.8)
                });
            }

            // Translucent golden-stone Chrono-Ring Gates along the stream
            for (let g = 1; g <= 2; g++) {
                const gu = g / 3;
                const gpt = curve.getPointAt(gu);
                const gtan = curve.getTangentAt(gu);
                const gateGeo = new THREE.TorusGeometry(halfWidth * 1.25, 0.22, 6, 18);
                const gp = gateGeo.attributes.position;
                for (let k = 0; k < gp.count; k++) {
                    const jit = 1.0 + noise3D(gp.getX(k), gp.getY(k), g * 9.1) * 0.16;
                    gp.setXYZ(k, gp.getX(k) * jit, gp.getY(k) * jit, gp.getZ(k) * jit);
                }
                gateGeo.computeVertexNormals();
                const gateMesh = new THREE.Mesh(
                    gateGeo,
                    new THREE.MeshStandardMaterial({
                        color: 0xd8b265,
                        emissive: 0x3b6e7d,
                        emissiveIntensity: 0.45,
                        roughness: 0.55,
                        flatShading: true
                    })
                );
                gateMesh.position.copy(gpt);
                gateMesh.lookAt(gpt.clone().add(gtan));
                scene.add(gateMesh);
            }

            const streamObj = { id, name, curve, lookup, halfWidth, length: curve.getLength(), streamShards };
            timeStreams.push(streamObj);
            return streamObj;
        }

        // Build 4 Sweeping Sky Streams of Floating Time connecting every Island & the Boss Arena!
        function buildAllTimeStreams() {
            const yAgoraNorth = sampleIslandSurfaceHeight(ISLANDS[0], 0, -25) ?? 2.5;
            const yBossSouth = sampleIslandSurfaceHeight(ISLANDS[3], 0, -82) ?? 23.0;

            // 1. Grand Ascension Stream: Shattered Agora -> Sovereign's Crucible (Boss Arena)
            createTimeStream('ascension', 'The Grand Chrono-Ascension', [
                new THREE.Vector3(0, yAgoraNorth + 0.35, -24),
                new THREE.Vector3(9, 8.5, -45),
                new THREE.Vector3(-8, 15.2, -64),
                new THREE.Vector3(5, 20.4, -76),
                new THREE.Vector3(0, yBossSouth + 0.4, -83)
            ], 3.4);

            // 2. Western Stream: Shattered Agora -> Sundial Sanctum
            const yAgoraWest = sampleIslandSurfaceHeight(ISLANDS[0], -28, -9) ?? 1.8;
            const ySundialEast = sampleIslandSurfaceHeight(ISLANDS[1], -53, -21) ?? 13.5;
            createTimeStream('west_stream', 'Stream of Falling Hours', [
                new THREE.Vector3(-27, yAgoraWest + 0.35, -9),
                new THREE.Vector3(-39, 6.8, -19),
                new THREE.Vector3(-46, 11.4, -14),
                new THREE.Vector3(-54, ySundialEast + 0.35, -21)
            ], 2.9);

            // 3. Eastern Stream: Shattered Agora -> Whispering Terrace
            const yAgoraEast = sampleIslandSurfaceHeight(ISLANDS[0], 29, -7) ?? 1.8;
            const yTerraceWest = sampleIslandSurfaceHeight(ISLANDS[2], 50, -16) ?? 9.5;
            createTimeStream('east_stream', 'The Whispering Continuum', [
                new THREE.Vector3(28, yAgoraEast + 0.35, -7),
                new THREE.Vector3(38, 5.4, -2),
                new THREE.Vector3(44, 8.8, -14),
                new THREE.Vector3(51, yTerraceWest + 0.35, -16)
            ], 2.9);

            // 4. High Sky Arc: Sundial Sanctum -> Sovereign's Crucible West Flank
            const ySundialNorth = sampleIslandSurfaceHeight(ISLANDS[1], -69, -45) ?? 14.0;
            const yBossWest = sampleIslandSurfaceHeight(ISLANDS[3], -36, -112) ?? 23.5;
            createTimeStream('high_arc', 'Astral Horizon Arc', [
                new THREE.Vector3(-69, ySundialNorth + 0.4, -44),
                new THREE.Vector3(-68, 19.5, -72),
                new THREE.Vector3(-54, 24.0, -96),
                new THREE.Vector3(-36, yBossWest + 0.4, -112)
            ], 2.8);
        }

        buildAllTimeStreams();

        // Query closest point on any Time Stream for player walking & current transport
        function sampleTimeStreamSurface(px, py, pz, flowPhase) {
            let best = null;
            let bestHorizDist = Infinity;

            for (let s = 0; s < timeStreams.length; s++) {
                const st = timeStreams[s];
                const lk = st.lookup;
                // Coarse-to-fine search along pre-sampled curve points
                let minIdx = 0;
                let minD2 = Infinity;
                for (let i = 0; i < lk.length; i++) {
                    const dx = px - lk[i].pt.x;
                    const dy = (py - lk[i].pt.y) * 0.45;
                    const dz = pz - lk[i].pt.z;
                    const d2 = dx * dx + dy * dy + dz * dz;
                    if (d2 < minD2) {
                        minD2 = d2;
                        minIdx = i;
                    }
                }

                // Refine u around minIdx
                const uStart = Math.max(0, (minIdx - 1.2) / (lk.length - 1));
                const uEnd = Math.min(1, (minIdx + 1.2) / (lk.length - 1));
                let bestU = lk[minIdx].u;
                let bestSubD2 = Infinity;
                for (let k = 0; k <= 8; k++) {
                    const u = lerp(uStart, uEnd, k / 8);
                    const p = st.curve.getPointAt(u);
                    const d2 = (px - p.x) ** 2 + (pz - p.z) ** 2;
                    if (d2 < bestSubD2) {
                        bestSubD2 = d2;
                        bestU = u;
                    }
                }

                const pt = st.curve.getPointAt(bestU);
                const tan = st.curve.getTangentAt(bestU).normalize();
                const side = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
                const rel = new THREE.Vector3(px - pt.x, 0, pz - pt.z);
                const latDist = rel.dot(side);
                const horizDist = Math.hypot(px - pt.x, pz - pt.z);

                if (Math.abs(latDist) <= st.halfWidth * 1.18 && horizDist <= st.halfWidth * 1.25) {
                    const vFrac = clamp(latDist / st.halfWidth, -1, 1);
                    const waveY = Math.cos(vFrac * Math.PI * 0.5) * 0.22
                                + Math.sin(bestU * 34.0 - flowPhase * 3.2 + (vFrac * 0.5 + 0.5) * 4.0) * 0.24;
                    const surfaceY = pt.y + waveY;

                    if (Math.abs(py - surfaceY) < 5.5 && horizDist < bestHorizDist) {
                        bestHorizDist = horizDist;
                        best = {
                            stream: st,
                            u: bestU,
                            y: surfaceY,
                            tangent: tan,
                            side,
                            latDist
                        };
                    }
                }
            }
            return best;
        }
const group=new THREE.Group(); for (const child of [...scene.children]) if (!child.isLight && child !== sunLight.target) group.add(child); return {group, sample:(x,z,y,t)=>{const solid=getSolidWorldHeight(x,z).y; const stream=sampleTimeStreamSurface(x,y,z,t); return Math.max(solid,stream?.y??-Infinity)}, update:t=>{skyUniforms.uTime.value=t;}};
}
