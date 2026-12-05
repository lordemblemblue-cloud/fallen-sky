// Owner preview geometry and original height/collision math. No preview renderer or player.
export function buildSandCavernData(){
        const CAVERN_HALF_X = 76.0;
        const CAVERN_HALF_Z = 82.0;

        const DROP_POS = { x: 0.0, z: 56.0 };                // Ceiling sinkhole aperture & sand cascade
        const RUINS_POS = { x: -34.0, z: 14.0 };             // Ancient subterranean civilization rooms
        const PANTHEON_POS = { x: 0.0, z: -44.0, r: 22.0 };  // Sunken Sun-Disc Pantheon Court (no mini-boss)
        const STAIRS_START = { x: 34.0, z: 20.5 };           // Foot of northward cliffside staircase
        const EXIT_PORTAL = { x: 37.0, z: -53.5 };           // Walk-through sunlit surface exit (+17.75 m)

        function lerp(a, b, t) { return a + (b - a) * t; }
        function clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }
        function smoothstep(e0, e1, x) {
            const t = clamp((x - e0) / (e1 - e0), 0, 1);
            return t * t * (3 - 2 * t);
        }

        function mulberry32(seed) {
            let a = seed >>> 0;
            return function() {
                a |= 0;
                a = a + 0x6D2B79F5 | 0;
                let t = Math.imul(a ^ a >>> 15, 1 | a);
                t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
                return ((t ^ t >>> 14) >>> 0) / 4294967296;
            };
        }

        function hash2D(ix, iz, seed) {
            let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
            n = (n ^ (n >>> 13)) >>> 0;
            n = Math.imul(n, 1274126177) >>> 0;
            return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
        }

        function noise2D(x, z, seed) {
            const ix = Math.floor(x), iz = Math.floor(z);
            const fx = x - ix, fz = z - iz;
            const ux = fx * fx * (3 - 2 * fx);
            const uz = fz * fz * (3 - 2 * fz);
            const a = hash2D(ix, iz, seed);
            const b = hash2D(ix + 1, iz, seed);
            const c = hash2D(ix, iz + 1, seed);
            const d = hash2D(ix + 1, iz + 1, seed);
            return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
        }

        /**
         * Winding Sand River centerline X(z) flowing from the Sinkhole Sand-Fall [0, +56]
         * through the central cavern canyon down to the subterranean abyss drain [0, -72]
         */
        function getSandRiverCenterX(z) {
            return Math.sin((z - 10.0) * 0.068) * 14.5 + Math.cos(z * 0.032) * 3.5;
        }

        function getSandRiverHalfWidth(z) {
            return 5.2 + Math.sin(z * 0.09) * 1.05;
        }

        /**
         * Stepped Sand River elevation profile featuring two ancient stone weir cascades
         * (at Z = +28 m and Z = -18 m) so the flowing sand visibly tumbles over ledges
         */
        function getSandRiverBedY(z) {
            let base = lerp(-0.85, 1.85, clamp((z + 70.0) / 126.0, 0, 1));
            // Upper stone weir drop around Z = +28
            base -= (1.0 - smoothstep(25.5, 30.5, z)) * 0.55;
            // Lower stone weir drop around Z = -18
            base -= (1.0 - smoothstep(-20.5, -15.5, z)) * 0.55;
            return base;
        }

        /**
         * Richly sculpted subterranean floor heightfield:
         * - Aeolian wind/current sand dune ripples (no bland flat sand)
         * - Stratified slot-canyon rock ledges & stepped cavern walls
         * - Carved reception basin, stepped river channel, and terraced ruin courts
         */
        function getCavernFloorHeight(x, z) {
            const wallAng = Math.atan2(z, x);
            const wallRadiusX = 66.0 + Math.sin(wallAng * 3.0 + 0.5) * 6.0 + (noise2D(x * 0.04, z * 0.04, 12) - 0.5) * 8.0;
            const wallRadiusZ = 72.0 + Math.cos(wallAng * 4.0 - 0.3) * 6.0 + (noise2D(x * 0.04 + 5, z * 0.04, 24) - 0.5) * 8.0;
            const radialNorm = Math.hypot(x / wallRadiusX, z / wallRadiusZ);

            // Multi-octave rocky terrain + sculpted 3D sand-dune ridge waves
            const nMacro = noise2D(x * 0.035 + 2.1, z * 0.035 - 1.4, 108) - 0.5;
            const nMed = noise2D(x * 0.11, z * 0.11, 211) - 0.5;
            const duneWave = Math.sin(x * 0.42 + z * 0.31 + nMacro * 3.0) * 0.24 +
                             Math.cos(x * 0.95 - z * 0.75) * 0.07;

            let h = 1.05 + nMacro * 2.8 + nMed * 0.78 + duneWave;

            // Sculpted Sunken Cistern & Conical Impact Sand Mound beneath the Sinkhole [0, +56]
            const dDrop = Math.hypot(x - DROP_POS.x, z - DROP_POS.z);
            if (dDrop < 21.0) {
                const concentricRipple = Math.sin(dDrop * 1.65) * 0.11 * (1.0 - dDrop / 21.0);
                const mound = Math.pow(1.0 - dDrop / 21.0, 1.55) * 3.65 + concentricRipple;
                h = lerp(h, 1.35 + mound, smoothstep(21.0, 11.0, dDrop));
            }

            // Carved Stepped Sand River Canyon (Z from +56 down to -70)
            if (z <= 58.0 && z >= -72.0) {
                const rx = getSandRiverCenterX(z);
                const rw = getSandRiverHalfWidth(z);
                const distToRiver = Math.abs(x - rx);
                const riverBedY = getSandRiverBedY(z) - 0.28;
                if (distToRiver < rw + 5.2) {
                    const bankT = smoothstep(rw * 0.76, rw + 5.2, distToRiver);
                    // Alluvial sandbar ridge along riverbanks
                    const levee = Math.sin( clamp((distToRiver - rw) / 4.5, 0, 1) * Math.PI ) * 0.42;
                    h = lerp(riverBedY, h + levee, bankT);
                }
            }

            // Ancient Civilization Ruins Terrace [-34, +14] (subtle natural settling, topped by 3D flagstones)
            const dRuins = Math.hypot(x - RUINS_POS.x, z - RUINS_POS.z);
            if (dRuins < 25.0) {
                const settle = (noise2D(x * 0.25, z * 0.25, 312) - 0.5) * 0.14;
                h = lerp(1.20 + settle, h, smoothstep(17.5, 25.0, dRuins));
            }

            // East Riverside Watch-Pavilion Terrace [+22.5, +36.0]
            const dOverlook = Math.hypot(x - 22.5, z - 36.0);
            if (dOverlook < 10.0) {
                h = lerp(2.25, h, smoothstep(6.2, 10.0, dOverlook));
            }

            // Staircase Foot Entry Plaza [+34.0, +20.5] — flush stone approach apron
            const dStairEntry = Math.hypot(x - STAIRS_START.x, z - STAIRS_START.z);
            if (dStairEntry < 9.5) {
                h = lerp(1.35, h, smoothstep(5.2, 9.5, dStairEntry));
            }

            // Northern Sunken Sun-Disc Pantheon Court [0, -44]
            const dPantheon = Math.hypot(x - PANTHEON_POS.x, z - PANTHEON_POS.z);
            if (dPantheon < PANTHEON_POS.r + 7.5) {
                h = lerp(1.35, h, smoothstep(PANTHEON_POS.r - 1.0, PANTHEON_POS.r + 7.5, dPantheon));
            }

            // Stratified Slot-Canyon Perimeter Cliffs (stepped sandstone ledges instead of smooth walls)
            if (radialNorm > 0.84) {
                const cliffT = smoothstep(0.84, 1.04, radialNorm);
                const rawCliff = cliffT * 24.5;
                const strataStep = Math.sin(rawCliff * 1.35) * 0.48;
                h += rawCliff + strataStep;
            }

            // Carved Eastern Staircase & Upper Exit Corridor Shelf so cliff rock never pokes through stair treads
            if (x >= 29.5 && x <= 43.2 && z >= -59.5 && z <= 24.0) {
                let maxAllowedBedrock = 1.35;
                if (z < 17.0 && z >= -19.0) {
                    maxAllowedBedrock = lerp(1.35, 8.8, clamp((17.0 - z) / 36.0, 0, 1));
                } else if (z < -19.0) {
                    maxAllowedBedrock = lerp(8.8, 17.2, clamp((-19.0 - z) / 35.0, 0, 1));
                }
                h = Math.min(h, maxAllowedBedrock);
            }

            return h;
        }

        function getCavernCeilingHeight(x, z) {
            const radialNorm = Math.hypot(x / 68.0, z / 74.0);
            const arch = Math.max(0.0, 1.0 - radialNorm * radialNorm * 0.72);
            const crag = (noise2D(x * 0.05 + 7.2, z * 0.05 - 3.8, 505) - 0.5) * 5.2 +
                         (noise2D(x * 0.14 - 2.1, z * 0.14 + 4.4, 521) - 0.5) * 1.85;
            let ceilY = 11.8 + arch * 14.8 + crag;

            // High vaulted ceiling gallery above the Eastern Cliffside Staircase so the camera is never impeded
            if (x > 24.0 && x < 48.0 && z > -64.0 && z < 28.0) {
                const galleryBlend = smoothstep(24.0, 31.0, x) * (1.0 - smoothstep(43.0, 48.0, x));
                ceilY = Math.max(ceilY, lerp(ceilY, 29.5, galleryBlend));
            }
            return ceilY;
        }

        function isExitSkylightOpening(x, z) {
            // Open sunlit canyon fissure above the upper staircase & Surface Exit Terrace
            return (x >= 31.0 && x <= 43.5 && z >= -60.0 && z <= -32.0);
        }

        // =========================================================================
        // 2. WALKABLE SURFACES (STEPPED STAIR PHYSICS, ARCH BRIDGE, LANDINGS) & COLLIDERS
        // =========================================================================
        const walkableSurfaces = [];
        const boxColliders = [];

        /**
         * Registers a walkable deck, ramp, or physical stepped staircase.
         * Automatically normalizes (x0, x1) and (z0, z1) so Northward (-Z) stairs work seamlessly.
         */
        function addWalkableSurface(x0, x1, z0, z1, y0, y1 = y0, axis = 'flat', stepCount = 0) {
            const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
            const minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
            const invert = (axis === 'z' && z0 > z1) || (axis === 'x' && x0 > x1);
            walkableSurfaces.push({
                minX,
                maxX,
                minZ,
                maxZ,
                yStart: invert ? y1 : y0,
                yEnd: invert ? y0 : y1,
                axis,
                stepCount
            });
        }

        function addBoxCollider(cx, cz, wX, dZ, minY, maxY) {
            boxColliders.push({
                minX: cx - wX * 0.5,
                maxX: cx + wX * 0.5,
                minZ: cz - dZ * 0.5,
                maxZ: cz + dZ * 0.5,
                minY,
                maxY
            });
        }

        function getWalkableHeightAt(x, z, currentY = 999) {
            let bestY = getCavernFloorHeight(x, z);
            for (let i = 0; i < walkableSurfaces.length; i++) {
                const s = walkableSurfaces[i];
                if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
                    let sy = s.yStart;
                    if (s.axis === 'z' || s.axis === 'x') {
                        const rawT = s.axis === 'z'
                            ? clamp((z - s.minZ) / Math.max(0.01, s.maxZ - s.minZ), 0, 1)
                            : clamp((x - s.minX) / Math.max(0.01, s.maxX - s.minX), 0, 1);

                        if (s.stepCount > 0) {
                            // True physical quantized stair treads with smooth riser lip
                            const stepPos = rawT * s.stepCount;
                            const stepIdx = Math.min(s.stepCount - 1, Math.floor(stepPos));
                            const frac = stepPos - stepIdx;
                            const riserLip = smoothstep(0.80, 1.0, frac);
                            const steppedT = (stepIdx + riserLip) / s.stepCount;
                            sy = lerp(s.yStart, s.yEnd, steppedT);
                        } else {
                            sy = lerp(s.yStart, s.yEnd, rawT);
                        }
                    }
                    if (currentY + 1.35 >= sy && sy > bestY) {
                        bestY = sy;
                    }
                }
            }
            return bestY;
        }

        // =========================================================================
        // 3. MATERIAL CHANNELS & CHISELED LOW-POLY MESH BUILDER
        // =========================================================================
        const MAT_ROCK = 0.0;
        const MAT_SAND = 1.0;
        const MAT_SANDSTONE = 2.0;
        const MAT_FLOW_SAND = 3.0;
        const MAT_ORNATE = 4.0;

        class MeshBuilder {
            constructor(defaultMat = MAT_ROCK) {
                this.positions = [];
                this.normals = [];
                this.colors = [];
                this.mats = [];
                this.currentMat = defaultMat;
            }
            setMat(m) {
                this.currentMat = m;
            }
            addTri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b, jitter = 0, matOverride = null) {
                const ux = bx - ax, uy = by - ay, uz = bz - az;
                const vx = cx - ax, vy = cy - ay, vz = cz - az;
                let nx = uy * vz - uz * vy;
                let ny = uz * vx - ux * vz;
                let nz = ux * vy - uy * vx;
                const nl = Math.hypot(nx, ny, nz) || 1;
                nx /= nl; ny /= nl; nz /= nl;

                const cr = clamp(r + jitter, 0, 1);
                const cg = clamp(g + jitter, 0, 1);
                const cb = clamp(b + jitter, 0, 1);
                const m = matOverride !== null ? matOverride : this.currentMat;

                this.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
                this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
                this.colors.push(cr, cg, cb, cr, cg, cb, cr, cg, cb);
                this.mats.push(m, m, m);
            }
            addQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, r, g, b, jitter = 0, matOverride = null) {
                this.addTri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b, jitter, matOverride);
                this.addTri(ax, ay, az, cx, cy, cz, dx, dy, dz, r, g, b, jitter * 0.7, matOverride);
            }
            addBox(cx, cy, cz, sx, sy, sz, r, g, b, rotY = 0, rotZ = 0) {
                const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
                const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
                const cosZ = Math.cos(rotZ), sinZ = Math.sin(rotZ);

                const xf = (lx, ly, lz) => {
                    const rx1 = lx * cosZ - ly * sinZ;
                    const ry1 = lx * sinZ + ly * cosZ;
                    const rx2 = rx1 * cosY + lz * sinY;
                    const rz2 = -rx1 * sinY + lz * cosY;
                    return [cx + rx2, cy + ry1, cz + rz2];
                };

                const p000 = xf(-hx, -hy, -hz), p100 = xf(hx, -hy, -hz);
                const p110 = xf(hx, hy, -hz), p010 = xf(-hx, hy, -hz);
                const p001 = xf(-hx, -hy, hz), p101 = xf(hx, -hy, hz);
                const p111 = xf(hx, hy, hz), p011 = xf(-hx, hy, hz);

                this.addQuad(...p011, ...p111, ...p110, ...p010, r * 1.07, g * 1.07, b * 1.07);
                this.addQuad(...p000, ...p100, ...p101, ...p001, r * 0.65, g * 0.65, b * 0.65);
                this.addQuad(...p001, ...p101, ...p111, ...p011, r, g, b);
                this.addQuad(...p100, ...p000, ...p010, ...p110, r * 0.88, g * 0.88, b * 0.88);
                this.addQuad(...p101, ...p100, ...p110, ...p111, r * 0.94, g * 0.94, b * 0.94);
                this.addQuad(...p000, ...p001, ...p011, ...p010, r * 0.84, g * 0.84, b * 0.84);
            }
            addChiseledBlock(cx, cy, cz, sx, sy, sz, r, g, b, rotY = 0, topScale = 0.96, bevel = 0.04) {
                const hxB = sx * 0.5, hzB = sz * 0.5;
                const hxT = hxB * topScale, hzT = hzB * topScale;
                const hy = sy * 0.5;
                const bev = Math.min(bevel, hy * 0.45, hxT * 0.35, hzT * 0.35);
                const hxCap = Math.max(0.01, hxT - bev);
                const hzCap = Math.max(0.01, hzT - bev);
                const cosY = Math.cos(rotY), sinY = Math.sin(rotY);

                const xf = (lx, ly, lz) => [
                    cx + lx * cosY + lz * sinY,
                    cy + ly,
                    cz - lx * sinY + lz * cosY
                ];

                const b00 = xf(-hxB, -hy, -hzB), b10 = xf(hxB, -hy, -hzB);
                const b11 = xf(hxB, -hy, hzB), b01 = xf(-hxB, -hy, hzB);

                const m00 = xf(-hxT, hy - bev, -hzT), m10 = xf(hxT, hy - bev, -hzT);
                const m11 = xf(hxT, hy - bev, hzT), m01 = xf(-hxT, hy - bev, hzT);

                const c00 = xf(-hxCap, hy, -hzCap), c10 = xf(hxCap, hy, -hzCap);
                const c11 = xf(hxCap, hy, hzCap), c01 = xf(-hxCap, hy, hzCap);

                // Main battered walls
                this.addQuad(...b01, ...b11, ...m11, ...m01, r, g, b);
                this.addQuad(...b10, ...b00, ...m00, ...m10, r * 0.87, g * 0.87, b * 0.87);
                this.addQuad(...b11, ...b10, ...m10, ...m11, r * 0.94, g * 0.94, b * 0.94);
                this.addQuad(...b00, ...b01, ...m01, ...m00, r * 0.84, g * 0.84, b * 0.84);

                // Chiseled top bevel chamfers
                this.addQuad(...m01, ...m11, ...c11, ...c01, r * 1.04, g * 1.04, b * 1.04);
                this.addQuad(...m10, ...m00, ...c00, ...c10, r * 0.98, g * 0.98, b * 0.98);
                this.addQuad(...m11, ...m10, ...c10, ...c11, r * 1.02, g * 1.02, b * 1.02);
                this.addQuad(...m00, ...m01, ...c01, ...c00, r * 0.96, g * 0.96, b * 0.96);

                // Top & bottom caps
                this.addQuad(...c01, ...c11, ...c10, ...c00, r * 1.08, g * 1.08, b * 1.08);
                this.addQuad(...b00, ...b10, ...b11, ...b01, r * 0.62, g * 0.62, b * 0.62);
            }
            addCylinder(cx, baseY, cz, rBot, rTop, height, segs, r, g, b, rotX = 0, rotY = 0, rotZ = 0) {
                const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
                const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
                const cosZ = Math.cos(rotZ), sinZ = Math.sin(rotZ);

                const xf = (lx, ly, lz) => {
                    const y0 = ly - height * 0.5;
                    const x1 = lx * cosZ - y0 * sinZ;
                    const y1 = lx * sinZ + y0 * cosZ;
                    const y2 = y1 * cosX - lz * sinX;
                    const z2 = y1 * sinX + lz * cosX;
                    const x3 = x1 * cosY + z2 * sinY;
                    const z3 = -x1 * sinY + z2 * cosY;
                    return [cx + x3, baseY + height * 0.5 + y2, cz + z3];
                };

                const topCenter = xf(0, height, 0);
                const botCenter = xf(0, 0, 0);

                for (let i = 0; i < segs; i++) {
                    const a0 = (i / segs) * Math.PI * 2;
                    const a1 = ((i + 1) / segs) * Math.PI * 2;
                    const c0 = Math.cos(a0), s0 = Math.sin(a0);
                    const c1 = Math.cos(a1), s1 = Math.sin(a1);

                    const b0 = xf(c0 * rBot, 0, s0 * rBot);
                    const b1 = xf(c1 * rBot, 0, s1 * rBot);
                    const t0 = xf(c0 * rTop, height, s0 * rTop);
                    const t1 = xf(c1 * rTop, height, s1 * rTop);

                    const shade = i % 2 === 0 ? 0.025 : -0.025;
                    this.addQuad(...b0, ...b1, ...t1, ...t0, r, g, b, shade);
                    if (rTop > 0.001) this.addTri(...t0, ...t1, ...topCenter, r * 1.06, g * 1.06, b * 1.06);
                    if (rBot > 0.001) this.addTri(...b1, ...b0, ...botCenter, r * 0.68, g * 0.68, b * 0.68);
                }
            }
            addIcosahedron(cx, cy, cz, rx, ry, rz, r, g, b, seed = 1) {
                const t = (1 + Math.sqrt(5)) / 2;
                const rawV = [
                    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
                    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
                    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
                ];
                const rng = mulberry32(seed);
                const verts = rawV.map(([vx, vy, vz]) => {
                    const l = Math.hypot(vx, vy, vz);
                    const jit = 0.85 + rng() * 0.3;
                    return [cx + (vx / l) * rx * jit, cy + (vy / l) * ry * jit, cz + (vz / l) * rz * jit];
                });
                const faces = [
                    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
                    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
                    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
                    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
                ];
                for (let i = 0; i < faces.length; i++) {
                    const [ia, ib, ic] = faces[i];
                    this.addTri(...verts[ia], ...verts[ib], ...verts[ic], r, g, b, (rng() - 0.5) * 0.05);
                }
            }
            addSandDrift(cx, baseY, cz, rx, ry, rz, seed = 1) {
                const prevMat = this.currentMat;
                this.currentMat = MAT_SAND;
                const rng = mulberry32(seed);
                const segs = 10;
                const apex = [cx + (rng() - 0.5) * rx * 0.25, baseY + ry, cz + (rng() - 0.5) * rz * 0.25];
                for (let i = 0; i < segs; i++) {
                    const a0 = (i / segs) * Math.PI * 2;
                    const a1 = ((i + 1) / segs) * Math.PI * 2;
                    const r0 = 0.82 + hash2D(i, seed, 19) * 0.32;
                    const r1 = 0.82 + hash2D((i + 1) % segs, seed, 19) * 0.32;
                    const p0 = [cx + Math.cos(a0) * rx * r0, baseY - 0.08, cz + Math.sin(a0) * rz * r0];
                    const p1 = [cx + Math.cos(a1) * rx * r1, baseY - 0.08, cz + Math.sin(a1) * rz * r1];
                    this.addTri(...p0, ...p1, ...apex, 0.88, 0.70, 0.39, (i % 2 === 0 ? 0.025 : -0.025), MAT_SAND);
                }
                this.currentMat = prevMat;
            }
        }

        // =========================================================================
        // 4. BUILD DETAILED CAVERN GEOLOGY, STEPPED SAND RIVER, RUINS, PANTHEON & CLIFF EXIT
        // =========================================================================
        const cavernFloorBuilder = new MeshBuilder(MAT_ROCK);
        const cavernRoofBuilder = new MeshBuilder(MAT_ROCK);
        const sandRiverBuilder = new MeshBuilder(MAT_FLOW_SAND);
        const sandStreamBuilder = new MeshBuilder(MAT_FLOW_SAND);
        const sunShaftBuilder = new MeshBuilder(MAT_ORNATE);


        // Treasure chests interactive state (3 distinct handcrafted shrine locations)
        const treasureChests = [
            { id: 'CHEST_SANCTUARY', name: 'Gilded Reliquary Chest', x: -34.0, z: 3.8, opened: false, loot: 'Sunstone Scarab & 250 Gold' },
            { id: 'CHEST_ARCHIVE', name: 'Sunken Archive Coffer', x: -42.2, z: 21.8, opened: false, loot: 'Obsidian Sand-Glass Relic' },
            { id: 'CHEST_OVERLOOK', name: 'Watch-Pavilion Coffer', x: 22.5, z: 36.0, opened: false, loot: 'Ancient Desert Key' }
        ];
        const chestLidBuilders = treasureChests.map(() => new MeshBuilder(MAT_ORNATE));

        // 4A. Stratified Cavern Terrain, Rippled Sand Dunes, Stalactite Vault & Crystal Outcrops
        (function buildCavernShell() {
            const segsX = 120, segsZ = 128;
            const spanX = CAVERN_HALF_X * 2, spanZ = CAVERN_HALF_Z * 2;
            const stepX = spanX / segsX, stepZ = spanZ / segsZ;

            const floorPts = new Array((segsX + 1) * (segsZ + 1));
            const floorCols = new Array((segsX + 1) * (segsZ + 1));
            const floorMats = new Array((segsX + 1) * (segsZ + 1));
            const roofPts = new Array((segsX + 1) * (segsZ + 1));

            for (let j = 0; j <= segsZ; j++) {
                const wz = -CAVERN_HALF_Z + j * stepZ;
                for (let i = 0; i <= segsX; i++) {
                    const wx = -CAVERN_HALF_X + i * stepX;
                    const idx = j * (segsX + 1) + i;
                    const fy = getCavernFloorHeight(wx, wz);
                    const ry = getCavernCeilingHeight(wx, wz);
                    floorPts[idx] = [wx, fy, wz];
                    roofPts[idx] = [wx, ry, wz];

                    const n1 = noise2D(wx * 0.06, wz * 0.06, 401);
                    const n2 = noise2D(wx * 0.22 + 4.2, wz * 0.22 - 2.1, 419);
                    const strata = Math.sin(fy * 1.85 + n1 * 2.4) * 0.5 + 0.5;
                    const rx = getSandRiverCenterX(wz);
                    const rw = getSandRiverHalfWidth(wz);
                    const dRiver = Math.abs(wx - rx);
                    const dDrop = Math.hypot(wx - DROP_POS.x, wz - DROP_POS.z);

                    // Determine Sand Dune vs Stratified Canyon Rock blend
                    let sandMix = 0.0;
                    if (dDrop < 25.0) sandMix = Math.max(sandMix, 1.0 - smoothstep(12.0, 25.0, dDrop));
                    if (wz <= 62.0 && wz >= -74.0) {
                        sandMix = Math.max(sandMix, 1.0 - smoothstep(rw * 0.9, rw + 12.5, dRiver));
                    }
                    // Natural pockets of wind-blown sand in low cavern hollows
                    if (fy < 2.25 && n1 > 0.42) {
                        sandMix = Math.max(sandMix, (2.25 - fy) * 0.55);
                    }
                    if (fy > 3.8) sandMix *= Math.max(0, 1.0 - (fy - 3.8) * 0.30);
                    sandMix = clamp(sandMix, 0, 1);

                    // Warm desert canyon sandstone/slate rock vs rich golden-ochre sand
                    const rockR = lerp(0.24, 0.46, strata * 0.65 + n1 * 0.35);
                    const rockG = lerp(0.19, 0.34, strata * 0.65 + n1 * 0.35);
                    const rockB = lerp(0.21, 0.31, strata * 0.50 + n2 * 0.50);

                    const sandR = lerp(0.79, 0.95, n1 * 0.65 + n2 * 0.35);
                    const sandG = lerp(0.59, 0.77, n1 * 0.65 + n2 * 0.35);
                    const sandB = lerp(0.30, 0.45, n1 * 0.65 + n2 * 0.35);

                    floorCols[idx] = [
                        lerp(rockR, sandR, sandMix),
                        lerp(rockG, sandG, sandMix),
                        lerp(rockB, sandB, sandMix)
                    ];
                    floorMats[idx] = sandMix > 0.48 ? MAT_SAND : MAT_ROCK;
                }
            }

            for (let j = 0; j < segsZ; j++) {
                for (let i = 0; i < segsX; i++) {
                    const i00 = j * (segsX + 1) + i;
                    const i10 = i00 + 1;
                    const i01 = i00 + (segsX + 1);
                    const i11 = i01 + 1;

                    const p00 = floorPts[i00], p10 = floorPts[i10];
                    const p01 = floorPts[i01], p11 = floorPts[i11];
                    const c00 = floorCols[i00], c10 = floorCols[i10];
                    const c01 = floorCols[i01], c11 = floorCols[i11];

                    const m1 = (floorMats[i00] + floorMats[i01] + floorMats[i10]) > 1.5 ? MAT_SAND : MAT_ROCK;
                    const m2 = (floorMats[i10] + floorMats[i01] + floorMats[i11]) > 1.5 ? MAT_SAND : MAT_ROCK;

                    cavernFloorBuilder.addTri(
                        ...p00, ...p01, ...p10,
                        (c00[0] + c01[0] + c10[0]) / 3,
                        (c00[1] + c01[1] + c10[1]) / 3,
                        (c00[2] + c01[2] + c10[2]) / 3,
                        0, m1
                    );
                    cavernFloorBuilder.addTri(
                        ...p10, ...p01, ...p11,
                        (c10[0] + c01[0] + c11[0]) / 3,
                        (c10[1] + c01[1] + c11[1]) / 3,
                        (c10[2] + c01[2] + c11[2]) / 3,
                        0, m2
                    );

                    // Vaulted Roof Mesh (leave jagged sinkhole skylight open above DROP_POS [0, +56] and Exit Skylight Fissure)
                    const r00 = roofPts[i00], r10 = roofPts[i10];
                    const r01 = roofPts[i01], r11 = roofPts[i11];
                    const midX = (r00[0] + r11[0]) * 0.5;
                    const midZ = (r00[2] + r11[2]) * 0.5;
                    const holeJagged = 6.4 + Math.sin(Math.atan2(midZ - DROP_POS.z, midX - DROP_POS.x) * 7.0) * 0.85;
                    if (Math.hypot(midX - DROP_POS.x, midZ - DROP_POS.z) > holeJagged && !isExitSkylightOpening(midX, midZ)) {
                        const shade = 0.17 + noise2D(midX * 0.06, midZ * 0.06, 606) * 0.09;
                        cavernRoofBuilder.addTri(...r00, ...r10, ...r01, shade * 1.1, shade * 0.94, shade * 0.98, 0, MAT_ROCK);
                        cavernRoofBuilder.addTri(...r10, ...r11, ...r01, shade * 1.1, shade * 0.94, shade * 0.98, 0, MAT_ROCK);
                    }
                }
            }

            // Jagged Sinkhole Ceiling Chasm Collar + Hanging Desert Roots around [0, +56]
            const rimY = getCavernCeilingHeight(DROP_POS.x, DROP_POS.z);
            cavernRoofBuilder.addCylinder(DROP_POS.x, rimY - 1.8, DROP_POS.z, 8.2, 5.4, 6.2, 18, 0.42, 0.34, 0.27);
            for (let r = 0; r < 14; r++) {
                const a = (r / 14) * Math.PI * 2;
                const rx = DROP_POS.x + Math.cos(a) * 6.4;
                const rz = DROP_POS.z + Math.sin(a) * 6.4;
                cavernRoofBuilder.addIcosahedron(rx, rimY - 1.4, rz, 1.5, 1.2, 1.5, 0.46, 0.37, 0.28, 700 + r);
                if (r % 2 === 0) {
                    // Hanging petrified desert roots dangling from the sinkhole rim
                    cavernRoofBuilder.addCylinder(rx * 0.92, rimY - 5.2, DROP_POS.z + Math.sin(a) * 5.6, 0.04, 0.18, 4.2, 5, 0.38, 0.27, 0.18, 0.12, a, -0.08);
                }
            }

            // Natural Cavern Pillars, Rib Arches & Stalactite Clusters
            const rng = mulberry32(31415);
            for (let s = 0; s < 105; s++) {
                const sx = (rng() - 0.5) * 120.0;
                const sz = (rng() - 0.5) * 128.0;
                if (Math.hypot(sx - DROP_POS.x, sz - DROP_POS.z) < 12.5) continue;
                // Keep stalactites clear of the Eastern Staircase camera & skylight corridor
                if (sx > 25.0 && sz > -62.0 && sz < 26.0) continue;
                const cy = getCavernCeilingHeight(sx, sz);
                const len = 2.8 + rng() * 6.8;
                const rad = 0.55 + rng() * 1.35;
                cavernRoofBuilder.addCylinder(sx, cy - len, sz, 0.04, rad, len, 6, 0.28, 0.23, 0.25);
            }

            // Stratified Sandstone Outcrops, Eroded Hoodoos & Glowing Cavern Crystal Clusters
            for (let b = 0; b < 125; b++) {
                const bx = (rng() - 0.5) * 118.0;
                const bz = (rng() - 0.5) * 126.0;
                const rx = getSandRiverCenterX(bz);
                if (Math.abs(bx - rx) < getSandRiverHalfWidth(bz) + 3.6) continue;
                if (Math.hypot(bx - RUINS_POS.x, bz - RUINS_POS.z) < 23.5) continue;
                if (Math.hypot(bx - PANTHEON_POS.x, bz - PANTHEON_POS.z) < PANTHEON_POS.r + 5.0) continue;
                if (Math.hypot(bx - 22.5, bz - 36.0) < 9.5) continue;
                if (bx > 26.0 && bz > -62.0 && bz < 26.0) continue;

                const by = getCavernFloorHeight(bx, bz);
                if (by > 7.5) continue;
                const br = 0.85 + rng() * 1.9;
                cavernFloorBuilder.setMat(MAT_ROCK);
                // Multi-tiered eroded desert rock outcrop instead of a single blob
                cavernFloorBuilder.addIcosahedron(bx, by + br * 0.32, bz, br * 1.3, br * 0.68, br * 1.05, 0.36, 0.29, 0.28, b * 7 + 1);
                cavernFloorBuilder.addIcosahedron(bx + br * 0.35, by + br * 0.72, bz - br * 0.2, br * 0.75, br * 0.52, br * 0.72, 0.42, 0.34, 0.30, b * 7 + 3);
                if (b % 4 === 0) {
                    // Banked golden sand drift on windward side of rock
                    cavernFloorBuilder.addSandDrift(bx - br * 0.65, by, bz + br * 0.3, br * 1.15, br * 0.48, br * 0.95, b * 11);
                }
                if (b % 5 === 0) {
                    cavernFloorBuilder.setMat(MAT_ORNATE);
                    cavernFloorBuilder.addCylinder(bx + br * 0.55, by + 0.08, bz + br * 0.4, 0.24, 0.03, 1.45, 5, 0.32, 0.88, 0.95, 0.24, rng() * 3, -0.18);
                    cavernFloorBuilder.addCylinder(bx + br * 0.35, by + 0.08, bz + br * 0.6, 0.19, 0.03, 1.05, 5, 0.98, 0.76, 0.28, -0.26, rng() * 3, 0.22);
                }
                if (br > 1.55) addBoxCollider(bx, bz, br * 1.8, br * 1.6, by - 0.2, by + br * 1.15);
            }

            // Volumetric Sunbeam Shafts pouring down through the Ceiling Sinkhole [0, +56] and Northern Surface Exit [+37, -53.5]
            sunShaftBuilder.addCylinder(DROP_POS.x, 1.6, DROP_POS.z, 9.2, 5.2, 23.5, 18, 1.0, 0.90, 0.62, 0.06, 0, -0.04);
            sunShaftBuilder.addCylinder(EXIT_PORTAL.x, 17.75, EXIT_PORTAL.z + 2.5, 5.2, 3.0, 11.5, 14, 1.0, 0.95, 0.74, 0.24, 0, -0.06);
        })();

        // 4B. Sinkhole Cistern, Dual-Layer Sand-Fall Cascade, Stepped Sand River & Three-Arch Bridge
        (function buildSandCascadeAndRiver() {
            const C_SANDSTONE = [0.76, 0.65, 0.47];
            const C_CARVED = [0.64, 0.54, 0.39];
            const C_DARK_STONE = [0.46, 0.38, 0.29];
            const C_TORCH = [0.99, 0.56, 0.16];

            // 1. Carved Sandstone Reception Cistern & Twin Sluiceway Pylons around [0, +56]
            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            const cistSegs = 16;
            for (let i = 0; i < cistSegs; i++) {
                const a = (i / cistSegs) * Math.PI * 2;
                // Leave South-to-North sluiceway mouth open toward the Sand River (-Z)
                if (Math.sin(a) < -0.55) continue;
                const wx = DROP_POS.x + Math.cos(a) * 11.8;
                const wz = DROP_POS.z + Math.sin(a) * 11.8;
                const wy = getCavernFloorHeight(wx, wz);
                cavernFloorBuilder.addChiseledBlock(wx, wy + 0.85, wz, 4.4, 2.1, 1.8, ...(i % 2 === 0 ? C_SANDSTONE : C_CARVED), -a + Math.PI * 0.5, 0.92);
            }
            // Twin Sluiceway Pylons framing the headwaters of the Sand River at Z = +45.0
            [-6.4, 6.4].forEach((px, idx) => {
                const wy = getCavernFloorHeight(px, 45.0);
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(px, wy + 2.4, 45.0, 2.8, 5.2, 2.8, ...C_SANDSTONE, 0, 0.80);
                cavernFloorBuilder.setMat(MAT_ORNATE);
                cavernFloorBuilder.addIcosahedron(px, wy + 5.35, 45.0, 0.42, 0.56, 0.42, ...C_TORCH, 510 + idx);
                addBoxCollider(px, 45.0, 2.8, 2.8, wy, wy + 5.5);
            });

            // 2. Dual-Layer Swirling Sand-Fall Waterfall Plume (Inner dense core + outer billowing veil + Archive leak)
            const topY = getCavernCeilingHeight(DROP_POS.x, DROP_POS.z) + 3.2;
            const botY = getCavernFloorHeight(DROP_POS.x, DROP_POS.z) - 0.35;
            const segsV = 26;
            const radSegs = 18;

            for (let layer = 0; layer < 2; layer++) {
                const rScale = layer === 0 ? 1.0 : 1.55;
                for (let j = 0; j < segsV; j++) {
                    const t0 = j / segsV, t1 = (j + 1) / segsV;
                    const y0 = lerp(topY, botY, t0);
                    const y1 = lerp(topY, botY, t1);
                    // Hourglass waist near mid-air, flaring into a wide bell skirt at impact
                    const prof0 = (1.35 - Math.sin(t0 * Math.PI) * 0.32 + Math.pow(t0, 2.4) * 2.2) * rScale;
                    const prof1 = (1.35 - Math.sin(t1 * Math.PI) * 0.32 + Math.pow(t1, 2.4) * 2.2) * rScale;

                    for (let i = 0; i < radSegs; i++) {
                        const a0 = (i / radSegs) * Math.PI * 2 + t0 * 0.65;
                        const a1 = ((i + 1) / radSegs) * Math.PI * 2 + t0 * 0.65;
                        const a0b = (i / radSegs) * Math.PI * 2 + t1 * 0.65;
                        const a1b = ((i + 1) / radSegs) * Math.PI * 2 + t1 * 0.65;
                        const streak = ((i + j + layer) % 2 === 0) ? 0.045 : -0.035;
                        sandStreamBuilder.addQuad(
                            DROP_POS.x + Math.cos(a0) * prof0, y0, DROP_POS.z + Math.sin(a0) * prof0,
                            DROP_POS.x + Math.cos(a1) * prof0, y0, DROP_POS.z + Math.sin(a1) * prof0,
                            DROP_POS.x + Math.cos(a1b) * prof1, y1, DROP_POS.z + Math.sin(a1b) * prof1,
                            DROP_POS.x + Math.cos(a0b) * prof1, y1, DROP_POS.z + Math.sin(a0b) * prof1,
                            0.96, 0.81, 0.47, streak, MAT_FLOW_SAND
                        );
                    }
                }
            }
            // Secondary slender sand-leak stream pouring through ceiling fissure into the NW Archive Room [-40.5, +20.5]
            sandStreamBuilder.addCylinder(-40.5, 1.3, 20.5, 0.85, 0.24, getCavernCeilingHeight(-40.5, 20.5) - 1.0, 8, 0.95, 0.79, 0.45);

            // 3. Stepped Flowing Sand River Ribbon with V-Chevron Current Profile & Cascading Stone Weirs
            const rSegsZ = 88;
            const rSegsX = 10;
            const zStart = 56.0, zEnd = -70.0;
            for (let j = 0; j < rSegsZ; j++) {
                const z0 = lerp(zStart, zEnd, j / rSegsZ);
                const z1 = lerp(zStart, zEnd, (j + 1) / rSegsZ);
                const cx0 = getSandRiverCenterX(z0), rw0 = getSandRiverHalfWidth(z0) * 0.95;
                const cx1 = getSandRiverCenterX(z1), rw1 = getSandRiverHalfWidth(z1) * 0.95;
                const by0 = getSandRiverBedY(z0) + 0.14;
                const by1 = getSandRiverBedY(z1) + 0.14;

                for (let i = 0; i < rSegsX; i++) {
                    const u0 = -1.0 + (2.0 * i) / rSegsX;
                    const u1 = -1.0 + (2.0 * (i + 1)) / rSegsX;
                    // Parabolic mid-stream crown + V-chevron wave relief
                    const crown0 = (1.0 - u0 * u0) * 0.16 + Math.sin(z0 * 1.4 - Math.abs(u0) * 3.2) * 0.045;
                    const crown1 = (1.0 - u1 * u1) * 0.16 + Math.sin(z0 * 1.4 - Math.abs(u1) * 3.2) * 0.045;
                    const crown2 = (1.0 - u1 * u1) * 0.16 + Math.sin(z1 * 1.4 - Math.abs(u1) * 3.2) * 0.045;
                    const crown3 = (1.0 - u0 * u0) * 0.16 + Math.sin(z1 * 1.4 - Math.abs(u0) * 3.2) * 0.045;
                    const bankShade = -Math.abs((u0 + u1) * 0.5) * 0.08;

                    sandRiverBuilder.addQuad(
                        cx0 + u0 * rw0, by0 + crown0, z0,
                        cx0 + u1 * rw0, by0 + crown1, z0,
                        cx1 + u1 * rw1, by1 + crown2, z1,
                        cx1 + u0 * rw1, by1 + crown3, z1,
                        0.94, 0.77, 0.43, bankShade, MAT_FLOW_SAND
                    );
                }

                // Coursed stone canal embankment curbs lining the Sand River
                if (j % 3 === 0 && Math.abs(z0 - 15.0) > 4.2) {
                    const ang = Math.atan2(cx1 - cx0, z1 - z0);
                    cavernFloorBuilder.setMat(MAT_SANDSTONE);
                    cavernFloorBuilder.addChiseledBlock(cx0 - rw0 - 0.65, by0 + 0.18, z0, 1.15, 0.75, 3.8, ...C_CARVED, ang, 0.92);
                    cavernFloorBuilder.addChiseledBlock(cx0 + rw0 + 0.65, by0 + 0.18, z0, 1.15, 0.75, 3.8, ...C_CARVED, ang, 0.92);
                }
            }

            // Two Ancient Stone Weir Step-Sills (at Z = +28 m and Z = -18 m)
            [28.0, -18.0].forEach(wz => {
                const wx = getSandRiverCenterX(wz);
                const rw = getSandRiverHalfWidth(wz);
                const wy = getSandRiverBedY(wz);
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(wx - rw - 1.1, wy + 0.75, wz, 2.2, 1.9, 2.2, ...C_DARK_STONE, 0, 0.88);
                cavernFloorBuilder.addChiseledBlock(wx + rw + 1.1, wy + 0.75, wz, 2.2, 1.9, 2.2, ...C_DARK_STONE, 0, 0.88);
                cavernFloorBuilder.addChiseledBlock(wx, wy - 0.12, wz, rw * 2.0, 0.55, 1.25, ...C_CARVED);
            });

            // Half-Submerged Eroded Colossus Head tilted in the Sand River at Z = -2.0 m
            const headX = getSandRiverCenterX(-2.0) - 2.6;
            const headY = getSandRiverBedY(-2.0);
            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            cavernFloorBuilder.addChiseledBlock(headX, headY + 0.65, -2.0, 2.4, 2.1, 2.2, ...C_CARVED, 0.45, 0.82);
            cavernFloorBuilder.addIcosahedron(headX + 0.2, headY + 0.85, -1.6, 1.05, 1.25, 0.98, ...C_SANDSTONE, 808);

            // Terraced Abyssal Sand Drain Whirlpool at Z = -70.0 m
            const drainX = getSandRiverCenterX(-70.0);
            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            cavernFloorBuilder.addCylinder(drainX, -2.2, -70.0, 2.4, 6.4, 2.1, 20, 0.14, 0.11, 0.12);
            cavernFloorBuilder.addCylinder(drainX, -0.45, -70.0, 6.4, 7.2, 0.45, 20, ...C_DARK_STONE);

            // 4. Three-Arch Stone Bridge at Z = +15.0 m connecting West Ruins directly toward the East Staircase Plaza
            const brZ = 15.0;
            const brX = getSandRiverCenterX(brZ);
            const brDeckY = 2.45;
            const brSpan = 18.0;

            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            // Bridge stone piers & cutwaters
            [-6.4, -2.1, 2.1, 6.4].forEach(px => {
                cavernFloorBuilder.addChiseledBlock(brX + px, brDeckY - 1.25, brZ, 1.55, 2.5, 5.2, ...C_DARK_STONE, 0, 0.90);
            });
            // Arch spandrel beam + individual beveled deck flagstones
            cavernFloorBuilder.addChiseledBlock(brX, brDeckY - 0.24, brZ, brSpan, 0.48, 4.8, ...C_CARVED);
            for (let t = 0; t < 9; t++) {
                const tx = brX - brSpan * 0.5 + (t + 0.5) * (brSpan / 9);
                cavernFloorBuilder.addChiseledBlock(tx, brDeckY + 0.04, brZ, (brSpan / 9) - 0.08, 0.16, 4.5, ...(t % 2 === 0 ? C_SANDSTONE : C_CARVED));
            }
            // West & East sloped approach ramps so walking onto the bridge is completely smooth
            const westGroundY = getCavernFloorHeight(brX - brSpan * 0.5 - 3.2, brZ);
            const eastGroundY = getCavernFloorHeight(brX + brSpan * 0.5 + 3.2, brZ);
            cavernFloorBuilder.addChiseledBlock(brX - brSpan * 0.5 - 1.6, (brDeckY + westGroundY) * 0.5 - 0.1, brZ, 3.4, 0.45, 4.6, ...C_SANDSTONE);
            cavernFloorBuilder.addChiseledBlock(brX + brSpan * 0.5 + 1.6, (brDeckY + eastGroundY) * 0.5 - 0.1, brZ, 3.4, 0.45, 4.6, ...C_SANDSTONE);

            addWalkableSurface(brX - brSpan * 0.5, brX + brSpan * 0.5, brZ - 2.3, brZ + 2.3, brDeckY + 0.12, brDeckY + 0.12, 'flat');
            addWalkableSurface(brX - brSpan * 0.5 - 3.4, brX - brSpan * 0.5 + 0.2, brZ - 2.3, brZ + 2.3, westGroundY, brDeckY + 0.12, 'x');
            addWalkableSurface(brX + brSpan * 0.5 - 0.2, brX + brSpan * 0.5 + 3.4, brZ - 2.3, brZ + 2.3, brDeckY + 0.12, eastGroundY, 'x');

            // Low side parapets & 4 corner fire-braziers on the bridge
            cavernFloorBuilder.addChiseledBlock(brX, brDeckY + 0.45, brZ - 2.25, brSpan, 0.65, 0.45, ...C_CARVED);
            cavernFloorBuilder.addChiseledBlock(brX, brDeckY + 0.45, brZ + 2.25, brSpan, 0.65, 0.45, ...C_CARVED);
            addBoxCollider(brX, brZ - 2.25, brSpan, 0.5, brDeckY, brDeckY + 0.9);
            addBoxCollider(brX, brZ + 2.25, brSpan, 0.5, brDeckY, brDeckY + 0.9);

            [[-brSpan * 0.5, -2.25], [brSpan * 0.5, -2.25], [-brSpan * 0.5, 2.25], [brSpan * 0.5, 2.25]].forEach(([ox, oz], idx) => {
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(brX + ox, brDeckY + 0.65, brZ + oz, 0.85, 1.15, 0.85, ...C_SANDSTONE);
                cavernFloorBuilder.setMat(MAT_ORNATE);
                cavernFloorBuilder.addIcosahedron(brX + ox, brDeckY + 1.42, brZ + oz, 0.28, 0.38, 0.28, ...C_TORCH, 540 + idx);
            });
        })();

        // 4C. Forgotten Subterranean Civilization Complex, Sun-Disc Pantheon & Northward Cliffside Exit Staircase
        (function buildCivilizationRuinsPantheonAndExit() {
            const C_SANDSTONE = [0.78, 0.67, 0.49];
            const C_CARVED = [0.66, 0.56, 0.41];
            const C_DARK_STONE = [0.48, 0.40, 0.31];
            const C_BASALT = [0.20, 0.19, 0.24];
            const C_GOLD = [0.96, 0.82, 0.34];
            const C_TORCH = [0.99, 0.56, 0.16];
            const C_WOOD = [0.46, 0.28, 0.16];
            const C_TERRACOTTA = [0.72, 0.39, 0.24];
            const C_DAYLIGHT = [1.00, 0.96, 0.80];

            function addCoursedWall(cx, cz, wX, dZ, hY, col = C_SANDSTONE, baseYOverride = null, collide = true, seed = 1) {
                const baseY = baseYOverride !== null ? baseYOverride : getCavernFloorHeight(cx, cz);
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                const alongX = wX >= dZ;
                const length = alongX ? wX : dZ;
                const thick = alongX ? dZ : wX;
                const courses = Math.max(2, Math.round(hY / 0.88));
                const courseH = hY / courses;
                const blockSpan = 2.15;
                const numBlocks = Math.max(1, Math.round(length / blockSpan));
                const actualSpan = length / numBlocks;
                const rng = mulberry32(seed);

                cavernFloorBuilder.addChiseledBlock(cx, baseY + 0.18, cz, wX + 0.24, 0.42, dZ + 0.24, ...C_DARK_STONE, 0, 0.94);

                for (let c = 0; c < courses; c++) {
                    const cy = baseY + 0.35 + (c + 0.5) * courseH;
                    const batter = 1.0 - (c / courses) * 0.10;
                    const isFrieze = (c === Math.floor(courses * 0.6));
                    for (let b = 0; b < numBlocks; b++) {
                        if (c === courses - 1 && rng() > 0.76 && numBlocks > 2) continue;
                        const offset = -length * 0.5 + (b + 0.5) * actualSpan;
                        const bx = alongX ? (cx + offset) : cx;
                        const bz = alongX ? cz : (cz + offset);
                        const shade = (rng() - 0.5) * 0.05 + (isFrieze ? -0.06 : 0);
                        const bw = alongX ? (actualSpan - 0.05) : (thick * batter * (isFrieze ? 0.92 : 1.0));
                        const bd = alongX ? (thick * batter * (isFrieze ? 0.92 : 1.0)) : (actualSpan - 0.05);
                        cavernFloorBuilder.addChiseledBlock(
                            bx, cy, bz, bw, courseH - 0.03, bd,
                            col[0] + shade, col[1] + shade, col[2] + shade, 0, 0.97, 0.05
                        );
                    }
                }
                if (collide) addBoxCollider(cx, cz, wX, dZ, baseY - 0.3, baseY + hY + 0.35);
            }

            function addFlagstoneCourt(cx, cz, baseY, spanX, spanZ, tileSize = 2.4, seed = 10) {
                const nx = Math.max(1, Math.round(spanX / tileSize));
                const nz = Math.max(1, Math.round(spanZ / tileSize));
                const dx = spanX / nx, dz = spanZ / nz;

                cavernFloorBuilder.setMat(MAT_SAND);
                cavernFloorBuilder.addBox(cx, baseY + 0.02, cz, spanX, 0.12, spanZ, 0.86, 0.68, 0.38);

                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                for (let ix = 0; ix < nx; ix++) {
                    for (let iz = 0; iz < nz; iz++) {
                        const hval = hash2D(ix, iz, seed);
                        if (hval > 0.91) continue;
                        const tx = cx - spanX * 0.5 + (ix + 0.5) * dx;
                        const tz = cz - spanZ * 0.5 + (iz + 0.5) * dz;
                        const yOff = (hval - 0.5) * 0.055;
                        const shade = (hval - 0.5) * 0.08;
                        const col = ((ix + iz) % 2 === 0) ? C_SANDSTONE : C_CARVED;
                        cavernFloorBuilder.addChiseledBlock(
                            tx, baseY + 0.11 + yOff, tz,
                            dx - 0.10, 0.16, dz - 0.10,
                            col[0] + shade, col[1] + shade, col[2] + shade,
                            (hval - 0.5) * 0.05, 0.96, 0.03
                        );
                    }
                }
            }

            function addLotusPillar(cx, cz, rad, h, broken = false, baseYOverride = null, seed = 1) {
                const baseY = baseYOverride !== null ? baseYOverride : getCavernFloorHeight(cx, cz);
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(cx, baseY + 0.22, cz, rad * 2.65, 0.44, rad * 2.65, ...C_DARK_STONE, 0, 0.92);
                cavernFloorBuilder.addCylinder(cx, baseY + 0.44, cz, rad * 1.22, rad * 1.05, 0.30, 10, ...C_CARVED);

                const drums = broken ? 3 : 5;
                const drumH = (h - 0.7) / drums;
                for (let d = 0; d < drums; d++) {
                    const r0 = rad * (1.0 - d * 0.03);
                    const r1 = rad * (1.0 - (d + 1) * 0.03);
                    const c = d % 2 === 0 ? C_SANDSTONE : C_CARVED;
                    cavernFloorBuilder.addCylinder(cx, baseY + 0.74 + d * drumH, cz, r0, r1, drumH - 0.03, 10, ...c);
                }

                const topY = baseY + 0.74 + drums * drumH;
                if (broken) {
                    cavernFloorBuilder.addIcosahedron(cx, topY + 0.1, cz, rad * 0.88, 0.42, rad * 0.85, ...C_CARVED, seed + 17);
                } else {
                    cavernFloorBuilder.addCylinder(cx, topY - 0.05, cz, rad * 0.85, rad * 1.42, 0.62, 10, ...C_CARVED);
                    cavernFloorBuilder.addChiseledBlock(cx, topY + 0.72, cz, rad * 2.55, 0.34, rad * 2.55, ...C_SANDSTONE);
                }
                addBoxCollider(cx, cz, rad * 2.25, rad * 2.25, baseY - 0.2, baseY + h + 0.8);
            }

            function addAmphoraCluster(cx, baseY, cz, seed = 1) {
                const rng = mulberry32(seed);
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                for (let a = 0; a < 3; a++) {
                    const ax = cx + (a - 1) * 0.55 + (rng() - 0.5) * 0.2;
                    const az = cz + (rng() - 0.5) * 0.5;
                    const sc = 0.75 + rng() * 0.4;
                    const tilt = a === 2 ? 1.15 : 0.0;
                    cavernFloorBuilder.addCylinder(ax, baseY + 0.05, az, 0.14 * sc, 0.30 * sc, 0.48 * sc, 8, ...C_TERRACOTTA, tilt, rng() * 3, 0);
                    cavernFloorBuilder.addCylinder(ax, baseY + (tilt > 0 ? 0.12 : 0.50 * sc), az, 0.30 * sc, 0.12 * sc, 0.38 * sc, 8, ...C_TERRACOTTA, tilt, rng() * 3, 0);
                }
            }

            function addGuardianColossus(cx, cz, baseY, rotY = 0) {
                const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
                const xf = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];

                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(cx, baseY + 0.45, cz, 3.8, 0.9, 4.2, ...C_DARK_STONE, rotY, 0.94);
                const [bx, bz] = xf(0, -1.1);
                cavernFloorBuilder.addChiseledBlock(bx, baseY + 2.6, bz, 2.8, 3.5, 1.3, ...C_CARVED, rotY, 0.90);

                [-0.68, 0.68].forEach(lx => {
                    const [kx, kz] = xf(lx, 0.75);
                    cavernFloorBuilder.addChiseledBlock(kx, baseY + 1.65, kz, 0.82, 1.55, 1.65, ...C_SANDSTONE, rotY, 0.92);
                    const [fx, fz] = xf(lx, 1.55);
                    cavernFloorBuilder.addChiseledBlock(fx, baseY + 1.05, fz, 0.78, 0.42, 0.95, ...C_SANDSTONE, rotY);
                });

                const [tx, tz] = xf(0, -0.15);
                cavernFloorBuilder.addChiseledBlock(tx, baseY + 3.25, tz, 2.35, 2.15, 1.35, ...C_SANDSTONE, rotY, 1.08);

                const [hx, hz] = xf(0, -0.10);
                cavernFloorBuilder.addChiseledBlock(hx, baseY + 4.95, hz, 1.65, 1.35, 1.35, ...C_CARVED, rotY, 0.82);
                const [fcx, fcz] = xf(0, 0.25);
                cavernFloorBuilder.addIcosahedron(fcx, baseY + 4.92, fcz, 0.52, 0.62, 0.48, ...C_SANDSTONE, 77);

                const [sx, sz] = xf(1.05, 0.95);
                cavernFloorBuilder.setMat(MAT_ORNATE);
                cavernFloorBuilder.addCylinder(sx, baseY + 0.9, sz, 0.09, 0.09, 4.6, 6, ...C_GOLD);
                cavernFloorBuilder.addIcosahedron(sx, baseY + 5.65, sz, 0.26, 0.36, 0.22, ...C_GOLD, 88);

                addBoxCollider(cx, cz, 3.8, 4.2, baseY, baseY + 6.0);
            }

            // =================================================================
            // 1. ANCIENT SUBTERRANEAN CIVILIZATION COMPLEX ([-34, +14])
            // =================================================================
            const rx = RUINS_POS.x, rz = RUINS_POS.z;
            const rY = 1.20;

            addFlagstoneCourt(rx + 1.0, rz, rY, 31.0, 28.0, 2.2, 42);

            [[rx + 17.5, rz - 5.2], [rx + 17.5, rz + 5.2]].forEach(([ox, oz], idx) => {
                const oy = getCavernFloorHeight(ox, oz);
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(ox, oy + 0.45, oz, 2.2, 0.9, 2.2, ...C_DARK_STONE, 0, 0.92);
                const obH = idx === 0 ? 6.8 : 4.2;
                cavernFloorBuilder.addChiseledBlock(ox, oy + 0.9 + obH * 0.5, oz, 1.35, obH, 1.35, ...C_SANDSTONE, 0, 0.64);
                if (idx === 0) {
                    cavernFloorBuilder.setMat(MAT_ORNATE);
                    cavernFloorBuilder.addCylinder(ox, oy + 0.9 + obH, oz, 0.62, 0.02, 0.95, 4, ...C_GOLD, 0, Math.PI * 0.25, 0);
                } else {
                    cavernFloorBuilder.setMat(MAT_SANDSTONE);
                    cavernFloorBuilder.addChiseledBlock(ox + 2.4, oy + 0.42, oz + 1.4, 0.95, 0.95, 2.6, ...C_CARVED, 0.55);
                }
                addBoxCollider(ox, oz, 2.2, 2.2, oy, oy + obH + 1.5);
            });

            addCoursedWall(rx - 14.5, rz, 1.55, 27.5, 5.8, C_SANDSTONE, rY, true, 101);
            addCoursedWall(rx - 8.5, rz - 13.5, 11.2, 1.4, 5.0, C_SANDSTONE, rY, true, 102);
            addCoursedWall(rx + 8.5, rz - 13.5, 11.2, 1.4, 4.3, C_CARVED, rY, true, 103);
            addCoursedWall(rx - 8.5, rz + 13.5, 11.2, 1.4, 4.6, C_CARVED, rY, true, 104);
            addCoursedWall(rx + 8.5, rz + 13.5, 11.2, 1.4, 3.8, C_SANDSTONE, rY, true, 105);
            addCoursedWall(rx + 14.5, rz - 8.8, 1.5, 9.6, 5.4, C_SANDSTONE, rY, true, 106);
            addCoursedWall(rx + 14.5, rz + 8.8, 1.5, 9.6, 4.7, C_SANDSTONE, rY, true, 107);

            addCoursedWall(rx - 2.0, rz - 3.6, 1.25, 13.0, 4.2, C_CARVED, rY, true, 108);
            addCoursedWall(rx - 8.0, rz + 3.0, 11.0, 1.25, 3.8, C_CARVED, rY, true, 109);

            addLotusPillar(rx + 9.2, rz - 4.4, 0.85, 5.1, false, rY, 11);
            addLotusPillar(rx + 9.2, rz + 4.4, 0.85, 3.5, true, rY, 12);
            addLotusPillar(rx + 3.2, rz - 4.4, 0.85, 5.1, false, rY, 13);
            addLotusPillar(rx - 8.2, rz - 7.8, 0.78, 4.8, false, rY, 14);
            addLotusPillar(rx - 8.2, rz + 8.6, 0.78, 3.1, true, rY, 15);

            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            cavernFloorBuilder.addChiseledBlock(rx + 6.2, rY + 6.05, rz - 4.4, 7.6, 0.72, 1.65, ...C_SANDSTONE);

            cavernFloorBuilder.addChiseledBlock(rx, rY + 0.22, rz - 9.8, 5.2, 0.36, 4.4, ...C_DARK_STONE);
            addWalkableSurface(rx - 2.6, rx + 2.6, rz - 12.0, rz - 7.6, rY + 0.38, rY + 0.38, 'flat');
            cavernFloorBuilder.addChiseledBlock(rx - 12.8, rY + 1.45, rz + 8.5, 1.1, 2.6, 4.8, ...C_DARK_STONE);
            addBoxCollider(rx - 12.8, rz + 8.5, 1.3, 4.9, rY, rY + 2.8);
            addAmphoraCluster(rx + 11.5, rY + 0.15, rz - 10.8, 301);
            addAmphoraCluster(rx - 5.5, rY + 0.15, rz + 11.2, 302);

            cavernFloorBuilder.addSandDrift(-40.5, rY + 0.1, 20.5, 3.4, 1.35, 3.2, 401);
            cavernFloorBuilder.addSandDrift(rx + 14.2, rY + 0.1, rz + 3.2, 2.8, 0.95, 2.4, 402);
            cavernFloorBuilder.addSandDrift(rx - 12.5, rY + 0.1, rz - 11.5, 2.6, 1.05, 2.5, 403);

            // East Riverside Watch-Pavilion Ruin at [+22.5, +36.0] housing Chest #3
            const ovX = 22.5, ovZ = 36.0, ovY = getCavernFloorHeight(ovX, ovZ);
            addFlagstoneCourt(ovX, ovZ, ovY, 10.0, 10.0, 2.0, 77);
            addLotusPillar(ovX - 3.6, ovZ - 3.6, 0.68, 4.2, false, ovY, 21);
            addLotusPillar(ovX + 3.6, ovZ - 3.6, 0.68, 4.2, false, ovY, 22);
            addLotusPillar(ovX - 3.6, ovZ + 3.6, 0.68, 2.6, true, ovY, 23);
            addLotusPillar(ovX + 3.6, ovZ + 3.6, 0.68, 3.1, true, ovY, 24);
            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            cavernFloorBuilder.addChiseledBlock(ovX, ovY + 5.0, ovZ - 3.6, 8.8, 0.62, 1.35, ...C_SANDSTONE);
            addAmphoraCluster(ovX + 2.6, ovY + 0.16, ovZ + 2.2, 305);

            // Blazing Copper Torch Braziers illuminating the Ancient Chambers
            [
                [rx + 13.0, rz - 4.5, rY], [rx + 13.0, rz + 4.5, rY],
                [rx - 4.2, rz - 11.2, rY], [rx - 12.2, rz + 4.8, rY],
                [ovX - 3.6, ovZ + 1.2, ovY]
            ].forEach(([tx, tz, ty], idx) => {
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addCylinder(tx, ty + 0.15, tz, 0.48, 0.34, 1.28, 8, ...C_BASALT);
                cavernFloorBuilder.setMat(MAT_ORNATE);
                cavernFloorBuilder.addIcosahedron(tx, ty + 1.68, tz, 0.36, 0.50, 0.36, ...C_TORCH, 30 + idx);
            });

            // =================================================================
            // 2. THREE ORNATE INTERACTIVE TREASURE CHESTS
            // =================================================================
            treasureChests.forEach((ch, idx) => {
                const cy = getWalkableHeightAt(ch.x, ch.z, 999);
                ch.y = cy;
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(ch.x, cy + 0.14, ch.z, 2.35, 0.28, 1.75, ...C_CARVED, 0, 0.92);
                cavernFloorBuilder.setMat(MAT_ORNATE);
                cavernFloorBuilder.addChiseledBlock(ch.x, cy + 0.58, ch.z, 1.52, 0.64, 1.00, ...C_WOOD, 0, 1.04);
                cavernFloorBuilder.addBox(ch.x - 0.52, cy + 0.58, ch.z, 0.16, 0.66, 1.04, ...C_GOLD);
                cavernFloorBuilder.addBox(ch.x + 0.52, cy + 0.58, ch.z, 0.16, 0.66, 1.04, ...C_GOLD);
                cavernFloorBuilder.addBox(ch.x, cy + 0.68, ch.z + 0.50, 0.26, 0.26, 0.08, ...C_GOLD);
                cavernFloorBuilder.addIcosahedron(ch.x, cy + 0.78, ch.z, 0.42, 0.25, 0.30, ...C_GOLD, 90 + idx);

                const lidB = chestLidBuilders[idx];
                lidB.addChiseledBlock(0, 0.16, 0.45, 1.54, 0.32, 1.02, ...C_WOOD, 0, 0.86);
                lidB.addBox(-0.52, 0.18, 0.45, 0.17, 0.34, 1.05, ...C_GOLD);
                lidB.addBox(0.52, 0.18, 0.45, 0.17, 0.34, 1.05, ...C_GOLD);
                addBoxCollider(ch.x, ch.z, 1.65, 1.15, cy, cy + 1.05);
            });

            // =================================================================
            // 3. SUNKEN SUN-DISC PANTHEON COURT ([0, -44], r = 22 m — Peaceful Sanctuary)
            // =================================================================
            const px0 = PANTHEON_POS.x, pz0 = PANTHEON_POS.z;
            const pY = 1.35;

            [-7.0, 7.0].forEach((px, idx) => {
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(px0 + px, pY + 3.6, pz0 + 21.5, 4.6, 7.2, 2.6, ...C_SANDSTONE, 0, 0.78);
                addBoxCollider(px0 + px, pz0 + 21.5, 4.6, 2.6, pY, pY + 7.4);
                addGuardianColossus(px0 + (idx === 0 ? -7.4 : 7.4), pz0 + 26.0, getCavernFloorHeight(px0 + px, pz0 + 26.0), 0);
            });

            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            cavernFloorBuilder.addCylinder(px0, pY - 0.08, pz0, PANTHEON_POS.r + 0.8, PANTHEON_POS.r + 0.4, 0.28, 32, ...C_BASALT);
            cavernFloorBuilder.addCylinder(px0, pY + 0.04, pz0, 16.0, 15.8, 0.18, 28, ...C_DARK_STONE);
            cavernFloorBuilder.addCylinder(px0, pY + 0.10, pz0, 8.6, 8.4, 0.16, 24, ...C_CARVED);
            cavernFloorBuilder.setMat(MAT_ORNATE);
            cavernFloorBuilder.addCylinder(px0, pY + 0.14, pz0, 3.6, 3.5, 0.14, 18, ...C_GOLD);

            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            cavernFloorBuilder.addChiseledBlock(px0, pY + 0.65, pz0, 1.8, 0.95, 1.8, ...C_CARVED, 0, 0.85);
            cavernFloorBuilder.setMat(MAT_ORNATE);
            cavernFloorBuilder.addCylinder(px0, pY + 1.12, pz0, 0.36, 0.03, 1.45, 4, ...C_GOLD, 0, Math.PI * 0.25, 0);
            addBoxCollider(px0, pz0, 1.8, 1.8, pY, pY + 2.4);

            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            for (let r = 0; r < 12; r++) {
                const a = (r / 12) * Math.PI * 2;
                const mx = px0 + Math.cos(a) * 12.2;
                const mz = pz0 + Math.sin(a) * 12.2;
                cavernFloorBuilder.addChiseledBlock(mx, pY + 0.12, mz, 1.05, 0.16, 7.4, ...C_SANDSTONE, -a);
            }

            for (let m = 0; m < 8; m++) {
                const ang = (m / 8) * Math.PI * 2;
                if (Math.sin(ang) > 0.80) continue;
                const mx = px0 + Math.cos(ang) * (PANTHEON_POS.r - 1.8);
                const mz = pz0 + Math.sin(ang) * (PANTHEON_POS.r - 1.8);
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(mx, pY + 3.5, mz, 2.3, 7.0, 2.3, ...C_CARVED, -ang, 0.78);
                cavernFloorBuilder.setMat(MAT_ORNATE);
                cavernFloorBuilder.addCylinder(mx, pY + 7.0, mz, 0.88, 0.04, 1.05, 4, ...C_GOLD, 0, -ang + Math.PI * 0.25, 0);
                addBoxCollider(mx, mz, 2.4, 2.4, pY, pY + 8.0);

                const fx = px0 + Math.cos(ang) * (PANTHEON_POS.r - 4.6);
                const fz = pz0 + Math.sin(ang) * (PANTHEON_POS.r - 4.6);
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addCylinder(fx, pY + 0.15, fz, 0.78, 0.54, 1.2, 8, ...C_CARVED);
                cavernFloorBuilder.setMat(MAT_ORNATE);
                cavernFloorBuilder.addIcosahedron(fx, pY + 1.62, fz, 0.48, 0.65, 0.48, ...C_TORCH, 50 + m);
            }

            // =================================================================
            // 4. NORTHWARD-ASCENDING CLIFFSIDE STAIRCASE & WALK-THROUGH SURFACE EXIT
            //    Climbs Northward (-Z, away from camera!) with 64 physical treads & side rails
            // =================================================================
            cavernFloorBuilder.setMat(MAT_SANDSTONE);

            const f1CenterX = 34.0;
            const f1HalfW = 3.3;
            const f1StartZ = 17.0, f1EndZ = -11.0;
            const f1StartY = 1.35, f1EndY = 9.35;
            const steps1 = 32;

            addFlagstoneCourt(f1CenterX, 20.2, f1StartY - 0.14, 8.6, 6.4, 2.0, 141);
            addWalkableSurface(f1CenterX - f1HalfW - 0.6, f1CenterX + f1HalfW + 0.6, 17.0, 23.4, f1StartY, f1StartY, 'flat');

            [-f1HalfW - 0.55, f1HalfW + 0.55].forEach((ox, idx) => {
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addChiseledBlock(f1CenterX + ox, f1StartY + 1.25, 17.6, 1.15, 2.5, 1.15, ...C_SANDSTONE, 0, 0.86);
                cavernFloorBuilder.setMat(MAT_ORNATE);
                cavernFloorBuilder.addIcosahedron(f1CenterX + ox, f1StartY + 2.75, 17.6, 0.36, 0.48, 0.36, ...C_TORCH, 610 + idx);
                addBoxCollider(f1CenterX + ox, 17.6, 1.15, 1.15, f1StartY, f1StartY + 2.8);
            });

            const stepDepth1 = Math.abs(f1StartZ - f1EndZ) / steps1;
            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            for (let s = 0; s < steps1; s++) {
                const t0 = s / steps1, t1 = (s + 1) / steps1;
                const sy = lerp(f1StartY, f1EndY, t1);
                const sz = lerp(f1StartZ, f1EndZ, (t0 + t1) * 0.5);

                cavernFloorBuilder.addChiseledBlock(f1CenterX, sy * 0.5 - 0.12, sz, f1HalfW * 2.0, sy, stepDepth1 + 0.06, ...(s % 2 === 0 ? C_DARK_STONE : C_CARVED), 0, 0.98);
                cavernFloorBuilder.addChiseledBlock(f1CenterX, sy - 0.09, sz, f1HalfW * 2.0 + 0.25, 0.20, stepDepth1 + 0.12, ...(s % 2 === 0 ? C_SANDSTONE : C_CARVED), 0, 0.98, 0.04);

                if (s % 2 === 0) {
                    const bH = sy + 0.90;
                    cavernFloorBuilder.addChiseledBlock(f1CenterX - f1HalfW - 0.48, bH * 0.5, sz, 0.85, bH, stepDepth1 * 2.02, ...C_CARVED, 0, 0.96);
                    cavernFloorBuilder.addChiseledBlock(f1CenterX + f1HalfW + 0.48, bH * 0.5, sz, 0.85, bH, stepDepth1 * 2.02, ...C_CARVED, 0, 0.96);
                }
                if (s % 8 === 3) {
                    cavernFloorBuilder.addSandDrift(f1CenterX + f1HalfW - 0.65, sy, sz, 0.85, 0.26, 0.75, 630 + s);
                }
            }
            addWalkableSurface(f1CenterX - f1HalfW, f1CenterX + f1HalfW, f1StartZ + 0.25, f1EndZ - 0.25, f1StartY, f1EndY, 'z', steps1);

            for (let seg = 0; seg < 8; seg++) {
                const zA = lerp(f1StartZ, f1EndZ, seg / 8);
                const zB = lerp(f1StartZ, f1EndZ, (seg + 1) / 8);
                const segCz = (zA + zB) * 0.5;
                const segLen = Math.abs(zA - zB);
                const segTopY = lerp(f1StartY, f1EndY, (seg + 1) / 8);
                const segBotY = lerp(f1StartY, f1EndY, seg / 8);

                addBoxCollider(f1CenterX - f1HalfW - 0.48, segCz, 0.90, segLen, 0.0, segTopY + 0.95);
                addBoxCollider(f1CenterX + f1HalfW + 0.48, segCz, 0.90, segLen, 0.0, segTopY + 0.95);
                if (segBotY > 2.3) {
                    addBoxCollider(f1CenterX, segCz, f1HalfW * 2.0, segLen, 0.0, segBotY - 0.55);
                }
            }

            // Mid-Cliff Overlook Terrace ([30.7 .. 40.3, -11.0 .. -19.0] at Y = 9.35 m)
            const midMinX = 30.7, midMaxX = 40.3;
            const midStartZ = -11.0, midEndZ = -19.0;
            const midCx = (midMinX + midMaxX) * 0.5;
            const midCz = (midStartZ + midEndZ) * 0.5;
            const midW = midMaxX - midMinX;
            const midD = Math.abs(midStartZ - midEndZ);

            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            cavernFloorBuilder.addChiseledBlock(midCx, (f1EndY - 0.16) * 0.5, midCz, midW + 0.8, f1EndY - 0.16, midD + 0.4, ...C_DARK_STONE, 0, 0.96);
            addFlagstoneCourt(midCx, midCz, f1EndY - 0.14, midW, midD, 2.0, 95);
            addAmphoraCluster(31.9, f1EndY, -17.2, 312);
            addWalkableSurface(midMinX, midMaxX, midEndZ - 0.2, midStartZ + 0.2, f1EndY, f1EndY, 'flat');

            addBoxCollider(midCx, midCz, midW + 0.6, midD, 0.0, f1EndY - 0.55);
            cavernFloorBuilder.addChiseledBlock(midMinX - 0.45, f1EndY + 0.48, midCz, 0.85, 0.96, midD + 0.8, ...C_CARVED);
            addBoxCollider(midMinX - 0.45, midCz, 0.90, midD + 0.8, 0.0, f1EndY + 1.0);
            cavernFloorBuilder.addChiseledBlock(midMaxX + 0.45, f1EndY + 0.48, midCz, 0.85, 0.96, midD + 0.8, ...C_CARVED);
            addBoxCollider(midMaxX + 0.45, midCz, 0.90, midD + 0.8, 0.0, f1EndY + 1.0);
            cavernFloorBuilder.addChiseledBlock(32.1, f1EndY + 0.48, midEndZ - 0.35, 3.0, 0.96, 0.8, ...C_CARVED);
            addBoxCollider(32.1, midEndZ - 0.35, 3.0, 0.85, f1EndY - 0.2, f1EndY + 1.0);
            cavernFloorBuilder.addChiseledBlock(38.9, f1EndY + 0.48, midStartZ + 0.35, 3.0, 0.96, 0.8, ...C_CARVED);
            addBoxCollider(38.9, midStartZ + 0.35, 3.0, 0.85, f1EndY - 0.2, f1EndY + 1.0);

            // Flight 2: Continues Northward (-Z) from [37.0, -19.0, Y=9.35m] -> [37.0, -47.0, Y=17.75m]
            const f2CenterX = 37.0;
            const f2HalfW = 3.3;
            const f2StartZ = -19.0, f2EndZ = -47.0;
            const f2EndY = 17.75;
            const steps2 = 32;
            const stepDepth2 = Math.abs(f2StartZ - f2EndZ) / steps2;

            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            for (let s = 0; s < steps2; s++) {
                const t0 = s / steps2, t1 = (s + 1) / steps2;
                const sy = lerp(f1EndY, f2EndY, t1);
                const sz = lerp(f2StartZ, f2EndZ, (t0 + t1) * 0.5);

                cavernFloorBuilder.addChiseledBlock(f2CenterX, sy * 0.5 - 0.12, sz, f2HalfW * 2.0, sy, stepDepth2 + 0.06, ...(s % 2 === 0 ? C_DARK_STONE : C_CARVED), 0, 0.98);
                cavernFloorBuilder.addChiseledBlock(f2CenterX, sy - 0.09, sz, f2HalfW * 2.0 + 0.25, 0.20, stepDepth2 + 0.12, ...(s % 2 === 0 ? C_SANDSTONE : C_CARVED), 0, 0.98, 0.04);

                if (s % 2 === 0) {
                    const bH = sy + 0.90;
                    cavernFloorBuilder.addChiseledBlock(f2CenterX - f2HalfW - 0.48, bH * 0.5, sz, 0.85, bH, stepDepth2 * 2.02, ...C_CARVED, 0, 0.96);
                    cavernFloorBuilder.addChiseledBlock(f2CenterX + f2HalfW + 0.48, bH * 0.5, sz, 0.85, bH, stepDepth2 * 2.02, ...C_CARVED, 0, 0.96);
                }
            }
            addWalkableSurface(f2CenterX - f2HalfW, f2CenterX + f2HalfW, f2StartZ + 0.25, f2EndZ - 0.25, f1EndY, f2EndY, 'z', steps2);

            for (let seg = 0; seg < 8; seg++) {
                const zA = lerp(f2StartZ, f2EndZ, seg / 8);
                const zB = lerp(f2StartZ, f2EndZ, (seg + 1) / 8);
                const segCz = (zA + zB) * 0.5;
                const segLen = Math.abs(zA - zB);
                const segTopY = lerp(f1EndY, f2EndY, (seg + 1) / 8);
                const segBotY = lerp(f1EndY, f2EndY, seg / 8);

                addBoxCollider(f2CenterX - f2HalfW - 0.48, segCz, 0.90, segLen, 0.0, segTopY + 0.95);
                addBoxCollider(f2CenterX + f2HalfW + 0.48, segCz, 0.90, segLen, 0.0, segTopY + 0.95);
                addBoxCollider(f2CenterX, segCz, f2HalfW * 2.0, segLen, 0.0, segBotY - 0.55);
            }

            [
                [f1CenterX - f1HalfW - 0.48, 3.0, lerp(f1StartY, f1EndY, 0.5)],
                [midMinX - 0.45, -15.0, f1EndY],
                [f2CenterX - f2HalfW - 0.48, -33.0, lerp(f1EndY, f2EndY, 0.5)]
            ].forEach(([tx, tz, ty], idx) => {
                cavernFloorBuilder.setMat(MAT_SANDSTONE);
                cavernFloorBuilder.addCylinder(tx, ty + 0.95, tz, 0.36, 0.28, 0.9, 8, ...C_BASALT);
                cavernFloorBuilder.setMat(MAT_ORNATE);
                cavernFloorBuilder.addIcosahedron(tx, ty + 2.05, tz, 0.32, 0.44, 0.32, ...C_TORCH, 660 + idx);
            });

            // Upper Surface Exit Terrace & Walk-Through Sunlit Cave Exit ([31.8 .. 42.2, -47.0 .. -59.0] at Y = 17.75 m)
            const exMinX = 31.8, exMaxX = 42.2;
            const exStartZ = -47.0, exEndZ = -59.0;
            const exCx = 37.0, exCz = -53.0;
            const exW = exMaxX - exMinX, exD = Math.abs(exStartZ - exEndZ);

            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            cavernFloorBuilder.addChiseledBlock(exCx, (f2EndY - 0.16) * 0.5, exCz, exW + 0.8, f2EndY - 0.16, exD + 0.4, ...C_DARK_STONE, 0, 0.96);
            addFlagstoneCourt(exCx, exCz, f2EndY - 0.14, exW, exD, 1.9, 132);
            addWalkableSurface(exMinX, exMaxX, exEndZ, exStartZ + 0.25, f2EndY, f2EndY, 'flat');

            addBoxCollider(exCx, exCz, exW + 0.6, exD, 0.0, f2EndY - 0.55);
            cavernFloorBuilder.addChiseledBlock(exMinX - 0.45, f2EndY + 0.5, exCz, 0.85, 1.0, exD, ...C_CARVED);
            addBoxCollider(exMinX - 0.45, exCz, 0.90, exD, f2EndY - 0.2, f2EndY + 1.1);
            cavernFloorBuilder.addChiseledBlock(exMaxX + 0.45, f2EndY + 0.5, exCz, 0.85, 1.0, exD, ...C_CARVED);
            addBoxCollider(exMaxX + 0.45, exCz, 0.90, exD, f2EndY - 0.2, f2EndY + 1.1);
            addBoxCollider(exCx, exEndZ - 0.45, exW + 1.2, 0.9, f2EndY - 0.2, f2EndY + 3.0);

            // Walk-Through Temple Exit Portal Archway at [37.0, -53.5] (5.2 m wide unobstructed opening)
            addLotusPillar(33.4, EXIT_PORTAL.z, 0.85, 5.4, false, f2EndY, 31);
            addLotusPillar(40.6, EXIT_PORTAL.z, 0.85, 5.4, false, f2EndY, 32);
            cavernFloorBuilder.setMat(MAT_SANDSTONE);
            cavernFloorBuilder.addChiseledBlock(exCx, f2EndY + 6.5, EXIT_PORTAL.z, 9.6, 1.25, 2.2, ...C_SANDSTONE, 0, 1.08);
            cavernFloorBuilder.setMat(MAT_ORNATE);
            cavernFloorBuilder.addBox(exCx, f2EndY + 3.0, exEndZ - 0.1, 8.8, 6.0, 0.35, ...C_DAYLIGHT);
        })();
