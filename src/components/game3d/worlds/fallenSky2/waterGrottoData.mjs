// Owner preview geometry and original height/collision math. No preview renderer or player.
export function buildWaterGrottoData(){
        const CAVERN_HALF_X = 82.0;
        const CAVERN_HALF_Z = 88.0;
        const WATER_LEVEL_Y = 1.25; // Running stream & submerged dive pool surface level

        const WHIRLPOOL_POS = { x: 0.0, z: 66.0 };            // Overhead maelstrom drop & plunge basin
        const WEST_ROOMS_POS = { x: -38.0, z: 38.0 };         // Forgotten brick barracks & vaults
        const EAST_CISTERN_POS = { x: 36.0, z: 42.0 };        // Flooded brick sluice room
        const COMBAT_AREA_POS = { x: 0.0, z: 4.0 };           // Open Monster Skirmish Amphitheater
        const ROCK_LEVER_POS = { x: -36.5, z: 10.5 };         // Interactive counterweight rock lever
        const SECRET_BOULDER_POS = { x: -48.5, z: -6.0 };     // Sliding cliff boulder blocking secret grotto
        const SECRET_VAULT_POS = { x: -61.0, z: -6.0 };       // Hidden chamber behind sliding boulder
        const BOSS_ARENA_POS = { x: 0.0, z: -48.0, r: 22.5 }; // Main Boss Sanctum (Drowned Cathedral)
        const DIVE_POOL_CENTER = { x: 42.0, z: -60.0 };       // Deep Underwater Dive Basin
        const UNDERWATER_EXIT = { x: 52.5, z: -67.5, y: -3.4 }; // Submerged Underwater Doorway to Lake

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
         * Winding subterranean running stream centerline X(z):
         * Flows out of the Whirlpool Plunge Pool [0, +66], winds around the East Cistern &
         * cuts through the Open Monster Combat Area, then feeds into the East Underwater Dive Pool [+42, -60]!
         */
        function getMainStreamCenterX(z) {
            if (z > 24.0) {
                // Curves from [0, +66] eastward past [+22, +42] then back toward central skirmish creek
                const t = clamp((66.0 - z) / 42.0, 0, 1);
                return Math.sin(t * Math.PI) * 19.5;
            }
            if (z >= -24.0) {
                // Meanders gently across the Open Monster Combat Area
                return Math.sin((z - 24.0) * 0.085) * 11.5 + 4.5;
            }
            // Curves eastward from [4.5, -24] directly into the Deep Underwater Dive Pool [+42, -60]
            const t = clamp((-24.0 - z) / 38.0, 0, 1);
            return lerp(4.5, DIVE_POOL_CENTER.x, smoothstep(0, 1, t));
        }

        function getMainStreamHalfWidth(z) {
            return 4.2 + Math.sin(z * 0.11) * 0.85;
        }

        /**
         * Secondary western drainage rill flowing from the Forgotten Brick Rooms [-38, +38]
         * into the main stream at [0, +24]
         */
        function getWestRillDist(x, z) {
            if (x > 4.0 || x < -42.0 || z < 18.0 || z > 44.0) return 999.0;
            const targetZ = lerp(24.0, 38.0, clamp((-x) / 38.0, 0, 1)) + Math.sin(x * 0.18) * 2.2;
            return Math.abs(z - targetZ);
        }

        /**
         * Richly sculpted non-flat subterranean dirt, mud, root-ridge, stream bed & underwater basin heightfield
         */
        function getCavernFloorHeight(x, z) {
            // Irregular organic cavern rock perimeter envelope
            const wallAng = Math.atan2(z, x);
            let wallRx = 70.0 + Math.sin(wallAng * 3.0 + 0.4) * 6.5 + (noise2D(x * 0.04, z * 0.04, 15) - 0.5) * 8.5;
            let wallRz = 76.0 + Math.cos(wallAng * 4.0 - 0.5) * 6.5 + (noise2D(x * 0.04 + 4, z * 0.04, 29) - 0.5) * 8.5;
            const radialNorm = Math.hypot(x / wallRx, z / wallRz);

            // Multi-octave organic dirt terrain: soil mounds, hummocks, ruts & root ridges (never bland or flat!)
            const nMacro = noise2D(x * 0.042 + 1.7, z * 0.042 - 2.3, 104) - 0.5;
            const nMound = noise2D(x * 0.13 - 3.4, z * 0.13 + 5.1, 209) - 0.5;
            const nClod  = noise2D(x * 0.36 + 7.1, z * 0.36 - 4.2, 317) - 0.5;
            const rutWave = Math.sin(x * 0.52 + Math.cos(z * 0.34) * 2.2) * 0.18 +
                            Math.cos(z * 0.68 - x * 0.28) * 0.13;

            let h = 2.05 + nMacro * 2.75 + nMound * 0.92 + nClod * 0.34 + rutWave;

            // 1. Deep Churning Whirlpool Plunge Basin at [0, +66]
            const dWhirl = Math.hypot(x - WHIRLPOOL_POS.x, z - WHIRLPOOL_POS.z);
            if (dWhirl < 19.5) {
                const poolDepth = lerp(-1.25, h, smoothstep(9.5, 19.5, dWhirl));
                h = poolDepth;
            }

            // 2. Running Subterranean Stream Channel (bed at Y = +0.25m, water surface at Y = +1.25m)
            if (z <= 66.0 && z >= -62.0) {
                const sx = getMainStreamCenterX(z);
                const sw = getMainStreamHalfWidth(z);
                const dStream = Math.abs(x - sx);
                if (dStream < sw + 4.8) {
                    const bankBlend = smoothstep(sw * 0.68, sw + 4.8, dStream);
                    // Natural raised mud/pebble embankment lip along stream edge
                    const mudBank = Math.sin(clamp((dStream - sw) / 4.2, 0, 1) * Math.PI) * 0.38;
                    const streamBed = 0.22 + (nClod * 0.18);
                    h = lerp(streamBed, h + mudBank, bankBlend);
                }
            }

            // Secondary West BrickCistern Rill
            const dRill = getWestRillDist(x, z);
            if (dRill < 4.2) {
                h = lerp(0.45, h, smoothstep(1.6, 4.2, dRill));
            }

            // 3. West Forgotten Brick Rooms [-38, +38] — settled uneven dirt & cobble floor
            const dWestRoom = Math.hypot(x - WEST_ROOMS_POS.x, z - WEST_ROOMS_POS.z);
            if (dWestRoom < 21.0) {
                const roomUndul = nMound * 0.28 + nClod * 0.16;
                h = lerp(2.15 + roomUndul, h, smoothstep(14.5, 21.0, dWestRoom));
            }

            // 4. East Flooded Brick Sluice Room [+36, +42]
            const dEastRoom = Math.hypot(x - EAST_CISTERN_POS.x, z - EAST_CISTERN_POS.z);
            if (dEastRoom < 16.5) {
                const sluiceUndul = nClod * 0.18;
                h = lerp(1.55 + sluiceUndul, h, smoothstep(11.0, 16.5, dEastRoom));
            }

            // 5. Open Monster Combat Amphitheater [0, +4] — wide uneven tactical dirt battleground
            const dCombat = Math.hypot((x - COMBAT_AREA_POS.x) * 0.85, z - COMBAT_AREA_POS.z);
            if (dCombat < 27.0) {
                // Keep stream carved if near stream, otherwise sculpted battleground dirt with shallow puddles & mounds
                const sx = getMainStreamCenterX(z);
                const dSt = Math.abs(x - sx);
                if (dSt > getMainStreamHalfWidth(z) + 2.2) {
                    const combatDirt = 1.95 + nMound * 0.68 + nClod * 0.28 + rutWave * 0.85;
                    h = lerp(combatDirt, h, smoothstep(20.0, 27.0, dCombat));
                }
            }

            // 6. Main Boss Cathedral Arena [0, -48] — sunken water-moat & raised ancient brick sanctuary
            const dBoss = Math.hypot(x - BOSS_ARENA_POS.x, z - BOSS_ARENA_POS.z);
            if (dBoss < BOSS_ARENA_POS.r + 6.5) {
                // Shallow reflective moat around outer ring (r = 16.5..21.5), raised central fight floor (Y = 1.68m)
                let arenaY = 1.68 + nClod * 0.08;
                if (dBoss > 16.2 && dBoss < 21.2 && Math.abs(x) > 4.2) {
                    arenaY = 0.72; // Shallow ankle-deep water moat inside cathedral!
                }
                h = lerp(arenaY, h, smoothstep(BOSS_ARENA_POS.r - 0.5, BOSS_ARENA_POS.r + 6.5, dBoss));
            }

            // 7. Deep Submerged Underwater Exit Pool & Lake Doorway Corridor ([+28..-54] -> [+56, -70])
            // Slopes down smoothly from shore (Y=+1.8m) to deep underwater basin (Y=-3.65m) in front of the submerged lake doorway!
            const dDive = Math.hypot((x - DIVE_POOL_CENTER.x) * 0.88, (z - DIVE_POOL_CENTER.z) * 0.92);
            if (dDive < 22.0) {
                // Directed slope deeper toward UNDERWATER_EXIT [+52.5, -67.5]
                const towardDoor = clamp(((x - 26.0) * 0.72 + (-50.0 - z) * 0.69) / 28.0, 0.0, 1.0);
                const targetPoolY = lerp(1.55, -3.65, smoothstep(0.05, 0.88, towardDoor));
                h = lerp(targetPoolY, h, smoothstep(14.5, 22.0, dDive));
            }

            // Steep Cavern Perimeter Cliffs (carve out Secret Chamber pocket at [-61, -6] and Underwater Exit Alcove at [+53, -68]!)
            const dSecret = Math.hypot((x - SECRET_VAULT_POS.x) * 0.85, (z - SECRET_VAULT_POS.z) * 1.1);
            const dSecretTunnel = (x < -42.0 && x > -68.0 && Math.abs(z - SECRET_VAULT_POS.z) < 5.5) ? 1.0 : 0.0;
            const dExitAlcove = Math.hypot(x - UNDERWATER_EXIT.x, z - UNDERWATER_EXIT.z);

            if (radialNorm > 0.84 && dSecret > 11.5 && dSecretTunnel < 0.5 && dExitAlcove > 9.5) {
                const cliffT = smoothstep(0.84, 1.05, radialNorm);
                const strataLedge = Math.sin(cliffT * 28.0) * 0.42;
                h += cliffT * 24.5 + strataLedge;
            }

            // Flatten Secret Forgotten Vault floor cleanly at Y = +2.15m
            if (dSecret <= 12.5 || dSecretTunnel > 0.5) {
                const secFloor = 2.15 + nClod * 0.16;
                const blend = dSecretTunnel > 0.5 ? 0.0 : smoothstep(8.5, 12.5, dSecret);
                h = lerp(secFloor, h, blend);
            }

            // Carve clean underwater corridor up to the Submerged Lake Exit Doorway [+52.5, -67.5]
            if (dExitAlcove <= 10.5) {
                h = lerp(-3.65, h, smoothstep(6.8, 10.5, dExitAlcove));
            }

            return h;
        }

        function getCavernCeilingHeight(x, z) {
            const radialNorm = Math.hypot(x / 72.0, z / 78.0);
            const arch = Math.max(0.0, 1.0 - radialNorm * radialNorm * 0.68);
            const crag = (noise2D(x * 0.05 + 5.2, z * 0.05 - 4.1, 601) - 0.5) * 5.0 +
                         (noise2D(x * 0.15 - 1.9, z * 0.15 + 3.7, 619) - 0.5) * 1.75;
            return 12.5 + arch * 14.5 + crag;
        }

        // =========================================================================
        // 2. WALKABLE SURFACES (BRIDGES, AQUEDUCT, SUBMERGED STEPS) & COLLIDERS
        // =========================================================================
        const walkableSurfaces = [];
        const boxColliders = [];

        function addWalkableSurface(x0, x1, z0, z1, y0, y1 = y0, axis = 'flat', stepCount = 0) {
            const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
            const minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
            const invert = (axis === 'z' && z0 > z1) || (axis === 'x' && x0 > x1);
            walkableSurfaces.push({
                minX, maxX, minZ, maxZ,
                yStart: invert ? y1 : y0,
                yEnd: invert ? y0 : y1,
                axis, stepCount
            });
        }

        function addBoxCollider(cx, cz, wX, dZ, minY, maxY, tag = null) {
            const col = {
                minX: cx - wX * 0.5,
                maxX: cx + wX * 0.5,
                minZ: cz - dZ * 0.5,
                maxZ: cz + dZ * 0.5,
                minY, maxY,
                enabled: true,
                tag
            };
            boxColliders.push(col);
            return col;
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
                            const stepPos = rawT * s.stepCount;
                            const idx = Math.min(s.stepCount - 1, Math.floor(stepPos));
                            const frac = stepPos - idx;
                            sy = lerp(s.yStart, s.yEnd, (idx + smoothstep(0.78, 1.0, frac)) / s.stepCount);
                        } else {
                            sy = lerp(s.yStart, s.yEnd, rawT);
                        }
                    }
                    if (currentY + 1.45 >= sy && sy > bestY) {
                        bestY = sy;
                    }
                }
            }
            return bestY;
        }

        // =========================================================================
        // 3. MATERIAL CHANNELS & TACTILE LOW-POLY MESH BUILDER
        // =========================================================================
        const MAT_DIRT    = 0.0; // Sculpted uneven soil, mud ruts, gravel pebbles & root fibers
        const MAT_ROCK    = 1.0; // Damp stratified cave limestone, wet streaks & moss shelves
        const MAT_BRICK   = 2.0; // Running-bond ancient underground clay/slate bricks & mortar
        const MAT_COBBLE  = 3.0; // Worn stone cobbles with damp dirt & moss in joints
        const MAT_WATER   = 4.0; // Running streams, churning whirlpool foam & underwater pool
        const MAT_ORNATE  = 5.0; // Bioluminescent crystals, brass sconces, runes & lake light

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

                this.addQuad(...p011, ...p111, ...p110, ...p010, r * 1.06, g * 1.06, b * 1.06);
                this.addQuad(...p000, ...p100, ...p101, ...p001, r * 0.65, g * 0.65, b * 0.65);
                this.addQuad(...p001, ...p101, ...p111, ...p011, r, g, b);
                this.addQuad(...p100, ...p000, ...p010, ...p110, r * 0.88, g * 0.88, b * 0.88);
                this.addQuad(...p101, ...p100, ...p110, ...p111, r * 0.94, g * 0.94, b * 0.94);
                this.addQuad(...p000, ...p001, ...p011, ...p010, r * 0.84, g * 0.84, b * 0.84);
            }
            addChiseledBlock(cx, cy, cz, sx, sy, sz, r, g, b, rotY = 0, topScale = 0.95, bevel = 0.045) {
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

                this.addQuad(...b01, ...b11, ...m11, ...m01, r, g, b);
                this.addQuad(...b10, ...b00, ...m00, ...m10, r * 0.87, g * 0.87, b * 0.87);
                this.addQuad(...b11, ...b10, ...m10, ...m11, r * 0.94, g * 0.94, b * 0.94);
                this.addQuad(...b00, ...b01, ...m01, ...m00, r * 0.84, g * 0.84, b * 0.84);

                this.addQuad(...m01, ...m11, ...c11, ...c01, r * 1.04, g * 1.04, b * 1.04);
                this.addQuad(...m10, ...m00, ...c00, ...c10, r * 0.98, g * 0.98, b * 0.98);
                this.addQuad(...m11, ...m10, ...c10, ...c11, r * 1.02, g * 1.02, b * 1.02);
                this.addQuad(...m00, ...m01, ...c01, ...c00, r * 0.96, g * 0.96, b * 0.96);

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
                    const jit = 0.84 + rng() * 0.32;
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
            /**
             * Sculpted 3D organic dirt mound / mud bank with embedded gravel clods
             */
            addDirtMound(cx, baseY, cz, rx, ry, rz, seed = 1) {
                const prevMat = this.currentMat;
                this.currentMat = MAT_DIRT;
                const rng = mulberry32(seed);
                const segs = 10;
                const apex = [cx + (rng() - 0.5) * rx * 0.25, baseY + ry, cz + (rng() - 0.5) * rz * 0.25];
                for (let i = 0; i < segs; i++) {
                    const a0 = (i / segs) * Math.PI * 2;
                    const a1 = ((i + 1) / segs) * Math.PI * 2;
                    const r0 = 0.80 + hash2D(i, seed, 23) * 0.36;
                    const r1 = 0.80 + hash2D((i + 1) % segs, seed, 23) * 0.36;
                    const p0 = [cx + Math.cos(a0) * rx * r0, baseY - 0.12, cz + Math.sin(a0) * rz * r0];
                    const p1 = [cx + Math.cos(a1) * rx * r1, baseY - 0.12, cz + Math.sin(a1) * rz * r1];
                    this.addTri(...p0, ...p1, ...apex, 0.38, 0.27, 0.19, (i % 2 === 0 ? 0.025 : -0.025), MAT_DIRT);
                }
                // Embedded 3D dirt clods & pebbles on mound slope
                for (let c = 0; c < 3; c++) {
                    const ca = rng() * Math.PI * 2;
                    const px = cx + Math.cos(ca) * rx * 0.55;
                    const pz = cz + Math.sin(ca) * rz * 0.55;
                    this.addIcosahedron(px, baseY + ry * 0.35, pz, 0.22 + rng() * 0.18, 0.14, 0.20 + rng() * 0.16, 0.44, 0.36, 0.29, seed + c * 13);
                }
                this.currentMat = prevMat;
            }
        }

        // =========================================================================
        // 4. SCENE GEOMETRY BUILDERS: TERRAIN, BRICK RUINS, MONSTERS, SECRET, BOSS & LAKE EXIT
        // =========================================================================
        const cavernStaticBuilder = new MeshBuilder(MAT_DIRT);
        const cavernRoofBuilder   = new MeshBuilder(MAT_ROCK);
        const waterSurfaceBuilder = new MeshBuilder(MAT_WATER);
        const whirlpoolVortexBuilder = new MeshBuilder(MAT_WATER);
        const secretBoulderBuilder = new MeshBuilder(MAT_ROCK);
        const rockLeverArmBuilder  = new MeshBuilder(MAT_ROCK);


        // 4 Interactive Treasure Chests tucked across the subterranean ruins
        const treasureChests = [
            { id: 'CHEST_BARRACKS', name: 'Forgotten Brick Quarters Chest', x: -45.5, z: 44.5, opened: false, loot: 'Drowned Mariner Compass & 300 Gold' },
            { id: 'CHEST_SLUICE', name: 'Flooded Sluiceway Coffer', x: 38.5, z: 45.0, opened: false, loot: 'Abyssal Tide Signet' },
            { id: 'CHEST_OVERLOOK', name: 'Aqueduct Watchtower Coffer', x: -16.5, z: 6.0, yOverride: 5.58, opened: false, loot: 'Gilded Astrolabe Lens' },
            { id: 'CHEST_SECRET', name: 'Secret Vault Reliquary', x: -62.5, z: -6.0, opened: false, loot: 'Leviathan Pearl & Ancient Relic Key' }
        ];
        const chestLidBuilders = treasureChests.map(() => new MeshBuilder(MAT_ORNATE));

        // 3 Discoverable Ancient Lore Stele Tablets
        const loreTablets = [
            {
                id: 'LORE_PLUNGE',
                name: 'Maelstrom Survey Stele',
                x: -11.5,
                z: 50.5,
                read: false,
                inscription: 'STELE I: "Above us churns the Eternal Maelstrom. Its waters feed our subterranean canals before draining into the sunken lake."'
            },
            {
                id: 'LORE_AQUEDUCT',
                name: 'Builder Guild Brick Tablet',
                x: 11.5,
                z: 4.5,
                read: false,
                inscription: 'STELE II: "The Western Counterweight Lever shifts the great cliffseal stone where our mason-masters hid the vault."'
            },
            {
                id: 'LORE_SANCTUARY',
                name: 'Tide-Watcher Sanctuary Plaque',
                x: 0.0,
                z: -35.5,
                read: false,
                inscription: 'STELE III: "Beyond the Eastern Dive Steps lies the submerged gate. Hold your breath and follow the teal beacons to the sunlit lake."'
            }
        ];

        const secretState = {
            activated: false,
            leverAngle: 0.38,       // Pivots from +0.38 rad to -0.58 rad when pulled
            boulderSlideZ: 0.0,     // Slides 6.6m sideways to uncover the Secret Chamber doorway!
            boulderCollider: null
        };

        // 4A. High-Detail Non-Flat Dirt Ground, Wet Mud Banks, Gnarled Roots & Cavern Roof
        (function buildCavernDirtAndRockShell() {
            const segsX = 136, segsZ = 146;
            const spanX = CAVERN_HALF_X * 2, spanZ = CAVERN_HALF_Z * 2;
            const stepX = spanX / segsX, stepZ = spanZ / segsZ;

            const floorPts  = new Array((segsX + 1) * (segsZ + 1));
            const floorCols = new Array((segsX + 1) * (segsZ + 1));
            const floorMats = new Array((segsX + 1) * (segsZ + 1));
            const roofPts   = new Array((segsX + 1) * (segsZ + 1));

            for (let j = 0; j <= segsZ; j++) {
                const wz = -CAVERN_HALF_Z + j * stepZ;
                for (let i = 0; i <= segsX; i++) {
                    const wx = -CAVERN_HALF_X + i * stepX;
                    const idx = j * (segsX + 1) + i;
                    const fy = getCavernFloorHeight(wx, wz);
                    const ry = getCavernCeilingHeight(wx, wz);
                    floorPts[idx] = [wx, fy, wz];
                    roofPts[idx]  = [wx, ry, wz];

                    const n1 = noise2D(wx * 0.08, wz * 0.08, 405);
                    const n2 = noise2D(wx * 0.28 + 3.4, wz * 0.28 - 1.9, 431);

                    // Determine Dirt vs Rock vs Cobble surface material
                    let mat = MAT_DIRT;
                    let r, g, b;

                    const dBoss = Math.hypot(wx - BOSS_ARENA_POS.x, wz - BOSS_ARENA_POS.z);
                    const dWest = Math.hypot(wx - WEST_ROOMS_POS.x, wz - WEST_ROOMS_POS.z);

                    if (fy > 4.6) {
                        // Perimeter cavern limestone & damp slate rock walls
                        mat = MAT_ROCK;
                        const strata = Math.sin(fy * 1.9 + n1 * 2.5) * 0.5 + 0.5;
                        r = lerp(0.20, 0.36, strata * 0.65 + n1 * 0.35);
                        g = lerp(0.24, 0.39, strata * 0.65 + n1 * 0.35);
                        b = lerp(0.27, 0.42, strata * 0.55 + n2 * 0.45);
                    } else if (dBoss < 16.0 || (dWest < 12.5 && n1 > 0.38)) {
                        // Worn mossy cobblestones with dirt between joints
                        mat = MAT_COBBLE;
                        r = lerp(0.32, 0.45, n2);
                        g = lerp(0.35, 0.47, n2);
                        b = lerp(0.36, 0.46, n1);
                    } else {
                        // Rich multi-tone subterranean dirt, wet mud, peat & mossy soil
                        mat = MAT_DIRT;
                        const wetness = 1.0 - smoothstep(1.15, 2.15, fy);
                        // Dry/damp earthy umber loam vs dark slick wet mud
                        const dryR = lerp(0.34, 0.52, n1 * 0.6 + n2 * 0.4);
                        const dryG = lerp(0.24, 0.38, n1 * 0.6 + n2 * 0.4);
                        const dryB = lerp(0.16, 0.26, n2);

                        const mudR = lerp(0.16, 0.25, n2);
                        const mudG = lerp(0.13, 0.21, n2);
                        const mudB = lerp(0.11, 0.18, n1);

                        r = lerp(dryR, mudR, wetness);
                        g = lerp(dryG, mudG, wetness);
                        b = lerp(dryB, mudB, wetness);

                        // Subtle lush cave moss patches on damp soil banks
                        if (n1 > 0.66 && fy > 1.5 && fy < 3.4) {
                            const mossT = (n1 - 0.66) * 2.1;
                            r = lerp(r, 0.22, mossT);
                            g = lerp(g, 0.44, mossT);
                            b = lerp(b, 0.26, mossT);
                        }
                    }

                    floorCols[idx] = [r, g, b];
                    floorMats[idx] = mat;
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

                    cavernStaticBuilder.addTri(
                        ...p00, ...p01, ...p10,
                        (c00[0] + c01[0] + c10[0]) / 3,
                        (c00[1] + c01[1] + c10[1]) / 3,
                        (c00[2] + c01[2] + c10[2]) / 3,
                        0, floorMats[i00]
                    );
                    cavernStaticBuilder.addTri(
                        ...p10, ...p01, ...p11,
                        (c10[0] + c01[0] + c11[0]) / 3,
                        (c10[1] + c01[1] + c11[1]) / 3,
                        (c10[2] + c01[2] + c11[2]) / 3,
                        0, floorMats[i11]
                    );

                    // Cavern Ceiling Vault (leave Whirlpool Sinkhole open above [0, +66])
                    const r00 = roofPts[i00], r10 = roofPts[i10];
                    const r01 = roofPts[i01], r11 = roofPts[i11];
                    const midX = (r00[0] + r11[0]) * 0.5;
                    const midZ = (r00[2] + r11[2]) * 0.5;
                    const holeR = 8.4 + Math.sin(Math.atan2(midZ - WHIRLPOOL_POS.z, midX - WHIRLPOOL_POS.x) * 6.0) * 0.9;
                    if (Math.hypot(midX - WHIRLPOOL_POS.x, midZ - WHIRLPOOL_POS.z) > holeR) {
                        const shade = 0.16 + noise2D(midX * 0.06, midZ * 0.06, 707) * 0.08;
                        cavernRoofBuilder.addTri(...r00, ...r10, ...r01, shade * 0.9, shade, shade * 1.12, 0, MAT_ROCK);
                        cavernRoofBuilder.addTri(...r10, ...r11, ...r01, shade * 0.9, shade, shade * 1.12, 0, MAT_ROCK);
                    }
                }
            }

            // Jagged Wet Rock Rim around Ceiling Whirlpool Aperture [0, +66]
            const rimY = getCavernCeilingHeight(WHIRLPOOL_POS.x, WHIRLPOOL_POS.z);
            cavernRoofBuilder.addCylinder(WHIRLPOOL_POS.x, rimY - 2.0, WHIRLPOOL_POS.z, 10.2, 7.6, 5.8, 18, 0.24, 0.30, 0.35);

            // 110 Hanging Wet Stalactites & Gnarled Ceiling Roots
            const rng = mulberry32(92841);
            for (let s = 0; s < 110; s++) {
                const sx = (rng() - 0.5) * 128.0;
                const sz = (rng() - 0.5) * 138.0;
                if (Math.hypot(sx - WHIRLPOOL_POS.x, sz - WHIRLPOOL_POS.z) < 14.0) continue;
                const cy = getCavernCeilingHeight(sx, sz);
                const len = 2.8 + rng() * 6.5;
                const rad = 0.5 + rng() * 1.25;
                cavernRoofBuilder.addCylinder(sx, cy - len, sz, 0.04, rad, len, 6, 0.20, 0.25, 0.30);
            }

            // 185 Physical 3D Dirt Mounds, Gravel Clods, Gnarled Ground Roots, Mossy Rocks & Glowing Fungi!
            for (let p = 0; p < 185; p++) {
                const px = (rng() - 0.5) * 124.0;
                const pz = (rng() - 0.5) * 136.0;
                const py = getCavernFloorHeight(px, pz);
                if (py < 1.35 || py > 5.2) continue; // Keep deep water channels & high walls clean
                if (Math.hypot(px - BOSS_ARENA_POS.x, pz - BOSS_ARENA_POS.z) < 19.0) continue;

                const kind = p % 5;
                if (kind === 0 || kind === 1) {
                    // 3D Sculpted Uneven Dirt & Pebble Hummock
                    const rx = 1.2 + rng() * 2.1;
                    const ry = 0.24 + rng() * 0.42;
                    cavernStaticBuilder.addDirtMound(px, py, pz, rx, ry, rx * (0.8 + rng() * 0.4), p * 17 + 3);
                } else if (kind === 2) {
                    // Gnarled Subterranean Root Ridge snaking out of the dirt
                    cavernStaticBuilder.setMat(MAT_DIRT);
                    const ang = rng() * Math.PI * 2;
                    cavernStaticBuilder.addCylinder(px, py + 0.06, pz, 0.22, 0.09, 2.8 + rng() * 2.2, 6, 0.32, 0.21, 0.13, Math.PI * 0.47, ang, 0.12);
                } else if (kind === 3) {
                    // Damp Moss-Capped Cavern Boulder + Dirt Bank
                    const br = 0.8 + rng() * 1.4;
                    cavernStaticBuilder.setMat(MAT_ROCK);
                    cavernStaticBuilder.addIcosahedron(px, py + br * 0.32, pz, br * 1.25, br * 0.68, br, 0.28, 0.33, 0.36, p * 9 + 1);
                    cavernStaticBuilder.addDirtMound(px + br * 0.5, py, pz, br * 0.9, br * 0.32, br * 0.85, p * 11);
                    if (br > 1.45) addBoxCollider(px, pz, br * 1.7, br * 1.5, py - 0.2, py + br * 1.1);
                } else {
                    // Bioluminescent Subterranean Fungi & Crystal Cluster
                    cavernStaticBuilder.setMat(MAT_ORNATE);
                    for (let m = 0; m < 3; m++) {
                        const mx = px + (m - 1) * 0.28;
                        const mz = pz + ((m % 2) - 0.5) * 0.26;
                        const mh = 0.24 + rng() * 0.26;
                        cavernStaticBuilder.addCylinder(mx, py, mz, 0.04, 0.03, mh, 5, 0.55, 0.85, 0.88);
                        cavernStaticBuilder.addCylinder(mx, py + mh, mz, 0.18, 0.02, 0.12, 7, 0.20, 0.94, 0.90);
                    }
                }
            }

            // Shipwrecked Boat Hull, Timber Planks, Crates & Barrels washed onto the muddy shore of the Whirlpool Plunge Basin
            cavernStaticBuilder.setMat(MAT_DIRT);
            [[-8.5, 52.0, 0.4], [9.2, 53.5, -0.55], [-5.2, 48.5, 1.1], [12.5, 49.0, 0.25]].forEach(([tx, tz, rot]) => {
                const ty = getCavernFloorHeight(tx, tz);
                cavernStaticBuilder.addBox(tx, ty + 0.18, tz, 4.2, 0.26, 0.45, 0.34, 0.22, 0.13, rot, 0.06);
            });
            // Stranded wooden rowboat hull & supply crates near [10.5, 51.5]
            const boatY = getCavernFloorHeight(10.5, 51.5);
            cavernStaticBuilder.addChiseledBlock(10.5, boatY + 0.35, 51.5, 2.2, 0.65, 4.6, 0.36, 0.23, 0.14, 0.42, 1.18);
            cavernStaticBuilder.addChiseledBlock(7.6, getCavernFloorHeight(7.6, 49.5) + 0.38, 49.5, 0.95, 0.78, 0.95, 0.42, 0.28, 0.16, 0.25);
            cavernStaticBuilder.addCylinder(6.5, getCavernFloorHeight(6.5, 50.2), 50.2, 0.38, 0.38, 0.86, 8, 0.38, 0.24, 0.14, 0, 0, 0.18);
        })();

        // 4B. Stationary Ceiling Whirlpool Funnel (centered in local space so it spins in place at WHIRLPOOL_POS!), Running Streams & Dive Pool
        (function buildWhirlpoolAndRunningWater() {
            // 1. Overhead Whirlpool Maelstrom Funnel built around LOCAL (0, y, 0) so rotating around Y keeps it stationary at [0, +66]!
            const topY = getCavernCeilingHeight(WHIRLPOOL_POS.x, WHIRLPOOL_POS.z) + 3.0;
            const botY = WATER_LEVEL_Y - 0.2;
            const segsV = 28;
            const radSegs = 22;

            for (let layer = 0; layer < 2; layer++) {
                const scaleR = layer === 0 ? 1.0 : 1.36;
                for (let j = 0; j < segsV; j++) {
                    const t0 = j / segsV, t1 = (j + 1) / segsV;
                    const y0 = lerp(topY, botY, t0);
                    const y1 = lerp(topY, botY, t1);

                    // Wide ceiling maelstrom mouth -> tight twisting vortex throat -> foaming splash bell at plunge pool!
                    const funnelR = (t) => (8.8 * Math.pow(1.0 - t, 2.2) + 1.85 + Math.pow(t, 3.2) * 3.4) * scaleR;
                    const r0 = funnelR(t0), r1 = funnelR(t1);

                    for (let i = 0; i < radSegs; i++) {
                        const twist0 = t0 * 4.2;
                        const twist1 = t1 * 4.2;
                        const a0 = (i / radSegs) * Math.PI * 2 + twist0;
                        const a1 = ((i + 1) / radSegs) * Math.PI * 2 + twist0;
                        const b0 = (i / radSegs) * Math.PI * 2 + twist1;
                        const b1 = ((i + 1) / radSegs) * Math.PI * 2 + twist1;

                        const foam = ((i + j) % 2 === 0) ? 0.08 : -0.04;
                        whirlpoolVortexBuilder.addQuad(
                            Math.cos(a0) * r0, y0, Math.sin(a0) * r0,
                            Math.cos(a1) * r0, y0, Math.sin(a1) * r0,
                            Math.cos(b1) * r1, y1, Math.sin(b1) * r1,
                            Math.cos(b0) * r1, y1, Math.sin(b0) * r1,
                            0.28, 0.78, 0.94, foam, MAT_WATER
                        );
                    }
                }
            }
            // Stationary foaming splash ring right where the vortex column meets the plunge basin water
            whirlpoolVortexBuilder.addCylinder(0, WATER_LEVEL_Y - 0.08, 0, 6.2, 4.0, 0.36, 20, 0.78, 0.96, 1.0);

            // 2. Translucent Animated Water Surface Mesh covering:
            //    - Whirlpool Plunge Basin [0, +66]
            //    - Winding Running Stream & West Cistern Rill
            //    - Boss Cathedral Moat
            //    - Deep Underwater Dive Pool [+42, -60] (so you can see the underwater steps & doorway right through the water!)
            const wSegsX = 92, wSegsZ = 98;
            const spanX = CAVERN_HALF_X * 2, spanZ = CAVERN_HALF_Z * 2;
            const dx = spanX / wSegsX, dz = spanZ / wSegsZ;

            for (let j = 0; j < wSegsZ; j++) {
                const z0 = -CAVERN_HALF_Z + j * dz;
                const z1 = z0 + dz;
                const zm = (z0 + z1) * 0.5;
                for (let i = 0; i < wSegsX; i++) {
                    const x0 = -CAVERN_HALF_X + i * dx;
                    const x1 = x0 + dx;
                    const xm = (x0 + x1) * 0.5;

                    const groundY = getCavernFloorHeight(xm, zm);
                    if (groundY < WATER_LEVEL_Y + 0.15) {
                        const depth = clamp((WATER_LEVEL_Y - groundY) / 4.2, 0.0, 1.0);
                        // Shallow running water is bright aqua-foam; deep dive pool is rich crystal turquoise
                        const wr = lerp(0.24, 0.06, depth);
                        const wg = lerp(0.76, 0.56, depth);
                        const wb = lerp(0.88, 0.76, depth);
                        waterSurfaceBuilder.addQuad(
                            x0, WATER_LEVEL_Y, z0,
                            x0, WATER_LEVEL_Y, z1,
                            x1, WATER_LEVEL_Y, z1,
                            x1, WATER_LEVEL_Y, z0,
                            wr, wg, wb, 0, MAT_WATER
                        );
                    }
                }
            }
        })();

        // 4C. Forgotten Brick Rooms, Bridges, Open Monster Grounds, Rock Lever + Secret Vault, Boss Cathedral & Underwater Lake Exit
        (function buildBrickRuinsPuzzleBossAndUnderwaterExit() {
            const C_BRICK_RED   = [0.56, 0.30, 0.23];
            const C_BRICK_DARK  = [0.42, 0.25, 0.21];
            const C_BRICK_MOSS  = [0.35, 0.42, 0.31];
            const C_STONE_TRIM  = [0.50, 0.53, 0.55];
            const C_DARK_SLATE  = [0.24, 0.28, 0.33];
            const C_TIMBER      = [0.40, 0.26, 0.16];
            const C_GOLD        = [0.95, 0.80, 0.34];
            const C_TORCH       = [0.99, 0.58, 0.18];
            const C_BIOLUM      = [0.22, 0.92, 0.88];
            const C_LAKE_LIGHT  = [0.42, 0.98, 0.96];

            /**
             * Builds a detailed multi-course ancient brick wall with individual protruding 3D header bricks,
             * stone foundation plinth, missing crumbled top bricks, and solid collision.
             */
            function addDetailedBrickWall(cx, cz, wX, dZ, hY, baseYOverride = null, collide = true, seed = 1) {
                const baseY = baseYOverride !== null ? baseYOverride : getCavernFloorHeight(cx, cz);
                const alongX = wX >= dZ;
                const length = alongX ? wX : dZ;
                const thick = alongX ? dZ : wX;
                const rng = mulberry32(seed);

                // Heavy damp stone foundation curb
                cavernStaticBuilder.setMat(MAT_ROCK);
                cavernStaticBuilder.addChiseledBlock(cx, baseY + 0.20, cz, wX + 0.22, 0.44, dZ + 0.22, ...C_DARK_SLATE, 0, 0.95);

                // Coursed brick wall tiers (rendered with MAT_BRICK world-space running-bond shader + 3D relief blocks)
                cavernStaticBuilder.setMat(MAT_BRICK);
                const tiers = Math.max(3, Math.round(hY / 0.95));
                const tierH = (hY - 0.35) / tiers;
                const segSpan = 2.0;
                const segs = Math.max(1, Math.round(length / segSpan));
                const actualSpan = length / segs;

                for (let t = 0; t < tiers; t++) {
                    const ty = baseY + 0.38 + (t + 0.5) * tierH;
                    const isTop = (t === tiers - 1);
                    for (let s = 0; s < segs; s++) {
                        // Forgotten ruin silhouette: occasional missing top-course sections
                        if (isTop && segs > 2 && rng() > 0.72) continue;
                        const off = -length * 0.5 + (s + 0.5) * actualSpan;
                        const bx = alongX ? (cx + off) : cx;
                        const bz = alongX ? cz : (cz + off);
                        const col = (t === 0) ? C_BRICK_MOSS : (rng() > 0.35 ? C_BRICK_RED : C_BRICK_DARK);
                        const bw = alongX ? (actualSpan - 0.03) : (thick * (1.0 - t * 0.02));
                        const bd = alongX ? (thick * (1.0 - t * 0.02)) : (actualSpan - 0.03);
                        cavernStaticBuilder.addChiseledBlock(bx, ty, bz, bw, tierH - 0.02, bd, ...col, 0, 0.98, 0.03);

                        // Protruding 3D header bricks for tactile close-up silhouette!
                        if (rng() > 0.52) {
                            const jutX = bx + (alongX ? (rng() - 0.5) * 0.6 : (rng() > 0.5 ? bw * 0.52 : -bw * 0.52));
                            const jutZ = bz + (alongX ? (rng() > 0.5 ? bd * 0.52 : -bd * 0.52) : (rng() - 0.5) * 0.6);
                            cavernStaticBuilder.addBox(jutX, ty + (rng() - 0.5) * 0.25, jutZ, 0.38, 0.18, 0.24, ...C_BRICK_RED);
                        }
                    }
                }

                // Stone coping ledge on surviving sections
                if (segs <= 2 || rng() > 0.4) {
                    cavernStaticBuilder.setMat(MAT_ROCK);
                    cavernStaticBuilder.addChiseledBlock(cx, baseY + hY + 0.08, cz, wX * 0.65, 0.20, dZ + 0.14, ...C_STONE_TRIM);
                }

                if (collide) addBoxCollider(cx, cz, wX, dZ, baseY - 0.4, baseY + hY + 0.35);
            }

            function addBrickArchDoorway(cx, cz, baseY, spanWidth, height, alongX = true, collidePillars = true) {
                const pierW = 1.35;
                const thick = 1.45;
                const halfOpen = spanWidth * 0.5;
                const pOff = halfOpen + pierW * 0.5;

                const p1x = alongX ? cx - pOff : cx;
                const p1z = alongX ? cz : cz - pOff;
                const p2x = alongX ? cx + pOff : cx;
                const p2z = alongX ? cz : cz + pOff;

                addDetailedBrickWall(p1x, p1z, alongX ? pierW : thick, alongX ? thick : pierW, height, baseY, collidePillars, 51);
                addDetailedBrickWall(p2x, p2z, alongX ? pierW : thick, alongX ? thick : pierW, height, baseY, collidePillars, 52);

                // Brick arch lintel & keystone overhead (high enough so player & camera pass cleanly)
                cavernStaticBuilder.setMat(MAT_BRICK);
                const lintelW = spanWidth + pierW * 2.0;
                cavernStaticBuilder.addChiseledBlock(
                    cx, baseY + height + 0.48, cz,
                    alongX ? lintelW : thick + 0.15, 0.96, alongX ? thick + 0.15 : lintelW,
                    ...C_BRICK_RED, 0, 0.97
                );
                cavernStaticBuilder.setMat(MAT_ROCK);
                cavernStaticBuilder.addChiseledBlock(cx, baseY + height + 0.52, cz, alongX ? 0.85 : thick + 0.28, 1.12, alongX ? thick + 0.28 : 0.85, ...C_STONE_TRIM);
            }

            function addBrickPillar(cx, cz, rad, h, broken = false, baseYOverride = null) {
                const baseY = baseYOverride !== null ? baseYOverride : getCavernFloorHeight(cx, cz);
                cavernStaticBuilder.setMat(MAT_ROCK);
                cavernStaticBuilder.addChiseledBlock(cx, baseY + 0.24, cz, rad * 2.5, 0.48, rad * 2.5, ...C_DARK_SLATE);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(cx, baseY + 0.48 + h * 0.5, cz, rad * 1.85, h, rad * 1.85, ...C_BRICK_RED, 0, 0.96);
                if (broken) {
                    cavernStaticBuilder.addIcosahedron(cx, baseY + 0.48 + h + 0.15, cz, rad * 0.9, 0.45, rad * 0.9, ...C_BRICK_DARK, 33);
                } else {
                    cavernStaticBuilder.setMat(MAT_ROCK);
                    cavernStaticBuilder.addChiseledBlock(cx, baseY + 0.48 + h + 0.24, cz, rad * 2.4, 0.42, rad * 2.4, ...C_STONE_TRIM);
                }
                addBoxCollider(cx, cz, rad * 2.1, rad * 2.1, baseY - 0.2, baseY + h + 0.8);
            }

            function addTorchBrazier(cx, baseY, cz, isTeal = false, seed = 1) {
                cavernStaticBuilder.setMat(MAT_ROCK);
                cavernStaticBuilder.addCylinder(cx, baseY + 0.08, cz, 0.48, 0.34, 1.25, 8, ...C_DARK_SLATE);
                cavernStaticBuilder.setMat(MAT_ORNATE);
                const col = isTeal ? C_BIOLUM : C_TORCH;
                cavernStaticBuilder.addIcosahedron(cx, baseY + 1.58, cz, 0.36, 0.48, 0.36, ...col, seed);
            }

            // =================================================================
            // 1. WEST FORGOTTEN BRICK BARRACKS & VAULT ROOMS ([-38, +38])
            // =================================================================
            const wx0 = WEST_ROOMS_POS.x, wz0 = WEST_ROOMS_POS.z;
            const wFloorY = 2.15;

            // Outer brick walls + wide arched brick entrances on East & South faces
            addDetailedBrickWall(wx0 - 13.5, wz0, 1.45, 25.0, 5.4, wFloorY, true, 101); // West back wall
            addDetailedBrickWall(wx0, wz0 + 12.5, 27.0, 1.45, 4.9, wFloorY, true, 102); // North wall (facing Whirlpool)
            // East Facade with grand brick arch doorway
            addDetailedBrickWall(wx0 + 13.5, wz0 + 8.0, 1.45, 9.0, 5.0, wFloorY, true, 103);
            addDetailedBrickWall(wx0 + 13.5, wz0 - 8.0, 1.45, 9.0, 4.6, wFloorY, true, 104);
            addBrickArchDoorway(wx0 + 13.5, wz0, wFloorY, 4.4, 4.4, false, true);

            // South Facade leading directly out toward the Open Monster Grounds & Rock Lever!
            addDetailedBrickWall(wx0 - 8.2, wz0 - 12.5, 10.6, 1.45, 4.8, wFloorY, true, 105);
            addDetailedBrickWall(wx0 + 8.2, wz0 - 12.5, 10.6, 1.45, 4.3, wFloorY, true, 106);
            addBrickArchDoorway(wx0, wz0 - 12.5, wFloorY, 4.4, 4.3, true, true);

            // Interior brick partition walls creating 3 forgotten rooms (Entry Hall, Guardroom, Reliquary)
            addDetailedBrickWall(wx0 - 2.5, wz0 + 6.5, 1.2, 11.5, 4.1, wFloorY, true, 107);
            addDetailedBrickWall(wx0 - 8.0, wz0 - 1.5, 10.5, 1.2, 3.8, wFloorY, true, 108);

            // Crumbled brick piles & dirt drifts encroaching inside the forgotten rooms
            cavernStaticBuilder.addDirtMound(wx0 - 11.2, wFloorY, wz0 - 9.5, 2.8, 0.72, 2.5, 201);
            cavernStaticBuilder.addDirtMound(wx0 + 10.5, wFloorY, wz0 + 9.2, 2.5, 0.65, 2.4, 202);
            addBrickPillar(wx0 + 6.5, wz0 + 5.2, 0.72, 4.4, false, wFloorY);
            addBrickPillar(wx0 + 6.5, wz0 - 5.2, 0.72, 3.1, true, wFloorY);
            addTorchBrazier(wx0 + 11.2, wFloorY, wz0 + 3.2, false, 11);
            addTorchBrazier(wx0 - 5.2, wFloorY, wz0 + 9.8, false, 12);

            // =================================================================
            // 2. EAST FLOODED BRICK SLUICE ROOM ([+36, +42])
            // =================================================================
            const ex0 = EAST_CISTERN_POS.x, ez0 = EAST_CISTERN_POS.z;
            const eFloorY = 1.60;
            addDetailedBrickWall(ex0 + 9.5, ez0, 1.4, 17.0, 4.8, eFloorY, true, 121);
            addDetailedBrickWall(ex0, ez0 + 8.5, 19.0, 1.4, 4.5, eFloorY, true, 122);
            addBrickArchDoorway(ex0 - 9.5, ez0, eFloorY, 5.2, 4.2, false, true);
            addBrickPillar(ex0 - 2.5, ez0 - 6.5, 0.68, 3.8, true, eFloorY);
            addBrickPillar(ex0 + 4.5, ez0 - 6.5, 0.68, 4.2, false, eFloorY);
            addTorchBrazier(ex0 + 6.8, eFloorY, ez0 + 5.5, true, 15);

            // =================================================================
            // 3. TWO BRICK-AND-TIMBER STREAM BRIDGES + OPEN MONSTER GROUNDS COVER
            // =================================================================
            [28.0, -14.0].forEach((bz, bIdx) => {
                const bx = getMainStreamCenterX(bz);
                const deckY = 2.45;
                const span = 15.5;

                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(bx - 5.8, deckY - 1.1, bz, 1.6, 2.2, 4.8, ...C_BRICK_DARK);
                cavernStaticBuilder.addChiseledBlock(bx + 5.8, deckY - 1.1, bz, 1.6, 2.2, 4.8, ...C_BRICK_DARK);
                cavernStaticBuilder.setMat(MAT_COBBLE);
                cavernStaticBuilder.addChiseledBlock(bx, deckY - 0.18, bz, span, 0.38, 4.6, ...C_STONE_TRIM);

                // Low brick parapets
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(bx, deckY + 0.36, bz - 2.15, span, 0.55, 0.42, ...C_BRICK_RED);
                cavernStaticBuilder.addChiseledBlock(bx, deckY + 0.36, bz + 2.15, span, 0.55, 0.42, ...C_BRICK_RED);
                addBoxCollider(bx, bz - 2.15, span, 0.45, deckY, deckY + 0.85);
                addBoxCollider(bx, bz + 2.15, span, 0.45, deckY, deckY + 0.85);

                const wG = getCavernFloorHeight(bx - span * 0.5 - 3.0, bz);
                const eG = getCavernFloorHeight(bx + span * 0.5 + 3.0, bz);
                cavernStaticBuilder.setMat(MAT_DIRT);
                cavernStaticBuilder.addChiseledBlock(bx - span * 0.5 - 1.5, (deckY + wG) * 0.5 - 0.1, bz, 3.2, 0.42, 4.5, 0.38, 0.28, 0.19);
                cavernStaticBuilder.addChiseledBlock(bx + span * 0.5 + 1.5, (deckY + eG) * 0.5 - 0.1, bz, 3.2, 0.42, 4.5, 0.38, 0.28, 0.19);

                addWalkableSurface(bx - span * 0.5, bx + span * 0.5, bz - 2.1, bz + 2.1, deckY + 0.02, deckY + 0.02, 'flat');
                addWalkableSurface(bx - span * 0.5 - 3.2, bx - span * 0.5 + 0.2, bz - 2.1, bz + 2.1, wG, deckY + 0.02, 'x');
                addWalkableSurface(bx + span * 0.5 - 0.2, bx + span * 0.5 + 3.2, bz - 2.1, bz + 2.1, deckY + 0.02, eG, 'x');
                addTorchBrazier(bx - span * 0.5, deckY, bz - 2.15, bIdx === 1, 20 + bIdx);
            });

            // =================================================================
            // 3B. EXPLORATIONAL AQUEDUCT COURTYARD, WALKABLE WATCHTOWER OVERLOOK,
            //     WOODEN BOARDWALKS & ANCIENT LORE STELE TABLETS ([0, +4])
            // =================================================================
            // Elevated Brick Aqueduct Overlook Terrace at [-16.5, +6.0] (Deck Y = +5.55m) with Walkable Brick Staircase!
            const ovX = -16.5, ovZ = 6.0, ovTopY = 5.55;
            const ovBaseY = getCavernFloorHeight(ovX, ovZ);
            cavernStaticBuilder.setMat(MAT_BRICK);
            // 4 thick brick corner piers supporting the raised watchtower platform
            [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].forEach(([dx, dz]) => {
                cavernStaticBuilder.addChiseledBlock(ovX + dx, (ovBaseY + ovTopY) * 0.5, ovZ + dz, 1.5, ovTopY - ovBaseY, 1.5, ...C_BRICK_DARK, 0, 0.94);
                addBoxCollider(ovX + dx, ovZ + dz, 1.5, 1.5, ovBaseY, ovTopY - 0.3);
            });
            // Upper brick & cobble platform deck (9.2m x 9.2m)
            cavernStaticBuilder.setMat(MAT_COBBLE);
            cavernStaticBuilder.addChiseledBlock(ovX, ovTopY - 0.22, ovZ, 9.2, 0.45, 9.2, ...C_STONE_TRIM);
            addWalkableSurface(ovX - 4.5, ovX + 4.5, ovZ - 4.5, ovZ + 4.5, ovTopY + 0.02, ovTopY + 0.02, 'flat');

            // Crenellated low brick parapet walls around West, North & East edges (South edge open to stairs)
            cavernStaticBuilder.setMat(MAT_BRICK);
            cavernStaticBuilder.addChiseledBlock(ovX - 4.3, ovTopY + 0.45, ovZ, 0.55, 0.9, 9.0, ...C_BRICK_RED);
            cavernStaticBuilder.addChiseledBlock(ovX, ovTopY + 0.45, ovZ + 4.3, 9.0, 0.9, 0.55, ...C_BRICK_RED);
            cavernStaticBuilder.addChiseledBlock(ovX + 4.3, ovTopY + 0.45, ovZ + 1.8, 0.55, 0.9, 5.2, ...C_BRICK_MOSS);
            addBoxCollider(ovX - 4.3, ovZ, 0.6, 9.0, ovTopY, ovTopY + 1.1);
            addBoxCollider(ovX, ovZ + 4.3, 9.0, 0.6, ovTopY, ovTopY + 1.1);
            addTorchBrazier(ovX - 3.6, ovTopY, ovZ + 3.6, false, 41);
            addTorchBrazier(ovX + 3.6, ovTopY, ovZ + 3.6, true, 42);

            // 14-Step Walkable Brick Staircase climbing Northward from [ovX, ovZ - 12.5] up to [ovX, ovZ - 4.4]
            const stStartZ = ovZ - 12.5, stEndZ = ovZ - 4.4;
            const stBotY = getCavernFloorHeight(ovX, stStartZ);
            const stCount = 14;
            cavernStaticBuilder.setMat(MAT_BRICK);
            for (let s = 0; s < stCount; s++) {
                const t1 = (s + 1) / stCount;
                const sy = lerp(stBotY, ovTopY, t1);
                const sz = lerp(stStartZ, stEndZ, (s + 0.5) / stCount);
                cavernStaticBuilder.addChiseledBlock(ovX, (sy + stBotY * 0.2) * 0.5, sz, 3.6, sy - stBotY + 0.6, 0.68, ...(s % 2 === 0 ? C_BRICK_RED : C_STONE_TRIM));
            }
            addWalkableSurface(ovX - 1.8, ovX + 1.8, stStartZ - 0.3, stEndZ + 0.3, stBotY, ovTopY + 0.02, 'z', stCount);

            // Multi-Arch Broken Brick Aqueduct Arcade running across the eastern courtyard ([+14..-4] to [+22, +18])
            for (let a = 0; a < 4; a++) {
                const ax = 14.5 + a * 0.8;
                const az = -8.0 + a * 8.2;
                const ay = getCavernFloorHeight(ax, az);
                addBrickPillar(ax, az, 0.85, a === 2 ? 3.2 : 5.4, a === 2, ay);
                if (a < 3 && a !== 1) {
                    cavernStaticBuilder.setMat(MAT_BRICK);
                    cavernStaticBuilder.addChiseledBlock(ax + 0.4, ay + 5.8, az + 4.1, 1.5, 0.95, 8.4, ...C_BRICK_RED);
                }
            }
            addTorchBrazier(12.8, getCavernFloorHeight(12.8, 0.5), 0.5, false, 45);
            addTorchBrazier(-6.5, getCavernFloorHeight(-6.5, 16.0), 16.0, true, 46);

            // Wooden Plank Boardwalks & Stepping Stones across the Central Stream & West Cistern Rill
            const bwZ = 4.5, bwX = getMainStreamCenterX(bwZ);
            cavernStaticBuilder.setMat(MAT_DIRT);
            for (let p = -5; p <= 5; p++) {
                const px = bwX + p * 0.95;
                cavernStaticBuilder.addBox(px, WATER_LEVEL_Y + 0.16, bwZ + (p % 2) * 0.06, 0.78, 0.14, 2.6, ...C_TIMBER, (p % 3 - 1) * 0.04);
            }
            addWalkableSurface(bwX - 5.2, bwX + 5.2, bwZ - 1.3, bwZ + 1.3, WATER_LEVEL_Y + 0.23, WATER_LEVEL_Y + 0.23, 'flat');

            // Terracotta Amphorae, Crates & Fallen Brick Columns scattered around Brick Quarters & Courtyard
            [
                [wx0 - 9.5, wFloorY, wz0 + 8.5],
                [wx0 + 9.2, wFloorY, wz0 - 8.2],
                [ex0 + 5.5, eFloorY, ez0 - 4.0],
                [10.2, getCavernFloorHeight(10.2, 8.0), 8.0]
            ].forEach(([ax, ay, az], idx) => {
                cavernStaticBuilder.setMat(MAT_BRICK);
                for (let k = 0; k < 3; k++) {
                    const ox = ax + (k - 1) * 0.55;
                    const oz = az + (k % 2) * 0.45;
                    cavernStaticBuilder.addCylinder(ox, ay + 0.04, oz, 0.16, 0.30, 0.52, 8, 0.68, 0.36, 0.24);
                    cavernStaticBuilder.addCylinder(ox, ay + 0.54, oz, 0.30, 0.13, 0.34, 8, 0.68, 0.36, 0.24);
                }
                if (idx % 2 === 0) {
                    cavernStaticBuilder.setMat(MAT_ORNATE);
                    cavernStaticBuilder.addChiseledBlock(ax + 1.1, ay + 0.38, az - 0.5, 0.85, 0.76, 0.85, ...C_TIMBER, 0.3);
                }
            });

            // Hanging Ceiling Lantern Chains illuminating the main exploration crossroads
            [[0.0, 28.0], [-16.5, 6.0], [0.0, -25.0], [0.0, -48.0]].forEach(([lx, lz], idx) => {
                const ceilY = getCavernCeilingHeight(lx, lz);
                const hangLen = 6.2;
                cavernRoofBuilder.setMat(MAT_ROCK);
                cavernRoofBuilder.addCylinder(lx, ceilY - hangLen, lz, 0.06, 0.06, hangLen, 6, 0.22, 0.25, 0.28);
                cavernRoofBuilder.setMat(MAT_ORNATE);
                cavernRoofBuilder.addIcosahedron(lx, ceilY - hangLen - 0.25, lz, 0.34, 0.45, 0.34, ...(idx % 2 === 0 ? C_BIOLUM : C_TORCH), 240 + idx);
            });

            // 3 Ancient Readable Lore Stele Monuments (Glowing Carved Brick & Teal Rune Tablets)
            loreTablets.forEach((lt, idx) => {
                const ly = getCavernFloorHeight(lt.x, lt.z);
                lt.y = ly;
                cavernStaticBuilder.setMat(MAT_COBBLE);
                cavernStaticBuilder.addChiseledBlock(lt.x, ly + 0.20, lt.z, 1.9, 0.40, 1.5, ...C_STONE_TRIM);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(lt.x, ly + 1.25, lt.z, 1.15, 1.85, 0.42, ...C_BRICK_DARK, 0, 0.88);
                cavernStaticBuilder.setMat(MAT_ORNATE);
                // Glowing cyan rune tablet face
                cavernStaticBuilder.addBox(lt.x, ly + 1.30, lt.z + 0.22, 0.72, 1.15, 0.06, ...C_BIOLUM);
                cavernStaticBuilder.addBox(lt.x, ly + 1.30, lt.z - 0.22, 0.72, 1.15, 0.06, ...C_BIOLUM);
                addBoxCollider(lt.x, lt.z, 1.3, 0.8, ly, ly + 2.2);
            });

            // =================================================================
            // 4. ROCK-LEVER MECHANISM ([-36.5, +10.5]) & SECRET SLIDING BOULDER VAULT ([-61, -6])
            // =================================================================
            const lvX = ROCK_LEVER_POS.x, lvZ = ROCK_LEVER_POS.z;
            const lvY = getCavernFloorHeight(lvX, lvZ);
            cavernStaticBuilder.setMat(MAT_COBBLE);
            cavernStaticBuilder.addChiseledBlock(lvX, lvY + 0.28, lvZ, 1.85, 0.56, 1.85, ...C_DARK_SLATE);
            cavernStaticBuilder.setMat(MAT_BRICK);
            cavernStaticBuilder.addChiseledBlock(lvX - 0.38, lvY + 0.72, lvZ, 0.24, 0.52, 0.95, ...C_BRICK_DARK);
            cavernStaticBuilder.addChiseledBlock(lvX + 0.38, lvY + 0.72, lvZ, 0.24, 0.52, 0.95, ...C_BRICK_DARK);
            addTorchBrazier(lvX - 1.45, lvY, lvZ + 0.9, true, 161);
            addBoxCollider(lvX, lvZ, 1.6, 1.6, lvY, lvY + 1.2);

            // Pivoting Counterweight Rock Lever Arm (local pivot at [0, 0, 0])
            rockLeverArmBuilder.setMat(MAT_ORNATE);
            rockLeverArmBuilder.addCylinder(0, 0, 0, 0.09, 0.07, 1.65, 8, ...C_TIMBER);
            rockLeverArmBuilder.setMat(MAT_ROCK);
            rockLeverArmBuilder.addChiseledBlock(0, 1.68, 0, 0.52, 0.36, 0.38, ...C_STONE_TRIM);
            rockLeverArmBuilder.setMat(MAT_ORNATE);
            rockLeverArmBuilder.addIcosahedron(0, 1.92, 0, 0.16, 0.20, 0.16, ...C_BIOLUM, 162);

            // Secret Brick Vault Portal & Chamber behind the Sliding Cliff Boulder ([-61, -6])
            const svY = 2.15;
            addBrickArchDoorway(SECRET_BOULDER_POS.x + 1.4, SECRET_BOULDER_POS.z, svY, 4.6, 4.6, false, true);
            addDetailedBrickWall(SECRET_VAULT_POS.x - 6.8, SECRET_VAULT_POS.z, 1.4, 11.0, 5.0, svY, true, 171);
            addDetailedBrickWall(SECRET_VAULT_POS.x, SECRET_VAULT_POS.z - 5.5, 13.5, 1.4, 4.8, svY, true, 172);
            addDetailedBrickWall(SECRET_VAULT_POS.x, SECRET_VAULT_POS.z + 5.5, 13.5, 1.4, 4.8, svY, true, 173);
            addTorchBrazier(SECRET_VAULT_POS.x - 4.2, svY, SECRET_VAULT_POS.z - 3.4, true, 174);
            addTorchBrazier(SECRET_VAULT_POS.x - 4.2, svY, SECRET_VAULT_POS.z + 3.4, true, 175);

            // Massive Sliding Cliff Seal Boulder (built in local space around [0, 0, 0])
            secretBoulderBuilder.setMat(MAT_ROCK);
            secretBoulderBuilder.addIcosahedron(0, 2.35, 0, 2.15, 2.85, 2.95, 0.28, 0.33, 0.37, 178);
            secretBoulderBuilder.addChiseledBlock(0.35, 1.85, 0, 1.8, 3.4, 4.4, ...C_DARK_SLATE, 0, 0.90);
            secretBoulderBuilder.setMat(MAT_ORNATE);
            secretBoulderBuilder.addBox(1.15, 2.1, 0, 0.12, 1.4, 0.95, ...C_BIOLUM);
            secretState.boulderCollider = addBoxCollider(SECRET_BOULDER_POS.x, SECRET_BOULDER_POS.z, 3.4, 5.2, svY - 0.5, svY + 5.4, 'secret_boulder');

            // =================================================================
            // 5. FOUR INTERACTIVE TREASURE CHESTS (Quarters, Sluice, Overlook & Secret Vault)
            // =================================================================
            treasureChests.forEach((ch, idx) => {
                const cy = ch.yOverride !== undefined ? ch.yOverride : getWalkableHeightAt(ch.x, ch.z, 999);
                ch.y = cy;
                cavernStaticBuilder.setMat(MAT_COBBLE);
                cavernStaticBuilder.addChiseledBlock(ch.x, cy + 0.14, ch.z, 2.3, 0.28, 1.7, ...C_STONE_TRIM);
                cavernStaticBuilder.setMat(MAT_ORNATE);
                cavernStaticBuilder.addChiseledBlock(ch.x, cy + 0.58, ch.z, 1.50, 0.62, 0.98, ...C_TIMBER, 0, 1.03);
                cavernStaticBuilder.addBox(ch.x - 0.50, cy + 0.58, ch.z, 0.15, 0.64, 1.02, ...C_GOLD);
                cavernStaticBuilder.addBox(ch.x + 0.50, cy + 0.58, ch.z, 0.15, 0.64, 1.02, ...C_GOLD);
                cavernStaticBuilder.addIcosahedron(ch.x, cy + 0.78, ch.z, 0.40, 0.24, 0.28, ...C_BIOLUM, 95 + idx);

                const lidB = chestLidBuilders[idx];
                lidB.addChiseledBlock(0, 0.16, 0.44, 1.52, 0.32, 1.00, ...C_TIMBER, 0, 0.86);
                lidB.addBox(-0.50, 0.18, 0.44, 0.16, 0.34, 1.03, ...C_GOLD);
                lidB.addBox(0.50, 0.18, 0.44, 0.16, 0.34, 1.03, ...C_GOLD);
                addBoxCollider(ch.x, ch.z, 1.65, 1.15, cy, cy + 1.05);
            });

            // =================================================================
            // 6. DROWNED ROTUNDA SANCTUARY ([0, -48], r = 22.5 m — Peaceful Exploration Shrine)
            // =================================================================
            const bx0 = BOSS_ARENA_POS.x, bz0 = BOSS_ARENA_POS.z;
            const bFloorY = 1.68;

            // Monumental Brick-Arched Aqueduct Causeway leading into the Drowned Rotunda Sanctuary ([0, -25])
            addBrickArchDoorway(0.0, -25.0, bFloorY, 6.8, 6.2, true, true);

            // Central Luminous Astrolabe & Tide-Spring Fountain Shrine at [0, -48]
            cavernStaticBuilder.setMat(MAT_COBBLE);
            cavernStaticBuilder.addCylinder(bx0, bFloorY - 0.05, bz0, 5.2, 4.8, 0.36, 20, ...C_STONE_TRIM);
            cavernStaticBuilder.setMat(MAT_BRICK);
            cavernStaticBuilder.addCylinder(bx0, bFloorY + 0.30, bz0, 2.6, 2.2, 0.85, 16, ...C_BRICK_MOSS);
            cavernStaticBuilder.setMat(MAT_ORNATE);
            // Sculpted bronze & bioluminescent crystal astrolabe rings
            cavernStaticBuilder.addCylinder(bx0, bFloorY + 1.15, bz0, 0.55, 0.35, 1.65, 10, ...C_DARK_SLATE);
            cavernStaticBuilder.addIcosahedron(bx0, bFloorY + 3.25, bz0, 0.78, 1.05, 0.78, ...C_BIOLUM, 301);
            cavernStaticBuilder.addBox(bx0, bFloorY + 3.25, bz0, 2.4, 0.14, 0.18, ...C_GOLD, 0.4, 0.35);
            cavernStaticBuilder.addBox(bx0, bFloorY + 3.25, bz0, 2.4, 0.14, 0.18, ...C_GOLD, -0.7, -0.35);
            addBoxCollider(bx0, bz0, 3.8, 3.8, bFloorY, bFloorY + 4.2);

            // Concentric Cobblestone Stepping-Stones across the Shallow Reflective Sanctuary Moat
            cavernStaticBuilder.setMat(MAT_COBBLE);
            for (let s = 0; s < 8; s++) {
                const a = (s / 8) * Math.PI * 2 + 0.38;
                const sx = bx0 + Math.cos(a) * 18.5;
                const sz = bz0 + Math.sin(a) * 18.5;
                cavernStaticBuilder.addCylinder(sx, WATER_LEVEL_Y - 0.25, sz, 1.35, 1.25, 0.42, 8, ...C_STONE_TRIM);
                addWalkableSurface(sx - 1.1, sx + 1.1, sz - 1.1, sz + 1.1, WATER_LEVEL_Y + 0.17, WATER_LEVEL_Y + 0.17, 'flat');
            }

            // Ring of 10 Towering Brick & Stone Sanctuary Arches + Teal Fire Braziers
            for (let m = 0; m < 10; m++) {
                const ang = (m / 10) * Math.PI * 2;
                if (Math.sin(ang) > 0.82) continue; // North/South main causeway approach
                if (Math.cos(ang) > 0.68 && Math.sin(ang) < -0.25) continue; // Open passage east to Underwater Dive Pool!

                const mx = bx0 + Math.cos(ang) * (BOSS_ARENA_POS.r - 1.5);
                const mz = bz0 + Math.sin(ang) * (BOSS_ARENA_POS.r - 1.5);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(mx, bFloorY + 3.8, mz, 2.4, 7.6, 2.4, ...C_BRICK_RED, -ang, 0.84);
                cavernStaticBuilder.setMat(MAT_ROCK);
                cavernStaticBuilder.addChiseledBlock(mx, bFloorY + 7.8, mz, 2.8, 0.65, 2.8, ...C_STONE_TRIM, -ang);
                addBoxCollider(mx, mz, 2.5, 2.5, bFloorY - 1.0, bFloorY + 8.2);

                const fx = bx0 + Math.cos(ang) * 15.2;
                const fz = bz0 + Math.sin(ang) * 15.2;
                addTorchBrazier(fx, bFloorY, fz, true, 130 + m);
            }

            // =================================================================
            // 7. SUBMERGED UNDERWATER EXIT POOL & DOORWAY TO THE LAKE ([+52.5, -67.5])
            // =================================================================
            // Walkable Submerged Stone & Brick Staircase descending from Shore [+30, -52, Y=+1.65m]
            // straight UNDERWATER down to the Pool Bed [+46, -63.5, Y=-3.55m]!
            const stSteps = 22;
            const sxStart = 30.0, szStart = -52.0, syStart = 1.65;
            const sxEnd   = 46.5, szEnd   = -63.5, syEnd   = -3.55;
            const dirX = sxEnd - sxStart, dirZ = szEnd - szStart;
            const stairAngle = Math.atan2(dirX, dirZ);

            cavernStaticBuilder.setMat(MAT_COBBLE);
            for (let s = 0; s < stSteps; s++) {
                const t = (s + 0.5) / stSteps;
                const tx = lerp(sxStart, sxEnd, t);
                const tz = lerp(szStart, szEnd, t);
                const ty = lerp(syStart, syEnd, (s + 1) / stSteps);
                cavernStaticBuilder.addChiseledBlock(tx, ty - 0.25, tz, 5.6, 0.52, 1.45, ...(s % 2 === 0 ? C_STONE_TRIM : C_BRICK_MOSS), -stairAngle);
            }

            // Guide Lantern Pylons flanking the water entry + glowing underwater guide beacons!
            addTorchBrazier(27.8, getCavernFloorHeight(27.8, -50.2), -50.2, true, 181);
            addTorchBrazier(32.5, getCavernFloorHeight(32.5, -49.0), -49.0, true, 182);

            // Underwater Brick & Carved Stone Exit Doorway completely SUBMERGED below WATER_LEVEL_Y (+1.25m)!
            // Base sits at Y = -3.65m; doorway opening is 4.4m wide x 3.6m tall (top of opening at Y = -0.05m, lintel crown at Y = +0.85m — completely underwater!)
            const ux = UNDERWATER_EXIT.x, uz = UNDERWATER_EXIT.z;
            const uBaseY = -3.65;
            const doorRotY = -0.62; // Oriented squarely facing the descending underwater steps!
            const cosD = Math.cos(doorRotY), sinD = Math.sin(doorRotY);
            const xfDoor = (lx, lz) => [ux + lx * cosD + lz * sinD, uz - lx * sinD + lz * cosD];

            // Left & Right Submerged Brick/Stone Doorway Piers
            [-3.1, 3.1].forEach((sideX, idx) => {
                const [px, pz] = xfDoor(sideX, 0);
                cavernStaticBuilder.setMat(MAT_BRICK);
                cavernStaticBuilder.addChiseledBlock(px, uBaseY + 2.0, pz, 1.8, 4.0, 2.0, ...C_BRICK_MOSS, doorRotY, 0.92);
                cavernStaticBuilder.setMat(MAT_ORNATE);
                cavernStaticBuilder.addIcosahedron(px, uBaseY + 2.6, pz, 0.35, 0.45, 0.35, ...C_LAKE_LIGHT, 190 + idx);
                addBoxCollider(px, pz, 1.9, 1.9, uBaseY, uBaseY + 4.4);
            });

            // Submerged Stone Arch Lintel (Crown sits at Y = +0.85m, ~0.40m BELOW the Y=+1.25m water surface!)
            cavernStaticBuilder.setMat(MAT_ROCK);
            cavernStaticBuilder.addChiseledBlock(ux, uBaseY + 4.15, uz, 8.4, 0.95, 2.2, ...C_STONE_TRIM, doorRotY, 0.96);

            // Radiant Sunlit Lake Portal Curtain slightly behind the doorway opening so you walk into the underwater opening!
            const [portalBackX, portalBackZ] = xfDoor(0, -1.35);
            cavernStaticBuilder.setMat(MAT_ORNATE);
            cavernStaticBuilder.addBox(portalBackX, uBaseY + 1.85, portalBackZ, 4.8, 3.7, 0.32, ...C_LAKE_LIGHT, doorRotY);
        })();
