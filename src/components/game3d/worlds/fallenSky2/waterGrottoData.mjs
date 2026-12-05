// The owner's subterranean_whirlpool_grotto_forgotten_brick_ruins.html (2026-12-05 upload, "Subterranean Whirlpool
// Grotto & Forgotten Brick Ruins | 3D Explorer"): its layout constants, floor / ceiling / walkable-height maths,
// colliders, mesh batches, chests, lore steles, lever and particles, copied from the page's sections 1-4B unchanged
// (page lines 202-1325, the explorer mesh left out) plus its water particles (1629-1641) and zone names (1834-1846).
// No renderer or player: nativeDungeon.mjs builds the meshes and GameWorld3D moves the hero.
// Replaces the earlier grotto (owner, 2026-12-05: "If it's already there ... you're going to replace them").
export function buildWaterGrottoData(){
        const HALF_X = 180.0;
        const HALF_Z = 195.0;
        const WATER_LEVEL = 1.25;

        const PLUNGE_POS      = { x: 0.0,    z: 148.0  };
        const RUINS_POS       = { x: -48.0,  z: 64.0   };
        const WATCH_POS       = { x: -34.0,  z: 14.0   };
        const LEVER_POS       = { x: -74.0,  z: 24.0   };
        const VAULT_POS       = { x: -98.0,  z: -12.0  };
        const CRYSTAL_POS     = { x: 96.0,   z: 8.0    };
        const SHIPWRECK_POS   = { x: -102.0, z: -72.0  };
        const WATERFALL_POS   = { x: 108.0,  z: -64.0  };
        const ROTUNDA_POS     = { x: 0.0,    z: -104.0 };
        const STAIRS_BASE_POS = { x: 74.0,   z: -80.0  };
        const SURFACE_EXIT    = { x: 82.0,   z: -158.0 }; // Elevated +22.0 m sunlit cave exit

        function lerp(a, b, t) { return a + (b - a) * t; }
        function clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }
        function smoothstep(e0, e1, x) {
            const t = clamp((x - e0) / (e1 - e0), 0, 1);
            return t * t * (3 - 2 * t);
        }
        function mulberry32(seed) {
            let a = seed >>> 0;
            return function() {
                a |= 0; a = a + 0x6D2B79F5 | 0;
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

        function getStreamCenterX(z) {
            return Math.sin((z - 12.0) * 0.026) * 28.0 + Math.cos(z * 0.015) * 8.0;
        }
        function getStreamHalfWidth(z) {
            return 9.2 + Math.sin(z * 0.04) * 2.2;
        }

        function segDist2D(px, pz, ax, az, bx, bz) {
            const dx = bx - ax, dz = bz - az;
            const lenSq = dx * dx + dz * dz || 1.0;
            const t = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0.0, 1.0);
            return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
        }

        // Intentional interconnected subterranean exploration trail network linking every chamber
        const CAVERN_TRAILS = [
            // 1. Whirlpool Landing Quay -> North Bridge -> Forgotten Brick Quarters
            [14, 132, 24, 110],
            [24, 110, 10, 92],
            [10, 92, -26, 86],
            [-26, 86, -34, 64],
            // 2. Forgotten Brick Quarters -> Brick Aqueduct Watchtower -> Mid Bridge -> Crystal Cavern
            [-48, 50, -34, 28],
            [-34, 28, -22, 26],
            [-22, 26, 42, 26],
            [42, 26, 84, 12],
            // 3. Watchtower West Branch -> Rock Lever -> Secret Vault -> Shipwreck Pier
            [-34, 24, -74, 24],
            [-74, 24, -88, -12],
            [-88, -12, -78, -46],
            [-78, -46, -75, -72],
            // 4. Crystal Cavern -> Underground Waterfall -> Cave Exit Staircase Base
            [96, -8, 96, -54],
            [96, -54, 74, -80],
            // 5. Central Riverbank Trail -> South Bridge -> Carved Rotunda -> Staircase Base
            [-22, 26, -30, -18],
            [-30, -18, -24, -46],
            [-24, -46, 32, -46],
            [32, -46, 74, -80],
            [-24, -46, 0, -78],
            [0, -104, 42, -92],
            [42, -92, 74, -80]
        ];

        function getPathDistance(x, z) {
            let minD = 999.0;
            for (let i = 0; i < CAVERN_TRAILS.length; i++) {
                const seg = CAVERN_TRAILS[i];
                const d = segDist2D(x, z, seg[0], seg[1], seg[2], seg[3]);
                if (d < minD) minD = d;
            }
            return minD;
        }

        /**
         * Structured, multi-chamber rocky cavern floor with internal limestone partition ridges,
         * terraced elevations, natural canyon passes, and ZERO grass
         */
        function getCavernFloorHeight(x, z) {
            const ang = Math.atan2(z, x);
            const radX = 160.0 + Math.sin(ang * 3.0 + 0.4) * 14.0 + (noise2D(x * 0.02, z * 0.02, 12) - 0.5) * 20.0;
            const radZ = 175.0 + Math.cos(ang * 4.0 - 0.3) * 14.0 + (noise2D(x * 0.02 + 4, z * 0.02, 24) - 0.5) * 20.0;
            const rNorm = Math.hypot(x / radX, z / radZ);

            // Multi-scale jagged cave bedrock undulations & rocky shelves
            const n1 = noise2D(x * 0.024 + 2.3, z * 0.024 - 1.7, 101) - 0.5;
            const n2 = noise2D(x * 0.072 - 4.1, z * 0.072 + 3.2, 202) - 0.5;
            const n3 = noise2D(x * 0.19 + 1.5, z * 0.19 - 2.8, 309) - 0.5;
            const rockTerrace = Math.sin((n1 * 4.2 + n2 * 1.4) * 2.1) * 0.45;
            let h = 2.85 + n1 * 4.2 + n2 * 1.3 + n3 * 0.36 + rockTerrace;

            // Internal Limestone Cavern Partition Ridges separating distinct wing chambers
            // Ridge A: Separates North Whirlpool Basin from NE Crystal Cavern
            const dRidgeNE = segDist2D(x, z, 36.0, 74.0, 128.0, 58.0);
            if (dRidgeNE < 24.0) h += (1.0 - smoothstep(6.0, 24.0, dRidgeNE)) * 13.5;

            // Ridge B: Separates Central River Gorge from East Crystal & Waterfall Gallery
            const dRidgeE = segDist2D(x, z, 54.0, -8.0, 56.0, -40.0);
            if (dRidgeE < 20.0) h += (1.0 - smoothstep(5.0, 20.0, dRidgeE)) * 11.5;

            // Ridge C: Separates NW Brick Ruins from SW Shipwreck Lagoon
            const dRidgeW = segDist2D(x, z, -52.0, -24.0, -138.0, -34.0);
            if (dRidgeW < 22.0) h += (1.0 - smoothstep(6.0, 22.0, dRidgeW)) * 12.5;

            // Ridge D: Frames South Rotunda from SW Shipwreck Cove
            const dRidgeSW = segDist2D(x, z, -46.0, -86.0, -64.0, -136.0);
            if (dRidgeSW < 22.0) h += (1.0 - smoothstep(6.0, 22.0, dRidgeSW)) * 11.0;

            // 1. Plunge Basin around Stationary Whirlpool [0, +148]
            const dPlunge = Math.hypot(x - PLUNGE_POS.x, z - PLUNGE_POS.z);
            if (dPlunge < 32.0) {
                h = lerp(-0.65, h, smoothstep(10.0, 32.0, dPlunge));
            }

            // 2. Winding Underground River Gorge from [0, +148] to [0, -110]
            if (z <= 150.0 && z >= -116.0) {
                const sx = getStreamCenterX(z);
                const sw = getStreamHalfWidth(z);
                const dStream = Math.abs(x - sx);
                if (dStream < sw + 8.5) {
                    h = lerp(0.10 + n3 * 0.22, h, smoothstep(sw * 0.72, sw + 8.5, dStream));
                }
            }

            // 3. Forgotten Brick Quarters Foundation Shelf [-48, +64]
            const dRuins = Math.hypot(x - RUINS_POS.x, z - RUINS_POS.z);
            if (dRuins < 34.0) {
                h = lerp(2.65 + n3 * 0.14, h, smoothstep(24.0, 34.0, dRuins));
            }

            // 4. Brick Aqueduct Watchtower Plaza [-34, +14]
            const dWatch = Math.hypot(x - WATCH_POS.x, z - WATCH_POS.z);
            if (dWatch < 22.0) {
                h = lerp(2.65 + n3 * 0.12, h, smoothstep(14.0, 22.0, dWatch));
            }

            // 5. Rock Lever & Secret Vault Clearing
            const dLever = Math.hypot(x - LEVER_POS.x, z - LEVER_POS.z);
            if (dLever < 16.0) h = lerp(2.85 + n3 * 0.16, h, smoothstep(9.0, 16.0, dLever));
            const dVault = Math.hypot(x - VAULT_POS.x, z - VAULT_POS.z);
            if (dVault < 20.0) h = lerp(2.75 + n3 * 0.16, h, smoothstep(12.0, 20.0, dVault));

            // 6. Raised Bioluminescent Crystal Cavern Terrace [+96, +8] (distinct elevated gallery at Y=4.4m)
            const dCrys = Math.hypot(x - CRYSTAL_POS.x, z - CRYSTAL_POS.z);
            if (dCrys < 40.0) {
                h = lerp(4.40 + n2 * 0.65 + n3 * 0.20, h, smoothstep(24.0, 40.0, dCrys));
            }

            // 7. Smuggler Shipwreck Lagoon [-102, -72]
            const dShip = Math.hypot(x - SHIPWRECK_POS.x, z - SHIPWRECK_POS.z);
            if (dShip < 38.0) {
                h = lerp(-0.68, h, smoothstep(20.0, 38.0, dShip));
            }

            // 8. Underground Waterfall Pool [+108, -64]
            const dFall = Math.hypot(x - WATERFALL_POS.x, z - WATERFALL_POS.z);
            if (dFall < 30.0) {
                h = lerp(-0.38, h, smoothstep(14.0, 30.0, dFall));
            }

            // 9. Drowned Rotunda Sanctuary [0, -104]
            const dRot = Math.hypot(x - ROTUNDA_POS.x, z - ROTUNDA_POS.z);
            if (dRot < 36.0) {
                h = lerp(0.55, h, smoothstep(24.0, 36.0, dRot));
            }

            // 10. Staircase Base Entry Plaza [+74, -80]
            const dStairBase = Math.hypot(x - STAIRS_BASE_POS.x, z - STAIRS_BASE_POS.z);
            if (dStairBase < 14.0) {
                h = lerp(2.65 + n3 * 0.10, h, smoothstep(8.0, 14.0, dStairBase));
            }

            // Carve smooth walkable exploration passes through ridges along the main trail network
            const dPath = getPathDistance(x, z);
            if (dPath < 9.5) {
                const sx = getStreamCenterX(z);
                const overRiver = (z <= 145.0 && z >= -108.0 && Math.abs(x - sx) < getStreamHalfWidth(z) + 2.0);
                if (!overRiver) {
                    const targetTrailY = (x > 64.0 && z > -24.0 && z < 36.0) ? lerp(2.75, 4.35, smoothstep(52.0, 82.0, x)) : 2.75;
                    h = lerp(targetTrailY + n3 * 0.12, h, smoothstep(4.2, 9.5, dPath));
                }
            }

            // Outer Stratified Limestone Cavern Walls rising steeply to vaulted ceiling
            if (rNorm > 0.83) {
                const cliffT = smoothstep(0.83, 1.03, rNorm);
                const rawCliff = cliffT * 38.0;
                const ledgeStep = Math.sin(rawCliff * 1.15) * 0.65;
                h += rawCliff + ledgeStep;
            }

            // Carved Eastern Cave Exit Staircase Corridor Shelf so cliff rock never clips through treads
            if (x >= 66.0 && x <= 91.0 && z >= -166.0 && z <= -78.0) {
                let maxBed = 2.60;
                if (z < -84.0 && z >= -122.0) {
                    maxBed = lerp(2.60, 11.8, clamp((-84.0 - z) / 38.0, 0, 1));
                } else if (z < -122.0) {
                    maxBed = lerp(11.8, 21.4, clamp((-122.0 - z) / 36.0, 0, 1));
                }
                h = Math.min(h, maxBed);
            }

            return h;
        }

        function isExitSkylightOpening(x, z) {
            return (x >= 72.0 && x <= 92.0 && z >= -168.0 && z <= -136.0);
        }

        function getCavernCeilingHeight(x, z) {
            const rNorm = Math.hypot(x / 168.0, z / 182.0);
            const dome = Math.max(0.0, 1.0 - rNorm * rNorm * 0.62);
            const crag = (noise2D(x * 0.028 + 6.1, z * 0.028 - 3.4, 505) - 0.5) * 7.5 +
                         (noise2D(x * 0.09 - 2.2, z * 0.09 + 4.1, 517) - 0.5) * 2.4;
            let ceilY = 18.5 + dome * 25.0 + crag;

            // High vaulted gallery over the Cave Exit Staircase so camera has clear headroom
            if (x >= 60.0 && x <= 98.0 && z >= -170.0 && z <= -74.0) {
                ceilY = Math.max(ceilY, 34.5);
            }
            return ceilY;
        }

        // =========================================================================
        // 2. WALKABLE SURFACES (PHYSICAL STEPPED STAIRS, BRIDGES, PIER) & COLLIDERS
        // =========================================================================
        const walkableSurfaces = [];
        const boxColliders = [];

        function addWalkableSurface(x0, x1, z0, z1, y0, y1, axis, stepCount) {
            const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
            const minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
            const a = axis || 'flat';
            const invert = (a === 'z' && z0 > z1) || (a === 'x' && x0 > x1);
            walkableSurfaces.push({
                minX, maxX, minZ, maxZ,
                yStart: invert ? (y1 !== undefined ? y1 : y0) : y0,
                yEnd: invert ? y0 : (y1 !== undefined ? y1 : y0),
                axis: a, stepCount: stepCount || 0
            });
        }

        function addBoxCollider(cx, cz, wX, dZ, minY, maxY) {
            const col = {
                minX: cx - wX * 0.5, maxX: cx + wX * 0.5,
                minZ: cz - dZ * 0.5, maxZ: cz + dZ * 0.5,
                minY: minY, maxY: maxY, active: true
            };
            boxColliders.push(col);
            return col;
        }

        function getWalkableHeightAt(x, z, currentY) {
            const curY = currentY === undefined ? 999 : currentY;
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
                            const sp = rawT * s.stepCount;
                            const idx = Math.min(s.stepCount - 1, Math.floor(sp));
                            const lip = smoothstep(0.76, 1.0, sp - idx);
                            sy = lerp(s.yStart, s.yEnd, (idx + lip) / s.stepCount);
                        } else {
                            sy = lerp(s.yStart, s.yEnd, rawT);
                        }
                    }
                    if (curY + 1.45 >= sy && sy > bestY) bestY = sy;
                }
            }
            return bestY;
        }

        // =========================================================================
        // 3. MATERIAL CHANNELS & CHISELED LOW-POLY MESH BUILDER (NO FLAT BOXES)
        // =========================================================================
        const MAT_CAVE_FLOOR = 0.0; // Rugged wet cave rock, slate & gravel (NO grass)
        const MAT_ROCK       = 1.0; // Stratified limestone cliffs, stalactites, stalagmites
        const MAT_BRICK      = 2.0; // Ornate carved ancient kiln brick masonry
        const MAT_FLOOR_TILE = 3.0; // Carved flagstone & mosaic floor tiles
        const MAT_WATER      = 4.0; // Reflective subterranean water & falls
        const MAT_GLOW       = 5.0; // Crystals, torches, gold & daylight exit

        class MeshBuilder {
            constructor(defaultMat) {
                this.positions = [];
                this.normals = [];
                this.colors = [];
                this.mats = [];
                this.currentMat = defaultMat !== undefined ? defaultMat : MAT_ROCK;
            }
            setMat(m) { this.currentMat = m; }
            addSmoothTri(pA, nA, cA, pB, nB, cB, pC, nC, cC, matOverride) {
                const m = matOverride !== undefined ? matOverride : this.currentMat;
                this.positions.push(pA[0], pA[1], pA[2], pB[0], pB[1], pB[2], pC[0], pC[1], pC[2]);
                this.normals.push(nA[0], nA[1], nA[2], nB[0], nB[1], nB[2], nC[0], nC[1], nC[2]);
                this.colors.push(cA[0], cA[1], cA[2], cB[0], cB[1], cB[2], cC[0], cC[1], cC[2]);
                this.mats.push(m, m, m);
            }
            addTri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b, jitter, matOverride) {
                const ux = bx - ax, uy = by - ay, uz = bz - az;
                const vx = cx - ax, vy = cy - ay, vz = cz - az;
                let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
                const nl = Math.hypot(nx, ny, nz) || 1;
                nx /= nl; ny /= nl; nz /= nl;
                const j = jitter || 0;
                const cr = clamp(r + j, 0, 1), cg = clamp(g + j, 0, 1), cb = clamp(b + j, 0, 1);
                const m = matOverride !== undefined ? matOverride : this.currentMat;
                this.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
                this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
                this.colors.push(cr, cg, cb, cr, cg, cb, cr, cg, cb);
                this.mats.push(m, m, m);
            }
            addQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, r, g, b, jitter, matOverride) {
                this.addTri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b, jitter, matOverride);
                this.addTri(ax, ay, az, cx, cy, cz, dx, dy, dz, r, g, b, (jitter || 0) * 0.7, matOverride);
            }
            addBox(cx, cy, cz, sx, sy, sz, r, g, b, rotY, rotZ) {
                const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
                const ry = rotY || 0, rz = rotZ || 0;
                const cosY = Math.cos(ry), sinY = Math.sin(ry);
                const cosZ = Math.cos(rz), sinZ = Math.sin(rz);
                const xf = (lx, ly, lz) => {
                    const rx1 = lx * cosZ - ly * sinZ, ry1 = lx * sinZ + ly * cosZ;
                    return [cx + rx1 * cosY + lz * sinY, cy + ry1, cz - rx1 * sinY + lz * cosY];
                };
                const p000 = xf(-hx,-hy,-hz), p100 = xf(hx,-hy,-hz), p110 = xf(hx,hy,-hz), p010 = xf(-hx,hy,-hz);
                const p001 = xf(-hx,-hy,hz),  p101 = xf(hx,-hy,hz),  p111 = xf(hx,hy,hz),  p011 = xf(-hx,hy,hz);
                this.addQuad(p011[0],p011[1],p011[2], p111[0],p111[1],p111[2], p110[0],p110[1],p110[2], p010[0],p010[1],p010[2], r*1.06, g*1.06, b*1.06);
                this.addQuad(p000[0],p000[1],p000[2], p100[0],p100[1],p100[2], p101[0],p101[1],p101[2], p001[0],p001[1],p001[2], r*0.64, g*0.64, b*0.64);
                this.addQuad(p001[0],p001[1],p001[2], p101[0],p101[1],p101[2], p111[0],p111[1],p111[2], p011[0],p011[1],p011[2], r, g, b);
                this.addQuad(p100[0],p100[1],p100[2], p000[0],p000[1],p000[2], p010[0],p010[1],p010[2], p110[0],p110[1],p110[2], r*0.88, g*0.88, b*0.88);
                this.addQuad(p101[0],p101[1],p101[2], p100[0],p100[1],p100[2], p110[0],p110[1],p110[2], p111[0],p111[1],p111[2], r*0.94, g*0.94, b*0.94);
                this.addQuad(p000[0],p000[1],p000[2], p001[0],p001[1],p001[2], p011[0],p011[1],p011[2], p010[0],p010[1],p010[2], r*0.84, g*0.84, b*0.84);
            }
            /**
             * Beveled, battered chiseled masonry block — eliminates plain flat box look
             */
            addChiseledBlock(cx, cy, cz, sx, sy, sz, r, g, b, rotY, topScale, bevel) {
                const hxB = sx * 0.5, hzB = sz * 0.5;
                const ts = topScale !== undefined ? topScale : 0.96;
                const hxT = hxB * ts, hzT = hzB * ts;
                const hy = sy * 0.5;
                const bev = Math.min(bevel !== undefined ? bevel : 0.05, hy * 0.45, hxT * 0.35, hzT * 0.35);
                const hxCap = Math.max(0.01, hxT - bev), hzCap = Math.max(0.01, hzT - bev);
                const ry = rotY || 0, cosY = Math.cos(ry), sinY = Math.sin(ry);
                const xf = (lx, ly, lz) => [cx + lx * cosY + lz * sinY, cy + ly, cz - lx * sinY + lz * cosY];

                const b00 = xf(-hxB,-hy,-hzB), b10 = xf(hxB,-hy,-hzB), b11 = xf(hxB,-hy,hzB), b01 = xf(-hxB,-hy,hzB);
                const m00 = xf(-hxT,hy-bev,-hzT), m10 = xf(hxT,hy-bev,-hzT), m11 = xf(hxT,hy-bev,hzT), m01 = xf(-hxT,hy-bev,hzT);
                const c00 = xf(-hxCap,hy,-hzCap), c10 = xf(hxCap,hy,-hzCap), c11 = xf(hxCap,hy,hzCap), c01 = xf(-hxCap,hy,hzCap);

                this.addQuad(b01[0],b01[1],b01[2], b11[0],b11[1],b11[2], m11[0],m11[1],m11[2], m01[0],m01[1],m01[2], r, g, b);
                this.addQuad(b10[0],b10[1],b10[2], b00[0],b00[1],b00[2], m00[0],m00[1],m00[2], m10[0],m10[1],m10[2], r*0.87, g*0.87, b*0.87);
                this.addQuad(b11[0],b11[1],b11[2], b10[0],b10[1],b10[2], m10[0],m10[1],m10[2], m11[0],m11[1],m11[2], r*0.94, g*0.94, b*0.94);
                this.addQuad(b00[0],b00[1],b00[2], b01[0],b01[1],b01[2], m01[0],m01[1],m01[2], m00[0],m00[1],m00[2], r*0.84, g*0.84, b*0.84);

                this.addQuad(m01[0],m01[1],m01[2], m11[0],m11[1],m11[2], c11[0],c11[1],c11[2], c01[0],c01[1],c01[2], r*1.04, g*1.04, b*1.04);
                this.addQuad(m10[0],m10[1],m10[2], m00[0],m00[1],m00[2], c00[0],c00[1],c00[2], c10[0],c10[1],c10[2], r*0.98, g*0.98, b*0.98);
                this.addQuad(m11[0],m11[1],m11[2], m10[0],m10[1],m10[2], c10[0],c10[1],c10[2], c11[0],c11[1],c11[2], r*1.02, g*1.02, b*1.02);
                this.addQuad(m00[0],m00[1],m00[2], m01[0],m01[1],m01[2], c01[0],c01[1],c01[2], c00[0],c00[1],c00[2], r*0.96, g*0.96, b*0.96);

                this.addQuad(c01[0],c01[1],c01[2], c11[0],c11[1],c11[2], c10[0],c10[1],c10[2], c00[0],c00[1],c00[2], r*1.08, g*1.08, b*1.08);
                this.addQuad(b00[0],b00[1],b00[2], b10[0],b10[1],b10[2], b11[0],b11[1],b11[2], b01[0],b01[1],b01[2], r*0.62, g*0.62, b*0.62);
            }
            addCylinder(cx, baseY, cz, rBot, rTop, height, segs, r, g, b, rotX, rotY, rotZ) {
                const rx = rotX || 0, ry = rotY || 0, rz = rotZ || 0;
                const cosX = Math.cos(rx), sinX = Math.sin(rx);
                const cosY = Math.cos(ry), sinY = Math.sin(ry);
                const cosZ = Math.cos(rz), sinZ = Math.sin(rz);
                const xf = (lx, ly, lz) => {
                    const y0 = ly - height * 0.5;
                    const x1 = lx * cosZ - y0 * sinZ, y1 = lx * sinZ + y0 * cosZ;
                    const y2 = y1 * cosX - lz * sinX, z2 = y1 * sinX + lz * cosX;
                    return [cx + x1 * cosY + z2 * sinY, baseY + height * 0.5 + y2, cz - x1 * sinY + z2 * cosY];
                };
                const topC = xf(0, height, 0), botC = xf(0, 0, 0);
                for (let i = 0; i < segs; i++) {
                    const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
                    const b0 = xf(Math.cos(a0)*rBot, 0, Math.sin(a0)*rBot);
                    const b1 = xf(Math.cos(a1)*rBot, 0, Math.sin(a1)*rBot);
                    const t0 = xf(Math.cos(a0)*rTop, height, Math.sin(a0)*rTop);
                    const t1 = xf(Math.cos(a1)*rTop, height, Math.sin(a1)*rTop);
                    this.addQuad(b0[0],b0[1],b0[2], b1[0],b1[1],b1[2], t1[0],t1[1],t1[2], t0[0],t0[1],t0[2], r, g, b, i%2===0 ? 0.025 : -0.025);
                    if (rTop > 0.002) this.addTri(t0[0],t0[1],t0[2], t1[0],t1[1],t1[2], topC[0],topC[1],topC[2], r*1.06, g*1.06, b*1.06);
                    if (rBot > 0.002) this.addTri(b1[0],b1[1],b1[2], b0[0],b0[1],b0[2], botC[0],botC[1],botC[2], r*0.66, g*0.66, b*0.66);
                }
            }
            addIcosahedron(cx, cy, cz, rx, ry, rz, r, g, b, seed) {
                const t = (1 + Math.sqrt(5)) / 2;
                const raw = [
                    [-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],
                    [0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],
                    [t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]
                ];
                const rng = mulberry32(seed || 1);
                const verts = raw.map(v => {
                    const l = Math.hypot(v[0], v[1], v[2]);
                    const j = 0.84 + rng() * 0.32;
                    return [cx + (v[0]/l)*rx*j, cy + (v[1]/l)*ry*j, cz + (v[2]/l)*rz*j];
                });
                const faces = [
                    [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
                    [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
                    [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
                    [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]
                ];
                for (let i = 0; i < faces.length; i++) {
                    const f = faces[i];
                    const a = verts[f[0]], bb = verts[f[1]], c = verts[f[2]];
                    this.addTri(a[0],a[1],a[2], bb[0],bb[1],bb[2], c[0],c[1],c[2], r, g, b, (rng()-0.5)*0.05);
                }
            }
        }

        // =========================================================================
        // 4. SCENE BUILDERS & EXPLORATION STATE (7 CHESTS, 6 LORE STELES, SECRET VAULT)
        // =========================================================================
        const cavernStaticBuilder = new MeshBuilder(MAT_CAVE_FLOOR);
        const cavernRoofBuilder   = new MeshBuilder(MAT_ROCK);
        const waterSurfaceBuilder = new MeshBuilder(MAT_WATER);
        const whirlpoolBuilder    = new MeshBuilder(MAT_WATER);
        const waterfallBuilder    = new MeshBuilder(MAT_WATER);
        const sunShaftBuilder     = new MeshBuilder(MAT_GLOW);
        const secretBoulderBuilder = new MeshBuilder(MAT_ROCK);
        const rockLeverArmBuilder  = new MeshBuilder(MAT_ROCK);

        const secretState = {
            leverPulled: false,
            openProgress: 0.0,
            boulderCollider: null
        };

        const treasureChests = [
            { id: 'C1', name: 'Brick Courtyard Reliquary',  x: -48.0,  z: 56.0,   y: 0, opened: false, loot: 'Tidal Compass & 180 Silver' },
            { id: 'C2', name: 'Aqueduct Watchtower Coffer', x: -34.0,  z: 8.5,    y: 0, opened: false, loot: 'Gilded Astrolabe Lens' },
            { id: 'C3', name: 'Hidden Boulder Vault Chest', x: -102.0, z: -12.0,  y: 0, opened: false, loot: 'Sunken Crown of the Masons' },
            { id: 'C4', name: 'Crystal Geode Reliquary',    x: 96.0,   z: 8.0,    y: 0, opened: false, loot: 'Aquamarine Lantern Core' },
            { id: 'C5', name: "Captain's Sunken Chest",     x: -104.0, z: -72.0,  y: 0, opened: false, loot: "Corsair's Medallion" },
            { id: 'C6', name: 'Waterfall Grotto Cache',     x: 112.0,  z: -54.0,  y: 0, opened: false, loot: 'Crystalline Prism Shard' },
            { id: 'C7', name: 'Rotunda Mosaic Coffer',      x: 0.0,    z: -116.0, y: 0, opened: false, loot: 'Surface Gate Signet' }
        ];
        const chestLidBuilders = treasureChests.map(() => new MeshBuilder(MAT_GLOW));

        const loreTablets = [
            { x: 10.5,  z: 130.0, read: false, title: 'Stele I — The Whirlpool Gate',     text: 'All who fall through the surface maelstrom land in this rock cavern. Follow the lantern-lit brick bridges southward.' },
            { x: -36.0, z: 68.0,  read: false, title: 'Stele II — The Kiln Masons',       text: 'We carved these halls from living limestone and fired red brick to line the vaults. Seek the rock counterweight west of the watchtower.' },
            { x: -70.0, z: 24.0,  read: false, title: 'Stele III — The Sealed Vault',     text: 'Pull this counterweight lever to roll aside the southern cliff boulder and enter the hidden treasury.' },
            { x: 84.0,  z: 12.0,  read: false, title: 'Stele IV — The Crystal Cavern',    text: 'Deep mineral veins feed towering quartz and aquamarine spires that illuminate the eastern rock gallery.' },
            { x: -84.0, z: -64.0, read: false, title: 'Stele V — The Lost Brigantine',    text: 'A smuggler ship was dragged down the maelstrom a century ago and wedged into this rocky western lagoon.' },
            { x: 66.0,  z: -80.0, read: false, title: 'Stele VI — Ascent to the Surface', text: 'Climb the two-flight stone staircase carved into the eastern cliff wall to reach the sunlit cave exit above.' }
        ];

        // 4A. Rugged Rock-Dominant Cavern Floor (ZERO GRASS), Vaulted Limestone Roof, Stalactites, Stalagmites & Cave Columns
        (function buildCavernShellAndWater() {
            const segsX = 112, segsZ = 120;
            const stepX = (HALF_X * 2) / segsX, stepZ = (HALF_Z * 2) / segsZ;
            const total = (segsX + 1) * (segsZ + 1);
            const fPts = new Array(total), fNorms = new Array(total), fCols = new Array(total), fMats = new Array(total);
            const rPts = new Array(total), rNorms = new Array(total);

            for (let j = 0; j <= segsZ; j++) {
                const wz = -HALF_Z + j * stepZ;
                for (let i = 0; i <= segsX; i++) {
                    const wx = -HALF_X + i * stepX;
                    const idx = j * (segsX + 1) + i;
                    const fy = getCavernFloorHeight(wx, wz);
                    const ry = getCavernCeilingHeight(wx, wz);
                    fPts[idx] = [wx, fy, wz];
                    rPts[idx] = [wx, ry, wz];

                    const eps = 1.4;
                    const nx = getCavernFloorHeight(wx - eps, wz) - getCavernFloorHeight(wx + eps, wz);
                    const nz = getCavernFloorHeight(wx, wz - eps) - getCavernFloorHeight(wx, wz + eps);
                    const nl = Math.hypot(nx, 2 * eps, nz) || 1;
                    fNorms[idx] = [nx / nl, (2 * eps) / nl, nz / nl];

                    const rnx = getCavernCeilingHeight(wx + eps, wz) - getCavernCeilingHeight(wx - eps, wz);
                    const rnz = getCavernCeilingHeight(wx, wz + eps) - getCavernCeilingHeight(wx, wz - eps);
                    const rnl = Math.hypot(rnx, -2 * eps, rnz) || 1;
                    rNorms[idx] = [rnx / rnl, (-2 * eps) / rnl, rnz / rnl];

                    // Pure cave rock palette: damp slate, limestone strata, iron-brown gravel, dark wet basalt (NO GREEN GRASS!)
                    const n1 = noise2D(wx * 0.045, wz * 0.045, 401);
                    const n2 = noise2D(wx * 0.14 + 3.1, wz * 0.14 - 1.9, 419);
                    const strata = Math.sin(fy * 1.65 + n1 * 2.2) * 0.5 + 0.5;
                    const isSteep = fNorms[idx][1] < 0.80 || fy > 5.8;

                    let cr, cg, cb;
                    if (isSteep) {
                        // Stratified limestone & basalt cavern cliff walls
                        cr = lerp(0.24, 0.42, strata * 0.65 + n1 * 0.35);
                        cg = lerp(0.23, 0.38, strata * 0.65 + n1 * 0.35);
                        cb = lerp(0.26, 0.40, strata * 0.55 + n2 * 0.45);
                        fMats[idx] = MAT_ROCK;
                    } else if (fy < WATER_LEVEL + 0.35) {
                        // Wet dark river slate & submerged pebbles
                        cr = lerp(0.16, 0.25, n1);
                        cg = lerp(0.19, 0.28, n1);
                        cb = lerp(0.23, 0.33, n1);
                        fMats[idx] = MAT_CAVE_FLOOR;
                    } else {
                        // Rugged cavern bedrock, damp slate & earthy mineral scree (zero green)
                        cr = lerp(0.27, 0.42, n1 * 0.6 + n2 * 0.4);
                        cg = lerp(0.25, 0.37, n1 * 0.6 + n2 * 0.4);
                        cb = lerp(0.24, 0.34, n1 * 0.5 + n2 * 0.5);
                        fMats[idx] = MAT_CAVE_FLOOR;
                    }
                    fCols[idx] = [cr, cg, cb];
                }
            }

            for (let j = 0; j < segsZ; j++) {
                for (let i = 0; i < segsX; i++) {
                    const i00 = j * (segsX + 1) + i, i10 = i00 + 1;
                    const i01 = i00 + (segsX + 1), i11 = i01 + 1;
                    cavernStaticBuilder.addSmoothTri(fPts[i00], fNorms[i00], fCols[i00], fPts[i01], fNorms[i01], fCols[i01], fPts[i10], fNorms[i10], fCols[i10], fMats[i00]);
                    cavernStaticBuilder.addSmoothTri(fPts[i10], fNorms[i10], fCols[i10], fPts[i01], fNorms[i01], fCols[i01], fPts[i11], fNorms[i11], fCols[i11], fMats[i11]);

                    const mx = (rPts[i00][0] + rPts[i11][0]) * 0.5;
                    const mz = (rPts[i00][2] + rPts[i11][2]) * 0.5;
                    // Open whirlpool ceiling sinkhole AND sunlit cave exit skylight
                    if (Math.hypot(mx - PLUNGE_POS.x, mz - PLUNGE_POS.z) > 12.5 && !isExitSkylightOpening(mx, mz)) {
                        const sh = 0.16 + noise2D(mx * 0.04, mz * 0.04, 606) * 0.08;
                        const rc = [sh * 1.05, sh * 1.0, sh * 1.12];
                        cavernRoofBuilder.addSmoothTri(rPts[i00], rNorms[i00], rc, rPts[i10], rNorms[i10], rc, rPts[i01], rNorms[i01], rc, MAT_ROCK);
                        cavernRoofBuilder.addSmoothTri(rPts[i10], rNorms[i10], rc, rPts[i11], rNorms[i11], rc, rPts[i01], rNorms[i01], rc, MAT_ROCK);
                    }
                }
            }

            // Jagged Whirlpool Ceiling Rim Collar + 190 Hanging Stalactites
            const rimY = getCavernCeilingHeight(PLUNGE_POS.x, PLUNGE_POS.z);
            cavernRoofBuilder.addCylinder(PLUNGE_POS.x, rimY - 2.5, PLUNGE_POS.z, 13.8, 9.2, 8.2, 20, 0.28, 0.27, 0.31);
            const rng = mulberry32(4242);
            for (let s = 0; s < 190; s++) {
                const sx = (rng() - 0.5) * 296.0, sz = (rng() - 0.5) * 324.0;
                if (Math.hypot(sx - PLUNGE_POS.x, sz - PLUNGE_POS.z) < 22.0) continue;
                if (sx > 58.0 && sz < -72.0) continue; // Keep Cave Exit Staircase headroom clear
                const cy = getCavernCeilingHeight(sx, sz);
                const len = 3.8 + rng() * 11.5, rad = 0.75 + rng() * 2.1;
                cavernRoofBuilder.addCylinder(sx, cy - len, sz, 0.05, rad, len, 6, 0.24, 0.23, 0.28);
            }

            // Natural Limestone Cave Columns (Floor-to-Ceiling) & Rising Stalagmites so it truly feels like a cavern!
            const caveColumns = [
                [-68, 118], [58, 112], [62, 54], [-86, 48],
                [-64, -34], [52, -42], [-56, -112], [44, -128]
            ];
            caveColumns.forEach(([cx, cz]) => {
                const fy = getCavernFloorHeight(cx, cz);
                const cy = getCavernCeilingHeight(cx, cz);
                const h = cy - fy + 2.0;
                cavernStaticBuilder.setMat(MAT_ROCK);
                // Flared cave dripstone base, waisted limestone shaft, flared ceiling capital
                cavernStaticBuilder.addCylinder(cx, fy - 0.5, cz, 4.4, 2.4, h * 0.36, 7, 0.29, 0.28, 0.32);
                cavernStaticBuilder.addCylinder(cx, fy + h * 0.34, cz, 2.4, 2.2, h * 0.34, 7, 0.27, 0.26, 0.30);
                cavernStaticBuilder.addCylinder(cx, fy + h * 0.66, cz, 2.2, 4.8, h * 0.36, 7, 0.26, 0.25, 0.29);
                addBoxCollider(cx, cz, 5.2, 5.2, fy, fy + 8.0);
            });

            // 90 Rising Limestone Stalagmites across the rocky floor
            for (let m = 0; m < 90; m++) {
                const mx = (rng() - 0.5) * 280.0, mz = (rng() - 0.5) * 305.0;
                const my = getCavernFloorHeight(mx, mz);
                if (my < WATER_LEVEL + 0.5 || my > 8.5) continue;
                if (Math.hypot(mx - RUINS_POS.x, mz - RUINS_POS.z) < 26.0) continue;
                if (Math.hypot(mx - WATCH_POS.x, mz - WATCH_POS.z) < 18.0) continue;
                if (Math.hypot(mx - ROTUNDA_POS.x, mz - ROTUNDA_POS.z) < 30.0) continue;
                if (mx > 62.0 && mz < -70.0) continue;
                const sh = 1.6 + rng() * 4.8, sr = 0.55 + rng() * 1.15;
                cavernStaticBuilder.setMat(MAT_ROCK);
                cavernStaticBuilder.addCylinder(mx, my - 0.3, mz, sr, 0.08, sh, 6, 0.30, 0.29, 0.33);
                if (sr > 1.0) addBoxCollider(mx, mz, sr * 1.5, sr * 1.5, my, my + sh);
            }

            // Continuous Smooth Translucent Water Plane at Y = WATER_LEVEL (1.25 m)
            const wSegs = 64;
            const wStepX = (HALF_X * 1.85) / wSegs, wStepZ = (HALF_Z * 1.85) / wSegs;
            const wUp = [0, 1, 0];
            for (let j = 0; j < wSegs; j++) {
                const z0 = -HALF_Z * 0.92 + j * wStepZ, z1 = z0 + wStepZ;
                for (let i = 0; i < wSegs; i++) {
                    const x0 = -HALF_X * 0.92 + i * wStepX, x1 = x0 + wStepX;
                    const fy = getCavernFloorHeight((x0 + x1) * 0.5, (z0 + z1) * 0.5);
                    if (fy > WATER_LEVEL + 1.2) continue;
                    const wc = [0.10, 0.48, 0.64];
                    waterSurfaceBuilder.addSmoothTri([x0, WATER_LEVEL, z0], wUp, wc, [x0, WATER_LEVEL, z1], wUp, wc, [x1, WATER_LEVEL, z0], wUp, wc, MAT_WATER);
                    waterSurfaceBuilder.addSmoothTri([x1, WATER_LEVEL, z0], wUp, wc, [x0, WATER_LEVEL, z1], wUp, wc, [x1, WATER_LEVEL, z1], wUp, wc, MAT_WATER);
                }
            }

            // Stationary Spinning Whirlpool Funnel centered at LOCAL ORIGIN [0, 0, 0]
            const vTop = rimY + 2.0, vBot = WATER_LEVEL - 0.3;
            const vSegs = 22, vRadSegs = 20;
            for (let j = 0; j < vSegs; j++) {
                const t0 = j / vSegs, t1 = (j + 1) / vSegs;
                const y0 = lerp(vTop, vBot, t0), y1 = lerp(vTop, vBot, t1);
                const r0 = lerp(8.8, 3.0, Math.pow(t0, 0.75)) + Math.pow(t0, 4.0) * 5.2;
                const r1 = lerp(8.8, 3.0, Math.pow(t1, 0.75)) + Math.pow(t1, 4.0) * 5.2;
                for (let i = 0; i < vRadSegs; i++) {
                    const a0 = (i / vRadSegs) * Math.PI * 2 + t0 * 2.4;
                    const a1 = ((i + 1) / vRadSegs) * Math.PI * 2 + t0 * 2.4;
                    const a0b = (i / vRadSegs) * Math.PI * 2 + t1 * 2.4;
                    const a1b = ((i + 1) / vRadSegs) * Math.PI * 2 + t1 * 2.4;
                    const n0 = [Math.cos(a0), 0.25, Math.sin(a0)], n1 = [Math.cos(a1), 0.25, Math.sin(a1)];
                    const n0b = [Math.cos(a0b), 0.25, Math.sin(a0b)], n1b = [Math.cos(a1b), 0.25, Math.sin(a1b)];
                    const c0 = t0 > 0.85 ? [0.78, 0.94, 1.0] : [0.22, 0.72, 0.90];
                    const c1 = t1 > 0.85 ? [0.85, 0.97, 1.0] : [0.26, 0.76, 0.94];
                    whirlpoolBuilder.addSmoothTri([Math.cos(a0)*r0, y0, Math.sin(a0)*r0], n0, c0, [Math.cos(a1)*r0, y0, Math.sin(a1)*r0], n1, c0, [Math.cos(a1b)*r1, y1, Math.sin(a1b)*r1], n1b, c1, MAT_WATER);
                    whirlpoolBuilder.addSmoothTri([Math.cos(a0)*r0, y0, Math.sin(a0)*r0], n0, c0, [Math.cos(a1b)*r1, y1, Math.sin(a1b)*r1], n1b, c1, [Math.cos(a0b)*r1, y1, Math.sin(a0b)*r1], n0b, c1, MAT_WATER);
                }
            }

            // Volumetric Daylight Shaft pouring down through the Cave Exit Skylight at [+82, -158]
            sunShaftBuilder.addCylinder(SURFACE_EXIT.x, 21.8, SURFACE_EXIT.z + 2.5, 6.2, 3.6, 15.0, 14, 1.0, 0.95, 0.78, 0.22, 0, -0.05);
        })();

        // 4B. Detailed Brick Architecture, Carved Flagstone Floors, Crystal Cavern, Shipwreck & Two-Flight Cave Exit Staircase
        (function buildDetailedCaveLandmarks() {
            const C_BRICK     = [0.64, 0.32, 0.23];
            const C_BRICK_DK  = [0.50, 0.25, 0.19];
            const C_TILE_LT   = [0.54, 0.52, 0.49];
            const C_TILE_DK   = [0.38, 0.39, 0.42];
            const C_STONE     = [0.36, 0.38, 0.42];
            const C_WOOD      = [0.42, 0.27, 0.16];
            const C_GOLD      = [0.96, 0.82, 0.34];
            const C_LANTERN   = [0.99, 0.72, 0.26];
            const C_CYAN      = [0.22, 0.86, 0.94];
            const C_VIOLET    = [0.64, 0.46, 0.96];
            const C_SAIL      = [0.80, 0.76, 0.68];
            const C_DAYLIGHT  = [1.00, 0.96, 0.82];

            /**
             * Multi-course chiseled brick wall with stone plinth, recessed decorative brick frieze & coping stones
             */
            function addCoursedBrickWall(cx, cz, wX, dZ, hY, baseY, collide, seed) {
                const by = baseY !== undefined ? baseY : getCavernFloorHeight(cx, cz);
                const alongX = wX >= dZ;
                const length = alongX ? wX : dZ;
                const thick = alongX ? dZ : wX;
                const courses = Math.max(3, Math.round(hY / 1.15));
                const courseH = (hY - 0.5) / courses;
                const numSegs = Math.max(1, Math.round(length / 2.6));
                const segLen = length / numSegs;
                const rng = mulberry32(seed || 11);

                // Heavy chiseled limestone foundation plinth
                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                cavernStaticBuilder.addChiseledBlock(cx, by + 0.25, cz, wX + 0.28, 0.50, dZ + 0.28, C_STONE[0], C_STONE[1], C_STONE[2], 0, 0.95);

                // Stacked chiseled kiln-brick courses with recessed carved frieze band
                cavernStaticBuilder.setMat(MAT_BRICK);
                for (let c = 0; c < courses; c++) {
                    const cy = by + 0.50 + (c + 0.5) * courseH;
                    const isFrieze = (c === Math.floor(courses * 0.6));
                    for (let b = 0; b < numSegs; b++) {
                        if (c === courses - 1 && rng() > 0.80 && numSegs > 2) continue; // Ruined stepped parapet
                        const off = -length * 0.5 + (b + 0.5) * segLen;
                        const bx = alongX ? (cx + off) : cx;
                        const bz = alongX ? cz : (cz + off);
                        const sh = (rng() - 0.5) * 0.05 + (isFrieze ? -0.05 : 0);
                        const bw = alongX ? (segLen - 0.05) : (thick * (isFrieze ? 0.90 : 1.0));
                        const bd = alongX ? (thick * (isFrieze ? 0.90 : 1.0)) : (segLen - 0.05);
                        cavernStaticBuilder.addChiseledBlock(bx, cy, bz, bw, courseH - 0.03, bd, C_BRICK[0] + sh, C_BRICK[1] + sh, C_BRICK[2] + sh, 0, 0.97, 0.05);
                    }
                }
                if (collide !== false) addBoxCollider(cx, cz, wX + 0.1, dZ + 0.1, by - 0.2, by + hY + 0.4);
            }

            /**
             * Carved Flagstone Floor Court — individual beveled tiles with alternating tones & natural settling (NO flat slabs!)
             */
            function addCarvedFlagstoneFloor(cx, cz, baseY, spanX, spanZ, tileSize, seed) {
                const nx = Math.max(1, Math.round(spanX / tileSize));
                const nz = Math.max(1, Math.round(spanZ / tileSize));
                const dx = spanX / nx, dz = spanZ / nz;
                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                for (let ix = 0; ix < nx; ix++) {
                    for (let iz = 0; iz < nz; iz++) {
                        const hv = hash2D(ix, iz, seed || 23);
                        if (hv > 0.93) continue; // Missing cracked flagstone revealing cave rock underneath
                        const tx = cx - spanX * 0.5 + (ix + 0.5) * dx;
                        const tz = cz - spanZ * 0.5 + (iz + 0.5) * dz;
                        const yOff = (hv - 0.5) * 0.045;
                        const col = ((ix + iz) % 2 === 0) ? C_TILE_LT : C_TILE_DK;
                        const sh = (hv - 0.5) * 0.06;
                        cavernStaticBuilder.addChiseledBlock(
                            tx, baseY + 0.10 + yOff, tz,
                            dx - 0.09, 0.18, dz - 0.09,
                            col[0] + sh, col[1] + sh, col[2] + sh,
                            (hv - 0.5) * 0.04, 0.96, 0.03
                        );
                    }
                }
            }

            function addLanternPost(x, z, baseY) {
                const by = baseY !== undefined ? baseY : getCavernFloorHeight(x, z);
                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                cavernStaticBuilder.addChiseledBlock(x, by + 0.20, z, 0.95, 0.40, 0.95, C_STONE[0], C_STONE[1], C_STONE[2]);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addCylinder(x, by + 0.40, z, 0.28, 0.20, 2.4, 6, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2]);
                cavernStaticBuilder.setMat(MAT_GLOW);
                cavernStaticBuilder.addIcosahedron(x, by + 3.05, z, 0.34, 0.42, 0.34, C_LANTERN[0], C_LANTERN[1], C_LANTERN[2], 77);
            }

            /**
             * Monumental Brick & Stone Chamber Archway framing entrances between cavern wings
             */
            function addChamberArchway(cx, cz, span, height, rotY, baseYOverride) {
                const by = baseYOverride !== undefined ? baseYOverride : getCavernFloorHeight(cx, cz);
                const cosY = Math.cos(rotY || 0), sinY = Math.sin(rotY || 0);
                const halfS = span * 0.5;
                const pxL = cx - halfS * cosY, pzL = cz + halfS * sinY;
                const pxR = cx + halfS * cosY, pzR = cz - halfS * sinY;

                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                cavernStaticBuilder.addChiseledBlock(pxL, by + 0.35, pzL, 2.4, 0.70, 2.4, C_STONE[0], C_STONE[1], C_STONE[2], rotY);
                cavernStaticBuilder.addChiseledBlock(pxR, by + 0.35, pzR, 2.4, 0.70, 2.4, C_STONE[0], C_STONE[1], C_STONE[2], rotY);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(pxL, by + 0.70 + height * 0.5, pzL, 1.9, height, 2.0, C_BRICK[0], C_BRICK[1], C_BRICK[2], rotY, 0.92);
                cavernStaticBuilder.addChiseledBlock(pxR, by + 0.70 + height * 0.5, pzR, 1.9, height, 2.0, C_BRICK[0], C_BRICK[1], C_BRICK[2], rotY, 0.92);
                // Stepped arch lintel & keystone
                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                cavernStaticBuilder.addChiseledBlock(cx, by + height + 1.15, cz, span + 3.2, 1.25, 2.3, C_TILE_LT[0], C_TILE_LT[1], C_TILE_LT[2], rotY, 1.04);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(cx, by + height + 1.95, cz, 2.2, 0.95, 2.45, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2], rotY);

                addBoxCollider(pxL, pzL, 2.2, 2.2, by, by + height + 1.0);
                addBoxCollider(pxR, pzR, 2.2, 2.2, by, by + height + 1.0);
                addLanternPost(pxL, pzL, by + height + 0.7);
                addLanternPost(pxR, pzR, by + height + 0.7);
            }

            // 1. Whirlpool Landing Stone Quay, Stranded Rowboat & Welcoming Lantern Pier [+14, +132]
            const quayY = 2.45;
            cavernStaticBuilder.setMat(MAT_BRICK);
            cavernStaticBuilder.addChiseledBlock(15.0, quayY * 0.5, 132.0, 12.0, quayY, 10.0, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2]);
            addCarvedFlagstoneFloor(15.0, 132.0, quayY - 0.12, 11.4, 9.4, 2.2, 18);
            addWalkableSurface(9.0, 21.0, 127.0, 137.0, quayY, quayY, 'flat');
            // Sloped stone ramp climbing out of the Whirlpool Plunge Basin onto the Quay
            cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
            cavernStaticBuilder.addChiseledBlock(6.8, 1.45, 134.0, 5.2, 0.45, 4.6, C_TILE_LT[0], C_TILE_LT[1], C_TILE_LT[2]);
            addWalkableSurface(3.8, 9.4, 131.6, 136.4, 0.65, quayY, 'x');
            // Stranded wooden rowboat & supply crates on quay edge
            cavernStaticBuilder.setMat(MAT_CAVE_FLOOR);
            cavernStaticBuilder.addChiseledBlock(17.8, quayY + 0.35, 135.2, 4.6, 0.72, 1.9, C_WOOD[0], C_WOOD[1], C_WOOD[2], 0.48);
            cavernStaticBuilder.addChiseledBlock(12.2, quayY + 0.48, 129.2, 1.1, 0.96, 1.1, C_WOOD[0]*1.1, C_WOOD[1]*1.1, C_WOOD[2]*1.1, 0.2);
            addLanternPost(10.2, 128.0, quayY);
            addLanternPost(19.8, 128.0, quayY);

            // 1B. Carved Flagstone Stepping-Stones & Wayfinding Lanterns along the Interconnected Trail Network
            for (let t = 0; t < CAVERN_TRAILS.length; t++) {
                const seg = CAVERN_TRAILS[t];
                const segLen = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]);
                const steps = Math.max(2, Math.floor(segLen / 5.2));
                const ang = Math.atan2(seg[3] - seg[1], seg[2] - seg[0]);
                for (let s = 1; s < steps; s++) {
                    const frac = s / steps;
                    const px = lerp(seg[0], seg[2], frac);
                    const pz = lerp(seg[1], seg[3], frac);
                    const sx = getStreamCenterX(pz);
                    if (pz <= 146.0 && pz >= -108.0 && Math.abs(px - sx) < getStreamHalfWidth(pz) + 3.5) continue;
                    const py = getCavernFloorHeight(px, pz);
                    if (py < WATER_LEVEL + 0.35) continue;
                    cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                    const col = (s % 2 === 0) ? C_TILE_LT : C_TILE_DK;
                    cavernStaticBuilder.addChiseledBlock(px, py + 0.08, pz, 2.9, 0.22, 2.3, col[0], col[1], col[2], -ang, 0.94, 0.04);
                    if (s % 4 === 2) {
                        const lx = px - Math.sin(ang) * 3.0;
                        const lz = pz + Math.cos(ang) * 3.0;
                        addLanternPost(lx, lz, getCavernFloorHeight(lx, lz));
                    }
                }
            }

            // 1C. Monumental Chamber Entrance Archways & Towering River-Spanning Brick Aqueduct
            addChamberArchway(-24.0, 64.0, 7.6, 5.8, Math.PI * 0.5, 2.65);     // Entrance to Forgotten Brick Quarters
            addChamberArchway(64.0, 20.0, 8.2, 6.4, Math.PI * 0.42, 3.35);     // Gateway into Bioluminescent Crystal Cavern
            addChamberArchway(-78.0, -48.0, 7.6, 5.8, 0.15, 2.75);             // Approach Arch to Smuggler Shipwreck Cove
            addChamberArchway(0.0, -76.0, 8.8, 6.6, 0.0, 2.65);                // Ceremonial Portal to Carved Rotunda
            addChamberArchway(74.0, -75.0, 8.2, 6.2, 0.0, 2.65);               // Gateway to Cave Exit Staircase

            // High Multi-Arch Brick Aqueduct Viaduct spanning Eastward across the Central River from Watchtower (Z = +12)
            const aqY = 7.4;
            for (let ax = -22.0; ax <= 50.0; ax += 12.0) {
                const pierBase = getCavernFloorHeight(ax, 12.0);
                const pierH = aqY - pierBase;
                if (pierH > 1.0) {
                    cavernStaticBuilder.setMat(MAT_BRICK);
                    cavernStaticBuilder.addChiseledBlock(ax, pierBase + pierH * 0.5, 12.0, 2.2, pierH, 2.8, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2], 0, 0.92);
                    addBoxCollider(ax, 12.0, 2.3, 2.9, pierBase, aqY);
                }
                if (ax < 44.0 && ax !== 14.0) {
                    // Ruined aqueduct channel span (gap at X=14 gives dramatic broken silhouette)
                    cavernStaticBuilder.setMat(MAT_BRICK);
                    cavernStaticBuilder.addChiseledBlock(ax + 6.0, aqY + 0.55, 12.0, 12.2, 1.35, 3.0, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
                    cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                    cavernStaticBuilder.addChiseledBlock(ax + 6.0, aqY + 1.30, 12.0, 12.4, 0.30, 3.3, C_TILE_LT[0], C_TILE_LT[1], C_TILE_LT[2]);
                }
            }

            // 2. Three Brick & Flagstone Arch Bridges spanning the Underground River (Z = +92, +26, -46)
            [92.0, 26.0, -46.0].forEach((bz, bIdx) => {
                const bx = getStreamCenterX(bz);
                const bw = getStreamHalfWidth(bz) * 2.0 + 14.0;
                const by = 2.85;
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(bx - bw * 0.42, by * 0.5, bz, 2.4, by, 6.0, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2]);
                cavernStaticBuilder.addChiseledBlock(bx + bw * 0.42, by * 0.5, bz, 2.4, by, 6.0, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2]);
                cavernStaticBuilder.addChiseledBlock(bx, by - 0.25, bz, bw, 0.55, 5.6, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
                addCarvedFlagstoneFloor(bx, bz, by - 0.08, bw - 0.4, 5.2, 2.2, 30 + bIdx);
                addWalkableSurface(bx - bw * 0.5 - 2.0, bx + bw * 0.5 + 2.0, bz - 2.7, bz + 2.7, by + 0.08, by + 0.08, 'flat');

                // Low brick parapets & corner lanterns
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(bx, by + 0.45, bz - 2.65, bw, 0.72, 0.48, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2]);
                cavernStaticBuilder.addChiseledBlock(bx, by + 0.45, bz + 2.65, bw, 0.72, 0.48, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2]);
                addBoxCollider(bx, bz - 2.65, bw, 0.55, by, by + 0.9);
                addBoxCollider(bx, bz + 2.65, bw, 0.55, by, by + 0.9);
                addLanternPost(bx - bw * 0.45, bz - 2.65, by + 0.5);
                addLanternPost(bx + bw * 0.45, bz + 2.65, by + 0.5);
            });

            // 3. Forgotten Brick Quarters ([-48, +64])
            const rqX = RUINS_POS.x, rqZ = RUINS_POS.z, rqY = 2.65;
            addCarvedFlagstoneFloor(rqX, rqZ, rqY, 38.0, 32.0, 2.4, 41);
            addCoursedBrickWall(rqX - 18.5, rqZ, 1.8, 31.0, 6.2, rqY, true, 51);
            addCoursedBrickWall(rqX - 10.0, rqZ - 15.5, 16.0, 1.6, 5.4, rqY, true, 52);
            addCoursedBrickWall(rqX + 10.0, rqZ - 15.5, 16.0, 1.6, 4.8, rqY, true, 53);
            addCoursedBrickWall(rqX - 10.0, rqZ + 15.5, 16.0, 1.6, 5.0, rqY, true, 54);
            addCoursedBrickWall(rqX + 10.0, rqZ + 15.5, 16.0, 1.6, 4.4, rqY, true, 55);
            addCoursedBrickWall(rqX + 18.5, rqZ - 10.0, 1.8, 10.5, 5.6, rqY, true, 56);
            addCoursedBrickWall(rqX + 18.5, rqZ + 10.0, 1.8, 10.5, 5.2, rqY, true, 57);
            addCoursedBrickWall(rqX - 4.0, rqZ - 4.5, 1.4, 15.0, 4.4, rqY, true, 58);
            addLanternPost(rqX + 14.0, rqZ - 5.0, rqY);
            addLanternPost(rqX + 14.0, rqZ + 5.0, rqY);
            addLanternPost(rqX - 12.0, rqZ + 6.0, rqY);

            // 4. Brick Aqueduct Watchtower Overlook ([-34, +14]) with 14-step walkable staircase
            const wtX = WATCH_POS.x, wtZ = WATCH_POS.z, wtBaseY = 2.65, wtTopY = 7.4;
            addCarvedFlagstoneFloor(wtX, wtZ, wtBaseY, 18.0, 18.0, 2.2, 62);
            cavernStaticBuilder.setMat(MAT_BRICK);
            cavernStaticBuilder.addChiseledBlock(wtX, (wtBaseY + wtTopY) * 0.5, wtZ - 2.0, 11.6, wtTopY - wtBaseY, 9.6, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2]);
            addCarvedFlagstoneFloor(wtX, wtZ - 2.0, wtTopY - 0.12, 11.2, 9.2, 2.0, 63);
            addWalkableSurface(wtX - 5.8, wtX + 5.8, wtZ - 6.8, wtZ + 2.8, wtTopY, wtTopY, 'flat');
            addBoxCollider(wtX, wtZ - 2.0, 11.6, 9.6, wtBaseY, wtTopY - 0.6);

            // 14-step brick staircase climbing Northward (-Z) onto the Watchtower deck
            const wtSteps = 14, wtStStartZ = wtZ + 11.2, wtStEndZ = wtZ + 2.8;
            const wtStepD = (wtStStartZ - wtStEndZ) / wtSteps;
            for (let s = 0; s < wtSteps; s++) {
                const t1 = (s + 1) / wtSteps;
                const sy = lerp(wtBaseY, wtTopY, t1);
                const sz = lerp(wtStStartZ, wtStEndZ, (s + 0.5) / wtSteps);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(wtX, (wtBaseY + sy) * 0.5, sz, 4.4, sy - wtBaseY, wtStepD + 0.08, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                cavernStaticBuilder.addChiseledBlock(wtX, sy - 0.08, sz, 4.6, 0.18, wtStepD + 0.10, C_TILE_LT[0], C_TILE_LT[1], C_TILE_LT[2]);
            }
            addWalkableSurface(wtX - 2.2, wtX + 2.2, wtStStartZ + 0.3, wtStEndZ - 0.3, wtBaseY, wtTopY, 'z', wtSteps);
            addLanternPost(wtX - 4.8, wtZ - 5.8, wtTopY);
            addLanternPost(wtX + 4.8, wtZ - 5.8, wtTopY);

            // 5. Counterweight Rock Lever ([-74, +24]) & Sliding Secret Boulder Vault ([-98, -12])
            const lvY = getCavernFloorHeight(LEVER_POS.x, LEVER_POS.z);
            cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
            cavernStaticBuilder.addChiseledBlock(LEVER_POS.x, lvY + 0.45, LEVER_POS.z, 2.2, 0.90, 2.2, C_STONE[0], C_STONE[1], C_STONE[2]);
            addBoxCollider(LEVER_POS.x, LEVER_POS.z, 2.2, 2.2, lvY, lvY + 1.2);
            addLanternPost(LEVER_POS.x + 2.2, LEVER_POS.z + 1.8, lvY);

            // Animated Rock Lever Arm (pivoted at local origin [0, 0, 0])
            rockLeverArmBuilder.setMat(MAT_ROCK);
            rockLeverArmBuilder.addCylinder(0, 0, 0, 0.14, 0.10, 1.8, 6, C_STONE[0], C_STONE[1], C_STONE[2]);
            rockLeverArmBuilder.setMat(MAT_GLOW);
            rockLeverArmBuilder.addIcosahedron(0, 1.85, 0, 0.32, 0.32, 0.32, C_GOLD[0], C_GOLD[1], C_GOLD[2], 31);

            // Secret Vault Chamber & Sliding Boulder Door at VAULT_POS [-98, -12]
            const vY = getCavernFloorHeight(VAULT_POS.x, VAULT_POS.z);
            addCarvedFlagstoneFloor(VAULT_POS.x - 4.0, VAULT_POS.z, vY, 12.0, 12.0, 2.0, 72);
            addCoursedBrickWall(VAULT_POS.x - 10.0, VAULT_POS.z, 1.8, 13.0, 5.4, vY, true, 73);
            addCoursedBrickWall(VAULT_POS.x - 4.0, VAULT_POS.z - 6.2, 12.5, 1.8, 5.4, vY, true, 74);
            addCoursedBrickWall(VAULT_POS.x - 4.0, VAULT_POS.z + 6.2, 12.5, 1.8, 5.4, vY, true, 75);
            // Sliding Secret Boulder (local origin at base center)
            secretBoulderBuilder.setMat(MAT_ROCK);
            secretBoulderBuilder.addIcosahedron(0, 2.6, 0, 3.2, 3.0, 4.4, 0.32, 0.33, 0.38, 79);
            secretState.boulderCollider = addBoxCollider(VAULT_POS.x + 2.2, VAULT_POS.z, 4.6, 8.6, vY - 0.5, vY + 6.0);

            // 6. Raised Bioluminescent Crystal Cavern ([+96, +8], Y = 4.4 m)
            const cRng = mulberry32(8080);
            const crBaseY = getCavernFloorHeight(CRYSTAL_POS.x, CRYSTAL_POS.z);
            addCarvedFlagstoneFloor(CRYSTAL_POS.x, CRYSTAL_POS.z, crBaseY - 0.06, 12.0, 12.0, 2.2, 81);
            for (let c = 0; c < 26; c++) {
                const ang = (c / 26) * Math.PI * 2 + cRng() * 0.25;
                const rad = 7.5 + cRng() * 20.0;
                const cx = CRYSTAL_POS.x + Math.cos(ang) * rad;
                const cz = CRYSTAL_POS.z + Math.sin(ang) * rad;
                const cy = getCavernFloorHeight(cx, cz);
                const ch = 2.8 + cRng() * 6.5;
                const col = (c % 2 === 0) ? C_CYAN : C_VIOLET;
                cavernStaticBuilder.setMat(MAT_GLOW);
                cavernStaticBuilder.addCylinder(cx, cy - 0.3, cz, 0.85 + cRng() * 0.65, 0.08, ch, 5, col[0], col[1], col[2], (cRng() - 0.5) * 0.32, ang, (cRng() - 0.5) * 0.32);
                addBoxCollider(cx, cz, 1.5, 1.5, cy, cy + ch);
            }

            // 7. Smuggler Shipwreck Cove & Sunken Galleon ([-102, -72])
            const shX = SHIPWRECK_POS.x, shZ = SHIPWRECK_POS.z;
            // Wooden pier extending from shore (-74) out to the galleon deck (-92)
            cavernStaticBuilder.setMat(MAT_CAVE_FLOOR);
            cavernStaticBuilder.addChiseledBlock(-83.0, 2.25, shZ, 20.0, 0.42, 4.4, C_WOOD[0], C_WOOD[1], C_WOOD[2]);
            addWalkableSurface(-94.0, -72.0, shZ - 2.3, shZ + 2.3, 2.46, 2.46, 'flat');
            addLanternPost(-75.0, shZ - 1.8, 2.46);
            // Half-submerged Low-Poly Galleon Hull, Deck, Masts & Tattered Sail
            cavernStaticBuilder.addChiseledBlock(shX, 1.45, shZ, 18.0, 2.6, 8.2, C_WOOD[0] * 0.88, C_WOOD[1] * 0.88, C_WOOD[2] * 0.88, 0.08, 1.12);
            addWalkableSurface(shX - 9.0, shX + 9.0, shZ - 4.0, shZ + 4.0, 2.75, 2.75, 'flat');
            cavernStaticBuilder.addCylinder(shX - 1.0, 2.7, shZ, 0.42, 0.24, 14.5, 6, C_WOOD[0], C_WOOD[1], C_WOOD[2]);
            cavernStaticBuilder.addBox(shX - 0.6, 11.2, shZ, 0.22, 6.8, 9.2, C_SAIL[0], C_SAIL[1], C_SAIL[2], 0.14);
            cavernStaticBuilder.addChiseledBlock(shX - 6.8, 3.85, shZ, 5.2, 2.2, 7.6, C_WOOD[0] * 0.95, C_WOOD[1] * 0.95, C_WOOD[2] * 0.95);

            // 8. Underground Waterfall Basin ([+108, -64])
            const wfX = WATERFALL_POS.x + 8.5, wfZ = WATERFALL_POS.z;
            const wfTopY = getCavernCeilingHeight(wfX, wfZ) - 1.5;
            waterfallBuilder.setMat(MAT_WATER);
            for (let seg = 0; seg < 10; seg++) {
                const y0 = lerp(wfTopY, WATER_LEVEL - 0.3, seg / 10);
                const y1 = lerp(wfTopY, WATER_LEVEL - 0.3, (seg + 1) / 10);
                waterfallBuilder.addQuad(
                    wfX, y0, wfZ - 4.8, wfX, y0, wfZ + 4.8,
                    wfX - 1.2, y1, wfZ + 5.2, wfX - 1.2, y1, wfZ - 5.2,
                    0.35, 0.80, 0.96, seg % 2 === 0 ? 0.05 : -0.04, MAT_WATER
                );
            }
            // Crystal spires flanking the waterfall
            [-6.5, 6.5].forEach((dz, idx) => {
                cavernStaticBuilder.setMat(MAT_GLOW);
                cavernStaticBuilder.addCylinder(wfX - 1.5, WATER_LEVEL - 0.2, wfZ + dz, 1.3, 0.1, 8.2, 6, C_CYAN[0], C_CYAN[1], C_CYAN[2], 0.15, idx, -0.15);
            });

            // 9. Carved Rotunda Mosaic Sanctuary ([0, -104])
            const rotX = ROTUNDA_POS.x, rotZ = ROTUNDA_POS.z, rotY = 1.65;
            cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
            cavernStaticBuilder.addCylinder(rotX, rotY - 0.35, rotZ, 19.5, 19.2, 0.45, 24, C_TILE_DK[0], C_TILE_DK[1], C_TILE_DK[2]);
            cavernStaticBuilder.addCylinder(rotX, rotY - 0.18, rotZ, 12.2, 12.0, 0.32, 20, C_TILE_LT[0], C_TILE_LT[1], C_TILE_LT[2]);
            addWalkableSurface(rotX - 19.0, rotX + 19.0, rotZ - 19.0, rotZ + 19.0, rotY + 0.12, rotY + 0.12, 'flat');
            // Central Luminous Astrolabe Fountain
            cavernStaticBuilder.setMat(MAT_BRICK);
            cavernStaticBuilder.addCylinder(rotX, rotY + 0.1, rotZ, 2.4, 1.8, 1.6, 8, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
            cavernStaticBuilder.setMat(MAT_GLOW);
            cavernStaticBuilder.addIcosahedron(rotX, rotY + 2.6, rotZ, 1.05, 1.05, 1.05, C_CYAN[0], C_CYAN[1], C_CYAN[2], 95);
            addBoxCollider(rotX, rotZ, 4.4, 4.4, rotY, rotY + 3.5);
            for (let p = 0; p < 8; p++) {
                const a = (p / 8) * Math.PI * 2;
                const px = rotX + Math.cos(a) * 16.5, pz = rotZ + Math.sin(a) * 16.5;
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(px, rotY + 3.6, pz, 2.0, 7.2, 2.0, C_BRICK[0], C_BRICK[1], C_BRICK[2], -a, 0.88);
                addBoxCollider(px, pz, 2.1, 2.1, rotY, rotY + 7.2);
                if (p % 2 === 0) addLanternPost(rotX + Math.cos(a) * 14.0, rotZ + Math.sin(a) * 14.0, rotY + 0.12);
            }

            // 10. Two-Flight Cave Exit Staircase ascending to Sunlit Surface Exit (+22.0 m)
            // Flight 1: [+74, -84, Y=2.65m] climbing Southward (-Z) up to Mid-Cliff Landing [+74, -114, Y=12.2m] (24 steps)
            const f1Cx = 74.0, f1HalfW = 3.8, f1StartZ = -84.0, f1EndZ = -114.0;
            const f1StartY = 2.65, f1EndY = 12.2, steps1 = 24;
            addCarvedFlagstoneFloor(f1Cx, -80.0, f1StartY - 0.12, 9.2, 8.0, 2.2, 140);
            addWalkableSurface(f1Cx - f1HalfW - 0.6, f1Cx + f1HalfW + 0.6, -84.2, -76.0, f1StartY, f1StartY, 'flat');

            const sd1 = Math.abs(f1StartZ - f1EndZ) / steps1;
            for (let s = 0; s < steps1; s++) {
                const t0 = s / steps1, t1 = (s + 1) / steps1;
                const sy = lerp(f1StartY, f1EndY, t1);
                const sz = lerp(f1StartZ, f1EndZ, (t0 + t1) * 0.5);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(f1Cx, sy * 0.5 - 0.10, sz, f1HalfW * 2.0, sy, sd1 + 0.08, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2], 0, 0.98);
                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                const col = s % 2 === 0 ? C_TILE_LT : C_TILE_DK;
                cavernStaticBuilder.addChiseledBlock(f1Cx, sy - 0.10, sz, f1HalfW * 2.0 + 0.24, 0.22, sd1 + 0.12, col[0], col[1], col[2], 0, 0.98, 0.04);
                if (s % 2 === 0) {
                    const bH = sy + 0.95;
                    cavernStaticBuilder.setMat(MAT_BRICK);
                    cavernStaticBuilder.addChiseledBlock(f1Cx - f1HalfW - 0.50, bH * 0.5, sz, 0.90, bH, sd1 * 2.04, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
                    cavernStaticBuilder.addChiseledBlock(f1Cx + f1HalfW + 0.50, bH * 0.5, sz, 0.90, bH, sd1 * 2.04, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
                }
            }
            addWalkableSurface(f1Cx - f1HalfW, f1Cx + f1HalfW, f1StartZ + 0.3, f1EndZ - 0.3, f1StartY, f1EndY, 'z', steps1);
            for (let seg = 0; seg < 6; seg++) {
                const zA = lerp(f1StartZ, f1EndZ, seg / 6), zB = lerp(f1StartZ, f1EndZ, (seg + 1) / 6);
                const segTop = lerp(f1StartY, f1EndY, (seg + 1) / 6);
                addBoxCollider(f1Cx - f1HalfW - 0.50, (zA + zB) * 0.5, 0.95, Math.abs(zA - zB), 0, segTop + 1.0);
                addBoxCollider(f1Cx + f1HalfW + 0.50, (zA + zB) * 0.5, 0.95, Math.abs(zA - zB), 0, segTop + 1.0);
            }

            // Mid-Cliff Stone Landing ([69.8 .. 86.2, -114 .. -122] at Y = 12.2 m)
            cavernStaticBuilder.setMat(MAT_BRICK);
            cavernStaticBuilder.addChiseledBlock(78.0, (f1EndY - 0.14) * 0.5, -118.0, 16.8, f1EndY - 0.14, 8.4, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2]);
            addCarvedFlagstoneFloor(78.0, -118.0, f1EndY - 0.12, 16.4, 8.0, 2.2, 152);
            addWalkableSurface(69.8, 86.2, -122.2, -113.8, f1EndY, f1EndY, 'flat');
            addLanternPost(71.0, -120.8, f1EndY);
            addLanternPost(85.0, -115.2, f1EndY);

            // Flight 2: [+82, -122, Y=12.2m] climbing Southward (-Z) up to Sunlit Cave Exit Terrace [+82, -152, Y=22.0m] (24 steps)
            const f2Cx = 82.0, f2HalfW = 3.8, f2StartZ = -122.0, f2EndZ = -152.0;
            const f2EndY = 22.0, steps2 = 24;
            const sd2 = Math.abs(f2StartZ - f2EndZ) / steps2;
            for (let s = 0; s < steps2; s++) {
                const t0 = s / steps2, t1 = (s + 1) / steps2;
                const sy = lerp(f1EndY, f2EndY, t1);
                const sz = lerp(f2StartZ, f2EndZ, (t0 + t1) * 0.5);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(f2Cx, sy * 0.5 - 0.10, sz, f2HalfW * 2.0, sy, sd2 + 0.08, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2], 0, 0.98);
                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                const col = s % 2 === 0 ? C_TILE_LT : C_TILE_DK;
                cavernStaticBuilder.addChiseledBlock(f2Cx, sy - 0.10, sz, f2HalfW * 2.0 + 0.24, 0.22, sd2 + 0.12, col[0], col[1], col[2], 0, 0.98, 0.04);
                if (s % 2 === 0) {
                    const bH = sy + 0.95;
                    cavernStaticBuilder.setMat(MAT_BRICK);
                    cavernStaticBuilder.addChiseledBlock(f2Cx - f2HalfW - 0.50, bH * 0.5, sz, 0.90, bH, sd2 * 2.04, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
                    cavernStaticBuilder.addChiseledBlock(f2Cx + f2HalfW + 0.50, bH * 0.5, sz, 0.90, bH, sd2 * 2.04, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
                }
            }
            addWalkableSurface(f2Cx - f2HalfW, f2Cx + f2HalfW, f2StartZ + 0.3, f2EndZ - 0.3, f1EndY, f2EndY, 'z', steps2);
            for (let seg = 0; seg < 6; seg++) {
                const zA = lerp(f2StartZ, f2EndZ, seg / 6), zB = lerp(f2StartZ, f2EndZ, (seg + 1) / 6);
                const segTop = lerp(f1EndY, f2EndY, (seg + 1) / 6);
                addBoxCollider(f2Cx - f2HalfW - 0.50, (zA + zB) * 0.5, 0.95, Math.abs(zA - zB), 0, segTop + 1.0);
                addBoxCollider(f2Cx + f2HalfW + 0.50, (zA + zB) * 0.5, 0.95, Math.abs(zA - zB), 0, segTop + 1.0);
            }

            // Upper Sunlit Cave Exit Terrace & Walk-Through Exit Archway ([76 .. 88, -152 .. -164] at Y = 22.0 m)
            cavernStaticBuilder.setMat(MAT_BRICK);
            cavernStaticBuilder.addChiseledBlock(82.0, (f2EndY - 0.14) * 0.5, -158.0, 12.6, f2EndY - 0.14, 12.4, C_BRICK_DK[0], C_BRICK_DK[1], C_BRICK_DK[2]);
            addCarvedFlagstoneFloor(82.0, -158.0, f2EndY - 0.12, 12.0, 12.0, 2.0, 165);
            addWalkableSurface(76.0, 88.0, -164.0, -151.8, f2EndY, f2EndY, 'flat');

            // Monumental Brick & Stone Surface Exit Portal Archway
            cavernStaticBuilder.setMat(MAT_BRICK);
            cavernStaticBuilder.addChiseledBlock(77.4, f2EndY + 3.4, -158.5, 2.0, 6.8, 2.4, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
            cavernStaticBuilder.addChiseledBlock(86.6, f2EndY + 3.4, -158.5, 2.0, 6.8, 2.4, C_BRICK[0], C_BRICK[1], C_BRICK[2]);
            cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
            cavernStaticBuilder.addChiseledBlock(82.0, f2EndY + 7.2, -158.5, 11.8, 1.4, 2.8, C_TILE_LT[0], C_TILE_LT[1], C_TILE_LT[2]);
            addBoxCollider(77.4, -158.5, 2.0, 2.4, f2EndY, f2EndY + 7.0);
            addBoxCollider(86.6, -158.5, 2.0, 2.4, f2EndY, f2EndY + 7.0);
            // Glowing Sunlit Surface Exit Curtain (walk right through!)
            cavernStaticBuilder.setMat(MAT_GLOW);
            cavernStaticBuilder.addBox(82.0, f2EndY + 3.3, -163.2, 9.6, 6.6, 0.35, C_DAYLIGHT[0], C_DAYLIGHT[1], C_DAYLIGHT[2]);

            // 11. Place All 7 Interactive Treasure Chests & 6 Readable Lore Steles
            treasureChests.forEach((ch, idx) => {
                const cy = getWalkableHeightAt(ch.x, ch.z, 999);
                ch.y = cy;
                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                cavernStaticBuilder.addChiseledBlock(ch.x, cy + 0.14, ch.z, 2.4, 0.28, 1.8, C_STONE[0], C_STONE[1], C_STONE[2]);
                cavernStaticBuilder.setMat(MAT_GLOW);
                cavernStaticBuilder.addChiseledBlock(ch.x, cy + 0.60, ch.z, 1.6, 0.68, 1.05, C_WOOD[0], C_WOOD[1], C_WOOD[2]);
                cavernStaticBuilder.addBox(ch.x, cy + 0.60, ch.z, 1.66, 0.14, 1.10, C_GOLD[0], C_GOLD[1], C_GOLD[2]);
                cavernStaticBuilder.addIcosahedron(ch.x, cy + 0.80, ch.z, 0.42, 0.28, 0.32, C_GOLD[0], C_GOLD[1], C_GOLD[2], 90 + idx);

                const lidB = chestLidBuilders[idx];
                lidB.addChiseledBlock(0, 0.16, 0.48, 1.64, 0.32, 1.08, C_WOOD[0], C_WOOD[1], C_WOOD[2], 0, 0.88);
                lidB.addBox(0, 0.18, 0.48, 1.68, 0.12, 1.12, C_GOLD[0], C_GOLD[1], C_GOLD[2]);
                addBoxCollider(ch.x, ch.z, 1.7, 1.2, cy, cy + 1.1);
            });

            loreTablets.forEach((lt) => {
                const ly = getWalkableHeightAt(lt.x, lt.z, 999);
                lt.y = ly;
                cavernStaticBuilder.setMat(MAT_FLOOR_TILE);
                cavernStaticBuilder.addChiseledBlock(lt.x, ly + 1.1, lt.z, 1.4, 2.2, 0.48, C_STONE[0], C_STONE[1], C_STONE[2]);
                cavernStaticBuilder.setMat(MAT_GLOW);
                cavernStaticBuilder.addBox(lt.x, ly + 1.25, lt.z, 0.85, 1.1, 0.54, C_CYAN[0], C_CYAN[1], C_CYAN[2]);
                addBoxCollider(lt.x, lt.z, 1.5, 0.6, ly, ly + 2.3);
            });

            // 12. Pure Cave Rock & Mineral Scatter (Layered Boulders, Scree & River Stones — ZERO GRASS)
            const sRng = mulberry32(6060);
            for (let p = 0; p < 180; p++) {
                const px = (sRng() - 0.5) * 292.0, pz = (sRng() - 0.5) * 320.0;
                const py = getCavernFloorHeight(px, pz);
                if (py > 8.0 || Math.hypot(px - RUINS_POS.x, pz - RUINS_POS.z) < 24.0) continue;
                if (Math.hypot(px - WATCH_POS.x, pz - WATCH_POS.z) < 16.0) continue;
                if (px > 62.0 && pz < -72.0) continue;
                const br = 0.8 + sRng() * 2.1;
                cavernStaticBuilder.setMat(MAT_ROCK);
                cavernStaticBuilder.addIcosahedron(px, py + br * 0.32, pz, br * 1.25, br * 0.68, br, 0.28, 0.28, 0.32, p * 5 + 1);
                if (p % 3 === 0) {
                    cavernStaticBuilder.addIcosahedron(px + br * 0.4, py + br * 0.62, pz - br * 0.2, br * 0.65, br * 0.45, br * 0.65, 0.34, 0.33, 0.36, p * 5 + 2);
                }
            }
        })();
        const waterParticles = [];
        const pRng = mulberry32(9090);
        for (let i = 0; i < 90; i++) {
            const kind = i < 40 ? 'vortex' : (i < 70 ? 'crystal' : 'fall');
            const ang = pRng() * Math.PI * 2;
            const px = kind === 'vortex' ? (PLUNGE_POS.x + Math.cos(ang) * (2.5 + pRng() * 7.5))
                     : (kind === 'crystal' ? (CRYSTAL_POS.x + Math.cos(ang) * (4.0 + pRng() * 30.0))
                     : (WATERFALL_POS.x + 8.0 + (pRng() - 0.5) * 10.0));
            const pz = kind === 'vortex' ? (PLUNGE_POS.z + Math.sin(ang) * (2.5 + pRng() * 7.5))
                     : (kind === 'crystal' ? (CRYSTAL_POS.z + Math.sin(ang) * (4.0 + pRng() * 30.0))
                     : (WATERFALL_POS.z + (pRng() - 0.5) * 10.0));
            waterParticles.push({ x: px, y: 2.0 + pRng() * 14.0, z: pz, kind: kind, ph: pRng() * 6.28 });
        }

        function getZoneName(x, z, y) {
            if (y > 20.0 && Math.hypot(x - SURFACE_EXIT.x, z - SURFACE_EXIT.z) < 12.0) return 'Sunlit Cave Exit Portal';
            if (y > 4.0 && x > 66.0 && z < -80.0) return 'Cave Exit Staircase';
            if (Math.hypot(x - PLUNGE_POS.x, z - PLUNGE_POS.z) < 28.0) return 'Whirlpool Plunge Basin';
            if (Math.hypot(x - RUINS_POS.x, z - RUINS_POS.z) < 28.0) return 'Forgotten Brick Quarters';
            if (Math.hypot(x - WATCH_POS.x, z - WATCH_POS.z) < 18.0) return 'Brick Aqueduct Watchtower';
            if (Math.hypot(x - VAULT_POS.x, z - VAULT_POS.z) < 16.0) return 'Hidden Boulder Vault';
            if (Math.hypot(x - CRYSTAL_POS.x, z - CRYSTAL_POS.z) < 40.0) return 'Bioluminescent Crystal Cavern';
            if (Math.hypot(x - SHIPWRECK_POS.x, z - SHIPWRECK_POS.z) < 34.0) return 'Smuggler Shipwreck Cove';
            if (Math.hypot(x - WATERFALL_POS.x, z - WATERFALL_POS.z) < 30.0) return 'Underground Waterfall Basin';
            if (Math.hypot(x - ROTUNDA_POS.x, z - ROTUNDA_POS.z) < 32.0) return 'Carved Rotunda Mosaic';
            return 'Subterranean Rock Cavern';
        }

        const vY = getCavernFloorHeight(VAULT_POS.x, VAULT_POS.z);
        const lY = getCavernFloorHeight(LEVER_POS.x, LEVER_POS.z);
        return {
            bounds: { x: HALF_X, z: HALF_Z },
            walkBounds: { minX: -155.0, maxX: 155.0, minZ: -166.0, maxZ: 168.0 }, // the page clamps its explorer here
            floor: getCavernFloorHeight, height: getWalkableHeightAt, ceiling: getCavernCeilingHeight,
            colliders: boxColliders, walkableSurfaces,
            entry: { ...PLUNGE_POS, y: 22.0, vy: -2.5, yaw: Math.PI }, // triggerDropEntry: out of the maelstrom
            // The page's sunlit cave exit: above +20 m within 6.5 m of the exit, at the top of the two-flight staircase.
            exit: { ...SURFACE_EXIT, radius: 6.5, minY: 20.0 },
            waterLevel: WATER_LEVEL,
            batches: [
                { name: 'floor', builder: cavernStaticBuilder },
                { name: 'roof', builder: cavernRoofBuilder },
                { name: 'water', builder: waterSurfaceBuilder, opacity: 0.72, emissive: 0.08 },
                { name: 'whirlpool', builder: whirlpoolBuilder, opacity: 0.78, emissive: 0.26, x: PLUNGE_POS.x, z: PLUNGE_POS.z, spin: 1.65 },
                { name: 'waterfall', builder: waterfallBuilder, opacity: 0.82, emissive: 0.30 },
                { name: 'sun-shafts', builder: sunShaftBuilder, opacity: 0.14, emissive: 0.68 },
                { name: 'boulder', builder: secretBoulderBuilder, x: VAULT_POS.x + 2.2, y: vY, z: VAULT_POS.z },
                { name: 'lever', builder: rockLeverArmBuilder, x: LEVER_POS.x, y: lY + 0.85, z: LEVER_POS.z, rotX: -0.45, emissive: 0.18 },
            ],
            chests: treasureChests.map((ch, i) => ({ ...ch, builder: chestLidBuilders[i], lidOffsetY: 0.94, lidOffsetZ: -0.48, openAngle: -1.15 })),
            lore: loreTablets,
            secret: {
                state: secretState, lever: { ...LEVER_POS, radius: 4.5, pulledAngle: 0.65 },
                boulder: { x: VAULT_POS.x + 2.2, y: vY, z: VAULT_POS.z, slide: 12.0, turn: 1.1, rate: 0.65 },
            },
            particles: waterParticles,
            materials: { glow: MAT_GLOW, water: MAT_WATER, brick: MAT_BRICK, tile: MAT_FLOOR_TILE, rock: MAT_ROCK, floor: MAT_CAVE_FLOOR },
            zoneName: getZoneName,
        };
}