// The page's falling sand grains (section 6, page lines 1910-1925): 110 in the main cascade under the sinkhole,
// 55 drifting through the cavern; each falls at its speed and starts again above when it meets the floor.
const fallingGrains = [];
const rngSand = mulberry32(7733);
for (let i = 0; i < 165; i++) {
    const isMainCascade = i < 110;
    const ang = rngSand() * Math.PI * 2;
    const rad = isMainCascade ? (rngSand() * 5.2) : (4.0 + rngSand() * 48.0);
    const gx = isMainCascade ? (DROP_POS.x + Math.cos(ang) * rad) : (Math.cos(ang) * rad);
    const gz = isMainCascade ? (DROP_POS.z + Math.sin(ang) * rad) : (Math.sin(ang) * rad);
    fallingGrains.push({ x: gx, y: rngSand() * 24.0, z: gz, speed: isMainCascade ? (11.5 + rngSand() * 7.5) : (4.5 + rngSand() * 3.5), isMain: isMainCascade });
}
return {bounds:{x:CAVERN_HALF_X,z:CAVERN_HALF_Z},floor:getCavernFloorHeight,height:getWalkableHeightAt,colliders:boxColliders,walkableSurfaces,entry:{...DROP_POS,y:19.5,vy:-2.5,yaw:Math.PI},exit:{...EXIT_PORTAL,radius:5.2,minY:16},
  batches:[{name:'floor',builder:cavernFloorBuilder},{name:'roof',builder:cavernRoofBuilder},{name:'sand-river',builder:sandRiverBuilder,opacity:.98,emissive:.14},{name:'sand-fall',builder:sandStreamBuilder,opacity:.68,emissive:.34},{name:'sun-shafts',builder:sunShaftBuilder,opacity:.13,emissive:.65}],
  chests:treasureChests.map((ch,i)=>({...ch,builder:chestLidBuilders[i],lidOffsetY:.90,lidOffsetZ:-.45,openAngle:-1.15})),
  grains:fallingGrains,
  materials:{rock:MAT_ROCK,sand:MAT_SAND,sandstone:MAT_SANDSTONE,flow:MAT_FLOW_SAND,ornate:MAT_ORNATE}};
}