return {bounds:{x:CAVERN_HALF_X,z:CAVERN_HALF_Z},floor:getCavernFloorHeight,height:getWalkableHeightAt,colliders:boxColliders,walkableSurfaces,entry:{...WHIRLPOOL_POS,y:21.5,vy:-3.5},exit:{...UNDERWATER_EXIT,radius:4.8,maxY:-1.8},waterLevel:WATER_LEVEL_Y,batches:[{name:'floor',builder:cavernStaticBuilder},{name:'roof',builder:cavernRoofBuilder},{name:'water',builder:waterSurfaceBuilder,opacity:.64},{name:'whirlpool',builder:whirlpoolVortexBuilder,opacity:.72,x:WHIRLPOOL_POS.x,z:WHIRLPOOL_POS.z,spin:-2.2},{name:'lever',builder:rockLeverArmBuilder,x:ROCK_LEVER_POS.x,y:getWalkableHeightAt(ROCK_LEVER_POS.x,ROCK_LEVER_POS.z)+.65,z:ROCK_LEVER_POS.z,rotX:secretState.leverAngle},{name:'boulder',builder:secretBoulderBuilder,x:SECRET_BOULDER_POS.x,y:2,z:SECRET_BOULDER_POS.z}],chests:treasureChests.map((ch,i)=>({...ch,builder:chestLidBuilders[i],lidOffsetY:.88,lidOffsetZ:-.44})),secret:{state:secretState,lever:ROCK_LEVER_POS,boulder:SECRET_BOULDER_POS},loreTablets};
}
